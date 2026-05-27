-- Allow doctors to insert their own profile during signup
CREATE POLICY "Doctors can insert their own profile"
ON public.doctors
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Allow doctors to view consultations assigned to them
CREATE POLICY "Doctors can view assigned consultations"
ON public.consultations
FOR SELECT
USING (doctor_id IN (
  SELECT id FROM public.doctors WHERE user_id = auth.uid()
));