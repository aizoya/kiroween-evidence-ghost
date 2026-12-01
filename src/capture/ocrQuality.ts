import type { ClassificationResult } from '../intake/classify.js';

/** Mean OCR confidence (0..100) below this is treated as low quality. */
export const LOW_OCR_CONFIDENCE = 70;

export interface QualityAdjustedClassification extends ClassificationResult {
  /** True for any value read from a scan: the type was a guess from OCR text. */
  typeUnverified: boolean;
  /** True for any value read from a scan: check the date. */
  dateUnverified: boolean;
  /** True for any value read from a scan: check the subject. */
  subjectUnverified: boolean;
  /** True when OCR confidence was below LOW_OCR_CONFIDENCE. */
  ocrLowConfidence: boolean;
}

/**
 * Everything read from a scan is unverified until the person edits or confirms it, however
 * confident OCR was: the measurements in docs/VALIDATION.md show confident scans with wrong or
 * missing values, and show the document type wrong with nothing to flag it. Low confidence still
 * lowers the classification confidence and shows its own note. `ocrConfidence` is null for text
 * that was not scanned (a text-layer PDF or a typed file): those values are not flagged.
 */
export function applyOcrQuality(
  result: ClassificationResult,
  ocrConfidence: number | null,
): QualityAdjustedClassification {
  const low = ocrConfidence !== null && ocrConfidence < LOW_OCR_CONFIDENCE;
  return {
    ...result,
    confidence: low ? 'low' : result.confidence,
    typeUnverified: ocrConfidence !== null,
    dateUnverified: ocrConfidence !== null,
    subjectUnverified: ocrConfidence !== null,
    ocrLowConfidence: low,
  };
}
