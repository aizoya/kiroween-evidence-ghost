import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { extractDate } from '../fields.js';

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_UK = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Format one calendar date in one of several printed styles. */
function format(style: number, y: number, m: number, d: number): string {
  switch (style) {
    case 0: return `${MONTHS_EN[m - 1]} ${d}, ${y}`;
    case 1: return `${MONTHS_EN[m - 1].slice(0, 3)} ${d}, ${y}`;
    case 2: return `${d} ${MONTHS_EN[m - 1]} ${y}`;
    case 3: return `${pad(m)}/${pad(d)}/${y}`;
    case 4: return `${y}-${pad(m)}-${pad(d)}`;
    case 5: return `${pad(d)}.${pad(m)}.${y}`;
    default: return `${d} ${MONTHS_UK[m - 1]} ${y}`;
  }
}

const filler = fc
  .array(fc.constantFrom(...'abcdefghijklmnop '.split('')), { maxLength: 40 })
  .map(a => a.join(''));

const PREFIXES = [
  'Release Date: ',
  'release date ',
  'Page printed at fema.gov/fact-sheet/x   ',
  'printed on ',
  'disasters declared on or after ',
  'Дата публікації: ',
];

describe('extractDate properties', () => {
  it('never returns a date that appears only after a release/print phrase', () => {
    fc.assert(
      fc.property(
        filler,
        fc.constantFrom(...PREFIXES),
        fc.integer({ min: 1990, max: 2040 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 0, max: 6 }),
        filler,
        (before, prefix, y, m, d, style, after) => {
          const iso = `${y}-${pad(m)}-${pad(d)}`;
          const text = `${before}${prefix}${format(style, y, m, d)} ${after}`;
          expect(extractDate(text)).not.toBe(iso);
          expect(extractDate(text, { allowUnlabelled: false })).not.toBe(iso);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('returns the labelled date in every format, regardless of surrounding filler', () => {
    fc.assert(
      fc.property(
        filler,
        fc.integer({ min: 1990, max: 2040 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 0, max: 6 }),
        filler,
        (before, y, m, d, style, after) => {
          const iso = `${y}-${pad(m)}-${pad(d)}`;
          const text = `${before} Date of decision: ${format(style, y, m, d)} ${after}`;
          expect(extractDate(text)).toBe(iso);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('is deterministic', () => {
    fc.assert(
      fc.property(fc.string(), t => {
        expect(extractDate(t)).toBe(extractDate(t));
      }),
    );
  });
});
