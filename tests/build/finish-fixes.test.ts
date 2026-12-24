import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { caseHref } from "../../src/i18n/cases";
import { languages, type Lang } from "../../src/i18n/ui";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const read = (path: string) => readFileSync(join(dist, path, "index.html"), "utf8");
const langs = Object.keys(languages) as Lang[];
const cases = langs.flatMap((lang) => [caseHref("automation", lang), caseHref("club-padel", lang)]);
const pages = [...langs, ...cases];

const shippedCss = (path: string) =>
  [...read(path).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>|<link\b(?=[^>]*rel="stylesheet")[^>]*href="([^"]+)"[^>]*>/g)]
    .map(([, inline, href]) => {
      if (inline !== undefined) return inline;
      if (!href?.startsWith("/_astro/")) throw new Error(`Unexpected stylesheet: ${href}`);
      return readFileSync(join(dist, href), "utf8");
    })
    .join("\n");

const unscoped = (s: string) => s.replace(/\[data-astro-cid-[\w-]+\]/g, "").trim();
// Innermost rules with the at-rules around them; selectors without Astro's scope attribute.
const leafRules = (css: string) => {
  const out: { selector: string; body: string; at: string }[] = [];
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
      if (!body.includes("{") && !prelude.startsWith("@") && !stack.some((p) => p.startsWith("@keyframes"))) {
        out.push({ selector: unscoped(prelude), body, at: stack.join(" ") });
      }
      start = i + 1;
    } else if (c === ";" && css.slice(start, i).trim().startsWith("@") && !css.slice(start, i).includes("{")) {
      start = i + 1;
    }
  }
  return out;
};
const styles = (path: string) => {
  const rules = leafRules(shippedCss(path));
  return (selector: string, at?: RegExp) =>
    rules
      .filter((r) => r.selector.split(",").map((s) => s.trim()).includes(selector) && (at ? at.test(r.at) : !r.at))
      .map((r) => r.body)
      .join(";");
};
const text = (html: string) =>
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("F2: icons are drawn, not typed", () => {
  const glyph = /[+−→←›»✕×✓]/;

  it.each(pages)("%s: no plus, minus or arrow glyph stands in for an icon", (path) => {
    const html = read(path);
    for (const m of html.matchAll(/<summary\b[^>]*>([\s\S]*?)<\/summary>/g)) expect(text(m[1]!), path).not.toMatch(glyph);
    // No text node made only of an icon glyph anywhere on the page.
    expect(text(html).split(" ").filter((word) => /^[+−→←›»✕×✓]$/.test(word)), path).toEqual([]);
  });

  it.each(pages)("%s: puts no icon glyph in generated content", (path) => {
    const icons = leafRules(shippedCss(path)).filter((r) =>
      /(?:^|;)content:\s*["'](?:[+−→←›»✕×✓↑↓↘]|\\0*(?:2212|219[0-3]|2b))["']/i.test(r.body));
    expect(icons.map((r) => r.selector)).toEqual([]);
  });
});

describe.each(langs)("Valle finish (%s)", (lang) => {
  const html = read(lang);
  const body = styles(lang);
  const tablet = /max-width:\s*1000px|width\s*<=\s*1000px/;
  const phone = /max-width:\s*720px|width\s*<=\s*720px/;

  it("draws the five method disclosures without text glyphs and collapses the vertical stroke when open", () => {
    expect(html.match(/<summary><span class="number">0[1-5]<\/span>[^<]+<span class="toggle"><\/span><\/summary>/g)).toHaveLength(5);
    for (const selector of [".toggle", ".folder-toggle:before"]) {
      expect(body(selector)).toContain("linear-gradient(currentColor,currentColor) 50%/100% 2px no-repeat");
      expect(body(selector)).toContain("linear-gradient(currentColor,currentColor) 50%/2px 100% no-repeat");
    }
    expect(body("details[open] .toggle")).toContain("background-size:100% 2px,0 0");
  });

  it("centres the thread on the numbered stations and leaves a full rem before each heading", () => {
    expect(html.match(/<span class="number">\d+<\/span>/g)?.map(text).map((s) => s.trim()))
      .toEqual(["01", "02", "03", "04", "05"]);
    expect(body(".number")).toContain("flex:0 0 2.5rem");
    expect(body(".thread")).toContain("left:1.25rem");
    expect(body(".track summary")).toContain("display:flex");
    expect(body(".track summary")).toContain("gap:1rem");
    expect(body(".track p")).toContain("margin:.25rem 0 1rem 3.5rem");
  });

  it("fills the tablet scene with the valley and keeps the horizon aligned across skies", () => {
    expect(body(".scene", tablet)).toContain("min-height:min(100svh,85vw)");
    expect(body(".valley")).toContain("url(/valle/dusk.webp) 82% 58%/cover no-repeat");
    for (const layer of [".valley:before", ".valley:after"]) {
      expect(body(layer)).toContain("background-position:inherit");
      expect(body(layer)).toContain("background-size:cover");
    }
  });

  it("limits the glass to the day controls and offers an opaque reduced-transparency surface", () => {
    expect(body(".day-controls")).toContain("align-self:flex-start");
    expect(body(".actions")).not.toContain("backdrop-filter");
    for (const selector of [".clock", "#motion-toggle"]) {
      expect(body(selector)).toContain("backdrop-filter:var(--glass-blur)");
      expect(body(selector, /prefers-reduced-transparency:reduce/)).toContain("backdrop-filter:none");
    }
    expect(body("#motion-toggle", /prefers-reduced-motion:reduce/)).toContain("display:none");
  });

  it("leaves room for the valley below the action even on short phones", () => {
    expect(body(".valley", phone)).toContain("height:clamp(26rem,58svh,34rem)");
    expect(body(".valley", phone)).toContain("inset:auto 0 0");
    expect(body("article", phone)).toContain("clamp(15rem,32svh,19rem)");
    expect(body("article", /height<=680px/)).toContain("padding-block:1.18rem 12rem");
  });

  it("keeps explanatory copy at body size, with readable station numbers and lead headings", () => {
    for (const selector of [".summary p", ".notes p", ".track p"]) {
      expect(body(selector), selector).toContain("font-size:var(--fs-body)");
    }
    expect(body(".number")).toContain("font-size:var(--fs-small)");
    expect(body(".track summary")).toContain("font-size:var(--fs-lead)");
    expect(body(".track summary", phone)).toContain("font-size:var(--fs-lead)");
  });

  it("keeps the six size tokens and the smallest method labels at 14px", () => {
    const root = body(":root");
    expect(root.match(/--fs-[a-z]+\s*:/g)).toHaveLength(6);
    expect(root).toContain("--fs-small:.875rem");
    expect(root).toContain("--fs-body:1rem");
    expect(body(".number", phone)).not.toMatch(/font(-size)?:/);
    expect(body(".label")).toContain("font:var(--fs-small)/1.4 var(--mono)");
  });
});

describe.each(langs)("automation graph (%s)", (lang) => {
  const path = caseHref("automation", lang);
  const body = styles(path);
  it("the graph's disclosure carries an inline SVG hidden from assistive tech", () => {
    const html = read(path);
    const summary = html.match(/<summary class="wf__open[^"]*"[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? "";
    expect(summary).toMatch(/<svg\b[^>]*class="wf__mark[^"]*"[^>]*aria-hidden="true"|<svg\b[^>]*aria-hidden="true"[^>]*class="wf__mark/);
  });

  // T17 (S11): the disclosure's plus now sits in a 14 px ring (a survey station) instead of one text
  // line tall.
  it("draws the disclosure's icon in the page's 1.5px ink line, the minus taking the plus's place when open", () => {
    const b = body(".wf__mark");
    expect(b).toMatch(/stroke:\s*currentColor/);
    expect(b).toMatch(/stroke-width:\s*1\.5(px)?(;|$)/);
    expect(body(".wf__mark")).toMatch(/height:\s*14px/);
    expect(body(".wf[open] .wf__mark-v")).toMatch(/transform:\s*scaleY\(0\)/);
  });
  it("lets the graph's plate run the full width of the text", () => {
    const plate = body(".wf__plate");
    expect(plate).not.toMatch(/max-width/);
    expect(plate).toMatch(/width:\s*100%/);
  });

  it("drops the flow section's bottom padding before the method on the same paper, from tablet up", () => {
    // The minifier writes `min-width: 721px` as `width>=721px`.
    expect(body(".flow-sec:has(+#method)", /min-width:\s*721px|width\s*>=\s*721px/)).toMatch(/padding-bottom:\s*0\b/);
  });

  it("keeps that padding on phones, so the collapsed graph summary never sits on the method heading", () => {
    expect(body(".sec-pad")).toContain("padding-block:var(--gap-section)");
    expect(body(".flow-sec:has(+#method)")).not.toMatch(/padding-bottom:\s*0\b/);
  });
});

describe.each(cases)("case note contrast (%s)", (path) => {
  const body = styles(path);
  it("keeps the brick notes AA on the plate paper", () => {
    const hex = (name: string) => body(":root").match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"))![1]!;
    const lum = (h: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const [a, b] = [lum(hex("brick")), lum(hex("plate"))];
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("F9: the padel plan states only confirmed facts", () => {
  const cases = [
    {
      path: caseHref("club-padel", "es"),
      roles: ["Administrador", "profesor", "encargado de pádel", "encargado de fútbol", "encargado del programa infantil", "personal de limpieza"],
      parts: [/Clases/, /asistencia/, /evaluación técnica del 1 al 10/, /comunicados, incidencias y la lista de limpieza de cada turno/i, /stock bajo/, /pedidos de insumos/, /reservas que se pisen/, /cuota del mes al día o pendiente/],
      caption: "Plano simplificado",
    },
    {
      path: caseHref("club-padel", "en"),
      roles: ["Administrator", "coach", "padel manager", "football manager", "kids' programme manager", "cleaning staff"],
      parts: [/Classes/, /attendance/, /technical score from 1 to 10/, /notices, incidents and each shift's cleaning checklist/i, /low-stock/, /supply requests/, /overlapping bookings/, /monthly fee up to date or pending/],
      caption: "Simplified plan",
    },
  ];

  it.each(cases)("$path: names the six roles that combine and what each part of the system holds", ({ path, roles, parts, caption }) => {
    const page = text(read(path));
    for (const role of roles) expect(page, role).toContain(role);
    for (const part of parts) expect(page).toMatch(part);
    expect(page).toContain(caption);
  });

  it.each(cases)("$path: asserts no per-role visibility the project's documents do not confirm", ({ path }) => {
    const page = text(read(path));
    expect(page).not.toMatch(
      /qué ve cada rol|ve exactamente lo que le toca|cada rol ve solo lo suyo|solo la lista del turno activo|todo el club: alumnos|sus clases: asistencia|su área: comunicados|what each role sees|sees exactly their part|each role sees only its own part|only the active shift's checklist|the whole club: students|their classes: attendance|their area: notices/i,
    );
  });
});
