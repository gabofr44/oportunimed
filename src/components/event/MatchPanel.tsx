"use client";

// =====================================================================
// Panel "¿Qué tanto encaja contigo?" en el detalle de una oportunidad.
// Explica el porcentaje con razones a favor y en contra, para que el
// número no sea una caja negra.
// =====================================================================

import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Opportunity } from "@/lib/catalog/types";
import { isProfileComplete, matchBreakdown } from "@/lib/catalog/match";
import { useHydrated, useProfile } from "@/lib/store";

export function MatchPanel({ opp }: { opp: Opportunity }) {
  const hydrated = useHydrated();
  const { profile } = useProfile();

  if (!hydrated) return null;
  if (!isProfileComplete(profile)) {
    return (
      <Link href="/para-ti" className="flex items-center gap-3 rounded-3xl bg-violet-soft p-5 text-violet">
        <Sparkles className="h-5 w-5 shrink-0" />
        <span className="text-sm font-medium">Llena tu perfil y te decimos qué tanto encaja esta oportunidad contigo.</span>
      </Link>
    );
  }

  const m = matchBreakdown(opp, profile);
  return (
    <div className="rounded-3xl bg-violet-soft p-5 text-ink">
      <p className="kicker text-violet">Tu match</p>
      <p className="display mt-1 text-5xl text-violet">{m.score}%</p>
      <ul className="mt-3 space-y-1 text-sm">
        {m.reasons.map((r) => (
          <li key={r}>✓ {r}</li>
        ))}
        {m.misses.map((r) => (
          <li key={r} className="text-ink/60">
            ✗ {r}
          </li>
        ))}
      </ul>
      <Link href="/para-ti" className="mt-3 inline-block text-xs font-semibold text-violet underline">
        Editar mi perfil
      </Link>
    </div>
  );
}
