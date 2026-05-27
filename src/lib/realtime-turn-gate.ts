import { extractTimeHintsFromText } from "./embed-slot-matching";

export type IntakeAwaiting = null | "answer" | "name" | "email" | "confirmation" | "slot";

export interface TurnGateContext {
  /** Last assistant message visible to the patient (no signal tokens). */
  lastAssistantText?: string;
  /** Includes in-progress assistant stream (for echo detection). */
  recentAssistantText?: string;
  awaiting: IntakeAwaiting;
  /** Embed / clinic intake mode — stricter gating. */
  embedMode: boolean;
  /** True while Emily's audio is playing — mic often picks up speaker echo. */
  assistantSpeaking?: boolean;
  /** Ms since assistant finished last spoken turn. */
  msSinceAssistantDone?: number;
}

export interface TurnGateResult {
  respond: boolean;
  showInChat: boolean;
  reason: string;
  awaiting: IntakeAwaiting;
}

const HALLUCINATION_RE =
  /^(bye|goodbye|thanks?|thank you|thank you for watching|thanks for watching|thank you very much|thank you so much|let me know|see you|see ya|okay|ok|uh|um|hmm|mm|you|\.|,|please subscribe|like and subscribe|subtitles by.*|amara\.org|transcribed by.*|give me|hello|hi|hey|good\s*day|good\s*morning|good\s*afternoon|good\s*evening|good\s*night|greetings|howdy|salut|hallo|привет|здравствуйте|здрасьте|лабдиен|sveiki|sveicināti)[.!?]*$/i;

const NOISE_PHRASE_RE =
  /^(thank you for watching|thanks for watching|please subscribe|like and subscribe|subtitles by|transcribed by|www\.|http|clickbait|click bait|don't forget to subscribe|hit the bell|notification|like comment|share this video|i have severe headache\.?|my stomach has been hurting for days\.?)/i;

/**
 * Detect text in unsupported scripts (Malayalam, Chinese, Arabic, Thai, etc.).
 * We only support Latin, Cyrillic, and a few extended Latin chars (Latvian).
 * If >50% of non-space chars are outside supported ranges, it's gibberish/hallucination.
 */
// eslint-disable-next-line no-control-regex
const SUPPORTED_SCRIPT_RE = /[\u0000-\u024F\u0400-\u04FF\u0100-\u017F]/;
function isUnsupportedScript(text: string): boolean {
  const chars = text.replace(/\s/g, "");
  if (chars.length === 0) return false;
  let unsupported = 0;
  for (const ch of chars) {
    if (!SUPPORTED_SCRIPT_RE.test(ch) && !/[\d\p{P}\p{S}]/u.test(ch)) {
      unsupported++;
    }
  }
  return unsupported / chars.length > 0.4;
}

const BACKCHANNEL_RE =
  /^(yeah|yea|yep|yup|uh[-\s]?huh|mm[-\s]?hmm|mhm|uh|um|hmm|mm|okay|ok|right|sure|thanks?|thank you|let me know|alright|good\s*day|good\s*morning|good\s*afternoon|good\s*evening|good\s*night)\.?$/i;

const VALID_SHORT_RE =
  /^(yes|no|yep|nope|correct|that's right|that is right|exactly|perfect|ja|jā|nē|da|net|нет|да|ага|неа)$/i;

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/** Phrases patients say rarely — common when the mic transcribes the assistant's voice. */
const ASSISTANT_ECHO_RE =
  /\b(how can i help you|how may i help|how can i assist|what can i do for you|this is the front desk|speaking from|welcome to|thanks for calling|you(?:'ve)? reached|at the .{0,40} clinic)\b/i;

const tokenOverlapRatio = (a: string, b: string): number => {
  const toWords = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s']/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);
  const wa = toWords(a);
  const wb = toWords(b);
  if (wa.length === 0 || wb.length === 0) return 0;
  const setB = new Set(wb);
  const shared = wa.filter((w) => setB.has(w)).length;
  return shared / Math.min(wa.length, wb.length);
};

export function isLikelyAssistantEcho(text: string, assistantContext: string): boolean {
  const raw = text.trim();
  if (!raw || !assistantContext.trim()) return false;

  if (ASSISTANT_ECHO_RE.test(raw)) return true;

  const overlap = tokenOverlapRatio(raw, assistantContext);
  if (overlap >= 0.55 && wordCount(raw) >= 4) return true;

  const normUser = raw.toLowerCase();
  const normAsst = assistantContext.toLowerCase();
  if (normAsst.includes(normUser) && normUser.length >= 12) return true;
  if (normUser.includes(normAsst.slice(0, Math.min(24, normAsst.length))) && normAsst.length >= 12) {
    return true;
  }

  return false;
}

/** Infer what the assistant is waiting for from its last message. */
export function inferAwaitingFromAssistant(text: string): IntakeAwaiting {
  const t = text.toLowerCase();
  if (EMAIL_RE.test(text) || /\b(e[-\s]?mail|e-pasta|почт)/i.test(t)) return "email";
  if (/\b(name|vārds|имя|call you|your name)\b/i.test(t)) return "name";
  if (/\b(correct|right|confirm|book that|go ahead|sound good)\b/i.test(t) && /\?/.test(text))
    return "confirmation";
  const deniesSlotOffer =
    /\b(can(?:not|'t)|cannot|not yet|too early|before that|first)\b/i.test(t) &&
    /\b(slot|slots|times?|appointment|available)\b/i.test(t);
  const asksForSlotChoice =
    /\b(slot|slots|appointment time|available time|which time|what time)\b/i.test(t) && /\?/.test(text);
  const offersSlotChoice =
    /\b(available|open|slots?|appointments?|times?)\b/i.test(t) &&
    /\b(pick|choose|prefer|works?|suits?|available|open|book)\b/i.test(t);
  const routingToSlotChoice =
    /\b(right specialist|line up|book|appointment|slot)\b/i.test(t) &&
    /\b(which|what|prefer|works?|choose|pick)\b/i.test(t);
  const preparingSlotChoice =
    /\b(line up|show|find|get|pull up)\b.{0,40}\b(slot|slots|appointment|appointments|times?)\b/i.test(t) ||
    (/\bright specialist\b/i.test(t) && /\b(slot|appointment|book)\b/i.test(t));
  if (!deniesSlotOffer && (asksForSlotChoice || offersSlotChoice || routingToSlotChoice || preparingSlotChoice))
    return "slot";
  if (text.trim().endsWith("?")) return "answer";
  return null;
}

export function extractEmail(text: string): string | null {
  const hit = text.match(EMAIL_RE);
  return hit ? hit[0] : null;
}

/**
 * A rejected transcript whose reason is "Emily's own voice" — speaker→mic echo
 * or audio captured while she is still speaking. The caller MUST NOT cut Emily
 * off (cancel / truncate) for these: it's her own audio, not a real interruption.
 */
export function isEchoRejection(reason: string): boolean {
  return reason === "assistant_echo" || reason === "assistant_speaking";
}

/**
 * ASR (whisper-1) invents plausible phrases from silence, noise, or the
 * assistant's own echo — e.g. "I have a sharp pain in my chest" with the patient
 * never having spoken. A human cannot utter several words in a tiny speech
 * window, so if the VAD-measured speech segment is far too short for the number
 * of words transcribed, it is a hallucination.
 *
 * `speechMs` is the VAD started→stopped window, which INCLUDES prefix + trailing
 * silence padding (~0.9s for our config); we strip that before comparing against
 * a deliberately generous speaking-rate ceiling so real speech is never dropped.
 *
 * Conservative by design (false negatives over false positives): in a medical
 * intake, dropping a real patient utterance is far worse than letting a rare
 * borderline hallucination through to the text-based gate.
 */
export function isHallucinatedForDuration(
  text: string,
  speechMs: number | undefined,
  paddingMs = 900,
  msPerWord = 95,
): boolean {
  if (!speechMs || speechMs <= 0) return false; // unknown duration → don't block here
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w.replace(/[^\p{L}\p{N}]/gu, "").length > 1).length;
  if (words < 5) return false; // short answers ("yes", "9:30 works") are always allowed
  const effectiveMs = Math.max(0, speechMs - paddingMs);
  return effectiveMs < words * msPerWord;
}

/**
 * Foreground (patient-into-device) vs background (room voices / TV / café) by
 * microphone INPUT ENERGY — not by what the words say.
 *
 * The hard failure this solves: real background human speech is real audio that
 * the transcriber faithfully turns into coherent text, so it has a plausible
 * duration and real words and passes every silence/echo guard — surfacing as a
 * "phantom" user bubble the patient never spoke. Text can't be used to reject it
 * without risking a real patient's words. But there IS a physical tell: a patient
 * speaks INTO their device (loud at the mic, well above ambient); background
 * voices arrive faint, barely above ambient.
 *
 * FAIL-OPEN by contract: any missing / zero / not-yet-warmed measurement returns
 * `true` (foreground). The gate can only ADD suppression for clearly faint audio;
 * it never makes behaviour stricter than today when energy is unknown, so a real
 * patient (always loud at their own mic) can never be dropped by it.
 *
 * @param peakRms       max RMS (0..1) measured during the VAD speech window
 * @param noiseFloorRms slow EMA of ambient RMS measured between turns
 */
export function isForegroundSpeech(peakRms: number, noiseFloorRms: number): boolean {
  // No usable measurement (metering unavailable / not warmed) → allow.
  if (!Number.isFinite(peakRms) || peakRms <= 0) return true;

  const FAINT = 0.012; // at/below this at the mic ⇒ silence-phantom or distant background
  const LOUD = 0.05; // clearly loud ⇒ unambiguously foreground, regardless of floor
  const MIN_SNR = 2.0; // mid-level audio must stand ~2× over ambient to count as foreground

  if (peakRms >= LOUD) return true; // someone is clearly speaking into the device
  if (peakRms < FAINT) return false; // too faint to be the patient at their own mic

  const floor = Number.isFinite(noiseFloorRms) && noiseFloorRms > 0 ? noiseFloorRms : 0;
  if (floor <= 0) return true; // no ambient baseline yet → never risk dropping a real turn
  return peakRms >= floor * MIN_SNR; // mid-level: keep only if it rises clearly above ambient
}

export interface ExtractedContacts {
  name?: string;
  email?: string;
  phone?: string;
}

export function extractContactDetails(
  text: string,
  awaiting: IntakeAwaiting | "email" | "name" | null = null
): ExtractedContacts {
  const result: ExtractedContacts = {};
  const cleanText = text.replace(/^\[Typed Chat\]:\s*/i, "").trim();

  // Extract email
  const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  const emailHit = cleanText.match(emailRe);
  if (emailHit) {
    result.email = emailHit[0];
  }

  // Extract phone (look for a block of digits 7-15 chars long, optionally with + prefix)
  const phoneRe = /(?:\+?\d[\s()-]*){7,15}/;
  const phoneHit = cleanText.match(phoneRe);
  if (phoneHit) {
    result.phone = phoneHit[0].trim();
  }

  // Try to find the name.
  // Remove email and phone first.
  let nameText = cleanText;
  if (result.email) {
    nameText = nameText.replace(result.email, "");
  }
  if (result.phone) {
    nameText = nameText.replace(result.phone, "");
  }

  // Clean up introductory phrases and track if we matched one
  const introRe = /^(my name is|i'm|i am|name is|this is|меня зовут|меня зову|зовут меня|mans vārds ir|es esmu)\b/i;
  const hasIntro = introRe.test(nameText.trim());

  nameText = nameText
    .replace(/\b(my name is|i'm|i am|name is|this is|меня зовут|меня зову|зовут меня|mans vārds ir|es esmu|and|or|phone|email|mobile|number|details|is)\b/gi, " ")
    .replace(/[,.+():-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // If we have words left, they represent the candidate name.
  // Apply a strict blocklist to name candidate to avoid symptom/duration collisions.
  if (nameText) {
    const words = nameText.split(/\s+/);
    if (words.length <= 4) {
      // 1. Block any number or word matching digits
      const hasNumber = /\d/.test(nameText);
      
      // 2. Strict keyword blocklist
      const BLOCKLIST = new Set([
        // English symptoms & durations
        "pain", "headache", "cough", "fever", "rash", "symptom", "symptoms", "days", "weeks", "hours", "months", "years", "time", "date", "slot", "slots", "doctor", "appointment", "clinic", "back", "neck", "shoulder", "knee", "chest", "leg", "arm", "throat", "stomach", "sick", "ill", "injury", "hurt", "flu", "cold",
        "three", "four", "two", "five", "one", "six", "seven", "eight", "nine", "ten", "morning", "afternoon", "evening", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "today", "yesterday", "tomorrow",
        // Russian symptoms & durations
        "боль", "дней", "день", "дня", "неделя", "недели", "недель", "часа", "часов", "месяц", "месяцев", "год", "года", "лет", "кашель", "насморк", "горло", "живот", "спина", "грудь", "нога", "рука", "шея", "плечо", "колено", "сыпь", "температура", "грипп", "простуда", "доктор", "врач", "запись", "прием", "время", "дата", "клиника", "симптомы", "симптом", "болит", "болею", "плохо",
        "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять",
        "понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье", "сегодня", "вчера", "завтра", "утро", "вечер",
        // Latvian symptoms & durations
        "sāpes", "diena", "dienas", "dienām", "nedēļa", "nedēļas", "stunda", "stundas", "stundām", "mēnesis", "mēneši", "gads", "gadi", "klepus", "iesnas", "kakls", "vēders", "mugura", "krūtis", "kāja", "roka", "kakla", "plecs", "celis", "izsitumi", "temperatūra", "gripa", "saaukstēšanās", "ārsts", "dakteris", "vizīte", "laiks", "datums", "klīnika", "simptomi", "simptoms", "sāp", "slims",
        "viens", "divi", "trīs", "četri", "pieci", "seši", "septiņi", "astoņi", "deviņi", "desmit",
        "pirmdiena", "otrdiena", "trešdiena", "ceturtdiena", "piektdiena", "sestdiena", "svētdiena", "šodien", "vakar", "rīt", "rīts", "vakars"
      ]);

      const containsBlocklisted = words.some(w => BLOCKLIST.has(w.toLowerCase()));

      if (!hasNumber && !containsBlocklisted) {
        // Gating rule: only extract name if we are expecting "name" OR if the patient explicitly used an introductory phrase
        if (awaiting === "name" || hasIntro) {
          result.name = nameText;
        }
      }
    }
  }

  return result;
}

export function extractNameCandidate(text: string, awaiting: IntakeAwaiting = null): string | null {
  const contacts = extractContactDetails(text, awaiting);
  return contacts.name ?? null;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Returns whether the client should call response.create for this transcript.
 */
export function evaluateUserTranscript(text: string, ctx: TurnGateContext): TurnGateResult {
  const raw = text.trim();
  const awaiting = ctx.awaiting;

  if (!raw || raw === "__start__") {
    return { respond: false, showInChat: false, reason: "empty", awaiting };
  }

  if (NOISE_PHRASE_RE.test(raw)) {
    return { respond: false, showInChat: false, reason: "noise_phrase", awaiting };
  }

  if (HALLUCINATION_RE.test(raw)) {
    return { respond: false, showInChat: false, reason: "hallucination", awaiting };
  }

  // Block non-Latin/Cyrillic scripts (Malayalam, Chinese, Arabic, etc.) — Whisper hallucinations
  if (isUnsupportedScript(raw)) {
    return { respond: false, showInChat: false, reason: "unsupported_script", awaiting };
  }

  const assistantCtx = ctx.recentAssistantText ?? ctx.lastAssistantText ?? "";

  // Echo of Emily's voice — receptionist-script bleed or overlap with her last
  // words. Suppress whether or not she's still speaking: it's her audio, not the
  // patient. (Checked FIRST so it also covers the assistant-speaking window.)
  if (ctx.embedMode && assistantCtx && isLikelyAssistantEcho(raw, assistantCtx)) {
    return { respond: false, showInChat: false, reason: "assistant_echo", awaiting };
  }

  // While Emily is speaking, suppress only SHORT / insubstantial audio (residual
  // echo, backchannel, cough). Substantial, non-echo speech is a REAL barge-in —
  // let it through so the patient can interrupt her and be answered.
  if (
    ctx.embedMode &&
    ctx.assistantSpeaking &&
    wordCount(raw) < 3 &&
    !VALID_SHORT_RE.test(raw) &&
    extractTimeHintsFromText(raw).length === 0
  ) {
    return { respond: false, showInChat: false, reason: "assistant_speaking", awaiting };
  }

  // Very short utterances right after assistant spoke — often cough/noise.
  if (
    ctx.embedMode &&
    (ctx.msSinceAssistantDone ?? 9999) < 600 &&
    raw.length <= 3 &&
    !VALID_SHORT_RE.test(raw)
  ) {
    return { respond: false, showInChat: false, reason: "too_soon_short", awaiting };
  }

  const hasEmail = !!extractEmail(raw);
  const nameCandidate = extractNameCandidate(raw, awaiting);

  // Slot-specific validation
  if (awaiting === "email") {
    if (hasEmail) return { respond: true, showInChat: true, reason: "email_captured", awaiting };
    if (wordCount(raw) >= 2) return { respond: true, showInChat: true, reason: "email_attempt", awaiting };
    return { respond: false, showInChat: false, reason: "email_expected", awaiting };
  }

  if (awaiting === "name") {
    if (nameCandidate) return { respond: true, showInChat: true, reason: "name_captured", awaiting };
    if (wordCount(raw) >= 2) return { respond: true, showInChat: true, reason: "name_attempt", awaiting };
    return { respond: false, showInChat: false, reason: "name_expected", awaiting };
  }

  if (awaiting === "slot") {
    if (ctx.embedMode && BACKCHANNEL_RE.test(raw)) {
      return { respond: false, showInChat: false, reason: "slot_backchannel", awaiting };
    }
    const hasTime = extractTimeHintsFromText(raw).length > 0;
    if (hasTime) {
      return { respond: true, showInChat: true, reason: "slot_time_captured", awaiting };
    }
    if (wordCount(raw) >= 2) {
      return { respond: true, showInChat: true, reason: "slot_query", awaiting };
    }
    return { respond: false, showInChat: false, reason: "slot_expected", awaiting };
  }

  // Backchannels alone should not advance intake (embed mode).
  if (ctx.embedMode && BACKCHANNEL_RE.test(raw) && !awaiting) {
    return { respond: false, showInChat: false, reason: "backchannel", awaiting };
  }

  if (ctx.embedMode && BACKCHANNEL_RE.test(raw) && awaiting === "answer") {
    return { respond: false, showInChat: false, reason: "backchannel_not_answer", awaiting };
  }

  // Valid short answers always pass
  if (VALID_SHORT_RE.test(raw)) {
    return { respond: true, showInChat: true, reason: "short_valid", awaiting };
  }

  // Minimum substance for embed intake
  if (ctx.embedMode && raw.length < 2) {
    return { respond: false, showInChat: false, reason: "too_short", awaiting };
  }

  if (ctx.embedMode && wordCount(raw) === 1 && raw.length <= 4 && !VALID_SHORT_RE.test(raw)) {
    return { respond: false, showInChat: false, reason: "single_filler_word", awaiting };
  }

  return { respond: true, showInChat: true, reason: "valid", awaiting };
}
