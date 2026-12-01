// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { lineAround, locateValue, valueSources, MAX_CONTEXT } from '../sourceLine.js';

const SCAN = 'SAMPLE - invented\nDecision letter\nRe: Sample decision letter\nName: Sample Applicant\nDate of decision: February 24, 2026\nThis invented letter stands in.';

describe('valueSources', () => {
  it('finds the line each value came from and marks the words', () => {
    const s = valueSources(SCAN, { type: 'decision_letter', date: '2026-02-24', subject: 'Sample decision letter' });
    expect(s.date).toEqual({ before: 'Date of decision: ', match: 'February 24, 2026', after: '' });
    expect(s.subject).toEqual({ before: 'Re: ', match: 'Sample decision letter', after: '' });
    expect(s.type?.match.toLowerCase()).toBe('decision letter');
  });

  it('says "not located" (null) when a value is not in the text, and for empty values', () => {
    const s = valueSources(SCAN, { type: 'proof_of_identity', date: '2030-01-01', subject: 'Nobody' });
    expect(s).toEqual({ type: null, date: null, subject: null });
    expect(valueSources(SCAN, { type: '', date: '', subject: '' })).toEqual({ type: null, date: null, subject: null });
  });

  it('finds a date written another way (US numbers, Ukrainian month)', () => {
    expect(valueSources('Dated 02/24/2026 here', { type: '', date: '2026-02-24', subject: '' }).date?.match).toBe('02/24/2026');
    expect(valueSources('Дата рішення: 24 лютого 2026', { type: '', date: '2026-02-24', subject: '' }).date?.match).toBe('24 лютого 2026');
  });
});

describe('lineAround and locateValue', () => {
  it('keeps to one line and cuts long context with an ellipsis', () => {
    const long = `${'x'.repeat(100)}MATCH${'y'.repeat(100)}\nnext line`;
    const at = long.indexOf('MATCH');
    const l = lineAround(long, at, at + 5);
    expect(l.match).toBe('MATCH');
    expect(l.before.startsWith('…')).toBe(true);
    expect(l.after.endsWith('…')).toBe(true);
    expect(l.before.length).toBeLessThanOrEqual(MAX_CONTEXT + 1);
    expect(l.after).not.toContain('next');
  });
  it('matches a value ignoring case and extra spaces, and nothing for an empty value', () => {
    expect(locateValue('Name:  sample   APPLICANT', 'Sample Applicant')).toEqual({ start: 7, end: 25 });
    expect(locateValue('abc', '  ')).toBeNull();
    expect(locateValue('a (b) c', '(b)')).toEqual({ start: 2, end: 5 });
  });
});
