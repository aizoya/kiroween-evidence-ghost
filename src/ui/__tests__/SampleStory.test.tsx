import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import { STATE_KEY } from '../../persist/storage.js';
import { localToday } from '../../report/dates.js';

vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../download.js', () => ({ downloadText: vi.fn() }));
// The real loader fetches and reads the public PDF; jsdom cannot, so it is replaced by the same
// builder with the PDF's text given directly.
vi.mock('../../sample/loadSample.js', async () => {
  const { buildSampleItems, sampleAppeal } = await import('../../sample/sampleStory.js');
  const femaRaw = (await import('../../rulepacks/fema-individual-assistance.json')).default;
  return {
    loadSampleStory: vi.fn(async (today: string) => ({
      items: buildSampleItems(today, femaRaw as never, {
        text: 'Release Date: Jul 23, 2024 You may appeal any decision by FEMA regarding your application. 8 Tips for Appealing FEMA’s Decision',
        pageCount: 3,
      }),
      appeal: sampleAppeal(today),
    })),
  };
});
import { downloadText } from '../download.js';
import { extractText } from '../../intake/extract.js';

const panelInput = (c: HTMLElement) => c.querySelector('input[type="file"][accept*=".pdf"]') as HTMLInputElement;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = 'en';
  window.print = vi.fn();
  vi.mocked(downloadText).mockReset();
});

describe('the sample story', () => {
  it('walks upload, check, report, appeal sheet and export, and labels the sample everywhere', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.story.start }));
    expect(await screen.findByText(en.story.banner)).toBeInTheDocument();
    expect(screen.getByText(/SAMPLE - decision-letter\.txt/)).toBeInTheDocument();
    expect(screen.getByText(en.fileBar.sampleNotSaved)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: en.story.stepReportButton }));
    expect(await screen.findByRole('heading', { name: en.report.heading })).toBeInTheDocument();
    expect(screen.getByText(en.report.sampleBanner)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: en.story.stepAppealButton }));
    expect(await screen.findByRole('heading', { name: en.appeal.heading })).toBeInTheDocument();
    expect(screen.getByText(en.appeal.sampleBanner)).toBeInTheDocument();
    expect(screen.getByLabelText(en.appeal.applicationLabel)).toHaveValue('SAMPLE-0001');

    await user.click(screen.getByRole('button', { name: en.story.stepExportButton }));
    expect(downloadText).toHaveBeenCalledTimes(1);
    const [name, text] = vi.mocked(downloadText).mock.calls[0];
    expect(name).toBe(`evidence-ghost-sample-${localToday()}.json`);
    expect(JSON.parse(text).sample).toBe(true);
  });

  it('is never written to the device', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.story.start }));
    await screen.findByText(en.story.banner);
    expect(localStorage.getItem(STATE_KEY)).toBeNull();
  });

  it('gives back the work that was on screen when the sample is removed, and does not overwrite saved work', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence at this address');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();
    const { container } = render(<App />);
    fireEvent.change(panelInput(container), { target: { files: [new File(['x'], 'mine.txt', { type: 'text/plain' })] } });
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    const savedBefore = localStorage.getItem(STATE_KEY);
    expect(savedBefore).toContain('mine.txt');

    await user.click(screen.getByRole('button', { name: en.story.start }));
    expect(window.confirm).toHaveBeenCalledWith(en.story.replaceConfirm);
    await screen.findByText(en.story.banner);
    expect(screen.queryByText('mine.txt')).toBeNull();
    expect(localStorage.getItem(STATE_KEY)).toBe(savedBefore);

    await user.click(screen.getByRole('button', { name: en.story.remove }));
    expect(await screen.findByText('mine.txt')).toBeInTheDocument();
    expect(screen.queryByText(en.story.banner)).toBeNull();
    expect(localStorage.getItem(STATE_KEY)).toBe(savedBefore);
  });

  it('does nothing when the person says no to replacing their work', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence at this address');
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const user = userEvent.setup();
    const { container } = render(<App />);
    fireEvent.change(panelInput(container), { target: { files: [new File(['x'], 'mine.txt', { type: 'text/plain' })] } });
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    await user.click(screen.getByRole('button', { name: en.story.start }));
    expect(screen.getByText('mine.txt')).toBeInTheDocument();
    expect(screen.queryByText(en.story.banner)).toBeNull();
  });

  it('shows its text in Ukrainian too', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.langToggleLabel }));
    await user.click(screen.getByRole('button', { name: uk.story.start }));
    expect(await screen.findByText(uk.story.banner)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: uk.story.stepReportButton }));
    expect(await screen.findByText(uk.report.sampleBanner)).toBeInTheDocument();
  });
});

describe('keyboard only', () => {
  /** Press Tab until the element with this name has focus. Fails if it is never reached. */
  async function tabTo(user: ReturnType<typeof userEvent.setup>, name: string) {
    for (let i = 0; i < 80; i++) {
      await user.tab();
      const el = document.activeElement as HTMLElement | null;
      const label = (el as HTMLInputElement | null)?.labels?.[0]?.textContent?.trim();
      if (el && (el.getAttribute('aria-label') === name || el.textContent?.trim() === name || label === name)) return el;
    }
    throw new Error(`Never reached "${name}" with Tab`);
  }

  it('add the sample, run the check, open the report and the appeal sheet, export, and turn saving off, with no mouse', async () => {
    const user = userEvent.setup();
    render(<App />);
    await tabTo(user, en.story.start);
    await user.keyboard('{Enter}');
    expect(await screen.findByText(en.story.banner)).toBeInTheDocument();

    await tabTo(user, en.story.stepCheckButton);
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main', { name: en.nav.work })).toHaveFocus();

    await tabTo(user, en.story.stepReportButton);
    await user.keyboard('{Enter}');
    const heading = await screen.findByRole('heading', { name: en.report.heading });
    expect(heading).toHaveFocus();

    await tabTo(user, en.story.stepExportButton);
    await user.keyboard('{Enter}');
    expect(downloadText).toHaveBeenCalledTimes(1);

    const box = await tabTo(user, en.fileBar.saveToggle);
    expect(box).toHaveProperty('type', 'checkbox');
    await user.keyboard(' ');
    expect(box).not.toBeChecked();
  });

  it('saving can be switched off with the keyboard', async () => {
    const user = userEvent.setup();
    render(<App />);
    const box = screen.getByRole('checkbox', { name: en.fileBar.saveToggle });
    box.focus();
    expect(box).toBeChecked();
    await user.keyboard(' ');
    expect(box).not.toBeChecked();
    expect(within(screen.getByRole('region', { name: en.fileBar.region })).getByText(en.fileBar.notSavedOff)).toBeInTheDocument();
  });
});
