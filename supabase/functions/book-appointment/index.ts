// Public embed booking endpoint — canonical path via _shared/booking.ts.
// Used by the embedded AI avatar (no clinic API key on the client).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders, jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor } from "../_shared/logger.ts";
import { executeBooking, type BookingInput } from "../_shared/booking.ts";

interface BookAppointmentBody {
  clinic_id: string;
  service_name: string;
  doctor_name: string;
  doctor_specialty?: string;
  slot: string;
  patient_name: string;
  patient_email: string;
  patient_phone?: string;
  symptoms?: string;
  visual_findings?: string;
  conversation_transcript?: string;
  conversation_language?: string;
  has_visual?: boolean;
  patient_image_base64?: string;
  source?: string;
  ai_client?: string;
  referrer?: string;
  idempotency_key?: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const log = loggerFor("book-appointment", req);

  try {
    const body = (await req.json()) as BookAppointmentBody;
    const clinicId = (body.clinic_id ?? "").trim();
    if (!clinicId) {
      return jsonResponse({ success: false, code: "validation", message: "clinic_id is required" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const input: BookingInput = {
      clinic_id: clinicId,
      service_name: String(body.service_name ?? ""),
      doctor_name: String(body.doctor_name ?? ""),
      doctor_specialty: body.doctor_specialty ? String(body.doctor_specialty) : undefined,
      slot: String(body.slot ?? ""),
      patient_name: String(body.patient_name ?? ""),
      patient_email: String(body.patient_email ?? ""),
      patient_phone: body.patient_phone ? String(body.patient_phone) : undefined,
      symptoms: body.symptoms ? String(body.symptoms) : undefined,
      visual_findings: body.visual_findings ? String(body.visual_findings) : undefined,
      conversation_transcript: body.conversation_transcript ? String(body.conversation_transcript) : undefined,
      conversation_language: body.conversation_language ? String(body.conversation_language) : "en",
      has_visual: !!body.has_visual,
      patient_image_base64: body.patient_image_base64 ? String(body.patient_image_base64) : undefined,
      source: body.source?.trim() || "embed",
      ai_client: body.ai_client?.trim() || "lexucare-realtime",
      referrer: body.referrer?.trim() || null,
      idempotency_key: body.idempotency_key?.trim() || undefined,
    };

    const result = await executeBooking(supabase, input);
    if (!result.success) {
      log.warn("booking_rejected", { code: result.code, clinic_id: clinicId });
      return jsonResponse(result, result.code === "internal" ? 500 : 400);
    }

    if (!result.reused) {
      void supabase.functions.invoke("send-booking-email", {
        body: {
          patientName: input.patient_name,
          patientEmail: input.patient_email,
          doctorName: result.doctor_name,
          scheduledAt: result.scheduled_at,
          slot: input.slot,
          consultationType: result.service_name,
          symptoms: input.symptoms ?? "",
          includePaymentButton: true,
          confirmationId: result.confirmation_id,
          serviceName: result.service_name,
          priceEur: result.price_eur,
          doctorEmail: result.doctor_email,
        },
      }).catch((e) => log.warn("send_booking_email_failed", { err: String(e) }));

      void supabase.functions.invoke("dispatch-webhook", {
        body: {
          clinic_id: clinicId,
          event: "booking.created",
          payload: {
            confirmation_id: result.confirmation_id,
            scheduled_at: result.scheduled_at,
            doctor_name: result.doctor_name,
            service_name: result.service_name,
            price_eur: result.price_eur,
            source: input.source,
            ai_client: input.ai_client,
            language: input.conversation_language,
          },
        },
      }).catch((e) => log.warn("dispatch_webhook_failed", { err: String(e) }));
    }

    log.info("booking_ok", {
      clinic_id: clinicId,
      confirmation_id: result.confirmation_id,
      reused: result.reused,
    });

    return jsonResponse({
      success: true,
      confirmation_id: result.confirmation_id,
      booking_session_id: result.booking_session_id,
      scheduled_at: result.scheduled_at,
      service_name: result.service_name,
      price_eur: result.price_eur,
      doctor_name: result.doctor_name,
      doctor_email: result.doctor_email,
      reused: result.reused,
    });
  } catch (e) {
    log.error("uncaught", { err: e instanceof Error ? e.message : String(e) });
    return jsonResponse(
      { success: false, code: "internal", message: e instanceof Error ? e.message : String(e) },
      500,
    );
  }
});
