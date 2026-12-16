'use strict';
// Keep the application network-first. Never store rosters, QR sessions, or scores.
// Versioned static assets (?v=...) are immutable per release, so serve those
// cache-first to skip re-downloading every CSS/JS file on each visit. A new
// release bumps the ?v= value, which naturally misses the old cache entry.
const OFFLINE_PAGE = '/offline.html';
const CACHE = 'dojang-playroom-offline-v3';
const ASSET_CACHE = 'dojang-playroom-assets-v1';
const ASSET_EXTENSIONS = /\.(?:css|js|svg|png|jpg|jpeg|webp|webmanifest)$/i;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE_PAGE, { cache: 'reload' }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith('dojang-playroom-offline-') && key !== CACHE) || (key.startsWith('dojang-playroom-assets-') && key !== ASSET_CACHE)).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_PAGE, { cacheName: CACHE })) || Response.error()));
    return;
  }
  // Only versioned assets are cache-first; unversioned files stay network-fresh.
  if (!url.searchParams.has('v') || !ASSET_EXTENSIONS.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(ASSET_CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type !== 'opaque') {
      event.waitUntil(cache.put(request, response.clone()));
    }
    return response;
  })());
});
