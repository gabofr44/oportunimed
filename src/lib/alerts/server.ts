// =====================================================================
// Alertas por correo — parte de SERVIDOR (Supabase + Resend)
// ---------------------------------------------------------------------
// Solo se importa desde Server Actions y Route Handlers. Usa la clave
// service_role (la tabla no tiene políticas públicas) y Resend para
// enviar correos. Si falta cualquiera de las variables, las alertas se
// desactivan de forma segura y la página lo dice.
// =====================================================================

import { Resend } from "resend";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";

if (typeof window !== "undefined") {
  throw new Error("alerts/server.ts solo puede usarse en el servidor");
}

/** ¿Está todo configurado para mandar alertas? */
export function alertsEnabled(): boolean {
  return hasServiceRoleKey() && Boolean(process.env.RESEND_API_KEY);
}

/**
 * Remitente. Mientras no se verifique un dominio propio en Resend, solo
 * funciona el dominio de pruebas (y solo hacia el correo del dueño de la
 * cuenta). Configurable con ALERTS_FROM_EMAIL.
 */
function fromAddress(): string {
  return process.env.ALERTS_FROM_EMAIL || "Oportunimed <onboarding@resend.dev>";
}

export function db() {
  return createAdminClient();
}

/** Envía un correo. Devuelve true si Resend lo aceptó (revisamos el error real). */
export async function sendEmail(to: string, msg: { subject: string; text: string; html: string }, unsubscribeUrl?: string): Promise<boolean> {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: fromAddress(),
    to,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    // Cabecera estándar para que Gmail/Outlook muestren "Cancelar suscripción"
    headers: unsubscribeUrl ? { "List-Unsubscribe": `<${unsubscribeUrl}>` } : undefined,
  });
  if (error) {
    // No registramos el correo del destinatario (privacidad), solo el tipo de error.
    console.error("[alertas] Resend rechazó el envío:", error.name);
    return false;
  }
  return true;
}
