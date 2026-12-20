// =====================================================================
// Tipos del catálogo de oportunidades
// ---------------------------------------------------------------------
// El catálogo vive en src/data/opportunities.json (versionado en git).
// Así la página NUNCA queda vacía aunque la base de datos esté pausada,
// cada cambio queda registrado en el historial y se puede revisar en un PR.
//
// IMPORTANTE: este archivo no importa nada con alias "@/" para que las
// pruebas (node --test) puedan cargarlo directamente.
// =====================================================================

/** Región geográfica a la que pertenece el país de destino. */
export type Region =
  | "mexico"
  | "norteamerica"
  | "latam"
  | "europa"
  | "asia"
  | "oceania"
  | "africa"
  | "medio_oriente"
  | "global";

/** Tipo de oportunidad (lo que el estudiante va a hacer). */
export type OpportunityType =
  | "beca"
  | "investigacion"
  | "pasantia"
  | "rotacion_clinica"
  | "intercambio"
  | "curso_verano"
  | "congreso"
  | "competencia"
  | "voluntariado";

/** Áreas académicas. "general" = abierta a cualquier carrera. */
export type Area =
  | "medicina"
  | "salud_publica"
  | "ciencias_biomedicas"
  | "enfermeria"
  | "odontologia"
  | "nutricion"
  | "psicologia"
  | "farmacia"
  | "stem"
  | "general";

/** Nivel educativo de quien puede aplicar. */
export type Level =
  | "preparatoria"
  | "licenciatura"
  | "internado_ss"
  | "recien_egresado"
  | "posgrado";

/** completo = cubre todo o es pagada; parcial = ayuda; ninguno = pagas tú. */
export type Funding = "completo" | "parcial" | "ninguno";

/**
 * Qué tan segura es la fecha de cierre:
 *  - confirmada: la leímos en la página oficial del ciclo vigente
 *  - estimada:   calculada a partir del ciclo anterior (puede cambiar)
 *  - continua:   se recibe todo el año, no hay fecha única
 */
export type DeadlineStatus = "confirmada" | "estimada" | "continua";

/** Resultado de abrir el enlace oficial la última vez que se revisó. */
export type UrlStatus = "ok" | "redirect" | "caido" | "no_verificado";

/** Una oportunidad tal como está guardada en opportunities.json. */
export interface Opportunity {
  slug: string;
  title: string;
  originalTitle: string | null;
  organization: string;
  /** ISO-3166 alfa-2. "XX" = en línea, global o varios países. */
  countryCode: string;
  city: string | null;
  region: Region;
  type: OpportunityType;
  areas: Area[];
  levels: Level[];
  funding: Funding;
  openToMexicans: boolean;
  summary: string;
  eligibility: string;
  benefits: string;
  requirements: string[];
  language: string;
  duration: string;
  cycle: "anual" | "semestral" | "continua" | "unica" | string;
  /** Fecha de apertura (YYYY-MM-DD) o null. */
  opensOn: string | null;
  /** Fecha de cierre (YYYY-MM-DD) o null si aún no se anuncia. */
  deadline: string | null;
  deadlineStatus: DeadlineStatus;
  deadlineNote: string;
  url: string;
  urlStatus: UrlStatus;
  /** Día en que se revisó el enlace y la fecha (YYYY-MM-DD). */
  checkedAt: string;
  source: string;
  /** true si la convoca una institución mexicana (p. ej. SECIHTI, COMEXUS). */
  offeredFromMexico: boolean;
}

/**
 * Estado calculado en tiempo real a partir de la fecha de hoy.
 * No se guarda en el JSON porque cambia cada día.
 */
export type LiveStatus =
  | "abierta"        // fecha confirmada en el futuro
  | "estimada"       // fecha estimada en el futuro
  | "abre_pronto"    // aún no abre (opensOn en el futuro)
  | "continua"       // se recibe todo el año
  | "por_anunciar"   // sin fecha publicada
  | "proxima_edicion"// ya cerró, pero es anual: mostramos la fecha aproximada del siguiente año
  | "cerrada";       // ya cerró y no se repite (o no sabemos)

/** Perfil del estudiante para el "match" personal (se guarda en su navegador). */
export interface StudentProfile {
  levels: Level[];
  areas: Area[];
  /** Regiones de interés. Vacío = cualquiera. */
  regions: Region[];
  /** "completo" = solo me sirven las que cubren todo. */
  fundingNeeded: "completo" | "parcial" | "cualquiera";
  /** Idiomas que domina (texto libre en minúsculas: "español", "inglés"...). */
  languages: string[];
}
