import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportView } from '../components/ReportView.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { buildReport } from '../../report/buildReport.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import { isCalendarDate } from '../../report/dates.js';
import type { ClaimFile, EvaluationResult, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import rd4uRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

const load = (raw: unknown): RulePack => {
  const r = validateRulePack(raw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
};
const fema = load(femaRaw);
const rd4u = load(rd4uRaw);

function Switch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch</button>;
}
function renderReport(pack: RulePack) {
  const claim: ClaimFile = { claimType: 'c', evidence: [] };
  const result = evaluate(claim, pack, '2026-11-29') as EvaluationResult;
  return render(
    <LangProvider>
      <Switch />
      <ReportView model={buildReport(claim, pack, result)} />
    </LangProvider>,
  );
}

describe('trust metadata in the rule packs', () => {
  it('every lastVerified is a real calendar date', () => {
    for (const p of [fema, rd4u]) {
      for (const d of [p.lastVerified, ...p.rules.map(r => r.lastVerified)]) {
        if (d !== undefined) expect(isCalendarDate(d), String(d)).toBe(true);
      }
    }
  });

  it('a date is present only where a source was actually read: RD4U on 2026-11-29 (Task 05), FEMA on 2026-12-01 (Task 11)', () => {
    // Task 11: this used to expect FEMA to have no date, because its pages returned 403 in Task 05.
    // In Task 11 the two cited FEMA pages were downloaded as print-view PDFs and read in full
    // (docs/rulepack-sources/fema-individual-assistance.md), so the date is the day that was done.
    expect(rd4u.lastVerified).toBe('2026-11-29');
    expect(rd4u.rules.every(r => r.lastVerified === '2026-11-29')).toBe(true);
    expect(fema.lastVerified).toBe('2026-12-01');
    expect(fema.rules.every(r => r.lastVerified === '2026-12-01')).toBe(true);
  });

  it('every rule in both packs has a source and a last-reviewed date', () => {
    for (const p of [fema, rd4u]) {
      for (const r of p.rules) {
        expect(r.sourceUrl, `${p.id}/${r.id}`).toMatch(/^https:\/\//);
        expect(r.lastVerified, `${p.id}/${r.id}`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it('both packs list what they do not check, in English and Ukrainian', () => {
    for (const p of [fema, rd4u]) {
      expect((p.notChecked ?? []).length).toBeGreaterThanOrEqual(3);
      for (const n of p.notChecked ?? []) {
        expect(n.en.length).toBeGreaterThan(10);
        expect(n.uk.length).toBeGreaterThan(10);
      }
    }
  });

  it('the pack schema rejects a lastVerified that is not a date', () => {
    const bad = { ...rd4uRaw, lastVerified: 'yesterday' };
    expect(isValidationError(validateRulePack(bad))).toBe(true);
    const badRule = { ...rd4uRaw, rules: [{ ...rd4uRaw.rules[0], lastVerified: '2026-13-45x' }] };
    expect(isValidationError(validateRulePack(badRule))).toBe(true);
  });
});

describe('the report shows trust metadata, and nothing when it is absent', () => {
  it('RD4U: each rule shows its source and the date it was read; the pack date and the not-checked list are in the print area', () => {
    renderReport(rd4u);
    const article = screen.getByRole('article');
    expect(article).toHaveAttribute('data-print-area');
    expect(within(article).getAllByText(/source last read 2026-11-29/).length).toBe(4);
    expect(within(article).getByText('The sources of this rule pack were last read on 2026-11-29.')).toBeInTheDocument();
    const heading = within(article).getByRole('heading', { level: 3, name: en.report.notCheckedHeading });
    const list = heading.nextElementSibling as HTMLElement;
    expect(list.querySelectorAll('li').length).toBe(rd4u.notChecked!.length);
    expect(article.querySelectorAll('[data-screen-only]').length).toBe(0);
    expect(within(article).getAllByRole('link', { name: /rd4u\.coe\.int/ }).length).toBeGreaterThan(0);
  });

  it('FEMA: every rule row, required or not, shows its source and the date it was read (Task 11; before, FEMA had none)', () => {
    renderReport(fema);
    const article = screen.getByRole('article');
    expect(within(article).getAllByText(/source last read 2026-12-01/).length).toBe(fema.rules.length);
    expect(within(article).getByText('The sources of this rule pack were last read on 2026-12-01.')).toBeInTheDocument();
    expect(within(article).getByRole('heading', { level: 3, name: en.report.notCheckedHeading })).toBeInTheDocument();
  });

  it('a pack with no dates still shows nothing made up', () => {
    const undated = { ...fema, lastVerified: undefined, rules: fema.rules.map(r => ({ ...r, lastVerified: undefined })) };
    renderReport(undated as RulePack);
    expect(screen.getByRole('article').textContent).not.toMatch(/last read/);
  });

  it('shows the same in Ukrainian', async () => {
    renderReport(rd4u);
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    const article = screen.getByRole('article');
    expect(within(article).getByRole('heading', { level: 3, name: uk.report.notCheckedHeading })).toBeInTheDocument();
    expect(within(article).getAllByText(/джерело востаннє прочитано 2026-11-29/).length).toBe(4);
  });
});
