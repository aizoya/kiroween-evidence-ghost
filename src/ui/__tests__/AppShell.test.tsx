import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import App from '../App.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import { STATE_KEY, PREFS_KEY, KEY_PREFIX } from '../../persist/storage.js';
import { parseImport, serializeState, MAX_IMPORT_BYTES } from '../../report/transfer.js';
import { localToday } from '../../report/dates.js';

// jsdom cannot read a PDF text layer, run OCR or download a file, so these are replaced.
vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../download.js', () => ({ downloadText: vi.fn() }));

import { extractText } from '../../intake/extract.js';
import { downloadText } from '../download.js';

const BILL_TEXT = 'utility bill for primary residence at this address';
const jpegBytes = readFileSync(resolve(__dirname, '../../../docs/samples/commons_bright_lights_ceiling.jpg'));

const panelInput = (container: HTMLElement) =>
  container.querySelector('input[type="file"][accept*=".pdf"]') as HTMLInputElement;
const importInput = (container: HTMLElement) =>
  container.querySelector('input[type="file"][accept*=".json"]') as HTMLInputElement;

async function addBill(container: HTMLElement, name = 'bill.txt') {
  vi.mocked(extractText).mockResolvedValue(BILL_TEXT);
  fireEvent.change(panelInput(container), { target: { files: [new File([BILL_TEXT], name, { type: 'text/plain' })] } });
  await userEvent.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
}

const headingLevels = () => screen.getAllByRole('heading').map(h => Number(h.tagName.slice(1)));
function expectNoSkippedLevels(levels: number[]) {
  expect(levels[0]).toBe(1);
  levels.forEach((level, i) => {
    if (i > 0) expect(level, `heading ${i}: levels ${levels.join(',')}`).toBeLessThanOrEqual(levels[i - 1] + 1);
  });
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = 'en';
  vi.mocked(extractText).mockReset();
  vi.mocked(downloadText).mockReset();
  window.print = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:test/1');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('first visit', () => {
  it('shows the three sections, says where work is saved, and writes nothing yet', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Evidence Ghost' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: en.nav.label });
    expect(within(nav).getByRole('button', { name: en.nav.work })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('button', { name: en.nav.report })).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Saved on this device only')).toBeInTheDocument();
    expect(localStorage.getItem(STATE_KEY)).toBeNull();
  });
});

describe('save and resume on this device', () => {
  it('saves text as work is added, and restores it on the next visit', async () => {
    const first = render(<App />);
    await addBill(first.container);
    await waitFor(() => expect(localStorage.getItem(STATE_KEY)).not.toBeNull());

    const saved = localStorage.getItem(STATE_KEY)!;
    expect(saved).toContain('bill.txt');
    expect(saved).not.toMatch(/data:|blob:|base64/);
    first.unmount();

    render(<App />);
    expect(screen.getByText(en.fileBar.restoredLine)).toBeInTheDocument();
    expect(screen.getByText('proof_of_occupancy')).toBeInTheDocument();
    expect(screen.getByText('bill.txt')).toBeInTheDocument();
  });

  it('stops saying "restored" once the work changes', async () => {
    const first = render(<App />);
    await addBill(first.container);
    first.unmount();

    render(<App />);
    expect(screen.getByText(en.fileBar.restoredLine)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `${en.documentsPanel.deleteButton} proof_of_occupancy` }));
    expect(screen.queryByText(en.fileBar.restoredLine)).not.toBeInTheDocument();
    // The saved copy now matches the screen: no documents.
    await waitFor(() => expect(JSON.parse(localStorage.getItem(STATE_KEY)!).claimFile.evidence).toEqual([]));
  });

  it('does not use saved data it cannot read, and says so', () => {
    localStorage.setItem(STATE_KEY, '{ this is not json');
    render(<App />);
    expect(screen.getByText(en.fileBar.invalidSaved)).toBeInTheDocument();
    expect(screen.queryByText('proof_of_occupancy')).not.toBeInTheDocument();
  });

  it('turning saving off deletes what was saved, remembers the choice and stops saving', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await addBill(first.container);
    await waitFor(() => expect(localStorage.getItem(STATE_KEY)).not.toBeNull());

    await user.click(screen.getByRole('checkbox', { name: en.fileBar.saveToggle }));
    expect(screen.getByText(en.fileBar.notSavedOff)).toBeInTheDocument();
    expect(localStorage.getItem(STATE_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)!)).toEqual({ save: false });

    await addBill(first.container, 'second.txt');
    expect(localStorage.getItem(STATE_KEY)).toBeNull();
    first.unmount();

    render(<App />);
    expect(screen.getByRole('checkbox', { name: en.fileBar.saveToggle })).not.toBeChecked();
    expect(screen.queryByText('bill.txt')).not.toBeInTheDocument();
  });

  it('says so when the browser will not save', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const { container } = render(<App />);
    await addBill(container);
    expect(await screen.findByText(en.fileBar.notSavedBlocked)).toBeInTheDocument();
  });
});

describe('delete everything on this device', () => {
  it('asks first, defaults to keeping the work, and puts focus back on the button when cancelled', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await addBill(container);

    await user.click(screen.getByRole('button', { name: en.fileBar.deleteButton }));
    const group = screen.getByRole('group', { name: en.fileBar.deleteButton });
    expect(within(group).getByText(en.fileBar.deleteConfirm)).toBeInTheDocument();
    expect(within(group).getByRole('button', { name: en.fileBar.deleteKeep })).toHaveFocus();

    await user.click(within(group).getByRole('button', { name: en.fileBar.deleteKeep }));
    expect(screen.queryByRole('group', { name: en.fileBar.deleteButton })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.fileBar.deleteButton })).toHaveFocus();
    expect(localStorage.getItem(STATE_KEY)).not.toBeNull();
    expect(screen.getByText('bill.txt')).toBeInTheDocument();
  });

  it('removes every saved key, clears the screen and the photo tray', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await addBill(container);
    fireEvent.change(panelInput(container), { target: { files: [new File([jpegBytes], 'photo.jpg', { type: 'image/jpeg' })] } });
    await screen.findByRole('heading', { name: 'Pages (1)' });
    localStorage.setItem('someone-elses-key', 'keep me');
    await user.click(screen.getByRole('checkbox', { name: en.fileBar.saveToggle })); // writes the preferences key
    await user.click(screen.getByRole('checkbox', { name: en.fileBar.saveToggle }));
    await waitFor(() => expect(Object.keys(localStorage).some(k => k.startsWith(KEY_PREFIX))).toBe(true));

    await user.click(screen.getByRole('button', { name: en.fileBar.deleteButton }));
    await user.click(screen.getByRole('button', { name: en.fileBar.deleteYes }));

    expect(Object.keys(localStorage).filter(k => k.startsWith(KEY_PREFIX))).toEqual([]);
    expect(localStorage.getItem('someone-elses-key')).toBe('keep me');
    expect(screen.queryByText('bill.txt')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Pages/ })).not.toBeInTheDocument();
    expect(screen.getByText(en.fileBar.deleted)).toBeInTheDocument();
    expect(screen.getByText(en.fileBar.savedLine)).toBeInTheDocument(); // saving is back to its default
  });
});

describe('export and import', () => {
  it('exports a file that imports back, with the results snapshot for readers', async () => {
    const { container } = render(<App />);
    await addBill(container);
    await userEvent.click(screen.getByRole('button', { name: en.fileBar.exportButton }));

    expect(downloadText).toHaveBeenCalledTimes(1);
    const [filename, text] = vi.mocked(downloadText).mock.calls[0];
    expect(filename).toBe(`evidence-ghost-${localToday()}.json`);
    const file = JSON.parse(text);
    expect(file.results.ready).toBe(false);
    expect(file.claimFile.evidence[0]).toMatchObject({ type: 'proof_of_occupancy', source: 'bill.txt' });
    const back = parseImport(text, [{ id: file.rulePackId, version: file.rulePackVersion }]);
    expect(back.ok).toBe(true);
  });

  const exportedFile = (name: string, sourceName: string) =>
    new File(
      [
        serializeState(
          {
            rulePackId: 'fema-individual-assistance-v1',
            rulePackVersion: '1.0.0',
            claimFile: {
              claimType: 'fema',
              evidence: [{ type: 'proof_of_identity', date: '2026-05-01', source: sourceName, subject: sourceName }],
            },
            appeal: { applicationNumber: '', disasterNumber: '', decisionLetterDate: '', pages: null },
          },
          { savedAt: '2026-11-27' },
        ),
      ],
      name,
      { type: 'application/json' },
    );

  it('replaces empty work at once, and recomputes status from the documents', async () => {
    const { container } = render(<App />);
    fireEvent.change(importInput(container), { target: { files: [exportedFile('mine.json', 'id.jpg')] } });
    expect(await screen.findByText(en.fileBar.imported)).toBeInTheDocument();
    expect(screen.getByText('proof_of_identity')).toBeInTheDocument();
    expect(screen.getByText('id.jpg')).toBeInTheDocument();
  });

  it('asks before replacing work that is on screen, and keeps it when told to', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await addBill(container);

    fireEvent.change(importInput(container), { target: { files: [exportedFile('mine.json', 'id.jpg')] } });
    const group = await screen.findByRole('group');
    expect(within(group).getByText(/Replace what is on screen with the file mine\.json\?/)).toBeInTheDocument();
    await user.click(within(group).getByRole('button', { name: en.fileBar.importKeep }));
    expect(screen.getByText('bill.txt')).toBeInTheDocument();
    expect(screen.queryByText('id.jpg')).not.toBeInTheDocument();

    fireEvent.change(importInput(container), { target: { files: [exportedFile('mine.json', 'id.jpg')] } });
    await user.click(await screen.findByRole('button', { name: en.fileBar.importReplaceYes }));
    expect(screen.getByText('id.jpg')).toBeInTheDocument();
    expect(screen.queryByText('bill.txt')).not.toBeInTheDocument();
  });

  it.each([
    ['not JSON', 'this is not json', en.fileBar.importNotJson],
    ['another kind of JSON file', '{"hello":"world"}', en.fileBar.importNotOurs],
    ['a newer version', JSON.stringify({ format: 'evidence-ghost-export', version: 9 }), en.fileBar.importNewer],
  ])('refuses %s with a plain message and changes nothing', async (_name, content, message) => {
    const { container } = render(<App />);
    await addBill(container);
    fireEvent.change(importInput(container), { target: { files: [new File([content], 'bad.json')] } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(alert).toHaveTextContent('Nothing was changed.');
    expect(screen.getByText('bill.txt')).toBeInTheDocument();
  });

  it('names the field when a file has a bad date', async () => {
    const { container } = render(<App />);
    const bad = JSON.parse(await exportedFile('x.json', 'id.jpg').text());
    bad.claimFile.evidence[0].date = '2024-02-30';
    fireEvent.change(importInput(container), { target: { files: [new File([JSON.stringify(bad)], 'bad.json')] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('claimFile.evidence[0].date');
  });

  it('refuses a file over 1 MB without reading it', async () => {
    const { container } = render(<App />);
    const big = new File([new Uint8Array(MAX_IMPORT_BYTES + 1)], 'big.json');
    fireEvent.change(importInput(container), { target: { files: [big] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(en.fileBar.importTooLarge);
  });
});

describe('views, focus and language', () => {
  it('moves focus to the new view’s heading, and back to the documents area', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: en.nav.report }));
    expect(screen.getByRole('heading', { level: 2, name: en.report.heading })).toHaveFocus();
    expect(screen.getByRole('button', { name: en.nav.report })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: en.nav.appeal }));
    expect(screen.getByRole('heading', { level: 2, name: en.appeal.heading })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: en.nav.work }));
    expect(screen.getByRole('main', { name: en.nav.work })).toHaveFocus();
  });

  it('the report’s back button returns to the documents', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    await user.click(screen.getByRole('button', { name: en.report.back }));
    expect(screen.getByRole('main', { name: en.nav.work })).toBeInTheDocument();
  });

  it('Print / Save as PDF calls the browser print', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    await user.click(screen.getByRole('button', { name: en.report.print }));
    expect(window.print).toHaveBeenCalledTimes(1);
  });

  it('the report shows the documents that were added', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await addBill(container);
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    const report = screen.getByRole('article');
    // The bill has no date in it, so the line says so instead of showing today's date (Task 10 E2;
    // this used to match "bill.txt, dated").
    expect(within(report).getByText(/bill\.txt, date not read/)).toBeInTheDocument();
    expect(within(report).getByText(en.report.notOfficial)).toBeInTheDocument();
    expect(report).toHaveAttribute('data-print-area');
  });

  it('keeps the page language in step with the interface language', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(document.documentElement.lang).toBe('en');
    await user.click(screen.getByRole('button', { name: en.langToggleLabel }));
    expect(document.documentElement.lang).toBe('uk');
    expect(screen.getByRole('navigation', { name: uk.nav.label })).toBeInTheDocument();
  });

  it('marks everything that must not print as screen only', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    const header = container.querySelector('header')!;
    expect(header).toHaveAttribute('data-screen-only');
    expect(screen.getByRole('navigation', { name: en.nav.label })).toHaveAttribute('data-screen-only');
    expect(screen.getByRole('region', { name: en.fileBar.region })).toHaveAttribute('data-screen-only');
    expect(screen.getByRole('button', { name: en.report.print }).closest('[data-screen-only]')).not.toBeNull();
    // The one thing that prints.
    expect(container.querySelectorAll('[data-print-area]')).toHaveLength(1);
  });
});

describe('accessibility', () => {
  const views: Array<[string, string]> = [
    ['documents', en.nav.work],
    ['report', en.nav.report],
    ['appeal helper', en.nav.appeal],
  ];

  it.each(views)('%s: heading levels never skip', async (_name, label) => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: label }));
    expectNoSkippedLevels(headingLevels());
  });

  it.each(views)('%s: every form control has an accessible name', async (_name, label) => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: label }));
    const controls = document.querySelectorAll(
      'input:not([type="hidden"]):not([aria-hidden="true"]), select, textarea',
    );
    expect(controls.length).toBeGreaterThan(0);
    controls.forEach(control => expect(control).toHaveAccessibleName());
    document.querySelectorAll('button').forEach(button => expect(button).toHaveAccessibleName());
  });

  it('heading levels also hold in Ukrainian', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.langToggleLabel }));
    for (const label of [uk.nav.work, uk.nav.report, uk.nav.appeal]) {
      await user.click(screen.getByRole('button', { name: label }));
      expectNoSkippedLevels(headingLevels());
    }
  });

  it('the report page tabs in reading order: sections, file bar, then the report toolbar', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    (document.activeElement as HTMLElement).blur();

    const order: string[] = [];
    for (let i = 0; i < 20; i++) {
      await user.tab();
      const el = document.activeElement as HTMLElement;
      order.push(el.getAttribute('aria-label') || el.textContent || el.tagName);
      if (el.textContent === en.report.print) break;
    }
    const at = (name: string) => order.findIndex(n => n.includes(name));
    expect(at(en.nav.work)).toBeGreaterThanOrEqual(0);
    expect(at(en.nav.work)).toBeLessThan(at(en.nav.report));
    expect(at(en.nav.report)).toBeLessThan(at(en.nav.appeal));
    expect(at(en.nav.appeal)).toBeLessThan(at(en.fileBar.exportButton));
    expect(at(en.fileBar.exportButton)).toBeLessThan(at(en.fileBar.deleteButton));
    expect(at(en.fileBar.deleteButton)).toBeLessThan(at(en.report.back));
    expect(at(en.report.back)).toBeLessThan(at(en.report.print));
  });

  it('shows no positive-tabindex traps', () => {
    render(<App />);
    document.querySelectorAll('[tabindex]').forEach(el => expect(Number(el.getAttribute('tabindex'))).toBeLessThanOrEqual(0));
  });
});

describe('way back to the overview page', () => {
  it('links home in English and Ukrainian', async () => {
    render(<App />);
    expect(screen.getByRole('link', { name: en.homeLink })).toHaveAttribute('href', '/');
    await userEvent.click(screen.getByRole('button', { name: en.langToggleLabel }));
    expect(screen.getByRole('link', { name: uk.homeLink })).toHaveAttribute('href', '/');
  });

  it('leaves without asking when the work is saved on this device', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { container } = render(<App />);
    await addBill(container);
    const link = screen.getByRole('link', { name: en.homeLink });
    link.addEventListener('click', e => e.preventDefault(), { once: true }); // jsdom cannot navigate
    fireEvent.click(link);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks first when unsaved work would be lost, and stays if the user says no', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { container } = render(<App />);
    await userEvent.click(screen.getByRole('checkbox', { name: en.fileBar.saveToggle }));
    await addBill(container);
    const stayed = !fireEvent.click(screen.getByRole('link', { name: en.homeLink }));
    expect(confirm).toHaveBeenCalledWith(en.homeLeaveConfirm);
    expect(stayed).toBe(true);
  });
});
