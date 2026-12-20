// =====================================================================
// Opciones de las cookies de sesión de Supabase (usadas por el servidor
// y por src/proxy.ts).
//
// Por defecto @supabase/ssr crea las cookies con httpOnly=false para que
// un cliente de Supabase en el NAVEGADOR pueda leer la sesión. Esta app
// hace todo el trabajo de autenticación en el servidor (Server Actions y
// Route Handlers) y no usa el cliente de navegador, así que endurecemos:
//   * httpOnly: el JavaScript de la página no puede leer el token → si
//     algún día hubiera un XSS, no podría robar la sesión.
//   * secure: solo viajan por HTTPS (en producción).
//   * sameSite "lax": NO usar "strict", porque al volver de Google
//     (navegación desde otro sitio) la cookie del flujo PKCE no se enviaría
//     y el login con Google fallaría.
//
// ⚠️ Si en el futuro usas src/lib/supabase/client.ts (cliente de navegador),
// tendrás que quitar httpOnly o ese cliente no verá la sesión.
// =====================================================================
export const supabaseCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};
