import type { ClaimFile, EvaluationResult, RulePack, ValidationError } from './types.js';
import { validateClaimFile, validateRulePack, isValidationError } from './validate.js';
import { detectGaps, detectNotRequired } from './gaps.js';
import { detectStaleness } from './staleness.js';
import { detectContradictions } from './contradictions.js';
import { deriveReadinessConditions } from './readiness.js';

/**
 * Evaluates a claim file against a rule pack at the given evaluation date.
 *
 * Returns an EvaluationResult when inputs are valid, or a ValidationError when
 * either the claim file or rule pack fails validation.
 *
 * Never throws for invalid input.
 *
 * @param claimFile     - The claim file value to evaluate (may be unknown at runtime)
 * @param rulePack      - The rule pack value to apply (may be unknown at runtime)
 * @param evaluationDate - ISO 8601 calendar date string used as "today"
 */
export function evaluate(
  claimFile: unknown,
  rulePack: unknown,
  evaluationDate: string,
): EvaluationResult | ValidationError {
  // 1. Validate claim file
  const validatedClaim = validateClaimFile(claimFile);
  if (isValidationError(validatedClaim)) {
    return validatedClaim;
  }

  // 2. Validate rule pack
  const validatedPack = validateRulePack(rulePack);
  if (isValidationError(validatedPack)) {
    return validatedPack;
  }

  const claim: ClaimFile = validatedClaim;
  const pack: RulePack = validatedPack;

  // 3–5. Run detectors
  const gaps = detectGaps(claim, pack);
  const notRequired = detectNotRequired(claim, pack);
  const staleItems = detectStaleness(claim, pack, evaluationDate);
  const contradictions = detectContradictions(claim, pack);

  // 6. Derive readiness conditions
  const readinessConditions = deriveReadinessConditions(gaps, staleItems, contradictions, pack);

  // 7. Assemble result
  return {
    ready: gaps.length === 0 && staleItems.length === 0 && contradictions.length === 0,
    gaps,
    notRequired,
    staleItems,
    contradictions,
    readinessConditions,
    evaluatedAt: evaluationDate,
  };
}
