// @vitest-environment node
/** The example pack in docs/rule-pack-example is valid, works with the engine, and says it is an example (docs/RULE_PACKS.md). */
import { describe, it, expect } from 'vitest';
import { evaluate } from '../evaluate.js';
import { validateRulePack, isValidationError } from '../validate.js';
import type { EvaluationResult, RulePack } from '../types.js';
import exampleRaw from '../../../docs/rule-pack-example/example-generic-checklist.json' with { type: 'json' };

describe('example rule pack', () => {
  const v = validateRulePack(exampleRaw);
  it('passes the rule-pack schema', () => {
    expect(isValidationError(v) ? v.message : 'ok').toBe('ok');
  });
  const pack = v as RulePack;
  it('is labelled as an example in English and Ukrainian, and not official', () => {
    expect(pack.label.en).toMatch(/^Example/);
    expect(pack.disclaimer?.en).toMatch(/^Example rules, not official\./);
    expect(pack.disclaimer?.uk).toMatch(/^Приклади правил, не офіційні\./);
    for (const r of pack.rules) expect(r.description.en, r.id).toMatch(/^Example:/);
  });
  it('evaluates: two required items, one recommended, one conditional, and a 90-day window', () => {
    const empty = evaluate({ claimType: 'example', evidence: [] }, pack, '2026-12-01') as EvaluationResult;
    expect(empty.gaps.map(g => g.ruleId)).toEqual(['ex-01', 'ex-02']);
    expect((empty.notRequired ?? []).map(n => n.ruleId)).toEqual(['ex-03', 'ex-04']);
    const old = evaluate(
      { claimType: 'example', evidence: [{ type: 'proof_of_identity', date: '2026-01-01', source: 'a', subject: 'a' }, { type: 'proof_of_occupancy', date: '2026-01-01', source: 'b', subject: 'b' }] },
      pack,
      '2026-12-01',
    ) as EvaluationResult;
    expect(old.staleItems.map(s => s.type)).toEqual(['proof_of_occupancy']);
    expect(old.ready).toBe(false);
  });
});
