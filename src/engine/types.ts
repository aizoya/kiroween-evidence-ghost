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
  /** Pages in the document, when known. Used by the report and the appeal page-ID sheet. */
  pageCount?: number;
  /** Photo names in tray order, for a document made of several photos. */
  pageNames?: string[];
  /** The user added a document the app flagged as general guidance. */
  guidance?: boolean;
  /** Which values came from a low-confidence scan or from photo data and were not checked. */
  unverified?: Array<'date' | 'subject' | 'type'>;
  /**
   * No date was read from the document and none was typed. `date` then holds the day the item
   * was added, only because every item needs one; it is never shown as the document's date and
   * never starts or ends a window.
   */
  dateNotRead?: boolean;
  /** The scan of this document could not be read well (too little text, or the date or subject not read). */
  unreadable?: boolean;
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
  /**
   * The date on a document of this type starts a window of `maxAgeDays` days (for example the
   * FEMA appeal window starts on the decision letter date). The deadline helper reads this
   * flag and the day count from the pack; nothing is hard-coded in the UI.
   */
  anchorsDeadline?: boolean;
  /**
   * How much this item matters to readiness. Absent means "required", so older packs behave as
   * before. A missing "recommended" or "conditional" item never makes a file not ready.
   */
  necessity?: RuleNecessity;
  /** For "conditional" rules: when the item applies, in plain words. */
  appliesWhen?: LocalizedString;
  /** The date (YYYY-MM-DD) someone last read this rule's source. Absent when not known. */
  lastVerified?: string;
}
export type RuleNecessity = 'required' | 'recommended' | 'conditional';
/** The necessity of a rule, with the default applied. */
export const necessityOf = (rule: Pick<RulePackRule, 'necessity'>): RuleNecessity => rule.necessity ?? 'required';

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
  /** The date (YYYY-MM-DD) someone last read the pack's sources. Absent when not known. */
  lastVerified?: string;
  /** What this pack does NOT check, one plain sentence each. Shown in the report. */
  notChecked?: LocalizedString[];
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
 * A "recommended" or "conditional" item that is not in the claim file. It never blocks readiness.
 */
export interface NotRequiredGap extends Gap {
  necessity: 'recommended' | 'conditional';
  appliesWhen?: LocalizedString;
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
  /** Required items that are missing. Only these, with stale items and conflicts, decide `ready`. */
  gaps: Gap[];
  /** Helpful or conditional items that are missing. Never part of `ready`. */
  notRequired?: NotRequiredGap[];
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
