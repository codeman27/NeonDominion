import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

function worker() {
  const handlers = {};
  const shell = new Response('cached shell');
  const asset = new Response('cached asset');
  const cache = {
    addAll: vi.fn().mockResolvedValue(undefined),
    match: vi.fn(async (request, options) => {
      if (request === './index.html') return shell;
      if (typeof request !== 'string' && request.url.endsWith('/assets/app.js') && options?.ignoreVary) return asset;
      return undefined;
    }),
  };
  const caches = {
    open: vi.fn().mockResolvedValue(cache),
    keys: vi.fn().mockResolvedValue(['neondominion-old', 'neondominion-test', 'other-app']),
    delete: vi.fn().mockResolvedValue(true),
  };
  const fetch = vi.fn().mockRejectedValue(new Error('offline'));
  const skipWaiting = vi.fn();
  const claim = vi.fn();
  const source = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
    .replace('/* BUILD_CACHE */', '"neondominion-test"')
    .replace('/* BUILD_ASSETS */', '["./index.html", "./assets/app.js"]');
  runInNewContext(source, {
    self: {
      location: { origin: 'https://example.com' },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting,
      clients: { claim },
    },
    caches, fetch, URL, Response,
  });
  return { handlers, cache, caches, fetch, skipWaiting, claim };
}

describe('offline service worker', () => {
  it('preloads the shell and assets, waits for approval, and only removes its own old caches', async () => {
    const w = worker();
    let task = Promise.resolve();
    w.handlers.install({ waitUntil: promise => { task = promise; } });
    await task;
    expect(w.cache.addAll).toHaveBeenCalledWith(['./index.html', './assets/app.js']);
    expect(w.skipWaiting).not.toHaveBeenCalled();
    w.handlers.message({ data: { type: 'SKIP_WAITING' }, waitUntil: promise => { task = promise; } });
    await task;
    expect(w.skipWaiting).toHaveBeenCalledOnce();
    w.handlers.activate({ waitUntil: promise => { task = promise; } });
    await task;
    expect(w.caches.delete).toHaveBeenCalledExactlyOnceWith('neondominion-old');
    expect(w.claim).toHaveBeenCalledOnce();
  });

  it('serves the cached shell and assets when the network is unavailable', async () => {
    const w = worker();
    async function request(url, mode) {
      let result;
      w.handlers.fetch({
        request: { url, mode, method: 'GET' },
        respondWith: response => { result = response; },
      });
      if (!result) throw new Error('Request was not handled');
      return result;
    }
    expect(await (await request('https://example.com/?lab', 'navigate')).text()).toBe('cached shell');
    expect(await (await request('https://example.com/assets/app.js', 'cors')).text()).toBe('cached asset');
    await expect(request('https://example.com/missing', 'cors')).rejects.toThrow('offline');
  });

  it('does not activate if precaching fails', async () => {
    const w = worker();
    w.cache.addAll.mockRejectedValue(new Error('cache failed'));
    let task = Promise.resolve();
    w.handlers.install({ waitUntil: promise => { task = promise; } });
    await expect(task).rejects.toThrow('cache failed');
    expect(w.skipWaiting).not.toHaveBeenCalled();
  });

  it('ignores unrelated messages', () => {
    const w = worker();
    w.handlers.message({ data: { type: 'OTHER' }, waitUntil: vi.fn() });
    expect(w.skipWaiting).not.toHaveBeenCalled();
  });
});
