// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  saveState,
  loadState,
  clearAll,
  deleteSavedState,
  loadPrefs,
  savePrefs,
  KEY_PREFIX,
  STATE_KEY,
  PREFS_KEY,
  type StorageLike,
} from '../storage.js';
import type { AppState } from '../../report/transfer.js';
import { fema, stateArb } from '../../report/__tests__/helpers/arbitraries.js';

/** An in-memory Web Storage that can be told to fail, like a full or blocked browser store. */
class FakeStorage implements StorageLike {
  data = new Map<string, string>();
  failSet = false;
  failGet = false;
  failRemove = false;
  quotaChars = Infinity;
  get length() {
    return this.data.size;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  getItem(k: string) {
    if (this.failGet) throw new Error('blocked');
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.failSet || v.length > this.quotaChars) throw new Error('QuotaExceededError');
    this.data.set(k, v);
  }
  removeItem(k: string) {
    if (this.failRemove) throw new Error('blocked');
    this.data.delete(k);
  }
}

const packs = [{ id: fema.id, version: fema.version }];

// TEST INPUT, not real numbers or documents.
const state: AppState = {
  rulePackId: fema.id,
  rulePackVersion: fema.version,
  claimFile: {
    claimType: 'fema-individual-assistance',
    evidence: [{ type: 'proof_of_identity', date: '2026-05-01', source: 'id.jpg', subject: 'id.jpg', pageCount: 1 }],
  },
  appeal: { applicationNumber: 'TEST-APP-0001', disasterNumber: 'TEST-DR-0001', decisionLetterDate: '2026-11-01', pages: null },
};

describe('save and load', () => {
  it('nothing saved yet', () => {
    expect(loadState(new FakeStorage(), packs)).toEqual({ status: 'none' });
  });

  it('saves one key and reads it back', () => {
    const s = new FakeStorage();
    expect(saveState(s, state, '2026-11-27')).toBe('saved');
    expect([...s.data.keys()]).toEqual([STATE_KEY]);
    expect(loadState(s, packs)).toEqual({ status: 'ok', state, savedAt: '2026-11-27', packVersionDiffers: false });
  });

  it('saves text only: no image data and no results snapshot', () => {
    const s = new FakeStorage();
    saveState(s, state, '2026-11-27');
    const raw = s.data.get(STATE_KEY)!;
    expect(raw).not.toMatch(/data:|blob:|base64/i);
    expect(JSON.parse(raw).results).toBeUndefined();
    expect(raw.length).toBeLessThan(5_000);
  });

  it('overwrites the previous save', () => {
    const s = new FakeStorage();
    saveState(s, state, '2026-11-26');
    saveState(s, { ...state, claimFile: { ...state.claimFile, evidence: [] } }, '2026-11-27');
    const r = loadState(s, packs);
    expect(r.status === 'ok' && r.state.claimFile.evidence).toEqual([]);
    expect(s.length).toBe(1);
  });

  it('ignores saved data it cannot read, and never uses it', () => {
    for (const bad of ['', '{', 'null', '[]', '{"format":"evidence-ghost-export","version":1}', '{"format":"other"}']) {
      const s = new FakeStorage();
      s.data.set(STATE_KEY, bad);
      expect(loadState(s, packs)).toEqual({ status: 'invalid' });
    }
  });

  it('treats saved work for a rule pack the app no longer has as unreadable', () => {
    const s = new FakeStorage();
    saveState(s, { ...state, rulePackId: 'gone' }, '2026-11-27');
    expect(loadState(s, packs)).toEqual({ status: 'invalid' });
  });

  it('reports a full or blocked store instead of throwing', () => {
    const full = new FakeStorage();
    full.quotaChars = 10;
    expect(saveState(full, state, '2026-11-27')).toBe('unavailable');

    const blocked = new FakeStorage();
    blocked.failSet = true;
    expect(saveState(blocked, state, '2026-11-27')).toBe('unavailable');

    const noRead = new FakeStorage();
    noRead.failGet = true;
    expect(loadState(noRead, packs)).toEqual({ status: 'unavailable' });

    expect(saveState(null, state, '2026-11-27')).toBe('unavailable');
    expect(loadState(null, packs)).toEqual({ status: 'unavailable' });
  });
});

describe('clearAll', () => {
  it('removes every key the app wrote and nothing else', () => {
    const s = new FakeStorage();
    saveState(s, state, '2026-11-27');
    savePrefs(s, { save: false });
    s.data.set(`${KEY_PREFIX}v2:future`, 'x');
    s.data.set('theme', 'dark');
    s.data.set('evidence-ghostly:other-app', 'y'); // different prefix: not ours

    expect(clearAll(s)).toBe(3);
    expect([...s.data.keys()].sort()).toEqual(['evidence-ghostly:other-app', 'theme']);
    expect(loadState(s, packs)).toEqual({ status: 'none' });
  });

  it('does nothing on an empty or missing store', () => {
    expect(clearAll(new FakeStorage())).toBe(0);
    expect(clearAll(null)).toBe(0);
  });

  it('counts only what it really removed when the store refuses', () => {
    const s = new FakeStorage();
    saveState(s, state, '2026-11-27');
    s.failRemove = true;
    expect(clearAll(s)).toBe(0);
    expect(s.data.has(STATE_KEY)).toBe(true);
  });
});

describe('deleteSavedState', () => {
  it('removes the saved work and keeps the preferences', () => {
    const s = new FakeStorage();
    saveState(s, state, '2026-11-27');
    savePrefs(s, { save: false });
    expect(deleteSavedState(s)).toBe(true);
    expect(s.data.has(STATE_KEY)).toBe(false);
    expect(loadPrefs(s)).toEqual({ save: false });
  });

  it('is safe when there is nothing to remove, no storage, or the store refuses', () => {
    expect(deleteSavedState(new FakeStorage())).toBe(true);
    expect(deleteSavedState(null)).toBe(false);
    const refusing = new FakeStorage();
    refusing.failRemove = true;
    expect(deleteSavedState(refusing)).toBe(false);
  });
});

describe('preferences', () => {
  it('saving is on by default', () => {
    expect(loadPrefs(new FakeStorage())).toEqual({ save: true });
    expect(loadPrefs(null)).toEqual({ save: true });
  });

  it('remembers the choice to stop saving', () => {
    const s = new FakeStorage();
    expect(savePrefs(s, { save: false })).toBe('saved');
    expect(loadPrefs(s)).toEqual({ save: false });
    expect(s.data.has(PREFS_KEY)).toBe(true);
  });

  it('falls back to the default for unreadable preferences', () => {
    for (const bad of ['', '{', 'null', '{"save":"no"}', '5']) {
      const s = new FakeStorage();
      s.data.set(PREFS_KEY, bad);
      expect(loadPrefs(s)).toEqual({ save: true });
    }
  });

  it('the delete button also forgets the preference, so a fresh start saves again', () => {
    const s = new FakeStorage();
    savePrefs(s, { save: false });
    clearAll(s);
    expect(loadPrefs(s)).toEqual({ save: true });
  });
});

describe('storage properties', () => {
  it('what was saved is what loads, for any valid state', () => {
    fc.assert(
      fc.property(stateArb, s0 => {
        const s = new FakeStorage();
        expect(saveState(s, s0, '2026-11-27')).toBe('saved');
        const r = loadState(s, packs);
        expect(r.status).toBe('ok');
        if (r.status === 'ok') expect(r.state).toEqual(s0);
      }),
      { numRuns: 300 },
    );
  });

  it('after clearAll nothing of ours is left, whatever else is in the store', () => {
    fc.assert(
      fc.property(
        stateArb,
        fc.array(fc.tuple(fc.string({ maxLength: 12 }), fc.string({ maxLength: 12 })), { maxLength: 6 }),
        (s0, others) => {
          const s = new FakeStorage();
          for (const [k, v] of others) if (!k.startsWith(KEY_PREFIX)) s.data.set(k, v);
          const foreign = new Map(s.data);
          saveState(s, s0, '2026-11-27');
          savePrefs(s, { save: false });
          clearAll(s);
          expect([...s.data.keys()].some(k => k.startsWith(KEY_PREFIX))).toBe(false);
          expect(s.data).toEqual(foreign);
        },
      ),
      { numRuns: 200 },
    );
  });
});
