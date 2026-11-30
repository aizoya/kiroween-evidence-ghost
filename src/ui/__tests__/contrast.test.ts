// @vitest-environment node
/**
 * Colour contrast of the stylesheets, by the WCAG formula. The printable report and the appeal
 * sheet need 7:1 (AAA) on white because printers and photocopiers are unkind to grey text.
 * Everything else needs 4.5:1 (AA).
 */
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

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000' };

function parseColor(value: string): [number, number, number] | null {
  let v = value.trim().toLowerCase().replace(/\s*!important$/, '');
  if (NAMED[v]) v = NAMED[v];
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v);
  if (!m) return null;
  const hex = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
  return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

interface TextColour {
  file: string;
  selector: string;
  colour: string;
  against: string;
  ratio: number;
}

/**
 * Every `color:` in a stylesheet, checked against the background set in the same rule, or,
 * when the rule sets none, against white and the light greys the app puts text on.
 */
function textColours(file: string): TextColour[] {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const out: TextColour[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().replace(/\s+/g, ' ');
    const decls = Object.fromEntries(
      m[2].split(';').map(d => d.split(/:(.*)/s).map(s => s?.trim())).filter(([k, v]) => k && v),
    ) as Record<string, string>;
    const fg = decls.color ? parseColor(decls.color) : null;
    if (!fg) continue;
    const own =
      decls['background-color'] ??
      (decls.background && parseColor(decls.background) ? decls.background : undefined) ??
      BACKGROUND_FROM_PARENT[`${relative(SRC, file)}|${selector}`];
    const ownBg = own ? parseColor(own) : null;
    const backgrounds: Array<[string, [number, number, number]]> = ownBg
      ? [[own!, ownBg]]
      : [['#ffffff', [255, 255, 255]], ['#f5f5f5', [245, 245, 245]], ['#fafafa', [250, 250, 250]]];
    for (const [name, bg] of backgrounds) {
      out.push({
        file: relative(SRC, file),
        selector,
        colour: decls.color,
        against: name,
        ratio: contrast(fg, bg),
      });
    }
  }
  return out;
}

/**
 * Text whose background is set on a parent rule, which this checker cannot see. Each entry is
 * checked against the background named here. The header sets #1a1a2e in App.module.css (.header).
 */
const BACKGROUND_FROM_PARENT: Record<string, string> = {
  'ui/App.module.css|.langButton': '#1a1a2e',
};

const PRINTABLE = ['ui/components/Report.module.css', 'ui/components/Appeal.module.css', 'ui/print.css'];
const all = cssFiles(SRC);

describe('the contrast function', () => {
  it('matches known WCAG values', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 1);
    expect(contrast([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 5);
    expect(contrast(parseColor('#767676')!, [255, 255, 255])).toBeCloseTo(4.54, 1); // the lightest grey that passes AA on white
    expect(contrast(parseColor('#777')!, [255, 255, 255])).toBeLessThan(4.5);
    expect(parseColor('#212121')).toEqual([33, 33, 33]);
  });
});

describe('printable report and appeal sheet: 7:1 on white (WCAG AAA)', () => {
  const files = all.filter(f => PRINTABLE.includes(relative(SRC, f)));

  it('finds the stylesheets it is meant to check', () => {
    expect(files.map(f => relative(SRC, f)).sort()).toEqual([...PRINTABLE].sort());
  });

  for (const file of files) {
    it(`${relative(SRC, file)}: every text colour`, () => {
      const colours = textColours(file);
      expect(colours.length).toBeGreaterThan(0);
      const failing = colours.filter(c => c.ratio < 7).map(c => `${c.selector} ${c.colour} on ${c.against} = ${c.ratio.toFixed(2)}`);
      expect(failing).toEqual([]);
    });
  }

  it('print.css forces black on white', () => {
    const css = readFileSync(resolve(SRC, 'ui/print.css'), 'utf8');
    expect(css).toMatch(/background:\s*#ffffff/);
    expect(css).toMatch(/color:\s*#000000/);
    expect(css).toMatch(/\[data-screen-only\]\s*\{\s*display:\s*none\s*!important/);
  });

  it('the report CSS uses no colour that needs a colour printer', () => {
    const css = readFileSync(resolve(SRC, 'ui/components/Report.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const colours = new Set([...css.matchAll(/#[0-9a-fA-F]{3,6}\b/g)].map(m => m[0].toLowerCase()));
    for (const c of colours) {
      const [r, g, b] = parseColor(c)!;
      expect(Math.max(r, g, b) - Math.min(r, g, b), `${c} is not grey`).toBe(0);
    }
  });
});

describe('every stylesheet in the app: 4.5:1 for text (WCAG AA)', () => {
  for (const file of all) {
    it(relative(SRC, file), () => {
      const failing = textColours(file)
        .filter(c => c.ratio < 4.5)
        .map(c => `${c.selector} ${c.colour} on ${c.against} = ${c.ratio.toFixed(2)}`);
      expect(failing).toEqual([]);
    });
  }
});
