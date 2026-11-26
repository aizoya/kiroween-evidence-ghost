import { describe, it, expect } from 'vitest';
import { evaluate } from '../evaluate.js';
import type { ClaimFile, RulePack } from '../types.js';

const validPack: RulePack = {
  id: 'pack-eval',
  version: '1.0.0',
  label: { en: 'Eval Pack', uk: 'Пакет оцінки' },
  rules: [
    {
      id: 'rule-01',
      requiredType: 'type_alpha',
      description: { en: 'Alpha document', uk: 'Документ Альфа' },
    },
    {
      id: 'rule-02',
      requiredType: 'type_beta',
      description: { en: 'Beta document', uk: 'Документ Бета' },
    },
  ],
};

const readyClaim: ClaimFile = {
  claimType: 'claim_type_a',
  evidence: [
    { type: 'type_alpha', date: '2023-06-01', source: 'src-01', subject: 'subj-ref-001' },
    { type: 'type_beta', date: '2023-06-01', source: 'src-02', subject: 'subj-ref-002' },
  ],
};

const gapClaim: ClaimFile = {
  claimType: 'claim_type_a',
  evidence: [
    { type: 'type_alpha', date: '2023-06-01', source: 'src-01', subject: 'subj-ref-001' },
  ],
};

describe('evaluate', () => {
  it('returns ValidationError with INVALID_CLAIM_FILE for an invalid claim file', () => {
    const result = evaluate({ not: 'a claim file' }, validPack, '2024-01-01');
    expect(result).toMatchObject({ code: 'INVALID_CLAIM_FILE' });
  });

  it('returns ValidationError with INVALID_RULE_PACK for an invalid rule pack', () => {
    const result = evaluate(readyClaim, { not: 'a rule pack' }, '2024-01-01');
    expect(result).toMatchObject({ code: 'INVALID_RULE_PACK' });
  });

  it('returns ready:true with empty arrays for a fully satisfied claim file', () => {
    const result = evaluate(readyClaim, validPack, '2024-01-01');
    expect(result).toMatchObject({
      ready: true,
      gaps: [],
      staleItems: [],
      contradictions: [],
      readinessConditions: [],
    });
  });

  it('returns ready:false with one gap and non-empty readinessConditions', () => {
    const result = evaluate(gapClaim, validPack, '2024-01-01');
    expect('code' in result).toBe(false);
    if ('code' in result) return;
    expect(result.ready).toBe(false);
    expect(result.gaps).toHaveLength(1);
    expect(result.readinessConditions).toHaveLength(1);
  });

  it('evaluatedAt in result matches the supplied evaluationDate', () => {
    const date = '2024-07-15';
    const result = evaluate(readyClaim, validPack, date);
    expect('code' in result).toBe(false);
    if ('code' in result) return;
    expect(result.evaluatedAt).toBe(date);
  });
});
