/**
 * Browser-only rendering for OCR: PDF pages to PNG, and tray pages (with their
 * rotation) to a PNG scaled to at most OCR_MAX_SIDE. Loaded on demand, together
 * with OCR. Not used in Node tests; the pure parts live in raster.ts.
 */
import * as pdfjsLib from 'pdfjs-dist';
// Importing this module runs the code that points pdf.js at its bundled worker.
import '../intake/extract.js';
import type { Rotation } from './exif.js';
import { estimateSkewDegrees, preprocessRgbaInPlace, toGrayscale } from './preprocess.js';
import { ocrConfig } from './ocrConfig.js';
import {
  OCR_MAX_SIDE,
  fitWithin,
  rasterizePdfPages,
  rotationTransform,
  type CanvasFactory,
  type PdfjsLike,
} from './raster.js';

export const domCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return {
    width: canvas.width,
    height: canvas.height,
    getContext: type => canvas.getContext(type),
    toPng: () =>
      new Promise<Uint8Array>((resolve, reject) => {
        canvas.toBlob(async blob => {
          if (!blob) return reject(new Error('Could not encode the page'));
          resolve(new Uint8Array(await blob.arrayBuffer()));
        }, 'image/png');
      }),
  };
};

/** Render the pages of a scanned PDF (at most 20) to PNG bytes. */
export async function rasterizePdfFile(file: File): Promise<Uint8Array[]> {
  const data = new Uint8Array(await file.arrayBuffer());
  return rasterizePdfPages(pdfjsLib as unknown as PdfjsLike, data, domCanvas);
}

async function decode(blob: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Draw a tray page rotated clockwise by `rotation`, scaled to at most OCR_MAX_SIDE, as a PNG. */
export async function renderPageToBlob(
  page: { blob: Blob; rotation: Rotation },
  override: { preprocess?: boolean } = {},
): Promise<Blob> {
  const config = ocrConfig();
  const preprocess = override.preprocess ?? config.preprocess;
  const image = await decode(page.blob);
  try {
    let scaled = fitWithin(image.width, image.height, OCR_MAX_SIDE);
    // A small image is enlarged so the letters are big enough for the reader (never past OCR_MAX_SIDE).
    const longSide = Math.max(scaled.width, scaled.height);
    if (config.minSide > 0 && longSide < config.minSide) {
      const factor = Math.min(config.minSide, OCR_MAX_SIDE) / longSide;
      scaled = { width: Math.round(scaled.width * factor), height: Math.round(scaled.height * factor) };
    }
    const t = rotationTransform(scaled.width, scaled.height, page.rotation);
    const canvas = document.createElement('canvas');
    canvas.width = t.width;
    canvas.height = t.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(t.tx, t.ty);
    ctx.rotate(t.angle);
    ctx.drawImage(image.source, 0, 0, scaled.width, scaled.height);
    let target = canvas;
    if (config.deskew) {
      // A tilted page is turned back before it is read (preprocess.ts estimates the tilt).
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const tilt = estimateSkewDegrees(
        toGrayscale(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height),
        canvas.width,
        canvas.height,
      );
      if (Math.abs(tilt) >= 0.5) {
        const straight = document.createElement('canvas');
        straight.width = canvas.width;
        straight.height = canvas.height;
        const sctx = straight.getContext('2d');
        if (!sctx) throw new Error('Canvas is not available');
        sctx.fillStyle = '#ffffff';
        sctx.fillRect(0, 0, straight.width, straight.height);
        sctx.translate(straight.width / 2, straight.height / 2);
        sctx.rotate((-tilt * Math.PI) / 180);
        sctx.translate(-straight.width / 2, -straight.height / 2);
        sctx.drawImage(canvas, 0, 0);
        target = straight;
      }
    }
    if (preprocess) {
      // Local contrast: a shadow across the page must not wipe out the text under it (preprocess.ts).
      const tctx = target.getContext('2d');
      if (!tctx) throw new Error('Canvas is not available');
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      const pixels = tctx.getImageData(0, 0, target.width, target.height);
      preprocessRgbaInPlace(pixels.data, target.width, target.height);
      tctx.putImageData(pixels, 0, 0);
    }
    return await new Promise<Blob>((resolve, reject) => {
      target.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not encode the page'))), 'image/png');
    });
  } finally {
    image.close();
  }
}
