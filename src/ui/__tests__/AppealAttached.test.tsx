import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppealHelper } from '../components/AppealHelper.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { buildAppealSheet } from '../../report/appeal.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

// The real FEMA pack as shipped: insurance, identity and appeal support are NOT required.
const fema: RulePack = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();
const EVAL = '2026-11-27';
const APPEAL = { applicationNumber: 'TEST-1', disasterNumber: 'TEST-2', decisionLetterDate: '', pages: null };
const item = (type: string, source: string, unverified?: Array<'date' | 'subject'>): EvidenceItem => ({
  type,
  date: '2026-11-01',
  source,
  subject: source,
  ...(unverified ? { unverified } : {}),
});
// Insurance (checked), identity (date not checked), appeal support (checked): all optional in this pack.
const evidence = [
  item('proof_of_ownership', 'deed.pdf'),
  item('insurance_document', 'insurance-letter.pdf'),
  item('proof_of_identity', 'id-photo.jpg', ['date']),
  item('appeal_support', 'repair-bid.pdf'),
];
const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence };
const result = evaluate(claim, fema, EVAL) as EvaluationResult;

function Switch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch</button>;
}
const renderSheet = (c: ClaimFile = claim) =>
  render(
    <LangProvider>
      <Switch />
      <AppealHelper
        claim={c}
        pack={fema}
        result={evaluate(c, fema, EVAL) as EvaluationResult}
        appeal={APPEAL}
        onAppealChange={() => {}}
        today={EVAL}
      />
    </LangProvider>,
  );

describe('appeal checklist model: supplied optional documents are listed, in a second group', () => {
  const sheet = buildAppealSheet(claim, fema, result, APPEAL);

  it('the required checklist is unchanged: required rules only', () => {
    expect(sheet.checklist.map(l => l.ruleId)).toEqual(['fema-01', 'fema-02', 'fema-07']);
  });

  it('insurance, identity and appeal support are all in the second group, with their file names', () => {
    expect(sheet.attached.map(l => l.ruleId)).toEqual(['fema-03', 'fema-04', 'fema-06']);
    expect(sheet.attached.map(l => l.documents)).toEqual([['insurance-letter.pdf'], ['id-photo.jpg'], ['repair-bid.pdf']]);
  });

  it('an unchecked date on an attachment is marked needsEye; checked ones are not', () => {
    expect(Object.fromEntries(sheet.attached.map(l => [l.ruleId, l.needsEye]))).toEqual({
      'fema-03': false,
      'fema-04': true,
      'fema-06': false,
    });
  });

  it('a recommended or conditional document that was not supplied is not listed, and not listed as missing', () => {
    // third-party authorisation (conditional) was not supplied
    expect(sheet.attached.some(l => l.ruleId === 'fema-05')).toBe(false);
    expect(sheet.checklist.some(l => l.ruleId === 'fema-05')).toBe(false);
  });

  it('no optional document supplied: the second group is empty', () => {
    const only: ClaimFile = { claimType: claim.claimType, evidence: [item('proof_of_ownership', 'deed.pdf')] };
    const s = buildAppealSheet(only, fema, evaluate(only, fema, EVAL) as EvaluationResult, APPEAL);
    expect(s.attached).toEqual([]);
  });
});

describe('appeal sheet on screen and in print', () => {
  it('shows the second group under its own heading, inside the print area, with the unchecked warning', () => {
    renderSheet();
    const sheet = document.querySelector('[data-print-area]') as HTMLElement;
    const heading = within(sheet).getByRole('heading', { name: en.appeal.attachedHeading });
    expect(heading.textContent).toBe('Also attached (not required by this pack)');
    const group = heading.nextElementSibling as HTMLElement;
    const lines = [...group.querySelectorAll('li')];
    expect(lines.length).toBe(3);
    const id = lines.find(li => li.textContent?.includes('id-photo.jpg'))!;
    const insurance = lines.find(li => li.textContent?.includes('insurance-letter.pdf'))!;
    expect(id.textContent).toContain(en.appeal.needsEye);
    expect(id.textContent).toContain('☐');
    expect(insurance.textContent).not.toContain(en.appeal.needsEye);
    expect(insurance.textContent).toContain('☑');
    // none of them is described as "Not found"
    expect(group.textContent).not.toContain(en.appeal.notFound);
    expect(sheet.querySelectorAll('[data-screen-only]').length).toBe(0);
  });

  it('shows no second group when nothing optional was supplied', () => {
    renderSheet({ claimType: claim.claimType, evidence: [item('proof_of_ownership', 'deed.pdf')] });
    expect(screen.queryByRole('heading', { name: en.appeal.attachedHeading })).toBeNull();
  });

  it('says the same in Ukrainian', async () => {
    renderSheet();
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    expect(screen.getByRole('heading', { name: uk.appeal.attachedHeading })).toBeInTheDocument();
    expect(document.querySelector('[data-print-area]')!.textContent).toContain(uk.appeal.needsEye);
  });
});
