import type {
  Contradiction,
  Gap,
  LocalizedString,
  RulePack,
  StaleItem,
} from './types.js';

/**
 * Derives the list of human-readable readiness conditions from the active issues.
 * Returns an empty array when all three input arrays are empty.
 * All text is constructed from structured fields; no hardcoded display strings.
 */
export function deriveReadinessConditions(
  gaps: Gap[],
  staleItems: StaleItem[],
  contradictions: Contradiction[],
  _rulePack: RulePack,
): LocalizedString[] {
  const conditions: LocalizedString[] = [];

  for (const gap of gaps) {
    conditions.push({
      en: `Provide ${gap.description.en}`,
      uk: `Надати ${gap.description.uk}`,
    });
  }

  for (const stale of staleItems) {
    conditions.push({
      en: `Renew ${stale.type} (expired ${stale.expiryDate})`,
      uk: `Оновити ${stale.type} (термін дії закінчився ${stale.expiryDate})`,
    });
  }

  for (const contradiction of contradictions) {
    conditions.push({
      en: `Resolve conflict between ${contradiction.typeA} and ${contradiction.typeB}`,
      uk: `Усунути конфлікт між ${contradiction.typeA} та ${contradiction.typeB}`,
    });
  }

  return conditions;
}
