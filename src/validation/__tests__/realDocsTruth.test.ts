// @vitest-environment node
/**
 * docs/validation-data/real-docs-truth.json is checked by a person against the pages. This test
 * checks the file is well formed, that every page exists, and that the recorded text-layer reading
 * (what the app reads from the clean text of the page) has not drifted.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { classifyText } from '../../intake/classify.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };

const ROOT = resolve(__dirname, '../../..');
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = resolve(ROOT, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');
const fema = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r as RulePack;
})();
interface Entry {
  id: string;
  pdf: string;
  page: number;
  ocrLang: 'eng' | 'ukr';
  truth: { type: string; date: string; subject: string };
  textLayerReading: { type: string; date: string; subject: string };
}
const truth = JSON.parse(readFileSync(resolve(ROOT, 'docs/validation-data/real-docs-truth.json'), 'utf8')) as { pages: Entry[] };

describe('real-docs-truth.json', () => {
  it('has at least 12 pages from at least 6 different real documents, with unique ids', () => {
    expect(truth.pages.length).toBeGreaterThanOrEqual(12);
    expect(new Set(truth.pages.map(p => p.pdf)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(truth.pages.map(p => p.id)).size).toBe(truth.pages.length);
  });

  it('every page entry points at a file in docs/samples, has all three fields, and a valid date or "none"', () => {
    for (const p of truth.pages) {
      expect(existsSync(resolve(ROOT, p.pdf)), p.pdf).toBe(true);
      for (const f of ['type', 'date', 'subject'] as const) {
        expect(typeof p.truth[f], `${p.id}.${f}`).toBe('string');
        expect(typeof p.textLayerReading[f], `${p.id}.textLayerReading.${f}`).toBe('string');
      }
      expect(p.truth.date === 'none' || /^\d{4}-\d{2}-\d{2}$/.test(p.truth.date), p.id).toBe(true);
    }
  });

  it('the text-layer reading recorded for every page is what the app reads now (no drift)', async () => {
    const cache = new Map<string, Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>>();
    for (const p of truth.pages) {
      if (!cache.has(p.pdf)) {
        cache.set(p.pdf, await pdfjsLib.getDocument({ data: new Uint8Array(readFileSync(resolve(ROOT, p.pdf))), useWorkerFetch: false, useSystemFonts: true }).promise);
      }
      const doc = cache.get(p.pdf)!;
      const content = await (await doc.getPage(p.page)).getTextContent();
      const c = classifyText(content.items.map((i: any) => ('str' in i ? i.str : '')).join(' '), fema);
      expect({ type: c.suggestedType, date: c.extractedDate ?? 'none', subject: c.extractedSubject ?? 'none' }, p.id).toEqual(p.textLayerReading);
    }
  });

  it('says plainly where the app is already wrong on the clean text layer', () => {
    const wrong = truth.pages.filter(p => p.textLayerReading.date !== p.truth.date || (p.truth.type !== 'none' && p.textLayerReading.type !== p.truth.type));
    expect(wrong.map(p => p.id).sort()).toEqual([
      'fema_8_tips_appealing_decision-p2',
      'rd4u_claim_form_a3_1_en-p3',
      'rd4u_claim_form_a3_1_en-p5',
      'rd4u_claim_form_a3_1_uk-p3',
      'rd4u_claim_form_a3_1_uk-p5',
    ]);
  });
});
