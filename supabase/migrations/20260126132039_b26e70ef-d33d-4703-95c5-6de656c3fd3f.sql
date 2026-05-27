-- Step 1: Create a public view that excludes sensitive email field
CREATE VIEW public.doctors_public
WITH (security_invoker = on) AS
  SELECT 
    id,
    name,
    specialty,
    rating,
    reviews,
    available,
    next_available,
    image_url,
    created_at
    -- Excludes: email, user_id (both are sensitive)
  FROM public.doctors;

-- Step 2: Drop the overly permissive "Anyone can view doctors" policy
DROP POLICY IF EXISTS "Anyone can view doctors" ON public.doctors;

-- Step 3: Create a restrictive policy - only doctors can view their own full profile (including email)
-- The existing "Doctors can view their own doctor profile" policy already handles this
-- But we need to ensure no one else can directly read the doctors table

-- Step 4: Grant SELECT on the view to anon and authenticated roles
GRANT SELECT ON public.doctors_public TO anon;
GRANT SELECT ON public.doctors_public TO authenticated;