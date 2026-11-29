/**
 * Node-side PDF text extraction for the real-document tests.
 * Uses the pdf.js legacy build with its bundled worker file; the browser path in
 * src/intake/extract.ts is separate and uses the Vite asset URL.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export const REPO_ROOT = resolve(__dirname, '../../../../');
export const SAMPLES_DIR = resolve(REPO_ROOT, 'docs/samples');

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = resolve(
  REPO_ROOT,
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
);

/** Page texts joined with newlines; text items on a page are joined with spaces. */
export async function extractPdfText(path: string): Promise<string> {
  const data = new Uint8Array(readFileSync(path));
  const pdf = await pdfjsLib.getDocument({ data, useWorkerFetch: false, useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((item: any) => ('str' in item ? item.str : '')).join(' '));
  }
  return pages.join('\n');
}
