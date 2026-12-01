import type { EvidenceItem } from '../engine/types.js';

export interface ConfirmedDocument {
  /** File name, or the first photo's name. */
  sourceName: string;
  type: string;
  /** The date the user confirmed, or ''. */
  date: string;
  /** The subject, or ''. */
  subject: string;
  /** Today's date (YYYY-MM-DD), used when no date was confirmed. */
  today: string;
  pageCount?: number;
  pageNames?: string[];
  guidance?: boolean;
  /** The document type was suggested from scanned text and not checked by the person. */
  typeUnverified?: boolean;
  dateUnverified?: boolean;
  subjectUnverified?: boolean;
  /** The scan could not be read well: too little text, or the date or subject was not read. */
  unreadable?: boolean;
}

/**
 * The evidence item for a document the user confirmed. Same fallbacks the panel always
 * had (today's date when no date, the file name when no subject). Optional fields are
 * added only when they are known, so older files and tests see the same four fields.
 */
export function makeEvidenceItem(doc: ConfirmedDocument): EvidenceItem {
  const item: EvidenceItem = {
    type: doc.type,
    date: doc.date || doc.today,
    source: doc.sourceName,
    subject: doc.subject || doc.sourceName,
  };
  // No date was found or entered, so today's date stands in. It is recorded as unchecked, so
  // the report says "date not checked" instead of presenting a guess as a fact.
  const dateWasMissing = doc.date === '';
  if (doc.pageCount !== undefined && doc.pageCount >= 1) item.pageCount = Math.floor(doc.pageCount);
  if (doc.pageNames && doc.pageNames.length > 1) item.pageNames = [...doc.pageNames];
  if (doc.guidance) item.guidance = true;
  // Order is fixed (date, subject, type) so older tests and saved files keep their shape; "type"
  // is only ever added after the other two.
  const unverified: Array<'date' | 'subject' | 'type'> = [];
  if (doc.dateUnverified || dateWasMissing) unverified.push('date');
  if (doc.subjectUnverified) unverified.push('subject');
  if (doc.typeUnverified) unverified.push('type');
  if (unverified.length > 0) item.unverified = unverified;
  // The stored date is then only the day the item was added; it is shown as "date not read" and
  // never starts or ends a window (Task 10 E2: it used to look like the document's own date).
  if (dateWasMissing) item.dateNotRead = true;
  if (doc.unreadable) item.unreadable = true;
  return item;
}
