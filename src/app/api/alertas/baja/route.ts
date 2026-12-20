// =====================================================================
// GET /api/alertas/baja?token=... — date de baja (borra tus datos)
// ---------------------------------------------------------------------
// El enlace viene en cada correo. Borra la fila completa: no guardamos
// tu correo después de que te das de baja.
// =====================================================================
import { NextResponse } from "next/server";
import { hashToken, isWellFormedToken } from "@/lib/alerts/core";
import { alertsEnabled, db } from "@/lib/alerts/server";
import { checkLimit, getClientIp, ratelimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const go = (estado: string) => NextResponse.redirect(new URL(`/alertas?estado=${estado}`, url.origin), 303);
  const token = url.searchParams.get("token");
  if (!alertsEnabled() || !isWellFormedToken(token)) return go("invalido");
  if (!(await checkLimit(ratelimit, `unsub:${await getClientIp()}`, "alertas-baja"))) return go("intenta-luego");

  const { error } = await db().from("alert_subscriptions").delete().eq("unsubscribe_token_hash", hashToken(token));
  return go(error ? "intenta-luego" : "baja");
}
