import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { languages, type Lang } from "../../src/i18n/ui";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const page = (lang: string) => readFileSync(join(dist, lang, "index.html"), "utf8");
const langs = Object.keys(languages) as Lang[];

const shippedCss = (html: string) => {
  const files = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="(\/[-\w./]+\.css)"/g)]
    .map((m) => readFileSync(join(dist, m[1]!), "utf8"));
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!);
  return [...files, ...inline].join("\n");
};

const unscoped = (s: string) => s.replace(/\[data-astro-cid-[\w-]+\]/g, "").trim();

// Innermost rules with the at-rules around them; selectors without Astro's scope attribute.
function rules(css: string): { selectors: string[]; body: string; at: string[] }[] {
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
}

function keyframes(css: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    for (; i < css.length && depth; i++) depth += css[i] === "{" ? 1 : css[i] === "}" ? -1 : 0;
    out.set(m[1]!, css.slice(m.index! + m[0].length, i - 1));
  }
  return out;
}

describe.each(langs)("Valle landscape /%s/", (lang) => {
  const html = page(lang);
  const art = html.match(/<div class="valley"[^]*?<\/div><\/div>/)?.[0] ?? "";
  const css = shippedCss(html);
  const all = rules(css);
  const frames = keyframes(css);
  const body = (selector: string, media?: RegExp) => all
    .filter(r => r.selectors.includes(selector) && (media ? r.at.some(at => media.test(at)) : !r.at.length))
    .map(r => r.body).join(";");
  const motion = /prefers-reduced-motion:\s*no-preference/;
  const phone = /width\s*<=\s*720px|max-width:\s*720px/;

  it("places decorative art behind the headline, outside the accessibility tree", () => {
    expect(art).toMatch(/^<div class="valley" aria-hidden="true"><div class="sky-art" aria-hidden="true">/);
    expect(html.includes('<div class="scene" data-sky="sun">' + art)).toBe(true);
    expect(html.indexOf(art)).toBeLessThan(html.indexOf("<h1>"));
    expect(art).not.toMatch(/tabindex|<a\b|<button/);
  });

  it("paints dusk immediately and aligns the transparent day and night overlays to it", () => {
    expect(body(".valley")).toContain("background:url(/valle/dusk.webp) 82% 58%/cover no-repeat");
    expect(body(".valley")).toContain("image-rendering:pixelated");
    for (const [layer, time] of [["before", "day"], ["after", "night"]]) {
      const overlay = body(".valley:" + layer);
      expect(overlay).toContain("background-image:url(/valle/" + time + ".webp)");
      expect(overlay).toContain("opacity:var(--" + time + ",0)");
      for (const rule of ["background-size:cover", "background-position:inherit", "inset:0"]) expect(overlay).toContain(rule);
    }
    expect(art).not.toMatch(/<img|<script/);
  });

  it("draws three birds, a meteor and thirteen staggered fireflies without secondary fetches", () => {
    expect(art.match(/<svg class="flock"[^>]+shape-rendering="crispEdges">[^]*?<\/svg>/)?.[0].match(/<path d="M/g)).toHaveLength(3);
    expect(art.match(/class="meteor"/g)).toHaveLength(1);
    const lights = [...art.matchAll(/class="firefly" style="[^"]*--cycle:([4-7])s;--offset:(-[\d.]+)s"/g)];
    expect(new Set(lights.map(m => m[2])).size).toBe(13);
    expect(art).not.toMatch(/src=|href=|url\(/);
    expect(art.replace(/<[^>]+>/g, "").trim()).toBe("");
  });

  it("fills the isolated scene and anchors the mobile crop below the copy", () => {
    for (const rule of ["isolation:isolate", "position:relative"]) expect(body(".scene")).toContain(rule);
    for (const rule of ["position:absolute", "z-index:-3", "inset:0", "pointer-events:none"]) expect(body(".valley")).toContain(rule);
    const crop = body(".valley", phone);
    expect(crop).toContain("background-position:80% bottom");
    expect(crop).toContain("height:clamp(26rem,58svh,34rem)");
    expect(crop).toContain("inset:auto 0 0");
  });

  it("shades the reading column with daylight compensation and a vertical mobile fade", () => {
    expect(html.includes('<div class="shade" aria-hidden="true">')).toBe(true);
    expect(body(".shade")).toContain("z-index:-2");
    expect(body(".shade", /width>=721px|min-width:721px/)).toMatch(/linear-gradient\(90deg,.*var\(--ink\) calc\(66% \+ 15% \* var\(--day,0\)\).*var\(--shade-edge,42%\)/);
    expect(body(".shade", phone)).toMatch(/linear-gradient\(0deg,transparent .*var\(--ink\) clamp\(26rem,58svh,34rem\)/);
    expect(body("article p")).toContain("max-width:min(40vw,26rem)");
    expect(body(".cta")).toContain("background:var(--straw)");
  });

  it("moves the camera on exit, flaps wings and gives each weather effect a distinct path", () => {
    expect(body(".valley", motion)).toMatch(/drift view\(\);animation-range:exit/);
    expect(frames.get("drift")).toContain("translateY(4%)scale(1.09)");
    expect(body(".flock path", motion)).toContain("steps(3,end) infinite flap-wing");
    expect(frames.get("flap-wing")).toContain("scaleY(-.62)");
    expect(frames.get("rise-over-ridge")).toContain("translate:36vw -12vh");
    expect(frames.get("star-trail")).toContain("translate:-24vw 15vw");
    expect(frames.get("glow")).toContain("translate:-4px -56px");
    expect(body(".scene[data-sky=rain]:after", motion)).toContain("steps(6,end) infinite raindrops");
    expect(frames.get("raindrops")).toContain("translate:-8px 22px");
  });

  it("spaces the long sky loops apart and keeps the flock and meteor in the mobile crop", () => {
    expect(body(".scene[data-sky=sun] .flock", motion)).toContain("animation:15s linear infinite rise-over-ridge");
    expect(body(".scene[data-sky=moon] .meteor", motion)).toContain("animation:9s ease-out infinite star-trail");
    expect(body(".scene:not([data-sky=rain]) .firefly", motion)).toContain("animation:glow var(--cycle) ease-in-out var(--offset) infinite");
    expect(body(".flock", phone)).toContain("top:51%;left:32%");
    expect(body(".meteor", phone)).toContain("top:43%");
  });

  it("leaves sky effects hidden unless motion is allowed by both OS and visitor", () => {
    expect(body(".sky-art")).toContain("display:none");
    const visible = all.filter(r => r.selectors.some(s => s.includes(".sky-art")) && /display:block/.test(r.body));
    expect(visible).toHaveLength(1);
    expect(visible[0]!.selectors.join(",")).toContain("html:not(.quiet) :is(.sky-art,.ripples)");
    expect(visible[0]!.at.some(at => motion.test(at))).toBe(true);
    const effects = all.filter(r => /(?:^|;)(animation|transition):(?!none)/.test(r.body));
    expect(effects.length).toBeGreaterThanOrEqual(10);
    for (const r of effects) expect(r.at.some(at => motion.test(at)), r.selectors.join(",")).toBe(true);
  });
});
