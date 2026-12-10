// Offline support: cache the app files so it opens without internet. Data sync is handled by the app.
const CACHE = 'mymoney-v1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/config.js', 'js/schema.js', 'js/store.js', 'js/calc.js', 'js/ui.js', 'js/backend-google.js', 'js/backend-demo.js',
  'js/views/overview.js', 'js/views/money.js', 'js/views/accounts.js', 'js/views/wealth.js', 'js/views/more.js', 'js/views/txform.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // never cache Google API calls
  // Network first (so updates arrive), cache as fallback when offline
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
