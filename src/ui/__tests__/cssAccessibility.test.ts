// @vitest-environment node
/** Focus rings, outline removal and reduced motion, read from the stylesheets. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { resolve, relative, join } from 'path';

const SRC = resolve(__dirname, '../..');
function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (name === '__tests__' || name === 'node_modules') return [];
    return statSync(path).isDirectory() ? cssFiles(path) : path.endsWith('.css') ? [path] : [];
  });
}
function lum(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const f = (c: number) => ((c / 255) <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a: string, b: string) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const expand = (c: string) => (c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c.toLowerCase());
const norm = (c: string) => (c === '#fff' ? '#ffffff' : expand(c));

interface Rule { file: string; selector: string; body: string }
function rules(): Rule[] {
  const out: Rule[] = [];
  for (const file of cssFiles(SRC)) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      out.push({ file: relative(SRC, file), selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] });
    }
  }
  return out;
}
const all = rules();

// Focus rings sit on the page background (white or the light greys) unless the rule is in the dark header.
const DARK_HEADER_SELECTORS = ['.langButton:focus-visible', '.headerControls select:focus-visible', '.homeLink:focus-visible'];

describe('visible focus ring', () => {
  const rings = all.filter(r => /:focus-visible/.test(r.selector) && /outline:\s*\d+px solid (#[0-9a-f]{3,6})/i.test(r.body));
  it('finds the focus rings it is meant to check', () => {
    expect(rings.length).toBeGreaterThanOrEqual(5);
  });
  for (const r of rings) {
    it(`${r.file} ${r.selector}: the ring has at least 3:1 contrast with its background (WCAG 1.4.11)`, () => {
      const colour = norm(/outline:\s*\d+px solid (#[0-9a-f]{3,6})/i.exec(r.body)![1]);
      const dark = DARK_HEADER_SELECTORS.some(s => r.selector.includes(s));
      const backgrounds = dark ? ['#1a1a2e'] : ['#ffffff', '#f5f5f5', '#fafafa'];
      for (const bg of backgrounds) expect(ratio(colour, bg), `${colour} on ${bg}`).toBeGreaterThanOrEqual(3);
    });
    it(`${r.file} ${r.selector}: the ring is at least 2px thick`, () => {
      expect(Number(/outline:\s*(\d+)px/.exec(r.body)![1])).toBeGreaterThanOrEqual(2);
    });
  }
});

describe('outlines are never removed without a replacement', () => {
  // Elements that only receive focus from code (to move the reader to a new view); they are not tab stops.
  const PROGRAMMATIC = ['.layout:focus', '.view:focus', '.heading:focus'];
  const removing = all.filter(r => /outline:\s*(none|0)\b/.test(r.body));
  for (const r of removing) {
    it(`${r.file} ${r.selector}`, () => {
      const programmatic = PROGRAMMATIC.some(p => r.selector === p);
      if (programmatic) return;
      // Otherwise the same base selector must have a :focus-visible rule with an outline or box-shadow.
      const base = r.selector.split(',')[0].trim();
      const replaced = all.some(
        o => o.file === r.file && o.selector.includes(`${base}:focus-visible`) && /outline:\s*\d+px solid|box-shadow:/.test(o.body),
      );
      expect(replaced, `${r.selector} removes the outline and has no :focus-visible replacement`).toBe(true);
    });
  }
});

describe('reduced motion and colour scheme', () => {
  const a11y = readFileSync(resolve(SRC, 'ui/a11y.css'), 'utf8');
  it('turns animation and transitions off when the device asks for reduced motion', () => {
    expect(a11y).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(a11y).toMatch(/transition-duration:\s*0\.001ms\s*!important/);
    expect(a11y).toMatch(/animation-duration:\s*0\.001ms\s*!important/);
  });
  it('is loaded by the app', () => {
    expect(readFileSync(resolve(SRC, 'main.tsx'), 'utf8')).toMatch(/\.\/ui\/a11y\.css/);
  });
});
