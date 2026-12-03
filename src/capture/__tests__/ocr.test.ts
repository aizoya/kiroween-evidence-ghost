// @vitest-environment node
/**
 * OCR on a rasterized page of the REAL public FEMA fact sheet
 * (docs/samples/fema_8_tips_appealing_decision.pdf, page 1), using the local
 * tessdata_fast files in public/tessdata. No network.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { runOcr, OcrAbortError, type OcrProgress } from '../../ocr/ocr.js';
import { LOW_OCR_CONFIDENCE } from '../ocrQuality.js';
import { FIXTURES_DIR, OCR_TEST_PATHS, cropPng } from './helpers/node.js';

const fixture = new Uint8Array(readFileSync(resolve(FIXTURES_DIR, 'fema_8_tips_page1.png')));
const TIMEOUT = 120_000;

describe('OCR on the rasterized real FEMA page', () => {
  it(
    'recovers key words and reports good confidence',
    async () => {
      const result = await runOcr([fixture], { lang: 'eng', paths: OCR_TEST_PATHS });
      const text = result.text.toLowerCase();
      expect(text).toContain('appeal');
      expect(text).toContain('fema');
      expect(text).toContain('deadline');
      expect(text).toContain('release date');
      expect(result.pages).toHaveLength(1);
      expect(result.confidence).toBeGreaterThan(LOW_OCR_CONFIDENCE);
      // Every word comes with its own score, for the scan quality badge and weak values first.
      const words = result.pages[0].words ?? [];
      expect(words.length).toBeGreaterThan(20);
      expect(words.some(word => word.text.toLowerCase().includes('deadline'))).toBe(true);
      expect(words.every(word => word.confidence >= 0 && word.confidence <= 100)).toBe(true);
    },
    TIMEOUT,
  );

  it(
    'reads pages one at a time, in order, with progress that ends at 1',
    async () => {
      const title = await cropPng(fixture, 150, 120, 1300, 160); // "8 Tips for Appealing FEMA's Decision"
      const tip1 = await cropPng(fixture, 150, 480, 1300, 220); // "TIP 1: Know Your Deadline" and its text
      const seen: OcrProgress[] = [];
      const result = await runOcr([title, tip1], {
        lang: 'eng',
        paths: OCR_TEST_PATHS,
        onProgress: p => seen.push(p),
      });

      expect(result.pages).toHaveLength(2);
      expect(result.pages[0].text.toLowerCase()).toContain('appealing');
      expect(result.pages[1].text.toLowerCase()).toContain('deadline');
      expect(result.text.indexOf(result.pages[0].text)).toBeLessThan(result.text.indexOf(result.pages[1].text));
      expect(result.text).toContain('\n\n');

      const overall = seen.map(p => p.overall);
      expect(overall.length).toBeGreaterThan(2);
      expect([...overall].sort((a, b) => a - b)).toEqual(overall); // never goes backwards
      expect(overall[overall.length - 1]).toBe(1);
      expect(new Set(seen.map(p => p.page))).toEqual(new Set([1, 2]));
      expect(seen.every(p => p.pageCount === 2)).toBe(true);
      // One page at a time: once page 2 starts, page 1 never reappears.
      const pages = seen.map(p => p.page);
      expect(pages).toEqual([...pages].sort((a, b) => a - b));
    },
    TIMEOUT,
  );

  it('rejects at once when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      runOcr([fixture], { lang: 'eng', paths: OCR_TEST_PATHS, signal: controller.signal }),
    ).rejects.toBeInstanceOf(OcrAbortError);
  });

  it(
    'cancels in the middle of a page and ends promptly',
    async () => {
      const controller = new AbortController();
      const started = Date.now();
      let abortedAt = 0;
      const run = runOcr([fixture, fixture, fixture], {
        lang: 'eng',
        paths: OCR_TEST_PATHS,
        signal: controller.signal,
        onProgress: p => {
          if (!abortedAt && p.status === 'starting page') {
            abortedAt = Date.now();
            controller.abort();
          }
        },
      });
      await expect(run).rejects.toMatchObject({ name: 'AbortError' });
      expect(abortedAt).toBeGreaterThan(0);
      expect(Date.now() - abortedAt).toBeLessThan(3000);
      expect(Date.now() - started).toBeLessThan(60_000);
    },
    TIMEOUT,
  );

  it(
    'makes each page only when it is about to be read, one at a time',
    async () => {
      const title = await cropPng(fixture, 150, 120, 1300, 160);
      const tip1 = await cropPng(fixture, 150, 480, 1300, 220);
      const log: string[] = [];
      const make = (name: string, png: Uint8Array) => async () => {
        log.push(`make ${name}`);
        return png;
      };
      const result = await runOcr([make('title', title), make('tip1', tip1)], {
        lang: 'eng',
        paths: OCR_TEST_PATHS,
        onProgress: p => {
          if (p.status === 'page done') log.push(`done ${p.page}`);
        },
      });
      expect(result.pages).toHaveLength(2);
      // Each page is made once, in order, and page 2 is made only after page 1 is done.
      expect(log).toEqual(['make title', 'done 1', 'make tip1', 'done 2']);
      expect(result.pages[1].text.toLowerCase()).toContain('deadline');
    },
    TIMEOUT,
  );

  it('returns an empty result for no pages without loading anything', async () => {
    expect(await runOcr([], { lang: 'eng' })).toEqual({ text: '', confidence: 0, pages: [] });
  });
});

describe('local language data for every offered language', () => {
  // Real-document crop. English text read with the Ukrainian and Spanish models only
  // proves that each local traineddata.gz loads; it says nothing about their accuracy.
  it.each(['ukr', 'spa'] as const)(
    'loads %s from public/tessdata with no network',
    async lang => {
      const crop = await cropPng(fixture, 150, 120, 1300, 160);
      const result = await runOcr([crop], { lang, paths: OCR_TEST_PATHS });
      expect(typeof result.text).toBe('string');
      expect(result.pages).toHaveLength(1);
      expect(Number.isFinite(result.confidence)).toBe(true);
    },
    TIMEOUT,
  );
});
