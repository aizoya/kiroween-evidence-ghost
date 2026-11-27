import { describe, it, expect } from 'vitest';
import { validateRulePack, isValidationError } from '../validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import rd4uPackRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };

describe('rule pack schema validation', () => {
  it('fema-individual-assistance.json passes validateRulePack', () => {
    const result = validateRulePack(femaPackRaw);
    expect(isValidationError(result)).toBe(false);
  });

  it('rd4u-a3-1.json passes validateRulePack', () => {
    const result = validateRulePack(rd4uPackRaw);
    expect(isValidationError(result)).toBe(false);
  });
});
