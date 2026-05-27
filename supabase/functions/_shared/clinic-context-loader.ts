// Shared clinic context loader with short-lived in-memory cache (per edge isolate).
// Used by get-realtime-token and get-clinic-context to avoid duplicate DB work.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { generateSlotsForDoctor, type AvailabilityWindow } from "./slots.ts";
import type { ClinicContext, ClinicDoctor, ClinicService } from "./prompt.ts";

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { ctx: ClinicContext; at: number }>();

export async function loadClinicContext(
  supabase: SupabaseClient,
  clinicId: string,
): Promise<ClinicContext | null> {
  const hit = cache.get(clinicId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return hit.ctx;
  }

  const { data: clinic, error } = await supabase
    .from("clinics")
    .select("id, clinic_name, doctors_list, services_list, avatar_prompt, default_language, language_auto_match")
    .eq("id", clinicId)
    .maybeSingle();
  if (error || !clinic) return null;

  const { data: docRows } = await supabase
    .from("doctors")
    .select("id, name, email, specialty")
    .eq("clinic_id", clinicId);

  const doctorIds = (docRows ?? []).map((d) => d.id);
  const { data: avail } = doctorIds.length
    ? await supabase
        .from("doctor_availability")
        .select("doctor_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active")
        .in("doctor_id", doctorIds)
    : { data: [] as AvailabilityWindow[] };

  const { data: takenRows } = doctorIds.length
    ? await supabase
        .from("booking_sessions")
        .select("doctor_email, scheduled_at, status")
        .in("status", ["confirmed", "paid", "pending"])
        .gte("scheduled_at", new Date().toISOString())
    : { data: [] };

  const meta = Array.isArray((clinic as { doctors_list?: unknown }).doctors_list)
    ? ((clinic as { doctors_list: Array<{ name: string; email: string; specialty: string; bio?: string }> }).doctors_list)
    : [];

  const doctors: ClinicDoctor[] = (docRows ?? []).map((d) => {
    const m = meta.find((x) => x.email?.toLowerCase() === (d.email ?? "").toLowerCase());
    const taken = new Set(
      (takenRows ?? [])
        .filter((t: { doctor_email?: string }) =>
          t.doctor_email && t.doctor_email.toLowerCase() === (d.email ?? "").toLowerCase()
        )
        .map((t: { scheduled_at: string }) => new Date(t.scheduled_at).toISOString()),
    );
    const slots = generateSlotsForDoctor(d.id, (avail ?? []) as AvailabilityWindow[], {
      maxSlots: 8,
      horizonDays: 14,
      booked: taken,
    });
    return {
      name: d.name,
      email: d.email ?? "",
      specialty: d.specialty,
      bio: m?.bio,
      upcomingSlots: slots.map((s) => s.label),
      upcomingSlotsIso: slots.map((s) => s.iso),
    };
  });

  const services: ClinicService[] = Array.isArray((clinic as { services_list?: unknown }).services_list)
    ? (clinic as { services_list: ClinicService[] }).services_list
    : [];

  const ctx: ClinicContext = {
    clinicId: clinic.id,
    clinicName: clinic.clinic_name ?? "this clinic",
    doctors,
    services,
    customPrompt: (clinic as { avatar_prompt?: string | null }).avatar_prompt ?? null,
    // Language: greet in the clinic's pinned default; auto_match (default true)
    // lets the AI follow the patient's language after the first reply.
    defaultLanguage: (clinic as { default_language?: string | null }).default_language ?? "en",
    autoMatchLanguage: (clinic as { language_auto_match?: boolean | null }).language_auto_match ?? true,
  };

  cache.set(clinicId, { ctx, at: Date.now() });
  return ctx;
}
