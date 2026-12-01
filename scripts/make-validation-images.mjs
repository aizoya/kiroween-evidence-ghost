#!/usr/bin/env node
/**
 * Draws the invented letters from scripts/validation-letters.mjs and degrades them in known
 * ways, to measure how the scanning path copes. Synthetic images only: no photographs, no real
 * documents. Fixed random seed, so the same images come out every time.
 *
 *   node scripts/make-validation-images.mjs [outDir]     (default .ocr-cache/validation-images)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { LETTERS } from './validation-letters.mjs';

const W = 1300;
const H = 900;
const FONT = '34px Arial, Helvetica, sans-serif';

/** Small seeded generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawLetter(key, { ink = '#000000', paper = '#ffffff', angle = 0 } = {}) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.translate(-W / 2, -H / 2);
  ctx.fillStyle = ink;
  ctx.font = FONT;
  ctx.textBaseline = 'top';
  LETTERS[key].lines.forEach((line, i) => ctx.fillText(line, 80, 120 + i * 78));
  ctx.restore();
  return canvas;
}

function pixels(canvas) {
  const ctx = canvas.getContext('2d');
  return { ctx, img: ctx.getImageData(0, 0, canvas.width, canvas.height) };
}

/** Box blur, three passes, which approximates a Gaussian. */
export function blur(canvas, radius) {
  const { ctx, img } = pixels(canvas);
  const { width: w, height: h, data } = img;
  const tmp = new Uint8ClampedArray(data.length);
  const pass = (src, dst, horizontal) => {
    const len = horizontal ? w : h;
    const lines = horizontal ? h : w;
    for (let l = 0; l < lines; l++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        const at = i => (horizontal ? (l * w + Math.min(len - 1, Math.max(0, i))) : (Math.min(len - 1, Math.max(0, i)) * w + l)) * 4 + c;
        for (let k = -radius; k <= radius; k++) sum += src[at(k)];
        for (let i = 0; i < len; i++) {
          const out = (horizontal ? l * w + i : i * w + l) * 4 + c;
          dst[out] = sum / (2 * radius + 1);
          sum += src[at(i + radius + 1)] - src[at(i - radius)];
        }
      }
    }
  };
  for (let n = 0; n < 3; n++) {
    pass(data, tmp, true);
    pass(tmp, data, false);
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function noise(canvas, seed, amount = 70, speckle = 0.04) {
  const rand = rng(seed);
  const { ctx, img } = pixels(canvas);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    const s = rand() < speckle ? (rand() < 0.5 ? -200 : 200) : 0;
    for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, d[i + c] + n + s));
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** A dark band that grows from the left edge across the page, like a hand or a lamp shadow. */
export function shadow(canvas) {
  const { ctx, img } = pixels(canvas);
  const d = img.data;
  const w = canvas.width;
  for (let i = 0; i < d.length; i += 4) {
    const x = (i / 4) % w;
    const f = 1 - 0.62 * Math.max(0, 1 - x / (w * 0.85));
    for (let c = 0; c < 3; c++) d[i + c] *= f;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function scale(canvas, factor) {
  const out = createCanvas(Math.round(canvas.width * factor), Math.round(canvas.height * factor));
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out;
}

/** What gets made. `letter` is the key into LETTERS. */
export const RECIPES = [
  { id: 'en-clean', letter: 'en', degradation: 'none (baseline)', make: () => drawLetter('en') },
  { id: 'en-rot3', letter: 'en', degradation: 'rotated 3 degrees', make: () => drawLetter('en', { angle: 3 }) },
  { id: 'en-rot8', letter: 'en', degradation: 'rotated 8 degrees', make: () => drawLetter('en', { angle: 8 }) },
  { id: 'en-blur', letter: 'en', degradation: 'blur (box, radius 3, three passes)', make: () => blur(drawLetter('en'), 3) },
  { id: 'en-blur-heavy', letter: 'en', degradation: 'heavy blur (radius 6)', make: () => blur(drawLetter('en'), 6) },
  { id: 'en-lowcontrast', letter: 'en', degradation: 'low contrast (grey ink #b0b0b0 on #e6e6e6)', make: () => drawLetter('en', { ink: '#b0b0b0', paper: '#e6e6e6' }) },
  { id: 'en-noise', letter: 'en', degradation: 'noise (grain plus 4% speckle)', make: () => noise(drawLetter('en'), 11) },
  { id: 'en-shadow', letter: 'en', degradation: 'shadow gradient across the page', make: () => shadow(drawLetter('en')) },
  { id: 'en-small', letter: 'en', degradation: 'low resolution (45% size)', make: () => scale(drawLetter('en'), 0.45) },
  { id: 'en-combo', letter: 'en', degradation: 'rotated 3 degrees + blur + noise + shadow', make: () => shadow(noise(blur(drawLetter('en', { angle: 3 }), 2), 12, 50, 0.02)) },
  { id: 'uk-clean', letter: 'uk', degradation: 'none (baseline)', make: () => drawLetter('uk') },
  { id: 'uk-rot3', letter: 'uk', degradation: 'rotated 3 degrees', make: () => drawLetter('uk', { angle: 3 }) },
  { id: 'uk-blur', letter: 'uk', degradation: 'blur (box, radius 3, three passes)', make: () => blur(drawLetter('uk'), 3) },
  { id: 'uk-noise', letter: 'uk', degradation: 'noise (grain plus 4% speckle)', make: () => noise(drawLetter('uk'), 13) },
  { id: 'uk-lowcontrast', letter: 'uk', degradation: 'low contrast (grey ink #b0b0b0 on #e6e6e6)', make: () => drawLetter('uk', { ink: '#b0b0b0', paper: '#e6e6e6' }) },
  { id: 'uk-shadow', letter: 'uk', degradation: 'shadow gradient across the page', make: () => shadow(drawLetter('uk')) },
];

export function makeValidationImages(outDir) {
  mkdirSync(outDir, { recursive: true });
  return RECIPES.map(r => {
    const canvas = r.make();
    const file = resolve(outDir, `${r.id}.png`);
    writeFileSync(file, canvas.toBuffer('image/png'));
    return { id: r.id, letter: r.letter, degradation: r.degradation, file, width: canvas.width, height: canvas.height };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const out = process.argv[2] ? resolve(process.argv[2]) : resolve(root, '.ocr-cache/validation-images');
  for (const r of makeValidationImages(out)) console.log(`wrote ${r.id}.png (${r.width}x${r.height})  ${r.degradation}`);
}
