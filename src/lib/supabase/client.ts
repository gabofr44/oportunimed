// ⚠️ Cliente de Supabase para el NAVEGADOR. Actualmente NO se usa en la app
// (todo va por el servidor). Las cookies de sesión son httpOnly (ver
// cookie-options.ts), así que este cliente no vería la sesión del usuario.
// Nunca uses aquí la clave service_role: solo la anon key pública.
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
