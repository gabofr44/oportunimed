// =====================================================================
// Filtros y búsqueda del explorador de oportunidades
// ---------------------------------------------------------------------
// Todo se filtra en memoria: el catálogo pesa poco (~130 entradas) y así
// la búsqueda es instantánea, funciona sin servidor y no depende de la
// base de datos. Los filtros se guardan en la URL (?region=asia&tipo=beca)
// para que se puedan compartir y el botón "atrás" funcione.
// =====================================================================

import type { Area, Funding, Level, Opportunity, OpportunityType, Region } from "./types.ts";
import { compareByDeadline, getLiveInfo, isActionable, type LiveInfo } from "./status.ts";

export interface Filters {
  q: string;
  regions: Region[];
  types: OpportunityType[];
  areas: Area[];
  levels: Level[];
  funding: Funding[];
  /** "abiertas" = solo a las que se puede aplicar ya. */
  status: "todas" | "abiertas" | "cierran_pronto";
  /** Ocultar las que no aceptan mexicanos (por defecto sí se ocultan). */
  onlyMexicans: boolean;
  /** Orden: por fecha de cierre (default) o por match con el perfil. */
  sort: "cierre" | "match" | "az";
}

export const EMPTY_FILTERS: Filters = {
  q: "",
  regions: [],
  types: [],
  areas: [],
  levels: [],
  funding: [],
  status: "todas",
  onlyMexicans: true,
  sort: "cierre",
};

/**
 * Quita acentos y pasa a minúsculas, para que "investigacion" encuentre
 * "Investigación" y "japon" encuentre "Japón".
 */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Puntaje de relevancia de la búsqueda de texto. 0 = no coincide.
 * Cada palabra de la búsqueda debe aparecer en algún campo (búsqueda "Y"),
 * y pesa más si aparece en el título o la institución.
 */
export function searchScore(opp: Opportunity, q: string, extra = ""): number {
  const terms = normalize(q).split(/\s+/).filter((t) => t.length > 1);
  if (terms.length === 0) return 1;
  const title = normalize(`${opp.title} ${opp.originalTitle ?? ""}`);
  const org = normalize(opp.organization);
  const rest = normalize(`${opp.summary} ${opp.eligibility} ${opp.city ?? ""} ${extra}`);
  let score = 0;
  for (const t of terms) {
    if (title.includes(t)) score += 10;
    else if (org.includes(t)) score += 6;
    else if (rest.includes(t)) score += 2;
    else return 0; // una palabra que no aparece en ningún lado descarta la oportunidad
  }
  return score;
}

/** ¿La lista `value` tiene algo en común con `selected`? (vacío = todo pasa) */
function intersects<T>(value: T[], selected: T[]): boolean {
  return selected.length === 0 || value.some((v) => selected.includes(v));
}

export interface FilteredItem {
  opp: Opportunity;
  info: LiveInfo;
  score: number;
}

/**
 * Aplica los filtros y devuelve la lista ordenada.
 * @param countryNameOf función para buscar también por nombre de país
 *        (se inyecta para no acoplar este módulo a Intl).
 */
export function applyFilters(
  all: Opportunity[],
  f: Filters,
  now: Date = new Date(),
  countryNameOf: (code: string) => string = () => "",
  matchOf?: (opp: Opportunity) => number,
): FilteredItem[] {
  const items: FilteredItem[] = [];
  for (const opp of all) {
    if (f.onlyMexicans && !opp.openToMexicans) continue;
    if (f.regions.length && !f.regions.includes(opp.region)) continue;
    if (f.types.length && !f.types.includes(opp.type)) continue;
    if (!intersects(opp.areas, f.areas)) continue;
    if (!intersects(opp.levels, f.levels)) continue;
    if (f.funding.length && !f.funding.includes(opp.funding)) continue;

    const info = getLiveInfo(opp, now);
    if (f.status === "abiertas" && !isActionable(info)) continue;
    if (f.status === "cierran_pronto" && !(info.urgency === "alta" || info.urgency === "media")) continue;

    const score = searchScore(opp, f.q, countryNameOf(opp.countryCode));
    if (score === 0) continue;
    items.push({ opp, info, score });
  }

  if (f.q.trim()) {
    // Con búsqueda de texto, primero lo más relevante.
    items.sort((a, b) => b.score - a.score || compareByDeadline(a.info, b.info));
  } else if (f.sort === "match" && matchOf) {
    items.sort((a, b) => matchOf(b.opp) - matchOf(a.opp) || compareByDeadline(a.info, b.info));
  } else if (f.sort === "az") {
    items.sort((a, b) => a.opp.title.localeCompare(b.opp.title, "es"));
  } else {
    items.sort((a, b) => compareByDeadline(a.info, b.info));
  }
  return items;
}

// ---------------------------------------------------------------------
// Lectura/escritura de filtros en la URL
// ---------------------------------------------------------------------
// Nombres de parámetro en español y cortos: ?q=&region=&tipo=&area=&nivel=&fondos=&estado=&orden=&todas=1

/** Lista separada por comas, filtrada contra los valores permitidos. */
function parseList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is T => (allowed as readonly string[]).includes(s));
}

export const ALL_REGIONS = ["mexico", "norteamerica", "latam", "europa", "asia", "oceania", "africa", "medio_oriente", "global"] as const;
export const ALL_TYPES = ["beca", "investigacion", "pasantia", "rotacion_clinica", "intercambio", "curso_verano", "congreso", "competencia", "voluntariado"] as const;
export const ALL_AREAS = ["medicina", "salud_publica", "ciencias_biomedicas", "enfermeria", "odontologia", "nutricion", "psicologia", "farmacia", "stem", "general"] as const;
export const ALL_LEVELS = ["preparatoria", "licenciatura", "internado_ss", "recien_egresado", "posgrado"] as const;
export const ALL_FUNDING = ["completo", "parcial", "ninguno"] as const;

/**
 * Lee los filtros desde URLSearchParams. Cualquier valor desconocido se
 * descarta (la URL la puede escribir cualquiera, así que no confiamos en ella).
 */
export function filtersFromParams(p: URLSearchParams): Filters {
  const status = p.get("estado");
  const sort = p.get("orden");
  return {
    // Limitamos el largo de la búsqueda para evitar abusos.
    q: (p.get("q") ?? "").slice(0, 80),
    regions: parseList(p.get("region"), ALL_REGIONS),
    types: parseList(p.get("tipo"), ALL_TYPES),
    areas: parseList(p.get("area"), ALL_AREAS),
    levels: parseList(p.get("nivel"), ALL_LEVELS),
    funding: parseList(p.get("fondos"), ALL_FUNDING),
    status: status === "abiertas" || status === "cierran_pronto" ? status : "todas",
    onlyMexicans: p.get("todas") !== "1",
    sort: sort === "match" || sort === "az" ? sort : "cierre",
  };
}

/** Convierte filtros a query string (sin "?"). Omite los valores por defecto. */
export function filtersToParams(f: Filters): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.regions.length) p.set("region", f.regions.join(","));
  if (f.types.length) p.set("tipo", f.types.join(","));
  if (f.areas.length) p.set("area", f.areas.join(","));
  if (f.levels.length) p.set("nivel", f.levels.join(","));
  if (f.funding.length) p.set("fondos", f.funding.join(","));
  if (f.status !== "todas") p.set("estado", f.status);
  if (!f.onlyMexicans) p.set("todas", "1");
  if (f.sort !== "cierre") p.set("orden", f.sort);
  return p.toString();
}

/** Cuántos filtros (además del texto) están activos; para el contador del botón. */
export function activeFilterCount(f: Filters): number {
  return (
    f.regions.length +
    f.types.length +
    f.areas.length +
    f.levels.length +
    f.funding.length +
    (f.status !== "todas" ? 1 : 0) +
    (f.onlyMexicans ? 0 : 1)
  );
}
