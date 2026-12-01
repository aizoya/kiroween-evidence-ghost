/**
 * Pure field extractors for document intake: date, subject, guidance detection.
 * No I/O, no clock, no randomness.
 */

const EN_MONTHS =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const EN_MONTH_NUMBER: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

// Ukrainian genitive month names, as used in dates ("22 березня 2024").
const UK_MONTH_NUMBER: Record<string, number> = {
  січня: 1, лютого: 2, березня: 3, квітня: 4, травня: 5, червня: 6,
  липня: 7, серпня: 8, вересня: 9, жовтня: 10, листопада: 11, грудня: 12,
};
const UK_MONTHS = Object.keys(UK_MONTH_NUMBER).join('|');

const NOT_WORD_BEFORE = '(?<![\\p{L}\\d])';
const NOT_DIGIT_AFTER = '(?!\\d)';

interface DateCandidate {
  iso: string;
  start: number;
  end: number;
}

function toIso(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function enMonth(name: string): number {
  return EN_MONTH_NUMBER[name.toLowerCase().slice(0, 3)];
}

function collectCandidates(text: string): DateCandidate[] {
  const found: DateCandidate[] = [];

  const add = (m: RegExpExecArray, iso: string | null) => {
    if (iso) found.push({ iso, start: m.index, end: m.index + m[0].length });
  };

  // "July 23, 2024", "Jul 23, 2024", "July 23rd, 2024"
  const enMdy = new RegExp(
    `${NOT_WORD_BEFORE}(${EN_MONTHS})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})${NOT_DIGIT_AFTER}`,
    'giu',
  );
  for (const m of text.matchAll(enMdy)) add(m, toIso(+m[3], enMonth(m[1]), +m[2]));

  // "23 July 2024"
  const enDmy = new RegExp(
    `${NOT_WORD_BEFORE}(\\d{1,2})\\s+(${EN_MONTHS})\\.?,?\\s+(\\d{4})${NOT_DIGIT_AFTER}`,
    'giu',
  );
  for (const m of text.matchAll(enDmy)) add(m, toIso(+m[3], enMonth(m[2]), +m[1]));

  // "22 березня 2024", optional trailing "р."
  const ukDmy = new RegExp(
    `${NOT_WORD_BEFORE}(\\d{1,2})\\s+(${UK_MONTHS})\\s+(\\d{4})(?:\\s*р\\.?)?${NOT_DIGIT_AFTER}`,
    'giu',
  );
  for (const m of text.matchAll(ukDmy)) {
    add(m, toIso(+m[3], UK_MONTH_NUMBER[m[2].toLowerCase()], +m[1]));
  }

  // MM/DD/YYYY (US)
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/g)) {
    add(m, toIso(+m[3], +m[1], +m[2]));
  }

  // YYYY-MM-DD
  for (const m of text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
    add(m, toIso(+m[1], +m[2], +m[3]));
  }

  // DD.MM.YYYY (Ukrainian standard)
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/g)) {
    add(m, toIso(+m[3], +m[2], +m[1]));
  }

  // Order by position and drop candidates that overlap an earlier one.
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const result: DateCandidate[] = [];
  let lastEnd = -1;
  for (const c of found) {
    if (c.start >= lastEnd) {
      result.push(c);
      lastEnd = c.end;
    }
  }
  return result;
}

/** A date printed right after one of these is not the document's own date. */
const NOT_DOCUMENT_DATE_PHRASES = [
  'release date',
  'date released',
  'page printed',
  'printed at',
  'printed on',
  'last updated',
  'last reviewed',
  'on or after',
  'on or before',
  'no later than',
  'дата публікації',
  'надруковано',
];

/** A date printed right after one of these labels is the document's own date. */
const DATE_LABEL_RE =
  /(?:^|[^\p{L}])(?:date of (?:the )?(?:letter|decision|notice)|decision date|letter date|dated|дата(?:\s+(?:листа|рішення|документа))?)\s*[:\-–]?\s*$/u;

const CONTEXT_WINDOW = 90;

export interface ExtractDateOptions {
  /**
   * Accept a single unlabelled date when no labelled date exists.
   * Default true. Guidance documents pass false.
   */
  allowUnlabelled?: boolean;
}

/**
 * Returns an ISO 8601 calendar date (YYYY-MM-DD) or null.
 *
 * 1. The first date labelled as the letter or decision date.
 * 2. Otherwise, if allowed, the only distinct date that is not excluded
 *    (release, print, "on or after" dates are excluded).
 * 3. Otherwise null, so the user enters the date.
 */
export function extractDate(text: string, opts: ExtractDateOptions = {}): string | null {
  const allowUnlabelled = opts.allowUnlabelled ?? true;
  const candidates = collectCandidates(text);

  const unlabelled = new Set<string>();
  let prevEnd = 0;
  for (const c of candidates) {
    const before = text
      .slice(prevEnd, c.start)
      .slice(-CONTEXT_WINDOW)
      .toLowerCase();
    prevEnd = c.end;

    if (DATE_LABEL_RE.test(before)) return c.iso;
    if (NOT_DOCUMENT_DATE_PHRASES.some(p => before.includes(p))) continue;
    unlabelled.add(c.iso);
  }

  if (allowUnlabelled && unlabelled.size === 1) {
    return [...unlabelled][0];
  }
  return null;
}

/**
 * Where a date the app read (an ISO date from extractDate) is written in `text`: the offsets of
 * its first occurrence in any supported form, or null when it is not there.
 */
export function locateDate(text: string, iso: string): { start: number; end: number } | null {
  const hit = collectCandidates(text).find(c => c.iso === iso);
  return hit ? { start: hit.start, end: hit.end } : null;
}

// ---------------------------------------------------------------------------
// Subject
// ---------------------------------------------------------------------------

const MONTH_WORDS = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
  'січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень',
  'серпень', 'вересень', 'жовтень', 'листопад', 'грудень',
  ...Object.keys(UK_MONTH_NUMBER),
];

/**
 * Values that are never a subject: month names, placeholders and headings.
 * All entries are lowercase; comparison is case-insensitive.
 */
export const SUBJECT_STOP_LIST: readonly string[] = [
  ...MONTH_WORDS,
  'yes', 'no', 'none', 'n/a', 'na', 'unknown', 'not applicable', 'other',
  'release date', 'page', 'tip', 'decision', 'the scenario', 'the process',
  'the result', 'age', 'location', 'disaster',
  'так', 'ні', 'немає', 'невідомо', 'дата публікації',
];

const STOP_SET = new Set(SUBJECT_STOP_LIST);

const SUBJECT_LABELS =
  "name|applicant|claimant|re|subject|property address|заявник|ім['’ʼ]я|прізвище|тема|адреса майна";

const SUBJECT_HEAD_CHARS = 800;
const SUBJECT_MAX_CHARS = 60;
const SUBJECT_MAX_WORDS = 6;

function isAcceptableSubject(value: string): boolean {
  if (value.length === 0 || value.length > SUBJECT_MAX_CHARS) return false;
  if (!/\p{L}/u.test(value)) return false;
  if (value.split(' ').length > SUBJECT_MAX_WORDS) return false;
  if (STOP_SET.has(value.toLowerCase())) return false;
  // A colon means several fields ran together, for example when the fields are
  // separated by a single space. Return nothing rather than a run of fields.
  if (value.includes(':')) return false;
  return true;
}

/**
 * Returns the subject from a labelled field in the first 800 characters
 * (Name, Applicant, Claimant, Re, Subject, Property address, Заявник, ...),
 * or null. Headings and unlabelled phrases are never returned.
 */
export function extractSubject(text: string): string | null {
  const head = text.slice(0, SUBJECT_HEAD_CHARS);
  const labelRe = new RegExp(`(?:^|\\n|\\s{2,})(?:${SUBJECT_LABELS})\\s*:[ \\t]*`, 'giu');
  const nextFieldRe = /\n|\s{2,}[\p{L}'’ʼ]+(?: [\p{L}'’ʼ]+){0,3}:/u;

  for (const m of head.matchAll(labelRe)) {
    const rest = head.slice(m.index + m[0].length);
    const end = rest.search(nextFieldRe);
    const raw = end < 0 ? rest : rest.slice(0, end);
    const value = raw.replace(/\s+/g, ' ').trim().replace(/[,;.]+$/u, '').trim();
    if (isAcceptableSubject(value)) return value;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Guidance detection
// ---------------------------------------------------------------------------

/** Each regex is one signal that a text is public guidance, not a case document. */
const GUIDANCE_SIGNALS: readonly RegExp[] = [
  /release date/,
  /page printed|printed at/,
  /fema\.gov|disasterassistance\.gov/,
  /how to appeal/,
  /fact[ -]sheet/,
  /fi?ctional characters/,
  /tips for/,
];

/**
 * True when the text shows at least two distinct signals of public guidance
 * (fact sheet, "release date", fema.gov footer, "how to appeal", ...).
 */
export function looksLikeGuidance(text: string): boolean {
  const lower = text.toLowerCase();
  let count = 0;
  for (const re of GUIDANCE_SIGNALS) {
    if (re.test(lower)) count++;
  }
  return count >= 2;
}
