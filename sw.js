// Bump CACHE_VERSION on every deploy. This forces old caches to be deleted and
// makes sure users actually receive new app code instead of a frozen first-install copy.
importScripts('./js/version.js');
const CACHE_VERSION = 'v' + APP_VERSION;
const CACHE_NAME = `moneycount-cache-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/components.css',
  './css/fonts.css',
  './fonts/inter-400.woff',
  './fonts/inter-700.woff',
  './fonts/gelasio.woff',
  './fonts/poppins-400.woff',
  './fonts/poppins-700.woff',
  './css/neon.css',
  './css/layout.css',
  './css/screens.css',
  './css/features.css',
  './js/version.js',
  './js/main.js',
  './js/cloud.js',
  './js/charts.js',
  './js/icons.js',
  './js/layout.js',
  './js/screens.js',
  './js/features.js',
  './js/summary.js',
  './js/autolock.js',
  './js/people.js',
  './js/today.js',
  './js/notices.js',
  './js/history.js',
  './js/share.js',
  './js/firebase-config.js',
  './js/firebase-backup.js',
  './logo.png',
  './favicon-32.png',
  './favicon-16.png',
  './apple-touch-icon.png',
  './android-chrome-icon.png',
  './android-chrome-512.png',
  './maskable-192.png',
  './maskable-512.png'
];

self.addEventListener('install', event => {
  // Activate the new service worker as soon as it's finished installing,
  // instead of waiting for every open tab to be closed first.
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// App-shell files (HTML/JS/CSS/manifest) use network-first, so code updates show up the
// moment the user is online, with the cached copy as an offline fallback. Everything else
// (icons, images) uses cache-first since those rarely change and can load instantly.
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const isAppShell = /\.(html|js|css|json)$/.test(url.pathname) || url.pathname.endsWith('/');

  if (isAppShell) {
    event.respondWith(
      fetch(event.request)
        .then(networkResponse => {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
  } else {
    event.respondWith(
      caches.match(event.request).then(cached => cached || fetch(event.request))
    );
  }
});
