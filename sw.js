const VERSION = 'v6-2026-12-31';
const CACHE = 'masareef-' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      // cache:'reload' so a new version never installs stale bytes from the CDN
      .then(cache => cache.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isDoc = req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');

  event.respondWith((async () => {
    // the page itself: network first, so a new version shows up on the next open; cache is the offline fallback
    if (isDoc) {
      try {
        // skip the browser's HTTP cache so a bumped version is visible on this very open
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.status === 200) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}));
        }
        return res;
      } catch (err) {
        const shell = (await caches.match('./index.html', { ignoreSearch: true })) ||
                      (await caches.match('./', { ignoreSearch: true }));
        if (shell) return shell;
        return new Response('', { status: 504, statusText: 'offline' });
      }
    }

    // everything else: cache first, then network
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.status === 200) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}));
      }
      return res;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
