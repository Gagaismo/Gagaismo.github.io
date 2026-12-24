import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caseHref } from "../../src/i18n/cases";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const read = (path: string) => readFileSync(join(dist, path, "index.html"), "utf8");

describe.each(["es", "en"] as const)("home /%s/ comparisons", (lang) => {
  const es = lang === "es";
  const label = es ? "Ver el caso completo" : "See the full case";
  const files = [...read(lang).matchAll(/<div class="file (\w+)">[\s\S]*?<details>([\s\S]*?)<\/details>/g)];

  it.each(["academy", "club"])("finishes the %s comparison before the case link", (name) => {
    const details = files.find(file => file[1] === name)?.[2] ?? "";
    const paragraphs = [...details.matchAll(/<p><b>([^<]+)<\/b> ([^<]+)<\/p>/g)];
    expect(paragraphs.map(m => m[1])).toEqual(es ? ["El problema.", "Mi decisión."] : ["The problem.", "My decision."]);
    for (const paragraph of paragraphs) expect(paragraph[2].length).toBeGreaterThan(60);
    expect(details.match(/<a /g)).toHaveLength(1);
    expect(details.indexOf("<a ")).toBeGreaterThan(details.lastIndexOf("</p>"));
    expect(details.endsWith(`>${label}</a></div>`)).toBe(true);
  });

  it("links each comparison to the complete case in the same language", () => {
    expect(files.map(m => m[1])).toEqual(["academy", "club"]);
    for (const [i, key] of (["automation", "club-padel"] as const).entries()) {
      const path = caseHref(key, lang);
      expect(files[i]![2]).toContain(`<a href="${path}">${label}</a>`);
      expect(read(path)).toContain(`lang="${lang}"`);
    }
  });
});
