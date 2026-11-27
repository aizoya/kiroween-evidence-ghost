import * as pdfjsLib from 'pdfjs-dist';
// In a browser/Vite build, import the minified worker as an asset URL and wire
// it up so pdfjs can spawn its worker thread. This import is a no-op in Node
// (the ?url suffix is Vite-specific; Vitest/Node never reaches this module
// because realDocs.test.ts imports pdfjs-dist/legacy directly).
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Only set workerSrc in a browser environment (window exists).
// Node tests that import this module bypass this branch and configure their
// own workerSrc via the legacy build in realDocs.test.ts.
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
}

/**
 * Extracts plain text from a File object.
 * - .txt / text/plain: returns UTF-8 text via File.text()
 * - .pdf / application/pdf: extracts page text via pdfjs-dist
 * - all other types: returns empty string
 *
 * Browser-only — relies on File.text() and File.arrayBuffer().
 */
export async function extractText(file: File): Promise<string> {
  if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
    return file.text();
  }

  if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
    const data = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data }).promise;
    const pageTexts: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? (item as { str: string }).str : ''))
        .join(' ');
      pageTexts.push(pageText);
    }
    return pageTexts.join('\n');
  }

  return '';
}
