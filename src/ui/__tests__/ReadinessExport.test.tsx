import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.js';
import { en } from '../i18n/en.js';
import { localToday } from '../../report/dates.js';

vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
vi.mock('../../capture/pdfInfo.js', () => ({ countPdfPages: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../download.js', () => ({ downloadText: vi.fn() }));
import { extractText } from '../../intake/extract.js';
import { downloadText } from '../download.js';

beforeEach(() => {
  localStorage.clear();
  vi.mocked(downloadText).mockReset();
  window.print = vi.fn();
});

describe('export readiness summary (Task 11 C7)', () => {
  it('the report offers it; the file has statuses and the pack version, and none of the document details', async () => {
    const user = userEvent.setup();
    vi.mocked(extractText).mockResolvedValue('utility bill for primary residence\nName: Private Person\nDate of letter: 2026-11-20');
    const { container } = render(<App />);
    fireEvent.change(container.querySelector('input[type="file"][accept*=".pdf"]') as HTMLInputElement, {
      target: { files: [new File(['x'], 'my-private-bill.txt', { type: 'text/plain' })] },
    });
    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));
    await user.click(screen.getByRole('button', { name: en.nav.report }));
    await user.click(screen.getByRole('button', { name: en.report.exportSummary }));
    expect(downloadText).toHaveBeenCalledTimes(1);
    const [name, text] = vi.mocked(downloadText).mock.calls[0];
    expect(name).toBe(`evidence-ghost-readiness-${localToday()}.json`);
    const s = JSON.parse(text);
    expect(s.format).toBe('evidence-ghost-readiness-summary');
    expect(s.rulePack.id).toBe('fema-individual-assistance-v1');
    expect(s.rulePack.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(s.requirements.find((r: { ruleId: string }) => r.ruleId === 'fema-01').status).toBe('present');
    for (const secret of ['my-private-bill', 'Private Person', '2026-11-20']) expect(text).not.toContain(secret);
    // Pressing it again gives the same bytes.
    await user.click(screen.getByRole('button', { name: en.report.exportSummary }));
    expect(vi.mocked(downloadText).mock.calls[1][1]).toBe(text);
    expect(screen.getByText(en.report.exportSummaryHint)).toBeInTheDocument();
  });
});
