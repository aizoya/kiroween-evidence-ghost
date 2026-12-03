/**
 * Text from a file: the PDF text layer when there is one, otherwise OCR.
 * Dependencies are passed in so the same logic runs in the browser and in tests.
 */
import type { OcrImage, OcrLang, OcrProgress, OcrResult, OcrWord } from '../ocr/ocr.js';

/** A PDF text layer shorter than this (after trimming) counts as empty. */
export const MIN_TEXT_LAYER_CHARS = 20;

export interface ScanDeps {
  /** Existing text-layer extraction (src/intake/extract.ts). */
  extractText: (file: File) => Promise<string>;
  /** Render PDF pages to images, in order. */
  rasterize: (file: File) => Promise<OcrImage[]>;
  /** Run OCR on page images. */
  ocr: (images: OcrImage[], lang: OcrLang) => Promise<OcrResult>;
}

export interface ScanResult {
  text: string;
  source: 'text-layer' | 'ocr';
  /** Mean OCR confidence 0..100, or null when the text came from the text layer. */
  confidence: number | null;
  pages: number;
  /** The text of each scanned page, in order. Empty when the text came from the text layer. */
  pageTexts: string[];
  /** Mean word score 0..100 of each scanned page, in order. Empty for a text layer. */
  pageConfidences: number[];
  /** Every scanned word with its score, all pages in order. Empty for a text layer. */
  words: OcrWord[];
}

export function isPdfFile(file: Pick<File, 'name' | 'type'>): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

export async function extractWithOcrFallback(
  file: File,
  lang: OcrLang,
  deps: ScanDeps,
): Promise<ScanResult> {
  const text = await deps.extractText(file);
  if (!isPdfFile(file) || text.trim().length >= MIN_TEXT_LAYER_CHARS) {
    return { text, source: 'text-layer', confidence: null, pages: 0, pageTexts: [], pageConfidences: [], words: [] };
  }
  const images = await deps.rasterize(file);
  const result = await deps.ocr(images, lang);
  return {
    text: result.text,
    source: 'ocr',
    confidence: result.confidence,
    pages: result.pages.length,
    pageTexts: result.pages.map(p => p.text),
    pageConfidences: result.pages.map(p => p.confidence),
    words: result.pages.flatMap(p => p.words ?? []),
  };
}

export type { OcrProgress };
