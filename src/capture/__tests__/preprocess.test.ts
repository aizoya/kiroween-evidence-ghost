// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { adaptiveThreshold, preprocessRgbaInPlace, toGrayscale } from '../preprocess.js';

/** A width x height gray image from a function. */
const make = (w: number, h: number, f: (x: number, y: number) => number) => {
  const a = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = Math.max(0, Math.min(255, Math.round(f(x, y))));
  return a;
};
const INK = 0;
const PAPER = 255;

describe('toGrayscale', () => {
  it('uses the BT.601 weights and reads RGBA in order', () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);
    expect(Array.from(toGrayscale(rgba, 4, 1))).toEqual([76, 150, 29, 255]);
  });
});

describe('adaptiveThreshold on synthetic arrays', () => {
  it('a flat image, dark or light, comes out as all paper', () => {
    for (const v of [0, 40, 128, 230, 255]) {
      const out = adaptiveThreshold(make(60, 40, () => v), 60, 40);
      expect(out.every(p => p === PAPER), String(v)).toBe(true);
    }
  });

  it('a smooth shadow gradient with no text comes out as paper (a global cut would turn half of it to ink)', () => {
    const w = 120;
    const h = 40;
    const gradient = make(w, h, x => 40 + (x / (w - 1)) * 200); // 40 .. 240
    const out = adaptiveThreshold(gradient, w, h);
    const ink = out.filter(p => p === INK).length;
    expect(ink / out.length).toBeLessThan(0.02);
    // The global midpoint cut, for comparison, loses about half the page.
    const globalInk = gradient.filter(p => p < 128).length / gradient.length;
    expect(globalInk).toBeGreaterThan(0.4);
  });

  it('dark text in a bright area and the same text in a dark area are both ink, on a shadow gradient', () => {
    const w = 160;
    const h = 40;
    // A gradient from 60 to 240 with a stroke 45% darker than the paper around it, in the shadow and in the light.
    const strokeAt = (x: number) => x >= 20 && x < 24 || x >= 130 && x < 134;
    const img = make(w, h, (x, y) => {
      const paper = 60 + (x / (w - 1)) * 180;
      return strokeAt(x) && y > 8 && y < 32 ? paper * 0.55 : paper;
    });
    const out = adaptiveThreshold(img, w, h);
    const at = (x: number, y: number) => out[y * w + x];
    expect(at(21, 20)).toBe(INK); // in the shadow
    expect(at(131, 20)).toBe(INK); // in the light
    expect(at(60, 20)).toBe(PAPER); // plain paper between
    expect(at(21, 2)).toBe(PAPER); // above the stroke
  });

  it('faint text (a small step below the paper) is still found; a step under the darkness setting is not', () => {
    const w = 80;
    const h = 30;
    const img = make(w, h, (x, y) => (x >= 38 && x < 42 && y > 5 && y < 25 ? 176 : 230)); // like #b0b0b0 on #e6e6e6
    expect(adaptiveThreshold(img, w, h)[15 * w + 40]).toBe(INK);
    const veryFaint = make(w, h, (x, y) => (x >= 38 && x < 42 && y > 5 && y < 25 ? 222 : 230));
    expect(adaptiveThreshold(veryFaint, w, h)[15 * w + 40]).toBe(PAPER);
  });

  it('output has only 0 and 255, the same size as the input, and does not change the input', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 8, max: 40 }),
        fc.integer({ min: 8, max: 30 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (w, h, seed) => {
          let s = seed;
          const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
          const img = make(w, h, () => rand() * 255);
          const copy = img.slice();
          const out = adaptiveThreshold(img, w, h);
          expect(out.length).toBe(w * h);
          expect(out.every(p => p === 0 || p === 255)).toBe(true);
          expect(Array.from(img)).toEqual(Array.from(copy));
        },
      ),
      { numRuns: 100 },
    );
  });

  it('scaling the whole image by a constant does not change the result (the cut is relative)', () => {
    const w = 60;
    const h = 30;
    const f = (x: number, y: number) => (x % 9 < 2 && y > 4 && y < 26 ? 60 : 120);
    const base = make(w, h, f);
    const doubled = make(w, h, (x, y) => f(x, y) * 2);
    expect(Array.from(adaptiveThreshold(base, w, h))).toEqual(Array.from(adaptiveThreshold(doubled, w, h)));
  });
});

describe('preprocessRgbaInPlace', () => {
  it('writes black and white RGBA with full alpha, in place', () => {
    const w = 40;
    const h = 20;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const x = i % w;
      const v = x === 20 ? 40 : 200; // one dark column on light paper
      rgba.set([v, v, v, 7], i * 4);
    }
    const same = preprocessRgbaInPlace(rgba, w, h);
    expect(same).toBe(rgba);
    const px = (x: number, y: number) => Array.from(rgba.slice((y * w + x) * 4, (y * w + x) * 4 + 4));
    expect(px(20, 10)).toEqual([0, 0, 0, 255]);
    expect(px(5, 10)).toEqual([255, 255, 255, 255]);
  });
});
