ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS services_list JSONB NOT NULL DEFAULT '[]'::jsonb;