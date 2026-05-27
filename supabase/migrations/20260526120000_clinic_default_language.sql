-- ════════════════════════════════════════════════════════════════════════════
-- Clinic conversation language settings.
--   * default_language     — ISO-639-1 code the AI greets in on turn 1 (pinned,
--                            so the first message is never a random language).
--   * language_auto_match  — after the patient speaks, mirror their language.
--                            true  = pin greeting, then follow the patient.
--                            false = stay strictly in default_language.
-- Idempotent + non-destructive. Existing clinics default to English / auto-match.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS default_language    text    NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS language_auto_match boolean NOT NULL DEFAULT true;

-- MediCore Health demo clinic → English greeting, auto-match patient afterwards.
UPDATE public.clinics
   SET default_language = 'en',
       language_auto_match = true
 WHERE id = '11111111-1111-4111-8111-111111111111';
