import { readdirSync, readFileSync } from "node:fs";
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

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );

const leafRules = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
const rule = (css: string, selector: string) =>
  leafRules(css)
    .filter((r) => r.selector.split(",").some((s) => s.trim() === selector))
    .map((r) => r.body)
    .join(";");

describe.each(pages)("typography (%s)", (path) => {
  it("declares the stacks: system serif, Albert Sans over the system sans, system mono", () => {
    const root = rule(shippedCss(path), ":root");
    expect(root).toMatch(/--serif:\s*Georgia,/);
    expect(root).toMatch(/--sans:\s*"?Albert Sans"?,[^;]*system-ui,/);
    expect(root).toMatch(/--mono:\s*ui-monospace,/);
  });

  it("downloads no fonts on Valle and only local Albert Sans on cases", () => {
    const html = read(path);
    const css = shippedCss(path);
    expect(`${html}\n${css}`).not.toMatch(/barlow/i);
    const families = [...css.matchAll(/@font-face\s*\{[^}]*font-family:\s*([^;}]+)/g)].map((m) => m[1]!.replace(/["']/g, "").trim());
    const preloads = html.match(/<link\b[^>]*\bas=["']?font\b[^>]*>/g) ?? [];
    expect(html.match(/<link[^>]+href="(?:https?:)?\/\/[^"]+"[^>]*rel="stylesheet"/g)).toBeNull();
    if (!cases.includes(path)) {
      expect(families).toEqual([]);
      expect(preloads).toHaveLength(0);
      return;
    }
    expect(new Set(families)).toEqual(new Set(["Albert Sans", "Albert Sans Fallback"]));
    for (const weight of [400, 600]) {
      const src = css.match(new RegExp("url\\((/_astro/albert-sans-latin-" + weight + "-normal\\.[\\w-]+\\.woff2)\\)"))?.[1];
      expect(src).toBeDefined();
      if (weight === 400) expect(preloads).toEqual([expect.stringContaining('href="' + src + '"')]);
    }
  });

  it("reserves mono and uppercase for layout-specific labels and data", () => {
    const css = shippedCss(path);
    expect(rule(css, "body")).toMatch(/var\(--sans\)/);
    const using = (pattern: RegExp) => new Set(leafRules(css)
      .filter((r) => pattern.test(r.body))
      .flatMap((r) => r.selector.split(",").map((s) => s.trim().replace(/\[data-astro-cid-[\w-]+\]/g, ""))));
    if (!cases.includes(path)) {
      expect(rule(css, "h1")).toContain("var(--serif)");
      expect(rule(css, ".book h2")).toContain("var(--serif)");
      expect(using(/var\(--mono\)/)).toEqual(new Set([
        ".eyebrow", ".clock", ".languages", ".cover small", ".notes button span", ".number", ".label",
      ]));
      expect(using(/text-transform:\s*uppercase/)).toEqual(new Set([".eyebrow", ".label"]));
      return;
    }
    expect(rule(css, ".display")).toMatch(/var\(--serif\)/);
    expect(rule(css, ".head")).toMatch(/var\(--sans\)/);
    expect(using(/var\(--mono\)/)).toEqual(new Set([".feed__time"]));
    expect(using(/text-transform:\s*uppercase/)).toEqual(new Set());
  });
});

describe("font files", () => {
  it("ships only the sans's woff2 files", () => {
    const fonts = files(dist).filter((file) => /\.(woff2?|ttf|otf)$/.test(file));
    expect(fonts.every((file) => /albert-sans-latin-\d+-normal\.[\w-]+\.woff2$/.test(file))).toBe(true);
  });
});
