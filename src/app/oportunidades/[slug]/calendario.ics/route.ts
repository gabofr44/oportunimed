// =====================================================================
// /oportunidades/[slug]/calendario.ics — descarga la fecha de cierre
// como archivo de calendario (con recordatorios 7 y 1 día antes).
// Se genera estática por cada oportunidad y se regenera cada hora.
// =====================================================================

import { OPPORTUNITIES, SITE_URL, buildIcs, getLiveInfo, getOpportunity } from "@/lib/catalog";

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return OPPORTUNITIES.map((o) => ({ slug: o.slug }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const opp = getOpportunity(slug);
  if (!opp) return new Response("No encontrada", { status: 404 });

  const info = getLiveInfo(opp);
  if (!info.effectiveDeadline) {
    return new Response("Esta oportunidad no tiene fecha de cierre publicada.", { status: 404 });
  }

  const ics = buildIcs([{ opp, deadline: info.effectiveDeadline, isEstimate: info.isEstimate }], SITE_URL);
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${opp.slug}.ics"`,
    },
  });
}
