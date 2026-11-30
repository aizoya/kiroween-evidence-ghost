/**
 * Where OCR finds its files. Everything is served by this app (public/), so OCR
 * works with no network and no CDN after the page has loaded.
 */
export interface OcrPaths {
  /** tesseract.js worker script. */
  workerPath: string;
  /** tesseract-core .js file (a path ending in "js" is loaded directly). */
  corePath: string;
  /** Directory holding <lang>.traineddata.gz */
  langPath: string;
}

/** Paths under public/ for an app served at `baseUrl` (Vite's BASE_URL). */
export function localOcrPaths(baseUrl: string): OcrPaths {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return {
    workerPath: `${base}tesseract/worker.min.js`,
    corePath: `${base}tesseract/tesseract-core-lstm.wasm.js`,
    langPath: `${base}tessdata`,
  };
}
