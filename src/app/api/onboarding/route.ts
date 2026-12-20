// =====================================================================
// POST /api/onboarding
// ---------------------------------------------------------------------
// Guarda las respuestas del onboarding en el perfil del usuario.
//
// SEGURIDAD (auditoría dic-2026):
//   * Anti-CSRF: los Route Handlers no traen la verificación de origen que
//     sí tienen las Server Actions; se rechaza si Origin/Referer no es el
//     propio sitio.
//   * Límite de peticiones por usuario.
//   * Cuerpo validado con zod (antes se usaba req.json() sin validar).
//   * Solo se escriben columnas permitidas, nunca "role".
//   * No se devuelven mensajes crudos de la base de datos.
// =====================================================================
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyRateLimit, rejectCrossOrigin } from "@/lib/api-utils";
import { writeLimiter } from "@/lib/rate-limit";
import { onboardingSchema } from "@/lib/validations/actions";
import { sanitize } from "@/lib/sanitization";

/** Tamaño máximo del cuerpo aceptado (bytes) */
const MAX_BODY_BYTES = 10_000;

export async function POST(req: NextRequest) {
  // 1) Origen
  const crossOrigin = rejectCrossOrigin(req);
  if (crossOrigin) return crossOrigin;

  // 2) Sesión
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // 3) Límite
  const limited = await applyRateLimit(`onboarding:${user.id}`, writeLimiter);
  if (limited) return limited;

  // 4) Cuerpo: tamaño + JSON válido + esquema
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Cuerpo demasiado grande" }, { status: 413 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }
  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { educational_level, educational_field, interests, goals, preferred_types } = parsed.data;
  const clean = (list?: string[]) => (list || []).map((v) => sanitize(v)).filter(Boolean);

  const { error } = await supabase
    .from("profiles")
    .update({
      educational_level: educational_level ? sanitize(educational_level) : null,
      educational_field: educational_field ? sanitize(educational_field) : null,
      interests: clean(interests),
      goals: clean(goals),
      onboarding_complete: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    console.error("[onboarding] error actualizando perfil:", error.message);
    return NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
  }

  // Create notification preferences based on onboarding answers
  await supabase
    .from("notification_preferences")
    .upsert({
      user_id: user.id,
      email: user.email,
      types: clean(preferred_types),
      fields: clean(interests),
      active: true,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });

  return NextResponse.json({ success: true });
}
