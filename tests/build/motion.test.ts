import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { languages, type Lang } from "../../src/i18n/ui";


const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const page = (lang: string) => readFileSync(join(dist, lang, "index.html"), "utf8");
const langs = Object.keys(languages) as Lang[];

const REVEAL_BUDGET = 12;
const REVEALS_PER_SECTION = 2;

const revealTags = (html: string) => html.match(/<[a-z][a-z0-9]*\b[^>]*\sdata-reveal(?=[\s>=])[^>]*>/g) ?? [];

type Rule = { selectors: string[]; body: string; at: string[] };

// Leaf rules of a stylesheet with the at-rules around them (@media, @supports, @keyframes...).
function rules(css: string): Rule[] {
  const out: Rule[] = [];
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
        out.push({ selectors: prelude.split(","), body, at: [...stack] });
      }
      start = i + 1;
    } else if (c === ";" && css.slice(start, i).trim().startsWith("@") && !css.slice(start, i).includes("{")) {
      start = i + 1;
    }
  }
  return out;
}

const shippedCss = (html: string) => {
  const files = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="(\/[-\w./]+\.css)"/g)]
    .map((m) => readFileSync(join(dist, m[1]!), "utf8"));
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!);
  return [...files, ...inline].join("\n");
};

const shippedScript = (html: string) => [...html.matchAll(/<script\b([^>]*)>([^]*?)<\/script>/g)]
  .map(([, attrs, inline]) => {
    const path = attrs!.match(/\bsrc="(\/[-\w./]+\.js)"/)?.[1];
    return path ? readFileSync(join(dist, path), "utf8") : inline;
  }).join("\n").replace(/[\x60']/g, '"');

describe.each(langs)("Valle motion /%s/", (lang) => {
  const html = page(lang);
  const js = shippedScript(html);
  const css = rules(shippedCss(html));

  it("limits scroll reveals to two headings per chapter, two illustrations and the five method markers", () => {
    const chapters = html.split('<div class="chapter').slice(1);
    expect(chapters).toHaveLength(5);
    expect(js.includes('querySelectorAll(".book .label,.book h2,.track,.field,.sentence,.seal")')).toBe(true);
    expect(js.includes('unobserve(')).toBe(true);
    // The draft and track are interactive groups, not a cascade of individual text reveals.
    const headingCounts = chapters.map(c => (c.match(/<div class="label"|<h2>/g) ?? []).length + revealTags(c).length);
    expect(headingCounts).toEqual(Array(5).fill(REVEALS_PER_SECTION));
    const illustrations = html.match(/class="(?:field|seal)"/g) ?? [];
    expect(illustrations).toHaveLength(2);
    expect(headingCounts.reduce((a, b) => a + b, 0) + illustrations.length).toBeLessThanOrEqual(REVEAL_BUDGET);
    expect(html.match(/class="number"/g)).toHaveLength(5);
    expect(js.includes('querySelectorAll(".number")')).toBe(true);
    expect(js.includes('classList.toggle("away",!')).toBe(true);
    expect(css.find(r => r.selectors.includes(".away .star"))?.body).toContain("animation-play-state:paused!important");
  });

  it("keeps prose and list items out of scroll reveals and skips intro motion on deep links", () => {
    expect(revealTags(html).filter(tag => /^<(p|li)\b/.test(tag))).toEqual([]);
    expect(/scrollY<20&&!location\.hash&&\(\["\.signature","\.eyebrow","h1","article p","\.actions","\.day-controls"\]/.test(js)).toBe(true);
    expect(css.filter(r => r.selectors.some(s => /^(?:p|li|article p|\.book p)$/.test(s)) && /animation:/.test(r.body))).toEqual([]);
  });

  it("pairs every enrollment checkpoint with a numbered pin, note and initial mobile caption", () => {
    expect(html.match(/data-point=/g)).toHaveLength(3);
    expect(html.match(/data-note=/g)).toHaveLength(3);
    for (let i = 0; i < 3; i++) {
      const pin = html.match(new RegExp('<button [^>]*data-point="' + i + '"[^>]*>\\d</button>'))?.[0];
      expect(pin).toContain('style="top:' + (37.5 + i * 12.5) + '%"');
      expect(pin).toContain('aria-label="' + (i + 1) + '. ');
      expect(pin).toContain('aria-pressed="' + (i === 0) + '">' + (i + 1));
      expect(html.includes('data-note="' + i + '" aria-controls="note' + i + '" aria-expanded="' + (i === 0) + '"')).toBe(true);
      expect(html.includes('<p id="note' + i + '"' + (i ? " hidden" : "") + ">")).toBe(true);
    }
    const first = html.match(/<p id="note0">([^<]+)<\/p>/)?.[1];
    expect(first).toBeTruthy();
    expect(html.includes('<div class="caption-mobile" aria-live="polite">' + first + '</div>')).toBe(true);
  });

  it("keeps the phone visible without script and animates only the decorative signal between pins", () => {
    expect(html.includes('<span class="signal" aria-hidden="true"><i></i></span>')).toBe(true);
    const signal = css.find(r => r.selectors.includes(".signal"))?.body;
    expect(signal).toContain("top:37.5%");
    expect(signal).toContain("height:25%");
    expect(css.find(r => r.selectors.includes(".signal:before"))?.body).toContain("scale:1 var(--flow,0)");
    expect(css.find(r => r.selectors.includes(".signal i"))?.body).toContain("opacity:0");
    expect(css.filter(r => r.selectors.some(s => /^\.phone(?: img| \.pin)?$/.test(s)) &&
      /display:none|opacity:0|visibility:hidden|animation:/.test(r.body))).toEqual([]);
    expect(js.includes('setProperty("--flow"')).toBe(true);
    expect(js.includes('attributeFilter:["aria-pressed"]')).toBe(true);
  });

  it("honors system motion changes and cancels active effects on manual pause", () => {
    const toggle = html.match(/<button [^>]*id="motion-toggle"[^>]*>/)?.[0];
    expect(toggle).toContain('aria-pressed="true"');
    expect(toggle).toContain(lang === "en" ? 'aria-label="Page animations"' : 'aria-label="Animaciones de la página"');
    expect(js.includes('matchMedia("(prefers-reduced-motion: reduce)")')).toBe(true);
    expect(/!\w+\.matches&&!\w+\.classList\.contains\("quiet"\)/.test(js)).toBe(true);
    expect(/!\w+\.animate\|\|!\w+\(\)\)return/.test(js)).toBe(true);
    expect(/addEventListener\("click",\(\)=>\{\w+\.classList\.toggle\("quiet"\),(\w+)\(\)\}\),\w+\.addEventListener\("change",\1\)/.test(js)).toBe(true);
    expect(/setAttribute\("aria-pressed",String\(\w+\(\)\)\)/.test(js)).toBe(true);
    expect(/\.forEach\(\w+=>\w+\.cancel\(\)\),\w+\.clear\(\)/.test(js)).toBe(true);
    expect(css.some(r => r.at.some(a => /prefers-reduced-motion:reduce/.test(a)) &&
      r.selectors.includes("#motion-toggle") && r.body.includes("display:none"))).toBe(true);
    for (const selector of [".quiet .pin:after", ".quiet .water img", ".quiet .scene:after", ".quiet .valley:after"]) {
      expect(css.find(r => r.selectors.includes(selector))?.body, selector).toContain("animation:none!important");
    }
  });
});
