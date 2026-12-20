// =====================================================================
// /oportunidades/[slug] — La "página del evento" de una oportunidad
// ---------------------------------------------------------------------
// Se genera estática para cada entrada del catálogo (generateStaticParams)
// y se regenera cada hora para que el estado (abierta/cerrada) no se
// quede viejo. Arriba: escenario con cuenta regresiva y acciones.
// Abajo: qué es, quién puede, qué obtienes, checklist, ficha técnica,
// sello de verificación y oportunidades relacionadas.
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, BadgeCheck, AlertTriangle } from "lucide-react";
import {
  OPPORTUNITIES,
  SITE_URL,
  AREA_LABEL,
  FUNDING_LABEL,
  LEVEL_LABEL,
  TYPE_ICON,
  TYPE_LABEL,
  countryFlag,
  countryName,
  formatDate,
  getLiveInfo,
  getOpportunity,
  googleCalendarUrl,
  relatedTo,
  statusLabel,
  serverNow,
} from "@/lib/catalog";
import { toLite } from "@/lib/catalog/lite";
import { safeExternalUrl } from "@/lib/security/url";
import { Countdown } from "@/components/event/Countdown";
import { DetailActions } from "@/components/event/DetailActions";
import { RequirementsChecklist } from "@/components/event/RequirementsChecklist";
import { MatchPanel } from "@/components/event/MatchPanel";
import { TicketCard } from "@/components/event/TicketCard";

export const revalidate = 3600;
// Solo existen las rutas del catálogo; cualquier otro slug da 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return OPPORTUNITIES.map((o) => ({ slug: o.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const opp = getOpportunity(slug);
  if (!opp) return {};
  return {
    title: opp.title,
    description: opp.summary,
    alternates: { canonical: `/oportunidades/${opp.slug}` },
    openGraph: { title: opp.title, description: opp.summary, type: "article" },
  };
}

export default async function OpportunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const opp = getOpportunity(slug);
  if (!opp) notFound();

  const nowMs = serverNow();
  const info = getLiveInfo(opp, new Date(nowMs));
  const officialUrl = safeExternalUrl(opp.url);
  const shareUrl = `${SITE_URL}/oportunidades/${opp.slug}`;
  const related = relatedTo(opp);

  // Issue de GitHub prellenado para reportar datos incorrectos (repo público, gratis).
  const reportUrl = `https://github.com/gabofr44/oportunimed/issues/new?${new URLSearchParams({
    title: `Dato incorrecto: ${opp.title}`,
    body: `Oportunidad: ${shareUrl}\n\n¿Qué está mal? (enlace caído, fecha distinta, requisitos...):\n\n`,
  })}`;

  // Ficha técnica: [etiqueta, valor]
  const facts: Array<[string, string]> = [
    ["Tipo", `${TYPE_ICON[opp.type]} ${TYPE_LABEL[opp.type]}`],
    ["Destino", `${countryFlag(opp.countryCode)} ${countryName(opp.countryCode)}${opp.city ? ` · ${opp.city}` : ""}`],
    ["Financiamiento", FUNDING_LABEL[opp.funding]],
    ["Idioma", opp.language],
    ["Duración", opp.duration || "Según la convocatoria"],
    ["Frecuencia", opp.cycle === "anual" ? "Cada año" : opp.cycle === "semestral" ? "Cada semestre" : opp.cycle === "continua" ? "Todo el año" : "Edición única"],
    ["Abre", opp.opensOn ? formatDate(opp.opensOn) : "—"],
    [
      "Cierra",
      info.effectiveDeadline
        ? `${formatDate(info.effectiveDeadline)}${info.isEstimate ? " (estimada)" : " (confirmada)"}`
        : info.status === "continua"
          ? "Recibe solicitudes todo el año"
          : "Por anunciar",
    ],
    ["Nivel", opp.levels.map((l) => LEVEL_LABEL[l]).join(", ")],
    ["Áreas", opp.areas.map((a) => AREA_LABEL[a]).join(", ")],
  ];

  return (
    <article>
      {/* ================= Escenario ================= */}
      <header className="stage relative overflow-hidden">
        <div className="dots pointer-events-none absolute inset-0 text-white/[0.05]" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6">
          <Link href="/oportunidades" className="inline-flex items-center gap-1 text-sm text-white/70 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Cartelera
          </Link>
          <div className="mt-6 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
            <div>
              <p className="kicker text-lime">
                {TYPE_LABEL[opp.type]} · {countryFlag(opp.countryCode)} {countryName(opp.countryCode)}
                {opp.offeredFromMexico && " · convoca una institución mexicana"}
              </p>
              <h1 className="display mt-4 text-4xl sm:text-6xl">{opp.title}</h1>
              {opp.originalTitle && opp.originalTitle !== opp.title && <p className="mt-2 text-white/60">{opp.originalTitle}</p>}
              <p className="mt-3 text-lg text-white/80">{opp.organization}</p>
              {!opp.openToMexicans && (
                <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-live px-3 py-1.5 text-sm font-semibold">
                  <AlertTriangle className="h-4 w-4" /> Según la convocatoria, no acepta estudiantes de universidades mexicanas
                </p>
              )}
            </div>
            <div className="rounded-[28px] border border-white/15 bg-white/[0.06] p-6 backdrop-blur-md">
              <p className="kicker text-white/70">{statusLabel(info)}</p>
              {info.effectiveDeadline && (info.status === "abierta" || info.status === "estimada" || info.status === "abre_pronto" || info.status === "proxima_edicion") ? (
                <div className="mt-3">
                  <Countdown deadline={info.effectiveDeadline} initialNow={nowMs} variant="big" isEstimate={info.isEstimate} />
                </div>
              ) : (
                <p className="display mt-3 text-4xl">{info.status === "continua" ? "Abierta todo el año" : info.status === "cerrada" ? "Cerrada" : "Por anunciar"}</p>
              )}
              {officialUrl && (
                <a href={officialUrl} target="_blank" rel="noopener noreferrer" className="btn btn-live mt-6 w-full">
                  Ir a la convocatoria oficial <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ================= Acciones ================= */}
      <div className="border-b border-line bg-bg-soft">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <DetailActions
            slug={opp.slug}
            title={opp.title}
            googleUrl={info.effectiveDeadline ? googleCalendarUrl(opp, info.effectiveDeadline, info.isEstimate, SITE_URL) : null}
            icsPath={info.effectiveDeadline ? `/oportunidades/${opp.slug}/calendario.ics` : null}
            shareUrl={shareUrl}
            reportUrl={reportUrl}
          />
        </div>
      </div>

      {/* ================= Contenido ================= */}
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-12">
          <Block title="De qué se trata">
            <p className="text-lg leading-relaxed">{opp.summary}</p>
          </Block>
          <Block title="Quién puede aplicar">
            <p className="leading-relaxed text-fg-soft">{opp.eligibility}</p>
          </Block>
          <Block title="Qué obtienes">
            <p className="leading-relaxed text-fg-soft">{opp.benefits}</p>
          </Block>
          <Block title="Checklist de requisitos">
            <RequirementsChecklist slug={opp.slug} requirements={opp.requirements} />
          </Block>
          {opp.deadlineNote && (
            <Block title="Sobre las fechas">
              <p className="leading-relaxed text-fg-soft">{opp.deadlineNote}</p>
            </Block>
          )}
        </div>

        <aside className="space-y-6">
          <MatchPanel opp={toLite(opp)} />
          <div className="rounded-3xl border border-line bg-card p-6">
            <p className="kicker text-fg-faint">Ficha técnica</p>
            <dl className="mt-4 divide-y divide-line">
              {facts.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5 text-sm">
                  <dt className="text-fg-faint">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          {/* Sello de verificación */}
          <div className="rounded-3xl border border-line bg-card p-6 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <BadgeCheck className="h-5 w-5 text-volt" />
              {opp.urlStatus === "ok" ? "Enlace verificado" : "Enlace por verificar"} el {formatDate(opp.checkedAt)}
            </p>
            <p className="mt-2 text-fg-soft">
              Fecha {opp.deadlineStatus === "confirmada" ? "confirmada en la página oficial" : opp.deadlineStatus === "continua" ? "continua" : "estimada a partir del ciclo anterior"}.
              {opp.source && ` Fuente: ${opp.source}.`}
            </p>
            <Link href="/verificacion" className="mt-2 inline-block text-xs font-semibold underline">
              Cómo verificamos
            </Link>
          </div>
        </aside>
      </div>

      {/* ================= Relacionadas ================= */}
      {related.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="kicker text-live">También en cartelera</p>
          <h2 className="display mt-2 text-3xl">Te puede interesar</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((o) => (
              <TicketCard key={o.slug} opp={toLite(o)} now={nowMs} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="display mb-4 text-2xl">{title}</h2>
      {children}
    </section>
  );
}
