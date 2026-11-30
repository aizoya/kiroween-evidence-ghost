import { describe, it, expect } from 'vitest';
import { evaluate } from '../evaluate.js';
import type { EvaluationResult } from '../types.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };

// Source: https://www.fema.gov/print/pdf/node/696902
// The 60-day appeal window starts on the decision letter date.
// Supporting documents (receipts, estimates, deeds) do not expire.
const claim = (evidence: { type: string; date: string }[]) => ({
  claimType: 'fema-individual-assistance',
  evidence: evidence.map(e => ({ ...e, source: 'test', subject: 'test' })),
});

describe('FEMA appeal deadline is anchored on the decision letter', () => {
  it('an old supporting document is not stale', () => {
    const r = evaluate(claim([{ type: 'appeal_support', date: '2024-01-01' }]), femaPackRaw, '2026-11-27') as EvaluationResult;
    expect(r.staleItems.map(s => s.type)).not.toContain('appeal_support');
  });

  it('a decision letter older than 60 days is flagged, with expiry = letter date + 60 days', () => {
    const r = evaluate(claim([{ type: 'decision_letter', date: '2026-01-01' }]), femaPackRaw, '2026-11-27') as EvaluationResult;
    const s = r.staleItems.find(x => x.type === 'decision_letter');
    expect(s?.expiryDate).toBe('2026-03-02');
  });

  it('a decision letter inside the window is not flagged', () => {
    const r = evaluate(claim([{ type: 'decision_letter', date: '2026-11-01' }]), femaPackRaw, '2026-11-27') as EvaluationResult;
    expect(r.staleItems.map(s => s.type)).not.toContain('decision_letter');
  });
});
