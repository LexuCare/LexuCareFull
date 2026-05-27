export type UrgencyLevel = "EMERGENCY" | "URGENT" | "ROUTINE";

export interface RedFlag {
  flag: string;
  present: boolean;
}

export interface DoctorReportPreview {
  urgency: UrgencyLevel;
  urgencyLabel: string;
  urgencyReason: string;
  chiefComplaint: string;
  suggestedDoctor: string;
  suggestedService: string;
  appointmentLine: string;
  redFlags: RedFlag[];
  hasVisual: boolean;
  visualSummary?: string;
  transcriptExcerpt: string;
}

const EMERGENCY = [
  "chest pain",
  "difficulty breathing",
  "can't breathe",
  "suicidal",
  "severe allergic",
  "anaphylaxis",
  "stroke",
  "unconscious",
  "bleeding heavily",
  "heart attack",
];

const URGENT = [
  "fever",
  "infection",
  "spreading",
  "swelling",
  "pus",
  "abscess",
  "severe pain",
  "worsening",
  "high temperature",
  "vomiting blood",
];

export function classifyUrgency(symptoms: string, visualFindings = ""): {
  level: UrgencyLevel;
  label: string;
  reason: string;
} {
  const text = `${symptoms} ${visualFindings}`.toLowerCase();
  if (EMERGENCY.some((k) => text.includes(k))) {
    return { level: "EMERGENCY", label: "Emergency", reason: "Immediate ER care recommended" };
  }
  if (URGENT.some((k) => text.includes(k))) {
    return { level: "URGENT", label: "Urgent", reason: "Same-day appointment suggested" };
  }
  return { level: "ROUTINE", label: "Routine", reason: "Standard follow-up visit" };
}

export function buildRedFlags(symptoms: string, visualFindings = ""): RedFlag[] {
  const text = `${symptoms} ${visualFindings}`.toLowerCase();
  return [
    { flag: "Chest pain", present: text.includes("chest pain") || text.includes("chest") },
    { flag: "Shortness of breath", present: text.includes("breath") || text.includes("breathing") },
    { flag: "High fever", present: text.includes("fever") || text.includes("temperature") },
    { flag: "Signs of infection", present: text.includes("pus") || text.includes("infection") },
    { flag: "Severe pain", present: text.includes("severe") || text.includes("unbearable") },
  ];
}

function extractChiefComplaint(symptoms: string, userMessages: string[]): string {
  const trimmed = symptoms.trim();
  if (trimmed.length >= 8) return trimmed.slice(0, 160);
  const lastSubstantive = [...userMessages]
    .reverse()
    .find((m) => m.length >= 12 && !m.includes("@") && !/^[\d\s+()-]+$/.test(m));
  return (lastSubstantive ?? "General consultation").slice(0, 160);
}

export function buildDoctorReportPreview(input: {
  symptoms: string;
  visualFindings?: string;
  hasVisual?: boolean;
  userMessages: string[];
  doctorName: string;
  doctorTitle: string;
  serviceName: string;
  slotLabel: string;
  patientName: string;
}): DoctorReportPreview {
  const urgency = classifyUrgency(input.symptoms, input.visualFindings ?? "");
  const chiefComplaint = extractChiefComplaint(input.symptoms, input.userMessages);
  const excerpt = input.userMessages.slice(-4).join(" · ").slice(0, 220);

  return {
    urgency: urgency.level,
    urgencyLabel: urgency.label,
    urgencyReason: urgency.reason,
    chiefComplaint,
    suggestedDoctor: input.doctorName,
    suggestedService: input.serviceName,
    appointmentLine: `${input.slotLabel} · ${input.patientName}`,
    redFlags: buildRedFlags(input.symptoms, input.visualFindings ?? ""),
    hasVisual: !!input.hasVisual,
    visualSummary: input.visualFindings?.trim() ? input.visualFindings.trim().slice(0, 200) : undefined,
    transcriptExcerpt: excerpt || chiefComplaint,
  };
}

export function buildGoogleCalendarUrl(input: {
  title: string;
  startIso: string;
  durationMinutes?: number;
  details?: string;
}): string {
  const start = new Date(input.startIso);
  const end = new Date(start.getTime() + (input.durationMinutes ?? 30) * 60_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: input.details ?? "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export const urgencyStyles: Record<UrgencyLevel, { bg: string; text: string; border: string }> = {
  EMERGENCY: {
    bg: "bg-red-50 dark:bg-red-950/40",
    text: "text-red-700 dark:text-red-300",
    border: "border-red-200 dark:border-red-800",
  },
  URGENT: {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-800 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800",
  },
  ROUTINE: {
    bg: "bg-green-50 dark:bg-green-950/40",
    text: "text-green-700 dark:text-green-300",
    border: "border-green-200 dark:border-green-800",
  },
};
