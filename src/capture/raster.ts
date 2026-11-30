/**
 * Image size helpers and PDF page rasterizing. Pure and environment-neutral:
 * the pdf.js module and the canvas factory are passed in, so the same code runs
 * in the browser (DOM canvas) and in Node tests (@napi-rs/canvas).
 */
import type { Rotation } from './exif.js';

/** Longest side, in pixels, of an image sent to OCR. */
export const OCR_MAX_SIDE = 2400;
/** Longest side, in pixels, of a rasterized PDF page. */
export const PDF_RASTER_SIDE = 2000;
/** Most PDF pages read with OCR. */
export const MAX_PDF_OCR_PAGES = 20;

/** Scale to fit within `maxSide` on the long side. Never enlarges. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Size of an image after a clockwise rotation. */
export function rotatedSize(width: number, height: number, rotation: Rotation): { width: number; height: number } {
  return rotation === 90 || rotation === 270 ? { width: height, height: width } : { width, height };
}

export interface RasterCanvas {
  width: number;
  height: number;
  getContext(type: '2d'): any;
  toPng(): Promise<Uint8Array>;
}
export type CanvasFactory = (width: number, height: number) => RasterCanvas;

interface PdfPageLike {
  getViewport(params: { scale: number }): { width: number; height: number };
  render(params: Record<string, unknown>): { promise: Promise<unknown> };
  cleanup?(): void;
}
interface PdfDocumentLike {
  numPages: number;
  getPage(n: number): Promise<PdfPageLike>;
  destroy?(): Promise<void>;
}
export interface PdfjsLike {
  getDocument(src: Record<string, unknown>): { promise: Promise<PdfDocumentLike> };
}

export interface RasterizeOptions {
  maxPages?: number;
  maxSide?: number;
  /** Extra getDocument options, for example standardFontDataUrl in Node. */
  documentOptions?: Record<string, unknown>;
}

/** Render the first pages of a PDF to PNG bytes, white background, long side about `maxSide`. */
export async function rasterizePdfPages(
  lib: PdfjsLike,
  data: Uint8Array,
  makeCanvas: CanvasFactory,
  options: RasterizeOptions = {},
): Promise<Uint8Array[]> {
  const maxPages = options.maxPages ?? MAX_PDF_OCR_PAGES;
  const maxSide = options.maxSide ?? PDF_RASTER_SIDE;

  // pdf.js may transfer the buffer to its worker, so give it a copy.
  const pdf = await lib.getDocument({ data: data.slice(), ...options.documentOptions }).promise;
  const pages: Uint8Array[] = [];
  try {
    const count = Math.min(pdf.numPages, maxPages);
    for (let n = 1; n <= count; n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = maxSide / Math.max(base.width, base.height);
      const viewport = page.getViewport({ scale });
      const canvas = makeCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas: null, viewport, background: '#ffffff' }).promise;
      pages.push(await canvas.toPng());
      page.cleanup?.();
    }
  } finally {
    await pdf.destroy?.();
  }
  return pages;
}

/**
 * Canvas transform for drawing an image rotated clockwise by `rotation`.
 * The canvas gets `width` x `height`; draw with ctx.translate(tx, ty), ctx.rotate(angle),
 * then drawImage(img, 0, 0, drawWidth, drawHeight).
 */
export function rotationTransform(
  imageWidth: number,
  imageHeight: number,
  rotation: Rotation,
): { width: number; height: number; tx: number; ty: number; angle: number } {
  const { width, height } = rotatedSize(imageWidth, imageHeight, rotation);
  const angle = (rotation * Math.PI) / 180;
  switch (rotation) {
    case 90: return { width, height, tx: width, ty: 0, angle };
    case 180: return { width, height, tx: width, ty: height, angle };
    case 270: return { width, height, tx: 0, ty: height, angle };
    default: return { width, height, tx: 0, ty: 0, angle };
  }
}
