-- ════════════════════════════════════════════════════════════════════════════
-- Webhook drain cron — bulletproof
-- Runs the dispatch-webhook edge function in "drain" mode every minute.
-- Safe to skip: if pg_cron, pg_net or vault secrets are unavailable, the
-- migration emits a NOTICE and exits cleanly.
-- ════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  project_url text := NULL;
  service_key text := NULL;
  vault_available boolean := false;
BEGIN
  -- Require pg_cron + pg_net.
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron not installed — skipping webhook drain cron';
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE NOTICE 'pg_net not installed — skipping webhook drain cron';
    RETURN;
  END IF;

  -- Vault is optional. If absent, skip.
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
     WHERE table_schema = 'vault' AND table_name = 'decrypted_secrets'
  ) THEN
    vault_available := true;
  END IF;

  IF NOT vault_available THEN
    RAISE NOTICE 'vault.decrypted_secrets not available — skipping webhook drain cron';
    RAISE NOTICE 'To enable later: add Vault secrets project_url + service_role_key, then re-run this migration.';
    RETURN;
  END IF;

  BEGIN
    EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1'
      INTO project_url USING 'project_url';
    EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1'
      INTO service_key USING 'service_role_key';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not read vault secrets (%). Skipping webhook drain cron.', SQLERRM;
    RETURN;
  END;

  IF project_url IS NULL OR service_key IS NULL THEN
    RAISE NOTICE 'Vault secrets project_url / service_role_key not set — skipping webhook drain cron';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'drain-webhook-deliveries') THEN
    PERFORM cron.unschedule('drain-webhook-deliveries');
  END IF;

  PERFORM cron.schedule(
    'drain-webhook-deliveries',
    '* * * * *',
    format(
      $cron$ SELECT net.http_post(
        url := %L,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || %L
        ),
        body := '{"mode":"drain"}'::jsonb
      ) $cron$,
      project_url || '/functions/v1/dispatch-webhook',
      service_key
    )
  );

  RAISE NOTICE 'Scheduled drain-webhook-deliveries cron job';
END
$$;
