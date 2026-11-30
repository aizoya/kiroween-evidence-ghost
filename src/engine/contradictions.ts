import { necessityOf } from './types.js';
import { requiredTypeSet } from './gaps.js';
import type { ClaimFile, Contradiction, RulePack } from './types.js';

/**
 * Returns one Contradiction for each pair of evidence types that cannot coexist.
 * Deduplicates by sorted [typeA, typeB] pair so the same logical conflict is only
 * emitted once even if triggered by multiple rules.
 * When multiple rules trigger the same pair, the lexicographically smallest ruleId
 * is recorded — this guarantees the result is order-independent.
 * Output is sorted by typeA ascending, then typeB ascending.
 */
export function detectContradictions(
  claimFile: ClaimFile,
  rulePack: RulePack,
): Contradiction[] {
  const presentTypes = new Set(claimFile.evidence.map(e => e.type));
  // Only conflicts between required types count. A recommended or conditional document can
  // be added or removed without changing whether the file is ready.
  const requiredTypes = requiredTypeSet(rulePack);
  const notRequiredOnlyTypes = new Set(
    rulePack.rules.map(r => r.requiredType).filter(t => !requiredTypes.has(t)),
  );

  // Key: "typeA|typeB" (sorted); value: Contradiction with the smallest ruleId seen
  const seen = new Map<string, Contradiction>();

  for (const rule of rulePack.rules) {
    if (!rule.contradicts || rule.contradicts.length === 0) {
      continue;
    }

    if (necessityOf(rule) !== 'required') {
      continue;
    }
    // The rule's requiredType must be present
    if (!presentTypes.has(rule.requiredType)) {
      continue;
    }

    // Each type in the contradicts list that is also present creates a conflict
    for (const conflictingType of rule.contradicts) {
      if (!presentTypes.has(conflictingType) || notRequiredOnlyTypes.has(conflictingType)) {
        continue;
      }

      const [typeA, typeB] = [rule.requiredType, conflictingType].sort();
      const pairKey = `${typeA}|${typeB}`;

      const existing = seen.get(pairKey);
      if (!existing || rule.id.localeCompare(existing.ruleId) < 0) {
        // Record or replace with the lexicographically smaller ruleId
        seen.set(pairKey, {
          typeA,
          typeB,
          ruleId: rule.id,
          description: rule.description,
        });
      }
    }
  }

  return Array.from(seen.values()).sort((a, b) => {
    const aOrder = a.typeA.localeCompare(b.typeA);
    if (aOrder !== 0) return aOrder;
    return a.typeB.localeCompare(b.typeB);
  });
}
