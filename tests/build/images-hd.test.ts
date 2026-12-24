import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { languages, type Lang } from "../../src/i18n/ui";
import { caseHref } from "../../src/i18n/cases";

const root = fileURLToPath(new URL("../../", import.meta.url));
const dist = join(root, "dist");
const read = (path: string) => readFileSync(join(dist, path), "utf8");
const langs = Object.keys(languages) as Lang[];
const shippedCss = (html: string) => {
  const files = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="(\/[-\w./]+\.css)"/g)]
    .map((m) => readFileSync(join(dist, m[1]!), "utf8"));
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!);
  return [...files, ...inline].join("\n");
};

// The widest candidate any <source>/<img> srcset of a picture offers, for the image whose file name
// starts with `name`.
function widest(html: string, name: string): number {
  const widths = [...html.matchAll(/\bsrcset="([^"]*)"/g)]
    .flatMap((m) => m[1]!.split(","))
    .filter((candidate) => candidate.includes(`/${name}.`))
    .map((candidate) => Number(candidate.trim().match(/\s(\d+)w$/)?.[1] ?? 0));
  return Math.max(0, ...widths);
}

// Valle 06 uses original pixel art rather than scalable engraving srcsets.
// Check the decoded canvas size in the shipped WebP headers and bound transfer cost.
const canvases = [
  ["day", 1774, 887, 300],
  ["night", 1774, 887, 125],
  ["dusk", 1774, 887, 380],
  ["academy", 550, 1199, 45],
  ["club", 900, 900, 130],
  ["plan", 1040, 693, 210],
  ["field", 1800, 772, 275],
  ["lake", 1800, 771, 250],
] as const;

describe("Valle illustration quality", () => {
  it.each(langs)("/%s/: delivers the full native canvases locally within two MiB", (lang) => {
    const html = read(`${lang}/index.html`);
    const css = shippedCss(html);
    let total = 0;
    for (const [name, width, height, kb] of canvases) {
      const path = `/valle/${name}.webp`;
      expect(html.includes(`src="${path}"`) || css.includes(`url(${path})`), name).toBe(true);
      const data = readFileSync(join(dist, path));
      total += data.length;
      expect(data.length, name).toBeLessThan(kb * 1024);
      expect(data.toString("ascii", 0, 4)).toBe("RIFF");
      expect(data.readUInt32LE(4) + 8).toBe(data.length);
      const format = data.toString("ascii", 8, 16);
      expect(["WEBPVP8X", "WEBPVP8 "]).toContain(format);
      const size = format === "WEBPVP8X"
        ? [1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)]
        : [data.readUInt16LE(26), data.readUInt16LE(28)];
      expect(size, name).toEqual([width, height]);
    }
    expect(total).toBeLessThan(2 * 1024 * 1024);
  });

  it.each(langs)("/%s/: offers the case pages' pictures and the phone screen at 2x", (lang) => {
    const automation = read(caseHref("automation", lang) + "index.html");
    const padel = read(caseHref("club-padel", lang) + "index.html");
    // The case top is 4:3 at 693 x 520; the phone screen 217 px wide.
    expect(widest(automation!, "before-desk")).toBeGreaterThanOrEqual(1386);
    expect(widest(automation!, "after-screen")).toBeGreaterThanOrEqual(434);
    expect(widest(padel!, "padel-court")).toBeGreaterThanOrEqual(1040);
  });
});

describe("T19: sources", () => {
  const images = join(root, "src/assets/images");
  const sources = ["hero-fields.png", "footer-landscape.png", "before-desk.jpg", "padel-court.jpg", "business-owner.jpg", "case/after-screen.png"];

  it.each(sources)("%s carries its T19 generation prompt", (file) => {
    const bytes = readFileSync(join(images, file)).toString("latin1");
    // A boolean, so a failure never prints the binary.
    expect(/impeccable:prompt\0ChatGPT image (generation|edit)[^\0]*T19/.test(bytes), file).toBe(true);
  });

  it.each(langs)("/%s/: reserves proportional screen and lake frames and preserves the full plan", (lang) => {
    const html = read(lang + "/index.html");
    const css = shippedCss(html);
    for (const [name, width, height] of [["academy", 550, 1199], ["lake", 1800, 771]] as const) {
      const img = html.match(new RegExp('<img src="/valle/' + name + '\\.webp" width="(\\d+)" height="(\\d+)" alt="[^"]+"'));
      expect(img, name).not.toBeNull();
      expect(Number(img![1]) / Number(img![2])).toBeCloseTo(width / height, 3);
    }
    for (const selector of [".phone img", "footer img"]) {
      const rule = css.split(selector + "{")[1]?.split("}")[0];
      expect(rule).toContain("width:100%");
      expect(rule).toContain("height:auto");
    }
    expect(css.includes("#plan .under{object-fit:contain}")).toBe(true);
    expect(css.includes(".phone{border:7px solid var(--ink)") && css.includes("width:min(100%,17rem)")).toBe(true);
  });
});
