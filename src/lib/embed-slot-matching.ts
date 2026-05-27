/** Time parsing + slot label matching (no Supabase — safe for unit tests). */

export interface SlotPickOptions {
  slotTimes?: string[];
  slotLabels?: string[];
}

/** Parse "9.30", "9:30", "930" → "09:30" for matching slot labels. */
export function normalizeTimeHint(raw: string): string | null {
  const t = raw.trim().toLowerCase();
  const colon = t.match(/^(\d{1,2})[:.](\d{2})$/);
  if (colon) {
    return `${colon[1].padStart(2, "0")}:${colon[2]}`;
  }
  const compact = t.match(/^(\d{1,2})(\d{2})$/);
  if (compact) {
    return `${compact[1].padStart(2, "0")}:${compact[2]}`;
  }
  return null;
}

/** Helper to parse a time string "HH:MM" into numeric values. */
function parseHourMin(t: string): { hour: number; minute: number } | null {
  const m = t.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (m) {
    return { hour: parseInt(m[1], 10), minute: parseInt(m[2], 10) };
  }
  return null;
}

/** Pull time hints from natural speech, e.g. "9.30 appointment", "at 9:30", "2 pm", "at 10". */
export function extractTimeHintsFromText(text: string): string[] {
  const hints = new Set<string>();
  const lowerText = text.toLowerCase();

  // 1. Matches with minutes, optional am/pm: e.g. "9:30", "14:00", "9:30 am", "09.30"
  for (const m of lowerText.matchAll(/\b(\d{1,2})[:.](\d{2})\s*(pm|am)?\b/g)) {
    let hour = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const ampm = m[3];
    if (ampm === "pm" && hour < 12) hour += 12;
    if (ampm === "am" && hour === 12) hour = 0;
    hints.add(`${hour.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")}`);
  }

  // 2. Hour only with am/pm: e.g. "2 pm", "10 am", "2pm"
  for (const m of lowerText.matchAll(/\b(\d{1,2})\s*(pm|am)\b/g)) {
    let hour = parseInt(m[1], 10);
    const ampm = m[2];
    if (ampm === "pm" && hour < 12) hour += 12;
    if (ampm === "am" && hour === 12) hour = 0;
    hints.add(`${hour.toString().padStart(2, "0")}:00`);
  }

  // 3. "at <hour>" or "at <hour> o'clock"
  // Negative lookahead protects against "at 3 days", "at 2 patients"
  for (const m of lowerText.matchAll(/\bat\s+(\d{1,2})\s*(?:o'clock)?(?!\s*(?:day|week|month|year|patient|people|symptom|euro|eur|%))\b/gi)) {
    const hour = parseInt(m[1], 10);
    if (hour >= 0 && hour <= 23) {
      hints.add(`${hour.toString().padStart(2, "0")}:00`);
    }
  }

  // 4. "at <hour> <minute>" with space separation: e.g. "at 10 30", "at 9 45"
  for (const m of lowerText.matchAll(/\bat\s+(\d{1,2})\s+(\d{2})\b/g)) {
    const hour = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      hints.add(`${hour.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")}`);
    }
  }

  // 5. Hour with o'clock (no "at" required): e.g. "9 o'clock", "12 o'clock"
  for (const m of lowerText.matchAll(/\b(\d{1,2})\s*o'clock\b/g)) {
    const hour = parseInt(m[1], 10);
    if (hour >= 0 && hour <= 23) {
      hints.add(`${hour.toString().padStart(2, "0")}:00`);
    }
  }

  return [...hints];
}

export function slotLabelMatchesTime(label: string, timeHint: string): boolean {
  const cleanHint = normalizeTimeHint(timeHint) ?? timeHint;
  const parsedHint = parseHourMin(cleanHint);
  if (!parsedHint) return false;

  // Extract all times in the label (supporting both colon and dot format)
  const labelTimes = label.match(/\d{1,2}[:.]\d{2}/g) ?? [];
  return labelTimes.some((lt) => {
    const normLt = normalizeTimeHint(lt) ?? lt;
    const parsedLabel = parseHourMin(normLt);
    if (!parsedLabel) return false;

    // Check if minutes match
    if (parsedHint.minute !== parsedLabel.minute) return false;

    // Check if hours match directly or modulo 12
    return (parsedHint.hour % 12) === (parsedLabel.hour % 12);
  });
}

/** Pick which slot index to show on a doctor card (not always the first). */
export function pickSlotIndex(labels: string[], opts?: SlotPickOptions): number {
  if (labels.length === 0) return 0;

  if (opts?.slotLabels?.length) {
    for (const want of opts.slotLabels) {
      const w = want.trim().toLowerCase();
      const i = labels.findIndex((l) => l.toLowerCase() === w || l.toLowerCase().includes(w));
      if (i >= 0) return i;
    }
  }

  if (opts?.slotTimes?.length) {
    for (const hint of opts.slotTimes) {
      const i = labels.findIndex((l) => slotLabelMatchesTime(l, hint));
      if (i >= 0) return i;
    }
  }

  return 0;
}

export interface SlotLike {
  doctorName: string;
  slotLabel: string;
  slotIso: string;
}

export function splitSlotDisplay(slotLabel: string, _slotIso?: string): { date: string; time: string } {
  // Always derive display from the server label — slotIso is UTC and shifts in the browser (e.g. 09:00 → 12:00).
  const trailing = slotLabel.match(/^(.+?)[,\s]+(\d{1,2}:\d{2})\s*$/);
  if (trailing) {
    const norm = normalizeTimeHint(trailing[2]);
    return { date: trailing[1].trim(), time: norm ?? trailing[2] };
  }
  const anyTime = slotLabel.match(/(\d{1,2}:\d{2})/);
  if (anyTime) {
    const norm = normalizeTimeHint(anyTime[1]);
    return {
      date: slotLabel.replace(anyTime[0], "").replace(/[,\s]+$/, "").trim() || slotLabel,
      time: norm ?? anyTime[1],
    };
  }
  return { date: slotLabel.trim(), time: "" };
}

/** Match a doctor name mentioned in assistant or patient speech. */
export function extractDoctorNameFromText(text: string, doctorNames: string[]): string | undefined {
  const t = text.toLowerCase();
  let best: string | undefined;
  let bestLen = 0;
  for (const name of doctorNames) {
    const n = name.toLowerCase();
    if (t.includes(n) && n.length > bestLen) {
      best = name;
      bestLen = n.length;
    }
  }
  return best;
}

export function tryMatchOfferedSlot<T extends SlotLike>(slots: T[], text: string): T | null {
  if (slots.length === 0) return null;
  const hints = extractTimeHintsFromText(text);
  if (hints.length === 0) return null;
  return findSlotMatchingHints(slots, { slotTimes: hints });
}

export function sameSlotOptions(
  a: Array<{ slotIso: string; doctorName: string }>,
  b: Array<{ slotIso: string; doctorName: string }>,
): boolean {
  if (a.length !== b.length) return false;
  return a.every((s, i) => s.slotIso === b[i]?.slotIso && s.doctorName === b[i]?.doctorName);
}

export function findSlotMatchingHints<T extends SlotLike>(
  slots: T[],
  opts?: SlotPickOptions,
): T | null {
  if (!opts?.slotTimes?.length && !opts?.slotLabels?.length) return null;
  for (const slot of slots) {
    if (opts.slotLabels?.some((l) => slot.slotLabel.toLowerCase().includes(l.toLowerCase()))) {
      return slot;
    }
    if (opts.slotTimes?.some((h) => slotLabelMatchesTime(slot.slotLabel, h))) {
      return slot;
    }
  }
  return null;
}
