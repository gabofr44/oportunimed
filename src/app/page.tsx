// =====================================================================
// Portada — "cartel del festival" de la temporada de convocatorias
// ---------------------------------------------------------------------
// Secciones:
//   1. Escenario (hero): titular grande + cuenta regresiva al siguiente
//      cierre confirmado + cifras + botones.
//   2. Marquesina de países.
//   3. "Cierran pronto": entradas con fecha más cercana.
//   4. Line-up por región.
//   5. Agenda de la temporada (próximos meses).
//   6. Superpoderes de la plataforma.
//   7. Llamada a alertas.
// La página se regenera cada hora (revalidate) para que el orden y las
// cuentas regresivas del servidor no queden viejos.
// =====================================================================

import Link from "next/link";
import { ArrowRight, BadgeCheck, Bell, CalendarDays, CheckSquare, Globe2, Layers, Sparkles, Timer, Users } from "lucide-react";
import {
  OPPORTUNITIES,
  LAST_CHECKED,
  REGION_LABEL,
  REGION_ORDER,
  countByRegion,
  countryFlag,
  countryName,
  formatDate,
  getLiveInfo,
  compareByDeadline,
  isActionable,
  serverNow,
} from "@/lib/catalog";
import { toLite } from "@/lib/catalog/lite";
import { Countdown } from "@/components/event/Countdown";
import { TicketCard } from "@/components/event/TicketCard";

export const revalidate = 3600;

export default function HomePage() {
  const nowMs = serverNow();
  const now = new Date(nowMs);
  const open = OPPORTUNITIES.filter((o) => o.openToMexicans);

  // Lista con su estado en vivo, ordenada por cierre
  const withInfo = open.map((o) => ({ o, info: getLiveInfo(o, now) })).sort((a, b) => compareByDeadline(a.info, b.info));
  const actionable = withInfo.filter((x) => isActionable(x.info) && x.info.effectiveDeadline);
  // El "evento principal" del hero: el siguiente cierre CONFIRMADO
  const headliner = actionable.find((x) => !x.info.isEstimate) ?? actionable[0];
  const closingSoon = actionable.slice(0, 6);
  const health = withInfo.filter((x) => isActionable(x.info) && x.o.areas.includes("medicina")).slice(0, 3);

  const countries = [...new Set(open.map((o) => o.countryCode).filter((c) => c !== "XX"))];
  const confirmedCount = open.filter((o) => o.deadlineStatus === "confirmada").length;
  const fullyFunded = open.filter((o) => o.funding === "completo").length;
  const regionCounts = countByRegion(open);

  // Agenda: cuántos cierres hay en cada uno de los próximos 6 meses
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const items = withInfo.filter((x) => x.info.effectiveDeadline?.startsWith(key) && x.info.status !== "cerrada");
    return { key, label: d.toLocaleDateString("es-MX", { month: "long" }), year: d.getFullYear(), items };
  });

  return (
    <>
      {/* ============ 1. ESCENARIO ============ */}
      <section className="stage relative overflow-hidden">
        <div className="dots pointer-events-none absolute inset-0 text-white/[0.06]" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:pb-24 lg:pt-20">
          <div>
            <p className="kicker inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5">
              <span className="live-dot" aria-hidden /> Temporada de convocatorias {now.getFullYear() + (now.getMonth() >= 9 ? 1 : 0)} · en vivo
            </p>
            <h1 className="display mt-6 text-5xl sm:text-7xl lg:text-[5.5rem]">
              Tu próxima gran <span className="text-lime">oportunidad</span> tiene fecha.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/75">
              Becas, rotaciones clínicas, investigación y congresos para estudiantes de salud de México. Con cuenta regresiva, fechas revisadas y un match hecho para ti.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/oportunidades" className="btn btn-live">
                Explorar oportunidades <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/para-ti" className="btn border border-white/30 hover:border-white">
                <Sparkles className="h-4 w-4 text-lime" /> Hacer mi match
              </Link>
            </div>
            <dl className="mt-12 grid max-w-xl grid-cols-2 gap-6 sm:grid-cols-4">
              {[
                [open.length, "oportunidades"],
                [countries.length, "países"],
                [fullyFunded, "cubren todo"],
                [confirmedCount, "fechas confirmadas"],
              ].map(([n, label]) => (
                <div key={label as string}>
                  <dt className="kicker text-white/60">{label}</dt>
                  <dd className="display text-4xl">{n}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Boleto principal con la cuenta regresiva */}
          {headliner && headliner.info.effectiveDeadline && (
            <div className="self-center">
              <div className="rounded-[28px] border border-white/15 bg-white/[0.06] p-6 backdrop-blur-md">
                <p className="kicker text-lime">Siguiente cierre</p>
                <Link href={`/oportunidades/${headliner.o.slug}`} className="mt-2 block text-2xl font-bold leading-tight hover:underline">
                  {headliner.o.title}
                </Link>
                <p className="mt-1 text-sm text-white/70">
                  {countryFlag(headliner.o.countryCode)} {countryName(headliner.o.countryCode)} · {headliner.o.organization}
                </p>
                <div className="my-6 border-t-2 border-dashed border-white/20" />
                <Countdown deadline={headliner.info.effectiveDeadline} initialNow={nowMs} variant="big" isEstimate={headliner.info.isEstimate} />
                <p className="mt-4 text-sm text-white/70">Cierra el {formatDate(headliner.info.effectiveDeadline)}</p>
              </div>
            </div>
          )}
        </div>

        {/* ============ 2. MARQUESINA DE PAÍSES ============ */}
        <div className="relative overflow-hidden border-t border-white/10 py-4" aria-label="Países con oportunidades">
          <div className="marquee gap-8 whitespace-nowrap">
            {/* Duplicamos la lista para que el desplazamiento sea continuo */}
            {[...countries, ...countries].map((c, i) => (
              <span key={`${c}-${i}`} className="kicker text-white/70" aria-hidden={i >= countries.length}>
                {countryFlag(c)} {countryName(c)}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ============ 3. CIERRAN PRONTO ============ */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
        <SectionHead kicker="Últimos boletos" title="Cierran pronto" href="/oportunidades?estado=abiertas" cta="Ver todas las abiertas" />
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {closingSoon.map(({ o }) => (
            <TicketCard key={o.slug} opp={toLite(o)} now={nowMs} />
          ))}
        </div>
      </section>

      {/* ============ 4. LINE-UP POR REGIÓN ============ */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
        <SectionHead kicker="Line-up" title="Elige tu destino" href="/mapa" cta="Abrir el mapa" />
        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {REGION_ORDER.filter((r) => regionCounts[r]).map((r, i) => (
            <Link
              key={r}
              href={`/oportunidades?region=${r}`}
              className={`group relative overflow-hidden rounded-3xl border border-line p-5 transition hover:-translate-y-1 ${i === 0 ? "bg-live text-white" : i === 1 ? "bg-volt text-white" : i === 2 ? "bg-lime text-ink" : "bg-card"}`}
            >
              <p className="display text-5xl">{regionCounts[r]}</p>
              <p className="mt-2 font-semibold">{REGION_LABEL[r]}</p>
              <ArrowRight className="absolute right-4 top-4 h-4 w-4 opacity-0 transition group-hover:opacity-100" />
            </Link>
          ))}
        </div>
      </section>

      {/* ============ SALUD (lo más pedido) ============ */}
      {health.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
          <SectionHead kicker="Escenario principal" title="Para estudiantes de medicina" href="/oportunidades?area=medicina&estado=abiertas" cta="Ver más de medicina" />
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {health.map(({ o }) => (
              <TicketCard key={o.slug} opp={toLite(o)} now={nowMs} />
            ))}
          </div>
        </section>
      )}

      {/* ============ 5. AGENDA DE LA TEMPORADA ============ */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
        <SectionHead kicker="Programa" title="La agenda de la temporada" href="/calendario" cta="Ver agenda completa" />
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {months.map((m, i) => (
            <li key={m.key}>
              <Link href={`/calendario#${m.key}`} className="block h-full rounded-3xl border border-line bg-card p-5 transition hover:border-fg">
                <p className="kicker text-fg-faint">Día {i + 1} · {m.year}</p>
                <p className="display mt-1 text-2xl capitalize">{m.label}</p>
                <p className="mt-4 text-sm">
                  <span className="display text-3xl">{m.items.length}</span> cierres
                </p>
                <ul className="mt-2 space-y-1 text-xs text-fg-soft">
                  {m.items.slice(0, 2).map((x) => (
                    <li key={x.o.slug} className="truncate">
                      {countryFlag(x.o.countryCode)} {x.o.title}
                    </li>
                  ))}
                </ul>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* ============ 6. SUPERPODERES ============ */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
        <SectionHead kicker="Incluido en tu pase" title="Superpoderes" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {POWERS.map((p) => (
            <Link key={p.title} href={p.href} className="group rounded-3xl border border-line bg-card p-6 transition hover:-translate-y-1 hover:border-fg">
              <p.icon className="h-6 w-6 text-live" aria-hidden />
              <h3 className="mt-4 text-lg font-bold">{p.title}</h3>
              <p className="mt-1 text-sm text-fg-soft">{p.text}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ============ 7. ALERTAS ============ */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
        <div className="stage relative overflow-hidden rounded-[32px] px-6 py-12 sm:px-12">
          <div className="relative max-w-2xl">
            <p className="kicker text-lime">No te pierdas ningún cierre</p>
            <h2 className="display mt-3 text-4xl sm:text-5xl">Que las fechas te busquen a ti.</h2>
            <p className="mt-4 text-white/75">
              Guarda oportunidades en tu agenda y llévalas a tu calendario con recordatorios 7 días y 1 día antes del cierre.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/alertas" className="btn btn-live">
                <Bell className="h-4 w-4" /> Activar alertas
              </Link>
              <Link href="/verificacion" className="btn border border-white/30 hover:border-white">
                <BadgeCheck className="h-4 w-4 text-lime" /> Revisado el {formatDate(LAST_CHECKED)}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** Encabezado de sección reutilizable. */
function SectionHead({ kicker, title, href, cta }: { kicker: string; title: string; href?: string; cta?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="kicker text-live">{kicker}</p>
        <h2 className="display mt-2 text-4xl sm:text-5xl">{title}</h2>
      </div>
      {href && cta && (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold hover:underline">
          {cta} <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

/** Las 9 funciones de la plataforma. */
const POWERS = [
  { icon: Sparkles, title: "Match personal", text: "Llenas tu perfil una vez y te ordenamos todo de mejor a peor ajuste.", href: "/para-ti" },
  { icon: Timer, title: "Cuenta regresiva viva", text: "Cada oportunidad muestra cuánto falta; lo urgente se marca en rojo.", href: "/oportunidades?estado=cierran_pronto" },
  { icon: Bell, title: "Alertas", text: "Recordatorios 7 días y 1 día antes en tu calendario, o por correo.", href: "/alertas" },
  { icon: CalendarDays, title: "Calendario exportable", text: "Un clic para pasar la fecha a Google Calendar, Apple u Outlook.", href: "/calendario" },
  { icon: CheckSquare, title: "Checklist de requisitos", text: "Marca lo que ya tienes: CV, cartas, idioma. Se guarda en tu navegador.", href: "/guardados" },
  { icon: Globe2, title: "Mapa del mundo", text: "Mira qué hay en cada país y filtra con un toque.", href: "/mapa" },
  { icon: Users, title: "Historias", text: "Lo que vivieron estudiantes de México que ya fueron.", href: "/historias" },
  { icon: BadgeCheck, title: "Sello de verificado", text: "Cada enlace muestra cuándo lo revisamos y si la fecha es oficial o estimada.", href: "/verificacion" },
  { icon: Layers, title: "Guardados y comparador", text: "Pon hasta tres lado a lado: costo, duración, idioma y requisitos.", href: "/comparar" },
] as const;

