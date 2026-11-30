/* Evidence Ghost service worker. Hand-written, no library.
 * scripts/precache.mjs fills in BUILD_ID and PRECACHE after the build.
 * In development the placeholders stay, so the worker never reports "ready". */
const BUILD_ID = '__BUILD_ID__';
const PRECACHE = /*__PRECACHE__*/[];
const CACHE_PREFIX = 'evidence-ghost-';
const CACHE_NAME = CACHE_PREFIX + BUILD_ID;

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function precacheUrls() {
  return PRECACHE.map(scopeUrl);
}

async function cacheStatus() {
  if (PRECACHE.length === 0 || BUILD_ID === '__BUILD_ID__') {
    return { ready: false, cached: 0, total: PRECACHE.length };
  }
  try {
    const cache = await caches.open(CACHE_NAME);
    let cached = 0;
    for (const url of precacheUrls()) {
      if (await cache.match(url)) cached += 1;
    }
    return { ready: cached === PRECACHE.length, cached, total: PRECACHE.length };
  } catch {
    return { ready: false, cached: 0, total: PRECACHE.length };
  }
}

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      if (PRECACHE.length === 0) return;
      const cache = await caches.open(CACHE_NAME);
      // addAll is all or nothing: one failed file means this worker does not install.
      await cache.addAll(precacheUrls().map(url => new Request(url, { cache: 'reload' })));
    })(),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter(n => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME).map(n => caches.delete(n)),
      );
      await self.clients.claim();
      const status = await cacheStatus();
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) client.postMessage({ type: 'OFFLINE_STATUS', ...status });
    })(),
  );
});

self.addEventListener('message', event => {
  if (!event.data || event.data.type !== 'GET_STATUS') return;
  const reply = event.source;
  event.waitUntil(
    cacheStatus().then(status => {
      if (reply) reply.postMessage({ type: 'OFFLINE_STATUS', ...status });
    }),
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (PRECACHE.length === 0) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cached = (await cache.match(scopeUrl('index.html'))) || (await cache.match(scopeUrl('./')));
          if (cached) return cached;
          return new Response('Offline and not cached yet.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreSearch: false });
      if (cached) return cached;
      return fetch(request);
    })(),
  );
});
