-- =====================================================================
-- 020_alert_subscriptions.sql
-- ---------------------------------------------------------------------
-- Suscripciones a las alertas por correo del rediseño de Oportunimed.
--
-- Seguridad:
--   * RLS activado y SIN políticas: ni "anon" ni "authenticated" pueden
--     leer, insertar, editar o borrar filas por la API pública. Solo el
--     servidor (clave service_role, que salta RLS) toca esta tabla, desde
--     la Server Action de /alertas y el cron semanal.
--   * Los tokens de confirmación y de baja NO se guardan: solo su hash
--     SHA-256. Si alguien leyera la tabla, no podría usarlos.
--   * El enlace de confirmación caduca (confirm_expires_at, 24 h).
--   * Correo único (en minúsculas) para no duplicar envíos.
--
-- Cómo aplicarla: revisarla y ejecutarla una vez en Supabase → SQL Editor
-- (después de 019). Es idempotente.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.alert_subscriptions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  areas                TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(areas) <= 20),
  regions              TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(regions) <= 20),
  status               TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active')),
  confirm_token_hash   TEXT CHECK (confirm_token_hash IS NULL OR confirm_token_hash ~ '^[0-9a-f]{64}$'),
  confirm_expires_at   TIMESTAMPTZ,
  unsubscribe_token_hash TEXT NOT NULL CHECK (unsubscribe_token_hash ~ '^[0-9a-f]{64}$'),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at         TIMESTAMPTZ,
  last_sent_at         TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS alert_subscriptions_email_key ON public.alert_subscriptions (email);
CREATE UNIQUE INDEX IF NOT EXISTS alert_subscriptions_confirm_key ON public.alert_subscriptions (confirm_token_hash) WHERE confirm_token_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS alert_subscriptions_unsub_key ON public.alert_subscriptions (unsubscribe_token_hash);

ALTER TABLE public.alert_subscriptions ENABLE ROW LEVEL SECURITY;

-- Sin políticas a propósito. Además quitamos privilegios directos por si
-- el proyecto tiene GRANTs amplios por defecto en el esquema public.
REVOKE ALL ON public.alert_subscriptions FROM anon, authenticated;

COMMENT ON TABLE public.alert_subscriptions IS
  'Alertas por correo (doble opt-in). Solo accesible con service_role.';

COMMIT;
