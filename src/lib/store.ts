"use client";

// =====================================================================
// Almacenamiento local del estudiante (guardados, comparador, perfil,
// checklists) — todo en localStorage, nada sale de su navegador.
// ---------------------------------------------------------------------
// ¿Por qué local y no en la base de datos?
//   1) Funciona sin crear cuenta: cero fricción para el primer uso.
//   2) Privacidad: su perfil y sus listas no viajan a ningún servidor.
//   3) No depende de Supabase (que en el plan gratis se pausa solo).
//
// Usamos useSyncExternalStore: es la forma oficial de React para leer
// una fuente externa (localStorage) sin errores de hidratación y sin
// "setState dentro de useEffect". En el servidor devuelve el valor
// vacío; en el navegador, el real. Además escucha el evento "storage"
// para sincronizar varias pestañas abiertas.
// =====================================================================

import { useCallback, useSyncExternalStore } from "react";
import { EMPTY_PROFILE, parseProfile } from "./catalog/match";
import type { StudentProfile } from "./catalog/types";

const PREFIX = "oportunimed:";
/** Evento propio para avisar a otros componentes de la MISMA pestaña. */
const LOCAL_EVENT = "oportunimed-store";

/** Límite de seguridad: nadie necesita guardar más de esto. */
const MAX_LIST = 200;

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(LOCAL_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(LOCAL_EVENT, callback);
  };
}

/** Lee la cadena cruda (estable entre llamadas, requisito de useSyncExternalStore). */
function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null; // modo privado de algunos navegadores bloquea localStorage
  }
}

function writeRaw(key: string, value: string) {
  try {
    window.localStorage.setItem(PREFIX + key, value);
  } catch {
    /* sin espacio o bloqueado: no rompemos la página */
  }
  window.dispatchEvent(new Event(LOCAL_EVENT));
}

/** Cache para no devolver un arreglo nuevo en cada render (evita bucles). */
const parseCache = new Map<string, { raw: string | null; value: unknown }>();

function parseCached<T>(key: string, raw: string | null, parse: (raw: string | null) => T): T {
  const hit = parseCache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  const value = parse(raw);
  parseCache.set(key, { raw, value });
  return value;
}

/** Convierte texto guardado en una lista de slugs válida. */
function parseSlugList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]{1,120}$/.test(x)).slice(0, MAX_LIST) : [];
  } catch {
    return [];
  }
}

const EMPTY_LIST: string[] = [];
const EMPTY_NUMS: number[] = [];

/**
 * Hook genérico para una lista de slugs (guardados, comparador).
 * @param key  nombre de la lista
 * @param max  máximo de elementos (el comparador permite 3)
 */
export function useSlugList(key: string, max = MAX_LIST) {
  const list = useSyncExternalStore(
    subscribe,
    () => parseCached(key, readRaw(key), parseSlugList),
    () => EMPTY_LIST,
  );

  const toggle = useCallback(
    (slug: string) => {
      const current = parseSlugList(readRaw(key));
      const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug].slice(-max);
      writeRaw(key, JSON.stringify(next));
    },
    [key, max],
  );

  const clear = useCallback(() => writeRaw(key, "[]"), [key]);

  return { list, has: (slug: string) => list.includes(slug), toggle, clear };
}

/** Favoritos ("Mi agenda"). */
export function useSaved() {
  return useSlugList("guardados");
}

/** Comparador: máximo 3 a la vez. */
export const COMPARE_MAX = 3;
export function useCompare() {
  return useSlugList("comparar", COMPARE_MAX);
}

/** Perfil para el match personal. */
export function useProfile() {
  const profile = useSyncExternalStore(
    subscribe,
    () =>
      parseCached("perfil", readRaw("perfil"), (raw) => {
        if (!raw) return null;
        try {
          return parseProfile(JSON.parse(raw));
        } catch {
          return null;
        }
      }),
    () => null,
  );
  const save = useCallback((p: StudentProfile) => writeRaw("perfil", JSON.stringify(p)), []);
  const reset = useCallback(() => writeRaw("perfil", JSON.stringify(EMPTY_PROFILE)), []);
  return { profile, save, reset };
}

/**
 * Checklist de requisitos por oportunidad: guarda los índices marcados.
 * Clave: "checklist:<slug>".
 */
export function useChecklist(slug: string, total: number) {
  const key = `checklist:${slug}`;
  const done = useSyncExternalStore(
    subscribe,
    () =>
      parseCached(key, readRaw(key), (raw) => {
        try {
          const v = raw ? JSON.parse(raw) : [];
          return Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < total) : [];
        } catch {
          return [];
        }
      }),
    () => EMPTY_NUMS,
  );
  const toggle = useCallback(
    (index: number) => {
      const set = new Set(done);
      if (set.has(index)) set.delete(index);
      else set.add(index);
      writeRaw(key, JSON.stringify([...set].sort((a, b) => a - b)));
    },
    [done, key],
  );
  return { done, toggle };
}

/** true solo en el navegador ya hidratado (para mostrar contenido dependiente de localStorage). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

// ---------------------------------------------------------------------
// Reloj compartido (redondeado al minuto)
// ---------------------------------------------------------------------
// Las reglas de React piden que el render sea "puro": no se puede llamar
// Date.now() directamente al dibujar. El reloj es una fuente externa, así
// que lo leemos con useSyncExternalStore. En el servidor (y en el primer
// render del navegador) usamos la hora que mandó el servidor.
function subscribeClock(callback: () => void) {
  const id = window.setInterval(callback, 30_000);
  return () => window.clearInterval(id);
}
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;

/** Hora actual (ms) al minuto; `serverNow` en el servidor e hidratación. */
export function useNow(serverNow: number): number {
  return useSyncExternalStore(subscribeClock, minuteNow, () => serverNow);
}
