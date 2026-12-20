-- =====================================================================
-- rls_test.sql
-- ---------------------------------------------------------------------
-- Pruebas de Row Level Security (RLS) para Oportunimed.
-- Se ejecutan con supabase/tests/run_rls_tests.sh sobre un PostgreSQL
-- local y desechable (NUNCA contra producción).
--
-- Cómo funciona:
--   * Cada prueba vive en su propia transacción (BEGIN ... ROLLBACK), así
--     una prueba que "rompe" datos no contamina a las siguientes.
--   * Para simular a un visitante/usuario usamos set_config('role', ...)
--     y set_config('request.jwt.claims', ...), que es exactamente lo que
--     hace PostgREST (la API de Supabase) con cada petición.
--   * Cada prueba imprime "PASS: ..." o "FAIL: ..." con RAISE NOTICE; el
--     script runner cuenta esas líneas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilidades de prueba (esquema propio "tst")
-- ---------------------------------------------------------------------
CREATE SCHEMA tst;
GRANT USAGE ON SCHEMA tst TO anon, authenticated, service_role;

-- Reporta el resultado de una prueba
CREATE FUNCTION tst.check(test_name TEXT, ok BOOLEAN) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
  IF ok THEN
    RAISE NOTICE 'PASS: %', test_name;
  ELSE
    RAISE NOTICE 'FAIL: %', test_name;
  END IF;
END $$;

-- Cambia a "visitante anónimo" (lo que hace la clave anon pública)
CREATE FUNCTION tst.as_anon() RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('role', 'anon', true);
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
END $$;

-- Cambia a "usuario autenticado" con el id indicado
CREATE FUNCTION tst.as_user(uid UUID) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated')::text, true);
END $$;

-- Cambia a service_role (clave secreta del servidor; salta RLS)
CREATE FUNCTION tst.as_service() RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('role', 'service_role', true);
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
END $$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tst TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Datos de prueba (se insertan como superusuario, fuera de RLS)
-- ---------------------------------------------------------------------
-- Usuarios: A y B son estudiantes, M es administrador
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@test.local');

-- El trigger handle_new_user creó sus perfiles; promovemos al admin
-- (como superusuario, igual que se haría desde el SQL Editor de Supabase)
UPDATE public.profiles SET role = 'admin'
WHERE id = '00000000-0000-0000-0000-0000000000ad';

INSERT INTO public.opportunities (id, title, institution, location, type, deadline)
VALUES ('11111111-1111-1111-1111-111111111111', 'Beca de prueba original',
        'Instituto X', 'México', 'scholarship', NOW() + INTERVAL '30 days');

-- Datos privados del usuario B
INSERT INTO public.saved_opportunities (user_id, opportunity_id)
VALUES ('00000000-0000-0000-0000-00000000000b', '11111111-1111-1111-1111-111111111111');
INSERT INTO public.checklists (user_id, opportunity_id, items)
VALUES ('00000000-0000-0000-0000-00000000000b', '11111111-1111-1111-1111-111111111111', '[]');
INSERT INTO public.notifications (user_id, title)
VALUES ('00000000-0000-0000-0000-00000000000b', 'Notificación privada de B');
INSERT INTO public.notification_preferences (user_id, email)
VALUES ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
INSERT INTO public.applications (user_id, opportunity_id)
VALUES ('00000000-0000-0000-0000-00000000000b', '11111111-1111-1111-1111-111111111111');
INSERT INTO public.link_reports (opportunity_id, note)
VALUES ('11111111-1111-1111-1111-111111111111', 'reporte existente');

-- =====================================================================
-- 1) LECTURA PÚBLICA (no debe romperse)
-- =====================================================================
BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_anon();
  SELECT count(*) INTO n FROM public.opportunities;
  PERFORM tst.check('anon puede LEER opportunities', n >= 1);
  SELECT count(*) INTO n FROM public.site_content;
  PERFORM tst.check('anon puede LEER site_content', n >= 1);
  SELECT count(*) INTO n FROM public.page_sections;
  PERFORM tst.check('anon puede LEER page_sections', n >= 1);
  SELECT count(*) INTO n FROM public.categories;
  PERFORM tst.check('anon puede LEER categories', n >= 1);
END $$;
ROLLBACK;

-- =====================================================================
-- 2) ANÓNIMO NO PUEDE ESCRIBIR CONTENIDO (hallazgo crítico #1)
-- =====================================================================
BEGIN;
DO $$ BEGIN
  PERFORM tst.as_anon();
  BEGIN
    INSERT INTO public.opportunities (title, institution, location, type, deadline)
    VALUES ('Spam', 'X', 'Y', 'scholarship', NOW());
    PERFORM tst.check('anon NO puede INSERTAR opportunities', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('anon NO puede INSERTAR opportunities', true);
  END;
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; t TEXT; BEGIN
  PERFORM tst.as_anon();
  UPDATE public.opportunities SET title = 'HACKEADO'
  WHERE id = '11111111-1111-1111-1111-111111111111';
  GET DIAGNOSTICS n = ROW_COUNT;
  RESET ROLE;
  SELECT title INTO t FROM public.opportunities WHERE id = '11111111-1111-1111-1111-111111111111';
  PERFORM tst.check('anon NO puede ACTUALIZAR opportunities', n = 0 AND t = 'Beca de prueba original');
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_anon();
  DELETE FROM public.opportunities;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('anon NO puede BORRAR opportunities', n = 0);
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_anon();
  BEGIN
    INSERT INTO public.site_content (key, value) VALUES ('x_spam', 'spam');
    PERFORM tst.check('anon NO puede INSERTAR site_content', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('anon NO puede INSERTAR site_content', true);
  END;
  UPDATE public.site_content SET value = 'HACKEADO';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('anon NO puede ACTUALIZAR site_content', n = 0);
  DELETE FROM public.site_content;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('anon NO puede BORRAR site_content', n = 0);
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_anon();
  BEGIN
    INSERT INTO public.page_sections (page, section_key, content) VALUES ('home', 'spam', '{}');
    PERFORM tst.check('anon NO puede INSERTAR page_sections', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('anon NO puede INSERTAR page_sections', true);
  END;
  UPDATE public.page_sections SET visible = false;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('anon NO puede ACTUALIZAR page_sections', n = 0);
  DELETE FROM public.page_sections;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('anon NO puede BORRAR page_sections', n = 0);
END $$;
ROLLBACK;

-- =====================================================================
-- 3) USUARIO NORMAL TAMPOCO PUEDE ESCRIBIR CONTENIDO
-- =====================================================================
BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  BEGIN
    INSERT INTO public.opportunities (title, institution, location, type, deadline, created_by)
    VALUES ('Falsa', 'X', 'Y', 'scholarship', NOW(), '00000000-0000-0000-0000-00000000000a');
    PERFORM tst.check('usuario normal NO puede INSERTAR opportunities', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('usuario normal NO puede INSERTAR opportunities', true);
  END;
  UPDATE public.opportunities SET title = 'HACKEADO';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('usuario normal NO puede ACTUALIZAR opportunities', n = 0);
  DELETE FROM public.opportunities;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('usuario normal NO puede BORRAR opportunities', n = 0);
  UPDATE public.site_content SET value = 'HACKEADO';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('usuario normal NO puede ACTUALIZAR site_content', n = 0);
  UPDATE public.page_sections SET visible = false;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('usuario normal NO puede ACTUALIZAR page_sections', n = 0);
END $$;
ROLLBACK;

-- =====================================================================
-- 4) ESCALADA DE PRIVILEGIOS EN PROFILES (hallazgo crítico #2)
-- =====================================================================
BEGIN;
DO $$ DECLARE r TEXT; BEGIN
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  BEGIN
    UPDATE public.profiles SET role = 'admin'
    WHERE id = '00000000-0000-0000-0000-00000000000a';
  EXCEPTION WHEN OTHERS THEN
    NULL; -- un error también es un resultado válido (bloqueado)
  END;
  RESET ROLE;
  SELECT role::text INTO r FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000000a';
  PERFORM tst.check('usuario NO puede auto-asignarse role=admin (UPDATE)', r = 'student');
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE r TEXT; BEGIN
  -- Simulamos un usuario C cuyo perfil no existe aún e intenta crearlo como admin
  INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-00000000000c', 'c@test.local');
  DELETE FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000000c';
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000c');
  BEGIN
    INSERT INTO public.profiles (id, role) VALUES ('00000000-0000-0000-0000-00000000000c', 'admin');
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RESET ROLE;
  SELECT role::text INTO r FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000000c';
  PERFORM tst.check('usuario NO puede crear su perfil con role=admin (INSERT)', r IS DISTINCT FROM 'admin');
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; nm TEXT; BEGIN
  -- Regresión: el usuario SÍ puede editar sus propios datos normales
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  UPDATE public.profiles SET full_name = 'Nombre Nuevo', interests = ARRAY['neuro']
  WHERE id = '00000000-0000-0000-0000-00000000000a';
  GET DIAGNOSTICS n = ROW_COUNT;
  RESET ROLE;
  SELECT full_name INTO nm FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000000a';
  PERFORM tst.check('usuario SÍ puede editar su propio perfil (regresión)', n = 1 AND nm = 'Nombre Nuevo');
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  UPDATE public.profiles SET full_name = 'Pwned'
  WHERE id = '00000000-0000-0000-0000-00000000000b';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('usuario NO puede editar el perfil de otro', n = 0);
END $$;
ROLLBACK;

-- =====================================================================
-- 5) AISLAMIENTO DE DATOS ENTRE USUARIOS (A intenta ver/alterar lo de B)
-- =====================================================================
BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');

  SELECT count(*) INTO n FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000000b';
  PERFORM tst.check('A NO puede LEER el perfil de B', n = 0);
  SELECT count(*) INTO n FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000000000a';
  PERFORM tst.check('A SÍ puede LEER su propio perfil (regresión)', n = 1);

  SELECT count(*) INTO n FROM public.saved_opportunities;
  PERFORM tst.check('A NO puede LEER favoritos de B', n = 0);
  SELECT count(*) INTO n FROM public.checklists;
  PERFORM tst.check('A NO puede LEER checklists de B', n = 0);
  SELECT count(*) INTO n FROM public.notifications;
  PERFORM tst.check('A NO puede LEER notificaciones de B', n = 0);
  SELECT count(*) INTO n FROM public.notification_preferences;
  PERFORM tst.check('A NO puede LEER preferencias (correo) de B', n = 0);
  SELECT count(*) INTO n FROM public.applications;
  PERFORM tst.check('A NO puede LEER postulaciones de B', n = 0);
  SELECT count(*) INTO n FROM public.link_reports;
  PERFORM tst.check('A NO puede LEER reportes de links', n = 0);

  UPDATE public.checklists SET items = '[{"hack":true}]';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('A NO puede MODIFICAR checklists de B', n = 0);
  DELETE FROM public.saved_opportunities;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('A NO puede BORRAR favoritos de B', n = 0);
  UPDATE public.applications SET status = 'withdrawn';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('A NO puede MODIFICAR postulaciones de B', n = 0);
  UPDATE public.notifications SET read = true;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('A NO puede MODIFICAR notificaciones de B', n = 0);
  UPDATE public.notification_preferences SET email = 'atacante@evil.test';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('A NO puede cambiar el correo de alertas de B', n = 0);
END $$;
ROLLBACK;

BEGIN;
DO $$ BEGIN
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  BEGIN
    INSERT INTO public.checklists (user_id, opportunity_id, items)
    VALUES ('00000000-0000-0000-0000-00000000000b', '11111111-1111-1111-1111-111111111111', '[]');
    PERFORM tst.check('A NO puede crear checklists a nombre de B', false);
  EXCEPTION WHEN insufficient_privilege OR unique_violation THEN
    PERFORM tst.check('A NO puede crear checklists a nombre de B', true);
  END;
END $$;
ROLLBACK;

BEGIN;
DO $$ BEGIN
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  BEGIN
    INSERT INTO public.saved_opportunities (user_id, opportunity_id)
    VALUES ('00000000-0000-0000-0000-00000000000b', '11111111-1111-1111-1111-111111111111');
    PERFORM tst.check('A NO puede guardar favoritos a nombre de B', false);
  EXCEPTION WHEN insufficient_privilege OR unique_violation THEN
    PERFORM tst.check('A NO puede guardar favoritos a nombre de B', true);
  END;
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; BEGIN
  -- Regresión: A sí puede guardar sus propios favoritos y checklists
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  INSERT INTO public.saved_opportunities (user_id, opportunity_id)
  VALUES ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111');
  INSERT INTO public.checklists (user_id, opportunity_id, items)
  VALUES ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', '[]');
  SELECT count(*) INTO n FROM public.saved_opportunities;
  PERFORM tst.check('A SÍ puede guardar sus favoritos/checklists (regresión)', n = 1);
END $$;
ROLLBACK;

-- =====================================================================
-- 6) REPORTES DE LINKS
-- =====================================================================
BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_anon();
  INSERT INTO public.link_reports (opportunity_id, note)
  VALUES ('11111111-1111-1111-1111-111111111111', 'link roto');
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('anon SÍ puede reportar un link (regresión)', n = 1);
  SELECT count(*) INTO n FROM public.link_reports;
  PERFORM tst.check('anon NO puede LEER reportes de links', n = 0);
END $$;
ROLLBACK;

BEGIN;
DO $$ BEGIN
  PERFORM tst.as_anon();
  BEGIN
    INSERT INTO public.link_reports (opportunity_id, user_id, note)
    VALUES ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-00000000000b', 'suplantando a B');
    PERFORM tst.check('anon NO puede reportar suplantando a otro usuario', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('anon NO puede reportar suplantando a otro usuario', true);
  END;
END $$;
ROLLBACK;

-- =====================================================================
-- 7) ADMIN Y SERVICE_ROLE SÍ PUEDEN ADMINISTRAR (regresión)
-- =====================================================================
BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_user('00000000-0000-0000-0000-0000000000ad');
  INSERT INTO public.opportunities (title, institution, location, type, deadline)
  VALUES ('Nueva beca admin', 'X', 'Y', 'scholarship', NOW() + INTERVAL '10 days');
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('admin SÍ puede INSERTAR opportunities', n = 1);
  UPDATE public.opportunities SET title = 'Editada por admin'
  WHERE id = '11111111-1111-1111-1111-111111111111';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('admin SÍ puede ACTUALIZAR opportunities', n = 1);
  UPDATE public.site_content SET value = 'Nuevo titular' WHERE key = 'hero_headline';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('admin SÍ puede ACTUALIZAR site_content', n = 1);
  UPDATE public.page_sections SET visible = true WHERE page = 'home';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('admin SÍ puede ACTUALIZAR page_sections', n >= 1);
  SELECT count(*) INTO n FROM public.link_reports;
  PERFORM tst.check('admin SÍ puede LEER reportes de links', n >= 1);
  DELETE FROM public.opportunities WHERE title = 'Nueva beca admin';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('admin SÍ puede BORRAR opportunities', n = 1);
END $$;
ROLLBACK;

BEGIN;
DO $$ DECLARE n INT; BEGIN
  PERFORM tst.as_service();
  UPDATE public.opportunities SET title = 'Editada por service_role'
  WHERE id = '11111111-1111-1111-1111-111111111111';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('service_role SÍ puede ACTUALIZAR opportunities (panel admin)', n = 1);
  UPDATE public.saved_opportunities SET reminder_sent_at = NOW();
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM tst.check('service_role SÍ puede marcar recordatorios (cron)', n = 1);
END $$;
ROLLBACK;

-- =====================================================================
-- 8) FUNCIÓN is_admin()
-- =====================================================================
BEGIN;
DO $$ DECLARE ok BOOLEAN; BEGIN
  -- Si la función no existe (estado viejo), cuenta como fallo
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    PERFORM tst.check('is_admin() existe', false);
    RETURN;
  END IF;
  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  EXECUTE 'SELECT public.is_admin()' INTO ok;
  PERFORM tst.check('is_admin() = false para estudiante', ok = false);
  PERFORM tst.as_user('00000000-0000-0000-0000-0000000000ad');
  EXECUTE 'SELECT public.is_admin()' INTO ok;
  PERFORM tst.check('is_admin() = true para admin', ok = true);
  PERFORM tst.as_anon();
  EXECUTE 'SELECT public.is_admin()' INTO ok;
  PERFORM tst.check('is_admin() = false para anon', ok = false);
END $$;
ROLLBACK;

-- =====================================================================
-- 9) ALERTAS POR CORREO (migración 020): nadie salvo service_role
-- =====================================================================
BEGIN;
DO $$ DECLARE n INT; BEGIN
  IF to_regclass('public.alert_subscriptions') IS NULL THEN
    PERFORM tst.check('alert_subscriptions existe', false);
    RETURN;
  END IF;
  -- Suscripción existente (insertada como superusuario)
  INSERT INTO public.alert_subscriptions (email, unsubscribe_token_hash)
  VALUES ('b@test.local', repeat('a', 64));

  PERFORM tst.as_anon();
  BEGIN
    SELECT count(*) INTO n FROM public.alert_subscriptions;
    PERFORM tst.check('anon NO puede LEER alert_subscriptions', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('anon NO puede LEER alert_subscriptions', true);
  END;
  BEGIN
    INSERT INTO public.alert_subscriptions (email, unsubscribe_token_hash) VALUES ('x@test.local', repeat('b', 64));
    PERFORM tst.check('anon NO puede INSERTAR alert_subscriptions', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('anon NO puede INSERTAR alert_subscriptions', true);
  END;

  PERFORM tst.as_user('00000000-0000-0000-0000-00000000000a');
  BEGIN
    SELECT count(*) INTO n FROM public.alert_subscriptions;
    PERFORM tst.check('usuario NO puede LEER correos de alert_subscriptions', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM tst.check('usuario NO puede LEER correos de alert_subscriptions', true);
  END;

  PERFORM tst.as_service();
  SELECT count(*) INTO n FROM public.alert_subscriptions;
  PERFORM tst.check('service_role SÍ puede LEER alert_subscriptions', n = 1);
END $$;
ROLLBACK;

BEGIN;
DO $$ BEGIN
  IF to_regclass('public.alert_subscriptions') IS NULL THEN RETURN; END IF;
  BEGIN
    -- Correo en mayúsculas o hash mal formado se rechazan por CHECK
    INSERT INTO public.alert_subscriptions (email, unsubscribe_token_hash) VALUES ('MAYUS@test.local', repeat('c', 64));
    PERFORM tst.check('alert_subscriptions rechaza correos sin normalizar', false);
  EXCEPTION WHEN check_violation THEN
    PERFORM tst.check('alert_subscriptions rechaza correos sin normalizar', true);
  END;
END $$;
ROLLBACK;
