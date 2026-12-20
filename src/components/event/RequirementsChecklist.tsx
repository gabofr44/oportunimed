"use client";

// =====================================================================
// Checklist de requisitos con barra de progreso
// ---------------------------------------------------------------------
// El estudiante marca lo que ya tiene (CV, cartas, idioma...). Se guarda
// en su navegador por oportunidad. Al completar todo, un mensaje de
// festejo (sin efectos que dependan de setState en useEffect).
// =====================================================================

import { Check } from "lucide-react";
import { useChecklist, useHydrated } from "@/lib/store";
import { cn } from "@/lib/utils";

export function RequirementsChecklist({ slug, requirements }: { slug: string; requirements: string[] }) {
  const hydrated = useHydrated();
  const { done, toggle } = useChecklist(slug, requirements.length);
  const count = hydrated ? done.length : 0;
  const pct = requirements.length ? Math.round((count / requirements.length) * 100) : 0;
  const complete = requirements.length > 0 && count === requirements.length;

  if (requirements.length === 0) {
    return <p className="text-fg-soft">La convocatoria no lista requisitos concretos; revisa la página oficial.</p>;
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de requisitos">
          <div className="h-full rounded-full bg-live transition-all" style={{ width: `${pct}%` }} />
        </div>
        <span className="kicker tabular-nums">
          {count}/{requirements.length}
        </span>
      </div>
      <ul className="space-y-2">
        {requirements.map((req, i) => {
          const checked = hydrated && done.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => toggle(i)}
                aria-pressed={checked}
                className={cn("flex w-full items-start gap-3 rounded-2xl border border-line p-3 text-left transition hover:border-fg", checked && "bg-bg-soft")}
              >
                <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border border-line-strong", checked && "border-live bg-live text-white")}>
                  {checked && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className={cn(checked && "text-fg-faint line-through")}>{req}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {complete && <p className="mt-4 rounded-2xl bg-lime p-3 font-semibold text-ink">🎉 ¡Tienes todo! Revisa la página oficial y envía tu solicitud.</p>}
      <p className="mt-3 text-xs text-fg-faint">Tu avance se guarda solo en este navegador.</p>
    </div>
  );
}
