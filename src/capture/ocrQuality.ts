import type { ClassificationResult } from '../intake/classify.js';

/** Mean OCR confidence (0..100) below this is treated as low quality. */
export const LOW_OCR_CONFIDENCE = 70;

export interface QualityAdjustedClassification extends ClassificationResult {
  /** True when the text came from a low-confidence scan: check the date. */
  dateUnverified: boolean;
  /** True when the text came from a low-confidence scan: check the subject. */
  subjectUnverified: boolean;
  /** True when OCR confidence was below LOW_OCR_CONFIDENCE. */
  ocrLowConfidence: boolean;
}

/**
 * Lower the classification confidence and mark date and subject unverified when
 * OCR confidence is low. `ocrConfidence` is null for text that was not scanned.
 */
export function applyOcrQuality(
  result: ClassificationResult,
  ocrConfidence: number | null,
): QualityAdjustedClassification {
  const low = ocrConfidence !== null && ocrConfidence < LOW_OCR_CONFIDENCE;
  return {
    ...result,
    confidence: low ? 'low' : result.confidence,
    dateUnverified: low,
    subjectUnverified: low,
    ocrLowConfidence: low,
  };
}
