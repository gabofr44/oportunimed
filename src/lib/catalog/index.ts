// =====================================================================
// Punto de entrada del catálogo para la app (servidor y cliente)
// ---------------------------------------------------------------------
// Carga el JSON una sola vez (Next lo incluye en el build) y expone
// funciones de consulta sencillas. Las páginas se generan estáticas a
// partir de aquí, así que el sitio es rápido y no depende de Supabase.
// =====================================================================

import raw from "@/data/opportunities.json";
import type { Opportunity, Region } from "./types";

export * from "./types";
export * from "./labels";
export * from "./status";
export * from "./filters";
export * from "./match";
export * from "./calendar";

/** El catálogo completo, tipado. */
export const OPPORTUNITIES: Opportunity[] = raw as Opportunity[];

/** Índice por slug para búsquedas O(1). */
const BY_SLUG = new Map(OPPORTUNITIES.map((o) => [o.slug, o]));

export function getOpportunity(slug: string): Opportunity | undefined {
  return BY_SLUG.get(slug);
}

/** URL pública del sitio (para enlaces absolutos en calendarios y metadatos). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://oportunimed.vercel.app").replace(/\/$/, "");

/** Fecha de la revisión más reciente del catálogo (para el sello "verificado"). */
export const LAST_CHECKED = OPPORTUNITIES.reduce((max, o) => (o.checkedAt > max ? o.checkedAt : max), "");

/** Conteos por región (para el mapa y la portada). */
export function countByRegion(list: Opportunity[] = OPPORTUNITIES): Record<Region, number> {
  const out = {} as Record<Region, number>;
  for (const o of list) out[o.region] = (out[o.region] ?? 0) + 1;
  return out;
}

/** Conteos por país ISO (para pintar el mapa). */
export function countByCountry(list: Opportunity[] = OPPORTUNITIES): Record<string, number> {
  const out: Record<string, number> = {};
  for (const o of list) out[o.countryCode] = (out[o.countryCode] ?? 0) + 1;
  return out;
}

/**
 * Oportunidades "parecidas" (misma área o región y tipo) para la sección
 * "También te puede interesar" del detalle.
 */
export function relatedTo(opp: Opportunity, limit = 3): Opportunity[] {
  return OPPORTUNITIES.filter((o) => o.slug !== opp.slug && o.openToMexicans)
    .map((o) => ({
      o,
      s:
        (o.type === opp.type ? 2 : 0) +
        (o.region === opp.region ? 2 : 0) +
        o.areas.filter((a) => a !== "general" && opp.areas.includes(a)).length,
    }))
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.o);
}

/**
 * Hora actual para componentes de SERVIDOR. Estos se ejecutan una vez por
 * regeneración (cada hora por `revalidate`), así que leer el reloj aquí es
 * correcto; el componente de cliente luego usa la hora real del navegador.
 */
export function serverNow(): number {
  return Date.now();
}
