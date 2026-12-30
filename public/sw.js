// public/sw.js
importScripts('https://storage.googleapis.com/workbox-cdn/releases/7.3.0/workbox-sw.js');

const CACHE_NAME = 'dsd-yala-pwa-20261230-083711';
const OFFLINE_URL = '/offline';

// Configure Workbox
workbox.setConfig({ debug: false });

// Always fetch /version.json, /api/auth/*, /api/testing/*, /api/queues/stats, and /api/notifications* directly from network
workbox.routing.registerRoute(
  ({ url }) =>
    url.pathname === '/version.json' ||
    url.pathname === '/api/queues/stats' ||
    url.pathname.startsWith('/api/notifications') ||
    url.pathname.startsWith('/api/auth/') ||
    url.pathname.startsWith('/api/testing/'),
  new workbox.strategies.NetworkOnly()
);

// Cache page navigations (HTML) with Network First strategy
workbox.routing.registerRoute(
  ({ request }) => request.mode === 'navigate',
  new workbox.strategies.NetworkFirst({
    cacheName: 'pages-cache',
    plugins: [
      new workbox.expiration.ExpirationPlugin({ maxEntries: 50 }),
    ],
  })
);

// Cache static assets (styles, scripts, fonts, images) with Stale-While-Revalidate / Cache First
workbox.routing.registerRoute(
  ({ request, url }) =>
    url.pathname !== '/version.json' &&
    (request.destination === 'style' ||
      request.destination === 'script' ||
      request.destination === 'image' ||
      request.destination === 'font'),
  new workbox.strategies.CacheFirst({
    cacheName: 'assets-cache',
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
    ],
  })
);

// Cache non-auth/non-testing/non-live-queue/non-notifications local API calls with Network First strategy (max 5 mins TTL)
workbox.routing.registerRoute(
  ({ url }) =>
    url.pathname.startsWith('/api/') &&
    url.pathname !== '/api/queues/stats' &&
    !url.pathname.startsWith('/api/notifications') &&
    !url.pathname.startsWith('/api/auth/') &&
    !url.pathname.startsWith('/api/testing/'),
  new workbox.strategies.NetworkFirst({
    cacheName: 'api-cache',
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 30,
        maxAgeSeconds: 5 * 60, // 5 minutes max age for API responses
      }),
    ],
  })
);

// Listen for message from client (PwaRegistrar) to activate waiting worker safely
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Pre-cache essential shell and offline fallback (no forced skipWaiting so Form Guard works)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll([
        OFFLINE_URL,
        '/manifest.json',
        '/favicon.ico',
        '/icon-192.png',
        '/icon-192-maskable.png',
        '/icon-512.png',
        '/icon-512-maskable.png',
        '/apple-touch-icon.png',
        '/logo-seal.png',
        '/logo-dsd.png',
      ]);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key.startsWith('dsd-yala-pwa-') && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          if (key === 'pages-cache' || key === 'api-cache') {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      );
    })
  );
  self.clients.claim();
});

// Offline Fallback Handler
workbox.routing.setCatchHandler(({ event }) => {
  if (event.request.destination === 'document') {
    return caches.match(OFFLINE_URL);
  }
  return Response.error();
});
