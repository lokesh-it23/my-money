import { nav, initNav, cur, replaceRoute } from './nav.js';
import { applyCustomClasses } from './types.js';
import * as S from './store.js';
import * as google from './backend-google.js';
import * as demo from './backend-demo.js';
import { APP_NAME, APP_VERSION } from './config.js';
import { esc, toast, privacy, togglePrivacy } from './ui.js';
import { icon, LOGO } from './icons.js';
import { openTxForm } from './views/txform.js';
import { openAddPicker } from './views/assets.js';
import { openLoanForm } from './views/loans.js';
import * as P from './prefs.js';
import * as PX from './prices.js';
import { openMore, openNotifications, notifications, suggestions, pushNow } from './views/menu.js';
import * as overview from './views/overview.js';
import * as money from './views/money.js';
import * as accounts from './views/accounts.js';
import * as wealth from './views/wealth.js';
import * as more from './views/more.js';
import * as PF from './views/profiles.js';
import { menu } from './ui.js';

const ROUTES = { '': overview, money, accounts, wealth, more };
const NAV = [['', 'Overview', 'overview'], ['wealth', 'Wealth', 'wealth'], ['accounts', 'Accounts', 'bank'], ['money', 'Money', 'money'], ['more', 'More', 'more']];
const app = { signOut, rerender: () => { shellIcons(); render(); } };
document.addEventListener('click', e => { if (e.target.closest('[data-profiles]')) PF.openProfiles(app); });
const main = () => document.getElementById('main');

function route() {
  const [path, qs] = (cur().slice(2) || '').split('?');
  const [page, sub, id] = path.split('/');
  return { page: ROUTES[page] ? page : '', sub: sub || '', id: id ? decodeURIComponent(id) : '', query: new URLSearchParams(qs || '') };
}

function render(animate = false) {
  applyCustomClasses();
  const r = route();
  const el = main();
  if (!el) return;
  if (animate) { el.classList.remove('page-in'); void el.offsetWidth; el.classList.add('page-in'); clearTimeout(render.t); render.t = setTimeout(() => el.classList.remove('page-in'), 700); }
  el.onclick = el.onchange = el.oninput = el.onsubmit = null;   // drop the previous page's handlers
  el.dataset.page = r.page || 'overview';
  closeFab();
  document.querySelectorAll('.bottom-nav a').forEach(a => a.classList.toggle('on', a.dataset.p === r.page));
  const here = cur().split('?')[0];
  document.querySelectorAll('.side a[data-sp]').forEach(a => { const h = a.getAttribute('href').split('?')[0]; a.classList.toggle('on', h === '#/' ? r.page === '' || r.page === 'overview' : here === h || (h.split('/').length === 2 && here.startsWith(h + '/') && !document.querySelector(`.side a[href^="${here}"]`))); });
  const empty = ['Accounts', 'Assets', 'Liabilities', 'Transactions', 'Categories'].every(t => !S.all(t)?.length);
  if (empty && S.getBackend()?.name === 'google' && ['syncing', 'saving'].includes(S.status.state)) {
    el.innerHTML = `<div class="skel" style="height:11rem;margin-top:.75rem"></div><div class="skel" style="height:5rem"></div><div class="skel" style="height:8rem"></div><div class="skel" style="height:14rem"></div>`;
  } else {
    try { const out = ROUTES[r.page].render(el, { sub: r.sub, id: r.id, query: r.query, app }); out?.catch?.(pageError); }
    catch (e) { pageError(e); }                                     // a broken page must never stop syncing
  }
  renderStatus(); shellIcons();
  function pageError(e) { console.error(e); el.innerHTML = `<section class="card center" style="margin-top:1rem"><b>This page couldn't load</b><p class="muted small">${String(e?.message || e).replace(/</g, '&lt;')}</p><button class="btn" onclick="location.reload()">Reload</button></section>`; }
}

function renderStatus() {
  const dot = document.getElementById('sync');
  if (!dot) return;
  const st = S.status;
  const label = { synced: 'Saved', saving: 'Saving…', syncing: 'Syncing…', offline: 'Offline', error: 'Retry', idle: '',
    auth: st.pending ? `Sync ${st.pending}` : 'Sync' }[st.state] ?? st.state;
  dot.className = `sync ${st.state}`;
  document.body.classList.toggle('busy', st.state === 'syncing' || st.state === 'saving');
  dot.title = st.error || label;
  dot.textContent = label;
}

function shellIcons() {
  const eye = document.getElementById('eye'), bell = document.getElementById('bell');
  if (eye) eye.innerHTML = icon(privacy.hidden ? 'eyeoff' : 'eye');
  if (bell) { const n = notifications().length + suggestions().length; bell.innerHTML = icon('bell') + (n ? `<span class="badge">${n}</span>` : ''); }
  const tp = document.getElementById('top-prof'), sp = document.getElementById('side-prof');
  if (tp) tp.innerHTML = PF.pill('top'); if (sp) sp.innerHTML = PF.pill('side');
}

const FAB_ITEMS = [['Expense', 'up', 'neg'], ['Income', 'down', 'pos'], ['Transfer', 'swap', ''], ['Asset', 'coins', 'blue'], ['Liability', 'landmark', 'neg']];
function closeFab() { document.querySelector('.fab-dim')?.remove(); document.querySelector('.fab-list')?.remove(); document.getElementById('fab')?.classList.remove('open'); }
function toggleFab() {
  if (document.querySelector('.fab-list')) return closeFab();
  document.getElementById('fab').classList.add('open');
  const dim = document.createElement('div'); dim.className = 'fab-dim'; dim.onclick = closeFab;
  const list = document.createElement('div'); list.className = 'fab-list';
  list.innerHTML = FAB_ITEMS.map(([l, i, c], n) => `<button data-k="${l}" style="animation-delay:${(FAB_ITEMS.length - 1 - n) * 40}ms"><span class="${c}">${icon(i)}</span>${l}</button>`).join('');
  list.onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; closeFab();
    if (k === 'Asset') openAddPicker('asset'); else if (k === 'Liability') openAddPicker('liability'); else openTxForm(null, { type: k }); };
  document.body.append(dim, list);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFab(); });

function shell() {
  document.getElementById('app').innerHTML = `
    <aside class="side"><a class="logo" href="#/">${LOGO}${esc(APP_NAME)}</a>
      <button class="side-add" id="side-add">${icon('plus', 'icon-svg i16')}<span class="grow" style="text-align:left">Add</span>${icon('chev', 'icon-svg i14')}</button>
      <nav class="side-nav">${[['#/', 'overview', 'Overview'], ['#/wealth', 'wealth', 'Wealth'], ['#/accounts', 'bank', 'Accounts'], ['#/money', 'money', 'Money'], ['#/more/essentials', 'shield', 'Essentials'], ['#/more/goals', 'target', 'Goals']].map(([h, i, l]) => `<a href="${h}" data-sp>${icon(i)}<span>${l}</span></a>`).join('')}</nav>
      <p class="side-label">Tools</p>
      <nav class="side-nav tools">${[['#/more/import', 'up', 'Import'], ['#/more/calculators', 'calculator', 'Calculators'], ['#/money/recurring', 'repeat', 'Recurring'], ['#/more/help', 'help', 'Help'], ['#/more/settings', 'settings', 'Settings']].map(([h, i, l]) => `<a href="${h}" data-sp>${icon(i)}<span>${l}</span></a>`).join('')}</nav>
      <div class="side-foot"><p class="side-label" style="margin:0 0 .375rem">Profile</p><div id="side-prof"></div></div></aside>
    <header class="top"><a class="logo" href="#/">${LOGO}${esc(APP_NAME)}</a><span id="top-prof" class="top-prof"></span><div class="top-right"><button id="sync" class="sync"></button>
      <button id="eye" class="eye" aria-label="Show or hide amounts"></button><button id="bell" class="eye bell" aria-label="Notifications"></button></div></header>
    <div id="banner"></div>
    <main id="main"></main>
    <button class="fab-main" id="fab" aria-label="Add">${icon('plus')}</button>
    <nav class="bottom-nav">${NAV.map(([p, l, i]) => p === 'more' ? `<a href="#/more" data-p="more" data-more>${icon(i)}${l}</a>` : `<a href="#/${p}" data-p="${p}">${icon(i)}${l}</a>`).join('')}</nav>`;
  document.querySelector('[data-more]').onclick = e => { e.preventDefault(); openMore(app); };
  document.getElementById('bell').onclick = e => openNotifications(e.currentTarget, app);
  document.getElementById('fab').onclick = toggleFab;
  document.getElementById('side-add').onclick = e => menu(e.currentTarget, FAB_ITEMS.map(([l, i, c]) => ({ label: l, icon: `<span class="${c}">${icon(i)}</span>`,
    onClick: () => l === 'Asset' ? openAddPicker('asset') : l === 'Liability' ? openAddPicker('liability') : openTxForm(null, { type: l }) })));
  PF.load().then(shellIcons);
  shellIcons();
  document.getElementById('sync').onclick = () => {
    if (S.status.state === 'auth' || (S.getBackend()?.name === 'google' && !google.hasValidToken())) return google.signIn(false, { silent: true });
    S.refresh();
  };
  document.getElementById('eye').onclick = () => { togglePrivacy(); app.rerender(); };
}

function loginScreen(msg = '') {
  const ready = google.isConfigured();
  document.getElementById('app').innerHTML = `<div class="login">
    <div class="login-card">
      <div class="logo-mark">${LOGO}</div>
      <h1>${esc(APP_NAME)}</h1>
      <p class="muted">Track spending, net worth and goals. Your data is saved in a Google Sheet in <b>your own</b> Google Drive.</p>
      <button class="btn full google" id="g" ${ready ? '' : 'disabled'}><span class="g">G</span> Sign in with Google</button>
      ${ready ? '' : '<p class="hint">Google sign-in isn\'t set up yet (add the Client ID in js/config.js).</p>'}
      <button class="btn ghost full" id="d">Try the demo</button>
      ${msg ? `<p class="neg small">${esc(msg)}</p>` : ''}
      <p class="hint">The app can only see the one sheet it creates — nothing else in your Drive.</p>
    </div></div>`;
  document.getElementById('g').onclick = () => {
    const btn = document.getElementById('g'); btn.disabled = true; btn.textContent = 'Opening Google…';
    localStorage.setItem('mm_mode', 'google'); google.signIn(true);
  };
  document.getElementById('d').onclick = async () => { localStorage.setItem('mm_mode', 'demo'); await startDemo(); };
}

async function startDemo() {
  S.useBackend(demo); await demo.connect(); shell(); await S.refresh(); wealth.autoSnapshot(); render(); PX.refreshAll().catch(() => {});
}

// Google tokens last an hour. When one has run out, hop to Google and straight back (no screen, no tap) to get a
// new one — at most once every 10 minutes, so a refused attempt can never loop. Unsaved changes stay on the device.
function autoReconnect() {
  if (!google.currentUser() || !navigator.onLine || document.querySelector('.sheet-wrap')) return false;
  if (Date.now() - (Number(localStorage.getItem('mm_silent_at')) || 0) < 10 * 60e3) return false;
  localStorage.setItem('mm_silent_at', String(Date.now())); sessionStorage.setItem('mm_auto_silent', '1');
  google.signIn(false, { silent: true }); return true;
}
async function startGoogle(justSignedIn = false) {
  S.useBackend(google);
  shell(); render();                                    // cached data shows at once, like a native app
  if (!google.hasValidToken()) {                        // token expired: reconnect quietly, else offer Sync
    S.status.state = 'auth'; renderStatus();
    if (!google.currentUser()) return loginScreen();
    autoReconnect();
    return;
  }
  try {
    if (justSignedIn) { await google.loadUser(); if (!localStorage.getItem('mm_sheet_id')) toast('Setting up your sheet…'); }
    await google.connect();
    await S.refresh();
    wealth.autoSnapshot();
    PX.refreshAll().catch(() => {});
  } catch (e) {
    if (e.auth) { S.status.state = 'auth'; renderStatus(); return; }
    // First open on a slow or waking network often fails once — try again quietly before showing an error.
    for (const wait of [2500, 6000]) {
      await new Promise(r => setTimeout(r, wait));
      try { await google.connect(); await S.refresh(); wealth.autoSnapshot(); PX.refreshAll().catch(() => {}); return; }
      catch (e2) { if (e2.auth) { S.status.state = 'auth'; renderStatus(); return; } e = e2; }
    }
    toast(e.message, 'err');
  }
}
window.addEventListener('online', () => { if (S.getBackend()?.name === 'google' && google.hasValidToken()) S.refresh().catch(() => {}); });

function signOut() {
  const b = S.getBackend();
  S.clearLocal(); b.signOut();
  localStorage.removeItem('mm_mode');
  nav('#/');
  loginScreen();
}

// Data changed while a sheet is open → redraw once it closes. Redrawing when nothing changed made the page flicker as sheets closed.
let stale = false, pushT = 0;
S.onChange(() => { clearTimeout(pushT); pushT = setTimeout(pushNow, 1500); });   // phone notifications follow the data
// Data changed (a sync, a price or rate refresh…): redraw the page — but never while you're typing in it, so a
// background update can't wipe what you entered; the redraw waits until you leave the field.
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('#main'); };
document.addEventListener('focusout', () => setTimeout(() => { if (stale && !typing() && !document.querySelector('.sheet-wrap') && document.getElementById('main')) { stale = false; const y = scrollY; render(); if (scrollY !== y) scrollTo(0, y); } }, 0));
S.onChange(() => { if (document.getElementById('main') && !document.querySelector('.sheet-wrap') && !typing()) { stale = false; const y = scrollY; render(); if (scrollY !== y) scrollTo(0, y); } else { stale = true; renderStatus(); } });
window.addEventListener('mm:route', () => {
  document.querySelectorAll('.sheet-wrap, .notif-panel, .pop-menu, .asof-pop, .calc-pop, .brand-pop').forEach(w => w.remove()); document.body.classList.remove('no-scroll');
  render(); scrollTo(0, 0);
});
window.addEventListener('mm:sheetclosed', () => { if (!document.querySelector('.sheet-wrap') && stale) { stale = false; const y = scrollY; render(); scrollTo(0, y); } });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S.getBackend()) return;
  if (S.getBackend().name === 'google' && !google.hasValidToken()) { S.status.state = 'auth'; renderStatus(); autoReconnect(); return; }
  S.refresh();
});

P.applyTheme(); P.applyTextSize();
const back = google.handleRedirect();                  // returning from Google sign-in?
initNav();
const mode = localStorage.getItem('mm_mode');
if (back?.ok) { sessionStorage.removeItem('mm_auto_silent'); localStorage.setItem('mm_mode', 'google'); startGoogle(true); }
else if (back?.error && !google.currentUser()) { localStorage.removeItem('mm_mode'); loginScreen(back.needsPrompt ? '' : 'Google sign-in failed: ' + back.error); }
else if (mode === 'demo') startDemo();
else if (mode === 'google' && google.currentUser()) {
  const auto = sessionStorage.getItem('mm_auto_silent'); sessionStorage.removeItem('mm_auto_silent');
  startGoogle(); if (back?.needsPrompt && !auto) setTimeout(() => google.signIn(true), 300);   // an automatic quiet try that Google refused just shows Sync
}
else loginScreen();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// Updates: the browser may keep app files for up to 10 minutes (and longer where service workers can't run).
// Ask the server which release is live; if it's newer than this page, fetch every file fresh and reload once.
async function checkUpdate() {
  try {
    const txt = await fetch('sw.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '');
    const live = (txt.match(/finora-v\d+/) || [])[0]; if (!live || live === APP_VERSION) return;
    if (sessionStorage.getItem('mm_upd') === live) return;                 // already tried this release in this tab
    sessionStorage.setItem('mm_upd', live);
    const files = JSON.parse((txt.match(/const FILES = (\[[^\]]*\])/) || [])[1] || '[]');
    await Promise.all(files.map(f => fetch(f, { cache: 'reload' }).catch(() => {})));
    if (document.querySelector('.sheet-wrap')) { toast('A new version is ready — it loads next time you open the app'); return; }
    location.reload();
  } catch {}
}
checkUpdate();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkUpdate(); PX.refreshFx().then(ch => ch && window.dispatchEvent(new Event('mm:fx'))).catch(() => {}); } });
setInterval(() => { if (document.visibilityState === 'visible') PX.refreshFx().then(ch => ch && window.dispatchEvent(new Event('mm:fx'))).catch(() => {}); }, 10 * 60e3);
