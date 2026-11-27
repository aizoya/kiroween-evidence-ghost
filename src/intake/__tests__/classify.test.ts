import { describe, it, expect } from 'vitest';
import { classifyText } from '../classify.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import rd4uPackRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };

const femaResult = validateRulePack(femaPackRaw);
if (isValidationError(femaResult)) throw new Error('FEMA pack invalid: ' + femaResult.message);
const femaPack = femaResult;

const rd4uResult = validateRulePack(rd4uPackRaw);
if (isValidationError(rd4uResult)) throw new Error('RD4U pack invalid: ' + rd4uResult.message);
const rd4uPack = rd4uResult;

describe('classifyText', () => {
  it('"utility bill" + "primary residence" → proof_of_occupancy, confidence high', () => {
    const result = classifyText('utility bill for primary residence at this address', femaPack);
    expect(result.suggestedType).toBe('proof_of_occupancy');
    expect(result.confidence).toBe('high');
  });

  it('"deed" only against rd4u pack → ownership_document, confidence low', () => {
    // "deed" is not in ownership_document keywords (only "deed of gift" is)
    // All types score 0, so default to first rule: ownership_document
    const result = classifyText('deed of the property', rd4uPack);
    expect(result.suggestedType).toBe('ownership_document');
    expect(result.confidence).toBe('low');
  });

  it('text with "01/15/2024" → extractedDate: "2024-01-15"', () => {
    const result = classifyText('Payment received on 01/15/2024 for services', femaPack);
    expect(result.extractedDate).toBe('2024-01-15');
  });

  it('no recognizable type → confidence low, suggestedType is non-null string', () => {
    const result = classifyText('xyzzy unrecognizable gibberish content here', femaPack);
    expect(result.confidence).toBe('low');
    expect(typeof result.suggestedType).toBe('string');
    expect(result.suggestedType.length).toBeGreaterThan(0);
  });

  it('classifyText is deterministic — same inputs produce same result', () => {
    const text = 'utility bill showing primary residence dated January 3, 2024';
    const result1 = classifyText(text, femaPack);
    const result2 = classifyText(text, femaPack);
    expect(result1).toEqual(result2);
  });

  it('guidance document that mentions every evidence type → confidence low', () => {
    // A FEMA fact-sheet or instruction PDF would mention all keyword groups.
    // The classifier must not return high confidence when the top score ties
    // with or barely leads the runner-up.
    const guidanceText = [
      'utility bill lease driver license primary residence',   // proof_of_occupancy
      'deed title registry mortgage tax receipt',              // proof_of_ownership
      'insurance policy settlement coverage insurer',         // insurance_document
      'passport identity identification national id',         // proof_of_identity
      'authorization power of attorney on behalf',            // third_party_authorization
      'appeal repair bid condemnation fema decision',         // appeal_support
    ].join(' ');
    const result = classifyText(guidanceText, femaPack);
    expect(result.confidence).toBe('low');
  });
});
