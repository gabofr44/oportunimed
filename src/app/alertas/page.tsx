// =====================================================================
// /alertas — Que las fechas te busquen a ti
// ---------------------------------------------------------------------
// Dos caminos:
//   1. Calendario (funciona ya, sin cuenta): suscribirse al calendario de
//      Oportunimed o descargar tu agenda con recordatorios.
//   2. Correo semanal (requiere configurar Supabase + Resend en Vercel).
// =====================================================================
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, Heart } from "lucide-react";
import { SITE_URL } from "@/lib/catalog";
import { alertsEnabled } from "@/lib/alerts/server";
import { AlertForm } from "@/components/event/AlertForm";

export const dynamic = "force-dynamic"; // depende de ?estado= y de las variables del servidor

export const metadata: Metadata = {
  title: "Alertas",
  description: "Recibe recordatorios antes de cada cierre en tu calendario o un resumen semanal por correo.",
};

const MESSAGES: Record<string, { ok: boolean; text: string }> = {
  confirmada: { ok: true, text: "¡Suscripción confirmada! Te escribiremos cuando algo de lo que elegiste esté por cerrar." },
  baja: { ok: true, text: "Listo, te diste de baja y borramos tu correo." },
  vencido: { ok: false, text: "El enlace de confirmación venció. Vuelve a suscribirte abajo." },
  invalido: { ok: false, text: "El enlace no es válido o ya se usó." },
  "intenta-luego": { ok: false, text: "Algo falló de nuestro lado. Inténtalo en unos minutos." },
};

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { estado } = await searchParams;
  const msg = estado ? MESSAGES[estado] : undefined;
  const calendarFeed = `${SITE_URL}/calendario.ics`;
  const enabled = alertsEnabled();

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Recordatorios</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Alertas</h1>
      <p className="mt-3 max-w-2xl text-fg-soft">Elige cómo quieres enterarte antes de cada cierre.</p>

      {msg && <p role="status" className={`mt-6 rounded-2xl p-4 ${msg.ok ? "bg-lime text-ink" : "bg-live-soft text-live"}`}>{msg.text}</p>}

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section className="space-y-4">
          <h2 className="display text-3xl">En tu calendario</h2>
          <p className="text-fg-soft">Funciona ya, sin cuenta y sin dar tu correo.</p>
          <div className="rounded-[28px] border border-line bg-card p-6">
            <Heart className="h-5 w-5 text-live" />
            <h3 className="mt-3 font-bold">Solo lo que guardaste</h3>
            <p className="mt-1 text-sm text-fg-soft">Guarda oportunidades con el corazón y en “Mi agenda” toca “Pasar todo a mi calendario”. Trae recordatorios 7 días y 1 día antes.</p>
            <Link href="/guardados" className="btn btn-ink mt-4">Ir a mi agenda</Link>
          </div>
          <div className="rounded-[28px] border border-line bg-card p-6">
            <CalendarPlus className="h-5 w-5 text-volt" />
            <h3 className="mt-3 font-bold">Todo el catálogo, siempre al día</h3>
            <p className="mt-1 text-sm text-fg-soft">
              En Google Calendar: “Otros calendarios” → “+” → “Desde URL”, y pega esta dirección. Se actualiza solo cuando agregamos o corregimos fechas.
            </p>
            <code className="mt-3 block overflow-x-auto rounded-xl bg-bg-soft p-3 text-xs">{calendarFeed}</code>
          </div>
        </section>
        <section className="space-y-4">
          <h2 className="display text-3xl">Por correo</h2>
          <p className="text-fg-soft">Un resumen semanal con lo que cierra en las próximas tres semanas, según tus áreas y regiones.</p>
          {!enabled && <p className="rounded-2xl bg-violet-soft p-3 text-sm text-violet">Las alertas por correo se activan muy pronto. Mientras, usa el calendario.</p>}
          <AlertForm enabled={enabled} />
        </section>
      </div>
    </div>
  );
}
