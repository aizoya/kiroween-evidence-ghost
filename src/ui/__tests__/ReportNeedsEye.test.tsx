import React from 'react';
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportView } from '../components/ReportView.js';
import { AppealHelper } from '../components/AppealHelper.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { buildReport } from '../../report/buildReport.js';
import { buildAppealSheet } from '../../report/appeal.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

const fema: RulePack = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();
const EVAL = '2026-11-27';
const item = (type: string, source: string, unverified?: Array<'date' | 'subject'>): EvidenceItem => ({
  type,
  date: '2026-11-01',
  source,
  subject: source,
  ...(unverified ? { unverified } : {}),
});
const run = (evidence: EvidenceItem[]) => {
  const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence };
  const result = evaluate(claim, fema, EVAL) as EvaluationResult;
  return { claim, result, model: buildReport(claim, fema, result) };
};
function Switch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch</button>;
}

describe('a value that was not checked is never reported as confirmed', () => {
  it('a requirement met only by an unchecked document is found but marked "needs your eye"', () => {
    const { model } = run([item('proof_of_occupancy', 'scan.jpg', ['date'])]);
    const r = model.requirements.find(x => x.requiredType === 'proof_of_occupancy')!;
    expect(r.status).toBe('present');
    expect(r.needsEye).toBe(true);
    expect(model.needsEyeCount).toBe(1);
  });

  it('a second, checked document of the same type confirms the requirement', () => {
    const { model } = run([item('proof_of_occupancy', 'scan.jpg', ['date']), item('proof_of_occupancy', 'bill.pdf')]);
    expect(model.requirements.find(x => x.requiredType === 'proof_of_occupancy')!.needsEye).toBe(false);
    expect(model.needsEyeCount).toBe(0);
  });

  it('a missing requirement is never "needs your eye"', () => {
    const { model } = run([]);
    expect(model.requirements.every(r => !r.needsEye)).toBe(true);
  });

  it('property: needsEye is true exactly when the requirement has documents and every one has an unchecked value', () => {
    const unv = fc.constantFrom<Array<'date' | 'subject'> | undefined>(undefined, ['date'], ['subject'], ['date', 'subject']);
    const types = ['proof_of_occupancy', 'proof_of_ownership', 'decision_letter'];
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom(...types), unv), { maxLength: 8 }), picks => {
        const evidence = picks.map(([t, u], i) => item(t, `d${i}.jpg`, u));
        const { model } = run(evidence);
        for (const r of model.requirements) {
          const mine = picks.filter(([t]) => t === r.requiredType);
          const expected = r.status !== 'missing' && mine.length > 0 && mine.every(([, u]) => (u ?? []).length > 0);
          expect(r.needsEye).toBe(expected);
        }
        expect(model.needsEyeCount).toBe(model.requirements.filter(r => r.needsEye).length);
      }),
      { numRuns: 200 },
    );
  });
});

describe('the report says so, in English and Ukrainian', () => {
  const renderReport = (list: EvidenceItem[]) =>
    render(
      <LangProvider>
        <Switch />
        <ReportView model={run(list).model} />
      </LangProvider>,
    );

  it('marks the document, the requirement and the summary', () => {
    renderReport([item('proof_of_occupancy', 'scan.jpg', ['date'])]);
    const article = screen.getByRole('article');
    // next to the document
    expect(within(article).getByText(/scan\.jpg/).closest('li')!.textContent).toContain(en.report.needsEye);
    // in the requirement header
    expect(within(article).getAllByText(en.report.needsEye, { exact: false }).length).toBeGreaterThanOrEqual(2);
    // in the summary
    expect(within(article).getByText(/^1 of the found items need your eye/)).toBeInTheDocument();
    // the text the app already showed is still there
    expect(within(article).getByText(/date not checked/)).toBeInTheDocument();
  });

  it('says nothing about it when every value was checked', () => {
    renderReport([item('proof_of_occupancy', 'bill.pdf')]);
    expect(screen.getByRole('article').textContent).not.toContain(en.report.needsEye);
  });

  it('the Ukrainian report has the Ukrainian wording', async () => {
    renderReport([item('proof_of_occupancy', 'scan.jpg', ['subject'])]);
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    const article = screen.getByRole('article');
    expect(article.textContent).toContain(uk.report.needsEye);
    expect(within(article).getByText(/^Знайдених пунктів, що потребують вашої перевірки: 1/)).toBeInTheDocument();
  });
});

describe('the appeal sheet says so too', () => {
  const renderSheet = (list: EvidenceItem[]) => {
    const { claim, result } = run(list);
    return render(
      <LangProvider>
        <AppealHelper
          claim={claim}
          pack={fema}
          result={result}
          appeal={{ applicationNumber: 'TEST-1', disasterNumber: 'TEST-2', decisionLetterDate: '', pages: null }}
          onAppealChange={() => {}}
          today={EVAL}
        />
      </LangProvider>,
    );
  };

  it('model: the checklist line carries needsEye', () => {
    const { claim, result } = run([item('proof_of_occupancy', 'scan.jpg', ['date'])]);
    const sheet = buildAppealSheet(claim, fema, result, { applicationNumber: '', disasterNumber: '', decisionLetterDate: '', pages: null });
    expect(sheet.checklist.find(l => l.ruleId === 'fema-01')).toMatchObject({ state: 'found', needsEye: true });
    expect(sheet.checklist.find(l => l.ruleId === 'fema-02')).toMatchObject({ state: 'missing', needsEye: false });
  });

  it('the sheet shows an unticked box and "Needs your eye" for the unchecked line, and a ticked box for a checked one', () => {
    renderSheet([item('proof_of_occupancy', 'scan.jpg', ['date']), item('proof_of_ownership', 'deed.pdf')]);
    const sheet = document.querySelector('[data-print-area]') as HTMLElement;
    const lines = [...sheet.querySelectorAll('ul li')].filter(li => /Found:|Not found:/.test(li.textContent ?? ''));
    const occupancy = lines.find(li => /scan\.jpg/.test(li.textContent ?? ''))!;
    const ownership = lines.find(li => /deed\.pdf/.test(li.textContent ?? ''))!;
    expect(occupancy.textContent).toContain(en.appeal.needsEye);
    expect(occupancy.textContent).toContain('☐');
    expect(occupancy.textContent).not.toContain('☑');
    expect(ownership.textContent).toContain('☑');
    expect(ownership.textContent).not.toContain(en.appeal.needsEye);
  });
});
