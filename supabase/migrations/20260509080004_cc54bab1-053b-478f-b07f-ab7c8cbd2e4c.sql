CREATE TABLE public.clinics (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  clinic_name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  country TEXT,
  size TEXT,
  specialties TEXT,
  notes TEXT,
  plan TEXT NOT NULL DEFAULT 'trial',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinics can view their own profile"
ON public.clinics FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Clinics can insert their own profile"
ON public.clinics FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Clinics can update their own profile"
ON public.clinics FOR UPDATE
USING (auth.uid() = user_id);

CREATE TRIGGER update_clinics_updated_at
BEFORE UPDATE ON public.clinics
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();