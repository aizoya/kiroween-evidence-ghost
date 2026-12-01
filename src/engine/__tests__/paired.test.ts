import { describe, it, expect } from 'vitest';
import { evaluate } from '../evaluate.js';
import { isValidationError } from '../validate.js';
import type { EvaluationResult } from '../types.js';
import fema from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import day60 from './fixtures/paired/deadline-day60-ready.claim.json' with { type: 'json' };
import day61 from './fixtures/paired/deadline-day61-not-ready.claim.json' with { type: 'json' };
import complete from './fixtures/paired/required-complete-ready.claim.json' with { type: 'json' };
import noOwnership from './fixtures/paired/required-missing-ownership-not-ready.claim.json' with { type: 'json' };
import optionalOld from './fixtures/paired/optional-all-old-ready.claim.json' with { type: 'json' };

// Paired synthetic decision fixtures: each pair differs in one fact, and the
// readiness decision must flip (or must not flip) because of that fact alone.
// All people, documents and dates are invented. Evaluated against the real
// FEMA example pack on a fixed date.
const TODAY = '2026-12-01';
const run = (c: unknown): EvaluationResult => {
  const r = evaluate(c, fema, TODAY);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
};

describe('paired decisions on the FEMA pack', () => {
  it('decision letter on day 60 is ready; day 61 is not, and only the letter is flagged', () => {
    const a = run(day60);
    const b = run(day61);
    expect(a.ready).toBe(true);
    expect(a.staleItems).toEqual([]);
    expect(b.ready).toBe(false);
    expect(b.gaps).toEqual([]);
    expect(b.contradictions).toEqual([]);
    expect(b.staleItems).toEqual([
      { type: 'decision_letter', itemDate: '2026-10-01', maxAgeDays: 60, expiryDate: '2026-11-30' },
    ]);
  });

  it('removing proof of ownership flips ready to not ready with exactly one gap (fema-02)', () => {
    const a = run(complete);
    const b = run(noOwnership);
    expect(a.ready).toBe(true);
    expect(a.gaps).toEqual([]);
    expect(b.ready).toBe(false);
    expect(b.gaps.map(g => g.ruleId)).toEqual(['fema-02']);
    expect(b.staleItems).toEqual([]);
    expect(b.contradictions).toEqual([]);
  });

  it('adding old recommended and conditional documents does not change a ready decision', () => {
    const a = run(complete);
    const b = run(optionalOld);
    expect(a.ready).toBe(true);
    expect(b.ready).toBe(true);
    expect(b.gaps).toEqual(a.gaps);
    expect(b.staleItems).toEqual([]);
    expect(b.contradictions).toEqual([]);
    expect(b.readinessConditions).toEqual([]);
  });

  it('every paired fixture is marked synthetic', () => {
    for (const c of [day60, day61, complete, noOwnership, optionalOld]) {
      for (const e of c.evidence) {
        expect(e.subject).toMatch(/^SYNTHETIC/);
        expect(e.source).toMatch(/^synthetic-/);
      }
    }
  });
});
