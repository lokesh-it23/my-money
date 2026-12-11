// Offline support: cache the app files so it opens without internet. Data sync is handled by the app.
const CACHE = 'finora-v29';
const FILES = ["./", "index.html", "manifest.webmanifest", "css/app.css", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "js/app.js", "js/backend-demo.js", "js/backend-google.js", "js/calc.js", "js/caticons.js", "js/cats.js", "js/config.js", "js/iconlib.js", "js/icons.js", "js/nav.js", "js/prefs.js", "js/prices.js", "js/push.js", "js/schema.js", "js/store.js", "js/types.js", "js/ui.js", "js/views/accounts.js", "js/views/assets.js", "js/views/calculators.js", "js/views/catmanager.js", "js/views/essentials.js", "js/views/goals.js", "js/views/importer.js", "js/views/loans.js", "js/views/menu.js", "js/views/money.js", "js/views/more.js", "js/views/overview.js", "js/views/profiles.js", "js/views/txform.js", "js/views/wealth.js", "js/views/planner.js", "js/views/dash.js", "js/portfolios.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'finora-data').map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // never cache Google API calls
  // Any page address inside the app (…/wealth, …/accounts/1) is the app itself.
  if (e.request.mode === 'navigate') {
    const idx = new URL('index.html', self.registration.scope).href;
    e.respondWith(fetch(idx, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(idx, copy)); return r; })
      .catch(() => caches.match(idx).then(r => r || caches.match(new URL('./', self.registration.scope).href))));
    return;
  }
  // Network first (so updates arrive), cache as fallback when offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// Phone notifications while the app is closed (Android, installed app): Chrome wakes us about twice a day.
self.addEventListener('periodicsync', e => { if (e.tag === 'finora-reminders') e.waitUntil(checkReminders()); });
async function checkReminders() {
  const c = await caches.open('finora-data'), r = await c.match('reminders.json'); if (!r) return;
  const { upcoming = [], shown = [] } = await r.json(), s = new Set(shown), today = new Date().toISOString().slice(0, 10);
  for (const n of upcoming) if (n.date <= today && !s.has(n.k)) { await self.registration.showNotification(n.t, { body: n.d, tag: n.k, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { h: n.h } }); s.add(n.k); }
  await c.put('reminders.json', new Response(JSON.stringify({ upcoming, shown: [...s].slice(-300) })));
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = self.registration.scope + (e.notification.data?.h || '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { const w = ws.find(x => x.url.startsWith(self.registration.scope));
    if (w) { w.navigate?.(url).catch?.(() => {}); return w.focus(); } return self.clients.openWindow(url); }));
});
