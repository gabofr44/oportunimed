"use server";
// =====================================================================
// src/actions/admin-session.ts
// ---------------------------------------------------------------------
// ÚNICAS Server Actions públicas relacionadas con la sesión del panel.
// Todo lo demás (requireAdmin, verificación de cookie...) vive en
// src/lib/admin-auth.ts, que NO es "use server" y por tanto no se puede
// invocar desde el navegador.
// =====================================================================
import { z } from "zod";
import { clearAdminSession, loginWithAdminPassword } from "@/lib/admin-auth";

// La contraseña llega del cliente: validamos tipo y tamaño en el servidor
const passwordSchema = z.string().min(1).max(256);

/** Inicia sesión en el panel con la contraseña (si está habilitada). */
export async function loginAdmin(password: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { ok: false, error: "Contraseña incorrecta" };
  return loginWithAdminPassword(parsed.data);
}

/** Cierra la sesión del panel. */
export async function logoutAdmin(): Promise<void> {
  await clearAdminSession();
}
