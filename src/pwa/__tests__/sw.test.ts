// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const SOURCE = readFileSync(resolve(__dirname, '../../../public/sw.js'), 'utf8');
const ORIGIN = 'https://example.test';
const SCOPE = `${ORIGIN}/app/`;

/** In-memory CacheStorage. `fail` makes fetches for that URL reject. */
function makeWorld(opts: { buildId: string; files: string[]; failUrl?: string; offline?: boolean }) {
  const stores = new Map<string, Map<string, string>>();
  const handlers: Record<string, ((e: any) => void)[]> = {};
  const posted: any[] = [];
  const key = (r: any) => (typeof r === 'string' ? r : r.url);
  const fakeFetch = async (r: any) => {
    const url = key(r);
    if (opts.offline || url === opts.failUrl) throw new TypeError('network');
    return { url, body: `net:${url}` };
  };
  const caches = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      const s = stores.get(name)!;
      return {
        async addAll(reqs: any[]) {
          const got = await Promise.all(reqs.map(async r => [key(r), await fakeFetch(r)] as const));
          for (const [u, res] of got) s.set(u, res.body);
        },
        async match(r: any) {
          const v = s.get(key(r));
          return v === undefined ? undefined : { body: v };
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
  };
  const client = { postMessage: (m: any) => posted.push(m) };
  const sandbox: any = {
    URL, Request: class { url: string; constructor(u: string) { this.url = u; } }, Response: class {
      status: number; body: string;
      constructor(b: string, init?: { status?: number }) { this.body = b; this.status = init?.status ?? 200; }
    },
    caches, fetch: fakeFetch, console,
    self: {
      registration: { scope: SCOPE },
      location: { origin: ORIGIN },
      clients: { claim: async () => {}, matchAll: async () => [client] },
      addEventListener: (type: string, fn: (e: any) => void) => (handlers[type] ??= []).push(fn),
    },
  };
  const src = SOURCE.replace("'__BUILD_ID__'", JSON.stringify(opts.buildId)).replace('/*__PRECACHE__*/[]', JSON.stringify(opts.files));
  vm.runInNewContext(src, sandbox);
  const fire = async (type: string, extra: any = {}) => {
    let pending: Promise<unknown> = Promise.resolve();
    let responded: Promise<any> | undefined;
    const event = { ...extra, waitUntil: (p: Promise<unknown>) => (pending = p), respondWith: (p: Promise<any>) => (responded = Promise.resolve(p)) };
    for (const h of handlers[type] ?? []) h(event);
    await pending;
    return { responded: responded ? await responded : undefined, handled: responded !== undefined };
  };
  return { stores, posted, fire, client };
}

const FILES = ['./', 'index.html', 'assets/app.js', 'tessdata/eng.traineddata.gz'];

describe('service worker', () => {
  it('installs every listed file into one versioned cache', async () => {
    const w = makeWorld({ buildId: 'abc', files: FILES });
    await w.fire('install');
    expect([...w.stores.keys()]).toEqual(['evidence-ghost-abc']);
    expect(w.stores.get('evidence-ghost-abc')!.size).toBe(FILES.length);
  });

  it('fails to install, and so never becomes active, when one file cannot be fetched', async () => {
    const w = makeWorld({ buildId: 'abc', files: FILES, failUrl: `${SCOPE}assets/app.js` });
    await expect(w.fire('install')).rejects.toThrow();
  });

  it('removes older Evidence Ghost caches on activate and keeps other sites alone', async () => {
    const w = makeWorld({ buildId: 'new', files: FILES });
    w.stores.set('evidence-ghost-old', new Map());
    w.stores.set('someone-elses', new Map());
    await w.fire('install');
    await w.fire('activate');
    expect([...w.stores.keys()].sort()).toEqual(['evidence-ghost-new', 'someone-elses']);
  });

  it('tells open pages it is ready only when every file is cached', async () => {
    const w = makeWorld({ buildId: 'abc', files: FILES });
    await w.fire('install');
    await w.fire('activate');
    expect(w.posted[w.posted.length - 1]).toMatchObject({ type: 'OFFLINE_STATUS', ready: true, cached: 4, total: 4 });
  });

  it('reports not ready when a file is missing from the cache', async () => {
    const w = makeWorld({ buildId: 'abc', files: FILES });
    await w.fire('install');
    w.stores.get('evidence-ghost-abc')!.delete(`${SCOPE}assets/app.js`);
    await w.fire('message', { data: { type: 'GET_STATUS' }, source: w.client });
    expect(w.posted[w.posted.length - 1]).toMatchObject({ ready: false, cached: 3, total: 4 });
  });

  it('never reports ready in development (placeholders left in)', async () => {
    const w = makeWorld({ buildId: '__BUILD_ID__', files: [] });
    await w.fire('message', { data: { type: 'GET_STATUS' }, source: w.client });
    expect(w.posted[w.posted.length - 1]).toMatchObject({ ready: false });
  });

  it('serves cached files and the cached app page when the network is gone', async () => {
    const w = makeWorld({ buildId: 'abc', files: FILES });
    await w.fire('install');
    const online = makeWorld({ buildId: 'abc', files: FILES, offline: true });
    online.stores.set('evidence-ghost-abc', w.stores.get('evidence-ghost-abc')!);
    const asset = await online.fire('fetch', { request: { method: 'GET', url: `${SCOPE}assets/app.js`, mode: 'cors' } });
    expect(asset.responded.body).toBe(`net:${SCOPE}assets/app.js`);
    const nav = await online.fire('fetch', { request: { method: 'GET', url: SCOPE, mode: 'navigate' } });
    expect(nav.responded.body).toBe(`net:${SCOPE}index.html`);
  });

  it('ignores non-GET and cross-origin requests', async () => {
    const w = makeWorld({ buildId: 'abc', files: FILES });
    expect((await w.fire('fetch', { request: { method: 'POST', url: `${SCOPE}x`, mode: 'cors' } })).handled).toBe(false);
    expect((await w.fire('fetch', { request: { method: 'GET', url: 'https://other.test/x', mode: 'cors' } })).handled).toBe(false);
  });
});
