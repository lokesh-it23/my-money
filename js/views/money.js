// Money → Transactions list (Budget / Insights / Recurring arrive in the next milestone)
import * as S from '../store.js';
import * as C from '../calc.js';
import { inr, esc, niceDate, monthLabel } from '../ui.js';
import { openTxForm } from './txform.js';

const state = { type: 'All', month: null, q: '' };

function subnav(active) {
  const tabs = [['', 'Transactions'], ['budget', 'Budget'], ['insights', 'Insights'], ['recurring', 'Recurring']];
  return `<nav class="subnav">${tabs.map(([k, l]) => `<a href="#/money${k ? '/' + k : ''}" class="${k === active ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
}

export function render(root, { sub }) {
  if (sub) {
    root.innerHTML = `<h1>Money</h1>${subnav(sub)}<section class="card"><p class="muted">This screen arrives in the next milestone.</p></section>`;
    return;
  }
  state.month = state.month || C.ym();
  const [from, to] = C.monthRange(state.month);
  const q = state.q.toLowerCase();
  const txs = C.txInRange(from, to)
    .filter(t => state.type === 'All' || t.type === state.type)
    .filter(t => !q || `${t.description} ${C.categoryOf(t)} ${t.tags} ${t.notes}`.toLowerCase().includes(q))
    .sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at));
  const tot = C.totals(C.txInRange(from, to));
  const byDay = {};
  txs.forEach(t => (byDay[t.date] ||= []).push(t));
  const accName = id => S.get('Accounts', id)?.name || '';

  root.innerHTML = `
  <div class="row between"><h1>Transactions</h1><span class="muted small">${S.all('Transactions').length} entries</span></div>
  ${subnav('')}
  <div class="row between gap">
    <div class="seg small">${['Expense', 'Income', 'Transfer', 'All'].map(x => `<button data-type="${x}" class="${state.type === x ? 'on' : ''}">${x}</button>`).join('')}</div>
  </div>
  <div class="row between gap">
    <div class="month-nav"><button data-m="-1" aria-label="Previous month">‹</button><span>${esc(monthLabel(state.month))}</span><button data-m="1" aria-label="Next month">›</button></div>
    <input class="search" type="search" placeholder="Search…" value="${esc(state.q)}" aria-label="Search">
  </div>
  <section class="card grid3 tight">
    <div><p class="eyebrow">In</p><b class="pos">${inr(tot.income)}</b></div>
    <div><p class="eyebrow">Out</p><b class="neg">${inr(tot.spending)}</b></div>
    <div><p class="eyebrow">Invested</p><b>${inr(tot.invested)}</b></div>
  </section>
  ${Object.keys(byDay).length ? Object.entries(byDay).map(([d, list]) => `
    <p class="eyebrow pad">${niceDate(d)}</p>
    <section class="card flush"><ul class="list">${list.map(x => `<li data-tx="${x.id}">
      <span class="qi ${x.type === 'Income' ? 'pos' : x.type === 'Transfer' ? '' : 'neg'}">${x.type === 'Income' ? '↘' : x.type === 'Transfer' ? '⇄' : '↗'}</span>
      <div class="grow"><b>${esc(x.description || C.categoryOf(x))}</b><span class="muted small">${esc(C.categoryOf(x))}${x.type === 'Transfer' ? ` · ${esc(accName(x.account_id))} → ${esc(accName(x.to_account_id))}` : x.account_id ? ' · ' + esc(accName(x.account_id)) : ''}${x.source === 'Recurring' ? ' · ↻' : ''}</span></div>
      <b class="${x.type === 'Income' ? 'pos' : ''}">${x.type === 'Income' ? '+' : x.type === 'Expense' ? '−' : ''}${inr(x.amount, { full: true }).replace('−', '')}</b></li>`).join('')}</ul></section>`).join('')
    : `<section class="card"><p class="muted">No ${state.type === 'All' ? 'entries' : state.type.toLowerCase() + ' entries'} in ${esc(monthLabel(state.month))}. Tap + to add one.</p></section>`}
  <button class="fab" data-add aria-label="Add entry">+</button>`;

  root.onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.type) { state.type = b.dataset.type; render(root, {}); }
    if (b?.dataset.m) { state.month = C.addMonths(state.month, Number(b.dataset.m)); render(root, {}); }
    if (b?.hasAttribute('data-add')) openTxForm(null, { type: state.type === 'All' ? 'Expense' : state.type });
    const tx = e.target.closest('[data-tx]')?.dataset.tx;
    if (tx) openTxForm(S.get('Transactions', tx));
  };
  const s = root.querySelector('.search');
  s.oninput = () => { state.q = s.value; const pos = s.selectionStart; render(root, {}); const n = root.querySelector('.search'); n.focus(); n.setSelectionRange(pos, pos); };
}
