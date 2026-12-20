"use client";

// =====================================================================
// "Para ti": formulario de perfil + tus mejores matches
// ---------------------------------------------------------------------
// El perfil se guarda SOLO en este navegador (localStorage). Mientras el
// estudiante elige opciones, la lista de matches se recalcula al momento.
// =====================================================================

import { useMemo, useState } from "react";
import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";
import type { Opportunity, StudentProfile } from "@/lib/catalog/types";
import { ALL_AREAS, ALL_LEVELS } from "@/lib/catalog/filters";
import { AREA_LABEL, LEVEL_LABEL, REGION_LABEL, REGION_ORDER } from "@/lib/catalog/labels";
import { EMPTY_PROFILE, isProfileComplete, matchScore } from "@/lib/catalog/match";
import { getLiveInfo, isActionable } from "@/lib/catalog/status";
import { useHydrated, useNow, useProfile } from "@/lib/store";
import { TicketCard } from "./TicketCard";

const LANGUAGES = ["español", "inglés", "francés", "alemán", "portugués", "italiano", "japonés", "chino", "coreano"];

export function ProfileMatch({ items, serverNow }: { items: Opportunity[]; serverNow: number }) {
  const hydrated = useHydrated();
  const { profile, save } = useProfile();
  // Borrador local del formulario; arranca con el perfil guardado (si hay).
  const [draft, setDraft] = useState<StudentProfile | null>(null);
  const current = draft ?? profile ?? EMPTY_PROFILE;
  const now = useNow(serverNow);
  const hourKey = Math.floor(now / 3_600_000);

  /** Cambia el borrador y lo guarda de inmediato (no hay botón "guardar" que olvidar). */
  function set(next: Partial<StudentProfile>) {
    const merged = { ...current, ...next };
    setDraft(merged);
    save(merged);
  }

  function toggle<K extends "levels" | "areas" | "regions" | "languages">(key: K, value: string) {
    const list = current[key] as string[];
    set({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] } as Partial<StudentProfile>);
  }

  const complete = isProfileComplete(current);
  const top = useMemo(() => {
    if (!complete) return [];
    const d = new Date(now);
    return items
      .filter((o) => isActionable(getLiveInfo(o, d)) || getLiveInfo(o, d).status === "proxima_edicion")
      .map((o) => ({ o, s: matchScore(o, current, d) }))
      .filter((x) => x.s >= 60)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete, current, items, hourKey]);

  if (!hydrated) return <p className="text-fg-soft">Cargando tu perfil…</p>;

  return (
    <div className="grid gap-10 lg:grid-cols-[22rem_1fr]">
      <form className="space-y-6 rounded-[28px] border border-line bg-card p-6" onSubmit={(e) => e.preventDefault()} aria-label="Tu perfil">
        <p className="flex items-center gap-2 text-xs text-fg-faint">
          <Lock className="h-3.5 w-3.5" /> Se guarda solo en este navegador. No pedimos tu nombre ni tu correo.
        </p>
        <Group title="1. ¿En qué etapa estás?" hint="Puedes elegir varias">
          {ALL_LEVELS.map((l) => (
            <Chip key={l} on={current.levels.includes(l)} onClick={() => toggle("levels", l)}>
              {LEVEL_LABEL[l]}
            </Chip>
          ))}
        </Group>
        <Group title="2. ¿Qué estudias o te interesa?">
          {ALL_AREAS.filter((a) => a !== "general").map((a) => (
            <Chip key={a} on={current.areas.includes(a)} onClick={() => toggle("areas", a)}>
              {AREA_LABEL[a]}
            </Chip>
          ))}
        </Group>
        <Group title="3. ¿A dónde te gustaría ir?" hint="Si no eliges, cuentan todas">
          {REGION_ORDER.map((r) => (
            <Chip key={r} on={current.regions.includes(r)} onClick={() => toggle("regions", r)}>
              {REGION_LABEL[r]}
            </Chip>
          ))}
        </Group>
        <Group title="4. ¿Qué idiomas dominas?">
          {LANGUAGES.map((l) => (
            <Chip key={l} on={current.languages.includes(l)} onClick={() => toggle("languages", l)}>
              <span className="capitalize">{l}</span>
            </Chip>
          ))}
        </Group>
        <Group title="5. ¿Qué tanto apoyo económico necesitas?">
          {(
            [
              ["cualquiera", "Me sirve cualquiera"],
              ["parcial", "Al menos una parte"],
              ["completo", "Que cubra todo"],
            ] as const
          ).map(([v, label]) => (
            <Chip key={v} on={current.fundingNeeded === v} onClick={() => set({ fundingNeeded: v })}>
              {label}
            </Chip>
          ))}
        </Group>
      </form>

      <section aria-live="polite">
        {!complete ? (
          <div className="stage rounded-[32px] p-10">
            <Sparkles className="h-8 w-8 text-lime" />
            <p className="display mt-4 text-4xl">Elige tu etapa y tu área para ver tus matches.</p>
            <p className="mt-3 text-white/70">Con eso basta. Lo demás afina el resultado.</p>
          </div>
        ) : top.length === 0 ? (
          <div className="rounded-[32px] border border-dashed border-line-strong p-10 text-center">
            <p className="display text-3xl">Aún no hay matches altos</p>
            <p className="mt-2 text-fg-soft">Prueba quitando regiones o el requisito de financiamiento completo.</p>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <h2 className="display text-3xl">Tus mejores matches</h2>
              <Link href="/oportunidades?orden=match" className="text-sm font-semibold hover:underline">
                Ver todo ordenado por match →
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {top.map(({ o, s }) => (
                <TicketCard key={o.slug} opp={o} now={now} match={s} />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">
        {title} {hint && <span className="text-xs font-normal text-fg-faint">· {hint}</span>}
      </legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}
