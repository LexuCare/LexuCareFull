// supabase/functions/verify-payment/index.ts
//
// Called by the frontend after Stripe redirects back with ?session_id=...
//
// Flow:
//   1. Verify Stripe payment status
//   2. Look up the full clinical session from booking_sessions table
//      (stored at booking time by AIAvatar — transcript, image, findings, etc.)
//   3. Trigger send-meeting-link-email which:
//        - Emails patient: meeting link + confirmation PDF
//        - Emails doctor:  meeting link only
//        - Triggers send-doctor-report: 3-page clinical report → email + Drive

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const stripeKey    = Deno.env.get("STRIPE_SECRET_KEY");
    const supabaseUrl  = Deno.env.get("SUPABASE_URL");
    const supabaseKey  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!stripeKey)   throw new Error("STRIPE_SECRET_KEY is not configured");
    if (!supabaseUrl || !supabaseKey) throw new Error("Supabase env vars not configured");

    const { sessionId } = await req.json();
    if (!sessionId) throw new Error("Missing sessionId");

    console.log("[TRACE verify-payment] ▶ sessionId:", sessionId);

    // ── 1. Verify Stripe payment ──────────────────────────────────────────
    const stripe  = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    console.log("[TRACE verify-payment] stripe session:", JSON.stringify({
      id: session.id,
      payment_status: session.payment_status,
      amount_total: session.amount_total,
      currency: session.currency,
      customer_email: session.customer_email,
      metadata: session.metadata,
    }));

    if (session.payment_status !== "paid") {
      console.warn("[TRACE verify-payment] ⛔ not paid:", session.payment_status);
      return new Response(
        JSON.stringify({ success: false, paid: false, message: "Payment not completed" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    console.log("[TRACE verify-payment] ✅ payment confirmed");

    // ── 2. Look up clinical session from DB ───────────────────────────────
    // The full transcript, image, and visual findings are stored here at booking
    // time because Stripe metadata can't hold large payloads.
    const supabase = createClient(supabaseUrl, supabaseKey);
    const confirmationId = session.metadata?.confirmationId;
    console.log("[TRACE verify-payment] confirmationId from metadata:", confirmationId);

    let clinicalData: Record<string, unknown> = {};

    if (confirmationId) {
      const { data, error } = await supabase
        .from("booking_sessions")
        .select("*")
        .eq("confirmation_id", confirmationId)
        .single();

      if (error) {
        console.warn("[TRACE verify-payment] ⚠ booking_sessions lookup failed:", error.message);
      } else if (data) {
        clinicalData = data;
        console.log("[TRACE verify-payment] booking_sessions row:", JSON.stringify({
          patient_name: data.patient_name,
          patient_email: data.patient_email,
          doctor_name: data.doctor_name,
          doctor_email: data.doctor_email,
          service_name: data.service_name,
          price_eur: data.price_eur,
          slot: data.slot,
          scheduled_at: data.scheduled_at,
          has_visual_capture: data.has_visual_capture,
          image_count: data.image_count,
          transcript_len: (data.conversation_transcript ?? "").length,
        }));
      }
    } else {
      console.warn("[TRACE verify-payment] ⚠ no confirmationId in metadata — using Stripe metadata fallback");
    }

    // Merge: DB data takes priority, Stripe metadata as fallback
    const meta = session.metadata ?? {};
    const bookingDetails = {
      patientName:             (clinicalData.patient_name          ?? meta.patientName          ?? "Patient")          as string,
      patientEmail:            (clinicalData.patient_email         ?? meta.patientEmail         ?? session.customer_email ?? "") as string,
      patientPhone:            (clinicalData.patient_phone         ?? meta.patientPhone         ?? "")                 as string,
      doctorName:              (clinicalData.doctor_name           ?? meta.doctorName           ?? "Dr. Michael Chen") as string,
      doctorSpecialty:         (clinicalData.doctor_specialty      ?? meta.doctorSpecialty      ?? "General Consultation") as string,
      doctorEmail:             (clinicalData.doctor_email          ?? meta.doctorEmail          ?? "")                 as string,
      serviceName:             (clinicalData.service_name          ?? meta.serviceName          ?? "")                 as string,
      priceEur:                Number(clinicalData.price_eur        ?? meta.priceEur            ?? 0) || 0,
      scheduledAt:             (clinicalData.scheduled_at          ?? meta.scheduledAt          ?? new Date(Date.now() + 86400000).toISOString()) as string,
      slot:                    (clinicalData.slot                  ?? meta.slot                 ?? "")                 as string,
      symptoms:                (clinicalData.symptoms              ?? meta.symptoms              ?? "")                 as string,
      conversationTranscript:  (clinicalData.conversation_transcript ?? "")                                            as string,
      conversationLanguage:    (clinicalData.conversation_language ?? "en")                                            as string,
      hasVisualCapture:        (clinicalData.has_visual_capture    ?? false)                                           as boolean,
      patientImageBase64:      (clinicalData.patient_image_base64  ?? null)                                            as string | null,
      imageCount:              (clinicalData.image_count           ?? 0)                                               as number,
      visualFindings:          (clinicalData.visual_findings       ?? "")                                              as string,
    };

    console.log("[TRACE verify-payment] resolved bookingDetails:", JSON.stringify({
      patientName: bookingDetails.patientName,
      patientEmail: bookingDetails.patientEmail,
      doctorName: bookingDetails.doctorName,
      doctorEmail: bookingDetails.doctorEmail,
      serviceName: bookingDetails.serviceName,
      priceEur: bookingDetails.priceEur,
      slot: bookingDetails.slot,
      scheduledAt: bookingDetails.scheduledAt,
    }));
    console.log("[TRACE verify-payment] ▶ invoking send-meeting-link-email");

    // ── 3. Trigger meeting link + clinical report emails ──────────────────
    // send-meeting-link-email → patient confirmation + doctor meeting link
    //                         → triggers send-doctor-report (3-page clinical PDF + Drive)
    try {
      const emailRes = await fetch(
        `${supabaseUrl}/functions/v1/send-meeting-link-email`,
        {
          method:  "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${supabaseKey}` },
          body: JSON.stringify({
            patientName:             bookingDetails.patientName,
            patientEmail:            bookingDetails.patientEmail,
            patientPhone:            bookingDetails.patientPhone,
            doctorName:              bookingDetails.doctorName,
            doctorEmail:             bookingDetails.doctorEmail || "info@lexucare.com",
            scheduledAt:             bookingDetails.scheduledAt,
            slot:                    bookingDetails.slot,
            consultationType:        bookingDetails.doctorSpecialty,
            serviceName:             bookingDetails.serviceName,
            priceEur:                bookingDetails.priceEur,
            symptoms:                bookingDetails.symptoms,
            conversationTranscript:  bookingDetails.conversationTranscript,
            conversationLanguage:    bookingDetails.conversationLanguage,
            hasVisualCapture:        bookingDetails.hasVisualCapture,
            patientImageBase64:      bookingDetails.patientImageBase64,
            imageCount:              bookingDetails.imageCount,
            visualFindings:          bookingDetails.visualFindings,
          }),
        },
      );

      const emailResult = await emailRes.json();
      console.log("[TRACE verify-payment] send-meeting-link-email status:", emailRes.status, "result:", JSON.stringify(emailResult));
    } catch (emailError) {
      // Non-fatal — payment is confirmed, don't fail the response
      console.error("[TRACE verify-payment] ❌ email chain error:", emailError);
    }

    // ── 4. Mark session as paid in DB ─────────────────────────────────────
    if (confirmationId) {
      await supabase
        .from("booking_sessions")
        .update({ paid: true, paid_at: new Date().toISOString(), stripe_session_id: sessionId })
        .eq("confirmation_id", confirmationId)
        .then(({ error }) => { if (error) console.warn("Could not mark session as paid:", error.message); });
    }

    return new Response(
      JSON.stringify({
        success: true,
        paid:    true,
        bookingDetails,
        message: "Payment verified — meeting link and clinical report emails triggered",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (error) {
    console.error("verify-payment error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Unknown error" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 },
    );
  }
});