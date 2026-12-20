"use client";

// =====================================================================
// Encabezado: logo tipo credencial, navegación, contador de "Mi agenda"
// y cambio de tema claro/oscuro. En celular la navegación se abre en un
// panel a pantalla completa.
// =====================================================================

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTheme } from "next-themes";
import { Menu, Moon, Sun, X, Heart } from "lucide-react";
import { useHydrated, useSaved } from "@/lib/store";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/oportunidades", label: "Explorar" },
  { href: "/calendario", label: "Agenda" },
  { href: "/mapa", label: "Mapa" },
  { href: "/para-ti", label: "Para ti" },
  { href: "/como-postular", label: "Cómo postular" },
];

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {/* Isotipo: una "entrada" con una cruz médica */}
      <span className="relative grid h-8 w-8 place-items-center rounded-lg bg-live text-white" aria-hidden>
        <span className="display text-lg leading-none">+</span>
        <span className="absolute -right-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-bg" />
        <span className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-bg" />
      </span>
      <span className="display text-xl tracking-tight">
        Oportuni<span className="text-live">med</span>
      </span>
    </span>
  );
}

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const saved = useSaved();

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="Oportunimed, inicio" onClick={() => setOpen(false)}>
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Principal">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:bg-bg-soft",
                isActive(item.href) && "bg-fg text-bg hover:bg-fg",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <Link
            href="/guardados"
            className="relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium hover:bg-bg-soft"
            aria-label={`Mi agenda${hydrated && saved.list.length ? `, ${saved.list.length} guardadas` : ""}`}
          >
            <Heart className="h-4 w-4" />
            <span className="hidden sm:inline">Mi agenda</span>
            {hydrated && saved.list.length > 0 && (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-live px-1 text-[11px] font-bold text-white">{saved.list.length}</span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="rounded-full p-2 hover:bg-bg-soft"
            aria-label="Cambiar entre tema claro y oscuro"
          >
            {/* Antes de hidratar no sabemos el tema: mostramos ambos íconos según la clase .dark */}
            <Sun className="hidden h-4 w-4 dark:block" />
            <Moon className="h-4 w-4 dark:hidden" />
          </button>
          <button type="button" className="rounded-full p-2 hover:bg-bg-soft md:hidden" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="menu-movil" aria-label="Abrir menú">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Menú móvil */}
      {open && (
        <nav id="menu-movil" className="border-t border-line bg-bg px-4 pb-6 pt-2 md:hidden" aria-label="Principal móvil">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={cn("display block py-3 text-3xl", isActive(item.href) && "text-live")}>
              {item.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
