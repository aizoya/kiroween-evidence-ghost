import * as pdfjs from 'pdfjs-dist';

/**
 * The page count of a PDF, for the report and the appeal page-ID sheet. pdf.js is already
 * loaded by the text extractor, which also points it at its worker. Never throws: a PDF that
 * cannot be read just has no page count.
 */
export async function countPdfPages(file: File): Promise<number | undefined> {
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const task = pdfjs.getDocument({ data });
    const pdf = await task.promise;
    const pages = pdf.numPages;
    await task.destroy();
    return pages >= 1 ? pages : undefined;
  } catch {
    return undefined;
  }
}
