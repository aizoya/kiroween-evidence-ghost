import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportView } from '../components/ReportView.js';
import { GhostView } from '../components/GhostView.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { buildReport } from '../../report/buildReport.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

// The real FEMA pack as shipped, with its necessity values.
const fema: RulePack = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();
const EVAL = '2026-11-27';
const item = (type: string, date: string, source: string): EvidenceItem => ({ type, date, source, subject: source });

function result(list: EvidenceItem[]) {
  const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence: list };
  return { claim, result: evaluate(claim, fema, EVAL) as EvaluationResult };
}
function Switch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch</button>;
}
function renderReport(list: EvidenceItem[]) {
  const { claim, result: r } = result(list);
  return render(
    <LangProvider>
      <Switch />
      <ReportView model={buildReport(claim, fema, r)} />
    </LangProvider>,
  );
}

describe('the report keeps required items apart from helpful and conditional ones', () => {
  it('counts only the three required requirements', () => {
    renderReport([]);
    expect(screen.getByText(/^Out of 3 requirements:/)).toBeInTheDocument();
    expect(screen.getAllByText(en.report.statusMissing).length).toBe(3);
  });

  it('lists recommended and conditional items under their own headings, in the print area', () => {
    renderReport([]);
    const article = screen.getByRole('article');
    expect(within(article).getByRole('heading', { level: 3, name: en.report.helpfulHeading })).toBeInTheDocument();
    expect(within(article).getByRole('heading', { level: 3, name: en.report.conditionalHeading })).toBeInTheDocument();
    expect(article.querySelectorAll('[data-screen-only]').length).toBe(0);
    expect(within(article).getAllByText(en.report.notAdded).length).toBe(4);
  });

  it('shows when a conditional item applies, in both languages', async () => {
    renderReport([]);
    expect(screen.getByText(/Applies when: Someone else sends the appeal for you/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    expect(screen.getByRole('heading', { level: 3, name: uk.report.helpfulHeading })).toBeInTheDocument();
    expect(screen.getByText(/Стосується, коли: Оскарження за вас надсилає інша особа/)).toBeInTheDocument();
  });

  it('a document added for a recommended item is shown there, not under "other documents"', () => {
    renderReport([item('proof_of_identity', '2026-05-01', 'passport.pdf')]);
    expect(screen.getByText(/passport\.pdf/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: en.report.otherHeading })).toBeNull();
    expect(screen.getAllByText(en.report.notAdded).length).toBe(3);
  });

  it('"what is missing" and "what would make this ready" list required items only', () => {
    renderReport([]);
    const article = screen.getByRole('article');
    const missingList = within(article).getByRole('heading', { name: en.report.missingHeading }).nextElementSibling as HTMLElement;
    expect(missingList.querySelectorAll('li').length).toBe(3);
    expect(missingList.textContent).not.toMatch(/Proof of identity|Third-party authorization|Appeal support|Insurance document —/);
  });

  it('a missing helpful item does not turn the ready summary into a missing one', () => {
    const { result: r } = result([
      item('proof_of_occupancy', '2026-03-02', 'lease.pdf'),
      item('proof_of_ownership', '2026-03-01', 'deed.pdf'),
      item('decision_letter', '2026-11-01', 'letter.pdf'),
    ]);
    expect(r.gaps).toEqual([]);
    expect((r.notRequired ?? []).length).toBe(4);
  });
});

describe('the claim-file view does not draw a missing helpful item as a missing ghost', () => {
  it('labels it "Helpful, not required" and never "Missing"', () => {
    const { result: r } = result([]);
    render(
      <LangProvider>
        <GhostView result={r} rulePack={fema} />
      </LangProvider>,
    );
    expect(screen.getAllByText(en.ghostView.missingLabel).length).toBe(3);
    expect(screen.getAllByText(en.ghostView.helpfulLabel).length).toBe(2);
    expect(screen.getAllByText(en.ghostView.conditionalLabel).length).toBe(2);
  });
});
