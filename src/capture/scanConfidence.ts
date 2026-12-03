/**
 * Scan confidence (suggested by a reader of the launch post): tesseract scores every word it
 * reads, so a blurry photo can be flagged as soon as it is read, and the values read from weak
 * words can be checked first.
 *
 * These scores never clear "Needs your eye": a confident scan can still be wrong (see
 * docs/VALIDATION.md), so every value read from a scan stays unchecked until the person checks it.
 * The scores only say which photo to retake and which value to look at first.
 */
import type { OcrWord } from '../ocr/ocr.js';
import { LOW_OCR_CONFIDENCE } from './ocrQuality.js';

export type ScanQuality = 'clear' | 'weak';

/** "Clear read" at or above LOW_OCR_CONFIDENCE, "Weak scan" below it. */
export function scanQuality(confidence: number): ScanQuality {
  return confidence < LOW_OCR_CONFIDENCE ? 'weak' : 'clear';
}

/** The score as a whole percentage, 0..100, for the screen. */
export function scorePercent(confidence: number): number {
  return Math.max(0, Math.min(100, Math.round(confidence)));
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The lowest word score among the scanned words that `value` was read from, or null when the
 * value is not found among the words (the person edited it, or it is empty). The lowest score is
 * used, not the mean: one blurred digit is enough to make a date wrong.
 */
export function valueConfidence(words: readonly OcrWord[], value: string): number | null {
  const needle = squash(value);
  if (needle === '' || words.length === 0) return null;
  // Lay the words out on one line, remembering where each one starts and ends.
  let line = '';
  const spans: Array<{ start: number; end: number; confidence: number }> = [];
  for (const word of words) {
    if (line) line += ' ';
    const start = line.length;
    line += word.text.toLowerCase();
    spans.push({ start, end: line.length, confidence: word.confidence });
  }
  // Whole words first, as the type and date are found: "lease" must not take the score of
  // "release", nor "1/2/2026" the score of "11/2/2026". Punctuation counts as a word edge.
  // A keyword found as the start of a longer word ("Appeal" in "Appealing") is read from that
  // word, so it takes that word's score when no whole-word match exists. Numbers never do.
  const isWordChar = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
  const isLetter = (ch: string | undefined) => ch !== undefined && /\p{L}/u.test(ch);
  const scoreAt = (at: number, end: number) => {
    const touched = spans.filter(s => s.start < end && s.end > at);
    return touched.length > 0 ? Math.min(...touched.map(s => s.confidence)) : null;
  };
  let prefixHit: number | null = null;
  for (let at = line.indexOf(needle); at !== -1; at = line.indexOf(needle, at + 1)) {
    const end = at + needle.length;
    const startsWord = !(isWordChar(line[at - 1]) && isWordChar(line[at]));
    const endsWord = !(isWordChar(line[end - 1]) && isWordChar(line[end]));
    if (!startsWord) continue;
    if (endsWord) return scoreAt(at, end);
    if (prefixHit === null && isLetter(line[end - 1]) && isLetter(line[end])) prefixHit = at;
  }
  if (prefixHit !== null) return scoreAt(prefixHit, prefixHit + needle.length);
  return null;
}

/** True when a value was found among the scanned words and its score is below LOW_OCR_CONFIDENCE. */
export function isWeakValue(score: number | null | undefined): boolean {
  return typeof score === 'number' && score < LOW_OCR_CONFIDENCE;
}

/**
 * Weak values first, the weakest at the top; everything else keeps its order. Used for the
 * "Needs your eye" card, so the value most likely to be misread is the first one checked.
 */
export function weakestFirst<T extends { score: number | null }>(rows: readonly T[]): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const wa = isWeakValue(a.row.score);
      const wb = isWeakValue(b.row.score);
      if (wa !== wb) return wa ? -1 : 1;
      if (wa && wb && a.row.score !== b.row.score) return (a.row.score as number) - (b.row.score as number);
      return a.index - b.index;
    })
    .map(x => x.row);
}
