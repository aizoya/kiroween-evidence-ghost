import { describe, it, expect } from 'vitest';
import { deriveReadinessConditions } from '../readiness.js';
import type { Contradiction, Gap, RulePack, StaleItem } from '../types.js';

const dummyPack: RulePack = {
  id: 'pack-readiness',
  version: '1.0.0',
  label: { en: 'Readiness Pack', uk: 'Пакет готовності' },
  rules: [],
};

const gap: Gap = {
  ruleId: 'rule-01',
  missingType: 'type_alpha',
  description: { en: 'Alpha document', uk: 'Документ Альфа' },
};

const staleItem: StaleItem = {
  type: 'type_beta',
  itemDate: '2022-01-01',
  maxAgeDays: 365,
  expiryDate: '2023-01-01',
};

const contradiction: Contradiction = {
  typeA: 'type_alpha',
  typeB: 'type_gamma',
  ruleId: 'rule-01',
  description: { en: 'Alpha vs Gamma', uk: 'Альфа проти Гамма' },
};

describe('deriveReadinessConditions', () => {
  it('returns empty array when all inputs are empty', () => {
    expect(deriveReadinessConditions([], [], [], dummyPack)).toEqual([]);
  });

  it('returns one condition for one gap; both en and uk are non-empty strings', () => {
    const result = deriveReadinessConditions([gap], [], [], dummyPack);
    expect(result).toHaveLength(1);
    expect(typeof result[0].en).toBe('string');
    expect(result[0].en.length).toBeGreaterThan(0);
    expect(typeof result[0].uk).toBe('string');
    expect(result[0].uk.length).toBeGreaterThan(0);
  });

  it('stale item condition contains the expiry date', () => {
    const result = deriveReadinessConditions([], [staleItem], [], dummyPack);
    expect(result).toHaveLength(1);
    expect(result[0].en).toContain('2023-01-01');
    expect(result[0].uk).toContain('2023-01-01');
  });

  it('contradiction condition names both types', () => {
    const result = deriveReadinessConditions([], [], [contradiction], dummyPack);
    expect(result).toHaveLength(1);
    expect(result[0].en).toContain('type_alpha');
    expect(result[0].en).toContain('type_gamma');
  });

  it('returns conditions for all issues when all three arrays are populated', () => {
    const result = deriveReadinessConditions([gap], [staleItem], [contradiction], dummyPack);
    expect(result).toHaveLength(3);
  });
});
