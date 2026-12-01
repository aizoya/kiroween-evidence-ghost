// @vitest-environment node
/**
 * Prints what the app reads from the TEXT LAYER of each page of each real public PDF in docs/samples,
 * as JSON. Used once to draft docs/validation-data/real-docs-truth.json (a person then checks it).
 * Skipped unless DUMP_TEXT_LAYER=1:  DUMP_TEXT_LAYER=1 npx vitest run src/validation/__tests__/dumpTextLayer.test.ts
 */
import { describe, it } from 'vitest';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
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

describe.skipIf(!process.env.DUMP_TEXT_LAYER)('dump the text-layer reading of the real PDFs', () => {
  it('prints JSON', async () => {
    const out: unknown[] = [];
    const dir = resolve(ROOT, 'docs/samples');
    for (const file of readdirSync(dir).filter(f => f.endsWith('.pdf')).sort()) {
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(readFileSync(resolve(dir, file))), useWorkerFetch: false, useSystemFonts: true }).promise;
      for (let n = 1; n <= pdf.numPages; n++) {
        const content = await (await pdf.getPage(n)).getTextContent();
        const text = content.items.map((i: any) => ('str' in i ? i.str : '')).join(' ');
        const c = classifyText(text, fema);
        out.push({ file, page: n, chars: text.length, type: c.suggestedType, date: c.extractedDate, subject: c.extractedSubject, guidance: c.isGuidance });
      }
    }
    writeFileSync(resolve(ROOT, '.ocr-cache/text-layer-readings.json'), JSON.stringify(out, null, 1));
  });
});
