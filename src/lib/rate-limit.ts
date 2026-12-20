// =====================================================================
// src/lib/rate-limit.ts
// ---------------------------------------------------------------------
// Límite de peticiones (rate limiting) para frenar fuerza bruta en el
// login, spam en formularios y abuso de la API.
//
// ANTES: se creaba el cliente de Upstash con `process.env.X!`. Si las
// variables no existían (desarrollo local, o se olvidaron en Vercel) el
// cliente fallaba en cada petición y el login entero se rompía.
//
// AHORA:
//   * Si UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN existen →
//     límite GLOBAL con Upstash (recomendado en producción).
//   * Si no existen, o Upstash falla temporalmente → respaldo EN MEMORIA
//     (por instancia del servidor). Nunca se cae la app por esto.
//
// Este módulo solo se usa en el servidor (Server Actions / Route Handlers).
// =====================================================================

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { headers } from "next/headers";
import {
  createMemoryRateLimiter,
  type RateLimitResult,
} from "@/lib/security/helpers";

// Protección extra: este archivo jamás debe terminar en el navegador.
if (typeof window !== "undefined") {
  throw new Error("rate-limit.ts solo puede usarse en el servidor");
}

/** Interfaz común (igual a la de @upstash/ratelimit para no romper código) */
export interface Limiter {
  limit(identifier: string): Promise<RateLimitResult>;
}

// ¿Está Upstash configurado?
const hasUpstash = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
);

const redis = hasUpstash
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL as string,
      token: process.env.UPSTASH_REDIS_REST_TOKEN as string,
    })
  : null;

/**
 * Crea un limitador: Upstash si está disponible, con respaldo en memoria.
 * @param prefix   espacio de nombres (p. ej. "login")
 * @param max      peticiones permitidas por ventana
 * @param windowS  tamaño de la ventana en segundos
 */
function createLimiter(prefix: string, max: number, windowS: number): Limiter {
  const memory = createMemoryRateLimiter(max, windowS * 1000);

  const upstash = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(max, `${windowS} s`),
        analytics: false,
        prefix: `oportunimed:${prefix}`,
      })
    : null;

  return {
    async limit(identifier: string): Promise<RateLimitResult> {
      // Llave acotada: evita llaves gigantes enviadas por un atacante
      const key = String(identifier || "anon").slice(0, 200);
      if (upstash) {
        try {
          const r = await upstash.limit(key);
          return { success: r.success, limit: r.limit, remaining: r.remaining, reset: r.reset };
        } catch {
          // Upstash caído: seguimos protegidos con el límite en memoria
          return memory.limit(`${prefix}:${key}`);
        }
      }
      return memory.limit(`${prefix}:${key}`);
    },
  };
}

// ---------------------------------------------------------------------
// Limitadores por tipo de operación
// ---------------------------------------------------------------------
/** Genérico para API/acciones de lectura costosa: 30 por 10 s */
export const ratelimit = createLimiter("api", 30, 10);
/** Escrituras de usuario (favoritos, checklist, perfil...): 30 por minuto */
export const writeLimiter = createLimiter("write", 30, 60);
/** Login / registro por correo: 5 por minuto */
export const loginLimiter = createLimiter("login", 5, 60);
/** Login / registro por IP (frena "password spraying" con muchos correos): 20 por minuto */
export const authIpLimiter = createLimiter("auth-ip", 20, 60);
/** Mismo límite que antes para crear oportunidades (compatibilidad) */
export const authLimiter = createLimiter("auth", 5, 60);
/** Contraseña del panel admin: 5 intentos cada 15 minutos por IP */
export const adminLoginLimiter = createLimiter("admin-login", 5, 15 * 60);
/** Reportar links rotos: 10 por hora por IP */
export const reportLimiter = createLimiter("report", 10, 60 * 60);

/**
 * Obtiene la IP del cliente desde las cabeceras que pone Vercel.
 * x-forwarded-for puede traer una lista "cliente, proxy1, proxy2": se toma
 * el primer valor. En Vercel esta cabecera la fija la plataforma.
 */
export async function getClientIp(): Promise<string> {
  try {
    const h = await headers();
    const xff = h.get("x-forwarded-for");
    if (xff) return xff.split(",")[0].trim().slice(0, 64);
    return (h.get("x-real-ip") || "unknown").slice(0, 64);
  } catch {
    return "unknown";
  }
}

/**
 * Atajo: aplica un limitador a una llave y devuelve true si se PERMITE.
 * Se registra en consola (sin datos sensibles) cuando se bloquea, para
 * poder detectar actividad sospechosa en los logs de Vercel.
 */
export async function checkLimit(limiter: Limiter, key: string, label: string): Promise<boolean> {
  const { success } = await limiter.limit(key);
  if (!success) {
    // Monitoreo: aparece en Vercel → Logs. No se imprime la llave completa.
    console.warn(`[seguridad] rate limit alcanzado: ${label}`);
  }
  return success;
}
