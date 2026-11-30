import Ajv from 'ajv';
import type { ClaimFile, EvidenceItem, RulePack, ValidationError } from './types.js';
import rulePackSchema from '../schemas/rulePack.schema.json' with { type: 'json' };

const ajv = new Ajv({ allErrors: true });
const validateRulePackSchema = ajv.compile(rulePackSchema);

/**
 * Validates a plain value against the RulePack JSON Schema.
 * Returns the typed RulePack on success, or a ValidationError on failure.
 * Never throws for schema violations.
 */
export function validateRulePack(value: unknown): RulePack | ValidationError {
  const valid = validateRulePackSchema(value);
  if (!valid) {
    const details = (validateRulePackSchema.errors ?? [])
      .map(e => `${e.instancePath || '(root)'} ${e.message}`)
      .join('; ');
    return {
      code: 'INVALID_RULE_PACK',
      message: `Rule pack failed schema validation: ${details}`,
    };
  }
  return value as unknown as RulePack;
}

/**
 * Checks structural validity of a claim file value.
 * Returns the typed ClaimFile on success, or a ValidationError on failure.
 * Never throws for invalid input.
 */
export function validateClaimFile(value: unknown): ClaimFile | ValidationError {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {
      code: 'INVALID_CLAIM_FILE',
      message: 'Claim file must be a plain object.',
    };
  }

  const obj = value as Record<string, unknown>;

  if (typeof obj['claimType'] !== 'string' || obj['claimType'].length === 0) {
    return {
      code: 'INVALID_CLAIM_FILE',
      message: 'Claim file must have a non-empty "claimType" string field.',
    };
  }

  if (!Array.isArray(obj['evidence'])) {
    return {
      code: 'INVALID_CLAIM_FILE',
      message: 'Claim file must have an "evidence" array.',
    };
  }

  for (let i = 0; i < (obj['evidence'] as unknown[]).length; i++) {
    const item = (obj['evidence'] as unknown[])[i];
    const itemError = validateEvidenceItem(item, i);
    if (itemError) {
      return { code: 'INVALID_CLAIM_FILE', message: itemError };
    }
  }

  return value as ClaimFile;
}

function validateEvidenceItem(item: unknown, index: number): string | null {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    return `evidence[${index}] must be a plain object.`;
  }
  const e = item as Record<string, unknown>;
  for (const field of ['type', 'date', 'source', 'subject'] as const) {
    if (typeof e[field] !== 'string' || (e[field] as string).length === 0) {
      return `evidence[${index}].${field} must be a non-empty string.`;
    }
  }
  return null;
}

/**
 * Type guard: distinguishes a ValidationError from EvaluationResult / RulePack / ClaimFile.
 */
export function isValidationError(value: unknown): value is ValidationError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    ((value as ValidationError).code === 'INVALID_CLAIM_FILE' ||
      (value as ValidationError).code === 'INVALID_RULE_PACK')
  );
}
