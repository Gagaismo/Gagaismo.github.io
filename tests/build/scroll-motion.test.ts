import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caseHref } from "../../src/i18n/cases";
import { languages, type Lang } from "../../src/i18n/ui";
import { valle } from "../../src/i18n/valle";

const langs = Object.keys(languages) as Lang[];
const cases = langs.flatMap((lang) =>
  (["automation", "club-padel"] as const).map((key) => ({ lang, path: caseHref(key, lang) })),
);

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const read = (path: string) => readFileSync(join(dist, path, "index.html"), "utf8");
const shippedCss = (html: string) => {
  const files = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="(\/_astro\/[\w.-]+\.css)"/g)]
    .map((m) => readFileSync(join(dist, m[1]!), "utf8"));
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!);
  return [...files, ...inline].join("\n");
};
const unscoped = (s: string) => s.replace(/\[data-astro-cid-[\w-]+\]/g, "").trim();
// Innermost rules with the at-rules around them; selectors without Astro's scope attribute.
const leafRules = (css: string) => {
  const out: { selectors: string[]; body: string; at: string }[] = [];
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
        out.push({ selectors: prelude.split(",").map(unscoped), body, at: stack.join(" ") });
      }
      start = i + 1;
    } else if (c === ";" && css.slice(start, i).trim().startsWith("@") && !css.slice(start, i).includes("{")) {
      start = i + 1;
    }
  }
  return out;
};
const keyframes = (css: string) => {
  const out = new Map<string, string>();
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    for (; i < css.length && depth; i++) depth += css[i] === "{" ? 1 : css[i] === "}" ? -1 : 0;
    out.set(m[1]!, css.slice(m.index! + m[0].length, i - 1));
  }
  return out;
};
const supportsTimeline = /@supports[^{]*animation-timeline/;
const noPreference = /prefers-reduced-motion:\s*no-preference/;
const reduce = /prefers-reduced-motion:\s*reduce/;
const decode = (s: string) =>
  s
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
const textOf = (html: string) => decode(html.replace(/<[^>]+>/g, ""));

describe.each(cases)("Base scroll motion $path", ({ path }) => {
  const css = shippedCss(read(path));
  const rules = leafRules(css);
  const frames = keyframes(css);
  const has = (r: (typeof rules)[number], selector: string) => r.selectors.includes(selector);
  const layers = [".foot__scene", ".foot__band--far", ".foot__band--near"];

  it.each(layers)("%s moves with the scroll only where the browser ties animations to it, and only for motion-allowed readers", (selector) => {
    const timed = rules.filter((r) => has(r, selector) && /animation-timeline:[^;]*--[\w-]+/.test(r.body));
    expect(timed.length, selector).toBeGreaterThan(0);
    for (const rule of timed) {
      expect(rule.at, selector).toMatch(supportsTimeline);
      expect(rule.at, selector).toMatch(noPreference);
    }
  });

  it("names a view timeline on the footer's picture, and moves the layers with transform properties only", () => {
    const named = rules.filter((r) => /view-timeline(-name)?:\s*--[\w-]+/.test(r.body)).flatMap((r) => r.selectors);
    expect(named).toContain(".foot__art");
    const scrollFrames = rules
      .filter((r) => layers.some((l) => has(r, l)) && supportsTimeline.test(r.at))
      .flatMap((r) => [...r.body.matchAll(/animation(?:-name)?:\s*([^;]+)/g)].flatMap((m) => m[1]!.split(",")))
      .map((a) => a.trim().match(/\b((?:hero|foot)-[\w-]+)/)?.[1])
      .filter((name): name is string => !!name);
    expect(scrollFrames.length).toBeGreaterThan(0);
    for (const name of scrollFrames) {
      const body = frames.get(name) ?? "";
      expect(body, name).not.toBe("");
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const p of props) expect(["scale", "translate", "transform", "opacity", "filter"], `${name}: ${p}`).toContain(p);
    }
  });

  it("keeps the living loops running beside the scroll: the far mountains still lag on their own clock", () => {
    for (const [selector, loop] of [
      [".foot__band--far", "foot-far"],
      [".foot__scene", "foot-camera"],
      [".foot__band--near", "foot-near"],
    ] as const) {
      const scroll = rules.filter((r) => has(r, selector) && supportsTimeline.test(r.at)).map((r) => r.body).join(";");
      // The scroll animation is added to the loop's list, after it, not put in its place.
      expect(scroll, selector).toMatch(new RegExp(`animation-name:\\s*${loop}\\s*,`));
      expect(scroll, selector).toMatch(/animation-timeline:\s*auto\s*,/);
      expect(scroll, selector).toMatch(/animation-iteration-count:\s*infinite\s*,/);
    }
  });

  it("never runs a scroll-driven animation under reduced motion", () => {
    const timed = rules.filter((r) => /animation-timeline:[^;]*--[\w-]+/.test(r.body) && layers.some((l) => has(r, l)));
    expect(timed.filter((r) => !noPreference.test(r.at))).toEqual([]);
    // And the global switch still turns every animation off.
    expect(rules.some((r) => reduce.test(r.at) && has(r, "*") && /animation:\s*none\s*!important/.test(r.body))).toBe(true);
  });

  const headings = (html: string) =>
    [...html.matchAll(/<(h1|h2)\b([^>]*\bclass="[^"]*\b(?:head|subhead|top__title)\b[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({
      attrs: m[2]!,
      inner: m[3]!,
    }));

  it("every section, chapter and case heading has the word hook and reads as one plain string", () => {
    const found = headings(read(path));
    expect(found.length, path).toBeGreaterThanOrEqual(5);
    for (const { attrs, inner } of found) {
      const text = textOf(inner);
      expect(attrs, text).toMatch(/\bdata-reveal="words"/);
      expect(attrs, text).not.toMatch(/\baria-label=/);
      expect(inner, text).not.toMatch(/aria-hidden/);
      expect(inner, text).not.toMatch(/sr-only/);
      // One span per word, the spaces left as text between them: the accessible name is the copy.
      const words = text.split(/\s+/).filter(Boolean);
      expect(inner.match(/<span\b[^>]*\bclass="[^"]*\bw\b[^"]*"/g)?.length, text).toBe(words.length);
      expect(text, text).toBe(text.trim());
      expect(text, text).not.toMatch(/\s{2,}/);
    }
  });

  it("staggers the words, 60-80 ms apart, over 600-700 ms, with the words' layout reserved", () => {
    const words = rules.filter((r) => r.selectors.some((s) => /\[data-reveal=["']?words["']?\]\s+\.w$/.test(s)) && /opacity:\s*0\b/.test(r.body));
    expect(words.length).toBeGreaterThan(0);
    for (const rule of words) {
      expect(rule.at).toMatch(noPreference);
      expect(rule.selectors.every((s) => /^\.js\b/.test(s))).toBe(true);
      expect(rule.body).toMatch(/transition-delay:\s*calc\(var\(--w\)\s*\*\s*var\(--stagger\)\)/);
      expect(rule.body).toMatch(/transition:[^;]*var\(--t-reveal\)/);
      expect(rule.body).toMatch(/filter:\s*blur\(/);
    }
    expect(css).toMatch(/--stagger:\s*70ms/);
    // The minifier writes 640ms as .64s.
    expect(css).toMatch(/--t-reveal:\s*(640ms|\.64s)/);
    // Each word is a box of its own in every state, so the reveal never reflows the heading.
    expect(rules.some((r) => has(r, ".w") && !r.at && /display:\s*inline-block/.test(r.body))).toBe(true);
    // The heading itself does not rise as a block any more.
    const block = rules.filter((r) => r.selectors.some((s) => /^\.js \[data-reveal\]$/.test(s)));
    expect(block).toEqual([]);
  });
});

describe.each(langs)("Valle scroll motion /%s/", (lang) => {
  const html = read(lang);
  const css = shippedCss(html);
  const rules = leafRules(css);
  const frames = keyframes(css);
  const code = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map((m) => {
    const src = m[1]!.match(/src="(\/_astro\/[\w.-]+\.js)"/)?.[1];
    return src ? readFileSync(join(dist, src), "utf8") : m[2];
  }).join("\n");
  const copy = valle[lang];
  const method = html.slice(html.indexOf('id="method"'), html.indexOf('id="contact"'));

  it.each([
    [".valley", "drift", "view()", "transform:translateY(4%)scale(1.09)"],
    [".thread", "ink-line", "view()", "scale:1"],
    ["body:before", "read-progress", "scroll(root)", "scale:0 1}to{scale:1"],
  ] as const)("%s tracks reading only with timeline support and motion allowed", (selector, name, timeline, frame) => {
    const timed = rules.filter((r) => r.selectors.includes(selector) && /animation:[^;]*(view|scroll)\(/.test(r.body));
    expect(timed).toHaveLength(1);
    expect(timed[0]!.at).toMatch(supportsTimeline);
    expect(timed[0]!.at).toMatch(noPreference);
    expect(timed[0]!.body).toContain(`animation:linear both ${name} ${timeline}`);
    expect(frames.get(name)).toContain(frame);
    const stopped = rules.filter((r) => r.selectors.includes(`.quiet ${selector}`)
      || (r.selectors.some((s) => s.startsWith(".quiet :is(")) && r.selectors.includes(selector)));
    expect(stopped.some((r) => r.body.includes("animation:none!important"))).toBe(true);
  });

  it("keeps the weather loops off under reduced motion and out of view", () => {
    for (const name of ["rise-over-ridge", "star-trail", "raindrops", "glow"]) {
      const loop = rules.filter((r) => r.body.includes("animation:") && r.body.includes(name));
      expect(loop).toHaveLength(1);
      expect(loop[0]!.at).toMatch(noPreference);
      expect(loop[0]!.body).toContain("infinite");
      expect(frames.get(name)).toContain("translate:");
    }
    expect(css).toContain(".away .sky-art,.away .ripples{display:none!important");
    expect(code).toMatch(/classList\.toggle\(.away.,!\w+\.isIntersecting\)/);
  });

  it("keeps the six headings readable without the entrance animation", () => {
    const headings = [...html.matchAll(/<(h[12])\b([^>]*)>(.*?)<\/\1>/g)];
    expect(headings).toHaveLength(6);
    for (const heading of headings) {
      expect(heading[0]).not.toMatch(/aria-hidden|aria-label|sr-only|\bhidden\b/);
      expect(textOf(heading[3]!)).not.toMatch(/^\s|\s$|\s{2,}/);
    }
    expect(headings.map((m) => textOf(m[3]!.replace(/<br>/g, " ")))).toEqual([
      `${copy.headline} ${copy.emphasis}`, copy.decisions, copy.academyTitle, copy.clubTitle,
      `${copy.questions} ${copy.guide}`, `${copy.change} ${copy.remainder}`,
    ]);
  });

  it("staggers the introduction only at the top and reveals chapter headings once in view", () => {
    expect(code).toMatch(/scrollY<20&&!location.hash.*signature.*h1.*day-controls.*\*65\)/);
    expect(code).toMatch(/opacity:\.8,translate:.0 17px.*opacity:1,translate:.0 0.*520/);
    expect(code).toMatch(/isIntersecting.*unobserve.*matches\(.h2.\)\?75:0.*\.book h2/);
    expect(code).toMatch(/prefers-reduced-motion: reduce.*!\w+\.matches&&!\w+\.classList.contains\(.quiet.\)/s);
    expect(code).toMatch(/getAnimations.*cancel\(\)/);
    expect(code).toContain("aria-pressed");
    expect(code).toContain("#motion-toggle");
  });

  it("offers five numbered native disclosures, opening only the first without JS", () => {
    expect(method).toContain('<span class="thread" aria-hidden="true"></span>');
    const entries = [...method.matchAll(/<details name="method"( open)?>(.*?)<\/details>/g)];
    expect(entries).toHaveLength(5);
    const keys = ["assessment", "architecture", "experience", "integrations", "testing"] as const;
    keys.forEach((key, index) => {
      const [, open, entry] = entries[index]!;
      expect(Boolean(open)).toBe(index === 0);
      expect(entry).toContain(`<summary><span class="number">0${index + 1}</span>${copy[key]}<span class="toggle"></span></summary>`);
      expect(textOf(entry!)).toContain(`${copy[`${key}Question`]} ${copy[`${key}Text`]}`);
    });
    expect(method).not.toMatch(/\b(tally|swipe|method__foot|data-steps)\b|role="region"/);
  });

  it("uses a vertical track, not a sideways carousel or sticky stack", () => {
    expect(css).not.toMatch(/scroll-snap-type:\s*x|scroll-timeline:\s*--steps/);
    expect(rules.some((r) => r.selectors.some((s) => /^\.(tally|swipe)\b/.test(s)))).toBe(false);
    expect(css).toContain(".track{position:relative}");
    const thread = rules.find((r) => r.selectors.includes(".thread") && !r.at);
    expect(thread?.body).toContain("transform-origin:top");
    expect(thread?.body).toContain("scale:1 0");
    expect(css).toContain("animation-range:entry cover 62%");
  });

  it("keeps a visible focus ring and highlights the open step even without animation", () => {
    expect(css).toContain(".track summary:focus-visible{outline-color:var(--straw)");
    expect(css).toContain(".track summary{min-height:44px");
    expect(css).toContain("details[open] .number{background:var(--straw);color:var(--ink)");
    const reveal = rules.find((r) => r.selectors.includes(".track details[open] p"));
    expect(reveal?.at).toMatch(noPreference);
    expect(reveal?.body).toContain("animation:open-note");
    expect(frames.get("open-note")).toContain("translate:0 7px");
  });

  it("enhances native toggles and restores the selected step across languages only on Valle", () => {
    const src = html.match(/<script type="module" src="(\/_astro\/[\w.-]+\.js)"/)?.[1];
    expect(src).toBeDefined();
    expect(code).toMatch(/\.track details.*\.open=\w+===\w+\.method/);
    expect(code).toMatch(/method:\w+\.findIndex\(\w+=>\w+\.open\)/);
    expect(code).toMatch(/\.track.\)\.addEventListener\(.toggle.,\w+=>\{\w+\.target\.open&&[^;]*\.number[^;]*scale:1\.12/);
    for (const { path } of cases) expect(read(path)).not.toContain(src);
  });
});

describe("script budget", () => {
  it.each([...langs, ...cases.map(({ path }) => path)])("%s: keeps the inline JS under Vite's 4,096 B threshold", (path) => {
    const inline = [...read(path).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/\ssrc=/.test(m[1]!));
    expect(inline.reduce((sum, m) => sum + Buffer.byteLength(m[2]!), 0)).toBeLessThanOrEqual(4096);
  });
});
