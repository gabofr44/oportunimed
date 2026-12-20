"use client";

// =====================================================================
// "Mi agenda": oportunidades guardadas por el estudiante
// ---------------------------------------------------------------------
// - Lista de entradas guardadas, ordenadas por fecha de cierre.
// - Progreso del checklist de cada una.
// - Exportar TODAS a un archivo .ics (se genera en el navegador, con
//   recordatorios 7 y 1 día antes) — funciona sin cuenta ni servidor.
// =====================================================================

import Link from "next/link";
import { Download, Heart, Trash2 } from "lucide-react";
import type { Opportunity } from "@/lib/catalog/types";
import { buildIcs } from "@/lib/catalog/calendar";
import { compareByDeadline, getLiveInfo } from "@/lib/catalog/status";
import { useHydrated, useNow, useSaved } from "@/lib/store";
import { TicketCard } from "./TicketCard";

interface Props {
  items: Opportunity[];
  serverNow: number;
  siteUrl: string;
}

export function SavedAgenda({ items, serverNow, siteUrl }: Props) {
  const hydrated = useHydrated();
  const saved = useSaved();
  const now = useNow(serverNow);

  if (!hydrated) return <p className="text-fg-soft">Cargando tu agenda…</p>;

  const list = items
    .filter((o) => saved.list.includes(o.slug))
    .map((o) => ({ o, info: getLiveInfo(o, new Date(now)) }))
    .sort((a, b) => compareByDeadline(a.info, b.info));

  function exportIcs() {
    const events = list
      .filter((x) => x.info.effectiveDeadline && x.info.status !== "cerrada")
      .map((x) => ({ opp: x.o, deadline: x.info.effectiveDeadline!, isEstimate: x.info.isEstimate }));
    const blob = new Blob([buildIcs(events, siteUrl)], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mi-agenda-oportunimed.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (list.length === 0) {
    return (
      <div className="rounded-[32px] border border-dashed border-line-strong p-12 text-center">
        <Heart className="mx-auto h-8 w-8 text-live" />
        <p className="display mt-4 text-3xl">Tu agenda está vacía</p>
        <p className="mt-2 text-fg-soft">Toca el corazón de cualquier oportunidad para guardarla aquí.</p>
        <Link href="/oportunidades" className="btn btn-live mt-6">
          Ir a la cartelera
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <p className="mr-auto text-fg-soft">
          <strong className="text-fg">{list.length}</strong> guardadas · solo en este navegador
        </p>
        <button type="button" onClick={exportIcs} className="btn btn-ink">
          <Download className="h-4 w-4" /> Pasar todo a mi calendario
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("¿Vaciar tu agenda? Esto no se puede deshacer.")) saved.clear();
          }}
          className="btn btn-ghost"
        >
          <Trash2 className="h-4 w-4" /> Vaciar
        </button>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map(({ o }) => (
          <TicketCard key={o.slug} opp={o} now={now} />
        ))}
      </div>
      <p className="mt-6 text-sm text-fg-faint">
        El archivo de calendario incluye recordatorios una semana y un día antes de cada cierre. Ábrelo con Google Calendar, Apple Calendar u Outlook.
      </p>
    </div>
  );
}
