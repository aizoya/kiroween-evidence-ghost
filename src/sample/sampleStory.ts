import type { EvidenceItem, RulePack } from '../engine/types.js';
import { classifyText } from '../intake/classify.js';
import { addDays } from '../report/dates.js';
import { makeEvidenceItem } from '../report/evidenceItem.js';
import type { AppealInfo } from '../report/transfer.js';
import { SAMPLE_PREFIX } from './marker.js';

/** The real public document used in the sample story. Its file is in docs/samples. */
export const SAMPLE_PUBLIC_PDF_NAME = 'fema_8_tips_appealing_decision.pdf';

const NOTE = 'SAMPLE - invented for the demo. Not a real person, case or letter.';

export interface SampleText {
  /** Name shown in the list. Starts with the sample mark. */
  sourceName: string;
  text: string;
}

/**
 * The invented documents. Dates are worked out from today so the story always shows a decision
 * letter that is recent and a bill that is current. Names and numbers are made up on purpose.
 */
export function sampleTexts(today: string): SampleText[] {
  const letterDate = addDays(today, -14);
  const billDate = addDays(today, -30);
  const policyDate = addDays(today, -200);
  return [
    {
      sourceName: `${SAMPLE_PREFIX}decision-letter.txt`,
      text: [
        NOTE,
        'Decision letter',
        'Re: Sample decision letter',
        'Name: Sample Applicant',
        `Date of decision: ${letterDate}`,
        'This invented letter stands in for the letter a person would receive.',
      ].join('\n'),
    },
    {
      sourceName: `${SAMPLE_PREFIX}utility-bill.txt`,
      text: [
        NOTE,
        'Utility bill',
        'Re: Sample utility bill for primary residence',
        'Name: Sample Applicant',
        `Statement date: ${billDate}`,
        'Electric service at the sample address. Amount shown: none, this is an example.',
      ].join('\n'),
    },
    {
      sourceName: `${SAMPLE_PREFIX}insurance-letter.txt`,
      text: [
        NOTE,
        'Insurance settlement letter',
        'Re: Sample insurance settlement',
        'Name: Sample Applicant',
        `Date: ${policyDate}`,
        'Invented insurance letter about a sample claim.',
      ].join('\n'),
    },
  ];
}

/** The appeal fields the story fills in. All invented. */
export function sampleAppeal(today: string): AppealInfo {
  return {
    applicationNumber: 'SAMPLE-0001',
    disasterNumber: 'SAMPLE-DR-0001',
    decisionLetterDate: addDays(today, -14),
    pages: null,
  };
}

/** Text and page count of the real public PDF, read by the same code a user's PDF goes through. */
export interface PublicPdf {
  text: string;
  pageCount?: number;
}

/**
 * The evidence items of the story. Each invented document goes through the real classifier and
 * the real item builder, the same as a document a person adds.
 */
export function buildSampleItems(today: string, pack: RulePack, publicPdf?: PublicPdf): EvidenceItem[] {
  const items: EvidenceItem[] = [];
  for (const doc of sampleTexts(today)) {
    const c = classifyText(doc.text, pack);
    items.push(
      makeEvidenceItem({
        sourceName: doc.sourceName,
        type: c.suggestedType,
        date: c.extractedDate ?? '',
        subject: c.extractedSubject ?? '',
        today,
        guidance: c.isGuidance,
      }),
    );
  }
  if (publicPdf) {
    const c = classifyText(publicPdf.text, pack);
    items.push(
      makeEvidenceItem({
        sourceName: `${SAMPLE_PREFIX}${SAMPLE_PUBLIC_PDF_NAME}`,
        type: c.suggestedType,
        date: c.extractedDate ?? '',
        subject: c.extractedSubject ?? '',
        today,
        pageCount: publicPdf.pageCount,
        guidance: c.isGuidance,
        dateUnverified: c.confidence === 'low' && c.extractedDate === null,
      }),
    );
  }
  return items;
}
