// =====================================================================
// "Match personal": qué tan bien encaja una oportunidad con tu perfil
// ---------------------------------------------------------------------
// El perfil (nivel, áreas, regiones, idiomas, financiamiento) lo llena el
// estudiante UNA vez y se guarda solo en su navegador (localStorage):
// no se manda a ningún servidor. Con él calculamos un puntaje de 0 a 100.
//
// Pesos (suman 100):
//   - Nivel educativo ......... 35  (si no coincide, casi no te sirve)
//   - Área / carrera .......... 30  ("Cualquier carrera" cuenta la mitad)
//   - Región de interés ....... 15  (si no elegiste regiones, cuenta completo)
//   - Financiamiento .......... 10
//   - Idioma .................. 10
// Reglas extra:
//   - Si la oportunidad no acepta mexicanos, el máximo es 15.
//   - Si ya cerró y no se repite, el máximo es 20.
// =====================================================================

import type { Opportunity, StudentProfile } from "./types.ts";
import { ALL_AREAS, ALL_LEVELS, ALL_REGIONS, normalize } from "./filters.ts";
import { getLiveInfo } from "./status.ts";

export const EMPTY_PROFILE: StudentProfile = {
  levels: [],
  areas: [],
  regions: [],
  fundingNeeded: "cualquiera",
  languages: ["español"],
};

/** ¿El perfil tiene lo mínimo para calcular un match útil? */
export function isProfileComplete(p: StudentProfile | null | undefined): p is StudentProfile {
  return !!p && p.levels.length > 0 && p.areas.length > 0;
}

/** Nombres alternativos de idiomas para comparar texto libre. */
const LANGUAGE_ALIASES: Record<string, string[]> = {
  español: ["espanol", "spanish"],
  inglés: ["ingles", "english"],
  francés: ["frances", "french"],
  alemán: ["aleman", "german"],
  japonés: ["japones", "japanese"],
  chino: ["mandarin", "chinese"],
  coreano: ["korean"],
  portugués: ["portugues", "portuguese"],
  italiano: ["italian"],
};

/**
 * ¿El estudiante habla el idioma que pide la oportunidad?
 * Si el campo dice "según el país" o algo ambiguo, lo damos por bueno.
 */
function languageFits(oppLanguage: string, spoken: string[]): boolean {
  const lang = normalize(oppLanguage);
  const known = Object.keys(LANGUAGE_ALIASES);
  // ¿La oportunidad menciona algún idioma conocido?
  const mentioned = known.filter((k) => [k, ...LANGUAGE_ALIASES[k]].some((alias) => lang.includes(normalize(alias))));
  if (mentioned.length === 0) return true; // ambiguo → no penalizamos
  const spokenNorm = spoken.map(normalize);
  return mentioned.some((k) => [k, ...LANGUAGE_ALIASES[k]].some((alias) => spokenNorm.includes(normalize(alias))));
}

/** Detalle del match, para explicar al usuario por qué salió ese número. */
export interface MatchBreakdown {
  score: number;
  reasons: string[];
  /** Lo que no encaja (para mostrarlo con honestidad). */
  misses: string[];
}

export function matchBreakdown(opp: Opportunity, profile: StudentProfile, now: Date = new Date()): MatchBreakdown {
  const reasons: string[] = [];
  const misses: string[] = [];
  let score = 0;

  // Nivel educativo
  if (opp.levels.some((l) => profile.levels.includes(l))) {
    score += 35;
    reasons.push("Es para tu nivel");
  } else {
    misses.push("No es para tu nivel actual");
  }

  // Área
  if (opp.areas.some((a) => a !== "general" && profile.areas.includes(a))) {
    score += 30;
    reasons.push("Es de tu área");
  } else if (opp.areas.includes("general")) {
    score += 15;
    reasons.push("Abierta a cualquier carrera");
  } else {
    misses.push("Es de otra área");
  }

  // Región
  if (profile.regions.length === 0 || profile.regions.includes(opp.region)) {
    score += 15;
    if (profile.regions.length) reasons.push("En una región que te interesa");
  } else {
    misses.push("Fuera de las regiones que elegiste");
  }

  // Financiamiento
  const fundingOk =
    profile.fundingNeeded === "cualquiera" ||
    (profile.fundingNeeded === "parcial" && opp.funding !== "ninguno") ||
    (profile.fundingNeeded === "completo" && opp.funding === "completo");
  if (fundingOk) {
    score += 10;
    if (opp.funding === "completo") reasons.push("Cubre los gastos");
  } else {
    misses.push("No cubre lo que necesitas");
  }

  // Idioma
  if (languageFits(opp.language, profile.languages)) {
    score += 10;
  } else {
    misses.push(`Pide ${opp.language}`);
  }

  // Topes
  if (!opp.openToMexicans) {
    score = Math.min(score, 15);
    misses.unshift("No acepta estudiantes mexicanos");
  }
  const info = getLiveInfo(opp, now);
  if (info.status === "cerrada") {
    score = Math.min(score, 20);
    misses.unshift("Ya cerró");
  }

  return { score, reasons, misses };
}

/** Atajo: solo el número. */
export function matchScore(opp: Opportunity, profile: StudentProfile, now: Date = new Date()): number {
  return matchBreakdown(opp, profile, now).score;
}

/**
 * Valida un perfil leído de localStorage (puede venir corrupto o
 * manipulado). Devuelve null si no tiene la forma esperada.
 */
export function parseProfile(raw: unknown): StudentProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 20) : []);
  const funding = r.fundingNeeded === "completo" || r.fundingNeeded === "parcial" ? r.fundingNeeded : "cualquiera";
  return {
    // Solo aceptamos valores conocidos: lo demás se descarta en silencio.
    levels: arr(r.levels).filter((v) => (ALL_LEVELS as readonly string[]).includes(v)) as StudentProfile["levels"],
    areas: arr(r.areas).filter((v) => (ALL_AREAS as readonly string[]).includes(v)) as StudentProfile["areas"],
    regions: arr(r.regions).filter((v) => (ALL_REGIONS as readonly string[]).includes(v)) as StudentProfile["regions"],
    fundingNeeded: funding,
    languages: arr(r.languages).length ? arr(r.languages).map((l) => l.slice(0, 30)) : ["español"],
  };
}
