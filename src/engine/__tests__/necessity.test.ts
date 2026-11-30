import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { evaluate } from '../evaluate.js';
import { isValidationError, validateRulePack } from '../validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack, RulePackRule } from '../types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import rd4uRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };

const L = (s: string) => ({ en: s, uk: s });
const TODAY = '2026-06-01';

const rule = (id: string, type: string, extra: Partial<RulePackRule> = {}): RulePackRule => ({
  id,
  requiredType: type,
  description: L(id),
  ...extra,
});

const pack = (rules: RulePackRule[]): RulePack => ({ id: 'p', version: '1', label: L('p'), rules });
/** The engine always fills `notRequired`; the type keeps it optional so older hand-made results still compile. */
const ok = (r: ReturnType<typeof evaluate>): EvaluationResult & { notRequired: NonNullable<EvaluationResult['notRequired']> } => {
  if (isValidationError(r)) throw new Error(r.message);
  return { ...r, notRequired: r.notRequired ?? [] };
};
const item = (type: string, date = '2026-05-01'): EvidenceItem => ({ type, date, source: `${type}.pdf`, subject: type });
const claim = (evidence: EvidenceItem[]): ClaimFile => ({ claimType: 'c', evidence });

describe('necessity: required is the default', () => {
  it('a rule with no necessity behaves as required', () => {
    const r = ok(evaluate(claim([]), pack([rule('a', 'ta')]), TODAY));
    expect(r.ready).toBe(false);
    expect(r.gaps.map(g => g.ruleId)).toEqual(['a']);
    expect(r.notRequired).toEqual([]);
  });
});

describe('necessity: recommended and conditional items never block readiness', () => {
  const p = pack([
    rule('req', 'treq'),
    rule('rec', 'trec', { necessity: 'recommended' }),
    rule('con', 'tcon', { necessity: 'conditional', appliesWhen: L('when X') }),
  ]);

  it('a file with only the required item is ready, and the others are listed apart', () => {
    const r = ok(evaluate(claim([item('treq')]), p, TODAY));
    expect(r.ready).toBe(true);
    expect(r.gaps).toEqual([]);
    expect(r.readinessConditions).toEqual([]);
    expect(r.notRequired.map(n => [n.ruleId, n.necessity])).toEqual([['con', 'conditional'], ['rec', 'recommended']]);
    expect(r.notRequired.find(n => n.ruleId === 'con')?.appliesWhen).toEqual(L('when X'));
  });

  it('a missing required item is still a gap', () => {
    const r = ok(evaluate(claim([item('trec')]), p, TODAY));
    expect(r.ready).toBe(false);
    expect(r.gaps.map(g => g.ruleId)).toEqual(['req']);
    expect(r.notRequired.map(n => n.ruleId)).toEqual(['con']);
  });

  it('an old recommended document is not stale for readiness, and a conflict with it is not a conflict', () => {
    const withAge = pack([
      rule('req', 'treq', { contradicts: ['trec'] }),
      rule('rec', 'trec', { necessity: 'recommended', maxAgeDays: 10, contradicts: ['treq'] }),
    ]);
    const r = ok(evaluate(claim([item('treq'), item('trec', '2020-01-01')]), withAge, TODAY));
    expect(r.ready).toBe(true);
    expect(r.staleItems).toEqual([]);
    expect(r.contradictions).toEqual([]);
  });

  it('a type that a required rule also asks for stays required', () => {
    const shared = pack([rule('a', 't'), rule('b', 't', { necessity: 'recommended' })]);
    const r = ok(evaluate(claim([]), shared, TODAY));
    expect(r.gaps.map(g => g.ruleId)).toEqual(['a']);
    expect(r.notRequired).toEqual([]);
  });
});

describe('necessity: property', () => {
  const necessity = fc.constantFrom<'recommended' | 'conditional'>('recommended', 'conditional');
  const date = fc.integer({ min: 0, max: 2000 }).map(n => new Date(Date.UTC(2020, 0, 1) + n * 86_400_000).toISOString().slice(0, 10));

  it('adding or removing recommended or conditional evidence never changes the required status', () => {
    fc.assert(
      fc.property(
        fc.array(necessity, { minLength: 1, maxLength: 4 }),
        fc.subarray(['r1', 'r2', 'r3'], { minLength: 0 }),
        fc.array(fc.tuple(fc.integer({ min: 0, max: 3 }), date), { maxLength: 6 }),
        fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
        fc.option(fc.integer({ min: 1, max: 400 }), { nil: undefined }),
        (necessities, requiredPresent, extraPicks, contradictFlags, maxAge) => {
          const rules: RulePackRule[] = [
            rule('r1', 'r1', { maxAgeDays: 365, contradicts: contradictFlags[0] ? ['n0', 'r2'] : undefined }),
            rule('r2', 'r2'),
            rule('r3', 'r3', { contradicts: contradictFlags[1] ? ['n1'] : undefined }),
            ...necessities.map((nec, i) =>
              rule(`n${i}`, `n${i}`, {
                necessity: nec,
                maxAgeDays: maxAge,
                contradicts: contradictFlags[2] ? ['r1', 'r3'] : undefined,
              }),
            ),
          ];
          const p = pack(rules);
          const base = requiredPresent.map(t => item(t, '2026-05-01'));
          const extras = extraPicks
            .filter(([i]) => i < necessities.length)
            .map(([i, d]) => item(`n${i}`, d));
          const without = ok(evaluate(claim(base), p, TODAY));
          const withExtras = ok(evaluate(claim([...base, ...extras]), p, TODAY));
          expect(withExtras.ready).toBe(without.ready);
          expect(withExtras.gaps).toEqual(without.gaps);
          expect(withExtras.staleItems).toEqual(without.staleItems);
          expect(withExtras.contradictions).toEqual(without.contradictions);
          expect(withExtras.readinessConditions).toEqual(without.readinessConditions);
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('the two real packs: necessity set from their cited sources', () => {
  const load = (raw: unknown): RulePack => {
    const r = validateRulePack(raw);
    if (isValidationError(r)) throw new Error(r.message);
    return r;
  };
  const fema = load(femaRaw);
  const rd4u = load(rd4uRaw);
  const byId = (p: RulePack) => Object.fromEntries(p.rules.map(r => [r.id, r.necessity ?? 'required']));

  it('FEMA: occupancy, ownership and the decision letter are required; identity and appeal support are recommended; insurance and third-party authorization are conditional', () => {
    expect(byId(fema)).toEqual({
      'fema-01': 'required',
      'fema-02': 'required',
      'fema-03': 'conditional',
      'fema-04': 'recommended',
      'fema-05': 'conditional',
      'fema-06': 'recommended',
      'fema-07': 'required',
    });
  });

  it('RD4U A3.1: ownership is required; damage evidence is recommended; repairs and registration attempts are conditional', () => {
    expect(byId(rd4u)).toEqual({
      'rd4u-01': 'required',
      'rd4u-02': 'recommended',
      'rd4u-03': 'conditional',
      'rd4u-04': 'conditional',
    });
  });

  it('every conditional rule says when it applies, in English and Ukrainian', () => {
    for (const p of [fema, rd4u]) {
      for (const r of p.rules.filter(x => x.necessity === 'conditional')) {
        expect(r.appliesWhen?.en, `${r.id} en`).toBeTruthy();
        expect(r.appliesWhen?.uk, `${r.id} uk`).toBeTruthy();
      }
    }
  });

  it('FEMA: ownership and occupancy do not conflict; a normal file with both is ready', () => {
    for (const rule of fema.rules) expect(rule.contradicts ?? [], rule.id).toEqual([]);
    const r = ok(evaluate(claim([item('proof_of_occupancy'), item('proof_of_ownership'), item('decision_letter', '2026-05-20')]), fema, TODAY));
    expect(r.contradictions).toEqual([]);
    expect(r.ready).toBe(true);
  });

  it('FEMA: with the three required documents there is no gap, and the four others are listed apart', () => {
    const r = ok(evaluate(claim([item('proof_of_occupancy'), item('proof_of_ownership'), item('decision_letter', '2026-05-20')]), fema, TODAY));
    expect(r.gaps).toEqual([]);
    expect(r.notRequired.map(n => n.ruleId)).toEqual(['fema-03', 'fema-04', 'fema-05', 'fema-06']);
  });
});
