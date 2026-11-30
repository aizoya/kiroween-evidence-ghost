import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import { Announcer } from '../components/Announcer.js';

vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../download.js', () => ({ downloadText: vi.fn() }));
import { extractText } from '../../intake/extract.js';

const panelInput = (c: HTMLElement) => c.querySelector('input[type="file"][accept*=".pdf"]') as HTMLInputElement;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = 'en';
  window.print = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:test/1');
  URL.revokeObjectURL = vi.fn();
});

describe('every control has an accessible name, in both languages', () => {
  for (const [lang, t] of [['en', en], ['uk', uk]] as const) {
    it(`${lang}: buttons, links, selects, text fields and checkboxes are named`, async () => {
      const user = userEvent.setup();
      const { container } = render(<App />);
      if (lang === 'uk') await user.click(screen.getByRole('button', { name: en.langToggleLabel }));
      const unnamed = () => {
        const bad: string[] = [];
        for (const el of container.querySelectorAll('button, a[href], select, input:not([type=hidden]), textarea, [role=button]')) {
          if (el.getAttribute('aria-hidden') === 'true') continue;
          const name =
            el.getAttribute('aria-label') ||
            el.getAttribute('aria-labelledby') ||
            (el.id && container.querySelector(`label[for="${el.id}"]`)?.textContent) ||
            el.closest('label')?.textContent ||
            el.textContent;
          if (!name || !name.trim()) bad.push(el.outerHTML.slice(0, 80));
        }
        return bad;
      };
      expect(unnamed()).toEqual([]);
      await user.click(screen.getByRole('button', { name: t.nav.report }));
      expect(unnamed()).toEqual([]);
      await user.click(screen.getByRole('button', { name: t.nav.appeal }));
      expect(unnamed()).toEqual([]);
    });
  }
});

describe('focus order follows reading order', () => {
  it('the work view tabs through the page top to bottom', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const seen: Element[] = [];
    for (let i = 0; i < 40; i++) {
      await user.tab();
      const el = document.activeElement!;
      if (el === document.body || seen.includes(el)) break;
      seen.push(el);
    }
    expect(seen.length).toBeGreaterThan(5);
    const all = [...container.querySelectorAll('*')];
    const positions = seen.map(el => all.indexOf(el));
    // Tab order is document order unless a tabindex above 0 is used. None is.
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(container.querySelector('[tabindex]:not([tabindex="-1"]):not([tabindex="0"])')).toBeNull();
  });
});

describe('Escape closes a confirm step and puts focus back on the button that opened it', () => {
  it('delete confirm', async () => {
    const user = userEvent.setup();
    render(<App />);
    const opener = screen.getByRole('button', { name: en.fileBar.deleteButton });
    await user.click(opener);
    expect(screen.getByRole('group', { name: en.fileBar.deleteButton })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: en.fileBar.deleteButton })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('import replace confirm', async () => {
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence at this address');
    const user = userEvent.setup();
    const { container } = render(<App />);
    fireEvent.change(panelInput(container), { target: { files: [new File(['x'], 'bill.txt', { type: 'text/plain' })] } });
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    // Import what was just saved: with work already on screen that has to ask before replacing.
    const exported = JSON.parse(localStorage.getItem('evidence-ghost:v1:state')!);
    const file = new File([JSON.stringify(exported)], 'back.json', { type: 'application/json' });
    const jsonInput = container.querySelector('input[type="file"][accept*=".json"]') as HTMLInputElement;
    fireEvent.change(jsonInput, { target: { files: [file] } });
    const group = await screen.findByRole('group');
    expect(within(group).getByRole('button', { name: en.fileBar.importKeep })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.fileBar.importButton })).toHaveFocus();
  });
});

describe('the report announcement', () => {
  it('is a polite live region that is filled after it appears and changes only when its sentence changes', () => {
    const { rerender } = render(<Announcer message="Out of 3 requirements: 1 found." />);
    const region = screen.getByTestId('announcer');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveAttribute('aria-atomic', 'true');
    expect(region).toHaveTextContent('Out of 3 requirements: 1 found.');
    const before = region.textContent;
    rerender(<Announcer message="Out of 3 requirements: 1 found." />);
    expect(region.textContent).toBe(before);
    rerender(<Announcer message="Out of 3 requirements: 2 found." />);
    expect(region).toHaveTextContent('2 found');
  });

  it('is not driven by typing in the appeal fields', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.nav.appeal }));
    expect(screen.queryByTestId('announcer')).toBeNull();
    await user.type(screen.getByLabelText(en.appeal.applicationLabel), 'ABC123');
    expect(screen.queryByTestId('announcer')).toBeNull();
  });

  it('is present, and says the summary, on the report view', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    expect(screen.getByTestId('announcer').textContent).toMatch(/^Out of \d+ requirements:/);
  });
});
