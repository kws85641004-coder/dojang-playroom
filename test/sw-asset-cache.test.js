'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadWorker() {
  const listeners = {};
  const store = new Map();
  const cache = {
    match: async request => store.get(request.url),
    put: async (request, response) => { store.set(request.url, response); },
    add: async () => {},
  };
  let fetchCount = 0;
  const sandbox = {
    URL,
    Response,
    Request,
    console,
    fetch: async request => {
      fetchCount += 1;
      return new Response(`body:${request.url}`, { status: 200 });
    },
    caches: {
      open: async () => cache,
      keys: async () => [],
      delete: async () => true,
      match: async () => undefined,
    },
  };
  sandbox.self = {
    location: { origin: 'https://example.test' },
    addEventListener: (type, handler) => { listeners[type] = handler; },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), sandbox);
  return { listeners, store, fetchCount: () => fetchCount };
}

function dispatchFetch(listeners, url, mode = 'cors') {
  let responded;
  const waits = [];
  listeners.fetch({
    request: { method: 'GET', mode, url },
    respondWith: promise => { responded = promise; },
    waitUntil: promise => { waits.push(promise); },
  });
  return { responded, waits };
}

test('versioned assets are cache-first after the first fetch', async () => {
  const { listeners, fetchCount } = loadWorker();
  const url = 'https://example.test/app.js?v=20261216-if104';
  const first = dispatchFetch(listeners, url);
  assert.ok(first.responded, 'versioned asset handled by worker');
  assert.equal(await (await first.responded).text(), `body:${url}`);
  await Promise.all(first.waits);
  const second = dispatchFetch(listeners, url);
  assert.equal(await (await second.responded).text(), `body:${url}`);
  assert.equal(fetchCount(), 1, 'second load served from cache, no network');
});

test('unversioned, api, and cross-origin requests stay network-fresh', () => {
  const { listeners } = loadWorker();
  for (const url of [
    'https://example.test/app.js',
    'https://example.test/api/state?v=1',
    'https://other.test/app.js?v=1',
    'https://example.test/bgm.mp3?v=1',
  ]) {
    assert.equal(dispatchFetch(listeners, url).responded, undefined, url);
  }
});

test('index assets all carry the cache version', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:href|src)="(\/[^"#]+\.(?:css|js|webmanifest)(?:\?[^"]*)?)"/g)].map(m => m[1]);
  assert.ok(refs.length >= 58, `expected css/js/manifest refs, got ${refs.length}`);
  for (const ref of refs) assert.match(ref, (ref.startsWith('/sb-') || ref.startsWith('/sb.') || ref.startsWith('/phone-orientation.js') || ref.startsWith('/arcade-bgm.js')) ? /\?v=20261217-sb40$/ : /\?v=20261216-if104$/, ref);
});
