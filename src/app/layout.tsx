// =====================================================================
// Layout raíz: fuentes, metadatos globales, tema y estructura común.
// =====================================================================

import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { CompareBar } from "@/components/event/CompareBar";
import { SITE_URL } from "@/lib/catalog";
import "./globals.css";

// Tres familias, cada una con un papel:
//  - Bricolage Grotesque: titulares tipo cartel de festival
//  - Inter: texto de lectura
//  - JetBrains Mono: datos de "credencial" (fechas, etiquetas)
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display-face", weight: ["600", "800"] });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono-face", weight: ["500"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Oportunimed · Becas, rotaciones e investigación para estudiantes de salud",
    template: "%s · Oportunimed",
  },
  description:
    "La temporada de convocatorias en un solo lugar: becas, rotaciones clínicas, investigación y congresos en México, EE. UU., Europa y Asia, con cuenta regresiva y fechas verificadas.",
  openGraph: {
    type: "website",
    locale: "es_MX",
    siteName: "Oportunimed",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf8f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0c22" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen">
        <Providers>
          {/* Enlace para saltar al contenido (accesibilidad con teclado) */}
          <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-live focus:px-4 focus:py-2 focus:text-white">
            Saltar al contenido
          </a>
          <Header />
          <main id="contenido">{children}</main>
          <Footer />
          <CompareBar />
        </Providers>
      </body>
    </html>
  );
}
