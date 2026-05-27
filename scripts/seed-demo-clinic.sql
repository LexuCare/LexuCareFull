-- One-time seed: clinics table + LexuCare Demo Clinic for embed booking tests.
-- Safe to re-run (idempotent).

CREATE TABLE IF NOT EXISTS public.clinics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  clinic_name text NOT NULL,
  contact_name text,
  email text,
  phone text,
  country text,
  size text,
  specialties text,
  notes text,
  plan text NOT NULL DEFAULT 'trial',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS doctors_list jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS services_list jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS calendar_provider text,
  ADD COLUMN IF NOT EXISTS calendar_connected boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS avatar_prompt text,
  ADD COLUMN IF NOT EXISTS onboarding_done jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS specialties text,
  ADD COLUMN IF NOT EXISTS country text;

ALTER TABLE public.doctors
  ADD COLUMN IF NOT EXISTS clinic_id uuid,
  ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_user_id uuid;
  v_clinic_id uuid := '11111111-1111-4111-8111-111111111111';
  v_doctors jsonb;
  v_services jsonb := '[
    {"name": "General Consultation", "price": "50"},
    {"name": "Follow-up Visit", "price": "35"},
    {"name": "Online Video Consultation", "price": "45"}
  ]'::jsonb;
BEGIN
  SELECT id INTO v_user_id FROM auth.users ORDER BY created_at LIMIT 1;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No auth.users found — create a clinic account first at /clinic/auth';
  END IF;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'name', d.name,
      'email', coalesce(d.email, ''),
      'specialty', d.specialty,
      'bio', 'Experienced ' || d.specialty || ' at LexuCare Demo Clinic.'
    )
  ), '[]'::jsonb)
  INTO v_doctors
  FROM public.doctors d
  WHERE d.available IS NOT FALSE
  LIMIT 8;

  INSERT INTO public.clinics (
    id, user_id, clinic_name, contact_name, email, country, specialties,
    doctors_list, services_list, avatar_prompt, plan
  ) VALUES (
    v_clinic_id,
    v_user_id,
    'LexuCare Demo Clinic',
    'Demo Admin',
    (SELECT email FROM auth.users WHERE id = v_user_id),
    'Germany',
    'General Practice, Cardiology, Dermatology',
    v_doctors,
    v_services,
    NULL,
    'trial'
  )
  ON CONFLICT (id) DO UPDATE SET
    clinic_name = EXCLUDED.clinic_name,
    doctors_list = EXCLUDED.doctors_list,
    services_list = EXCLUDED.services_list,
    updated_at = now();

  UPDATE public.doctors
  SET clinic_id = v_clinic_id
  WHERE clinic_id IS NULL;

  RAISE NOTICE 'Demo clinic ready. ID: %', v_clinic_id;
END $$;

SELECT id, clinic_name, jsonb_array_length(doctors_list) AS doctors_in_list,
       jsonb_array_length(services_list) AS services_count
FROM public.clinics
WHERE id = '11111111-1111-4111-8111-111111111111';
