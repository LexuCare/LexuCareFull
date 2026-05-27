// supabase/functions/send-appointment-summary/index.ts
//
// Triggered client-side when a Jitsi meeting ends.
// 1. Receives consultation ID + transcript from the meeting room page
// 2. Generates AI summary via GPT-4o
// 3. Sends structured summary email to both patient and doctor
// 4. Stores transcript + summary_sent_at in consultations table

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version",
};

interface SummaryRequest {
  consultationId: string;
  transcript: string;           // Full merged transcript from both parties
  patientName: string;
  patientEmail: string;
  doctorName: string;
  doctorEmail: string;
  scheduledAt: string;
  consultationType?: string;
  meetingDurationMinutes?: number;
  speakerRole?: "patient" | "doctor"; // which role submitted this transcript chunk
}

interface AISummary {
  keyPoints: string[];
  assessment: string;
  recommendations: string[];
  followUpActions: string[];
  prescriptionNotes?: string;
  urgencyLevel: "Routine" | "Follow-up Recommended" | "Urgent";
}

// ─── Call OpenAI GPT-4o to generate structured meeting summary ────────────────
async function generateSummary(
  transcript: string,
  patientName: string,
  doctorName: string,
  consultationType: string,
  apiKey: string,
): Promise<AISummary> {
  const prompt = `You are a medical AI assistant. Analyze this doctor-patient consultation transcript and extract a structured clinical summary.

Patient: ${patientName}
Doctor: ${doctorName}  
Consultation Type: ${consultationType}

TRANSCRIPT:
---
${transcript || "No transcript available — please provide a manual summary."}
---

Generate a JSON response with this exact structure:
{
  "keyPoints": ["array of 3-6 key discussion points from the consultation"],
  "assessment": "Brief clinical assessment based on what was discussed (2-3 sentences)",
  "recommendations": ["array of 3-5 specific recommendations given by the doctor"],
  "followUpActions": ["array of clear follow-up actions the patient should take"],
  "prescriptionNotes": "Any medications or treatments mentioned, or null if none",
  "urgencyLevel": "Routine" | "Follow-up Recommended" | "Urgent"
}

Return ONLY valid JSON, no markdown, no extra text.`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 1000,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Empty response from OpenAI");

  try {
    return JSON.parse(content) as AISummary;
  } catch {
    // Fallback if JSON parse fails
    return {
      keyPoints: ["Consultation completed", "Transcript was processed by AI"],
      assessment: content.substring(0, 300),
      recommendations: ["Follow up with your doctor as needed"],
      followUpActions: ["Review this summary and contact the clinic with questions"],
      urgencyLevel: "Routine",
    };
  }
}

// ─── Build patient summary email ──────────────────────────────────────────────
function buildPatientSummaryEmail(
  patientName: string,
  doctorName: string,
  consultationType: string,
  formattedDate: string,
  summary: AISummary,
  durationMin?: number,
): string {
  const urgencyColor =
    summary.urgencyLevel === "Urgent" ? "#dc2626" :
    summary.urgencyLevel === "Follow-up Recommended" ? "#f59e0b" : "#10b981";

  const keyPointsHtml = summary.keyPoints
    .map((p) => `<li style="margin:6px 0;color:#374151;font-size:14px;">${p}</li>`)
    .join("");

  const recommendationsHtml = summary.recommendations
    .map((r) => `<li style="margin:6px 0;color:#374151;font-size:14px;">${r}</li>`)
    .join("");

  const followUpHtml = summary.followUpActions
    .map((a, i) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;">
          <div style="display:flex;align-items:flex-start;gap:10px;">
            <span style="background:#3b82f6;color:white;border-radius:50%;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0;">${i + 1}</span>
            <span style="font-size:14px;color:#374151;">${a}</span>
          </div>
        </td>
      </tr>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 16px;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

<!-- HEADER -->
<tr><td style="background:linear-gradient(135deg,#1e40af 0%,#7c3aed 100%);border-radius:16px 16px 0 0;padding:36px;">
  <table width="100%" cellpadding="0" cellspacing="0"><tr>
    <td>
      <p style="color:#bfdbfe;margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">LexuCare Consultation</p>
      <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:700;">Your Meeting Summary</h1>
      <p style="color:#c4b5fd;margin:8px 0 0;font-size:13px;">AI-generated notes from your consultation</p>
    </td>
    <td align="right" style="vertical-align:top;">
      <span style="display:inline-block;background:${urgencyColor};color:white;padding:6px 14px;border-radius:20px;font-size:12px;font-weight:700;">${summary.urgencyLevel}</span>
    </td>
  </tr></table>
</td></tr>

<!-- BODY -->
<tr><td style="background:#ffffff;padding:32px;">

  <!-- Greeting -->
  <p style="font-size:16px;color:#111827;margin:0 0 24px;">Dear <strong>${patientName}</strong>,</p>
  <p style="font-size:14px;color:#6b7280;margin:0 0 28px;">Here is your AI-generated summary from your consultation with <strong>${doctorName}</strong> on <strong>${formattedDate}</strong>${durationMin ? ` (${durationMin} minutes)` : ""}.</p>

  <!-- Appointment Info -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;border-radius:10px;padding:16px 20px;margin-bottom:28px;">
    <tr><td style="padding:4px 0;font-size:13px;color:#6b7280;width:130px;">Doctor</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#111827;">${doctorName}</td></tr>
    <tr><td style="padding:4px 0;font-size:13px;color:#6b7280;">Consultation</td><td style="padding:4px 0;font-size:13px;color:#374151;">${consultationType}</td></tr>
    <tr><td style="padding:4px 0;font-size:13px;color:#6b7280;">Date</td><td style="padding:4px 0;font-size:13px;color:#374151;">${formattedDate}</td></tr>
  </table>

  <!-- Key Points -->
  <h2 style="margin:0 0 12px;font-size:15px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">📋 Key Discussion Points</h2>
  <ul style="margin:0 0 28px;padding-left:20px;">${keyPointsHtml}</ul>

  <!-- Assessment -->
  <h2 style="margin:0 0 12px;font-size:15px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">🔍 Assessment</h2>
  <div style="background:#eff6ff;border-left:4px solid #3b82f6;border-radius:0 8px 8px 0;padding:16px 18px;margin-bottom:28px;">
    <p style="margin:0;font-size:14px;color:#1e40af;line-height:1.7;">${summary.assessment}</p>
  </div>

  <!-- Recommendations -->
  <h2 style="margin:0 0 12px;font-size:15px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">💊 Doctor's Recommendations</h2>
  <ul style="margin:0 0 28px;padding-left:20px;">${recommendationsHtml}</ul>

  ${summary.prescriptionNotes ? `
  <!-- Prescription Notes -->
  <h2 style="margin:0 0 12px;font-size:15px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">📝 Prescription / Treatment Notes</h2>
  <div style="background:#fef3c7;border-left:4px solid #f59e0b;border-radius:0 8px 8px 0;padding:16px 18px;margin-bottom:28px;">
    <p style="margin:0;font-size:14px;color:#92400e;line-height:1.6;">${summary.prescriptionNotes}</p>
  </div>` : ""}

  <!-- Follow-up Actions -->
  <h2 style="margin:0 0 12px;font-size:15px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">✅ Your Follow-Up Actions</h2>
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">${followUpHtml}</table>

  <!-- Disclaimer -->
  <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:14px 16px;margin-bottom:8px;">
    <p style="margin:0;font-size:12px;color:#991b1b;">⚠️ <strong>Important:</strong> This summary was generated by AI from the consultation recording. Always follow your doctor's direct advice. If symptoms worsen, contact a medical professional immediately.</p>
  </div>

</td></tr>

<!-- FOOTER -->
<tr><td style="background:#1e293b;border-radius:0 0 16px 16px;padding:20px 32px;text-align:center;">
  <p style="color:#94a3b8;margin:0;font-size:13px;">LexuCare — Your Health, Our Priority</p>
  <p style="color:#64748b;margin:6px 0 0;font-size:12px;">Continental Structures SIA | Lastadijas iela 12-k-3, Riga, LV-1050 | info@lexucare.com</p>
  <p style="color:#475569;margin:6px 0 0;font-size:11px;">To reschedule or contact support: <a href="mailto:info@lexucare.com" style="color:#60a5fa;">info@lexucare.com</a></p>
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

// ─── Build doctor summary email ───────────────────────────────────────────────
function buildDoctorSummaryEmail(
  doctorName: string,
  patientName: string,
  patientEmail: string,
  consultationType: string,
  formattedDate: string,
  summary: AISummary,
  transcript: string,
  durationMin?: number,
): string {
  const urgencyColor =
    summary.urgencyLevel === "Urgent" ? "#dc2626" :
    summary.urgencyLevel === "Follow-up Recommended" ? "#f59e0b" : "#059669";

  const keyPointsHtml = summary.keyPoints
    .map((p) => `<li style="margin:6px 0;color:#374151;font-size:14px;">${p}</li>`)
    .join("");

  const recommendationsHtml = summary.recommendations
    .map((r) => `<li style="margin:6px 0;color:#374151;font-size:14px;">${r}</li>`)
    .join("");

  const followUpHtml = summary.followUpActions
    .map((a) => `<li style="margin:6px 0;color:#374151;font-size:14px;">${a}</li>`)
    .join("");

  // Truncate transcript for email  
  const truncatedTranscript = transcript && transcript.length > 2000
    ? transcript.substring(0, 2000) + "\n\n[Transcript truncated — full version stored in patient record]"
    : (transcript || "No transcript captured.");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 16px;">
<tr><td align="center">
<table width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;">

<!-- HEADER -->
<tr><td style="background:linear-gradient(135deg,#0f172a 0%,#1e40af 100%);border-radius:16px 16px 0 0;padding:36px;">
  <table width="100%" cellpadding="0" cellspacing="0"><tr>
    <td>
      <p style="color:#94a3b8;margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">LexuCare Doctor Portal</p>
      <h1 style="color:#ffffff;margin:0;font-size:24px;font-weight:700;">Post-Consultation Clinical Summary</h1>
      <p style="color:#93c5fd;margin:8px 0 0;font-size:13px;">AI-generated from consultation recording</p>
    </td>
    <td align="right" style="vertical-align:top;">
      <span style="display:inline-block;background:${urgencyColor};color:white;padding:6px 16px;border-radius:20px;font-size:12px;font-weight:700;">${summary.urgencyLevel}</span>
    </td>
  </tr></table>
</td></tr>

<!-- BODY -->
<tr><td style="background:#ffffff;padding:32px;">

  <p style="font-size:16px;color:#111827;margin:0 0 24px;">Dear <strong>Dr. ${doctorName.replace(/^Dr\.\s*/i, "")}</strong>,</p>
  <p style="font-size:14px;color:#6b7280;margin:0 0 28px;">Below is the AI-generated clinical summary for your consultation with <strong>${patientName}</strong> on ${formattedDate}${durationMin ? ` (${durationMin} minutes)` : ""}. The full transcript is also included below for your records.</p>

  <!-- Patient Info -->
  <h2 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">Patient Information</h2>
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border-radius:8px;padding:14px 18px;margin-bottom:28px;">
    <tr><td style="padding:4px 0;font-size:13px;color:#6b7280;width:130px;">Name</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#111827;">${patientName}</td></tr>
    <tr><td style="padding:4px 0;font-size:13px;color:#6b7280;">Email</td><td style="padding:4px 0;font-size:13px;color:#374151;">${patientEmail}</td></tr>
    <tr><td style="padding:4px 0;font-size:13px;color:#6b7280;">Consultation</td><td style="padding:4px 0;font-size:13px;color:#374151;">${consultationType}</td></tr>
    <tr><td style="padding:4px 0;font-size:13px;color:#6b7280;">Date</td><td style="padding:4px 0;font-size:13px;color:#374151;">${formattedDate}</td></tr>
  </table>

  <!-- Key Points -->
  <h2 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">📋 Key Discussion Points</h2>
  <ul style="margin:0 0 24px;padding-left:20px;">${keyPointsHtml}</ul>

  <!-- Assessment -->
  <h2 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">🔍 Clinical Assessment</h2>
  <div style="background:#eff6ff;border-left:4px solid #3b82f6;border-radius:0 8px 8px 0;padding:16px 18px;margin-bottom:24px;">
    <p style="margin:0;font-size:14px;color:#1e3a8a;line-height:1.7;">${summary.assessment}</p>
  </div>

  <!-- Recommendations -->
  <h2 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">💊 Recommendations Given</h2>
  <ul style="margin:0 0 24px;padding-left:20px;">${recommendationsHtml}</ul>

  ${summary.prescriptionNotes ? `
  <h2 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">📝 Prescription / Treatment Notes</h2>
  <div style="background:#fef3c7;border-left:4px solid #f59e0b;border-radius:0 8px 8px 0;padding:16px 18px;margin-bottom:24px;">
    <p style="margin:0;font-size:14px;color:#78350f;">${summary.prescriptionNotes}</p>
  </div>` : ""}

  <!-- Follow-up -->
  <h2 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:8px;">✅ Patient Follow-Up Actions</h2>
  <ul style="margin:0 0 28px;padding-left:20px;">${followUpHtml}</ul>

  <!-- Transcript -->
  <h2 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #e5e7eb;padding-bottom:8px;">🎙️ Consultation Transcript</h2>
  <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;padding:16px 18px;margin-bottom:8px;max-height:300px;overflow:hidden;">
    <pre style="margin:0;font-family:monospace;font-size:12px;color:#374151;white-space:pre-wrap;line-height:1.6;">${truncatedTranscript}</pre>
  </div>
  <p style="font-size:11px;color:#9ca3af;margin:6px 0 0;">This summary and transcript have been stored securely in the patient's consultation record.</p>

</td></tr>

<!-- FOOTER -->
<tr><td style="background:#0f172a;border-radius:0 0 16px 16px;padding:20px 32px;text-align:center;">
  <p style="color:#94a3b8;margin:0;font-size:13px;">LexuCare Doctor Portal</p>
  <p style="color:#64748b;margin:6px 0 0;font-size:12px;">Continental Structures SIA | Lastadijas iela 12-k-3, Riga, LV-1050 | info@lexucare.com</p>
  <p style="color:#475569;margin:6px 0 0;font-size:11px;"><em>This email is confidential and intended for the named doctor only.</em></p>
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

// ─── Raw SMTP sender ──────────────────────────────────────────────────────────
async function sendEmailRawSMTP(
  smtpUser: string, smtpPassword: string,
  to: string, subject: string,
  textBody: string, htmlBody: string,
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
  await send("DATA");

  const altBoundary = "----=_Alt_" + crypto.randomUUID().replace(/-/g, "");
  const textB64 = btoa(unescape(encodeURIComponent(textBody)));
  const htmlB64 = btoa(unescape(encodeURIComponent(htmlBody)));

  const headers = [
    `From: LexuCare <${smtpUser}>`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
  ];

  const mimeBody = [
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
    const SMTP_USER     = Deno.env.get("SMTP_USER");
    const SMTP_PASSWORD = Deno.env.get("SMTP_PASSWORD");
    const OPENAI_KEY    = Deno.env.get("OPENAI_API_KEY");
    const SUPABASE_URL  = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!SMTP_USER || !SMTP_PASSWORD) throw new Error("SMTP credentials not configured");
    if (!OPENAI_KEY) throw new Error("OPENAI_API_KEY not configured");

    const body: SummaryRequest = await req.json();
    const {
      consultationId, transcript, patientName, patientEmail,
      doctorName, doctorEmail, scheduledAt,
      consultationType = "General Consultation",
      meetingDurationMinutes,
    } = body;

    if (!consultationId || !patientName || !patientEmail || !doctorName || !scheduledAt) {
      throw new Error("Missing required fields");
    }

    console.log(`Generating summary for consultation ${consultationId} — ${patientName} with ${doctorName}`);

    const formattedDate = new Date(scheduledAt).toLocaleString("en-US", {
      weekday: "long", year: "numeric", month: "long",
      day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
    });

    // 1. Generate AI summary
    const summary = await generateSummary(
      transcript, patientName, doctorName, consultationType, OPENAI_KEY,
    );
    console.log("AI summary generated — urgency:", summary.urgencyLevel);

    // 2. Store transcript + summary_sent_at in database
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
    const { error: dbError } = await supabase
      .from("consultations")
      .update({
        transcript: transcript || "",
        meeting_notes: JSON.stringify(summary),
        summary_sent_at: new Date().toISOString(),
        status: "completed",
      })
      .eq("id", consultationId);

    if (dbError) {
      console.error("DB update error (non-fatal):", dbError);
    }

    // 3. Send patient summary email
    const patientHtml = buildPatientSummaryEmail(
      patientName, doctorName, consultationType, formattedDate, summary, meetingDurationMinutes,
    );
    await sendEmailRawSMTP(
      SMTP_USER, SMTP_PASSWORD, patientEmail,
      `Your Consultation Summary — ${doctorName} | LexuCare`,
      `Your consultation summary with ${doctorName} on ${formattedDate}. Key findings: ${summary.assessment}`,
      patientHtml,
    );
    console.log(`Patient summary email sent to ${patientEmail}`);

    // 4. Send doctor summary email
    const resolvedDoctorEmail = doctorEmail || "info@lexucare.com";
    const doctorHtml = buildDoctorSummaryEmail(
      doctorName, patientName, patientEmail,
      consultationType, formattedDate, summary, transcript || "", meetingDurationMinutes,
    );
    await sendEmailRawSMTP(
      SMTP_USER, SMTP_PASSWORD, resolvedDoctorEmail,
      `Post-Consultation Summary — ${patientName} | LexuCare`,
      `Clinical summary for ${patientName}. Urgency: ${summary.urgencyLevel}. Assessment: ${summary.assessment}`,
      doctorHtml,
    );
    console.log(`Doctor summary email sent to ${resolvedDoctorEmail}`);

    return new Response(
      JSON.stringify({
        success: true,
        message: "Summary emails sent to patient and doctor",
        urgencyLevel: summary.urgencyLevel,
        patientEmailSentTo: patientEmail,
        doctorEmailSentTo: resolvedDoctorEmail,
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  } catch (error: unknown) {
    console.error("send-appointment-summary error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  }
});
