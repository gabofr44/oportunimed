// =====================================================================
// src/lib/security/helpers.ts
// ---------------------------------------------------------------------
// Funciones PURAS de seguridad (sin dependencias de Next.js ni Supabase)
// para que se puedan probar de forma aislada con el runner nativo de Node:
//
//     npm test   (node --test --experimental-strip-types)
//
// ⚠️ IMPORTANTE: este archivo solo debe usar sintaxis TypeScript "borrable"
// (tipos, interfaces, anotaciones). Nada de enums ni "parameter
// properties", porque Node ejecuta el .ts quitando los tipos sin compilar.
//
// Solo depende de node:crypto (disponible en el runtime Node.js de Next,
// que es donde corren las Server Actions y los Route Handlers).
// =====================================================================

import { createHmac, createHash, timingSafeEqual } from "node:crypto";

// ---------------------------------------------------------------------
// 1) Comparación en tiempo constante
// ---------------------------------------------------------------------
/**
 * Compara dos cadenas en tiempo constante para evitar ataques de "timing"
 * (medir cuánto tarda la comparación para adivinar la contraseña letra a
 * letra). Primero aplicamos SHA-256 a ambas cadenas: así los buffers
 * siempre miden lo mismo (timingSafeEqual exige igual longitud) y tampoco
 * se filtra la longitud del secreto.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  // timingSafeEqual de los hashes + comparación de longitudes original
  // (la segunda no filtra nada útil porque ya comparamos los hashes).
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

// (Las funciones de URL —getSafeRedirectPath, safeExternalUrl, isSafeHref—
//  viven en ./url.ts porque también se usan en componentes de cliente y no
//  deben arrastrar node:crypto al navegador.)

// ---------------------------------------------------------------------
// 4) Token firmado con HMAC para la sesión de administrador
// ---------------------------------------------------------------------
// Antes la cookie de admin valía literalmente "true": cualquiera podía
// crearla a mano en su navegador y entrar al panel. Ahora la cookie
// contiene un token firmado:   base64url(payload).base64url(firma)
// La firma es HMAC-SHA256 con un secreto que solo conoce el servidor
// (ADMIN_SESSION_SECRET). Sin el secreto no se puede falsificar ni
// alargar la expiración.

export interface AdminTokenPayload {
  /** Sujeto: siempre "admin" */
  sub: "admin";
  /** Emitido en (segundos Unix) */
  iat: number;
  /** Expira en (segundos Unix) */
  exp: number;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

/** Longitud mínima del secreto para considerarlo aceptable */
export const MIN_SECRET_LENGTH = 32;

/**
 * Crea un token de sesión de administrador firmado.
 * @param secret  secreto del servidor (≥ 32 caracteres)
 * @param ttlSeconds  duración en segundos
 * @param nowMs  "ahora" en milisegundos (inyectable para pruebas)
 */
export function createAdminToken(
  secret: string,
  ttlSeconds: number,
  nowMs: number = Date.now()
): string {
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("ADMIN_SESSION_SECRET ausente o demasiado corto");
  }
  const iat = Math.floor(nowMs / 1000);
  const payload: AdminTokenPayload = { sub: "admin", iat, exp: iat + ttlSeconds };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body, secret)}`;
}

/**
 * Verifica un token de administrador: firma correcta (en tiempo constante),
 * formato válido y NO expirado. Devuelve el payload o null.
 */
export function verifyAdminToken(
  token: string | null | undefined,
  secret: string | null | undefined,
  nowMs: number = Date.now()
): AdminTokenPayload | null {
  if (!token || typeof token !== "string" || token.length > 1024) return null;
  if (!secret || secret.length < MIN_SECRET_LENGTH) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;

  const expected = sign(body, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (
      !payload ||
      payload.sub !== "admin" ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }
    const now = Math.floor(nowMs / 1000);
    if (payload.exp <= now) return null; // expirado
    if (payload.iat > now + 60) return null; // emitido "en el futuro": sospechoso
    return payload as AdminTokenPayload;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------
// 5) Autorización del cron (Vercel Cron)
// ---------------------------------------------------------------------
/**
 * Vercel envía "Authorization: Bearer <CRON_SECRET>". Antes, si la variable
 * no estaba configurada, el código comparaba contra "Bearer undefined" y
 * cualquiera que mandara ese texto literal podía disparar el envío masivo
 * de correos. Ahora: sin secreto (o secreto corto) → siempre rechazado.
 */
export function isAuthorizedCronRequest(
  authorizationHeader: string | null | undefined,
  cronSecret: string | null | undefined
): boolean {
  if (!cronSecret || cronSecret.length < 16) return false;
  if (!authorizationHeader || typeof authorizationHeader !== "string") return false;
  return timingSafeEqualStr(authorizationHeader, `Bearer ${cronSecret}`);
}

// ---------------------------------------------------------------------
// 6) Verificación de origen (anti CSRF) para Route Handlers POST
// ---------------------------------------------------------------------
// Las Server Actions de Next.js ya comparan Origin vs Host por sí solas.
// Los Route Handlers (app/api/**/route.ts) NO lo hacen, así que lo hacemos
// a mano para cualquier método que cambie datos.

export interface OriginCheckInput {
  origin: string | null | undefined;
  referer: string | null | undefined;
  host: string | null | undefined;
  forwardedHost?: string | null | undefined;
  /** Orígenes extra permitidos, p. ej. "https://oportunimed.vercel.app" */
  allowedOrigins?: string[];
}

function hostOf(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * true si la petición viene del mismo sitio. Usa la cabecera Origin (la
 * envían todos los navegadores modernos en POST) y, si falta, Referer.
 * Si no hay ninguna de las dos se RECHAZA (fail-closed).
 */
export function isSameOriginRequest(input: OriginCheckInput): boolean {
  const requestHost = (input.forwardedHost?.split(",")[0]?.trim() || input.host || "")
    .toLowerCase();
  const sourceHost = hostOf(input.origin) ?? hostOf(input.referer);
  if (!sourceHost) return false;

  if (requestHost && sourceHost === requestHost) return true;

  const allowed = (input.allowedOrigins || [])
    .map((o) => hostOf(o))
    .filter((h): h is string => Boolean(h));
  return allowed.includes(sourceHost);
}

// ---------------------------------------------------------------------
// 7) Escape de HTML (para correos generados en el servidor)
// ---------------------------------------------------------------------
/** Escapa & < > " ' para insertar texto no confiable dentro de HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------
// 8) Limitador de peticiones en memoria (respaldo sin Upstash)
// ---------------------------------------------------------------------
export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  /** Momento (ms Unix) en que se reinicia la ventana */
  reset: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Ventana fija en memoria. Es el RESPALDO cuando no hay Upstash Redis
 * configurado (por ejemplo en desarrollo local). En Vercel cada instancia
 * tiene su propia memoria, así que en producción se recomienda Upstash
 * para un límite global; aun así esto frena ataques desde una instancia.
 */
export function createMemoryRateLimiter(limit: number, windowMs: number) {
  const buckets = new Map<string, Bucket>();
  const MAX_KEYS = 10_000; // tope para que la memoria no crezca sin control

  return {
    limit(key: string, nowMs: number = Date.now()): RateLimitResult {
      // Limpieza perezosa de ventanas vencidas
      if (buckets.size > MAX_KEYS) {
        for (const [k, b] of buckets) {
          if (b.resetAt <= nowMs) buckets.delete(k);
        }
        // Si sigue lleno (ataque con muchas llaves), vaciamos todo
        if (buckets.size > MAX_KEYS) buckets.clear();
      }

      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= nowMs) {
        bucket = { count: 0, resetAt: nowMs + windowMs };
        buckets.set(key, bucket);
      }
      bucket.count += 1;

      const success = bucket.count <= limit;
      return {
        success,
        limit,
        remaining: Math.max(0, limit - bucket.count),
        reset: bucket.resetAt,
      };
    },
  };
}
