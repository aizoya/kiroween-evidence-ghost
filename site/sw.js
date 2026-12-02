/* Cleanup worker for the site root.
 * Before the landing page existed, the app lived at "/" and registered "/sw.js" with scope "/".
 * The app now lives at "/app/" with its own worker. A browser that still has the old root worker
 * fetches this file on its next update check, installs it, and it removes itself.
 * It does not touch caches: the "/app/" worker deletes old "evidence-ghost-*" caches when it activates. */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.registration.unregister());
});
