// =====================================================================
// tests/catalog.test.mjs — pruebas del catálogo (estado, filtros, match,
// calendario) y validación de los datos en src/data/opportunities.json.
// Se ejecutan con: npm test
// =====================================================================
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getLiveInfo, addYears, compareByDeadline, statusLabel } from "../src/lib/catalog/status.ts";
import { applyFilters, filtersFromParams, filtersToParams, EMPTY_FILTERS, normalize, searchScore,
  ALL_AREAS, ALL_LEVELS, ALL_REGIONS, ALL_TYPES, ALL_FUNDING } from "../src/lib/catalog/filters.ts";
import { matchScore, matchBreakdown, parseProfile, isProfileComplete } from "../src/lib/catalog/match.ts";
import { buildIcs, googleCalendarUrl, icsEscape } from "../src/lib/catalog/calendar.ts";
import { countryFlag } from "../src/lib/catalog/labels.ts";

const DATA = JSON.parse(readFileSync(new URL("../src/data/opportunities.json", import.meta.url), "utf8"));
// "Hoy" fijo para que las pruebas no cambien con el calendario.
const NOW = new Date(2026, 11, 20, 12, 0, 0);

/** Oportunidad mínima para pruebas. */
const base = (over = {}) => ({
  slug: "x", title: "Beca de prueba", originalTitle: null, organization: "Org", countryCode: "JP", city: null,
  region: "asia", type: "beca", areas: ["medicina"], levels: ["licenciatura"], funding: "completo",
  openToMexicans: true, summary: "Resumen", eligibility: "", benefits: "", requirements: [], language: "inglés",
  duration: "", cycle: "anual", opensOn: null, deadline: "2027-01-15", deadlineStatus: "confirmada",
  deadlineNote: "", url: "https://example.org", urlStatus: "ok", checkedAt: "2026-12-20", source: "", offeredFromMexico: false,
  ...over,
});

describe("estado en vivo (getLiveInfo)", () => {
  test("fecha confirmada futura = abierta con días restantes", () => {
    const i = getLiveInfo(base(), NOW);
    assert.equal(i.status, "abierta");
    assert.equal(i.daysLeft, 26);
    assert.equal(i.urgency, "media");
    assert.equal(i.isEstimate, false);
  });
  test("cierra hoy = 0 días y urgencia alta", () => {
    const i = getLiveInfo(base({ deadline: "2026-12-20" }), NOW);
    assert.equal(i.daysLeft, 0);
    assert.equal(i.urgency, "alta");
    assert.equal(statusLabel(i), "Cierra hoy");
  });
  test("estimada futura = estimada y marcada como estimación", () => {
    const i = getLiveInfo(base({ deadlineStatus: "estimada", deadline: "2027-03-01" }), NOW);
    assert.equal(i.status, "estimada");
    assert.equal(i.isEstimate, true);
  });
  test("anual ya cerrada = próxima edición proyectada un año después", () => {
    const i = getLiveInfo(base({ deadline: "2026-05-01" }), NOW);
    assert.equal(i.status, "proxima_edicion");
    assert.equal(i.effectiveDeadline, "2027-05-01");
    assert.equal(i.isEstimate, true);
    assert.equal(i.urgency, "ninguna");
  });
  test("única ya cerrada = cerrada", () => {
    assert.equal(getLiveInfo(base({ deadline: "2026-05-01", cycle: "unica" }), NOW).status, "cerrada");
  });
  test("continua y sin fecha", () => {
    assert.equal(getLiveInfo(base({ deadlineStatus: "continua", deadline: null }), NOW).status, "continua");
    assert.equal(getLiveInfo(base({ deadline: null, deadlineStatus: "estimada" }), NOW).status, "por_anunciar");
  });
  test("aún no abre = abre_pronto", () => {
    assert.equal(getLiveInfo(base({ opensOn: "2027-01-05" }), NOW).status, "abre_pronto");
  });
  test("addYears maneja 29 de febrero", () => {
    assert.equal(addYears("2028-02-29", 1), "2029-02-28");
  });
  test("orden: lo que cierra primero va arriba y lo continuo después", () => {
    const a = getLiveInfo(base({ deadline: "2027-02-01" }), NOW);
    const b = getLiveInfo(base({ deadline: "2027-01-01" }), NOW);
    const c = getLiveInfo(base({ deadlineStatus: "continua", deadline: null }), NOW);
    const sorted = [a, c, b].sort(compareByDeadline);
    assert.deepEqual(sorted.map((x) => x.effectiveDeadline), ["2027-01-01", "2027-02-01", null]);
  });
});

describe("búsqueda y filtros", () => {
  test("normaliza acentos", () => assert.equal(normalize("Investigación Japón"), "investigacion japon"));
  test("todas las palabras deben aparecer", () => {
    assert.ok(searchScore(base(), "beca prueba") > 0);
    assert.equal(searchScore(base(), "beca zanahoria"), 0);
  });
  test("filtra por región, tipo y oculta las no abiertas a mexicanos", () => {
    const list = [base({ slug: "a" }), base({ slug: "b", region: "europa" }), base({ slug: "c", openToMexicans: false })];
    const r = applyFilters(list, { ...EMPTY_FILTERS, regions: ["asia"] }, NOW);
    assert.deepEqual(r.map((x) => x.opp.slug), ["a"]);
    const all = applyFilters(list, { ...EMPTY_FILTERS, onlyMexicans: false }, NOW);
    assert.equal(all.length, 3);
  });
  test("estado 'abiertas' excluye las cerradas", () => {
    const list = [base({ slug: "a" }), base({ slug: "b", deadline: "2026-01-01", cycle: "unica" })];
    assert.deepEqual(applyFilters(list, { ...EMPTY_FILTERS, status: "abiertas" }, NOW).map((x) => x.opp.slug), ["a"]);
  });
  test("ida y vuelta por la URL, descartando valores inválidos", () => {
    const f = { ...EMPTY_FILTERS, q: "japón", regions: ["asia"], types: ["beca"], status: "abiertas" };
    const back = filtersFromParams(new URLSearchParams(filtersToParams(f)));
    assert.deepEqual(back, f);
    const evil = filtersFromParams(new URLSearchParams("region=asia,<script>&tipo=hack&q=" + "a".repeat(500)));
    assert.deepEqual(evil.regions, ["asia"]);
    assert.deepEqual(evil.types, []);
    assert.equal(evil.q.length, 80);
  });
});

describe("match personal", () => {
  const profile = { levels: ["licenciatura"], areas: ["medicina"], regions: [], fundingNeeded: "cualquiera", languages: ["español", "inglés"] };
  test("encaje perfecto = 100", () => assert.equal(matchScore(base(), profile, NOW), 100));
  test("otro nivel baja 35 puntos", () => assert.equal(matchScore(base({ levels: ["posgrado"] }), profile, NOW), 65));
  test("no abierta a mexicanos se topa en 15", () => assert.ok(matchScore(base({ openToMexicans: false }), profile, NOW) <= 15));
  test("idioma no hablado resta y se explica", () => {
    const b = matchBreakdown(base({ language: "japonés" }), profile, NOW);
    assert.equal(b.score, 90);
    assert.ok(b.misses.some((m) => m.includes("japonés")));
  });
  test("perfil corrupto de localStorage se limpia", () => {
    const p = parseProfile({ levels: ["licenciatura", "hacker"], areas: "x", regions: [1, "asia"], fundingNeeded: "todo" });
    assert.deepEqual(p.levels, ["licenciatura"]);
    assert.deepEqual(p.areas, []);
    assert.deepEqual(p.regions, ["asia"]);
    assert.equal(p.fundingNeeded, "cualquiera");
    assert.equal(isProfileComplete(p), false);
    assert.equal(parseProfile("nada"), null);
  });
});

describe("calendario", () => {
  test(".ics válido con CRLF, dos alarmas y texto escapado", () => {
    const ics = buildIcs([{ opp: base({ title: "Beca, con; comas" }), deadline: "2027-01-15", isEstimate: false }], "https://site", NOW);
    assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
    assert.ok(ics.includes("DTSTART;VALUE=DATE:20270115"));
    assert.ok(ics.includes("DTEND;VALUE=DATE:20270116"));
    assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 2);
    assert.ok(ics.includes("Beca\\, con\\; comas"));
    for (const line of ics.split("\r\n")) assert.ok(line.length <= 75, "línea demasiado larga: " + line);
  });
  test("icsEscape escapa saltos de línea", () => assert.equal(icsEscape("a\nb"), "a\\nb"));
  test("enlace de Google Calendar con fechas de día completo", () => {
    const u = new URL(googleCalendarUrl(base(), "2027-01-15", true, "https://site"));
    assert.equal(u.hostname, "calendar.google.com");
    assert.equal(u.searchParams.get("dates"), "20270115/20270116");
    assert.ok(u.searchParams.get("text").startsWith("(Aprox.)"));
  });
  test("bandera emoji", () => { assert.equal(countryFlag("MX"), "🇲🇽"); assert.equal(countryFlag("XX"), "🌐"); });
});

describe("datos del catálogo (opportunities.json)", () => {
  test("hay suficientes oportunidades y slugs únicos", () => {
    assert.ok(DATA.length >= 100);
    assert.equal(new Set(DATA.map((o) => o.slug)).size, DATA.length);
  });
  test("cada entrada usa solo valores válidos", () => {
    for (const o of DATA) {
      const where = `[${o.slug}]`;
      assert.match(o.slug, /^[a-z0-9-]+$/, where);
      assert.ok(ALL_REGIONS.includes(o.region), where + " región");
      assert.ok(ALL_TYPES.includes(o.type), where + " tipo");
      assert.ok(ALL_FUNDING.includes(o.funding), where + " fondos");
      assert.ok(o.areas.length && o.areas.every((a) => ALL_AREAS.includes(a)), where + " áreas");
      assert.ok(o.levels.length && o.levels.every((l) => ALL_LEVELS.includes(l)), where + " niveles");
      assert.ok(["confirmada", "estimada", "continua"].includes(o.deadlineStatus), where);
      assert.ok(o.deadline === null || /^\d{4}-\d{2}-\d{2}$/.test(o.deadline), where + " fecha");
      assert.ok(o.opensOn === null || /^\d{4}-\d{2}-\d{2}$/.test(o.opensOn), where + " apertura");
      assert.ok(o.summary.length > 40, where + " resumen muy corto");
      // Solo enlaces https: evita "javascript:" y contenido mixto.
      assert.equal(new URL(o.url).protocol, "https:", where + " url");
      assert.match(o.countryCode, /^[A-Z]{2}$/, where + " país");
    }
  });
  test("una fecha 'confirmada' siempre trae fecha", () => {
    for (const o of DATA) if (o.deadlineStatus === "confirmada") assert.ok(o.deadline, o.slug);
  });
});
