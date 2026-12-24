import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caseHref } from "../../src/i18n/cases";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const page = (lang: string) => readFileSync(join(dist, lang, "index.html"), "utf8");
const langs = ["es", "en"] as const;

// The visible text of <main>: no scripts, styles or attributes.
const mainText = (html: string) =>
  (html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "")
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

// The element that opens with `open` and its matching close tag, nesting included.
function element(html: string, open: RegExp): string {
  const start = html.search(open);
  if (start < 0) return "";
  const tag = html.slice(start).match(/^<([a-z0-9]+)/)?.[1] ?? "";
  const re = new RegExp(`<${tag}\\b|</${tag}>`, "g");
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  return html.slice(start);
}

describe.each(langs)("shorter page /%s/", (lang) => {
  it("shows no figures from the repository in the method", () => {
    const text = mainText(page(lang));
    expect(text).not.toMatch(/\b417\b/);
    expect(text).not.toMatch(/\b1[.,]742\b/);
    expect(text).not.toMatch(/\b27\b/);
    expect(text).not.toMatch(/\b24\b/);
    expect(text).not.toMatch(/\b23 (más|more)\b/);
  });

  const es = lang === "es";
  it("presents five numbered method questions, with only the first expanded", () => {
    const track = element(element(page(lang), /<div class="panel process" id="method"/), /<div class="track"/);
    const steps = [...track.matchAll(/<details name="method"( open)?><summary><span class="number">(\d+)<\/span>([^<]+)<span class="toggle"><\/span><\/summary><p><b>([^<]+)<\/b> ([^<]+)<\/p><\/details>/g)];
    expect(steps.map(m => m[3])).toEqual(es
      ? ["Diagnóstico", "Arquitectura del sistema", "Diseño de la experiencia", "Integraciones", "Pruebas y cambios"]
      : ["Assessment", "System architecture", "Experience design", "Integrations", "Testing and changes"]);
    for (const [i, step] of steps.entries()) {
      expect(Boolean(step[1])).toBe(i === 0);
      expect(step[2]).toBe(`0${i + 1}`);
      expect(step[4]).toMatch(/.{12,}\?$/);
      expect(step[5].length).toBeGreaterThan(65);
    }
  });

  it("states the offer in one sentence and translates it into five business goals", () => {
    const html = page(lang);
    expect(html).not.toMatch(/<section\b[^>]*\bid="(services|tech)"|\bdata-(stack|tech-group)\b/);
    const offer = element(html, /<p id="offer"/);
    expect(offer).toMatch(/^<p id="offer">[^.!?]{100,}\.<\/p>$/);
    expect(offer).toContain(es ? "conectar sus herramientas, resolver problemas complejos" : "connect their tools, solve complex problems");
    const goals = element(html, es ? /<select aria-label="Objetivo"/ : /<select aria-label="Goal"/);
    expect([...goals.matchAll(/<option>([^<]+)<\/option>/g)].map(m => m[1])).toEqual(es
      ? ["conectar herramientas", "revisar la arquitectura", "rediseñar pantallas", "resolver fallas", "evaluar un cambio"]
      : ["connect our tools", "review the architecture", "redesign the interface", "fix recurring problems", "assess a change"]);
  });

  it("keeps the three-part problem composer local, with the real email as fallback", () => {
    const html = page(lang);
    const contact = element(html, /<div class="chapter" id="contact"/);
    expect(contact).toContain(es ? "¿Qué tendría que pasar y qué pasa hoy?" : "What should happen, and what happens today?");
    const inputs = [...contact.matchAll(/<select aria-label="([^"]+)">([^]*?)<\/select>/g)];
    expect(inputs.map(m => m[1])).toEqual(es ? ["Dónde trabajás", "Qué usan hoy", "Objetivo"] : ["Workplace", "Current tools", "Goal"]);
    expect(inputs.map(m => m[2].match(/<option>/g)?.length)).toEqual([5, 4, 5]);
    expect(contact).not.toMatch(/<form|https?:/);
    expect(contact).toContain('id="draft" href="mailto:contacto@lautaroguebel.tech"');
    const js = [...html.matchAll(/<script\b([^>]*)>([^]*?)<\/script>/g)].map(([, attrs, inline]) => {
      const src = attrs.match(/src="(\/_astro\/[\w.-]+\.js)"/)?.[1];
      return src ? readFileSync(join(dist, src), "utf8") : inline;
    }).join("\n");
    expect(js).toMatch(/mailto:contacto@lautaroguebel\.tech\?subject=[^;]*encodeURIComponent\(\w+\)[^;]*&body=[^;]*encodeURIComponent\(/);
    expect(js).toContain(es ? "Consulta: " : "Project inquiry: ");
    expect(js).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/);
  });

  it("keeps both real workflow diagrams behind a visible summary in the linked case", () => {
    const path = caseHref("automation", lang);
    expect(page(lang)).toContain(`href="${path}"`);
    const details = element(page(path), /<details\b[^>]*\bclass="wf"/);
    expect(details).toMatch(/<summary\b[^>]*>[^<]{6,}/);
    expect(details.match(/<svg\b[^>]*\bdata-workflow(?=[\s>])/g)).toHaveLength(2);
  });
});
