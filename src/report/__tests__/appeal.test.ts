// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  checkId,
  defaultAppealPages,
  appealPages,
  decisionLetterFromClaim,
  buildAppealSheet,
  MAX_APPEAL_PAGES,
  ID_MAX_LENGTH,
} from '../appeal.js';
import { buildReport } from '../buildReport.js';
import { EMPTY_APPEAL, type AppealInfo } from '../transfer.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { allRequired } from './helpers/allRequired.js';
import rd4uRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };
import { realClaim, EVAL_DATE } from './helpers/realClaim.js';

const asPack = (raw: unknown): RulePack => {
  const r = validateRulePack(raw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
};
const fema = asPack(allRequired(femaRaw));
const rd4u = asPack(rd4uRaw);

const item = (type: string, date = '2026-11-01', extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  type, date, source: `${type}.pdf`, subject: 'x', ...extra,
});
const claimOf = (evidence: EvidenceItem[]): ClaimFile => ({ claimType: 'fema-individual-assistance', evidence });
const sheetFor = (claim: ClaimFile, appeal: AppealInfo = EMPTY_APPEAL, pack = fema) =>
  buildAppealSheet(claim, pack, evaluate(claim, pack, EVAL_DATE) as EvaluationResult, appeal);

describe('checkId (a loose check)', () => {
  // TEST INPUT: made-up values in plausible shapes, not real numbers.
  it('accepts letters, digits, hyphens, spaces and slashes', () => {
    for (const v of ['123456789', 'TEST-0001', 'DR-0000', '0000-DR', 'WA 0000/1', 'a']) {
      expect(checkId(v)).toEqual({ value: v, state: 'ok' });
    }
  });

  it('trims and collapses spaces', () => {
    expect(checkId('  TEST   0001 ')).toEqual({ value: 'TEST 0001', state: 'ok' });
  });

  it('empty is its own state, so the sheet can print a blank to fill in', () => {
    expect(checkId('')).toEqual({ value: '', state: 'empty' });
    expect(checkId('   \t ')).toEqual({ value: '', state: 'empty' });
  });

  it('warns about unusual characters and long values, without refusing them', () => {
    for (const v of ['TEST#1', 'TEST_1', '(TEST)', 'номер 1', 'a.b', '12,34', 'x'.repeat(ID_MAX_LENGTH + 1)]) {
      expect(checkId(v).state).toBe('unusual');
    }
    expect(checkId('x'.repeat(ID_MAX_LENGTH)).state).toBe('ok');
    expect(checkId('TEST#1').value).toBe('TEST#1'); // the value is kept as typed
  });
});

describe('pages', () => {
  it('defaults to the total of the document pages, counting a document with no count as one', () => {
    expect(defaultAppealPages(claimOf([]))).toBe(1);
    expect(defaultAppealPages(claimOf([item('a', '2026-01-01', { pageCount: 3 }), item('b'), item('c', '2026-01-01', { pageCount: 2 })]))).toBe(6);
  });

  it('is capped at 200 and uses the user number when there is one', () => {
    expect(defaultAppealPages(claimOf([item('a', '2026-01-01', { pageCount: 9000 })]))).toBe(MAX_APPEAL_PAGES);
    const claim = claimOf([item('a', '2026-01-01', { pageCount: 3 })]);
    expect(appealPages({ ...EMPTY_APPEAL, pages: 7 }, claim)).toBe(7);
    expect(appealPages({ ...EMPTY_APPEAL, pages: null }, claim)).toBe(3);
    expect(appealPages({ ...EMPTY_APPEAL, pages: 500 }, claim)).toBe(MAX_APPEAL_PAGES);
    expect(appealPages({ ...EMPTY_APPEAL, pages: 0 }, claim)).toBe(1);
  });
});

describe('the sheet', () => {
  it('has one stamp per page, numbered 1 to N', () => {
    const s = sheetFor(claimOf([]), { ...EMPTY_APPEAL, pages: 4 });
    expect(s.stamps).toEqual([1, 2, 3, 4].map(n => ({ n, total: 4 })));
    expect(s.totalPages).toBe(4);
  });

  it('carries the numbers with their check state', () => {
    const s = sheetFor(claimOf([]), { ...EMPTY_APPEAL, applicationNumber: ' TEST-APP-0001 ', disasterNumber: '' });
    expect(s.application).toEqual({ value: 'TEST-APP-0001', state: 'ok' });
    expect(s.disaster.state).toBe('empty');
  });

  it('the checklist has one line per rule, found or missing, with the file names', () => {
    const claim = claimOf([
      item('proof_of_identity', '2026-05-01', { source: 'id-front.jpg' }),
      item('proof_of_identity', '2026-05-02', { source: 'id-back.jpg' }),
      item('decision_letter', '2026-11-01', { source: 'letter.pdf' }),
    ]);
    const s = sheetFor(claim);
    expect(s.checklist.map(l => l.ruleId)).toEqual(fema.rules.map(r => r.id));
    expect(s.checklist.find(l => l.ruleId === 'fema-04')).toMatchObject({ state: 'found', documents: ['id-front.jpg', 'id-back.jpg'] });
    expect(s.checklist.find(l => l.ruleId === 'fema-07')).toMatchObject({ state: 'found', documents: ['letter.pdf'] });
    expect(s.checklist.find(l => l.ruleId === 'fema-01')).toMatchObject({ state: 'missing', documents: [] });
  });

  it('a document past its window or in conflict still counts as found', () => {
    const s = sheetFor(claimOf([item('decision_letter', '2026-01-01')]));
    expect(s.checklist.find(l => l.ruleId === 'fema-07')?.state).toBe('found');
  });

  it('the checklist always agrees with the report', () => {
    const claim = claimOf([item('proof_of_ownership'), item('proof_of_occupancy'), item('insurance_document')]);
    const result = evaluate(claim, fema, EVAL_DATE) as EvaluationResult;
    const report = buildReport(claim, fema, result);
    const sheet = buildAppealSheet(claim, fema, result, EMPTY_APPEAL);
    sheet.checklist.forEach((line, i) => {
      expect(line.state === 'missing').toBe(report.requirements[i].status === 'missing');
    });
  });
});

describe('deadline on the sheet', () => {
  it('shows the window for the date the user entered, from the pack data', () => {
    const s = sheetFor(claimOf([]), { ...EMPTY_APPEAL, decisionLetterDate: '2026-01-01' });
    expect(s.window).toMatchObject({ days: 60, lastDay: '2026-03-02' });
  });

  it('shows nothing until a date is entered, and nothing for a pack without the rule', () => {
    expect(sheetFor(claimOf([])).window).toBeNull();
    expect(sheetFor(claimOf([]), { ...EMPTY_APPEAL, decisionLetterDate: '2026-01-01' }, rd4u).window).toBeNull();
    expect(sheetFor(claimOf([]), { ...EMPTY_APPEAL, decisionLetterDate: '2026-02-30' }).window).toBeNull();
  });

  it('offers, but never applies, the date of a decision-letter document', () => {
    const claim = claimOf([item('decision_letter', '2026-10-01', { source: 'old.pdf' }), item('decision_letter', '2026-11-01', { source: 'new.pdf' })]);
    expect(decisionLetterFromClaim(claim, fema)).toEqual({ date: '2026-11-01', source: 'new.pdf' });
    expect(decisionLetterFromClaim(claimOf([]), fema)).toBeNull();
    expect(decisionLetterFromClaim(claim, rd4u)).toBeNull();
    expect(sheetFor(claim).window).toBeNull(); // nothing entered yet
  });
});

describe('with the two real FEMA PDFs', async () => {
  const { claim, documents } = await realClaim(fema);

  it('stamps every page of the real documents, numbered 1 to the total', () => {
    const total = documents.reduce((n, d) => n + d.pageCount, 0);
    const s = sheetFor(claim, { ...EMPTY_APPEAL, applicationNumber: 'TEST-APP-0001', disasterNumber: 'TEST-DR-0001' });
    expect(s.totalPages).toBe(total);
    expect(s.totalPages).toBeGreaterThanOrEqual(3);
    expect(s.stamps.map(x => x.n)).toEqual(Array.from({ length: total }, (_, i) => i + 1));
    expect(s.stamps.every(x => x.total === total)).toBe(true);
  });

  it('the checklist finds the appeal-support line and misses the rest', () => {
    const s = sheetFor(claim);
    expect(s.checklist.filter(l => l.state === 'found').map(l => l.ruleId)).toEqual(['fema-06']);
    expect(s.checklist.find(l => l.ruleId === 'fema-06')?.documents.sort()).toEqual([
      'fema_8_tips_appealing_decision.pdf',
      'fema_ia_decision_appeal_scenario.pdf',
    ]);
  });
});

describe('appeal properties', () => {
  const evidenceArb = fc.array(
    fc.record({
      type: fc.constantFrom(...fema.rules.map(r => r.requiredType), 'other'),
      pageCount: fc.option(fc.integer({ min: 1, max: 60 }), { nil: undefined }),
    }),
    { maxLength: 10 },
  ).map(rows => rows.map(r => item(r.type, '2026-11-01', r.pageCount === undefined ? {} : { pageCount: r.pageCount })));

  it('stamps are numbered 1..N exactly, for any pages and any claim', () => {
    fc.assert(
      fc.property(evidenceArb, fc.option(fc.integer({ min: -5, max: 400 }), { nil: null }), (evidence, pages) => {
        const claim = claimOf(evidence);
        const s = sheetFor(claim, { ...EMPTY_APPEAL, pages });
        expect(s.totalPages).toBeGreaterThanOrEqual(1);
        expect(s.totalPages).toBeLessThanOrEqual(MAX_APPEAL_PAGES);
        expect(s.stamps).toHaveLength(s.totalPages);
        s.stamps.forEach((stamp, i) => expect(stamp).toEqual({ n: i + 1, total: s.totalPages }));
      }),
      { numRuns: 300 },
    );
  });

  it('checkId is idempotent, and a clean value of normal length is never unusual', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), raw => {
        const once = checkId(raw);
        expect(checkId(once.value)).toEqual(once);
      }),
      { numRuns: 300 },
    );
    const alphabet = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-/'];
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...alphabet), { minLength: 1, maxLength: ID_MAX_LENGTH }), chars => {
        expect(checkId(chars.join('')).state).toBe('ok');
      }),
      { numRuns: 200 },
    );
  });

  it('any character outside the loose alphabet makes it unusual', () => {
    fc.assert(
      fc.property(fc.constantFrom('#', '_', '.', ',', '(', ')', '@', 'ї', '№', '"'), fc.string({ maxLength: 5 }), (bad, rest) => {
        expect(checkId(`A${bad}${rest}`).state).toBe('unusual');
      }),
      { numRuns: 100 },
    );
  });
});
