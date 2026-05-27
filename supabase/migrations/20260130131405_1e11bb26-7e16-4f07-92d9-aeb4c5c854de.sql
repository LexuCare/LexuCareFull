-- Drop the old status check constraint
ALTER TABLE public.consultations DROP CONSTRAINT IF EXISTS consultations_status_check;

-- Add new status check constraint that includes pending_payment
ALTER TABLE public.consultations 
ADD CONSTRAINT consultations_status_check 
CHECK (status = ANY (ARRAY['pending_payment'::text, 'upcoming'::text, 'completed'::text, 'cancelled'::text]));

-- Drop the foreign key constraint on user_id to allow guest bookings
ALTER TABLE public.consultations DROP CONSTRAINT IF EXISTS consultations_user_id_fkey;

-- Add a nullable foreign key that allows null (for guest bookings)
ALTER TABLE public.consultations ALTER COLUMN user_id DROP NOT NULL;
