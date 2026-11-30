import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { GhostGlyph } from '../components/GhostGlyph.js';
import { GhostView } from '../components/GhostView.js';
import { LangProvider } from '../context/LangContext.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';

const fema: RulePack = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();
const EVAL = '2026-11-27';
const item = (type: string, unverified?: Array<'date' | 'subject'>): EvidenceItem => ({
  type,
  date: '2026-11-01',
  source: `${type}.pdf`,
  subject: type,
  ...(unverified ? { unverified } : {}),
});
const view = (evidence: EvidenceItem[]) => {
  const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence };
  return (
    <LangProvider>
      <GhostView result={evaluate(claim, fema, EVAL) as EvaluationResult} rulePack={fema} claim={claim} />
    </LangProvider>
  );
};
const card = (name: RegExp) => screen.getByRole('region', { name });

describe('ghost glyph', () => {
  it('is hidden from screen readers when it is decoration', () => {
    const { container } = render(<GhostGlyph />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).not.toHaveAttribute('role');
    expect(svg).toHaveAttribute('focusable', 'false');
  });

  it('has a text label when it is meant to be read', () => {
    render(<GhostGlyph title="Missing item" />);
    expect(screen.getByRole('img', { name: 'Missing item' })).toBeInTheDocument();
  });
});

describe('ghost cards: the words carry the meaning, the glyph and outline repeat it', () => {
  it('every ghost card has a text label and a hidden glyph; a found card has neither glyph nor ghost mark', () => {
    render(
      view([item('proof_of_occupancy'), item('proof_of_ownership'), item('decision_letter')]),
    );
    const ghosts = document.querySelectorAll('[data-ghost="true"]');
    expect(ghosts.length).toBe(0); // all three required items present: nothing is a ghost
    render(view([]));
    const missing = [...document.querySelectorAll('[data-ghost="true"]')];
    expect(missing.length).toBe(3);
    for (const el of missing) {
      expect(within(el as HTMLElement).getByText(en.ghostView.missingLabel)).toBeInTheDocument();
      expect(el.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('a missing optional item is not a ghost: no glyph, no "Missing"', () => {
    render(view([]));
    const optional = card(/Proof of identity/);
    expect(optional).toHaveAttribute('data-ghost', 'false');
    expect(optional.querySelector('svg')).toBeNull();
    expect(within(optional).queryByText(en.ghostView.missingLabel)).toBeNull();
    expect(within(optional).getByText(en.ghostView.helpfulLabel)).toBeInTheDocument();
  });

  it('adding the missing proof turns the same card from ghost to solid (the element is kept, so the fade runs)', () => {
    const { rerender } = render(view([]));
    const before = card(/Proof of occupancy/);
    expect(before).toHaveAttribute('data-ghost', 'true');
    rerender(view([item('proof_of_occupancy')]));
    const after = card(/Proof of occupancy/);
    expect(after).toBe(before);
    expect(after).toHaveAttribute('data-ghost', 'false');
    expect(after.querySelector('svg')).toBeNull();
  });
});

describe('lantern: found but not checked', () => {
  it('shows "Needs your eye" in words, steady, only when every document of the type is unchecked', () => {
    const { rerender } = render(view([item('proof_of_ownership', ['date'])]));
    const ownership = card(/Proof of ownership/);
    expect(within(ownership).getByText(en.ghostView.needsEyeLabel, { exact: false })).toBeInTheDocument();
    expect(ownership.querySelector('[data-lantern]')).not.toBeNull();
    rerender(view([item('proof_of_ownership', ['date']), item('proof_of_ownership')]));
    expect(card(/Proof of ownership/).querySelector('[data-lantern]')).toBeNull();
  });

  it('without the claim there is no lantern (older callers are unchanged)', () => {
    const claim: ClaimFile = { claimType: 'c', evidence: [item('proof_of_ownership', ['date'])] };
    render(
      <LangProvider>
        <GhostView result={evaluate(claim, fema, EVAL) as EvaluationResult} rulePack={fema} />
      </LangProvider>,
    );
    expect(document.querySelector('[data-lantern]')).toBeNull();
  });
});
