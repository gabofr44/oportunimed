// =====================================================================
// Exportar fechas de cierre a calendarios (Google Calendar y .ics)
// ---------------------------------------------------------------------
// - Google Calendar: un enlace "TEMPLATE" que abre el formulario de evento
//   ya lleno; el usuario solo presiona Guardar. No requiere API ni claves.
// - Archivo .ics (iCalendar, RFC 5545): funciona en Apple Calendar,
//   Outlook y Google. Incluye DOS recordatorios: 7 días y 1 día antes.
//   Esto es nuestra "alerta" que funciona sin cuentas ni servidores.
// =====================================================================

import type { Opportunity } from "./types.ts";
import { addYears, startOfDay, toIso } from "./status.ts";

/** "2027-01-15" → "20270115" (formato de fecha de iCalendar). */
function compact(iso: string): string {
  return iso.replaceAll("-", "");
}

/** Día siguiente en ISO (los eventos de día completo terminan "el día después"). */
function nextDay(iso: string): string {
  const d = startOfDay(iso);
  d.setDate(d.getDate() + 1);
  return toIso(d);
}

/**
 * Escapa texto para iCalendar: barra invertida, punto y coma, coma y
 * saltos de línea tienen significado especial en el formato.
 */
export function icsEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/**
 * Las líneas de un .ics no deben pasar de 75 octetos; las largas se
 * "doblan" con salto + espacio. Contamos caracteres (aproximación segura
 * para texto en español) y cortamos en 70 para dejar margen a los acentos.
 */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 70) {
    out.push(rest.slice(0, 70));
    rest = " " + rest.slice(70);
  }
  out.push(rest);
  return out.join("\r\n");
}

/** Texto del evento, igual para Google y para .ics. */
function eventTexts(opp: Opportunity, deadline: string, isEstimate: boolean, siteUrl: string) {
  const title = `${isEstimate ? "(Aprox.) " : ""}Cierre: ${opp.title}`;
  const details = [
    opp.summary,
    isEstimate ? "Ojo: esta fecha es estimada; confírmala en la página oficial." : "",
    `Convocatoria oficial: ${opp.url}`,
    `Ficha en Oportunimed: ${siteUrl}/oportunidades/${opp.slug}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { title, details, deadline };
}

/** Enlace para agregar la fecha de cierre a Google Calendar. */
export function googleCalendarUrl(opp: Opportunity, deadline: string, isEstimate: boolean, siteUrl: string): string {
  const { title, details } = eventTexts(opp, deadline, isEstimate, siteUrl);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${compact(deadline)}/${compact(nextDay(deadline))}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/**
 * Genera un archivo .ics con uno o varios eventos de cierre.
 * @param items  lista de [oportunidad, fecha, ¿estimada?]
 * @param now    para el sello DTSTAMP (inyectable en pruebas)
 */
export function buildIcs(
  items: Array<{ opp: Opportunity; deadline: string; isEstimate: boolean }>,
  siteUrl: string,
  now: Date = new Date(),
): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // 20261220T031000Z
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Oportunimed//Convocatorias//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Oportunimed",
  ];
  for (const { opp, deadline, isEstimate } of items) {
    const { title, details } = eventTexts(opp, deadline, isEstimate, siteUrl);
    lines.push(
      "BEGIN:VEVENT",
      // UID estable: si el usuario vuelve a importar, se actualiza en vez de duplicarse.
      `UID:${opp.slug}-${compact(deadline)}@oportunimed`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(deadline)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(deadline))}`,
      fold(`SUMMARY:${icsEscape(title)}`),
      fold(`DESCRIPTION:${icsEscape(details)}`),
      fold(`URL:${opp.url}`),
      // Recordatorio 1: una semana antes
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-P7D",
      fold(`DESCRIPTION:${icsEscape(`Falta 1 semana: ${opp.title}`)}`),
      "END:VALARM",
      // Recordatorio 2: un día antes
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-P1D",
      fold(`DESCRIPTION:${icsEscape(`Cierra mañana: ${opp.title}`)}`),
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  // RFC 5545 exige CRLF como fin de línea.
  return lines.join("\r\n") + "\r\n";
}

// Re-exportado para que los componentes no importen status.ts solo por esto.
export { addYears };
