/**
 * A readiness summary to hand to someone else (Task 11 C7): which requirements of which rule pack
 * are found, missing, past their window or in conflict, with no document text and no personal
 * values (no file names, subjects, document dates or appeal numbers). Deterministic: the same
 * claim, pack and date give the same bytes, whatever order the documents were added in.
 */
import type { ClaimFile, EvaluationResult, RulePack } from '../engine/types.js';
import { necessityOf } from '../engine/types.js';
import { buildReport } from './buildReport.js';
import { canonicalJson, sha256Hex } from './sha256.js';

export const SUMMARY_FORMAT = 'evidence-ghost-readiness-summary';
export const SUMMARY_VERSION = 1;

/** SHA-256 of the rule pack's canonical JSON: two packs with the same id and version but different rules differ here. */
export function rulePackHash(pack: RulePack): string {
  return sha256Hex(canonicalJson(pack));
}

export function readinessSummary(claim: ClaimFile, pack: RulePack, result: EvaluationResult): string {
  const report = buildReport(claim, pack, result);
  const necessity = new Map(pack.rules.map(r => [r.id, necessityOf(r)]));
  const summary = {
    format: SUMMARY_FORMAT,
    version: SUMMARY_VERSION,
    notice: 'Example rules, not official. Not a decision and not advice about any case.',
    personalValuesIncluded: false,
    evaluatedOn: result.evaluatedAt,
    rulePack: { id: pack.id, version: pack.version, sha256: rulePackHash(pack) },
    ready: report.ready,
    counts: { ...report.summary, needsEye: report.needsEyeCount, unreadableScans: report.unreadableCount },
    requirements: report.requirements.map(r => ({
      ruleId: r.ruleId,
      requiredType: r.requiredType,
      necessity: necessity.get(r.ruleId),
      status: r.status,
      documents: r.documents.length,
      needsEye: r.needsEye,
    })),
    notRequired: report.notRequired.map(n => ({
      ruleId: n.ruleId,
      requiredType: n.requiredType,
      necessity: n.necessity,
      supplied: n.found,
      documents: n.documents.length,
      needsEye: n.needsEye,
    })),
    sample: report.sample,
  };
  return `${canonicalJson(summary)}\n`;
}
