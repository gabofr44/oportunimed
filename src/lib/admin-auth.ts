// =====================================================================
// src/lib/admin-auth.ts
// ---------------------------------------------------------------------
// Autenticación y autorización del PANEL DE ADMINISTRACIÓN (solo servidor).
//
// PROBLEMAS QUE HABÍA (auditoría dic-2026):
//   * La contraseña del panel estaba escrita en el código (y el repo es
//     PÚBLICO en GitHub), además de aceptar NEXT_PUBLIC_ADMIN_PASSWORD,
//     que Next.js incrusta en el JavaScript que descarga el navegador.
//   * La cookie de sesión admin valía literalmente "true": cualquiera
//     podía crearla en su navegador y quedar como administrador.
//   * El archivo tenía "use server", lo que convertía TODAS sus funciones
//     (incluida requireAdmin) en endpoints públicos invocables.
//
// AHORA:
//   * Este archivo es una librería de servidor (SIN "use server"). Las
//     únicas acciones públicas están en src/actions/admin-session.ts.
//   * Dos formas de ser admin:
//       a) Usuario de Supabase con profiles.role = 'admin' (recomendada).
//       b) Contraseña del panel, OPCIONAL: solo funciona si en el servidor
//          existen ADMIN_PASSWORD y ADMIN_SESSION_SECRET (≥ 32 caracteres).
//          Si no existen, el acceso por contraseña queda DESACTIVADO.
//   * Comparación de contraseña en tiempo constante + límite de intentos.
//   * Cookie firmada con HMAC, con expiración, httpOnly, secure y
//     sameSite=strict.
// =====================================================================
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { adminLoginLimiter, getClientIp } from "@/lib/rate-limit";
import {
  createAdminToken,
  verifyAdminToken,
  timingSafeEqualStr,
  MIN_SECRET_LENGTH,
} from "@/lib/security/helpers";

if (typeof window !== "undefined") {
  throw new Error("admin-auth.ts solo puede usarse en el servidor");
}

/** Nombre de la cookie de sesión del panel (distinto al viejo "oportunimed_admin") */
const ADMIN_COOKIE = "oportunimed_admin_session";
/** Duración de la sesión admin: 8 horas */
const SESSION_TTL_SECONDS = 60 * 60 * 8;

/** Secreto de firma (solo servidor). null si no está bien configurado. */
function getSessionSecret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= MIN_SECRET_LENGTH ? s : null;
}

/** ¿Está habilitado el acceso por contraseña? */
export function isPasswordLoginEnabled(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && getSessionSecret());
}

/**
 * Verifica la contraseña del panel y, si es correcta, crea la cookie
 * firmada. Devuelve un mensaje genérico en caso de error (no se revela si
 * el fallo fue por contraseña, por límite o por configuración... salvo el
 * límite, que conviene comunicar al usuario legítimo).
 */
export async function loginWithAdminPassword(
  password: string
): Promise<{ ok: boolean; error?: string }> {
  // 1) Límite de intentos por IP (anti fuerza bruta)
  const ip = await getClientIp();
  const { success } = await adminLoginLimiter.limit(ip);
  if (!success) {
    console.warn("[seguridad] demasiados intentos de contraseña admin");
    return { ok: false, error: "Demasiados intentos. Espera 15 minutos." };
  }

  // 2) ¿Está configurado el acceso por contraseña?
  const expected = process.env.ADMIN_PASSWORD;
  const secret = getSessionSecret();
  if (!expected || !secret) {
    return { ok: false, error: "Acceso por contraseña desactivado. Inicia sesión con tu cuenta de administrador." };
  }

  // 3) Comparación en tiempo constante
  if (!timingSafeEqualStr(password, expected)) {
    console.warn("[seguridad] intento fallido de contraseña admin");
    return { ok: false, error: "Contraseña incorrecta" };
  }

  // 4) Cookie firmada y con expiración
  const token = createAdminToken(secret, SESSION_TTL_SECONDS);
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, token, {
    httpOnly: true, // JavaScript del navegador no puede leerla (anti XSS)
    secure: process.env.NODE_ENV === "production", // solo por HTTPS
    sameSite: "strict", // no se envía desde otros sitios (anti CSRF)
    maxAge: SESSION_TTL_SECONDS,
    path: "/",
  });
  return { ok: true };
}

/** ¿La cookie de contraseña admin es válida (firma + expiración)? */
async function hasValidPasswordSession(): Promise<boolean> {
  const secret = getSessionSecret();
  if (!secret || !process.env.ADMIN_PASSWORD) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE)?.value;
  return verifyAdminToken(token, secret) !== null;
}

/** Cierra la sesión del panel (borra la cookie nueva y la vieja insegura). */
export async function clearAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
  cookieStore.delete("oportunimed_admin"); // cookie antigua "true"
}

/**
 * Devuelve { isAdmin, userId }. userId es el id de Supabase si el admin
 * entró con su cuenta (se usa para created_by), o null si entró con la
 * contraseña del panel.
 */
export async function getAdminContext(): Promise<{ isAdmin: boolean; userId: string | null }> {
  // a) Usuario de Supabase con rol admin (verificado contra el servidor
  //    de Auth con getUser(), no solo leyendo la cookie)
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (profile?.role === "admin") return { isAdmin: true, userId: user.id };
    }
  } catch {
    // Sin Supabase disponible: seguimos con la opción b
  }

  // b) Sesión por contraseña del panel
  if (await hasValidPasswordSession()) return { isAdmin: true, userId: null };

  return { isAdmin: false, userId: null };
}

/** true si la petición actual pertenece a un administrador. */
export async function isAdmin(): Promise<boolean> {
  return (await getAdminContext()).isAdmin;
}

/**
 * Exige permisos de administrador. Lanza un error si no los hay.
 *
 * Devuelve el cliente de base de datos para operaciones de admin:
 *   * Con SUPABASE_SERVICE_ROLE_KEY → cliente service_role (necesario para
 *     el acceso por contraseña, que no tiene usuario de Supabase y por
 *     tanto RLS lo trataría como anónimo).
 *   * Sin esa clave pero con usuario admin de Supabase → su cliente normal;
 *     las políticas RLS (is_admin()) le permiten escribir.
 */
export async function requireAdmin() {
  const ctx = await getAdminContext();
  if (!ctx.isAdmin) {
    console.warn("[seguridad] intento de acción de admin sin permisos");
    throw new Error("No tienes permisos de admin");
  }
  if (hasServiceRoleKey()) return createAdminClient();
  if (ctx.userId) return createClient();
  throw new Error(
    "Falta SUPABASE_SERVICE_ROLE_KEY en el servidor para usar el panel con contraseña"
  );
}
