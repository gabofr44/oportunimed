"use server";
// =====================================================================
// src/actions/link-reports.ts
// ---------------------------------------------------------------------
// Reportes de links rotos.
//   * Reportar: cualquiera (incluso sin cuenta). Se valida el id, se
//     limpia y limita la nota, y se aplica un límite por IP para evitar
//     spam. El user_id lo pone el SERVIDOR (no se acepta del cliente).
//   * Ver / resolver: solo administradores (requireAdmin + service_role).
// =====================================================================

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin-auth";
import { revalidatePath } from "next/cache";
import { sanitize } from "@/lib/sanitization";
import { checkLimit, getClientIp, reportLimiter } from "@/lib/rate-limit";
import { firstZodError, linkReportSchema, uuidSchema } from "@/lib/validations/actions";

export async function reportBrokenLink(opportunityId: string, note?: string) {
  const parsed = linkReportSchema.safeParse({ opportunityId, note });
  if (!parsed.success) return { error: firstZodError(parsed.error) };

  // Límite: 10 reportes por hora por IP
  const ip = await getClientIp();
  if (!(await checkLimit(reportLimiter, ip, "reportBrokenLink"))) {
    return { error: "Demasiados reportes. Intenta más tarde." };
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const cleanNote = parsed.data.note ? sanitize(parsed.data.note) : "";

  const { error } = await supabase.from("link_reports").insert({
    opportunity_id: parsed.data.opportunityId,
    user_id: user?.id || null,
    note: cleanNote || null,
  });

  // No devolvemos el mensaje crudo de la base de datos al cliente
  if (error) return { error: "No se pudo enviar el reporte" };
  return { error: null };
}

export async function getLinkReports() {
  // requireAdmin() verifica permisos y devuelve el cliente con acceso
  let admin;
  try {
    admin = await requireAdmin();
  } catch (e) {
    return { data: [], error: (e as Error).message };
  }

  const { data, error } = await admin
    .from("link_reports")
    .select("id, note, resolved, created_at, opportunity_id, opportunities (id, title, link)")
    .order("resolved", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) return { data: [], error: error.message };
  return { data: data || [], error: null };
}

export async function resolveLinkReport(reportId: string, resolved: boolean) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (e) {
    return { error: (e as Error).message };
  }
  const parsedId = uuidSchema.safeParse(reportId);
  if (!parsedId.success || typeof resolved !== "boolean") return { error: "Datos inválidos" };

  const { error } = await admin
    .from("link_reports")
    .update({ resolved })
    .eq("id", parsedId.data);

  if (error) return { error: error.message };
  revalidatePath("/admin");
  return { error: null };
}
