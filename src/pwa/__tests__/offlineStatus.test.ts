import { describe, it, expect, beforeEach } from 'vitest';
import {
  getOfflineState, resetOfflineStatusForTests, startOfflineStatus, stateFromMessage, type SwContainerLike,
} from '../offlineStatus.js';

function fakeContainer() {
  const sent: unknown[] = [];
  const handlers: Record<string, ((e: any) => void)[]> = {};
  const container: SwContainerLike = {
    controller: null,
    ready: Promise.resolve({ active: { postMessage: (m: unknown) => sent.push(m) } }),
    addEventListener: (t, fn) => (handlers[t] ??= []).push(fn),
  };
  const emit = (data: unknown) => handlers['message']?.forEach(h => h({ data }));
  return { container, sent, emit };
}

describe('offline status', () => {
  beforeEach(() => resetOfflineStatusForTests());

  it('stays unavailable without a service worker container', () => {
    startOfflineStatus(undefined);
    expect(getOfflineState()).toBe('unavailable');
  });

  it('says preparing until the worker reports ready', async () => {
    const f = fakeContainer();
    startOfflineStatus(f.container);
    expect(getOfflineState()).toBe('preparing');
    await Promise.resolve();
    await Promise.resolve();
    expect(f.sent).toEqual([{ type: 'GET_STATUS' }]);
    f.emit({ type: 'OFFLINE_STATUS', ready: false, cached: 2, total: 9 });
    expect(getOfflineState()).toBe('preparing');
    f.emit({ type: 'OFFLINE_STATUS', ready: true, cached: 9, total: 9 });
    expect(getOfflineState()).toBe('ready');
  });

  it('ignores unrelated messages and treats ready:"true" as not ready', () => {
    expect(stateFromMessage({ type: 'other', ready: true })).toBeNull();
    expect(stateFromMessage(null)).toBeNull();
    expect(stateFromMessage({ type: 'OFFLINE_STATUS', ready: 'true' })).toBe('preparing');
  });
});
