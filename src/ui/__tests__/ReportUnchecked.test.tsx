import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.js';
import { ReportView } from '../components/ReportView.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { buildReport } from '../../report/buildReport.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import { reportSummarySentence } from '../reportSummary.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';

vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../download.js', () => ({ downloadText: vi.fn() }));
import { extractText } from '../../intake/extract.js';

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
  return buildReport(claim, fema, result);
};
function Switch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch</button>;
}
const renderReport = (list: EvidenceItem[]) =>
  render(
    <LangProvider>
      <Switch />
      <ReportView model={run(list)} />
    </LangProvider>,
  );

describe('a found requirement with an unchecked value is not counted as "found with no problem"', () => {
  it('is in presentUnchecked and not in present', () => {
    const s = run([item('proof_of_ownership', 'deed.jpg', ['date'])]).summary;
    expect(s.present).toBe(0);
    expect(s.presentUnchecked).toBe(1);
  });

  it('a checked document of the same type moves it to present', () => {
    const s = run([item('proof_of_ownership', 'deed.jpg', ['date']), item('proof_of_ownership', 'deed.pdf')]).summary;
    expect(s.present).toBe(1);
    expect(s.presentUnchecked).toBe(0);
  });

  it('property: present + presentUnchecked + missing + stale + conflict = total, and present never includes an unchecked requirement', () => {
    const unv = fc.constantFrom<Array<'date' | 'subject'> | undefined>(undefined, ['date'], ['subject'], ['date', 'subject']);
    const types = [
      'proof_of_occupancy', 'proof_of_ownership', 'decision_letter', 'insurance_document', 'proof_of_identity', 'appeal_support',
    ];
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.constantFrom(...types), unv, fc.constantFrom('2026-11-01', '2026-01-01')), { maxLength: 10 }),
        picks => {
          const model = run(picks.map(([t, u, d], i) => ({ ...item(t, `d${i}.jpg`, u), date: d })));
          const s = model.summary;
          expect(s.present + s.presentUnchecked + s.missing + s.stale + s.conflict).toBe(s.total);
          const uncheckedPresent = model.requirements.filter(r => r.status === 'present' && r.needsEye).length;
          expect(s.presentUnchecked).toBe(uncheckedPresent);
          expect(s.present).toBe(model.requirements.filter(r => r.status === 'present' && !r.needsEye).length);
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('the summary sentence says it plainly, in both languages', () => {
  it('English: names the unchecked count; no extra clause when there is none', () => {
    expect(reportSummarySentence(en.report, run([item('proof_of_ownership', 'deed.jpg', ['date'])]).summary)).toBe(
      'Out of 3 requirements: 0 found with no problem, 1 found but not checked (needs your eye), 2 missing, 0 past their window, 0 in conflict.',
    );
    expect(reportSummarySentence(en.report, run([]).summary)).toBe(
      'Out of 3 requirements: 0 found with no problem, 3 missing, 0 past their window, 0 in conflict.',
    );
  });

  it('Ukrainian: has the same numbers', () => {
    const text = reportSummarySentence(uk.report, run([item('proof_of_ownership', 'deed.jpg', ['date'])]).summary);
    expect(text).toContain('знайдено, але не перевірено (потрібна ваша перевірка) 1');
    expect(text).toContain('відсутні 2');
  });
});

describe('the rendered report shows no confirmed mark on an unchecked requirement', () => {
  it('uses "?" and "Needs your eye" instead of a tick; a checked requirement keeps its tick', () => {
    renderReport([item('proof_of_ownership', 'deed.jpg', ['date']), item('decision_letter', 'letter.pdf')]);
    const article = screen.getByRole('article');
    const requirement = (name: string) =>
      [...article.querySelectorAll('ol > li')].find(li => li.querySelector('strong')?.textContent?.includes(name))!;
    const ownership = requirement('Proof of ownership');
    const letter = requirement('FEMA decision letter');
    expect(ownership.querySelector('[aria-hidden="true"]')?.textContent).toContain('?');
    expect(ownership.textContent).not.toContain('✓');
    expect(ownership.textContent).toContain(en.report.needsEye);
    expect(letter.querySelector('[aria-hidden="true"]')?.textContent).toContain('✓');
    expect(letter.textContent).not.toContain(en.report.needsEye);
    expect(within(article).getByText(/found but not checked \(needs your eye\)/)).toBeInTheDocument();
  });

  it('Ukrainian report: same', async () => {
    renderReport([item('proof_of_ownership', 'deed.jpg', ['subject'])]);
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    expect(screen.getByRole('article').textContent).toContain('знайдено, але не перевірено (потрібна ваша перевірка) 1');
  });
});

describe('the live region says it too', () => {
  beforeEach(() => {
    localStorage.clear();
    window.print = vi.fn();
  });

  it('a document with no date in it is "found but not checked" in the announcement', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence at this address');
    const user = userEvent.setup();
    const { container } = render(<App />);
    fireEvent.change(container.querySelector('input[type="file"][accept*=".pdf"]') as HTMLInputElement, {
      target: { files: [new File(['x'], 'bill.txt', { type: 'text/plain' })] },
    });
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    const live = screen.getByTestId('announcer').textContent ?? '';
    expect(live).toContain('0 found with no problem, 1 found but not checked (needs your eye)');
  });
});
