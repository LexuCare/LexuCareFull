
-- 1. Remove the overly permissive public SELECT policy on doctors (was exposing emails)
DROP POLICY IF EXISTS "Anyone can view available doctors" ON public.doctors;

-- Allow authenticated users (including the doctors themselves) to look up basic fields when needed.
-- The existing "Doctors can view their own doctor profile" policy remains for self access.
-- For non-authenticated/public reads of non-sensitive fields, consumers should use the doctors_public view.
GRANT SELECT ON public.doctors_public TO anon, authenticated;

-- 2. Secure RPC to link a pre-created doctor row to the currently authenticated user via verified email
CREATE OR REPLACE FUNCTION public.link_doctor_profile()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email INTO v_email
  FROM auth.users
  WHERE id = auth.uid()
    AND email_confirmed_at IS NOT NULL;

  IF v_email IS NULL THEN
    RETURN NULL; -- email not verified yet; don't link
  END IF;

  UPDATE public.doctors
  SET user_id = auth.uid()
  WHERE lower(email) = lower(v_email)
    AND user_id IS NULL
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.link_doctor_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_doctor_profile() TO authenticated;

-- 3. Server-side helper: is the current authenticated user a doctor?
CREATE OR REPLACE FUNCTION public.is_doctor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctors WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_doctor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_doctor() TO authenticated;

-- 4. Harden handle_new_user with input validation/sanitization
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  safe_name text;
BEGIN
  safe_name := trim(coalesce(NEW.raw_user_meta_data->>'full_name', ''));
  IF length(safe_name) > 100 THEN
    safe_name := substring(safe_name, 1, 100);
  END IF;

  INSERT INTO public.profiles (user_id, full_name)
  VALUES (NEW.id, NULLIF(safe_name, ''));

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Failed to create profile for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

-- 5. Length constraints
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'doctors_name_length') THEN
    ALTER TABLE public.doctors ADD CONSTRAINT doctors_name_length CHECK (length(name) BETWEEN 1 AND 200);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'doctors_specialty_length') THEN
    ALTER TABLE public.doctors ADD CONSTRAINT doctors_specialty_length CHECK (length(specialty) BETWEEN 1 AND 200);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_full_name_length') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_full_name_length CHECK (full_name IS NULL OR length(full_name) <= 200);
  END IF;
END $$;
