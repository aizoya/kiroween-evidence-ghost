import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DocumentsPanel } from '../components/DocumentsPanel.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import { fill } from '../i18n/fill.js';
import { MAX_FILE_BYTES, readBytes } from '../../capture/files.js';
import { MAX_PAGES } from '../../capture/pageTray.js';
import type { ClaimFile } from '../../engine/types.js';
import type { OcrResult } from '../../ocr/ocr.js';

// jsdom has no canvas, OCR engine or text-layer reader that can run here, so these are replaced.
// The real OCR and PDF code is tested on real documents in src/capture/__tests__.
vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../ocr/ocr.js', () => ({ runOcr: vi.fn() }));
vi.mock('../../capture/browserRaster.js', () => ({ renderPageToBlob: vi.fn(), rasterizePdfFile: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn() }));

import { countPdfPages } from '../../capture/pdfInfo.js';
import { extractText } from '../../intake/extract.js';
import { runOcr } from '../../ocr/ocr.js';
import { renderPageToBlob, rasterizePdfFile } from '../../capture/browserRaster.js';

const packResult = validateRulePack(femaPackRaw);
if (isValidationError(packResult)) throw new Error(packResult.message);
const rulePack = packResult;

// Real public files: a CC0 photo with EXIF (docs/samples/README.md) and a FEMA fact sheet.
const jpegBytes = readFileSync(resolve(__dirname, '../../../docs/samples/commons_bright_lights_ceiling.jpg'));
const jpeg = (name = 'photo.jpg') => new File([jpegBytes], name, { type: 'image/jpeg' });
const pdfHeader = '%PDF-1.7 stub, text comes from mocked functions';

const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence: [] };

function LangSwitch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch-lang</button>;
}

function renderPanel(onChange = vi.fn()) {
  const utils = render(
    <LangProvider>
      <LangSwitch />
      <DocumentsPanel claimFile={claim} onChange={onChange} rulePack={rulePack} />
    </LangProvider>,
  );
  const input = utils.container.querySelector('input[type="file"]') as HTMLInputElement;
  return { ...utils, onChange, input };
}

const addFiles = (input: HTMLInputElement, files: File[]) => fireEvent.change(input, { target: { files } });

const abortError = () => Object.assign(new Error('cancelled'), { name: 'AbortError' });

const ocrResult = (text: string, confidence: number): OcrResult => ({
  text,
  confidence,
  pages: [{ text, confidence }],
});

let urlCounter = 0;
const revoke = vi.fn();

beforeEach(() => {
  vi.mocked(extractText).mockReset();
  vi.mocked(countPdfPages).mockReset();
  vi.mocked(countPdfPages).mockResolvedValue(undefined);
  vi.mocked(runOcr).mockReset();
  vi.mocked(renderPageToBlob).mockReset();
  vi.mocked(renderPageToBlob).mockImplementation(async () => new Blob(['page'], { type: 'image/png' }));
  vi.mocked(rasterizePdfFile).mockReset();
  revoke.mockReset();
  urlCounter = 0;
  URL.createObjectURL = vi.fn(() => `blob:test/${++urlCounter}`);
  URL.revokeObjectURL = revoke;
});

afterEach(() => {
  vi.restoreAllMocks();
});

const pageTray = () => screen.findByRole('heading', { name: /Pages \(\d+\)/ });

describe('adding photos', () => {
  it('shows an added JPEG in the page tray with a thumbnail', async () => {
    const { input } = renderPanel();
    addFiles(input, [jpeg('roof.jpg')]);

    expect(await screen.findByRole('heading', { name: 'Pages (1)' })).toBeInTheDocument();
    const thumb = screen.getByAltText('Page 1') as HTMLImageElement;
    expect(thumb.src).toMatch(/^blob:test\//);
    expect(screen.getByText('1. roof.jpg')).toBeInTheDocument();
  });

  it('accepts a photo dropped on the drop zone', async () => {
    renderPanel();
    fireEvent.drop(screen.getByRole('button', { name: en.documentsPanel.dropHint }), {
      dataTransfer: { files: [jpeg('dropped.jpg')] },
    });
    expect(await screen.findByRole('heading', { name: 'Pages (1)' })).toBeInTheDocument();
  });

  it('accepts a pasted image', async () => {
    renderPanel();
    const paste = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
      clipboardData: { files: [jpeg('pasted.jpg')] },
    });
    act(() => {
      document.dispatchEvent(paste);
    });
    expect(await screen.findByRole('heading', { name: 'Pages (1)' })).toBeInTheDocument();
    expect(paste.defaultPrevented).toBe(true);
  });

  it('ignores pasted text', async () => {
    renderPanel();
    const paste = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
      clipboardData: { files: [] },
    });
    document.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(false);
    expect(screen.queryByRole('heading', { name: /Pages/ })).not.toBeInTheDocument();
  });

  it('keeps the first file input as the one that takes PDF and text files', () => {
    const { container } = renderPanel();
    const inputs = container.querySelectorAll('input[type="file"]');
    expect(inputs[0].getAttribute('accept')).toContain('.txt');
    expect(inputs[0].getAttribute('accept')).toContain('.pdf');
    expect(inputs[1].getAttribute('capture')).toBe('environment');
  });

  it('stops at 30 pages and says so', async () => {
    const { input } = renderPanel();
    addFiles(input, Array.from({ length: MAX_PAGES + 1 }, (_, i) => jpeg(`p${i}.jpg`)));
    expect(await screen.findByText(en.capture.trayFull)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: `Pages (${MAX_PAGES})` })).toBeInTheDocument();
  }, 30_000);
});

describe('page tray controls', () => {
  async function twoPages() {
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('first.jpg'), jpeg('second.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (2)' });
    return utils;
  }

  it('gives every control a name that includes the page number', async () => {
    await twoPages();
    for (const n of [1, 2]) {
      for (const template of [en.capture.rotateLeft, en.capture.rotateRight, en.capture.deletePage]) {
        expect(screen.getByRole('button', { name: fill(template, { n }) })).toBeInTheDocument();
      }
    }
  });

  it('moves a page earlier and later, and disables the moves that go nowhere', async () => {
    const user = userEvent.setup();
    await twoPages();
    expect(screen.getByRole('button', { name: 'Move page 1 earlier' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move page 2 later' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Move page 2 earlier' }));
    expect(screen.getByText('1. second.jpg')).toBeInTheDocument();
    expect(screen.getByText('2. first.jpg')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move page 1 later' }));
    expect(screen.getByText('1. first.jpg')).toBeInTheDocument();
  });

  it('rotates a page a quarter turn each way', async () => {
    const user = userEvent.setup();
    await twoPages();
    const img = () => screen.getByAltText('Page 1') as HTMLImageElement;
    expect(img().style.transform).toBe('rotate(0deg)');
    await user.click(screen.getByRole('button', { name: 'Rotate page 1 right' }));
    expect(img().style.transform).toBe('rotate(90deg)');
    await user.click(screen.getByRole('button', { name: 'Rotate page 1 left' }));
    await user.click(screen.getByRole('button', { name: 'Rotate page 1 left' }));
    expect(img().style.transform).toBe('rotate(270deg)');
    expect((screen.getByAltText('Page 2') as HTMLImageElement).style.transform).toBe('rotate(0deg)');
  });

  it('deletes exactly one page and releases its thumbnail', async () => {
    const user = userEvent.setup();
    await twoPages();
    await user.click(screen.getByRole('button', { name: 'Delete page 1' }));
    expect(screen.getByRole('heading', { name: 'Pages (1)' })).toBeInTheDocument();
    expect(screen.getByText('1. second.jpg')).toBeInTheDocument();
    expect(screen.queryByText(/first\.jpg/)).not.toBeInTheDocument();
    await waitFor(() => expect(revoke).toHaveBeenCalledTimes(1));
    // Focus goes to the tray heading instead of being lost.
    expect(screen.getByRole('heading', { name: 'Pages (1)' })).toHaveFocus();
  });

  it('removes a page the browser cannot decode and explains why', async () => {
    renderPanel();
    addFiles(document.querySelector('input[type="file"]') as HTMLInputElement, [jpeg('broken.jpg')]);
    const img = await screen.findByAltText('Page 1');
    fireEvent.error(img);
    expect(await screen.findByRole('alert')).toHaveTextContent(fill(en.capture.errCorrupt, { name: 'broken.jpg' }));
    expect(screen.queryByRole('heading', { name: /Pages/ })).not.toBeInTheDocument();
  });
});

describe('file errors', () => {
  it('says a file over 25 MB is too large', async () => {
    const { input } = renderPanel();
    const big = new Uint8Array(MAX_FILE_BYTES + 1);
    big.set(jpegBytes.subarray(0, 16));
    addFiles(input, [new File([big], 'huge.jpg', { type: 'image/jpeg' })]);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('huge.jpg is larger than 25 MB');
    expect(screen.queryByRole('heading', { name: /Pages/ })).not.toBeInTheDocument();
  }, 30_000);

  it('says an unsupported type is not readable', async () => {
    const { input } = renderPanel();
    addFiles(input, [new File([new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0])], 'letter.docx')]);
    expect(await screen.findByRole('alert')).toHaveTextContent('letter.docx is not a file type we can read');
  });

  it('says a damaged photo is damaged', async () => {
    const { input } = renderPanel();
    const noise = new Uint8Array(600).map((_, i) => (i * 31 + 7) % 251);
    addFiles(input, [new File([noise], 'bad.jpg', { type: 'image/jpeg' })]);
    expect(await screen.findByRole('alert')).toHaveTextContent('bad.jpg looks damaged');
  });

  it('shows the plain HEIC message, in English and in Ukrainian', async () => {
    const user = userEvent.setup();
    const { input } = renderPanel();
    const heicHeader = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypheic'), 0, 0, 0, 0]);
    addFiles(input, [new File([heicHeader], 'IMG_0001.HEIC')]);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Share as JPEG from your Photos app, or choose Most Compatible in camera settings.',
    );
    await user.click(screen.getByRole('button', { name: 'switch-lang' }));
    expect(screen.getByRole('alert')).toHaveTextContent(uk.capture.errHeic);
  });

  it('does not add anything for an empty file', async () => {
    const { input } = renderPanel();
    addFiles(input, [new File([], 'empty.jpg', { type: 'image/jpeg' })]);
    expect(await screen.findByRole('alert')).toHaveTextContent('empty.jpg is empty');
  });
});

describe('reading text from the pages', () => {
  async function readyToRead() {
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('scan-1.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    return utils;
  }

  it('shows progress with a cancel button while OCR runs, then the editable text with the warning', async () => {
    const user = userEvent.setup();
    let finish!: (r: OcrResult) => void;
    vi.mocked(runOcr).mockImplementation(
      (_images, options) =>
        new Promise<OcrResult>(resolveOcr => {
          options.onProgress?.({ overall: 0.5, page: 1, pageCount: 1, status: 'recognizing text' });
          finish = resolveOcr;
        }),
    );
    await readyToRead();
    await user.click(screen.getByRole('button', { name: en.capture.readText }));

    const bar = await screen.findByRole('progressbar', { name: en.capture.progressAria });
    expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('Reading page 1 of 1 (50%)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.capture.cancel })).toBeInTheDocument();

    await act(async () => finish(ocrResult('Name: Test Person\nutility bill for primary residence', 92)));

    expect(await screen.findByText('Scanned text can contain mistakes. Check dates and names.')).toBeInTheDocument();
    const box = screen.getByLabelText(en.capture.reviewLabel) as HTMLTextAreaElement;
    expect(box.value).toContain('utility bill');
    expect(box).toHaveFocus();
    await user.type(box, ' EXTRA');
    expect(box.value.endsWith('EXTRA')).toBe(true);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    // No rule has run yet: nothing is classified until the user confirms the text.
    expect(screen.queryByLabelText(en.documentsPanel.typeLabel)).not.toBeInTheDocument();
  });

  it('passes the pages to OCR in tray order, rendered one at a time, with metadata already stripped', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockImplementation(async images => {
      for (const make of images) if (typeof make === 'function') await make();
      return ocrResult('text', 90);
    });
    const { input } = renderPanel();
    addFiles(input, [jpeg('a.jpg'), jpeg('b.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (2)' });
    await user.click(screen.getByRole('button', { name: 'Move page 2 earlier' }));
    await user.click(screen.getByRole('button', { name: 'Rotate page 1 right' }));
    await user.click(screen.getByRole('button', { name: en.capture.readText }));

    await screen.findByLabelText(en.capture.reviewLabel);
    const calls = vi.mocked(renderPageToBlob).mock.calls.map(c => c[0]);
    expect(calls).toHaveLength(2);
    expect(calls[0].rotation).toBe(90); // b.jpg, now first and rotated
    expect(calls[1].rotation).toBe(0);

    // The bytes the app keeps carry no EXIF, so no GPS or device data can be exported.
    const kept = await readBytes(calls[0].blob);
    const text = new TextDecoder('latin1').decode(kept);
    expect(text).not.toContain('Exif');
    expect(kept.length).toBeLessThan(jpegBytes.length);
  });

  it('cancels a running scan and adds nothing', async () => {
    const user = userEvent.setup();
    let signal!: AbortSignal;
    vi.mocked(runOcr).mockImplementation(
      (_images, options) =>
        new Promise<OcrResult>((_resolve, reject) => {
          signal = options.signal!;
          signal.addEventListener('abort', () => reject(abortError()));
        }),
    );
    const { onChange } = await readyToRead();
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.cancel }));

    expect(signal.aborted).toBe(true);
    expect(await screen.findByText(en.capture.scanCancelled)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(en.capture.reviewLabel)).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('tells the user when OCR fails', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockRejectedValue(new Error('worker crashed'));
    await readyToRead();
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.capture.scanFailed);
  });

  it('uses the scan language from the UI language, and lets the user change it', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult('text', 90));
    await readyToRead();
    const select = screen.getByLabelText(en.capture.scanLanguage) as HTMLSelectElement;
    expect(select.value).toBe('eng');

    await user.click(screen.getByRole('button', { name: 'switch-lang' }));
    expect((screen.getByLabelText(uk.capture.scanLanguage) as HTMLSelectElement).value).toBe('ukr');

    await user.selectOptions(screen.getByLabelText(uk.capture.scanLanguage), 'spa');
    await user.click(screen.getByRole('button', { name: uk.capture.readText }));
    await screen.findByLabelText(uk.capture.reviewLabel);
    expect(vi.mocked(runOcr).mock.calls[0][1].lang).toBe('spa');
  });

  it('adds the confirmed item to the claim file with the photo as its source', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult('utility bill for primary residence', 93));
    const { onChange } = await readyToRead();
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));

    expect(await screen.findByLabelText(en.documentsPanel.typeLabel)).toHaveValue('proof_of_occupancy');
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as ClaimFile;
    expect(next.evidence).toHaveLength(1);
    expect(next.evidence[0]).toMatchObject({ type: 'proof_of_occupancy', source: 'scan-1.jpg' });
    // The pages are cleared once they have become a document.
    expect(screen.queryByRole('heading', { name: /Pages/ })).not.toBeInTheDocument();
  });

  it('records the page count and photo names on the evidence item, for the report and appeal sheet', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult('utility bill for primary residence', 93));
    const { input, onChange } = renderPanel();
    addFiles(input, [jpeg('page-a.jpg'), jpeg('page-b.jpg'), jpeg('page-c.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (3)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));

    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item).toMatchObject({
      source: 'page-a.jpg',
      pageCount: 3,
      pageNames: ['page-a.jpg', 'page-b.jpg', 'page-c.jpg'],
    });
    expect(item.guidance).toBeUndefined();
    // The scan found no date, so today's date stands in and is recorded as unchecked.
    expect(item.unverified).toEqual(['date']);
  });

  it('records that a low-quality scan has an unchecked date and subject', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult('utility bill for primary residence', 30));
    const { input, onChange } = renderPanel();
    addFiles(input, [jpeg('blurry.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item.unverified).toEqual(['date', 'subject']);
    expect(item.pageCount).toBe(1);
    expect(item.pageNames).toBeUndefined(); // one photo needs no list
  });

  it('records a photo date the user chose as unchecked', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult('utility bill for primary residence', 90));
    const { input, onChange } = renderPanel();
    addFiles(input, [jpeg('IMG.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await user.click(await screen.findByRole('button', { name: /Use photo date/ }));
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item).toMatchObject({ date: '2024-09-20', unverified: ['date'] });
  });

  it('a guidance document is recorded as guidance, with its page count from the PDF', async () => {
    const user = userEvent.setup();
    vi.mocked(extractText).mockResolvedValue(
      '8 Tips for Appealing FEMA’s Decision  Release Date: Jul 23, 2024  You may appeal any decision by FEMA.  Page printed at fema.gov/fact-sheet/8-tips-appealing-femas-decision   11/27/2026',
    );
    vi.mocked(countPdfPages).mockResolvedValue(3);
    const { input, onChange } = renderPanel();
    addFiles(input, [new File([pdfHeader], 'fema_8_tips_appealing_decision.pdf', { type: 'application/pdf' })]);
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item).toMatchObject({ type: 'appeal_support', guidance: true, pageCount: 3, source: 'fema_8_tips_appealing_decision.pdf' });
  });

  it('a text file has no page count', async () => {
    const user = userEvent.setup();
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence');
    const { input, onChange } = renderPanel();
    addFiles(input, [new File(['utility bill for primary residence'], 'note.txt', { type: 'text/plain' })]);
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    expect((onChange.mock.calls[0][0] as ClaimFile).evidence[0].pageCount).toBeUndefined();
    expect(countPdfPages).not.toHaveBeenCalled();
  });

  it('discarding the text keeps the pages', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult('something', 90));
    await readyToRead();
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.discardText }));
    expect(screen.queryByLabelText(en.capture.reviewLabel)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pages (1)' })).toBeInTheDocument();
  });
});

describe('scan quality', () => {
  const text = 'Name: Test Person\nDated: 2024-03-03\nutility bill for primary residence';

  async function scanWith(confidence: number) {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult(text, confidence));
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    return { user, ...utils };
  }

  it('low OCR confidence: notes it in the review, marks date and subject unverified, keeps their values', async () => {
    const { user } = await scanWith(40);
    expect(await screen.findByRole('note')).toHaveTextContent(en.capture.reviewLowConfidence);
    await user.click(screen.getByRole('button', { name: en.capture.useText }));

    expect(await screen.findByLabelText(en.documentsPanel.dateLabel)).toHaveValue('2024-03-03');
    expect(screen.getByText('Test Person')).toBeInTheDocument();
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(2); // date and subject
    expect(screen.getByText(en.capture.lowScanNote)).toBeInTheDocument();
  });

  it('good OCR confidence: no unverified tags and no notes', async () => {
    const { user } = await scanWith(91);
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(screen.queryByText(en.capture.unverified)).not.toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});

describe('photo date from EXIF', () => {
  async function toPending() {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult('utility bill for primary residence', 90));
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('IMG.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    return { user, ...utils };
  }

  it('offers the photo date, and applies it only when asked', async () => {
    const { user } = await toPending();
    const date = (await screen.findByLabelText(en.documentsPanel.dateLabel)) as HTMLInputElement;
    expect(date.value).toBe('');
    const offer = screen.getByRole('button', {
      name: 'Use photo date 2024-09-20 (from photo data, unverified)',
    });

    await user.click(offer);
    expect(date.value).toBe('2024-09-20');
    expect(screen.getByText(en.capture.photoDateTag)).toBeInTheDocument();
    expect(screen.getByText(en.capture.unverified)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Use photo date/ })).not.toBeInTheDocument();
  });

  it('typing a date yourself removes the photo-data and unverified tags', async () => {
    const { user } = await toPending();
    await user.click(await screen.findByRole('button', { name: /Use photo date/ }));
    fireEvent.change(screen.getByLabelText(en.documentsPanel.dateLabel), { target: { value: '2024-10-01' } });
    expect(screen.queryByText(en.capture.photoDateTag)).not.toBeInTheDocument();
    expect(screen.queryByText(en.capture.unverified)).not.toBeInTheDocument();
  });

  it('never shows location data', async () => {
    await toPending();
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(document.body.textContent ?? '').not.toMatch(/GPS|latitude|longitude/i);
  });
});

describe('PDF and text intake', () => {
  it('a PDF with a text layer is read as before and never goes to OCR', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence at this address');
    const { input } = renderPanel();
    addFiles(input, [new File([pdfHeader], 'bill.pdf', { type: 'application/pdf' })]);

    expect(await screen.findByLabelText(en.documentsPanel.typeLabel)).toHaveValue('proof_of_occupancy');
    expect(runOcr).not.toHaveBeenCalled();
    expect(rasterizePdfFile).not.toHaveBeenCalled();
  });

  it('a scanned PDF with no text layer is rasterized and read with OCR, then reviewed', async () => {
    const user = userEvent.setup();
    vi.mocked(extractText).mockResolvedValue('');
    vi.mocked(rasterizePdfFile).mockResolvedValue([new Uint8Array([1, 2, 3])]);
    vi.mocked(runOcr).mockResolvedValue(ocrResult('utility bill for primary residence', 88));
    const { input, onChange } = renderPanel();
    addFiles(input, [new File([pdfHeader], 'scan.pdf', { type: 'application/pdf' })]);

    expect(await screen.findByLabelText(en.capture.reviewLabel)).toHaveValue('utility bill for primary residence');
    expect(rasterizePdfFile).toHaveBeenCalledTimes(1);
    expect(vi.mocked(runOcr).mock.calls[0][1].lang).toBe('eng');

    await user.click(screen.getByRole('button', { name: en.capture.useText }));
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    expect((onChange.mock.calls[0][0] as ClaimFile).evidence[0].source).toBe('scan.pdf');
  });

  it('shows the old extraction message when the text layer cannot be read', async () => {
    vi.mocked(extractText).mockRejectedValue(new Error('bad pdf'));
    const { input } = renderPanel();
    addFiles(input, [new File([pdfHeader], 'broken.pdf', { type: 'application/pdf' })]);
    expect(await screen.findByRole('alert')).toHaveTextContent(en.documentsPanel.extractionError);
  });

  it('a plain text file still goes straight to classification', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence');
    const { input } = renderPanel();
    addFiles(input, [new File(['utility bill for primary residence'], 'note.txt', { type: 'text/plain' })]);
    expect(await screen.findByLabelText(en.documentsPanel.typeLabel)).toBeInTheDocument();
    expect(runOcr).not.toHaveBeenCalled();
  });
});

describe('keyboard access', () => {
  it('opens the file picker from the drop zone with Enter and Space', async () => {
    const user = userEvent.setup();
    const { input } = renderPanel();
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    const zone = screen.getByRole('button', { name: en.documentsPanel.dropHint });
    zone.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(click).toHaveBeenCalledTimes(2);
  });

  it('every capture control is a real button or form control with a name', () => {
    renderPanel();
    within(document.body)
      .getAllByRole('button')
      .forEach(button => expect(button).toHaveAccessibleName());
    expect(screen.getByLabelText(en.capture.scanLanguage)).toBeInTheDocument();
  });
});
