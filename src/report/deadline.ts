import type { RulePack, RulePackRule } from '../engine/types.js';
import { addDays, isCalendarDate } from './dates.js';

/**
 * The deadline helper reads its rule from the rule pack: a rule with
 * `anchorsDeadline: true` and `maxAgeDays`. The day count and the document type
 * that starts the window are data. Nothing about them is written in the UI.
 */
export interface AppealWindow {
  ruleId: string;
  /** Evidence type whose date starts the window (for example the decision letter). */
  anchorType: string;
  days: number;
  letterDate: string;
  /** Last day of the window, inclusive: letter date plus `days`. */
  lastDay: string;
  sourceUrl?: string;
}

/** The pack's deadline rule, or null when the pack has none. */
export function anchorRule(pack: RulePack): (RulePackRule & { maxAgeDays: number }) | null {
  const rule = pack.rules.find(r => r.anchorsDeadline === true && typeof r.maxAgeDays === 'number');
  return rule ? (rule as RulePackRule & { maxAgeDays: number }) : null;
}

/**
 * The end of the window that starts on `letterDate`, or null when the pack has no
 * deadline rule or the date is not a real calendar date.
 */
export function appealWindow(pack: RulePack, letterDate: string): AppealWindow | null {
  const rule = anchorRule(pack);
  if (!rule || !isCalendarDate(letterDate)) return null;
  return {
    ruleId: rule.id,
    anchorType: rule.requiredType,
    days: rule.maxAgeDays,
    letterDate,
    lastDay: addDays(letterDate, rule.maxAgeDays),
    sourceUrl: rule.sourceUrl ?? pack.sourceUrl,
  };
}
