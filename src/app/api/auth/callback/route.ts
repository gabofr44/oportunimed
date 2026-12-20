// =====================================================================
// GET /api/auth/callback
// ---------------------------------------------------------------------
// Supabase redirige aquí después del login con Google o al confirmar el
// correo. Intercambia el "code" por una sesión (cookies) y redirige.
//
// SEGURIDAD:
//   * Open redirect corregido: antes se hacía `${origin}${next}` con el
//     parámetro ?next= sin validar. Con next=@evil.com el resultado era
//     https://oportunimed.app@evil.com → el navegador iba a evil.com
//     (phishing perfecto tras un login real). Ahora solo se aceptan rutas
//     internas relativas (ver getSafeRedirectPath y sus pruebas).
//   * Fuga de información corregida: ya no se pasa el mensaje de error
//     crudo del proveedor a la página de error; solo un código fijo. El
//     detalle se registra en los logs del servidor.
// =====================================================================
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSafeRedirectPath } from "@/lib/security/url";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // Solo rutas internas; cualquier otra cosa → "/"
  const next = getSafeRedirectPath(searchParams.get("next"), "/");
  const oauthError = searchParams.get("error");

  if (oauthError) {
    // Registrar el detalle solo en el servidor (acotado, sin datos del usuario)
    console.error("[auth] error OAuth:", oauthError.slice(0, 100));
    return NextResponse.redirect(`${origin}/auth/error?reason=oauth`);
  }

  if (code && code.length <= 1024) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    console.error("[auth] fallo al intercambiar el código:", error.message.slice(0, 200));
    return NextResponse.redirect(`${origin}/auth/error?reason=exchange_failed`);
  }

  return NextResponse.redirect(`${origin}/auth/error?reason=no_code`);
}
