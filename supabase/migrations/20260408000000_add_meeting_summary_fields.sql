-- Add meeting and summary fields to consultations
ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS meeting_link TEXT,
  ADD COLUMN IF NOT EXISTS transcript TEXT,
  ADD COLUMN IF NOT EXISTS meeting_notes TEXT,
  ADD COLUMN IF NOT EXISTS summary_sent_at TIMESTAMPTZ;

-- Add meeting_link to booking_sessions for cross-reference
ALTER TABLE public.booking_sessions
  ADD COLUMN IF NOT EXISTS meeting_link TEXT;

-- Allow doctors to view consultations assigned to them (needed for dashboard + summary)
DROP POLICY IF EXISTS "Doctors can view their own consultations" ON public.consultations;
CREATE POLICY "Doctors can view their own consultations"
  ON public.consultations FOR SELECT
  USING (
    doctor_id IN (
      SELECT id FROM public.doctors WHERE user_id = auth.uid()
    )
  );

-- Allow doctors to update their consultations (to add notes/transcript)
DROP POLICY IF EXISTS "Doctors can update their own consultations" ON public.consultations;
CREATE POLICY "Doctors can update their own consultations"
  ON public.consultations FOR UPDATE
  USING (
    doctor_id IN (
      SELECT id FROM public.doctors WHERE user_id = auth.uid()
    )
  );

-- Allow service role to update consultations (for edge functions)
-- Service role bypasses RLS automatically.

-- Index for fast lookup by meeting_link
CREATE INDEX IF NOT EXISTS idx_consultations_meeting_link ON public.consultations(meeting_link);
