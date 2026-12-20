"use client";

// =====================================================================
// Acciones del detalle de una oportunidad
// ---------------------------------------------------------------------
// Guardar en "Mi agenda", comparar, llevar la fecha al calendario
// (Google o archivo .ics con recordatorios), compartir y reportar un
// enlace roto. Nada de esto requiere cuenta ni servidor.
// =====================================================================

import { useState } from "react";
import { ArrowLeftRight, CalendarPlus, Check, Download, Flag, Heart, Link2, Share2 } from "lucide-react";
import { COMPARE_MAX, useCompare, useSaved } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Props {
  slug: string;
  title: string;
  /** Enlace a Google Calendar (null si no hay fecha). */
  googleUrl: string | null;
  /** Ruta al .ics (null si no hay fecha). */
  icsPath: string | null;
  /** URL absoluta de esta ficha (para compartir). */
  shareUrl: string;
  /** URL de GitHub para reportar un enlace roto. */
  reportUrl: string;
}

export function DetailActions({ slug, title, googleUrl, icsPath, shareUrl, reportUrl }: Props) {
  const saved = useSaved();
  const compare = useCompare();
  const [copied, setCopied] = useState(false);
  const isSaved = saved.has(slug);
  const isComparing = compare.has(slug);
  const compareFull = !isComparing && compare.list.length >= COMPARE_MAX;

  async function share() {
    // En celular usamos el menú nativo de compartir; en computadora copiamos el enlace.
    if (navigator.share) {
      try {
        await navigator.share({ title, url: shareUrl });
        return;
      } catch {
        /* el usuario canceló: seguimos con copiar */
      }
    }
    await navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${title} — ${shareUrl}`)}`;

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => saved.toggle(slug)} aria-pressed={isSaved} className={cn("btn btn-ghost", isSaved && "border-live text-live")}>
        <Heart className={cn("h-4 w-4", isSaved && "fill-live")} />
        {isSaved ? "En mi agenda" : "Guardar"}
      </button>
      <button
        type="button"
        onClick={() => compare.toggle(slug)}
        disabled={compareFull}
        aria-pressed={isComparing}
        className={cn("btn btn-ghost disabled:opacity-40", isComparing && "border-volt text-volt")}
        title={compareFull ? `Puedes comparar hasta ${COMPARE_MAX}` : undefined}
      >
        <ArrowLeftRight className="h-4 w-4" />
        {isComparing ? "Comparando" : "Comparar"}
      </button>
      {googleUrl && (
        <a href={googleUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
          <CalendarPlus className="h-4 w-4" /> Google Calendar
        </a>
      )}
      {icsPath && (
        <a href={icsPath} download className="btn btn-ghost" title="Apple Calendar, Outlook, etc. Incluye recordatorios 7 y 1 día antes">
          <Download className="h-4 w-4" /> Archivo .ics
        </a>
      )}
      <button type="button" onClick={share} className="btn btn-ghost">
        {copied ? <Check className="h-4 w-4 text-volt" /> : <Share2 className="h-4 w-4" />}
        {copied ? "Enlace copiado" : "Compartir"}
      </button>
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
        <Link2 className="h-4 w-4" /> WhatsApp
      </a>
      <a href={reportUrl} target="_blank" rel="noopener noreferrer" className="btn text-sm text-fg-faint hover:text-fg">
        <Flag className="h-4 w-4" /> Reportar un error
      </a>
    </div>
  );
}
