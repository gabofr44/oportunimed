// =====================================================================
// Alertas por correo — lógica pura (sin red ni base de datos)
// ---------------------------------------------------------------------
// Flujo completo:
//   1. El estudiante deja su correo + áreas + regiones en /alertas.
//   2. Guardamos la suscripción como "pendiente" con un TOKEN de
//      confirmación (solo guardamos su hash SHA-256, nunca el token).
//   3. Le mandamos un correo con el enlace de confirmación, que CADUCA
//      en 24 horas (doble opt-in: evita que alguien suscriba correos
//      ajenos y nos marquen como spam).
//   4. Cada semana el cron arma un resumen personalizado con lo que
//      cierra en los próximos 21 días y se lo manda.
//   5. Cada correo trae un enlace de baja que BORRA la suscripción.
//
// Este archivo no importa nada con "@/" para poder probarlo con node --test.
// =====================================================================

import { createHash, randomBytes } from "node:crypto";
import type { Area, Opportunity, Region } from "../catalog/types.ts";
import { compareByDeadline, formatDate, getLiveInfo, isActionable } from "../catalog/status.ts";
import { escapeHtml } from "../security/helpers.ts";

/** Vigencia del enlace de confirmación. */
export const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;
/** Ventana del resumen: lo que cierra en los próximos N días. */
export const DIGEST_WINDOW_DAYS = 21;
/** Máximo de oportunidades por correo (que se pueda leer en el celular). */
export const DIGEST_MAX = 8;

/** Token aleatorio de 32 bytes en base64url (~43 caracteres, imposible de adivinar). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Hash SHA-256 en hex. Es lo único que se guarda en la base de datos. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Forma básica de un token válido (evita consultar la BD con basura). */
export function isWellFormedToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{40,64}$/.test(token);
}

/** ¿El enlace de confirmación ya caducó? */
export function isExpired(expiresAtIso: string | null, now: Date = new Date()): boolean {
  if (!expiresAtIso) return true;
  const t = Date.parse(expiresAtIso);
  return Number.isNaN(t) || t < now.getTime();
}

export interface AlertPrefs {
  areas: Area[];
  regions: Region[];
}

/**
 * Elige qué oportunidades van en el resumen de un suscriptor:
 * abiertas (o continuas no, porque no "cierran"), que acepten mexicanos,
 * de sus áreas y regiones (vacío = todas), que cierren en ≤ 21 días.
 */
export function selectDigest(all: Opportunity[], prefs: AlertPrefs, now: Date = new Date()): Array<{ opp: Opportunity; deadline: string; isEstimate: boolean; daysLeft: number }> {
  const out: Array<{ opp: Opportunity; deadline: string; isEstimate: boolean; daysLeft: number; info: ReturnType<typeof getLiveInfo> }> = [];
  for (const opp of all) {
    if (!opp.openToMexicans) continue;
    if (prefs.regions.length && !prefs.regions.includes(opp.region)) continue;
    if (prefs.areas.length && !opp.areas.some((a) => prefs.areas.includes(a) || a === "general")) continue;
    const info = getLiveInfo(opp, now);
    if (!isActionable(info) || !info.effectiveDeadline || info.daysLeft === null) continue;
    if (info.daysLeft > DIGEST_WINDOW_DAYS) continue;
    out.push({ opp, deadline: info.effectiveDeadline, isEstimate: info.isEstimate, daysLeft: info.daysLeft, info });
  }
  out.sort((a, b) => compareByDeadline(a.info, b.info));
  return out.slice(0, DIGEST_MAX).map((x) => ({ opp: x.opp, deadline: x.deadline, isEstimate: x.isEstimate, daysLeft: x.daysLeft }));
}

/** Correo de confirmación (texto plano + HTML escapado). */
export function confirmationEmail(confirmUrl: string) {
  const subject = "Confirma tus alertas de Oportunimed";
  const text = `Hola:\n\nAlguien (esperamos que tú) pidió recibir alertas de convocatorias de Oportunimed en este correo.\n\nConfirma aquí (el enlace vence en 24 horas):\n${confirmUrl}\n\nSi no fuiste tú, ignora este mensaje y no te volveremos a escribir.`;
  const html = `<p>Hola:</p><p>Alguien (esperamos que tú) pidió recibir alertas de convocatorias de Oportunimed en este correo.</p><p><a href="${escapeHtml(confirmUrl)}" style="background:#ff4d2e;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">Confirmar mis alertas</a></p><p style="color:#807e96;font-size:13px">El enlace vence en 24 horas. Si no fuiste tú, ignora este mensaje y no te volveremos a escribir.</p>`;
  return { subject, text, html };
}

/** Resumen semanal. */
export function digestEmail(items: ReturnType<typeof selectDigest>, siteUrl: string, unsubscribeUrl: string) {
  const subject = items.length === 1 ? "1 convocatoria cierra pronto" : `${items.length} convocatorias cierran pronto`;
  const lineText = (x: (typeof items)[number]) =>
    `• ${x.opp.title} — cierra el ${formatDate(x.deadline)}${x.isEstimate ? " (fecha estimada)" : ""} (${x.daysLeft} días)\n  ${siteUrl}/oportunidades/${x.opp.slug}`;
  const text = `Esto cierra en las próximas semanas y encaja con lo que elegiste:\n\n${items.map(lineText).join("\n\n")}\n\nConfirma siempre en la página oficial.\n\nDarte de baja: ${unsubscribeUrl}`;
  const rows = items
    .map(
      (x) =>
        `<tr><td style="padding:10px 0;border-bottom:1px solid #eee"><a href="${escapeHtml(`${siteUrl}/oportunidades/${x.opp.slug}`)}" style="color:#0d0c22;font-weight:bold;text-decoration:none">${escapeHtml(x.opp.title)}</a><br><span style="color:#46445f;font-size:13px">${escapeHtml(x.opp.organization)} · cierra el ${escapeHtml(formatDate(x.deadline))}${x.isEstimate ? " (estimada)" : ""} · <strong style="color:#ff4d2e">${x.daysLeft} días</strong></span></td></tr>`,
    )
    .join("");
  const html = `<p>Esto cierra en las próximas semanas y encaja con lo que elegiste:</p><table style="width:100%;border-collapse:collapse">${rows}</table><p style="color:#807e96;font-size:13px">Confirma siempre la fecha en la página oficial. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#807e96">Darme de baja</a></p>`;
  return { subject, text, html };
}
