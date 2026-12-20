"use client";

// =====================================================================
// Explorador de oportunidades (búsqueda + filtros + resultados)
// ---------------------------------------------------------------------
// - Los filtros viven en la URL (?region=asia&tipo=beca...). Así se pueden
//   compartir por WhatsApp y el botón "atrás" del navegador funciona.
// - Todo se filtra en el navegador: es instantáneo y no necesita servidor.
// - Si el estudiante llenó su perfil, se muestra el % de match en cada
//   entrada y se puede ordenar por "mejor para mí".
// =====================================================================

import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Search, SlidersHorizontal, X, Sparkles } from "lucide-react";
import type { Opportunity } from "@/lib/catalog/types";
import {
  applyFilters,
  activeFilterCount,
  filtersFromParams,
  filtersToParams,
  EMPTY_FILTERS,
  ALL_AREAS,
  ALL_FUNDING,
  ALL_LEVELS,
  ALL_TYPES,
  type Filters,
} from "@/lib/catalog/filters";
import { AREA_LABEL, FUNDING_LABEL, LEVEL_LABEL, REGION_LABEL, REGION_ORDER, TYPE_LABEL, countryName } from "@/lib/catalog/labels";
import { isProfileComplete, matchScore } from "@/lib/catalog/match";
import { useHydrated, useNow, useProfile } from "@/lib/store";
import { TicketCard } from "./TicketCard";
import { cn } from "@/lib/utils";

const PAGE = 24;

interface Props {
  items: Opportunity[];
  /** "Ahora" según el servidor (primer render). */
  serverNow: number;
}

export function Explorer({ items, serverNow }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  const hydrated = useHydrated();
  const { profile } = useProfile();
  const [showFilters, setShowFilters] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  // Texto del buscador como estado local (para no perder el foco al escribir).
  const [q, setQ] = useState(() => params.get("q") ?? "");

  // Después de hidratar usamos la hora real del navegador.
  const now = useNow(serverNow);
  const hourKey = Math.floor(now / 3_600_000);
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(params.toString())), [params]);
  const hasProfile = hydrated && isProfileComplete(profile);

  const results = useMemo(
    () =>
      applyFilters(items, filters, new Date(now), countryName, hasProfile && profile ? (o) => matchScore(o, profile, new Date(now)) : undefined),
    // `now` cambia en cada render tras hidratar; redondeamos a la hora para no recalcular de más.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, filters, hourKey, hasProfile, profile],
  );

  /** Actualiza la URL con nuevos filtros (sin recargar ni subir el scroll). */
  function update(next: Partial<Filters>) {
    if (next.q !== undefined) setQ(next.q);
    const merged = { ...filters, ...next };
    const qs = filtersToParams(merged);
    setLimit(PAGE);
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  /** Agrega o quita un valor de una lista de filtros. */
  function toggle<K extends "regions" | "types" | "areas" | "levels" | "funding">(key: K, value: Filters[K][number]) {
    const list = filters[key] as string[];
    update({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] } as Partial<Filters>);
  }

  const active = activeFilterCount(filters);

  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
      {/* ---------------- Panel de filtros ---------------- */}
      <aside className={cn("space-y-6 lg:block", showFilters ? "block" : "hidden")} aria-label="Filtros">
        <FilterGroup title="Región">
          {REGION_ORDER.map((r) => (
            <Chip key={r} pressed={filters.regions.includes(r)} onClick={() => toggle("regions", r)}>
              {REGION_LABEL[r]}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup title="Tipo">
          {ALL_TYPES.map((t) => (
            <Chip key={t} pressed={filters.types.includes(t)} onClick={() => toggle("types", t)}>
              {TYPE_LABEL[t]}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup title="Área">
          {ALL_AREAS.map((a) => (
            <Chip key={a} pressed={filters.areas.includes(a)} onClick={() => toggle("areas", a)}>
              {AREA_LABEL[a]}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup title="Nivel">
          {ALL_LEVELS.map((l) => (
            <Chip key={l} pressed={filters.levels.includes(l)} onClick={() => toggle("levels", l)}>
              {LEVEL_LABEL[l]}
            </Chip>
          ))}
        </FilterGroup>
        <FilterGroup title="Financiamiento">
          {ALL_FUNDING.map((f) => (
            <Chip key={f} pressed={filters.funding.includes(f)} onClick={() => toggle("funding", f)}>
              {FUNDING_LABEL[f]}
            </Chip>
          ))}
        </FilterGroup>
        <label className="flex cursor-pointer items-start gap-2 text-sm text-fg-soft">
          <input type="checkbox" className="mt-1 accent-live" checked={!filters.onlyMexicans} onChange={(e) => update({ onlyMexicans: !e.target.checked })} />
          Mostrar también las que no aceptan estudiantes mexicanos
        </label>
        {active > 0 && (
          <button type="button" onClick={() => update({ ...EMPTY_FILTERS, q: filters.q })} className="text-sm font-semibold text-live hover:underline">
            Quitar filtros ({active})
          </button>
        )}
      </aside>

      {/* ---------------- Resultados ---------------- */}
      <section aria-label="Resultados">
        {/* Barra de búsqueda y estado */}
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Buscar</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" aria-hidden />
              <input
                type="search"
                value={q}
                onChange={(e) => update({ q: e.target.value })}
                placeholder="Busca: Japón, neurociencias, MEXT, verano…"
                maxLength={80}
                className="w-full rounded-full border border-line-strong bg-card py-3 pl-11 pr-4 outline-none focus:border-fg"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className="btn btn-ghost lg:hidden"
              aria-expanded={showFilters}
              aria-label="Mostrar filtros"
            >
              <SlidersHorizontal className="h-4 w-4" />
              {active > 0 && <span className="rounded-full bg-live px-1.5 text-xs text-white">{active}</span>}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["todas", "Todas"],
                ["abiertas", "Abiertas ahora"],
                ["cierran_pronto", "Cierran en 30 días"],
              ] as const
            ).map(([value, label]) => (
              <Chip key={value} pressed={filters.status === value} onClick={() => update({ status: value })}>
                {value === "cierran_pronto" && <span className="live-dot" aria-hidden />}
                {label}
              </Chip>
            ))}
            <span className="mx-1 hidden h-5 w-px bg-line-strong sm:block" aria-hidden />
            <label className="ml-auto flex items-center gap-2 text-sm">
              <span className="text-fg-faint">Ordenar</span>
              <select
                value={filters.sort}
                onChange={(e) => update({ sort: e.target.value as Filters["sort"] })}
                className="rounded-full border border-line-strong bg-card px-3 py-1.5"
              >
                <option value="cierre">Lo que cierra primero</option>
                <option value="match" disabled={!hasProfile}>
                  Mejor para mí {hasProfile ? "" : "(llena tu perfil)"}
                </option>
                <option value="az">A–Z</option>
              </select>
            </label>
          </div>

          <p className="text-sm text-fg-soft" aria-live="polite">
            <strong className="text-fg">{results.length}</strong> {results.length === 1 ? "oportunidad" : "oportunidades"}
            {filters.q && (
              <>
                {" "}para “{filters.q}”{" "}
                <button type="button" className="ml-1 inline-flex items-center text-live" onClick={() => update({ q: "" })} aria-label="Borrar búsqueda">
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </p>
          {hydrated && !hasProfile && (
            <Link href="/para-ti" className="inline-flex w-fit items-center gap-2 rounded-full bg-violet-soft px-3 py-1.5 text-sm font-medium text-violet">
              <Sparkles className="h-4 w-4" /> Llena tu perfil en 30 segundos y te mostramos tu % de match
            </Link>
          )}
        </div>

        {results.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-line-strong p-10 text-center">
            <p className="display text-3xl">Nada por aquí… todavía</p>
            <p className="mt-2 text-fg-soft">Prueba con menos filtros o con otra palabra.</p>
            <button type="button" onClick={() => update({ ...EMPTY_FILTERS })} className="btn btn-ink mt-6">
              Ver todo el catálogo
            </button>
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {results.slice(0, limit).map(({ opp }) => (
                <TicketCard key={opp.slug} opp={opp} now={now} match={hasProfile && profile ? matchScore(opp, profile, new Date(now)) : null} />
              ))}
            </div>
            {results.length > limit && (
              <div className="mt-10 text-center">
                <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="btn btn-ghost">
                  Mostrar más ({results.length - limit} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="kicker mb-2 text-fg-faint">{title}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}
