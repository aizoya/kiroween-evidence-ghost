import { describe, it, expect } from 'vitest';
import { detectGaps } from '../gaps.js';
import type { ClaimFile, RulePack } from '../types.js';

const basePack: RulePack = {
  id: 'pack-gaps',
  version: '1.0.0',
  label: { en: 'Gap Pack', uk: 'Пакет прогалин' },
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

function makeItem(type: string) {
  return { type, date: '2023-06-01', source: 'src-01', subject: 'subj-ref-001' };
}

describe('detectGaps', () => {
  it('returns empty array when all required types are present', () => {
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [makeItem('type_alpha'), makeItem('type_beta')],
    };
    expect(detectGaps(claim, basePack)).toEqual([]);
  });

  it('returns one gap for one missing type', () => {
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [makeItem('type_alpha')],
    };
    const gaps = detectGaps(claim, basePack);
    expect(gaps).toHaveLength(1);
    expect(gaps[0].ruleId).toBe('rule-02');
    expect(gaps[0].missingType).toBe('type_beta');
  });

  it('returns one gap per missing type when multiple are absent', () => {
    const claim: ClaimFile = { claimType: 'claim_type_a', evidence: [] };
    const gaps = detectGaps(claim, basePack);
    expect(gaps).toHaveLength(2);
    // sorted by ruleId
    expect(gaps[0].ruleId).toBe('rule-01');
    expect(gaps[1].ruleId).toBe('rule-02');
  });

  it('no phantom gap when duplicate evidence items of the same type are present', () => {
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [makeItem('type_alpha'), makeItem('type_alpha'), makeItem('type_beta')],
    };
    expect(detectGaps(claim, basePack)).toEqual([]);
  });

  it('output is sorted by ruleId ascending', () => {
    const pack: RulePack = {
      ...basePack,
      rules: [
        { id: 'rule-zz', requiredType: 'type_z', description: { en: 'Z', uk: 'Z' } },
        { id: 'rule-aa', requiredType: 'type_a', description: { en: 'A', uk: 'A' } },
      ],
    };
    const claim: ClaimFile = { claimType: 'claim_type_a', evidence: [] };
    const gaps = detectGaps(claim, pack);
    expect(gaps[0].ruleId).toBe('rule-aa');
    expect(gaps[1].ruleId).toBe('rule-zz');
  });
});
