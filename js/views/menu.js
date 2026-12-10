// FinBoom-style "More" bottom sheet, notifications, settings, what's new and help.
import * as S from '../store.js';
import * as C from '../calc.js';
import { icon } from '../icons.js';
import * as P from '../prefs.js';
import { esc, sheet, toast, confirmBox, inr, niceDate, privacy, togglePrivacy } from '../ui.js';
import { TABS } from '../schema.js';

const ITEMS = [['shield', 'Essentials', '#/more/essentials'], ['target', 'Goals', '#/more/goals'], ['trend', 'Wealth insights', '#/wealth?tab=insights'],
  ['pie', 'Money insights', '#/money/insights'], ['sliders', 'Money settings', '#/money/settings'], ['calculator', 'Calculators', '#/more/calculators'],
  ['repeat', 'Recurring', '#/money/recurring'], ['sparkles', "What's New", '#/more/whats-new'], ['help', 'Help', '#/more/help'], ['settings', 'Settings', '#/more/settings']];

function menuHtml() {
  const u = S.getBackend()?.currentUser() || {};
  return `<div class="more-grid">${ITEMS.map(([i, l, h]) => `<a href="${h}" data-close>${icon(i)}<span>${esc(l)}</span></a>`).join('')}</div>
    <div class="more-row">
      ${P.isInstalled() ? '' : `<button class="accent" data-m="install">${icon('phone')} Install App</button>`}
      <button data-m="hide">${icon(privacy.hidden ? 'eye' : 'eyeoff')} ${privacy.hidden ? 'Show totals' : 'Hide totals'}</button>
      <button data-m="theme">${icon(P.theme() === 'dark' ? 'sun' : 'moon')} ${P.theme() === 'dark' ? 'Light mode' : 'Dark mode'}</button>
      <button data-m="sync">${icon('repeat')} Sync now</button>
    </div>
    <div class="more-user"><span class="avatar">${esc((u.name || u.email || '?')[0].toUpperCase())}</span>
      <div class="grow"><b class="small">${esc((u.name || '').toUpperCase())}</b><br><span class="muted small">${esc(u.email || '')}</span></div>
      <button class="icon-btn" data-m="out" aria-label="Sign out" title="Sign out">${icon('logout')}</button></div>`;
}

export function installHelp() {
  sheet('Install My Money', `<div class="help"><h3>Android (Chrome)</h3><p>Tap the ⋮ menu → <b>Install app</b> or <b>Add to Home screen</b>.</p>
    <h3>iPhone / iPad (Safari)</h3><p>Tap the Share button → <b>Add to Home Screen</b>.</p>
    <h3>Computer (Chrome / Edge)</h3><p>Click the install icon at the right end of the address bar.</p>
    <p class="hint">It then opens full-screen with its own icon and works offline.</p></div>`);
}

export function openMore(app) {
  sheet('Menu', menuHtml(), { onMount(el, close) {
    el.querySelector('.sheet-head h2').textContent = '';
    el.addEventListener('click', async e => {
      const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
      if (m === 'hide') { togglePrivacy(); close(); app.rerender(); }
      if (m === 'theme') { P.toggleTheme(); close(); app.rerender(); }
      if (m === 'sync') { close(); await S.refresh(); toast(S.status.state === 'synced' ? 'Up to date' : S.status.error || S.status.state); }
      if (m === 'install') { close(); if (!(await P.installApp())) installHelp(); }
      if (m === 'out') { close(); if (await confirmBox(S.getBackend().name === 'demo' ? 'Demo data in this browser will be cleared.' : 'You will be signed out on this device. Your sheet stays in Google Drive.', S.getBackend().name === 'demo' ? 'Leave demo' : 'Sign out')) app.signOut(); }
    });
  } });
}

export function renderMorePage(root, app) {
  root.innerHTML = `<h1>More</h1><section class="card">${menuHtml()}</section>`;
  root.onclick = async e => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
    if (m === 'hide') togglePrivacy();
    if (m === 'theme') P.toggleTheme();
    if (m === 'sync') await S.refresh();
    if (m === 'install' && !(await P.installApp())) installHelp();
    if (m === 'out' && await confirmBox('Sign out on this device?', 'Sign out')) return app.signOut();
    app.rerender();
  };
}

// ── Notifications (in-app reminders) ────────────────────────────────
export function notifications() {
  const out = [];
  if (P.reminder('recurring')) { const due = C.pendingRecurring(); if (due.length) out.push({ i: 'repeat', t: `${due.length} recurring entr${due.length > 1 ? 'ies' : 'y'} due`, d: due.slice(0, 3).map(x => x.r.description).join(', '), h: '#/money/recurring' }); }
  if (P.reminder('budget')) {
    const m = C.ym(), spent = Object.fromEntries(C.spendByCategory(C.txInRange(...C.monthRange(m))));
    for (const b of S.all('Budgets').filter(b => b.month === m && Number(b.amount) > 0)) {
      const sp = spent[b.category] || 0;
      if (sp >= b.amount * 0.9) out.push({ i: 'pie', t: sp > b.amount ? `${b.category} is over budget` : `${b.category} is at ${Math.round(sp / b.amount * 100)}% of budget`, d: `${inr(sp)} of ${inr(b.amount)}`, h: '#/money/budget', bad: sp > b.amount });
    }
  }
  if (P.reminder('maturity')) {
    const soon = C.addMonths(C.ym(), 1) + '-31';
    for (const a of C.activeAssets()) {
      if (a.maturity_date && a.maturity_date <= soon) out.push({ i: 'calculator', t: `${a.name} ${a.maturity_date < C.today() ? 'has matured' : 'matures ' + niceDate(a.maturity_date)}`, d: 'Renew it or record the payout', h: '#/wealth' });
      if (a.asset_type === 'Loan Given' && a.expected_back && a.expected_back < C.today() && C.assetValue(a) > 0) out.push({ i: 'bank', t: `${a.counterparty || a.name} still owes ${inr(C.assetValue(a))}`, d: `Expected back ${niceDate(a.expected_back)}`, h: '#/wealth' });
    }
  }
  if (P.reminder('snapshot')) { const last = C.snapshots().at(-1); if (!last || (new Date(C.today()) - new Date(last.date)) / 864e5 > 30) out.push({ i: 'trend', t: 'Time for a net worth snapshot', d: last ? `Last one was ${niceDate(last.date)}` : 'Take your first one', h: '#/wealth?tab=snapshots' }); }
  if (P.reminder('goals')) { const off = S.all('Goals').filter(g => C.goalStatus(g).status === 'Off track'); if (off.length) out.push({ i: 'target', t: `${off.length} goal${off.length > 1 ? 's are' : ' is'} off track`, d: off.map(g => g.name).join(', '), h: '#/more/goals' }); }
  return out;
}
export function openNotifications() {
  const list = notifications();
  sheet('Notifications', list.length ? `<ul class="list">${list.map(n => `<li onclick="location.hash='${n.h}'"><span class="qi ${n.bad ? 'neg' : ''}">${icon(n.i)}</span><div class="grow"><b>${esc(n.t)}</b><span class="muted small">${esc(n.d)}</span></div></li>`).join('')}</ul>`
    : '<p class="muted center">You\'re all caught up.</p>', { onMount(el) { el.querySelector('.sheet-body').insertAdjacentHTML('beforeend', '<p class="hint center"><a href="#/more/settings?tab=preferences">Choose reminders →</a></p>'); } });
}

// ── Settings ────────────────────────────────────────────────────────
function toCsv(rows, cols) {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...rows.map(r => cols.map(c => q(r[c])).join(','))].join('\n');
}
function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

export function renderSettings(root, { query, app }) {
  const tab = query.get('tab') || 'account';
  const b = S.getBackend(), u = b.currentUser() || {}, url = b.sheetUrl();
  const tabs = [['account', 'Account'], ['preferences', 'Preferences'], ['data', 'Data']];
  let body = '';
  if (tab === 'account') body = `
    <section class="card"><div class="row gap"><span class="avatar">${esc((u.name || u.email || '?')[0].toUpperCase())}</span><div><b>${esc(u.name || '')}</b><br><span class="muted small">${esc(u.email || '')}</span></div></div>
      <p class="hint">${b.name === 'demo' ? 'Demo mode — data stays only in this browser.' : 'Signed in with Google. Your data lives in a Google Sheet in your own Drive.'}</p>
      ${url ? `<a class="btn ghost full" href="${url}" target="_blank" rel="noopener">${icon('sheet')} Open my Google Sheet ↗</a>` : ''}</section>
    <section class="card"><h2>Sync</h2><p class="small">Status: <b>${esc(S.status.state)}</b>${S.status.pending ? ` · ${S.status.pending} change(s) waiting` : ''}${S.status.lastSync ? ` · last synced ${S.status.lastSync.toLocaleTimeString()}` : ''}</p>
      ${S.status.error ? `<p class="neg small">${esc(S.status.error)}</p>` : ''}<button class="btn ghost full" data-a="sync">Sync now</button></section>
    <section class="card"><h2>Install app</h2><p class="hint">Add My Money to your home screen for instant access. Opens like a native app with no browser tabs.</p>
      <button class="btn ghost full" data-a="install">${icon('phone')} ${P.isInstalled() ? 'Already installed' : 'Install app'}</button></section>
    <section class="card"><button class="btn danger ghost full" data-a="out">${b.name === 'demo' ? 'Leave demo' : 'Sign out'}</button></section>`;
  if (tab === 'preferences') body = `
    <section class="card"><h2>Appearance</h2>
      <div class="seg">${[['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button data-theme="${k}" class="${P.theme() === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="eyebrow pad">Text size</p><p class="hint">Make text throughout the app larger or smaller. Saved on this device.</p>
      <div class="size-pick">${P.SIZES.map(([z, l]) => `<button data-size="${z}" class="${P.textSize() === z ? 'on' : ''}" style="font-size:${14 * z}px">Aa<br><span class="small">${l}</span></button>`).join('')}</div>
      <div class="switch"><span>Hide totals (privacy mode)<span class="hint" style="display:block">Shows •••• instead of amounts</span></span><input type="checkbox" data-hide ${privacy.hidden ? 'checked' : ''}></div></section>
    <section class="card"><h2>Reminders</h2><p class="hint">Shown under the bell 🔔. Changes take effect immediately.</p>
      ${[['recurring', 'Recurring payment reminders'], ['budget', 'Budget alerts'], ['maturity', 'Deposit maturity & money owed to you'], ['snapshot', 'Monthly snapshot reminder'], ['goals', 'Off-track goals']]
        .map(([k, l]) => `<label class="switch"><span>${l}</span><input type="checkbox" data-rem="${k}" ${P.reminder(k) ? 'checked' : ''}></label>`).join('')}</section>
    <section class="card"><h2>Currency</h2><p class="small">Totals are shown in <b>₹ INR</b>. Holdings in other currencies are converted with your rates.</p><a class="small" href="#/wealth?tab=allocation&view=geography">Set exchange rates →</a></section>`;
  if (tab === 'data') body = `
    <section class="card"><h2>Export data</h2><p class="hint">Export all your data (accounts, assets, liabilities, snapshots, goals, transactions) at any time. Your data is yours.</p>
      ${b.name === 'google' ? `<button class="btn ghost full" data-a="xlsx">${icon('download')} Download Excel (.xlsx) — for the analysis website</button>` : ''}
      <button class="btn ghost full" data-a="csv">${icon('download')} Export CSVs</button><button class="btn ghost full" data-a="json">${icon('download')} Export JSON</button></section>
    <section class="card"><h2>Reset data</h2><p class="hint">Permanently deletes all your accounts, assets, liabilities, snapshots, goals, transactions, recurring items and budgets. Categories and settings are kept. Export first.</p>
      <button class="btn danger ghost full" data-a="reset">Reset data</button></section>`;
  root.innerHTML = `<h1>Settings</h1><p class="muted">Account, preferences &amp; privacy</p>
    <nav class="subnav">${tabs.map(([k, l]) => `<a href="#/more/settings?tab=${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav>${body}`;
  root.onclick = async e => {
    const t = e.target.closest('[data-theme]')?.dataset.theme; if (t) { P.setTheme(t); return app.rerender(); }
    const z = e.target.closest('[data-size]')?.dataset.size; if (z) { P.setTextSize(z); return app.rerender(); }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'sync') { await S.refresh(); app.rerender(); }
    if (a === 'install' && !P.isInstalled() && !(await P.installApp())) installHelp();
    if (a === 'out' && await confirmBox('Sign out on this device?', b.name === 'demo' ? 'Leave demo' : 'Sign out')) app.signOut();
    if (a === 'xlsx') { try { download(`my-money-${C.today()}.xlsx`, await b.exportXlsx()); } catch (err) { toast(err.message, 'err'); } }
    if (a === 'json') download(`my-money-${C.today()}.json`, new Blob([JSON.stringify(Object.fromEntries(Object.keys(TABS).map(k => [k, S.all(k)])), null, 2)], { type: 'application/json' }));
    if (a === 'csv') { for (const [k, cols] of Object.entries(TABS)) { if (S.all(k).length) { download(`my-money-${k}.csv`, new Blob([toCsv(S.all(k), cols)], { type: 'text/csv' })); await new Promise(r => setTimeout(r, 300)); } } }
    if (a === 'reset' && await confirmBox('This deletes all your entries, accounts, holdings, loans, goals, snapshots, recurring items and budgets. It cannot be undone.', 'Reset everything')) {
      for (const k of ['Transactions', 'Accounts', 'Assets', 'Liabilities', 'Goals', 'Recurring', 'Budgets', 'Snapshots', 'SipPlan']) for (const r of [...S.all(k)]) S.remove(k, r.id);
      toast('All data deleted');
    }
  };
  root.onchange = e => {
    if (e.target.dataset.rem) P.setReminder(e.target.dataset.rem, e.target.checked);
    if (e.target.hasAttribute('data-hide')) { togglePrivacy(); app.rerender(); }
  };
}

// ── What's new & Help ───────────────────────────────────────────────
const CHANGES = [
  ['Version 0.3', 'December 2026', ['New FinBoom-style menu that slides up from the bottom', 'Dark mode and text size', 'Notifications bell with recurring, budget, maturity, snapshot and goal reminders', 'Settings: account, preferences and data export (CSV / JSON / Excel)', 'Money settings page and in-app help']],
  ['Version 0.2', 'December 2026', ['Wealth: assets, loans, insights, allocation, geography, SIP plan and snapshots', 'Budget, money insights and recurring payments', 'Goals, Essentials health check and 10 calculators', 'Privacy mode to hide amounts']],
  ['Version 0.1', 'December 2026', ['Sign in with Google; the app creates your own Google Sheet', 'Overview, transactions and accounts', 'Works offline and syncs when you are back online']],
];
export function renderWhatsNew(root) {
  root.innerHTML = `<h1>What's New</h1><p class="muted">Everything that shipped recently</p>${CHANGES.map(([v, d, list]) =>
    `<section class="card"><div class="row between"><h2>${esc(v)}</h2><span class="pill">${esc(d)}</span></div><ul>${list.map(x => `<li class="small">${esc(x)}</li>`).join('')}</ul></section>`).join('')}`;
}
const HELP = [
  ['Getting started', [['Set up your accounts', 'Open Accounts → Add account. Pick the type, type today\'s balance as the opening balance and the date it was true. Entries on or after that date move the balance. For a credit card, enter what you owe as a negative number.'],
    ['Why are my numbers hidden?', 'That\'s privacy mode. Tap the eye at the top (or Menu → Show totals) to show amounts. It only changes what\'s on screen.']]],
  ['Money', [['Add expenses, income and transfers', 'Tap + on Transactions or Quick add on Overview. Moving money between your own accounts (like paying a credit-card bill) is a Transfer, so it doesn\'t count as spending.'],
    ['Auto-categorise with rules', 'Leave Category empty and the first rule whose text appears in the description picks the category. Manage rules in Money settings.'],
    ['Recurring bills, salary and SIPs', 'Set it up once in Recurring. When it\'s due you\'ll see "Review & generate": untick what you didn\'t pay, change amounts for this time, and create them in one tap. An Investment entry can also add to a holding like PPF or EPF.'],
    ['Budgets', 'Money → Budget → Create monthly plan. Auto-suggest uses your last 3 months; Copy from last month repeats your plan.']]],
  ['Wealth', [['Track your investments', 'Wealth → Assets → Add asset. Enter units and buy price, or just the amount for FDs, PPF or property. FDs and RDs with a rate grow on their own. Use Buy more / Sell on a holding to keep units and profit right.'],
    ['Loans you took', 'Wealth → Liabilities → Add liability. With the outstanding, rate and EMI the app shows your debt-free date, interest left and the full schedule. Record payment splits each EMI into principal and interest.'],
    ['Loans you gave', 'Add an asset of type Loan Given. Record repayments as they arrive; it shows how much has been repaid.'],
    ['Snapshots', 'Take a snapshot each month to chart your net worth over time.']]],
  ['Your data', [['Where is my data?', 'In a Google Sheet called "My Money – Data" in your own Google Drive. The app can only see that one sheet. Don\'t rename the first row of any tab.'],
    ['Offline', 'Changes are saved on your phone first and sent to the sheet when you\'re online. The dot at the top shows the sync status.'],
    ['Analysis on a laptop', 'Settings → Data → Download Excel, then open it in the analysis website.']]],
];
export function renderHelp(root) {
  root.innerHTML = `<h1>How can we help?</h1><p class="muted">Short guides for everything in My Money.</p>${HELP.map(([g, items]) =>
    `<p class="eyebrow pad">${esc(g)}</p><section class="card help">${items.map(([q, a]) => `<details><summary><b>${esc(q)}</b></summary><p>${esc(a)}</p></details>`).join('')}</section>`).join('')}`;
}
