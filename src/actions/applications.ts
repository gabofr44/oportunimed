"use server";
// Postulaciones del usuario. Cada acción: (1) valida entradas con zod,
// (2) verifica sesión, (3) filtra por user_id del servidor (y RLS lo
// vuelve a exigir en la base de datos), (4) limita escrituras por usuario.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { applicationStatusSchema, uuidSchema } from "@/lib/validations/actions";
import { checkLimit, writeLimiter } from "@/lib/rate-limit";

export async function applyToOpportunity(opportunityId: string) {
  const parsedId = uuidSchema.safeParse(opportunityId);
  if (!parsedId.success) return { error: "Oportunidad inválida" };
  opportunityId = parsedId.data;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be logged in to apply" };
  }

  if (!(await checkLimit(writeLimiter, user.id, "applyToOpportunity"))) {
    return { error: "Demasiadas peticiones. Intenta más tarde." };
  }

  const { data, error } = await supabase
    .from("applications")
    .insert({
      user_id: user.id,
      opportunity_id: opportunityId,
      status: "pending",
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: "You have already applied to this opportunity" };
    }
    return { error: "No se pudo registrar la postulación" };
  }

  revalidatePath("/opportunities");
  return { data, error: null };
}

export async function getUserApplications() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: [], error: "Unauthorized" };
  }

  const { data, error } = await supabase
    .from("applications")
    .select(`
      *,
      opportunities (
        title,
        institution,
        location,
        type,
        deadline
      )
    `)
    .eq("user_id", user.id)
    .order("applied_at", { ascending: false });

  if (error) {
    return { data: [], error: error.message };
  }

  return { data, error: null };
}

export async function updateApplicationStatus(
  applicationId: string,
  status: "pending" | "accepted" | "rejected" | "withdrawn"
) {
  const parsedId = uuidSchema.safeParse(applicationId);
  const parsedStatus = applicationStatusSchema.safeParse(status);
  if (!parsedId.success || !parsedStatus.success) return { error: "Datos inválidos" };
  applicationId = parsedId.data;
  status = parsedStatus.data;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Unauthorized" };
  }

  const { error } = await supabase
    .from("applications")
    .update({ status })
    .eq("id", applicationId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/opportunities");
  return { error: null };
}
