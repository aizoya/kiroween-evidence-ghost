import * as pdfjsLib from 'pdfjs-dist';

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
