import { describe, it, expect } from 'vitest';
import { detectContradictions } from '../contradictions.js';
import type { ClaimFile, RulePack } from '../types.js';

function makeItem(type: string) {
  return { type, date: '2023-06-01', source: 'src-01', subject: 'subj-ref-001' };
}

const packNoContradicts: RulePack = {
  id: 'pack-no-conflict',
  version: '1.0.0',
  label: { en: 'No Conflict', uk: 'Немає конфлікту' },
  rules: [
    { id: 'rule-01', requiredType: 'type_alpha', description: { en: 'A', uk: 'А' } },
    { id: 'rule-02', requiredType: 'type_beta', description: { en: 'B', uk: 'Б' } },
  ],
};

const packWithConflict: RulePack = {
  id: 'pack-conflict',
  version: '1.0.0',
  label: { en: 'Conflict', uk: 'Конфлікт' },
  rules: [
    {
      id: 'rule-01',
      requiredType: 'type_alpha',
      contradicts: ['type_gamma'],
      description: { en: 'Alpha', uk: 'Альфа' },
    },
    { id: 'rule-02', requiredType: 'type_beta', description: { en: 'Beta', uk: 'Бета' } },
    { id: 'rule-03', requiredType: 'type_gamma', description: { en: 'Gamma', uk: 'Гамма' } },
  ],
};

describe('detectContradictions', () => {
  it('returns empty array when no rules have contradicts lists', () => {
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [makeItem('type_alpha'), makeItem('type_beta')],
    };
    expect(detectContradictions(claim, packNoContradicts)).toEqual([]);
  });

  it('returns empty array when only one side of a conflicting pair is present', () => {
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [makeItem('type_alpha')],
    };
    expect(detectContradictions(claim, packWithConflict)).toEqual([]);
  });

  it('returns one contradiction when both sides of a conflict are present', () => {
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [makeItem('type_alpha'), makeItem('type_gamma')],
    };
    const result = detectContradictions(claim, packWithConflict);
    expect(result).toHaveLength(1);
    expect(result[0].typeA).toBe('type_alpha');
    expect(result[0].typeB).toBe('type_gamma');
    expect(result[0].ruleId).toBe('rule-01');
  });

  it('deduplicates when the same logical pair is triggered by two different rules', () => {
    const pack: RulePack = {
      id: 'pack-dup',
      version: '1.0.0',
      label: { en: 'Dup', uk: 'Дублікат' },
      rules: [
        {
          id: 'rule-01',
          requiredType: 'type_alpha',
          contradicts: ['type_beta'],
          description: { en: 'Alpha', uk: 'Альфа' },
        },
        {
          id: 'rule-02',
          requiredType: 'type_beta',
          contradicts: ['type_alpha'],
          description: { en: 'Beta', uk: 'Бета' },
        },
      ],
    };
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [makeItem('type_alpha'), makeItem('type_beta')],
    };
    const result = detectContradictions(claim, pack);
    // The pair (type_alpha, type_beta) must appear exactly once
    expect(result).toHaveLength(1);
    expect(result[0].typeA).toBe('type_alpha');
    expect(result[0].typeB).toBe('type_beta');
  });

  it('sorts output by typeA then typeB ascending', () => {
    const pack: RulePack = {
      id: 'pack-sort',
      version: '1.0.0',
      label: { en: 'Sort', uk: 'Сортування' },
      rules: [
        {
          id: 'rule-01',
          requiredType: 'type_zz',
          contradicts: ['type_aa'],
          description: { en: 'ZZ', uk: 'ЗЗ' },
        },
        {
          id: 'rule-02',
          requiredType: 'type_bb',
          contradicts: ['type_cc'],
          description: { en: 'BB', uk: 'ВВ' },
        },
      ],
    };
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [
        makeItem('type_zz'),
        makeItem('type_aa'),
        makeItem('type_bb'),
        makeItem('type_cc'),
      ],
    };
    const result = detectContradictions(claim, pack);
    expect(result[0].typeA).toBe('type_aa'); // sorted pair: aa < zz
    expect(result[1].typeA).toBe('type_bb');
  });
});
