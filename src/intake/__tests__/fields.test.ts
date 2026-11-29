import { describe, it, expect } from 'vitest';
import { extractDate } from '../fields.js';

describe('extractDate', () => {
  it('prefers a labelled decision date over an earlier unlabelled date', () => {
    const text = 'Received 01/05/2024. Date of decision: March 3, 2024. Thank you.';
    expect(extractDate(text)).toBe('2024-03-03');
  });

  it('accepts the label variants Dated, Decision date, Date of letter', () => {
    expect(extractDate('Dated: 7 May 2023')).toBe('2023-05-07');
    expect(extractDate('Decision date: 2023-05-08')).toBe('2023-05-08');
    expect(extractDate('Date of letter: May 9, 2023')).toBe('2023-05-09');
  });

  it('ignores a date after "Release Date"', () => {
    expect(extractDate('8 Tips for Appealing  Release Date: Jul 23, 2024  You may appeal')).toBeNull();
  });

  it('ignores a date after "Page printed at"', () => {
    expect(extractDate('Page 1 of 3 Page printed at fema.gov/fact-sheet/x   11/27/2026')).toBeNull();
  });

  it('ignores a date after "on or after"', () => {
    expect(extractDate('disasters declared on or after March 22, 2024. If you live')).toBeNull();
  });

  it('a printed footer date does not hide the document date', () => {
    const text = 'Release Date: Jul 23, 2024 ... Dated: 5 May 2020 ... Page printed at x 11/27/2026';
    expect(extractDate(text)).toBe('2020-05-05');
  });

  it('accepts a single unlabelled date when allowed', () => {
    expect(extractDate('Payment received on 01/15/2024 for services')).toBe('2024-01-15');
  });

  it('returns null for a single unlabelled date when not allowed', () => {
    expect(extractDate('Payment received on 01/15/2024', { allowUnlabelled: false })).toBeNull();
  });

  it('returns null when two different unlabelled dates make it ambiguous', () => {
    expect(extractDate('Opened 01/15/2024 and closed 02/20/2024')).toBeNull();
  });

  it('treats the same date repeated as one date', () => {
    expect(extractDate('Opened 01/15/2024, confirmed 01/15/2024')).toBe('2024-01-15');
  });

  it('parses Ukrainian dates', () => {
    expect(extractDate('Акт складено 22 березня 2024 року')).toBe('2024-03-22');
    expect(extractDate('Акт складено 22.03.2024')).toBe('2024-03-22');
  });

  it('recognises the Ukrainian label Дата and a trailing р.', () => {
    expect(extractDate('Лист. Дата: 5 травня 2023 р. Інше число 01/02/2020')).toBe('2023-05-05');
  });

  it('ignores a Ukrainian publication date', () => {
    expect(extractDate('Дата публікації: 5 травня 2023')).toBeNull();
  });

  it('rejects impossible dates', () => {
    expect(extractDate('Dated: 13/45/2024')).toBeNull();
    expect(extractDate('Dated: 31 April 2024')).toBeNull();
    expect(extractDate('Dated: 2023-02-30')).toBeNull();
  });

  it('returns null for text with no date', () => {
    expect(extractDate('no dates in here at all')).toBeNull();
  });
});
