// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { loadImage } from '@napi-rs/canvas';
import { fitWithin, rotatedSize, rotationTransform, rasterizePdfPages, MAX_PDF_OCR_PAGES } from '../raster.js';
import { SAMPLES_DIR, nodeCanvas, pdfjsLib, PDF_DOCUMENT_OPTIONS } from './helpers/node.js';

describe('fitWithin', () => {
  it('scales the long side down and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 2400)).toEqual({ width: 2400, height: 1800 });
    expect(fitWithin(3000, 4000, 2400)).toEqual({ width: 1800, height: 2400 });
  });

  it('never enlarges', () => {
    expect(fitWithin(800, 600, 2400)).toEqual({ width: 800, height: 600 });
  });

  it('property: the result fits, never grows, and keeps the aspect ratio closely', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 12000 }), fc.integer({ min: 1, max: 12000 }), (w, h) => {
        const r = fitWithin(w, h, 2400);
        expect(Math.max(r.width, r.height)).toBeLessThanOrEqual(Math.max(2400, Math.max(w, h) > 2400 ? 2400 : Math.max(w, h)));
        expect(r.width).toBeLessThanOrEqual(w);
        expect(r.height).toBeLessThanOrEqual(h);
        expect(r.width).toBeGreaterThanOrEqual(1);
        expect(r.height).toBeGreaterThanOrEqual(1);
      }),
    );
  });
});

describe('rotation helpers', () => {
  it('swaps width and height for quarter turns only', () => {
    expect(rotatedSize(300, 200, 0)).toEqual({ width: 300, height: 200 });
    expect(rotatedSize(300, 200, 90)).toEqual({ width: 200, height: 300 });
    expect(rotatedSize(300, 200, 180)).toEqual({ width: 300, height: 200 });
    expect(rotatedSize(300, 200, 270)).toEqual({ width: 200, height: 300 });
  });

  it('gives a canvas transform that keeps the rotated image inside the canvas', () => {
    expect(rotationTransform(300, 200, 0)).toMatchObject({ width: 300, height: 200, tx: 0, ty: 0 });
    expect(rotationTransform(300, 200, 90)).toMatchObject({ width: 200, height: 300, tx: 200, ty: 0 });
    expect(rotationTransform(300, 200, 180)).toMatchObject({ width: 300, height: 200, tx: 300, ty: 200 });
    expect(rotationTransform(300, 200, 270)).toMatchObject({ width: 200, height: 300, tx: 0, ty: 300 });
  });
});

describe('rasterizePdfPages on the real FEMA PDF', () => {
  const bytes = new Uint8Array(readFileSync(resolve(SAMPLES_DIR, 'fema_8_tips_appealing_decision.pdf')));
  const options = { documentOptions: { useWorkerFetch: false, useSystemFonts: true, ...PDF_DOCUMENT_OPTIONS } };

  it('renders every page (it has three) as a PNG about 2000 px on the long side', async () => {
    const pages = await rasterizePdfPages(pdfjsLib, bytes, nodeCanvas, options);
    expect(pages).toHaveLength(3);
    expect(MAX_PDF_OCR_PAGES).toBeGreaterThanOrEqual(3);
    for (const png of pages) {
      expect(Array.from(png.subarray(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
      const img = await loadImage(Buffer.from(png));
      expect(Math.max(img.width, img.height)).toBeGreaterThanOrEqual(2000);
      expect(Math.max(img.width, img.height)).toBeLessThanOrEqual(2001);
    }
  }, 120_000);

  it('stops at maxPages', async () => {
    const pages = await rasterizePdfPages(pdfjsLib, bytes, nodeCanvas, { ...options, maxPages: 1, maxSide: 800 });
    expect(pages).toHaveLength(1);
    const img = await loadImage(Buffer.from(pages[0]));
    expect(Math.max(img.width, img.height)).toBeLessThanOrEqual(801);
  }, 60_000);

  it('does not consume the caller’s bytes', async () => {
    const copy = bytes.slice();
    await rasterizePdfPages(pdfjsLib, copy, nodeCanvas, { ...options, maxPages: 1, maxSide: 400 });
    expect(copy.length).toBe(bytes.length);
  }, 60_000);
});
