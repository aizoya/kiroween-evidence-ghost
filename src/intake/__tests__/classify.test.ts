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

  // --- Guidance (excerpts quoted from docs/samples/fema_8_tips_appealing_decision.pdf) ---

  const TIPS_EXCERPT = [
    '8 Tips for Appealing FEMA’s Decision  Release Date: Jul 23, 2024  You may appeal any decision by FEMA regarding your application for Individual Assistance program.',
    'Documents from your insurance company which show your policy coverage and/or settlement is not enough to make essential home repairs',
    'Page printed at fema.gov/fact-sheet/8-tips-appealing-femas-decision   11/27/2026',
  ].join('  ');

  it('flags public guidance and types it by its heading, not by the word insurance', () => {
    const result = classifyText(TIPS_EXCERPT, femaPack);
    expect(result.isGuidance).toBe(true);
    expect(result.suggestedType).toBe('appeal_support');
    expect(result.suggestedType).not.toBe('insurance_document');
    expect(result.confidence).toBe('low');
  });

  it('suggests no date for guidance', () => {
    expect(classifyText(TIPS_EXCERPT, femaPack).extractedDate).toBeNull();
  });

  it('does not flag an ordinary document as guidance', () => {
    expect(classifyText('utility bill for primary residence at this address', femaPack).isGuidance).toBe(false);
  });

  it('weights a labelled Re line over body keyword counts', () => {
    const filler = 'lorem ipsum dolor sit amet '.repeat(14);
    const text = `${filler}\nRe: Appeal of FEMA decision\nInsurance policy settlement coverage insurer details follow.`;
    const result = classifyText(text, femaPack);
    expect(result.suggestedType).toBe('appeal_support');
    expect(result.isGuidance).toBe(false);
  });

  // --- Ukrainian ---

  it('types Ukrainian damage text against the RD4U pack', () => {
    const result = classifyText('Акт обстеження: пошкодження будинку внаслідок обстрілу', rd4uPack);
    expect(result.suggestedType).toBe('damage_evidence');
    expect(result.confidence).toBe('high');
  });

  it('types a Ukrainian registry extract as ownership_document', () => {
    const result = classifyText('Витяг з Державного реєстру речових прав на нерухоме майно', rd4uPack);
    expect(result.suggestedType).toBe('ownership_document');
  });

  it('types a Ukrainian registration refusal as registration_attempt', () => {
    const result = classifyText('Відмова в державній реєстрації права власності на незареєстроване майно', rd4uPack);
    expect(result.suggestedType).toBe('registration_attempt');
  });

  it('types Ukrainian repair paperwork as repair_evidence', () => {
    const result = classifyText('Договір підряду та акт виконаних робіт', rd4uPack);
    expect(result.suggestedType).toBe('repair_evidence');
  });

  it('reads a Ukrainian labelled date and subject', () => {
    const result = classifyText('Заявник: Тестенко Тест\nДата: 22 березня 2024 р.\nПошкодження будинку', rd4uPack);
    expect(result.extractedSubject).toBe('Тестенко Тест');
    expect(result.extractedDate).toBe('2024-03-22');
  });
});
