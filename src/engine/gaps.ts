import { necessityOf } from './types.js';
import type { ClaimFile, Gap, NotRequiredGap, RulePack } from './types.js';
/** Types asked for by at least one required rule. A type shared with a required rule counts as required. */
export function requiredTypeSet(rulePack: RulePack): Set<string> {
  return new Set(rulePack.rules.filter(r => necessityOf(r) === 'required').map(r => r.requiredType));
}
/**
 * Returns one Gap for each REQUIRED rule whose requiredType has no matching evidence item.
 * Rules marked "recommended" or "conditional" are not gaps; see detectNotRequired.
 * Output is sorted by ruleId ascending.
 */
export function detectGaps(claimFile: ClaimFile, rulePack: RulePack): Gap[] {
  const presentTypes = new Set(claimFile.evidence.map(e => e.type));
  const gaps: Gap[] = [];
  for (const rule of rulePack.rules) {
    if (necessityOf(rule) !== 'required') continue;
    if (!presentTypes.has(rule.requiredType)) {
      gaps.push({
        ruleId: rule.id,
        missingType: rule.requiredType,
        description: rule.description,
      });
    }
  }
  return gaps.sort((a, b) => a.ruleId.localeCompare(b.ruleId));
}
/**
 * Missing items from "recommended" and "conditional" rules. They are listed for the person to
 * read and never change `ready`. A type that a required rule also asks for is not listed here.
 * Output is sorted by ruleId ascending.
 */
export function detectNotRequired(claimFile: ClaimFile, rulePack: RulePack): NotRequiredGap[] {
  const presentTypes = new Set(claimFile.evidence.map(e => e.type));
  const requiredTypes = requiredTypeSet(rulePack);
  const out: NotRequiredGap[] = [];
  for (const rule of rulePack.rules) {
    const necessity = necessityOf(rule);
    if (necessity === 'required') continue;
    if (requiredTypes.has(rule.requiredType) || presentTypes.has(rule.requiredType)) continue;
    out.push({
      ruleId: rule.id,
      missingType: rule.requiredType,
      description: rule.description,
      necessity,
      ...(rule.appliesWhen ? { appliesWhen: rule.appliesWhen } : {}),
    });
  }
  return out.sort((a, b) => a.ruleId.localeCompare(b.ruleId));
}
