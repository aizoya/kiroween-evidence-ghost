/**
 * OCR with tesseract.js, in a worker, one page at a time.
 *
 * This module is meant to be loaded with a dynamic import() the first time OCR
 * is used, so the first page load does not include tesseract.js.
 */
import { localOcrPaths, type OcrPaths } from './paths.js';

export type OcrLang = 'eng' | 'ukr' | 'spa';
export const OCR_LANGS: readonly OcrLang[] = ['eng', 'ukr', 'spa'];

/** A page image: a Blob in the browser, bytes in Node. */
export type OcrImage = Blob | Uint8Array;

/**
 * A page, or a function that makes it. A function is called right before that page is
 * read, so only one rendered page exists at a time and memory stays low for long documents.
 */
export type OcrImageSource = OcrImage | (() => Promise<OcrImage>);

export interface OcrProgress {
  /** 0..1 across all pages. */
  overall: number;
  /** 1-based page being read. */
  page: number;
  pageCount: number;
  status: string;
}

export interface OcrOptions {
  lang: OcrLang;
  onProgress?: (progress: OcrProgress) => void;
  signal?: AbortSignal;
  /**
   * File locations. When given, only these are passed to tesseract.js (tests set just
   * langPath in Node). Defaults to the local files under public/.
   */
  paths?: Partial<OcrPaths>;
}

/** One recognised word and tesseract's score for it (0..100). */
export interface OcrWord {
  text: string;
  confidence: number;
}

export interface OcrPageResult {
  text: string;
  /** Mean word confidence 0..100 from tesseract. */
  confidence: number;
  /** Every word on the page with its own score, in reading order. Missing or empty when tesseract gave no layout. */
  words?: OcrWord[];
}

export interface OcrResult {
  /** Page texts in order, separated by a blank line. */
  text: string;
  /** Mean of the page confidences, 0..100. */
  confidence: number;
  pages: OcrPageResult[];
}

export class OcrAbortError extends Error {
  constructor() {
    super('OCR was cancelled');
    this.name = 'AbortError';
  }
}

export interface WordLike {
  text?: string;
  confidence?: number;
}
export interface BlockLike {
  paragraphs?: Array<{ lines?: Array<{ words?: WordLike[] }> }>;
}
interface WorkerLike {
  recognize(
    image: unknown,
    options?: object,
    output?: object,
  ): Promise<{ data: { text: string; confidence: number; blocks?: BlockLike[] | null } }>;
  terminate(): Promise<unknown>;
}

type CreateWorker = (
  langs: string,
  oem: number,
  options: Record<string, unknown>,
) => Promise<WorkerLike>;

async function loadCreateWorker(): Promise<CreateWorker> {
  const mod: any = await import('tesseract.js');
  const create = mod.createWorker ?? mod.default?.createWorker;
  if (typeof create !== 'function') throw new Error('tesseract.js createWorker not found');
  return create as CreateWorker;
}

/** tesseract.js reads Buffers in Node and Blobs in the browser. */
function toWorkerInput(image: OcrImage): unknown {
  if (image instanceof Uint8Array) {
    const node = typeof window === 'undefined' && typeof Buffer !== 'undefined';
    return node ? Buffer.from(image) : new Blob([image as BlobPart]);
  }
  return image;
}

const LSTM_ONLY = 1;

/** The words of a page in reading order, from tesseract's block layout. */
export function wordsFromBlocks(blocks: readonly BlockLike[] | null | undefined): OcrWord[] {
  const words: OcrWord[] = [];
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const word of line.words ?? []) {
          const text = (word.text ?? '').trim();
          if (text && typeof word.confidence === 'number') words.push({ text, confidence: word.confidence });
        }
      }
    }
  }
  return words;
}

export async function runOcr(images: readonly OcrImageSource[], options: OcrOptions): Promise<OcrResult> {
  const { lang, onProgress, signal } = options;
  const pageCount = images.length;
  if (pageCount === 0) return { text: '', confidence: 0, pages: [] };
  if (signal?.aborted) throw new OcrAbortError();

  // Rejects when the signal aborts. Raced against every slow step.
  const aborted = new Promise<never>((_, reject) => {
    if (!signal) return;
    if (signal.aborted) reject(new OcrAbortError());
    else signal.addEventListener('abort', () => reject(new OcrAbortError()), { once: true });
  });
  aborted.catch(() => undefined);

  let pageIndex = 0;
  let pageProgress = 0;
  const report = (status: string) =>
    onProgress?.({
      overall: Math.min(1, (pageIndex + pageProgress) / pageCount),
      page: pageIndex + 1,
      pageCount,
      status,
    });

  // Explicit paths replace the browser defaults entirely, so a Node test can set
  // only langPath and let tesseract.js find its own worker and core.
  const paths: Partial<OcrPaths> = options.paths ?? localOcrPaths(import.meta.env?.BASE_URL ?? '/');
  const pathOptions: Record<string, string> = {};
  if (paths.workerPath) pathOptions.workerPath = paths.workerPath;
  if (paths.corePath) pathOptions.corePath = paths.corePath;
  if (paths.langPath) pathOptions.langPath = paths.langPath;

  const createWorker = await loadCreateWorker();
  const workerPromise = createWorker(lang, LSTM_ONLY, {
    ...pathOptions,
    cacheMethod: 'none',
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') pageProgress = m.progress;
      report(m.status);
    },
  });

  let worker: WorkerLike | null = null;
  try {
    report('loading');
    try {
      worker = await Promise.race([workerPromise, aborted]);
    } catch (err) {
      // If we were aborted while the worker was still starting, stop it when it appears.
      workerPromise.then(w => w.terminate()).catch(() => undefined);
      throw err;
    }

    const pages: OcrPageResult[] = [];
    for (let i = 0; i < pageCount; i++) {
      pageIndex = i;
      pageProgress = 0;
      report('starting page');
      const source = images[i];
      const image = typeof source === 'function' ? await Promise.race([source(), aborted]) : source;
      const result = await Promise.race([
        // blocks: the per-word scores, used for the scan quality badge and to put weak values first.
        worker.recognize(toWorkerInput(image), {}, { text: true, blocks: true }),
        aborted,
      ]);
      pages.push({
        text: result.data.text.trim(),
        confidence: result.data.confidence,
        words: wordsFromBlocks(result.data.blocks),
      });
      pageProgress = 1;
      report('page done');
    }

    const confidence = pages.reduce((sum, p) => sum + p.confidence, 0) / pages.length;
    return { text: pages.map(p => p.text).join('\n\n').trim(), confidence, pages };
  } finally {
    if (worker) await worker.terminate().catch(() => undefined);
  }
}
