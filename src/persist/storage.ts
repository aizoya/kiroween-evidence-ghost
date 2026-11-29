/**
 * Save and resume on this device only, with localStorage. Text only: the saved value is the
 * same file Export writes (claim file and appeal fields), without the results snapshot.
 * Images are never stored.
 *
 * Every key starts with KEY_PREFIX, so clearAll can remove everything the app wrote.
 * All functions take the storage as an argument and never throw: a browser may block or
 * fill storage, and the caller shows a plain message.
 */
import { parseImport, serializeState, type AppState } from '../report/transfer.js';

export const KEY_PREFIX = 'evidence-ghost:';
export const STATE_KEY = `${KEY_PREFIX}v1:state`;
export const PREFS_KEY = `${KEY_PREFIX}v1:prefs`;

/** The part of the Web Storage API this module uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

/** The browser's localStorage, or null when the browser blocks it. */
export function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export type SaveOutcome = 'saved' | 'unavailable';

export function saveState(storage: StorageLike | null, state: AppState, savedAt: string): SaveOutcome {
  if (!storage) return 'unavailable';
  try {
    storage.setItem(STATE_KEY, serializeState(state, { savedAt }));
    return 'saved';
  } catch {
    return 'unavailable';
  }
}

export type LoadOutcome =
  | { status: 'none' }
  | { status: 'ok'; state: AppState; savedAt: string; packVersionDiffers: boolean }
  | { status: 'invalid' }
  | { status: 'unavailable' };

/** Read saved work. Saved data goes through the same strict check as an imported file. */
export function loadState(
  storage: StorageLike | null,
  packs: ReadonlyArray<{ id: string; version: string }>,
): LoadOutcome {
  if (!storage) return { status: 'unavailable' };
  let raw: string | null;
  try {
    raw = storage.getItem(STATE_KEY);
  } catch {
    return { status: 'unavailable' };
  }
  if (raw === null) return { status: 'none' };
  const parsed = parseImport(raw, packs);
  if (!parsed.ok) return { status: 'invalid' };
  return { status: 'ok', state: parsed.state, savedAt: parsed.savedAt, packVersionDiffers: parsed.packVersionDiffers };
}

/** Remove only the saved work, keeping the preferences. Used when the user turns saving off. */
export function deleteSavedState(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(STATE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Remove every key this app wrote. Returns how many were removed. */
export function clearAll(storage: StorageLike | null): number {
  if (!storage) return 0;
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key !== null && key.startsWith(KEY_PREFIX)) keys.push(key);
    }
  } catch {
    return 0;
  }
  let removed = 0;
  for (const key of keys) {
    try {
      storage.removeItem(key);
      removed++;
    } catch {
      // Leave it; the caller reports what was removed.
    }
  }
  return removed;
}

export interface Prefs {
  /** Save work on this device. On by default. */
  save: boolean;
}

export const DEFAULT_PREFS: Prefs = { save: true };

export function loadPrefs(storage: StorageLike | null): Prefs {
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (raw === null) return { ...DEFAULT_PREFS };
    const value = JSON.parse(raw);
    return typeof value === 'object' && value !== null && typeof value.save === 'boolean'
      ? { save: value.save }
      : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(storage: StorageLike | null, prefs: Prefs): SaveOutcome {
  if (!storage) return 'unavailable';
  try {
    storage.setItem(PREFS_KEY, JSON.stringify({ save: prefs.save }));
    return 'saved';
  } catch {
    return 'unavailable';
  }
}
