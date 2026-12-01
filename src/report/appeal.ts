/**
 * The appeal page-ID helper: a printable sheet that repeats the application and
 * disaster numbers on every page, plus a cover checklist. It is a helper, not an
 * official form. Pure functions; the view turns the model into text and print layout.
 */
import type { ClaimFile, EvaluationResult, LocalizedString, RulePack } from '../engine/types.js';
import { buildReport } from './buildReport.js';
import { anchorRule, appealWindow, type AppealWindow } from './deadline.js';
import type { AppealInfo } from './transfer.js';

export const ID_MAX_LENGTH = 30;
export const MIN_APPEAL_PAGES = 1;
export const MAX_APPEAL_PAGES = 200;

export type IdState = 'empty' | 'ok' | 'unusual';

export interface IdCheck {
  /** Trimmed, with runs of spaces collapsed. */
  value: string;
  state: IdState;
}

/**
 * A loose check of an application or disaster number. We do not know every format, so we
 * only look that it is made of letters, digits, hyphens, spaces and slashes and is not
 * long. An unusual value is a warning, never a block.
 */
export function checkId(raw: string): IdCheck {
  const value = raw.replace(/\s+/g, ' ').trim();
  if (value === '') return { value, state: 'empty' };
  const usual = value.length <= ID_MAX_LENGTH && /^[A-Za-z0-9 /-]+$/.test(value);
  return { value, state: usual ? 'ok' : 'unusual' };
}

const clampPages = (n: number) => Math.min(MAX_APPEAL_PAGES, Math.max(MIN_APPEAL_PAGES, Math.floor(n)));

/** The total of the pages of the documents in the claim (a document with no page count counts as 1). */
export function defaultAppealPages(claim: ClaimFile): number {
  return clampPages(claim.evidence.reduce((sum, e) => sum + (e.pageCount ?? 1), 0));
}

/** The number of pages to stamp: the user's number, or the default. */
export function appealPages(info: AppealInfo, claim: ClaimFile): number {
  return info.pages === null ? defaultAppealPages(claim) : clampPages(info.pages);
}

export interface DecisionLetterRef {
  date: string;
  source: string;
}

/**
 * The newest document of the pack's deadline type (for example the decision letter), or
 * null. Offered to the user as a prefill; never applied on its own.
 */
export function decisionLetterFromClaim(claim: ClaimFile, pack: RulePack): DecisionLetterRef | null {
  const rule = anchorRule(pack);
  if (!rule) return null;
  // A letter whose date was not read is never offered: its stored date is only the day it was added.
  const letters = claim.evidence
    .filter(e => e.type === rule.requiredType && !e.dateNotRead)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.source < b.source ? -1 : 1));
  return letters.length > 0 ? { date: letters[0].date, source: letters[0].source } : null;
}

export interface ChecklistLine {
  ruleId: string;
  description: LocalizedString;
  state: 'found' | 'missing';
  /** Found, but only on a date or subject that was not checked. Not shown as confirmed. */
  needsEye: boolean;
  /** File names of the documents found for this line, without repeats. */
  documents: string[];
}

export interface AppealSheet {
  application: IdCheck;
  disaster: IdCheck;
  totalPages: number;
  /** One per page, numbered 1 to totalPages. */
  stamps: Array<{ n: number; total: number }>;
  checklist: ChecklistLine[];
  /**
   * Documents the person supplied for recommended or conditional rules. Listed apart from the
   * checklist, never as missing. A recommended or conditional item that was not supplied is not here.
   */
  attached: ChecklistLine[];
  /** The window that starts on the letter date the user entered, or null. */
  window: AppealWindow | null;
}

export function buildAppealSheet(
  claim: ClaimFile,
  pack: RulePack,
  result: EvaluationResult,
  appeal: AppealInfo,
): AppealSheet {
  const totalPages = appealPages(appeal, claim);
  const report = buildReport(claim, pack, result);
  return {
    application: checkId(appeal.applicationNumber),
    disaster: checkId(appeal.disasterNumber),
    totalPages,
    stamps: Array.from({ length: totalPages }, (_, i) => ({ n: i + 1, total: totalPages })),
    checklist: report.requirements.map(r => ({
      ruleId: r.ruleId,
      description: r.description,
      state: r.status === 'missing' ? 'missing' : 'found',
      needsEye: r.needsEye,
      documents: [...new Set(r.documents.map(d => d.source))],
    })),
    attached: report.notRequired
      .filter(n => n.found)
      .map(n => ({
        ruleId: n.ruleId,
        description: n.description,
        state: 'found' as const,
        needsEye: n.needsEye,
        documents: [...new Set(n.documents.map(d => d.source))],
      })),
    window: appealWindow(pack, appeal.decisionLetterDate),
  };
}
