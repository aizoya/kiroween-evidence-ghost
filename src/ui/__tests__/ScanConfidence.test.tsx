import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DocumentsPanel } from '../components/DocumentsPanel.js';
import { LangProvider } from '../context/LangContext.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { fill } from '../i18n/fill.js';
import type { ClaimFile } from '../../engine/types.js';
import type { OcrResult, OcrWord } from '../../ocr/ocr.js';

// As in CapturePanel.test.tsx: jsdom cannot run OCR, so the engine is replaced. Real OCR returning
// word scores is tested on a real FEMA page in src/capture/__tests__/ocr.test.ts.
vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../ocr/ocr.js', () => ({ runOcr: vi.fn() }));
vi.mock('../../capture/browserRaster.js', () => ({ renderPageToBlob: vi.fn(), rasterizePdfFile: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn() }));

import { runOcr } from '../../ocr/ocr.js';
import { renderPageToBlob } from '../../capture/browserRaster.js';

const packResult = validateRulePack(femaPackRaw);
if (isValidationError(packResult)) throw new Error(packResult.message);
const rulePack = packResult;

const jpegBytes = readFileSync(resolve(__dirname, '../../../docs/samples/commons_bright_lights_ceiling.jpg'));
const jpeg = (name: string) => new File([jpegBytes], name, { type: 'image/jpeg' });
const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence: [] };

const FULL_PAGE = 'This sentence stands in for the rest of a full printed page of an ordinary letter. '.repeat(3);
const LETTER = 'Decision letter\nRe: Sample decision letter\nName: Sample Applicant\nDate of decision: February 24, 2026';
const words = (text: string, score: (word: string) => number): OcrWord[] =>
  text.split(/\s+/).filter(Boolean).map(word => ({ text: word, confidence: score(word) }));

/** One OCR page per entry: its mean score and, optionally, a score for each word. */
const result = (pages: Array<{ confidence: number; score?: (word: string) => number }>): OcrResult => {
  const out = pages.map((p, i) => {
    const text = i === 0 ? `${LETTER}\n${FULL_PAGE}` : FULL_PAGE;
    return { text, confidence: p.confidence, words: words(text, p.score ?? (() => p.confidence)) };
  });
  return { text: out.map(p => p.text).join('\n\n'), confidence: out.reduce((s, p) => s + p.confidence, 0) / out.length, pages: out };
};

beforeEach(() => {
  vi.mocked(runOcr).mockReset();
  vi.mocked(renderPageToBlob).mockReset();
  vi.mocked(renderPageToBlob).mockImplementation(async () => new Blob(['page'], { type: 'image/png' }));
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

async function readPhotos(ocr: OcrResult, names = ['scan.jpg']) {
  const user = userEvent.setup();
  vi.mocked(runOcr).mockResolvedValue(ocr);
  const utils = render(
    <LangProvider>
      <DocumentsPanel claimFile={claim} onChange={vi.fn()} rulePack={rulePack} />
    </LangProvider>,
  );
  const input = utils.container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: names.map(jpeg) } });
  await screen.findByRole('heading', { name: `Pages (${names.length})` });
  await user.click(screen.getByRole('button', { name: en.capture.readText }));
  await screen.findByRole('button', { name: en.capture.useText });
  return { user };
}

const quality = () => document.querySelector('[data-scan-quality]') as HTMLElement;
const eyeRows = () => within(document.querySelector('[data-eye-card]') as HTMLElement).getAllByRole('button').map(b => b.textContent);

describe('scan quality badge', () => {
  it('gives each photo its own badge: "Clear read" or "Weak scan, retake the photo", with the score', async () => {
    await readPhotos(result([{ confidence: 93 }, { confidence: 41 }]), ['front.jpg', 'back.jpg']);
    expect(within(quality()).getByRole('heading', { name: en.capture.qualityHeading })).toBeInTheDocument();
    const rows = within(quality()).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('data-quality', 'clear');
    expect(rows[0].textContent).toContain(fill(en.capture.qualityPage, { n: 1 }));
    expect(rows[0].textContent).toContain(en.capture.qualityClear);
    expect(rows[0].textContent).toContain(fill(en.capture.qualityScore, { pct: 93 }));
    expect(rows[1]).toHaveAttribute('data-quality', 'weak');
    expect(rows[1].textContent).toContain(en.capture.qualityWeakPhoto);
    expect(rows[1].querySelector('img')).not.toBeNull(); // the photo's own thumbnail
  });

  it('a weak page is read out with the text box; a blank page says "No text found", not "retake"', async () => {
    const ocr = result([{ confidence: 92 }, { confidence: 30 }]);
    ocr.pages.push({ text: '', confidence: 0, words: [] });
    await readPhotos(ocr, ['a.jpg', 'b.jpg', 'c.jpg']);
    const rows = within(quality()).getAllByRole('listitem');
    expect(rows[2]).toHaveAttribute('data-quality', 'blank');
    expect(rows[2].textContent).toContain(en.capture.qualityBlank);
    expect(rows[2].textContent).not.toContain(en.capture.qualityWeakPhoto);
    const box = screen.getByLabelText(en.capture.reviewLabel);
    expect(box.getAttribute('aria-describedby')).toBe(rows[1].id);
    expect(box).toHaveAccessibleDescription(expect.stringContaining(en.capture.qualityWeakPhoto));
  });

  it('says that a clear read can still be wrong', async () => {
    await readPhotos(result([{ confidence: 97 }]));
    expect(within(quality()).getByText(en.capture.qualityNote)).toBeInTheDocument();
  });
});

describe('weak values first under "Needs your eye"', () => {
  it('a date read from low-scoring words goes to the top, with its score and a "Weak read" tag', async () => {
    const weakDate = (word: string) => (/February|24,|2026/.test(word) ? 38 : 95);
    const { user } = await readPhotos(result([{ confidence: 90, score: weakDate }]));
    await user.click(screen.getByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    const rows = eyeRows();
    expect(rows[0]).toBe(`${en.documentsPanel.dateLabel}: ${fill(en.capture.eyeWeakRead, { pct: 38 })}`);
    expect(rows.slice(1).every(r => r?.endsWith(en.capture.eyeFromScan))).toBe(true);
    expect(document.querySelector('[data-weak-read="date"]')?.textContent).toBe(en.capture.weakReadTag);
    expect(document.querySelector('[data-weak-read="type"]')).toBeNull();
  });

  it('a clear scan keeps the usual order, and every value still needs your eye', async () => {
    const { user } = await readPhotos(result([{ confidence: 95 }]));
    await user.click(screen.getByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(eyeRows()).toEqual([
      `${en.documentsPanel.typeLabel}: ${en.capture.eyeFromScan}`,
      `${en.documentsPanel.dateLabel}: ${en.capture.eyeFromScan}`,
      `${en.documentsPanel.subjectLabel}: ${en.capture.eyeFromScan}`,
    ]);
    expect(document.querySelector('[data-weak-read]')).toBeNull();
  });

  it('once a weak value is checked, its tag goes and it leaves the card', async () => {
    const weakDate = (word: string) => (/February|24,|2026/.test(word) ? 38 : 95);
    const { user } = await readPhotos(result([{ confidence: 90, score: weakDate }]));
    await user.click(screen.getByRole('button', { name: en.capture.useText }));
    await user.click(await screen.findByRole('button', { name: `Mark as checked: ${en.documentsPanel.dateLabel}` }));
    expect(document.querySelector('[data-weak-read="date"]')).toBeNull();
    expect(eyeRows().some(r => r?.startsWith(en.documentsPanel.dateLabel))).toBe(false);
  });
});
