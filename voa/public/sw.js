// Voa service worker — makes the app shell available offline and installable.
//
// Rules:
//  - NEVER touches /api/* (searches, quota, alerts…): those requests go straight to
//    the network, so no provider answer is ever served stale or replayed.
//  - Same-origin static GETs (HTML, CSS, JS modules, fonts, icons, data/airports.json)
//    are network-first and fall back to the cache when offline. Network-first keeps
//    the ES modules of one page load consistent with each other after a deploy.
//  - Navigations fall back to the cached "/" (the app shell) when offline.
//  - Cross-origin requests (Leaflet CDN, map tiles, logos) are not intercepted.
// Bump VERSION when the precache list changes.
const VERSION = 'v1';
const CACHE = 'voa-shell-' + VERSION;
const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'favicon.svg',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'css/app.css',
  'css/theme.css',
  'js/app.js',
  'js/state.js',
  'js/util.js',
  'js/i18n.js',
  'js/api.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(PRECACHE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('voa-shell-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Exported shape for tests: should this request be handled by the SW? */
function cacheable(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return false;
  if (url.pathname.endsWith('/sw.js')) return false;
  return true;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (!cacheable(request)) return; // network as usual (never cached)
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      if (res.ok && res.type === 'basic') cache.put(request, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
      if (hit) return hit;
      if (request.mode === 'navigate') {
        const shell = (await cache.match('./')) || (await cache.match('index.html'));
        if (shell) return shell;
      }
      throw err;
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});
