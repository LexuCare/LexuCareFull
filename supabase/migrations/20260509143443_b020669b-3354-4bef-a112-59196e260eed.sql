ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS clinic_id uuid;
CREATE INDEX IF NOT EXISTS doctors_clinic_id_idx ON public.doctors(clinic_id);

DROP POLICY IF EXISTS "Clinic owners can view their doctors" ON public.doctors;
CREATE POLICY "Clinic owners can view their doctors"
ON public.doctors FOR SELECT
USING (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Clinic owners can insert their doctors" ON public.doctors;
CREATE POLICY "Clinic owners can insert their doctors"
ON public.doctors FOR INSERT
WITH CHECK (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Clinic owners can update their doctors" ON public.doctors;
CREATE POLICY "Clinic owners can update their doctors"
ON public.doctors FOR UPDATE
USING (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Clinic owners can delete their doctors" ON public.doctors;
CREATE POLICY "Clinic owners can delete their doctors"
ON public.doctors FOR DELETE
USING (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Clinic owners can view their doctors availability" ON public.doctor_availability;
CREATE POLICY "Clinic owners can view their doctors availability"
ON public.doctor_availability FOR SELECT
USING (doctor_id IN (SELECT id FROM public.doctors WHERE clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid())));

DROP POLICY IF EXISTS "Clinic owners can insert their doctors availability" ON public.doctor_availability;
CREATE POLICY "Clinic owners can insert their doctors availability"
ON public.doctor_availability FOR INSERT
WITH CHECK (doctor_id IN (SELECT id FROM public.doctors WHERE clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid())));

ALTER TABLE public.booking_sessions
  ADD COLUMN IF NOT EXISTS doctor_email text,
  ADD COLUMN IF NOT EXISTS service_name text,
  ADD COLUMN IF NOT EXISTS price_eur numeric;