import { describe, it, expect } from 'vitest';
import { validateClaimFile, validateRulePack, isValidationError } from '../validate.js';
import minimalClaim from './fixtures/minimal.claim.json' with { type: 'json' };
import readyClaim from './fixtures/ready.claim.json' with { type: 'json' };
import gapsClaim from './fixtures/gaps.claim.json' with { type: 'json' };
import staleClaim from './fixtures/stale.claim.json' with { type: 'json' };
import exampleRulePack from './fixtures/example.rulepack.json' with { type: 'json' };

describe('fixture validation', () => {
  it('minimal.claim.json passes validateClaimFile', () => {
    const result = validateClaimFile(minimalClaim);
    expect(isValidationError(result)).toBe(false);
  });

  it('ready.claim.json passes validateClaimFile', () => {
    const result = validateClaimFile(readyClaim);
    expect(isValidationError(result)).toBe(false);
  });

  it('gaps.claim.json passes validateClaimFile', () => {
    const result = validateClaimFile(gapsClaim);
    expect(isValidationError(result)).toBe(false);
  });

  it('stale.claim.json passes validateClaimFile', () => {
    const result = validateClaimFile(staleClaim);
    expect(isValidationError(result)).toBe(false);
  });

  it('example.rulepack.json passes validateRulePack', () => {
    const result = validateRulePack(exampleRulePack);
    expect(isValidationError(result)).toBe(false);
  });
});
