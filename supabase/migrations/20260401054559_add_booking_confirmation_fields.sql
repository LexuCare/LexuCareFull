-- Add confirmation fields to booking_sessions
ALTER TABLE public.booking_sessions ADD COLUMN IF NOT EXISTS status text DEFAULT 'pending';
ALTER TABLE public.booking_sessions ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz;

-- Set up pg_cron job to send appointment reminders every day at 14:00 UTC (10 AM EDT / 7 AM PDT)
-- Ensure pg_cron is enabled
-- Note: Supabase enables pg_cron by default in standard instances.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create the cron job
SELECT cron.schedule(
    'appointment-reminders-job',
    '0 14 * * *', -- Run every day at 14:00 UTC
    $$
    SELECT
      net.http_post(
          -- The URL of the Supabase Edge Function to hit. Assuming the standard domain format.
          -- Replace with your actual project URL if different or if you use custom domains.
          url:='https://hbduhqauvowolfaeuwjc.supabase.co/functions/v1/send-appointment-reminders',
          headers:='{"Content-Type": "application/json"}'::jsonb,
          body:='{}'::jsonb
      )
    $$
);
