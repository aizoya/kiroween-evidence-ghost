import { necessityOf } from './types.js';
import type { ClaimFile, RulePack, StaleItem } from './types.js';

/**
 * Adds `maxAgeDays` calendar days to an ISO 8601 date string (YYYY-MM-DD).
 * Returns the resulting date as a YYYY-MM-DD string.
 */
function addDays(dateStr: string, days: number): string {
  const ms = Date.parse(dateStr);
  const result = new Date(ms + days * 86_400_000);
  return result.toISOString().slice(0, 10);
}

/**
 * Returns one StaleItem for every evidence item that has aged past its rule's window.
 * "Stale" means expiryDate is strictly before evaluationDate (i.e. expiryDate < evaluationDate).
 * Output is sorted by type ascending, then itemDate ascending.
 */
export function detectStaleness(
  claimFile: ClaimFile,
  rulePack: RulePack,
  evaluationDate: string,
): StaleItem[] {
  const staleItems: StaleItem[] = [];

  for (const rule of rulePack.rules) {
    if (rule.maxAgeDays === undefined) {
      continue;
    }
    // Only required items can make a file "not ready" by age.
    if (necessityOf(rule) !== 'required') {
      continue;
    }

    // An item whose date was not read has no real date, so it cannot be past (or inside) a window.
    const matchingItems = claimFile.evidence.filter(e => e.type === rule.requiredType && !e.dateNotRead);

    for (const item of matchingItems) {
      const expiryDate = addDays(item.date, rule.maxAgeDays);
      if (expiryDate < evaluationDate) {
        staleItems.push({
          type: item.type,
          itemDate: item.date,
          maxAgeDays: rule.maxAgeDays,
          expiryDate,
        });
      }
    }
  }

  return staleItems.sort((a, b) => {
    const typeOrder = a.type.localeCompare(b.type);
    if (typeOrder !== 0) return typeOrder;
    const dateOrder = a.itemDate.localeCompare(b.itemDate);
    if (dateOrder !== 0) return dateOrder;
    return a.maxAgeDays - b.maxAgeDays;
  });
}
