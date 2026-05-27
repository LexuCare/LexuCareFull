// supabase/functions/send-meeting-link-email/index.ts
//
// Called from verify-payment after Stripe confirms payment.
// Generates a unique per-appointment Jitsi meeting link.
// Uses raw SMTP with base64 encoding to avoid quoted-printable issues.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface MeetingLinkEmailRequest {
  patientName: string;
  patientEmail: string;
  doctorName: string;
  doctorEmail?: string;
  scheduledAt: string;
  slot?: string;
  consultationType?: string;
  symptoms?: string;
  patientPhone?: string;
  conversationTranscript?: string;
  conversationLanguage?: string;
  hasVisualCapture?: boolean;
  patientImageBase64?: string;
  imageCount?: number;
  visualFindings?: string;
  bookingSessionId?: string;
  consultationId?: string;
}

// Generate a unique, private Jitsi room per appointment
function generateJitsiLink(bookingId?: string): string {
  // Use booking ID if provided, otherwise generate a UUID-based room
  const roomSuffix = bookingId
    ? bookingId.replace(/-/g, "").substring(0, 16)
    : crypto.randomUUID().replace(/-/g, "").substring(0, 16);
  return `https://meet.jit.si/lexucare-${roomSuffix}`;
}

// ─── Lightweight patient confirmation PDF ────────────────────────────────────
function buildPatientConfirmationPdf(
  patientName: string, doctorName: string, consultationType: string,
  formattedDate: string, slot: string, patientPhone: string, meetingLink: string
): string {
  const lines: string[] = [
    "LexuCare — Appointment Confirmation",
    "Continental Structures SIA | Lastadijas iela 12-k-3, Riga, LV-1050",
    "", "--------------------------------------", "",
    `Patient Name   : ${patientName}`,
    `Phone          : ${patientPhone || "N/A"}`,
    "", `Doctor         : ${doctorName}`,
    `Specialty      : ${consultationType}`,
    `Date & Time    : ${formattedDate}`,
    `Slot           : ${slot || "See appointment details"}`,
    "", "--------------------------------------", "",
    "Meeting Link:", meetingLink,
    "", "--------------------------------------", "",
    "Before your appointment:",
    "- Find a quiet, well-lit space",
    "- Test your camera and microphone",
    "- Have a list of your symptoms ready",
    "- Join 5 minutes early",
    "", "To reschedule or cancel: info@lexucare.com",
    "Web: https://lexuhealth.com",
  ];

  const pageText = lines
    .map((line, i) => `BT /F1 10 Tf 50 ${750 - i * 18} Td (${line.replace(/[()\\]/g, "\\$&")}) Tj ET`)
    .join("\n");

  const bodyObj = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  const pagesObj = `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`;
  const pageObj = `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n`;
  const contentObj = `4 0 obj\n<< /Length ${pageText.length} >>\nstream\n${pageText}\nendstream\nendobj\n`;
  const fontObj = `5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;

  const header = `%PDF-1.4\n`;
  const body = bodyObj + pagesObj + pageObj + contentObj + fontObj;
  const xrefOffset = header.length + body.length;
  const xref = `xref\n0 6\n0000000000 65535 f \n${String(header.length).padStart(10, "0")} 00000 n \n${String(header.length + bodyObj.length).padStart(10, "0")} 00000 n \n${String(header.length + bodyObj.length + pagesObj.length).padStart(10, "0")} 00000 n \n${String(header.length + bodyObj.length + pagesObj.length + pageObj.length).padStart(10, "0")} 00000 n \n${String(header.length + bodyObj.length + pagesObj.length + pageObj.length + contentObj.length).padStart(10, "0")} 00000 n \n`;
  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const pdfString = header + body + xref + trailer;
  const encoder = new TextEncoder();
  const bytes = encoder.encode(pdfString);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

// ─── Email HTML builders ─────────────────────────────────────────────────────
const buildPatientEmail = (patientName: string, doctorName: string, consultationType: string, formattedDate: string, meetingLink: string): string =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:1.6;color:#333;max-width:600px;margin:0 auto;padding:20px"><div style="background:#10b981;padding:30px;border-radius:12px 12px 0 0;text-align:center"><h1 style="color:white;margin:0;font-size:24px">Payment Confirmed!</h1></div><div style="background:#f9fafb;padding:30px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb;border-top:none"><p style="font-size:16px;margin-bottom:20px">Dear ${patientName},</p><p style="font-size:15px;margin-bottom:20px">Your payment has been received and your appointment is confirmed. Your <strong>appointment confirmation is attached as a PDF</strong>.</p><div style="background:white;padding:20px;border-radius:8px;border:1px solid #e5e7eb;margin:20px 0"><h3 style="margin:0 0 15px;color:#10b981">Appointment Details</h3><p style="margin:8px 0"><strong>Doctor:</strong> ${doctorName}</p><p style="margin:8px 0"><strong>Type:</strong> ${consultationType}</p><p style="margin:8px 0"><strong>Date and Time:</strong> ${formattedDate}</p></div><div style="background:#dbeafe;padding:20px;border-radius:8px;border:1px solid #3b82f6;margin:20px 0;text-align:center"><h3 style="margin:0 0 10px;color:#1d4ed8">Your Meeting Link</h3><a href="${meetingLink}" style="display:inline-block;background:#3b82f6;color:white;padding:14px 28px;text-decoration:none;border-radius:8px;font-weight:bold;font-size:16px">Join Meeting</a><p style="margin:15px 0 0;color:#6b7280;font-size:12px">${meetingLink}</p></div><div style="background:#fef3c7;padding:15px;border-radius:8px;border:1px solid #f59e0b;margin:20px 0"><p style="margin:0 0 8px;color:#92400e;font-weight:bold">Before your appointment:</p><p style="margin:4px 0;color:#92400e;font-size:14px">- Find a quiet, well-lit space</p><p style="margin:4px 0;color:#92400e;font-size:14px">- Test your camera and microphone</p><p style="margin:4px 0;color:#92400e;font-size:14px">- Have your symptoms list ready</p><p style="margin:4px 0;color:#92400e;font-size:14px">- Join 5 minutes early</p></div><p style="font-size:13px;color:#6b7280">To reschedule, contact us at least 24 hours in advance: <a href="mailto:info@lexucare.com" style="color:#3b82f6;">info@lexucare.com</a></p><div style="margin-top:30px;padding-top:20px;border-top:1px solid #e5e7eb;text-align:center"><p style="font-size:13px;color:#6b7280;margin:0">LexuCare - Your Health, Our Priority</p><p style="font-size:12px;color:#9ca3af;margin:5px 0">Continental Structures SIA | Lastadijas iela 12-k-3, Riga, LV-1050</p></div></div></body></html>`;

const buildDoctorMeetingEmail = (doctorName: string, patientName: string, patientEmail: string, consultationType: string, formattedDate: string, meetingLink: string): string =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:1.6;color:#333;max-width:600px;margin:0 auto;padding:20px"><div style="background:#3b82f6;padding:30px;border-radius:12px 12px 0 0;text-align:center"><h1 style="color:white;margin:0;font-size:24px">Appointment Confirmed</h1></div><div style="background:#f9fafb;padding:30px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb;border-top:none"><p style="font-size:16px;margin-bottom:20px">Dear Dr. ${doctorName.replace("Dr. ", "")},</p><p style="font-size:15px;margin-bottom:20px">A patient has completed payment. The full clinical report will arrive in a separate email.</p><div style="background:white;padding:20px;border-radius:8px;border:1px solid #e5e7eb;margin:20px 0"><h3 style="margin:0 0 15px;color:#3b82f6">Patient Details</h3><p style="margin:8px 0"><strong>Patient:</strong> ${patientName}</p><p style="margin:8px 0"><strong>Email:</strong> ${patientEmail}</p><p style="margin:8px 0"><strong>Type:</strong> ${consultationType}</p><p style="margin:8px 0"><strong>Date and Time:</strong> ${formattedDate}</p></div><div style="background:#dbeafe;padding:20px;border-radius:8px;border:1px solid #3b82f6;margin:20px 0;text-align:center"><h3 style="margin:0 0 10px;color:#1d4ed8">Meeting Link</h3><a href="${meetingLink}" style="display:inline-block;background:#3b82f6;color:white;padding:14px 28px;text-decoration:none;border-radius:8px;font-weight:bold;font-size:16px">Join Meeting</a><p style="margin:15px 0 0;color:#6b7280;font-size:12px">${meetingLink}</p></div><div style="margin-top:30px;padding-top:20px;border-top:1px solid #e5e7eb;text-align:center"><p style="font-size:13px;color:#6b7280;margin:0">LexuCare Doctor Portal</p></div></div></body></html>`;

// ─── Raw SMTP with base64 encoding ───────────────────────────────────────────
async function sendEmailRawSMTP(
  smtpUser: string, smtpPassword: string,
  to: string, cc: string | undefined,
  subject: string, textBody: string, htmlBody: string,
  attachment?: { filename: string; contentBase64: string; contentType: string },
): Promise<void> {
  const conn = await Deno.connectTls({ hostname: "smtp.gmail.com", port: 465 });
  const reader = conn.readable.getReader();
  const writer = conn.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const send = async (cmd: string): Promise<string> => {
    await writer.write(encoder.encode(cmd + "\r\n"));
    await new Promise(r => setTimeout(r, 150));
    const { value } = await reader.read();
    return value ? decoder.decode(value).trim() : "";
  };

  // Greeting
  const { value: greet } = await reader.read();
  console.log("SMTP greeting:", greet ? decoder.decode(greet).substring(0, 40) : "none");

  await send("EHLO localhost");
  await send("AUTH LOGIN");
  await send(btoa(smtpUser));
  const authResult = await send(btoa(smtpPassword));
  if (!authResult.startsWith("235")) {
    writer.releaseLock(); reader.releaseLock(); conn.close();
    throw new Error("SMTP auth failed: " + authResult);
  }

  await send(`MAIL FROM:<${smtpUser}>`);
  await send(`RCPT TO:<${to}>`);
  if (cc) await send(`RCPT TO:<${cc}>`);
  await send("DATA");

  const mixedBoundary = "----=_Mixed_" + crypto.randomUUID().replace(/-/g, "");
  const altBoundary = "----=_Alt_" + crypto.randomUUID().replace(/-/g, "");

  const textB64 = btoa(unescape(encodeURIComponent(textBody)));
  const htmlB64 = btoa(unescape(encodeURIComponent(htmlBody)));

  const headers = [
    `From: LexuCare <${smtpUser}>`,
    `To: ${to}`,
    ...(cc ? [`Cc: ${cc}`] : []),
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
  ];

  let mimeBody: string;

  if (attachment) {
    headers.push(`Content-Type: multipart/mixed; boundary="${mixedBoundary}"`);
    mimeBody = [
      `--${mixedBoundary}`,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      ``,
      `--${altBoundary}`,
      `Content-Type: text/plain; charset="utf-8"`,
      `Content-Transfer-Encoding: base64`,
      ``, textB64, ``,
      `--${altBoundary}`,
      `Content-Type: text/html; charset="utf-8"`,
      `Content-Transfer-Encoding: base64`,
      ``, htmlB64, ``,
      `--${altBoundary}--`,
      ``,
      `--${mixedBoundary}`,
      `Content-Type: ${attachment.contentType}; name="${attachment.filename}"`,
      `Content-Disposition: attachment; filename="${attachment.filename}"`,
      `Content-Transfer-Encoding: base64`,
      ``, attachment.contentBase64, ``,
      `--${mixedBoundary}--`,
    ].join("\r\n");
  } else {
    headers.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
    mimeBody = [
      `--${altBoundary}`,
      `Content-Type: text/plain; charset="utf-8"`,
      `Content-Transfer-Encoding: base64`,
      ``, textB64, ``,
      `--${altBoundary}`,
      `Content-Type: text/html; charset="utf-8"`,
      `Content-Transfer-Encoding: base64`,
      ``, htmlB64, ``,
      `--${altBoundary}--`,
    ].join("\r\n");
  }

  const fullMessage = headers.join("\r\n") + "\r\n\r\n" + mimeBody + "\r\n.\r\n";
  await writer.write(encoder.encode(fullMessage));
  await new Promise(r => setTimeout(r, 500));
  const { value: sendResult } = await reader.read();
  const sendResp = sendResult ? decoder.decode(sendResult).trim() : "";
  console.log("Send result:", sendResp.substring(0, 40));

  if (!sendResp.startsWith("250")) {
    writer.releaseLock(); reader.releaseLock(); conn.close();
    throw new Error("Failed to send email: " + sendResp);
  }

  await send("QUIT");
  writer.releaseLock(); reader.releaseLock(); conn.close();
}

// ─── Handler ──────────────────────────────────────────────────────────────────
serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SMTP_USER = Deno.env.get("SMTP_USER");
    const SMTP_PASSWORD = Deno.env.get("SMTP_PASSWORD");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!SMTP_USER || !SMTP_PASSWORD) throw new Error("SMTP credentials not configured");

    const payload: MeetingLinkEmailRequest = await req.json();
    const {
      patientName, patientEmail, doctorName, doctorEmail, scheduledAt,
      consultationType = "General Consultation",
      slot = "See appointment details",
      symptoms = "", patientPhone = "",
      conversationTranscript, conversationLanguage,
      hasVisualCapture, patientImageBase64, imageCount, visualFindings,
      bookingSessionId, consultationId,
    } = payload;

    if (!patientName || !patientEmail || !doctorName || !scheduledAt) {
      throw new Error("Missing required fields");
    }

    // Generate a unique Jitsi meeting link for this appointment
    const MEETING_LINK = generateJitsiLink(bookingSessionId || consultationId);
    console.log(`Generated Jitsi meeting link: ${MEETING_LINK}`);

    // Persist meeting link to DB (both booking_sessions and consultations)
    if (SUPABASE_URL && SUPABASE_KEY) {
      const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
      if (bookingSessionId) {
        await supabase
          .from("booking_sessions")
          .update({ meeting_link: MEETING_LINK })
          .eq("id", bookingSessionId);
      }
      if (consultationId) {
        await supabase
          .from("consultations")
          .update({ meeting_link: MEETING_LINK })
          .eq("id", consultationId);
      }
    }

    const formattedDate = new Date(scheduledAt).toLocaleString("en-US", {
      weekday: "long", year: "numeric", month: "long",
      day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
    });

    // Build patient PDF attachment
    const patientPdfBase64 = buildPatientConfirmationPdf(
      patientName, doctorName, consultationType, formattedDate, slot, patientPhone, MEETING_LINK
    );

    // 1. Send patient email with attachment
    await sendEmailRawSMTP(
      SMTP_USER, SMTP_PASSWORD,
      patientEmail, "info@lexucare.com",
      `Payment Confirmed - Your Meeting Link | LexuCare`,
      `Your payment is confirmed. Join your consultation: ${MEETING_LINK}`,
      buildPatientEmail(patientName, doctorName, consultationType, formattedDate, MEETING_LINK),
      {
        filename: `LexuCare_Appointment_${patientName.replace(/\s+/g, "_")}.pdf`,
        contentBase64: patientPdfBase64,
        contentType: "application/pdf",
      },
    );
    console.log(`Patient meeting email sent to ${patientEmail}`);

    // 2. Send doctor email (no attachment - report comes separately)
    const resolvedDoctorEmail = doctorEmail || "info@lexucare.com";
    await sendEmailRawSMTP(
      SMTP_USER, SMTP_PASSWORD,
      resolvedDoctorEmail, undefined,
      `Appointment Confirmed - ${patientName} | LexuCare`,
      `Patient ${patientName} has confirmed. Meeting: ${MEETING_LINK}`,
      buildDoctorMeetingEmail(doctorName, patientName, patientEmail, consultationType, formattedDate, MEETING_LINK),
    );
    console.log(`Doctor meeting email sent to ${resolvedDoctorEmail}`);

    // 3. Trigger send-doctor-report async
    if (SUPABASE_URL && SUPABASE_KEY) {
      fetch(`${SUPABASE_URL}/functions/v1/send-doctor-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
        body: JSON.stringify({
          patientName, patientEmail, patientPhone, doctorName,
          doctorSpecialty: consultationType, doctorEmail: resolvedDoctorEmail,
          scheduledAt, slot, symptoms,
          conversationTranscript: conversationTranscript ?? "",
          conversationLanguage: conversationLanguage ?? "en",
          hasVisualCapture: hasVisualCapture ?? false,
          patientImageBase64: patientImageBase64 ?? null,
          imageCount: imageCount ?? 0,
          visualFindings: visualFindings ?? "",
          meetingLink: MEETING_LINK,
        }),
      }).then((r) => r.json())
        .then((d) => console.log("send-doctor-report result:", d))
        .catch((e) => console.error("send-doctor-report trigger error:", e));
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Meeting link emails sent; doctor report triggered",
        meetingLink: MEETING_LINK,
        doctorEmailSentTo: resolvedDoctorEmail,
        jitsiLink: MEETING_LINK,
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  } catch (error: unknown) {
    console.error("send-meeting-link-email error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  }
});
