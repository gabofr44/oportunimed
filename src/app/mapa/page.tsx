// =====================================================================
// /mapa — Oportunidades por país y región
// =====================================================================
import type { Metadata } from "next";
import Link from "next/link";
import { OPPORTUNITIES, REGION_LABEL, REGION_ORDER, countByCountry, countByRegion, countryFlag, countryName } from "@/lib/catalog";
import { WorldMap } from "@/components/event/WorldMap";

export const metadata: Metadata = {
  title: "Mapa de oportunidades",
  description: "Mira en qué países hay becas, rotaciones e investigación para estudiantes mexicanos de salud.",
};

export default function MapPage() {
  const list = OPPORTUNITIES.filter((o) => o.openToMexicans);
  const byCountry = countByCountry(list);
  const byRegion = countByRegion(list);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Gira mundial</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Mapa</h1>
      <p className="mt-3 max-w-xl text-fg-soft">
        {Object.keys(byCountry).filter((c) => c !== "XX").length} países y {byCountry.XX ?? 0} programas globales o en línea.
      </p>

      <div className="mt-8 rounded-[32px] border border-line bg-card p-4 sm:p-8">
        <WorldMap counts={byCountry} />
      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {REGION_ORDER.filter((r) => byRegion[r]).map((r) => {
          const countries = [...new Set(list.filter((o) => o.region === r).map((o) => o.countryCode))];
          return (
            <section key={r} className="rounded-3xl border border-line bg-card p-6">
              <div className="flex items-baseline justify-between">
                <h2 className="display text-2xl">{REGION_LABEL[r]}</h2>
                <span className="display text-3xl text-live">{byRegion[r]}</span>
              </div>
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {countries.map((c) => (
                  <li key={c}>
                    <Link href={`/oportunidades?region=${r}${c !== "XX" ? `&q=${encodeURIComponent(countryName(c))}` : ""}`} className="chip text-xs">
                      {countryFlag(c)} {countryName(c)} <span className="text-fg-faint">{list.filter((o) => o.region === r && o.countryCode === c).length}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/oportunidades?region=${r}`} className="mt-4 inline-block text-sm font-semibold hover:underline">
                Ver todas →
              </Link>
            </section>
          );
        })}
      </div>
    </div>
  );
}
