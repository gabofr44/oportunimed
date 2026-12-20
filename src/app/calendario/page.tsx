// =====================================================================
// /calendario — La agenda de la temporada
// ---------------------------------------------------------------------
// Todas las fechas de cierre de los próximos 12 meses, agrupadas por mes
// como el programa de un congreso. Las fechas estimadas se marcan con
// línea punteada para no confundirlas con las confirmadas.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Download } from "lucide-react";
import { OPPORTUNITIES, compareByDeadline, countryFlag, countryName, formatDateShort, getLiveInfo, TYPE_LABEL, FUNDING_SHORT } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Agenda de convocatorias",
  description: "Calendario mes por mes con las fechas de cierre de becas, rotaciones e investigación. Expórtalo a tu calendario.",
};

export default function CalendarPage() {
  const now = new Date();
  const items = OPPORTUNITIES.filter((o) => o.openToMexicans)
    .map((o) => ({ o, info: getLiveInfo(o, now) }))
    .filter((x) => x.info.effectiveDeadline && x.info.status !== "cerrada")
    .sort((a, b) => compareByDeadline(a.info, b.info));

  // 12 meses a partir del actual
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: d.toLocaleDateString("es-MX", { month: "long", year: "numeric" }),
      items: items.filter((x) => x.info.effectiveDeadline!.startsWith(key)),
    };
  }).filter((m) => m.items.length > 0);

  const continuous = OPPORTUNITIES.filter((o) => o.openToMexicans && o.deadlineStatus === "continua");

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="kicker text-live">Programa oficial</p>
          <h1 className="display mt-2 text-5xl sm:text-6xl">Agenda</h1>
          <p className="mt-3 max-w-xl text-fg-soft">Cada cierre de los próximos 12 meses. Las fechas con borde punteado son estimadas según el ciclo anterior.</p>
        </div>
        <a href="/calendario.ics" download className="btn btn-ink">
          <Download className="h-4 w-4" /> Exportar todo (.ics)
        </a>
      </header>

      {/* Índice de meses (anclas) */}
      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Meses">
        {months.map((m) => (
          <a key={m.key} href={`#${m.key}`} className="chip capitalize">
            {m.label.split(" ")[0]} <span className="text-fg-faint">{m.items.length}</span>
          </a>
        ))}
      </nav>

      <div className="mt-12 space-y-14">
        {months.map((m) => (
          <section key={m.key} id={m.key} className="scroll-mt-24">
            <h2 className="display flex items-center gap-3 text-3xl capitalize">
              <CalendarDays className="h-6 w-6 text-live" aria-hidden /> {m.label}
            </h2>
            <ol className="mt-5 space-y-3">
              {m.items.map(({ o, info }) => {
                const d = formatDateShort(info.effectiveDeadline!);
                return (
                  <li key={o.slug}>
                    <Link
                      href={`/oportunidades/${o.slug}`}
                      className={cn(
                        "grid grid-cols-[4.5rem_1fr] items-center gap-4 rounded-3xl border bg-card p-4 transition hover:-translate-y-0.5 hover:border-fg sm:grid-cols-[4.5rem_1fr_auto]",
                        info.isEstimate ? "border-dashed border-line-strong" : "border-line",
                      )}
                    >
                      <div className={cn("rounded-2xl py-2 text-center", info.urgency === "alta" ? "bg-live text-white" : info.isEstimate ? "bg-bg-soft" : "bg-ink text-white dark:bg-white dark:text-ink")}>
                        <div className="display text-2xl">{d.day}</div>
                        <div className="kicker">{d.month}</div>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{o.title}</p>
                        <p className="truncate text-sm text-fg-soft">
                          {countryFlag(o.countryCode)} {countryName(o.countryCode)} · {TYPE_LABEL[o.type]} · {FUNDING_SHORT[o.funding]}
                        </p>
                      </div>
                      <span className="kicker hidden text-fg-faint sm:block">{info.isEstimate ? "Estimada" : "Confirmada"}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>

      {continuous.length > 0 && (
        <section className="mt-16">
          <h2 className="display text-3xl">Abiertas todo el año</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {continuous.map((o) => (
              <li key={o.slug}>
                <Link href={`/oportunidades/${o.slug}`} className="block rounded-3xl border border-line bg-card p-4 hover:border-fg">
                  <p className="font-semibold">{o.title}</p>
                  <p className="text-sm text-fg-soft">
                    {countryFlag(o.countryCode)} {countryName(o.countryCode)} · {TYPE_LABEL[o.type]}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
