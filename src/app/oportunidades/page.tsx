// =====================================================================
// /oportunidades — Explorador del catálogo
// ---------------------------------------------------------------------
// La página del servidor solo arma la lista "ligera" y la pasa al
// explorador (componente de cliente). useSearchParams necesita un
// <Suspense> alrededor para que la página pueda generarse estática.
// =====================================================================

import type { Metadata } from "next";
import { Suspense } from "react";
import { OPPORTUNITIES, serverNow as getNow } from "@/lib/catalog";
import { toLite } from "@/lib/catalog/lite";
import { Explorer } from "@/components/event/Explorer";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Explorar oportunidades",
  description: "Busca y filtra becas, rotaciones clínicas, investigación, intercambios y congresos por región, área, nivel y financiamiento.",
};

export default function OpportunitiesPage() {
  const items = OPPORTUNITIES.map(toLite);
  const serverNow = getNow();
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <header className="mb-10">
        <p className="kicker text-live">Cartelera completa</p>
        <h1 className="display mt-2 text-5xl sm:text-6xl">Explorar</h1>
        <p className="mt-3 max-w-2xl text-fg-soft">
          {OPPORTUNITIES.length} oportunidades en México y el mundo. Filtra por lo que te importa y guarda las que te interesen en tu agenda.
        </p>
      </header>
      <Suspense fallback={<p className="text-fg-soft">Cargando cartelera…</p>}>
        <Explorer items={items} serverNow={serverNow} />
      </Suspense>
    </div>
  );
}
