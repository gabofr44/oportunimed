-- =====================================================================
-- 019_security_hardening.sql
-- ---------------------------------------------------------------------
-- Endurecimiento de seguridad (auditoría diciembre 2026).
--
-- PROBLEMAS QUE CORRIGE
--   1) [CRÍTICO] La migración 004 dejó políticas "FOR ALL USING (true)
--      WITH CHECK (true)" en opportunities, site_content y page_sections.
--      Como la clave "anon" de Supabase es PÚBLICA (va en el navegador),
--      CUALQUIER persona podía insertar, editar o BORRAR todas las
--      convocatorias y todo el contenido del sitio llamando directamente
--      a la API REST de Supabase, sin pasar por la app.
--   2) [CRÍTICO] La política "Users can update own profile" no limitaba
--      columnas: un usuario podía ejecutar
--         update profiles set role = 'admin' where id = <su id>
--      y volverse administrador.
--   3) [ALTO] Los perfiles (nombre, universidad, bio, país, intereses...)
--      eran legibles por cualquiera (USING (true)). La app solo lee el
--      perfil propio, así que se restringe a "solo el tuyo".
--   4) [MEDIO] link_reports aceptaba cualquier user_id (suplantación) y
--      notas de tamaño ilimitado.
--
-- CÓMO SE APLICA
--   * Revisa este archivo y ejecútalo UNA vez en Supabase → SQL Editor.
--   * Es idempotente: se puede volver a ejecutar sin efectos secundarios.
--   * NO borra ni modifica datos de usuarios: solo cambia políticas,
--     añade una función, un trigger y una restricción (NOT VALID, que no
--     revisa filas antiguas).
--
-- MODELO DE PERMISOS RESULTANTE
--   * Lectura pública: opportunities, site_content, page_sections,
--     categories (igual que antes; el sitio sigue funcionando sin login).
--   * Escritura de contenido: SOLO administradores (profiles.role='admin')
--     o el servidor con la clave service_role (que salta RLS). El panel
--     /admin usa service_role desde el servidor DESPUÉS de verificar que
--     la sesión es de administrador.
--   * Datos personales (profiles, applications, checklists, notifications,
--     notification_preferences, saved_opportunities): cada usuario solo ve
--     y modifica SUS filas.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Función is_admin()
-- ---------------------------------------------------------------------
-- SECURITY DEFINER: se ejecuta con los permisos del dueño (postgres), así
-- puede leer profiles aunque RLS restrinja la tabla, y evita recursión
-- infinita cuando la propia política de profiles la usa.
-- search_path fijo: evita que alguien "secuestre" la función creando
-- objetos con el mismo nombre en otro esquema (ataque clásico contra
-- funciones SECURITY DEFINER).
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
  );
$$;

-- Solo devuelve true/false sobre el propio usuario: es seguro exponerla.
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.is_admin() IS
  'true si el usuario autenticado (auth.uid()) tiene profiles.role = admin';

-- ---------------------------------------------------------------------
-- 2. Borrar TODAS las políticas existentes de las tablas afectadas
-- ---------------------------------------------------------------------
-- En producción pudieron quedar políticas con nombres distintos (por
-- ejemplo de supabase/archivo_historico/full_setup.sql). En vez de adivinar
-- nombres, las borramos todas y las recreamos abajo con un estado conocido.
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'opportunities', 'site_content', 'page_sections', 'categories',
        'profiles', 'applications', 'checklists', 'notifications',
        'notification_preferences', 'saved_opportunities', 'link_reports'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I',
                   pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- Asegurar que RLS está activo en todas (si ya lo estaba, no pasa nada)
ALTER TABLE public.opportunities            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_content             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_sections            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklists               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_opportunities      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.link_reports             ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 3. Contenido público: lectura para todos, escritura solo admin
-- ---------------------------------------------------------------------
-- opportunities
CREATE POLICY opportunities_select_public ON public.opportunities
  FOR SELECT USING (true);
CREATE POLICY opportunities_insert_admin ON public.opportunities
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY opportunities_update_admin ON public.opportunities
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY opportunities_delete_admin ON public.opportunities
  FOR DELETE TO authenticated USING (public.is_admin());

-- site_content
CREATE POLICY site_content_select_public ON public.site_content
  FOR SELECT USING (true);
CREATE POLICY site_content_insert_admin ON public.site_content
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY site_content_update_admin ON public.site_content
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY site_content_delete_admin ON public.site_content
  FOR DELETE TO authenticated USING (public.is_admin());

-- page_sections
CREATE POLICY page_sections_select_public ON public.page_sections
  FOR SELECT USING (true);
CREATE POLICY page_sections_insert_admin ON public.page_sections
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY page_sections_update_admin ON public.page_sections
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY page_sections_delete_admin ON public.page_sections
  FOR DELETE TO authenticated USING (public.is_admin());

-- categories (solo lectura pública; se editan desde el SQL Editor)
CREATE POLICY categories_select_public ON public.categories
  FOR SELECT USING (true);

-- ---------------------------------------------------------------------
-- 4. profiles: cada quien solo ve y edita el suyo
-- ---------------------------------------------------------------------
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Trigger anti-escalada: nadie que venga de la API pública (roles anon o
-- authenticated) puede asignarse ni cambiar el campo "role". Solo el
-- servidor (service_role) o el SQL Editor (postgres) pueden hacerlo.
-- Es SECURITY INVOKER a propósito: current_user refleja quién llama.
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      -- Un perfil nuevo creado desde la API siempre es "student"
      IF NEW.role IS DISTINCT FROM 'student'::user_role THEN
        RAISE EXCEPTION 'No autorizado: no puedes asignar el rol %', NEW.role
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'No autorizado: no puedes cambiar tu rol'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'No autorizado: no puedes cambiar el id del perfil'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_prevent_profile_role_escalation ON public.profiles;
CREATE TRIGGER trigger_prevent_profile_role_escalation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- ---------------------------------------------------------------------
-- 5. Datos personales: aislamiento estricto por usuario
-- ---------------------------------------------------------------------
-- applications
CREATE POLICY applications_select_own ON public.applications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY applications_insert_own ON public.applications
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY applications_update_own ON public.applications
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- checklists
CREATE POLICY checklists_all_own ON public.checklists
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- notification_preferences
CREATE POLICY notification_preferences_all_own ON public.notification_preferences
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- notifications (las crea el servidor con service_role; el usuario solo
-- las lee y las marca como leídas)
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- saved_opportunities (favoritos)
CREATE POLICY saved_opportunities_select_own ON public.saved_opportunities
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY saved_opportunities_insert_own ON public.saved_opportunities
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY saved_opportunities_delete_own ON public.saved_opportunities
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- 6. link_reports: cualquiera reporta, solo admin lee/resuelve
-- ---------------------------------------------------------------------
-- Al reportar: user_id debe ser NULL (anónimo) o el propio usuario
-- (no se puede suplantar a nadie) y el reporte nace sin resolver.
CREATE POLICY link_reports_insert_anyone ON public.link_reports
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    (user_id IS NULL OR user_id = auth.uid())
    AND COALESCE(resolved, false) = false
  );
CREATE POLICY link_reports_select_admin ON public.link_reports
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY link_reports_update_admin ON public.link_reports
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Límite de tamaño de la nota (NOT VALID = no revisa filas antiguas)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'link_reports_note_length'
  ) THEN
    ALTER TABLE public.link_reports
      ADD CONSTRAINT link_reports_note_length
      CHECK (note IS NULL OR char_length(note) <= 1000) NOT VALID;
  END IF;
END $$;

COMMIT;
