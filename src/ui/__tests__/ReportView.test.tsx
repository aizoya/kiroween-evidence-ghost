import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportView } from '../components/ReportView.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { buildReport } from '../../report/buildReport.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { allRequired } from '../../report/__tests__/helpers/allRequired.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

const fema: RulePack = (() => {
  const r = validateRulePack(allRequired(femaRaw));
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();

const EVAL = '2026-11-27';
const item = (type: string, date: string, source: string, extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  type, date, source, subject: source, ...extra,
});

// Documents named after the real public FEMA files, so the wording is read in context.
const evidence: EvidenceItem[] = [
  item('appeal_support', '2026-11-02', 'fema_8_tips_appealing_decision.pdf', { guidance: true, pageCount: 3 }),
  item('proof_of_identity', '2026-05-01', 'id-front.jpg', { pageNames: ['id-front.jpg', 'id-back.jpg'], pageCount: 2, unverified: ['date', 'subject'] }),
  item('decision_letter', '2026-01-01', 'letter.pdf', { pageCount: 1 }),
  item('proof_of_ownership', '2026-03-01', 'deed.pdf'),
  item('proof_of_occupancy', '2026-03-02', 'lease.pdf'),
  item('holiday_photo', '2026-02-02', 'beach.jpg'),
];

function model(list: EvidenceItem[] = evidence) {
  const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence: list };
  return buildReport(claim, fema, evaluate(claim, fema, EVAL) as EvaluationResult);
}

function Switch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch</button>;
}

const renderReport = (list?: EvidenceItem[]) =>
  render(
    <LangProvider>
      <Switch />
      <ReportView model={model(list)} />
    </LangProvider>,
  );

describe('ReportView', () => {
  it('is the one printable area, labelled by its title', () => {
    renderReport();
    const article = screen.getByRole('article', { name: en.report.heading });
    expect(article).toHaveAttribute('data-print-area');
    expect(screen.getByRole('heading', { level: 2, name: en.report.heading })).toBeInTheDocument();
  });

  it('shows the pack name and version, the not-official label, the pack disclaimer and the date', () => {
    renderReport();
    expect(screen.getByText(en.report.notOfficial)).toBeInTheDocument();
    expect(screen.getByText(/Evidence Ghost does not decide eligibility/)).toBeInTheDocument(); // the pack's own words
    expect(screen.getByText(/FEMA Individual Assistance \(version 1\.0\.0\)/)).toBeInTheDocument();
    expect(screen.getByText(EVAL)).toBeInTheDocument();
    expect(screen.getByText('fema-individual-assistance')).toBeInTheDocument();
  });

  it('shows every requirement with a status in words', () => {
    renderReport();
    // Exact text: the symbol sits in its own hidden span, so each label is the status span's own text.
    expect(screen.getAllByText(en.report.statusMissing).length).toBe(2); // insurance, third-party authorization
    expect(screen.getAllByText(en.report.statusPresent).length).toBe(2); // identity, appeal support
    expect(screen.getAllByText(en.report.statusStale).length).toBe(1); // the decision letter
    expect(screen.getAllByText(en.report.statusConflict).length).toBe(2); // ownership, occupancy
    expect(
      // The identity photos have an unchecked date and subject, so they are "found but not checked", not "no problem".
      screen.getByText('Out of 7 requirements: 1 found with no problem, 1 found but not checked (needs your eye), 2 missing, 1 past their window, 2 in conflict.'),
    ).toBeInTheDocument();
    for (const rule of fema.rules) expect(screen.getAllByText(rule.description.en).length).toBeGreaterThan(0);
  });

  it('lists the document behind each requirement, with pages, photos and flags', () => {
    renderReport();
    expect(screen.getByText(/fema_8_tips_appealing_decision\.pdf, dated 2026-11-02/)).toBeInTheDocument();
    expect(screen.getByText(/3 pages; general guidance, not a case document/)).toBeInTheDocument();
    expect(screen.getByText(/2 pages; photos: id-front\.jpg, id-back\.jpg; date not checked; subject not checked/)).toBeInTheDocument();
    expect(screen.getByText(/letter\.pdf, dated 2026-01-01/)).toBeInTheDocument();
    expect(screen.getByText(/1 page\)/)).toBeInTheDocument();
  });

  it('explains a window that has passed and a conflict', () => {
    renderReport();
    expect(screen.getByText('The window ended on 2026-03-02.')).toBeInTheDocument();
    expect(screen.getByText('Conflicts with: proof_of_occupancy.')).toBeInTheDocument();
    expect(screen.getByText('Conflicts with: proof_of_ownership.')).toBeInTheDocument();
  });

  it('says plainly when a requirement has no document', () => {
    renderReport([]);
    expect(screen.getAllByText(en.report.noDocument)).toHaveLength(fema.rules.length);
    expect(
      screen.getByText('Out of 7 requirements: 0 found with no problem, 7 missing, 0 past their window, 0 in conflict.'),
    ).toBeInTheDocument();
  });

  it('lists what is missing and what would make the file ready', () => {
    renderReport();
    const missing = screen.getByRole('heading', { name: en.report.missingHeading });
    expect(missing.tagName).toBe('H3');
    expect(screen.getByRole('heading', { name: en.report.readyHeading })).toBeInTheDocument();
    expect(screen.getAllByText(/^Provide /).length).toBeGreaterThan(0);
  });

  it('lists documents that match no rule', () => {
    renderReport();
    const heading = screen.getByRole('heading', { name: en.report.otherHeading });
    expect(heading).toBeInTheDocument();
    expect(screen.getByText(/beach\.jpg, dated 2026-02-02/)).toBeInTheDocument();
  });

  it('cites the public source of each rule as readable text and as a safe link', () => {
    renderReport();
    const links = screen.getAllByRole('link', { name: 'https://www.fema.gov/print/pdf/node/696902' });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute('href', 'https://www.fema.gov/print/pdf/node/696902');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    expect(screen.getAllByRole('link', { name: 'https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: en.report.sourcesHeading })).toBeInTheDocument();
  });

  it('says it lists whole documents, and that nothing was uploaded', () => {
    renderReport();
    expect(screen.getByText(en.report.granularity)).toBeInTheDocument();
    expect(screen.getByText(/Nothing was uploaded/)).toBeInTheDocument();
  });

  it('uses only heading levels 2 and 3, so no level is skipped', () => {
    renderReport();
    const levels = screen.getAllByRole('heading').map(h => Number(h.tagName.slice(1)));
    expect(new Set(levels)).toEqual(new Set([2, 3]));
    expect(levels[0]).toBe(2);
  });

  it('reads in Ukrainian, with the pack text in Ukrainian too', async () => {
    renderReport();
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    expect(screen.getByRole('heading', { level: 2, name: uk.report.heading })).toBeInTheDocument();
    expect(screen.getByText(uk.report.notOfficial)).toBeInTheDocument();
    expect(screen.getByText(/FEMA Індивідуальна допомога/)).toBeInTheDocument();
    expect(screen.getByText(uk.report.granularity)).toBeInTheDocument();
    expect(screen.getByText(/Evidence Ghost не визначає право/)).toBeInTheDocument(); // the pack's own words
    const article = screen.getByRole('article');
    expect(within(article).queryByText(en.report.notOfficial)).not.toBeInTheDocument();
  });

  it('does not rely on colour: each status is a word, and the symbol is hidden from screen readers', () => {
    const { container } = renderReport();
    const hidden = container.querySelectorAll('[aria-hidden="true"]');
    expect(hidden.length).toBeGreaterThan(0);
    hidden.forEach(el => expect(['✓', '○', '!', '✕', '?'].some(s => el.textContent?.includes(s))).toBe(true));
  });
});
