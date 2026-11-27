/**
 * A string available in English and Ukrainian.
 */
export interface LocalizedString {
  en: string;
  uk: string;
}

/**
 * A single piece of evidence in a claim file.
 */
export interface EvidenceItem {
  type: string;
  date: string;    // ISO 8601 calendar date, e.g. "2023-05-14"
  source: string;
  subject: string;
}

/**
 * A collection of evidence items for a particular kind of claim.
 */
export interface ClaimFile {
  claimType: string;
  evidence: EvidenceItem[];
}

/**
 * One rule within a rule pack.
 */
export interface RulePackRule {
  id: string;
  requiredType: string;
  maxAgeDays?: number;      // positive integer; absent means no staleness check
  contradicts?: string[];   // evidence types that conflict with requiredType
  description: LocalizedString;
  sourceUrl?: string;
}

/**
 * A versioned collection of rules that govern claim evaluation.
 */
export interface RulePack {
  id: string;
  version: string;
  label: LocalizedString;
  rules: RulePackRule[];
  sourceUrl?: string;
  disclaimer?: LocalizedString;
}

/**
 * A required evidence type that is absent from the claim file.
 */
export interface Gap {
  ruleId: string;
  missingType: string;
  description: LocalizedString;
}

/**
 * An evidence item that has aged past its allowed maximum.
 */
export interface StaleItem {
  type: string;
  itemDate: string;    // ISO 8601
  maxAgeDays: number;
  expiryDate: string;  // ISO 8601
}

/**
 * A pair of evidence types that cannot coexist under the given rule.
 */
export interface Contradiction {
  typeA: string;
  typeB: string;
  ruleId: string;
  description: LocalizedString;
}

/**
 * The structured result of evaluating a claim file against a rule pack.
 */
export interface EvaluationResult {
  ready: boolean;
  gaps: Gap[];
  staleItems: StaleItem[];
  contradictions: Contradiction[];
  readinessConditions: LocalizedString[];
  evaluatedAt: string;  // ISO 8601 — the caller-supplied date echoed back
}

/**
 * Returned when input validation fails; never thrown.
 */
export interface ValidationError {
  code: 'INVALID_CLAIM_FILE' | 'INVALID_RULE_PACK';
  message: string;
}
