// Holdings: add / edit / buy / sell / repayments, and the Assets tab list.
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES, ASSET_TYPES, GEOGRAPHIES } from '../schema.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, CLASS_COLORS } from '../ui.js';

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
  sheet(existing ? 'Edit asset' : 'Add asset', `<form id="af" class="form">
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

const state = { cls: 'All', q: '' };
export function renderAssets(el, cls) {
  if (cls) { state.cls = cls; history.replaceState(null, '', '#/wealth'); }
  const list = S.all('Assets');
  const active = list.filter(a => a.status !== 'closed'), closed = list.filter(a => a.status === 'closed');
  const classes = [...new Set(active.map(a => a.category))];
  const q = state.q.toLowerCase();
  const shown = active.filter(a => (state.cls === 'All' || a.category === state.cls) && (!q || `${a.name} ${a.asset_type} ${a.tags}`.toLowerCase().includes(q)));
  const total = shown.reduce((s, a) => s + C.assetValue(a), 0), inv = shown.reduce((s, a) => s + C.assetInvested(a), 0);
  const groups = {}; shown.forEach(a => (groups[a.category] ||= []).push(a));
  const owed = shown.filter(a => a.asset_type === 'Loan Given');
  el.innerHTML = `
  <div class="row between gap"><input class="search grow" type="search" placeholder="Search holdings…" value="${esc(state.q)}" aria-label="Search holdings"><button class="btn small" data-add>+ Add asset</button></div>
  <div class="chips">${['All', ...classes].map(c => `<button data-cls="${esc(c)}" class="${state.cls === c ? 'on' : ''}">${esc(c)}</button>`).join('')}</div>
  <section class="card row between"><div><p class="eyebrow">${shown.length} holding${shown.length === 1 ? '' : 's'}</p><p class="mid">${inr(total)}</p></div>
    <div style="text-align:right"><p class="eyebrow">Gain</p><p class="${total - inv >= 0 ? 'pos' : 'neg'}"><b>${inr(total - inv, { sign: true })}</b> ${pct(inv ? (total - inv) / inv : 0, 1)}</p></div></section>
  ${Object.entries(groups).sort((x, y) => y[1].reduce((s, a) => s + C.assetValue(a), 0) - x[1].reduce((s, a) => s + C.assetValue(a), 0)).map(([cat, items]) => `
    <p class="eyebrow pad"><i class="dot" style="background:${CLASS_COLORS[cat] || '#999'}"></i>${esc(cat)} · ${inr(items.reduce((s, a) => s + C.assetValue(a), 0))}</p>
    <section class="card flush"><ul class="list">${items.filter(a => a.asset_type !== 'Loan Given').map(row).join('')}</ul></section>`).join('')}
  ${owed.length ? `<p class="eyebrow pad">Owed to you</p><section class="card flush"><ul class="list">${owed.map(row).join('')}</ul></section>` : ''}
  ${!list.length ? `<section class="card center"><p class="big-icon">📈</p><b>Add your first asset</b><p class="muted">Investments, savings, property, gold, crypto. Anything you own counts toward your net worth.</p><button class="btn" data-add>Add asset</button></section>` : ''}
  ${closed.length ? `<p class="eyebrow pad">Past holdings</p><section class="card flush"><ul class="list">${closed.map(a => `<li data-asset="${a.id}"><div class="grow muted">${esc(a.name)}</div><span class="${a.realized_gain >= 0 ? 'pos' : 'neg'} small">${inr(a.realized_gain, { sign: true })}</span></li>`).join('')}</ul></section>` : ''}`;
  function row(a) {
    const v = C.assetValue(a), inv = C.assetInvested(a), g = v - inv, loan = a.asset_type === 'Loan Given';
    return `<li data-asset="${a.id}"><div class="grow"><b>${esc(a.name)}</b><span class="muted small">${esc(a.asset_type)}${a.currency && a.currency !== 'INR' ? ' · ' + esc(a.currency) : ''}${loan && a.counterparty ? ' · ' + esc(a.counterparty) : ''}</span></div>
      <div style="text-align:right"><b>${inr(v)}</b><span class="small ${loan ? 'muted' : g >= 0 ? 'pos' : 'neg'}" style="display:block">${loan ? pct(inv ? 1 - v / inv : 0) + ' repaid' : (inv ? `${inr(g, { sign: true })} · ${pct(g / inv, 1)}` : '')}</span></div></li>`;
  }
  el.onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.cls) { state.cls = b.dataset.cls; renderAssets(el); }
    if (b?.hasAttribute('data-add')) openAssetForm();
    const id = e.target.closest('[data-asset]')?.dataset.asset; if (id) openAssetDetail(id);
  };
  const s = el.querySelector('.search');
  s.oninput = () => { state.q = s.value; const p = s.selectionStart; renderAssets(el); const n = el.querySelector('.search'); n.focus(); n.setSelectionRange(p, p); };
}
