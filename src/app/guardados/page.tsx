// =====================================================================
// /guardados — Mi agenda (favoritos guardados en el navegador)
// =====================================================================
import type { Metadata } from "next";
import { OPPORTUNITIES, SITE_URL, serverNow } from "@/lib/catalog";
import { toLite } from "@/lib/catalog/lite";
import { SavedAgenda } from "@/components/event/SavedAgenda";

export const metadata: Metadata = { title: "Mi agenda", robots: { index: false } };

export default function SavedPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Tus boletos</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Mi agenda</h1>
      <p className="mt-3 max-w-2xl text-fg-soft">Lo que guardaste, ordenado por fecha de cierre. Llévalo a tu calendario con un clic.</p>
      <div className="mt-10">
        <SavedAgenda items={OPPORTUNITIES.map(toLite)} serverNow={serverNow()} siteUrl={SITE_URL} />
      </div>
    </div>
  );
}
