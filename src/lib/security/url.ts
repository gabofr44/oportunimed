// =====================================================================
// src/lib/security/url.ts
// ---------------------------------------------------------------------
// Helpers PUROS para validar URLs/redirecciones. Sin dependencias (ni
// siquiera node:crypto), así que se pueden usar tanto en el servidor como
// en componentes de cliente, y probar con `npm test`.
// Solo sintaxis TypeScript "borrable" (Node los ejecuta quitando tipos).
// =====================================================================

// ---------------------------------------------------------------------
// 2) Redirecciones seguras (anti "open redirect")
// ---------------------------------------------------------------------
/**
 * Devuelve una ruta RELATIVA segura del mismo sitio a partir de un valor
 * no confiable (por ejemplo el parámetro ?next= del callback de login).
 *
 * Solo se aceptan rutas que empiezan con UNA sola "/" seguida de algo que
 * no sea "/" ni "\". Se rechazan:
 *   - "//evil.com"          (URL relativa al protocolo → otro dominio)
 *   - "/\evil.com"          (algunos navegadores tratan "\" como "/")
 *   - "@evil.com"           (con `${origin}${next}` daba https://site@evil.com)
 *   - "https://evil.com"    (absolutas)
 *   - "javascript:..."      (esquemas peligrosos)
 *   - caracteres de control (\r, \n, \t...) que permiten trucos de cabeceras
 */
export function getSafeRedirectPath(
  next: string | null | undefined,
  fallback: string = "/"
): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 2048) {
    return fallback;
  }
  // Caracteres de control o espacios en blanco al inicio: rechazar
  if (/[\u0000-\u001F\u007F]/.test(next) || next !== next.trim()) {
    return fallback;
  }
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (next.includes("\\")) return fallback;

  // Verificación final: al resolverla contra un origen ficticio debe
  // seguir apuntando a ese mismo origen.
  try {
    const base = "https://same-origin.invalid";
    const resolved = new URL(next, base);
    if (resolved.origin !== base) return fallback;
    return resolved.pathname + resolved.search + resolved.hash;
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------
// 3) Enlaces externos seguros (anti XSS por href="javascript:...")
// ---------------------------------------------------------------------
/**
 * Devuelve la URL solo si es http(s); en otro caso devuelve null.
 * Se usa al pintar <a href={opportunity.link}> para que un enlace con
 * "javascript:" o "data:" guardado en la base de datos nunca se ejecute.
 */
export function safeExternalUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * ¿Es un href aceptable para contenido editable del sitio (botones, menú)?
 * Permite rutas internas ("/algo"), anclas ("#seccion"), http(s) y mailto.
 */
export function isSafeHref(href: string): boolean {
  if (typeof href !== "string") return false;
  const h = href.trim();
  if (h === "") return true; // vacío = la UI usa su valor por defecto
  if (h.startsWith("#")) return true;
  if (h.startsWith("/")) return getSafeRedirectPath(h, "__invalid__") !== "__invalid__";
  try {
    const u = new URL(h);
    return ["https:", "http:", "mailto:"].includes(u.protocol);
  } catch {
    return false;
  }
}
