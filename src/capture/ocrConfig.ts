/**
 * How a page is prepared and read. EXPERIMENT HOOK (Task 09): `globalThis.__OCR_EXP` can override
 * these in a test browser, so each idea can be measured on one build. It is removed before the
 * final commit; the values here are what ships.
 */
export interface OcrConfig {
  /** Threshold the page (adaptive) before OCR. */
  preprocess: boolean;
  /** Enlarge a page whose long side is under this many pixels so it reaches it. 0 = never. */
  minSide: number;
  /** Straighten a tilted page before OCR. */
  deskew: boolean;
  /** When the first read has low confidence, read again the other way and keep the better one. */
  secondPass: boolean;
  /** Replace the language the person chose. null = use the person's choice. */
  lang: string | null;
  /** Tesseract page segmentation mode. null = the engine default. */
  psm: number | null;
}

export const OCR_CONFIG: OcrConfig = {
  preprocess: true,
  minSide: 0,
  deskew: false,
  secondPass: false,
  lang: null,
  psm: null,
};

export function ocrConfig(): OcrConfig {
  return { ...OCR_CONFIG, ...((globalThis as { __OCR_EXP?: Partial<OcrConfig> }).__OCR_EXP ?? {}) };
}
