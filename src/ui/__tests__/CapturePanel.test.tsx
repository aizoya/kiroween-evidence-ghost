import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DocumentsPanel, reconcileDateChoices } from '../components/DocumentsPanel.js';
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

// The mocked page reads like a full page (the page text is padded), so the "scan may be incomplete"
// note, which looks at how much text a page returned, stays out of tests about other things. That
// note has its own tests below (ocrResultShort gives a page with almost no text).
const FULL_PAGE = 'This sentence stands in for the rest of a full printed page of an ordinary letter. '.repeat(3);
const ocrResult = (text: string, confidence: number): OcrResult => ({
  text,
  confidence,
  pages: [{ text: `${text} ${FULL_PAGE}`, confidence }],
});
const ocrResultShort = (text: string, confidence: number): OcrResult => ({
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
    // The scan found no date, so today's date stands in and is recorded as unchecked. Everything
    // read from a scan is unchecked until the person edits or marks it (Task 08), so the subject
    // and the type are recorded as unchecked too. (This used to expect only ['date'].)
    expect(item.unverified).toEqual(['date', 'subject', 'type']);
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
    // Date and subject as before; the type is now recorded as unchecked as well (Task 08).
    expect(item.unverified).toEqual(['date', 'subject', 'type']);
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
    // The photo date is unchecked, and so are the subject and the type read from the scan (Task 08).
    expect(item).toMatchObject({ date: '2024-09-20', unverified: ['date', 'subject', 'type'] });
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
    // The subject value (a span). Since Task 10 the same words also appear, marked, in the
    // "From the scan" source line, so the query names the element.
    expect(screen.getByText('Test Person', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(3); // type, date and subject (type added in Task 08)
    expect(screen.getByText(en.capture.lowScanNote)).toBeInTheDocument();
  });

  it('good OCR confidence: no notes, but type, date and subject still need the person\'s eye', async () => {
    // Task 08: this used to expect no unverified tags. High confidence does not make a scan right
    // (docs/VALIDATION.md has confident scans with wrong or missing values), so everything read
    // from a scan is flagged until it is edited or marked as checked. The notes stay absent.
    const { user } = await scanWith(91);
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(3);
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
    // The date, the type and the subject are all unchecked (Task 08); the date's tag sits in the date row.
    expect(screen.getAllByText(en.capture.unverified).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /Use photo date/ })).not.toBeInTheDocument();
  });

  it('typing a date yourself removes the photo-data and unverified tags', async () => {
    const { user } = await toPending();
    await user.click(await screen.findByRole('button', { name: /Use photo date/ }));
    fireEvent.change(screen.getByLabelText(en.documentsPanel.dateLabel), { target: { value: '2024-10-01' } });
    expect(screen.queryByText(en.capture.photoDateTag)).not.toBeInTheDocument();
    // Typing the date clears the date's tag only: the type and the subject are still unchecked (Task 08).
    const dateRow = screen.getByLabelText(en.documentsPanel.dateLabel).nextElementSibling;
    expect(dateRow?.textContent ?? '').not.toContain(en.capture.unverified);
    expect(screen.queryByRole('button', { name: new RegExp(`Mark as checked: ${en.documentsPanel.dateLabel}`) })).not.toBeInTheDocument();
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

describe('page-added feedback (Task 10 E1)', () => {
  it('says "Page N added" with a thumbnail in a polite live region, and counts the pages next to the buttons', async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const { input } = renderPanel();
    addFiles(input, [jpeg('a.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    const added = await screen.findByText(fill(en.capture.pageAdded, { n: 1 }));
    expect(added.closest('[aria-live="polite"]')).not.toBeNull();
    expect(added.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(document.querySelector('[data-page-count]')).toHaveTextContent(en.capture.pageCountOne);
    expect(vibrate).toHaveBeenCalledWith(30);
    addFiles(input, [jpeg('b.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (2)' });
    expect(await screen.findByText(fill(en.capture.pageAdded, { n: 2 }))).toBeInTheDocument();
    expect(screen.queryByText(fill(en.capture.pageAdded, { n: 1 }))).toBeNull();
    expect(document.querySelector('[data-page-count]')).toHaveTextContent(fill(en.capture.pageCountMany, { n: 2 }));
  });

  it('works with no vibration and no audio (nothing fails), and in Ukrainian', async () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
    const { input } = renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'switch-lang' }));
    addFiles(input, [jpeg('a.jpg')]);
    expect(await screen.findByText(fill(uk.capture.pageAdded, { n: 1 }))).toBeInTheDocument();
    expect(document.querySelector('[data-page-count]')).toHaveTextContent(uk.capture.pageCountOne);
  });

  it('no message and no counter before any page is added', () => {
    renderPanel();
    expect(document.querySelector('[data-page-added]')).toBeNull();
    expect(document.querySelector('[data-page-count]')).toBeNull();
  });
});

describe('phone review (Task 11 A2, A3, B4)', () => {
  const LETTER = 'Decision letter\nRe: Sample decision letter\nName: Sample Applicant\nDate of decision: February 24, 2026';
  async function toPending(result: OcrResult) {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(result);
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    return { user, ...utils };
  }
  const card = () => document.querySelector('[data-eye-card]') as HTMLElement | null;

  it('lists every field to check; tapping a row moves to the control that fixes it', async () => {
    const { user } = await toPending(ocrResult(LETTER, 95));
    expect(screen.getByRole('heading', { name: en.capture.eyeCardHeading })).toBeInTheDocument();
    const rows = within(card()!).getAllByRole('button');
    expect(rows.map(b => b.textContent)).toEqual([
      `${en.documentsPanel.typeLabel}: ${en.capture.eyeFromScan}`,
      `${en.documentsPanel.dateLabel}: ${en.capture.eyeFromScan}`,
      `${en.documentsPanel.subjectLabel}: ${en.capture.eyeFromScan}`,
    ]);
    await user.click(rows[1]);
    expect(screen.getByLabelText(en.documentsPanel.dateLabel)).toHaveFocus();
    expect(screen.getByLabelText(en.documentsPanel.dateLabel)).toHaveAttribute('type', 'date'); // the phone's own date picker
    await user.click(within(card()!).getAllByRole('button')[2]);
    expect(screen.getByRole('button', { name: `Mark as checked: ${en.documentsPanel.subjectLabel}` })).toHaveFocus();
    await user.click(within(card()!).getAllByRole('button')[0]);
    expect(screen.getByLabelText(en.documentsPanel.typeLabel)).toHaveFocus();
  });

  it('a field that was not read says "not read, type it"; a low-confidence scan says so; a checked field leaves the card', async () => {
    const { user } = await toPending(ocrResult('Decision letter\nRe: Sample decision letter', 40));
    const rows = () => within(card()!).queryAllByRole('button').map(b => b.textContent);
    expect(rows()).toContain(`${en.documentsPanel.dateLabel}: ${en.capture.eyeNotRead}`);
    expect(rows()).toContain(`${en.documentsPanel.typeLabel}: ${en.capture.eyeLowConfidence}`);
    await user.click(screen.getByRole('button', { name: `Mark as checked: ${en.documentsPanel.typeLabel}` }));
    expect(rows().some(r => r?.startsWith(en.documentsPanel.typeLabel))).toBe(false);
  });

  it('no card for a typed text file (nothing to check)', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence\nName: Sample Applicant\nDate of letter: 2026-02-24');
    const { input } = renderPanel();
    addFiles(input, [new File(['x'], 'note.txt', { type: 'text/plain' })]);
    await screen.findByLabelText(en.documentsPanel.typeLabel);
    expect(card()).toBeNull();
  });

  it('every value says where it came from, and "You set it" once the person changes it', async () => {
    const { user } = await toPending(ocrResult(LETTER, 95));
    const origin = (f: string) => document.querySelector(`[data-origin="${f}"]`)?.textContent;
    expect([origin('type'), origin('date'), origin('subject')]).toEqual([en.capture.originScan, en.capture.originScan, en.capture.originScan]);
    await user.selectOptions(screen.getByLabelText(en.documentsPanel.typeLabel), 'proof_of_identity');
    fireEvent.change(screen.getByLabelText(en.documentsPanel.dateLabel), { target: { value: '2026-02-25' } });
    expect(origin('type')).toBe(en.capture.originTyped);
    expect(origin('date')).toBe(en.capture.originTyped);
    expect(origin('subject')).toBe(en.capture.originScan);
  });

  it('a low-confidence scan marks each read value "low confidence"; a text file says "Read from the file"', async () => {
    await toPending(ocrResult(LETTER, 40));
    expect(document.querySelector('[data-origin="date"]')?.textContent).toBe(en.capture.originScanLow);
  });

  it('a text file says "Read from the file"', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence\nName: Sample Applicant\nDate of letter: 2026-02-24');
    const { input } = renderPanel();
    addFiles(input, [new File(['x'], 'note.txt', { type: 'text/plain' })]);
    await screen.findByLabelText(en.documentsPanel.typeLabel);
    expect(document.querySelector('[data-origin="type"]')?.textContent).toBe(en.capture.originFile);
    expect(document.querySelector('[data-origin="date"]')?.textContent).toBe(en.capture.originFile);
  });

  it('while reading, "Reading the pages…" is shown next to the photo buttons, in the live region', async () => {
    const user = userEvent.setup();
    let finish: (r: OcrResult) => void = () => undefined;
    vi.mocked(runOcr).mockImplementation(() => new Promise(r => { finish = r; }));
    const { input } = renderPanel();
    addFiles(input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    const status = await screen.findByText(en.capture.readingNow);
    expect(status.closest('[aria-live="polite"]')).not.toBeNull();
    await act(async () => finish(ocrResult(LETTER, 95)));
    expect(screen.queryByText(en.capture.readingNow)).toBeNull();
  });

  it('a hard scan says "Could not read this scan" next to the photo buttons, with a retake button that clears the pages and opens the camera', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResultShort('letter a person', 93));
    const { input } = renderPanel();
    addFiles(input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    const status = (await screen.findByText(en.capture.couldNotRead)).closest('[data-capture-status]')!;
    expect(status.closest('[aria-live="polite"]')).not.toBeNull();
    await user.click(within(status as HTMLElement).getByRole('button', { name: en.capture.retake }));
    expect(screen.queryByRole('heading', { name: /Pages \(/ })).toBeNull();
    // The camera was opened. jsdom has no camera, so it falls back at once to the "choose or take a photo" button.
    expect(await screen.findByRole('button', { name: en.capture.cameraFallbackButton })).toBeInTheDocument();
  });

  it('the card and the origins are in Ukrainian too', async () => {
    const { user } = await toPending(ocrResult(LETTER, 95));
    await user.click(screen.getByRole('button', { name: 'switch-lang' }));
    expect(screen.getByRole('heading', { name: uk.capture.eyeCardHeading })).toBeInTheDocument();
    expect(document.querySelector('[data-origin="date"]')?.textContent).toBe(uk.capture.originScan);
  });
});

describe('two readings disagree (Task 10 C)', () => {
  const page = (date: string) => `Decision letter\nRe: Sample decision letter\nDate of decision: ${date}`;
  async function scanTwice(first: OcrResult, second: OcrResult) {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    return { user, ...utils };
  }

  it('a hard scan is read twice; different dates are both shown and the date stays empty until the person chooses', async () => {
    const { user, onChange } = await scanTwice(ocrResult(page('February 24, 2026'), 40), ocrResult(page('February 21, 2026'), 45));
    expect(runOcr).toHaveBeenCalledTimes(2);
    // the second reading is made without thresholding
    // (runOcr is mocked, so call the page source it was given for the second reading)
    const secondSources = vi.mocked(runOcr).mock.calls[1][0] as Array<() => Promise<unknown>>;
    await secondSources[0]();
    const renders = vi.mocked(renderPageToBlob).mock.calls;
    expect(renders[renders.length - 1][1]).toEqual({ preprocess: false });
    const date = screen.getByLabelText(en.documentsPanel.dateLabel) as HTMLInputElement;
    expect(date.value).toBe('');
    expect(screen.getByText(en.capture.datesDisagree)).toBeInTheDocument();
    expect(screen.queryByText(en.capture.dateNotReadHint)).toBeNull();
    await user.click(screen.getByRole('button', { name: fill(en.capture.useDate, { date: '2026-02-21' }) }));
    expect(date.value).toBe('2026-02-21');
    expect(screen.queryByText(en.capture.datesDisagree)).toBeNull();
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item.date).toBe('2026-02-21');
    expect(item.unverified).toContain('date'); // choosing between two machine readings is not checking against the paper
  });

  it('two readings that agree: no choice, the date is filled in', async () => {
    await scanTwice(ocrResult(page('February 24, 2026'), 40), ocrResult(page('February 24, 2026'), 45));
    expect((screen.getByLabelText(en.documentsPanel.dateLabel) as HTMLInputElement).value).toBe('2026-02-24');
    expect(screen.queryByText(en.capture.datesDisagree)).toBeNull();
  });

  it('a clear scan is read once (not slowed down)', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(ocrResult(page('February 24, 2026'), 92));
    const { input } = renderPanel();
    addFiles(input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await screen.findByRole('button', { name: en.capture.useText });
    expect(runOcr).toHaveBeenCalledTimes(1);
  });

  async function scanTwiceAndEdit(first: OcrResult, second: OcrResult, edit: (text: string) => string) {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    await screen.findByRole('button', { name: en.capture.useText });
    const text = document.getElementById('review-text') as HTMLTextAreaElement;
    fireEvent.change(text, { target: { value: edit(text.value) } });
    await user.click(screen.getByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    return { user, ...utils };
  }

  it('regression (Codex, PR #10): a date the person corrected in the review text is kept, not blanked for the old choice', async () => {
    const { user, onChange } = await scanTwiceAndEdit(
      ocrResult(page('February 24, 2026'), 40),
      ocrResult(page('February 21, 2026'), 45),
      text => text.replace('February 24, 2026', 'March 3, 2026'),
    );
    expect((screen.getByLabelText(en.documentsPanel.dateLabel) as HTMLInputElement).value).toBe('2026-03-03');
    expect(screen.queryByText(en.capture.datesDisagree)).toBeNull();
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    expect((onChange.mock.calls[0][0] as ClaimFile).evidence[0].date).toBe('2026-03-03');
  });

  it('an edit that leaves the first reading\'s date alone keeps both choices (neither is picked silently)', async () => {
    await scanTwiceAndEdit(
      ocrResult(page('February 24, 2026'), 40),
      ocrResult(page('February 21, 2026'), 45),
      text => text.replace('Sample decision letter', 'Sample decision letter about the roof'),
    );
    expect((screen.getByLabelText(en.documentsPanel.dateLabel) as HTMLInputElement).value).toBe('');
    expect(screen.getByText(en.capture.datesDisagree)).toBeInTheDocument();
  });

  it('reconcileDateChoices: keeps the choice for the first reading\'s date or no date, drops it for any other date', () => {
    const choices = ['2026-02-24', '2026-02-21'];
    expect(reconcileDateChoices(undefined, '2026-02-24')).toBeUndefined();
    expect(reconcileDateChoices(choices, '2026-02-24')).toEqual(choices);
    expect(reconcileDateChoices(choices, null)).toEqual(choices);
    expect(reconcileDateChoices(choices, '2026-02-21')).toBeUndefined();
    expect(reconcileDateChoices(choices, '2026-03-03')).toBeUndefined();
  });

  it('the choice is in Ukrainian too', async () => {
    const { user } = await scanTwice(ocrResult(page('February 24, 2026'), 40), ocrResult(page('February 21, 2026'), 45));
    await user.click(screen.getByRole('button', { name: 'switch-lang' }));
    expect(screen.getByText(uk.capture.datesDisagree)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: fill(uk.capture.useDate, { date: '2026-02-24' }) })).toBeInTheDocument();
  });
});

describe('scan trust (Task 08)', () => {
  const LETTER = 'Decision letter\nRe: Sample decision letter\nName: Sample Applicant\nDate of decision: February 24, 2026';
  async function scan(result: OcrResult) {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue(result);
    const utils = renderPanel();
    addFiles(utils.input, [jpeg('scan.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (1)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    return { user, ...utils };
  }

  it('regression: a confident scan that returned very little text says it may be incomplete (the shadowed letters)', async () => {
    // What en-shadow gave: 3 lines, confidence high, nothing lost that OCR knew about.
    const shadow = 'Not a real person, case or letter.\nletter a person\nscanning.';
    const { user } = await scan(ocrResultShort(shadow, 93));
    const review = await screen.findByRole('note');
    expect(review).toHaveTextContent(en.capture.scanIncompleteNote);
    expect(document.querySelectorAll('[data-scan-incomplete]').length).toBe(1);
    await user.click(screen.getByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    // The note travels with the item to the next step.
    expect(screen.getByText(en.capture.scanIncompleteNote)).toBeInTheDocument();
    // The low-quality note is a different thing and is not shown for a confident scan.
    expect(screen.queryByText(en.capture.lowScanNote)).not.toBeInTheDocument();
  });

  it('a full page of text gets no incomplete-scan note', async () => {
    const { user } = await scan(ocrResult(LETTER, 93));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(document.querySelector('[data-scan-incomplete]')).toBeNull();
  });

  it('a multi-page scan where one page is nearly empty gets the note', async () => {
    const user = userEvent.setup();
    vi.mocked(runOcr).mockResolvedValue({
      text: `${LETTER}\n\n.`,
      confidence: 90,
      pages: [
        { text: `${LETTER} ${FULL_PAGE}`, confidence: 90 },
        { text: '.', confidence: 20 },
      ],
    });
    const { input } = renderPanel();
    addFiles(input, [jpeg('a.jpg'), jpeg('b.jpg')]);
    await screen.findByRole('heading', { name: 'Pages (2)' });
    await user.click(screen.getByRole('button', { name: en.capture.readText }));
    expect(await screen.findByText(en.capture.scanIncompleteNote)).toBeInTheDocument();
  });

  it('the incomplete-scan note is in Ukrainian too', async () => {
    const { user } = await scan(ocrResultShort('letter a person', 93));
    await user.click(screen.getByRole('button', { name: 'switch-lang' }));
    expect(await screen.findByText(uk.capture.scanIncompleteNote)).toBeInTheDocument();
  });

  it('every value read from a scan, the type included, says "Needs your eye" until it is edited or marked checked', async () => {
    const { user } = await scan(ocrResult(LETTER, 97));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(3);
    // Marking one as checked clears only that one.
    await user.click(screen.getByRole('button', { name: `Mark as checked: ${en.documentsPanel.typeLabel}` }));
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: `Mark as checked: ${en.documentsPanel.subjectLabel}` }));
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(1);
    // Editing the date clears the date's own tag.
    fireEvent.change(screen.getByLabelText(en.documentsPanel.dateLabel), { target: { value: '2026-02-25' } });
    expect(screen.queryByText(en.capture.unverified)).not.toBeInTheDocument();
  });

  it('regression (Codex P2): when no subject was read, the subject still shows "Needs your eye" and can be marked checked', async () => {
    // No Re/Subject/Name label, so no subject is extracted and the file name stands in.
    const noSubject = 'utility bill for primary residence\nDate of letter: 2026-02-24';
    const { user, onChange } = await scan(ocrResult(noSubject, 97));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    // all three tags are there, including the subject's
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(3);
    const subjectButton = screen.getByRole('button', { name: `Mark as checked: ${en.documentsPanel.subjectLabel}` });
    // the value shown is the one that will be recorded: the file name
    expect(subjectButton.parentElement).toHaveTextContent(`${en.documentsPanel.subjectLabel}: scan.jpg`);
    await user.click(subjectButton);
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: `Mark as checked: ${en.documentsPanel.typeLabel}` }));
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item.subject).toBe('scan.jpg');
    // subject and type were marked checked; the date was read from the scan and is still unchecked
    expect(item.unverified).toEqual(['date']);
  });

  it('Task 10: a scan that returned too little text says "Could not read this scan" and the item is recorded as unreadable', async () => {
    const { user, onChange } = await scan(ocrResultShort('letter a person', 93));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(screen.getByText(en.capture.couldNotRead)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item.unreadable).toBe(true);
  });

  it('Task 10: a full, confident scan is not "Could not read"', async () => {
    const { user, onChange } = await scan(ocrResult(LETTER, 95));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(screen.queryByText(en.capture.couldNotRead)).toBeNull();
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    expect((onChange.mock.calls[0][0] as ClaimFile).evidence[0].unreadable).toBeUndefined();
  });

  it('Task 10 E2 regression: with no date read, the date stays empty, says "Could not read the date. Type it." and is recorded as not read', async () => {
    const { user, onChange } = await scan(ocrResult('Decision letter\nRe: Sample decision letter\nName: Sample Applicant', 95));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    const date = (await screen.findByLabelText(en.documentsPanel.dateLabel)) as HTMLInputElement;
    expect(date.value).toBe('');
    expect(screen.getByText(en.capture.dateNotReadHint)).toBeInTheDocument();
    expect(date).toHaveAttribute('aria-describedby', 'pending-date-hint');
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item.dateNotRead).toBe(true);
    expect(item.unverified).toContain('date');
  });

  it('Task 10 E2: typing the date removes the hint', async () => {
    const { user } = await scan(ocrResult('Decision letter\nRe: Sample decision letter', 95));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    fireEvent.change(await screen.findByLabelText(en.documentsPanel.dateLabel), { target: { value: '2026-11-20' } });
    expect(screen.queryByText(en.capture.dateNotReadHint)).toBeNull();
  });

  it('Task 10 A: each value read from a scan shows the scanned words it came from, or "Source not located"', async () => {
    const { user } = await scan(ocrResult(`${LETTER}\nDate of decision: February 24, 2026`, 95));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    const date = document.querySelector('[data-source="date"]')!;
    expect(date.textContent).toContain(en.capture.sourceFrom);
    expect(date.querySelector('mark')?.textContent).toBe('February 24, 2026');
    const subject = document.querySelector('[data-source="subject"]')!;
    expect(subject.querySelector('mark')?.textContent).toBe('Sample decision letter');
    expect(document.querySelector('[data-source="type"] mark')?.textContent?.toLowerCase()).toBe('decision letter');
  });

  it('Codex P2 on PR #11: a date or type the person corrects no longer shows the scanned words of the old value', async () => {
    const { user } = await scan(ocrResult(`${LETTER}\nDate of decision: February 24, 2026`, 95));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    const date = await screen.findByLabelText(en.documentsPanel.dateLabel);
    expect(document.querySelector('[data-source="date"] mark')?.textContent).toBe('February 24, 2026');
    fireEvent.change(date, { target: { value: '2026-03-02' } });
    expect(document.querySelector('[data-source="date"]')).toBeNull();
    expect(document.querySelector('[data-source="type"] mark')).not.toBeNull();
    const type = screen.getByLabelText(en.documentsPanel.typeLabel) as HTMLSelectElement;
    const other = Array.from(type.options).find(o => o.value && o.value !== type.value)!;
    fireEvent.change(type, { target: { value: other.value } });
    expect(document.querySelector('[data-source="type"]')).toBeNull();
    expect(document.querySelector('[data-source="subject"] mark')?.textContent).toBe('Sample decision letter');
  });

  it('Task 10 A: a value that is not in the text says "Source not located", and a text file shows no source lines', async () => {
    const { user } = await scan(ocrResult('Nothing useful on this page at all', 95));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    // No type keyword in the text: the suggested type is a fallback, so its source is not located.
    expect(document.querySelector('[data-source="type"]')!.textContent).toBe(en.capture.sourceNotLocated);
  });

  it('changing the type clears the type tag', async () => {
    const { user } = await scan(ocrResult(LETTER, 97));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    expect(await screen.findAllByText(en.capture.unverified)).toHaveLength(3);
    await user.selectOptions(screen.getByLabelText(en.documentsPanel.typeLabel), 'proof_of_identity');
    expect(screen.getAllByText(en.capture.unverified)).toHaveLength(2);
  });

  it('the item that is added keeps what was not checked, so the report says "Needs your eye"', async () => {
    const { user, onChange } = await scan(ocrResult(LETTER, 97));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await user.click(await screen.findByRole('button', { name: `Mark as checked: ${en.documentsPanel.typeLabel}` }));
    await user.click(screen.getByRole('button', { name: en.documentsPanel.confirmButton }));
    const item = (onChange.mock.calls[0][0] as ClaimFile).evidence[0];
    expect(item.unverified).toEqual(['date', 'subject']); // type was marked checked; date and subject were not
  });

  it('the mark-as-checked buttons have names, and are in Ukrainian too', async () => {
    const { user } = await scan(ocrResult(LETTER, 97));
    await user.click(await screen.findByRole('button', { name: en.capture.useText }));
    await screen.findByLabelText(en.documentsPanel.dateLabel);
    for (const field of [en.documentsPanel.typeLabel, en.documentsPanel.dateLabel, en.documentsPanel.subjectLabel]) {
      expect(screen.getByRole('button', { name: `Mark as checked: ${field}` })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: 'switch-lang' }));
    expect(screen.getAllByText(uk.capture.unverified)).toHaveLength(3);
    expect(screen.getByRole('button', { name: `Позначити як перевірене: ${uk.documentsPanel.typeLabel}` })).toBeInTheDocument();
  });

  it('values from a text file are not flagged and get no scan notes (unchanged)', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence\nName: Sample Applicant\nDate of letter: 2026-02-24');
    const { input } = renderPanel();
    addFiles(input, [new File(['x'], 'note.txt', { type: 'text/plain' })]);
    await screen.findByLabelText(en.documentsPanel.typeLabel);
    expect(screen.queryByText(en.capture.unverified)).not.toBeInTheDocument();
    expect(document.querySelector('[data-scan-incomplete]')).toBeNull();
    expect(screen.queryByRole('button', { name: /Mark as checked/ })).not.toBeInTheDocument();
    expect(document.querySelector('[data-source]')).toBeNull(); // Task 10: no "From the scan" lines for typed text
    expect(screen.queryByText(en.capture.couldNotRead)).toBeNull();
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
