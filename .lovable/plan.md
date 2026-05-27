## Goal

Make the AI avatar's patient booking flow use the **logged-in clinic's saved data** instead of hardcoded values:
- Doctor routing → from `clinic.doctors_list`
- Service price → from `clinic.services_list` (replaces fixed €50)
- Time slots → from `doctor_availability` table for that clinic's doctors
- Clinical report email → goes to the matched doctor's email (replaces `info@lexucare.com`)

## Plan

### 1. Sync clinic doctors into `doctors` table (so availability can attach)

When the clinic saves their dashboard, upsert each entry in `doctors_list` as a row in the `doctors` table tagged with `clinic_id` (new column). For any new doctor, auto-create a default Mon–Fri 09:00–17:00 entry in `doctor_availability` so the avatar always has slots to offer.

- **Migration:** add `clinic_id uuid` column on `doctors`, add RLS so a clinic owner can insert/update doctors where `clinic_id` belongs to them, plus a public-readable view scoped to a single clinic for the avatar to query.
- **ClinicDashboard `handleSave`:** after updating `clinics`, sync `doctors_list` → `doctors` (upsert by `(clinic_id, email)`), then ensure default availability rows.

### 2. AIAvatar loads clinic context + builds dynamic prompt

- On mount, if there's a logged-in clinic user, fetch:
  - `clinics` row (doctors_list, services_list, avatar_prompt)
  - For each saved doctor: their `doctors.id` and upcoming availability windows (next 7 days expanded into concrete slots).
- Build the OpenAI Realtime system prompt from `clinic.avatar_prompt` + an injected JSON block:
  ```
  CLINIC CONTEXT
  Services: [{name, price_eur}, ...]
  Doctors:  [{name, specialty, email, slots: ["Mon 10:00", ...]}, ...]
  ```
- Update the `book_appointment` tool schema to also collect `service_name` and (resolved client-side) `doctor_email` + `price_eur`.

### 3. Dynamic pricing in `create-consultation-payment`

- Accept `priceEur` and `serviceName` in the request body.
- Replace the fixed Stripe `price` lookup with `price_data` (`currency: eur`, `unit_amount: priceEur*100`, `product_data.name: serviceName`).
- Pass `priceEur`, `serviceName`, and `doctorEmail` through Stripe metadata so `verify-payment` can forward them.

### 4. Dynamic doctor email in `send-doctor-report`

- Accept `doctorEmail` in body.
- Send the SOAP report and notification email to `doctorEmail` (fallback to `info@lexucare.com` only if missing).
- Update `verify-payment` to forward `doctorEmail` from session/metadata.

### 5. Persist new fields on `booking_sessions`

- Migration: add `doctor_email text`, `service_name text`, `price_eur numeric` to `booking_sessions`.
- AIAvatar inserts these alongside the existing fields. `verify-payment` reads them to call `send-doctor-report` with the right email.

## Technical details

- All edge function changes are additive (new optional body fields with sensible defaults), so existing flows keep working.
- No Calendly: time slots are computed from `doctor_availability` weekly windows, expanded to the next 7 days, minus already-booked `consultations` rows for that doctor.
- The system prompt stays under control via the existing `avatar_prompt` field — we only append the dynamic CLINIC CONTEXT block, not rewrite the user's text.
- Files I'll touch:
  - `supabase/migrations/<new>.sql` (clinic_id on doctors + new booking_sessions columns + RLS)
  - `src/pages/ClinicDashboard.tsx` (handleSave doctor sync)
  - `src/components/AIAvatar.tsx` (clinic context fetch, prompt injection, tool schema, executeBooking payload)
  - `supabase/functions/create-consultation-payment/index.ts` (dynamic price)
  - `supabase/functions/verify-payment/index.ts` (forward new fields)
  - `supabase/functions/send-doctor-report/index.ts` (dynamic recipient)
  - `supabase/functions/send-booking-email/index.ts` (optional, pass service name)

## Out of scope (flag for later)

- Multi-clinic public embed (`?clinic=...`) — you chose "logged-in clinic only" for now.
- Per-doctor custom availability editor in the dashboard — defaults to Mon–Fri 09–17 for now; can be added next.
- Conflict checking against external calendars (Google/Outlook) — only checks our DB.
