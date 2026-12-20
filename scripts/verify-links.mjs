#!/usr/bin/env node
// =====================================================================
// scripts/verify-links.mjs — revisa que los enlaces oficiales sigan vivos
// ---------------------------------------------------------------------
// Uso:
//   npm run verify:links            → solo muestra el reporte
//   npm run verify:links -- --write → además actualiza urlStatus y
//                                      checkedAt en src/data/opportunities.json
//
// Qué hace: abre cada URL (GET, 15 s de límite, 4 a la vez) y clasifica:
//   ok        respondió 2xx
//   redirect  terminó en otro dominio (revisar a mano)
//   caido     4xx/5xx o error de red
// Algunos sitios gubernamentales bloquean robots: un "caido" no siempre
// significa que la página no existe. Revisa a mano antes de borrar nada.
// =====================================================================
import { readFileSync, writeFileSync } from "node:fs";

const FILE = new URL("../src/data/opportunities.json", import.meta.url);
const WRITE = process.argv.includes("--write");
const data = JSON.parse(readFileSync(FILE, "utf8"));
const today = new Date().toISOString().slice(0, 10);

async function check(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 (verificador de enlaces de Oportunimed)" } });
    const sameHost = new URL(res.url).hostname.replace(/^www\./, "") === new URL(url).hostname.replace(/^www\./, "");
    if (!res.ok) return { status: "caido", code: res.status };
    return { status: sameHost ? "ok" : "redirect", code: res.status, final: res.url };
  } catch (e) {
    return { status: "caido", code: e.name };
  } finally {
    clearTimeout(timer);
  }
}

const results = [];
const queue = [...data];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const o = queue.shift();
      const r = await check(o.url);
      results.push({ slug: o.slug, ...r });
      if (WRITE) {
        o.urlStatus = r.status;
        o.checkedAt = today;
      }
      process.stdout.write(r.status === "ok" ? "." : "x");
    }
  }),
);

console.log("\n");
for (const r of results.filter((r) => r.status !== "ok")) console.log(`${r.status.padEnd(8)} ${String(r.code).padEnd(12)} ${r.slug}${r.final ? ` → ${r.final}` : ""}`);
console.log(`\n${results.filter((r) => r.status === "ok").length}/${results.length} enlaces ok`);
if (WRITE) {
  writeFileSync(FILE, JSON.stringify(data, null, 2) + "\n");
  console.log("opportunities.json actualizado.");
}
