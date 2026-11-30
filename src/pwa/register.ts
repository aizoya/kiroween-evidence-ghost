import { startOfflineStatus } from './offlineStatus.js';

/** Registers the service worker. Production builds only, so the dev server never caches. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  startOfflineStatus(navigator.serviceWorker as never);
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* The status line keeps saying "not ready yet". */
    });
  });
}
