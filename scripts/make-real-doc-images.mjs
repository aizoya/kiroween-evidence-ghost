#!/usr/bin/env node
/**
 * Rasterizes pages of real public PDFs (the pages listed in docs/validation-data/real-docs-truth.json)
 * and makes phone-like variants of each, deterministically (fixed seeds). Synthetic degradation of
 * real pages: not photographs, not real phones.
 *
 *   node scripts/make-real-doc-images.mjs [outDir]    (default .ocr-cache/real-doc-images)
 *
 * Variants per page: clean at 150 and 200 DPI, then from the 150 DPI page: rotated 2 and 5 degrees,
 * perspective skew, blur, uneven shadow, low light plus noise, JPEG quality 40; from the 200 DPI
 * page: downscaled to 1280 px wide; and one combined "bad phone photo".
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { blur, noise, shadow, rng } from './make-validation-images.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
pdfjs.GlobalWorkerOptions.workerSrc = resolve(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');

export function copyCanvas(src) {
  const out = createCanvas(src.width, src.height);
  out.getContext('2d').drawImage(src, 0, 0);
  return out;
}

async function rasterize(pdf, pageNumber, dpi) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, canvas: null, viewport, background: '#ffffff' }).promise;
  page.cleanup?.();
  return canvas;
}

/** Rotate about the centre. The corners that turn outside are cut; the new corners are paper white. */
export function rotate(src, degrees) {
  const out = createCanvas(src.width, src.height);
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.translate(-out.width / 2, -out.height / 2);
  ctx.drawImage(src, 0, 0);
  return out;
}

/** Perspective: the top of the page is narrower than the bottom, as when a phone is tilted back. */
export function perspective(src, topShrink = 0.09, lean = 0.02) {
  const out = createCanvas(src.width, src.height);
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  for (let y = 0; y < src.height; y++) {
    const t = 1 - y / (src.height - 1); // 1 at the top, 0 at the bottom
    const width = src.width * (1 - topShrink * t);
    const x = (src.width - width) / 2 + src.width * lean * t;
    ctx.drawImage(src, 0, y, src.width, 1, x, y, width, 1);
  }
  return out;
}

/** Darken by a factor (1 = unchanged). */
export function dim(src, factor) {
  const out = copyCanvas(src);
  const ctx = out.getContext('2d');
  const img = ctx.getImageData(0, 0, out.width, out.height);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] *= factor;
    img.data[i + 1] *= factor;
    img.data[i + 2] *= factor;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export function resizeToWidth(src, width) {
  const height = Math.round((src.height * width) / src.width);
  const out = createCanvas(width, height);
  out.getContext('2d').drawImage(src, 0, 0, width, height);
  return out;
}

const hash = text => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** The variants, in the order they are reported. `from` says which DPI render the variant starts from. */
export const VARIANTS = [
  { id: 'clean150', group: 'clean', from: 150, make: c => c },
  { id: 'clean200', group: 'clean', from: 200, make: c => c },
  { id: 'rot2', group: 'rotation', from: 150, make: c => rotate(c, 2) },
  { id: 'rot5', group: 'rotation', from: 150, make: c => rotate(c, 5) },
  { id: 'skew', group: 'perspective', from: 150, make: c => perspective(c) },
  { id: 'blur', group: 'blur', from: 150, make: c => blur(c, 2) },
  { id: 'shadow', group: 'shadow', from: 150, make: c => shadow(c) },
  { id: 'lowlight', group: 'low light + noise', from: 150, make: (c, seed) => noise(dim(c, 0.5), seed, 70, 0.02) },
  { id: 'jpeg40', group: 'JPEG 40', from: 150, make: c => c, jpegQuality: 40 },
  { id: 'down1280', group: 'downscale 1280', from: 200, make: c => resizeToWidth(c, 1280) },
  {
    id: 'combined',
    group: 'bad phone photo',
    from: 150,
    jpegQuality: 40,
    make: (c, seed) => noise(dim(shadow(blur(perspective(rotate(c, 3)), 2)), 0.65), seed, 50, 0.02),
  },
];

/**
 * One variant of a page, always made from a fresh copy of the clean render. blur, noise and shadow
 * change the canvas they are given, so without the copy every later variant of the same page would
 * also carry the earlier damage (Codex review, PR #10: shadow, lowlight, jpeg40 and combined were
 * made from an already blurred, shadowed page).
 */
export function makeVariant(variant, render, seed) {
  return variant.make(copyCanvas(render), seed);
}

export async function makeRealDocImages(outDir, { force = false } = {}) {
  mkdirSync(outDir, { recursive: true });
  const truth = JSON.parse(readFileSync(resolve(root, 'docs/validation-data/real-docs-truth.json'), 'utf8'));
  const docs = new Map();
  const results = [];
  for (const entry of truth.pages) {
    if (!docs.has(entry.pdf)) {
      docs.set(entry.pdf, await pdfjs.getDocument({
        data: new Uint8Array(readFileSync(resolve(root, entry.pdf))),
        standardFontDataUrl: resolve(root, 'node_modules/pdfjs-dist/standard_fonts') + '/',
      }).promise);
    }
    const pdf = docs.get(entry.pdf);
    const renders = {};
    for (const variant of VARIANTS) {
      const ext = variant.jpegQuality ? 'jpg' : 'png';
      const file = resolve(outDir, `${entry.id}__${variant.id}.${ext}`);
      if (force || !existsSync(file)) {
        renders[variant.from] ??= await rasterize(pdf, entry.page, variant.from);
        const canvas = makeVariant(variant, renders[variant.from], hash(`${entry.id}/${variant.id}`));
        writeFileSync(file, variant.jpegQuality ? canvas.toBuffer('image/jpeg', variant.jpegQuality) : canvas.toBuffer('image/png'));
      }
      results.push({ page: entry.id, variant: variant.id, group: variant.group, file, ocrLang: entry.ocrLang, truth: entry.truth, textLayerReading: entry.textLayerReading });
    }
  }
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ? resolve(process.argv[2]) : resolve(root, '.ocr-cache/real-doc-images');
  const list = await makeRealDocImages(out, { force: process.env.FORCE === '1' });
  console.log(`${list.length} images in ${out}`);
}
