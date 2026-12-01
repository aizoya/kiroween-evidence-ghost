// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { summarize } from '../../../scripts/write-validation-summary.mjs';
import { SCAN_ACCURACY, scanAccuracyLine } from '../scanAccuracy.js';
import { en } from '../../ui/i18n/en.js';
import { uk } from '../../ui/i18n/uk.js';

const ROOT = resolve(__dirname, '../../..');
const rows = JSON.parse(readFileSync(resolve(ROOT, 'docs/validation-data/real-docs-final.json'), 'utf8')) as unknown[];

describe('the scan accuracy shown in the app', () => {
  it('summary.json is exactly what the measured rows give (nothing typed in by hand)', () => {
    const fromFile = JSON.parse(readFileSync(resolve(ROOT, 'docs/validation-data/summary.json'), 'utf8'));
    expect(fromFile).toEqual(summarize(rows));
    expect(SCAN_ACCURACY).toEqual(fromFile);
  });

  it('the line in the report and in the scan review uses those numbers, in both languages', () => {
    const s = SCAN_ACCURACY;
    const pct = Math.round((100 * s.fieldsRight) / s.fieldsScored);
    for (const line of [scanAccuracyLine(en.report.scanAccuracy), scanAccuracyLine(en.capture.scanAccuracy), scanAccuracyLine(uk.report.scanAccuracy), scanAccuracyLine(uk.capture.scanAccuracy)]) {
      expect(line).toContain(`${s.fieldsRight}`);
      expect(line).toContain(`${s.fieldsScored}`);
      expect(line).toContain(`${pct}%`);
      expect(line).not.toMatch(/\{\w+\}/);
    }
    expect(scanAccuracyLine(en.report.scanAccuracy)).toMatch(/not on a phone/);
  });

  it('a different measurement gives a different line (the numbers are not fixed in the text)', () => {
    expect(scanAccuracyLine(en.capture.scanAccuracy, { images: 1, pages: 1, fieldsScored: 4, fieldsRight: 1 })).toContain('1 of 4 fields read right (25%)');
  });
});
