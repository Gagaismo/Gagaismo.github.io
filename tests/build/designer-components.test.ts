import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caseHref } from "../../src/i18n/cases";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const read = (path: string) => readFileSync(join(dist, path, "index.html"), "utf8");
const langs = ["es", "en"] as const;
const shippedCss = (html: string) => [
  ...[...html.matchAll(/<link\b[^>]*href="(\/_astro\/[\w.-]+\.css)"/g)].map((m) => readFileSync(join(dist, m[1]!), "utf8")),
  ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]),
].join("\n");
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
// The full case pages retain the original editorial layout; never borrow rules from the home.
const rules = leafRules(shippedCss(read(caseHref("automation", "es"))));
const homeRules = leafRules(shippedCss(read("es")));
const ruleBody = (source: typeof rules) => (selector: string, at?: RegExp) =>
  source
    .filter((r) => r.selector.split(",").map((s) => s.trim()).includes(selector) && (at ? at.test(r.at) : !r.at))
    .map((r) => r.body)
    .join(";");
const body = ruleBody(rules);
const home = ruleBody(homeRules);

describe("2. the composer's choices", () => {
  it("keeps the three native selects touch-sized and inside the sentence", () => {
    const select = home(".sentence select");
    expect(select).not.toMatch(/appearance:none/);
    expect(select).toContain("max-width:100%");
    expect(select).toContain("min-height:44px");
    expect(select).toContain("font:600 var(--fs-lead)/1.4 var(--sans)");
  });

  it("underlines the choices in deep green on a transparent ground", () => {
    const select = home(".sentence select");
    expect(select).toContain("border-bottom:2px solid var(--green-deep)");
    expect(select).toContain("color:var(--green-deep)");
    expect(select.match(/background:[^;]+/g)?.at(-1)).toBe("background:0 0");
    expect(home(":focus-visible")).toContain("outline:3px solid var(--brick)");
  });
});

describe("3. buttons", () => {
  it("makes the quiet button underlined ink text, with no tone fill", () => {
    const quiet = body(".btn--quiet");
    // The minifier writes `background: transparent` as `background: 0 0`.
    expect(quiet).toMatch(/background:\s*(transparent|none|0 0)(;|$)/);
    expect(quiet).toMatch(/text-decoration:\s*underline/);
    expect(quiet).not.toMatch(/var\(--tone/);
  });

  it.each(langs)("/%s/: hides drawn action marks from assistive tech in both layouts", (lang) => {
    for (const key of ["automation", "club-padel"] as const) {
      const buttons = [...read(caseHref(key, lang)).matchAll(/<a\b[^>]*class="btn\b(?![^"]*btn--quiet)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
      expect(buttons.length).toBeGreaterThanOrEqual(2);
      for (const [, inner] of buttons) expect(inner).toMatch(/<svg\b[^>]*class="btn__mark"[^>]*aria-hidden="true"/);
    }
    expect(body(".btn__mark")).toMatch(/stroke-width:\s*1\.5/);
    expect(read(lang)).toMatch(/id="draft"[^>]*><svg class="envelope" aria-hidden="true"[^>]*stroke-width="1\.6"/);
    expect(read(lang)).toMatch(/class="cta"[^>]*>[^<]+<span aria-hidden="true">↓<\/span>/);
  });
});

describe("4-5. the header", () => {
  it("keeps the full name on one line and switches to the monogram only at 389 px or less", () => {
    expect(body(".wordmark")).toMatch(/white-space:\s*nowrap/);
    expect(body(".wordmark__mono", /max-width:\s*389px|width\s*<=\s*389px/)).toMatch(/display:\s*inline/);
    expect(body(".wordmark__mono")).toMatch(/display:\s*none/);
  });

  it.each(langs)("/%s/: the wordmark's accessible name is the full name at every width", (lang) => {
    expect(read(lang)).toMatch(/<a href="#top" aria-label="Lautaro Guebel · (Inicio|Home)"><svg class="signature"[^>]*aria-hidden="true"/);
    const mark = read(caseHref("automation", lang)).match(/<a class="wordmark"[^>]*>([\s\S]*?)<\/a>/);
    expect(mark).not.toBeNull();
    expect(mark![1]).toMatch(/<span class="wordmark__full"[^>]*>Lautaro Guebel<\/span>/);
    expect(mark![1]).toMatch(/<span class="wordmark__mono"[^>]*aria-hidden="true"[^>]*>LG<\/span>/);
  });

  // S12 (T20): the header's UI text moves to the sans; the wordmark keeps the serif.
  it("sets ES · EN in the sans, the current one underlined like a link, with a drawn dot between", () => {
    expect(body(".langs a")).toMatch(/var\(--sans\)/);
    expect(body(".langs a")).toMatch(/min-width:\s*44px/);
    expect(body('.langs a[aria-current="page"]') + body(".langs a[aria-current=page]")).toMatch(/text-decoration-thickness:\s*0?\.07em/);
    expect(body(".langs:after") + body(".langs::after")).toMatch(/border-radius:\s*50%/);
  });

  it("sets the desktop links in the sans at the small size", () => {
    const nav = body("nav a");
    expect(nav).toMatch(/var\(--sans\)/);
    expect(nav).toMatch(/var\(--fs-small\)/);
  });
});

describe("6. the contact sentence", () => {
  it("uses a serif sentence and small supporting text, no grey rows", () => {
    expect(home(".sentence")).toContain("font-family:var(--serif)");
    expect(home(".sentence")).toContain("border-block:1px solid var(--tone-strong)");
    expect(home("#contact p")).toContain("font-size:var(--fs-small)");
    expect(home(".letter")).toContain("background:var(--plate)");
  });

  it("constrains the centered letter and lets a direct address wrap", () => {
    expect(home("#contact")).toContain("max-width:48rem");
    expect(home("#contact")).toContain("text-align:center");
    expect(home(".sentence", /720px/)).toContain("text-align:left");
    expect(home(".direct a")).toContain("overflow-wrap:anywhere");
  });
});

describe("7. the project folders", () => {
  it("lays sage and straw previews over their own local artwork", () => {
    expect(home(".academy")).toContain("--tint:var(--mica-sage)");
    expect(home(".academy")).toContain("--photo:url(/valle/academy.webp)");
    expect(home(".club")).toContain("--tint:var(--mica-straw)");
    expect(home(".club")).toContain("--photo:url(/valle/club.webp)");
    expect(home(".preview:before")).toContain("var(--photo) center/cover");
  });

  it("places two equal folders side by side until the phone layout", () => {
    expect(home(".files")).toContain("grid-template-columns:repeat(2,minmax(0,1fr))");
    expect(home(".files")).toContain("align-items:start");
    expect(home(".files", /720px/)).toContain("grid-template-columns:1fr");
    expect(home(".file .summary")).toContain("text-align:left");
  });

  it("fans sheets on keyboard focus while keeping the add control above the cover", () => {
    expect(home(".file:has(summary:focus-visible) .sheet")).toContain("transform:var(--fan)");
    expect(home(".preview:not(.added) .extra")).toContain("visibility:hidden");
    expect(home(".sheet.lift")).toContain("z-index:5");
    expect(home(".cover")).toContain("z-index:6");
    expect(home(".file .folder-toggle")).toContain("z-index:7");
    expect(home(".file .folder-toggle")).toContain("width:clamp(2.75rem,17cqw,3rem)");
  });
});

describe("8. the padel outcome", () => {
  it.each(langs)("/%s/: preserves the approved demo, same-day changes and real delivery date in the linked case", (lang) => {
    const path = caseHref("club-padel", lang);
    expect(read(lang)).toContain(`href="${path}"`);
    const result = read(path).match(/(?:El resultado|The result)<\/h3><ul class="marks marks--dot"[^>]*>([^]*?)<\/ul>/)?.[1] ?? "";
    const items = [...result.matchAll(/<li\b[^>]*>([^]*?)<\/li>/g)].map(m => m[1]);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatch(lang === "es" ? /17\/09\/2026 fue aprobada/ : /17\/09\/2026 was approved/);
    expect(items[1]).toMatch(lang === "es" ? /dos cambios.*mismo día/ : /Both changes.*same day/);
    expect(items[2]).toMatch(/<time\b[^>]*datetime="2026-10-17"[^>]*>17\/10\/2026<\/time>/);
    expect(items[2]).toContain(lang === "es" ? "Sistema terminado y entregado" : "System finished and delivered");
  });
});

describe("9. the real graph", () => {
  it("clips the user's divider to the plan's width", () => {
    expect(body(".wf")).not.toMatch(/border-top/);
    const rule = body(".wf:before") + body(".wf::before");
    expect(rule).toMatch(/border-top:\s*1px solid var\(--ink-3\)/);
    expect(rule).toMatch(/68rem/);
  });

  // L111: in the sans at 600, like the other plans' node labels.
  it("names the nodes in the sans at weight 600", () => {
    const label = body(".wf__svg text");
    expect(label).toMatch(/var\(--sans\)/);
    expect(label).toMatch(/\b600\b/);
  });
});

describe("10. the case facts", () => {
  it.each(["es/casos/automatizacion", "en/cases/automation", "es/casos/club-de-padel", "en/cases/padel-club"])(
    "/%s/: sits on a plate with a caption",
    (path) => {
      const html = read(path);
      expect(html).toMatch(/<figure class="top__card"[^>]*>\s*<dl class="plate top__facts"/);
      const card = html.slice(html.indexOf('class="top__card"'), html.indexOf("</figure>", html.indexOf('class="top__card"')));
      expect(card).toMatch(/<figcaption class="caption"[^>]*>[^<]+<\/figcaption>/);
    },
  );

  it("sets each term in italic serif, the muted ink", () => {
    const dt = body(".top__facts dt");
    expect(dt).toMatch(/var\(--serif\)/);
    expect(dt).toMatch(/font-style:\s*italic/);
    expect(dt).toMatch(/var\(--ink-2\)/);
  });
});

describe("11. the footer icon", () => {
  it("keeps the pinned box at 32 px and draws its envelope at 1.5", () => {
    const box = body(".foot__icon");
    expect(box).toMatch(/width:\s*32px/);
    expect(box).toMatch(/height:\s*32px/);
    expect(box).toMatch(/border-radius:\s*6px/);
    expect(body(".foot__icon svg")).toMatch(/stroke-width:\s*1\.5(px)?(;|$)/);
    expect(body(".foot__icon svg")).toMatch(/stroke:\s*currentColor/);
  });
});

describe("12. the disclosure", () => {
  // L111: a control's label, so the sans, upright.
  it("sets its label in the sans, upright", () => {
    const open = body(".wf__open");
    expect(open).toMatch(/var\(--sans\)/);
    expect(open).not.toMatch(/italic/);
  });

  it.each(langs)("/%s/: draws the plus inside a 14 px ring", (lang) => {
    const mark = read(caseHref("automation", lang)).match(/<svg\b[^>]*class="wf__mark"[^>]*>([\s\S]*?)<\/svg>/);
    expect(mark).not.toBeNull();
    expect(mark![0]).toMatch(/width="14"/);
    expect(mark![1]).toMatch(/<circle\b/);
  });
});

const px = (selector: string, value: string) => {
  const at = rules.find((r) => r.selector.split(",").map((s) => s.trim()).includes(selector) && new RegExp(`(^|;)\\s*${value}`).test(r.body))?.at;
  const m = at?.match(/max-width:\s*(\d+)px|width\s*<=\s*(\d+)px/);
  return m ? Number(m[1] ?? m[2]) : undefined;
};

describe("linked padel result", () => {
  const club = ruleBody(leafRules(shippedCss(read(caseHref("club-padel", "es")))));

  it("reserves a dedicated track for the dot, leaving the result full-width", () => {
    expect(club(".marks li")).toContain("grid-template-columns:12px minmax(0,1fr)");
    expect(club(".marks li")).toContain("column-gap:12px");
    expect(club(".marks--dot li:before")).toContain("background:var(--ink)");
    expect(club(".marks--dot li:before")).toContain("width:9px");
  });

  it("groups delivery date and outcome in the same grid cell with tabular numerals", () => {
    expect(read(caseHref("club-padel", "es"))).toMatch(/<li\b[^>]*><span\b[^>]*><time class="delivery__when"[^>]*>17\/10\/2026<\/time> — Sistema terminado y entregado\.<\/span><\/li>/);
    expect(club(".delivery__when")).toContain("font-variant-numeric:tabular-nums");
    expect(club(".delivery__when")).toContain("font-weight:600");
  });
});

describe("T17 review: the real graph's names", () => {
  it("switches to the tall plan wherever the wide one would set its names under 13 px", () => {
    const html = read(caseHref("automation", "es"));
    const svg = html.match(/<svg class="wf__svg wf__svg--wide"[^>]*viewBox="0 0 (\d+) \d+"[^>]*--wf-font:(\d+)px/);
    expect(svg).not.toBeNull();
    const [view, font] = [Number(svg![1]), Number(svg![2])];
    const below = px(".wf__svg--wide", "display:\\s*none");
    expect(below).toBeDefined();
    expect(px(".wf__svg--tall", "display:\\s*block")).toBe(below);
    // One pixel above the switch: the plate's inner width from global.css's --margin and --plate-pad
    // (and a 15 px scrollbar the vw units count), and the names scaled to it.
    const v = below! + 1;
    const clamp = (lo: number, x: number, hi: number) => Math.min(hi, Math.max(lo, x));
    const inner = v - 15 - 2 * clamp(28, 12 + 0.04 * v, 80) - 2 * clamp(14, 0.018 * v, 24);
    expect((font * Math.min(inner, 68 * 16)) / view).toBeGreaterThanOrEqual(13);
  });
});

describe("T17 review: the wordmark", () => {
  it("never cuts the name: no ellipsis, no clipping, and it does not shrink", () => {
    const mark = body(".wordmark");
    expect(mark).not.toMatch(/text-overflow/);
    expect(mark).not.toMatch(/overflow:\s*hidden/);
    expect(mark).toMatch(/flex:\s*none/);
  });

  it("shows the full name only from a width where name, ES · EN and the longer button fit with room to spare", () => {
    const mono = px(".wordmark__mono", "display:\\s*inline");
    expect(mono).toBeDefined();
    // Advance widths measured with Georgia at 16 px ("Lautaro Guebel": 107 px) and Albert Sans 600 at
    // 14 px ("Contactame": 79.5 px from the font's own advances, the longer label), plus the bar's fixed parts at 390 px and below
    // (T21, the pills): two 28 px insets, the name pill's 10 px sides, two 6 px gaps, two 40 px language
    // targets, the button's 10 px sides.
    const needed = 56 + 107 + 20 + 6 + 80 + 6 + 80 + 20;
    expect(mono! + 1 - needed).toBeGreaterThanOrEqual(12);
  });
});

describe("mobile hero actions", () => {
  it("lets actions wrap and keeps the day controls separate from the contact link", () => {
    expect(home(".actions")).toContain("flex-wrap:wrap");
    expect(home(".actions a")).toContain("min-height:44px");
    expect(home(".actions", /460px/)).toContain("gap:.18rem 1rem");
    expect(home(".day-controls")).toContain("display:flex");
    expect(home(".day-controls")).not.toMatch(/position:(absolute|fixed)/);
    for (const lang of langs) expect(read(lang)).toMatch(/href="#contact">[^<]+<\/a><\/div><\/article><div class="day-controls">/);
  });
});
