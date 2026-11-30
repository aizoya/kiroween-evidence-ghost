import type { ClaimFile, EvidenceItem } from '../engine/types.js';

/**
 * Every document in the sample story has a source name that starts with this. The mark lives in
 * the data itself, so it is carried into the report, the appeal sheet and any exported file
 * without a separate flag that could get lost.
 */
export const SAMPLE_PREFIX = 'SAMPLE - ';

export const isSampleItem = (item: Pick<EvidenceItem, 'source'>): boolean => item.source.startsWith(SAMPLE_PREFIX);

/** True when the file holds any sample document. */
export const hasSample = (claim: Pick<ClaimFile, 'evidence'>): boolean => claim.evidence.some(isSampleItem);
