import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppealHelper } from '../components/AppealHelper.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { EMPTY_APPEAL, type AppealInfo } from '../../report/transfer.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { allRequired } from '../../report/__tests__/helpers/allRequired.js';
import rd4uRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

const asPack = (raw: unknown): RulePack => {
  const r = validateRulePack(raw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
};
const fema = asPack(allRequired(femaRaw));
const rd4u = asPack(rd4uRaw);

const TODAY = '2026-11-27';
const item = (type: string, date: string, source: string, extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  type, date, source, subject: source, ...extra,
});

function Switch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch</button>;
}

// TEST INPUT, not real numbers: obviously made-up identifiers.
const APP = 'TEST-APP-0001';
const DR = 'TEST-DR-0001';

function Harness({ evidence = [], pack = fema, initial = EMPTY_APPEAL }: { evidence?: EvidenceItem[]; pack?: RulePack; initial?: AppealInfo }) {
  const [appeal, setAppeal] = useState<AppealInfo>(initial);
  const claim: ClaimFile = { claimType: 'fema', evidence };
  const result = evaluate(claim, pack, TODAY) as EvaluationResult;
  return (
    <LangProvider>
      <Switch />
      <AppealHelper claim={claim} pack={pack} result={result} appeal={appeal} onAppealChange={setAppeal} today={TODAY} />
    </LangProvider>
  );
}

const sheet = () => screen.getByRole('region', { name: en.appeal.sheetHeading });

beforeEach(() => {
  window.print = vi.fn();
});

describe('the form', () => {
  it('labels every field and says how loosely the numbers are checked', () => {
    render(<Harness />);
    expect(screen.getByRole('heading', { level: 2, name: en.appeal.heading })).toBeInTheDocument();
    expect(screen.getByLabelText(en.appeal.applicationLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(en.appeal.disasterLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(en.appeal.letterDateLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(en.appeal.pagesLabel)).toBeInTheDocument();
    expect(screen.getByText(en.appeal.idHint)).toBeInTheDocument();
    expect(screen.getByLabelText(en.appeal.applicationLabel)).toHaveAccessibleDescription(en.appeal.idHint);
  });

  it('warns about an unusual number but still uses it', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const field = screen.getByLabelText(en.appeal.applicationLabel);
    await user.type(field, 'TEST#9');
    const warning = await screen.findByRole('alert');
    expect(warning).toHaveTextContent(en.appeal.idUnusual);
    expect(field).toHaveAccessibleDescription(new RegExp(en.appeal.idUnusual));
    // Used as typed on the cover line and on the page stamp.
    expect(within(sheet()).getAllByText(/Application no\. TEST#9/)).toHaveLength(2);
  });

  it('does not warn about a usual number', async () => {
    render(<Harness />);
    await userEvent.type(screen.getByLabelText(en.appeal.applicationLabel), APP);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('print button prints', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: en.appeal.printButton }));
    expect(window.print).toHaveBeenCalledTimes(1);
  });
});

describe('the sheet', () => {
  it('only the sheet prints; the form is screen only', () => {
    const { container } = render(<Harness />);
    expect(container.querySelectorAll('[data-print-area]')).toHaveLength(1);
    expect(screen.getByLabelText(en.appeal.applicationLabel).closest('[data-screen-only]')).not.toBeNull();
    expect(sheet()).toHaveAttribute('data-print-area');
  });

  it('says it is a helper, not an official form', () => {
    render(<Harness />);
    expect(within(sheet()).getByText('A helper, not an official form.')).toBeInTheDocument();
  });

  it('prints blanks to fill in by hand when the numbers are empty', () => {
    render(<Harness />);
    expect(within(sheet()).getByText('Application no. ________, Disaster no. ________')).toBeInTheDocument();
    expect(within(sheet()).getByText('Application no. ________, Disaster no. ________, page 1 of 1')).toBeInTheDocument();
  });

  it('repeats the numbers on every page, numbered 1 to N, with the exact wording', async () => {
    const user = userEvent.setup();
    render(<Harness evidence={[item('proof_of_identity', '2026-05-01', 'id.jpg', { pageCount: 2 }), item('insurance_document', '2026-05-02', 'policy.pdf', { pageCount: 3 })]} />);
    await user.type(screen.getByLabelText(en.appeal.applicationLabel), APP);
    await user.type(screen.getByLabelText(en.appeal.disasterLabel), DR);

    for (let n = 1; n <= 5; n++) {
      expect(within(sheet()).getByText(`Application no. ${APP}, Disaster no. ${DR}, page ${n} of 5`)).toBeInTheDocument();
    }
    expect(within(sheet()).queryByText(/page 6 of/)).not.toBeInTheDocument();
    expect(within(sheet()).getByText(`Application no. ${APP}, Disaster no. ${DR}`)).toBeInTheDocument();
  });

  it('lets the user change the number of pages', async () => {
    const user = userEvent.setup();
    render(<Harness evidence={[item('proof_of_identity', '2026-05-01', 'id.jpg', { pageCount: 2 })]} />);
    const pages = screen.getByLabelText(en.appeal.pagesLabel);
    expect(pages).toHaveAttribute('placeholder', '2');
    await user.type(pages, '4');
    expect(within(sheet()).getByText(/page 4 of 4/)).toBeInTheDocument();
    expect(within(sheet()).queryByText(/page 5 of/)).not.toBeInTheDocument();
    await user.clear(pages);
    expect(within(sheet()).getByText(/page 2 of 2/)).toBeInTheDocument();
    await user.type(pages, '9999');
    expect(within(sheet()).getAllByText(/ of 200$/)).toHaveLength(200); // capped at 200 pages
  });

  it('ignores letters typed into the page count', async () => {
    render(<Harness />);
    const pages = screen.getByLabelText(en.appeal.pagesLabel) as HTMLInputElement;
    await userEvent.type(pages, 'a1b2');
    expect(pages.value).toBe('12');
  });

  it('adds a Ukrainian line under each English stamp in Ukrainian mode, and keeps the English', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ ...EMPTY_APPEAL, applicationNumber: APP, disasterNumber: DR }} />);
    await user.click(screen.getByRole('button', { name: 'switch' }));
    const s = screen.getByRole('region', { name: uk.appeal.sheetHeading });
    expect(within(s).getByText(`Application no. ${APP}, Disaster no. ${DR}, page 1 of 1`)).toBeInTheDocument();
    expect(within(s).getByText(`Номер заяви ${APP}, номер катастрофи ${DR}, сторінка 1 з 1`)).toBeInTheDocument();
    expect(within(s).getByText(uk.appeal.helperNote)).toBeInTheDocument();
  });

  it('the cover checklist ticks what was found, with the file names', () => {
    render(<Harness evidence={[item('proof_of_identity', '2026-05-01', 'id-front.jpg'), item('proof_of_identity', '2026-05-02', 'id-back.jpg')]} />);
    const list = within(sheet()).getByRole('heading', { level: 4, name: en.appeal.checklistHeading }).nextElementSibling as HTMLElement;
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(fema.rules.length);
    expect(within(list).getByText(/id-front\.jpg, id-back\.jpg/)).toBeInTheDocument();
    expect(items.filter(i => i.textContent?.includes(`${en.appeal.found}:`))).toHaveLength(1);
    expect(items.filter(i => i.textContent?.includes(`${en.appeal.notFound}:`))).toHaveLength(fema.rules.length - 1);
  });
});

describe('the appeal window', () => {
  it('asks for the letter date first, with no date shown', () => {
    render(<Harness />);
    expect(screen.getByText(en.appeal.windowNeedsDate)).toBeInTheDocument();
    expect(screen.queryByText(/day window in this rule pack/)).not.toBeInTheDocument();
  });

  it('shows the end of the window, with the "check your letter" wording, from the pack data', () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText(en.appeal.letterDateLabel), { target: { value: '2026-01-01' } });
    expect(
      screen.getAllByText('The 60-day window in this rule pack ends on 2026-03-02. Check your letter: the date on it controls.').length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Rule source: https:\/\/www\.fema\.gov\/print\/pdf\/node\/696902/)).toBeInTheDocument();
    // The same line is printed on the cover.
    expect(within(sheet()).getByText(/ends on 2026-03-02/)).toBeInTheDocument();
    expect(within(sheet()).getByText('Decision letter dated 2026-01-01')).toBeInTheDocument();
  });

  it('says when that date is already past by the device calendar, and not otherwise', () => {
    const { unmount } = render(<Harness initial={{ ...EMPTY_APPEAL, decisionLetterDate: '2026-01-01' }} />);
    expect(screen.getByText(en.appeal.windowPast)).toBeInTheDocument();
    unmount();
    render(<Harness initial={{ ...EMPTY_APPEAL, decisionLetterDate: '2026-11-20' }} />);
    expect(screen.queryByText(en.appeal.windowPast)).not.toBeInTheDocument();
  });

  it('offers the date of a decision-letter document, but only fills it in when asked', async () => {
    const user = userEvent.setup();
    render(<Harness evidence={[item('decision_letter', '2026-11-01', 'letter.pdf')]} />);
    const field = screen.getByLabelText(en.appeal.letterDateLabel) as HTMLInputElement;
    expect(field.value).toBe('');
    await user.click(screen.getByRole('button', { name: 'Use the date from my decision letter document (2026-11-01)' }));
    expect(field.value).toBe('2026-11-01');
    expect(screen.queryByRole('button', { name: /Use the date from my decision letter/ })).not.toBeInTheDocument();
    expect(screen.getAllByText(/ends on 2026-12-31/).length).toBeGreaterThan(0);
  });

  it('reads the day count from the pack: a pack with another number gives another date', () => {
    const thirty: RulePack = { ...fema, rules: fema.rules.map(r => (r.id === 'fema-07' ? { ...r, maxAgeDays: 30 } : r)) };
    render(<Harness pack={thirty} initial={{ ...EMPTY_APPEAL, decisionLetterDate: '2026-01-01' }} />);
    expect(screen.getAllByText(/The 30-day window in this rule pack ends on 2026-01-31/).length).toBeGreaterThan(0);
  });

  it('shows no window, letter date or letter line for a pack with no deadline rule', () => {
    render(<Harness pack={rd4u} />);
    expect(screen.queryByLabelText(en.appeal.letterDateLabel)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: en.appeal.windowHeading })).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: en.appeal.sheetHeading })).queryByText(/Decision letter/)).not.toBeInTheDocument();
  });
});
