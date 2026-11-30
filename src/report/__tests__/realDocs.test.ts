// @vitest-environment node
/**
 * The report built from the two REAL public FEMA PDFs in docs/samples/, read with pdf.js
 * and classified as the app does. Sources: docs/samples/README.md.
 */
import { describe, it, expect } from 'vitest';
import { buildReport } from '../buildReport.js';
import { serializeState, parseImport, EMPTY_APPEAL, MAX_IMPORT_BYTES } from '../transfer.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { EvaluationResult } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { allRequired } from './helpers/allRequired.js';
import { realClaim, EVAL_DATE } from './helpers/realClaim.js';

const fema = (() => {
  const r = validateRulePack(allRequired(femaRaw));
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();

describe('report from the two real FEMA PDFs', async () => {
  const { claim, documents } = await realClaim(fema);
  const result = evaluate(claim, fema, EVAL_DATE) as EvaluationResult;
  const report = buildReport(claim, fema, result);

  it('reads both documents with their real page counts', () => {
    const tips = documents.find(d => d.file === 'fema_8_tips_appealing_decision.pdf')!;
    const scenario = documents.find(d => d.file === 'fema_ia_decision_appeal_scenario.pdf')!;
    expect(tips.pageCount).toBe(3); // "Page 1 of 3" is printed on the sheet
    expect(scenario.pageCount).toBeGreaterThanOrEqual(1);
    expect(tips.item.pageCount).toBe(3);
  });

  it('both are general guidance typed as appeal support, so the report says so', () => {
    const requirement = report.requirements.find(r => r.ruleId === 'fema-06')!;
    expect(requirement.status).toBe('present');
    expect(requirement.documents.map(d => d.source).sort()).toEqual([
      'fema_8_tips_appealing_decision.pdf',
      'fema_ia_decision_appeal_scenario.pdf',
    ]);
    expect(requirement.documents.every(d => d.guidance)).toBe(true);
  });

  it('every other requirement is missing, in pack order, and the file is not ready', () => {
    expect(report.requirements.map(r => r.ruleId)).toEqual(fema.rules.map(r => r.id));
    expect(report.requirements.filter(r => r.status === 'missing').map(r => r.ruleId)).toEqual([
      'fema-01', 'fema-02', 'fema-03', 'fema-04', 'fema-05', 'fema-07',
    ]);
    // The one found requirement rests on documents whose date was not found, so it is "found but not checked".
    expect(report.summary).toEqual({ total: 7, present: 0, presentUnchecked: 1, missing: 6, stale: 0, conflict: 0 });
    expect(report.ready).toBe(false);
    expect(report.missing).toHaveLength(6);
    expect(report.conditions).toHaveLength(6);
    expect(report.evaluatedOn).toBe(EVAL_DATE);
  });

  it('cites the public FEMA sources for the rules', () => {
    expect(report.sources.map(s => s.url)).toEqual([
      'https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision',
      'https://www.fema.gov/print/pdf/node/696902',
    ]);
  });

  it('exports and imports back to the same claim, with the same status', () => {
    const state = {
      rulePackId: fema.id,
      rulePackVersion: fema.version,
      claimFile: claim,
      appeal: { ...EMPTY_APPEAL },
    };
    const text = serializeState(state, { savedAt: EVAL_DATE, results: result });
    const back = parseImport(text, [{ id: fema.id, version: fema.version }]);
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.state.claimFile).toEqual(claim);
      expect(evaluate(back.state.claimFile, fema, EVAL_DATE)).toEqual(result);
    }
    // The page counts and guidance flags read from the real PDFs survive the trip.
    const file = JSON.parse(text);
    expect(file.claimFile.evidence.map((e: any) => e.pageCount).sort()).toEqual(
      documents.map(d => d.pageCount).sort(),
    );
    expect(file.claimFile.evidence.every((e: any) => e.guidance === true)).toBe(true);
    expect(text.length).toBeLessThan(MAX_IMPORT_BYTES);
  });

  it('no date is made up: the documents carry the as-of date the app falls back to', () => {
    // Neither real document has a document date, so the app uses today's date and the
    // user is expected to check it. The classifier found no date to offer.
    expect(documents.every(d => d.classification.extractedDate === null)).toBe(true);
    expect(claim.evidence.every(e => e.date === EVAL_DATE)).toBe(true);
    // ...and the item says so, so the report can say "date not checked".
    expect(claim.evidence.every(e => e.unverified?.includes('date'))).toBe(true);
    expect(report.requirements.find(r => r.ruleId === 'fema-06')!.documents.every(d => d.unverified.includes('date'))).toBe(true);
  });
});
