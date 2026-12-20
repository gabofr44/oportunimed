"use client";

// =====================================================================
// La "entrada": tarjeta de oportunidad con forma de boleto de evento
// ---------------------------------------------------------------------
//  ┌──────────────────────────────────────┐
//  │ 🎓 BECA · 🇯🇵 JAPÓN        [♡] [⇄]   │  ← parte principal
//  │ Beca MEXT (Licenciatura)             │
//  │ Gobierno de Japón                    │
//  │ [Cubre todo] [Medicina] [✓ verif.]   │
//  ├╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┤  ← perforación con muescas
//  │ 15 ENE 2027   ● Cierra en 26 días    │  ← talón: fecha + cuenta
//  └──────────────────────────────────────┘
// El estado se calcula con `now` (que llega del servidor en el primer
// render y luego se actualiza en el cliente) para no desfasar fechas.
// =====================================================================

import Link from "next/link";
import { Heart, ArrowLeftRight, BadgeCheck } from "lucide-react";
import type { Opportunity } from "@/lib/catalog/types";
import { getLiveInfo, formatDateShort, statusLabel } from "@/lib/catalog/status";
import { AREA_LABEL, FUNDING_SHORT, TYPE_ICON, TYPE_LABEL, countryFlag, countryName } from "@/lib/catalog/labels";
import { useCompare, useSaved, COMPARE_MAX } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Props {
  opp: Opportunity;
  now: number;
  /** Puntaje de match 0-100 (solo si el usuario tiene perfil). */
  match?: number | null;
  className?: string;
}

/** Colores del talón según urgencia/estado. */
const STUB_TONE = {
  alta: "bg-live text-white",
  media: "bg-amber text-ink",
  baja: "bg-ink text-white dark:bg-white dark:text-ink",
  ninguna: "bg-bg-soft text-fg",
} as const;

export function TicketCard({ opp, now, match, className }: Props) {
  const info = getLiveInfo(opp, new Date(now));
  const saved = useSaved();
  const compare = useCompare();
  const isSaved = saved.has(opp.slug);
  const isComparing = compare.has(opp.slug);
  const compareFull = !isComparing && compare.list.length >= COMPARE_MAX;
  const date = info.effectiveDeadline ? formatDateShort(info.effectiveDeadline) : null;
  // La primera área específica (no "general") es la más informativa.
  const mainArea = opp.areas.find((a) => a !== "general") ?? opp.areas[0];

  return (
    <article className={cn("ticket group flex flex-col", className)} style={{ ["--cut" as string]: "calc(100% - 4.25rem)" }}>
      {/* ---------- Parte principal ---------- */}
      <div className="flex flex-1 flex-col gap-3 p-5 pb-4">
        <div className="flex items-start justify-between gap-2">
          <p className="kicker text-fg-faint">
            <span aria-hidden>{TYPE_ICON[opp.type]}</span> {TYPE_LABEL[opp.type]} ·{" "}
            <span aria-hidden>{countryFlag(opp.countryCode)}</span> {countryName(opp.countryCode)}
          </p>
          <div className="relative z-10 flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => saved.toggle(opp.slug)}
              aria-pressed={isSaved}
              aria-label={isSaved ? "Quitar de mi agenda" : "Guardar en mi agenda"}
              title={isSaved ? "Quitar de mi agenda" : "Guardar en mi agenda"}
              className="rounded-full p-1.5 hover:bg-bg-soft"
            >
              <Heart className={cn("h-4 w-4", isSaved && "fill-live text-live")} />
            </button>
            <button
              type="button"
              onClick={() => compare.toggle(opp.slug)}
              disabled={compareFull}
              aria-pressed={isComparing}
              aria-label={isComparing ? "Quitar del comparador" : "Agregar al comparador"}
              title={compareFull ? `Puedes comparar hasta ${COMPARE_MAX}` : isComparing ? "Quitar del comparador" : "Comparar"}
              className="rounded-full p-1.5 hover:bg-bg-soft disabled:opacity-30"
            >
              <ArrowLeftRight className={cn("h-4 w-4", isComparing && "text-volt")} />
            </button>
          </div>
        </div>

        <h3 className="text-lg font-bold leading-snug">
          {/* El enlace cubre toda la tarjeta (::after) para que sea fácil tocarla en el celular */}
          <Link href={`/oportunidades/${opp.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {opp.title}
          </Link>
        </h3>
        <p className="-mt-2 text-sm text-fg-soft">{opp.organization}</p>

        <div className="relative z-10 mt-auto flex flex-wrap gap-1.5 pt-1 text-xs">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-semibold",
              opp.funding === "completo" ? "bg-lime text-ink" : opp.funding === "parcial" ? "bg-volt-soft text-volt" : "bg-bg-soft text-fg-soft",
            )}
          >
            {FUNDING_SHORT[opp.funding]}
          </span>
          {mainArea && <span className="rounded-full bg-bg-soft px-2 py-0.5 text-fg-soft">{AREA_LABEL[mainArea]}</span>}
          {opp.urlStatus === "ok" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-bg-soft px-2 py-0.5 text-fg-soft" title={`Enlace revisado el ${opp.checkedAt}`}>
              <BadgeCheck className="h-3 w-3 text-volt" /> Verificada
            </span>
          )}
          {!opp.openToMexicans && <span className="rounded-full bg-live-soft px-2 py-0.5 text-live">No acepta mexicanos</span>}
          {typeof match === "number" && (
            <span className="rounded-full bg-violet-soft px-2 py-0.5 font-semibold text-violet" title="Qué tanto encaja con tu perfil">
              {match}% match
            </span>
          )}
        </div>
      </div>

      {/* ---------- Talón ---------- */}
      <div className="perforation mx-4" aria-hidden />
      <div className="flex h-[4.25rem] items-center justify-between gap-3 px-5">
        <div className="flex items-baseline gap-1.5">
          {date ? (
            <>
              <span className="display text-2xl">{date.day}</span>
              <span className="kicker">{date.month}</span>
              <span className="kicker text-fg-faint">{date.year}</span>
            </>
          ) : (
            <span className="kicker text-fg-faint">{info.status === "continua" ? "Sin fecha fija" : "Fecha por confirmar"}</span>
          )}
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", STUB_TONE[info.urgency])} suppressHydrationWarning>
          {info.urgency === "alta" && <span className="live-dot" aria-hidden />}
          {statusLabel(info)}
          {info.status === "proxima_edicion" && " (aprox.)"}
        </span>
      </div>
    </article>
  );
}
