-- ════════════════════════════════════════════════════════════════════════════
-- SOTA Backend Migration — bulletproof, idempotent, self-healing.
-- Adds:
--   * Source attribution + idempotency on booking_sessions
--   * audit_events, session_transcripts, clinic_webhooks, webhook_deliveries,
--     clinic_api_keys, rate_limits tables
--   * pg_trgm fuzzy indexes
--   * Materialized KPI view (mv_clinic_kpis) refreshed by pg_cron
--   * Helper RPC + cron jobs
--
-- Safe to re-run. Every CREATE/ALTER uses IF [NOT] EXISTS. Base-table
-- dependencies are conditionally checked via to_regclass so the migration
-- never fails on partial schema state.
-- ════════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ─── booking_sessions: defensive column top-up ─────────────────────────────
-- This DB may be missing columns from intermediate migrations. Re-add them
-- with IF NOT EXISTS so this migration is self-contained.
DO $$
BEGIN
  IF to_regclass('public.booking_sessions') IS NOT NULL THEN
    ALTER TABLE public.booking_sessions
      ADD COLUMN IF NOT EXISTS status              text DEFAULT 'pending',
      ADD COLUMN IF NOT EXISTS reminder_sent_at    timestamptz,
      ADD COLUMN IF NOT EXISTS meeting_link        text,
      ADD COLUMN IF NOT EXISTS doctor_email        text,
      ADD COLUMN IF NOT EXISTS service_name        text,
      ADD COLUMN IF NOT EXISTS price_eur           numeric,
      ADD COLUMN IF NOT EXISTS patient_phone       text,
      ADD COLUMN IF NOT EXISTS source              text,
      ADD COLUMN IF NOT EXISTS ai_client           text,
      ADD COLUMN IF NOT EXISTS referrer            text,
      ADD COLUMN IF NOT EXISTS idempotency_key     text,
      ADD COLUMN IF NOT EXISTS language_locked     text,
      ADD COLUMN IF NOT EXISTS api_key_id          uuid,
      ADD COLUMN IF NOT EXISTS clinic_id           uuid,
      ADD COLUMN IF NOT EXISTS paid                boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS paid_at             timestamptz,
      ADD COLUMN IF NOT EXISTS stripe_session_id   text;
  ELSE
    RAISE NOTICE 'booking_sessions table not found — skipping column additions';
  END IF;
END
$$;

-- ─── doctors: defensive column top-up ─────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.doctors') IS NOT NULL THEN
    ALTER TABLE public.doctors
      ADD COLUMN IF NOT EXISTS clinic_id          uuid,
      ADD COLUMN IF NOT EXISTS email              text,
      ADD COLUMN IF NOT EXISTS google_calendar_id text;
  END IF;
END
$$;

-- ─── clinics: defensive column top-up (table itself may not exist) ────────
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NOT NULL THEN
    ALTER TABLE public.clinics
      ADD COLUMN IF NOT EXISTS doctors_list       jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS services_list      jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS avatar_prompt      text,
      ADD COLUMN IF NOT EXISTS website            text,
      ADD COLUMN IF NOT EXISTS calendar_provider  text,
      ADD COLUMN IF NOT EXISTS calendar_connected boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS specialties        text,
      ADD COLUMN IF NOT EXISTS country            text;
  END IF;
END
$$;

-- ─── booking_sessions indexes (only if table + columns now exist) ─────────
DO $$
BEGIN
  IF to_regclass('public.booking_sessions') IS NULL THEN
    RAISE NOTICE 'booking_sessions missing — skipping indexes';
    RETURN;
  END IF;

  CREATE UNIQUE INDEX IF NOT EXISTS booking_sessions_idempotency_key_uniq
    ON public.booking_sessions (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

  CREATE INDEX IF NOT EXISTS booking_sessions_source_idx
    ON public.booking_sessions (source);

  CREATE INDEX IF NOT EXISTS booking_sessions_clinic_id_idx
    ON public.booking_sessions (clinic_id);

  CREATE INDEX IF NOT EXISTS booking_sessions_scheduled_at_idx
    ON public.booking_sessions (scheduled_at);

  CREATE INDEX IF NOT EXISTS booking_sessions_doctor_email_scheduled_idx
    ON public.booking_sessions (doctor_email, scheduled_at);
END
$$;

-- ─── audit_events: append-only audit log ──────────────────────────────────
CREATE TABLE IF NOT EXISTS public.audit_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ts           timestamptz NOT NULL DEFAULT now(),
  actor        text NOT NULL,
  action       text NOT NULL,
  target       text,
  clinic_id    uuid,
  trace_id     text,
  metadata     jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- Add FK to clinics only if clinics table exists (deferred constraint).
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.table_constraints
        WHERE table_schema = 'public'
          AND table_name = 'audit_events'
          AND constraint_name = 'audit_events_clinic_id_fkey'
     )
  THEN
    ALTER TABLE public.audit_events
      ADD CONSTRAINT audit_events_clinic_id_fkey
      FOREIGN KEY (clinic_id) REFERENCES public.clinics(id) ON DELETE SET NULL;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS audit_events_ts_idx       ON public.audit_events (ts DESC);
CREATE INDEX IF NOT EXISTS audit_events_action_idx   ON public.audit_events (action);
CREATE INDEX IF NOT EXISTS audit_events_clinic_idx   ON public.audit_events (clinic_id);
CREATE INDEX IF NOT EXISTS audit_events_trace_idx    ON public.audit_events (trace_id);

ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role full access on audit_events" ON public.audit_events;
CREATE POLICY "Service role full access on audit_events"
  ON public.audit_events FOR ALL TO service_role USING (true) WITH CHECK (true);
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Clinic owner can read own audit_events" ON public.audit_events;
    CREATE POLICY "Clinic owner can read own audit_events"
      ON public.audit_events FOR SELECT
      USING (
        clinic_id IS NOT NULL
        AND clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid())
      );
  END IF;
END
$$;

-- ─── session_transcripts: streaming transcript persistence ────────────────
CREATE TABLE IF NOT EXISTS public.session_transcripts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id    text NOT NULL,
  clinic_id     uuid,
  role          text NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content       text NOT NULL,
  language      text,
  ts            timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF to_regclass('public.clinics') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.table_constraints
        WHERE table_schema = 'public'
          AND table_name = 'session_transcripts'
          AND constraint_name = 'session_transcripts_clinic_id_fkey'
     )
  THEN
    ALTER TABLE public.session_transcripts
      ADD CONSTRAINT session_transcripts_clinic_id_fkey
      FOREIGN KEY (clinic_id) REFERENCES public.clinics(id) ON DELETE SET NULL;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS session_transcripts_session_idx
  ON public.session_transcripts (session_id, ts);
CREATE INDEX IF NOT EXISTS session_transcripts_clinic_idx
  ON public.session_transcripts (clinic_id, ts DESC);

ALTER TABLE public.session_transcripts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow anonymous insert into session_transcripts"
  ON public.session_transcripts;
CREATE POLICY "Allow anonymous insert into session_transcripts"
  ON public.session_transcripts FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Service role full access on session_transcripts"
  ON public.session_transcripts;
CREATE POLICY "Service role full access on session_transcripts"
  ON public.session_transcripts FOR ALL TO service_role USING (true) WITH CHECK (true);
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Clinic owner can read own transcripts" ON public.session_transcripts;
    CREATE POLICY "Clinic owner can read own transcripts"
      ON public.session_transcripts FOR SELECT
      USING (
        clinic_id IS NOT NULL
        AND clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid())
      );
  END IF;
END
$$;

-- ─── clinic_webhooks: outbound webhook subscriptions ──────────────────────
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NULL THEN
    RAISE NOTICE 'clinics missing — skipping clinic_webhooks';
    RETURN;
  END IF;

  CREATE TABLE IF NOT EXISTS public.clinic_webhooks (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id     uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
    url           text NOT NULL,
    secret        text NOT NULL,
    events        text[] NOT NULL DEFAULT ARRAY['booking.created','booking.cancelled','booking.paid','booking.completed'],
    is_active     boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_success_at timestamptz,
    last_failure_at timestamptz,
    failure_count int NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS clinic_webhooks_clinic_idx
    ON public.clinic_webhooks (clinic_id) WHERE is_active = true;

  ALTER TABLE public.clinic_webhooks ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Service role full access on clinic_webhooks" ON public.clinic_webhooks;
  CREATE POLICY "Service role full access on clinic_webhooks"
    ON public.clinic_webhooks FOR ALL TO service_role USING (true) WITH CHECK (true);
  DROP POLICY IF EXISTS "Clinic owner manages own webhooks" ON public.clinic_webhooks;
  CREATE POLICY "Clinic owner manages own webhooks"
    ON public.clinic_webhooks FOR ALL
    USING (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()))
    WITH CHECK (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()));
END
$$;

-- ─── webhook_deliveries: durable delivery log + retry queue ───────────────
DO $$
BEGIN
  IF to_regclass('public.clinic_webhooks') IS NULL THEN
    RAISE NOTICE 'clinic_webhooks missing — skipping webhook_deliveries';
    RETURN;
  END IF;

  CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id    uuid NOT NULL REFERENCES public.clinic_webhooks(id) ON DELETE CASCADE,
    clinic_id     uuid NOT NULL,
    event         text NOT NULL,
    payload       jsonb NOT NULL,
    status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed','dead')),
    attempts      int NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    last_status_code int,
    last_error    text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    delivered_at  timestamptz
  );

  CREATE INDEX IF NOT EXISTS webhook_deliveries_status_due_idx
    ON public.webhook_deliveries (status, next_attempt_at)
    WHERE status = 'pending';

  ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Service role full access on webhook_deliveries"
    ON public.webhook_deliveries;
  CREATE POLICY "Service role full access on webhook_deliveries"
    ON public.webhook_deliveries FOR ALL TO service_role USING (true) WITH CHECK (true);
END
$$;

-- ─── clinic_api_keys: hashed API keys for MCP / public API ────────────────
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NULL THEN
    RAISE NOTICE 'clinics missing — skipping clinic_api_keys';
    RETURN;
  END IF;

  CREATE TABLE IF NOT EXISTS public.clinic_api_keys (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id     uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
    name          text NOT NULL DEFAULT 'default',
    key_hash      text NOT NULL UNIQUE,
    prefix        text NOT NULL,
    scopes        text[] NOT NULL DEFAULT ARRAY['mcp','booking.write','booking.read'],
    expires_at    timestamptz,
    revoked_at    timestamptz,
    last_used_at  timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    created_by    uuid
  );

  CREATE INDEX IF NOT EXISTS clinic_api_keys_clinic_idx
    ON public.clinic_api_keys (clinic_id) WHERE revoked_at IS NULL;

  ALTER TABLE public.clinic_api_keys ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "Service role full access on clinic_api_keys" ON public.clinic_api_keys;
  CREATE POLICY "Service role full access on clinic_api_keys"
    ON public.clinic_api_keys FOR ALL TO service_role USING (true) WITH CHECK (true);
  DROP POLICY IF EXISTS "Clinic owner manages own api keys" ON public.clinic_api_keys;
  CREATE POLICY "Clinic owner manages own api keys"
    ON public.clinic_api_keys FOR ALL
    USING (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()))
    WITH CHECK (clinic_id IN (SELECT id FROM public.clinics WHERE user_id = auth.uid()));
END
$$;

-- ─── rate_limits: sliding window store ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.rate_limits (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope         text NOT NULL,
  identifier    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limits_window_idx
  ON public.rate_limits (scope, identifier, created_at);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role full access on rate_limits" ON public.rate_limits;
CREATE POLICY "Service role full access on rate_limits"
  ON public.rate_limits FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.purge_rate_limits()
RETURNS void
LANGUAGE sql
AS $$
  DELETE FROM public.rate_limits
   WHERE created_at < now() - INTERVAL '24 hours';
$$;

-- ─── pg_trgm fuzzy indexes (conditional on base tables) ──────────────────
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS clinics_clinic_name_trgm_idx
      ON public.clinics USING gin (clinic_name gin_trgm_ops);
    -- specialties might not exist; only index if column present.
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'clinics' AND column_name = 'specialties'
    ) THEN
      CREATE INDEX IF NOT EXISTS clinics_specialties_trgm_idx
        ON public.clinics USING gin (specialties gin_trgm_ops);
    END IF;
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'clinics' AND column_name = 'country'
    ) THEN
      CREATE INDEX IF NOT EXISTS clinics_country_idx
        ON public.clinics (country);
    END IF;
  END IF;

  IF to_regclass('public.doctors') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS doctors_specialty_trgm_idx
      ON public.doctors USING gin (specialty gin_trgm_ops);
  END IF;
END
$$;

-- ─── mv_clinic_kpis: materialized KPI view (only if base tables exist) ───
DO $$
BEGIN
  IF to_regclass('public.clinics') IS NULL OR to_regclass('public.booking_sessions') IS NULL THEN
    RAISE NOTICE 'clinics or booking_sessions missing — skipping mv_clinic_kpis';
    RETURN;
  END IF;

  -- Drop existing view in case the column shape changed.
  IF EXISTS (
    SELECT 1 FROM pg_matviews WHERE schemaname = 'public' AND matviewname = 'mv_clinic_kpis'
  ) THEN
    EXECUTE 'DROP MATERIALIZED VIEW public.mv_clinic_kpis';
  END IF;

  EXECUTE $sql$
    CREATE MATERIALIZED VIEW public.mv_clinic_kpis AS
    SELECT
      c.id                                                                AS clinic_id,
      c.clinic_name,
      count(b.id) FILTER (WHERE b.created_at > now() - INTERVAL '7 days')  AS bookings_7d,
      count(b.id) FILTER (WHERE b.created_at > now() - INTERVAL '30 days') AS bookings_30d,
      count(b.id) FILTER (WHERE b.paid IS TRUE
                           AND b.created_at > now() - INTERVAL '30 days')  AS paid_30d,
      coalesce(sum(b.price_eur) FILTER (WHERE b.paid IS TRUE
                                         AND b.created_at > now() - INTERVAL '30 days'), 0)
                                                                          AS revenue_30d_eur,
      count(b.id) FILTER (WHERE b.source = 'mcp'
                           AND b.created_at > now() - INTERVAL '30 days')  AS mcp_bookings_30d,
      count(b.id) FILTER (WHERE b.source = 'embed'
                           AND b.created_at > now() - INTERVAL '30 days')  AS embed_bookings_30d,
      count(b.id) FILTER (WHERE b.ai_client = 'chatgpt'
                           AND b.created_at > now() - INTERVAL '30 days')  AS chatgpt_bookings_30d,
      count(b.id) FILTER (WHERE b.ai_client = 'claude'
                           AND b.created_at > now() - INTERVAL '30 days')  AS claude_bookings_30d,
      now()                                                                AS refreshed_at
    FROM public.clinics c
    LEFT JOIN public.booking_sessions b ON b.clinic_id = c.id
    GROUP BY c.id, c.clinic_name
  $sql$;

  CREATE UNIQUE INDEX IF NOT EXISTS mv_clinic_kpis_clinic_idx
    ON public.mv_clinic_kpis (clinic_id);
END
$$;

CREATE OR REPLACE FUNCTION public.refresh_clinic_kpis()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_matviews WHERE schemaname = 'public' AND matviewname = 'mv_clinic_kpis'
  ) THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_clinic_kpis;
  END IF;
END;
$$;

-- ─── pg_cron jobs (only if extension is installed) ───────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron not installed — skipping cron schedules';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'refresh-clinic-kpis') THEN
    PERFORM cron.unschedule('refresh-clinic-kpis');
  END IF;
  PERFORM cron.schedule(
    'refresh-clinic-kpis',
    '*/5 * * * *',
    $cron$ SELECT public.refresh_clinic_kpis(); $cron$
  );

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-rate-limits') THEN
    PERFORM cron.unschedule('purge-rate-limits');
  END IF;
  PERFORM cron.schedule(
    'purge-rate-limits',
    '7 * * * *',
    $cron$ SELECT public.purge_rate_limits(); $cron$
  );
END
$$;
