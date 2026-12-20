"use client";

// =====================================================================
// Formulario de alertas por correo (usa la Server Action subscribeToAlerts)
// useActionState muestra el resultado sin recargar la página y deshabilita
// el botón mientras se envía.
// =====================================================================

import { useActionState } from "react";
import { Bell } from "lucide-react";
import { subscribeToAlerts, type SubscribeState } from "@/app/alertas/actions";
import { ALL_AREAS } from "@/lib/catalog/filters";
import { AREA_LABEL, REGION_LABEL, REGION_ORDER } from "@/lib/catalog/labels";

export function AlertForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState<SubscribeState | null, FormData>(subscribeToAlerts, null);

  return (
    <form action={action} className="space-y-6 rounded-[28px] border border-line bg-card p-6 sm:p-8">
      <div>
        <label htmlFor="email" className="font-semibold">
          Tu correo
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          placeholder="tucorreo@ejemplo.com"
          disabled={!enabled}
          className="mt-2 w-full rounded-full border border-line-strong bg-bg px-4 py-3 outline-none focus:border-fg disabled:opacity-50"
        />
      </div>
      {/* Trampa para bots: invisible para personas (y para lectores de pantalla) */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          No llenes este campo <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <fieldset disabled={!enabled}>
        <legend className="mb-2 font-semibold">
          Áreas <span className="text-xs font-normal text-fg-faint">· vacío = todas</span>
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {ALL_AREAS.filter((a) => a !== "general").map((a) => (
            <label key={a} className="chip has-[:checked]:border-fg has-[:checked]:bg-fg has-[:checked]:text-bg">
              <input type="checkbox" name="areas" value={a} className="sr-only" />
              {AREA_LABEL[a]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={!enabled}>
        <legend className="mb-2 font-semibold">
          Regiones <span className="text-xs font-normal text-fg-faint">· vacío = todas</span>
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {REGION_ORDER.map((r) => (
            <label key={r} className="chip has-[:checked]:border-fg has-[:checked]:bg-fg has-[:checked]:text-bg">
              <input type="checkbox" name="regions" value={r} className="sr-only" />
              {REGION_LABEL[r]}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" disabled={!enabled || pending} className="btn btn-live w-full disabled:opacity-50">
        <Bell className="h-4 w-4" /> {pending ? "Enviando…" : "Quiero el resumen semanal"}
      </button>
      {state && (
        <p role="status" className={state.ok ? "rounded-2xl bg-lime p-3 text-sm text-ink" : "rounded-2xl bg-live-soft p-3 text-sm text-live"}>
          {state.message}
        </p>
      )}
      <p className="text-xs text-fg-faint">Un correo a la semana, solo si algo de lo que elegiste cierra pronto. Te das de baja con un clic y borramos tu correo.</p>
    </form>
  );
}
