// Tracks whether the service worker has cached everything the app needs offline.
// "ready" is only reported when the worker itself says every required file is cached.
export type OfflineState = 'ready' | 'preparing' | 'unavailable';

export interface SwContainerLike {
  controller: unknown;
  ready: Promise<{ active: { postMessage(m: unknown): void } | null }>;
  addEventListener(type: 'message' | 'controllerchange', fn: (e: any) => void): void;
}

type Listener = () => void;

let state: OfflineState = 'unavailable';
const listeners = new Set<Listener>();
let started = false;

function set(next: OfflineState) {
  if (next === state) return;
  state = next;
  listeners.forEach(l => l());
}

export function getOfflineState(): OfflineState {
  return state;
}

export function subscribeOffline(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Pure mapping from a worker message to a state. Anything unexpected is "preparing". */
export function stateFromMessage(data: unknown): OfflineState | null {
  if (!data || typeof data !== 'object' || (data as { type?: unknown }).type !== 'OFFLINE_STATUS') return null;
  return (data as { ready?: unknown }).ready === true ? 'ready' : 'preparing';
}

export function startOfflineStatus(container: SwContainerLike | undefined | null): void {
  if (started || !container) return;
  started = true;
  set('preparing');
  container.addEventListener('message', e => {
    const next = stateFromMessage(e.data);
    if (next) set(next);
  });
  const ask = () =>
    container.ready.then(reg => reg.active?.postMessage({ type: 'GET_STATUS' })).catch(() => set('unavailable'));
  void ask();
  container.addEventListener('controllerchange', () => void ask());
}

/** For tests only. */
export function resetOfflineStatusForTests(): void {
  state = 'unavailable';
  started = false;
  listeners.clear();
}
