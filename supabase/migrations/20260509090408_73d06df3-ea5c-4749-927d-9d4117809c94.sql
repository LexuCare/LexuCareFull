ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS onboarding_done JSONB NOT NULL DEFAULT '[]'::jsonb;