"use client";

// =====================================================================
// Cuenta regresiva en vivo hasta una fecha de cierre
// ---------------------------------------------------------------------
// Dos variantes:
//   - "big":  días / horas / minutos / segundos en bloques grandes
//             (portada y detalle de la oportunidad)
//   - "inline": texto corto "17d 08h 22m"
// En el servidor (y en el primer render del navegador) mostramos los
// días calculados con `initialNow` para que no haya diferencias de
// hidratación; después de montar, se actualiza cada segundo.
// =====================================================================

import { useEffect, useState } from "react";
import { endOfDay } from "@/lib/catalog/status";

interface Props {
  /** Fecha de cierre "YYYY-MM-DD". */
  deadline: string;
  /** Milisegundos de "ahora" según el servidor, para el primer render. */
  initialNow: number;
  variant?: "big" | "inline";
  /** Si es una fecha estimada, lo decimos junto al contador. */
  isEstimate?: boolean;
}

function parts(ms: number) {
  const total = Math.max(0, ms);
  const s = Math.floor(total / 1000);
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function Countdown({ deadline, initialNow, variant = "inline", isEstimate = false }: Props) {
  const target = endOfDay(deadline).getTime();
  // Arranca con la hora del servidor (mismo HTML en servidor y cliente).
  const [now, setNow] = useState(initialNow);

  useEffect(() => {
    // Actualizamos dentro de un intervalo (callback de un sistema externo:
    // el reloj), que es el uso correcto de setState con efectos.
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  const p = parts(target - now);
  const done = target - now <= 0;

  if (variant === "inline") {
    if (done) return <span>Cerrada</span>;
    return (
      <span className="tabular-nums" suppressHydrationWarning>
        {p.days}d {pad(p.hours)}h {pad(p.minutes)}m
      </span>
    );
  }

  const blocks: Array<[number, string]> = [
    [p.days, "días"],
    [p.hours, "horas"],
    [p.minutes, "min"],
    [p.seconds, "seg"],
  ];

  return (
    <div>
      <div className="flex gap-2 sm:gap-3" role="timer" aria-live="off" aria-label={`Faltan ${p.days} días`}>
        {blocks.map(([value, label]) => (
          <div key={label} className="min-w-[4.2rem] rounded-2xl bg-white/10 px-3 py-2 text-center backdrop-blur sm:min-w-[5rem]">
            <div className="display text-3xl tabular-nums sm:text-5xl" suppressHydrationWarning>
              {label === "días" ? value : pad(value)}
            </div>
            <div className="kicker mt-1 opacity-70">{label}</div>
          </div>
        ))}
      </div>
      {isEstimate && <p className="kicker mt-2 opacity-70">Fecha estimada · confírmala en la página oficial</p>}
    </div>
  );
}
