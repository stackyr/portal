const CACHE_NAME = 'stackyr-os-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// Network-only passthrough ensures live API/auth cookies are never stale,
// while satisfying standalone PWA installability checks on Chrome/Edge/Android.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
});
