-- Create doctor_availability table for scheduling
CREATE TABLE public.doctor_availability (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6), -- 0=Sunday, 1=Monday, etc.
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  slot_duration_minutes INTEGER NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(doctor_id, day_of_week, start_time)
);

-- Enable RLS
ALTER TABLE public.doctor_availability ENABLE ROW LEVEL SECURITY;

-- Allow public read access (anyone can see doctor availability)
CREATE POLICY "Anyone can view doctor availability"
ON public.doctor_availability
FOR SELECT
USING (true);

-- Doctors can manage their own availability
CREATE POLICY "Doctors can insert their own availability"
ON public.doctor_availability
FOR INSERT
WITH CHECK (doctor_id IN (SELECT id FROM doctors WHERE user_id = auth.uid()));

CREATE POLICY "Doctors can update their own availability"
ON public.doctor_availability
FOR UPDATE
USING (doctor_id IN (SELECT id FROM doctors WHERE user_id = auth.uid()));

CREATE POLICY "Doctors can delete their own availability"
ON public.doctor_availability
FOR DELETE
USING (doctor_id IN (SELECT id FROM doctors WHERE user_id = auth.uid()));

-- Add updated_at trigger
CREATE TRIGGER update_doctor_availability_updated_at
BEFORE UPDATE ON public.doctor_availability
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

-- Seed availability only when those demo doctors exist (safe on partial DBs).
DO $$
DECLARE
  demo_ids uuid[] := ARRAY[
    'cdcfcae7-49af-44fd-ae10-d79c9087e71c'::uuid,
    '4605de26-28dd-4402-a038-e43c0b935060'::uuid,
    'cbdd69c6-114e-4d02-a94d-320d706dcae1'::uuid
  ];
  did uuid;
BEGIN
  FOREACH did IN ARRAY demo_ids LOOP
    IF EXISTS (SELECT 1 FROM public.doctors WHERE id = did) THEN
      INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
      SELECT did, day, '09:00:00', '17:00:00', 30
      FROM generate_series(1, 5) AS day
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
  UPDATE public.doctors SET available = true WHERE id = ANY(demo_ids);
END $$;