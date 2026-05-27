
-- Insert 7 new European doctors
INSERT INTO public.doctors (name, specialty, rating, reviews, available, next_available, email) VALUES
  ('Dr. Henrik Lindqvist', 'Cardiologist', 4.9, 287, true, NULL, 'smily.k936@gmail.com'),
  ('Dr. Sofia Müller', 'Pulmonologist', 4.7, 203, true, NULL, 'smily.k936@gmail.com'),
  ('Dr. Isabelle Dupont', 'Gynecologist', 4.8, 234, true, NULL, 'smily.k936@gmail.com'),
  ('Dr. Lars Eriksen', 'Neurologist', 4.9, 278, true, NULL, 'smily.k936@gmail.com'),
  ('Dr. Clara Rossi', 'Orthopedic Surgeon', 4.8, 189, true, NULL, 'smily.k936@gmail.com'),
  ('Dr. Eva Kowalski', 'Gastroenterologist', 4.7, 221, true, NULL, 'smily.k936@gmail.com'),
  ('Dr. Thomas Bergmann', 'ENT Specialist', 4.8, 195, true, NULL, 'smily.k936@gmail.com');

-- Add availability for new doctors (Mon-Fri, 9AM-5PM, 30 min slots)
-- Dr. Henrik Lindqvist
INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
SELECT d.id, day, '09:00:00', '17:00:00', 30
FROM public.doctors d, generate_series(1, 5) AS day
WHERE d.name = 'Dr. Henrik Lindqvist';

-- Dr. Sofia Müller
INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
SELECT d.id, day, '09:00:00', '17:00:00', 30
FROM public.doctors d, generate_series(1, 5) AS day
WHERE d.name = 'Dr. Sofia Müller';

-- Dr. Isabelle Dupont
INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
SELECT d.id, day, '09:00:00', '17:00:00', 30
FROM public.doctors d, generate_series(1, 5) AS day
WHERE d.name = 'Dr. Isabelle Dupont';

-- Dr. Lars Eriksen
INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
SELECT d.id, day, '09:00:00', '17:00:00', 30
FROM public.doctors d, generate_series(1, 5) AS day
WHERE d.name = 'Dr. Lars Eriksen';

-- Dr. Clara Rossi
INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
SELECT d.id, day, '09:00:00', '17:00:00', 30
FROM public.doctors d, generate_series(1, 5) AS day
WHERE d.name = 'Dr. Clara Rossi';

-- Dr. Eva Kowalski
INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
SELECT d.id, day, '09:00:00', '17:00:00', 30
FROM public.doctors d, generate_series(1, 5) AS day
WHERE d.name = 'Dr. Eva Kowalski';

-- Dr. Thomas Bergmann
INSERT INTO public.doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_minutes)
SELECT d.id, day, '09:00:00', '17:00:00', 30
FROM public.doctors d, generate_series(1, 5) AS day
WHERE d.name = 'Dr. Thomas Bergmann';
