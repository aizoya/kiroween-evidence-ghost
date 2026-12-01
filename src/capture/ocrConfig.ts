/**
 * How a photo is prepared before it is read. Chosen in Task 09 by measuring on 18 pages of real
 * public documents in 11 phone-like variants (docs/VALIDATION.md, "Real public documents"):
 * thresholding and straightening were kept; enlarging small images, a second reading pass, a
 * different language setting and a different page segmentation mode were tried and dropped.
 */
export interface OcrConfig {
  /** Threshold the page (adaptive) before OCR. */
  preprocess: boolean;
  /** Straighten a tilted page before OCR. */
  deskew: boolean;
}

export const OCR_CONFIG: Readonly<OcrConfig> = {
  preprocess: true,
  deskew: true,
};

export function ocrConfig(): OcrConfig {
  return { ...OCR_CONFIG };
}
