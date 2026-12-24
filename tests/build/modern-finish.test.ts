import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { languages, type Lang } from "../../src/i18n/ui";
import { caseHref } from "../../src/i18n/cases";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const langs = Object.keys(languages) as Lang[];
const read = (path: string) => readFileSync(join(dist, path, "index.html"), "utf8");

const shippedCss = (html: string) => {
  const files = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="(\/[-\w./]+\.css)"/g)]
    .map((m) => readFileSync(join(dist, m[1]!), "utf8"));
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!);
  return [...files, ...inline].join("\n");
};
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
const lookup = (rules: ReturnType<typeof leafRules>) => (selector: string, at?: RegExp) =>
  rules
    .filter((r) => r.selector.split(",").map((s) => s.trim()).includes(selector) && (at ? at.test(r.at) : !r.at))
    .map((r) => r.body)
    .join(";");
const phone = /max-width:\s*720px|width\s*<=\s*720px/;

describe.each(langs)("Valle responsive layers /%s/", (lang) => {
  const html = read(lang);
  const body = lookup(leafRules(shippedCss(html)));

  it("sizes the annotated phone by width and lets its illustration set the height", () => {
    expect(body(".phone")).toContain("width:min(100%,17rem)");
    expect(body(".phone", phone)).toContain("width:min(100%,15rem)");
    expect(body(".phone img")).toContain("width:100%");
    expect(body(".phone img")).toContain("height:auto");
    expect(body(".phone .pin")).toContain("width:44px;height:44px");
    expect(body(".phone .pin")).toContain("transform:translateY(-50%)");
  });

  it("switches from adjacent notes to a reserved live caption in the stacked layout", () => {
    expect(body(".pair")).toContain("grid-template-columns:repeat(2,minmax(0,1fr))");
    expect(body(".pair", phone)).toContain("grid-template-columns:1fr");
    expect(body(".caption-mobile")).toContain("display:none");
    expect(body(".notes", phone)).toContain("display:none");
    expect(body(".caption-mobile", phone)).toContain("display:block");
    expect(body(".caption-mobile", phone)).toContain("min-height:8rem");
    expect(html.includes('class="caption-mobile" aria-live="polite"')).toBe(true);
  });

  it("keeps the 308:628 frame on the automation case", () => {
    const automation = read(caseHref("automation", lang));
    expect(automation.includes('class="phone screen__phone"')).toBe(true);
    expect(lookup(leafRules(shippedCss(automation)))(".phone")).toMatch(/aspect-ratio:\s*308\s*\/\s*628/);
  });

  it("uncovers the entire padel plan behind the folded photo without capturing vertical scroll", () => {
    const plan = html.match(/<button id="plan"[^]*?<\/button>/)?.[0] ?? "";
    expect(plan).toContain('aria-pressed="false" aria-controls="systems"');
    expect(plan).toMatch(/class="under" src="\/valle\/plan.webp"[^]*class="front" src="\/valle\/club.webp"[^]*class="fold"/);
    expect(body("#plan")).toContain("aspect-ratio:1.5");
    expect(body("#plan")).toContain("touch-action:pan-y pinch-zoom");
    expect(body("#plan img")).toContain("object-fit:cover");
    expect(body("#plan .under")).toContain("object-fit:contain");
    expect(body(".front")).toContain("clip-path:polygon(0 0,100% 0,100% 76%,84% 100%,0 100%)");
    expect(body("#plan[aria-pressed=true] .front")).toContain("clip-path:polygon(0 0,0 0,0 0,0 0,0 0)");
    expect(body("#plan[aria-pressed=true] .fold")).toContain("transform:translate(-625%,-425%)");
    expect(body("#plan", phone)).not.toMatch(/aspect-ratio|touch-action/);
  });

  it("keeps landscape navigation and actions flat, with only inset light on glass controls", () => {
    for (const selector of ["nav a", ".cta", ".book .action"]) {
      expect(body(selector)).not.toBe("");
      expect(body(selector)).not.toMatch(/box-shadow|drop-shadow/);
    }
    expect(body(":root")).not.toContain("--glass-lift");
    expect(body(":root")).toMatch(/--glass-rim:inset [^,;]+, inset [^,;]+;/);
    for (const selector of [".clock", "#motion-toggle", ".cover"]) {
      expect(body(selector)).toMatch(/box-shadow:var\(--glass-rim\)(;|$)/);
    }
  });
});

const cases = langs.flatMap(lang => [caseHref("automation", lang), caseHref("club-padel", lang)]);
describe.each(cases)("case glass casts no shadow %s", (path) => {
  const body = lookup(leafRules(shippedCss(read(path))));

  it("keeps the case glass panels to their rim of light, with no lift", () => {
    expect(body(".glass")).toMatch(/box-shadow:\s*var\(--glass-rim\)\s*(;|$)/);
  });

  it("draws the header's action pill flat, with no shadow", () => {
    expect(body(".top__cta")).not.toMatch(/box-shadow/);
  });

  it("keeps the header's metal pills to their rim of light", () => {
    expect(body(".top__nav")).toMatch(/box-shadow:\s*var\(--metal-rim\)\s*(;|$)/);
    // The wordmark is a link: the inspector reads any box-shadow on it, even inset light, as a button
    // effect, so its rim is drawn by a layer of its own, the same rim on the same pill.
    expect(body(".wordmark")).not.toMatch(/box-shadow/);
    const rim = body(".wordmark::before") + body(".wordmark:before");
    expect(rim).toMatch(/box-shadow:\s*var\(--metal-rim\)/);
    expect(rim).toMatch(/border-radius:\s*inherit/);
    expect(rim).toMatch(/pointer-events:\s*none/);
  });

  it("drops the lift token: no shadow is left to give", () => {
    expect(body(":root")).not.toMatch(/--glass-lift/);
  });
});
