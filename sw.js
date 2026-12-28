const CACHE_NAME = 'espresso-bar-v10';
const ASSETS = [
  './',
  './index.html',
  './styles.css?v=10',
  './icons.js?v=10',
  './tips.js?v=10',
  './data.js?v=10',
  './ai.js?v=10',
  './js/store.js?v=10',
  './js/haptics.js?v=10',
  './js/sync.js?v=10',
  './js/views.js?v=10',
  './js/modals.js?v=10',
  './js/main.js?v=10',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first with cache fallback so updates roll out cleanly while staying offline-capable
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => {
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return undefined;
      }))
  );
});
