// @vitest-environment node
/**
 * Task 10 E2 (Franklyn's real-phone test): a decision letter whose date was not read showed
 * today's date and started a 60-day window from today. A date that was not read must never
 * become the document's date.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import { buildReport } from '../buildReport.js';
import { decisionLetterFromClaim } from '../appeal.js';
import { makeEvidenceItem } from '../evidenceItem.js';
import { parseImport, serializeState } from '../transfer.js';
import type { ClaimFile, EvaluationResult, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };

const fema: RulePack = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();
const TODAY = '2026-12-01';
const letterNoDate = makeEvidenceItem({ sourceName: 'court-photo.jpg', type: 'decision_letter', date: '', subject: '', today: TODAY, typeUnverified: true });
const claim = (evidence = [letterNoDate]): ClaimFile => ({ claimType: 'fema-individual-assistance', evidence });

describe('a date that was not read', () => {
  it('is recorded as not read; the stored date is only the day it was added', () => {
    expect(letterNoDate.dateNotRead).toBe(true);
    expect(letterNoDate.date).toBe(TODAY);
    expect(letterNoDate.unverified).toContain('date');
  });

  it('a date that was read or typed is not marked "not read"', () => {
    expect(makeEvidenceItem({ sourceName: 'x', type: 'decision_letter', date: '2026-11-20', subject: '', today: TODAY }).dateNotRead).toBeUndefined();
  });

  it('never starts or ends a window: a letter added today with no date is not "past its window" 70 days later', () => {
    const later = evaluate(claim(), fema, '2027-02-09') as EvaluationResult;
    expect(later.staleItems).toEqual([]);
    // The same letter with a real date that long ago would be past its window.
    const dated = { ...letterNoDate, dateNotRead: undefined, date: TODAY };
    expect((evaluate(claim([dated]), fema, '2027-02-09') as EvaluationResult).staleItems.length).toBe(1);
  });

  it('is never offered as the decision letter date for the appeal window', () => {
    expect(decisionLetterFromClaim(claim(), fema)).toBeNull();
  });

  it('the report says "date not read" for it and never shows the stand-in date', () => {
    const r = evaluate(claim(), fema, TODAY) as EvaluationResult;
    const report = buildReport(claim(), fema, r);
    const doc = report.requirements.find(x => x.requiredType === 'decision_letter')!.documents[0];
    expect(doc.dateNotRead).toBe(true);
    // the requirement is found but rests on an unchecked value, not "found with no problem"
    expect(report.summary.present).toBe(0);
  });

  it('survives export and import', () => {
    const text = serializeState({ rulePackId: fema.id, rulePackVersion: fema.version, claimFile: claim(), appeal: { applicationNumber: '', disasterNumber: '', decisionLetterDate: '', pages: null } }, { savedAt: TODAY });
    const back = parseImport(text, [fema]);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.state.claimFile.evidence[0].dateNotRead).toBe(true);
  });

  it('property: no item whose date was not read ever appears in staleItems, whatever the evaluation date', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3000 }), fc.boolean(), (days, alsoDated) => {
        const evalDate = new Date(Date.UTC(2026, 11, 1) + days * 86_400_000).toISOString().slice(0, 10);
        const evidence = alsoDated ? [letterNoDate, { ...letterNoDate, dateNotRead: undefined, source: 'real.pdf', date: '2026-01-01' }] : [letterNoDate];
        const r = evaluate(claim(evidence), fema, evalDate) as EvaluationResult;
        // The undated letter's stored date is TODAY; nothing with that date may be stale.
        expect(r.staleItems.filter(s => s.itemDate === TODAY)).toEqual([]);
        // The real, old letter still is, once its window has passed.
        if (alsoDated && evalDate > '2026-03-02') expect(r.staleItems.map(s => s.itemDate)).toEqual(['2026-01-01']);
      }),
      { numRuns: 200 },
    );
  });
});

describe('a scan that could not be read', () => {
  const unreadable = makeEvidenceItem({ sourceName: 'shadow.jpg', type: 'proof_of_ownership', date: '', subject: '', today: TODAY, unreadable: true });
  it('is recorded on the item and counted in the report, and its requirement is not "missing"', () => {
    expect(unreadable.unreadable).toBe(true);
    const c = claim([unreadable]);
    const report = buildReport(c, fema, evaluate(c, fema, TODAY) as EvaluationResult);
    expect(report.unreadableCount).toBe(1);
    const req = report.requirements.find(x => x.requiredType === 'proof_of_ownership')!;
    expect(req.status).toBe('present');
    expect(req.documents[0].unreadable).toBe(true);
  });
  it('a readable item is not counted', () => {
    const c = claim([makeEvidenceItem({ sourceName: 'deed.pdf', type: 'proof_of_ownership', date: '2026-01-01', subject: 'x', today: TODAY })]);
    expect(buildReport(c, fema, evaluate(c, fema, TODAY) as EvaluationResult).unreadableCount).toBe(0);
  });
});
