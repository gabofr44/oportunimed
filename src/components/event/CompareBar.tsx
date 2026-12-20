"use client";

// =====================================================================
// Barra flotante del comparador: aparece abajo cuando hay al menos una
// oportunidad seleccionada para comparar.
// =====================================================================

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, X } from "lucide-react";
import { COMPARE_MAX, useCompare, useHydrated } from "@/lib/store";

export function CompareBar() {
  const hydrated = useHydrated();
  const compare = useCompare();
  const pathname = usePathname();
  // No la mostramos en la propia página del comparador.
  if (!hydrated || compare.list.length === 0 || pathname === "/comparar") return null;

  return (
    <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <div className="flex items-center gap-3 rounded-full bg-ink py-2 pl-5 pr-2 text-sm text-white shadow-2xl">
        <ArrowLeftRight className="h-4 w-4 text-lime" aria-hidden />
        <span>
          Comparando <strong>{compare.list.length}</strong> de {COMPARE_MAX}
        </span>
        <Link href="/comparar" className="btn btn-live py-1.5 text-sm">
          Ver comparación
        </Link>
        <button type="button" onClick={compare.clear} className="rounded-full p-1.5 hover:bg-white/10" aria-label="Vaciar comparador">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
