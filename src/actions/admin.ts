"use server";
// =====================================================================
// src/actions/admin.ts
// ---------------------------------------------------------------------
// Server Actions del panel de administración.
//
// SEGURIDAD:
//   * Las funciones de LECTURA (get*) devuelven contenido público, el mismo
//     que cualquiera ve en el sitio; usan el cliente normal (RLS aplica).
//   * TODA función de ESCRITURA empieza con `await requireAdmin()`, que
//     verifica en el servidor que la sesión es de un administrador y
//     devuelve el cliente con permisos de escritura (service_role).
//   * Todos los parámetros se validan con zod: aunque la interfaz mande
//     datos correctos, una Server Action se puede invocar con cualquier
//     cosa desde fuera.
// =====================================================================

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { sanitize } from "@/lib/sanitization";
import { requireAdmin, getAdminContext } from "@/lib/admin-auth";
import {
  adminOpportunitySchema,
  firstZodError,
  idListSchema,
  pageSectionContentSchema,
  siteContentKeySchema,
  siteContentValueSchema,
  uuidSchema,
  type AdminOpportunityInput,
} from "@/lib/validations/actions";
import { z } from "zod";

/** Nombre de página válido para getPageSections ("home", "how-to-apply"...) */
const pageNameSchema = z.string().trim().min(1).max(50).regex(/^[a-z0-9_-]+$/);

/**
 * Ejecuta requireAdmin() y convierte el error en un objeto { error } (para
 * que la interfaz muestre el mensaje en lugar de romperse).
 */
async function adminDb() {
  try {
    return { db: await requireAdmin(), error: null as string | null };
  } catch (e) {
    return { db: null, error: (e as Error).message };
  }
}

/**
 * Forma en que la interfaz envía la oportunidad (type llega como string
 * libre desde el <select>; zod lo restringe a los valores válidos).
 */
type AdminOpportunityForm = Omit<AdminOpportunityInput, "type"> & { type: string };

/** Prepara los campos de una oportunidad ya validada para la base de datos */
function toOpportunityRow(data: AdminOpportunityInput) {
  return {
    title: sanitize(data.title),
    institution: sanitize(data.institution),
    location: sanitize(data.location),
    type: data.type,
    subtype: data.subtype ? sanitize(data.subtype) : null,
    funding: data.funding,
    deadline: data.deadline,
    description: data.description ? sanitize(data.description) : null,
    link: data.link || null,
    tags: data.tags.map((t) => sanitize(t)).filter(Boolean),
    is_featured: data.is_featured,
  };
}

// ============================================
// Site Content (key-value settings)
// ============================================

export async function getSiteContent() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_content")
    .select("*")
    .order("section");

  if (error) return { data: [], error: error.message };
  return { data, error: null };
}

export async function updateSiteContent(key: string, value: string) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { error: authError };

  const parsedKey = siteContentKeySchema.safeParse(key);
  const parsedValue = siteContentValueSchema.safeParse(value);
  if (!parsedKey.success) return { error: firstZodError(parsedKey.error) };
  if (!parsedValue.success) return { error: firstZodError(parsedValue.error) };
  key = parsedKey.data;
  const sanitized = sanitize(parsedValue.data);

  const { error } = await supabase
    .from("site_content")
    .upsert({ key, value: sanitized }, { onConflict: "key" });

  if (error) return { error: error.message };
  revalidatePath("/");
  revalidatePath("/admin");
  return { error: null };
}

// ============================================
// Opportunities (admin)
// ============================================

export async function getAllOpportunities() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return { data: [], error: error.message };
  return { data, error: null };
}

export async function adminCreateOpportunity(data: AdminOpportunityForm) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { data: null, error: authError };

  const parsed = adminOpportunitySchema.safeParse(data);
  if (!parsed.success) return { data: null, error: firstZodError(parsed.error) };

  // created_by: id del admin si entró con su cuenta de Supabase
  const { userId } = await getAdminContext();

  const { data: created, error } = await supabase
    .from("opportunities")
    .insert({ ...toOpportunityRow(parsed.data), created_by: userId })
    .select()
    .single();

  if (error) return { data: null, error: error.message };
  revalidatePath("/opportunities");
  revalidatePath("/");
  return { data: created, error: null };
}

export async function adminUpdateOpportunity(id: string, data: AdminOpportunityForm) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { error: authError };

  const parsedId = uuidSchema.safeParse(id);
  const parsed = adminOpportunitySchema.safeParse(data);
  if (!parsedId.success) return { error: firstZodError(parsedId.error) };
  if (!parsed.success) return { error: firstZodError(parsed.error) };

  const { error } = await supabase
    .from("opportunities")
    .update(toOpportunityRow(parsed.data))
    .eq("id", parsedId.data);

  if (error) return { error: error.message };
  revalidatePath("/opportunities");
  revalidatePath("/");
  return { error: null };
}

export async function adminDeleteOpportunity(id: string) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { error: authError };
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return { error: firstZodError(parsedId.error) };

  const { error } = await supabase.from("opportunities").delete().eq("id", parsedId.data);

  if (error) return { error: error.message };
  revalidatePath("/opportunities");
  revalidatePath("/");
  return { error: null };
}

export async function markOpportunityVerified(id: string) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { error: authError };
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return { error: firstZodError(parsedId.error) };

  const { error } = await supabase
    .from("opportunities")
    .update({ last_verified_at: new Date().toISOString() })
    .eq("id", parsedId.data);

  if (error) return { error: error.message };
  revalidatePath("/opportunities");
  return { error: null };
}

// ============================================
// Page Sections
// ============================================

export async function getAllPageSections() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("page_sections")
    .select("*")
    .order("page")
    .order("sort_order");

  if (error) return { data: [], error: error.message };
  return { data, error: null };
}

export async function getPageSections(page: string = "home") {
  const parsedPage = pageNameSchema.safeParse(page);
  if (!parsedPage.success) return { data: [], error: "Página inválida" };
  page = parsedPage.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("page_sections")
    .select("*")
    .eq("page", page)
    .order("sort_order");

  if (error) return { data: [], error: error.message };
  return { data, error: null };
}

export async function updatePageSection(
  id: string,
  content: Record<string, unknown>,
  title?: string
) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { error: authError };

  const parsedId = uuidSchema.safeParse(id);
  const parsedContent = pageSectionContentSchema.safeParse(content);
  const parsedTitle = z.string().trim().max(200).optional().safeParse(title);
  if (!parsedId.success) return { error: firstZodError(parsedId.error) };
  if (!parsedContent.success) return { error: firstZodError(parsedContent.error) };
  if (!parsedTitle.success) return { error: firstZodError(parsedTitle.error) };

  const update: Record<string, unknown> = { content: parsedContent.data };
  if (parsedTitle.data) update.title = sanitize(parsedTitle.data);

  const { error } = await supabase
    .from("page_sections")
    .update(update)
    .eq("id", parsedId.data);

  if (error) return { error: error.message };
  revalidatePath("/");
  revalidatePath("/admin");
  return { error: null };
}

export async function updateSectionVisibility(id: string, visible: boolean) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { error: authError };
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success || typeof visible !== "boolean") return { error: "Datos inválidos" };

  const { error } = await supabase
    .from("page_sections")
    .update({ visible })
    .eq("id", parsedId.data);

  if (error) return { error: error.message };
  revalidatePath("/");
  return { error: null };
}

export async function reorderSections(ids: string[]) {
  const { db: supabase, error: authError } = await adminDb();
  if (!supabase) return { error: authError };
  const parsedIds = idListSchema.safeParse(ids);
  if (!parsedIds.success) return { error: firstZodError(parsedIds.error) };

  const updates = parsedIds.data.map((id, index) =>
    supabase
      .from("page_sections")
      .update({ sort_order: index + 1 })
      .eq("id", id)
  );

  await Promise.all(updates);
  revalidatePath("/");
  return { error: null };
}
