// @vitest-environment node
/**
 * The printable report and appeal sheet, rendered to HTML from a claim built from the two REAL
 * public FEMA PDFs in docs/samples/ (read with pdf.js and classified as the app does).
 * Application and disaster numbers are made-up TEST INPUT, not real numbers.
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportView } from '../../ui/components/ReportView.js';
import { AppealHelper } from '../../ui/components/AppealHelper.js';
import { LangContext, type Lang } from '../../ui/context/LangContext.js';
import { buildReport } from '../buildReport.js';
import { EMPTY_APPEAL } from '../transfer.js';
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

const { claim, documents } = await realClaim(fema);
const result = evaluate(claim, fema, EVAL_DATE) as EvaluationResult;
const model = buildReport(claim, fema, result);
const totalPages = documents.reduce((n, d) => n + d.pageCount, 0);

const render = (lang: Lang, node: React.ReactNode) =>
  renderToStaticMarkup(<LangContext.Provider value={{ lang, toggle: () => undefined }}>{node}</LangContext.Provider>);

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const textOf = (html: string) => decode(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));

describe('report from the real FEMA documents', () => {
  const html = render('en', <ReportView model={model} />);
  const text = textOf(html);

  it('names the pack, says the rules are not official, and gives the as-of date', () => {
    expect(text).toContain('Evidence readiness report');
    expect(text).toContain('Example rules, not official.');
    expect(text).toContain('FEMA Individual Assistance (version 1.0.0)');
    expect(text).toContain(EVAL_DATE);
  });

  it('lists both real documents, with their real page counts, marked as general guidance', () => {
    for (const d of documents) {
      expect(text).toContain(d.file);
      expect(text).toContain(d.pageCount === 1 ? '1 page' : `${d.pageCount} pages`);
    }
    expect(text).toContain('3 pages'); // "Page 1 of 3" is printed on the 8 Tips sheet
    expect(text.match(/general guidance, not a case document/g)).toHaveLength(2);
  });

  it('does not present the stand-in date as a fact: neither document has a date, so each says "date not read"', () => {
    // Task 10 E2: this used to expect "date not checked" next to the stand-in date. The stand-in
    // date is now not shown at all: the line says "date not read" instead of "dated <today>".
    expect(text.match(/date not read/g)).toHaveLength(2);
    expect(text).not.toMatch(/fema_8_tips_appealing_decision\.pdf, dated/);
    expect(text).not.toMatch(/fema_ia_decision_appeal_scenario\.pdf, dated/);
  });

  it('shows one found requirement and six missing, each in words', () => {
    expect(html.match(/>Missing</g)).toHaveLength(6);
    expect(html.match(/>Document found</g)).toHaveLength(1);
    // The two real documents have no date in them, so the date is "not checked": found, but not "no problem".
    expect(text).toContain('Out of 7 requirements: 0 found with no problem, 1 found but not checked (needs your eye), 6 missing, 0 past their window, 0 in conflict.');
  });

  it('cites each public source as readable text and as a link', () => {
    for (const url of [
      'https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision',
      'https://www.fema.gov/print/pdf/node/696902',
    ]) {
      expect(text).toContain(url);
      expect(html).toContain(`href="${url}"`);
    }
  });

  it('says it lists whole documents and that nothing was uploaded', () => {
    expect(text).toContain('It does not find which page holds which detail.');
    expect(text).toContain('Nothing was uploaded.');
  });

  it('never says eligible, approved, entitled, legal or similar in its own words', () => {
    // The pack's disclaimer and the rule descriptions are the pack author's words and are shown as written.
    let own = text.replace(fema.disclaimer!.en, '');
    for (const rule of fema.rules) own = own.replace(rule.description.en, '');
    expect(own).not.toMatch(/eligib|qualif|approv|entitle|legal|lawyer|attorney|guarantee/i);
  });

  it('prints only the report: it carries the print marker and no screen-only controls', () => {
    expect(html).toContain('data-print-area');
    expect(html).not.toContain('data-screen-only');
    expect(html).not.toContain('<button');
  });

  it('reads in Ukrainian from the same model', () => {
    const uk = textOf(render('uk', <ReportView model={model} />));
    expect(uk).toContain('Звіт про готовність доказів');
    expect(uk).toContain('Приклади правил, не офіційні.');
    expect(uk).toContain('FEMA Індивідуальна допомога');
    expect(uk).toContain('Відсутній');
    expect(uk).not.toContain('Evidence readiness report');
    expect(uk).toContain('fema_8_tips_appealing_decision.pdf');
  });
});

describe('appeal page-ID sheet from the real FEMA documents', () => {
  const appeal = { ...EMPTY_APPEAL, applicationNumber: 'TEST-APP-0001', disasterNumber: 'TEST-DR-0001', decisionLetterDate: '2026-01-01' };
  const sheetHtml = (lang: Lang) =>
    render(
      lang,
      <AppealHelper claim={claim} pack={fema} result={result} appeal={appeal} onAppealChange={() => undefined} today={EVAL_DATE} />,
    );

  it('stamps every page of the two documents, numbered 1 to the total', () => {
    const text = textOf(sheetHtml('en'));
    expect(totalPages).toBeGreaterThanOrEqual(3);
    for (let n = 1; n <= totalPages; n++) {
      expect(text).toContain(`Application no. TEST-APP-0001, Disaster no. TEST-DR-0001, page ${n} of ${totalPages}`);
    }
    expect(text).not.toContain(`page ${totalPages + 1} of`);
    expect(sheetHtml('en').match(/page \d+ of \d+/g)).toHaveLength(totalPages);
  });

  it('is labelled a helper, not an official form, and prints only the sheet', () => {
    const html = sheetHtml('en');
    expect(textOf(html)).toContain('A helper, not an official form.');
    expect(html.match(/data-print-area/g)).toHaveLength(1);
    expect(html).toContain('data-screen-only'); // the form is screen only
  });

  it('shows the window from the pack data for the letter date, with "check your letter"', () => {
    const text = textOf(sheetHtml('en'));
    expect(text).toContain('The 60-day window in this rule pack ends on 2026-03-02. Check your letter: the date on it controls.');
    expect(text).toContain('Decision letter dated 2026-01-01');
  });

  it('the checklist finds the appeal-support line, with both file names, and misses the rest', () => {
    const text = textOf(sheetHtml('en'));
    expect(text.match(/Found:/g)).toHaveLength(1);
    expect(text.match(/Not found:/g)).toHaveLength(6);
    expect(text).toContain('fema_8_tips_appealing_decision.pdf, fema_ia_decision_appeal_scenario.pdf');
  });

  it('adds a Ukrainian line under each English stamp in Ukrainian mode', () => {
    const text = textOf(sheetHtml('uk'));
    expect(text).toContain(`Application no. TEST-APP-0001, Disaster no. TEST-DR-0001, page 1 of ${totalPages}`);
    expect(text).toContain(`Номер заяви TEST-APP-0001, номер катастрофи TEST-DR-0001, сторінка 1 з ${totalPages}`);
    expect(text).toContain('Допоміжний засіб, а не офіційна форма.');
  });
});
