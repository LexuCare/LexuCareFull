/**
 * twilio-webhook — Supabase Edge Function
 *
 * Entry point for Twilio reminder calls.
 * Returns TwiML that connects the call to the AI voice agent
 * via Twilio Media Streams → twilio-stream-handler.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

Deno.serve(async (req) => {
  try {
    const url           = new URL(req.url);
    const appointmentId = url.searchParams.get("appointment_id");

    if (!appointmentId) {
      return xmlResponse(
        `<Response><Say>Sorry, we could not identify your appointment. Please call the clinic directly. Goodbye.</Say></Response>`,
        400
      );
    }

    const supabaseUrl        = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase           = createClient(supabaseUrl, supabaseServiceKey);

    // Validate the appointment exists
    const { data: appt, error } = await supabase
      .from("booking_sessions")
      .select("id, patient_name, status")
      .eq("id", appointmentId)
      .single();

    if (error || !appt) {
      console.warn(`[twilio-webhook] Appointment ${appointmentId} not found`);
      return xmlResponse(
        `<Response><Say>Sorry, we could not find your appointment details. Please call the clinic directly. Goodbye.</Say></Response>`
      );
    }

    // Skip calling already-resolved appointments
    if (appt.status === "confirmed" || appt.status === "cancelled") {
      const msg = appt.status === "confirmed"
        ? "Your appointment is already confirmed. We look forward to seeing you. Goodbye!"
        : "Your appointment has already been cancelled. Please visit our website to reschedule. Goodbye!";
      return xmlResponse(`<Response><Say voice="Polly.Joanna-Neural">${msg}</Say></Response>`);
    }

    // Build the WebSocket URL for the AI stream handler.
    // Supabase URL is https://PROJECT.supabase.co → wss://PROJECT.supabase.co
    const wsBase         = supabaseUrl.replace("https://", "wss://");
    const streamWsUrl    = `${wsBase}/functions/v1/twilio-stream-handler?appointment_id=${appointmentId}`;

    console.log(`[twilio-webhook] Connecting appointment ${appointmentId} to AI stream: ${streamWsUrl}`);

    // TwiML: stream the call to our AI agent.
    // <Connect><Stream> pipes raw audio to/from our WebSocket handler.
    // After the handler closes the socket, Twilio continues to <Hangup>.
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${streamWsUrl}" />
  </Connect>
  <Hangup />
</Response>`;

    return xmlResponse(twiml);

  } catch (err) {
    console.error("[twilio-webhook] Error:", err);
    return xmlResponse(
      `<Response><Say>Sorry, a technical error occurred. Please call the clinic directly. Goodbye.</Say></Response>`,
      500
    );
  }
});

function xmlResponse(twiml: string, status = 200): Response {
  return new Response(twiml, {
    status,
    headers: { "Content-Type": "text/xml" },
  });
}
