// @vitest-environment node
/**
 * The empty-text-layer to OCR path, on REAL document material:
 *  - fema_8_tips_page1_scanned.pdf: page 1 of the real FEMA fact sheet as an
 *    image-only PDF (a rasterized copy, see docs/samples/README.md)
 *  - docs/samples/fema_8_tips_appealing_decision.pdf: the real PDF with a text layer
 */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { extractWithOcrFallback, isPdfFile, MIN_TEXT_LAYER_CHARS } from '../scan.js';
import { classifyText } from '../../intake/classify.js';
import { applyOcrQuality, LOW_OCR_CONFIDENCE } from '../ocrQuality.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { FIXTURES_DIR, SAMPLES_DIR, nodeScanDeps, pdfTextLayer } from './helpers/node.js';

const packResult = validateRulePack(femaPackRaw);
if (isValidationError(packResult)) throw new Error(packResult.message);
const femaPack = packResult;

const scannedBytes = new Uint8Array(readFileSync(resolve(FIXTURES_DIR, 'fema_8_tips_page1_scanned.pdf')));
const realBytes = new Uint8Array(readFileSync(resolve(SAMPLES_DIR, 'fema_8_tips_appealing_decision.pdf')));
const scannedFile = new File([scannedBytes], 'scan.pdf', { type: 'application/pdf' });
const realFile = new File([realBytes], 'fema_8_tips_appealing_decision.pdf', { type: 'application/pdf' });
const TIMEOUT = 120_000;

describe('scanned PDF with an empty text layer', () => {
  it('the fixture really has no text layer', async () => {
    expect((await pdfTextLayer(scannedBytes)).trim()).toBe('');
  });

  it(
    'falls back to OCR and recovers the document text',
    async () => {
      const deps = nodeScanDeps();
      const ocr = vi.spyOn(deps, 'ocr');
      const rasterize = vi.spyOn(deps, 'rasterize');

      const result = await extractWithOcrFallback(scannedFile, 'eng', deps);

      expect(ocr).toHaveBeenCalledTimes(1);
      expect(rasterize).toHaveBeenCalledTimes(1);
      expect(result.source).toBe('ocr');
      expect(result.pages).toBe(1);
      expect(result.text.toLowerCase()).toContain('appeal');
      expect(result.text.toLowerCase()).toContain('fema');
      expect(result.confidence).toBeGreaterThan(LOW_OCR_CONFIDENCE);
    },
    TIMEOUT,
  );

  it(
    'the OCR text goes through the same classifier as any other text',
    async () => {
      const result = await extractWithOcrFallback(scannedFile, 'eng', nodeScanDeps());
      const classified = classifyText(result.text, femaPack);
      expect(classified.suggestedType).toBe('appeal_support');
      expect(classified.isGuidance).toBe(true);
      // Good OCR confidence leaves the date and subject flags down; low would raise them.
      const adjusted = applyOcrQuality(classified, result.confidence);
      expect(adjusted.ocrLowConfidence).toBe(false);
    },
    TIMEOUT,
  );
});

describe('PDF with a text layer', () => {
  it('uses the text layer and never calls rasterize or OCR', async () => {
    const deps = nodeScanDeps();
    const ocr = vi.spyOn(deps, 'ocr');
    const rasterize = vi.spyOn(deps, 'rasterize');

    const result = await extractWithOcrFallback(realFile, 'eng', deps);

    expect(result.source).toBe('text-layer');
    expect(result.confidence).toBeNull();
    expect(result.text).toContain('8 Tips for Appealing');
    expect(ocr).not.toHaveBeenCalled();
    expect(rasterize).not.toHaveBeenCalled();
  });
});

describe('non-PDF input', () => {
  it('a text file is never sent to OCR, even when it is empty', async () => {
    const deps = nodeScanDeps({ extractText: async () => '' });
    const ocr = vi.spyOn(deps, 'ocr');
    const result = await extractWithOcrFallback(new File([''], 'note.txt', { type: 'text/plain' }), 'eng', deps);
    expect(result.source).toBe('text-layer');
    expect(ocr).not.toHaveBeenCalled();
  });

  it('a text layer shorter than the minimum counts as empty', async () => {
    const short = 'x'.repeat(MIN_TEXT_LAYER_CHARS - 1);
    const long = 'x'.repeat(MIN_TEXT_LAYER_CHARS);
    const run = async (text: string) => {
      const deps = nodeScanDeps({
        extractText: async () => text,
        rasterize: async () => [new Uint8Array([1])],
        ocr: async () => ({ text: 'scanned', confidence: 90, pages: [{ text: 'scanned', confidence: 90 }] }),
      });
      return extractWithOcrFallback(scannedFile, 'eng', deps);
    };
    expect((await run(short)).source).toBe('ocr');
    expect((await run(long)).source).toBe('text-layer');
  });

  it('recognises PDFs by type or name', () => {
    expect(isPdfFile({ name: 'a.PDF', type: '' })).toBe(true);
    expect(isPdfFile({ name: 'a', type: 'application/pdf' })).toBe(true);
    expect(isPdfFile({ name: 'a.txt', type: 'text/plain' })).toBe(false);
  });
});
