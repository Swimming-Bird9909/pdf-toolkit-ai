/* ==========================================================================
   PDF Toolkit AI — service worker (PWA, offline support)
   Strategy: network-first for page navigations (always fresh),
             cache-first for static assets (css/js/icons).
   Bump CACHE name when you change cached asset URLs/versions.
   ========================================================================== */
const CACHE = 'pdftoolkit-v13';
const CORE = [
  '/',
  '/index.html',
  '/css/style.css?v=13',
  '/js/main.js?v=13',
  '/assets/mark-paper.svg',
  '/assets/paper-desk.svg',
  '/js/desk.js?v=13',
  '/js/tools/merge.js?v=13',
  '/js/tools/split.js?v=13',
  '/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('pdftoolkit-') && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Navigations: try network, fall back to cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Assets: bypass cache for ?v=* URLs (always fresh from network); for
  // unversioned assets use cache-first with network fallback.
  event.respondWith((function () {
    const url = new URL(req.url);
    const isVersioned = /[?&]v=/.test(url.search);
    if (isVersioned && !CORE.includes(url.pathname + url.search)) return fetch(req);
    return caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    });
  })());
});
