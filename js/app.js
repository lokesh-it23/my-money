import * as S from './store.js';
import * as google from './backend-google.js';
import * as demo from './backend-demo.js';
import { APP_NAME } from './config.js';
import { esc, toast, privacy, togglePrivacy } from './ui.js';
import { icon, LOGO } from './icons.js';
import { openTxForm } from './views/txform.js';
import { openAssetForm } from './views/assets.js';
import { openLoanForm } from './views/loans.js';
import * as P from './prefs.js';
import { openMore, openNotifications, notifications } from './views/menu.js';
import * as overview from './views/overview.js';
import * as money from './views/money.js';
import * as accounts from './views/accounts.js';
import * as wealth from './views/wealth.js';
import * as more from './views/more.js';

const ROUTES = { '': overview, money, accounts, wealth, more };
const NAV = [['', 'Overview', 'overview'], ['wealth', 'Wealth', 'wealth'], ['accounts', 'Accounts', 'bank'], ['money', 'Money', 'money'], ['more', 'More', 'more']];
const app = { signOut, rerender: () => { shellIcons(); render(); } };
const main = () => document.getElementById('main');

function route() {
  const [path, qs] = (location.hash.slice(2) || '').split('?');
  const [page, sub] = path.split('/');
  return { page: ROUTES[page] ? page : '', sub: sub || '', query: new URLSearchParams(qs || '') };
}

function render() {
  const r = route();
  const el = main();
  if (!el) return;
  el.onclick = el.onchange = el.oninput = el.onsubmit = null;   // drop the previous page's handlers
  el.dataset.page = r.page || 'overview';
  closeFab();
  document.querySelectorAll('.bottom-nav a').forEach(a => a.classList.toggle('on', a.dataset.p === r.page));
  ROUTES[r.page].render(el, { sub: r.sub, query: r.query, app });
  renderStatus(); shellIcons();
}

function renderStatus() {
  const dot = document.getElementById('sync');
  if (!dot) return;
  const st = S.status;
  const label = { synced: 'Saved', saving: 'Saving…', syncing: 'Syncing…', offline: 'Offline – will save later', error: 'Not saved – tap to retry', idle: '' }[st.state] || st.state;
  dot.className = `sync ${st.state}`;
  dot.title = st.error || label;
  dot.textContent = label;
}

function shellIcons() {
  const eye = document.getElementById('eye'), bell = document.getElementById('bell');
  if (eye) eye.innerHTML = icon(privacy.hidden ? 'eyeoff' : 'eye');
  if (bell) { const n = notifications().length; bell.innerHTML = icon('bell') + (n ? `<span class="badge">${n}</span>` : ''); }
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
    if (k === 'Asset') openAssetForm(); else if (k === 'Liability') openLoanForm(); else openTxForm(null, { type: k }); };
  document.body.append(dim, list);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFab(); });

function shell() {
  document.getElementById('app').innerHTML = `
    <header class="top"><a class="logo" href="#/">${LOGO}${esc(APP_NAME)}</a><div class="top-right"><button id="sync" class="sync"></button>
      <button id="eye" class="eye" aria-label="Show or hide amounts"></button><button id="bell" class="eye bell" aria-label="Notifications"></button></div></header>
    <div id="banner"></div>
    <main id="main"></main>
    <button class="fab-main" id="fab" aria-label="Add">${icon('plus')}</button>
    <nav class="bottom-nav">${NAV.map(([p, l, i]) => p === 'more' ? `<a href="#/more" data-p="more" data-more>${icon(i)}${l}</a>` : `<a href="#/${p}" data-p="${p}">${icon(i)}${l}</a>`).join('')}</nav>`;
  document.querySelector('[data-more]').onclick = e => { e.preventDefault(); openMore(app); };
  document.getElementById('bell').onclick = () => openNotifications();
  document.getElementById('fab').onclick = toggleFab;
  shellIcons();
  document.getElementById('sync').onclick = () => S.refresh();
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
  document.getElementById('g').onclick = async () => {
    const btn = document.getElementById('g'); btn.disabled = true; btn.textContent = 'Connecting…';
    try { await google.signIn(true); localStorage.setItem('mm_mode', 'google'); await startGoogle(true); }
    catch (e) { loginScreen(e.message); }
  };
  document.getElementById('d').onclick = async () => { localStorage.setItem('mm_mode', 'demo'); await startDemo(); };
}

async function startDemo() {
  S.useBackend(demo); await demo.connect(); shell(); await S.refresh(); render();
}

async function startGoogle(fresh = false) {
  S.useBackend(google);
  shell(); render();                                    // show cached data immediately
  if (!fresh && !google.hasValidToken()) {
    document.getElementById('banner').innerHTML = `<button class="banner" id="reconnect">Tap to reconnect to Google and sync</button>`;
    document.getElementById('reconnect').onclick = async () => {
      try { await google.signIn(false); document.getElementById('banner').innerHTML = ''; await google.connect(); await S.refresh(); }
      catch (e) { toast(e.message, 'err'); }
    };
    return;
  }
  try {
    if (fresh) toast('Setting up your sheet…');
    await google.connect();
    await S.refresh();
  } catch (e) { toast(e.message, 'err'); }
}

function signOut() {
  const b = S.getBackend();
  S.clearLocal(); b.signOut();
  localStorage.removeItem('mm_mode');
  location.hash = '#/';
  loginScreen();
}

S.onChange(() => { if (document.getElementById('main') && !document.querySelector('.sheet-wrap')) render(); else renderStatus(); });
window.addEventListener('hashchange', () => { document.querySelectorAll('.sheet-wrap').forEach(w => w.remove()); document.body.classList.remove('no-scroll'); render(); });
window.addEventListener('mm:sheetclosed', () => { if (!document.querySelector('.sheet-wrap')) render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.getBackend()) S.refresh(); });

P.applyTheme(); P.applyTextSize();
const mode = localStorage.getItem('mm_mode');
if (mode === 'demo') startDemo();
else if (mode === 'google' && google.currentUser()) startGoogle();
else loginScreen();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
