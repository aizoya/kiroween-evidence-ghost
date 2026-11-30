import type { EvidenceItem, RulePack } from '../engine/types.js';
import { extractText } from '../intake/extract.js';
import { countPdfPages } from '../capture/pdfInfo.js';
import type { AppealInfo } from '../report/transfer.js';
// The real public FEMA fact sheet from docs/samples. Vite copies it into the build as one file.
import publicPdfUrl from '../../docs/samples/fema_8_tips_appealing_decision.pdf?url';
import { buildSampleItems, sampleAppeal, SAMPLE_PUBLIC_PDF_NAME } from './sampleStory.js';

export interface LoadedSample {
  items: EvidenceItem[];
  appeal: AppealInfo;
}

/**
 * Builds the sample story in the browser. The public PDF is read with the same code a person's
 * PDF goes through (text layer, page count). Everything comes from files in the app itself.
 */
export async function loadSampleStory(today: string, pack: RulePack): Promise<LoadedSample> {
  const response = await fetch(publicPdfUrl);
  if (!response.ok) throw new Error(`sample PDF: HTTP ${response.status}`);
  const file = new File([await response.blob()], SAMPLE_PUBLIC_PDF_NAME, { type: 'application/pdf' });
  const text = await extractText(file);
  const pageCount = await countPdfPages(file);
  return { items: buildSampleItems(today, pack, { text, pageCount }), appeal: sampleAppeal(today) };
}
