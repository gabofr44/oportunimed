// =====================================================================
// tests/alerts.test.mjs — tokens, caducidad y armado del resumen semanal
// =====================================================================
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { generateToken, hashToken, isWellFormedToken, isExpired, selectDigest, digestEmail, confirmationEmail, DIGEST_MAX } from "../src/lib/alerts/core.ts";

const NOW = new Date(2026, 11, 20, 12, 0, 0);
const opp = (over = {}) => ({
  slug: "x", title: "Beca", originalTitle: null, organization: "Org", countryCode: "JP", city: null, region: "asia",
  type: "beca", areas: ["medicina"], levels: ["licenciatura"], funding: "completo", openToMexicans: true, summary: "s",
  eligibility: "", benefits: "", requirements: [], language: "inglés", duration: "", cycle: "anual", opensOn: null,
  deadline: "2027-01-05", deadlineStatus: "confirmada", deadlineNote: "", url: "https://e.org", urlStatus: "ok",
  checkedAt: "2026-12-20", source: "", offeredFromMexico: false, ...over,
});

describe("tokens", () => {
  test("son aleatorios, bien formados y el hash es SHA-256 hex", () => {
    const a = generateToken(), b = generateToken();
    assert.notEqual(a, b);
    assert.ok(isWellFormedToken(a));
    assert.match(hashToken(a), /^[0-9a-f]{64}$/);
    assert.equal(hashToken(a), hashToken(a));
  });
  test("rechaza tokens mal formados", () => {
    for (const t of [null, "", "corto", "a".repeat(100), "<script>alert(1)</script>xxxxxxxxxxxxxxxxxxxxxxxxxxxx", 42]) assert.equal(isWellFormedToken(t), false);
  });
  test("caducidad", () => {
    assert.equal(isExpired(new Date(NOW.getTime() - 1000).toISOString(), NOW), true);
    assert.equal(isExpired(new Date(NOW.getTime() + 1000).toISOString(), NOW), false);
    assert.equal(isExpired(null, NOW), true);
    assert.equal(isExpired("basura", NOW), true);
  });
});

describe("resumen semanal", () => {
  test("solo lo que cierra en ≤21 días, de sus áreas/regiones y abierto a mexicanos", () => {
    const list = [
      opp({ slug: "si" }),
      opp({ slug: "lejos", deadline: "2027-03-01" }),
      opp({ slug: "otra-region", region: "europa" }),
      opp({ slug: "otra-area", areas: ["stem"] }),
      opp({ slug: "general", areas: ["general"] }),
      opp({ slug: "no-mx", openToMexicans: false }),
      opp({ slug: "continua", deadlineStatus: "continua", deadline: null }),
    ];
    const r = selectDigest(list, { areas: ["medicina"], regions: ["asia"] }, NOW).map((x) => x.opp.slug);
    assert.deepEqual(r.sort(), ["general", "si"]);
  });
  test("sin preferencias = todas las regiones y áreas", () => {
    const r = selectDigest([opp({ slug: "a" }), opp({ slug: "b", region: "europa", areas: ["stem"] })], { areas: [], regions: [] }, NOW);
    assert.equal(r.length, 2);
  });
  test("máximo de entradas por correo", () => {
    const many = Array.from({ length: 20 }, (_, i) => opp({ slug: `o${i}` }));
    assert.equal(selectDigest(many, { areas: [], regions: [] }, NOW).length, DIGEST_MAX);
  });
  test("el HTML escapa títulos (anti-XSS en correos) e incluye enlace de baja", () => {
    const items = selectDigest([opp({ title: '<img src=x onerror="alert(1)">' })], { areas: [], regions: [] }, NOW);
    const m = digestEmail(items, "https://site", "https://site/api/alertas/baja?token=t");
    assert.ok(!m.html.includes("<img"));
    assert.ok(m.html.includes("&lt;img"));
    assert.ok(m.text.includes("Darte de baja"));
  });
  test("correo de confirmación menciona la caducidad", () => {
    const m = confirmationEmail("https://site/api/alertas/confirmar?token=abc");
    assert.ok(m.text.includes("24 horas"));
  });
});
