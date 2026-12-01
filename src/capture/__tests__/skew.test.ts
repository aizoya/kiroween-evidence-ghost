// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { estimateSkewDegrees } from '../preprocess.js';

/** A page of horizontal text-like bars, drawn tilted `degrees` clockwise about the centre (y goes down). */
function barsAt(degrees: number, w = 400, h = 300): Uint8Array {
  const img = new Uint8Array(w * h).fill(255);
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = w / 2;
  const cy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Undo the tilt to find where this pixel sits on the straight page.
      const dx = x - cx;
      const dy = y - cy;
      const ux = dx * cos + dy * sin;
      const uy = -dx * sin + dy * cos;
      const row = Math.floor(uy + cy);
      // 4 px bars every 14 px, not touching the left and right margins.
      if (row % 14 < 4 && Math.abs(ux) < w * 0.38) img[y * w + x] = 20;
    }
  }
  return img;
}

describe('estimateSkewDegrees', () => {
  it('finds no tilt in a straight page', () => {
    expect(estimateSkewDegrees(barsAt(0), 400, 300)).toBe(0);
  });

  for (const deg of [-6, -3, -1.5, 2, 5, 7.5]) {
    it(`finds a tilt of ${deg} degrees (clockwise is positive) to within half a degree`, () => {
      const found = estimateSkewDegrees(barsAt(deg), 400, 300);
      expect(Math.abs(found - deg)).toBeLessThanOrEqual(0.5);
    });
  }

  it('returns 0 for a blank page and for an almost blank one', () => {
    expect(estimateSkewDegrees(new Uint8Array(200 * 100).fill(255), 200, 100)).toBe(0);
    const speck = new Uint8Array(200 * 100).fill(255);
    speck[5000] = 0;
    expect(estimateSkewDegrees(speck, 200, 100)).toBe(0);
  });

  it('looks only within the range it was given', () => {
    const found = estimateSkewDegrees(barsAt(7), 400, 300, { maxDegrees: 3 });
    expect(Math.abs(found)).toBeLessThanOrEqual(3);
  });
});
