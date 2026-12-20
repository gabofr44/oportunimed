// =====================================================================
// Pie de página: enlaces secundarios y el sello de verificación global.
// =====================================================================

import Link from "next/link";
import { Logo } from "./Header";
import { LAST_CHECKED, OPPORTUNITIES, formatDate } from "@/lib/catalog";

const LINKS = [
  { href: "/oportunidades", label: "Explorar" },
  { href: "/calendario", label: "Agenda" },
  { href: "/mapa", label: "Mapa" },
  { href: "/para-ti", label: "Mi match" },
  { href: "/guardados", label: "Mi agenda" },
  { href: "/comparar", label: "Comparar" },
  { href: "/alertas", label: "Alertas" },
  { href: "/historias", label: "Historias" },
  { href: "/como-postular", label: "Cómo postular" },
  { href: "/verificacion", label: "Cómo verificamos" },
  { href: "/privacidad", label: "Privacidad" },
];

export function Footer() {
  return (
    <footer className="stage mt-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.2fr_2fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-sm text-sm text-white/70">
            Becas, rotaciones, investigación y congresos para estudiantes de salud de México, en un solo lugar y con fechas revisadas.
          </p>
          <p className="kicker text-lime">
            {OPPORTUNITIES.length} oportunidades · revisadas el {formatDate(LAST_CHECKED)}
          </p>
        </div>
        <nav aria-label="Pie de página" className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="text-white/80 hover:text-white">
              {l.label}
            </Link>
          ))}
          <a href="https://github.com/gabofr44/oportunimed" target="_blank" rel="noopener noreferrer" className="text-white/80 hover:text-white">
            Código en GitHub
          </a>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-white/50 sm:px-6">
          © {new Date(LAST_CHECKED).getFullYear()} Oportunimed. Verifica siempre la información en la página oficial de cada convocatoria antes de postular.
        </p>
      </div>
    </footer>
  );
}
