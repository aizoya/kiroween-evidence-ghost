/**
 * The measured scan accuracy, as shown to the person in the scan review and the report. It is read
 * from docs/validation-data/summary.json, which scripts/write-validation-summary.mjs computes from the
 * measured rows; summary.test.ts fails if the two disagree. Nothing here is typed in by hand.
 */
import summary from '../../docs/validation-data/summary.json' with { type: 'json' };
import { fill } from '../ui/i18n/fill.js';

export interface ScanAccuracy {
  images: number;
  pages: number;
  fieldsScored: number;
  fieldsRight: number;
}

export const SCAN_ACCURACY: ScanAccuracy = summary;

/** The sentence, from a template with {right}, {total}, {pct}, {images} and {pages}. */
export function scanAccuracyLine(template: string, a: ScanAccuracy = SCAN_ACCURACY): string {
  return fill(template, {
    right: a.fieldsRight,
    total: a.fieldsScored,
    pct: Math.round((100 * a.fieldsRight) / a.fieldsScored),
    images: a.images,
    pages: a.pages,
  });
}
