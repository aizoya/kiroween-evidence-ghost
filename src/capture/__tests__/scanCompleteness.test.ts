// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { MIN_PAGE_CHARS, countLettersAndDigits, scanMayBeIncomplete } from '../scanCompleteness.js';

const text = (n: number) => 'a'.repeat(n);

describe('countLettersAndDigits', () => {
  it('counts letters and digits in any script and ignores spaces, punctuation and stray marks', () => {
    expect(countLettersAndDigits('Date: 24 лютого 2026.')).toBe(16); // Date (4) + 24 (2) + лютого (6) + 2026 (4)
    expect(countLettersAndDigits(' . , - ~ \n\n ')).toBe(0);
    expect(countLettersAndDigits('')).toBe(0);
  });
});

describe('scanMayBeIncomplete', () => {
  it('is false for a page with enough text and true just below the line', () => {
    expect(scanMayBeIncomplete([text(MIN_PAGE_CHARS)])).toBe(false);
    expect(scanMayBeIncomplete([text(MIN_PAGE_CHARS - 1)])).toBe(true);
  });

  it('is true when any one page is short, however long the others are', () => {
    expect(scanMayBeIncomplete([text(900), text(10), text(900)])).toBe(true);
    expect(scanMayBeIncomplete([text(900), text(900)])).toBe(false);
  });

  it('is true when no page text came back at all, or the page is blank', () => {
    expect(scanMayBeIncomplete([])).toBe(true);
    expect(scanMayBeIncomplete(['   \n  '])).toBe(true);
  });

  it('the threshold separates the 16 validation images: complete reads (188 to 252) from lost lines (27 to 65)', () => {
    // Letters-and-digits counts measured on the validation images (docs/VALIDATION.md, Task 05 run).
    const complete = [216, 216, 214, 209, 216, 229, 216, 217, 217, 188, 252, 217];
    const lostLines = [27, 51, 51, 65];
    for (const n of complete) expect(scanMayBeIncomplete([text(n)]), String(n)).toBe(false);
    for (const n of lostLines) expect(scanMayBeIncomplete([text(n)]), String(n)).toBe(true);
  });
});
