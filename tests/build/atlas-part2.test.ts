import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caseHref } from "../../src/i18n/cases";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const page = (lang: string) => readFileSync(join(dist, lang, "index.html"), "utf8");
const langs = ["es", "en"] as const;

const text = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

const shippedCss = (html: string) => [
  ...[...html.matchAll(/<link\b[^>]*href="(\/_astro\/[\w.-]+\.css)"/g)].map((m) => readFileSync(join(dist, m[1]!), "utf8")),
  ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]),
].join("\n");
const unscoped = (s: string) => s.replace(/\[data-astro-cid-[\w-]+\]/g, "").trim();
// Innermost rules with their at-rules; selectors without Astro's scope attribute.
const leafRules = (css: string) => {
  const out: { selectors: string[]; body: string; at: string[] }[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "{") {
      stack.push(css.slice(start, i).trim());
      start = i + 1;
    } else if (c === "}") {
      const prelude = stack.pop() ?? "";
      const body = css.slice(start, i);
      if (!body.includes("{") && !stack.some((p) => p.startsWith("@keyframes")) && !prelude.startsWith("@")) {
        out.push({ selectors: prelude.split(",").map(unscoped), body, at: [...stack] });
      }
      start = i + 1;
    } else if (c === ";" && css.slice(start, i).trim().startsWith("@") && !css.slice(start, i).includes("{")) {
      start = i + 1;
    }
  }
  return out;
};
const plain = (css: string, selector: string) =>
  leafRules(css)
    .filter((r) => !r.at.length && r.selectors.includes(selector))
    .map((r) => r.body)
    .join(";");

const courtColours = /#(ffe927|1e4bd7|1a40b8|163aa6|5577e0|e4eafb|9db4ff)\b/i;

describe.each(langs)("Valle chapters /%s/", (lang) => {
  const html = page(lang);
  const css = shippedCss(html);
  const es = lang === "es";
  const club = html.match(/id="club"[^]*?(?=<div class="panel process")/)?.[0] ?? "";
  const contact = html.match(/id="contact"[^]*?<\/main>/)?.[0] ?? "";

  it.each([
    ["cases", es ? "Casos reales" : "Case studies", es ? "Dos decisiones de diseño" : "Two design decisions"],
    ["method", es ? "Cómo trabajo" : "How I work", es ? "Las preguntas que guían el proyecto" : "The questions behind each project"],
    ["contact", es ? "Contacto" : "Contact", es ? "¿Qué querés cambiar sin romper el resto?" : "What would you change without breaking the rest?"],
  ])("opens %s with a decorative star, localized label and heading", (id, label, heading) => {
    const opening = html.match(new RegExp(`id="${id}">([^]*?)</h2>`))?.[1] ?? "";
    expect(opening).toMatch(/class="label"[^>]*><svg class="star" aria-hidden="true"/);
    expect(text(opening).trim()).toBe(`${label} ${heading}`);
    expect(opening).toContain("</div><h2>");
    expect(opening).not.toMatch(/data-case-marker/);
  });

  it("uses the straw and ochre folder for the second decision, not court colours", () => {
    expect(text(club)).toContain(es ? "02 / Arquitectura · Club de pádel" : "02 / Architecture · Padel club");
    expect(text(club)).toContain(es ? "Reservar canchas ya estaba resuelto" : "Court bookings already worked");
    expect(club).not.toMatch(courtColours);
    expect(plain(css, ".club")).toContain("--tint:var(--mica-straw)");
    expect(plain(css, ".club")).toContain("--photo:url(/valle/club.webp)");
    expect(plain(css, "#club .label")).toContain("color:var(--ochre)");
  });

  it("ties the photo flip to concrete booking limits, school fees and shift alerts", () => {
    expect(club).toContain('aria-controls="plan systems" aria-expanded="false"');
    expect(club).toContain('aria-pressed="false" aria-controls="systems"');
    const systems = club.match(/<dl id="systems" hidden>([^]*?)<\/dl>/)?.[1] ?? "";
    const entries = [...systems.matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)];
    expect(entries.map(m => m[1])).toEqual(es ? ["Recepción", "Escuela", "Operación"] : ["Front desk", "School", "Operations"]);
    expect(entries[0]![2]).toMatch(es ? /quincho.*dos reservas por día.*tercera/ : /barbecue.*two bookings per day.*third/);
    expect(entries[1]![2]).toMatch(es ? /cuotas pagadas.*pendientes/ : /fees.*paid.*outstanding/);
    expect(entries[2]![2]).toMatch(es ? /turno.*stock y limpieza/ : /shift.*inventory and cleaning/);
    expect(club).toContain('<span class="fold" aria-hidden="true">');
  });

  it("previews the work in two numbered folders with localized index, note, photo and extra sheet", () => {
    const previews = [...html.matchAll(/<div class="preview"><div aria-hidden="true">([^]*?)<\/div><button [^>]*class="folder-toggle" aria-label="([^"]+)"/g)];
    expect(previews).toHaveLength(2);
    const titles = es ? [["Bienvenida", "Contrato", "Acceso", "Venta validada"], ["Escuela", "Stock", "Reservas", "Historial de cambios"]]
      : [["Welcome", "Contract", "Access", "Sale confirmed"], ["School", "Inventory", "Bookings", "Change log"]];
    for (const [i, [, preview, action]] of previews.entries()) {
      const sheets = [...preview.matchAll(/class="sheet (\w+)" data-slot="(\d)">([^<]+)</g)];
      expect(sheets.map(m => m[1])).toEqual(["index", "note", "photo", "extra"]);
      expect(sheets.map(m => m[2])).toEqual(["0", "1", "2", "3"]);
      expect(sheets.map(m => m[3])).toEqual(titles[i]);
      expect(action).toBe(es ? `Agregar ${titles[i]![3]} a la vista previa` : `Add ${titles[i]![3]} to preview`);
      expect(preview).toContain(`<small>0${i + 1}</small>`);
    }
  });

  it("keeps the contact on paper, heading then sentence, draft and direct email", () => {
    expect(contact).not.toMatch(/data-slot=|<figure|<img|\bLG\b|slot--(sage|blue)/);
    expect(contact).not.toMatch(courtColours);
    expect(contact).toMatch(/<\/h2><div class="sentence">[^]*?<\/select>\.<\/div><a class="action" id="draft"/);
    expect(contact).toMatch(/<\/a><p>[^<]{60,}<\/p><p class="direct">[^<]*<a href="mailto:contacto@lautaroguebel.tech">contacto@lautaroguebel.tech<\/a>/);
    expect(plain(css, ".letter")).toContain("background:var(--plate)");
    expect(html).toContain('<footer id="lake"><div><b>Lautaro Guebel</b><span>Tucumán, Argentina</span>');
  });

  it("follows the offer with one project action and one localized contact action", () => {
    const intro = html.match(/<p id="offer">[^]*?<\/article>/)?.[0] ?? "";
    expect(intro.match(/<a /g)).toHaveLength(2);
    expect(intro).toContain('</p><div class="actions"><a class="cta" href="#cases">');
    expect(intro).toContain(es ? 'href="#contact">Hablemos de tu negocio</a>' : 'href="#contact">Let’s talk about your business</a>');
    expect(intro).not.toContain("offer__close");
  });

  it("explains the six roles once and keeps court bookings outside the club system", () => {
    const summary = html.match(/class="file club"[^]*?<div class="summary">([^]*?)<\/details>/)?.[1] ?? "";
    expect(summary).toMatch(es ? /Dejé las canchas.*ya usaban.*demo con seis perfiles/ : /left court bookings.*existing system.*demo with six user roles/);
    expect(summary).toContain(`href="${caseHref("club-padel", lang)}"`);
    expect(club).not.toMatch(/seis perfiles|six user roles/);
    expect(club).toContain(es ? "demo aprobada por el club" : "demo the club approved");
  });
});

describe("Valle CSS", () => {
  const css = shippedCss(page("es"));

  it("clips animated scenery without clipping the chapter text", () => {
    const movingScene = leafRules(css).filter(r => r.selectors.includes(".scene") && r.at.includes("@media (prefers-reduced-motion:no-preference)"));
    expect(movingScene.some(r => r.body.includes("overflow:clip"))).toBe(true);
    expect(plain(css, ".valley")).toContain("pointer-events:none");
    expect(plain(css, ".chapter")).not.toMatch(/overflow(-y)?:(hidden|clip)/);
    expect(plain(css, ".chapter")).toContain("2 * var(--inset)");
  });

  it("retires the turf, blueprint and court colours, using mono chapter labels", () => {
    const selectors = leafRules(css).flatMap(r => r.selectors);
    expect(selectors.filter(s => /\.(turf|case-mark|blueprint|plist|mark__name)(?![\w-])/.test(s))).toEqual([]);
    expect(plain(css, ".label")).toContain("var(--mono)");
    expect(css).not.toMatch(/--(yellow|blue-deep|charcoal)\s*:/);
    expect(css).not.toMatch(courtColours);
  });

  it("limits overshoot to the folder fan and eases the bird and envelope without bounce", () => {
    const curves = leafRules(css).flatMap(rule => [...rule.body.matchAll(/cubic-bezier\(([^)]*)\)/g)]
      .map(m => ({ rule, curve: m[1].split(",").map(Number) })));
    expect(curves.length).toBeGreaterThan(2);
    for (const { rule, curve } of curves) {
      if (rule.selectors.includes(".file:has(summary:focus-visible) .sheet")) {
        expect(curve).toEqual([0.22, 1.45, 0.36, 1]);
        expect(rule.at).toContain("@media (prefers-reduced-motion:no-preference)");
      } else {
        for (const y of [curve[1], curve[3]]) {
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(1);
        }
      }
    }
    expect(css).toContain("animation:hop var(--t-reveal) var(--ease-out)");
    expect(css).toMatch(/\.envelope,\.envelope \.flap[^{}]*\{transition:translate [^;]*var\(--ease-out\)/);
  });

  it("retires blue and focuses footer links with a high-contrast brick outline", () => {
    expect(css).not.toMatch(/--blue\b/);
    expect(plain(css, ":focus-visible")).toContain("outline:3px solid var(--brick)");
    expect(plain(css, "footer")).toContain("background:var(--plate)");
    expect(plain(css, "footer a")).toContain("min-height:44px");
  });

  it("draws the process thread in straw on ink, behind the numbered stops", () => {
    expect(plain(css, ".process")).toContain("background:var(--ink)");
    const thread = plain(css, ".thread");
    expect(thread).toContain("background:var(--straw)");
    expect(thread).toContain("pointer-events:none");
    expect(thread).toContain("z-index:1");
    expect(plain(css, ".track .number")).toContain("z-index:2");
    expect(page("es")).not.toContain("data-dark");
  });
});
