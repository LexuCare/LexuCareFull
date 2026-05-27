create table public.booking_sessions (
  id                      uuid default gen_random_uuid() primary key,
  confirmation_id         text unique not null,
  patient_name            text,
  patient_email           text,
  patient_phone           text,
  doctor_name             text,
  doctor_specialty        text,
  scheduled_at            timestamptz,
  slot                    text,
  symptoms                text,
  conversation_transcript text,
  conversation_language   text default 'en',
  has_visual_capture      boolean default false,
  patient_image_base64    text,
  image_count             int default 0,
  visual_findings         text,
  paid                    boolean default false,
  paid_at                 timestamptz,
  stripe_session_id       text,
  created_at              timestamptz default now()
);

alter table public.booking_sessions enable row level security;

create policy "Allow anonymous insert" on public.booking_sessions for insert to anon, authenticated with check (true);
create policy "Allow service role full access" on public.booking_sessions for all to service_role using (true);