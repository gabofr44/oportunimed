// =====================================================================
// src/lib/validations/actions.ts
// ---------------------------------------------------------------------
// Esquemas zod para validar EN EL SERVIDOR todo lo que reciben las
// Server Actions y los Route Handlers.
//
// ¿Por qué? Una Server Action es, en el fondo, un endpoint HTTP POST
// público: aunque la interfaz solo mande datos "bonitos", un atacante
// puede llamarla con cualquier cosa (objetos gigantes, tipos erróneos,
// campos extra como role: "admin"...). La validación del cliente es solo
// comodidad; la del servidor es la que protege.
//
// Los límites de tamaño son generosos para no romper usos legítimos.
// =====================================================================
import { z } from "zod";
import { isSafeHref, safeExternalUrl } from "@/lib/security/url";

// ---------------------------------------------------------------------
// Básicos
// ---------------------------------------------------------------------
/** Identificador UUID (ids de oportunidades, reportes, etc.) */
export const uuidSchema = z.string().uuid("Identificador inválido");

/** Texto corto genérico */
const shortText = (max: number) => z.string().trim().max(max);

/** Valores permitidos (coinciden con la base de datos / la interfaz) */
export const OPPORTUNITY_TYPES = [
  "scholarship",
  "research",
  "internship",
  "internado_ss",
  "course",
  "event",
] as const;

export const EDUCATIONAL_LEVELS = [
  "secundaria",
  "preparatoria",
  "universidad",
  "posgrado",
  "profesional",
] as const;

export const EDUCATIONAL_FIELDS = [
  "general",
  "ciencias_salud",
  "ciencias",
  "ingenieria",
  "tecnologia",
  "administracion",
  "humanidades",
  "derecho",
  "educacion",
  "artes",
] as const;

// ---------------------------------------------------------------------
// Checklists
// ---------------------------------------------------------------------
export const checklistItemsSchema = z
  .array(
    z.object({
      id: shortText(64).min(1),
      label: shortText(300).min(1),
      done: z.boolean(),
    })
  )
  .max(50, "Demasiados elementos en la lista");

// ---------------------------------------------------------------------
// Aplicaciones
// ---------------------------------------------------------------------
export const applicationStatusSchema = z.enum(["pending", "accepted", "rejected", "withdrawn"]);

// ---------------------------------------------------------------------
// Reporte de link roto
// ---------------------------------------------------------------------
export const linkReportSchema = z.object({
  opportunityId: uuidSchema,
  note: shortText(1000).optional(),
});

// ---------------------------------------------------------------------
// Preferencias de notificación (página /dashboard/alertas)
// ---------------------------------------------------------------------
export const notificationPrefsSchema = z.object({
  // Correo opcional; si viene, debe ser un correo válido
  email: z.string().trim().email("Correo inválido").max(254).optional(),
  types: z.array(z.enum(OPPORTUNITY_TYPES)).max(OPPORTUNITY_TYPES.length).optional(),
  fields: z.array(shortText(64)).max(30).optional(),
  levels: z.array(z.enum(EDUCATIONAL_LEVELS)).max(EDUCATIONAL_LEVELS.length).optional(),
  frequency: shortText(32).optional(),
  active: z.boolean().optional(),
});

// ---------------------------------------------------------------------
// Perfil
// ---------------------------------------------------------------------
/** Campos editables del perfil (NUNCA role, id, etc.) */
export const profileUpdateSchema = z.object({
  full_name: shortText(120).nullable().optional(),
  bio: shortText(1000).nullable().optional(),
  country: shortText(80).nullable().optional(),
  university: shortText(160).nullable().optional(),
  educational_level: shortText(40).nullable().optional(),
  educational_field: shortText(60).nullable().optional(),
});

/** Listas de intereses / metas */
export const stringListSchema = z.array(shortText(100).min(1)).max(30);

/** Cuerpo de POST /api/onboarding */
export const onboardingSchema = z.object({
  educational_level: shortText(40).nullable().optional(),
  educational_field: shortText(60).nullable().optional(),
  interests: stringListSchema.optional(),
  goals: stringListSchema.optional(),
  preferred_types: z.array(shortText(40)).max(20).optional(),
});

// ---------------------------------------------------------------------
// Panel de administración
// ---------------------------------------------------------------------
/** Enlace externo: vacío o http(s). Bloquea "javascript:" y similares. */
const externalLink = z
  .string()
  .trim()
  .max(2048)
  .optional()
  .refine((v) => !v || safeExternalUrl(v) !== null, {
    message: "El enlace debe empezar con http:// o https://",
  });

export const adminOpportunitySchema = z.object({
  title: shortText(300).min(1, "El título es obligatorio"),
  institution: shortText(300),
  location: shortText(200).min(1, "La ubicación es obligatoria"),
  type: z.enum(OPPORTUNITY_TYPES),
  subtype: shortText(64).optional(),
  funding: z.boolean(),
  deadline: z
    .string()
    .trim()
    .max(40)
    .refine((v) => !isNaN(Date.parse(v)), { message: "Fecha inválida" }),
  description: z.string().max(10_000).optional(),
  link: externalLink,
  tags: z.array(shortText(60)).max(30),
  is_featured: z.boolean(),
});

export type AdminOpportunityInput = z.infer<typeof adminOpportunitySchema>;

/** Clave de site_content (p. ej. "hero_headline") */
export const siteContentKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9_.-]+$/, "Clave inválida");

export const siteContentValueSchema = z.string().max(10_000);

/**
 * Contenido JSON de una sección de página. Se limita el tamaño total y
 * se revisa que los campos de enlace (claves que terminan en link/href)
 * no contengan "javascript:" u otros esquemas peligrosos.
 */
export const pageSectionContentSchema = z
  .record(z.string(), z.unknown())
  .refine((obj) => JSON.stringify(obj).length <= 200_000, {
    message: "El contenido es demasiado grande",
  })
  .refine((obj) => allLinksSafe(obj), {
    message: "Hay un enlace no permitido (usa rutas internas o http/https)",
  });

/** Recorre el JSON y valida todos los valores de claves tipo link/href. */
function allLinksSafe(value: unknown, depth = 0): boolean {
  if (depth > 10) return false; // anidamiento absurdo: rechazar
  if (Array.isArray(value)) return value.every((v) => allLinksSafe(v, depth + 1));
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/(link|href|url)$/i.test(k) && typeof v === "string" && !isSafeHref(v)) {
        return false;
      }
      if (!allLinksSafe(v, depth + 1)) return false;
    }
  }
  return true;
}

/** Lista de ids para reordenar secciones */
export const idListSchema = z.array(uuidSchema).max(200);

/** Lista de ids para el comparador (máx. pocos elementos) */
export const compareIdsSchema = z.array(uuidSchema).max(10);

/** Texto de búsqueda para autocompletado */
export const searchQuerySchema = z.string().trim().min(2).max(100);

/**
 * Escapa los comodines de LIKE/ILIKE (% y _) para que un texto del
 * usuario se busque literalmente. (La consulta ya es parametrizada por
 * PostgREST; esto solo evita búsquedas "comodín" costosas o inesperadas.)
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Convierte el primer error de zod en un mensaje legible en español. */
export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message || "Datos inválidos";
}
