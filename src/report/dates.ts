/**
 * Calendar-date helpers for the report. Dates are plain YYYY-MM-DD strings with no
 * time zone. addDays uses the same arithmetic as the engine's staleness check, so a
 * deadline shown to the user always matches the date the engine calls "expired".
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

/** True for a real calendar date written YYYY-MM-DD (year 1900 to 2100). */
export function isCalendarDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const year = +m[1];
  const month = +m[2];
  const day = +m[3];
  if (year < MIN_YEAR || year > MAX_YEAR) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Today's date on this device's calendar, as YYYY-MM-DD. The app used the UTC date before,
 * which is a day off in the evening in the Americas; a printed report and a deadline should
 * match the calendar on the wall.
 */
export function localToday(now: Date = new Date()): string {
  const y = String(now.getFullYear()).padStart(4, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Add whole days to a YYYY-MM-DD date. The input must be a calendar date. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}
