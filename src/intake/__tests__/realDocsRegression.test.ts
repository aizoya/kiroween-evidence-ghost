// @vitest-environment node
/**
 * Regression tests on the two real public FEMA PDFs in docs/samples/.
 *
 * Earlier behaviour (the bugs this guards against):
 *  - scenario PDF: typed insurance_document, subject "Malva  Age", date 2024-03-22
 *    (that date comes from "disasters declared on or after March 22, 2024")
 *  - 8 Tips PDF: subject "Decision  Release Date", date 2024-07-23 (the release date)
 *
 * Every quoted excerpt is first checked to exist in the extracted PDF text, so the
 * excerpts are provably from the real documents.
 */
import { describe, it, expect } from 'vitest';
import { resolve } from 'path';
import { classifyText } from '../classify.js';
import { extractDate, extractSubject, looksLikeGuidance } from '../fields.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { SAMPLES_DIR, extractPdfText } from './helpers/pdfNode.js';

const packResult = validateRulePack(femaPackRaw);
if (isValidationError(packResult)) throw new Error(packResult.message);
const femaPack = packResult;

const collapse = (s: string) => s.replace(/\s+/g, ' ');

const scenarioText = await extractPdfText(resolve(SAMPLES_DIR, 'fema_ia_decision_appeal_scenario.pdf'));
const tipsText = await extractPdfText(resolve(SAMPLES_DIR, 'fema_8_tips_appealing_decision.pdf'));

describe('fema_ia_decision_appeal_scenario.pdf', () => {
  const EXCERPTS = {
    profile: 'Name: Malva Age: 27 Location: Washington',
    heading: 'How to Appeal a Decision from FEMA',
    afterDate: 'disasters declared on or after March 22, 2024',
  };

  it('quoted excerpts come from the real PDF', () => {
    expect(scenarioText.length).toBeGreaterThan(200);
    for (const excerpt of Object.values(EXCERPTS)) {
      expect(collapse(scenarioText)).toContain(excerpt);
    }
  });

  it('subject is the labelled name, not "Malva Age"', () => {
    // The real extracted text separates fields with two or more spaces.
    expect(scenarioText.slice(0, 80)).toMatch(/^Name:\s{2,}Malva\s{2,}Age:/);
    expect(extractSubject(scenarioText.slice(0, 200))).toBe('Malva');
    expect(extractSubject(scenarioText)).toBe('Malva');
    expect(extractSubject(scenarioText)).not.toMatch(/Age/);
  });

  it('does not take "on or after March 22, 2024" as the document date', () => {
    expect(extractDate(EXCERPTS.afterDate)).toBeNull();
    expect(extractDate(scenarioText)).toBeNull();
  });

  it('is recognised as guidance and typed by its heading, not as insurance_document', () => {
    expect(looksLikeGuidance(scenarioText)).toBe(true);
    const result = classifyText(scenarioText, femaPack);
    expect(result.isGuidance).toBe(true);
    expect(result.suggestedType).toBe('appeal_support');
    expect(result.suggestedType).not.toBe('insurance_document');
    expect(result.confidence).toBe('low');
    expect(result.extractedDate).toBeNull();
  });
});

describe('fema_8_tips_appealing_decision.pdf', () => {
  const EXCERPTS = {
    title: '8 Tips for Appealing FEMA’s Decision Release Date: Jul 23, 2024',
    footer: 'Page printed at fema.gov/fact-sheet/8-tips-appealing-femas-decision 11/27/2026',
    insurance: 'Documents from your insurance company which show your policy coverage and/or settlement',
  };

  it('quoted excerpts come from the real PDF', () => {
    expect(tipsText.length).toBeGreaterThan(200);
    for (const excerpt of Object.values(EXCERPTS)) {
      expect(collapse(tipsText)).toContain(excerpt);
    }
  });

  it('subject is null, not the heading "Decision Release Date"', () => {
    expect(extractSubject(EXCERPTS.title)).toBeNull();
    expect(extractSubject(tipsText)).toBeNull();
  });

  it('suggests no date: the release date and the print date are not document dates', () => {
    expect(extractDate(EXCERPTS.title)).toBeNull();
    expect(extractDate(EXCERPTS.footer)).toBeNull();
    expect(extractDate(tipsText)).toBeNull();
  });

  it('is recognised as guidance and typed appeal_support with low confidence', () => {
    expect(looksLikeGuidance(tipsText)).toBe(true);
    const result = classifyText(tipsText, femaPack);
    expect(result.isGuidance).toBe(true);
    expect(result.suggestedType).toBe('appeal_support');
    expect(result.confidence).toBe('low');
    expect(result.extractedSubject).toBeNull();
    expect(result.extractedDate).toBeNull();
  });

  it('the insurance sentence alone does not make guidance an insurance_document', () => {
    const result = classifyText(`${EXCERPTS.title} ${EXCERPTS.insurance} ${EXCERPTS.footer}`, femaPack);
    expect(result.suggestedType).toBe('appeal_support');
  });
});
