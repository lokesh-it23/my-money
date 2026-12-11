// Offline support: cache the app files so it opens without internet. Data sync is handled by the app.
const CACHE = 'finora-v14';
const FILES = ["./", "index.html", "manifest.webmanifest", "css/app.css", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "js/app.js", "js/backend-demo.js", "js/backend-google.js", "js/calc.js", "js/caticons.js", "js/cats.js", "js/config.js", "js/iconlib.js", "js/icons.js", "js/nav.js", "js/prefs.js", "js/prices.js", "js/schema.js", "js/store.js", "js/types.js", "js/ui.js", "js/views/accounts.js", "js/views/assets.js", "js/views/calculators.js", "js/views/catmanager.js", "js/views/essentials.js", "js/views/goals.js", "js/views/importer.js", "js/views/loans.js", "js/views/menu.js", "js/views/money.js", "js/views/more.js", "js/views/overview.js", "js/views/txform.js", "js/views/wealth.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // never cache Google API calls
  // Network first (so updates arrive), cache as fallback when offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
