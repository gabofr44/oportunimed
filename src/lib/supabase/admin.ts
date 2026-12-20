// =====================================================================
// src/lib/supabase/admin.ts
// ---------------------------------------------------------------------
// Cliente de Supabase con la clave SERVICE_ROLE: se SALTA todas las
// políticas RLS. Es la "llave maestra" de la base de datos.
//
// Reglas de uso (obligatorias):
//   1. Solo en el servidor (Server Actions, Route Handlers, cron).
//   2. Solo DESPUÉS de comprobar permisos: requireAdmin() en el panel de
//      administración, o isAuthorizedCronRequest() en el cron.
//   3. La variable SUPABASE_SERVICE_ROLE_KEY NUNCA debe llevar el prefijo
//      NEXT_PUBLIC_ (eso la incrustaría en el JavaScript del navegador).
// =====================================================================
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Barrera extra: si por error se importa este archivo en un componente
// de cliente, falla de inmediato en vez de intentar usar la clave.
// (No usamos el paquete "server-only" porque no está instalado; además
// Next.js nunca incluye en el navegador variables sin NEXT_PUBLIC_.)
if (typeof window !== "undefined") {
  throw new Error("supabase/admin.ts solo puede usarse en el servidor");
}

/** ¿Está configurada la clave service_role? */
export function hasServiceRoleKey(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor");
  }
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
