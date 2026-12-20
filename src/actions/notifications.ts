"use server";
// Preferencias de alertas y notificaciones (privadas de cada usuario).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { firstZodError, notificationPrefsSchema, uuidSchema } from "@/lib/validations/actions";
import { checkLimit, writeLimiter } from "@/lib/rate-limit";

export async function getNotificationPreferences() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: "Unauthorized" };

  const { data, error } = await supabase
    .from("notification_preferences")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  return { data, error: null };
}

export async function saveNotificationPreferences(prefs: {
  email?: string;
  types?: string[];
  fields?: string[];
  levels?: string[];
  frequency?: string;
  active?: boolean;
}) {
  // Solo se aceptan los campos conocidos (zod descarta cualquier extra,
  // p. ej. alguien intentando mandar user_id de otra persona)
  const parsed = notificationPrefsSchema.safeParse(prefs);
  if (!parsed.success) return { error: firstZodError(parsed.error) };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  if (!(await checkLimit(writeLimiter, user.id, "saveNotificationPreferences"))) {
    return { error: "Demasiadas peticiones. Intenta más tarde." };
  }

  const { error } = await supabase
    .from("notification_preferences")
    .upsert({
      ...parsed.data,
      user_id: user.id, // siempre el del servidor, después del spread
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });

  if (error) return { error: error.message };
  revalidatePath("/dashboard");
  return { error: null };
}

export async function getNotifications() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: "Unauthorized" };

  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return { data: [], error: error.message };
  return { data, error: null };
}

export async function markNotificationRead(id: string) {
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return { error: "Datos inválidos" };

  const supabase = await createClient();
  // Antes no se verificaba la sesión ni el dueño (dependía solo de RLS)
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("id", parsedId.data)
    .eq("user_id", user.id);

  if (error) return { error: error.message };
  return { error: null };
}

export async function getUnreadNotificationCount() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 0;

  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("read", false);

  return count || 0;
}
