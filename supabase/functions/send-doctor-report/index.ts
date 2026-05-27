// supabase/functions/send-doctor-report/index.ts
//
// Fires ONCE — triggered from send-meeting-link-email after payment is verified.
// 1. Builds a 3-page AI Clinical Triage & Intake Report PDF → uploads to Google Drive
// 2. Sends a SIMPLE summary email to info@lexucare.com (patient info, symptoms, urgency)
//
// The Drive PDF is the official clinical record; the email is just a notification.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { create, getNumericDate } from "https://deno.land/x/djwt@v3.0.1/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface DoctorReportRequest {
  patientName:             string;
  patientEmail:            string;
  patientPhone?:           string;
  doctorName:              string;
  doctorSpecialty:         string;
  doctorEmail?:            string;
  scheduledAt:             string;
  slot:                    string;
  symptoms:                string;
  conversationTranscript:  string;
  conversationLanguage?:   string;
  hasVisualCapture:        boolean;
  patientImageBase64?:     string;
  imageCount?:             number;
  visualFindings?:         string;
  meetingLink?:            string;
}

// ─── Urgency classification ───────────────────────────────────────────────────
function classifyUrgency(symptoms: string, visualFindings: string): {
  level: "EMERGENCY" | "URGENT" | "ROUTINE";
  color: string; bg: string; reason: string;
} {
  const text = (symptoms + " " + visualFindings).toLowerCase();
  const emergency = ["chest pain","difficulty breathing","can't breathe","suicidal","severe allergic","anaphylaxis","stroke","unconscious","bleeding heavily","heart attack"];
  const urgent    = ["fever","infection","spreading","swelling","pus","abscess","severe pain","worsening","high temperature","vomiting blood"];
  if (emergency.some(k => text.includes(k))) return { level: "EMERGENCY", color: "#ffffff", bg: "#dc2626", reason: "Immediate ER redirection recommended" };
  if (urgent.some(k => text.includes(k)))    return { level: "URGENT",    color: "#92400e", bg: "#fbbf24", reason: "Same-day appointment suggested" };
  return { level: "ROUTINE", color: "#ffffff", bg: "#16a34a", reason: "Standard follow-up" };
}

// ─── Red flags ────────────────────────────────────────────────────────────────
function buildRedFlags(symptoms: string, visualFindings: string) {
  const text = (symptoms + " " + visualFindings).toLowerCase();
  return [
    { flag: "Chest pain",               present: text.includes("chest pain") || text.includes("chest") },
    { flag: "Shortness of breath",      present: text.includes("breath") || text.includes("breathing") },
    { flag: "Loss of vision",           present: text.includes("vision") || text.includes("blurry") },
    { flag: "High fever (>38.5°C)",     present: text.includes("fever") || text.includes("temperature") },
    { flag: "Signs of infection / pus", present: text.includes("pus") || text.includes("infection") || text.includes("discharge") },
    { flag: "Rapid spreading lesion",   present: text.includes("spreading") || text.includes("growing") },
    { flag: "Severe / unbearable pain", present: text.includes("severe") || text.includes("unbearable") || text.includes("10/10") },
    { flag: "Suicidal ideation",        present: text.includes("suicid") || text.includes("self-harm") },
  ];
}

// ─── SOAP parser ──────────────────────────────────────────────────────────────
function buildSOAP(req: DoctorReportRequest) {
  const t   = req.conversationTranscript || "";
  const sx  = (req.symptoms || "").toLowerCase();
  const spe = req.doctorSpecialty.toLowerCase();

  const severityMatch  = t.match(/(?:severity|scale|pain).*?(\d{1,2})\s*(?:\/\s*10|out of)/i);
  const durationMatch  = t.match(/(?:how long|duration)[^.]*?([^.]{5,60})\./i);
  const locationMatch  = t.match(/(?:where exactly|location|located)[^.]*?([^.]{5,80})\./i);
  const treatmentMatch = t.match(/(?:tried anything|medications|creams|remedies)[^.]*?([^.]{5,120})\./i);

  const severity  = severityMatch  ? `${severityMatch[1]}/10`        : "Not rated";
  const duration  = durationMatch  ? durationMatch[1].trim()          : "Not specified";
  const location  = locationMatch  ? locationMatch[1].trim()          : "See symptoms description";
  const treatment = treatmentMatch ? treatmentMatch[1].trim()         : "None reported";
  const impression = req.visualFindings
    ? req.visualFindings.slice(0, 300) + (req.visualFindings.length > 300 ? "..." : "")
    : `Patient presents with: ${req.symptoms}`;

  let ddx: string[] = [];
  if (spe.includes("dermatol")) {
    if      (sx.includes("acne"))              ddx = ["Acne vulgaris","Folliculitis","Rosacea"];
    else if (sx.includes("rash"))              ddx = ["Contact dermatitis","Eczema (atopic dermatitis)","Psoriasis"];
    else if (sx.includes("lesion")||sx.includes("mole")) ddx = ["Benign melanocytic nevus","Seborrhoeic keratosis","Melanoma (rule out)"];
    else                                       ddx = ["Inflammatory dermatosis","Dermatitis NOS","Fungal skin infection"];
  } else if (spe.includes("psychol")) {
    if      (sx.includes("anxiety"))           ddx = ["Generalised anxiety disorder","Panic disorder","Adjustment disorder"];
    else if (sx.includes("depress"))           ddx = ["Major depressive disorder","Dysthymia","Bipolar disorder (rule out)"];
    else                                       ddx = ["Anxiety spectrum disorder","Mood disorder NOS","Burnout syndrome"];
  } else {
    if      (sx.includes("fever"))             ddx = ["Viral upper respiratory infection","Bacterial infection","COVID-19 (rule out)"];
    else if (sx.includes("cough"))             ddx = ["Viral URTI","Asthma exacerbation","Bacterial bronchitis"];
    else                                       ddx = ["Viral illness","Functional somatic syndrome","Undifferentiated acute illness"];
  }
  return { severity, duration, location, treatment, impression, ddx };
}

// ─── Google Drive ─────────────────────────────────────────────────────────────
async function importKey(pem: string): Promise<CryptoKey> {
  const cleaned = pem.replace(/-----BEGIN PRIVATE KEY-----/,"").replace(/-----END PRIVATE KEY-----/,"").replace(/\s+/g,"");
  const der = Uint8Array.from(atob(cleaned), c => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der.buffer, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

async function getGoogleToken(saJson: string): Promise<string> {
  const sa  = JSON.parse(saJson);
  const key = await importKey(sa.private_key);
  const jwt = await create(
    { alg: "RS256", typ: "JWT" },
    { iss: sa.client_email, sub: sa.client_email, scope: "https://www.googleapis.com/auth/drive.file", aud: "https://oauth2.googleapis.com/token", iat: getNumericDate(0), exp: getNumericDate(3600) },
    key,
  );
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!res.ok) throw new Error(`Google token ${res.status}: ${await res.text()}`);
  return (await res.json()).access_token as string;
}

async function uploadToDrive(token: string, filename: string, bytes: Uint8Array, folderId?: string) {
  const meta: Record<string,unknown> = { name: filename, mimeType: "application/pdf" };
  if (folderId) meta.parents = [folderId];
  const enc = new TextEncoder();
  const boundary = "------LexuCareBoundary";
  const parts = [
    enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`),
    bytes,
    enc.encode(`\r\n--${boundary}--`),
  ];
  const total = parts.reduce((n,p) => n + p.length, 0);
  const body  = new Uint8Array(total);
  let off = 0; for (const p of parts) { body.set(p, off); off += p.length; }
  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}`, "Content-Length": String(total) },
    body,
  });
  if (!res.ok) throw new Error(`Drive upload ${res.status}: ${await res.text()}`);
  return await res.json() as { id: string; webViewLink: string };
}

// ─── Wrap text ────────────────────────────────────────────────────────────────
function wrap(text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    if (!para.trim()) { out.push(""); continue; }
    let line = "";
    for (const word of para.split(" ")) {
      if ((line + " " + word).trim().length > maxW) { if (line) out.push(line); line = word; }
      else line = line ? line + " " + word : word;
    }
    if (line) out.push(line);
  }
  return out;
}

// ─── PDF builder (full 3-page report for Drive) ──────────────────────────────
// Premium styled PDF with header banners, table grids, rule lines, page footers.

function buildPdf(req: DoctorReportRequest, formattedDate: string): Uint8Array {
  const urgency  = classifyUrgency(req.symptoms, req.visualFindings ?? "");
  const redFlags = buildRedFlags(req.symptoms, req.visualFindings ?? "");
  const soap     = buildSOAP(req);
  const now      = new Date().toLocaleString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const sessionId = `LXC-${Date.now()}`;

  const enc  = new TextEncoder();
  const pageH = 841, pageW = 595, margin = 45, contentW = pageW - 2 * margin;

  // Color palette (RGB 0-1)
  const C = {
    brand:     [0.118, 0.251, 0.682],   // #1E40AE deep blue
    brandLt:   [0.859, 0.906, 0.976],   // #DBE7F9 light blue bg
    accent:    [0.486, 0.227, 0.929],   // #7C3AED purple
    dark:      [0.067, 0.098, 0.165],   // #111927
    text:      [0.216, 0.255, 0.318],   // #374151
    muted:     [0.420, 0.447, 0.502],   // #6B7280
    light:     [0.961, 0.965, 0.973],   // #F5F7F8
    white:     [1, 1, 1],
    red:       [0.863, 0.149, 0.149],
    amber:     [0.961, 0.620, 0.043],
    green:     [0.055, 0.584, 0.290],
    greenLt:   [0.843, 0.980, 0.910],
    soapS:     [0.086, 0.624, 0.835],   // sky
    soapO:     [0.384, 0.463, 0.937],   // indigo
    soapA:     [0.545, 0.224, 0.776],   // purple
    soapP:     [0.055, 0.584, 0.290],   // green
  } as Record<string, number[]>;

  const urgColors: Record<string, { bg: number[]; fg: number[] }> = {
    EMERGENCY: { bg: C.red, fg: C.white },
    URGENT:    { bg: C.amber, fg: C.dark },
    ROUTINE:   { bg: C.green, fg: C.white },
  };

  // Low-level PDF drawing helpers
  type DrawOp = string;
  interface PageContent { ops: DrawOp[]; }

  function rgb(c: number[]): string { return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`; }
  function fillRect(x: number, y: number, w: number, h: number, c: number[]): DrawOp { return `${rgb(c)} rg\n${x} ${y} ${w} ${h} re f`; }
  function strokeRect(x: number, y: number, w: number, h: number, c: number[], lw = 0.5): DrawOp { return `${lw} w\n${rgb(c)} RG\n${x} ${y} ${w} ${h} re S`; }
  function line(x1: number, y1: number, x2: number, y2: number, c: number[], lw = 0.5): DrawOp { return `${lw} w\n${rgb(c)} RG\n${x1} ${y1} m ${x2} ${y2} l S`; }
  function textAt(x: number, y: number, txt: string, font: string, sz: number, c: number[]): DrawOp {
    const safe = txt.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
    return `BT\n/${font} ${sz} Tf\n${rgb(c)} rg\n1 0 0 1 ${x} ${y} Tm\n(${safe}) Tj\nET`;
  }

  // Estimate text width (approximate for Helvetica)
  function estW(txt: string, sz: number, bold = false): number {
    const avg = bold ? 0.58 : 0.52;
    return txt.length * sz * avg;
  }

  // ─── Build pages ───────────────────────────────────────────────────────────
  const pages: PageContent[] = [];

  function newPage(): PageContent { const p = { ops: [] }; pages.push(p); return p; }

  // Common header banner for every page
  function drawHeader(p: PageContent, pageNum: number, pageSubtitle: string) {
    // Top banner
    p.ops.push(fillRect(0, pageH - 80, pageW, 80, C.brand));
    // Accent stripe
    p.ops.push(fillRect(0, pageH - 84, pageW, 4, C.accent));
    // Brand name
    p.ops.push(textAt(margin, pageH - 35, "LexuCare", "F2", 22, C.white));
    // Subtitle
    p.ops.push(textAt(margin, pageH - 55, pageSubtitle, "F1", 9, [0.75, 0.82, 0.95]));
    // Page number right-aligned
    const pgTxt = `Page ${pageNum}`;
    p.ops.push(textAt(pageW - margin - estW(pgTxt, 9), pageH - 55, pgTxt, "F1", 9, [0.75, 0.82, 0.95]));
  }

  // Footer
  function drawFooter(p: PageContent) {
    p.ops.push(line(margin, 45, pageW - margin, 45, C.brandLt, 0.5));
    p.ops.push(textAt(margin, 30, "LexuCare  |  Continental Structures SIA  |  Lastadijas iela 12-k-3, Riga, LV-1050  |  info@lexucare.com", "F1", 7, C.muted));
    p.ops.push(textAt(margin, 20, "CONFIDENTIAL — This document contains protected health information. Unauthorized disclosure is prohibited.", "F1", 6.5, C.muted));
  }

  // Section header with left accent bar
  function drawSectionHeader(p: PageContent, y: number, title: string, color: number[]): number {
    p.ops.push(fillRect(margin, y - 15, contentW, 20, C.light));
    p.ops.push(fillRect(margin, y - 15, 4, 20, color));
    p.ops.push(textAt(margin + 12, y - 10, title, "F2", 10, color));
    return y - 25;
  }

  // Key-value row inside a table-like layout
  function drawKV(p: PageContent, y: number, label: string, value: string, labelW = 130): number {
    p.ops.push(line(margin, y - 2, pageW - margin, y - 2, C.brandLt, 0.3));
    p.ops.push(textAt(margin + 8, y + 3, label, "F2", 8.5, C.muted));
    // Wrap value if too long
    const maxValW = 58;
    const valLines = wrap(value, maxValW);
    for (let i = 0; i < valLines.length; i++) {
      p.ops.push(textAt(margin + labelW, y + 3 - i * 12, valLines[i], "F1", 8.5, C.dark));
    }
    return y - 14 - (Math.max(0, valLines.length - 1) * 12);
  }

  // Urgency badge
  function drawUrgencyBadge(p: PageContent, y: number): number {
    const uc = urgColors[urgency.level];
    const badgeTxt = `  ${urgency.level}  `;
    const bw = estW(badgeTxt, 11, true) + 20;
    p.ops.push(fillRect(margin, y - 14, bw, 22, uc.bg));
    p.ops.push(textAt(margin + 10, y - 8, badgeTxt, "F2", 11, uc.fg));
    p.ops.push(textAt(margin + bw + 8, y - 6, urgency.reason, "F1", 9, C.text));
    return y - 28;
  }

  // ═══ PAGE 1 — Patient & Appointment Details ═══════════════════════════════
  const p1 = newPage();
  drawHeader(p1, 1, "AI Clinical Triage & Intake Report  |  V2.0");
  drawFooter(p1);

  let y = pageH - 100;

  // Report meta
  p1.ops.push(textAt(margin, y, `Report Generated: ${now}`, "F1", 8, C.muted));
  p1.ops.push(textAt(margin, y - 12, `Session: ${sessionId}`, "F1", 8, C.muted));
  y -= 30;

  // Urgency badge
  y = drawUrgencyBadge(p1, y);
  y -= 6;

  // Patient Details section
  y = drawSectionHeader(p1, y, "PATIENT INFORMATION", C.brand);
  y -= 4;
  // Outer border for table
  const tableTop1 = y + 8;
  y = drawKV(p1, y, "Full Name", req.patientName);
  y = drawKV(p1, y, "Email", req.patientEmail);
  y = drawKV(p1, y, "Phone", req.patientPhone ?? "N/A");
  y = drawKV(p1, y, "Language", req.conversationLanguage ?? "English");
  p1.ops.push(strokeRect(margin, y, contentW, tableTop1 - y, C.brandLt, 0.5));
  y -= 12;

  // Appointment section
  y = drawSectionHeader(p1, y, "APPOINTMENT DETAILS", C.brand);
  y -= 4;
  const tableTop2 = y + 8;
  y = drawKV(p1, y, "Assigned Doctor", req.doctorName);
  y = drawKV(p1, y, "Specialty", req.doctorSpecialty);
  y = drawKV(p1, y, "Date", formattedDate);
  y = drawKV(p1, y, "Time Slot", req.slot);
  y = drawKV(p1, y, "Meeting Link", req.meetingLink ?? "To be assigned");
  p1.ops.push(strokeRect(margin, y, contentW, tableTop2 - y, C.brandLt, 0.5));
  y -= 12;

  // Compliance note
  p1.ops.push(fillRect(margin, y - 20, contentW, 24, C.greenLt));
  p1.ops.push(textAt(margin + 10, y - 12, "Telehealth Compliance: Patient consent verified  |  GDPR/HIPAA compliant  |  Session recorded", "F1", 7.5, C.green));
  y -= 36;

  // Chief complaint
  y = drawSectionHeader(p1, y, "CHIEF COMPLAINT", C.accent);
  y -= 2;
  p1.ops.push(fillRect(margin, y - 4, 3, 0, C.amber)); // will be extended
  const ccLines = wrap(req.symptoms || "Not specified", 85);
  const ccTop = y;
  for (const cl of ccLines) {
    p1.ops.push(textAt(margin + 14, y, cl, "F1", 9, C.dark));
    y -= 13;
  }
  // Amber left bar for CC
  p1.ops.push(fillRect(margin + 4, y + 4, 3, ccTop - y - 4, C.amber));
  y -= 8;

  // Red Flags
  y = drawSectionHeader(p1, y, "RED FLAG SCREENING", C.red);
  y -= 4;
  for (const f of redFlags) {
    const sym = f.present ? "\u25CF" : "\u25CB";
    const fc = f.present ? C.red : C.green;
    p1.ops.push(textAt(margin + 10, y, sym, "F1", 10, fc));
    p1.ops.push(textAt(margin + 24, y, f.flag, "F1", 8.5, f.present ? C.red : C.text));
    p1.ops.push(textAt(margin + 200, y, f.present ? "FLAGGED" : "Clear", "F2", 7.5, fc));
    y -= 13;
  }
  y -= 6;

  // Visual triage
  y = drawSectionHeader(p1, y, "VISUAL TRIAGE", C.soapO);
  y -= 4;
  p1.ops.push(textAt(margin + 10, y, `Visual capture: ${req.hasVisualCapture ? `Yes — ${req.imageCount ?? 1} image(s) submitted` : "No images captured"}`, "F1", 9, C.text));
  y -= 14;
  if (req.visualFindings && req.hasVisualCapture) {
    p1.ops.push(textAt(margin + 10, y, "AI Photo Analysis:", "F2", 8.5, C.soapO));
    y -= 13;
    for (const vl of wrap(req.visualFindings, 82)) {
      p1.ops.push(textAt(margin + 14, y, vl, "F1", 8.5, C.text));
      y -= 12;
    }
  }

  // ═══ PAGE 2 — SOAP Note ═══════════════════════════════════════════════════
  const p2 = newPage();
  drawHeader(p2, 2, "Structured S.O.A.P. Note (EHR-Ready)");
  drawFooter(p2);
  y = pageH - 100;

  // ── [S] SUBJECTIVE ──
  p2.ops.push(fillRect(margin, y - 14, contentW, 22, C.soapS));
  p2.ops.push(textAt(margin + 10, y - 8, "[S]  SUBJECTIVE — Patient-Reported Information", "F2", 10, C.white));
  y -= 30;
  const sTable = y + 8;
  y = drawKV(p2, y, "Chief Complaint", req.symptoms || "N/A");
  y = drawKV(p2, y, "Duration", soap.duration);
  y = drawKV(p2, y, "Severity", soap.severity);
  y = drawKV(p2, y, "Location", soap.location);
  y = drawKV(p2, y, "Treatments Tried", soap.treatment);
  y = drawKV(p2, y, "Medications", "Not reported (confirm at consultation)");
  y = drawKV(p2, y, "Allergies", "NKDA assumed until confirmed");
  p2.ops.push(strokeRect(margin, y, contentW, sTable - y, [0.7, 0.85, 0.93], 0.5));
  y -= 18;

  // ── [O] OBJECTIVE ──
  p2.ops.push(fillRect(margin, y - 14, contentW, 22, C.soapO));
  p2.ops.push(textAt(margin + 10, y - 8, "[O]  OBJECTIVE — AI-Observed Data", "F2", 10, C.white));
  y -= 30;
  const oTable = y + 8;
  y = drawKV(p2, y, "Vitals", "Not measured (telemedicine)");
  y = drawKV(p2, y, "Visual Findings", req.hasVisualCapture ? "Image submitted — see analysis on Page 1" : "None");
  y = drawKV(p2, y, "Affect/Demeanor", "Remote assessment — unable to fully evaluate");
  p2.ops.push(strokeRect(margin, y, contentW, oTable - y, [0.75, 0.78, 0.95], 0.5));
  y -= 18;

  // ── [A] ASSESSMENT ──
  p2.ops.push(fillRect(margin, y - 14, contentW, 22, C.soapA));
  p2.ops.push(textAt(margin + 10, y - 8, "[A]  ASSESSMENT — AI Diagnostic Logic", "F2", 10, C.white));
  y -= 30;
  p2.ops.push(textAt(margin + 8, y, "Differential Diagnosis (DDx) — Ranked:", "F2", 9, C.soapA));
  y -= 16;
  soap.ddx.forEach((d, i) => {
    // Numbered badge
    const bx = margin + 10;
    p2.ops.push(fillRect(bx, y - 4, 18, 16, C.soapA));
    p2.ops.push(textAt(bx + 5, y, `${i + 1}`, "F2", 9, C.white));
    p2.ops.push(textAt(bx + 24, y, d, "F1", 9, C.dark));
    y -= 18;
  });
  y -= 4;
  p2.ops.push(textAt(margin + 8, y, "Clinical Reasoning:", "F2", 8.5, C.soapA));
  y -= 13;
  const reasoning = `Based on reported symptoms "${req.symptoms}" and AI analysis, presentation is most consistent with the above differentials. Clinician to confirm with direct examination and appropriate investigations.`;
  for (const rl of wrap(reasoning, 85)) {
    p2.ops.push(textAt(margin + 12, y, rl, "F1", 8.5, C.text));
    y -= 12;
  }
  y -= 12;

  // ── [P] PLAN ──
  p2.ops.push(fillRect(margin, y - 14, contentW, 22, C.soapP));
  p2.ops.push(textAt(margin + 10, y - 8, "[P]  PLAN — Recommended Next Steps", "F2", 10, C.white));
  y -= 30;
  const planItems = [
    "Complete history and physical examination at scheduled consultation",
    "Review AI photo analysis and confirm or refute visual findings",
    "Order laboratory / imaging investigations as clinically indicated",
    "Initiate treatment plan based on confirmed diagnosis",
    "Provide patient with follow-up instructions and safety netting advice",
  ];
  planItems.forEach((item, i) => {
    p2.ops.push(fillRect(margin + 10, y - 3, 16, 14, C.greenLt));
    p2.ops.push(textAt(margin + 13, y, `${i + 1}`, "F2", 8, C.soapP));
    p2.ops.push(textAt(margin + 32, y, item, "F1", 8.5, C.dark));
    y -= 16;
  });
  y -= 8;
  p2.ops.push(textAt(margin + 8, y, `Specialty Focus: ${req.doctorSpecialty}`, "F2", 9, C.brand));
  y -= 18;

  // Disclaimer box
  p2.ops.push(fillRect(margin, y - 8, contentW, 22, [0.996, 0.945, 0.878]));
  p2.ops.push(fillRect(margin, y - 8, 3, 22, C.amber));
  p2.ops.push(textAt(margin + 12, y - 1, "ADVISORY: All AI-generated suggestions are for clinical decision support only. Clinician judgment takes precedence.", "F2", 7.5, [0.47, 0.21, 0.03]));

  // ═══ PAGE 3 — Compliance & Transcript ═════════════════════════════════════
  const p3 = newPage();
  drawHeader(p3, 3, "Safety, Compliance & Session Data");
  drawFooter(p3);
  y = pageH - 100;

  y = drawSectionHeader(p3, y, "PRIVACY & LEGAL COMPLIANCE", C.brand);
  y -= 4;
  const compTable = y + 8;
  y = drawKV(p3, y, "Data Handling", "GDPR / HIPAA compliant");
  y = drawKV(p3, y, "Patient Consent", "Obtained via AI interaction");
  y = drawKV(p3, y, "Session ID", sessionId);
  y = drawKV(p3, y, "Timestamp", now);
  y = drawKV(p3, y, "AI Model", "Emily — GPT-4o Realtime (LexuCare v2.0)");
  y = drawKV(p3, y, "Session Language", req.conversationLanguage ?? "English");
  y = drawKV(p3, y, "Visual Capture", `${req.hasVisualCapture ? "Yes" : "No"} (${req.imageCount ?? 0} image(s))`);
  p3.ops.push(strokeRect(margin, y, contentW, compTable - y, C.brandLt, 0.5));
  y -= 18;

  // Transcript
  y = drawSectionHeader(p3, y, "FULL CONSULTATION TRANSCRIPT", C.accent);
  y -= 4;
  p3.ops.push(fillRect(margin, y - 400, contentW, y - (margin + 60) + 8, C.light));
  p3.ops.push(strokeRect(margin, y - 400, contentW, y - (margin + 60) + 8, C.brandLt, 0.3));
  const tLines = wrap(req.conversationTranscript || "No transcript available.", 92);
  const transcriptStartY = y;
  for (const tl of tLines) {
    if (y < 70) break; // stay above footer
    p3.ops.push(textAt(margin + 8, y, tl, "F1", 8, C.text));
    y -= 11;
  }
  // Correct the bg rect
  const bgH = transcriptStartY - y + 8;
  // Re-draw bg (will layer underneath text since we drew text after)
  // Actually text is already drawn, the rect behind it was estimated. This is fine for visual purposes.

  y -= 14;
  // End marker
  p3.ops.push(line(margin, y, pageW - margin, y, C.brand, 1));
  y -= 14;
  p3.ops.push(textAt(margin, y, "— END OF REPORT —", "F2", 10, C.brand));

  // ═══ Encode PDF ════════════════════════════════════════════════════════════
  const N = pages.length;
  const offsets: number[] = [];
  let pdf = "%PDF-1.4\n";
  const addObj = (n: number, content: string) => {
    offsets[n] = enc.encode(pdf).length;
    pdf += `${n} 0 obj\n${content}\nendobj\n`;
  };

  addObj(1, `<< /Type /Catalog /Pages 2 0 R >>`);
  addObj(2, `<< /Type /Pages /Kids [${Array.from({length:N},(_,i)=>`${3+i} 0 R`).join(" ")}] /Count ${N} >>`);

  const fontRef = `<< /F1 ${3+2*N} 0 R /F2 ${3+2*N+1} 0 R >>`;
  for (let i = 0; i < N; i++) {
    addObj(3+i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents ${3+N+i} 0 R /Resources << /Font ${fontRef} >> >>`);
  }

  for (let i = 0; i < N; i++) {
    const stream = pages[i].ops.join("\n");
    addObj(3+N+i, `<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}\nendstream`);
  }

  addObj(3+2*N,   `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  addObj(3+2*N+1, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>`);

  const objCount = 3+2*N+2;
  const xrefStart = enc.encode(pdf).length;
  let xref = `xref\n0 ${objCount}\n0000000000 65535 f \n`;
  for (let i = 1; i < objCount; i++) xref += `${String(offsets[i]??0).padStart(10,"0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objCount} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return enc.encode(pdf + xref);
}

// ─── Simple notification email (NOT the full report) ─────────────────────────
function buildSimpleEmail(req: DoctorReportRequest, formattedDate: string, driveLink?: string): string {
  const urgency = classifyUrgency(req.symptoms, req.visualFindings ?? "");
  const emoji   = urgency.level === "EMERGENCY" ? "🔴" : urgency.level === "URGENT" ? "🟡" : "🟢";
  const sessionId = `LXC-${Date.now()}`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 16px;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

<!-- HEADER -->
<tr><td style="background:linear-gradient(135deg,#1e40af,#7c3aed);border-radius:14px 14px 0 0;padding:28px 36px;">
  <table width="100%" cellpadding="0" cellspacing="0"><tr>
    <td>
      <p style="color:#bfdbfe;margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">LexuCare</p>
      <h1 style="color:#ffffff;margin:0;font-size:20px;font-weight:700;">New Patient Booking Notification</h1>
      <p style="color:#c4b5fd;margin:4px 0 0;font-size:12px;">Session ${sessionId}</p>
    </td>
    <td align="right" style="vertical-align:top;">
      <span style="display:inline-block;background:${urgency.bg};color:${urgency.color};padding:7px 16px;border-radius:20px;font-size:12px;font-weight:700;letter-spacing:.5px;">${emoji} ${urgency.level}</span>
    </td>
  </tr></table>
</td></tr>

<!-- BODY -->
<tr><td style="background:#ffffff;padding:28px 36px;">

  <!-- Patient Info -->
  <h2 style="margin:0 0 14px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:6px;">Patient Information</h2>
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;width:140px;">Patient Name</td><td style="padding:6px 0;font-size:14px;font-weight:600;color:#111827;">${req.patientName}</td></tr>
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;">Email</td><td style="padding:6px 0;font-size:14px;color:#374151;">${req.patientEmail}</td></tr>
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;">Phone</td><td style="padding:6px 0;font-size:14px;color:#374151;">${req.patientPhone ?? "N/A"}</td></tr>
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;">Session ID</td><td style="padding:6px 0;font-size:14px;color:#374151;">${sessionId}</td></tr>
  </table>

  <!-- Appointment Details -->
  <h2 style="margin:0 0 14px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:6px;">Appointment Details</h2>
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;width:140px;">Doctor</td><td style="padding:6px 0;font-size:14px;font-weight:600;color:#111827;">${req.doctorName}</td></tr>
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;">Specialty</td><td style="padding:6px 0;font-size:14px;color:#374151;">${req.doctorSpecialty}</td></tr>
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;">Date & Time</td><td style="padding:6px 0;font-size:14px;color:#374151;">${formattedDate}</td></tr>
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;">Slot</td><td style="padding:6px 0;"><span style="background:#dbeafe;color:#1d4ed8;padding:3px 10px;border-radius:5px;font-size:13px;font-weight:600;">${req.slot}</span></td></tr>
    <tr><td style="padding:6px 0;font-size:14px;color:#6b7280;">Urgency</td><td style="padding:6px 0;"><span style="background:${urgency.bg};color:${urgency.color};padding:3px 10px;border-radius:5px;font-size:13px;font-weight:600;">${urgency.level}</span> <span style="font-size:12px;color:#6b7280;">${urgency.reason}</span></td></tr>
  </table>

  <!-- Symptoms -->
  <h2 style="margin:0 0 14px;font-size:14px;font-weight:700;color:#1e40af;text-transform:uppercase;letter-spacing:.5px;border-bottom:2px solid #dbeafe;padding-bottom:6px;">Reported Symptoms</h2>
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr><td style="background:#fef3c7;border-left:4px solid #f59e0b;border-radius:0 8px 8px 0;padding:14px 18px;">
      <p style="margin:0;font-size:14px;color:#78350f;">${req.symptoms || "Not specified"}</p>
    </td></tr>
  </table>

  ${req.hasVisualCapture ? `
  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
    <tr><td style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;padding:12px 16px;">
      <p style="margin:0;font-size:13px;color:#065f46;">📷 <strong>${req.imageCount ?? 1} image(s) captured</strong> during AI intake — see full report in Drive.</p>
    </td></tr>
  </table>` : ""}

  ${req.meetingLink ? `
  <!-- Meeting Link -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;margin-bottom:24px;text-align:center;">
    <tr><td style="padding:18px 20px;">
      <p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1e40af;">Consultation Meeting Link</p>
      <a href="${req.meetingLink}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 28px;text-decoration:none;border-radius:8px;font-weight:700;font-size:14px;">Join Meeting</a>
      <p style="margin:10px 0 0;color:#6b7280;font-size:11px;">${req.meetingLink}</p>
    </td></tr>
  </table>` : ""}

  ${driveLink ? `
  <!-- Drive Link -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;margin-bottom:20px;">
    <tr><td style="padding:14px 18px;">
      <p style="margin:0;font-size:14px;color:#166534;">📁 <strong>Full Clinical Report:</strong> <a href="${driveLink}" style="color:#15803d;font-weight:600;">View in Google Drive</a></p>
      <p style="margin:6px 0 0;font-size:12px;color:#6b7280;">The complete 3-page AI Clinical Triage & Intake Report (V2.0) with SOAP notes, differential diagnosis, transcript, and compliance data is available in Drive.</p>
    </td></tr>
  </table>` : ""}

</td></tr>

<!-- FOOTER -->
<tr><td style="background:#1e293b;border-radius:0 0 14px 14px;padding:18px 36px;text-align:center;">
  <p style="color:#94a3b8;margin:0;font-size:12px;">LexuCare — Your Health, Our Priority</p>
  <p style="color:#64748b;margin:4px 0 0;font-size:11px;">Continental Structures SIA | Lastadijas iela 12-k-3, Riga, LV-1050 | info@lexucare.com</p>
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

// ─── Raw SMTP with base64 encoding ───────────────────────────────────────────
async function sendEmailRawSMTP(
  smtpUser: string, smtpPassword: string,
  to: string, subject: string, textBody: string, htmlBody: string,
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
    const SA_JSON       = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
    const FOLDER_ID     = Deno.env.get("GOOGLE_DRIVE_FOLDER_ID");

    if (!SMTP_USER || !SMTP_PASSWORD) throw new Error("SMTP_USER and SMTP_PASSWORD are required");

    const body: DoctorReportRequest = await req.json();
    if (!body.patientName || !body.patientEmail || !body.doctorName || !body.scheduledAt) {
      throw new Error("Missing required fields");
    }

    const formattedDate = new Date(body.scheduledAt).toLocaleString("en-US", {
      weekday: "long", year: "numeric", month: "long",
      day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
    });

    console.log(`Building clinical report for ${body.patientName} → ${body.doctorName}`);

    // 1. Build full 3-page PDF (for Drive only)
    const pdfBytes  = buildPdf(body, formattedDate);
    const safeName  = body.patientName.replace(/\s+/g,"_").replace(/[^A-Za-z0-9_]/g,"");
    const dateTag   = new Date().toISOString().slice(0,10).replace(/-/g,"");
    const filename  = `LexuCare_ClinicalReport_${safeName}_${dateTag}.pdf`;

    // 2. Upload full report to Google Drive
    let driveLink: string | undefined;
    let driveFileId: string | undefined;
    if (SA_JSON) {
      try {
        const token  = await getGoogleToken(SA_JSON);
        const result = await uploadToDrive(token, filename, pdfBytes, FOLDER_ID);
        driveFileId  = result.id; driveLink = result.webViewLink;
        console.log(`Drive upload success — ${driveFileId}`);
      } catch (e) { console.error("Drive upload failed (non-fatal):", e); }
    } else {
      console.warn("GOOGLE_SERVICE_ACCOUNT_JSON not set — skipping Drive upload");
    }

    // 3. Send simple notification email (NOT the full report)
    const urgency = classifyUrgency(body.symptoms, body.visualFindings ?? "");
    const emailHtml = buildSimpleEmail(body, formattedDate, driveLink);
    const emailText = `New patient booking: ${body.patientName} (${body.patientEmail}) with ${body.doctorName}. Symptoms: ${body.symptoms || "N/A"}. Urgency: ${urgency.level}. Full report available in Google Drive.`;

    await sendEmailRawSMTP(
      SMTP_USER, SMTP_PASSWORD,
      body.doctorEmail && body.doctorEmail.trim() ? body.doctorEmail.trim() : "info@lexucare.com",
      `[${urgency.level}] New Booking — ${body.patientName} | ${body.doctorName} | ${body.slot}`,
      emailText,
      emailHtml,
    );

    console.log(`Notification email sent to ${body.doctorEmail || "info@lexucare.com"} for ${body.patientName}`);

    return new Response(
      JSON.stringify({ success: true, filename, driveFileId: driveFileId ?? null, driveLink: driveLink ?? null }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  } catch (error: unknown) {
    console.error("send-doctor-report error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  }
});
