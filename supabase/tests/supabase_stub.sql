-- =====================================================================
-- supabase_stub.sql
-- ---------------------------------------------------------------------
-- Emulación MÍNIMA de lo que Supabase trae "de fábrica" para poder
-- aplicar las migraciones de supabase/migrations en un PostgreSQL local
-- y desechable, y así probar las políticas RLS sin tocar producción.
--
-- ⚠️ SOLO PARA PRUEBAS LOCALES. Nunca ejecutar en el proyecto real de
-- Supabase (allí estos roles/esquemas ya existen y son gestionados por
-- Supabase).
--
-- Qué emula:
--   * Roles de PostgREST: anon, authenticated, service_role
--     (service_role tiene BYPASSRLS, igual que en Supabase).
--   * Esquema "auth" con la tabla auth.users (columnas mínimas).
--   * Funciones auth.uid() y auth.role(), que en Supabase leen los
--     "claims" del JWT desde la variable de sesión request.jwt.claims.
--   * Privilegios por defecto: Supabase concede ALL sobre las tablas
--     del esquema public a anon/authenticated/service_role; la seguridad
--     real recae 100% en RLS. Por eso replicamos esos GRANT aquí: si no
--     lo hiciéramos, las pruebas pasarían "por accidente" por falta de
--     privilegios y no por las políticas.
-- =====================================================================

-- Roles de la API (NOLOGIN: solo se usan con SET ROLE en las pruebas)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    -- En Supabase la clave service_role se salta RLS (BYPASSRLS)
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END $$;

-- Esquema auth con la tabla de usuarios (solo columnas que usan las migraciones)
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id UUID PRIMARY KEY,
  email TEXT,
  raw_user_meta_data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- auth.uid(): id del usuario del JWT (claim "sub"), o NULL si es anónimo.
-- Copia del comportamiento de Supabase (lee request.jwt.claims).
CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(
    COALESCE(
      current_setting('request.jwt.claim.sub', true),
      (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;

-- auth.role(): rol del JWT ("anon", "authenticated" o "service_role")
CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(
    COALESCE(
      current_setting('request.jwt.claim.role', true),
      (current_setting('request.jwt.claims', true)::jsonb ->> 'role')
    ),
    ''
  )::text
$$;

GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;

-- Privilegios estilo Supabase sobre el esquema public
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
