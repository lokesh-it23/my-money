// Holdings: add / edit / buy / sell / repayments, and the Assets tab list.
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES, ASSET_TYPES, GEOGRAPHIES } from '../schema.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, CLASS_COLORS, menu } from '../ui.js';
import { icon } from '../icons.js';
import { lucide } from '../caticons.js';
import * as PX from '../prices.js';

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
    <div id="af-link" hidden><p class="flabel">Link to live price <span class="beta">Beta</span></p>
      <div class="link-box"><span id="af-linked"></span><input type="search" id="af-q" autocomplete="off" aria-label="Search to link a live price"></div>
      <div class="link-res" id="af-res" hidden></div>
      <p class="hint" id="af-link-h">Search to auto-fill the name and link the live price.</p><p class="xs" id="af-price"></p>
      <input type="hidden" name="ticker" value="${esc(a.ticker)}"><input type="hidden" name="last_price" value="${esc(a.last_price)}"><input type="hidden" name="price_at" value="${esc(a.price_at)}"></div>
    <label>Name<input name="name" value="${esc(a.name)}" required placeholder="e.g. UTI Nifty 50 Index Fund"></label>
    <div id="af-loan" hidden><div class="grid2"><label>Who owes you<input name="counterparty" value="${esc(a.counterparty)}"></label>
      <label>Expected back by<input type="date" name="expected_back" value="${esc(a.expected_back)}"></label></div></div>
    <div class="grid2" id="af-units"><label><span id="af-u-l">Units held</span><input name="units" type="number" step="any" value="${esc(a.units)}"></label>
      <label><span id="af-p-l">Avg. buy price</span><input name="avg_price" type="number" step="any" value="${esc(a.avg_price)}"></label></div>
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
    liveLink(el, f, type, a);
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f);
      const paid = d.paid_from; delete d.paid_from;
      for (const k of ['units', 'avg_price', 'invested', 'current_value', 'interest_rate', 'last_price']) d[k] = d[k] === '' ? '' : Number(d[k]);
      if (!PX.linkKind(d.asset_type)) { d.ticker = ''; d.last_price = ''; d.price_at = ''; }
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
  const repaid = loan && inv ? 1 - v / inv : 0, cur = a.currency && a.currency !== 'INR' ? a.currency + ' ' : '₹';
  const hist = S.all('Transactions').filter(t => (t.tags || '').includes(`asset:${a.id}`)).sort((x, y) => y.date.localeCompare(x.date));
  const days = a.maturity_date ? Math.round((new Date(a.maturity_date) - new Date(C.today())) / 864e5) : null;
  const det = [['Product type', a.asset_type], ['Instrument code', a.ticker ? a.ticker.replace(/^(AMFI|CG):/, '') : ''], ['Currency', a.currency || 'INR'],
    ['Purchase price', Number(a.avg_price) ? cur + Number(a.avg_price).toLocaleString('en-IN', { maximumFractionDigits: 4 }) : ''], ['Purchase date', a.bought_on ? niceDate(a.bought_on) : ''],
    ['Interest rate', a.interest_rate ? a.interest_rate + '%' : ''], ['Matures on', a.maturity_date ? `${niceDate(a.maturity_date)}${days > 0 ? ` · in ${days} days` : ' · matured'}` : ''],
    ['Owed by', a.counterparty], ['Geography', a.geography], ['Price source', a.ticker ? PX.sourceLabel(a.ticker) : ''], ['Held in', S.get('Accounts', a.account_id)?.name]].filter(([, x]) => x);
  sheet(a.name, `<p class="page-sub" style="margin-top:-.25rem">${esc(a.asset_type)}${a.status === 'closed' ? ' · closed' : ''}</p>
    <section class="card" style="margin-top:.5rem"><div class="row between start"><div><span class="type-tag" style="background:color-mix(in srgb, ${CLASS_COLORS[a.category] || '#999'} 14%, var(--card));color:${CLASS_COLORS[a.category] || 'var(--muted)'}">${esc(a.category)}</span>
        <p class="big" style="font-size:1.875rem;margin:.5rem 0 .25rem">${inr(v, { full: true })}</p>
        <p class="small ${loan ? 'muted' : g >= 0 ? 'pos' : 'neg'}">${loan ? `${pct(repaid)} repaid` : `${icon(g >= 0 ? 'trendup' : 'trenddown', 'icon-svg i14')} ${inr(g, { sign: true, full: true })} (${inv ? (g >= 0 ? '+' : '') + pct(g / inv, 1) : '0%'})`}</p></div>
      <div style="text-align:right"><span class="label">${loan ? 'Lent' : 'Invested'}</span><p style="font-weight:600;margin-top:.25rem">${inr(inv, { full: true })}</p></div></div>
      ${Number(a.units) ? `<div class="grid3" style="margin-top:1rem;padding-top:.875rem;border-top:1px solid var(--line)"><div><span class="label">Units</span><p style="font-weight:500">${Number(a.units).toLocaleString('en-IN', { maximumFractionDigits: 4 })}</p></div>
        <div><span class="label">Avg cost</span><p style="font-weight:500">${cur}${(Number(a.avg_price) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p></div>
        <div><span class="label">Last price</span><p style="font-weight:500">${Number(a.last_price) ? cur + Number(a.last_price).toLocaleString('en-IN', { maximumFractionDigits: 4 }) : '—'}</p></div></div>` : ''}
      ${a.ticker ? `<p class="xs muted" style="margin-top:.5rem">${Number(a.last_price) ? `Price as of ${esc(a.price_at ? niceDate(a.price_at) : 'today')} · ${PX.sourceLabel(a.ticker)}` : 'Linked to live price'} · <button class="link xs" data-t="refresh">Refresh now</button></p>`
        : ['Bank FD', 'Corporate FD', 'Recurring Deposit'].includes(a.asset_type) && a.interest_rate ? '<p class="xs muted" style="margin-top:.5rem">Worked out from the interest rate and dates. Updated daily.</p>' : ''}
      ${a.status !== 'closed' ? `<div class="row gap" style="margin-top:1rem"><button class="btn small grow" data-t="buy">${icon('plus', 'icon-svg i14')} ${loan ? 'Lend more' : 'Buy'}</button><button class="btn small ghost grow" data-t="sell">${loan ? 'Repayment' : 'Sell'}</button>
        ${loan ? '' : '<button class="btn small ghost grow" data-t="dividend">Dividend</button>'}</div>` : ''}</section>
    <section class="card"><p class="label" style="margin-bottom:.75rem">Details</p><div class="det-grid">${det.map(([k, x]) => `<div><span class="micro">${esc(k)}</span><p>${esc(x)}</p></div>`).join('')}</div></section>
    ${hist.length ? `<section class="card p0"><p class="label" style="padding:1rem 1rem .25rem">Trades</p>${hist.map(t => `<div class="tx-row"><div class="grow"><span class="cat-chip ${t.type === 'Income' ? 'g' : 'b'}">${t.type === 'Income' ? 'IN' : 'BUY'}</span> <span class="xs muted">${niceDate(t.date)}</span><div class="small truncate">${esc(t.description)}</div></div><b>${inr(t.amount, { full: true })}</b></div>`).join('')}</section>` : ''}
    <div class="row gap"><button class="btn ghost grow" data-t="edit">${icon('pencil', 'icon-svg i14')} Edit</button><button class="btn danger ghost grow" data-t="del">Delete</button></div>`,
  { onMount(el, close) {
    el.addEventListener('click', async e => {
      const t = e.target.closest('[data-t]')?.dataset.t; if (!t) return;
      if (t === 'refresh') { e.target.textContent = 'Refreshing…'; const r = await PX.refreshAll({ force: true }); close(); toast(r.stocksSkipped ? 'Stock prices update when signed in with Google' : 'Prices refreshed'); setTimeout(() => openAssetDetail(id), 300); return; }
      if (t === 'del') { if (await confirmBox(`Delete ${a.name}? Linked transactions stay.`)) { S.remove('Assets', id); close(); toast('Deleted'); } return; }
      close();
      setTimeout(async () => {
        if (t === 'edit') return openAssetForm(a);
        if (t === 'dividend') return (await import('./txform.js')).openTxForm(null, { type: 'Income', category: 'Dividend', tags: `asset:${a.id}`, description: `Dividend · ${a.name}` });
        tradeForm(a, t);
      }, 260);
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
    if (b?.hasAttribute('data-akebab')) return menu(b, [{ label: 'Refresh live prices', icon: lucide('refresh-cw'), onClick: async () => { toast('Updating prices…'); const r = await PX.refreshAll({ force: true }); toast(`${r.updated} price${r.updated === 1 ? '' : 's'} updated${r.stocksSkipped ? ` · ${r.stocksSkipped} stock${r.stocksSkipped === 1 ? '' : 's'} need Google sign-in` : ''}`); } },
      { label: 'Export CSV', icon: icon('download'), onClick: () => exportAssets(shown) }]);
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

// ── Live price link inside the asset form ───────────────────────────
function liveLink(el, f, typeSel, a) {
  const box = el.querySelector('#af-link'), q = el.querySelector('#af-q'), res = el.querySelector('#af-res'), linked = el.querySelector('#af-linked'), priceP = el.querySelector('#af-price');
  let kind = null, timer = null, manualInv = !!a.invested && !a.ticker, autoName = '';
  const fmtP = (p, cur) => cur && cur !== 'INR' ? `${cur} ${Number(p).toLocaleString('en-IN', { maximumFractionDigits: 4 })}` : `₹${Number(p).toLocaleString('en-IN', { maximumFractionDigits: 4 })}`;
  const recalc = () => {
    const u = Number(f.units.value) || 0, avg = Number(f.avg_price.value) || 0, p = Number(f.last_price.value) || 0;
    if (u && avg && !manualInv) f.invested.value = Math.round(u * avg * 100) / 100;
    if (u && p) f.current_value.value = Math.round(u * p * 100) / 100;
  };
  f.invested.addEventListener('input', () => { manualInv = true; });
  f.units.addEventListener('input', recalc); f.avg_price.addEventListener('input', recalc);
  const showLinked = () => {
    const t = f.ticker.value;
    linked.innerHTML = t ? `<span class="linked"><b class="truncate">${esc(f.name.value || t)}</b><span class="xs muted">${esc(t.replace(/^(AMFI|CG):/, ''))}</span><span class="src">${PX.sourceLabel(t)}</span><button type="button" class="mini" data-unlink aria-label="Remove link">${icon('x', 'icon-svg i14')}</button></span>` : '';
    q.hidden = !!t; el.querySelector('#af-link-h').hidden = !!t;
    priceP.innerHTML = t && Number(f.last_price.value) ? `<span class="pos">● Live price ${fmtP(f.last_price.value, f.currency.value)}</span><span class="muted"> · ${esc(f.price_at.value || C.today())}</span>` : t ? '<span class="muted">Price updates when you sync with Google.</span>' : '';
  };
  const sync = () => {
    kind = PX.linkKind(typeSel.value);
    box.hidden = !kind;
    q.placeholder = kind === 'mf' ? 'Search mutual fund…' : kind === 'crypto' ? 'Search coin (e.g. bitcoin)…' : 'Search stock or ETF (e.g. Reliance, AAPL)…';
    el.querySelector('#af-u-l').textContent = kind === 'mf' ? 'Units held' : kind === 'stock' ? 'No. of shares' : kind === 'crypto' ? 'Quantity' : 'Units held';
    el.querySelector('#af-p-l').textContent = kind === 'mf' ? 'Avg. NAV' : 'Avg. purchase price';
    if (!kind && f.ticker.value) { f.ticker.value = ''; f.last_price.value = ''; }
    showLinked();
  };
  typeSel.addEventListener('change', sync); el.querySelector('#af-cat').addEventListener('change', () => setTimeout(sync));
  sync();
  const pick = async (code, name, cur, geo, price, date) => {
    f.ticker.value = code;
    if (!f.name.value || f.name.value === autoName) { f.name.value = name; autoName = name; }
    if (cur) f.currency.value = cur;
    if (geo && f.geography) f.geography.value = geo;
    f.last_price.value = price || ''; f.price_at.value = date || '';
    res.hidden = true; q.value = ''; showLinked(); recalc();
    if (!price) {
      try {
        const src = PX.sourceOf(code);
        const qd = src === 'AMFI' ? await PX.quoteMF(code.slice(5)) : src === 'CG' ? (await PX.quoteCrypto([code.slice(3)]))[code.slice(3)] : (await PX.quoteStocks([code]))[code];
        if (qd?.price && f.ticker.value === code) { f.last_price.value = qd.price; f.price_at.value = qd.date || C.today(); if (qd.currency && ['INR', 'USD', 'EUR', 'GBP'].includes(qd.currency)) f.currency.value = qd.currency; showLinked(); recalc(); }
      } catch {}
    }
  };
  const draw = (html) => { res.innerHTML = html; res.hidden = !html; };
  q.addEventListener('input', () => {
    clearTimeout(timer);
    const term = q.value.trim();
    if (term.length < 2) return draw('');
    draw('<p class="hint" style="padding:.5rem .75rem">Searching…</p>');
    timer = setTimeout(async () => {
      try {
        if (kind === 'mf') {
          const g = await PX.searchMF(term);
          draw(g.map((grp, i) => { const v = grp.variants[0];
            return `<button type="button" class="res" data-code="AMFI:${v.code}" data-name="${esc(v.name)}" data-p="${v.nav || ''}" data-d="${v.date || ''}"><b>${esc(grp.base)}</b> <span class="xs muted">(${v.code})</span>
              <span class="xs muted" style="display:block">${esc([v.plan, v.option].filter(Boolean).join(' · '))}${v.recommended ? ' <span class="rec">Recommended</span>' : ''}${v.nav ? ` · NAV ₹${v.nav}` : ''}</span></button>
              ${grp.variants.length > 1 ? `<button type="button" class="more-v" data-more="${i}">${icon('chev', 'icon-svg i12')} ${grp.variants.length - 1} more option${grp.variants.length > 2 ? 's' : ''}</button>
              <div class="variants" data-vars="${i}" hidden>${grp.variants.slice(1).map(x => `<button type="button" class="res sub" data-code="AMFI:${x.code}" data-name="${esc(x.name)}" data-p="${x.nav || ''}" data-d="${x.date || ''}"><span class="truncate" style="display:block">${esc(x.name)}</span><span class="xs muted">${esc([x.plan, x.option].filter(Boolean).join(' · '))}${x.nav ? ` · NAV ₹${x.nav}` : ''}</span></button>`).join('')}</div>` : ''}`; }).join('')
            || '<p class="hint" style="padding:.5rem .75rem">No fund found. Try a shorter name.</p>');
        } else if (kind === 'crypto') {
          const list = await PX.searchCrypto(term);
          draw(list.map(c => `<button type="button" class="res" data-code="${c.code}" data-name="${esc(c.name)}" data-cur="INR"><b>${esc(c.name)}</b><span class="xs muted" style="display:block">${esc(c.sym)}${c.rank ? ' · #' + c.rank : ''} · CoinGecko</span></button>`).join('') || '<p class="hint" style="padding:.5rem .75rem">No coin found.</p>');
        } else {
          const list = await PX.searchStocks(term);
          const custom = /^[A-Za-z.]+:[A-Za-z0-9.&\-]+$/.test(term) ? `<button type="button" class="res" data-code="${esc(term.toUpperCase())}" data-name="${esc(term.toUpperCase())}"><b>Use code ${esc(term.toUpperCase())}</b><span class="xs muted" style="display:block">Any exchange Google Finance knows, e.g. BOM:500325, LON:VOD, TYO:7203</span></button>` : '';
          draw(list.map(s => `<button type="button" class="res" data-code="${esc(s.code)}" data-name="${esc(s.name)}" data-cur="${s.cur}" data-geo="${s.geo}"><b>${esc(s.name)}</b><span class="xs muted" style="display:block">${esc(s.sym)} · ${esc(s.ex)}${s.etf ? ' · ETF' : ''}</span></button>`).join('') + custom
            || '<p class="hint" style="padding:.5rem .75rem">No match. For other exchanges type a Google Finance code like LON:VOD.</p>');
        }
      } catch (e) { draw(`<p class="hint neg" style="padding:.5rem .75rem">Search failed (${esc(e.message)}). Check your internet connection.</p>`); }
    }, 300);
  });
  res.addEventListener('click', e => {
    const m = e.target.closest('[data-more]'); if (m) { const v = res.querySelector(`[data-vars="${m.dataset.more}"]`); v.hidden = !v.hidden; m.classList.toggle('open', !v.hidden); return; }
    const b = e.target.closest('[data-code]'); if (!b) return;
    pick(b.dataset.code, b.dataset.name, b.dataset.cur || (b.dataset.code.startsWith('AMFI:') ? 'INR' : ''), b.dataset.geo || (b.dataset.code.startsWith('AMFI:') ? 'India' : ''), b.dataset.p, b.dataset.d);
  });
  linked.addEventListener('click', e => { if (e.target.closest('[data-unlink]')) { f.ticker.value = ''; f.last_price.value = ''; f.price_at.value = ''; showLinked(); q.focus(); } });
}
