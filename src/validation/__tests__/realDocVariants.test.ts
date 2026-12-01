// @vitest-environment node
/**
 * Regression (Codex review on PR #10): each phone-like variant must be made from a clean copy of
 * the page. blur, noise and shadow change the canvas they are given, so variants made one after
 * another from the same cached render used to inherit each other's damage.
 */
import { describe, it, expect } from 'vitest';
import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { VARIANTS, makeVariant } from '../../../scripts/make-real-doc-images.mjs';
function page(): Canvas {
  const c = createCanvas(120, 90);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 120, 90);
  ctx.fillStyle = '#000000';
  for (let y = 10; y < 80; y += 12) ctx.fillRect(10, y, 100, 4);
  return c;
}
const pixels = (c: unknown) => Array.from((c as Canvas).getContext('2d').getImageData(0, 0, 120, 90).data);
const byId = (id: string) => VARIANTS.find(v => v.id === id)!;

describe('real-document variants start from a clean page', () => {
  it('the cached render is not changed by making a variant from it', () => {
    const render = page();
    const before = pixels(render);
    for (const v of VARIANTS) makeVariant(v, render, 7);
    expect(pixels(render)).toEqual(before);
  });

  for (const id of ['shadow', 'lowlight', 'jpeg40', 'combined']) {
    it(`${id} is the same whether or not blur and shadow were made from the same render before it`, () => {
      const fresh = makeVariant(byId(id), page(), 3);
      const shared = page();
      for (const earlier of VARIANTS.slice(0, VARIANTS.findIndex(v => v.id === id))) makeVariant(earlier, shared, 3);
      expect(pixels(makeVariant(byId(id), shared, 3))).toEqual(pixels(fresh));
    });
  }

  it('the clean variants are the clean page', () => {
    expect(pixels(makeVariant(byId('clean150'), page(), 1))).toEqual(pixels(page()));
  });
});
