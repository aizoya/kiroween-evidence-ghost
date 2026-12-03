/**
 * The piece of scanned text a value was read from, so the person can compare the value with what
 * the scan says at a glance (Task 10 A). The OCR engine is asked for text only, so there are no
 * image boxes to crop: the source is shown as the recognised line, with the matched words marked.
 * When the value cannot be found in the text, the result is null and the screen says
 * "Source not located"; nothing is guessed.
 */
import { locateTypeKeyword } from '../intake/classify.js';
import { locateDate } from '../intake/fields.js';

export interface SourceLine {
  /** Text of the line before the matched words (cut to MAX_CONTEXT characters). */
  before: string;
  /** The matched words, as the scan has them. */
  match: string;
  /** Text of the line after the matched words (cut to MAX_CONTEXT characters). */
  after: string;
}

export const MAX_CONTEXT = 40;

/** The line around text[start..end), with up to MAX_CONTEXT characters each side. */
export function lineAround(text: string, start: number, end: number): SourceLine {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const nl = text.indexOf('\n', end);
  const lineEnd = nl === -1 ? text.length : nl;
  let before = text.slice(lineStart, start);
  let after = text.slice(end, lineEnd);
  if (before.length > MAX_CONTEXT) before = `…${before.slice(-MAX_CONTEXT).trimStart()}`;
  if (after.length > MAX_CONTEXT) after = `${after.slice(0, MAX_CONTEXT).trimEnd()}…`;
  return { before: before.replace(/\s+/g, ' ').trimStart(), match: text.slice(start, end), after: after.replace(/\s+/g, ' ').trimEnd() };
}

/** Where a value (a subject, a name) is written in `text`, ignoring case and spacing. */
export function locateValue(text: string, value: string): { start: number; end: number } | null {
  const words = value.trim().split(/\s+/).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return null;
  const m = new RegExp(words.join('\\s+'), 'iu').exec(text);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}

export interface ValueSources {
  type: SourceLine | null;
  date: SourceLine | null;
  subject: SourceLine | null;
}

export interface ValueSpans {
  type: { start: number; end: number } | null;
  date: { start: number; end: number } | null;
  subject: { start: number; end: number } | null;
}

/** Where each value read from `text` is written. A value that is empty gets null. */
export function valueSpans(text: string, read: { type: string; date: string; subject: string }): ValueSpans {
  return {
    type: read.type ? locateTypeKeyword(text, read.type) : null,
    date: read.date ? locateDate(text, read.date) : null,
    subject: read.subject ? locateValue(text, read.subject) : null,
  };
}

/** The source line for each value read from `text`. A value that is empty gets null. */
export function valueSources(text: string, read: { type: string; date: string; subject: string }): ValueSources {
  const at = (span: { start: number; end: number } | null) => (span ? lineAround(text, span.start, span.end) : null);
  const spans = valueSpans(text, read);
  return { type: at(spans.type), date: at(spans.date), subject: at(spans.subject) };
}
