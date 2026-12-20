"use client";

// =====================================================================
// Comparador: hasta 3 oportunidades lado a lado
// ---------------------------------------------------------------------
// En pantalla grande es una tabla con una columna por oportunidad. En el
// celular la tabla se desplaza horizontalmente (la primera columna con
// los nombres de cada fila se queda fija).
// =====================================================================

import Link from "next/link";
import { X } from "lucide-react";
import type { Opportunity } from "@/lib/catalog/types";
import { AREA_LABEL, FUNDING_LABEL, LEVEL_LABEL, TYPE_LABEL, countryFlag, countryName } from "@/lib/catalog/labels";
import { formatDate, getLiveInfo, statusLabel } from "@/lib/catalog/status";
import { COMPARE_MAX, useCompare, useHydrated, useNow } from "@/lib/store";

export function CompareTable({ items, serverNow }: { items: Opportunity[]; serverNow: number }) {
  const hydrated = useHydrated();
  const compare = useCompare();
  const now = new Date(useNow(serverNow));

  if (!hydrated) return <p className="text-fg-soft">Cargando…</p>;
  const selected = compare.list.map((s) => items.find((o) => o.slug === s)).filter((o): o is Opportunity => !!o);

  if (selected.length === 0) {
    return (
      <div className="rounded-[32px] border border-dashed border-line-strong p-12 text-center">
        <p className="display text-3xl">Nada que comparar todavía</p>
        <p className="mt-2 text-fg-soft">Toca el ícono ⇄ en hasta {COMPARE_MAX} oportunidades y vuelve aquí.</p>
        <Link href="/oportunidades" className="btn btn-live mt-6">
          Ir a la cartelera
        </Link>
      </div>
    );
  }

  // Filas de la tabla: [etiqueta, cómo obtener el valor]
  const rows: Array<[string, (o: Opportunity) => React.ReactNode]> = [
    ["Tipo", (o) => TYPE_LABEL[o.type]],
    ["Destino", (o) => `${countryFlag(o.countryCode)} ${countryName(o.countryCode)}${o.city ? `, ${o.city}` : ""}`],
    ["Estado", (o) => statusLabel(getLiveInfo(o, now))],
    [
      "Cierre",
      (o) => {
        const i = getLiveInfo(o, now);
        return i.effectiveDeadline ? `${formatDate(i.effectiveDeadline)}${i.isEstimate ? " (estimada)" : ""}` : i.status === "continua" ? "Todo el año" : "Por anunciar";
      },
    ],
    ["Financiamiento", (o) => FUNDING_LABEL[o.funding]],
    ["Qué cubre", (o) => o.benefits],
    ["Duración", (o) => o.duration || "—"],
    ["Idioma", (o) => o.language],
    ["Nivel", (o) => o.levels.map((l) => LEVEL_LABEL[l]).join(", ")],
    ["Áreas", (o) => o.areas.map((a) => AREA_LABEL[a]).join(", ")],
    ["Quién puede", (o) => o.eligibility],
    [
      "Requisitos",
      (o) => (
        <ul className="list-disc space-y-0.5 pl-4">
          {o.requirements.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ),
    ],
  ];

  return (
    <div className="overflow-x-auto rounded-[28px] border border-line bg-card">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 w-40 bg-card p-4 text-left align-bottom" scope="col">
              <span className="kicker text-fg-faint">Comparando</span>
            </th>
            {selected.map((o) => (
              <th key={o.slug} scope="col" className="min-w-[14rem] border-l border-line p-4 text-left align-top">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/oportunidades/${o.slug}`} className="font-bold leading-snug hover:underline">
                    {o.title}
                  </Link>
                  <button type="button" onClick={() => compare.toggle(o.slug)} className="rounded-full p-1 hover:bg-bg-soft" aria-label={`Quitar ${o.title}`}>
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 text-xs font-normal text-fg-soft">{o.organization}</p>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, get]) => (
            <tr key={label} className="border-t border-line">
              <th scope="row" className="sticky left-0 bg-card p-4 text-left align-top font-medium text-fg-faint">
                {label}
              </th>
              {selected.map((o) => (
                <td key={o.slug} className="border-l border-line p-4 align-top">
                  {get(o)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
