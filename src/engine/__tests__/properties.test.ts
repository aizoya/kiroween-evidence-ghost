import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { evaluate } from '../evaluate.js';
import type { ClaimFile, EvidenceItem, RulePack, RulePackRule, EvaluationResult } from '../types.js';

// ---- Arbitraries ----------------------------------------------------------------

/** Generates an ISO 8601 calendar date between 2015-01-01 and 2023-12-31 using integers. */
const isoDateArb: fc.Arbitrary<string> = fc
  .integer({ min: 0, max: 3286 }) // days since 2015-01-01; 3286 ≈ 9 years
  .map(offset => {
    const base = new Date('2015-01-01T00:00:00Z');
    const ms = base.getTime() + offset * 86_400_000;
    return new Date(ms).toISOString().slice(0, 10);
  });

/** A fixed pool of synthetic type tokens (no real names, no ID numbers). */
const evidenceTypes = [
  'type_alpha',
  'type_beta',
  'type_gamma',
  'type_delta',
  'type_epsilon',
  'type_zeta',
  'type_eta',
  'type_theta',
] as const;

const evidenceTypeArb: fc.Arbitrary<string> = fc.constantFrom(...evidenceTypes);

/** Generates a valid EvidenceItem. */
const evidenceItemArb: fc.Arbitrary<EvidenceItem> = fc.record({
  type: evidenceTypeArb,
  date: isoDateArb,
  source: fc.constant('source-synth-01'),
  subject: fc.constant('entity-ref-synth-001'),
});

/** Generates a valid ClaimFile with 0–8 evidence items. */
const claimFileArb: fc.Arbitrary<ClaimFile> = fc.record({
  claimType: fc.constant('claim_type_synth'),
  evidence: fc.array(evidenceItemArb, { minLength: 0, maxLength: 8 }),
});

/** Generates a valid RulePackRule using only types from the pool. */
function ruleArb(id: string): fc.Arbitrary<RulePackRule> {
  return fc
    .record({
      requiredType: evidenceTypeArb,
      hasMaxAge: fc.boolean(),
      maxAgeDays: fc.integer({ min: 1, max: 3650 }),
      hasContradicts: fc.boolean(),
      contradicts: fc.array(evidenceTypeArb, { minLength: 1, maxLength: 3 }),
    })
    .map(r => {
      const rule: RulePackRule = {
        id,
        requiredType: r.requiredType,
        description: { en: 'Synthetic rule', uk: 'Synthetic rule (uk)' },
      };
      if (r.hasMaxAge) rule.maxAgeDays = r.maxAgeDays;
      if (r.hasContradicts) rule.contradicts = r.contradicts;
      return rule;
    });
}

/** Generates a valid RulePack with 1–4 rules. */
const rulePackArb: fc.Arbitrary<RulePack> = fc
  .array(fc.constant(null), { minLength: 1, maxLength: 4 })
  .chain(arr => {
    const ruleArbs = arr.map((_, i) => ruleArb(`rule-${String(i + 1).padStart(2, '0')}`));
    return fc.tuple(...(ruleArbs as [fc.Arbitrary<RulePackRule>])).map(rules => ({
      id: 'pack-synth',
      version: '1.0.0',
      label: { en: 'Synthetic Pack', uk: 'Synthetic Pack (uk)' },
      rules: rules as RulePackRule[],
    }));
  });

/** Evaluation date fixed to avoid complexity with generated dates. */
const evalDate = '2024-01-01';

/**
 * Deterministic Fisher-Yates shuffle using a simple LCG.
 * Always produces a valid permutation of the input array.
 */
function deterministicShuffle<T>(arr: readonly T[], seed: number): T[] {
  const copy = [...arr];
  // Use absolute value to handle negative seeds
  let s = Math.abs(seed) % 2147483647;
  for (let i = copy.length - 1; i > 0; i--) {
    // LCG step
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    // j is always in [0, i], so this is safe
    const tmp = copy[i];
    copy[i] = copy[j]!;
    copy[j] = tmp!;
  }
  return copy;
}

function isResult(r: unknown): r is EvaluationResult {
  return typeof r === 'object' && r !== null && !('code' in r);
}

// ---- Properties -----------------------------------------------------------------

describe('property-based tests', () => {
  it('Property 1 — Determinism: same inputs always produce the same result', () => {
    fc.assert(
      fc.property(claimFileArb, rulePackArb, (claim, pack) => {
        const r1 = evaluate(claim, pack, evalDate);
        const r2 = evaluate(claim, pack, evalDate);
        expect(r1).toEqual(r2);
      }),
      { numRuns: 100 },
    );
  });

  it('Property 2 — Order independence (evidence): shuffling evidence does not change result', () => {
    fc.assert(
      fc.property(claimFileArb, rulePackArb, fc.integer({ min: 1, max: 2147483646 }), (claim, pack, seed) => {
        const shuffledClaim: ClaimFile = {
          ...claim,
          evidence: deterministicShuffle(claim.evidence, seed),
        };
        const r1 = evaluate(claim, pack, evalDate);
        const r2 = evaluate(shuffledClaim, pack, evalDate);
        expect(r1).toEqual(r2);
      }),
      { numRuns: 100 },
    );
  });

  it('Property 3 — Order independence (rules): shuffling rules does not change result', () => {
    fc.assert(
      fc.property(claimFileArb, rulePackArb, fc.integer({ min: 1, max: 2147483646 }), (claim, pack, seed) => {
        const shuffledPack: RulePack = {
          ...pack,
          rules: deterministicShuffle(pack.rules, seed),
        };
        const r1 = evaluate(claim, pack, evalDate);
        const r2 = evaluate(claim, shuffledPack, evalDate);
        expect(r1).toEqual(r2);
      }),
      { numRuns: 100 },
    );
  });

  it('Property 4 — Monotonicity (adding evidence): adding evidence never introduces new gaps', () => {
    fc.assert(
      fc.property(claimFileArb, rulePackArb, evidenceItemArb, (claim, pack, extraItem) => {
        const r1 = evaluate(claim, pack, evalDate);
        if (!isResult(r1)) return; // skip if inputs are invalid (shouldn't happen with our arbs)

        // Find a gap in r1 (if any) and add an item satisfying it
        if (r1.gaps.length === 0) return; // no gaps to satisfy, property trivially holds

        const targetType = r1.gaps[0].missingType;
        const satisfyingItem: EvidenceItem = { ...extraItem, type: targetType };
        const enrichedClaim: ClaimFile = {
          ...claim,
          evidence: [...claim.evidence, satisfyingItem],
        };

        const r2 = evaluate(enrichedClaim, pack, evalDate);
        if (!isResult(r2)) return;

        // Adding an item that satisfies a gap must not increase the gap count
        expect(r2.gaps.length).toBeLessThanOrEqual(r1.gaps.length);

        // The satisfied gap type must not appear in r2's gaps
        const r2GapTypes = new Set(r2.gaps.map(g => g.missingType));
        expect(r2GapTypes.has(targetType)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('Property 5 — Monotonicity (removing evidence): removing evidence never removes gaps', () => {
    fc.assert(
      fc.property(claimFileArb, rulePackArb, (claim, pack) => {
        if (claim.evidence.length === 0) return; // nothing to remove

        const r1 = evaluate(claim, pack, evalDate);
        if (!isResult(r1)) return;

        // Remove the last evidence item
        const reducedClaim: ClaimFile = {
          ...claim,
          evidence: claim.evidence.slice(0, -1),
        };

        const r2 = evaluate(reducedClaim, pack, evalDate);
        if (!isResult(r2)) return;

        // Every gap in r1 must still be present in r2 (removing evidence cannot remove gaps)
        const r2GapKeys = new Set(r2.gaps.map(g => `${g.ruleId}:${g.missingType}`));
        for (const gap of r1.gaps) {
          expect(r2GapKeys.has(`${gap.ruleId}:${gap.missingType}`)).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });
});
