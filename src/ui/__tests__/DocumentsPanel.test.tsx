import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DocumentsPanel } from '../components/DocumentsPanel.js';
import { LangProvider } from '../context/LangContext.js';
import type { ClaimFile, RulePack } from '../../engine/types.js';

const pack: RulePack = {
  id: 'test-pack',
  version: '1.0.0',
  label: { en: 'Test Pack', uk: 'Тест' },
  rules: [
    {
      id: 'rule-01',
      requiredType: 'proof_of_occupancy',
      description: { en: 'Proof of occupancy', uk: 'Підтвердження проживання' },
    },
  ],
};

describe('DocumentsPanel confirm', () => {
  it('falls back to the file name when no subject could be extracted', async () => {
    const onChange = vi.fn();
    const claim: ClaimFile = { claimType: 'fema', evidence: [] };
    const { container } = render(
      <LangProvider>
        <DocumentsPanel claimFile={claim} onChange={onChange} rulePack={pack} />
      </LangProvider>,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['zzz'], 'mystery-document.txt', { type: 'text/plain' });
    await userEvent.upload(input, file);
    const confirm = await screen.findByRole('button', { name: 'Confirm' });
    await userEvent.click(confirm);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const updated = onChange.mock.calls[0][0] as ClaimFile;
    expect(updated.evidence[0].subject).not.toBe('');
    expect(updated.evidence[0].subject.length).toBeGreaterThan(0);
  });
});
