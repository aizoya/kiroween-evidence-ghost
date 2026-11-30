// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { evaluate, validateRulePack } from '../../engine/index.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { isValidationError } from '../../engine/validate.js';

import { buildReport } from '../../report/buildReport.js';
import { buildAppealSheet } from '../../report/appeal.js';
import { serializeState, parseImport } from '../../report/transfer.js';
import { buildSampleItems, sampleAppeal, sampleTexts } from '../sampleStory.js';
import { hasSample, isSampleItem, SAMPLE_PREFIX } from '../marker.js';

const femaPack = validateRulePack(femaRaw) as import('../../engine/types.js').RulePack;
const TODAY = '2026-03-10';
const pdfText = 'Release Date: Jul 23, 2024 You may appeal any decision by FEMA regarding your application. 8 Tips for Appealing FEMA’s Decision';

describe('the sample story', () => {
  const items = buildSampleItems(TODAY, femaPack, { text: pdfText, pageCount: 3 });
  const claim = { claimType: 'fema-individual-assistance', evidence: items };

  it('marks every document and says on each one that it is invented', () => {
    expect(items.every(isSampleItem)).toBe(true);
    for (const t of sampleTexts(TODAY)) {
      expect(t.sourceName.startsWith(SAMPLE_PREFIX)).toBe(true);
      expect(t.text).toContain('SAMPLE - invented for the demo');
    }
    expect(hasSample(claim)).toBe(true);
    expect(hasSample({ evidence: [{ type: 'x', date: TODAY, source: 'bill.pdf', subject: 'x' }] })).toBe(false);
  });

  it('is read by the real classifier into the types the rule pack asks for', () => {
    const types = items.map(i => i.type);
    expect(types).toEqual(expect.arrayContaining(['decision_letter', 'proof_of_occupancy', 'insurance_document']));
  });

  it('dates the decision letter 14 days before today, so the appeal window is open', () => {
    const letter = items.find(i => i.type === 'decision_letter')!;
    expect(letter.date).toBe('2026-02-24');
    expect(sampleAppeal(TODAY).decisionLetterDate).toBe('2026-02-24');
  });

  it('holds no real person data: invented names and numbers only', () => {
    const all = sampleTexts(TODAY).map(t => t.text).join('\n') + JSON.stringify(sampleAppeal(TODAY));
    expect(all).toContain('Sample Applicant');
    expect(all).not.toMatch(/\b\d{3}-\d{2}-\d{4}\b/); // no social-security-shaped numbers
    expect(all).not.toMatch(/@/);
    expect(sampleAppeal(TODAY).applicationNumber).toMatch(/^SAMPLE/);
  });

  it('evaluates, reports, and builds an appeal sheet without errors', () => {
    const result = evaluate(claim, femaPack, TODAY);
    expect(isValidationError(result)).toBe(false);
    if (isValidationError(result)) return;
    const report = buildReport(claim, femaPack, result);
    expect(report.sample).toBe(true);
    const sheet = buildAppealSheet(claim, femaPack, result, sampleAppeal(TODAY));
    expect(sheet.application.value).toBe('SAMPLE-0001');
    expect(sheet.window?.lastDay).toBe('2026-04-25');
  });

  it('is labelled in an exported file, and a real file is not', () => {
    const state = { rulePackId: femaPack.id, rulePackVersion: femaPack.version, claimFile: claim, appeal: sampleAppeal(TODAY) };
    const text = serializeState(state, { savedAt: TODAY });
    expect(JSON.parse(text).sample).toBe(true);
    expect(text).toContain(SAMPLE_PREFIX);
    expect(parseImport(text, [femaPack]).ok).toBe(true);
    const real = serializeState({ ...state, claimFile: { claimType: claim.claimType, evidence: [{ type: 'x', date: TODAY, source: 'bill.pdf', subject: 'x' }] } }, { savedAt: TODAY });
    expect('sample' in JSON.parse(real)).toBe(false);
  });

  it('uses the real public PDF that is in docs/samples', () => {
    const bytes = readFileSync(resolve(__dirname, '../../../docs/samples/fema_8_tips_appealing_decision.pdf'));
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
