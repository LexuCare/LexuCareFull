import type { IntakeAwaiting } from "./realtime-turn-gate";
import { inferAwaitingFromAssistant } from "./realtime-turn-gate";

/** Delay before showing a visual-only “still listening” nudge (no TTS). */
export const SILENCE_NUDGE_DELAY_MS = 12_000;

/** Delay before one gentle spoken reassurance (client-orchestrated, not VAD). */
export const SILENCE_SPOKEN_DELAY_MS = 26_000;

export interface SilenceNudgeCopy {
  title: string;
  subtitle: string;
  subtitleTypedOnly: string;
}

/** Rotating spoken lines — no questions, no script advance, no tool calls. */
export const SPOKEN_SILENCE_PHRASES: Record<string, readonly string[]> = {
  en: [
    "No rush — I'm still right here whenever you're ready.",
    "Take your time — I'm listening.",
    "No hurry at all — just say when you're ready.",
  ],
  lv: [
    "Steidzies ne — es joprojām tevi klausos.",
    "Nekā steigas — runā, kad esi gatavs.",
    "Es šeit — pateic, kad esi gatavs.",
  ],
  ru: [
    "Не спешите — я здесь, когда будете готовы.",
    "Без спешки — я слушаю.",
    "Я на связи — скажите, когда будете готовы.",
  ],
};

export function pickSpokenSilencePhrase(
  language: string,
  rotation: number,
): string {
  const list = SPOKEN_SILENCE_PHRASES[language] ?? SPOKEN_SILENCE_PHRASES.en;
  return list[((rotation % list.length) + list.length) % list.length];
}

/** Realtime response.create instructions — speak exactly one warm line, nothing else. */
export function buildSpokenSilenceInstructions(phrase: string): string {
  return (
    `The patient has been quiet for a while after your last question. ` +
    `Speak exactly this one sentence aloud — warm, calm, unhurried — with no words before or after it. ` +
    `Do not ask a new question. Do not repeat your previous question. Do not call any tools. ` +
    `Do not advance the booking flow. Sentence: "${phrase}"`
  );
}

export const SILENCE_NUDGE_COPY: Record<string, SilenceNudgeCopy> = {
  en: {
    title: "Still listening…",
    subtitle: "Speak or type when you're ready",
    subtitleTypedOnly: "Type your reply below when you're ready",
  },
  lv: {
    title: "Joprojām klausos…",
    subtitle: "Runājiet vai rakstiet, kad esat gatavs",
    subtitleTypedOnly: "Rakstiet atbildi zemāk, kad esat gatavs",
  },
  ru: {
    title: "Я всё ещё слушаю…",
    subtitle: "Говорите или напишите, когда будете готовы",
    subtitleTypedOnly: "Напишите ответ ниже, когда будете готовы",
  },
};

/** True when Emily's last turn expects a patient reply (question or slot prompt). */
export function assistantExpectsReply(assistantText: string): boolean {
  const t = assistantText.trim();
  if (!t) return false;
  if (inferAwaitingFromAssistant(t) !== null) return true;
  if (t.endsWith("?")) return true;
  return false;
}

export type PatientWaitKind = IntakeAwaiting | "question" | null;

export function classifyPatientWait(assistantText: string): PatientWaitKind {
  const t = assistantText.trim();
  if (!t) return null;
  const slot = inferAwaitingFromAssistant(t);
  if (slot) return slot;
  if (t.endsWith("?")) return "question";
  return null;
}

export function isSilencePhrase(text: string): boolean {
  const t = text.trim().toLowerCase();
  return Object.values(SPOKEN_SILENCE_PHRASES).some((list) =>
    list.some((phrase) => phrase.toLowerCase() === t),
  );
}

