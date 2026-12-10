// Accounts: grouped list, account page (transactions + settings), add/edit form with bank picker.
import * as S from '../store.js';
import * as C from '../calc.js';
import { ACCOUNT_TYPES } from '../schema.js';
import { inr, esc, sheet, formData, toast, confirmBox, menu, options } from '../ui.js';
import { icon } from '../icons.js';
import { PROVIDERS, providerKind, ACC_EMOJI, ACC_GROUP, ACC_ICONS, ACC_COLORS, catEmoji } from '../cats.js';
import { openTxForm } from './txform.js';
import { catBadge } from '../caticons.js';
import { CURRENCIES } from './assets.js';

const ui = { closed: new Set(['LOANS']), tab: 'tx' };
const accIcon = a => a.icon || ACC_EMOJI[a.type] || '🏦';
const accColor = a => a.color || ACC_COLORS[Math.max(0, ACCOUNT_TYPES.indexOf(a.type))];
const tile = a => `<span class="acc-tile" style="background:color-mix(in srgb, ${accColor(a)} 14%, var(--card))">${accIcon(a)}</span>`;
const money = (a, v) => (a.currency && a.currency !== 'INR') ? `${a.currency} ${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : inr(v, { full: true });

export function openAccountForm(existing = null, preset = {}) {
  const a = existing || { type: preset.type || 'Bank account', name: '', bank: '', last4: '', opening_balance: '', currency: 'INR', balance_as_of: C.today(),
    emergency_fund: false, exclude_allocation: false, notes: '', color: '', icon: '' };
  sheet(existing ? 'Edit account' : 'Add account', `<form id="acf" class="form">
    ${existing?.is_default ? `<p class="note">⭐ This is your default account. To change it, set another account as default.</p>` : ''}
    <p class="flabel">Type *</p>
    <div class="type-tiles">${ACCOUNT_TYPES.map(t => `<label><input type="radio" name="type" value="${t}" ${a.type === t ? 'checked' : ''}><span>${ACC_EMOJI[t]} ${t}</span></label>`).join('')}</div>
    <label>Name *<input name="name" value="${esc(a.name)}" required placeholder="e.g. SBI Savings"></label>
    <div id="prov-wrap"><p class="flabel" id="prov-l">Bank</p>
      <button type="button" class="picker" id="prov-btn"><span>${esc(a.bank) || '<span class="muted">Choose…</span>'}</span>${icon('chev', 'icon-svg i16 muted')}</button>
      <input type="hidden" name="bank" value="${esc(a.bank)}">
      <div class="picker-pop" id="prov-pop" hidden><input type="search" id="prov-q" placeholder="Search bank name…" autocomplete="off"><div class="picker-list" id="prov-list"></div>
        <button type="button" class="picker-custom" id="prov-custom">✎ Custom — type a different name</button>
        <div class="row gap" id="prov-cwrap" hidden style="padding:.5rem .75rem"><input id="prov-cin" placeholder="Bank or provider name" style="flex:1"><button type="button" class="btn small" id="prov-cok">Use</button></div></div></div>
    <div class="grid2"><label id="l4">Last 4<input name="last4" value="${esc(a.last4)}" inputmode="numeric" maxlength="4" placeholder="1234"></label>
      <label>Currency<select name="currency">${options(CURRENCIES, a.currency || 'INR')}</select></label></div>
    <div class="grid2"><label><span id="ob-l">Opening balance</span><input name="opening_balance" type="number" step="0.01" value="${esc(a.opening_balance)}" placeholder="0"></label>
      <label>Balance as of<input name="balance_as_of" type="date" value="${esc(a.balance_as_of)}"></label></div>
    <p class="hint">Balance from this date forward — income, expenses and transfers dated on/after this adjust it live.</p>
    <label id="cl-wrap" ${a.type === 'Credit card' ? '' : 'hidden'}>Total credit limit (optional)<input name="credit_limit" type="number" step="any" value="${esc(a.credit_limit)}"></label>
    <p class="flabel">Colour</p>
    <div class="swatches">${['', ...ACC_COLORS].map(c => `<label><input type="radio" name="color" value="${c}" ${(a.color || '') === c ? 'checked' : ''}><span style="background:${c || 'conic-gradient(#2c6e49,#1e4d8c,#7b3f7a,#b45309,#2c6e49)'}" title="${c ? c : 'Auto'}"></span></label>`).join('')}</div>
    <p class="flabel">Icon</p>
    <div class="icon-pick">${['', ...ACC_ICONS].map(i => `<label><input type="radio" name="icon" value="${i}" ${(a.icon || '') === i ? 'checked' : ''}><span>${i || 'Auto'}</span></label>`).join('')}</div>
    <label class="switch">Part of emergency fund<input type="checkbox" class="toggle" name="emergency_fund" ${a.emergency_fund ? 'checked' : ''}></label>
    <label class="switch">Exclude from allocation<input type="checkbox" class="toggle" name="exclude_allocation" ${a.exclude_allocation ? 'checked' : ''}></label>
    <label>Note<input name="notes" value="${esc(a.notes)}"></label>
    <div class="row gap"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">${existing ? 'Save changes' : 'Add account'}</button></div>
  </form>`, { onMount(el, close) {
    const f = el.querySelector('#acf'), pop = el.querySelector('#prov-pop'), list = el.querySelector('#prov-list'), q = el.querySelector('#prov-q');
    const setProv = v => { f.bank.value = v; el.querySelector('#prov-btn span').innerHTML = esc(v) || '<span class="muted">Choose…</span>'; pop.hidden = true; if (!f.name.value) f.name.value = v; };
    const drawList = () => {
      const kind = providerKind(f.type.value), term = q.value.toLowerCase();
      list.innerHTML = (PROVIDERS[kind] || []).map(([g, names]) => { const hit = names.filter(n => n.toLowerCase().includes(term));
        return hit.length ? `<p class="micro">${esc(g)}</p>${hit.map(n => `<button type="button" data-p="${esc(n)}" class="${f.bank.value === n ? 'on' : ''}">${esc(n)}${f.bank.value === n ? icon('check', 'icon-svg i14') : ''}</button>`).join('')}` : ''; }).join('')
        || '<p class="hint" style="padding:.5rem">No match. Use Custom below.</p>';
    };
    const syncType = () => {
      const t = f.type.value, kind = providerKind(t);
      el.querySelector('#prov-wrap').hidden = !kind;
      el.querySelector('#prov-l').textContent = kind === 'broker' ? 'Broker' : kind === 'wallet' ? 'Wallet provider' : t === 'Credit card' ? 'Card issuer' : 'Bank';
      q.placeholder = `Search ${kind === 'broker' ? 'broker' : kind === 'wallet' ? 'wallet' : 'bank name'}…`;
      el.querySelector('#l4').hidden = !(t === 'Bank account' || t === 'Credit card');
      el.querySelector('#cl-wrap').hidden = t !== 'Credit card';
      el.querySelector('#ob-l').textContent = t === 'Credit card' ? 'Amount owed (enter as negative)' : 'Opening balance';
    };
    syncType();
    f.addEventListener('change', ev => { if (ev.target.name === 'type') { syncType(); pop.hidden = true; } });
    el.querySelector('#prov-btn').onclick = () => { pop.hidden = !pop.hidden; if (!pop.hidden) { q.value = ''; drawList(); q.focus(); } };
    q.oninput = drawList;
    list.onclick = e => { const p = e.target.closest('[data-p]')?.dataset.p; if (p) setProv(p); };
    el.querySelector('#prov-custom').onclick = () => { const w = el.querySelector('#prov-cwrap'); w.hidden = false; const i = el.querySelector('#prov-cin'); i.value = q.value || f.bank.value; i.focus(); };
    el.querySelector('#prov-cok').onclick = () => { const v = el.querySelector('#prov-cin').value.trim(); if (v) { setProv(v); el.querySelector('#prov-cwrap').hidden = true; } };
    el.querySelector('#prov-cin').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.querySelector('#prov-cok').click(); } });
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f);
      d.opening_balance = Number(d.opening_balance) || 0; d.credit_limit = d.credit_limit ? Number(d.credit_limit) : '';
      if (!providerKind(d.type)) d.bank = d.bank || '';
      if (existing) S.update('Accounts', existing.id, d);
      else S.add('Accounts', { ...d, archived: false, is_default: !S.all('Accounts').some(x => x.is_default && !x.archived) });
      toast(existing ? 'Saved' : 'Account added'); close();
    };
  } });
}

export function setDefault(a) {
  S.all('Accounts').filter(x => x.is_default && x.id !== a.id).forEach(x => S.update('Accounts', x.id, { is_default: false }));
  S.update('Accounts', a.id, { is_default: true }); toast(`${a.name} is now the default account`);
}

function adjust(a) {
  sheet(`Adjust balance · ${a.name}`, `<form class="form" id="adjf"><p class="hint">Type what your bank shows now. The balance is set to that and new entries move it from there. Nothing you've entered is changed.</p>
    <label>Balance today<input name="bal" type="number" step="any" value="${Math.round(C.accountBalance(a) * 100) / 100}" required></label><button class="btn full">Set balance</button></form>`, { onMount(el, close) {
    el.querySelector('#adjf').onsubmit = e => {
      e.preventDefault();
      const target = Number(e.target.bal.value), d = C.today();
      const todayFlows = C.accountFlows({ ...a, balance_as_of: d, opening_balance: 0 }).balance;
      S.update('Accounts', a.id, { opening_balance: target - todayFlows, balance_as_of: d });
      close(); toast('Balance updated');
    };
  } });
}

async function removeAccount(a) {
  const used = S.all('Transactions').filter(t => t.account_id === a.id || t.to_account_id === a.id).length;
  if (await confirmBox(used ? `${used} entries use this account. They will stay, but without an account. Archive instead if you just stopped using it.` : `Delete ${a.name}?`)) {
    S.remove('Accounts', a.id); toast('Deleted'); location.hash = '#/accounts';
  }
}

function accMenu(btn, a) {
  menu(btn, [
    { label: 'Edit', icon: icon('pencil'), onClick: () => openAccountForm(a) },
    { label: 'Add entry', icon: icon('plus'), onClick: () => openTxForm(null, { type: 'Expense', account_id: a.id }) },
    { label: 'Adjust balance', icon: icon('sliders'), onClick: () => adjust(a) },
    ...(a.is_default ? [] : [{ label: 'Set as default', icon: icon('check'), onClick: () => setDefault(a) }]),
    { label: a.archived ? 'Unarchive' : 'Archive', icon: icon('download'), onClick: () => S.update('Accounts', a.id, { archived: !a.archived }) },
    '-',
    { label: 'Delete', icon: icon('x'), danger: true, onClick: () => removeAccount(a) },
  ]);
}

export function render(root, { sub, query }) {
  if (sub) return detail(root, sub);
  const accs = S.all('Accounts');
  const gmap = new Map();
  for (const t of ACCOUNT_TYPES) { const g = ACC_GROUP[t]; const l = accs.filter(a => a.type === t && !a.archived); if (l.length) gmap.set(g, [...(gmap.get(g) || []), ...l]); }
  const groups = [...gmap.entries()];
  const loans = C.activeLiabilities();
  const archived = accs.filter(a => a.archived);
  const total = accs.filter(a => !a.archived).reduce((s, a) => s + C.accountBalance(a) * C.fxRate(a.currency), 0);
  root.innerHTML = `
  <div class="row between" style="margin-top:.75rem"><div><h1 style="margin:0">Accounts</h1>${accs.length ? `<p class="page-sub">${inr(total)} across ${accs.length - archived.length} account${accs.length - archived.length === 1 ? '' : 's'}</p>` : ''}</div>
    <button class="btn sq-btn" data-add aria-label="Add account">${icon('plus')}</button></div>
  ${groups.map(([t, list]) => { const sum = list.reduce((s, a) => s + C.accountBalance(a) * C.fxRate(a.currency), 0), shut = ui.closed.has(t);
    return `<section class="sec ${shut ? 'closed' : ''}" style="margin-top:.75rem"><button class="sec-head" data-grp="${t}">${icon('chev', 'icon-svg i16 chev')}<span class="t">${t}</span><span class="count">${list.length}</span>
      <b class="ml-auto ${sum < 0 ? 'neg' : ''}">${inr(sum)}</b></button>
      <div class="sec-body acc-list">${list.map(a => { const bal = C.accountBalance(a);
        return `<div class="acc-row" data-acc="${a.id}" style="--c:${accColor(a)}">${tile(a)}<div class="grow"><div class="row" style="gap:.375rem"><b class="truncate">${esc(a.name)}</b>${a.is_default ? '<span class="star" title="Default">★</span>' : ''}</div>
          <span class="xs muted truncate">${esc([a.bank, a.last4 && '•• ' + a.last4].filter(Boolean).join(' · ')) || esc(a.type)}${a.credit_limit ? ' · ' + inr(Number(a.credit_limit) + bal) + ' available' : ''}</span></div>
          <b class="${bal < 0 ? 'neg' : ''}" style="white-space:nowrap">${money(a, bal)}</b><button class="icon-btn" data-menu="${a.id}" aria-label="More">${icon('more')}</button></div>`; }).join('')}</div></section>`; }).join('')}
  ${loans.length ? (() => { const sum = loans.reduce((s2, l) => s2 + (Number(l.outstanding) || 0), 0), shut = ui.closed.has('LOANS');
    return `<section class="sec ${shut ? 'closed' : ''}" style="margin-top:.75rem"><button class="sec-head" data-grp="LOANS">${icon('chev', 'icon-svg i16 chev')}<span class="t">Loans</span><span class="count">${loans.length}</span><b class="ml-auto neg">${inr(sum)}</b></button>
      <div class="sec-body acc-list">${loans.map(l => `<div class="acc-row" data-loan="${l.id}" style="--c:var(--neg)"><span class="acc-tile" style="background:color-mix(in srgb, var(--neg) 12%, var(--card));color:var(--neg)">${icon('landmark', 'icon-svg i16')}</span>
        <div class="grow"><b class="truncate">${esc(l.name)}</b><span class="xs muted truncate" style="display:block">${esc([l.type, l.lender, l.emi && inr(l.emi) + '/mo EMI'].filter(Boolean).join(' · '))}</span></div><b class="neg" style="white-space:nowrap">${inr(-(Number(l.outstanding) || 0), { full: true })}</b></div>`).join('')}
        <p class="xs muted" style="padding:.5rem 1rem">Loans are managed in Wealth → Liabilities. They're not counted in the account total above.</p></div></section>`; })() : ''}
  ${!accs.length ? `<section class="card center" style="margin-top:1rem"><p class="big-icon">🏦</p><b>No accounts yet</b><p class="muted">Add your banks, cards, cash and brokers to manage balances and transactions in one place.</p><button class="btn" data-add>Add your first account</button></section>` : ''}
  ${archived.length ? `<p class="label" style="margin:1.25rem 0 .5rem">Archived</p><section class="card p0 acc-list">${archived.map(a => `<div class="acc-row" data-acc="${a.id}">${tile(a)}<div class="grow muted">${esc(a.name)}</div><span class="muted">${money(a, C.accountBalance(a))}</span><button class="icon-btn" data-menu="${a.id}" aria-label="More">${icon('more')}</button></div>`).join('')}</section>` : ''}`;
  root.onclick = e => {
    if (e.target.closest('[data-add]')) return openAccountForm();
    const g = e.target.closest('[data-grp]')?.dataset.grp; if (g) { ui.closed.has(g) ? ui.closed.delete(g) : ui.closed.add(g); return render(root, { query }); }
    const lnid = e.target.closest('[data-loan]')?.dataset.loan; if (lnid) { location.hash = `#/wealth/loan/${lnid}`; return; }
    const m = e.target.closest('[data-menu]'); if (m) return accMenu(m, S.get('Accounts', m.dataset.menu));
    const id = e.target.closest('[data-acc]')?.dataset.acc;
    if (id) { ui.tab = 'tx'; location.hash = `#/accounts/${id}`; }
  };
  if (query.get('new')) { history.replaceState(null, '', '#/accounts'); openAccountForm(); }
}

/** Signed amount of a transaction as seen from one account. */
const signedFor = (t, id) => t.type === 'Transfer' ? (t.to_account_id === id ? 1 : -1) * Number(t.amount) : (t.type === 'Income' ? 1 : -1) * Number(t.amount);

function detail(root, id) {
  const a = S.get('Accounts', id);
  if (!a) { root.innerHTML = '<p class="muted" style="margin-top:2rem">This account no longer exists. <a href="#/accounts">Back to accounts</a></p>'; return; }
  const bal = C.accountBalance(a);
  const txs = S.all('Transactions').filter(t => t.account_id === id || t.to_account_id === id).sort((x, y) => (y.date + y.created_at).localeCompare(x.date + x.created_at));
  const byMonth = {}; txs.forEach(t => (byMonth[t.date.slice(0, 7)] ||= []).push(t));
  const name = n => S.get('Accounts', n)?.name || '';
  root.innerHTML = `
  <a class="back" href="#/accounts">← Accounts</a>
  <div class="row between start"><div style="min-width:0"><h1 style="margin:.125rem 0 0" class="truncate">${esc(a.name)}</h1><p class="page-sub">${esc([a.bank || a.type, a.last4 && '•• ' + a.last4].filter(Boolean).join(' · '))}</p></div>
    <div class="row gap"><button class="btn ghost sq-btn" data-edit aria-label="Edit account">${icon('pencil')}</button><button class="btn sq-btn" data-new aria-label="Add entry">${icon('plus')}</button></div></div>
  <section class="card bal-card" style="--c:${accColor(a)}"><div class="row between"><div><span class="label">${a.type === 'Credit card' ? 'Outstanding' : 'Current balance'}</span>
      <p class="big" style="font-size:1.75rem;margin-top:.375rem" ${bal < 0 ? 'class="neg"' : ''}>${money(a, bal)}</p>
      <p class="xs muted" style="margin-top:.25rem">Opening ${money(a, a.opening_balance || 0)} · from ${a.balance_as_of ? new Date(a.balance_as_of).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}${a.credit_limit ? ` · limit ${inr(a.credit_limit)}, ${inr(Number(a.credit_limit) + bal)} available` : ''}</p></div>
    <button class="btn ghost sq-btn" data-adjust aria-label="Adjust balance" title="Adjust balance">${icon('sliders')}</button></div></section>
  <div class="row between"><div class="seg" style="margin:0">${[['tx', 'Transactions'], ['settings', 'Settings']].map(([k, l]) => `<button data-tab="${k}" class="${ui.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${ui.tab === 'tx' ? `<button class="btn ghost sq-btn" data-export aria-label="Export CSV" title="Export CSV">${icon('download')}</button>` : ''}</div>
  ${ui.tab === 'tx' ? (txs.length ? Object.entries(byMonth).map(([m, list]) => { const inn = list.map(t => signedFor(t, id)).filter(v => v > 0).reduce((s, v) => s + v, 0), out = list.map(t => signedFor(t, id)).filter(v => v < 0).reduce((s, v) => s - v, 0);
      return `<div class="row between" style="margin:1.25rem 0 .5rem"><span class="label">${new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }).toUpperCase()}</span><span class="xs"><span class="pos">+${inr(inn, { full: true })}</span> · <span class="neg">−${inr(out, { full: true })}</span></span></div>
      <section class="card p0">${list.map(t => { const v = signedFor(t, id), cat = t.type === 'Transfer' ? (v > 0 ? 'From ' + name(t.account_id) : 'To ' + name(t.to_account_id)) : C.categoryOf(t);
        return `<div class="tx-row" data-tx="${t.id}">${catBadge(C.categoryOf(t), t.type)}<div class="grow"><div class="truncate" style="font-weight:500">${esc(t.description || C.categoryOf(t))}</div>
          <span class="xs muted">${new Date(t.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} · ${esc(cat)}</span></div>
          <b class="${v > 0 ? 'pos' : ''}" style="white-space:nowrap">${v > 0 ? '+' : '−'}${inr(Math.abs(v), { full: true })}</b></div>`; }).join('')}</section>`; }).join('')
    : `<section class="card center" style="margin-top:1rem"><p class="muted">No entries in this account yet.</p><button class="btn" data-new>Add an entry</button></section>`)
  : `<p class="label" style="margin:1.25rem 0 .5rem">Settings</p><section class="card" style="padding:.25rem 1rem">
      <label class="switch"><span><b style="font-weight:500">⭐ Default account</b><span class="hint" style="display:block;margin:0">Pre-selected when adding expenses or income.</span></span><input type="checkbox" class="toggle" data-set="is_default" ${a.is_default ? 'checked' : ''} ${a.is_default ? 'disabled' : ''}></label>
      <label class="switch"><span><b style="font-weight:500">Part of emergency fund</b><span class="hint" style="display:block;margin:0">Counts toward your runway in Essentials.</span></span><input type="checkbox" class="toggle" data-set="emergency_fund" ${a.emergency_fund ? 'checked' : ''}></label>
      <label class="switch"><span><b style="font-weight:500">Exclude from allocation</b><span class="hint" style="display:block;margin:0">Still counts toward net worth, but ignored in allocation %.</span></span><input type="checkbox" class="toggle" data-set="exclude_allocation" ${a.exclude_allocation ? 'checked' : ''}></label></section>
    <div class="row gap" style="margin-top:1rem"><button class="btn ghost grow" data-archive>${a.archived ? 'Unarchive' : 'Archive'}</button><button class="btn danger ghost grow" data-del>Delete account</button></div>`}`;
  root.onclick = e => {
    const t = e.target.closest('[data-tab]')?.dataset.tab; if (t) { ui.tab = t; return detail(root, id); }
    if (e.target.closest('[data-edit]')) return openAccountForm(a);
    if (e.target.closest('[data-new]')) return openTxForm(null, { type: 'Expense', account_id: id });
    if (e.target.closest('[data-adjust]')) return adjust(a);
    if (e.target.closest('[data-archive]')) return S.update('Accounts', id, { archived: !a.archived });
    if (e.target.closest('[data-del]')) return removeAccount(a);
    if (e.target.closest('[data-export]')) return exportCsv(`finora-${a.name}`, txs);
    const tx = e.target.closest('[data-tx]')?.dataset.tx; if (tx) openTxForm(S.get('Transactions', tx));
  };
  root.onchange = e => { const k = e.target.dataset.set; if (!k) return;
    if (k === 'is_default') setDefault(a); else S.update('Accounts', id, { [k]: e.target.checked }); };
}

/** Download entries as a CSV file (opens in Excel / Google Sheets). */
export function exportCsv(name, txs) {
  const accName = id => S.get('Accounts', id)?.name || '';
  const cols = ['date', 'type', 'category', 'description', 'amount', 'account', 'to_account', 'tags', 'notes'];
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = txs.map(t => [t.date, t.type, C.categoryOf(t), t.description, t.amount, accName(t.account_id), accName(t.to_account_id), t.tags, t.notes].map(q).join(','));
  const blob = new Blob([[cols.join(','), ...rows].join('\n')], { type: 'text/csv' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name.replace(/[^\w\- ]+/g, '') + '.csv' });
  document.body.appendChild(link); link.click(); link.remove();
  toast(`Exported ${txs.length} entr${txs.length === 1 ? 'y' : 'ies'}`);
}
