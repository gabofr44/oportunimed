// =====================================================================
// /historias — Experiencias reales de estudiantes que ya fueron
// ---------------------------------------------------------------------
// IMPORTANTE: aquí solo van historias REALES, enviadas por sus autores y
// con su permiso. No se inventan testimonios. Para agregar una, edita
// src/data/stories.json (ver el formato en ese archivo).
// =====================================================================
import type { Metadata } from "next";
import Link from "next/link";
import { Quote } from "lucide-react";
import stories from "@/data/stories.json";
import { getOpportunity, countryFlag, countryName } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Historias de quienes ya fueron",
  description: "Experiencias de estudiantes de México que ganaron becas, rotaciones e investigación en el extranjero.",
};

interface Story {
  name: string;
  school: string;
  opportunitySlug: string | null;
  year: number;
  quote: string;
  tip: string;
}

const SUBMIT_URL = `https://github.com/gabofr44/oportunimed/issues/new?${new URLSearchParams({
  title: "Mi historia para Oportunimed",
  body: "Nombre (como quieres que aparezca):\nEscuela y carrera:\nOportunidad que ganaste y año:\nTu experiencia en 3-4 líneas:\nUn consejo para quien va a aplicar:\n\nAl enviar esto aceptas que se publique en Oportunimed.",
})}`;

export default function StoriesPage() {
  const list = stories as Story[];
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Detrás del escenario</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Historias</h1>
      <p className="mt-3 max-w-2xl text-fg-soft">Lo que vivieron estudiantes de México que ya aplicaron. Solo publicamos historias reales, enviadas por sus protagonistas.</p>

      {list.length > 0 ? (
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {list.map((s) => {
            const opp = s.opportunitySlug ? getOpportunity(s.opportunitySlug) : undefined;
            return (
              <figure key={s.name + s.year} className="rounded-[28px] border border-line bg-card p-7">
                <Quote className="h-6 w-6 text-live" aria-hidden />
                <blockquote className="mt-4 text-lg leading-relaxed">{s.quote}</blockquote>
                <p className="mt-4 rounded-2xl bg-lime p-3 text-sm text-ink"><strong>Consejo:</strong> {s.tip}</p>
                <figcaption className="mt-5 text-sm">
                  <strong>{s.name}</strong> · {s.school} · {s.year}
                  {opp && (
                    <Link href={`/oportunidades/${opp.slug}`} className="mt-1 block text-volt hover:underline">
                      {countryFlag(opp.countryCode)} {opp.title} ({countryName(opp.countryCode)})
                    </Link>
                  )}
                </figcaption>
              </figure>
            );
          })}
        </div>
      ) : (
        <div className="stage mt-10 rounded-[32px] p-10">
          <p className="display text-4xl">El primer testimonio puede ser el tuyo.</p>
          <p className="mt-3 max-w-xl text-white/75">
            ¿Ganaste una beca, hiciste una rotación o una estancia de investigación? Cuéntalo en cuatro líneas y ayuda a quien viene detrás.
          </p>
        </div>
      )}

      <div className="mt-10 rounded-[28px] border border-line bg-card p-7">
        <h2 className="display text-2xl">Comparte tu historia</h2>
        <p className="mt-2 text-fg-soft">Te pedimos tu nombre, escuela, la oportunidad, el año, tu experiencia y un consejo. La revisamos antes de publicarla.</p>
        <a href={SUBMIT_URL} target="_blank" rel="noopener noreferrer" className="btn btn-live mt-5">
          Enviar mi historia
        </a>
      </div>
    </div>
  );
}
