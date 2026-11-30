import { describe, it, expect } from 'vitest';
import { extractDate, extractSubject } from '../fields.js';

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

describe('extractSubject', () => {
  it('takes the labelled Name value and stops at the next field', () => {
    expect(extractSubject('Name:   Malva  Age:   27  Location:   Washington')).toBe('Malva');
  });

  it('keeps a multi-word labelled value', () => {
    expect(extractSubject('Applicant: Test Person One\nRe: roof damage')).toBe('Test Person One');
  });

  it('accepts Re, Subject, Claimant and Property address labels', () => {
    expect(extractSubject('Re: Claim for roof repair')).toBe('Claim for roof repair');
    expect(extractSubject('Subject: Test Person')).toBe('Test Person');
    expect(extractSubject('Claimant: Test Person')).toBe('Test Person');
    expect(extractSubject('Property address: 1 Example Street')).toBe('1 Example Street');
  });

  it('returns null for a heading with no label', () => {
    expect(extractSubject('8 Tips for Appealing FEMA’s Decision  Release Date: Jul 23, 2024')).toBeNull();
  });

  it('returns null for unlabelled Title Case text', () => {
    expect(extractSubject('Test Person went to Example City on Monday')).toBeNull();
  });

  it('rejects month names and placeholders', () => {
    expect(extractSubject('Name: January')).toBeNull();
    expect(extractSubject('Name: Yes')).toBeNull();
    expect(extractSubject('Name: N/A')).toBeNull();
    expect(extractSubject('Name: 12345')).toBeNull();
    expect(extractSubject('Name: Release Date')).toBeNull();
  });

  it('returns null rather than a run of fields when fields are separated by single spaces', () => {
    expect(extractSubject('Name: Malva Age: 27 Location: Washington')).toBeNull();
  });

  it('does not match a label inside a word', () => {
    expect(extractSubject('We are: Test Person')).toBeNull();
    expect(extractSubject('Rename: Test Person')).toBeNull();
  });

  it('accepts Ukrainian labels and values', () => {
    expect(extractSubject('Заявник: Тестенко Тест Тестович\nДата: 5 травня 2023')).toBe('Тестенко Тест Тестович');
    expect(extractSubject("Ім'я: Тест")).toBe('Тест');
  });

  it('ignores labels beyond the first 800 characters', () => {
    const text = `${'x'.repeat(900)}\nName: Test Person`;
    expect(extractSubject(text)).toBeNull();
  });

  it('rejects values longer than 6 words or 60 characters', () => {
    expect(extractSubject('Name: one two three four five six seven')).toBeNull();
    expect(extractSubject(`Name: ${'a'.repeat(61)}`)).toBeNull();
  });
});
