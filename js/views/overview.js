import * as P from '../prefs.js';
import { nav } from '../nav.js';
import * as S from '../store.js';
import * as D from './dash.js';
import * as PL from './planner.js';
import * as C from '../calc.js';
import { inr, pct, esc, niceDate, sparkline, bar, toast, monthLabel } from '../ui.js';
import { icon } from '../icons.js';
import { lucide } from '../caticons.js';
import { openTxForm } from './txform.js';
import { dueBanner, reviewRecurring } from './money.js';

import { openAssetDetail } from './assets.js';

const ui = { wealthOpen: true, invOpen: true, goalsOpen: true, cls: 'All' };

const CLASS_COLORS = { 'Equity': '#3b6fe0', 'Debt': '#0f9d8a', 'Real Estate': '#e2672a', 'Commodities': '#d4a20b', 'Cash & Savings': '#57606a',
  'Crypto': '#8e44ad', 'Alternatives': '#c2185b', 'Other': '#95a5a6' };

/** Data-quality nudges shown under Recent activity, like "Assign 1 expense to an account". */
export function quickFixes() {
  const d = P.dismissedSet(), out = [];
  const noAcc = S.all('Transactions').filter(t => t.type !== 'Transfer' && !t.account_id && t.date >= C.addMonths(C.ym(), -2) + '-01' && t.source !== 'Import');
  if (noAcc.length) out.push({ k: `fix:noacc:${noAcc.length}`, t: `Assign ${noAcc.length} ${noAcc.length === 1 ? 'entry' : 'entries'} to an account`, d: `${noAcc.length === 1 ? 'One entry' : noAcc.length + ' entries'} from the last 3 months ${noAcc.length === 1 ? "isn't" : "aren't"} linked to an account, so balances may be off.`, h: '#/money?noacc=1' });
  const unc = S.all('Transactions').filter(t => t.type !== 'Transfer' && C.categoryOf(t) === 'Uncategorised');
  if (unc.length) out.push({ k: `fix:unc:${unc.length}`, t: `Categorise ${unc.length} ${unc.length === 1 ? 'entry' : 'entries'}`, d: 'Uncategorised entries make budgets and insights less accurate.', h: '#/money?type=All&category=Uncategorised' });
  const terms = C.activeLiabilities().filter(l => !C.loanTerms(l));
  if (terms.length) out.push({ k: `fix:terms:${terms.map(l => l.id).join('')}`, t: `Add loan terms for ${terms[0].name}${terms.length > 1 ? ` and ${terms.length - 1} more` : ''}`, d: 'Principal, rate, start and due date unlock the payoff chart and schedule.', h: `#/wealth/loan/${terms[0].id}` });
  const stale = C.activeAssets().filter(a => !a.ticker && !['Bank FD', 'Corporate FD', 'Recurring Deposit', 'Loan Given'].includes(a.asset_type) && a.updated_at && (Date.now() - new Date(a.updated_at)) / 864e5 > 90);
  if (stale.length) out.push({ k: `fix:stale:${stale.length}`, t: `Update the value of ${stale.length} holding${stale.length === 1 ? '' : 's'}`, d: "Their value hasn't changed in over 3 months.", h: '#/wealth' });
  return out.filter(f => !d.has(f.k)).slice(0, 3);
}

function asOfPop(btn) {
  document.querySelector('.asof-pop')?.remove();
  const at = Number(localStorage.getItem('mm_px_at') || 0), mins = at ? Math.round((Date.now() - at) / 6e4) : null;
  const p = document.createElement('div'); p.className = 'asof-pop';
  p.innerHTML = `<p>Values use the latest prices saved to your assets. Funds, stocks, crypto and currencies refresh automatically every few hours${mins != null ? ` (last ${mins < 60 ? mins + 'm' : Math.round(mins / 60) + 'h'} ago)` : ''}.</p><button class="link small" data-px>Refresh now</button>`;
  document.body.appendChild(p);
  const r = btn.getBoundingClientRect(); p.style.top = r.bottom + 6 + 'px'; p.style.right = Math.max(8, innerWidth - r.right) + 'px'; btn.classList.add('on');
  const close = () => { p.remove(); btn.classList.remove('on'); document.removeEventListener('pointerdown', out, true); };
  const out = e => { if (!p.contains(e.target) && e.target !== btn) close(); };
  setTimeout(() => document.addEventListener('pointerdown', out, true)); addEventListener('mm:route', close, { once: true });
  p.querySelector('[data-px]').onclick = async () => { p.querySelector('[data-px]').textContent = 'Refreshing…'; const PX = await import('../prices.js'); const res = await PX.refreshAll({ force: true }); close(); toast(res?.stocksSkipped ? 'Fund, crypto and FX prices refreshed' : 'Prices refreshed'); };
}

/** Everything that changed lately: transactions, trades, new holdings and loans, snapshots. */
export function activity(n = 5) {
  const amt = (v, sign = '') => sign + inr(Math.abs(Number(v) || 0)).replace('−', '');
  const ev = [];
  for (const t of S.all('Transactions')) ev.push({ date: t.date, at: t.created_at || '', title: t.description || C.categoryOf(t), kind: t.type === 'Transfer' ? `${S.get('Accounts', t.account_id)?.name || ''} → ${S.get('Accounts', t.to_account_id)?.name || ''}` : S.get('Accounts', t.account_id)?.name || '',
    ic: icon(t.type === 'Income' ? 'down' : t.type === 'Transfer' ? 'swap' : 'up', 'icon-svg i16'), tone: t.type === 'Income' ? 'pos' : t.type === 'Expense' ? 'neg' : 'muted', amt: amt(t.amount, t.type === 'Income' ? '+' : t.type === 'Expense' ? '−' : ''), attr: `data-tx="${t.id}"` });
  for (const tr of S.all('Trades')) { if (tr.note === 'Opening position' || tr.tx_id) continue; const a = S.get('Assets', tr.asset_id); if (!a) continue;
    const k = { buy: a.asset_type === 'Loan Given' ? 'Lent more' : 'Bought', sell: 'Sold', repay: 'Repayment received', dividend: 'Dividend' }[tr.kind] || tr.kind;
    ev.push({ date: tr.date, at: tr.created_at || '', title: `${k} · ${a.name}`, kind: Number(tr.units) ? `${Number(tr.units).toLocaleString('en-IN', { maximumFractionDigits: 4 })} units` : 'Trade',
      ic: icon(tr.kind === 'buy' ? 'trend' : 'down', 'icon-svg i16'), tone: tr.kind === 'buy' ? 'blue' : 'pos', amt: amt(tr.amount), attr: `data-asset="${a.id}"` }); }
  for (const a of S.all('Assets')) ev.push({ date: (a.created_at || a.bought_on || '').slice(0, 10), at: a.created_at || '', title: `Added ${a.name}`, kind: a.asset_type || 'Asset',
    ic: icon('plus', 'icon-svg i16'), tone: 'blue', amt: amt(C.assetValue(a)), attr: `data-asset="${a.id}"` });
  for (const l of S.all('Liabilities')) ev.push({ date: (l.created_at || l.start_date || '').slice(0, 10), at: l.created_at || '', title: `Added ${l.name}`, kind: l.type || 'Liability',
    ic: icon('landmark', 'icon-svg i16'), tone: 'neg', amt: amt(l.outstanding), attr: `data-loan="${l.id}"` });
  for (const sn of S.all('Snapshots')) ev.push({ date: sn.date, at: sn.created_at || '', title: sn.note ? `Snapshot · ${sn.note}` : 'Net worth snapshot', kind: 'Snapshot',
    ic: icon('camera', 'icon-svg i16'), tone: 'muted', amt: inr(sn.net_worth), attr: 'data-snapshot' });
  return ev.filter(e => e.date).sort((x, y) => (y.date + y.at).localeCompare(x.date + x.at)).slice(0, n);
}

export function takeSnapshot(note = null, { silent = false } = {}) {
  const w = C.wealth();
  const existing = S.all('Snapshots').find(s => s.date === C.today());
  const round = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
  const items = [...C.activeAssets().map(a => ({ k: 'a', c: a.category || 'Other', n: a.name, v: Math.round(C.assetValue(a)) })),
    ...C.activeAccounts().map(a => ({ k: C.accountBalance(a) >= 0 ? 'a' : 'l', c: C.accountBalance(a) >= 0 ? 'Cash & Savings' : 'Credit Card', n: a.name, v: Math.round(Math.abs(C.accountBalance(a) * C.fxRate(a.currency))) })).filter(x => x.v),
    ...C.activeLiabilities().map(l => ({ k: 'l', c: l.type || 'Other', n: l.name, v: Math.round(Number(l.outstanding) || 0) }))];
  const row = { date: C.today(), net_worth: Math.round(w.netWorth), total_assets: Math.round(w.assets), total_liabilities: Math.round(w.liabilities),
    breakdown: JSON.stringify({ assets: round(w.byClass), liabilities: round(w.byLiab), items }), note: note ?? existing?.note ?? '' };
  if (existing) S.update('Snapshots', existing.id, row); else S.add('Snapshots', row);
  if (!silent) toast(`Snapshot saved: ${inr(w.netWorth)}`);
}

function onboarding() {
  const hasAny = S.all('Accounts').length + S.all('Assets').length + S.all('Liabilities').length + S.all('Transactions').length;
  if (hasAny) return '';
  const snapOk = S.all('Accounts').length + S.all('Assets').length + S.all('Liabilities').length > 0;
  return `<section class="card onboard">
    <p class="eyebrow">Welcome to Finora</p><h2>Know your net worth, then watch it grow.</h2>
    <p class="muted">Three quick steps to your first dashboard.</p>
    <ol class="steps">
      <li><span class="n">1</span><div><b>Add what you own or owe</b><p>Accounts, investments, property, loans — anything that's part of your net worth.</p>
        <div class="row gap wrap"><a class="chip" href="#/accounts?new=1">${icon('plus', 'icon-svg i14')} Account</a><a class="chip" href="#/wealth?new=asset">${icon('plus', 'icon-svg i14')} Asset</a><a class="chip" href="#/wealth?new=liability">${icon('plus', 'icon-svg i14')} Liability</a></div></div></li>
      <li style="opacity:${snapOk ? 1 : .5}"><span class="n">2</span><div><b>Take your first snapshot</b><p>Anchors today's net worth so we can chart it over time.</p>
        <button class="chip" data-act="snap">${icon('camera', 'icon-svg i14')} Take snapshot</button></div></li>
      <li><span class="n">3</span><div><b>Track money in / out</b> <span class="micro">Optional</span><p>See where each month is going. Skip this for now if you only care about net worth.</p>
        <div class="row gap"><button class="chip" data-act="income">${icon('plus', 'icon-svg i14')} Income</button><button class="chip" data-act="expense">${icon('plus', 'icon-svg i14')} Expense</button></div></div></li>
    </ol></section>`;
}

const TYPE_TONE = { 'Equity': ['var(--pos-weak)', 'var(--brand)'], 'Debt': ['var(--blue-weak)', 'var(--blue)'], 'Real Estate': ['color-mix(in srgb, #7b3f7a 14%, var(--card))', '#9a4f98'],
  'Commodities': ['var(--amber-weak)', 'var(--amber)'], 'Cash & Savings': ['var(--soft)', 'var(--muted)'], 'Crypto': ['color-mix(in srgb, #8e44ad 14%, var(--card))', '#8e44ad'] };
export const typeTag = (cls, label) => { const [bg, fg] = TYPE_TONE[cls] || ['var(--soft)', 'var(--muted)']; return `<span class="type-tag" style="background:${bg};color:${fg}">${esc(label)}</span>`; };
const relTime = (iso, at = '') => {
  if (at && iso === C.today()) { const m = Math.round((Date.now() - new Date(at)) / 6e4); if (m >= 0 && m < 1440) return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`; }
  const d = Math.round((new Date(C.today()) - new Date(iso)) / 864e5); return d <= 0 ? 'Today' : d === 1 ? '1d ago' : d < 30 ? `${d}d ago` : niceDate(iso); };
const secHead = (key, ic, title, right = '') => `<button class="sec-head" data-toggle="${key}">${icon('chev', 'icon-svg i16 chev')}<span class="${ic[1] || 'muted'}">${icon(ic[0], 'icon-svg i16')}</span>
  <span class="grow row gap"><span class="t truncate">${title}</span></span>${right}</button>`;

export function render(root) {
  const w = C.wealth();
  const snaps = C.snapshots();
  const last = [...snaps].reverse().find(s => s.date < C.today()) || null;
  const change = last ? w.netWorth - last.net_worth : null;
  const dlabel = d => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
  let pts = [...snaps.map(s => ({ d: s.date, v: Number(s.net_worth) })), ...(snaps.at(-1)?.date === C.today() ? [] : [{ d: C.today(), v: w.netWorth }])];
  const estimated = pts.length < 3;
  if (estimated) {   // too few snapshots: estimate month-end net worth from cash flow (income − spending), so the card is never empty
    const est = []; let nw = w.netWorth;
    for (let k = 0; k < 6; k++) { const mm = C.addMonths(C.ym(), -k); const end = k ? C.monthRange(mm)[1] : C.today(); est.unshift({ d: end, v: nw });
      const tt = C.totals(C.txInRange(...C.monthRange(mm))); nw -= tt.income - tt.spending; }
    pts = [...est.filter(e => !snaps.length || e.d < snaps[0].date), ...pts.filter(p => p.d !== C.today()), { d: C.today(), v: w.netWorth }];
  }
  const series = pts.map(p => p.v), slabels = pts.map(p => p.d === C.today() ? 'Today' : dlabel(p.d));
  const prev2 = snaps.length >= 2 ? snaps.at(-2) : null;
  const m = C.ym();
  const t = C.totals(C.txInRange(...C.monthRange(m)));
  const budgets = S.all('Budgets').filter(b => b.month === m);
  const budgetTotal = budgets.reduce((a, b) => a + (Number(b.amount) || 0), 0);
  const recent = activity(3);
  const assetShare = w.assets + w.liabilities ? w.assets / (w.assets + w.liabilities) : 1;
  const classes = Object.entries(w.byClass).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const liabs = Object.entries(w.byLiab).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const inv = C.investments();
  const goals = S.all('Goals');
  const off = goals.filter(g => C.goalStatus(g).status === 'Off track').length;
  const mLabel = new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  const clsRow = (k, v, max, color, href) => `<a class="cls-row" href="${href}"><div class="row"><span class="dot" style="background:${color};margin:0"></span><span class="grow truncate">${esc(k)}</span><span>${inr(v)}</span>${icon('up', 'icon-svg i12 muted go')}</div>
    <div class="cls-bar"><span style="width:${max ? v / max * 100 : 0}%;background:${color}" data-tip="${esc(k)}: ${inr(v)} · ${pct(max ? v / max : 0)}"></span></div></a>`;
  const hold = C.activeAssets().filter(a => a.asset_type !== 'Loan Given');
  const holdCls = [...new Set(hold.map(a => a.category))];
  const shown = hold.filter(a => ui.cls === 'All' || a.category === ui.cls).sort((a, b) => C.assetValue(b) - C.assetValue(a)).slice(0, 6);
  const snapDate = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  const B = {
    networth: () => `  <section class="card nw-card ${w.netWorth < 0 ? 'neg' : ''}">
    <div class="row between start" style="margin-bottom:.75rem"><span class="label">Net worth · ₹ INR</span><button class="as-of" data-asof>Prices as of ${snapDate}</button></div>
    <p class="big ${w.netWorth < 0 ? 'neg' : ''}">${inr(w.netWorth)}</p>
    ${change !== null && Math.abs(change) > 0.5 ? `<div class="nw-change ${change < 0 ? 'down' : ''}">${icon(change >= 0 ? 'trendup' : 'trenddown', 'icon-svg i16')}<b>${change >= 0 ? '+' : '−'}${inr(Math.abs(change))} (${change >= 0 ? '+' : '−'}${pct(Math.abs(last.net_worth ? change / last.net_worth : 0), 1)})</b><span class="xs muted">${prev2 && last === snaps.at(-1) ? 'between last 2 snapshots' : 'since last snapshot'}</span></div>`
      : ''}
    ${(() => { const owed = C.activeAssets().filter(a => a.asset_type === 'Loan Given').reduce((x, a) => x + C.assetValue(a), 0); return owed > 0.5 ? `<a class="owed" href="#/wealth?cls=Debt">incl. ${inr(owed)} owed to you</a>` : ''; })()}
    ${series.length > 1 ? sparkline(series, 300, 80, w.netWorth < 0 ? 'var(--neg)' : 'var(--brand)', slabels) : ''}
    ${series.length > 1 ? `<div class="date-row"><span>${new Date(pts[0].d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }).toUpperCase()}</span><span>${snapDate.toUpperCase()}</span></div>` : ''}
    ${estimated ? '<p class="xs muted" style="margin:.375rem 0 0">Estimated from your income and spending. Snapshots make this exact.</p>' : ''}
    <div class="row" style="justify-content:flex-end;margin-top:.5rem"><a class="arrow-link" href="#/wealth?tab=insights&view=snapshots">${snaps.length ? 'View history →' : 'Take your first snapshot →'}</a></div>
  </section>`,
    quick: () => `  <p class="label" style="margin:0 0 .5rem">Quick add</p>
  <div class="quick">
    <button data-act="expense"><span class="qi r">${icon('up')}</span>Expense</button>
    <a href="#/wealth?new=asset"><span class="qi b">${icon('coins')}</span>Asset</a>
    <a href="#/wealth?tab=insights&view=snapshots"><span class="qi a">${icon('camera')}</span>Snapshot</a>
    <a href="#/more/import"><span class="qi g">${icon('download')}</span>Import</a>
  </div>`,
    month: () => `  <section class="card month3">
    <div class="row between base" style="margin-bottom:1rem"><span class="label">This month</span><span class="pill">${esc(mLabel)}</span></div>
    ${t.income || t.spending ? `<div class="grid3">
      <div class="truncate"><span class="label">In</span><p class="val pos">${inr(t.income)}</p></div>
      <div><span class="label">Out</span><p class="val neg truncate">${inr(t.spending)}</p>${t.invested ? `<p class="xs pos" style="margin-top:.375rem">+ ${inr(t.invested)} invested</p>` : ''}</div>
      <div class="truncate"><span class="label">${t.income - t.spending >= 0 ? 'Saved' : 'Overspent'}</span><p class="val saved ${t.income - t.spending < 0 ? 'neg' : ''}">${inr(Math.abs(t.income - t.spending))}</p></div>
    </div>` : `<div class="month-empty"><p>No income or spending logged this month.</p><div><button class="link small" data-act="income">Add income →</button><span class="muted">·</span><button class="link small" data-act="expense">Add expense →</button></div></div>`}
    ${(() => { const day = Number(C.today().slice(8)), days = new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate();
      if (!budgetTotal) return '';
      const used = Math.round(t.spending / budgetTotal * 100), pace = Math.round(day / days * 100), over = used > pace + 5, under = used < pace - 5;
      const col = over ? 'var(--neg)' : under ? 'var(--pos)' : 'var(--ink)';
      return `<div class="bud-track" data-tip="Spent ${inr(t.spending)} of ${inr(budgetTotal)} · day ${day} of ${days}"><span style="width:${Math.max(2, Math.min(100, used))}%;background:${col}"></span><i style="left:${Math.min(100, pace)}%"></i></div>
        <a class="bud-line" href="#/money/budget" style="color:${col}">Budget ${used}% spent · day ${day}/${days} →</a>`; })()}
    <div class="links">${budgetTotal ? '' : '<a href="#/money/budget" class="first">Set a budget →</a>'}${S.all('Recurring').some(r => r.active) ? '<a href="#/money/settings">Recurring →</a>' : ''}<a href="#/money/insights">Insights →</a></div>
  </section>`,
    recent: () => `  <section class="card p0">
    <div class="row between base" style="padding:1rem 1rem .25rem"><span class="label">Recent activity</span><a class="arrow-link" href="#/more/activity">All →</a></div>
    ${recent.length ? `<ul class="list recent" style="padding:0 1rem .5rem">${recent.map(x => `<li ${x.attr}>
      <span class="act-ar ${x.tone}">${x.ic}</span>
      <div class="grow" style="min-width:0"><div class="truncate">${esc(x.title)}</div><span class="xs muted">${x.kind ? esc(x.kind) + ' · ' : ''}${relTime(x.date, x.at)}</span></div>
      <b class="${x.tone === 'pos' ? 'pos' : ''}">${x.amt}</b></li>`).join('')}</ul>`
      : '<p class="muted small" style="padding:0 1rem 1rem">No entries yet.</p>'}
  </section>`,
    fixes: () => `  ${(() => { const fx = quickFixes(); return fx.length ? `<section class="fixes"><h2 class="label">A few quick fixes</h2><ul>${fx.map(f => `<li><span class="brand">${lucide('info', 'icon-svg i16')}</span><div class="grow" style="min-width:0"><p>${esc(f.t)}</p><p class="xs muted fx-d">${esc(f.d)}</p></div>
    <a class="fx-btn" href="${f.h}">Review →</a><button class="icon-btn" data-fix="${esc(f.k)}" aria-label="Dismiss">${icon('x', 'icon-svg i14')}</button></li>`).join('')}</ul></section>` : ''; })()}`,
    wealth: () => `  <section class="sec ${ui.wealthOpen ? '' : 'closed'}">${secHead('wealth', ['scale'], 'Wealth')}
    <div class="sec-body">
      <div class="split"><span style="flex:${assetShare}" data-tip="Assets: ${inr(w.assets)} · ${pct(assetShare)}"></span><span class="neg-bg" style="flex:${1 - assetShare}" data-tip="Liabilities: ${inr(w.liabilities)} · ${pct(1 - assetShare)}"></span></div>
      <div class="row between xs" style="margin-bottom:1.25rem"><span class="pos" style="text-transform:uppercase;letter-spacing:.05em">${pct(assetShare)} assets</span><span class="neg" style="text-transform:uppercase;letter-spacing:.05em">${pct(1 - assetShare)} liabilities</span></div>
      <div class="two-col" style="margin:0">
        <div class="tint g"><div class="row between base" style="margin-bottom:.625rem"><a class="row gap" style="gap:.375rem;color:var(--muted)" href="#/wealth">${icon('trendup', 'icon-svg i14 pos')}<span class="label">Assets</span><span class="cnt">${classes.length}</span></a><b class="pos" style="font-size:1.25rem">${inr(w.assets)}</b></div>
          ${classes.map(([k, v]) => clsRow(k, v, w.assets, CLASS_COLORS[k] || '#999', `#/wealth?cls=${encodeURIComponent(k)}`)).join('') || '<p class="muted small">No assets yet</p>'}</div>
        <div class="tint r"><div class="row between base" style="margin-bottom:.625rem"><a class="row gap" style="gap:.375rem;color:var(--muted)" href="#/wealth?tab=liabilities">${icon('trenddown', 'icon-svg i14 neg')}<span class="label">Liabilities</span><span class="cnt">${liabs.length}</span></a><b class="neg" style="font-size:1.25rem">${inr(w.liabilities)}</b></div>
          ${liabs.map(([k, v]) => clsRow(k, v, w.liabilities, 'var(--neg)', '#/wealth?tab=liabilities')).join('') || '<p class="muted small">No liabilities</p>'}</div>
      </div>
      <div class="links muted-links left"><a href="#/accounts">Accounts →</a><a href="#/wealth">All assets →</a><a href="#/wealth?tab=liabilities">All liabilities →</a></div>
    </div></section>`,
    inv: () => `  <section class="sec ${ui.invOpen ? '' : 'closed'}">${secHead('inv', ['trendup'], 'Investments',
    `<b style="font-size:.875rem">${inr(inv.gain, { sign: true })}</b><span class="row ${inv.gain >= 0 ? 'brand' : 'neg'}" style="gap:.25rem">${icon(inv.gain >= 0 ? 'trendup' : 'trenddown', 'icon-svg i12')}<b class="xs">${inv.pct >= 0 ? '+' : ''}${pct(inv.pct, 1)}</b></span>`)}
    <div class="sec-body stack">
      <div class="tint ${inv.gain >= 0 ? 'g' : 'r'}" style="padding:1rem 1rem 1rem 1rem"><div class="row between base" style="margin-bottom:.5rem"><span class="row" style="gap:.375rem">${icon(inv.gain >= 0 ? 'trendup' : 'trenddown', 'icon-svg i14 ' + (inv.gain >= 0 ? 'pos' : 'neg'))}<span class="label">Performance</span></span><a class="arrow-link" href="#/wealth?tab=insights">Details →</a></div>
        <div class="row wrap base" style="gap:.25rem .75rem"><span class="${inv.gain >= 0 ? 'pos' : 'neg'}" style="font-size:1.5rem;font-weight:600;line-height:1">${inr(inv.gain, { sign: true })}</span><b class="small ${inv.gain >= 0 ? 'pos' : 'neg'}">(${inv.pct >= 0 ? '+' : ''}${pct(inv.pct, 1)})</b></div>
        <div class="grid2" style="margin-top:.75rem;padding-top:.75rem;border-top:1px solid color-mix(in srgb, var(--line) 60%, transparent)"><div><span class="label">Invested</span><p>${inr(inv.invested)}</p></div><div><span class="label">Current value</span><p><b>${inr(inv.value)}</b></p></div></div></div>
      <div class="tint a" style="padding:0"><div class="row between base" style="padding:.75rem .75rem .5rem 1rem;border-bottom:1px solid color-mix(in srgb, var(--line) 60%, transparent)"><span class="row" style="gap:.375rem"><span class="amber">${icon('coins', 'icon-svg i14')}</span><span class="label">Top holdings</span></span><a class="arrow-link" href="#/wealth">All assets →</a></div>
        ${hold.length ? `<div class="chips" style="padding:.75rem .75rem .5rem">${['All', ...holdCls].map(c => `<button data-cls="${esc(c)}" class="${ui.cls === c ? 'on' : ''}">${esc(c)}</button>`).join('')}</div>
        <div class="holding-grid">${shown.map(a => `<div class="holding" data-asset="${a.id}"><div class="n truncate">${esc(a.name)}</div><div class="v">${inr(C.assetValue(a))}</div>${typeTag(a.category, a.asset_type)}</div>`).join('')}</div>`
        : '<p class="muted small" style="padding:.75rem 1rem">No holdings yet. <a href="#/wealth?new=asset">Add an asset →</a></p>'}</div>
    </div></section>`,
    goals: () => `  <section class="sec ${ui.goalsOpen ? '' : 'closed'}">${secHead('goals', ['target'], `Goals</span><span class="count">${goals.length}`, goals.length ? `<span class="flag ${off ? 'off' : 'on'}">${off ? off + ' off-track' : 'on track'}</span>` : '')}
    <div class="sec-body" style="padding:0">
      ${goals.length && PL.summaryStrip() ? `<div style="padding:1rem 1rem .25rem">${PL.summaryStrip()}</div>` : ''}
      ${goals.length ? goals.slice(0, 4).map(g => { const st = C.goalStatus(g); const yr = g.target_date ? new Date(g.target_date).getFullYear() : '';
        return `<div class="goal-row" data-goal="${g.id}"><div class="row between gap"><span class="row gap" style="min-width:0"><span class="truncate" style="font-weight:500">${esc(g.name)}</span><span class="badge-st ${st.status === 'Off track' ? 'off' : 'on'}">${esc(st.status)}</span></span>
          <span class="small text3" style="white-space:nowrap">${inr(Number(g.target_amount))}${yr ? ' by ' + yr : ''}</span></div>
          <div class="bar"><span style="width:${Math.max(0, Math.min(1, st.pct)) * 100}%;background:${st.status === 'Off track' ? '#b45309' : 'var(--pos)'}" data-tip="${esc(g.name)}: ${inr(st.current)} of ${inr(st.target)}"></span></div>
          <div class="row between xs text3"><span>${pct(Math.max(0, Math.min(1, st.pct)))} complete</span><span>${(() => { const sip = PL.planCalc(g).sip; return sip > 0 ? `SIP ${inr(sip)}/mo needed` : 'on course'; })()}</span></div></div>`; }).join('')
        + '<div class="goal-manage"><a class="arrow-link" href="#/more/goals?view=planner">Planner →</a><a class="arrow-link" href="#/more/goals">Manage →</a></div>'
        : '<p class="muted small" style="padding:1rem">No goals yet. <a href="#/more/goals">Create one →</a></p>'}
    </div></section>`
  };
  const L = D.layout().filter(([, on]) => on).map(([k]) => k);
  const top = L.filter(D.isTop), half = Math.ceil(top.length / 2), col = ks => ks.map(k => B[k]()).join('');
  let rest = '', grp = [];
  const flush = () => { if (grp.length) rest += `<div class="dash-grid">${grp.join('')}</div>`; grp = []; };
  for (const k of L.filter(k => !D.isTop(k))) { if (D.EXTRA[k]) { const h = D.EXTRA[k](); if (h) grp.push(h); } else { flush(); rest += B[k](); } }
  flush();
  root.innerHTML = `
  ${onboarding()}${dueBanner()}
  ${top.length ? `<div class="ov-top"><div class="ov-col">${col(top.slice(0, half))}</div><div class="ov-col">${col(top.slice(half))}</div></div>` : ''}
  ${rest}
  <div class="dash-cust"><a class="arrow-link" href="#/more/settings?tab=dashboard">${icon('layout', 'icon-svg i14')} Customise dashboard</a></div>`;
  root.onclick = e => {
    const tg = e.target.closest('[data-toggle]')?.dataset.toggle;
    if (tg === 'wealth') { ui.wealthOpen = !ui.wealthOpen; return render(root); }
    if (tg === 'inv') { ui.invOpen = !ui.invOpen; return render(root); }
    if (tg === 'goals') { ui.goalsOpen = !ui.goalsOpen; return render(root); }
    const cl = e.target.closest('[data-cls]')?.dataset.cls; if (cl) { ui.cls = cl; return render(root); }
    if (e.target.closest('[data-review]')) return reviewRecurring();
    const fk = e.target.closest('[data-fix]')?.dataset.fix;
    if (fk) { P.dismiss(fk); return render(root); }
    const ao = e.target.closest('[data-asof]');
    if (ao) return asOfPop(ao);
    const as = e.target.closest('[data-asset]')?.dataset.asset; if (as) return openAssetDetail(as);
    const gl = e.target.closest('[data-goal]')?.dataset.goal; if (gl) { nav('#/more/goals'); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'expense') openTxForm(null, { type: 'Expense' });
    if (act === 'income') openTxForm(null, { type: 'Income' });
    if (act === 'snap') takeSnapshot();
    const tx = e.target.closest('[data-tx]')?.dataset.tx;
    if (tx) openTxForm(S.get('Transactions', tx));
    const ln = e.target.closest('[data-loan]')?.dataset.loan; if (ln) nav(`#/wealth/loan/${ln}`);
    if (e.target.closest('[data-snapshot]')) nav('#/wealth?tab=insights&view=snapshots');
  };
}
