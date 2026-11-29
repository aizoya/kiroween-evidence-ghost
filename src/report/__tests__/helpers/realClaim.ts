/**
 * Builds a claim file from the two REAL public FEMA PDFs in docs/samples/, the same way the
 * app does: read the text layer with pdf.js, classify it with the pack's rules, and make an
 * evidence item with makeEvidenceItem. Node only.
 */
import { resolve } from 'path';
import { readFileSync } from 'fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { SAMPLES_DIR, extractPdfText } from '../../../intake/__tests__/helpers/pdfNode.js';
import { classifyText, type ClassificationResult } from '../../../intake/classify.js';
import { makeEvidenceItem } from '../../evidenceItem.js';
import type { ClaimFile, EvidenceItem, RulePack } from '../../../engine/types.js';

export const SAMPLE_FILES = ['fema_8_tips_appealing_decision.pdf', 'fema_ia_decision_appeal_scenario.pdf'] as const;

/** Fixed as-of date for tests. */
export const EVAL_DATE = '2026-11-27';

export async function pdfPageCount(path: string): Promise<number> {
  const task = (pdfjs as any).getDocument({
    data: new Uint8Array(readFileSync(path)),
    useWorkerFetch: false,
    useSystemFonts: true,
    standardFontDataUrl: resolve(SAMPLES_DIR, '../../node_modules/pdfjs-dist/standard_fonts') + '/',
  });
  const pdf = await task.promise;
  const n = pdf.numPages as number;
  await task.destroy();
  return n;
}

export interface RealDocument {
  file: string;
  text: string;
  pageCount: number;
  classification: ClassificationResult;
  item: EvidenceItem;
}

export async function realDocuments(pack: RulePack): Promise<RealDocument[]> {
  const out: RealDocument[] = [];
  for (const file of SAMPLE_FILES) {
    const path = resolve(SAMPLES_DIR, file);
    const text = await extractPdfText(path);
    const pageCount = await pdfPageCount(path);
    const classification = classifyText(text, pack);
    const item = makeEvidenceItem({
      sourceName: file,
      type: classification.suggestedType,
      date: classification.extractedDate ?? '',
      subject: classification.extractedSubject ?? '',
      today: EVAL_DATE,
      pageCount,
      guidance: classification.isGuidance,
    });
    out.push({ file, text, pageCount, classification, item });
  }
  return out;
}

export async function realClaim(pack: RulePack): Promise<{ claim: ClaimFile; documents: RealDocument[] }> {
  const documents = await realDocuments(pack);
  return {
    claim: { claimType: 'fema-individual-assistance', evidence: documents.map(d => d.item) },
    documents,
  };
}
