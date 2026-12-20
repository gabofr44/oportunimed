// =====================================================================
// Versión "ligera" de una oportunidad para mandar al navegador
// ---------------------------------------------------------------------
// El catálogo completo pesa ~260 KB (requisitos, notas, fuentes...).
// Para el explorador y las listas solo necesitamos lo que se ve en la
// "entrada". Recortamos el resto para que la página cargue rápido en
// datos móviles. Los campos grandes se dejan vacíos (no undefined) para
// que las funciones de filtros/match sigan funcionando igual.
// =====================================================================

import type { Opportunity } from "./types.ts";

export type LiteOpportunity = Opportunity;

export function toLite(o: Opportunity): LiteOpportunity {
  return {
    ...o,
    // Resumen recortado a ~180 caracteres (sin cortar palabras a la mitad)
    summary: o.summary.length > 180 ? o.summary.slice(0, o.summary.lastIndexOf(" ", 177)) + "…" : o.summary,
    eligibility: "",
    benefits: "",
    requirements: [],
    deadlineNote: "",
    source: "",
    duration: o.duration,
  };
}
