// =====================================================================
// Mapa del mundo (componente de SERVIDOR)
// ---------------------------------------------------------------------
// Dibujamos el mapa como SVG en el servidor con d3-geo + world-atlas
// (Natural Earth 1:110m, dominio público). El navegador recibe solo el
// SVG final: cero JavaScript extra y carga instantánea en el celular.
//
// - Los países con oportunidades se pintan en coral; el tono depende de
//   cuántas hay.
// - Encima va una "burbuja" con el número; al tocarla se abre la
//   cartelera filtrada por ese país.
// - Singapur y Hong Kong son demasiado pequeños para el mapa 1:110m, así
//   que solo llevan burbuja (con coordenadas fijas).
// =====================================================================

import Link from "next/link";
import { geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import { countryName } from "@/lib/catalog/labels";

/**
 * world-atlas identifica países con el código numérico ISO 3166-1;
 * nuestro catálogo usa el alfa-2. Tabla solo con los países que usamos
 * (si agregas un país nuevo al catálogo, agrégalo aquí).
 */
const NUMERIC: Record<string, string> = {
  MX: "484", US: "840", CA: "124", GB: "826", FR: "250", DE: "276", CH: "756", SE: "752", ES: "724",
  HU: "348", IT: "380", NL: "528", AT: "040", IE: "372", JP: "392", CN: "156", KR: "410", TH: "764",
  TW: "158", IN: "356", IL: "376", AU: "036", PE: "604", BR: "076", CO: "170", CL: "152", ZA: "710",
  PT: "620", BE: "056", DK: "208", NO: "578", FI: "246", PL: "616", CZ: "203", AR: "032", NZ: "554",
};

/** Países sin polígono en 1:110m: [longitud, latitud]. */
const POINTS: Record<string, [number, number]> = {
  SG: [103.82, 1.35],
  HK: [114.17, 22.32],
};

const WIDTH = 960;
const HEIGHT = 500;

export function WorldMap({ counts }: { counts: Record<string, number> }) {
  const topo = world as unknown as Topology<{ countries: GeometryCollection }>;
  const countries = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, { name: string }>;

  const projection = geoNaturalEarth1().fitSize([WIDTH, HEIGHT], countries);
  // digits(1): una decimal basta a esta escala y aligera el HTML de la página (~20 %)
  const path = geoPath(projection).digits(1);
  const max = Math.max(1, ...Object.values(counts));

  // Índice inverso: código numérico → alfa-2
  const byNumeric = new Map(Object.entries(NUMERIC).map(([a2, num]) => [num, a2]));

  // Burbujas: centroide del polígono o coordenada fija
  const bubbles: Array<{ code: string; x: number; y: number; n: number }> = [];
  for (const [code, n] of Object.entries(counts)) {
    if (code === "XX" || !n) continue;
    let point: [number, number] | null = null;
    if (POINTS[code]) point = projection(POINTS[code]);
    else {
      const f = countries.features.find((ft) => String(ft.id) === NUMERIC[code]);
      // Para EE. UU. y Francia el centroide cae raro por territorios lejanos: usamos coordenadas fijas.
      const fixed: Record<string, [number, number]> = { US: [-98, 39], FR: [2.3, 46.6], NL: [5.3, 52.2], CN: [104, 35], CA: [-100, 58] };
      if (fixed[code]) point = projection(fixed[code]);
      else if (f) point = projection(geoCentroid(f as Feature));
    }
    if (point) bubbles.push({ code, x: point[0], y: point[1], n });
  }
  // Las burbujas grandes van primero para que las chicas queden encima
  bubbles.sort((a, b) => b.n - a.n);

  return (
    <figure>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img" aria-label="Mapa del mundo con el número de oportunidades por país">
        <g>
          {countries.features.map((f) => {
            const a2 = byNumeric.get(String(f.id));
            const n = a2 ? counts[a2] ?? 0 : 0;
            // Opacidad proporcional: más oportunidades = coral más intenso
            const fill = n ? `rgba(255, 77, 46, ${0.25 + 0.6 * (n / max)})` : "var(--bg-soft)";
            return <path key={String(f.id) + f.properties.name} d={path(f) ?? undefined} fill={fill} stroke="var(--line-strong)" strokeWidth={0.4} />;
          })}
        </g>
        <g>
          {bubbles.map((b) => {
            const r = 9 + 10 * Math.sqrt(b.n / max);
            return (
              <Link key={b.code} href={`/oportunidades?q=${encodeURIComponent(countryName(b.code))}`} aria-label={`${countryName(b.code)}: ${b.n} oportunidades`}>
                <g className="cursor-pointer transition-opacity hover:opacity-80">
                  <circle cx={b.x} cy={b.y} r={r} fill="#0d0c22" stroke="#c8f53c" strokeWidth={1.5} />
                  <text x={b.x} y={b.y} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={r > 13 ? 12 : 10} fontWeight={700}>
                    {b.n}
                  </text>
                  <title>{`${countryName(b.code)}: ${b.n}`}</title>
                </g>
              </Link>
            );
          })}
        </g>
      </svg>
      <figcaption className="mt-2 text-xs text-fg-faint">Mapa: Natural Earth (dominio público). Toca un número para ver las oportunidades de ese país.</figcaption>
    </figure>
  );
}
