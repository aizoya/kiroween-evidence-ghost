import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { extractDate, extractSubject, SUBJECT_STOP_LIST } from '../fields.js';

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

describe('extractSubject properties', () => {
  const stopOrMonth = fc.constantFrom(...SUBJECT_STOP_LIST).chain(w =>
    fc.constantFrom(w, w.toUpperCase(), w[0].toUpperCase() + w.slice(1)),
  );
  const label = fc.constantFrom('Name', 'Applicant', 'Claimant', 'Re', 'Subject', 'Property address', 'Заявник', 'Тема');

  it('never returns a month name or stop-list string for arbitrary text', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), t => {
        const s = extractSubject(t);
        if (s !== null) expect(SUBJECT_STOP_LIST).not.toContain(s.toLowerCase());
      }),
      { numRuns: 500 },
    );
  });

  it('returns null when the only labelled value is a month name or stop-list string', () => {
    fc.assert(
      fc.property(filler, label, stopOrMonth, filler, (before, l, bad, after) => {
        const text = `${before}\n${l}: ${bad}\n${after}`;
        expect(extractSubject(text)).toBeNull();
      }),
      { numRuns: 500 },
    );
  });

  it('never returns a month name when labelled values are mixed with other text', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(label, fc.string({ maxLength: 20 })), { maxLength: 4 }), pairs => {
        const text = pairs.map(([l, v]) => `${l}: ${v}`).join('\n');
        const s = extractSubject(text);
        if (s !== null) {
          expect(SUBJECT_STOP_LIST).not.toContain(s.toLowerCase());
          expect(s.length).toBeLessThanOrEqual(60);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('returns a clean labelled value unchanged', () => {
    const word = fc
      .array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 3, maxLength: 12 })
      .map(a => a.join(''))
      .filter(w => !SUBJECT_STOP_LIST.includes(w));
    fc.assert(
      fc.property(label, word, (l, w) => {
        expect(extractSubject(`${l}: ${w}\nrest of document`)).toBe(w);
      }),
      { numRuns: 300 },
    );
  });
});
