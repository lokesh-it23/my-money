import * as S from '../store.js';
import * as C from '../calc.js';
import { inr, pct, esc, niceDate, sparkline, bar, toast, monthLabel } from '../ui.js';
import { openTxForm } from './txform.js';
import { dueBanner, reviewRecurring } from './money.js';
import { goalCard } from './goals.js';
import { openAssetDetail } from './assets.js';

const ui = { invOpen: false, goalsOpen: true, cls: 'All' };

const CLASS_COLORS = { 'Equity': '#3b6fe0', 'Debt': '#0f9d8a', 'Real Estate': '#e2672a', 'Commodities': '#d4a20b', 'Cash & Savings': '#57606a',
  'Crypto': '#8e44ad', 'Alternatives': '#c2185b', 'Other': '#95a5a6' };

export function takeSnapshot() {
  const w = C.wealth();
  const existing = S.all('Snapshots').find(s => s.date === C.today());
  const round = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
  const row = { date: C.today(), net_worth: Math.round(w.netWorth), total_assets: Math.round(w.assets), total_liabilities: Math.round(w.liabilities),
    breakdown: JSON.stringify({ assets: round(w.byClass), liabilities: round(w.byLiab) }), note: existing?.note || '' };
  if (existing) S.update('Snapshots', existing.id, row); else S.add('Snapshots', row);
  toast(`Snapshot saved: ${inr(w.netWorth)}`);
}

function onboarding() {
  const hasAny = S.all('Accounts').length + S.all('Assets').length + S.all('Liabilities').length + S.all('Transactions').length;
  if (hasAny) return '';
  return `<section class="card onboard">
    <p class="eyebrow">Welcome</p><h2>Know your net worth, then watch it grow.</h2>
    <ol class="steps">
      <li><b>Add what you own or owe</b><span class="muted">Accounts, investments, property, loans.</span>
        <div class="row gap wrap"><a class="chip" href="#/accounts?new=1">+ Account</a><a class="chip" href="#/wealth?new=asset">+ Asset</a><a class="chip" href="#/wealth?new=liability">+ Liability</a></div></li>
      <li><b>Take your first snapshot</b><span class="muted">Anchors today's net worth so it can be charted over time.</span>
        <div class="row gap"><button class="chip" data-act="snap">+ Take snapshot</button></div></li>
      <li><b>Track money in / out</b> <span class="tag">Optional</span><span class="muted">See where each month is going.</span>
        <div class="row gap"><button class="chip" data-act="income">+ Income</button><button class="chip" data-act="expense">+ Expense</button></div></li>
    </ol></section>`;
}

export function render(root) {
  const w = C.wealth();
  const snaps = C.snapshots();
  const last = [...snaps].reverse().find(s => s.date < C.today()) || null;
  const change = last ? w.netWorth - last.net_worth : null;
  const series = [...snaps.map(s => s.net_worth), ...(snaps.at(-1)?.date === C.today() ? [] : [w.netWorth])];
  const m = C.ym();
  const t = C.totals(C.txInRange(...C.monthRange(m)));
  const budgets = S.all('Budgets').filter(b => b.month === m);
  const budgetTotal = budgets.reduce((a, b) => a + (Number(b.amount) || 0), 0);
  const recent = [...S.all('Transactions')].sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at)).slice(0, 5);
  const accName = id => S.get('Accounts', id)?.name || '';
  const assetShare = w.assets + w.liabilities ? w.assets / (w.assets + w.liabilities) : 1;
  const maxClass = Math.max(1, ...Object.values(w.byClass));
  const maxLiab = Math.max(1, ...Object.values(w.byLiab));
  const inv = C.investments();
  const goals = S.all('Goals');
  const top = C.spendByCategory(C.txInRange(...C.monthRange(m))).slice(0, 5);
  const maxTop = Math.max(1, ...top.map(x => x[1]));

  root.innerHTML = `
  ${onboarding()}${dueBanner()}
  <section class="card">
    <div class="row between"><p class="eyebrow">Net worth · ₹ INR</p><p class="muted small">as of ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p></div>
    <p class="big">${inr(w.netWorth)}</p>
    ${change !== null ? `<p class="${change >= 0 ? 'pos' : 'neg'} small">${change >= 0 ? '▲' : '▼'} ${inr(Math.abs(change))} (${pct(last.net_worth ? change / Math.abs(last.net_worth) : 0, 1)}) <span class="muted">vs last snapshot</span></p>` : '<p class="muted small">Take a snapshot to track change over time</p>'}
    ${sparkline(series)}
    <div class="row between small muted"><span>${snaps[0] ? niceDate(snaps[0].date) : ''}</span><button class="link" data-act="snap">Take snapshot</button></div>
  </section>

  <section class="card">
    <div class="row between"><p class="eyebrow">This month</p><span class="pill">${esc(monthLabel(m))}</span></div>
    <div class="grid3">
      <div><p class="eyebrow">In</p><p class="mid pos">${inr(t.income)}</p></div>
      <div><p class="eyebrow">Out</p><p class="mid neg">${inr(t.spending)}</p>${t.invested ? `<p class="small pos">+ ${inr(t.invested)} invested</p>` : ''}</div>
      <div><p class="eyebrow">Saved</p><p class="mid">${inr(t.saved)}</p></div>
    </div>
    ${budgetTotal ? `<div class="row between small"><span class="muted">Budget used</span><span>${pct(t.spending / budgetTotal)} of ${inr(budgetTotal)}</span></div>${bar(t.spending / budgetTotal, t.spending > budgetTotal ? 'var(--neg)' : 'var(--brand)')}` : ''}
    <div class="row between small links"><a href="#/money/budget">Set a budget →</a><a href="#/money/recurring">Recurring →</a><a href="#/money/insights">Insights →</a></div>
  </section>

  <p class="eyebrow pad">Quick add</p>
  <div class="quick">
    <button data-act="expense"><span class="qi neg">↗</span>Expense</button>
    <button data-act="income"><span class="qi pos">↘</span>Income</button>
    <a href="#/wealth?new=asset"><span class="qi">◈</span>Asset</a>
    <button data-act="snap"><span class="qi">◉</span>Snapshot</button>
  </div>

  <section class="card">
    <div class="row between"><p class="eyebrow">Recent activity</p><a class="small" href="#/money">All →</a></div>
    ${recent.length ? `<ul class="list">${recent.map(x => `<li data-tx="${x.id}">
      <span class="qi ${x.type === 'Income' ? 'pos' : x.type === 'Transfer' ? '' : 'neg'}">${x.type === 'Income' ? '↘' : x.type === 'Transfer' ? '⇄' : '↗'}</span>
      <div class="grow"><b>${esc(x.description || C.categoryOf(x))}</b><span class="muted small">${niceDate(x.date)} · ${esc(C.categoryOf(x))}${x.account_id ? ' · ' + esc(accName(x.account_id)) : ''}</span></div>
      <b class="${x.type === 'Income' ? 'pos' : ''}">${x.type === 'Income' ? '+' : x.type === 'Expense' ? '−' : ''}${inr(x.amount).replace('−', '')}</b></li>`).join('')}</ul>` : '<p class="muted small">No entries yet.</p>'}
  </section>

  ${top.length ? `<section class="card"><p class="eyebrow">Top spending this month</p>
    ${top.map(([c, v]) => { const b = budgets.find(x => x.category === c); const lim = b ? Number(b.amount) : 0;
      return `<div class="kv"><span>${esc(c)}</span><b class="${lim && v > lim ? 'neg' : ''}">${inr(v)}${lim ? `<span class="muted small"> / ${inr(lim)}</span>` : ''}</b></div>${bar(lim ? v / Math.max(lim, v) : v / maxTop, lim && v > lim ? 'var(--neg)' : 'var(--brand)')}`; }).join('')}
  </section>` : ''}

  <section class="card">
    <p class="eyebrow">Wealth</p>
    <div class="split"><span style="flex:${assetShare}"></span><span class="neg-bg" style="flex:${1 - assetShare}"></span></div>
    <div class="row between small"><span class="pos">${pct(assetShare)} assets</span><span class="neg">${pct(1 - assetShare)} liabilities</span></div>
    <div class="two-col">
      <div class="sub-card pos-tint"><div class="row between"><b class="small">ASSETS</b><b class="pos">${inr(w.assets)}</b></div>
        ${Object.entries(w.byClass).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
          `<div class="kv small"><span><i class="dot" style="background:${CLASS_COLORS[k] || '#999'}"></i>${esc(k)}</span><span>${inr(v)}</span></div>${bar(v / maxClass, CLASS_COLORS[k])}`).join('') || '<p class="muted small">No assets yet</p>'}
      </div>
      <div class="sub-card neg-tint"><div class="row between"><b class="small">LIABILITIES</b><b class="neg">${inr(w.liabilities)}</b></div>
        ${Object.entries(w.byLiab).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
          `<div class="kv small"><span><i class="dot" style="background:var(--neg)"></i>${esc(k)}</span><span>${inr(v)}</span></div>${bar(v / maxLiab, 'var(--neg)')}`).join('') || '<p class="muted small">No liabilities</p>'}
      </div>
    </div>
    <div class="row gap small links"><a href="#/accounts">Accounts →</a><a href="#/wealth">All assets →</a><a href="#/wealth?tab=liabilities">All liabilities →</a></div>
  </section>

  <section class="card">
    <button class="row between collapse" data-toggle="inv"><b>${ui.invOpen ? '▾' : '▸'} 📈 Investments</b><span class="${inv.gain >= 0 ? 'pos' : 'neg'}"><b>${inr(inv.gain, { sign: true })}</b> ${pct(inv.pct, 1)}</span></button>
    ${ui.invOpen ? (() => { const hold = C.activeAssets().filter(a => a.asset_type !== 'Loan Given'); const cls = [...new Set(hold.map(a => a.category))];
      const shown = hold.filter(a => ui.cls === 'All' || a.category === ui.cls).sort((a, b) => C.assetValue(b) - C.assetValue(a)).slice(0, 6);
      return `<div class="sub-card pos-tint" style="margin-top:10px"><div class="row between"><span class="eyebrow">Performance</span><a class="small" href="#/wealth?tab=insights">Details →</a></div>
        <p class="mid ${inv.gain >= 0 ? 'pos' : 'neg'}">${inr(inv.gain, { sign: true })} (${pct(inv.pct, 1)})</p>
        <div class="grid2 small"><div><span class="eyebrow">Invested</span><br><b>${inr(inv.invested)}</b></div><div><span class="eyebrow">Current value</span><br><b>${inr(inv.value)}</b></div></div></div>
        <div class="row between" style="margin-top:10px"><span class="eyebrow">Top holdings</span><a class="small" href="#/wealth">All assets →</a></div>
        <div class="chips">${['All', ...cls].map(c => `<button data-cls="${esc(c)}" class="${ui.cls === c ? 'on' : ''}">${esc(c)}</button>`).join('')}</div>
        <div class="two-col">${shown.map(a => `<div class="sub-card" style="border:1px solid var(--line)" data-asset="${a.id}"><span class="small">${esc(a.name)}</span><br><b>${inr(C.assetValue(a))}</b><br><span class="tag">${esc(a.asset_type)}</span></div>`).join('')}</div>`; })() : ''}
  </section>
  <section class="card">
    <button class="row between collapse" data-toggle="goals"><b>${ui.goalsOpen ? '▾' : '▸'} ◎ Goals <span class="tag">${goals.length}</span></b>${(() => { const off = goals.filter(g => C.goalStatus(g).status === 'Off track').length; return goals.length ? `<span class="status ${off ? 'warn' : 'ok'}">${off ? off + ' OFF-TRACK' : 'ON TRACK'}</span>` : ''; })()}</button>
    ${ui.goalsOpen ? (goals.length ? `<ul class="list">${goals.slice(0, 4).map(goalCard).join('')}</ul><a class="small" href="#/more/goals">Manage →</a>` : '<p class="muted small">No goals yet. <a href="#/more/goals">Create one →</a></p>') : ''}
  </section>`;
  root.onclick = e => {
    const tg = e.target.closest('[data-toggle]')?.dataset.toggle;
    if (tg === 'inv') { ui.invOpen = !ui.invOpen; return render(root); }
    if (tg === 'goals') { ui.goalsOpen = !ui.goalsOpen; return render(root); }
    const cl = e.target.closest('[data-cls]')?.dataset.cls; if (cl) { ui.cls = cl; return render(root); }
    if (e.target.closest('[data-review]')) return reviewRecurring();
    const as = e.target.closest('[data-asset]')?.dataset.asset; if (as) return openAssetDetail(as);
    const gl = e.target.closest('[data-goal]')?.dataset.goal; if (gl) { location.hash = '#/more/goals'; return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'expense') openTxForm(null, { type: 'Expense' });
    if (act === 'income') openTxForm(null, { type: 'Income' });
    if (act === 'snap') takeSnapshot();
    const tx = e.target.closest('[data-tx]')?.dataset.tx;
    if (tx) openTxForm(S.get('Transactions', tx));
  };
}
