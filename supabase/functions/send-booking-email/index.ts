import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { encode as base64Encode } from "https://deno.land/std@0.190.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface BookingEmailRequest {
  patientName: string;
  patientEmail: string;
  doctorName: string;
  scheduledAt: string;
  slot: string;
  consultationType: string;
  symptoms: string;
  includePaymentButton: boolean;
  serviceName?: string;
  priceEur?: number;
  doctorEmail?: string;
  confirmationId?: string;
}

function buildPaymentUrl(req: BookingEmailRequest): string {
  const base = Deno.env.get("APP_BASE_URL") ?? "https://lexuhealth.com";
  const params = new URLSearchParams({
    name: req.patientName,
    email: req.patientEmail,
    doctor: req.doctorName,
    specialty: req.consultationType,
    symptoms: req.symptoms,
    service: req.serviceName ?? req.consultationType,
    price: String(req.priceEur ?? 50),
    doctorEmail: req.doctorEmail ?? "",
    confirmationId: req.confirmationId ?? "",
  });
  return `${base}/pay?${params.toString()}`;
}

function buildPatientEmail(req: BookingEmailRequest, payUrl: string): string {
  const formattedDate = new Date(req.scheduledAt).toLocaleString("en-US", {
    weekday: "long", year: "numeric", month: "long",
    day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
  });

  const symptomsRow = req.symptoms ? `<tr><td style="padding:5px 0;font-size:14px;color:#6b7280;vertical-align:top;">Reason</td><td style="padding:5px 0;font-size:14px;color:#374151;">${req.symptoms}</td></tr>` : '';

  const priceLabel = `EUR ${(req.priceEur ?? 50).toFixed(0)}`;
  const serviceLabel = req.serviceName ?? "your consultation";
  const paymentBlock = req.includePaymentButton ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;margin-bottom:28px;"><tr><td style="padding:24px;text-align:center;"><p style="margin:0 0 6px;font-size:16px;font-weight:700;color:#92400e;">Complete Your Payment</p><p style="margin:0 0 20px;font-size:14px;color:#78350f;">Pay ${priceLabel} to confirm ${serviceLabel}</p><a href="${payUrl}" style="display:inline-block;background:#10b981;color:#ffffff;padding:14px 36px;text-decoration:none;border-radius:8px;font-weight:700;font-size:16px;letter-spacing:.2px;">Pay ${priceLabel} Now</a></td></tr></table>` : '';

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Your LexuCare Appointment</title></head><body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;"><table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;"><tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;"><tr><td style="background:linear-gradient(135deg,#3b82f6,#8b5cf6);border-radius:12px 12px 0 0;padding:32px 36px;text-align:center;"><h1 style="color:#ffffff;margin:0;font-size:26px;font-weight:700;letter-spacing:-0.5px;">LexuCare</h1><p style="color:#bfdbfe;margin:6px 0 0;font-size:14px;">Your appointment is confirmed</p></td></tr><tr><td style="background:#ffffff;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:36px;"><p style="font-size:16px;color:#111827;margin:0 0 8px;">Dear ${req.patientName},</p><p style="font-size:15px;color:#374151;margin:0 0 28px;">Your appointment with LexuCare has been scheduled. Please complete your payment below to confirm your slot.</p><table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;margin-bottom:24px;"><tr><td style="padding:20px 24px;"><p style="margin:0 0 14px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:#6b7280;">Appointment Details</p><table width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:5px 0;font-size:14px;color:#6b7280;width:140px;">Doctor</td><td style="padding:5px 0;font-size:14px;font-weight:600;color:#111827;">${req.doctorName}</td></tr><tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Specialty</td><td style="padding:5px 0;font-size:14px;color:#374151;">${req.consultationType}</td></tr><tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Time Slot</td><td style="padding:5px 0;"><span style="background:#dbeafe;color:#1d4ed8;padding:3px 10px;border-radius:6px;font-size:13px;font-weight:600;">${req.slot}</span></td></tr><tr><td style="padding:5px 0;font-size:14px;color:#6b7280;">Date and Time</td><td style="padding:5px 0;font-size:14px;color:#374151;">${formattedDate}</td></tr>${symptomsRow}</table></td></tr></table>${paymentBlock}<table width="100%" cellpadding="0" cellspacing="0" style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;margin-bottom:28px;"><tr><td style="padding:20px 24px;"><p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#1e40af;">What happens next</p><p style="margin:4px 0;font-size:13px;color:#1d4ed8;">1. Complete your payment using the button above</p><p style="margin:4px 0;font-size:13px;color:#1d4ed8;">2. You will receive a follow-up email with your video meeting link</p><p style="margin:4px 0;font-size:13px;color:#1d4ed8;">3. Join at your scheduled time - no software to install</p></td></tr></table><p style="font-size:13px;color:#6b7280;margin:0 0 4px;">Need to reschedule or cancel? Please contact us at least 24 hours in advance at <a href="mailto:info@lexucare.com" style="color:#3b82f6;">info@lexucare.com</a>.</p><hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0 20px;"><p style="font-size:13px;color:#6b7280;text-align:center;margin:0;">LexuCare - Your Health, Our Priority</p><p style="font-size:12px;color:#9ca3af;text-align:center;margin:4px 0 0;">Continental Structures SIA | Lastadijas iela 12-k-3, Riga, LV-1050</p></td></tr></table></td></tr></table></body></html>`;
}

// ─── Raw SMTP client using Deno.connectTls ───────────────────────────────────
async function readLine(reader: ReadableStreamDefaultReader<Uint8Array>, decoder: TextDecoder): Promise<string> {
  let line = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    line += decoder.decode(value, { stream: true });
    if (line.includes("\r\n")) break;
  }
  return line.trim();
}

async function smtpCommand(writer: WritableStreamDefaultWriter<Uint8Array>, reader: ReadableStreamDefaultReader<Uint8Array>, decoder: TextDecoder, cmd: string): Promise<string> {
  const encoder = new TextEncoder();
  await writer.write(encoder.encode(cmd + "\r\n"));
  // Read all response lines (may be multi-line)
  let response = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    response += decoder.decode(value, { stream: true });
    // Check if we have a complete response (line starting with "XXX " not "XXX-")
    const lines = response.split("\r\n");
    const lastComplete = lines.filter(l => l.length >= 4);
    if (lastComplete.some(l => l[3] === " ")) break;
  }
  return response.trim();
}

async function sendEmailRawSMTP(
  smtpUser: string,
  smtpPassword: string,
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string,
): Promise<void> {
  const conn = await Deno.connectTls({ hostname: "smtp.gmail.com", port: 465 });
  const reader = conn.readable.getReader();
  const writer = conn.writable.getWriter();
  const decoder = new TextDecoder();

  // Helper to send command and read response
  const send = async (cmd: string): Promise<string> => {
    const encoder = new TextEncoder();
    await writer.write(encoder.encode(cmd + "\r\n"));
    await new Promise(r => setTimeout(r, 100));
    const { value } = await reader.read();
    return value ? decoder.decode(value).trim() : "";
  };

  // Read greeting
  const { value: greeting } = await reader.read();
  console.log("SMTP greeting:", greeting ? decoder.decode(greeting).trim() : "none");

  // EHLO
  const ehlo = await send("EHLO localhost");
  console.log("EHLO response received");

  // AUTH LOGIN
  const authResp = await send("AUTH LOGIN");
  console.log("AUTH:", authResp.substring(0, 20));

  // Username (base64)
  const userB64 = btoa(smtpUser);
  const userResp = await send(userB64);
  console.log("User resp:", userResp.substring(0, 20));

  // Password (base64)
  const passB64 = btoa(smtpPassword);
  const passResp = await send(passB64);
  console.log("Auth result:", passResp.substring(0, 30));

  if (!passResp.startsWith("235")) {
    writer.releaseLock();
    reader.releaseLock();
    conn.close();
    throw new Error("SMTP authentication failed: " + passResp);
  }

  // MAIL FROM
  await send(`MAIL FROM:<${smtpUser}>`);

  // RCPT TO
  await send(`RCPT TO:<${to}>`);

  // DATA
  const dataResp = await send("DATA");
  console.log("DATA resp:", dataResp.substring(0, 20));

  // Build MIME message with base64-encoded HTML to avoid quoted-printable issues
  const boundary = "----=_Part_" + crypto.randomUUID().replace(/-/g, "");
  const textB64 = btoa(unescape(encodeURIComponent(textBody)));
  const htmlB64 = btoa(unescape(encodeURIComponent(htmlBody)));

  const mimeMessage = [
    `From: LexuCare <${smtpUser}>`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset="utf-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    textB64,
    ``,
    `--${boundary}`,
    `Content-Type: text/html; charset="utf-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    htmlB64,
    ``,
    `--${boundary}--`,
    ``,
    `.`,
  ].join("\r\n");

  const encoder = new TextEncoder();
  await writer.write(encoder.encode(mimeMessage + "\r\n"));
  await new Promise(r => setTimeout(r, 500));
  const { value: sendResult } = await reader.read();
  const sendResp = sendResult ? decoder.decode(sendResult).trim() : "";
  console.log("Send result:", sendResp.substring(0, 40));

  if (!sendResp.startsWith("250")) {
    writer.releaseLock();
    reader.releaseLock();
    conn.close();
    throw new Error("Failed to send email: " + sendResp);
  }

  // QUIT
  await send("QUIT");
  writer.releaseLock();
  reader.releaseLock();
  conn.close();
}

// ─── Handler ──────────────────────────────────────────────────────────────────
serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SMTP_USER = Deno.env.get("SMTP_USER");
    const SMTP_PASSWORD = Deno.env.get("SMTP_PASSWORD");

    if (!SMTP_USER || !SMTP_PASSWORD) {
      throw new Error("SMTP_USER and SMTP_PASSWORD environment variables are required");
    }

    const body: BookingEmailRequest = await req.json();
    const { patientName, patientEmail, doctorName, slot, scheduledAt } = body;

    if (!patientName || !patientEmail || !doctorName || !slot || !scheduledAt) {
      throw new Error("Missing required fields: patientName, patientEmail, doctorName, slot, scheduledAt");
    }

    console.log(`Sending booking confirmation to ${patientEmail} for ${doctorName} at ${slot}`);
    console.log("[TRACE send-booking-email] payload:", JSON.stringify({
      patientName,
      patientEmail,
      doctorName,
      slot,
      scheduledAt,
      consultationType: body.consultationType,
      serviceName: body.serviceName,
      priceEur: body.priceEur,
      doctorEmail: body.doctorEmail,
      confirmationId: body.confirmationId,
      includePaymentButton: body.includePaymentButton,
      symptomsLen: (body.symptoms ?? "").length,
    }));

    const payUrl = buildPaymentUrl(body);
    console.log("[TRACE send-booking-email] payUrl:", payUrl);
    const htmlBody = buildPatientEmail(body, payUrl);
    const textBody = `Dear ${patientName},\n\nYour appointment has been scheduled with ${doctorName} (${body.consultationType}) at ${slot}.\n\nPlease pay EUR 50 to confirm: ${payUrl}\n\nLexuCare - info@lexucare.com`;
    const subject = `Your LexuCare Appointment - ${doctorName} at ${slot}`;

    await sendEmailRawSMTP(SMTP_USER, SMTP_PASSWORD, patientEmail, subject, textBody, htmlBody);

    console.log(`[TRACE send-booking-email] ✅ delivered to ${patientEmail} (confirmationId=${body.confirmationId ?? "n/a"})`);

    return new Response(
      JSON.stringify({ success: true, sentTo: patientEmail }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: unknown) {
    console.error("send-booking-email error:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
});
