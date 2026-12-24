import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { caseHref } from "../../src/i18n/cases";

const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const page = (lang: string) => readFileSync(join(dist, lang, "index.html"), "utf8");
const langs = ["es", "en"] as const;
const shippedCss = (html: string) => [
  ...[...html.matchAll(/<link\b[^>]*href="(\/_astro\/[\w.-]+\.css)"/g)].map((m) => readFileSync(join(dist, m[1]!), "utf8")),
  ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]),
].join("\n");

const shippedScripts = (html: string) => [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
  .map(([, attrs, inline]) => {
    const src = attrs.match(/src="(\/_astro\/[\w.-]+\.js)"/)?.[1];
    return src ? readFileSync(join(dist, src), "utf8") : inline;
  }).join("\n");

const technologies = [
  "React", "React Native", "Astro", "Supabase", "PostgreSQL", "Postgres", "MySQL", "SQLite", "MongoDB", "Firebase",
  "Vercel", "Cloudflare", "Docker", "VPS", "n8n", "Zapier", "Node", "Python", "Rust", "Java", "TypeScript",
  "JavaScript", "Next.js", "Vite", "Tauri", "Notion", "Google Sheets", "Google Workspace", "Documenso", "OpenAI",
  "DeepSeek", "Groq", "MCP", "API", "APIs", "GitHub Actions", "CI", "Meta Ads",
];

describe.each(langs)("home /%s/", (lang) => {
  it("sets <html lang>", () => {
    expect(page(lang)).toMatch(new RegExp(`<html[^>]*\\blang="${lang}"`));
  });

  // L64: the user asked to remove everything related to their GitHub profile.
  it("links the real email, no placeholder and no GitHub profile", () => {
    const html = page(lang);
    expect(html).toContain("mailto:contacto@lautaroguebel.tech");
    expect(html).not.toMatch(/github\.com\/Gagaismo/i);
    expect(html).not.toMatch(/>\s*GitHub\s*</);
    expect(html).not.toContain("#email-pendiente");
  });

  it("shows the automation case before the padel case", () => {
    const html = page(lang);
    const automation = html.indexOf('id="automation"');
    const padel = html.indexOf('id="padel"');
    expect(automation).toBeGreaterThan(-1);
    expect(padel).toBeGreaterThan(automation);
  });

  // L40 supersedes the two technology groups of L17: an owner reads outcomes, not tool names.
  it("names no technology, framework, database or tool", () => {
    const html = page(lang);
    const attrs = [...html.matchAll(/\b(?:alt|aria-label|title|content)="([^"]*)"/g)].map((m) => m[1]);
    const text = [
      html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " "),
      ...attrs,
    ]
      .join(" ")
      .replace(/github\.com\/Gagaismo/gi, " ");
    const found = technologies.filter((name) => new RegExp(`(?<![\\w.])${name.replace(/[.+]/g, "\\$&")}(?![\\w])`, "i").test(text));
    expect(found).toEqual([]);
    expect(html).not.toMatch(/\bdata-(tech-group|stack)\b/);
  });

  it("never mentions rflap or orca-stack", () => {
    expect(page(lang).toLowerCase()).not.toMatch(/rflap|r flap|orca-stack/);
  });

  const html = page(lang);
  const es = lang === "es";
  const academy = html.match(/<div class="panel" id="academy">[\s\S]*?(?=<div class="chapter pair" id="club">)/)?.[0] ?? "";
  const club = html.match(/<div class="chapter pair" id="club">[\s\S]*?(?=<div class="panel process")/)?.[0] ?? "";
  const labels = es ? ["Bienvenida", "Acceso", "Contrato"] : ["Welcome", "Access", "Contract"];

  it("threads five consecutive method stations with one decorative line", () => {
    const track = html.match(/<div class="track">[\s\S]*?(?=<div class="field")/)?.[0] ?? "";
    expect(track.match(/<span class="thread" aria-hidden="true">/g)).toHaveLength(1);
    expect([...track.matchAll(/<span class="number">(\d+)<\/span>/g)].map(m => m[1])).toEqual(["01", "02", "03", "04", "05"]);
  });

  it("pairs a decorative signal with three named, selectable phone annotations", () => {
    expect(academy.match(/<span class="signal" aria-hidden="true">/g)).toHaveLength(1);
    const points = [...academy.matchAll(/<button [^>]*aria-label="([^"]+)" data-point="(\d)" aria-pressed="(true|false)">(\d)<\/button>/g)];
    expect(points.map(m => m.slice(1))).toEqual(labels.map((label, i) =>
      [`${i + 1}. ${label}`, String(i), String(i === 0), String(i + 1)]));
  });

  it("routes the two folders to their own panel and localized case page", () => {
    const files = [...html.matchAll(/<div class="file (\w+)">[\s\S]*?<\/details><a href="#(\w+)"/g)];
    expect(files.map(m => [m[1], m[2]])).toEqual([["academy", "academy"], ["club", "club"]]);
    expect(files.map(m => m[0].match(/<a href="([^"]+)"/)?.[1])).toEqual([caseHref("automation", lang), caseHref("club-padel", lang)]);
    expect(academy).toContain("01 / ");
    expect(club).toContain("02 / ");
    expect(html).not.toMatch(/\bdata-case-marker=/);
  });

  it.each([0, 1, 2])("connects note %i to its localized explanation and initial visibility", (i) => {
    expect(academy).toContain(`data-note="${i}" aria-controls="note${i}" aria-expanded="${i === 0}"><span>0${i + 1}</span>${labels[i]}</button><p id="note${i}"${i ? " hidden" : ""}>`);
    const note = academy.match(new RegExp(`<p id="note${i}"[^>]*>([^<]+)</p>`))?.[1];
    const outcomes = es ? [/vuelve a intentar y avisa al equipo/, /reintentos.*equipo recibe un aviso/, /días 2 y 5.*día 7.*interviene/]
      : [/retries and alerts staff/, /retries.*staff get an alert/, /days 2 and 5.*day 7.*staff member steps in/];
    expect(note).toMatch(outcomes[i]!);
  });

  it("draws the academy in sage without court blue, ball yellow or blueprint grids", () => {
    expect(academy).toContain('class="phone"');
    expect(academy + shippedCss(html)).not.toMatch(/#(ffe927|1e4bd7|1a40b8|163aa6|5577e0|e4eafb)\b|\bblueprint\b/i);
    expect(shippedCss(html)).toMatch(/\.panel\{[^}]*background:var\(--sage\)/);
  });

  it("repeats the first full explanation in a polite live caption below the phone", () => {
    const note = academy.match(/<p id="note0">([^<]+)<\/p>/)?.[1] ?? "";
    expect(note.length).toBeGreaterThan(80);
    expect(academy).toContain(`</button></div><div class="caption-mobile" aria-live="polite">${note}</div>`);
    expect(academy).not.toMatch(/skool|webhook|https?:|n8n|@|token/i);
  });

  it("keeps the three phone targets clear of each other and inside the screen vertically", () => {
    const css = shippedCss(html);
    expect(css).toMatch(/\.phone\{width:min\(100%,15rem\)/);
    expect(css).toMatch(/\.phone \.pin\{[^}]*width:44px;height:44px[^}]*translateY\(-50%\)/);
    const height = (15 * 16 - 2 * 7) * 1925 / 883;
    const centers = [...academy.matchAll(/class="pin" style="top:([\d.]+)%"/g)].map(m => Number(m[1]) * height / 100);
    expect(centers).toHaveLength(3);
    for (const [i, y] of centers.entries()) {
      expect(y).toBeGreaterThanOrEqual(i ? centers[i - 1]! + 44 : 22);
      expect(y + 22).toBeLessThanOrEqual(height);
    }
  });

  it("describes the enrollment screen and its milestones without relying on the picture", () => {
    const alt = academy.match(/class="phone">[\s\S]*?<img src="\/valle\/academy.webp" width="883" height="1925" alt="([^"]+)"/)?.[1];
    expect(alt).toMatch(es ? /venta registrada, bienvenida, acceso, contrato y aviso/ : /sale recorded, welcome email, access, contract and message/);
  });

  it("keeps the hero phone-free and routes the conversation action to the real address", () => {
    const hero = html.match(/<div class="scene"[^]*?<\/article>/)?.[0] ?? "";
    expect(hero).not.toMatch(/data-phone|data-feed|class="phone"|academy\.webp/);
    expect(hero).toContain('<div class="actions"><a class="cta" href="#cases">');
    expect(hero).toContain(es ? 'href="#contact">Hablemos de tu negocio' : 'href="#contact">Let’s talk about your business');
    expect(html).toMatch(/id="contact"[^]*?id="draft" href="mailto:contacto@lautaroguebel.tech"/);
  });

  it("shows just one phone, in the academy panel", () => {
    expect(html.match(/class="phone"/g)).toHaveLength(1);
    expect(academy.match(/class="phone"/g)).toHaveLength(1);
    expect(html.match(/<img src="\/valle\/academy\.webp"/g)).toHaveLength(1);
  });

  it("shows the court photo over the illustrated plan without a sample UI", () => {
    expect(club).not.toMatch(/data-ui|class="phone"|datos de ejemplo|sample data/i);
    expect(club).toMatch(/<img class="under" src="\/valle\/plan\.webp" alt="[^"]*p[áa]del[^"]*"><img class="front" src="\/valle\/club\.webp" alt="[^"]*p[áa]del[^"]*"/i);
  });

  it("draws the real sale-to-onboarding workflow with generic labels only", () => {
    const svg = page(caseHref("automation", lang)).match(/<svg\b[^>]*\bdata-workflow(?=[\s>])[^>]*>[\s\S]*?<\/svg>/g) ?? [];
    expect(svg).toHaveLength(2);
    const labels =
      lang === "es"
        ? ["Formulario de venta", "Mail de bienvenida", "Contrato", "Reintento", "Aviso al operador"]
        : ["Sale form", "Welcome email", "Contract", "Retry", "Operator alert"];
    for (const graph of svg) {
      expect(graph).toMatch(/\brole="img"/);
      expect(graph.match(/\baria-label="([^"]*)"/)?.[1]?.length ?? 0).toBeGreaterThan(60);
      // Labels may wrap over several <tspan> lines: compare the visible text with the tags removed.
      const text = graph.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      for (const label of labels) expect(text).toContain(label);
      expect(graph.toLowerCase()).not.toMatch(/skool|webhook|https?:|n8n|@|token/);
    }
  });

  it("gives every <img> an alt attribute", () => {
    const imgs = page(lang).match(/<img\b[^>]*>/g) ?? [];
    expect(imgs.length).toBeGreaterThan(0);
    // A decorative picture's empty alt is written as a bare `alt`.
    expect(imgs.filter((tag) => !/\salt(="[^"]*")?(?=[\s>])/.test(tag))).toEqual([]);
  });
});

// T4: the case pages tell the engineering story in the same plain words, so the same names stay out.
describe.each(["es/casos/automatizacion", "es/casos/club-de-padel", "en/cases/automation", "en/cases/padel-club"])(
  "case page /%s/",
  (path) => {
    it("names no technology, framework, database or tool", () => {
      const html = page(path);
      const attrs = [...html.matchAll(/\b(?:alt|aria-label|title|content)="([^"]*)"/g)].map((m) => m[1]);
      const text = [html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " "), ...attrs].join(" ");
      const found = technologies.filter((name) => new RegExp(`(?<![\\w.])${name.replace(/[.+]/g, "\\$&")}(?![\\w])`, "i").test(text));
      expect(found).toEqual([]);
    });
  },
);

describe("shipped CSS", () => {
  it("honours reduced motion in both the controls and the lake reveal", () => {
    for (const lang of langs) {
      const css = shippedCss(page(lang));
      expect(css).toMatch(/@media\s*\(prefers-reduced-motion:reduce\)\{#motion-toggle\{display:none/);
      expect(css).toMatch(/@media\s*\(prefers-reduced-motion:reduce\)\{\.water img\{opacity:1!important;mask-image:none!important/);
      expect(shippedScripts(page(lang))).toMatch(/matchMedia\(["'`]\(prefers-reduced-motion:\s*reduce\)/);
    }
  });

  it.each(["ink-line", "ping"])("only animates %s when motion is allowed", (name) => {
    for (const lang of langs) {
      const css = shippedCss(page(lang));
      const stack: string[] = [];
      let found = false;
      for (const [, prelude, brace] of css.matchAll(/([^{}]*)([{}])/g)) {
        if (brace === "{") stack.push(prelude);
        else {
          if (new RegExp(`animation:[^;]*\\b${name}\\b`).test(prelude)) {
            found = true;
            expect(stack.join(" ")).toMatch(/@media\s*\(prefers-reduced-motion:no-preference\)/);
          }
          stack.pop();
        }
      }
      expect(found).toBe(true);
    }
  });
});

describe("shipped scripts", () => {
  it.each(langs)("only look up element ids that exist on /%s/", (lang) => {
    const html = page(lang);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    const js = shippedScripts(html);
    const lookedUp = [
      ...[...js.matchAll(/getElementById\(["'`]([^"'`]+)["'`]\)/g)].map(m => m[1]),
      ...[...js.matchAll(/\(["'`]#([\w-]+)["'`]\)/g)].map(m => m[1]),
    ];
    expect(lookedUp).toEqual(expect.arrayContaining(["hour", "motion-toggle", "plan", "systems", "unfold", "draft", "lake"]));
    for (const id of lookedUp) expect(ids.filter(value => value === id), id).toHaveLength(1);
  });
});
