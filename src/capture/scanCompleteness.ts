/**
 * "The scan may be incomplete." OCR can return high confidence for the part of a page it did read
 * and say nothing about the part it lost (a shadow across half the page does exactly that). The
 * only sign is how little text came back. This is a measured rule of thumb, not a proof.
 *
 * The threshold comes from the 16 validation images (docs/VALIDATION.md): a full letter gives 188
 * to 252 letters and digits per page; the pages that lost lines gave 27 to 65. 100 sits in the
 * gap. A real page that holds little text (a receipt, a small card) can fall under it, so the
 * note says "may" and asks the person to retake the photo in even light, nothing more.
 */
export const MIN_PAGE_CHARS = 100;

/**
 * Of two reads of the same pages, the better one: higher mean OCR confidence, and on a tie the one
 * with more letters and digits. The first read wins a full tie.
 */
export function betterScan<T extends { text: string; confidence: number }>(first: T, second: T): T {
  if (second.confidence > first.confidence) return second;
  if (second.confidence < first.confidence) return first;
  return countLettersAndDigits(second.text) > countLettersAndDigits(first.text) ? second : first;
}

/** Letters and digits in any script. Spaces, punctuation and stray marks do not count. */
export function countLettersAndDigits(text: string): number {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
}

/**
 * True when any page came back with fewer than MIN_PAGE_CHARS letters and digits, or when there
 * were no pages at all. Pass the text of each page, in order.
 */
export function scanMayBeIncomplete(pageTexts: readonly string[]): boolean {
  if (pageTexts.length === 0) return true;
  return pageTexts.some(text => countLettersAndDigits(text) < MIN_PAGE_CHARS);
}
