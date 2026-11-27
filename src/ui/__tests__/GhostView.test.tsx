import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GhostView } from '../components/GhostView.js';
import { LangProvider } from '../context/LangContext.js';
import type { EvaluationResult, RulePack } from '../../engine/types.js';
import { en } from '../i18n/en.js';

function wrap(ui: React.ReactElement) {
  return render(<LangProvider>{ui}</LangProvider>);
}

const minimalPack: RulePack = {
  id: 'test-pack',
  version: '1.0.0',
  label: { en: 'Test Pack', uk: 'Тест' },
  rules: [
    {
      id: 'rule-01',
      requiredType: 'proof_of_occupancy',
      description: { en: 'Proof of occupancy', uk: 'Підтвердження проживання' },
    },
    {
      id: 'rule-02',
      requiredType: 'proof_of_identity',
      description: { en: 'Proof of identity', uk: 'Підтвердження особи' },
    },
  ],
};

const readyResult: EvaluationResult = {
  ready: true,
  gaps: [],
  staleItems: [],
  contradictions: [],
  readinessConditions: [],
  evaluatedAt: '2024-01-15',
};

const gapResult: EvaluationResult = {
  ready: false,
  gaps: [
    {
      ruleId: 'rule-01',
      missingType: 'proof_of_occupancy',
      description: { en: 'Proof of occupancy is missing', uk: 'Відсутнє підтвердження проживання' },
    },
  ],
  staleItems: [],
  contradictions: [],
  readinessConditions: [{ en: 'Provide proof of occupancy', uk: 'Надайте підтвердження проживання' }],
  evaluatedAt: '2024-01-15',
};

describe('GhostView', () => {
  it('renders all rule cards with no missing labels when result has no gaps', () => {
    wrap(<GhostView result={readyResult} rulePack={minimalPack} />);
    // Both rule cards should be present
    expect(screen.getByRole('region', { name: 'Proof of occupancy' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Proof of identity' })).toBeInTheDocument();
    // No "Missing" label should be present
    expect(screen.queryByText(en.ghostView.missingLabel)).not.toBeInTheDocument();
  });

  it('shows at least one "Missing" label when result has a gap', () => {
    wrap(<GhostView result={gapResult} rulePack={minimalPack} />);
    expect(screen.getByText(en.ghostView.missingLabel)).toBeInTheDocument();
  });
});
