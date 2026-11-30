// @vitest-environment node
/**
 * The midnight theme and the ghost motif, read from the stylesheets. The general contrast guard
 * (contrast.test.ts) already checks every `color` in every stylesheet; this file adds the palette
 * pairs, the non-text outlines, and the motion rules for the new look.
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
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const f = (c: number) => ((c / 255) <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const css = (file: string) => readFileSync(resolve(SRC, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const PAGE = '#0d1226';
const PANEL = '#151c38';
const RAISED = '#1c2547';

describe('midnight palette: text pairs reach AA (4.5:1)', () => {
  const pairs: Array<[string, string, string]> = [
    ['text on page', '#eceef8', PAGE],
    ['text on panel', '#eceef8', PANEL],
    ['text on raised', '#eceef8', RAISED],
    ['muted text on page', '#b9c0dc', PAGE],
    ['muted text on panel', '#b9c0dc', PANEL],
    ['muted text on raised', '#b9c0dc', RAISED],
    ['primary button text', '#0d1226', '#7f9bff'],
    ['ghost label on ghost card', '#c9d3ff', '#121936'],
    ['stale label on stale card', '#ffcf9a', '#221b1f'],
    ['conflict label on conflict card', '#ffb3b3', '#2a1420'],
    ['lantern on its pill', '#ffd479', '#2b2410'],
    ['danger text', '#ffb3b3', '#2a1420'],
    ['error notice', '#ffb3b3', '#3a1620'],
    ['ok notice', '#a8e6c1', '#12301f'],
    ['guidance notice', '#ffe9b3', '#2b2410'],
    ['tag', '#2b2410', '#ffd479'],
    ['link in the file bar', '#9fb4ff', PANEL],
  ];
  for (const [name, fg, bg] of pairs) {
    it(`${name}: ${fg} on ${bg}`, () => {
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('ghost outlines are visible without the glow (non-text contrast 3:1)', () => {
  for (const [name, colour, card] of [
    ['missing', '#9fb0ff', '#121936'],
    ['past its window', '#ffb870', '#221b1f'],
    ['conflict', '#ff8a8a', '#2a1420'],
    ['found', '#6fcf97', PANEL],
    ['optional', '#8a93bd', PANEL],
  ] as const) {
    it(`${name}: outline ${colour} on ${card} and on the page`, () => {
      expect(ratio(colour, card)).toBeGreaterThanOrEqual(3);
      expect(ratio(colour, PAGE)).toBeGreaterThanOrEqual(3);
    });
  }
});

describe('ghost cards are dashed and glow, found cards are solid', () => {
  const ghost = css('ui/components/GhostView.module.css');
  const rule = (name: string) => new RegExp(`\\.${name}\\s*\\{([^}]*)\\}`).exec(ghost)![1];
  for (const name of ['card--ghost', 'card--stale', 'card--contradiction']) {
    it(`.${name}`, () => {
      expect(rule(name)).toMatch(/border-style:\s*dashed/);
      expect(rule(name)).toMatch(/box-shadow:\s*0 0 \d+px/);
    });
  }
  it('.card--matched has no dashed style and no glow, so a found item looks solid', () => {
    expect(rule('card--matched')).not.toMatch(/dashed|box-shadow/);
  });
  it('the card fades between the two (border, glow, background) in 0.3 s', () => {
    expect(rule('card')).toMatch(/transition:[^;]*border-color 0\.3s[^;]*box-shadow 0\.3s/);
  });
  it('the lantern is a steady mark: no animation of any kind on it', () => {
    expect(rule('lantern')).not.toMatch(/animation|transition/);
  });
});

describe('motion: short, no loops, off under reduced motion', () => {
  const all = cssFiles(SRC).map(f => ({ file: relative(SRC, f), text: css(relative(SRC, f)) }));

  it('there is no @keyframes and no infinite animation anywhere', () => {
    for (const { file, text } of all) {
      expect(text, file).not.toMatch(/@keyframes/);
      expect(text, file).not.toMatch(/infinite/);
    }
  });

  it('every transition lasts 0.3 s or less', () => {
    for (const { file, text } of all) {
      for (const m of text.matchAll(/transition(?:-duration)?:\s*([^;}]+)/g)) {
        for (const d of m[1].matchAll(/(\d*\.?\d+)(ms|s)\b/g)) {
          const seconds = d[2] === 'ms' ? Number(d[1]) / 1000 : Number(d[1]);
          expect(seconds, `${file}: ${m[0]}`).toBeLessThanOrEqual(0.3);
        }
      }
    }
  });

  it('every stylesheet that sets a transition turns it off under prefers-reduced-motion, and the global rule exists', () => {
    for (const { file, text } of all) {
      if (!/transition:\s*[^n]/.test(text)) continue;
      expect(text, file).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    }
    const a11y = css('ui/a11y.css');
    expect(a11y).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition-duration:\s*0\.001ms\s*!important/);
  });
});

describe('the light parts stay light', () => {
  it('the report and the appeal sheet are white paper with black text', () => {
    for (const file of ['ui/components/Report.module.css', 'ui/components/Appeal.module.css']) {
      expect(css(file), file).toMatch(/background:\s*#ffffff/);
      expect(css(file), file).toMatch(/color:\s*#000000/);
    }
  });
  it('print.css still forces white and black and hides the screen controls', () => {
    const print = css('ui/print.css');
    expect(print).toMatch(/background:\s*#ffffff\s*!important/);
    expect(print).toMatch(/color:\s*#000000\s*!important/);
    expect(print).toMatch(/\[data-screen-only\]\s*\{\s*display:\s*none\s*!important/);
  });
  it('the page theme is loaded, and the page says it is dark', () => {
    expect(readFileSync(resolve(SRC, 'main.tsx'), 'utf8')).toMatch(/\.\/ui\/theme\.css/);
    expect(css('ui/a11y.css')).toMatch(/color-scheme:\s*dark/);
  });
});
