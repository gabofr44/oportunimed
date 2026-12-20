"use server";

// =====================================================================
// Server Action: suscribirse a las alertas por correo
// ---------------------------------------------------------------------
// Medidas de seguridad:
//   * Validación en el servidor con zod (correo, listas con valores
//     permitidos y tamaños máximos). Nunca confiamos en el formulario.
//   * Campo "trampa" (honeypot) invisible: si viene lleno, es un bot.
//   * Límite de peticiones por IP y por correo.
//   * Doble opt-in: la suscripción queda "pendiente" hasta que la persona
//     abre el enlace que le mandamos (caduca en 24 h).
//   * Respuesta idéntica exista o no el correo (no revelamos quién está
//     suscrito).
//   * Next.js verifica que la petición venga de nuestro propio sitio
//     (Origin = Host) en todas las Server Actions: protección CSRF.
// =====================================================================

import { z } from "zod";
import { ALL_AREAS, ALL_REGIONS } from "@/lib/catalog/filters";
import { SITE_URL } from "@/lib/catalog";
import { CONFIRM_TTL_MS, confirmationEmail, generateToken, hashToken } from "@/lib/alerts/core";
import { alertsEnabled, db, sendEmail } from "@/lib/alerts/server";
import { checkLimit, getClientIp, writeLimiter, reportLimiter } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  areas: z.array(z.enum(ALL_AREAS)).max(ALL_AREAS.length),
  regions: z.array(z.enum(ALL_REGIONS)).max(ALL_REGIONS.length),
  website: z.string().max(0).optional(), // honeypot: debe venir vacío
});

export interface SubscribeState {
  ok: boolean;
  message: string;
}

const GENERIC_OK: SubscribeState = {
  ok: true,
  message: "¡Listo! Revisa tu correo (y la carpeta de spam) para confirmar. El enlace vence en 24 horas.",
};

export async function subscribeToAlerts(_prev: SubscribeState | null, formData: FormData): Promise<SubscribeState> {
  if (!alertsEnabled()) {
    return { ok: false, message: "Las alertas por correo todavía no están activas. Mientras, usa “Pasar a mi calendario”, que ya trae recordatorios." };
  }

  const parsed = schema.safeParse({
    email: formData.get("email"),
    areas: formData.getAll("areas"),
    regions: formData.getAll("regions"),
    website: formData.get("website") ?? "",
  });
  if (!parsed.success) {
    // Si el honeypot vino lleno respondemos "ok" para no dar pistas al bot.
    if (parsed.error.issues.some((i) => i.path[0] === "website")) return GENERIC_OK;
    return { ok: false, message: "Revisa que el correo esté bien escrito." };
  }
  const { email, areas, regions } = parsed.data;

  // Límites: 30/min por IP (general) y 10/hora por correo (evita bombardear a alguien)
  const ip = await getClientIp();
  if (!(await checkLimit(writeLimiter, `alerts:${ip}`, "alertas-ip")) || !(await checkLimit(reportLimiter, `alerts:${hashToken(email)}`, "alertas-correo"))) {
    return { ok: false, message: "Demasiados intentos. Espera un momento y vuelve a intentarlo." };
  }

  const confirmToken = generateToken();
  const unsubscribeToken = generateToken();
  const supabase = db();

  // ¿Ya existe? Si está activa, solo actualizamos preferencias en silencio
  // (sin mandar correo) para no revelar nada ni permitir spam.
  const { data: existing, error: readError } = await supabase.from("alert_subscriptions").select("id, status").eq("email", email).maybeSingle();
  if (readError) {
    console.error("[alertas] error leyendo suscripción:", readError.code);
    return { ok: false, message: "No pudimos guardar tu suscripción. Inténtalo más tarde." };
  }

  if (existing?.status === "active") {
    await supabase.from("alert_subscriptions").update({ areas, regions }).eq("id", existing.id);
    return GENERIC_OK;
  }

  const row = {
    email,
    areas,
    regions,
    status: "pending" as const,
    confirm_token_hash: hashToken(confirmToken),
    confirm_expires_at: new Date(Date.now() + CONFIRM_TTL_MS).toISOString(),
    unsubscribe_token_hash: hashToken(unsubscribeToken),
  };
  const { error } = existing
    ? await supabase.from("alert_subscriptions").update(row).eq("id", existing.id)
    : await supabase.from("alert_subscriptions").insert(row);
  if (error) {
    console.error("[alertas] error guardando suscripción:", error.code);
    return { ok: false, message: "No pudimos guardar tu suscripción. Inténtalo más tarde." };
  }

  const confirmUrl = `${SITE_URL}/api/alertas/confirmar?token=${encodeURIComponent(confirmToken)}`;
  const sent = await sendEmail(email, confirmationEmail(confirmUrl));
  if (!sent) return { ok: false, message: "No pudimos enviar el correo de confirmación. Inténtalo más tarde." };
  return GENERIC_OK;
}
