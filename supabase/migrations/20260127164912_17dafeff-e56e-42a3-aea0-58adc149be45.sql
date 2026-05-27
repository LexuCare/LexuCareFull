-- Fix: Remove the 'OR (user_id IS NULL)' condition from doctors SELECT policy
-- This prevents public access to doctor email addresses

-- Drop the existing policy
DROP POLICY IF EXISTS "Doctors can view their own doctor profile" ON public.doctors;

-- Create a new policy that only allows authenticated doctors to see their own profile
-- The doctors_public view should be used for public doctor listings
CREATE POLICY "Doctors can view their own doctor profile" 
ON public.doctors 
FOR SELECT 
USING (user_id = auth.uid());

-- Ensure the doctors_public view is accessible to everyone (it already excludes email and user_id)
-- Grant SELECT on the view to anon and authenticated roles
GRANT SELECT ON public.doctors_public TO anon;
GRANT SELECT ON public.doctors_public TO authenticated;