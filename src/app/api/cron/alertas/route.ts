// =====================================================================
// GET /api/cron/alertas — resumen semanal por correo
// ---------------------------------------------------------------------
// Lo llama Vercel Cron (ver vercel.json) con "Authorization: Bearer
// <CRON_SECRET>". Sin secreto configurado, siempre responde 401.
// Para cada suscripción activa arma un resumen con lo que cierra en los
// próximos 21 días según sus áreas y regiones. Si no hay nada, no manda
// correo (nada de correos vacíos).
//
// Nota sobre el enlace de baja: como solo guardamos el HASH del token de
// baja, aquí generamos un token NUEVO por envío, guardamos su hash y lo
// ponemos en el correo. El enlace del correo anterior deja de servir,
// pero el del último correo siempre funciona.
// =====================================================================
import { NextResponse } from "next/server";
import { OPPORTUNITIES, SITE_URL } from "@/lib/catalog";
import { digestEmail, generateToken, hashToken, selectDigest } from "@/lib/alerts/core";
import { alertsEnabled, db, sendEmail } from "@/lib/alerts/server";
import { isAuthorizedCronRequest } from "@/lib/security/helpers";
import type { Area, Region } from "@/lib/catalog/types";

export const dynamic = "force-dynamic";
// Máximo de correos por ejecución (plan gratis de Resend: 100 al día).
const BATCH = 90;

export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  if (!alertsEnabled()) return NextResponse.json({ error: "Alertas no configuradas" }, { status: 503 });

  const supabase = db();
  // Los que llevan más tiempo sin correo van primero.
  const { data: subs, error } = await supabase
    .from("alert_subscriptions")
    .select("id, email, areas, regions")
    .eq("status", "active")
    .order("last_sent_at", { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (error) return NextResponse.json({ error: "Error de base de datos" }, { status: 500 });

  let sent = 0;
  let skipped = 0;
  for (const s of subs ?? []) {
    const items = selectDigest(OPPORTUNITIES, { areas: (s.areas ?? []) as Area[], regions: (s.regions ?? []) as Region[] });
    if (items.length === 0) {
      skipped++;
      continue;
    }
    const unsubToken = generateToken();
    const unsubscribeUrl = `${SITE_URL}/api/alertas/baja?token=${encodeURIComponent(unsubToken)}`;
    const { error: upErr } = await supabase
      .from("alert_subscriptions")
      .update({ unsubscribe_token_hash: hashToken(unsubToken), last_sent_at: new Date().toISOString() })
      .eq("id", s.id);
    if (upErr) continue;
    if (await sendEmail(s.email, digestEmail(items, SITE_URL, unsubscribeUrl), unsubscribeUrl)) sent++;
  }
  return NextResponse.json({ sent, skipped });
}
