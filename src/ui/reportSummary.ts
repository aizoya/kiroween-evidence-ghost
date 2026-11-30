import type { ReportModel } from '../report/buildReport.js';
import { fill } from './i18n/fill.js';

/** The two sentence templates, in either language. */
interface SummaryStrings {
  summary: string;
  summaryWithUnchecked: string;
}

/**
 * The one-sentence summary of a report. Items found but not checked are named on their own,
 * so "found with no problem" only ever counts items whose dates and subjects were checked.
 * The sentence with the extra clause is used only when there is such an item.
 */
export function reportSummarySentence(t: SummaryStrings, summary: ReportModel['summary']): string {
  const template = summary.presentUnchecked > 0 ? t.summaryWithUnchecked : t.summary;
  return fill(template, { ...summary });
}
