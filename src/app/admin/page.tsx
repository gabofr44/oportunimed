// =====================================================================
// src/app/admin/page.tsx  (Server Component)
// ---------------------------------------------------------------------
// La decisión de mostrar el panel se toma en el SERVIDOR:
//   * Si la sesión es de administrador (usuario de Supabase con rol admin
//     o cookie firmada de contraseña válida) → se renderiza el panel.
//   * Si no → se muestra la pantalla de contraseña (AdminGate).
// Antes esto dependía de sessionStorage en el navegador, que cualquiera
// podía falsificar desde las herramientas de desarrollo.
// =====================================================================
import type { Metadata } from "next";
import { isAdmin } from "@/lib/admin-auth";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { AdminGate } from "@/components/admin/AdminGate";

// El panel nunca debe indexarse en buscadores
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const allowed = await isAdmin();
  if (!allowed) return <AdminGate />;
  return <AdminPanel />;
}
