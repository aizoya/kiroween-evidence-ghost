import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportView, withoutLeadingSentence } from '../components/ReportView.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { buildReport } from '../../report/buildReport.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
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
const packs: Array<[string, RulePack]> = [['FEMA', load(femaRaw)], ['RD4U', load(rd4uRaw)]];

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
const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe('"Example rules, not official." is said once', () => {
  for (const [name, pack] of packs) {
    it(`${name}, English: once in the report (and so once in print, which prints this same element)`, () => {
      renderReport(pack);
      const article = screen.getByRole('article');
      expect(article).toHaveAttribute('data-print-area');
      expect(count(article.textContent ?? '', en.report.notOfficial)).toBe(1);
      // the rest of the pack's disclaimer is still there
      expect(article.textContent).toContain('does not decide eligibility');
    });

    it(`${name}, Ukrainian: once`, async () => {
      renderReport(pack);
      await userEvent.click(screen.getByRole('button', { name: 'switch' }));
      const article = screen.getByRole('article');
      expect(count(article.textContent ?? '', uk.report.notOfficial)).toBe(1);
      expect(article.textContent).toContain('не визначає');
    });
  }

  it('the label is bold and first, and the rest follows it in the same box', () => {
    renderReport(packs[0][1]);
    const label = screen.getByText(en.report.notOfficial);
    expect(label.tagName).toBe('STRONG');
    expect(label.parentElement?.textContent).toMatch(/^Example rules, not official\. Evidence Ghost does not decide eligibility\.$/);
  });
});

describe('withoutLeadingSentence', () => {
  it('drops the sentence at the start and the space after it', () => {
    expect(withoutLeadingSentence('A. B.', 'A.')).toBe('B.');
  });
  it('leaves text that does not start with it, and handles the whole text being the sentence', () => {
    expect(withoutLeadingSentence('B. A.', 'A.')).toBe('B. A.');
    expect(withoutLeadingSentence('A.', 'A.')).toBe('');
    expect(withoutLeadingSentence('', 'A.')).toBe('');
  });
});
