// =====================================================================
// /calendario.ics — todas las fechas de cierre próximas en un archivo.
// También sirve como "suscripción": en Google Calendar → "Desde URL"
// se pega esta dirección y el calendario se actualiza solo.
// =====================================================================
import { OPPORTUNITIES, SITE_URL, buildIcs, getLiveInfo } from "@/lib/catalog";

export const revalidate = 3600;

export function GET() {
  const now = new Date();
  const items = OPPORTUNITIES.filter((o) => o.openToMexicans)
    .map((opp) => ({ opp, info: getLiveInfo(opp, now) }))
    .filter((x) => x.info.effectiveDeadline && x.info.status !== "cerrada")
    .map((x) => ({ opp: x.opp, deadline: x.info.effectiveDeadline!, isEstimate: x.info.isEstimate }));
  return new Response(buildIcs(items, SITE_URL, now), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="oportunimed.ics"' },
  });
}
