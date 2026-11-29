import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DocumentsPanel } from '../components/DocumentsPanel.js';
import { LangProvider, useLang } from '../context/LangContext.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import femaPackRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import type { ClaimFile } from '../../engine/types.js';

// extract.ts imports a Vite-only ?url asset, so the real module is replaced.
vi.mock('../../intake/extract.js', () => ({ extractText: vi.fn() }));
import { extractText } from '../../intake/extract.js';

const packResult = validateRulePack(femaPackRaw);
if (isValidationError(packResult)) throw new Error(packResult.message);
const rulePack = packResult;

// Excerpts quoted from docs/samples/fema_8_tips_appealing_decision.pdf
const GUIDANCE_TEXT =
  '8 Tips for Appealing FEMA’s Decision  Release Date: Jul 23, 2024  You may appeal any decision by FEMA.  ' +
  'Page printed at fema.gov/fact-sheet/8-tips-appealing-femas-decision   11/27/2026';
const EVIDENCE_TEXT = 'utility bill for primary residence at this address';

const emptyClaim: ClaimFile = { claimType: 'fema-individual-assistance', evidence: [] };

function LangSwitch() {
  const { toggle } = useLang();
  return <button onClick={toggle}>switch-lang</button>;
}

function renderPanel(onChange = vi.fn()) {
  const utils = render(
    <LangProvider>
      <LangSwitch />
      <DocumentsPanel claimFile={emptyClaim} onChange={onChange} rulePack={rulePack} />
    </LangProvider>,
  );
  return { ...utils, onChange };
}

async function dropFile(container: HTMLElement, name: string, text: string) {
  vi.mocked(extractText).mockResolvedValueOnce(text);
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  // extractText is mocked, so only the header matters: intake now checks the file's first bytes.
  const file = new File(['%PDF-1.7 stub, text comes from the mocked extractText'], name, { type: 'application/pdf' });
  fireEvent.change(input, { target: { files: [file] } });
}

describe('DocumentsPanel guidance notice', () => {
  beforeEach(() => {
    vi.mocked(extractText).mockReset();
  });

  it('shows the notice for guidance text, in English and then Ukrainian', async () => {
    const user = userEvent.setup();
    const { container } = renderPanel();
    await dropFile(container, 'tips.pdf', GUIDANCE_TEXT);

    expect(await screen.findByRole('status')).toHaveTextContent(en.documentsPanel.guidanceNotice);

    await user.click(screen.getByRole('button', { name: 'switch-lang' }));
    expect(screen.getByRole('status')).toHaveTextContent(uk.documentsPanel.guidanceNotice);
  });

  it('does not show the notice for an ordinary evidence document', async () => {
    const { container } = renderPanel();
    await dropFile(container, 'bill.pdf', EVIDENCE_TEXT);

    await screen.findByLabelText(en.documentsPanel.typeLabel);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('still lets the user add a guidance document', async () => {
    const user = userEvent.setup();
    const { container, onChange } = renderPanel();
    await dropFile(container, 'tips.pdf', GUIDANCE_TEXT);

    await user.click(await screen.findByRole('button', { name: en.documentsPanel.confirmButton }));

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as ClaimFile;
    expect(next.evidence).toHaveLength(1);
    expect(next.evidence[0].source).toBe('tips.pdf');
    expect(next.evidence[0].subject).toBe('tips.pdf');
    expect(next.evidence[0].type).toBe('appeal_support');
  });
});
