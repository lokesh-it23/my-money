// Money: Transactions · Budget · Insights · Recurring
import * as S from '../store.js';
import * as C from '../calc.js';
import { FREQUENCIES } from '../schema.js';
import { inr, pct, esc, niceDate, monthLabel, sheet, options, formData, toast, confirmBox, bar, PALETTE } from '../ui.js';
import { openTxForm } from './txform.js';

const state = { type: 'All', month: null, q: '', bMonth: null, period: 'Month', from: '', to: '' };

function subnav(active) {
  const tabs = [['', 'Transactions'], ['budget', 'Budget'], ['insights', 'Insights'], ['recurring', 'Recurring'], ['settings', 'Settings']];
  return `<nav class="subnav">${tabs.map(([k, l]) => `<a href="#/money${k ? '/' + k : ''}" class="${k === active ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
}

export function render(root, { sub }) {
  if (sub === 'settings') return import('./more.js').then(m => m.renderMoneySettings(root));
  ({ '': transactions, budget, insights, recurring })[sub || '']?.(root);
}

// ── Review & generate due recurring entries ─────────────────────────
export function dueBanner() {
  const due = C.pendingRecurring();
  return due.length ? `<div class="banner-due"><span>↻ ${due.length} recurring entr${due.length > 1 ? 'ies' : 'y'} pending</span><button class="btn small" data-review>Review &amp; generate</button></div>` : '';
}
export function reviewRecurring() {
  const due = C.pendingRecurring().sort((a, b) => a.date.localeCompare(b.date));
  if (!due.length) return toast('Nothing due');
  const acc = id => S.get('Accounts', id)?.name || '';
  sheet('Review & generate', `<p class="hint">Untick anything you didn't pay. Change an amount for this time only.</p>
    <form id="rv"><ul class="list">${due.map((d, i) => `<li><label class="check"><input type="checkbox" name="on${i}" checked></label>
      <div class="grow"><b>${esc(d.r.description)}</b><span class="muted small">${niceDate(d.date)} · ${esc(d.r.category)}${d.r.account_id ? ' · ' + esc(acc(d.r.account_id)) : ''}</span></div>
      <input class="amt" name="amt${i}" type="number" step="any" value="${d.r.amount}" aria-label="Amount"></li>`).join('')}</ul>
    <button class="btn full">Create entries</button></form>`, { onMount(el, close) {
    el.querySelector('#rv').onsubmit = e => {
      e.preventDefault();
      const f = e.target; let n = 0; const last = {};
      due.forEach((d, i) => {
        last[d.r.id] = d.date > (last[d.r.id] || '') ? d.date : last[d.r.id];
        if (!f[`on${i}`].checked) return;
        const amt = Number(f[`amt${i}`].value) || 0;
        S.add('Transactions', { date: d.date, type: d.r.type, category: d.r.category, description: d.r.description, amount: amt, account_id: d.r.account_id,
          source: 'Recurring', recurring_id: d.r.id, tags: d.r.tags });
        if (d.r.asset_id && d.r.category === 'Investment') { const a = S.get('Assets', d.r.asset_id);
          if (a) S.update('Assets', a.id, { invested: (Number(a.invested) || 0) + amt, current_value: (Number(a.current_value) || 0) + amt }); }
        n++;
      });
      for (const [id, date] of Object.entries(last)) S.update('Recurring', id, { last_generated: date });
      close(); toast(`${n} entr${n === 1 ? 'y' : 'ies'} added`);
    };
  } });
}

// ── Transactions ────────────────────────────────────────────────────
function transactions(root) {
  state.month = state.month || C.ym();
  const [from, to] = C.monthRange(state.month);
  const q = state.q.toLowerCase();
  const all = C.txInRange(from, to, { includeExcluded: true });
  const txs = all.filter(t => state.type === 'All' || t.type === state.type)
    .filter(t => !q || `${t.description} ${C.categoryOf(t)} ${t.tags} ${t.notes} ${t.amount}`.toLowerCase().includes(q))
    .sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at));
  const tot = C.totals(C.txInRange(from, to));
  const byDay = {}; txs.forEach(t => (byDay[t.date] ||= []).push(t));
  const accName = id => S.get('Accounts', id)?.name || '';
  root.innerHTML = `
  <div class="row between"><h1>Transactions</h1><span class="muted small">${S.all('Transactions').length} entries</span></div>
  ${subnav('')}${dueBanner()}
  <div class="seg small">${['Expense', 'Income', 'Transfer', 'All'].map(x => `<button data-type="${x}" class="${state.type === x ? 'on' : ''}">${x}</button>`).join('')}</div>
  <div class="row between gap">
    <div class="month-nav"><button data-m="-1" aria-label="Previous month">‹</button><span>${esc(monthLabel(state.month))}</span><button data-m="1" aria-label="Next month">›</button></div>
    <input class="search" type="search" placeholder="Search…" value="${esc(state.q)}" aria-label="Search">
  </div>
  <section class="card grid3 tight"><div><p class="eyebrow">In</p><b class="pos">${inr(tot.income)}</b></div>
    <div><p class="eyebrow">Out</p><b class="neg">${inr(tot.spending)}</b></div><div><p class="eyebrow">Invested</p><b>${inr(tot.invested)}</b></div></section>
  ${Object.keys(byDay).length ? Object.entries(byDay).map(([d, list]) => `<p class="eyebrow pad">${niceDate(d)}</p>
    <section class="card flush"><ul class="list">${list.map(x => `<li data-tx="${x.id}">
      <span class="qi ${x.type === 'Income' ? 'pos' : x.type === 'Transfer' ? '' : 'neg'}">${x.type === 'Income' ? '↘' : x.type === 'Transfer' ? '⇄' : '↗'}</span>
      <div class="grow"><b>${esc(x.description || C.categoryOf(x))}</b><span class="muted small">${esc(C.categoryOf(x))}${x.type === 'Transfer' ? ` · ${esc(accName(x.account_id))} → ${esc(accName(x.to_account_id))}` : x.account_id ? ' · ' + esc(accName(x.account_id)) : ''}${x.source === 'Recurring' ? ' · ↻' : ''}${x.exclude_reports ? ' · left out of reports' : ''}</span></div>
      <b class="${x.type === 'Income' ? 'pos' : ''}">${x.type === 'Income' ? '+' : x.type === 'Expense' ? '−' : ''}${inr(x.amount, { full: true }).replace('−', '')}</b></li>`).join('')}</ul></section>`).join('')
    : `<section class="card"><p class="muted">No ${state.type === 'All' ? 'entries' : state.type.toLowerCase() + ' entries'} in ${esc(monthLabel(state.month))}. Tap + to add one.</p></section>`}
  <button class="fab" data-add aria-label="Add entry">+</button>`;
  root.onclick = e => {
    const b = e.target.closest('button');
    if (b?.dataset.type) { state.type = b.dataset.type; transactions(root); }
    if (b?.dataset.m) { state.month = C.addMonths(state.month, Number(b.dataset.m)); transactions(root); }
    if (b?.hasAttribute('data-add')) openTxForm(null, { type: state.type === 'All' ? 'Expense' : state.type });
    if (b?.hasAttribute('data-review')) reviewRecurring();
    const tx = e.target.closest('[data-tx]')?.dataset.tx; if (tx) openTxForm(S.get('Transactions', tx));
  };
  const s = root.querySelector('.search');
  s.oninput = () => { state.q = s.value; const pos = s.selectionStart; transactions(root); const n = root.querySelector('.search'); n.focus(); n.setSelectionRange(pos, pos); };
}

// ── Budget ──────────────────────────────────────────────────────────
function budget(root) {
  state.bMonth = state.bMonth || C.ym();
  const m = state.bMonth;
  const cats = S.categories('expense').filter(c => !c.exempt && !c.hidden).map(c => c.name);
  const plan = Object.fromEntries(S.all('Budgets').filter(b => b.month === m).map(b => [b.category, Number(b.amount) || 0]));
  const spent = Object.fromEntries(C.spendByCategory(C.txInRange(...C.monthRange(m))));
  const planned = Object.entries(plan).filter(([, v]) => v > 0);
  const totalPlan = planned.reduce((s, [, v]) => s + v, 0), totalSpent = planned.reduce((s, [c]) => s + (spent[c] || 0), 0);
  const unplanned = Object.entries(spent).filter(([c]) => !plan[c]);
  root.innerHTML = `<h1>Budget</h1><p class="muted">Plan your month, then watch how it goes</p>${subnav('budget')}
  <div class="month-nav" style="width:max-content"><button data-m="-1" aria-label="Previous month">‹</button><span>${esc(monthLabel(m))}</span><button data-m="1" aria-label="Next month">›</button></div>
  ${planned.length ? `<section class="card"><div class="row between"><div><p class="eyebrow">Spent</p><p class="mid ${totalSpent > totalPlan ? 'neg' : ''}">${inr(totalSpent)}</p></div>
    <div style="text-align:right"><p class="eyebrow">of plan</p><p class="mid">${inr(totalPlan)}</p></div></div>${bar(totalPlan ? totalSpent / totalPlan : 0, totalSpent > totalPlan ? 'var(--neg)' : 'var(--brand)')}
    <p class="small muted">${totalSpent <= totalPlan ? `${inr(totalPlan - totalSpent)} left` : `${inr(totalSpent - totalPlan)} over plan`}</p></section>
  <section class="card">${planned.sort((a, b) => b[1] - a[1]).map(([c, v]) => { const sp = spent[c] || 0;
    return `<div class="kv"><span>${esc(c)}</span><span class="${sp > v ? 'neg' : ''}"><b>${inr(sp)}</b> <span class="muted small">/ ${inr(v)}</span></span></div>${bar(v ? sp / v : 0, sp > v ? 'var(--neg)' : sp > v * 0.85 ? '#d4a20b' : 'var(--brand)')}
      <p class="small muted" style="margin-bottom:6px">${sp > v ? inr(sp - v) + ' over' : inr(v - sp) + ' left'}</p>`; }).join('')}</section>`
  : `<section class="card center"><b>No plan for ${esc(monthLabel(m))} yet</b><p class="muted">Set an amount for each category. Auto-suggest uses your last 3 months.</p></section>`}
  ${unplanned.length ? `<section class="card"><p class="eyebrow">Spending without a budget</p>${unplanned.map(([c, v]) => `<div class="kv small"><span>${esc(c)}</span><span>${inr(v)}</span></div>`).join('')}</section>` : ''}
  <button class="btn full" data-plan>${planned.length ? 'Edit monthly plan' : 'Create monthly plan'}</button>
  <p class="hint">Investment and Credit Card Payment aren't counted as spending (change this under More → Categories).</p>`;
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m) { state.bMonth = C.addMonths(m, Number(b.dataset.m)); budget(root); }
    if (b.hasAttribute('data-plan')) planSheet(m, cats, plan);
  };
}

function planSheet(m, cats, plan) {
  const prev = Object.fromEntries(S.all('Budgets').filter(b => b.month === C.addMonths(m, -1)).map(b => [b.category, b.amount]));
  const avg = {};
  for (let k = 1; k <= 3; k++) for (const [c, v] of C.spendByCategory(C.txInRange(...C.monthRange(C.addMonths(m, -k))))) avg[c] = (avg[c] || 0) + v / 3;
  sheet(`Monthly plan · ${monthLabel(m)}`, `<div class="row gap"><button class="btn small ghost" data-fill="auto">Auto-suggest</button><button class="btn small ghost" data-fill="copy">Copy from last month</button></div>
    <form class="form" id="bp">${cats.map(c => `<label class="row between gap"><span class="grow">${esc(c)}${avg[c] ? `<span class="hint" style="display:block">avg ${inr(avg[c])}</span>` : ''}</span>
      <input name="${esc(c)}" type="number" min="0" step="any" value="${plan[c] || ''}" placeholder="0" style="width:120px"></label>`).join('')}
    <p class="hint" id="bp-total"></p><button class="btn full">Save budget</button></form>`, { onMount(el, close) {
    const f = el.querySelector('#bp');
    const total = () => { el.querySelector('#bp-total').textContent = 'Total: ' + inr(cats.reduce((s, c) => s + (Number(f[c].value) || 0), 0), { full: true }); };
    total(); f.oninput = total;
    el.addEventListener('click', e => {
      const k = e.target.dataset.fill; if (!k) return;
      cats.forEach(c => { const v = k === 'auto' ? Math.round((avg[c] || 0) / 100) * 100 : prev[c]; if (v) f[c].value = v; });
      total();
    });
    f.onsubmit = e => {
      e.preventDefault();
      const existing = S.all('Budgets').filter(b => b.month === m);
      cats.forEach(c => {
        const v = Number(f[c].value) || 0, row = existing.find(b => b.category === c);
        if (row && v) S.update('Budgets', row.id, { amount: v }); else if (row && !v) S.remove('Budgets', row.id); else if (v) S.add('Budgets', { month: m, category: c, amount: v });
      });
      close(); toast('Budget saved');
    };
  } });
}

// ── Insights ────────────────────────────────────────────────────────
function periodRange() {
  const m = C.ym();
  switch (state.period) {
    case 'Last Mo': { const p = C.addMonths(m, -1); return [C.monthStart(p), `${p}-31`, 1, monthLabel(p)]; }
    case '12M': return [C.monthStart(C.addMonths(m, -11)), C.today(), 12, 'Last 12 months'];
    case 'YTD': return [`${m.slice(0, 4)}-01-01`, C.today(), Number(m.slice(5)), `Year to date ${m.slice(0, 4)}`];
    case 'Custom': { const f = state.from || C.monthStart(m), t = state.to || C.today();
      const n = Math.max(1, (Number(t.slice(0, 4)) - Number(f.slice(0, 4))) * 12 + Number(t.slice(5, 7)) - Number(f.slice(5, 7)) + 1); return [f, t, n, `${niceDate(f)} – ${niceDate(t)}`]; }
    default: return [C.monthStart(m), C.today(), 1, monthLabel(m)];
  }
}
function insights(root) {
  const [from, to, n, label] = periodRange();
  const txs = C.txInRange(from, to), t = C.totals(txs);
  const exp = C.spendByCategory(txs), inc = C.incomeByCategory(txs.filter(x => x.type === 'Income'));
  const exE = new Set(S.categories('expense').filter(c => c.exempt).map(c => c.name));
  const spends = txs.filter(x => x.type === 'Expense' && !exE.has(C.categoryOf(x)));
  const rec = spends.filter(x => x.source === 'Recurring').reduce((s, x) => s + Number(x.amount), 0);
  const biggest = [...spends].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const life = C.spendByCategory(S.all('Transactions').filter(x => !x.exclude_reports));
  const left = t.income - t.spending - t.invested;
  const lastExp = [...S.all('Transactions')].filter(x => x.type === 'Expense').sort((a, b) => b.date.localeCompare(a.date))[0];
  const recEntries = S.all('Recurring').filter(r => r.active && r.type === 'Expense' && r.category !== 'Investment');
  root.innerHTML = `<h1>Money insights</h1><p class="muted">${esc(label)}${lastExp ? ' · last expense ' + niceDate(lastExp.date) : ''}</p>${subnav('insights')}
  <div class="chips">${['Month', 'Last Mo', '12M', 'YTD', 'Custom'].map(p => `<button data-p="${p}" class="${state.period === p ? 'on' : ''}">${p}</button>`).join('')}</div>
  ${state.period === 'Custom' ? `<div class="grid2 form"><label>From<input type="date" id="cf" value="${state.from || C.monthStart(C.ym())}"></label><label>To<input type="date" id="ct" value="${state.to || C.today()}"></label></div>` : ''}
  <div class="stat-grid">
    <div class="stat"><span class="eyebrow">Total income</span><b class="pos">${inr(t.income)}</b><span class="small muted">${inr(t.income / n)}/mo</span></div>
    <div class="stat"><span class="eyebrow">Total expenses</span><b class="neg">${inr(t.spending)}</b><span class="small muted">${inr(t.spending / n)}/mo</span></div>
    <div class="stat"><span class="eyebrow">Total invested</span><b>${inr(t.invested)}</b><span class="small muted">${inr(t.invested / n)}/mo · ${pct(t.income ? t.invested / t.income : 0)} of income</span></div></div>
  ${t.income ? `<section class="card"><p>${left >= 0 ? `<b>${inr(left)} (${pct(left / t.income)})</b> of income is left over. That's income minus spending and investments, so it's still in your accounts or went somewhere not logged yet. If you invested it, pick "Investment" as the category.`
    : `You spent and invested <b>${inr(-left)}</b> more than you earned in this period.`}</p><p class="small"><b>${pct(t.invested / t.income)}</b> invested this period.</p></section>` : ''}
  <section class="card"><p class="eyebrow">Expenses by category · % of expenses</p>
    ${exp.length ? `<p class="mid">${inr(t.spending)}</p>${exp.map(([c, v], i) => `<div class="kv small"><span><i class="dot" style="background:${PALETTE[i % PALETTE.length]}"></i>${esc(c)}</span><span><b>${pct(v / t.spending)}</b> ${inr(v)}</span></div>${bar(v / t.spending, PALETTE[i % PALETTE.length])}`).join('')}` : '<p class="muted">No spending in this period.</p>'}</section>
  <section class="card"><p class="eyebrow">Income by category · % of income</p>
    ${inc.length ? inc.map(([c, v]) => `<div class="kv small"><span>${esc(c)}</span><span><b>${pct(t.income ? v / t.income : 0)}</b> ${inr(v)}</span></div>${bar(t.income ? v / t.income : 0, 'var(--pos)')}`).join('') : '<p class="muted">No income in this period.</p>'}</section>
  <section class="card"><p class="eyebrow">Recurring vs one-off</p><p class="hint">Recurring counts spends you added from recurring entries (Source = Recurring).</p>
    <div class="split"><span style="flex:${rec};background:#3b6fe0"></span><span style="flex:${Math.max(0, t.spending - rec)};background:var(--muted)"></span></div>
    <div class="stat-grid"><div><b>${inr(rec)}</b><span class="small muted"> ${pct(t.spending ? rec / t.spending : 0)} recurring · ${inr(rec / n)}/mo</span></div>
      <div><b>${inr(t.spending - rec)}</b><span class="small muted"> ${pct(t.spending ? (t.spending - rec) / t.spending : 0)} one-off</span></div></div>
    ${recEntries.length ? `<p class="eyebrow pad">From your recurring entries</p>${recEntries.map(r => `<div class="kv small"><span>${esc(r.description)} <span class="muted">· ${esc(r.category)}</span></span><span>${inr(r.amount, { full: true })}</span></div>`).join('')}` : ''}</section>
  <section class="card"><p class="eyebrow">Biggest single expenses</p>${biggest.length ? `<ul class="list">${biggest.map((x, i) => `<li data-tx="${x.id}"><span class="qi">${i + 1}</span><div class="grow"><b>${esc(x.description || C.categoryOf(x))}</b><span class="muted small">${esc(C.categoryOf(x))} · ${niceDate(x.date)}</span></div><b>${inr(x.amount, { full: true })}</b></li>`).join('')}</ul>` : '<p class="muted">None.</p>'}</section>
  <details class="card"><summary><b>Lifetime totals</b> <span class="muted small">Everything since you started, by category</span></summary>
    ${life.map(([c, v]) => `<div class="kv small"><span>${esc(c)}</span><span>${inr(v)}</span></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</details>`;
  root.onclick = e => {
    if (e.target.dataset.p) { state.period = e.target.dataset.p; insights(root); }
    const tx = e.target.closest('[data-tx]')?.dataset.tx; if (tx) openTxForm(S.get('Transactions', tx));
  };
  root.querySelector('#cf')?.addEventListener('change', e => { state.from = e.target.value; insights(root); });
  root.querySelector('#ct')?.addEventListener('change', e => { state.to = e.target.value; insights(root); });
}

// ── Recurring ───────────────────────────────────────────────────────
export function openRecurringForm(existing = null, preset = {}) {
  const r = existing || { type: preset.type || 'Expense', description: preset.description || '', category: preset.category || '', amount: preset.amount || '',
    account_id: preset.account_id || '', frequency: 'Monthly', start_date: preset.date || C.today(), end_date: '', active: true, asset_id: '', tags: '', notes: '' };
  const accounts = C.activeAccounts().map(a => [a.id, a.name]);
  const holdings = C.activeAssets().filter(a => ['PPF', 'EPF / VPF', 'NPS', 'SSY', 'Recurring Deposit', 'Equity Mutual Fund', 'Debt Mutual Fund'].includes(a.asset_type)).map(a => [a.id, a.name]);
  sheet(existing ? 'Edit recurring entry' : 'New recurring entry', `<form id="rf" class="form">
    <div class="seg">${['Expense', 'Income'].map(x => `<label><input type="radio" name="type" value="${x}" ${r.type === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div>
    <div class="grid2"><label>Amount<input name="amount" type="number" step="any" value="${esc(r.amount)}" required></label>
      <label>Frequency<select name="frequency">${options(FREQUENCIES, r.frequency)}</select></label></div>
    <label>Description<input name="description" value="${esc(r.description)}" required placeholder="e.g. Rent, Salary, Netflix"></label>
    <label>Category<select name="category" id="rf-cat"></select></label>
    <label>Account (optional)<select name="account_id">${options(accounts, r.account_id, { blank: 'None' })}</select></label>
    <div class="grid2"><label>Start date (first due)<input name="start_date" type="date" value="${esc(r.start_date)}" required></label>
      <label>End date (optional)<input name="end_date" type="date" value="${esc(r.end_date)}"></label></div>
    <label id="rf-hold">Adds to holding (Investment only)<select name="asset_id">${options(holdings, r.asset_id, { blank: 'None' })}</select></label>
    <div class="row gap">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : ''}<button class="btn grow">Save</button></div></form>`, { onMount(el, close) {
    const f = el.querySelector('#rf'), cat = f.querySelector('#rf-cat');
    const fill = () => { cat.innerHTML = options(S.categories(f.type.value === 'Income' ? 'income' : 'expense').filter(c => !c.hidden).map(c => c.name), r.category);
      el.querySelector('#rf-hold').hidden = !(f.type.value === 'Expense' && cat.value === 'Investment'); };
    fill(); f.onchange = e => { if (e.target.name === 'type') r.category = ''; fill(); };
    f.onsubmit = e => { e.preventDefault(); const d = formData(f); d.amount = Number(d.amount);
      if (d.category !== 'Investment') d.asset_id = '';
      if (existing) S.update('Recurring', existing.id, d);
      else S.add('Recurring', { ...d, active: true, last_generated: preset.generatedThrough || '' });
      close(); toast('Saved'); };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('Delete this recurring entry? Entries already added stay.')) { S.remove('Recurring', existing.id); close(); } });
  } });
}

function recurring(root) {
  const list = S.all('Recurring');
  const mIn = list.filter(r => r.active && r.type === 'Income').reduce((s, r) => s + C.monthlyEquivalent(r), 0);
  const mOut = list.filter(r => r.active && r.type === 'Expense').reduce((s, r) => s + C.monthlyEquivalent(r), 0);
  root.innerHTML = `<h1>Recurring payments</h1><p class="muted">Rent, salary and bills that repeat. You confirm each one when it's due.</p>${subnav('recurring')}${dueBanner()}
  <section class="card stat-grid"><div><p class="eyebrow">Monthly in</p><p class="mid pos">${inr(mIn)}</p></div><div><p class="eyebrow">Monthly out</p><p class="mid neg">${inr(mOut)}</p></div>
    <div><p class="eyebrow">Active</p><p class="mid">${list.filter(r => r.active).length} of ${list.length}</p></div></section>
  ${list.length ? `<section class="card flush"><ul class="list">${list.map(r => { const nx = C.nextDue(r), due = C.dueDates(r).length;
    return `<li data-rec="${r.id}"><span class="qi ${r.type === 'Income' ? 'pos' : 'neg'}">↻</span><div class="grow ${r.active ? '' : 'muted'}"><b>${esc(r.description)}</b>
      <span class="muted small">${esc(r.frequency)} · ${esc(r.category)}${r.active ? (due ? ` · <span class="neg">${due} due</span>` : nx ? ' · next ' + niceDate(nx) : '') : ' · paused'}</span></div>
      <div style="text-align:right"><b>${inr(r.amount, { full: true })}</b><button class="link small" data-toggle="${r.id}" style="display:block;margin-left:auto">${r.active ? 'Pause' : 'Resume'}</button></div></li>`; }).join('')}</ul></section>`
    : `<section class="card center"><p class="muted">No recurring entries yet. Add rent, salary or a subscription once, then confirm it each time it falls due.</p></section>`}
  <button class="btn full" data-add>+ Add recurring entry</button>`;
  root.onclick = e => {
    const t = e.target.dataset.toggle;
    if (t) { e.stopPropagation(); const r = S.get('Recurring', t); S.update('Recurring', t, { active: !r.active }); return; }
    if (e.target.closest('[data-review]')) return reviewRecurring();
    if (e.target.closest('[data-add]')) return openRecurringForm();
    const id = e.target.closest('[data-rec]')?.dataset.rec; if (id) openRecurringForm(S.get('Recurring', id));
  };
}
