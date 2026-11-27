import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReadinessPanel } from '../components/ReadinessPanel.js';
import { LangProvider } from '../context/LangContext.js';
import { en } from '../i18n/en.js';

function wrap(ui: React.ReactElement) {
  return render(<LangProvider>{ui}</LangProvider>);
}

describe('ReadinessPanel', () => {
  it('shows ready confirmation message when ready is true', () => {
    wrap(<ReadinessPanel conditions={[]} disclaimer={undefined} ready={true} />);
    expect(screen.getByText(en.readinessPanel.readyMessage)).toBeInTheDocument();
  });

  it('shows condition text when ready is false', () => {
    const conditions = [{ en: 'Provide proof of occupancy', uk: 'Надайте підтвердження проживання' }];
    wrap(<ReadinessPanel conditions={conditions} disclaimer={undefined} ready={false} />);
    expect(screen.getByText('Provide proof of occupancy')).toBeInTheDocument();
  });
});
