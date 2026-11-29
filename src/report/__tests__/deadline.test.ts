// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { addDays, isCalendarDate, localToday } from '../dates.js';
import { appealWindow, anchorRule } from '../deadline.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { EvaluationResult, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import rd4uRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };

const asPack = (raw: unknown): RulePack => {
  const r = validateRulePack(raw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
};
const fema = asPack(femaRaw);
const rd4u = asPack(rd4uRaw);

describe('dates', () => {
  it('recognises real calendar dates only', () => {
    expect(isCalendarDate('2024-02-29')).toBe(true);
    expect(isCalendarDate('2023-02-29')).toBe(false);
    expect(isCalendarDate('2024-13-01')).toBe(false);
    expect(isCalendarDate('2024-04-31')).toBe(false);
    expect(isCalendarDate('2024-1-1')).toBe(false);
    expect(isCalendarDate('')).toBe(false);
    expect(isCalendarDate('0050-01-01')).toBe(false); // outside 1900 to 2100
    expect(isCalendarDate('2101-01-01')).toBe(false);
  });

  it('localToday reads the calendar on this device, not the UTC date', () => {
    // Dates built from local parts, so these hold in every time zone. A UTC-based "today" would
    // give the next or previous day for part of each day in zones away from UTC.
    expect(localToday(new Date(2026, 10, 27, 23, 59, 59))).toBe('2026-11-27');
    expect(localToday(new Date(2026, 10, 27, 0, 0, 0))).toBe('2026-11-27');
    expect(localToday(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
    expect(localToday(new Date(2024, 1, 29, 12))).toBe('2024-02-29');
    expect(isCalendarDate(localToday())).toBe(true);
  });

  it('adds days across month, year and leap-day boundaries', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2023-02-28', 1)).toBe('2023-03-01');
    expect(addDays('2023-12-31', 1)).toBe('2024-01-01');
    expect(addDays('2026-01-01', 60)).toBe('2026-03-02');
  });
});

describe('the deadline rule comes from the rule pack', () => {
  it('the FEMA pack marks its decision-letter rule, with 60 days from the data', () => {
    const rule = anchorRule(fema);
    expect(rule?.id).toBe('fema-07');
    expect(rule?.requiredType).toBe('decision_letter');
    expect(rule?.maxAgeDays).toBe(60);
  });

  it('gives the last day of the window from a letter date (same value the engine tests expect)', () => {
    const w = appealWindow(fema, '2026-01-01');
    expect(w).toMatchObject({
      ruleId: 'fema-07',
      anchorType: 'decision_letter',
      days: 60,
      letterDate: '2026-01-01',
      lastDay: '2026-03-02',
      sourceUrl: 'https://www.fema.gov/print/pdf/node/696902',
    });
  });

  it('shows no deadline helper for a pack without a deadline rule', () => {
    expect(anchorRule(rd4u)).toBeNull();
    expect(appealWindow(rd4u, '2026-01-01')).toBeNull();
  });

  it('follows the data: changing the pack changes the date and removing the flag removes the helper', () => {
    const shorter: RulePack = {
      ...fema,
      rules: fema.rules.map(r => (r.id === 'fema-07' ? { ...r, maxAgeDays: 30 } : r)),
    };
    expect(appealWindow(shorter, '2026-01-01')?.lastDay).toBe('2026-01-31');
    expect(appealWindow(shorter, '2026-01-01')?.days).toBe(30);

    const unmarked: RulePack = {
      ...fema,
      rules: fema.rules.map(r => (r.id === 'fema-07' ? { ...r, anchorsDeadline: undefined } : r)),
    };
    expect(appealWindow(unmarked, '2026-01-01')).toBeNull();
  });

  it('a flag without a day count is not a deadline rule', () => {
    const broken: RulePack = {
      ...fema,
      rules: fema.rules.map(r => (r.id === 'fema-07' ? { ...r, maxAgeDays: undefined } : r)),
    };
    expect(anchorRule(broken)).toBeNull();
  });

  it('returns null for an impossible or empty date', () => {
    for (const bad of ['', '2026-02-30', 'tomorrow', '2026-1-1', '01/01/2026']) {
      expect(appealWindow(fema, bad)).toBeNull();
    }
  });

  it('falls back to the pack source when the rule has none', () => {
    const noRuleSource: RulePack = {
      ...fema,
      sourceUrl: 'https://example.invalid/pack',
      rules: fema.rules.map(r => (r.id === 'fema-07' ? { ...r, sourceUrl: undefined } : r)),
    };
    expect(appealWindow(noRuleSource, '2026-01-01')?.sourceUrl).toBe('https://example.invalid/pack');
  });
});

describe('rule pack schema and the new flag', () => {
  it('accepts a boolean anchorsDeadline and rejects anything else', () => {
    const withFlag = (value: unknown) => ({
      ...femaRaw,
      rules: femaRaw.rules.map(r => (r.id === 'fema-07' ? { ...r, anchorsDeadline: value } : r)),
    });
    expect(isValidationError(validateRulePack(withFlag(true)))).toBe(false);
    expect(isValidationError(validateRulePack(withFlag(false)))).toBe(false);
    expect(isValidationError(validateRulePack(withFlag('yes')))).toBe(true);
    expect(isValidationError(validateRulePack(withFlag(1)))).toBe(true);
  });
});

describe('deadline properties', () => {
  const pad = (n: number) => String(n).padStart(2, '0');

  it('the date shown to the user always equals the date the engine calls expiry', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1990, max: 2090 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 1, max: 400 }),
        (y, m, d, days) => {
          const pack: RulePack = {
            id: 'p',
            version: '1',
            label: { en: 'p', uk: 'p' },
            rules: [
              {
                id: 'r1',
                requiredType: 'anchor_doc',
                maxAgeDays: days,
                anchorsDeadline: true,
                description: { en: 'a', uk: 'a' },
              },
            ],
          };
          const letterDate = `${y}-${pad(m)}-${pad(d)}`;
          const window = appealWindow(pack, letterDate);
          expect(window).not.toBeNull();

          const claim = {
            claimType: 't',
            evidence: [{ type: 'anchor_doc', date: letterDate, source: 's', subject: 's' }],
          };
          // Far in the future, so the engine reports the item as past its window.
          const result = evaluate(claim, pack, '2100-12-31') as EvaluationResult;
          expect(result.staleItems).toHaveLength(1);
          expect(window!.lastDay).toBe(result.staleItems[0].expiryDate);
          // And on the last day itself the engine still treats the item as inside the window.
          const onLastDay = evaluate(claim, pack, window!.lastDay) as EvaluationResult;
          expect(onLastDay.staleItems).toHaveLength(0);
        },
      ),
      { numRuns: 200 },
    );
  });
});
