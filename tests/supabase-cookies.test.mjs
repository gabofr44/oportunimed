// =====================================================================
// tests/supabase-cookies.test.mjs
// Comprueba que las cookies de sesión de Supabase se crean con las
// opciones endurecidas (httpOnly, sameSite=lax) usando la librería real
// @supabase/ssr. No hace peticiones de red: signInWithOAuth con
// skipBrowserRedirect solo genera la URL y guarda la cookie PKCE.
// =====================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import { supabaseCookieOptions } from "../src/lib/supabase/cookie-options.ts";

test("la cookie PKCE de Supabase es httpOnly y sameSite=lax", async () => {
  const captured = [];
  const sb = createServerClient("https://example.supabase.co", "anon-de-prueba", {
    cookieOptions: supabaseCookieOptions,
    cookies: { getAll: () => [], setAll: (c) => captured.push(...c) },
  });
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: "http://localhost/api/auth/callback", skipBrowserRedirect: true },
  });
  assert.equal(error, null);
  assert.ok(data.url);
  assert.ok(captured.length > 0, "debe guardar al menos una cookie");
  for (const c of captured) {
    assert.equal(c.options.httpOnly, true, `${c.name} debe ser httpOnly`);
    assert.equal(c.options.sameSite, "lax", `${c.name} debe ser sameSite=lax`);
  }
});
