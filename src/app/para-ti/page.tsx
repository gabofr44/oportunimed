// =====================================================================
// /para-ti — Match personal
// =====================================================================
import type { Metadata } from "next";
import { OPPORTUNITIES, serverNow } from "@/lib/catalog";
import { toLite } from "@/lib/catalog/lite";
import { ProfileMatch } from "@/components/event/ProfileMatch";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Tu match personal",
  description: "Dinos tu etapa, tu área y a dónde quieres ir, y te ordenamos las oportunidades de mejor a peor ajuste.",
};

export default function ForYouPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Tu pase personalizado</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Para ti</h1>
      <p className="mt-3 max-w-2xl text-fg-soft">Responde cinco preguntas con un toque. Calculamos qué tanto encaja cada oportunidad contigo y te explicamos por qué.</p>
      <div className="mt-10">
        <ProfileMatch items={OPPORTUNITIES.map(toLite)} serverNow={serverNow()} />
      </div>
    </div>
  );
}
