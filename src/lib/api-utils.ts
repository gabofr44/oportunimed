// =====================================================================
// src/lib/api-utils.ts
// ---------------------------------------------------------------------
// Utilidades compartidas por los Route Handlers (src/app/api/**/route.ts):
// límite de peticiones y verificación de origen (anti CSRF).
// =====================================================================
import { NextResponse, type NextRequest } from "next/server";
import { ratelimit, type Limiter } from "@/lib/rate-limit";
import { isSameOriginRequest } from "@/lib/security/helpers";

/**
 * Aplica un límite de peticiones. Devuelve una respuesta 429 si se superó,
 * o null si la petición puede continuar.
 */
export async function applyRateLimit(identifier: string, limiter: Limiter = ratelimit) {
  const { success, limit, reset, remaining } = await limiter.limit(identifier);

  if (!success) {
    console.warn("[seguridad] rate limit alcanzado en API");
    return NextResponse.json(
      { error: "Demasiadas peticiones. Intenta más tarde." },
      {
        status: 429,
        headers: {
          "X-RateLimit-Limit": limit.toString(),
          "X-RateLimit-Remaining": remaining.toString(),
          "X-RateLimit-Reset": reset.toString(),
          "Retry-After": Math.max(1, Math.ceil((reset - Date.now()) / 1000)).toString(),
        },
      }
    );
  }

  return null;
}

/** IP del cliente a partir de la petición (cabeceras de Vercel). */
export function getRequestIp(req: NextRequest | Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim().slice(0, 64);
  return (req.headers.get("x-real-ip") || "unknown").slice(0, 64);
}

/**
 * Verificación anti-CSRF para métodos que cambian datos (POST/PUT/PATCH/
 * DELETE) en Route Handlers. Las Server Actions ya lo hacen solas, pero
 * los Route Handlers no. Devuelve una respuesta 403 si el origen no es el
 * propio sitio, o null si todo está bien.
 */
export function rejectCrossOrigin(req: NextRequest | Request) {
  const allowed = process.env.NEXT_PUBLIC_SITE_URL ? [process.env.NEXT_PUBLIC_SITE_URL] : [];
  const ok = isSameOriginRequest({
    origin: req.headers.get("origin"),
    referer: req.headers.get("referer"),
    host: req.headers.get("host"),
    forwardedHost: req.headers.get("x-forwarded-host"),
    allowedOrigins: allowed,
  });
  if (!ok) {
    console.warn("[seguridad] petición bloqueada por origen no permitido (CSRF)");
    return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  }
  return null;
}
