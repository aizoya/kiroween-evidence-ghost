import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LangProvider, useLang } from '../context/LangContext.js';

function LangDisplay() {
  const { lang, toggle } = useLang();
  return (
    <div>
      <span data-testid="lang-value">{lang}</span>
      <button onClick={toggle}>Toggle</button>
    </div>
  );
}

describe('LangContext', () => {
  it('starts with "en" and toggles to "uk" on button click', async () => {
    const user = userEvent.setup();
    render(
      <LangProvider>
        <LangDisplay />
      </LangProvider>,
    );

    expect(screen.getByTestId('lang-value')).toHaveTextContent('en');
    await user.click(screen.getByRole('button', { name: 'Toggle' }));
    expect(screen.getByTestId('lang-value')).toHaveTextContent('uk');
  });
});
