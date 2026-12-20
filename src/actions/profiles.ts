"use server";

// Perfil del usuario. IMPORTANTE: nunca se aceptan columnas arbitrarias
// del cliente (antes updateProfileJson podía recibir cualquier objeto, por
// ejemplo { role: "admin" }). Ahora solo se escriben campos permitidos y
// validados; además la base de datos bloquea cambios de "role" con un
// trigger (migración 019).
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import type { Profile } from "@/types";
import { sanitize } from "@/lib/sanitization";
import {
  firstZodError,
  profileUpdateSchema,
  stringListSchema,
} from "@/lib/validations/actions";
import { checkLimit, writeLimiter } from "@/lib/rate-limit";

export async function getProfile() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) return null;

  return {
    email: user.email,
    ...profile,
  } as {
    email: string | undefined;
  } & Profile;
}

export async function updateProfile(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const full_name = formData.get("full_name") as string | null;
  const bio = formData.get("bio") as string | null;
  const country = formData.get("country") as string | null;
  const university = formData.get("university") as string | null;
  const educational_level = formData.get("educational_level") as string | null;
  const educational_field = formData.get("educational_field") as string | null;

  const rawUpdates: Record<string, unknown> = {};
  if (full_name !== null) rawUpdates.full_name = full_name || null;
  if (bio !== null) rawUpdates.bio = bio || null;
  if (country !== null) rawUpdates.country = country || null;
  if (university !== null) rawUpdates.university = university || null;
  if (educational_level !== null) rawUpdates.educational_level = educational_level || null;
  if (educational_field !== null) rawUpdates.educational_field = educational_field || null;

  if (Object.keys(rawUpdates).length === 0) {
    return { error: "No hay datos para actualizar" };
  }

  // Validación en el servidor (tipos y longitudes máximas)
  const parsed = profileUpdateSchema.safeParse(rawUpdates);
  if (!parsed.success) return { error: firstZodError(parsed.error) };

  // Limpieza de HTML en textos libres
  const updates: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    updates[k] = typeof v === "string" ? sanitize(v) || null : v;
  }

  if (!(await checkLimit(writeLimiter, user.id, "updateProfile"))) {
    return { error: "Demasiadas peticiones. Intenta más tarde." };
  }

  const { error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", user.id);

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

// Solo se permiten estas dos columnas en esta función interna
type ListColumn = "interests" | "goals";

async function updateProfileList(column: ListColumn, values: unknown) {
  const parsed = stringListSchema.safeParse(values);
  if (!parsed.success) return { error: firstZodError(parsed.error) };
  const data = { [column]: parsed.data.map((v) => sanitize(v)).filter(Boolean) };

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "No autenticado" };
  }

  if (!(await checkLimit(writeLimiter, user.id, "updateProfileList"))) {
    return { error: "Demasiadas peticiones. Intenta más tarde." };
  }

  const { error } = await supabase
    .from("profiles")
    .update(data)
    .eq("id", user.id);

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function updateInterests(interests: string[]) {
  return updateProfileList("interests", interests);
}

export async function updateGoals(goals: string[]) {
  return updateProfileList("goals", goals);
}
