// Public API
export { evaluate } from './evaluate.js';
export { validateClaimFile, validateRulePack, isValidationError } from './validate.js';

// Types
export type {
  LocalizedString,
  EvidenceItem,
  ClaimFile,
  RulePackRule,
  RulePack,
  Gap,
  StaleItem,
  Contradiction,
  EvaluationResult,
  ValidationError,
} from './types.js';
