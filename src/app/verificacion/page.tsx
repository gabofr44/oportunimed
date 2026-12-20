// =====================================================================
// /verificacion — Cómo revisamos cada oportunidad (transparencia)
// =====================================================================
import type { Metadata } from "next";
import { BadgeCheck, CalendarCheck, CalendarClock, Infinity as InfinityIcon } from "lucide-react";
import { LAST_CHECKED, OPPORTUNITIES, formatDate } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Cómo verificamos",
  description: "Qué significa el sello de verificado, la diferencia entre fechas confirmadas y estimadas, y cómo reportar un error.",
};

export default function VerificationPage() {
  const confirmed = OPPORTUNITIES.filter((o) => o.deadlineStatus === "confirmada").length;
  const estimated = OPPORTUNITIES.filter((o) => o.deadlineStatus === "estimada").length;
  const continuous = OPPORTUNITIES.filter((o) => o.deadlineStatus === "continua").length;
  const ok = OPPORTUNITIES.filter((o) => o.urlStatus === "ok").length;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Control de acceso</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Cómo verificamos</h1>
      <p className="mt-3 text-fg-soft">Última revisión completa del catálogo: {formatDate(LAST_CHECKED)}.</p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <Card icon={<BadgeCheck className="h-6 w-6 text-volt" />} title={`${ok} de ${OPPORTUNITIES.length} enlaces verificados`}>
          Abrimos la página oficial de cada convocatoria (no blogs ni agregadores) y confirmamos que existe y describe el programa.
        </Card>
        <Card icon={<CalendarCheck className="h-6 w-6 text-live" />} title={`${confirmed} fechas confirmadas`}>
          La fecha de cierre aparece publicada en la página oficial del ciclo vigente.
        </Card>
        <Card icon={<CalendarClock className="h-6 w-6 text-violet" />} title={`${estimated} fechas estimadas`}>
          La convocatoria nueva aún no sale. Calculamos la fecha con el ciclo anterior y la marcamos como aproximada, con borde punteado en la agenda.
        </Card>
        <Card icon={<InfinityIcon className="h-6 w-6" />} title={`${continuous} abiertas todo el año`}>
          Reciben solicitudes de forma continua, sin una fecha única de cierre.
        </Card>
      </div>

      <section className="mt-12 space-y-4 text-fg-soft">
        <h2 className="display text-3xl text-fg">Reglas del catálogo</h2>
        <p>Solo incluimos programas a los que puede aplicar un estudiante de una universidad mexicana. Si un programa muy conocido no los acepta, lo mostramos con una advertencia y oculto por defecto.</p>
        <p>Cada ficha dice de dónde salió la fecha. Aun así, las convocatorias cambian: confirma siempre en la página oficial antes de postular.</p>
        <p>¿Encontraste un enlace caído o una fecha distinta? Usa el botón “Reportar un error” en la ficha de la oportunidad.</p>
      </section>
    </div>
  );
}

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-line bg-card p-6">
      {icon}
      <h3 className="mt-3 font-bold">{title}</h3>
      <p className="mt-1 text-sm text-fg-soft">{children}</p>
    </div>
  );
}
