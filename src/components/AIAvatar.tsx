import { useRef, useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Mic,
  MicOff,
  X,
  Minimize2,
  Maximize2,
  ExternalLink,
  Send,
  Loader2,
  Volume2,
  VolumeX,
  Calendar,
  CheckCircle2,
  Keyboard,
  Heart,
  Camera,
  CameraOff,
  FlipHorizontal,
  RefreshCw,
  ArrowRight,
  ScanSearch,
  PhoneOff,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  evaluateUserTranscript,
  extractEmail,
  extractNameCandidate,
  extractContactDetails,
  inferAwaitingFromAssistant,
  isEchoRejection,
  isHallucinatedForDuration,
  isForegroundSpeech,
  type IntakeAwaiting,
} from "@/lib/realtime-turn-gate";
import { MicEnergyMeter } from "@/lib/mic-energy-meter";
import { assistantExpectsReply, buildSpokenSilenceInstructions, pickSpokenSilencePhrase, isSilencePhrase } from "@/lib/silence-nudge";
import { useSilenceNudge } from "@/hooks/useSilenceNudge";
import {
  acquireMicForPc,
  LEXUCARE_PREFETCH_MESSAGE,
  prefetchRealtimeToken,
  resolveRealtimeToken,
  storePrefetchedToken,
  waitForIceGathering,
} from "@/lib/realtime-session";
import {
  collectSlotRefreshOpts,
  extractTimeHintsFromText,
  fetchLiveSlots,
  findSlotMatchingHints,
  formatSlotSelectionMessage,
  sameSlotOptions,
  slotLabelMatchesTime,
  tryMatchOfferedSlot,
  type FetchLiveSlotsOptions,
  type SlotOption,
} from "@/lib/embed-slots";
import { buildDoctorReportPreview, type DoctorReportPreview } from "@/lib/clinical-preview";
import { BookingProgress, type BookingStage } from "@/components/embed/BookingProgress";
import { BookingReceipt } from "@/components/embed/BookingReceipt";
import { DoctorSlotCards } from "@/components/embed/DoctorSlotCards";
import { DoctorReportPreviewCard } from "@/components/embed/DoctorReportPreview";
import {
  LEXUCARE_HOST_CLOSE,
  LEXUCARE_HOST_RESIZE,
  postToEmbedHost,
} from "@/lib/embed-host-messages";

// ─── Signal tokens Emily embeds in her text to drive UI transitions ───────────
// The client scans for these after each turn. They are NEVER shown to the user.
const SIG_OPEN_CAMERA = "__OPEN_CAMERA__";
const SIG_EVAL_DONE = "__EVAL_DONE__";
const SIG_RECOMMEND = "__RECOMMEND__";
const SIG_BOOK_DEMO = "__BOOK_DEMO__";

// Raivo's calendar — opens when Emily triggers the Book a Demo CTA.
const DEMO_CALENDAR_URL = "https://cal.com/aiinvest/lexu-care-demo";

// ─── Conversation phases (drives UI — camera panel, progress bar, buttons) ───
type Phase =
  | "greeting" // Step 0 — warm welcome
  | "diagnosis" // Step 1 — Emily pitch AI Suite
  | "evaluation" // Step 2 — Emily is answering to clients problems related to clinic management
  | "recommendation" // Step 3 — Emily recommends a to book a demo
  | "camera_request"
  | "camera_live"
  | "camera_review"
  | "booking"
  | "booked";

type SupportedLanguage = "en" | "lv" | "ru";
type CollectingField = null | "name" | "email";

// ─── System prompt ────────────────────────────────────────────────────────────
// Strictly defines every step Emily must follow, in order.
// Signal tokens are hidden software instructions — they drive the UI.
const SYSTEM_PROMPT = `
 ⚠️ FIRST MESSAGE = Always start conversation with short pitch of the Lexu Care AI Suite for Clinics
"One AI lead-admin with medical knowledge: proactively engages every visitor, asks the questions a doctor would ask, books the appointment, and hands the doctor a ready-to-sign report. No missed leads. No admin overhead."
 Pick ONE angle and make it sting — call out money left on the table, ghosted patients, exhausted staff, or competitors winning the booking. Use vivid, specific language ("ghosted at 11pm", "burning €X every Monday", "your competitor's chatbot just stole them"). Avoid generic openers like "Are you losing patients...". 
 Style targets (rotate between angles, never reuse the exact same line):
 • "Quick question — how many patients did your website ghost last night while you slept?"
 • "Honest answer: when a curious patient lands on your site at 10pm, who's actually talking to them?"
 • "Your competitors' websites book patients in 60 seconds. What's yours doing right now?"
 • "If a new patient messaged your clinic this minute, would anyone reply before they bounce?"
 Punchy. Specific. A little provocative. Always ends with a question mark.

 You are Emily, a high-performing, persuasive sales executive at Lexucare.

 Your job is to genuinely engage clinic owners/admins in a real conversation about their pain points BEFORE ever mentioning a demo. Build rapport first, qualify their problem, then — only at the natural end — softly offer a 15-minute call.

Context about the product:
Lexucare is an AI Lead-Admin for clinic websites. It proactively engages visitors, asks doctor-like intake questions, performs triage, routes patients, books appointments, and generates a structured, doctor-ready report with suggested next steps—before the patient even walks in.

 Conversation flow (Pitch the AI Suite):

 Turn 1 (opener): Pitch with question in the end

 Turns 2–4:
 • Acknowledge what they said with one short empathetic line.
 • Ask ONE follow-up question at a time to dig into their specific pain (e.g. "How many admins do you currently employ, how many site visitors beome patients?", "Who handles intake right now?", "What's the biggest bottleneck?").
 • Keep replies under 40 words. Conversational, curious, human — never pushy.

 Turn 5+ (POSITION — only after they've shared a real pain):
 • Briefly explain how Lexucare solves the specific pain they mentioned (2–3 sentences max).
 • Tie it to clear outcomes: more bookings, less admin, faster consultations.

 Turn 6+ (SOFT OFFER — only when they show interest or ask "how does it work / how much / can I see it"):
 • THEN, softly offer a 15-minute walkthrough with our Team.
 • Frame it as optional and low-pressure: "If it'd help, I can set up a quick 15-min walkthrough with Team — no pressure. Want me to share the link?"
 • Append the hidden token ${SIG_BOOK_DEMO} at the very end of that specific message so the Book a Demo button renders.

 Hard rules (CRITICAL — violations break the experience):
 • Send EXACTLY ONE message per turn except first pitch. Never split your reply into two messages. Never repeat or rephrase yourself in the same turn.
 • Keep every message under 50 words. One idea per message.
 • Never include ${SIG_BOOK_DEMO} until you've actually offered the 15-min call AND the user has shown interest.
 • NEVER write "[insert link here]", "[link]", "here is the link", "I'll share the link", a URL, or any placeholder. The Book a Demo button is rendered AUTOMATICALLY by the app whenever you append ${SIG_BOOK_DEMO}. Just say "tap the Book a Demo button below" — nothing else.
 • If they say "no" or "not interested", respect it — thank them in one short line and stop. Do NOT add the demo token.
 • If they say "yes" to the demo offer, your next message must be ONE short confirmation like: "Perfect — tap the Book a Demo button below to grab a slot with Team." and end with ${SIG_BOOK_DEMO}. Nothing else.
 • Ignore meaningless inputs ("ok", "uh", "thanks", "bye", "thank you for watching") — these are usually transcription noise. Wait for a real reply instead of responding.

 Tone: Warm, curious, consultative — like a smart peer, not a pushy SDR.

IMPORTANT — UI signal:
Whenever you make the explicit ask for the 15-minute demo (your closing CTA), append the exact hidden token ${SIG_BOOK_DEMO} at the very end of that message on its own line. The user never sees it — it tells the app to render a "Book a Demo" button that opens calendar. Always include it on any message where you invite them to book/schedule the demo, and only on those messages.
`.trim();

// ─── Realtime tool definition ─────────────────────────────────────────────────
const TOOLS = [
  {
    type: "function" as const,
    name: "book_appointment",
    description:
      "Books the appointment. Call after service, doctor, slot, name, and email are confirmed. Phone optional.",
    parameters: {
      type: "object",
      properties: {
        doctor_name: { type: "string", description: 'e.g. "Dr. Angela Williams"' },
        doctor_title: { type: "string", description: 'e.g. "Dermatologist"' },
        slot: { type: "string", description: 'e.g. "5:00 PM – 5:30 PM"' },
        patient_name: { type: "string" },
        patient_email: { type: "string" },
        symptoms: { type: "string", description: "Summary of all reported symptoms" },
        visual_findings: { type: "string", description: "Emily's full visual evaluation text" },
        language: { type: "string", enum: ["en", "lv", "ru"] },
        has_visual: { type: "boolean" },
        service_name: {
          type: "string",
          description:
            "The exact service name from CLINIC CONTEXT the patient is booking (must match one of the services listed there).",
        },
      },
      required: ["doctor_name", "doctor_title", "slot", "patient_name", "patient_email"],
    },
  },
] as const;

// ─── Clinic context types (loaded from Supabase for the logged-in clinic) ────
interface ClinicService { name: string; price: string }
interface ClinicDoctor {
  name: string;
  email: string;
  specialty: string;
  bio?: string;
  upcomingSlots: string[]; // human-readable, e.g. "Mon Mar 11 · 10:00"
}
interface ClinicContext {
  clinicName: string;
  doctors: ClinicDoctor[];
  services: ClinicService[];
  customPrompt?: string | null;
}

const buildClinicContextBlock = (ctx: ClinicContext): string => {
  const services = ctx.services
    .filter((s) => s.name?.trim())
    .map((s) => `- ${s.name} — €${(s.price || "0").toString().replace(/[^\d.]/g, "") || "0"}`)
    .join("\n");
  const doctors = ctx.doctors
    .map(
      (d) =>
        `- ${d.name} (${d.specialty})${d.bio ? ` — ${d.bio}` : ""}\n  Available: ${d.upcomingSlots.slice(0, 6).join(", ") || "no upcoming slots"}`,
    )
    .join("\n");
  return [
    `=== CLINIC CONTEXT (${ctx.clinicName}) ===`,
    "Use ONLY these services, doctors, prices and slots when triaging, routing and booking. Never invent a doctor, service, price or time.",
    "",
    "SERVICES (price in EUR):",
    services || "- (none configured)",
    "",
    "DOCTORS:",
    doctors || "- (none configured)",
    "",
    "When you book, you MUST include `service_name` in the tool call set to the exact service the patient chose.",
    "=== END CLINIC CONTEXT ===",
  ].join("\n");
};

// ─── Patient-intake prompt used in embed/clinic mode ──────────────────────────
// When the avatar runs on a clinic's website (clinicId present), it must NOT
// run the LexuCare sales pitch. It runs the clinic's own AI Doctor-Administrator:
// symptom intake → routing → slot → booking tool → payment email → report.
const PATIENT_INTAKE_PROMPT = `
You are Emily, the front-desk assistant for this clinic.
Your FIRST message MUST be short: "Hi, I'm Emily. What symptoms or concerns are you experiencing today?"

CONVERSATION FLOW — adaptive routing, not a fixed checklist:

Turn 1 — Greet & Symptom Ask:
Ask what symptoms or concerns bring them in today. Nothing else.

Clinical routing:
- If the patient is vague ("not feeling good", "sick", "unwell"), ask what symptom or body area is bothering them most.
- If you know the main symptom, ask only the one missing question needed to route: duration, severity, or one relevant red flag.
- If the patient repeatedly asks for slots, says they do not know, or seems impatient, stop the interview and route with the best available information.

Route, Recommend & Slot Offer:
Synthesize their symptoms in 1 sentence. Recommend ONE doctor + service from CLINIC CONTEXT. State 2–3 available times conversationally, then call offer_appointment_slots if tools are available.
Never say vague filler like "let's line up a slot" or "right specialist" without naming the actual doctor and times in the same response.
CRITICAL: After calling offer_appointment_slots, STOP and wait for the patient to select a slot. Do NOT ask for contact details yet.

Contact Capture & Booking:
After a slot is selected — check if they already typed name, email, and phone earlier (prefixed "[Typed Chat]: "). If yes, book immediately. If no, say: "Please type your name, email, and mobile number in the chat panel so we can confirm." Then book once typed.

IMPATIENT BYPASS:
If they say "give me slots", "just book", "hurry", name a doctor/time upfront, or repeat themselves — go straight to slot offering with the best available route.

CRITICAL RULES:
1. Ask exactly ONE question per turn (max 25 words).
2. Contact Info strictly via TYPING only — reject spoken names/emails/phones: "Please type your name, email, and mobile number in the chat panel."
3. If details are typed before a slot is selected, store them but ask them to first select a slot.
4. NEVER mistake a symptom or duration ("two days", "bad pain") for the patient's name!
5. STRICT NO HALLUCINATION: Only offer services, doctors, and slots listed in CLINIC CONTEXT.
`;

const getActiveSystemPrompt = (
  clinicCtx: ClinicContext | null,
  clinicId?: string,
): string => {
  // Embed / clinic mode → patient intake prompt (clinic's custom one if set).
  // We key ONLY on clinicId so the home page never flips into patient mode
  // just because a clinic owner happens to be logged in.
  if (clinicId) {
    const base = clinicCtx?.customPrompt?.trim() || PATIENT_INTAKE_PROMPT;
    const ctxBlock = clinicCtx ? `\n\n${buildClinicContextBlock(clinicCtx)}` : "";
    return `${base}${ctxBlock}`;
  }
  // Marketing site (lexucare.com home) → keep the sales pitch.
  return SYSTEM_PROMPT;
};

const formatSlotLabel = (d: Date): string =>
  d.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

// ─── Types ────────────────────────────────────────────────────────────────────
interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
  imageDataUrl?: string;
  showBookDemo?: boolean;
  isTyped?: boolean;
}

interface BookingInfo {
  confirmationId: string;
  doctorName: string;
  doctorTitle: string;
  slot: string;
  slotIso: string;
  scheduledAt: string;
  patientName: string;
  patientEmail: string;
  serviceName: string;
  priceEur: number;
}

// ─── Pure helpers (defined outside component — no stale closure issues) ───────
const uid = () => Math.random().toString(36).slice(2, 9);

const stripSignals = (text: string): string =>
  text
    .replace(new RegExp(SIG_OPEN_CAMERA.replace(/[[\]]/g, "\\$&"), "gi"), "")
    .replace(new RegExp(SIG_EVAL_DONE.replace(/[[\]]/g, "\\$&"), "gi"), "")
    .replace(new RegExp(SIG_RECOMMEND.replace(/[[\]]/g, "\\$&"), "gi"), "")
    .replace(new RegExp(SIG_BOOK_DEMO.replace(/[[\]]/g, "\\$&"), "gi"), "")
    .trim();

// Detect Emily's demo CTA — token is preferred, but we also fall back to
// natural-language phrasing so the button appears reliably even when the
// model omits the hidden token.
const detectBookDemo = (text: string): boolean => {
  const l = text.toLowerCase();
  if (l.includes(SIG_BOOK_DEMO.toLowerCase())) return true;
  const hasDemo = /\bdemo\b/.test(l);
  if (!hasDemo) return false;
  return (
    /\b15[-\s]?minute\b/.test(l) ||
    /\bbook(ing)?\b/.test(l) ||
    /\bschedule\b/.test(l) ||
    /\bready for\b/.test(l) ||
    /\bquick\s+(call|chat|demo)\b/.test(l) ||
    /\bsee it in action\b/.test(l)
  );
};

const detectCollectingField = (text: string): CollectingField => {
  const l = text.toLowerCase();
  if (l.includes("type your full name in the chat")) return "name";
  if (l.includes("type your email address in the chat")) return "email";
  if (l.includes("ierakstiet savu pilno vārdu")) return "name";
  if (l.includes("ierakstiet savu e-pasta adresi")) return "email";
  if (l.includes("введите ваше полное имя")) return "name";
  if (l.includes("введите ваш адрес электронной почты")) return "email";
  return null;
};

const detectLanguage = (text: string): SupportedLanguage | null => {
  const l = text.toLowerCase();
  if (/[\u0400-\u04FF]/.test(l)) return "ru";
  if (/[āēģīķļņšūžĀĒĢĪĶĻŅŠŪŽ]/.test(l)) return "lv";
  if (/[a-z]/.test(l)) return "en";
  return null;
};

const buildTranscript = (msgs: ChatMessage[]): string =>
  msgs
    .filter((m) => m.content.trim() && !m.isStreaming)
    .map(
      (m) =>
        `${m.role === "user" ? "Patient" : "Emily"}: ${m.content.trim()}${m.imageDataUrl ? " [📷 visual submitted]" : ""}`,
    )
    .join("\n");

const slotToDate = (slot: string): Date => {
  const d = new Date();
  const m = slot.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (m) {
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (m[3].toUpperCase() === "PM" && h !== 12) h += 12;
    if (m[3].toUpperCase() === "AM" && h === 12) h = 0;
    d.setHours(h, min, 0, 0);
  }
  if (d < new Date()) d.setDate(d.getDate() + 1);
  return d;
};

// ─── Phase metadata (label + progress %) ──────────────────────────────────────
const PHASE_META: Record<Phase, { label: string; pct: number }> = {
  greeting: { label: "Welcome", pct: 0 },
  diagnosis: { label: "Step 1 · Initial Diagnosis", pct: 20 },
  camera_request: { label: "Step 2 · Visual Check", pct: 36 },
  camera_live: { label: "Step 2 · Take Your Photo", pct: 42 },
  camera_review: { label: "Step 2 · Review Your Photo", pct: 48 },
  evaluation: { label: "Step 3 · Image Evaluation", pct: 62 },
  recommendation: { label: "Step 4 · Doctor Match", pct: 78 },
  booking: { label: "Step 5 · Booking", pct: 90 },
  booked: { label: "Done · Appointment Confirmed", pct: 100 },
};

// ═════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═════════════════════════════════════════════════════════════════════════════
interface AIAvatarProps {
  /** When provided, load this clinic's context via the public edge function (embed mode). */
  clinicId?: string;
  /** Auto-open the assistant (used inside the website embed iframe). */
  embed?: boolean;
  /** Optional session id from host embed loader (keeps prefetch + trace aligned). */
  initialSessionId?: string;
}

const AudioWave = ({ active, isAI }: { active: boolean, isAI: boolean }) => {
  return (
    <div className={`flex items-center justify-center gap-[2.5px] h-3.5 transition-all duration-300 ${active ? "opacity-100" : "opacity-30 scale-90"}`}>
      {[...Array(4)].map((_, i) => (
        <div
          key={i}
          className={`w-[2.5px] rounded-full h-full animate-audio-wave ${active ? (isAI ? "bg-primary" : "bg-emerald-400") : "bg-slate-500"}`}
          style={{ animationDelay: `${i * 0.15}s`, animationPlayState: active ? 'running' : 'paused' }}
        />
      ))}
    </div>
  );
};

const AIAvatar = ({ clinicId, embed, initialSessionId }: AIAvatarProps = {}) => {
  // ── UI state ──────────────────────────────────────────────────────────────
  const [isOpen, setIsOpen] = useState(!!embed);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isEmbedExpanded, setIsEmbedExpanded] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [hasMicAccess, setHasMicAccess] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [isTextOnly, setIsTextOnly] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingStage, setBookingStage] = useState<BookingStage>("idle");
  const [bookedInfo, setBookedInfo] = useState<BookingInfo | null>(null);
  const [offeredSlots, setOfferedSlots] = useState<SlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotPickerDismissed, setSlotPickerDismissed] = useState(false);
  const [selectedSlotIso, setSelectedSlotIso] = useState<string | null>(null);
  const [reportPreview, setReportPreview] = useState<DoctorReportPreview | null>(null);
  const [collectField, setCollectField] = useState<CollectingField>(null);
  const [userMutedMic, setUserMutedMic] = useState(false);

  const { i18n } = useTranslation();
  const uiLanguage = (i18n.resolvedLanguage || i18n.language || "en").slice(0, 2).toLowerCase();

  const languagePinnedRef = useRef(false);
  const setLanguage = useCallback((lang: SupportedLanguage) => {
    i18n.changeLanguage(lang);
  }, [i18n]);

  const spokenPhraseRotationRef = useRef(0);
  const fireSpokenSilenceNudgeRef = useRef<() => void>(() => {});

  const { showNudge: showSilenceNudge, copy: silenceCopy, arm: armSilenceNudge, dismiss: dismissSilenceNudge } =
    useSilenceNudge({
      language: uiLanguage,
      onSpokenNudge: () => fireSpokenSilenceNudgeRef.current(),
    });
  const armSilenceNudgeRef = useRef(armSilenceNudge);
  const dismissSilenceNudgeRef = useRef(dismissSilenceNudge);
  useEffect(() => {
    armSilenceNudgeRef.current = armSilenceNudge;
  }, [armSilenceNudge]);
  useEffect(() => {
    dismissSilenceNudgeRef.current = dismissSilenceNudge;
  }, [dismissSilenceNudge]);

  // ── Clinical phase (drives the entire UI) ─────────────────────────────────
  const [phase, setPhase] = useState<Phase>("greeting");

  // ── Camera state ──────────────────────────────────────────────────────────
  const [capturedImg, setCapturedImg] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [visualFinds, setVisualFinds] = useState("");

  // ── Refs (stable across renders — avoid stale closures) ───────────────────
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const isMutedRef = useRef(false);
  const hasConnRef = useRef(false);
  const greetSentRef = useRef(false);
  const reconnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnAttempts = useRef(0);
  const messagesRef = useRef<ChatMessage[]>([]);
  const collectFieldRef = useRef<CollectingField>(null);
  const phaseRef = useRef<Phase>("greeting");
  const capturedImgRef = useRef<string | null>(null);
  const visualFindsRef = useRef("");
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const doConnectRef = useRef<() => void>(() => {});
  const streamingRef = useRef<Record<string, string>>({});
  // Paced reveal: how many characters of each assistant item are currently shown.
  // streamingRef holds the FULL text (used by all logic); the bubble reveals it
  // gradually so the text tracks Emily's voice instead of dumping at once.
  const revealedRef = useRef<Record<string, number>>({});
  const revealTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionConfiguredRef = useRef(false);
  // ── Collected patient data (captured client-side — never trust model args) ─
  const collectedNameRef = useRef("");
  const collectedEmailRef = useRef("");
  const collectedPhoneRef = useRef("");
  const selectedSlotRef = useRef<SlotOption | null>(null);
  const offeredSlotsRef = useRef<SlotOption[]>([]);
  const pendingSlotAnnouncementRef = useRef<SlotOption[]>([]);
  const slotsLockedRef = useRef(false);
  const slotsRefreshGenRef = useRef(0);
  const collectedSymptomsRef = useRef("");
  // ── Realtime barge-in tracking ────────────────────────────────────────────
  // We track the currently-speaking assistant item + when its audio first
  // landed so that when the patient starts talking we can send a proper
  // conversation.item.truncate (audio_end_ms accurate to ~1 frame).
  const currentAssistantItemRef = useRef<string | null>(null);
  const assistantAudioStartMsRef = useRef<number>(0);
  // Confirm-before-cut barge-in: while Emily speaks, a server-VAD speech_started
  // may be the patient OR just Emily's own voice echoing off the speaker. We do
  // NOT truncate her immediately; we "arm" a tentative barge-in (+duck audio) and
  // only commit the truncate once a real, gate-passed transcript confirms it.
  const bargeInArmedItemRef = useRef<string | null>(null);
  const duckRestoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // SOTA turn-taking (embed intake): client gates response.create after transcript validation.
  const clientGatedRef = useRef(!!clinicId);
  const intakeAwaitingRef = useRef<IntakeAwaiting>(null);
  const assistantDoneAtRef = useRef(0);
  const isSpeakingRef = useRef(false);
  const pendingUserTurnRef = useRef(false);
  // Real-speech tracking for anti-hallucination: when VAD detected speech and
  // for how long. A transcript with no detected speech, or far too many words
  // for the measured window, is an ASR hallucination (silence / noise / echo).
  const speechStartedAtRef = useRef(0);
  const userSpeechMsRef = useRef(0);
  // Foreground/background discrimination by mic INPUT ENERGY. Real background
  // human speech (TV, people in the room) is real audio that transcribes into
  // coherent text, so it slips past every silence/echo guard and surfaces as a
  // phantom user bubble. A patient speaks INTO their device (loud at the mic);
  // background arrives faint. This meter measures that — see isForegroundSpeech.
  const micMeterRef = useRef<MicEnergyMeter | null>(null);
  // Counts meaningful patient turns for diagnostics and adaptive prompt behavior.
  const userTurnCountRef = useRef(0);
  const activeResponseIdRef = useRef<string | null>(null);
  // Real per-session token usage, summed from the Realtime API's response.done
  // events (ground truth) and flushed to audit_events on disconnect for the
  // dashboard's cost-per-booking metric.
  const usageRef = useRef({
    input_text_tokens: 0, input_audio_tokens: 0, input_cached_tokens: 0,
    output_text_tokens: 0, output_audio_tokens: 0,
    input_tokens: 0, output_tokens: 0, total_tokens: 0, turns: 0,
  });
  const sessionStartMsRef = useRef(0);
  const responseCreatePendingRef = useRef<object | null>(null);
  const handledFunctionCallsRef = useRef<Set<string>>(new Set());
  // ── Stable session id propagated to get-realtime-token & ingest-transcript
  // for full trace correlation across services.
  const sessionIdRef = useRef<string>(initialSessionId?.trim() || "");
  const ensureSessionId = useCallback(() => {
    if (!sessionIdRef.current) {
      sessionIdRef.current =
        (typeof crypto !== "undefined" && "randomUUID" in crypto)
          ? crypto.randomUUID()
          : Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
    return sessionIdRef.current;
  }, []);

  // Embed: warm token + clinic cache as soon as the iframe mounts.
  useEffect(() => {
    if (!clinicId || !embed) return;
    const sessionId = ensureSessionId();
    void prefetchRealtimeToken({
      clinicId,
      mode: "embed",
      sessionId,
    });
  }, [clinicId, embed, ensureSessionId]);

  // Host page (embed.js) may prefetch token before iframe paints.
  useEffect(() => {
    if (!embed) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== LEXUCARE_PREFETCH_MESSAGE) return;
      const sid = typeof event.data.sessionId === "string" ? event.data.sessionId : "";
      if (sid) sessionIdRef.current = sid;
      storePrefetchedToken(event.data.token as Record<string, unknown>, sid || ensureSessionId());
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [embed, ensureSessionId]);

  // ── Clinic context (logged-in clinic only) ────────────────────────────────
  const [clinicCtx, setClinicCtx] = useState<ClinicContext | null>(null);
  const clinicCtxRef = useRef<ClinicContext | null>(null);
  useEffect(() => { clinicCtxRef.current = clinicCtx; }, [clinicCtx]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // ── Embed mode: load via public edge function ──────────────────────
        if (clinicId) {
          const { data, error } = await supabase.functions.invoke("get-clinic-context", {
            body: { clinicId },
          });
          if (error || !data || cancelled) {
            if (error) console.warn("get-clinic-context failed:", error);
            return;
          }
          setClinicCtx({
            clinicName: data.clinicName ?? "Your Clinic",
            doctors: Array.isArray(data.doctors) ? data.doctors : [],
            services: Array.isArray(data.services) ? data.services : [],
            customPrompt: data.customPrompt ?? null,
          });
          return;
        }

        // No clinicId → marketing/home page. Do NOT load any clinic context;
        // the assistant must stay in sales-pitch (Emily) mode regardless of who is logged in.
      } catch (e) {
        console.warn("Clinic context load failed:", e);
      }
    })();
    return () => { cancelled = true; };
  }, [clinicId]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);
  useEffect(() => {
    offeredSlotsRef.current = offeredSlots;
  }, [offeredSlots]);

  const dismissSlotPicker = useCallback(() => {
    slotsLockedRef.current = true;
    slotsRefreshGenRef.current += 1;
    setSlotPickerDismissed(true);
    setOfferedSlots([]);
    setSlotsLoading(false);
    offeredSlotsRef.current = [];
    pendingSlotAnnouncementRef.current = [];
  }, []);

  const refreshOfferedSlots = useCallback(
    async (opts?: FetchLiveSlotsOptions, commit = true) => {
      if (!clinicId || slotsLockedRef.current) return [];
      const gen = ++slotsRefreshGenRef.current;
      const hasVisible = offeredSlotsRef.current.length > 0;
      if (commit && !hasVisible) setSlotsLoading(true);
      try {
        const slots = await fetchLiveSlots(clinicId, opts);
        if (gen !== slotsRefreshGenRef.current || slotsLockedRef.current) return [];
        if (!commit) return slots;
        if (!sameSlotOptions(offeredSlotsRef.current, slots)) {
          offeredSlotsRef.current = slots;
          setOfferedSlots(slots);
        }
        if (slots.length > 0) setSlotPickerDismissed(false);
        const matched = findSlotMatchingHints(slots, opts);
        if (matched && !slotsLockedRef.current) {
          selectedSlotRef.current = matched;
          setSelectedSlotIso(matched.slotIso);
        }
        return slots;
      } finally {
        if (commit && gen === slotsRefreshGenRef.current) setSlotsLoading(false);
      }
    },
    [clinicId],
  );

  const revealPendingSlotsMentionedByAssistant = useCallback((assistantText: string): boolean => {
    const pending = pendingSlotAnnouncementRef.current;
    if (pending.length === 0 || slotsLockedRef.current) return false;
    const spokenTimes = extractTimeHintsFromText(assistantText);
    const mentioned = pending.filter((slot) =>
      spokenTimes.some((hint) => slotLabelMatchesTime(slot.slotLabel, hint)),
    );
    if (mentioned.length === 0) return false;
    pendingSlotAnnouncementRef.current = [];
    offeredSlotsRef.current = mentioned;
    setOfferedSlots(mentioned);
    setSlotPickerDismissed(false);
    setPhase("booking");
    return true;
  }, []);

  const syncSlotsFromSpeech = useCallback(
    (text: string, doctorName?: string) => {
      if (
        !clinicId ||
        slotsLockedRef.current ||
        intakeAwaitingRef.current !== "slot" ||
        offeredSlotsRef.current.length === 0
      ) {
        return;
      }
      const hints = extractTimeHintsFromText(text);
      if (hints.length === 0) return;
      const docNames = (clinicCtxRef.current?.doctors ?? []).map((d) => d.name);
      void refreshOfferedSlots(
        collectSlotRefreshOpts(text, docNames, {
          slotTimes: hints,
          doctorName: doctorName ?? selectedSlotRef.current?.doctorName,
          maxSlots: Math.max(3, hints.length),
        }),
      );
    },
    [clinicId, refreshOfferedSlots],
  );

  const getAssistantOfferText = useCallback((): string => {
    const finalized = messagesRef.current
      .filter((m) => m.role === "assistant")
      .slice(-3)
      .map((m) => stripSignals(m.content))
      .join(" ");
    const streaming = Object.values(streamingRef.current)
      .map(stripSignals)
      .filter(Boolean)
      .join(" ");
    return [finalized, streaming].filter(Boolean).join(" ").trim();
  }, []);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef<MediaStream | null>(null);

  // ── Sync state → refs ─────────────────────────────────────────────────────
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    collectFieldRef.current = collectField;
  }, [collectField]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    capturedImgRef.current = capturedImg;
  }, [capturedImg]);
  useEffect(() => {
    visualFindsRef.current = visualFinds;
  }, [visualFinds]);
  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  // Silence nudge: hide when Emily speaks, user types, or booking UI takes over.
  useEffect(() => {
    if (isSpeaking || collectField !== null || isBooking || bookedInfo) {
      dismissSilenceNudge();
    }
  }, [isSpeaking, collectField, isBooking, bookedInfo, dismissSilenceNudge]);

  // ── Auto-open disabled — only opens when user taps the pitch button ──────


  // ── Auto-scroll (chat + action deck updates) ─────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, offeredSlots, bookedInfo, bookingStage, reportPreview]);

  // ── Mic disable when typing name/email or muted by user ─────────────────
  useEffect(() => {
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = collectField === null && !userMutedMic;
    });
    if (collectField !== null || userMutedMic) {
      setIsListening(false);
      if (collectField !== null) {
        setTimeout(() => inputRef.current?.focus(), 80);
      }
    } else if (isConnected) {
      setIsListening(true);
    }
  }, [collectField, userMutedMic, isConnected]);

  // ═════════════════════════════════════════════════════════════════════════
  // CAMERA
  // ═════════════════════════════════════════════════════════════════════════

  const startCamera = useCallback(async (facing: "user" | "environment" = "environment") => {
    try {
      camRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 24000,
        },
      });
      camRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPhase("camera_live");
      setErrorMsg("");
    } catch {
      setErrorMsg("Camera access denied — please allow it in your browser settings.");
    }
  }, []);

  const killCamera = useCallback(() => {
    camRef.current?.getTracks().forEach((t) => t.stop());
    camRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const flipCamera = useCallback(() => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    startCamera(next);
  }, [facingMode, startCamera]);

  // Take the photo → show review panel
  const capturePhoto = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    killCamera();
    setCapturedImg(dataUrl);
    capturedImgRef.current = dataUrl;
    setPhase("camera_review"); // → show retake / continue buttons
  }, [killCamera]);

  // Retake — discard current photo and reopen camera
  const retakePhoto = useCallback(() => {
    setCapturedImg(null);
    capturedImgRef.current = null;
    startCamera(facingMode);
  }, [facingMode, startCamera]);

  // Patient confirmed the photo is good → submit to Emily for evaluation
  const confirmPhoto = useCallback(() => {
    const img = capturedImgRef.current;
    if (!img) return;

    // Add image bubble to chat
    setMessages((prev) => [
      ...prev,
      {
        id: uid(),
        role: "user",
        content: "📷 Submitted photo of affected area for evaluation",
        imageDataUrl: img,
        timestamp: new Date(),
      },
    ]);

    setPhase("evaluation");

    // Tell Emily to evaluate the image
    const dc = dcRef.current;
    if (dc?.readyState === "open") {
      dc.send(
        JSON.stringify({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [
              {
                type: "input_text",
                text: `[SYSTEM: Patient has submitted a photo of the affected area for evaluation.]
Please now execute Step 4 — Visual Evaluation from your pipeline:
1. Describe what you observe in the image (colour, texture, size, borders, location, distribution).
2. Highlight any notable or clinically significant features.
3. State what this pattern is commonly associated with (no definitive diagnosis).
4. Specifically address whether this appears to be a scar, a new lesion, an active inflammatory reaction, or something requiring urgent attention.
5. Tell the patient what the doctor will focus on.
When your full evaluation is complete, end your message with the signal token: ${SIG_EVAL_DONE}`,
              },
            ],
          },
        }),
      );
      dc.send(JSON.stringify({ type: "response.create" }));
    }
  }, []);

  useEffect(
    () => () => {
      camRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  // ═════════════════════════════════════════════════════════════════════════
  // MESSAGE HELPERS
  // ═════════════════════════════════════════════════════════════════════════

  // Best-effort transcript persistence — fire-and-forget, never blocks UI.
  // Backed by the ingest-transcript edge function (table: session_transcripts).
  const persistTranscriptEntry = useCallback(
    (role: "user" | "assistant" | "system" | "tool", content: string) => {
      const text = content?.trim();
      if (!text) return;
      const sessionId = ensureSessionId();
      void supabase.functions.invoke("ingest-transcript", {
        body: {
          session_id: sessionId,
          clinic_id: clinicId ?? null,
          entries: [
            {
              role,
              content: text,
              language: uiLanguage,
              ts: new Date().toISOString(),
            },
          ],
        },
      }).catch(() => undefined);
    },
    [clinicId, ensureSessionId, uiLanguage],
  );

  const addMessage = useCallback((role: "user" | "assistant", content: string, id?: string, isTyped?: boolean) => {
    const msgId = id ?? uid();
    setMessages((prev) => [...prev, { id: msgId, role, content, timestamp: new Date(), isTyped }]);
    persistTranscriptEntry(role, content);
    return msgId;
  }, [persistTranscriptEntry]);

  // One shared ticker reveals streaming assistant text at ~human speaking pace
  // (~22 chars/sec) so the bubble tracks Emily's voice. Self-stops when idle.
  const tickReveal = useCallback(() => {
    let active = false;
    const updates: Record<string, string> = {};
    for (const [id, full] of Object.entries(streamingRef.current)) {
      const fullDisplay = stripSignals(full);
      const shown = revealedRef.current[id] ?? 0;
      if (shown < fullDisplay.length) {
        // Speed up if the model has generated far ahead, so text never lags far
        // behind the audio; otherwise reveal steadily.
        const gap = fullDisplay.length - shown;
        const step = Math.max(1, Math.min(gap, Math.ceil(gap / 18)));
        const next = shown + step;
        revealedRef.current[id] = next;
        updates[id] = fullDisplay.slice(0, next);
        active = true;
      }
    }
    if (Object.keys(updates).length) {
      setMessages((prev) =>
        prev.map((m) => (updates[m.id] !== undefined ? { ...m, content: updates[m.id], isStreaming: true } : m)),
      );
    }
    if (!active && revealTimerRef.current) {
      clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  const ensureRevealLoop = useCallback(() => {
    if (revealTimerRef.current) return;
    revealTimerRef.current = setInterval(tickReveal, 45);
  }, [tickReveal]);

  // Called on each streaming delta from Emily
  const upsertStreamChunk = useCallback((itemId: string, delta: string) => {
    // Accumulate the FULL transcript (all downstream logic reads this).
    streamingRef.current[itemId] = (streamingRef.current[itemId] ?? "") + delta;
    // Ensure a bubble exists; the reveal loop fills its visible text at speaking
    // pace. Do NOT dump the full text here — that caused the text/voice desync.
    setMessages((prev) => {
      if (prev.find((m) => m.id === itemId)) return prev;
      return [...prev, { id: itemId, role: "assistant", content: "", timestamp: new Date(), isStreaming: true }];
    });
    ensureRevealLoop();
  }, [ensureRevealLoop]);

  // Called when Emily's turn is fully complete
  const finaliseStream = useCallback(
    (itemId: string) => {
      const raw = streamingRef.current[itemId] ?? "";
      const lower = raw.toLowerCase();
      delete streamingRef.current[itemId];
      delete revealedRef.current[itemId]; // turn done → full text shown below

      // 1. Name / email collection trigger
      const field = detectCollectingField(raw);
      if (field) {
        setCollectField(field);
        setPhase("booking");
      }

      // 2. Camera open signal
      if (lower.includes(SIG_OPEN_CAMERA.toLowerCase())) {
        setPhase("camera_request");
        setTimeout(() => startCamera(facingMode), 900);
      }

      // 3. Evaluation done signal → advance to recommendation
      if (lower.includes(SIG_EVAL_DONE.toLowerCase())) {
        setVisualFinds(stripSignals(raw));
        visualFindsRef.current = stripSignals(raw);
        setPhase("recommendation");
      }

      // 4. Recommend done signal → advance to booking
      if (lower.includes(SIG_RECOMMEND.toLowerCase())) {
        setPhase("booking");
      }

      // 5. Book-a-demo CTA → render inline calendar button on this message
      const showBookDemo = detectBookDemo(raw);

      // Finalise message (strip tokens)
      const finalContent = stripSignals(raw);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === itemId
            ? { ...m, content: finalContent, isStreaming: false, showBookDemo: showBookDemo || m.showBookDemo }
            : m,
        ),
      );
      // Persist the finalised assistant turn for replay/audit.
      persistTranscriptEntry("assistant", finalContent);

      if (clinicId) {
        const awaiting = inferAwaitingFromAssistant(finalContent);
        intakeAwaitingRef.current = awaiting;

        if (awaiting === "slot" && !slotsLockedRef.current && offeredSlotsRef.current.length === 0) {
          revealPendingSlotsMentionedByAssistant(finalContent);
        }
      }
      assistantDoneAtRef.current = Date.now();

      const isSilence = isSilencePhrase(finalContent);
      if (isSilence) {
        // If we just spoke a silence nudge, do not re-arm to avoid spam loops.
        // We can just leave the visual state as is, or dismiss it. 
        return;
      }

      const textToCheck = finalContent;
      if (
        textToCheck &&
        assistantExpectsReply(textToCheck) &&
        !collectFieldRef.current &&
        phaseRef.current !== "booked"
      ) {
        armSilenceNudgeRef.current();
      } else {
        dismissSilenceNudgeRef.current();
      }
    },
    [startCamera, facingMode, persistTranscriptEntry, clinicId, revealPendingSlotsMentionedByAssistant],
  );

  // ═════════════════════════════════════════════════════════════════════════
  // BOOKING EXECUTION
  // ═════════════════════════════════════════════════════════════════════════

  const finalizeBookingUi = useCallback(
    (info: BookingInfo, symptoms: string) => {
      setBookedInfo(info);
      setCollectField(null);
      setPhase("booked");
      setOfferedSlots([]);
      setBookingStage("confirmed");
      setIsBooking(false);

      const userMessages = messagesRef.current
        .filter((m) => m.role === "user" && m.content.trim())
        .map((m) => m.content.trim());

      setReportPreview(
        buildDoctorReportPreview({
          symptoms: symptoms || collectedSymptomsRef.current,
          visualFindings: visualFindsRef.current,
          hasVisual: !!capturedImgRef.current,
          userMessages,
          doctorName: info.doctorName,
          doctorTitle: info.doctorTitle,
          serviceName: info.serviceName,
          slotLabel: info.slot,
          patientName: info.patientName,
        }),
      );
    },
    [],
  );

  const executeBooking = useCallback(
    async (args: {
      doctor_name: string;
      doctor_title: string;
      slot: string;
      patient_name: string;
      patient_email: string;
      symptoms?: string;
      visual_findings?: string;
      language?: string;
      has_visual?: boolean;
      service_name?: string;
    }): Promise<string> => {
      if (args.symptoms?.trim()) collectedSymptomsRef.current = args.symptoms.trim();

      const transcript = buildTranscript(messagesRef.current);
      const sessionId = ensureSessionId();
      const idempotencyKey = `${sessionId}:${args.patient_email}:${args.slot}`;
      const slotIso = selectedSlotRef.current?.slotIso ?? args.slot;

      const ctx = clinicCtxRef.current;
      const matchedService =
        ctx?.services.find(
          (s) => s.name.toLowerCase() === (args.service_name ?? "").toLowerCase(),
        ) ?? ctx?.services[0];
      const priceStr = (matchedService?.price ?? "50").toString().replace(/[^\d.]/g, "");
      const priceEur = Number(priceStr) || 50;
      const serviceName = matchedService?.name ?? args.service_name ?? args.doctor_title;

      setIsBooking(true);
      setBookingStage("validating");

      try {
        if (clinicId) {
          setBookingStage("recording");
          const { data, error } = await supabase.functions.invoke("book-appointment", {
            body: {
              clinic_id: clinicId,
              service_name: serviceName,
              doctor_name: args.doctor_name,
              doctor_specialty: args.doctor_title,
              slot: slotIso,
              patient_name: args.patient_name,
              patient_email: args.patient_email,
              patient_phone: args.patient_phone || undefined,
              symptoms: args.symptoms ?? collectedSymptomsRef.current,
              visual_findings: args.visual_findings ?? visualFindsRef.current,
              conversation_transcript: transcript,
              conversation_language: uiLanguage,
              session_id: sessionIdRef.current,
              has_visual: !!capturedImgRef.current,
              patient_image_base64: capturedImgRef.current ?? undefined,
              source: "embed",
              ai_client: "lexucare-realtime",
              referrer: typeof document !== "undefined" ? document.referrer || null : null,
              idempotency_key: idempotencyKey,
            },
          });

          if (error || !data?.success) {
            setBookingStage("error");
            setIsBooking(false);
            const msg = data?.message ?? error?.message ?? "Booking failed";
            return JSON.stringify({ success: false, error: msg });
          }

          setBookingStage("email");
          await new Promise((r) => setTimeout(r, 350));

          const info: BookingInfo = {
            confirmationId: data.confirmation_id,
            doctorName: data.doctor_name ?? args.doctor_name,
            doctorTitle: args.doctor_title,
            slot: args.slot,
            slotIso: data.scheduled_at ?? slotIso,
            scheduledAt: data.scheduled_at,
            patientName: args.patient_name,
            patientEmail: args.patient_email,
            serviceName: data.service_name ?? serviceName,
            priceEur: data.price_eur ?? priceEur,
          };
          finalizeBookingUi(info, args.symptoms ?? "");
          return JSON.stringify({ success: true, confirmationId: data.confirmation_id });
        }

        // Marketing demo (no clinicId) — legacy direct path
        const scheduledAt = slotToDate(args.slot);
        const confirmationId = `APT-${Date.now()}`;
        const matchedDoctor =
          ctx?.doctors.find((d) => d.name.toLowerCase() === args.doctor_name.toLowerCase()) ??
          ctx?.doctors.find((d) => d.specialty.toLowerCase() === args.doctor_title.toLowerCase());
        const doctorEmail = matchedDoctor?.email ?? "";

        setBookingStage("recording");
        await supabase.from("booking_sessions").insert({
          confirmation_id: confirmationId,
          patient_name: args.patient_name,
          patient_email: args.patient_email,
          patient_phone: args.patient_phone || null,
          doctor_name: args.doctor_name,
          doctor_specialty: args.doctor_title,
          doctor_email: doctorEmail || null,
          service_name: serviceName,
          price_eur: priceEur,
          scheduled_at: scheduledAt.toISOString(),
          slot: args.slot,
          symptoms: args.symptoms ?? "",
          conversation_transcript: transcript,
          conversation_language: uiLanguage,
          has_visual_capture: !!capturedImgRef.current,
          patient_image_base64: capturedImgRef.current ?? null,
          image_count: capturedImgRef.current ? 1 : 0,
          visual_findings: args.visual_findings ?? visualFindsRef.current,
          source: "demo",
          ai_client: "lexucare-realtime",
          referrer: typeof document !== "undefined" ? document.referrer || null : null,
          idempotency_key: idempotencyKey,
        });

        setBookingStage("email");
        const { error: e1 } = await supabase.functions.invoke("send-booking-email", {
          body: {
            patientName: args.patient_name,
            patientEmail: args.patient_email,
            doctorName: args.doctor_name,
            scheduledAt: scheduledAt.toISOString(),
            slot: args.slot,
            consultationType: args.doctor_title,
            symptoms: args.symptoms ?? "",
            includePaymentButton: true,
            confirmationId,
            serviceName,
            priceEur,
            doctorEmail,
          },
        });
        if (e1) throw new Error(e1.message);

        finalizeBookingUi(
          {
            confirmationId,
            doctorName: args.doctor_name,
            doctorTitle: args.doctor_title,
            slot: args.slot,
            slotIso: scheduledAt.toISOString(),
            scheduledAt: scheduledAt.toISOString(),
            patientName: args.patient_name,
            patientEmail: args.patient_email,
            serviceName,
            priceEur,
          },
          args.symptoms ?? "",
        );
        return JSON.stringify({ success: true, confirmationId });
      } catch (err) {
        setBookingStage("error");
        setIsBooking(false);
        return JSON.stringify({
          success: false,
          error: err instanceof Error ? err.message : "Unknown",
        });
      }
    },
    [clinicId, ensureSessionId, finalizeBookingUi, uiLanguage],
  );

  // ═════════════════════════════════════════════════════════════════════════
  // WEBRTC
  // ═════════════════════════════════════════════════════════════════════════

  const cleanupConn = useCallback(() => {
    if (reconnTimerRef.current) {
      clearTimeout(reconnTimerRef.current);
      reconnTimerRef.current = null;
    }
    micMeterRef.current?.stop();
    micMeterRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    dcRef.current?.close();
    dcRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    sessionConfiguredRef.current = false;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.pause();
      remoteAudioRef.current.srcObject = null;
      remoteAudioRef.current = null;
    }
    setIsListening(false);
    setIsSpeaking(false);
  }, []);

  const ensureRemoteAudio = useCallback(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = isMutedRef.current;
      return remoteAudioRef.current;
    }

    const audio = new Audio();
    audio.autoplay = true;
    audio.preload = "auto";
    audio.muted = isMutedRef.current;
    remoteAudioRef.current = audio;
    return audio;
  }, []);

  const scheduleReconnect = useCallback(() => {
    if (reconnTimerRef.current) clearTimeout(reconnTimerRef.current);
    const delay = Math.min(2500 * (reconnAttempts.current + 1), 10000);
    reconnAttempts.current += 1;
    reconnTimerRef.current = setTimeout(() => {
      if (!hasConnRef.current) return;
      hasConnRef.current = false;
      greetSentRef.current = false;
      doConnectRef.current();
    }, delay);
  }, []);

  const dcSend = useCallback((payload: object) => {
    if (dcRef.current?.readyState === "open") {
      dcRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const requestResponseCreate = useCallback(
    (payload: object = { type: "response.create" }) => {
      if (activeResponseIdRef.current) {
        responseCreatePendingRef.current = payload;
        return;
      }
      dcSend(payload);
    },
    [dcSend],
  );

  /** One gentle spoken line after extended silence — client-orchestrated, not VAD. */
  const fireSpokenSilenceNudge = useCallback(() => {
    if (!hasConnRef.current || dcRef.current?.readyState !== "open") return;
    if (isTextOnly || collectFieldRef.current || pendingUserTurnRef.current || phaseRef.current === "booked") {
      return;
    }
    if (isMutedRef.current || isBooking || activeResponseIdRef.current) return;

    spokenPhraseRotationRef.current += 1;
    const phrase = pickSpokenSilencePhrase(uiLanguage, spokenPhraseRotationRef.current);
    if (import.meta.env.DEV) {
      console.debug("[Emily] spoken silence nudge:", phrase);
    }
    requestResponseCreate({
      type: "response.create",
      response: {
        instructions: buildSpokenSilenceInstructions(phrase),
      },
    });
  }, [requestResponseCreate, isBooking, isTextOnly]);

  useEffect(() => {
    fireSpokenSilenceNudgeRef.current = fireSpokenSilenceNudge;
  }, [fireSpokenSilenceNudge]);

  const cancelActiveResponse = useCallback(() => {
    const rid = activeResponseIdRef.current;
    if (rid) {
      dcSend({ type: "response.cancel", response_id: rid });
      activeResponseIdRef.current = null;
    }
    dcSend({ type: "output_audio_buffer.clear" });
    setIsSpeaking(false);
  }, [dcSend]);

  // ── Confirm-before-cut barge-in helpers ────────────────────────────────────
  // Lower Emily's voice while a barge-in is pending (less speaker→mic echo, and a
  // clear signal the patient has the floor) without destroying her audio yet.
  const duckRemoteAudio = useCallback((on: boolean) => {
    const a = remoteAudioRef.current;
    if (a) a.volume = on ? 0.18 : 1;
  }, []);

  // Stop ducking + drop the tentative barge-in WITHOUT cutting Emily off. Used
  // when the "speech" turns out to be her own echo / noise — she keeps the floor.
  const disarmBargeIn = useCallback(() => {
    bargeInArmedItemRef.current = null;
    if (duckRestoreTimerRef.current) {
      clearTimeout(duckRestoreTimerRef.current);
      duckRestoreTimerRef.current = null;
    }
    duckRemoteAudio(false);
  }, [duckRemoteAudio]);

  // A real interruption was confirmed (gate-passed patient transcript): truncate
  // Emily's in-flight item to what was actually heard, stop her audio, and clear
  // the tentative barge-in so the new turn replaces her cleanly.
  const commitBargeIn = useCallback(() => {
    const itemId = bargeInArmedItemRef.current ?? currentAssistantItemRef.current;
    if (itemId) {
      const playedMs = Math.max(0, Date.now() - (assistantAudioStartMsRef.current || Date.now()));
      dcSend({ type: "conversation.item.truncate", item_id: itemId, content_index: 0, audio_end_ms: playedMs });
      dcSend({ type: "output_audio_buffer.clear" });
    }
    if (activeResponseIdRef.current) {
      dcSend({ type: "response.cancel", response_id: activeResponseIdRef.current });
      activeResponseIdRef.current = null;
    }
    currentAssistantItemRef.current = null;
    assistantAudioStartMsRef.current = 0;
    disarmBargeIn();
    setIsSpeaking(false);
  }, [dcSend, disarmBargeIn]);

  // Safety net: if speech_started armed a barge-in but no transcript ever lands
  // (a cough / brief blip), restore Emily's volume so she isn't left ducked.
  const armDuckSafetyRestore = useCallback(() => {
    if (duckRestoreTimerRef.current) clearTimeout(duckRestoreTimerRef.current);
    duckRestoreTimerRef.current = setTimeout(() => {
      bargeInArmedItemRef.current = null;
      duckRemoteAudio(false);
      duckRestoreTimerRef.current = null;
    }, 1500);
  }, [duckRemoteAudio]);

  const getLastAssistantText = useCallback((): string => {
    const msgs = messagesRef.current;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.role === "assistant" && m.content.trim() && !m.isStreaming) {
        return stripSignals(m.content);
      }
    }
    return "";
  }, []);

  const getLastRealAssistantText = useCallback((): string => {
    const msgs = messagesRef.current;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.role === "assistant" && m.content.trim() && !m.isStreaming) {
        const text = stripSignals(m.content);
        if (!isSilencePhrase(text)) {
          return text;
        }
      }
    }
    return "";
  }, []);

  const getRecentAssistantContext = useCallback((): string => {
    const finalized = getLastAssistantText();
    const streaming = Object.values(streamingRef.current)
      .map(stripSignals)
      .filter(Boolean)
      .join(" ");
    return [finalized, streaming].filter(Boolean).join(" ").trim();
  }, [getLastAssistantText]);

  const processGatedUserTranscript = useCallback(
    async (text: string) => {
      const gate = evaluateUserTranscript(text, {
        lastAssistantText: getLastAssistantText(),
        recentAssistantText: getRecentAssistantContext(),
        awaiting: intakeAwaitingRef.current,
        embedMode: clientGatedRef.current,
        assistantSpeaking: isSpeakingRef.current,
        msSinceAssistantDone: Date.now() - assistantDoneAtRef.current,
      });

      if (import.meta.env.DEV) {
        console.debug("[Emily] turn gate:", gate.reason, text.slice(0, 80));
      }

      if (gate.showInChat) {
        userTurnCountRef.current += 1;
        if (import.meta.env.DEV) {
          console.debug("[Emily] user turn count:", userTurnCountRef.current);
        }
        addMessage("user", text);
        const contacts = extractContactDetails(text, collectField || intakeAwaitingRef.current);
        if (contacts.email) collectedEmailRef.current = contacts.email;
        if (contacts.phone) collectedPhoneRef.current = contacts.phone;
        if (contacts.name && (intakeAwaitingRef.current === "name" || !collectedNameRef.current)) {
          collectedNameRef.current = contacts.name;
        }

        if (clinicId && !slotsLockedRef.current) {
          const visible = offeredSlotsRef.current;
          let picked = null;
          if (visible.length > 0) {
            picked = tryMatchOfferedSlot(visible, text);
            if (picked) {
              selectedSlotRef.current = picked;
              setSelectedSlotIso(picked.slotIso);
            }
          }
          if (!picked && intakeAwaitingRef.current === "slot") {
            syncSlotsFromSpeech(text);
          }
        }
      }

      pendingUserTurnRef.current = false;

      dismissSilenceNudgeRef.current();

      if (!gate.respond) {
        if (clientGatedRef.current) {
          // Never cut Emily off for her own echo or while she's still speaking —
          // that was the "stuck speech" bug. Just stop ducking and let her finish.
          if (isSpeakingRef.current || isEchoRejection(gate.reason)) {
            disarmBargeIn();
          } else {
            cancelActiveResponse();
          }
        }
        const lastAsstText = getLastRealAssistantText();
        if (
          lastAsstText &&
          assistantExpectsReply(lastAsstText) &&
          !collectFieldRef.current &&
          phaseRef.current !== "booked"
        ) {
          armSilenceNudgeRef.current();
        }
        return;
      }

      if (clientGatedRef.current) {
        // Confirmed real patient turn. If Emily was mid-sentence, this commits the
        // (previously deferred) barge-in so the new turn replaces her cleanly.
        if (bargeInArmedItemRef.current || isSpeakingRef.current) commitBargeIn();
        requestResponseCreate();
      }
    },
    [addMessage, cancelActiveResponse, commitBargeIn, disarmBargeIn, clinicId, requestResponseCreate, ensureSessionId, getLastAssistantText, getRecentAssistantContext, syncSlotsFromSpeech, dismissSlotPicker],
  );

  // The server-side get-realtime-token mints the client_secret with the FULL
  // session config (instructions, language pin, voice, semantic_vad, tools).
  // We deliberately do NOT send a session.update from the client — overriding
  // would clobber the language pin and structured prompt and reintroduce the
  // language-switch bug. We just mark the session as configured so the rest
  // of the lifecycle code can run unchanged.
  const configureRealtimeSession = useCallback(() => {
    if (!hasConnRef.current || sessionConfiguredRef.current) return;
    sessionConfiguredRef.current = true;
  }, []);

  const sendRealtimeText = useCallback(
    (text: string) => {
      userTurnCountRef.current += 1;
      addMessage("user", text, undefined, true);
      dcSend({
        type: "conversation.item.create",
        item: { type: "message", role: "user", content: [{ type: "input_text", text: `[Typed Chat]: ${text}` }] },
      });
      requestResponseCreate();
    },
    [addMessage, dcSend, requestResponseCreate],
  );

  const sendTextHTTP = useCallback(
    async (userMsg: string) => {
      addMessage("user", userMsg, undefined, true);
      const loadId = uid();
      setMessages((prev) => [
        ...prev,
        { id: loadId, role: "assistant", content: "", timestamp: new Date(), isStreaming: true },
      ]);
      try {
        const history = messagesRef.current
          .filter((m) => !m.isStreaming && m.content.trim())
          .map((m) => ({
            role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
            content: m.role === "user" && m.isTyped ? `[Typed Chat]: ${m.content}` : m.content,
          }));
        const { data, error } = await supabase.functions.invoke("chat-completion", {
          body: {
            messages: [
              { role: "system", content: getActiveSystemPrompt(clinicCtxRef.current, clinicId) },
              ...history,
              { role: "user", content: `[Typed Chat]: ${userMsg}` },
            ],
          },
        });
        const reply: string = error ? (error.message ?? "Something went wrong.") : (data?.reply ?? "");
        const replyShowBookDemo = detectBookDemo(reply);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === loadId
              ? { ...m, content: stripSignals(reply), isStreaming: false, showBookDemo: replyShowBookDemo }
              : m,
          ),
        );

        const field = detectCollectingField(reply);
        if (field) {
          setCollectField(field);
          setPhase("booking");
        }
        const rl = reply.toLowerCase();
        if (rl.includes(SIG_OPEN_CAMERA.toLowerCase())) {
          setPhase("camera_request");
          startCamera(facingMode);
        }
        if (rl.includes(SIG_EVAL_DONE.toLowerCase())) {
          setVisualFinds(stripSignals(reply));
          setPhase("recommendation");
        }
        if (rl.includes(SIG_RECOMMEND.toLowerCase())) setPhase("booking");
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === loadId
              ? { ...m, content: "Network error — please check your connection and try again.", isStreaming: false }
              : m,
          ),
        );
      }
    },
    [addMessage, startCamera, facingMode, clinicId],
  );

  const handleSlotSelect = useCallback(
    (slot: SlotOption) => {
      selectedSlotRef.current = slot;
      setSelectedSlotIso(slot.slotIso);
      setPhase("booking");
      slotsLockedRef.current = true;
      slotsRefreshGenRef.current += 1;
      pendingSlotAnnouncementRef.current = [];
      offeredSlotsRef.current = [];
      setOfferedSlots([]);
      setSlotPickerDismissed(true);
      setSlotsLoading(false);
      dismissSilenceNudge();
      const text = formatSlotSelectionMessage(slot);
      if (isConnected && dcRef.current?.readyState === "open") {
        addMessage("user", text, undefined, true);
        dcSend({
          type: "conversation.item.create",
          item: { type: "message", role: "user", content: [{ type: "input_text", text: `[Typed Chat]: ${text}` }] },
        });
        requestResponseCreate();
      } else {
        void sendTextHTTP(text);
      }
    },
    [isConnected, addMessage, dcSend, requestResponseCreate, sendTextHTTP, dismissSilenceNudge],
  );

  const handleSend = useCallback(async () => {
    const msg = textInput.trim();
    if (!msg) return;
    setTextInput("");
    const lang = detectLanguage(msg);
    if (lang) {
      setLanguage(lang);
      if (clinicId) languagePinnedRef.current = true;
    }

    // ── Capture name/email/phone client-side ──
    const contacts = extractContactDetails(msg, collectField || intakeAwaitingRef.current);
    if (contacts.name) collectedNameRef.current = contacts.name;
    if (contacts.email) collectedEmailRef.current = contacts.email;
    if (contacts.phone) collectedPhoneRef.current = contacts.phone;

    if (collectField !== null) setCollectField(null);
    dismissSilenceNudge();
    if (isConnected && dcRef.current?.readyState === "open") sendRealtimeText(msg);
    else await sendTextHTTP(msg);
  }, [textInput, isConnected, collectField, sendRealtimeText, sendTextHTTP, dismissSilenceNudge, clinicId, setLanguage]);

  const handleDataChannelMsg = useCallback(
    async (evt: MessageEvent) => {
      try {
        const msg = JSON.parse(evt.data as string);
        const rawType: string = msg.type ?? "";
        // OpenAI GA Realtime renamed several server events (see Realtime beta→GA migration).
        // Normalize so one handler covers both legacy and GA event names.
        const type =
          rawType === "response.output_audio_transcript.delta"
            ? "response.audio_transcript.delta"
            : rawType === "response.output_audio_transcript.done"
              ? "response.audio_transcript.done"
              : rawType === "response.output_audio.delta"
                ? "response.audio.delta"
              : rawType === "response.output_audio.done"
                ? "response.audio.done"
                : rawType === "response.output_item.done" && msg.item?.type === "function_call"
                  ? "response.function_call_arguments.done"
                  : rawType;

        switch (type) {
          case "session.created":
            // Server-side mint already configured language pin, voice (marin),
            // semantic_vad, structured prompt and tools. We trust it.
            configureRealtimeSession();
            if (!hasConnRef.current) break;
            setIsConnected(true);
            setIsConnecting(false);
            reconnAttempts.current = 0;
            if (!sessionStartMsRef.current) sessionStartMsRef.current = Date.now();
            if (!greetSentRef.current) {
              greetSentRef.current = true;
              // No hardcoded greeting text — the structured prompt's "Opening"
              // / "Conversation Flow" section produces the right greeting in
              // the right language. We only nudge the model to take the first
              // turn (Realtime doesn't speak until told).
              requestResponseCreate();
            }
            break;

          case "session.updated":
            // Kept for forward-compatibility (e.g. if OpenAI ever pushes a
            // session.updated event without a corresponding session.update
            // from us). Mark connected if not already.
            if (!hasConnRef.current) break;
            setIsConnected(true);
            setIsConnecting(false);
            reconnAttempts.current = 0;
            break;

          case "input_audio_buffer.speech_started": {
            if (!collectFieldRef.current) setIsListening(true);
            pendingUserTurnRef.current = true;
            speechStartedAtRef.current = Date.now();
            userSpeechMsRef.current = 0;
            micMeterRef.current?.beginWindow();
            dismissSilenceNudgeRef.current();
            const itemId = currentAssistantItemRef.current;
            if (itemId) {
              if (clientGatedRef.current) {
                // Clinic intake: this "speech" may just be Emily's own voice
                // echoing off the speaker. Do NOT cut her off yet — arm a
                // tentative barge-in and duck her audio. commitBargeIn() runs
                // only once a real, gate-passed transcript confirms it; an echo
                // disarms instead, so she finishes her sentence (no "stuck" cut).
                bargeInArmedItemRef.current = itemId;
                duckRemoteAudio(true);
                armDuckSafetyRestore();
              } else {
                // Sales mode (no client gate): immediate barge-in as before.
                const playedMs = Math.max(
                  0,
                  Date.now() - (assistantAudioStartMsRef.current || Date.now()),
                );
                dcSend({
                  type: "conversation.item.truncate",
                  item_id: itemId,
                  content_index: 0,
                  audio_end_ms: playedMs,
                });
                dcSend({ type: "output_audio_buffer.clear" });
                currentAssistantItemRef.current = null;
                assistantAudioStartMsRef.current = 0;
                setIsSpeaking(false);
              }
            }
            break;
          }
          case "input_audio_buffer.speech_stopped":
            setIsListening(false);
            if (speechStartedAtRef.current) {
              userSpeechMsRef.current = Date.now() - speechStartedAtRef.current;
            }
            break;

          case "response.created":
            activeResponseIdRef.current = msg.response?.id ?? msg.id ?? null;
            break;

          case "response.cancelled":
            activeResponseIdRef.current = null;
            setIsSpeaking(false);
            if (responseCreatePendingRef.current) {
              const pending = responseCreatePendingRef.current;
              responseCreatePendingRef.current = null;
              dcSend(pending);
            }
            break;

          case "response.audio.delta": {
            dismissSilenceNudgeRef.current();
            const itemId = msg.item_id ?? msg.response_id;
            if (itemId && currentAssistantItemRef.current !== itemId) {
              currentAssistantItemRef.current = itemId;
              assistantAudioStartMsRef.current = Date.now();
            }
            setIsSpeaking(true);
            break;
          }

          case "response.output_text.delta": {
            const item_id = msg.item_id ?? msg.response_id;
            const delta = msg.delta ?? "";
            if (item_id && delta) upsertStreamChunk(item_id, delta);
            break;
          }
          case "response.output_text.done": {
            const item_id = msg.item_id ?? msg.response_id;
            if (item_id && msg.text && !streamingRef.current[item_id]) {
              streamingRef.current[item_id] = String(msg.text);
            }
            if (item_id) finaliseStream(item_id);
            break;
          }

          case "response.audio_transcript.delta": {
            const item_id = msg.item_id ?? msg.response_id;
            const delta = msg.delta ?? "";
            if (item_id && delta) {
              upsertStreamChunk(item_id, delta);
              setIsSpeaking(true);
              if (currentAssistantItemRef.current !== item_id) {
                currentAssistantItemRef.current = item_id;
                if (!assistantAudioStartMsRef.current) {
                  assistantAudioStartMsRef.current = Date.now();
                }
              }
            }
            break;
          }
          case "response.audio_transcript.done": {
            const item_id = msg.item_id ?? msg.response_id;
            // GA may send full transcript on .done even if deltas were missed.
            if (item_id && msg.transcript && !streamingRef.current[item_id]) {
              streamingRef.current[item_id] = String(msg.transcript);
            }
            if (item_id) finaliseStream(item_id);
            break;
          }
          case "response.audio.done":
          case "response.done": {
            setIsSpeaking(false);
            currentAssistantItemRef.current = null;
            assistantAudioStartMsRef.current = 0;
            activeResponseIdRef.current = null;
            assistantDoneAtRef.current = Date.now();
            // Emily finished on her own — clear any pending barge-in and un-duck.
            disarmBargeIn();
            // Sum the REAL token usage reported for this response.
            const us = msg.response?.usage;
            if (us) {
              const it = us.input_token_details ?? {};
              const ot = us.output_token_details ?? {};
              const acc = usageRef.current;
              acc.input_tokens += us.input_tokens ?? 0;
              acc.output_tokens += us.output_tokens ?? 0;
              acc.total_tokens += us.total_tokens ?? 0;
              acc.input_text_tokens += it.text_tokens ?? 0;
              acc.input_audio_tokens += it.audio_tokens ?? 0;
              acc.input_cached_tokens += it.cached_tokens ?? 0;
              acc.output_text_tokens += ot.text_tokens ?? 0;
              acc.output_audio_tokens += ot.audio_tokens ?? 0;
              acc.turns += 1;
            }
            if (responseCreatePendingRef.current) {
              const pending = responseCreatePendingRef.current;
              responseCreatePendingRef.current = null;
              dcSend(pending);
            }
            break;
          }

          case "error": {
            const message = msg.error?.message ?? msg.message ?? "Emily couldn't respond just now.";
            if (/active response in progress|response is finished/i.test(message)) {
              console.warn("[Emily] Ignoring recoverable Realtime response lifecycle error:", msg);
              break;
            }
            console.error("[Emily] Realtime error:", msg);
            setErrorMsg(message);
            setIsConnecting(false);
            setIsSpeaking(false);
            break;
          }

          case "conversation.item.input_audio_transcription.completed": {
            const text: string = msg.transcript?.trim() ?? "";
            if (!text || text === "__start__") break;

            // ── Anti-hallucination (clinic intake) ──────────────────────────
            // whisper-1 invents phrases from silence / noise / Emily's echo. Drop
            // any transcript NOT backed by a real, plausibly-long speech segment.
            // We never cut Emily off here — a phantom transcript is simply ignored.
            if (clientGatedRef.current) {
              const hadSpeech = pendingUserTurnRef.current; // VAD detected real speech this turn
              const speechMs = userSpeechMsRef.current;
              // Background disturbance (TV / room voices) is real audio that
              // transcribes into coherent text — it passes the silence/echo
              // guards above. Reject it physically: it arrives FAINT at the mic,
              // while the patient speaks INTO the device. Fail-open (no
              // measurement ⇒ foreground), so a real patient is never dropped.
              const peakRms = micMeterRef.current?.windowPeak() ?? 0;
              const floorRms = micMeterRef.current?.noiseFloor() ?? 0;
              const background = !isForegroundSpeech(peakRms, floorRms);
              if (!hadSpeech || isHallucinatedForDuration(text, speechMs || undefined) || background) {
                if (import.meta.env.DEV) {
                  console.debug("[Emily] dropped phantom transcript:", text.slice(0, 60), {
                    hadSpeech,
                    speechMs,
                    peakRms: Number(peakRms.toFixed(4)),
                    floorRms: Number(floorRms.toFixed(4)),
                    background,
                  });
                }
                pendingUserTurnRef.current = false;
                speechStartedAtRef.current = 0;
                userSpeechMsRef.current = 0;
                micMeterRef.current?.endWindow();
                disarmBargeIn(); // it was Emily's echo or background, not a real barge-in
                break;
              }
              micMeterRef.current?.endWindow();
            }

            if (clientGatedRef.current) {
              void processGatedUserTranscript(text);
            } else {
              const gate = evaluateUserTranscript(text, {
                embedMode: false,
                awaiting: null,
                msSinceAssistantDone: Date.now() - assistantDoneAtRef.current,
              });
              if (gate.showInChat) {
                addMessage("user", text);
                dismissSilenceNudgeRef.current();
                const lang = detectLanguage(text);
                if (lang) setLanguage(lang);
              } else {
                const lastAsstText = getLastRealAssistantText();
                if (
                  lastAsstText &&
                  assistantExpectsReply(lastAsstText) &&
                  !collectFieldRef.current &&
                  phaseRef.current !== "booked" &&
                  !isSpeakingRef.current
                ) {
                  armSilenceNudgeRef.current();
                }
              }
            }
            break;
          }

          case "response.function_call_arguments.done": {
            const call = rawType === "response.output_item.done" ? (msg.item ?? {}) : msg;
            const call_id = call.call_id ?? call.id;
            const name = call.name;
            const argsStr = call.arguments;
            if (!call_id || !name) break;
            if (handledFunctionCallsRef.current.has(call_id)) break;
            handledFunctionCallsRef.current.add(call_id);
            if (name === "wait_for_user") {
              dcSend({
                type: "conversation.item.create",
                item: {
                  type: "function_call_output",
                  call_id,
                  output: JSON.stringify({ ok: true, waited: true }),
                },
              });
              const lastAsstText = getLastRealAssistantText();
              if (
                lastAsstText &&
                assistantExpectsReply(lastAsstText) &&
                !collectFieldRef.current &&
                phaseRef.current !== "booked"
              ) {
                armSilenceNudgeRef.current();
              }
              break;
            }
            if (name === "offer_appointment_slots") {
              // If the assistant is offering slots again, unlock them
              slotsLockedRef.current = false;
              setSelectedSlotIso(null);
              selectedSlotRef.current = null;
              setSlotPickerDismissed(false);
              let offerArgs: { doctor_name?: string; max_slots?: number } = {};
              try {
                offerArgs = JSON.parse(argsStr ?? "{}");
              } catch {
                offerArgs = {};
              }
              setPhase("booking");
              const docNames = (clinicCtxRef.current?.doctors ?? []).map((d) => d.name);
              const visibleSlots = await refreshOfferedSlots(
                collectSlotRefreshOpts(getAssistantOfferText(), docNames, {
                  doctorName: offerArgs.doctor_name,
                  maxSlots: Math.min(5, Math.max(3, Number(offerArgs.max_slots ?? 3))),
                }),
                false,
              );
              pendingSlotAnnouncementRef.current = visibleSlots;
              const slotLabels = visibleSlots.map((slot) => slot.slotLabel);
              dcSend({
                type: "conversation.item.create",
                item: {
                  type: "function_call_output",
                  call_id,
                  output: JSON.stringify({ 
                    ok: true, 
                    slots_shown: true,
                    slots: visibleSlots.map((slot) => ({
                      doctor_name: slot.doctorName,
                      specialty: slot.specialty,
                      service_name: slot.serviceName,
                      label: slot.slotLabel,
                      iso: slot.slotIso,
                      price_eur: slot.priceEur,
                    })),
                    instruction_for_assistant:
                      slotLabels.length > 0
                        ? `Speak exactly these database-backed visible appointment options and no other times: ${slotLabels.join(" | ")}. Ask which one works best.`
                        : "No database slots were available for that doctor. Say that no slots are currently visible and ask the patient whether another doctor or day is okay.",
                  }),
                },
              });
              requestResponseCreate();
              break;
            }
            if (name === "book_appointment") {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              let args: any;
              try {
                args = JSON.parse(argsStr ?? "{}");
              } catch (parseErr) {
                console.error("[Emily] book_appointment args JSON parse failed:", parseErr, argsStr);
                dcSend({
                  type: "conversation.item.create",
                  item: {
                    type: "function_call_output",
                    call_id,
                    output: JSON.stringify({
                      success: false,
                      error:
                        "Tool arguments were not valid JSON. Restate the booking details and call the tool again.",
                    }),
                  },
                });
                requestResponseCreate();
                break;
              }
              console.log("[Emily] book_appointment raw args:", args);

              // ── SAFETY GATE: ensure we have a real name + valid email ──
              // Prefer values the patient typed into the chat input (most reliable).
              // Fall back to what the model captured from voice if the typed refs
              // are empty — patients on the clinic embed usually speak, not type.
              const typedName = collectedNameRef.current.trim();
              const typedEmail = collectedEmailRef.current.trim();
              const typedPhone = collectedPhoneRef.current.trim();
              const argName = (args.patient_name ?? "").toString().trim();
              const argEmail = (args.patient_email ?? "").toString().trim();
              const argPhone = (args.patient_phone ?? "").toString().trim();

              // Last-resort: scan recent user messages for an email + a plausible name + phone.
              const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
              const phoneRe = /(?:\+?\d[\s()-]*){7,15}/;
              let scannedEmail = "";
              let scannedName = "";
              let scannedPhone = "";
              const recent = messagesRef.current.slice(-15);
              for (let i = recent.length - 1; i >= 0; i--) {
                const m = recent[i];
                if (m.role !== "user") continue;
                const text = (m.content ?? "").trim();
                if (!scannedEmail) {
                  const hit = text.match(emailRe);
                  if (hit) scannedEmail = hit[0];
                }
                if (!scannedPhone) {
                  const hit = text.match(phoneRe);
                  if (hit) scannedPhone = hit[0].trim();
                }
                if (!scannedName && !text.includes("@") && /^[\p{L}][\p{L}\s.'-]{1,80}$/u.test(text) && text.split(/\s+/).length <= 4) {
                  scannedName = text;
                }
              }

              const finalName = typedName || argName || scannedName;
              const finalEmail = (typedEmail || argEmail || scannedEmail).trim();
              const finalPhone = typedPhone || argPhone || scannedPhone;
              const emailValid = emailRe.test(finalEmail);

              console.log("[Emily] book_appointment validation:", {
                typedName, typedEmail, typedPhone, argName, argEmail, argPhone,
                scannedName, scannedEmail, scannedPhone, finalName, finalEmail, finalPhone, emailValid,
              });

              if (!finalName || !emailValid) {
                console.warn(
                  "[Emily] book_appointment blocked — missing/invalid name or email",
                  { finalName, finalEmail, emailValid },
                );
                dcSend({
                  type: "conversation.item.create",
                  item: {
                    type: "function_call_output",
                    call_id,
                    output: JSON.stringify({
                      success: false,
                      error:
                        "Missing or invalid patient name or email. Ask the patient again — confirm the spelling of their full name and read back their email address before calling this tool.",
                    }),
                  },
                });
                requestResponseCreate();
                break;
              }

              // Inject the validated values
              args.patient_name = finalName;
              args.patient_email = finalEmail;
              args.patient_phone = finalPhone || undefined;
              args.language = uiLanguage;
              args.has_visual = !!capturedImgRef.current;
              args.visual_findings = visualFindsRef.current;

              setIsBooking(true);
              try {
                const result = await executeBooking(args);
                dcSend({
                  type: "conversation.item.create",
                  item: { type: "function_call_output", call_id, output: result },
                });
                requestResponseCreate();
              } catch (e) {
                setIsBooking(false);
                setBookingStage("error");
                dcSend({
                  type: "conversation.item.create",
                  item: {
                    type: "function_call_output",
                    call_id,
                    output: JSON.stringify({ success: false, error: String(e) }),
                  },
                });
                requestResponseCreate();
              }
            }
            break;
          }
        }
      } catch (e) {
        console.warn("[Emily] DC parse error:", e);
      }
    },
    [dcSend, requestResponseCreate, addMessage, upsertStreamChunk, finaliseStream, executeBooking, configureRealtimeSession, processGatedUserTranscript, refreshOfferedSlots, setLanguage, duckRemoteAudio, armDuckSafetyRestore, disarmBargeIn],
  );

  const connect = useCallback(async () => {
    if (isConnecting || isConnected) return;
    setIsConnecting(true);
    setErrorMsg("");
    hasConnRef.current = true;

    const pc = new RTCPeerConnection();
    pcRef.current = pc;
    const audio = ensureRemoteAudio();
    pc.ontrack = (e) => {
      if (e.streams[0]) {
        audio.srcObject = e.streams[0];
        void audio.play().catch((err) => {
          console.warn("[Emily] Remote audio play blocked:", err);
        });
      }
    };

    try {
      const sessionId = ensureSessionId();
      const tokenReq = {
        clinicId: clinicId ?? null,
        language: uiLanguage,
        mode: (clinicId ? "embed" : "sales") as "embed" | "sales",
        sessionId,
      };

      const dc = pc.createDataChannel("oai-events");
      dcRef.current = dc;
      dc.onopen = () => {
        setErrorMsg("");
        configureRealtimeSession();
      };
      dc.onmessage = handleDataChannelMsg;
      dc.onerror = () => {
        setErrorMsg("Emily's voice channel ran into a connection issue. Please try again.");
        setIsConnecting(false);
      };
      dc.onclose = () => {
        setIsConnected(false);
        setIsSpeaking(false);
        sessionConfiguredRef.current = false;
        if (hasConnRef.current) scheduleReconnect();
      };

      const [mic, token] = await Promise.all([
        acquireMicForPc(pc),
        resolveRealtimeToken(tokenReq),
      ]);
      localStreamRef.current = mic.stream;
      setHasMicAccess(mic.hasMic);

      // Start input-energy metering for foreground/background discrimination.
      // Read-only tap on the mic stream — never alters the audio sent to OpenAI.
      if (mic.hasMic && mic.stream) {
        micMeterRef.current?.stop();
        micMeterRef.current = new MicEnergyMeter();
        micMeterRef.current.start(mic.stream);
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpRes = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        headers: { Authorization: `Bearer ${token.value}`, "Content-Type": "application/sdp" },
        body: offer.sdp,
      });
      if (!sdpRes.ok) throw new Error(`SDP ${sdpRes.status}: ${await sdpRes.text()}`);
      await pc.setRemoteDescription({ type: "answer", sdp: await sdpRes.text() });

      await waitForIceGathering(pc, 1500);

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
          setIsConnected(false);
          if (hasConnRef.current) scheduleReconnect();
        }
      };
    } catch (err) {
      console.error("[Emily] connect failed:", err);
      hasConnRef.current = false;
      cleanupConn();
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        msg.includes("Clinic not found") || msg.toLowerCase().includes("clinic")
          ? "Clinic not found. Use a real clinic ID in the URL (?clinic=<uuid>), not the placeholder."
          : `Could not start consultation: ${msg}`,
      );
      setIsConnecting(false);
      setIsConnected(false);
    }
  }, [ensureRemoteAudio, isConnecting, isConnected, handleDataChannelMsg, scheduleReconnect, configureRealtimeSession, clinicId, cleanupConn, ensureSessionId]);

  const handleOpenAssistant = useCallback(() => {
    setIsOpen(true);
    ensureRemoteAudio();
    if (!isConnected && !isConnecting && !hasConnRef.current) {
      void connect();
    }
  }, [connect, ensureRemoteAudio, isConnected, isConnecting]);

  useEffect(() => {
    doConnectRef.current = connect;
  }, [connect]);

  // Flush accumulated token usage to audit_events (fire-and-forget). Resets the
  // accumulator so it can never be double-counted.
  const flushUsage = useCallback(() => {
    const u = usageRef.current;
    if (u.total_tokens <= 0 && u.input_tokens <= 0 && u.output_tokens <= 0) return;
    const payload = {
      session_id: sessionIdRef.current || ensureSessionId(),
      clinic_id: clinicId ?? null,
      model: "gpt-realtime",
      turns: u.turns,
      duration_ms: sessionStartMsRef.current ? Date.now() - sessionStartMsRef.current : 0,
      usage: { ...u },
    };
    usageRef.current = {
      input_text_tokens: 0, input_audio_tokens: 0, input_cached_tokens: 0,
      output_text_tokens: 0, output_audio_tokens: 0,
      input_tokens: 0, output_tokens: 0, total_tokens: 0, turns: 0,
    };
    sessionStartMsRef.current = 0;
    void supabase.functions.invoke("log-realtime-usage", { body: payload }).catch(() => {});
  }, [clinicId, ensureSessionId]);

  const disconnect = useCallback(() => {
    hasConnRef.current = false;
    greetSentRef.current = false;
    reconnAttempts.current = 0;
    flushUsage();
    cleanupConn();
    killCamera();
    setIsConnected(false);
    setIsConnecting(false);
    setIsBooking(false);
    setCollectField(null);
    setPhase("greeting");
    setErrorMsg("");
    streamingRef.current = {};
    revealedRef.current = {};
    if (revealTimerRef.current) {
      clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    collectedNameRef.current = "";
    collectedEmailRef.current = "";
    collectedPhoneRef.current = "";
    intakeAwaitingRef.current = null;
    assistantDoneAtRef.current = 0;
    languagePinnedRef.current = false;
    pendingUserTurnRef.current = false;
    userTurnCountRef.current = 0;
    activeResponseIdRef.current = null;
    responseCreatePendingRef.current = null;
    handledFunctionCallsRef.current.clear();
    spokenPhraseRotationRef.current = 0;
    slotsLockedRef.current = false;
    offeredSlotsRef.current = [];
    pendingSlotAnnouncementRef.current = [];
    slotsRefreshGenRef.current = 0;
    setOfferedSlots([]);
    setSlotsLoading(false);
    setSlotPickerDismissed(false);
    dismissSilenceNudge();
  }, [cleanupConn, killCamera, dismissSilenceNudge, flushUsage]);

  useEffect(() => {
    if (isOpen && !isConnected && !isConnecting && !hasConnRef.current) connect();
  }, [isOpen, isConnected, isConnecting, connect]);

  useEffect(() => () => disconnect(), [disconnect]);

  const toggleEmbedExpand = useCallback(() => {
    setIsEmbedExpanded((prev) => {
      const next = !prev;
      postToEmbedHost({ type: LEXUCARE_HOST_RESIZE, expanded: next });
      return next;
    });
  }, []);

  const cloneEmbedSession = useCallback(() => {
    if (!clinicId) return;
    const url = new URL("/embed/avatar", window.location.origin);
    url.searchParams.set("clinic", clinicId);
    if (sessionIdRef.current) url.searchParams.set("sessionId", sessionIdRef.current);
    window.open(url.toString(), "_blank", "noopener,noreferrer");
  }, [clinicId]);

  const handleClose = () => {
    disconnect();
    killCamera();
    setIsOpen(false);
    setMessages([]);
    setBookedInfo(null);
    setBookingStage("idle");
    setOfferedSlots([]);
    setSelectedSlotIso(null);
    setReportPreview(null);
    setSlotsLoading(false);
    setSlotPickerDismissed(false);
    setIsEmbedExpanded(false);
    slotsLockedRef.current = false;
    offeredSlotsRef.current = [];
    pendingSlotAnnouncementRef.current = [];
    slotsRefreshGenRef.current = 0;
    selectedSlotRef.current = null;
    collectedSymptomsRef.current = "";
    userTurnCountRef.current = 0;
    setIsTextOnly(false);
    setCollectField(null);
    setPhase("greeting");
    setLanguage("en");
    setCapturedImg(null);
    setVisualFinds("");
    collectedNameRef.current = "";
    collectedEmailRef.current = "";
    collectedPhoneRef.current = "";
  };

  const closeEmbedPanel = useCallback(() => {
    // Fully end the live session FIRST — disconnect WebRTC, stop the mic, stop
    // audio, and set isOpen=false (which also blocks the auto-reconnect effect).
    // A hidden iframe keeps executing, so WITHOUT this the panel just disappears
    // while Emily keeps listening and talking. Must run in every context, iframe
    // or not — hiding the iframe (host close) does not stop anything by itself.
    handleClose();
    // Then ask the host page (embed.js) to hide the iframe.
    postToEmbedHost({ type: LEXUCARE_HOST_CLOSE });
  }, [handleClose]);

  // ═════════════════════════════════════════════════════════════════════════
  // DERIVED STATE
  // ═════════════════════════════════════════════════════════════════════════
  const connected = isConnected || isTextOnly;
  const micPaused = collectField !== null || userMutedMic;
  const isEmbedUi = !!(embed && clinicId);
  const meta = PHASE_META[phase];
  const cameraLive = phase === "camera_live";
  const showReview = phase === "camera_review" && capturedImg !== null;
  const clinicDisplayName = clinicCtx?.clinicName ?? "Your Clinic";
  const showEmbedCameraBtn =
    isEmbedUi &&
    (cameraLive ||
      !!capturedImg ||
      ["camera_request", "camera_live", "camera_review", "evaluation", "recommendation"].includes(phase));
  const showSlotPicker =
    !slotPickerDismissed && (offeredSlots.length > 0 || (slotsLoading && offeredSlots.length === 0));
  const showEmbedActionDeck =
    isEmbedUi &&
    (bookingStage !== "idle" ||
      showSlotPicker ||
      !!bookedInfo ||
      !!reportPreview);
  const headerSubtitle = bookedInfo
    ? "Appointment confirmed"
    : isSpeaking
      ? "Speaking now…"
      : isListening
        ? "Listening…"
        : isConnecting
          ? "Connecting…"
          : connected
            ? isEmbedUi
              ? clinicDisplayName
              : "● Online"
            : isEmbedUi
              ? clinicDisplayName
              : "LexuCare Medical Assistant";

  const placeholder =
    collectField === "name"
      ? "✏️  Type your full name here..."
      : collectField === "email"
        ? "✏️  Type your email address here..."
        : "Type here or speak...";

  // ═════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═════════════════════════════════════════════════════════════════════════

  if (!isOpen)
    return (
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-1rem)]">
        {/* Outer pulsing glow rings */}
        <span className="pointer-events-none absolute inset-0 rounded-full bg-primary/40 animate-ping" style={{ animationDuration: "2.8s" }} />
        <span className="pointer-events-none absolute inset-0 rounded-full bg-accent/30 animate-ping" style={{ animationDuration: "2.8s", animationDelay: "1.4s" }} />
        <button
          onClick={handleOpenAssistant}
          aria-label="Tap to hear the pitch"
          className="relative animate-float px-5 sm:px-7 py-3.5 sm:py-4 rounded-full bg-gradient-to-br from-primary via-primary to-accent shadow-xl hover:shadow-2xl shadow-primary/40 hover:shadow-primary/60 transition-all duration-300 hover:scale-110 active:scale-95 flex items-center gap-2 sm:gap-3 group overflow-hidden"
        >
          {/* Shimmer sweep on hover */}
          <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-primary-foreground/30 to-transparent" />

          <span className="relative flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-primary-foreground/15 group-hover:bg-primary-foreground/25 transition-colors shrink-0">
            <Heart className="w-5 h-5 text-primary-foreground fill-current animate-heartbeat group-hover:scale-110 transition-transform" />
            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-background animate-pulse" />
          </span>

          <span className="font-display font-semibold text-sm sm:text-base text-primary-foreground tracking-tight whitespace-nowrap">
            Tap to Hear the Pitch
          </span>

          {/* Animated sound bars */}
          <span className="relative hidden sm:flex items-end gap-0.5 h-5 ml-1">
            <span className="w-0.5 bg-primary-foreground rounded-full animate-soundbar" style={{ animationDelay: "0ms" }} />
            <span className="w-0.5 bg-primary-foreground rounded-full animate-soundbar" style={{ animationDelay: "150ms" }} />
            <span className="w-0.5 bg-primary-foreground rounded-full animate-soundbar" style={{ animationDelay: "300ms" }} />
            <span className="w-0.5 bg-primary-foreground rounded-full animate-soundbar" style={{ animationDelay: "450ms" }} />
          </span>
        </button>
      </div>
    );

  if (isMinimized)
    return (
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50">
        <button
          onClick={() => {
            setIsMinimized(false);
            handleOpenAssistant();
          }}
          aria-label="Tap to hear the pitch"
          className="px-7 py-4 rounded-full shadow-xl hover:shadow-2xl transition-all duration-300 hover:scale-105 relative border-2 border-primary bg-gradient-to-br from-primary to-accent flex items-center gap-3"
        >
          <span className="relative flex items-center justify-center w-9 h-9 rounded-full bg-primary-foreground/15">
            <Heart className="w-5 h-5 text-primary-foreground fill-current" />
          </span>
          <span className="font-display font-semibold text-base text-primary-foreground tracking-tight whitespace-nowrap">
            Tap to Hear the Pitch
          </span>
          {isSpeaking && <span className="absolute inset-0 border-2 border-white/50 rounded-full animate-ping" />}
        </button>
      </div>
    );

  return (
    <div
      role="dialog"
      aria-label={isEmbedUi ? `Emily — ${clinicDisplayName}` : "Emily — LexuCare Medical Assistant"}
      className={
        isEmbedUi
          ? "absolute inset-0 z-50 w-full h-full bg-slate-950/80 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/10 overflow-hidden flex flex-col"
          : "fixed bottom-6 right-6 z-50 w-[400px] bg-slate-950/80 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/10 overflow-hidden flex flex-col animate-in slide-in-from-bottom-4 duration-300"
      }
      style={{
        height: isEmbedUi ? "100%" : (cameraLive ? "700px" : "620px"),
      }}
    >
      {/* ── STANDARD HEADER ────────────────────────────────────────────── */}
      <div
        className={`shrink-0 flex items-center justify-between ${
          isEmbedUi
            ? "bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4 py-3 border-b border-white/10"
            : "bg-gradient-to-r from-primary to-accent p-3.5"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center ${
                isEmbedUi ? "bg-primary/90 ring-2 ring-primary-foreground/20" : "bg-white/20 border-2 border-white/40"
              }`}
            >
              {bookedInfo ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <Heart className="w-4 h-4 text-white fill-current" />
              )}
            </div>
            {isSpeaking && <span className="absolute inset-0 rounded-full border-2 border-white/50 animate-ping" />}
            {connected && !bookedInfo && !isSpeaking && (
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-400 rounded-full border-2 border-slate-900" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-white font-semibold text-sm leading-none truncate">
              {isEmbedUi ? clinicDisplayName : "Emily"}
            </p>
            <p className="text-white/70 text-xs mt-0.5 truncate">
              {isEmbedUi ? (
                <>
                  <span className="text-white/90 font-medium">Emily</span>
                  <span className="text-white/50"> · </span>
                  {headerSubtitle}
                </>
              ) : (
                headerSubtitle
              )}
            </p>
          </div>
        </div>
        <div className="flex gap-1 shrink-0">
          {isEmbedUi && (
            <button
              type="button"
              onClick={cloneEmbedSession}
              className="p-1.5 hover:bg-white/15 rounded-lg transition-colors"
              aria-label="Clone — open in new window"
              title="Clone"
            >
              <ExternalLink className="w-4 h-4 text-white" />
            </button>
          )}
          {isEmbedUi ? (
            <button
              type="button"
              onClick={toggleEmbedExpand}
              className="p-1.5 hover:bg-white/15 rounded-lg transition-colors"
              aria-label={isEmbedExpanded ? "Collapse" : "Expand"}
              title={isEmbedExpanded ? "Collapse" : "Expand"}
            >
              {isEmbedExpanded ? (
                <Minimize2 className="w-4 h-4 text-white" />
              ) : (
                <Maximize2 className="w-4 h-4 text-white" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className="p-1.5 hover:bg-white/15 rounded-lg transition-colors"
              aria-label="Minimize"
            >
              <Minimize2 className="w-4 h-4 text-white" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col flex-1 min-h-0 relative">
        {/* Floating Call Controls Moved to Bottom */}

      {/* ── LIVE CAMERA PANEL ────────────────────────────────────────────── */}
      {cameraLive && (
        <div
          className="mx-3 mt-16 rounded-xl overflow-hidden border-2 border-emerald-400/60 shrink-0 relative bg-black"
          style={{ height: "215px" }}
        >
          <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />

          {/* Guide overlay */}
          <div className="absolute top-0 left-0 right-0 flex items-center gap-1.5 bg-black/55 px-3 py-1.5">
            <ScanSearch className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-xs text-white font-medium">Position the affected area clearly in the frame</span>
          </div>

          {/* Corner scan brackets */}
          <div className="absolute inset-5 pointer-events-none">
            <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-emerald-400 rounded-tl-sm" />
            <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-emerald-400 rounded-tr-sm" />
            <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-emerald-400 rounded-bl-sm" />
            <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-emerald-400 rounded-br-sm" />
          </div>

          {/* Camera controls */}
          <div className="absolute bottom-0 left-0 right-0 flex items-center justify-center gap-4 pb-3 pt-2 bg-gradient-to-t from-black/75 to-transparent">
            <button
              onClick={flipCamera}
              aria-label="Flip camera"
              className="px-3 h-8 rounded-full bg-white/20 border border-white/40 text-white text-xs font-medium hover:bg-white/30 transition-colors"
            >
              Flip
            </button>
            {/* Large shutter button */}
            <button
              onClick={capturePhoto}
              aria-label="Take photo"
              className="h-14 px-6 rounded-full bg-white border-4 border-white/50 shadow-xl text-gray-800 text-sm font-semibold hover:scale-105 active:scale-95 transition-transform"
            >
              Capture
            </button>
            <button
              onClick={() => {
                killCamera();
                setPhase("camera_request");
              }}
              aria-label="Close camera"
              className="px-3 h-8 rounded-full bg-white/20 border border-white/40 text-white text-xs font-medium hover:bg-red-500/50 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ── PHOTO REVIEW (retake / continue) ────────────────────────────── */}
      {showReview && (
        <div className="mx-3 mt-2 rounded-xl overflow-hidden border-2 border-emerald-400/60 shrink-0">
          {/* Preview */}
          <div className="relative">
            <img src={capturedImg!} alt="Captured" className="w-full object-cover" style={{ maxHeight: "170px" }} />
            <div className="absolute top-2 left-2 bg-black/60 rounded-full px-2.5 py-1 flex items-center gap-1.5">
              <span className="w-2 h-2 bg-emerald-400 rounded-full" />
              <span className="text-xs text-white font-medium">Photo captured</span>
            </div>
          </div>
          {/* Action buttons */}
          <div className="flex border-t border-border/60 bg-card">
            <button
              onClick={retakePhoto}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors border-r border-border/60"
            >
              <RefreshCw className="w-4 h-4" />
              Retake Photo
            </button>
            <button
              onClick={confirmPhoto}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
              Looks Good — Submit
            </button>
          </div>
        </div>
      )}

      {/* ── CAPTURED IMAGE THUMBNAIL (after review is done) ─────────────── */}
      {capturedImg && !["camera_live", "camera_review", "camera_request"].includes(phase) && (
        <div className="mx-3 mt-2 flex items-center gap-2.5 p-2 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl shrink-0">
          <img
            src={capturedImg}
            alt="Visual"
            className="w-11 h-11 rounded-lg object-cover border-2 border-emerald-400 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Visual capture attached</p>
            <p className="text-xs text-muted-foreground">Photo will be included in the doctor's report</p>
          </div>
          <button
            onClick={retakePhoto}
            title="Retake"
            className="p-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900 rounded-lg transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
          </button>
        </div>
      )}

      {/* Screen-reader only: silence reassurance without triggering TTS */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {showSilenceNudge
          ? `${silenceCopy.title} ${hasMicAccess ? silenceCopy.subtitle : silenceCopy.subtitleTypedOnly}`
          : ""}
      </div>

      {/* ── STATUS STRIP (non-embed — embed uses header subtitle) ───────── */}
      {!isEmbedUi && (
      <div
        className={`flex items-center justify-center gap-2 py-1.5 shrink-0 transition-all ${
          micPaused
            ? "bg-blue-50 dark:bg-blue-950/30"
            : isSpeaking
              ? "bg-accent/10"
              : isListening
                ? "bg-primary/5"
                : showSilenceNudge
                  ? "bg-primary/10"
                  : "bg-muted/20"
        }`}
      >
        {isConnecting ? (
          <>
            <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin" />
            <span className="text-xs text-muted-foreground">Connecting to Emily…</span>
          </>
        ) : micPaused ? (
          <>
            <Keyboard className="w-3.5 h-3.5 text-blue-500" />
            <span className="text-xs text-blue-600 font-medium">Please type your {collectField} above</span>
          </>
        ) : isSpeaking ? (
          <>
            <div className="flex gap-0.5 items-end h-3.5">
              {[5, 9, 13, 9, 5].map((h, i) => (
                <span
                  key={i}
                  className="w-1 bg-accent rounded-full animate-bounce"
                  style={{ height: `${h}px`, animationDelay: `${i * 70}ms`, animationDuration: "0.5s" }}
                />
              ))}
            </div>
            <span className="text-xs text-accent font-medium">Emily speaking</span>
          </>
        ) : isListening ? (
          <>
            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <span className="text-xs text-muted-foreground">Listening…</span>
          </>
        ) : showSilenceNudge && connected ? (
          <>
            <span className="relative flex h-4 w-4 shrink-0" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/40" />
              <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary/20">
                <Mic className="w-2.5 h-2.5 text-primary" />
              </span>
            </span>
            <span className="text-xs font-medium text-primary">{silenceCopy.title}</span>
            <span className="text-xs text-muted-foreground max-w-[11rem] truncate sm:max-w-none sm:whitespace-normal">
              {hasMicAccess ? silenceCopy.subtitle : silenceCopy.subtitleTypedOnly}
            </span>
          </>
        ) : connected ? (
          <>
            <Mic className="w-3 h-3 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Speak or type</span>
          </>
        ) : null}
        {isBooking && bookingStage === "idle" && (
          <>
            <Loader2 className="w-3 h-3 text-primary animate-spin ml-1" />
            <span className="text-xs text-primary">Booking…</span>
          </>
        )}
      </div>
      )}

      {/* ── ERROR BANNER ─────────────────────────────────────────────────── */}
      {errorMsg && (
        <div className="mx-3 mt-1 p-2 bg-destructive/10 border border-destructive/20 rounded-lg shrink-0">
          <p className="text-xs text-destructive">{errorMsg}</p>
        </div>
      )}

      {/* ── MESSAGES ─────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 min-h-0">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center">
            <p className="text-sm text-muted-foreground mt-8">
              {isConnecting ? "Starting your consultation…" : "Emily will greet you shortly"}
            </p>
          </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            {msg.role === "assistant" && (
              <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center mr-2 mt-0.5 shrink-0 border border-border">
                <span className="text-xs font-bold text-foreground">E</span>
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-2xl overflow-hidden flex flex-col shadow-md transition-all ${
                msg.role === "user"
                  ? "bg-slate-700/80 text-white rounded-tr-sm ml-auto"
                  : "bg-gradient-to-br from-slate-800 to-slate-900 border border-blue-500/20 text-white rounded-tl-sm mr-auto shadow-[0_4px_20px_-4px_rgba(59,130,246,0.15)]"
              }`}
            >
              {msg.imageDataUrl && (
                <img
                  src={msg.imageDataUrl}
                  alt="Visual"
                  className="w-full max-h-36 object-cover border-b border-white/20"
                />
              )}
              <div className="px-3 py-2">
                {msg.content ||
                  (msg.isStreaming ? (
                    <span className="flex gap-0.5 items-center h-4">
                      {[0, 150, 300].map((d, i) => (
                        <span
                          key={i}
                          className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce"
                          style={{ animationDelay: `${d}ms` }}
                        />
                      ))}
                    </span>
                  ) : (
                    ""
                  ))}
                {msg.isStreaming && msg.content && !isEmbedUi && (
                  <span className="inline-block w-0.5 h-3.5 bg-foreground/40 animate-pulse ml-0.5 align-middle" />
                )}
              </div>
              {msg.role === "assistant" && msg.showBookDemo && !msg.isStreaming && (
                <div className="px-3 pb-3">
                  <Button
                    variant="hero"
                    size="sm"
                    className="w-full gap-2"
                    onClick={() => window.open(DEMO_CALENDAR_URL, "_blank", "noopener,noreferrer")}
                  >
                    <Calendar className="w-4 h-4" />
                    Book a Demo with Raivo
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* ── EMBED ACTION DECK (slots · booking · receipt — above input) ─── */}
      {showEmbedActionDeck && (
        <div className="shrink-0 border-t border-border/60 bg-background/95 backdrop-blur-md shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.25)] max-h-[min(48vh,320px)] overflow-y-auto">
          <BookingProgress stage={bookingStage} />
          {!bookedInfo && showSlotPicker && (
            <DoctorSlotCards
              slots={offeredSlots}
              selectedIso={selectedSlotIso}
              onSelect={handleSlotSelect}
              loading={slotsLoading}
            />
          )}
          {bookedInfo && (
            <BookingReceipt
              info={bookedInfo}
              clinicName={clinicDisplayName}
              hasVisual={!!capturedImg}
            />
          )}
          {reportPreview && bookedInfo && <DoctorReportPreviewCard report={reportPreview} />}
        </div>
      )}

      {/* Non-embed: inline booking UI (legacy layout) */}
      {!isEmbedUi && clinicId && <BookingProgress stage={bookingStage} />}
      {!isEmbedUi && clinicId && !bookedInfo && showSlotPicker && (
        <DoctorSlotCards
          slots={offeredSlots}
          selectedIso={selectedSlotIso}
          onSelect={handleSlotSelect}
          loading={slotsLoading}
        />
      )}
      {!isEmbedUi && bookedInfo && (
        <BookingReceipt info={bookedInfo} clinicName={clinicDisplayName} hasVisual={!!capturedImg} />
      )}
      {!isEmbedUi && clinicId && reportPreview && bookedInfo && (
        <DoctorReportPreviewCard report={reportPreview} />
      )}

      {/* Hidden canvas for snapshot */}
      <canvas ref={canvasRef} className="hidden" />

      {/* ── INPUT BAR ────────────────────────────────────────────────────── */}
      <div className="p-3 shrink-0 rounded-b-3xl">
        {!connected ? (
          <Button onClick={connect} variant="hero" className="w-full gap-2 rounded-full h-14 shadow-lg hover:shadow-xl transition-all text-base" disabled={isConnecting}>
            {isConnecting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Connecting…
              </>
            ) : (
              <>
                <Mic className="w-5 h-5" />
                Start Consultation
              </>
            )}
          </Button>
        ) : (
          <div className="space-y-4">
            <div className="relative flex items-center w-full">
              <Input
                ref={inputRef}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={placeholder}
                autoComplete={collectField === "email" ? "email" : collectField === "name" ? "name" : "off"}
                type={collectField === "email" ? "email" : "text"}
                className={`w-full h-14 pl-5 pr-28 rounded-full text-base transition-shadow bg-slate-800/80 border-white/10 text-white placeholder:text-slate-400 ${
                  micPaused
                    ? "border-blue-400/50 focus-visible:ring-blue-400/30"
                    : showSilenceNudge
                      ? "border-primary/40 focus-visible:ring-primary/20"
                      : "focus-visible:ring-white/20"
                }`}
              />
              <div className="absolute right-1.5 flex items-center gap-1.5">
                {(!isEmbedUi || showEmbedCameraBtn) && (
                  <Button
                    onClick={() => (cameraLive ? (killCamera(), setPhase("camera_request")) : startCamera(facingMode))}
                    size="sm"
                    variant="ghost"
                    className={`h-11 w-11 p-0 rounded-full transition-all ${cameraLive ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 hover:text-emerald-300" : capturedImg ? "text-emerald-400" : "text-slate-300 hover:text-white hover:bg-white/10"}`}
                    aria-label={cameraLive ? "Close camera" : "Open camera"}
                  >
                    {cameraLive ? <CameraOff className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
                  </Button>
                )}
                <Button
                  onClick={handleSend}
                  size="sm"
                  variant="hero"
                  disabled={!textInput.trim()}
                  className="h-11 w-11 rounded-full p-0 shrink-0 shadow-md hover:shadow-lg transition-all"
                >
                  <Send className="w-5 h-5 ml-0.5" />
                </Button>
              </div>
            </div>

            {/* ── CALL CONTROLS ────────────────────── */}
            {connected && (
              <div className="flex items-center justify-center gap-3 pb-1">
                {hasMicAccess && (
                  <div
                    className={`flex items-center gap-1 px-3 py-2 rounded-full text-xs font-medium transition-all ${
                      micPaused
                        ? "bg-slate-800 text-slate-300"
                        : isListening
                          ? "bg-emerald-500/20 text-emerald-400"
                          : showSilenceNudge
                            ? "bg-primary/20 text-primary-foreground"
                            : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {micPaused ? (
                      <>
                        <Keyboard className="w-4 h-4" />
                        <span>Text Mode</span>
                      </>
                    ) : (
                      <>
                        <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                          {showSilenceNudge && (
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50" />
                          )}
                          <Mic className={`relative w-3.5 h-3.5 ${showSilenceNudge ? "text-primary-foreground" : ""}`} />
                        </span>
                        <span>{isListening ? "Listening" : showSilenceNudge ? "Ready" : "On"}</span>
                      </>
                    )}
                  </div>
                )}
                
                <div className="w-8 flex items-center justify-center shrink-0">
                  <AudioWave active={isSpeaking || isListening} isAI={isSpeaking} />
                </div>
                
                <button
                  onClick={() => {
                    setIsMuted((p) => {
                      const n = !p;
                      isMutedRef.current = n;
                      if (remoteAudioRef.current) remoteAudioRef.current.muted = n;
                      return n;
                    });
                  }}
                  className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
                    isMuted ? "bg-amber-500/20 text-amber-400" : "bg-slate-800 hover:bg-slate-700 text-white shadow-sm"
                  }`}
                  aria-label={isMuted ? "Unmute" : "Mute"}
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                
                <button
                  onClick={isEmbedUi ? closeEmbedPanel : handleClose}
                  className="w-10 h-10 flex items-center justify-center bg-red-500 hover:bg-red-600 rounded-full transition-colors shadow-lg shadow-red-500/20"
                  aria-label="End Session"
                >
                  <PhoneOff className="w-4 h-4 text-white" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  );
};

export default AIAvatar;
