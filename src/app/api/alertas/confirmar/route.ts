// =====================================================================
// GET /api/alertas/confirmar?token=... — confirma una suscripción
// ---------------------------------------------------------------------
// Busca por el HASH del token (nunca guardamos el token), revisa que no
// haya caducado, activa la suscripción y borra el token (un solo uso).
// Siempre redirige a /alertas con un estado, sin revelar detalles.
// =====================================================================
import { NextResponse } from "next/server";
import { hashToken, isExpired, isWellFormedToken } from "@/lib/alerts/core";
import { alertsEnabled, db } from "@/lib/alerts/server";
import { checkLimit, getClientIp, ratelimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const go = (estado: string) => NextResponse.redirect(new URL(`/alertas?estado=${estado}`, url.origin), 303);

  const token = url.searchParams.get("token");
  if (!alertsEnabled() || !isWellFormedToken(token)) return go("invalido");
  if (!(await checkLimit(ratelimit, `confirm:${await getClientIp()}`, "alertas-confirmar"))) return go("intenta-luego");

  const supabase = db();
  const { data } = await supabase
    .from("alert_subscriptions")
    .select("id, confirm_expires_at")
    .eq("confirm_token_hash", hashToken(token))
    .eq("status", "pending")
    .maybeSingle();
  if (!data) return go("invalido");
  if (isExpired(data.confirm_expires_at)) return go("vencido");

  const { error } = await supabase
    .from("alert_subscriptions")
    .update({ status: "active", confirmed_at: new Date().toISOString(), confirm_token_hash: null, confirm_expires_at: null })
    .eq("id", data.id);
  return go(error ? "intenta-luego" : "confirmada");
}
