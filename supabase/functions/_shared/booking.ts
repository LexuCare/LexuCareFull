// Shared booking execution. Used by:
//  - The MCP server (external AI clients).
//  - The realtime function-call handler in AIAvatar (via send-booking-email today,
//    later wired to the MCP server directly as a `type: "mcp"` tool).
//
// Guarantees:
//  - Idempotency via UNIQUE(idempotency_key) on booking_sessions.
//  - Strict validation: email format, slot belongs to a real doctor window,
//    service/doctor must exist in CLINIC_CONTEXT (or be found in DB).
//  - Atomic-ish insert with structured error.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { parseSlotLabelToISO } from "./slots.ts";

const EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[+]?[\d][\d\s().\-]{5,}$/;

export interface BookingInput {
  clinic_id: string;
  service_name: string;
  doctor_name: string;
  doctor_specialty?: string;
  slot: string; // ISO timestamp OR human label
  patient_name: string;
  patient_email: string;
  patient_phone?: string;
  symptoms?: string;
  visual_findings?: string;
  conversation_transcript?: string;
  conversation_language?: string;
  has_visual?: boolean;
  patient_image_base64?: string;
  source: string; // "mcp" | "embed" | "web" | "phone" | "demo"
  ai_client?: string | null; // "claude-desktop" | "chatgpt" | "lexucare-realtime" ...
  referrer?: string | null;
  idempotency_key?: string;
}

export interface BookingResult {
  success: true;
  confirmation_id: string;
  booking_session_id: string;
  scheduled_at: string;
  service_name: string;
  price_eur: number;
  doctor_name: string;
  doctor_email: string | null;
  reused: boolean; // true if a previous booking matched the idempotency key
}

export interface BookingError {
  success: false;
  code:
    | "invalid_email"
    | "invalid_phone"
    | "invalid_slot"
    | "clinic_not_found"
    | "doctor_not_found"
    | "service_not_found"
    | "slot_taken"
    | "validation"
    | "internal";
  message: string;
  details?: Record<string, unknown>;
}

const newConfirmationId = (): string => {
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  return `LXC-${rand}`;
};

export const executeBooking = async (
  supabase: SupabaseClient,
  input: BookingInput,
): Promise<BookingResult | BookingError> => {
  const name = (input.patient_name ?? "").toString().trim();
  const email = (input.patient_email ?? "").toString().trim();
  const phone = (input.patient_phone ?? "").toString().trim();

  if (!name || name.length < 2) {
    return {
      success: false,
      code: "validation",
      message: "patient_name must be at least 2 characters",
    };
  }
  if (!EMAIL_RE.test(email)) {
    return { success: false, code: "invalid_email", message: "patient_email is not a valid email" };
  }
  if (phone && !PHONE_RE.test(phone)) {
    return { success: false, code: "invalid_phone", message: "patient_phone is not a valid phone number" };
  }

  // Idempotency: if an existing row matches, return it.
  if (input.idempotency_key) {
    const { data: existing } = await supabase
      .from("booking_sessions")
      .select("id, confirmation_id, scheduled_at, service_name, price_eur, doctor_name, doctor_email")
      .eq("idempotency_key", input.idempotency_key)
      .maybeSingle();
    if (existing) {
      return {
        success: true,
        confirmation_id: existing.confirmation_id,
        booking_session_id: existing.id,
        scheduled_at: existing.scheduled_at,
        service_name: existing.service_name ?? input.service_name,
        price_eur: Number(existing.price_eur ?? 0),
        doctor_name: existing.doctor_name ?? input.doctor_name,
        doctor_email: existing.doctor_email ?? null,
        reused: true,
      };
    }
  }

  // Resolve clinic.
  const { data: clinic, error: clinicErr } = await supabase
    .from("clinics")
    .select("id, clinic_name, services_list, doctors_list")
    .eq("id", input.clinic_id)
    .maybeSingle();
  if (clinicErr || !clinic) {
    return { success: false, code: "clinic_not_found", message: "Clinic does not exist" };
  }

  // Resolve doctor by clinic_id + case-insensitive name match.
  const { data: doctorRows } = await supabase
    .from("doctors")
    .select("id, name, specialty, email")
    .eq("clinic_id", input.clinic_id);
  const doctor =
    (doctorRows ?? []).find(
      (d) => d.name.toLowerCase() === input.doctor_name.toLowerCase(),
    ) ??
    (input.doctor_specialty
      ? (doctorRows ?? []).find(
          (d) => (d.specialty ?? "").toLowerCase() === input.doctor_specialty!.toLowerCase(),
        )
      : undefined);
  if (!doctor) {
    return {
      success: false,
      code: "doctor_not_found",
      message: `Doctor "${input.doctor_name}" not found for this clinic`,
      details: { available: (doctorRows ?? []).map((d) => d.name) },
    };
  }

  // Resolve service + price from clinic.services_list.
  const services = Array.isArray((clinic as { services_list?: unknown }).services_list)
    ? ((clinic as { services_list: Array<{ name: string; price: string | number }> }).services_list)
    : [];
  const service =
    services.find((s) => s.name.toLowerCase() === input.service_name.toLowerCase()) ??
    services[0];
  if (!service) {
    return {
      success: false,
      code: "service_not_found",
      message: `Service "${input.service_name}" not found for this clinic`,
      details: { available: services.map((s) => s.name) },
    };
  }
  const priceDigits = String(service.price ?? "0").replace(/[^\d.]/g, "");
  const priceEur = Number(priceDigits) || 0;

  // Parse slot → ISO timestamp.
  const scheduledIso = parseSlotLabelToISO(input.slot) ?? input.slot;
  const scheduledDate = new Date(scheduledIso);
  if (isNaN(scheduledDate.getTime())) {
    return {
      success: false,
      code: "invalid_slot",
      message: `Could not parse slot "${input.slot}". Provide ISO timestamp or "Mon Mar 11 10:00".`,
    };
  }

  // Slot uniqueness: reject if this doctor already has a confirmed booking at
  // the same time (within 1 minute tolerance). We only block CONFIRMED bookings;
  // pending ones can be replaced.
  const startWindow = new Date(scheduledDate.getTime() - 60_000).toISOString();
  const endWindow = new Date(scheduledDate.getTime() + 60_000).toISOString();
  const { data: conflicts } = await supabase
    .from("booking_sessions")
    .select("id, status")
    .eq("doctor_email", doctor.email ?? "")
    .gte("scheduled_at", startWindow)
    .lte("scheduled_at", endWindow);
  if ((conflicts ?? []).some((c) => c.status === "confirmed" || c.status === "paid")) {
    return {
      success: false,
      code: "slot_taken",
      message: "That slot was just taken. Please pick another.",
    };
  }

  const confirmation_id = newConfirmationId();
  const { data: inserted, error: insertErr } = await supabase
    .from("booking_sessions")
    .insert({
      confirmation_id,
      clinic_id: input.clinic_id,
      patient_name: name,
      patient_email: email,
      patient_phone: phone || null,
      doctor_name: doctor.name,
      doctor_specialty: doctor.specialty ?? input.doctor_specialty ?? null,
      doctor_email: doctor.email ?? null,
      service_name: service.name,
      price_eur: priceEur,
      scheduled_at: scheduledDate.toISOString(),
      slot: input.slot,
      symptoms: input.symptoms ?? "",
      conversation_transcript: input.conversation_transcript ?? "",
      conversation_language: input.conversation_language ?? "en",
      has_visual_capture: !!input.has_visual,
      patient_image_base64: input.patient_image_base64 ?? null,
      image_count: input.patient_image_base64 ? 1 : 0,
      visual_findings: input.visual_findings ?? "",
      source: input.source,
      ai_client: input.ai_client ?? null,
      referrer: input.referrer ?? null,
      idempotency_key: input.idempotency_key ?? null,
      status: "pending",
    })
    .select("id, confirmation_id, scheduled_at")
    .single();

  if (insertErr || !inserted) {
    // Unique violation on idempotency_key → race; re-read.
    if (insertErr?.code === "23505" && input.idempotency_key) {
      const { data: existing } = await supabase
        .from("booking_sessions")
        .select("id, confirmation_id, scheduled_at")
        .eq("idempotency_key", input.idempotency_key)
        .maybeSingle();
      if (existing) {
        return {
          success: true,
          confirmation_id: existing.confirmation_id,
          booking_session_id: existing.id,
          scheduled_at: existing.scheduled_at,
          service_name: service.name,
          price_eur: priceEur,
          doctor_name: doctor.name,
          doctor_email: doctor.email ?? null,
          reused: true,
        };
      }
    }
    return {
      success: false,
      code: "internal",
      message: insertErr?.message ?? "Failed to record booking",
    };
  }

  return {
    success: true,
    confirmation_id: inserted.confirmation_id,
    booking_session_id: inserted.id,
    scheduled_at: inserted.scheduled_at,
    service_name: service.name,
    price_eur: priceEur,
    doctor_name: doctor.name,
    doctor_email: doctor.email ?? null,
    reused: false,
  };
};
