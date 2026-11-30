import { describe, it, expect } from 'vitest';
import { validateRulePack, validateClaimFile } from '../validate.js';
import type { RulePack, ClaimFile } from '../types.js';

const validRulePack: RulePack = {
  id: 'pack-alpha',
  version: '1.0.0',
  label: { en: 'Alpha Pack', uk: 'Пакет Альфа' },
  rules: [
    {
      id: 'rule-01',
      requiredType: 'doc_type_x',
      description: { en: 'Document type X', uk: 'Документ типу X' },
    },
  ],
};

const validClaimFile: ClaimFile = {
  claimType: 'type_a',
  evidence: [
    {
      type: 'doc_type_x',
      date: '2023-01-15',
      source: 'authority-01',
      subject: 'subject-ref-001',
    },
  ],
};

describe('validateRulePack', () => {
  it('returns the parsed pack for a valid rule pack', () => {
    const result = validateRulePack(validRulePack);
    expect(result).toEqual(validRulePack);
  });

  it('returns ValidationError with code INVALID_RULE_PACK when id is missing', () => {
    const invalid = { ...validRulePack, id: undefined };
    const result = validateRulePack(invalid);
    expect(result).toMatchObject({ code: 'INVALID_RULE_PACK' });
  });

  it('returns ValidationError for maxAgeDays of -1', () => {
    const invalid = {
      ...validRulePack,
      rules: [
        {
          ...validRulePack.rules[0],
          maxAgeDays: -1,
        },
      ],
    };
    const result = validateRulePack(invalid);
    expect(result).toMatchObject({ code: 'INVALID_RULE_PACK' });
  });

  it('accepts maxAgeDays of 0 as invalid (must be >= 1)', () => {
    const invalid = {
      ...validRulePack,
      rules: [{ ...validRulePack.rules[0], maxAgeDays: 0 }],
    };
    const result = validateRulePack(invalid);
    expect(result).toMatchObject({ code: 'INVALID_RULE_PACK' });
  });

  it('does not throw — returns ValidationError instead', () => {
    expect(() => validateRulePack(null)).not.toThrow();
    const result = validateRulePack(null);
    expect(result).toMatchObject({ code: 'INVALID_RULE_PACK' });
  });
});

describe('validateClaimFile', () => {
  it('returns the typed claim file for a valid claim file', () => {
    const result = validateClaimFile(validClaimFile);
    expect(result).toEqual(validClaimFile);
  });

  it('returns ValidationError when claimType is missing', () => {
    const invalid = { evidence: [] };
    const result = validateClaimFile(invalid);
    expect(result).toMatchObject({ code: 'INVALID_CLAIM_FILE' });
  });

  it('returns ValidationError when input is not an object', () => {
    const result = validateClaimFile('not an object');
    expect(result).toMatchObject({ code: 'INVALID_CLAIM_FILE' });
  });

  it('returns ValidationError when evidence item is missing a required field', () => {
    const invalid = {
      claimType: 'type_a',
      evidence: [{ type: 'doc_type_x', date: '2023-01-15', source: 'auth-01' }],
    };
    const result = validateClaimFile(invalid);
    expect(result).toMatchObject({ code: 'INVALID_CLAIM_FILE' });
  });

  it('returns ValidationError when evidence is not an array', () => {
    const invalid = { claimType: 'type_a', evidence: 'not an array' };
    const result = validateClaimFile(invalid);
    expect(result).toMatchObject({ code: 'INVALID_CLAIM_FILE' });
  });
});
