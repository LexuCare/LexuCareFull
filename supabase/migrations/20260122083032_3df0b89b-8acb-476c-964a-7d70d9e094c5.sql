-- Add user_id to doctors table to link with auth
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL UNIQUE;

-- Create doctor_payouts table
CREATE TABLE public.doctor_payouts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  amount DECIMAL(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  consultation_id UUID REFERENCES public.consultations(id) ON DELETE SET NULL,
  payout_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.doctor_payouts ENABLE ROW LEVEL SECURITY;

-- Doctors can view their own payouts
CREATE POLICY "Doctors can view their own payouts"
ON public.doctor_payouts
FOR SELECT
USING (
  doctor_id IN (
    SELECT id FROM public.doctors WHERE user_id = auth.uid()
  )
);

-- Doctors can view their own profile
CREATE POLICY "Doctors can view their own doctor profile"
ON public.doctors
FOR SELECT
USING (user_id = auth.uid() OR user_id IS NULL);

-- Doctors can update their own profile
CREATE POLICY "Doctors can update their own profile"
ON public.doctors
FOR UPDATE
USING (user_id = auth.uid());

-- Create index for faster lookups
CREATE INDEX idx_doctors_user_id ON public.doctors(user_id);
CREATE INDEX idx_doctor_payouts_doctor_id ON public.doctor_payouts(doctor_id);

-- Add trigger for updated_at
CREATE TRIGGER update_doctor_payouts_updated_at
BEFORE UPDATE ON public.doctor_payouts
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();