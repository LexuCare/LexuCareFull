-- Per-clinic Google Calendar OAuth tokens
CREATE TABLE public.clinic_calendar_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  provider text NOT NULL DEFAULT 'google',
  google_email text,
  access_token text,
  refresh_token text NOT NULL,
  expires_at timestamptz,
  scope text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, provider)
);

ALTER TABLE public.clinic_calendar_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinic owner can view own tokens"
  ON public.clinic_calendar_tokens FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Clinic owner can insert own tokens"
  ON public.clinic_calendar_tokens FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Clinic owner can update own tokens"
  ON public.clinic_calendar_tokens FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Clinic owner can delete own tokens"
  ON public.clinic_calendar_tokens FOR DELETE
  USING (auth.uid() = user_id);

CREATE TRIGGER trg_clinic_calendar_tokens_updated_at
  BEFORE UPDATE ON public.clinic_calendar_tokens
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Map each doctor to a specific Google Calendar
ALTER TABLE public.doctors
  ADD COLUMN google_calendar_id text;