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
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));

const unscoped = (s: string) => s.replace(/\[data-astro-cid-[\w-]+\]/g, "").trim();
// Innermost rules (at-rules around them ignored; keyframes skipped).
const styles = (path: string) => {
  const css = shippedCss(path);
  const rules: { selector: string; body: string }[] = [];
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
        rules.push({ selector: unscoped(prelude), body });
      }
      start = i + 1;
    } else if (c === ";" && css.slice(start, i).trim().startsWith("@") && !css.slice(start, i).includes("{")) {
      start = i + 1;
    }
  }
  const selectors = (r: { selector: string }) => r.selector.split(",").map((s) => s.trim());
  const body = (selector: string) =>
    rules
      .filter((r) => selectors(r).includes(selector))
      .map((r) => r.body)
      .join(";");
  const prop = (block: string, name: string) => [...block.matchAll(new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`, "g"))].pop()?.[1]?.trim();
  return { body, prop, rules, selectors };
};

it.each(pages)("%s: draws no plan label in Georgia", (path) => {
  expect(read(path)).not.toMatch(/font-family="[^"]*Georgia/);
});

describe.each(langs)("Valle type voices (%s)", (lang) => {
  const { body, rules, prop, selectors } = styles(lang);

  it("sets the two-line promise, chapter titles, invitation and signature in the serif", () => {
    expect(read(lang).match(/<h1>.*?<\/h1>/)?.[0]).toMatch(/<h1>[^<]+<br><em>[^<]+<\/em><\/h1>/);
    expect(body("h1")).toContain("font:400 var(--fs-display)/.98 var(--serif)");
    expect(prop(body("h1"), "letter-spacing")).toBe("-.052em");
    expect(body(".book h2")).toMatch(/font:400 [^;]+\/1\.04 var\(--serif\)/);
    expect(prop(body(".book h2"), "letter-spacing")).toBe("-.04em");
    expect(prop(body(".sentence"), "font-family")).toBe("var(--serif)");
    expect(body("footer b")).toContain("font:italic var(--fs-sub)/1.2 var(--serif)");
    expect(rules.filter((r) => r.body.includes("var(--serif)")).flatMap(selectors).sort())
      .toEqual([".book h2", ".sentence", "footer b", "h1"]);
  });

  it.each([".sheet", ".cover", ".folder-label", ".track summary", ".sentence select"])(
    "sets %s in semibold sans", (selector) => {
      expect(body(selector)).toMatch(/font:600 [^;]*var\(--sans\)/);
      expect(body(selector)).not.toContain("var(--serif)");
    },
  );

  it("keeps inherited sans actions, contact and note titles in semibold", () => {
    expect(body("body")).toContain("var(--sans)");
    for (const selector of [".actions", ".direct a", ".notes button", ".book .action", ".file a"]) {
      expect(prop(body(selector), "font-weight"), selector).toBe("600");
      expect(body(selector)).not.toContain("var(--serif)");
    }
  });
});

describe.each(cases)("case type voices (%s)", (path) => {
  const { body, rules, prop, selectors } = styles(path);
  it("reserves the display, captions and wordmarks for the serif", () => {
    for (const selector of [".display", ".caption", ".wordmark", ".foot__logo"]) expect(body(selector), selector).toMatch(/var\(--serif\)/);
  });

  it("uses the serif nowhere else but in italic captions", () => {
    const allowed = new Set([".display", ".wordmark", ".foot__logo"]);
    const stray = rules
      .filter((r) => /var\(--serif\)/.test(r.body) && !/italic/.test(r.body))
      .filter((r) => !selectors(r).every((s) => allowed.has(s)))
      .map((r) => r.selector);
    expect(stray).toEqual([]);
  });

  it("sets the section headings and the chapters in the sans, tracked in", () => {
    const head = body(".head");
    expect(head).toMatch(/var\(--sans\)/);
    expect(head).not.toMatch(/var\(--serif\)/);
    expect(prop(head, "font-weight")).toBe("400");
    expect(Number(prop(head, "letter-spacing")?.replace("em", ""))).toBeLessThanOrEqual(-0.02);
    expect(prop(head, "line-height")).toBe("1.1");
    const sub = body(".subhead");
    expect(sub).toMatch(/var\(--sans\)/);
    expect(prop(sub, "font-weight")).toBe("600");
  });

  it("sets the case pages' h1 in the sans", () => {
    expect(body(".top__title")).toMatch(/var\(--sans\)/);
    expect(read(path)).toMatch(/<h1\b[^>]*class="[^"]*\btop__title\b/);
  });

  it.each([
    ".btn",
    "nav a",
    ".langs a",
    ".flow__label",
    ".flow__fail",
    ".flow__north",
    ".pmap__node",
    ".scale__dot",
    ".plot__name",
    ".sheet__title",
    ".record__decision",
    ".gloss dt",
    ".day__n",
    ".foot__title",
    ".foot__col a",
    ".foot__bar",
    ".wf__open",
    ".wf__svg text",
  ])("sets %s in the sans", (selector) => {
    const rule = body(selector);
    expect(rule).toMatch(/var\(--sans\)/);
    expect(rule).not.toMatch(/var\(--serif\)/);
  });

  it("sets the titles at or under the sub size in the bolder weight", () => {
    for (const selector of [".plot__name", ".sheet__title", ".foot__title", ".record__decision", ".day__n", ".wf__open"]) {
      expect(body(selector), selector).toMatch(/\b600\b/);
    }
  });
});

describe("no new bytes", () => {
  it("ships exactly the two Albert Sans woff2 files", () => {
    const fonts = files(dist).filter((file) => /\.(woff2?|ttf|otf|eot)$/.test(file));
    expect(fonts).toHaveLength(2);
    for (const font of fonts) expect(font).toMatch(/albert-sans-latin-(400|600)-normal\.[\w-]+\.woff2$/);
  });
});
