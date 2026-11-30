import type { ClaimFile, Gap, RulePack } from './types.js';

/**
 * Returns one Gap for each rule whose requiredType has no matching evidence item.
 * Output is sorted by ruleId ascending.
 */
export function detectGaps(claimFile: ClaimFile, rulePack: RulePack): Gap[] {
  const presentTypes = new Set(claimFile.evidence.map(e => e.type));

  const gaps: Gap[] = [];

  for (const rule of rulePack.rules) {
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
