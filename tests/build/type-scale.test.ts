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

const TOKENS = ["--fs-display", "--fs-head", "--fs-sub", "--fs-lead", "--fs-body", "--fs-small"];
const EXEMPT = /\.(flow__label|flow__fail|flow__note|map__nodes|map__links|pmap__node|pmap__links|wf__svg)\b/;

// Innermost rules: selector and body, whatever at-rules wrap them.
const leafRules = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));

// Non-token sizes are limited to the fluid display, decorative folder artwork
// and specific compact controls. Compare the full size, including clamp bounds.
const fluid = new Map<string, string[]>([
  ["h1", ["clamp(2rem,4.95vw,6rem)", "min(7.95vw,4rem)", "min(7.95vw,9.80392vw - .45098rem)"]],
  [".book h2", ["clamp(2.25rem,4vw,3.75rem)"]],
  ["#contact h2", ["clamp(2.4rem,5.6vw,5rem)"]],
  [".sheet", ["clamp(.625rem,4cqw,var(--fs-small))"]],
  [".cover", ["clamp(.8rem,6cqw,var(--fs-lead))"]],
  [".cover small", ["clamp(.7rem,4cqw,var(--fs-small))"]],
  [".eyebrow", [".8rem"]],
  [".clock", [".8rem"]],
  [":lang(en).actions", [".8rem"]],
  [".day-controls .clock", [".75rem"]],
  ["#draft", [".925rem"]],
]);

const fontSizes = (body: string) =>
  [...body.matchAll(/(?:^|;)\s*(font-size|font)\s*:\s*([^;]+)/g)]
    .map((m) => m[1] === "font" ? m[2]!.replace(/^(?:italic )?(?:\d{3} )?/, "").split("/")[0]!.trim() : m[2]!.trim())
    .filter((value) => value !== "inherit");

describe.each(pages)("type scale (%s)", (path) => {
  const css = shippedCss(path);
  it("declares the six size tokens on :root", () => {
    const root = leafRules(css).filter((rule) => rule.selector === ":root").map((rule) => rule.body).join(";");
    const tokens = root.match(/--fs-[a-z]+:/g) ?? [];
    expect(new Set(tokens).size).toBe(6);
    // The case layout overrides only display at its narrow breakpoint.
    if (cases.includes(path)) expect(root).toContain("--fs-display:min(15vw, var(--fit,100vw))");
    expect(tokens).toHaveLength(cases.includes(path) ? 7 : 6);
    for (const token of TOKENS) expect(root).toMatch(new RegExp(`${token}\\s*:`));
  });

  it("bounds fluid exceptions and keeps all other text on the six tokens", () => {
    const rules = leafRules(css).filter((rule) => !rule.selector.startsWith("@") && !EXEMPT.test(rule.selector));
    const values = rules.flatMap((rule) => fontSizes(rule.body).map((value) => ({ selector: rule.selector, value })));
    expect(values.length).toBeGreaterThan(5);
    const custom = values.filter(({ value }) => !TOKENS.some((token) => value === "var(" + token + ")"));
    const expected = cases.includes(path) ? [] : [...fluid].flatMap(([selector, sizes]) =>
      sizes.map((value) => ({ selector, value })));
    const byRole = ({ selector, value }: typeof values[number]) => selector + ": " + value;
    expect(custom.map(byRole).sort()).toEqual(expected.map(byRole).sort());
  });
});
