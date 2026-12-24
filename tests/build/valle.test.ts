import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { caseHref } from '../../src/i18n/cases';

const built = (path: string) => readFileSync(new URL(`../../dist/${path}`, import.meta.url));
const digest = (path: string) => createHash('sha256').update(built(path)).digest('hex');

const svgDigest = (svg: string) => createHash('sha256').update(svg.replace(/\r\n/g, '\n')).digest('hex');
const hornero = '2baec3d1220e63173a3d9719885d11454d8e80522b83d433592cd47a1a6ecaa4';

it('recognizes the same hornero in a Windows checkout', () => {
  const windowsSvg = built('favicon.svg').toString().replace(/\r?\n/g, '\r\n');
  expect(svgDigest(windowsSvg)).toBe(hornero);
});

it('ships the approved hornero and eight distinct original illustrations', () => {
  expect(svgDigest(built('favicon.svg').toString())).toBe(hornero);
  expect(['dusk', 'day', 'night', 'academy', 'club', 'field', 'plan', 'lake'].map(name => digest(`valle/${name}.webp`))).toEqual([
    '40a8a160562adf7ff5e2cef557311929494e41ae2aecca9281174b5cae87c5cf',
    'ce5f90042b415c883a5cddeb874dbbe2483af8732a2b153af7e8da95b40733d7',
    '09a097b93250a2b3fc2d4af1cd5450936a5992be731254aa20b96e7fc6034579',
    '72ba8fc41c13b3700c365cc60fbd7c1bfd2aaca9bebacf9a4f9f8490400bf6e5',
    'a917737e370af98714f052d2555d183f67fde6309ed031b4363f5b85f642f1d5',
    'c33fdd72b2823050344e676c599e0c9ec81aee10d30d05e9e5b5de2c77dc46dd',
    'e59284e2d611489ba76b3966afefb10f810354a1105fd77fbee38f7dc43e1938',
    '81da661690ac14512fa2350e49bc71c03d23183b26075204135cac30e6e2a755',
  ]);
});

for (const lang of ['es', 'en'] as const) describe(`Valle 06 /${lang}/`, () => {
  const html = built(`${lang}/index.html`).toString();
  const en = lang === 'en';
  const other = en ? 'es' : 'en';
  const title = en ? 'Software architecture, design and integrations' : 'Arquitectura de software, diseño e integraciones';
  it('renders localized copy, controls and sharing metadata before scripts', () => {
    expect(html.includes(`<title>Lautaro Guebel · ${title}</title>`)).toBe(true);
    for (const value of en ? ['Systems Engineer', 'Two design decisions', 'Show floor plan', 'Workplace', 'Back to top ↑'] : ['Ingeniero en Sistemas', 'Dos decisiones de diseño', 'Descubrir el plano', 'Dónde trabajás', 'Volver arriba ↑']) {
      expect(html.includes(value), value).toBe(true);
    }
    expect(html.includes(en ? 'Ingeniero en Sistemas' : 'Systems Engineer')).toBe(false);
    expect(html.includes(`property="og:title" content="Lautaro Guebel · ${title}"`)).toBe(true);
    expect(html.includes(`rel="canonical" href="https://lautaroguebel.tech/${lang}/"`)).toBe(true);
    expect(html.includes(`hreflang="${other}" href="https://lautaroguebel.tech/${other}/"`)).toBe(true);
  });
  it('sends the service backlink to the intro, not the process accordion', () => {
    const intro = html.match(/<p id="offer">([^<]+)<\/p>/)?.[1];
    expect(intro).toMatch(en ? /^I design systems for businesses/ : /^Diseño sistemas para empresas/);
    expect(html.includes('class="panel process" id="method"')).toBe(true);
  });
  it('offers real locale links and round trips through both case studies', () => {
    const switcher = html.match(/class="languages"[^]*?<\/div>/)?.[0] ?? '';
    expect(switcher).toContain(`href="/${other}/"`);
    expect(switcher).toContain('aria-current="page"');
    for (const key of ['automation', 'club-padel'] as const) {
      const path = caseHref(key, lang);
      expect(html.includes(`href="${path}"`)).toBe(true);
      for (const [, id] of built(`${path.slice(1)}index.html`).toString().matchAll(new RegExp(`href="/${lang}/#([^" ]+)"`, 'g'))) {
        expect(html.includes(`id="${id}"`), id).toBe(true);
      }
    }
  });
  const css = html + [...html.matchAll(/href="\/([^" ]+\.css)"/g)].map(m => built(m[1]).toString()).join('');
  it('retains the standard folder blur after CSS minification', () => {
    const covers = [...css.matchAll(/\.cover\s*\{([^}]*)\}/g)].map(match => match[1]);
    expect(covers.some(rule => /(?:^|;)\s*backdrop-filter:\s*var\(--glass-blur\)/.test(rule))).toBe(true);
    expect(css.includes('--glass-blur:blur(18px) saturate(1.3)')).toBe(true);
  });
  it('composes a single valley, folders, annotated phone, plan, process and lake in reading order', () => {
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html.match(/class="(valley|hornero|file academy|file club|phone|track|sentence|water)"/g)?.map(s => s.slice(7,-1))).toEqual(['valley','hornero','file academy','file club','phone','track','sentence','water']);
    expect(/data-header|data:image\/webp|<audio|<iframe/.test(html)).toBe(false);
    for (const value of ['dusk.webp', 'night.webp', 'day.webp', 'field.webp', 'prefers-reduced-motion', 'prefers-reduced-transparency', 'image-rendering:pixelated', '720px']) expect(css.includes(value), value).toBe(true);
  });
  it('provides the 19:00 landscape, motion switch, linked notes, fold and local email draft', () => {
    expect(html.match(/<input[^>]*id="hour"[^>]*>/)?.[0]).toMatch(/min="0" max="23" value="19"/);
    for (const id of ['motion-toggle', 'plan', 'systems', 'unfold', 'draft']) expect(html.includes(`id="${id}"`)).toBe(true);
    expect(html.match(/data-point=/g)).toHaveLength(3);
    expect(html.match(/data-note=/g)).toHaveLength(3);
    expect(html.match(/<select /g)).toHaveLength(3);
    expect(html.includes('mailto:contacto@lautaroguebel.tech')).toBe(true);
  });
});
