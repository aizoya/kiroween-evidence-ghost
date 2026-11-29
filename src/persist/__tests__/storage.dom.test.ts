import { describe, it, expect, afterEach } from 'vitest';
import { defaultStorage, saveState, loadState, clearAll, STATE_KEY } from '../storage.js';
import type { AppState } from '../../report/transfer.js';
import { fema } from '../../report/__tests__/helpers/arbitraries.js';

// Runs in jsdom, so this is the browser's real Web Storage API, not a fake.
const state: AppState = {
  rulePackId: fema.id,
  rulePackVersion: fema.version,
  claimFile: { claimType: 'fema-individual-assistance', evidence: [] },
  appeal: { applicationNumber: '', disasterNumber: '', decisionLetterDate: '', pages: null },
};
const packs = [{ id: fema.id, version: fema.version }];

afterEach(() => localStorage.clear());

describe('with the real localStorage API', () => {
  it('saves, loads and deletes', () => {
    const storage = defaultStorage();
    expect(storage).not.toBeNull();
    expect(saveState(storage, state, '2026-11-27')).toBe('saved');
    expect(localStorage.getItem(STATE_KEY)).not.toBeNull();
    expect(loadState(storage, packs).status).toBe('ok');
    localStorage.setItem('theme', 'dark');
    expect(clearAll(storage)).toBe(1);
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(loadState(storage, packs)).toEqual({ status: 'none' });
  });

  it('returns null when the browser blocks storage', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
    try {
      expect(defaultStorage()).toBeNull();
    } finally {
      Object.defineProperty(window, 'localStorage', original);
    }
  });
});
