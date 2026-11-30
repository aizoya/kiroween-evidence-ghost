import { describe, it, expect } from 'vitest';
import { detectStaleness } from '../staleness.js';
import type { ClaimFile, RulePack } from '../types.js';

function makeClaimFile(type: string, date: string): ClaimFile {
  return {
    claimType: 'claim_type_a',
    evidence: [{ type, date, source: 'src-01', subject: 'subj-ref-001' }],
  };
}

const packNoAge: RulePack = {
  id: 'pack-no-age',
  version: '1.0.0',
  label: { en: 'No Age Pack', uk: 'Пакет без обмеження' },
  rules: [
    {
      id: 'rule-01',
      requiredType: 'type_alpha',
      description: { en: 'Alpha', uk: 'Альфа' },
    },
  ],
};

const packWithAge: RulePack = {
  id: 'pack-with-age',
  version: '1.0.0',
  label: { en: 'Age Pack', uk: 'Пакет з обмеженням' },
  rules: [
    {
      id: 'rule-01',
      requiredType: 'type_alpha',
      maxAgeDays: 365,
      description: { en: 'Alpha', uk: 'Альфа' },
    },
  ],
};

describe('detectStaleness', () => {
  it('emits no stale items when rule has no maxAgeDays', () => {
    const claim = makeClaimFile('type_alpha', '2000-01-01');
    expect(detectStaleness(claim, packNoAge, '2024-01-01')).toEqual([]);
  });

  it('emits no stale item when evidence is within the window', () => {
    const claim = makeClaimFile('type_alpha', '2023-07-01');
    // expiryDate = 2023-07-01 + 365 days = 2024-06-30; eval = 2024-01-01
    expect(detectStaleness(claim, packWithAge, '2024-01-01')).toEqual([]);
  });

  it('does not flag item on the exact expiry date (boundary: stale means strictly before)', () => {
    // itemDate = 2023-01-01, maxAgeDays = 365, expiryDate = 2024-01-01
    const claim = makeClaimFile('type_alpha', '2023-01-01');
    // expiryDate == evaluationDate → NOT stale
    expect(detectStaleness(claim, packWithAge, '2024-01-01')).toEqual([]);
  });

  it('flags item one day past expiry as stale', () => {
    // itemDate = 2022-12-31, maxAgeDays = 365, expiryDate = 2023-12-31
    const claim = makeClaimFile('type_alpha', '2022-12-31');
    const result = detectStaleness(claim, packWithAge, '2024-01-01');
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('type_alpha');
    expect(result[0].expiryDate).toBe('2023-12-31');
  });

  it('computes and returns the correct expiryDate', () => {
    // itemDate = 2023-01-01, maxAgeDays = 90, expiryDate = 2023-04-01
    const pack: RulePack = {
      ...packWithAge,
      rules: [{ ...packWithAge.rules[0], maxAgeDays: 90 }],
    };
    const claim = makeClaimFile('type_alpha', '2023-01-01');
    const result = detectStaleness(claim, pack, '2023-06-01');
    expect(result).toHaveLength(1);
    expect(result[0].expiryDate).toBe('2023-04-01');
    expect(result[0].maxAgeDays).toBe(90);
    expect(result[0].itemDate).toBe('2023-01-01');
  });

  it('sorts output by type then itemDate ascending', () => {
    const pack: RulePack = {
      id: 'pack-multi',
      version: '1.0.0',
      label: { en: 'Multi', uk: 'Мульті' },
      rules: [
        {
          id: 'rule-01',
          requiredType: 'type_alpha',
          maxAgeDays: 10,
          description: { en: 'Alpha', uk: 'Альфа' },
        },
        {
          id: 'rule-02',
          requiredType: 'type_beta',
          maxAgeDays: 10,
          description: { en: 'Beta', uk: 'Бета' },
        },
      ],
    };
    const claim: ClaimFile = {
      claimType: 'claim_type_a',
      evidence: [
        { type: 'type_beta', date: '2020-01-01', source: 's', subject: 'x' },
        { type: 'type_alpha', date: '2020-01-05', source: 's', subject: 'x' },
        { type: 'type_alpha', date: '2020-01-01', source: 's', subject: 'x' },
      ],
    };
    const result = detectStaleness(claim, pack, '2024-01-01');
    expect(result[0].type).toBe('type_alpha');
    expect(result[0].itemDate).toBe('2020-01-01');
    expect(result[1].type).toBe('type_alpha');
    expect(result[1].itemDate).toBe('2020-01-05');
    expect(result[2].type).toBe('type_beta');
  });
});
