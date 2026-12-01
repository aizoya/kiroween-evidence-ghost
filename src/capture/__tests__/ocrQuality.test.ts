import { describe, it, expect } from 'vitest';
import { applyOcrQuality, LOW_OCR_CONFIDENCE } from '../ocrQuality.js';
import type { ClassificationResult } from '../../intake/classify.js';

// A classification as produced for the real FEMA fact sheet (see realDocsRegression.test.ts).
const high: ClassificationResult = {
  suggestedType: 'proof_of_occupancy',
  confidence: 'high',
  extractedDate: '2024-03-03',
  extractedSubject: 'Test Person',
  isGuidance: false,
};

describe('applyOcrQuality', () => {
  it('lowers confidence and marks date and subject unverified below the threshold', () => {
    const r = applyOcrQuality(high, LOW_OCR_CONFIDENCE - 0.1);
    expect(r.confidence).toBe('low');
    expect(r.dateUnverified).toBe(true);
    expect(r.subjectUnverified).toBe(true);
    expect(r.ocrLowConfidence).toBe(true);
  });

  it('keeps the extracted values, only flagging them', () => {
    const r = applyOcrQuality(high, 10);
    expect(r.extractedDate).toBe('2024-03-03');
    expect(r.extractedSubject).toBe('Test Person');
    expect(r.suggestedType).toBe('proof_of_occupancy');
  });

  it('leaves the confidence alone at or above the threshold, but still flags everything read from a scan', () => {
    // Task 08: this used to expect the date and subject NOT to be flagged at high confidence. A
    // confident scan can still be wrong or missing a part (docs/VALIDATION.md), so every value read
    // from a scan, the type included, needs the person's eye until it is edited or marked checked.
    const r = applyOcrQuality(high, LOW_OCR_CONFIDENCE);
    expect(r.confidence).toBe('high');
    expect(r.ocrLowConfidence).toBe(false);
    expect(r.typeUnverified).toBe(true);
    expect(r.dateUnverified).toBe(true);
    expect(r.subjectUnverified).toBe(true);
  });

  it('does nothing for text that was not scanned', () => {
    const r = applyOcrQuality(high, null);
    expect(r).toMatchObject({ confidence: 'high', dateUnverified: false, subjectUnverified: false, ocrLowConfidence: false });
  });

  it('never raises a low confidence', () => {
    expect(applyOcrQuality({ ...high, confidence: 'low' }, 99).confidence).toBe('low');
  });
});
