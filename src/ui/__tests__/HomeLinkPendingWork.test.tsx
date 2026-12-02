/**
 * The "Back to the overview" link must not drop document work that is still
 * in the Documents panel: a queued photo, a running scan, or a scan result
 * waiting for review. Saving to this device only keeps confirmed evidence,
 * so this work is lost on leave even when saving is on. Fictional files only.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import App from '../App.js';
import { en } from '../i18n/en.js';

vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../ocr/ocr.js', () => ({ runOcr: vi.fn() }));
vi.mock('../../capture/browserRaster.js', () => ({ renderPageToBlob: vi.fn(), rasterizePdfFile: vi.fn() }));
vi.mock('../download.js', () => ({ downloadText: vi.fn() }));

import { extractText } from '../../intake/extract.js';
import { runOcr } from '../../ocr/ocr.js';

const jpegBytes = readFileSync(resolve(__dirname, '../../../docs/samples/commons_bright_lights_ceiling.jpg'));
const photo = () => new File([jpegBytes], 'fictional-roof-photo.jpg', { type: 'image/jpeg' });
const panelInput = (c: HTMLElement) => c.querySelector('input[type="file"][accept*=".pdf"]') as HTMLInputElement;
const homeLink = () => screen.getByRole('link', { name: en.homeLink });
/** Click the link; returns true if navigation was cancelled. jsdom cannot navigate, so a kept navigation is cancelled after the check. */
const clickHome = () => {
  // React handles clicks at its root, so read the result on window, after React has run.
  let prevented = false;
  const after = (e: Event) => { prevented = e.defaultPrevented; e.preventDefault(); };
  window.addEventListener('click', after, { once: true });
  fireEvent.click(homeLink());
  return prevented;
};

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = 'en';
  vi.mocked(extractText).mockReset();
  vi.mocked(runOcr).mockReset();
  URL.createObjectURL = vi.fn(() => 'blob:test/1');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

describe('overview link with pending document work', () => {
  it('saving is on by default and an empty app leaves without asking', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<App />);
    expect(clickHome()).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks before dropping a queued photo, and stays on Cancel', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { container } = render(<App />);
    fireEvent.change(panelInput(container), { target: { files: [photo()] } });
    await screen.findByRole('heading', { name: /Pages \(1\)/ });
    expect(clickHome()).toBe(true);
    expect(confirm).toHaveBeenCalledWith(en.homeLeavePendingConfirm);
  });

  it('leaves on OK with a queued photo', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container } = render(<App />);
    fireEvent.change(panelInput(container), { target: { files: [photo()] } });
    await screen.findByRole('heading', { name: /Pages \(1\)/ });
    expect(clickHome()).toBe(false);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('asks before dropping a scan result waiting for review', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence at this address');
    const { container } = render(<App />);
    fireEvent.change(panelInput(container), { target: { files: [new File(['x'], 'fictional-bill.txt', { type: 'text/plain' })] } });
    await screen.findByRole('button', { name: en.documentsPanel.confirmButton });
    expect(clickHome()).toBe(true);
    expect(confirm).toHaveBeenCalledWith(en.homeLeavePendingConfirm);
  });

  it('once the pending item is confirmed and saved, leaves without asking', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence at this address');
    const { container } = render(<App />);
    fireEvent.change(panelInput(container), { target: { files: [new File(['x'], 'fictional-bill.txt', { type: 'text/plain' })] } });
    fireEvent.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    await screen.findByText(/fictional-bill/);
    expect(clickHome()).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });
});
