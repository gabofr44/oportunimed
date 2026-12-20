// =====================================================================
// Estado "en vivo" de cada oportunidad (abierta, cierra pronto, etc.)
// ---------------------------------------------------------------------
// Todo se calcula contra la fecha de HOY, que se recibe como parámetro
// (`now`). Así las funciones son puras y se pueden probar con cualquier
// fecha fija, y el servidor y el navegador calculan lo mismo.
//
// Convención de fechas: el JSON guarda días "YYYY-MM-DD" sin hora.
// Interpretamos una fecha de cierre como el FINAL de ese día (23:59:59)
// en la hora local de quien mira la página; es la lectura más generosa y
// la que usan casi todas las convocatorias ("cierra el 15 de enero").
// =====================================================================

import type { LiveStatus, Opportunity } from "./types.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Convierte "YYYY-MM-DD" en un Date al final de ese día (hora local). */
export function endOfDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

/** Convierte "YYYY-MM-DD" en un Date al inicio de ese día (hora local). */
export function startOfDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** Suma años a una fecha ISO conservando mes y día ("2026-02-15" + 1). */
export function addYears(iso: string, years: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  // 29 de febrero en año no bisiesto → 28 de febrero
  const target = new Date(y + years, m - 1, d);
  if (target.getMonth() !== m - 1) target.setDate(0);
  return toIso(target);
}

/** Date → "YYYY-MM-DD" usando la fecha local (no UTC). */
export function toIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Ciclos que se repiten y por eso permiten estimar la siguiente edición. */
function isRecurring(cycle: string): boolean {
  return cycle === "anual" || cycle === "semestral";
}

export interface LiveInfo {
  status: LiveStatus;
  /**
   * Fecha que se usa para la cuenta regresiva, ordenar y el calendario.
   * Puede ser la fecha confirmada, la estimada, o la proyección al
   * siguiente año si ya cerró. null si no hay fecha útil.
   */
  effectiveDeadline: string | null;
  /** true si effectiveDeadline NO está confirmada oficialmente. */
  isEstimate: boolean;
  /** Días completos que faltan (0 = cierra hoy). null si no aplica. */
  daysLeft: number | null;
  /** Nivel de urgencia para el color: rojo ≤7 días, ámbar ≤30. */
  urgency: "alta" | "media" | "baja" | "ninguna";
}

/**
 * Calcula el estado en vivo de una oportunidad.
 * @param opp  la oportunidad
 * @param now  "hoy" (inyectable para pruebas)
 */
export function getLiveInfo(opp: Opportunity, now: Date = new Date()): LiveInfo {
  // 1) Convocatorias continuas: siempre abiertas, sin cuenta regresiva.
  if (opp.deadlineStatus === "continua") {
    return { status: "continua", effectiveDeadline: null, isEstimate: false, daysLeft: null, urgency: "ninguna" };
  }

  // 2) Sin fecha publicada.
  if (!opp.deadline) {
    return { status: "por_anunciar", effectiveDeadline: null, isEstimate: true, daysLeft: null, urgency: "ninguna" };
  }

  let deadline = opp.deadline;
  let isEstimate = opp.deadlineStatus !== "confirmada";
  let status: LiveStatus;

  if (endOfDay(deadline) >= now) {
    // 3) La fecha aún no pasa.
    status = isEstimate ? "estimada" : "abierta";
    // Si todavía no abre la convocatoria, lo decimos explícitamente.
    if (opp.opensOn && startOfDay(opp.opensOn) > now) status = "abre_pronto";
  } else if (isRecurring(opp.cycle)) {
    // 4) Ya cerró pero se repite: proyectamos la siguiente edición
    //    sumando años hasta que la fecha quede en el futuro.
    let years = 0;
    do {
      years += 1;
      deadline = addYears(opp.deadline, years);
    } while (endOfDay(deadline) < now && years < 5);
    status = "proxima_edicion";
    isEstimate = true;
  } else {
    // 5) Ya cerró y no se repite.
    return { status: "cerrada", effectiveDeadline: opp.deadline, isEstimate, daysLeft: null, urgency: "ninguna" };
  }

  const daysLeft = Math.max(0, Math.floor((endOfDay(deadline).getTime() - now.getTime()) / DAY_MS));
  // La urgencia solo se marca en fechas reales y abiertas: no asustamos
  // con un "¡cierra pronto!" basado en una estimación.
  let urgency: LiveInfo["urgency"] = "baja";
  if (status === "abierta" || status === "estimada") {
    if (daysLeft <= 7) urgency = "alta";
    else if (daysLeft <= 30) urgency = "media";
  }
  if (status === "proxima_edicion" || status === "abre_pronto") urgency = "ninguna";

  return { status, effectiveDeadline: deadline, isEstimate, daysLeft, urgency };
}

/** ¿Se puede aplicar ahora mismo (o muy pronto) a esta oportunidad? */
export function isActionable(info: LiveInfo): boolean {
  return info.status === "abierta" || info.status === "estimada" || info.status === "continua";
}

/** Texto corto para mostrar el estado (en las entradas y el detalle). */
export function statusLabel(info: LiveInfo): string {
  switch (info.status) {
    case "abierta":
      return info.daysLeft === 0 ? "Cierra hoy" : `Cierra en ${info.daysLeft} ${info.daysLeft === 1 ? "día" : "días"}`;
    case "estimada":
      return `Cierre aprox. en ${info.daysLeft} días`;
    case "abre_pronto":
      return "Abre pronto";
    case "continua":
      return "Todo el año";
    case "por_anunciar":
      return "Fecha por anunciar";
    case "proxima_edicion":
      return "Próxima edición";
    case "cerrada":
      return "Cerrada";
  }
}

/** Formato largo de fecha en español: "15 de enero de 2027". */
export function formatDate(iso: string): string {
  return startOfDay(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
}

/** Formato corto: "15 ENE". Para la "entrada" (boleto). */
export function formatDateShort(iso: string): { day: string; month: string; year: string } {
  const d = startOfDay(iso);
  const month = d.toLocaleDateString("es-MX", { month: "short" }).replace(".", "").toUpperCase();
  return { day: String(d.getDate()), month, year: String(d.getFullYear()) };
}

/**
 * Compara dos oportunidades para ordenarlas "lo que cierra primero arriba".
 * Las que no tienen fecha (continuas o por anunciar) van al final.
 */
export function compareByDeadline(a: LiveInfo, b: LiveInfo): number {
  const rank = (i: LiveInfo) => (isActionable(i) && i.effectiveDeadline ? 0 : i.status === "continua" ? 1 : i.effectiveDeadline ? 2 : 3);
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (a.effectiveDeadline && b.effectiveDeadline) return a.effectiveDeadline.localeCompare(b.effectiveDeadline);
  return 0;
}
