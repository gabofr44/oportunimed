// =====================================================================
// Etiquetas en español y metadatos visuales del catálogo
// ---------------------------------------------------------------------
// Un solo lugar para traducir los valores internos ("rotacion_clinica")
// a texto que ve el usuario ("Rotación clínica"). Si agregas un valor
// nuevo en types.ts, agrégalo también aquí (TypeScript te avisará porque
// los objetos están tipados con Record<...>).
// =====================================================================

import type { Area, Funding, Level, OpportunityType, Region } from "./types.ts";

export const TYPE_LABEL: Record<OpportunityType, string> = {
  beca: "Beca",
  investigacion: "Investigación",
  pasantia: "Pasantía",
  rotacion_clinica: "Rotación clínica",
  intercambio: "Intercambio",
  curso_verano: "Curso / Escuela de verano",
  congreso: "Congreso",
  competencia: "Competencia",
  voluntariado: "Voluntariado",
};

/** Emoji corto para cada tipo; se usa en las "entradas" (boletos). */
export const TYPE_ICON: Record<OpportunityType, string> = {
  beca: "🎓",
  investigacion: "🔬",
  pasantia: "💼",
  rotacion_clinica: "🩺",
  intercambio: "✈️",
  curso_verano: "☀️",
  congreso: "🎤",
  competencia: "🏆",
  voluntariado: "🤝",
};

export const AREA_LABEL: Record<Area, string> = {
  medicina: "Medicina",
  salud_publica: "Salud pública",
  ciencias_biomedicas: "Ciencias biomédicas",
  enfermeria: "Enfermería",
  odontologia: "Odontología",
  nutricion: "Nutrición",
  psicologia: "Psicología",
  farmacia: "Farmacia",
  stem: "Ciencia y tecnología",
  general: "Cualquier carrera",
};

export const LEVEL_LABEL: Record<Level, string> = {
  preparatoria: "Preparatoria",
  licenciatura: "Licenciatura",
  internado_ss: "Internado / Servicio social",
  recien_egresado: "Recién egresado",
  posgrado: "Posgrado",
};

export const REGION_LABEL: Record<Region, string> = {
  mexico: "México",
  norteamerica: "EE. UU. y Canadá",
  latam: "Latinoamérica",
  europa: "Europa",
  asia: "Asia",
  oceania: "Oceanía",
  africa: "África",
  medio_oriente: "Medio Oriente",
  global: "Global / En línea",
};

/** Orden en que se muestran las regiones en filtros y en el mapa. */
export const REGION_ORDER: Region[] = [
  "mexico",
  "norteamerica",
  "europa",
  "asia",
  "latam",
  "oceania",
  "medio_oriente",
  "africa",
  "global",
];

export const FUNDING_LABEL: Record<Funding, string> = {
  completo: "Financiamiento completo",
  parcial: "Apoyo parcial",
  ninguno: "Autofinanciada",
};

/** Versión corta para la "entrada" (boleto). */
export const FUNDING_SHORT: Record<Funding, string> = {
  completo: "Cubre todo",
  parcial: "Apoyo parcial",
  ninguno: "Pagas tú",
};

/**
 * Nombre en español de un país a partir de su código ISO.
 * Usamos Intl.DisplayNames (incluido en el navegador y en Node), así no
 * mantenemos una tabla de 250 países a mano.
 */
export function countryName(code: string): string {
  if (!code || code === "XX") return "Global / En línea";
  try {
    const dn = new Intl.DisplayNames(["es"], { type: "region" });
    return dn.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/**
 * Bandera emoji a partir del código ISO (las banderas emoji son dos
 * "letras indicadoras regionales" Unicode). "XX" devuelve un globo.
 */
export function countryFlag(code: string): string {
  if (!code || code.length !== 2 || code === "XX") return "🌐";
  const base = 0x1f1e6; // "🇦"
  const chars = code
    .toUpperCase()
    .split("")
    .map((c) => String.fromCodePoint(base + c.charCodeAt(0) - 65));
  return chars.join("");
}
