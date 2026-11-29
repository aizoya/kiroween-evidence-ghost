/**
 * Node-side helpers for the OCR tests: pdf.js legacy build, a canvas factory
 * backed by @napi-rs/canvas, and the local OCR data paths.
 */
import { resolve } from 'path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { CanvasFactory, PdfjsLike } from '../../raster.js';
import { rasterizePdfPages } from '../../raster.js';
import type { ScanDeps } from '../../scan.js';
import { runOcr } from '../../../ocr/ocr.js';

export const REPO_ROOT = resolve(__dirname, '../../../../');
export const SAMPLES_DIR = resolve(REPO_ROOT, 'docs/samples');
export const FIXTURES_DIR = resolve(__dirname, '../fixtures');

/** Only langPath is set: in Node tesseract.js finds its own worker and core in node_modules. */
export const OCR_TEST_PATHS = { langPath: resolve(REPO_ROOT, 'public/tessdata') };

(pdfjs as any).GlobalWorkerOptions.workerSrc = resolve(
  REPO_ROOT,
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
);

export const PDF_DOCUMENT_OPTIONS = {
  standardFontDataUrl: resolve(REPO_ROOT, 'node_modules/pdfjs-dist/standard_fonts') + '/',
};

export const pdfjsLib = pdfjs as unknown as PdfjsLike;

export const nodeCanvas: CanvasFactory = (width, height) => {
  const canvas = createCanvas(width, height);
  return {
    width: canvas.width,
    height: canvas.height,
    getContext: type => canvas.getContext(type),
    toPng: async () => new Uint8Array(canvas.toBuffer('image/png')),
  };
};

/** The text layer of a PDF, as the browser path reads it. */
export async function pdfTextLayer(bytes: Uint8Array): Promise<string> {
  const pdf = await (pdfjs as any).getDocument({
    data: bytes.slice(),
    useWorkerFetch: false,
    useSystemFonts: true,
    ...PDF_DOCUMENT_OPTIONS,
  }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    pages.push(content.items.map((item: any) => ('str' in item ? item.str : '')).join(' '));
  }
  return pages.join('\n');
}

/** Crop a region of a PNG into a new PNG (used to keep some OCR tests quick). */
export async function cropPng(
  png: Uint8Array,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<Uint8Array> {
  const img = await loadImage(Buffer.from(png));
  const canvas = createCanvas(width, height);
  canvas.getContext('2d').drawImage(img, x, y, width, height, 0, 0, width, height);
  return new Uint8Array(canvas.toBuffer('image/png'));
}

/** Scan dependencies wired to Node: text layer, pdf.js rasterizing and real OCR. */
export function nodeScanDeps(overrides: Partial<ScanDeps> = {}): ScanDeps {
  return {
    extractText: async file => pdfTextLayer(new Uint8Array(await file.arrayBuffer())),
    rasterize: async file =>
      rasterizePdfPages(pdfjsLib, new Uint8Array(await file.arrayBuffer()), nodeCanvas, {
        documentOptions: { useWorkerFetch: false, useSystemFonts: true, ...PDF_DOCUMENT_OPTIONS },
      }),
    ocr: (images, lang) => runOcr(images, { lang, paths: OCR_TEST_PATHS }),
    ...overrides,
  };
}
