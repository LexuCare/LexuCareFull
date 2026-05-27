import { supabase } from "@/integrations/supabase/client";
import {
  extractDoctorNameFromText,
  extractTimeHintsFromText,
  findSlotMatchingHints,
  pickSlotIndex,
  slotLabelMatchesTime,
  type SlotPickOptions,
} from "./embed-slot-matching";

export {
  extractTimeHintsFromText,
  findSlotMatchingHints,
  normalizeTimeHint,
  pickSlotIndex,
  splitSlotDisplay,
  slotLabelMatchesTime,
  extractDoctorNameFromText,
  sameSlotOptions,
  tryMatchOfferedSlot,
} from "./embed-slot-matching";

export interface SlotOption {
  doctorName: string;
  specialty: string;
  slotLabel: string;
  slotIso: string;
  priceEur?: number;
  serviceName?: string;
}

interface ClinicContextResponse {
  clinicName: string;
  doctors: Array<{
    name: string;
    specialty: string;
    upcomingSlots: string[];
    upcomingSlotsIso?: string[];
  }>;
  services: Array<{ name: string; price: string | number }>;
}

export function collectSlotRefreshOpts(
  assistantText: string,
  doctorNames: string[],
  override?: FetchLiveSlotsOptions,
): FetchLiveSlotsOptions {
  const speechHints = extractTimeHintsFromText(assistantText);
  const doctorName =
    override?.doctorName ?? extractDoctorNameFromText(assistantText, doctorNames) ?? undefined;
  return {
    ...override,
    maxSlots: Math.max(3, speechHints.length, override?.slotTimes?.length ?? 0, override?.maxSlots ?? 3),
    doctorName,
  };
}

export interface FetchLiveSlotsOptions extends SlotPickOptions {
  doctorName?: string;
  /** Max doctor cards (default 3). */
  maxSlots?: number;
}

function doctorMatchesFilter(docName: string, filterRaw: string): boolean {
  const d = docName.toLowerCase().trim();
  const f = filterRaw.toLowerCase().trim();
  return d.includes(f) || f.includes(d);
}

export async function fetchLiveSlots(
  clinicId: string,
  opts?: FetchLiveSlotsOptions,
): Promise<SlotOption[]> {
  const { data, error } = await supabase.functions.invoke("get-clinic-context", {
    body: { clinicId },
  });
  if (error || !data) return [];

  const ctx = data as ClinicContextResponse;
  const filter = opts?.doctorName?.trim().toLowerCase();
  const defaultService = ctx.services[0];
  const priceEur = defaultService
    ? Number(String(defaultService.price).replace(/[^\d.]/g, "")) || undefined
    : undefined;
  const serviceName = defaultService?.name;

  const pickOpts = { slotTimes: opts?.slotTimes, slotLabels: opts?.slotLabels };
  const timeHints = opts?.slotTimes?.filter(Boolean) ?? [];
  const maxCards = opts?.maxSlots ?? 3;
  const seenSlots = new Set<string>();

  const pushSlot = (doc: ClinicContextResponse["doctors"][0], idx: number) => {
    const labels = doc.upcomingSlots ?? [];
    const isos = doc.upcomingSlotsIso ?? [];
    const label = labels[idx];
    if (!label) return;
    const iso = isos[idx] ?? label;
    const key = `${doc.name.toLowerCase()}::${iso}::${label.toLowerCase()}`;
    if (seenSlots.has(key)) return;
    seenSlots.add(key);
    slots.push({
      doctorName: doc.name,
      specialty: doc.specialty,
      slotLabel: label,
      slotIso: iso,
      priceEur,
      serviceName,
    });
  };

  const slots: SlotOption[] = [];
  for (const doc of ctx.doctors) {
    if (filter && !doctorMatchesFilter(doc.name, filter)) continue;
    const labels = doc.upcomingSlots ?? [];
    if (labels.length === 0) continue;

    // Doctor selected → the database is the source of truth. Show the next N
    // available slots for that doctor, regardless of what the model said.
    if (filter) {
      for (let i = 0; i < labels.length && slots.length < maxCards; i++) {
        pushSlot(doc, i);
      }
      if (slots.length >= maxCards) return slots;
      continue;
    }

    // Multiple times mentioned but doctor not filtered yet — pick doctor with most matching slots.
    if (!filter && timeHints.length > 1) {
      let bestDoc: (typeof ctx.doctors)[0] | null = null;
      let bestIndices: number[] = [];
      for (const candidate of ctx.doctors) {
        const candLabels = candidate.upcomingSlots ?? [];
        const indices: number[] = [];
        for (const hint of timeHints) {
          const i = candLabels.findIndex((l) => slotLabelMatchesTime(l, hint));
          if (i >= 0 && !indices.includes(i)) indices.push(i);
        }
        if (indices.length > bestIndices.length) {
          bestDoc = candidate;
          bestIndices = indices;
        }
      }
      if (bestDoc && bestIndices.length > 0) {
        for (const i of bestIndices.sort((a, b) => a - b)) {
          pushSlot(bestDoc, i);
          if (slots.length >= maxCards) return slots;
        }
        continue;
      }
    }

    const idx = pickSlotIndex(labels, pickOpts);
    pushSlot(doc, idx);
    if (slots.length >= maxCards) break;
  }
  return slots;
}

export function formatSlotSelectionMessage(slot: SlotOption): string {
  return `I'd like ${slot.slotLabel} with ${slot.doctorName}.`;
}

/** Initials for avatar chip, e.g. "Dr. Angela Williams" → "AW". */
export function doctorInitials(name: string): string {
  const parts = name.replace(/^dr\.?\s*/i, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
