
CREATE TABLE public.pending_doctor_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_email text NOT NULL,
  report_payload jsonb NOT NULL,
  sent boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.pending_doctor_reports ENABLE ROW LEVEL SECURITY;

-- Allow anonymous/authenticated inserts (guest booking flow)
CREATE POLICY "Allow insert pending reports" ON public.pending_doctor_reports
  FOR INSERT TO anon, authenticated WITH CHECK (true);

-- No select/update/delete for client — only service role (edge functions) reads this
