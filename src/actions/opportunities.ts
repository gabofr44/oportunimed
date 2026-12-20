"use server";

// Oportunidades: lecturas públicas + escrituras SOLO para administradores.
// Las lecturas validan/acotan sus parámetros (longitudes, paginación,
// comodines de búsqueda). Todas las consultas pasan por supabase-js /
// PostgREST, que usa consultas parametrizadas (no hay SQL concatenado).
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sanitize } from "@/lib/sanitization";
import { authLimiter, checkLimit, getClientIp, ratelimit } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/admin-auth";
import {
  compareIdsSchema,
  escapeLike,
  searchQuerySchema,
  uuidSchema,
} from "@/lib/validations/actions";
import {
  opportunitySchema,
  type OpportunityInput,
} from "@/lib/validations/opportunity";
import { getOpportunityStatus } from "@/types";

async function checkRateLimit(userId: string) {
  const { success } = await authLimiter.limit(userId);
  if (!success) {
    throw new Error("Too many requests. Please try again later.");
  }
}

export async function getOpportunities(filters?: {
  type?: string;
  subtype?: string;
  funding?: boolean;
  search?: string;
  level?: string;
  field?: string;
  course_level?: string;
  course_subject?: string;
  course_language?: string;
  call_status?: string;
  recommended?: boolean;
  userLevel?: string;
  userField?: string;
  page?: number;
  pageSize?: number;
}) {
  // Acotar filtros recibidos (vienen de la URL, controlada por el usuario)
  if (filters) {
    const clip = (v: unknown, max = 100) =>
      typeof v === "string" ? v.slice(0, max) : undefined;
    filters = {
      ...filters,
      type: clip(filters.type),
      subtype: clip(filters.subtype),
      search: clip(filters.search, 200),
      level: clip(filters.level),
      field: clip(filters.field),
      course_level: clip(filters.course_level),
      course_subject: clip(filters.course_subject),
      course_language: clip(filters.course_language),
      call_status: clip(filters.call_status),
      userLevel: clip(filters.userLevel),
      userField: clip(filters.userField),
      page: Number.isFinite(filters.page) ? Math.min(Math.max(1, Math.floor(filters.page as number)), 10_000) : undefined,
      pageSize: Number.isFinite(filters.pageSize) ? Math.min(Math.max(1, Math.floor(filters.pageSize as number)), 100) : undefined,
    };
  }

  const supabase = await createClient();

  let query = supabase
    .from("opportunities")
    .select("*", { count: "exact" })
    .order("deadline", { ascending: true });

  if (filters?.type && filters.type !== "all") {
    query = query.eq("type", filters.type);
  }

  if (filters?.subtype && filters.subtype !== "all") {
    query = query.eq("subtype", filters.subtype);
  }

  if (filters?.funding) {
    query = query.eq("funding", true);
  }

  if (filters?.level && filters.level !== "all") {
    query = query.contains("educational_level", [filters.level]);
  }

  if (filters?.field && filters.field !== "all") {
    query = query.eq("educational_field", filters.field);
  }

  if (filters?.course_level && filters.course_level !== "all") {
    query = query.eq("course_level", filters.course_level);
  }

  if (filters?.course_subject && filters.course_subject !== "all") {
    query = query.eq("course_subject", filters.course_subject);
  }

  if (filters?.course_language && filters.course_language !== "all") {
    query = query.eq("course_language", filters.course_language);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Error fetching opportunities:", error);
    return { data: [], count: 0, page: filters?.page || 1, pageSize: filters?.pageSize || 24, totalPages: 1, error: error.message };
  }

  let results = data || [];

  // Smart search: search across ALL fields and rank by relevance
  if (filters?.search && filters.search.trim()) {
    const searchLower = filters.search.toLowerCase().trim();
    const searchTerms = searchLower.split(/\s+/).filter(t => t.length > 1);

    results = results
      .map(opp => {
        let score = 0;
        const titleLower = opp.title?.toLowerCase() || '';
        const institutionLower = opp.institution?.toLowerCase() || '';
        const locationLower = opp.location?.toLowerCase() || '';
        const descriptionLower = opp.description?.toLowerCase() || '';
        const linkLower = opp.link?.toLowerCase() || '';
        const tagsLower = (opp.tags || []).map((t: string) => t.toLowerCase()).join(' ');

        // Exact match in title = highest score
        if (titleLower.includes(searchLower)) score += 100;

        // Search each term separately
        for (const term of searchTerms) {
          // Title matches (highest priority)
          if (titleLower.includes(term)) score += 50;
          // Institution matches
          if (institutionLower.includes(term)) score += 30;
          // Location matches
          if (locationLower.includes(term)) score += 25;
          // Description matches
          if (descriptionLower.includes(term)) score += 20;
          // Tags match
          if (tagsLower.includes(term)) score += 15;
          // Link matches
          if (linkLower.includes(term)) score += 10;
        }

        return { ...opp, _score: score };
      })
      .filter(opp => opp._score > 0)
      .sort((a, b) => b._score - a._score);
  }

  // Sort by recommendation match (user profile)
  if (filters?.recommended && (filters.userLevel || filters.userField)) {
    results = results.sort((a, b) => {
      let scoreA = 0, scoreB = 0;
      if (filters.userLevel && a.educational_level?.includes(filters.userLevel)) scoreA += 2;
      if (filters.userField && a.educational_field === filters.userField) scoreA += 1;
      if (filters.userLevel && b.educational_level?.includes(filters.userLevel)) scoreB += 2;
      if (filters.userField && b.educational_field === filters.userField) scoreB += 1;
      return scoreB - scoreA;
    });
  }

  // Filter by call status (activa, por_salir, pasada)
  if (filters?.call_status && filters.call_status !== "all") {
    const now = new Date();
    results = results.filter(opp => {
      const status = getOpportunityStatus(opp.deadline, opp.call_frequency);
      return status === filters.call_status;
    });
  }

  const totalCount = results.length;
  const pageSize = filters?.pageSize || 24;
  const page = Math.max(1, filters?.page || 1);
  const start = (page - 1) * pageSize;
  const paginated = results.slice(start, start + pageSize);

  return {
    data: paginated,
    count: totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    error: null,
  };
}

export async function getOpportunityStats() {
  const supabase = await createClient();

  const { count: total } = await supabase
    .from("opportunities")
    .select("*", { count: "exact", head: true });

  const { data: locations } = await supabase
    .from("opportunities")
    .select("location");

  const { data: fields } = await supabase
    .from("opportunities")
    .select("educational_field");

  const uniqueLocations = new Set((locations || []).map((l: { location: string }) => l.location?.trim()).filter(Boolean));
  const uniqueFields = new Set((fields || []).map((f: { educational_field: string | null }) => f.educational_field?.trim()).filter(Boolean));

  return {
    total: total || 0,
    countries: uniqueLocations.size,
    types: uniqueFields.size,
  };
}

export async function getOpportunitiesByCountry(country: string) {
  if (typeof country !== "string" || !country.trim()) return { data: [], error: null };
  const safeCountry = escapeLike(country.trim().slice(0, 100));
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .ilike("location", `%${safeCountry}%`)
    .order("deadline", { ascending: true });

  if (error) {
    console.error("Error fetching opportunities by country:", error);
    return { data: [], error: error.message };
  }

  return { data, error: null };
}

export async function getFeaturedOpportunities() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .eq("is_featured", true)
    .gte("deadline", new Date().toISOString())
    .order("deadline", { ascending: true })
    .limit(6);

  if (error) {
    console.error("Error fetching featured opportunities:", error);
    return { data: [], error: error.message };
  }

  return { data, error: null };
}

export async function getOpportunityById(id: string) {
  // Un id que no es UUID nunca existe: evitamos la consulta (y el error de BD)
  if (!uuidSchema.safeParse(id).success) {
    return { data: null, error: "Not found" };
  }
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

export async function createOpportunity(input: OpportunityInput) {
  const parsed = opportunitySchema.safeParse(input);

  if (!parsed.success) {
    return { data: null, error: parsed.error.flatten().fieldErrors };
  }

  // Solo administradores pueden crear oportunidades (antes: cualquier
  // usuario autenticado, gracias a la política abierta de la migración 004)
  let supabase;
  try {
    supabase = await requireAdmin();
  } catch {
    return { data: null, error: { auth: ["Unauthorized"] } };
  }

  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  try {
    await checkRateLimit(user?.id || (await getClientIp()));
  } catch (e) {
    return { data: null, error: { auth: [(e as Error).message] } };
  }

  const sanitizedData = {
    ...parsed.data,
    title: sanitize(parsed.data.title),
    institution: sanitize(parsed.data.institution),
    location: sanitize(parsed.data.location),
    description: parsed.data.description
      ? sanitize(parsed.data.description)
      : undefined,
  };

  const { data, error } = await supabase
    .from("opportunities")
    .insert({
      ...sanitizedData,
      created_by: user?.id || null,
    })
    .select()
    .single();

  if (error) {
    return { data: null, error: { db: [error.message] } };
  }

  revalidatePath("/opportunities");
  return { data, error: null };
}

export async function updateOpportunity(id: string, input: Partial<OpportunityInput>) {
  // Solo administradores; se valida el id y los campos con el esquema zod
  let supabase;
  try {
    supabase = await requireAdmin();
  } catch {
    return { data: null, error: { auth: ["Unauthorized"] } };
  }
  const parsedId = uuidSchema.safeParse(id);
  const parsedInput = opportunitySchema.partial().safeParse(input);
  if (!parsedId.success || !parsedInput.success) {
    return { data: null, error: { validation: ["Datos inválidos"] } };
  }
  id = parsedId.data;
  input = parsedInput.data;

  const sanitizedInput: Record<string, unknown> = { ...input };
  if (input.title) sanitizedInput.title = sanitize(input.title);
  if (input.institution) sanitizedInput.institution = sanitize(input.institution);
  if (input.location) sanitizedInput.location = sanitize(input.location);
  if (input.description) sanitizedInput.description = sanitize(input.description);

  const { data, error } = await supabase
    .from("opportunities")
    .update(sanitizedInput)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return { data: null, error: { db: [error.message] } };
  }

  revalidatePath("/opportunities");
  return { data, error: null };
}

export async function deleteOpportunity(id: string) {
  let supabase;
  try {
    supabase = await requireAdmin();
  } catch {
    return { error: "Unauthorized" };
  }
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return { error: "Datos inválidos" };

  const { error } = await supabase
    .from("opportunities")
    .delete()
    .eq("id", parsedId.data);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/opportunities");
  return { error: null };
}

export async function searchTitleSuggestions(query: string) {
  const parsed = searchQuerySchema.safeParse(query);
  if (!parsed.success) return [];

  // Se llama en cada tecla: límite por IP para evitar abuso
  if (!(await checkLimit(ratelimit, await getClientIp(), "searchTitleSuggestions"))) return [];

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("opportunities")
    .select("id, title, type, location")
    .ilike("title", `%${escapeLike(parsed.data)}%`)
    .order("title")
    .limit(6);

  if (error) return [];
  return data || [];
}

export async function getOpportunitiesByIds(ids: string[]) {
  if (!Array.isArray(ids) || ids.length === 0) return { data: [], error: null };
  // Solo UUIDs válidos y como máximo 10 (el comparador usa pocos)
  ids = ids.filter((id) => uuidSchema.safeParse(id).success).slice(0, 10);
  if (!compareIdsSchema.safeParse(ids).success || ids.length === 0) {
    return { data: [], error: null };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .in("id", ids);

  if (error) return { data: [], error: error.message };

  // Preserve the order the ids were requested in
  const byId = new Map((data || []).map((o) => [o.id, o]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

  return { data: ordered, error: null };
}