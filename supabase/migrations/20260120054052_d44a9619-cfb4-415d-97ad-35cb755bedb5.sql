-- Add email column to doctors table
ALTER TABLE public.doctors ADD COLUMN email text;

-- Update doctors with their email addresses
UPDATE public.doctors SET email = 'smily.k936@gmail.com' WHERE name = 'Dr. Michael Chen';
UPDATE public.doctors SET email = 'smilykornepati@gmail.com' WHERE name = 'Dr. Emma Svenson';
UPDATE public.doctors SET email = '20jr1a4315@gmail.com' WHERE name = 'Dr. Angela Williams';