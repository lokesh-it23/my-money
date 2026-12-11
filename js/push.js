// Phone notifications (the normal kind, in your notification bar) — no server needed.
// • While the app is open, new reminders are shown at once.
// • On Android with the app installed, Chrome wakes the app about twice a day ("periodic background sync")
//   and shows reminders that fall due: recurring payments, deposit maturities, snapshot day.
const DATA = 'finora-data', KEY = 'reminders.json';
export const supported = () => 'Notification' in window && 'serviceWorker' in navigator;
export const enabled = () => supported() && Notification.permission === 'granted' && localStorage.getItem('mm_push') === '1';
export const background = async () => { try { const reg = await navigator.serviceWorker.ready; return 'periodicSync' in reg && (await reg.periodicSync.getTags()).includes('finora-reminders'); } catch { return false; } };

export async function enable() {
  if (!supported()) return 'unsupported';
  const p = await Notification.requestPermission(); if (p !== 'granted') return p;
  localStorage.setItem('mm_push', '1');
  try { const reg = await navigator.serviceWorker.ready;
    if ('periodicSync' in reg) { const st = await navigator.permissions.query({ name: 'periodic-background-sync' }); if (st.state === 'granted') await reg.periodicSync.register('finora-reminders', { minInterval: 12 * 3600e3 }); }
  } catch {}
  return 'granted';
}
export async function disable() { localStorage.setItem('mm_push', '0'); try { const reg = await navigator.serviceWorker.ready; await reg.periodicSync?.unregister('finora-reminders'); } catch {} }
export async function test() { const reg = await navigator.serviceWorker.ready; return reg.showNotification('Finora notifications are on', { body: 'Reminders will appear here, like any other app.', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'finora-test' }); }

/** now: reminders due today [{k,t,d,h}]; upcoming: dated ones for the background check [{k,t,d,h,date}]. */
export async function deliver(now, upcoming) {
  if (!enabled()) return;
  try {
    const reg = await navigator.serviceWorker.ready, c = await caches.open(DATA);
    const old = await (await c.match(KEY))?.json().catch(() => null) || {};
    const shown = new Set([...(old.shown || []), ...JSON.parse(localStorage.getItem('mm_pushed') || '[]')]);
    for (const n of now) if (!shown.has(n.k)) { await reg.showNotification(n.t, { body: n.d, tag: n.k, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { h: n.h } }); shown.add(n.k); }
    const keep = [...shown].slice(-300); localStorage.setItem('mm_pushed', JSON.stringify(keep));
    await c.put(KEY, new Response(JSON.stringify({ upcoming, shown: keep })));
  } catch {}
}
