-- Add public read access policy for doctors table
-- This allows the AI avatar and booking flow to see available doctors
CREATE POLICY "Anyone can view available doctors" 
ON public.doctors 
FOR SELECT 
USING (true);

-- Note: The existing "Doctors can view their own doctor profile" policy 
-- is for authenticated doctors only. This new policy enables public access
-- for the booking feature.