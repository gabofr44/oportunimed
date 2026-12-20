// =====================================================================
// tests/security.test.mjs
// ---------------------------------------------------------------------
// Pruebas unitarias de los helpers de seguridad, con el runner nativo de
// Node (sin paquetes extra). Se ejecutan con:   npm test
//
// Node carga directamente el archivo .ts gracias a --experimental-strip-types.
// =====================================================================
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  getSafeRedirectPath,
  safeExternalUrl,
  isSafeHref,
} from "../src/lib/security/url.ts";
import {
  timingSafeEqualStr,
  createAdminToken,
  verifyAdminToken,
  isAuthorizedCronRequest,
  isSameOriginRequest,
  escapeHtml,
  createMemoryRateLimiter,
} from "../src/lib/security/helpers.ts";

// Secreto de PRUEBA (no es un secreto real)
const SECRET = "test-secret-0123456789-abcdefghijklmnop";

describe("timingSafeEqualStr", () => {
  test("iguales → true", () => {
    assert.equal(timingSafeEqualStr("hola-mundo", "hola-mundo"), true);
  });
  test("distintos misma longitud → false", () => {
    assert.equal(timingSafeEqualStr("hola-mundo", "hola-mundX"), false);
  });
  test("distinta longitud → false (sin lanzar error)", () => {
    assert.equal(timingSafeEqualStr("abc", "abcd"), false);
    assert.equal(timingSafeEqualStr("", "a"), false);
  });
  test("tipos no string → false", () => {
    assert.equal(timingSafeEqualStr(undefined, "a"), false);
    assert.equal(timingSafeEqualStr(null, null), false);
  });
});

describe("getSafeRedirectPath (anti open-redirect)", () => {
  test("rutas internas válidas se conservan", () => {
    assert.equal(getSafeRedirectPath("/dashboard"), "/dashboard");
    assert.equal(getSafeRedirectPath("/opportunities?type=course#x"), "/opportunities?type=course#x");
  });
  test("null/undefined/vacío → fallback", () => {
    assert.equal(getSafeRedirectPath(null), "/");
    assert.equal(getSafeRedirectPath(undefined), "/");
    assert.equal(getSafeRedirectPath(""), "/");
    assert.equal(getSafeRedirectPath(null, "/onboarding"), "/onboarding");
  });
  const malicious = [
    "@evil.com",
    "//evil.com",
    "//evil.com/path",
    "/\\evil.com",
    "\\\\evil.com",
    "https://evil.com",
    "http:evil.com",
    "javascript:alert(1)",
    "evil.com",
    " /dashboard",
    "/\r\nSet-Cookie: x=1",
    "/\tfoo",
    "/foo\\bar",
  ];
  for (const m of malicious) {
    test(`rechaza ${JSON.stringify(m)}`, () => {
      assert.equal(getSafeRedirectPath(m), "/");
    });
  }
  test("el destino final del callback siempre queda en el mismo dominio", () => {
    // Reproduce lo que hace /api/auth/callback: `${origin}${next}`
    const origin = "https://oportunimed.vercel.app";
    // Demostración del bug original: sin validar, "@evil.com" cambia de host
    assert.equal(new URL(`${origin}@evil.com`).host, "evil.com");
    for (const m of [...malicious, "/dashboard", "/a?b=c"]) {
      const finalUrl = new URL(`${origin}${getSafeRedirectPath(m)}`);
      assert.equal(finalUrl.host, "oportunimed.vercel.app", `next=${JSON.stringify(m)}`);
    }
  });
});

describe("safeExternalUrl / isSafeHref", () => {
  test("acepta http(s)", () => {
    assert.equal(safeExternalUrl("https://www.daad.de/es/"), "https://www.daad.de/es/");
    assert.equal(safeExternalUrl(" http://example.org "), "http://example.org/");
  });
  test("rechaza javascript:, data:, basura", () => {
    assert.equal(safeExternalUrl("javascript:alert(1)"), null);
    assert.equal(safeExternalUrl("JaVaScRiPt:alert(1)"), null);
    assert.equal(safeExternalUrl("data:text/html,<script>"), null);
    assert.equal(safeExternalUrl("no es url"), null);
    assert.equal(safeExternalUrl(null), null);
  });
  test("isSafeHref para contenido editable", () => {
    assert.equal(isSafeHref("/opportunities"), true);
    assert.equal(isSafeHref("#faq"), true);
    assert.equal(isSafeHref("https://x.org"), true);
    assert.equal(isSafeHref("mailto:a@b.c"), true);
    assert.equal(isSafeHref(""), true);
    assert.equal(isSafeHref("javascript:alert(1)"), false);
    assert.equal(isSafeHref("//evil.com"), false);
  });
});

describe("token firmado de sesión admin", () => {
  const now = Date.UTC(2026, 11, 20, 12, 0, 0);

  test("token recién creado es válido", () => {
    const t = createAdminToken(SECRET, 3600, now);
    const p = verifyAdminToken(t, SECRET, now + 1000);
    assert.ok(p);
    assert.equal(p.sub, "admin");
  });
  test("token expirado → null", () => {
    const t = createAdminToken(SECRET, 3600, now);
    assert.equal(verifyAdminToken(t, SECRET, now + 3601 * 1000), null);
  });
  test("firma alterada → null", () => {
    const t = createAdminToken(SECRET, 3600, now);
    const [body, sig] = t.split(".");
    const flipped = sig.slice(0, -1) + (sig.endsWith("A") ? "B" : "A");
    assert.equal(verifyAdminToken(`${body}.${flipped}`, SECRET, now), null);
  });
  test("payload alterado (alargar exp) → null", () => {
    const t = createAdminToken(SECRET, 3600, now);
    const [, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin", iat: now / 1000, exp: now / 1000 + 10 ** 9 })).toString("base64url");
    assert.equal(verifyAdminToken(`${forged}.${sig}`, SECRET, now), null);
  });
  test("otro secreto → null", () => {
    const t = createAdminToken(SECRET, 3600, now);
    assert.equal(verifyAdminToken(t, SECRET + "x", now), null);
  });
  test("la cookie vieja 'true' ya no sirve", () => {
    assert.equal(verifyAdminToken("true", SECRET, now), null);
  });
  test("sin secreto o secreto corto → no se crea / no se valida", () => {
    assert.throws(() => createAdminToken("corto", 3600, now));
    const t = createAdminToken(SECRET, 3600, now);
    assert.equal(verifyAdminToken(t, "", now), null);
    assert.equal(verifyAdminToken(t, undefined, now), null);
  });
  test("formatos basura → null", () => {
    for (const bad of ["", "a.b.c", ".", "abc", null, undefined, "x".repeat(5000)]) {
      assert.equal(verifyAdminToken(bad, SECRET, now), null);
    }
  });
});

describe("isAuthorizedCronRequest", () => {
  const CRON = "cron-secret-de-prueba-1234567890";
  test("secreto correcto → true", () => {
    assert.equal(isAuthorizedCronRequest(`Bearer ${CRON}`, CRON), true);
  });
  test("secreto incorrecto → false", () => {
    assert.equal(isAuthorizedCronRequest("Bearer otro", CRON), false);
    assert.equal(isAuthorizedCronRequest(null, CRON), false);
  });
  test("CRON_SECRET sin configurar rechaza 'Bearer undefined'", () => {
    assert.equal(isAuthorizedCronRequest("Bearer undefined", undefined), false);
    assert.equal(isAuthorizedCronRequest("Bearer ", ""), false);
  });
  test("secreto demasiado corto → false", () => {
    assert.equal(isAuthorizedCronRequest("Bearer abc", "abc"), false);
  });
});

describe("isSameOriginRequest (anti CSRF)", () => {
  test("Origin igual al Host → true", () => {
    assert.equal(isSameOriginRequest({ origin: "https://oportunimed.vercel.app", referer: null, host: "oportunimed.vercel.app" }), true);
  });
  test("Origin de otro sitio → false", () => {
    assert.equal(isSameOriginRequest({ origin: "https://evil.com", referer: null, host: "oportunimed.vercel.app" }), false);
  });
  test("sin Origin usa Referer", () => {
    assert.equal(isSameOriginRequest({ origin: null, referer: "https://oportunimed.vercel.app/onboarding", host: "oportunimed.vercel.app" }), true);
    assert.equal(isSameOriginRequest({ origin: null, referer: "https://evil.com/x", host: "oportunimed.vercel.app" }), false);
  });
  test("sin Origin ni Referer → false (fail-closed)", () => {
    assert.equal(isSameOriginRequest({ origin: null, referer: null, host: "oportunimed.vercel.app" }), false);
  });
  test("Origin 'null' (iframe sandbox) → false", () => {
    assert.equal(isSameOriginRequest({ origin: "null", referer: null, host: "oportunimed.vercel.app" }), false);
  });
  test("X-Forwarded-Host y orígenes permitidos", () => {
    assert.equal(isSameOriginRequest({ origin: "https://a.com", referer: null, host: "internal:3000", forwardedHost: "a.com" }), true);
    assert.equal(isSameOriginRequest({ origin: "https://www.a.com", referer: null, host: "a.com", allowedOrigins: ["https://www.a.com"] }), true);
  });
  test("subdominio parecido no cuenta", () => {
    assert.equal(isSameOriginRequest({ origin: "https://oportunimed.vercel.app.evil.com", referer: null, host: "oportunimed.vercel.app" }), false);
  });
});

describe("escapeHtml", () => {
  test("escapa caracteres peligrosos", () => {
    assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
    assert.equal(escapeHtml(null), "");
  });
});

describe("createMemoryRateLimiter", () => {
  test("permite hasta el límite y luego bloquea", () => {
    const rl = createMemoryRateLimiter(3, 60_000);
    const t0 = 1_000_000;
    assert.equal(rl.limit("ip1", t0).success, true);
    assert.equal(rl.limit("ip1", t0).success, true);
    assert.equal(rl.limit("ip1", t0).success, true);
    assert.equal(rl.limit("ip1", t0).success, false);
    // Otra llave no se ve afectada
    assert.equal(rl.limit("ip2", t0).success, true);
  });
  test("se reinicia al pasar la ventana", () => {
    const rl = createMemoryRateLimiter(1, 1000);
    assert.equal(rl.limit("k", 0).success, true);
    assert.equal(rl.limit("k", 500).success, false);
    assert.equal(rl.limit("k", 1001).success, true);
  });
});
