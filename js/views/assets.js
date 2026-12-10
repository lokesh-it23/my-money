// Holdings: add / edit / buy / sell / repayments, and the Assets tab list.
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES, ASSET_TYPES, GEOGRAPHIES } from '../schema.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, CLASS_COLORS, menu } from '../ui.js';
import { icon } from '../icons.js';
import { lucide } from '../caticons.js';

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'SGD', 'AED', 'CAD', 'AUD', 'JPY', 'CHF'];
const RATE_TYPES = new Set(['Bank FD', 'Corporate FD', 'Recurring Deposit', 'Loan Given', 'Bond / Debenture']);
const accOpts = sel => options(C.activeAccounts().map(a => [a.id, a.name]), sel, { blank: "Don't deduct from an account" });

/** Money that left an account to buy a holding: an Investment expense (or a hidden one for loans given). */
function paidFrom(accountId, amount, date, asset, label) {
  if (!accountId || !(amount > 0)) return;
  const lent = asset.asset_type === 'Loan Given';
  S.add('Transactions', { date, type: 'Expense', category: lent ? 'Transfers & Remittance' : 'Investment', description: label || asset.name,
    amount, account_id: accountId, tags: `asset:${asset.id}`, source: 'One-off', exclude_reports: lent });
}
function creditTo(accountId, amount, date, asset, label) {
  if (!accountId || !(amount > 0)) return;
  S.add('Transactions', { date, type: 'Income', category: asset.asset_type === 'Loan Given' ? 'Self Transfer' : 'Investment Proceeds', description: label,
    amount, account_id: accountId, tags: `asset:${asset.id}`, source: 'One-off', exclude_reports: true });
}

export function openAssetForm(existing = null, preset = {}) {
  const a = existing || { category: preset.category || 'Equity', asset_type: preset.asset_type || 'Equity Mutual Fund', name: '', units: '', avg_price: '', bought_on: C.today(),
    invested: '', current_value: '', currency: 'INR', account_id: '', geography: 'India', count_monthly_investment: true, emergency_fund: false,
    exclude_allocation: false, interest_rate: '', maturity_date: '', counterparty: '', expected_back: '', tags: '', notes: '' };
  sheet(existing ? 'Edit asset' : `Add asset · ${preset.asset_type || ''}`, `${existing ? '' : '<p class="page-sub" style="margin-top:-.25rem">Step 2 of 2 · <button type="button" class="link xs" data-back>Change type</button></p>'}<form id="af" class="form">
    <div class="grid2"><label>Asset class<select name="category" id="af-cat">${options(ASSET_CLASSES, a.category)}</select></label>
      <label>Type<select name="asset_type" id="af-type"></select></label></div>
    <label>Name<input name="name" value="${esc(a.name)}" required placeholder="e.g. UTI Nifty 50 Index Fund"></label>
    <div id="af-loan" hidden><div class="grid2"><label>Who owes you<input name="counterparty" value="${esc(a.counterparty)}"></label>
      <label>Expected back by<input type="date" name="expected_back" value="${esc(a.expected_back)}"></label></div></div>
    <div class="grid2" id="af-units"><label>Units held<input name="units" type="number" step="any" value="${esc(a.units)}"></label>
      <label>Avg. buy price<input name="avg_price" type="number" step="any" value="${esc(a.avg_price)}"></label></div>
    <div class="grid2"><label><span id="af-inv-l">Total invested</span><input name="invested" type="number" step="any" value="${esc(a.invested)}" placeholder="units × price if blank"></label>
      <label><span id="af-cur-l">Current value</span><input name="current_value" type="number" step="any" value="${esc(a.current_value)}" placeholder="same as invested if blank"></label></div>
    <div class="grid2" id="af-rate" hidden><label>Interest rate % (yearly)<input name="interest_rate" type="number" step="any" value="${esc(a.interest_rate)}"></label>
      <label>Maturity date<input name="maturity_date" type="date" value="${esc(a.maturity_date)}"></label></div>
    <p class="hint" id="af-rate-h" hidden>FDs and RDs with a rate grow on their own — no need to update the value.</p>
    <div class="grid2"><label><span id="af-date-l">Bought on</span><input type="date" name="bought_on" value="${esc(a.bought_on)}"></label>
      <label>Currency<select name="currency">${options(CURRENCIES, a.currency || 'INR')}</select></label></div>
    ${existing ? '' : `<label><span id="af-from-l">Paid from (optional)</span><select name="paid_from">${accOpts('')}</select></label>`}
    <details><summary class="small muted">More details (geography, tags, notes)</summary>
      <div class="grid2"><label>Held in account<select name="account_id">${options(C.activeAccounts().filter(x => x.type === 'Broker' || x.type === 'Bank account').map(x => [x.id, x.name]), a.account_id, { blank: 'None' })}</select></label>
        <label>Geography<select name="geography">${options(GEOGRAPHIES, a.geography || 'India')}</select></label></div>
      <label>Tags<input name="tags" value="${esc(a.tags)}"></label>
      <label>Notes<input name="notes" value="${esc(a.notes)}"></label>
      <label class="check"><input type="checkbox" name="count_monthly_investment" ${a.count_monthly_investment ? 'checked' : ''}> Count in monthly investments</label>
      <label class="check"><input type="checkbox" name="emergency_fund" ${a.emergency_fund ? 'checked' : ''}> Part of emergency fund</label>
      <label class="check"><input type="checkbox" name="exclude_allocation" ${a.exclude_allocation ? 'checked' : ''}> Exclude from allocation</label>
    </details>
    <div class="row gap">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : ''}<button class="btn grow">Save</button></div>
  </form>`, { onMount(el, close) {
    el.querySelector('[data-back]')?.addEventListener('click', () => { close(); setTimeout(() => openAddPicker('asset'), 260); });
    const f = el.querySelector('#af'), cat = f.querySelector('#af-cat'), type = f.querySelector('#af-type');
    const fillTypes = keep => { type.innerHTML = options(ASSET_TYPES[cat.value] || ['Other'], keep); sync(); };
    const sync = () => {
      const t = type.value, loan = t === 'Loan Given', unitless = ['Property', 'Bank FD', 'Corporate FD', 'Recurring Deposit', 'PPF', 'EPF / VPF', 'SSY', 'Savings Account', 'Cash', 'Loan Given', 'Endowment', 'Moneyback', 'Annuity', 'Retirement Account', 'Govt. Savings Scheme', 'P2P Lending', 'Other'].includes(t);
      el.querySelector('#af-loan').hidden = !loan;
      el.querySelector('#af-units').hidden = unitless;
      el.querySelector('#af-rate').hidden = !RATE_TYPES.has(t);
      el.querySelector('#af-rate-h').hidden = !['Bank FD', 'Corporate FD', 'Recurring Deposit'].includes(t);
      el.querySelector('#af-inv-l').textContent = loan ? 'Original amount lent' : 'Total invested';
      el.querySelector('#af-cur-l').textContent = loan ? 'Still owed to you' : 'Current value';
      el.querySelector('#af-date-l').textContent = loan ? 'Date lent' : 'Bought on';
      const fl = el.querySelector('#af-from-l'); if (fl) fl.textContent = loan ? 'Lent from (optional)' : 'Paid from (optional)';
    };
    fillTypes(a.asset_type);
    cat.onchange = () => fillTypes(ASSET_TYPES[cat.value]?.[0]);
    type.onchange = sync;
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f);
      const paid = d.paid_from; delete d.paid_from;
      for (const k of ['units', 'avg_price', 'invested', 'current_value', 'interest_rate']) d[k] = d[k] === '' ? '' : Number(d[k]);
      if (d.invested === '' && d.units && d.avg_price) d.invested = d.units * d.avg_price;
      if (d.current_value === '') d.current_value = d.invested || 0;
      if (d.invested === '') d.invested = d.current_value;
      if (existing) { S.update('Assets', existing.id, d); toast('Saved'); }
      else { const row = S.add('Assets', { ...d, status: 'active', realized_gain: 0 }); paidFrom(paid, Number(d.invested), d.bought_on || C.today(), row); toast('Asset added'); }
      close();
    };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('Delete this holding? Linked transactions stay.')) { S.remove('Assets', existing.id); close(); toast('Deleted'); } });
  } });
}

function tradeForm(a, kind) {
  const loan = a.asset_type === 'Loan Given', hasUnits = Number(a.units) > 0;
  const title = { buy: loan ? 'Lend more' : 'Buy more', sell: loan ? 'Record repayment' : 'Sell' }[kind];
  sheet(title, `<form id="tf" class="form">
    ${hasUnits && !loan ? `<div class="grid2"><label>Units<input name="units" type="number" step="any" required></label><label>Price per unit<input name="price" type="number" step="any" required></label></div>`
      : `<label>Amount<input name="amount" type="number" step="any" required></label>`}
    <label>Date<input name="date" type="date" value="${C.today()}"></label>
    <label>${kind === 'buy' ? 'Paid from' : 'Credited to'}<select name="acc">${options(C.activeAccounts().map(x => [x.id, x.name]), '', { blank: 'No account' })}</select></label>
    ${kind === 'sell' && !loan && !hasUnits ? '<label class="check"><input type="checkbox" name="all"> Sold completely (move to past holdings)</label>' : ''}
    <button class="btn full">${esc(title)}</button></form>`, { onMount(el, close) {
    el.querySelector('#tf').onsubmit = e => {
      e.preventDefault();
      const d = formData(e.target);
      const units = Number(a.units) || 0, inv = Number(a.invested) || 0, cur = Number(a.current_value) || 0, avg = units ? inv / units : 0;
      let patch = {};
      if (hasUnits && !loan) {
        const u = Number(d.units), p = Number(d.price), amt = u * p;
        if (kind === 'buy') { const nu = units + u, ni = inv + amt; patch = { units: nu, invested: ni, avg_price: ni / nu, current_value: cur + amt }; paidFrom(d.acc, amt, d.date, a, `Buy ${a.name}`); }
        else {
          const su = Math.min(u, units), nu = units - su;
          patch = { units: nu, invested: inv - su * avg, avg_price: nu ? avg : 0, current_value: units ? cur * nu / units : 0,
            realized_gain: (Number(a.realized_gain) || 0) + su * (p - avg), status: nu > 0 ? 'active' : 'closed' };
          creditTo(d.acc, su * p, d.date, a, `Sell ${a.name}`);
        }
      } else {
        const amt = Number(d.amount);
        if (kind === 'buy') { patch = { invested: inv + amt, current_value: cur + amt }; paidFrom(d.acc, amt, d.date, a, loan ? `Lent more: ${a.name}` : `Added to ${a.name}`); }
        else if (loan) { const left = Math.max(0, cur - amt); patch = { current_value: left, status: left > 0 ? 'active' : 'closed' }; creditTo(d.acc, amt, d.date, a, `Repayment: ${a.name}`); }
        else { const all = d.all || amt >= cur; patch = all ? { current_value: 0, realized_gain: (Number(a.realized_gain) || 0) + amt - inv, status: 'closed' }
          : { current_value: Math.max(0, cur - amt), invested: Math.max(0, inv - inv * amt / (cur || 1)) }; creditTo(d.acc, amt, d.date, a, `Sold ${a.name}`); }
      }
      S.update('Assets', a.id, patch); toast('Recorded'); close();
    };
  } });
}

export function openAssetDetail(id) {
  const a = S.get('Assets', id); if (!a) return;
  const v = C.assetValue(a), inv = C.assetInvested(a), g = v - inv, loan = a.asset_type === 'Loan Given';
  const repaid = loan && inv ? 1 - v / inv : 0;
  const hist = S.all('Transactions').filter(t => (t.tags || '').includes(`asset:${a.id}`)).sort((x, y) => y.date.localeCompare(x.date));
  sheet(a.name, `<p class="muted small">${esc(a.category)} · ${esc(a.asset_type)}${a.counterparty ? ' · owed by ' + esc(a.counterparty) : ''}${a.status === 'closed' ? ' · <b>closed</b>' : ''}</p>
    <div class="stat-grid"><div class="stat"><span class="eyebrow">${loan ? 'Still owed' : 'Current value'}</span><b>${inr(v)}</b></div>
      <div class="stat"><span class="eyebrow">${loan ? 'Lent' : 'Invested'}</span><b>${inr(inv)}</b></div>
      <div class="stat"><span class="eyebrow">${loan ? 'Repaid' : 'Gain'}</span><b class="${loan ? '' : g >= 0 ? 'pos' : 'neg'}">${loan ? pct(repaid) : `${inr(g, { sign: true })} (${pct(inv ? g / inv : 0, 1)})`}</b></div>
      ${Number(a.units) ? `<div class="stat"><span class="eyebrow">Units · avg</span><b>${Number(a.units).toLocaleString('en-IN')} · ₹${(Number(a.avg_price) || 0).toFixed(2)}</b></div>` : ''}
      ${Number(a.realized_gain) ? `<div class="stat"><span class="eyebrow">Realised P/L</span><b class="${a.realized_gain >= 0 ? 'pos' : 'neg'}">${inr(a.realized_gain, { sign: true })}</b></div>` : ''}
      ${a.interest_rate ? `<div class="stat"><span class="eyebrow">Rate</span><b>${a.interest_rate}%${a.maturity_date ? ' · ' + niceDate(a.maturity_date) : ''}</b></div>` : ''}</div>
    <div class="row gap wrap" style="margin-top:12px">
      ${a.status !== 'closed' ? `<button class="btn small" data-t="buy">${loan ? 'Lend more' : 'Buy more'}</button><button class="btn small ghost" data-t="sell">${loan ? 'Record repayment' : 'Sell'}</button>` : ''}
      <button class="btn small ghost" data-t="edit">Edit</button></div>
    ${hist.length ? `<p class="eyebrow pad">History</p><ul class="list">${hist.map(t => `<li><div class="grow">${esc(t.description)}<span class="muted small">${niceDate(t.date)}</span></div><b>${inr(t.amount)}</b></li>`).join('')}</ul>` : ''}`,
  { onMount(el, close) {
    el.addEventListener('click', e => {
      const t = e.target.dataset.t; if (!t) return;
      close(); setTimeout(() => t === 'edit' ? openAssetForm(a) : tradeForm(a, t), 260);
    });
  } });
}

const state = { cls: 'All', q: '', view: 'grid', sort: 'value', search: false, shut: new Set() };
const SORTS = [['value', 'Current value'], ['gain', 'Gain %'], ['invested', 'Invested'], ['name', 'Name']];
function sorted(list) {
  const g = a => { const i = C.assetInvested(a); return i ? (C.assetValue(a) - i) / i : 0; };
  const by = { value: (x, y) => C.assetValue(y) - C.assetValue(x), gain: (x, y) => g(y) - g(x), invested: (x, y) => C.assetInvested(y) - C.assetInvested(x), name: (x, y) => x.name.localeCompare(y.name) }[state.sort];
  return [...list].sort(by);
}
export function renderAssets(el, cls) {
  if (cls) { state.cls = cls; history.replaceState(null, '', '#/wealth'); }
  const list = S.all('Assets');
  const active = list.filter(a => a.status !== 'closed'), closed = list.filter(a => a.status === 'closed');
  const classes = [...new Set(active.map(a => a.category))];
  const q = state.q.toLowerCase();
  const shown = sorted(active.filter(a => (state.cls === 'All' || a.category === state.cls) && (!q || `${a.name} ${a.asset_type} ${a.tags}`.toLowerCase().includes(q))));
  const total = shown.reduce((s, a) => s + C.assetValue(a), 0), inv = shown.reduce((s, a) => s + C.assetInvested(a), 0);
  const groups = {}; shown.forEach(a => (groups[a.category] ||= []).push(a));
  const gl = (v, i) => `<span class="xs ${v - i >= 0 ? 'pos' : 'neg'}">${i ? `${v - i >= 0 ? '+' : ''}${pct((v - i) / i, 1)}` : ''}</span>`;
  const row = a => { const v = C.assetValue(a), i = C.assetInvested(a), loan = a.asset_type === 'Loan Given';
    return `<div class="acc-row" data-asset="${a.id}" style="--c:${CLASS_COLORS[a.category] || '#999'}"><div class="grow"><b class="truncate" style="display:block">${esc(a.name)}</b><span class="xs muted">${esc(a.asset_type)}${a.currency && a.currency !== 'INR' ? ' · ' + esc(a.currency) : ''}${loan && a.counterparty ? ' · ' + esc(a.counterparty) : ''}</span></div>
      <div style="text-align:right"><b style="display:block">${inr(v)}</b>${loan ? `<span class="xs muted">${pct(i ? 1 - v / i : 0)} repaid</span>` : gl(v, i)}</div>
      <button class="icon-btn" data-amenu="${a.id}" aria-label="More">${icon('more')}</button></div>`; };
  el.innerHTML = `
  <div class="row between" style="margin-bottom:.5rem"><span class="xs muted">${active.length} asset${active.length === 1 ? '' : 's'}</span>
    <div class="row" style="gap:.375rem"><button class="btn ghost sq-btn" data-search aria-label="Search">${icon('search')}</button>
      <div class="seg small" style="margin:0;padding:.1875rem"><button data-view="grid" class="${state.view === 'grid' ? 'on' : ''}" aria-label="Grouped view">▦</button><button data-view="table" class="${state.view === 'table' ? 'on' : ''}" aria-label="Table view">☰</button></div>
      <button class="btn ghost sq-btn" data-akebab aria-label="More">${icon('more')}</button><button class="btn sq-btn" data-add aria-label="Add asset">${icon('plus')}</button></div></div>
  ${state.search || state.q ? `<input class="search full-search" type="search" placeholder="Search holdings…" value="${esc(state.q)}" aria-label="Search holdings" style="margin:0 0 .75rem">` : ''}
  <section class="card"><div class="grid2"><div><span class="label">Invested</span><p style="font-weight:600;margin-top:.25rem">${inr(inv, { full: true })}</p></div><div><span class="label">Current value</span><p style="font-weight:600;margin-top:.25rem">${inr(total, { full: true })}</p></div></div>
    <span class="label" style="display:block;margin-top:.875rem">P&amp;L</span><p class="${total - inv >= 0 ? 'pos' : 'neg'}" style="font-size:1.125rem;font-weight:600;margin-top:.25rem">${inr(total - inv, { sign: true, full: true })} <span class="xs">${inv ? (total - inv >= 0 ? '+' : '') + pct((total - inv) / inv, 1) : ''}</span></p></section>
  <div class="row between" style="margin-bottom:.5rem"><button class="btn ghost small ${state.cls !== 'All' ? 'on-f' : ''}" data-filters>${icon('sliders', 'icon-svg i14')} Filters${state.cls !== 'All' ? ' · ' + esc(state.cls) : ''}</button>
    <button class="btn ghost small" data-sort>${lucide('arrow-up-down', 'icon-svg i14')} ${SORTS.find(x => x[0] === state.sort)[1]}</button></div>
  ${!shown.length && list.length ? '<section class="card center"><p class="muted">No holdings match.</p></section>' : ''}
  ${state.view === 'table' && shown.length ? `<section class="card p0"><div class="tbl-head"><span>Name</span><span>Cur. val ↓</span></div>${shown.map(a => { const v = C.assetValue(a), i = C.assetInvested(a);
      return `<div class="tx-row" data-asset="${a.id}"><div class="grow truncate">${esc(a.name)}</div><div style="text-align:right"><b>${inr(v, { full: true })}</b><br><span class="xs ${v - i >= 0 ? 'pos' : 'neg'}">${inr(v - i, { sign: true, full: true })} ${i ? `(${pct((v - i) / i, 1)})` : ''}</span></div></div>`; }).join('')}
      <p class="xs muted" style="text-align:right;padding:.625rem 1rem">${shown.length} asset${shown.length === 1 ? '' : 's'}</p></section>`
  : Object.entries(groups).sort((x, y) => y[1].reduce((s, a) => s + C.assetValue(a), 0) - x[1].reduce((s, a) => s + C.assetValue(a), 0)).map(([cat, items]) => {
      const v = items.reduce((s, a) => s + C.assetValue(a), 0), i = items.reduce((s, a) => s + C.assetInvested(a), 0), shut = state.shut.has(cat);
      return `<section class="sec ${shut ? 'closed' : ''}"><button class="sec-head" data-grp="${esc(cat)}">${icon('chev', 'icon-svg i16 chev')}<span class="tt-ic" style="width:1.75rem;height:1.75rem;color:${CLASS_COLORS[cat]};background:color-mix(in srgb, ${CLASS_COLORS[cat] || '#999'} 13%, var(--card))">${lucide(CLASS_ICON[cat] || 'circle-dashed')}</span>
        <span class="t">${esc(cat)}</span><span class="count">${items.length}</span><span class="ml-auto" style="text-align:right"><b>${inr(v)}</b> ${gl(v, i)}</span></button>
        <div class="sec-body acc-list">${items.map(row).join('')}</div></section>`; }).join('')}
  ${!list.length ? `<section class="card center"><p class="big-icon">📈</p><b>Add your first asset</b><p class="muted">Investments, savings, property, gold, crypto. Anything you own counts toward your net worth.</p><button class="btn" data-add>Add asset</button></section>` : ''}
  ${closed.length ? `<p class="label" style="margin:1.25rem 0 .5rem">Past holdings</p><section class="card p0">${closed.map(a => `<div class="tx-row" data-asset="${a.id}"><div class="grow muted">${esc(a.name)}</div><span class="${a.realized_gain >= 0 ? 'pos' : 'neg'} small">${inr(a.realized_gain, { sign: true })}</span></div>`).join('')}</section>` : ''}`;
  el.onclick = async e => {
    const b = e.target.closest('button');
    if (b?.dataset.view) { state.view = b.dataset.view; return renderAssets(el); }
    if (b?.hasAttribute('data-search')) { state.search = !state.search; if (!state.search) state.q = ''; renderAssets(el); return el.querySelector('.full-search')?.focus(); }
    if (b?.hasAttribute('data-add')) return openAddPicker('asset');
    if (b?.dataset.grp) { state.shut.has(b.dataset.grp) ? state.shut.delete(b.dataset.grp) : state.shut.add(b.dataset.grp); return renderAssets(el); }
    if (b?.hasAttribute('data-sort')) return menu(b, SORTS.map(([k, l]) => ({ label: l, icon: state.sort === k ? icon('check') : '<span style="width:1rem"></span>', onClick: () => { state.sort = k; renderAssets(el); } })));
    if (b?.hasAttribute('data-filters')) return sheet('Filters', `<p class="micro">Category</p><div class="radio-list" style="margin-top:.5rem">${['All', ...classes].map(c => `<label class="frow" style="border:0;min-height:2.5rem;padding:0"><span>${esc(c)}</span><span class="row gap"><span class="xs muted">${c === 'All' ? active.length : active.filter(a => a.category === c).length}</span><input type="radio" name="fc" value="${esc(c)}" ${state.cls === c ? 'checked' : ''}></span></label>`).join('')}</div>`,
      { onMount(m, close) { m.onchange = ev => { state.cls = ev.target.value; close(); renderAssets(el); }; } });
    if (b?.hasAttribute('data-akebab')) return menu(b, [{ label: 'Export CSV', icon: icon('download'), onClick: () => exportAssets(shown) }]);
    const mm = e.target.closest('[data-amenu]'); if (mm) { const a = S.get('Assets', mm.dataset.amenu);
      return menu(mm, [{ label: 'View details', icon: icon('eye'), onClick: () => openAssetDetail(a.id) }, { label: 'Edit', icon: icon('pencil'), onClick: () => openAssetForm(a) },
        ...(a.asset_type === 'Loan Given' ? [] : [{ label: 'Buy more', icon: icon('plus'), onClick: () => tradeForm(a, 'buy') }, { label: 'Sell', icon: icon('up'), onClick: () => tradeForm(a, 'sell') }]), '-',
        { label: 'Delete', icon: icon('x'), danger: true, onClick: async () => { if (await confirmBox(`Delete ${a.name}?`)) S.remove('Assets', a.id); } }]); }
    const id = e.target.closest('[data-asset]')?.dataset.asset; if (id) openAssetDetail(id);
  };
  const s = el.querySelector('.full-search');
  if (s) s.oninput = () => { state.q = s.value; const p = s.selectionStart; renderAssets(el); const n = el.querySelector('.full-search'); n.focus(); n.setSelectionRange(p, p); };
}
function exportAssets(list) {
  const cols = ['name', 'category', 'asset_type', 'units', 'avg_price', 'invested', 'current_value', 'currency', 'bought_on', 'interest_rate', 'maturity_date', 'geography', 'tags'];
  const q = v => { const x = String(v ?? ''); return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  const blob = new Blob([[cols.join(','), ...list.map(a => cols.map(c => q(c === 'current_value' ? Math.round(C.assetValue(a)) : a[c])).join(','))].join('\n')], { type: 'text/csv' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `finora-assets-${C.today()}.csv` });
  document.body.appendChild(link); link.click(); link.remove(); toast(`Exported ${list.length} assets`);
}

// ── Step 1: pick what to add (asset type or loan type) ───────────────
const COMMON = [['Equity', 'Direct Stock', 'chart-candlestick'], ['Equity', 'Equity Mutual Fund', 'chart-pie'], ['Commodities', 'Physical Gold / Silver', 'gem'],
  ['Cash & Savings', 'Savings Account', 'piggy-bank'], ['Debt', 'Bank FD', 'landmark'], ['Real Estate', 'Property', 'house'], ['Debt', 'EPF / VPF', 'briefcase'], ['Debt', 'PPF', 'building']];
const CLASS_ICON = { 'Equity': 'trending-up', 'Debt': 'landmark', 'Real Estate': 'house', 'Commodities': 'coins', 'Cash & Savings': 'wallet', 'Crypto': 'bitcoin', 'Alternatives': 'shapes', 'Other': 'circle-dashed' };
const LOAN_ICON = { 'Home Loan': 'house', 'Vehicle Loan': 'car', 'Personal Loan': 'user', 'Education Loan': 'graduation-cap', 'Credit Card': 'credit-card', 'Gold Loan': 'gem',
  'Business Loan': 'building-2', 'Friends / Family': 'users', 'Other': 'circle-dashed' };
export async function openAddPicker(mode = 'asset') {
  const { LIABILITY_TYPES } = await import('../schema.js');
  const { openLoanForm } = await import('./loans.js');
  let q = '', open = '';
  const tile = (cls, type, ic) => `<button type="button" class="type-tile" data-cls="${esc(cls)}" data-type="${esc(type)}"><span class="tt-ic" style="color:${CLASS_COLORS[cls] || 'var(--muted)'};background:color-mix(in srgb, ${CLASS_COLORS[cls] || '#999'} 13%, var(--card))">${lucide(ic)}</span><span>${esc(type)}</span></button>`;
  const body = () => mode === 'liability'
    ? `<p class="flabel">Select loan type</p><div class="type-tiles2">${LIABILITY_TYPES.map(t => `<button type="button" class="type-tile" data-loan="${esc(t)}"><span class="tt-ic neg-ic">${lucide(LOAN_ICON[t] || 'circle-dashed')}</span><span>${esc(t)}</span></button>`).join('')}</div>`
    : q ? `<div class="type-tiles2">${ASSET_CLASSES.flatMap(c => (ASSET_TYPES[c] || []).filter(t => t.toLowerCase().includes(q)).map(t => tile(c, t, CLASS_ICON[c]))).join('') || '<p class="hint">No type matches.</p>'}</div>`
    : `<p class="micro" style="margin:.25rem 0 .5rem">Common</p><div class="type-tiles2">${COMMON.map(([c, t, ic]) => tile(c, t, ic)).join('')}</div>
       <p class="micro" style="margin:1rem 0 .5rem">All categories</p><div class="type-tiles2">${ASSET_CLASSES.map(c => `<button type="button" class="type-tile ${open === c ? 'on' : ''}" data-open="${esc(c)}"><span class="tt-ic" style="color:${CLASS_COLORS[c]};background:color-mix(in srgb, ${CLASS_COLORS[c] || '#999'} 13%, var(--card))">${lucide(CLASS_ICON[c])}</span><span>${esc(c)}<span class="xs muted" style="display:block">${(ASSET_TYPES[c] || []).length} type${(ASSET_TYPES[c] || []).length === 1 ? '' : 's'}</span></span></button>
         ${open === c ? `<div class="type-sub">${(ASSET_TYPES[c] || []).map(t => tile(c, t, CLASS_ICON[c])).join('')}</div>` : ''}`).join('')}</div>`;
  sheet('Add', `<div class="seg full">${[['asset', 'Asset'], ['liability', 'Liability']].map(([k, l]) => `<button type="button" data-mode="${k}" class="${mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="page-sub" id="ap-step">Step 1 of 2: select ${mode === 'liability' ? 'loan' : 'asset'} type</p>
    <input type="search" class="search" id="ap-q" placeholder="Search types…" style="width:100%;margin:.25rem 0 .75rem" ${mode === 'liability' ? 'hidden' : ''}><div id="ap-body">${body()}</div>`, { onMount(el, close) {
    const redraw = () => { el.querySelector('#ap-body').innerHTML = body(); el.querySelector('#ap-q').hidden = mode === 'liability'; el.querySelector('#ap-step').textContent = `Step 1 of 2: select ${mode === 'liability' ? 'loan' : 'asset'} type`;
      el.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode)); };
    el.querySelector('#ap-q').oninput = e => { q = e.target.value.toLowerCase(); redraw(); };
    el.onclick = e => {
      const m = e.target.closest('[data-mode]')?.dataset.mode; if (m) { mode = m; redraw(); return; }
      const o = e.target.closest('[data-open]')?.dataset.open; if (o) { open = open === o ? '' : o; redraw(); return; }
      const ty = e.target.closest('[data-type]'); if (ty) { close(); setTimeout(() => openAssetForm(null, { category: ty.dataset.cls, asset_type: ty.dataset.type }), 260); return; }
      const ln = e.target.closest('[data-loan]')?.dataset.loan; if (ln) { close(); setTimeout(() => openLoanForm(null, { type: ln }), 260); }
    };
  } });
}
