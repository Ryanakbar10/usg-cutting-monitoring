// Lightweight pass-through Service Worker for PWA installability (always fresh network data)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Always let browser fetch fresh data from network (no stale production data)
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request));
});
