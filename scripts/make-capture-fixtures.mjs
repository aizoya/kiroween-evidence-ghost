#!/usr/bin/env node
/**
 * Makes the OCR test fixtures from the REAL public FEMA fact sheet
 * docs/samples/fema_8_tips_appealing_decision.pdf. No network.
 *
 *   src/capture/__tests__/fixtures/fema_8_tips_page1.png
 *       page 1 of the real document, rendered to an image
 *   src/capture/__tests__/fixtures/fema_8_tips_page1_scanned.pdf
 *       the same page as an image-only PDF with no text layer (stands in for a scan)
 *
 * These are rasterized copies of a real public document, not new documents.
 * Usage: node scripts/make-capture-fixtures.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'docs/samples/fema_8_tips_appealing_decision.pdf');
const outDir = resolve(root, 'src/capture/__tests__/fixtures');
const LONG_SIDE = 2000;

pdfjs.GlobalWorkerOptions.workerSrc = resolve(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');

const pdf = await pdfjs.getDocument({
  data: new Uint8Array(readFileSync(source)),
  standardFontDataUrl: resolve(root, 'node_modules/pdfjs-dist/standard_fonts') + '/',
}).promise;
const page = await pdf.getPage(1);
const base = page.getViewport({ scale: 1 });
const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(base.width, base.height) });

const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, canvas.width, canvas.height);
await page.render({ canvasContext: ctx, canvas: null, viewport, background: '#ffffff' }).promise;

mkdirSync(outDir, { recursive: true });
const png = canvas.toBuffer('image/png');
writeFileSync(resolve(outDir, 'fema_8_tips_page1.png'), png);

// --- image-only PDF: one page, the JPEG drawn full page, no text objects -------------
const jpeg = canvas.toBuffer('image/jpeg', 85);
const pageW = Math.round(base.width);
const pageH = Math.round(base.height);

const chunks = [];
const offsets = [];
let length = 0;
const push = buf => {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, 'latin1');
  chunks.push(b);
  length += b.length;
};
const object = (n, body) => {
  offsets[n] = length;
  push(`${n} 0 obj\n`);
  push(body);
  push('\nendobj\n');
};

push('%PDF-1.4\n');
object(1, '<< /Type /Catalog /Pages 2 0 R >>');
object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
object(
  4,
  Buffer.concat([
    Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      'latin1',
    ),
    jpeg,
    Buffer.from('\nendstream', 'latin1'),
  ]),
);
const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q`;
object(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

const xrefAt = length;
push(`xref\n0 6\n0000000000 65535 f \n`);
for (let n = 1; n <= 5; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

writeFileSync(resolve(outDir, 'fema_8_tips_page1_scanned.pdf'), Buffer.concat(chunks));

console.log(`png  ${canvas.width}x${canvas.height}  ${png.length} bytes`);
console.log(`pdf  ${pageW}x${pageH} pt  ${length} bytes`);
