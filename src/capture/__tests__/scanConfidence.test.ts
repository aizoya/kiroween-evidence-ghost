import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { scanQuality, scorePercent, valueConfidence, isWeakValue, weakestFirst, nonSpaceOffset } from '../scanConfidence.js';
import { wordsFromBlocks } from '../../ocr/ocr.js';
import { LOW_OCR_CONFIDENCE } from '../ocrQuality.js';

const w = (text: string, confidence: number) => ({ text, confidence });

describe('scan quality badge', () => {
  it('is "clear" at the low-confidence line and above, "weak" below it', () => {
    expect(scanQuality(LOW_OCR_CONFIDENCE)).toBe('clear');
    expect(scanQuality(96)).toBe('clear');
    expect(scanQuality(LOW_OCR_CONFIDENCE - 0.1)).toBe('weak');
    expect(scanQuality(0)).toBe('weak');
  });

  it('shows whole percentages inside 0..100', () => {
    expect(scorePercent(91.6)).toBe(92);
    expect(scorePercent(-3)).toBe(0);
    expect(scorePercent(140)).toBe(100);
  });
});

describe('the score behind a value', () => {
  const words = [w('Date', 95), w('of', 96), w('decision:', 90), w('February', 41), w('24,', 88), w('2026', 93)];

  it('is the lowest score among the words the value was read from', () => {
    expect(valueConfidence(words, 'February 24, 2026')).toBe(41);
    expect(valueConfidence(words, '24, 2026')).toBe(88);
  });

  it('ignores case and line breaks, and finds a value inside a word', () => {
    expect(valueConfidence(words, 'FEBRUARY\n24,')).toBe(41);
    expect(valueConfidence([w('Date:24/02/2026', 55)], '24/02/2026')).toBe(55);
  });

  it('matches whole words only, like the type and date are found', () => {
    const page = [w('Release', 30), w('date:', 90), w('lease', 92), w('11/2/2026', 20), w('1/2/2026', 85)];
    expect(valueConfidence(page, 'lease')).toBe(92);
    expect(valueConfidence(page, '1/2/2026')).toBe(85);
    expect(valueConfidence([w('entitled', 30)], 'title')).toBeNull();
    expect(valueConfidence([w('1/2/20261', 30)], '1/2/2026')).toBeNull();
  });

  it('scores the occurrence the value was located at, not an earlier one', () => {
    // "Subtitle: Property records\nTitle document": the type is located at the second line.
    const page = [w('Subtitle:', 95), w('Property', 96), w('records', 97), w('Title', 30), w('document', 94)];
    const text = 'Subtitle: Property records\nTitle document';
    expect(valueConfidence(page, 'Title', nonSpaceOffset(text, text.indexOf('Title')))).toBe(30);
    // The same word written twice: each place keeps its own score.
    const twice = [w('Title', 95), w('page.', 90), w('Title', 30), w('deed', 92)];
    const text2 = 'Title page.\n\nTitle   deed';
    expect(valueConfidence(twice, 'Title', nonSpaceOffset(text2, text2.lastIndexOf('Title')))).toBe(30);
    expect(valueConfidence(twice, 'Title', nonSpaceOffset(text2, 0))).toBe(95);
    // Text the person edited no longer lines up: the words are searched instead.
    expect(valueConfidence(twice, 'deed', 3)).toBe(92);
  });

  it('scores a keyword read from the start of a longer word by that word', () => {
    expect(valueConfidence([w('8', 90), w('Tips', 91), w('for', 93), w('Appealing', 44)], 'Appeal')).toBe(44);
    // A whole-word match still wins over the start of a longer word.
    expect(valueConfidence([w('Appealing', 44), w('appeal', 88)], 'Appeal')).toBe(88);
  });

  it('is null when the value is not among the scanned words, or there is nothing to look in', () => {
    expect(valueConfidence(words, 'March 3, 2026')).toBeNull();
    expect(valueConfidence(words, '   ')).toBeNull();
    expect(valueConfidence([], 'February')).toBeNull();
  });

  it('only a found score under the line is weak', () => {
    expect(isWeakValue(null)).toBe(false);
    expect(isWeakValue(undefined)).toBe(false);
    expect(isWeakValue(LOW_OCR_CONFIDENCE)).toBe(false);
    expect(isWeakValue(LOW_OCR_CONFIDENCE - 1)).toBe(true);
  });
});

describe('weak values first', () => {
  it('puts weak values on top, weakest first, and keeps the rest in order', () => {
    const rows = [
      { field: 'type', score: 95 },
      { field: 'date', score: 40 },
      { field: 'subject', score: null },
      { field: 'name', score: 20 },
    ];
    expect(weakestFirst(rows).map(r => r.field)).toEqual(['name', 'date', 'type', 'subject']);
  });

  it('property: same rows, weak ones before the others, others in their first order', () => {
    const score = fc.option(fc.double({ min: 0, max: 100, noNaN: true }), { nil: null });
    fc.assert(
      fc.property(fc.array(score, { maxLength: 8 }), scores => {
        const rows = scores.map((s, i) => ({ i, score: s }));
        const out = weakestFirst(rows);
        expect([...out].sort((a, b) => a.i - b.i)).toEqual(rows);
        const firstStrong = out.findIndex(r => !isWeakValue(r.score));
        if (firstStrong !== -1) expect(out.slice(firstStrong).every(r => !isWeakValue(r.score))).toBe(true);
        const strong = out.filter(r => !isWeakValue(r.score)).map(r => r.i);
        expect(strong).toEqual([...strong].sort((a, b) => a - b));
      }),
    );
  });
});

describe("tesseract's layout to words", () => {
  it('reads words in order and skips empty ones', () => {
    const blocks = [
      { paragraphs: [{ lines: [{ words: [{ text: 'Date', confidence: 90 }, { text: ' ', confidence: 10 }] }, { words: [{ text: '2026', confidence: 60 }] }] }] },
      { paragraphs: [] },
    ];
    expect(wordsFromBlocks(blocks)).toEqual([w('Date', 90), w('2026', 60)]);
    expect(wordsFromBlocks(null)).toEqual([]);
  });
});
