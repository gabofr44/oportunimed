// =====================================================================
// /comparar — Comparador lado a lado (hasta 3)
// Aquí sí mandamos la ficha completa (beneficios, requisitos...) porque
// es justo lo que se compara.
// =====================================================================
import type { Metadata } from "next";
import { OPPORTUNITIES, serverNow } from "@/lib/catalog";
import { CompareTable } from "@/components/event/CompareTable";

export const metadata: Metadata = { title: "Comparar oportunidades", robots: { index: false } };

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Cara a cara</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Comparar</h1>
      <p className="mt-3 max-w-2xl text-fg-soft">Costo, duración, idioma y requisitos, lado a lado.</p>
      <div className="mt-10">
        <CompareTable items={OPPORTUNITIES} serverNow={serverNow()} />
      </div>
    </div>
  );
}
