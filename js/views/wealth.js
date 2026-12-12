import { nav, replaceRoute } from '../nav.js';
// Wealth: Assets · Liabilities · Insights · Allocation (asset / geography / SIP plan) · Snapshots
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES, GEOGRAPHIES, DEFAULT_SETTINGS } from '../schema.js';
import { icon } from '../icons.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, bar, lineChart, barChart, donut, pie, CLASS_COLORS, PALETTE, menu, monthLabel } from '../ui.js';
import { lucide } from '../caticons.js';
import * as PF from '../portfolios.js';
import { renderAssets, openAssetForm, openAssetDetail, openAddPicker, renderAssetPage, assetsHeader } from './assets.js';
import { renderLiabilities, openLoanForm, renderLoanPage } from './loans.js';
import { takeSnapshot } from './overview.js';

const TABS = [['assets', 'Assets'], ['liabilities', 'Liabilities'], ['insights', 'Insights'], ['allocation', 'Allocation']];

export function render(root, { query, sub, id }) {
  if (sub === 'asset') return renderAssetPage(root, id);
  if (sub === 'loan') return renderLoanPage(root, id);
  let tab = query.get('tab') || 'assets';
  if (tab === 'snapshots') { tab = 'insights'; query.set('view', 'snapshots'); }
  if (query.get('new') === 'asset') { replaceRoute('#/wealth'); setTimeout(() => openAddPicker('asset'), 50); }
  if (query.get('new') === 'liability') { replaceRoute('#/wealth?tab=liabilities'); setTimeout(() => openAddPicker('liability'), 50); }
  const nAssets = S.all('Assets').filter(a => a.status !== 'closed').length;
  const HEAD = { assets: ['Assets', `${nAssets} asset${nAssets === 1 ? '' : 's'}`], liabilities: ['Liabilities', 'Track your debts'], insights: ['Insights', 'Gains, asset classes and biggest holdings'], allocation: ['Allocation', 'Asset allocation & rebalancing'] }[tab] || ['Wealth', ''];
  root.innerHTML = `<div class="pg-head"><div style="min-width:0"><h1>${HEAD[0]}</h1><p class="page-sub">${esc(HEAD[1])}</p></div><div class="pg-act" id="wact"></div></div>
    <nav class="subnav sticky">${TABS.map(([k, l]) => `<a href="#/wealth?tab=${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav><div id="wtab"></div>`;
  const el = root.querySelector('#wtab'), act = root.querySelector('#wact');
  if (tab === 'assets') { renderAssets(el, query.get('cls')); assetsHeader(act, el); }
  else if (tab === 'liabilities') renderLiabilities(el, act);
  else if (tab === 'insights') insightsTab(el, query.get('view') || 'investments');
  else { const by = query.get('by'); if (by === 'portfolio' || by === 'class') { allocUI.by = by; localStorage.setItem('mm_alloc_by', by); } allocation(el, query.get('view') || 'asset'); }
}

// ── Insights (Investments | Snapshots) ──────────────────────────────
function insightsTab(el, view) {
  el.innerHTML = `<div class="seg">${[['investments', 'Investments'], ['snapshots', 'Snapshots']].map(([k, l]) => `<button data-iv="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="iv"></div>`;
  el.querySelector('.seg').onclick = e => { const v = e.target.closest('[data-iv]')?.dataset.iv; if (v) nav(`#/wealth?tab=insights&view=${v}`, { replace: true }); };
  (view === 'snapshots' ? snapshots : insights)(el.querySelector('#iv'));
}
const insUI = { m: 11 };
function insights(el) {
  const inv = C.investments();
  const months = Array.from({ length: 12 }, (_, i) => C.addMonths(C.ym(), i - 11));
  const lab = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  const monthly = months.map(m => ({ label: lab(m), value: C.investedInMonth(m) }));
  const sum12 = monthly.reduce((s2, x) => s2 + x.value, 0), active = monthly.filter(x => x.value > 0).length;
  const assets = C.activeAssets().filter(a => a.asset_type !== 'Loan Given');
  const byClass = {};
  for (const a of assets) { const c = byClass[a.category] ||= { v: 0, i: 0 }; c.v += C.assetValue(a); c.i += C.assetInvested(a); }
  const total = Object.values(byClass).reduce((s2, c) => s2 + c.v, 0) || 1;
  const classes = Object.entries(byClass).sort((x, y) => y[1].v - x[1].v);
  const biggest = [...assets].sort((x, y) => C.assetValue(y) - C.assetValue(x)).slice(0, 5);
  const perf = assets.filter(a => C.assetInvested(a) > 0).map(a => ({ a, g: C.assetValue(a) - C.assetInvested(a), p: (C.assetValue(a) - C.assetInvested(a)) / C.assetInvested(a) })).sort((x, y) => y.p - x.p);
  const at = Number(localStorage.getItem('mm_px_at') || 0), mins = at ? Math.round((Date.now() - at) / 60000) : null;
  const sel = monthly[insUI.m] || monthly.at(-1), selM = months[insUI.m] || months.at(-1);
  const gtxt = (v, i) => `${v - i >= 0 ? '+' : ''}${inr(v - i)} (${i ? (v - i >= 0 ? '+' : '') + pct((v - i) / i, 1) : '0.0%'})`;
  el.innerHTML = `
  <section class="card ins-card"><div class="row between"><span class="label">Current value</span><span class="xs muted">Prices as of ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></div>
    <p class="ins-big">${inr(inv.value, { full: true })}</p>
    <p class="small muted" style="margin:0">${mins == null ? 'Values are as you last saved them' : `Prices updated ${mins < 1 ? 'just now' : mins < 60 ? mins + 'm ago' : Math.round(mins / 60) + 'h ago'}`}</p>
    <div class="grid2 ins-split"><div><span class="label">Invested</span><p>${inr(inv.invested)}</p></div>
      <div><span class="label">Overall gain</span><p class="${inv.gain >= 0 ? 'pos' : 'neg'}">${gtxt(inv.value, inv.invested)}</p></div></div></section>
  <section class="card ins-card"><b class="ins-h">Monthly investments</b><p class="small muted" style="margin:.125rem 0 .75rem">${inr(sum12)} in the last 12 months${active ? `, about ${inr(sum12 / active)} in months you invested` : ''}</p>
    <div id="mi-chart">${barChart(monthly, { h: 170, color: '#6366f1', every: 2, thin: .4 })}</div>
    <div class="row between" style="margin-top:.75rem"><span style="font-size:.9375rem" id="mi-sel">${esc(sel.label)}: ${inr(sel.value)}</span><a class="arrow-link small" id="mi-go" href="#/money?type=All&category=Investment&from=${C.monthRange(selM)[0]}&to=${C.monthRange(selM)[1]}">See transactions ${icon('chevr', 'icon-svg i12')}</a></div>
    <p class="small muted" style="margin:.75rem 0 0">From buys and Investment transactions. Sales are not subtracted.</p></section>
  <section class="card ins-card"><div class="row between"><b class="ins-h">By asset class</b><a class="small arrow-link" href="#/wealth?tab=allocation">See allocation</a></div>
    ${classes.length ? `<div class="cls-strip">${classes.map(([k, c]) => `<span style="flex:${c.v};background:${CLASS_COLORS[k] || '#999'}" data-tip="${esc(k)}: ${inr(c.v)} · ${pct(c.v / total)}"></span>`).join('')}</div>
    ${classes.map(([k, c]) => `<a class="ins-row" href="#/wealth?cls=${encodeURIComponent(k)}"><span class="dot" style="background:${CLASS_COLORS[k]}"></span><div class="grow"><span>${esc(k)} <span class="xs muted">${pct(c.v / total)}</span></span><span class="xs muted" style="display:block">Invested ${inr(c.i)}</span></div>
      <div style="text-align:right"><b>${inr(c.v)}</b><span class="xs ${c.v - c.i >= 0 ? 'pos' : 'neg'}" style="display:block">${gtxt(c.v, c.i)}</span></div>${icon('chevr', 'icon-svg i14 muted')}</a>`).join('')}` : '<p class="muted">No holdings yet.</p>'}</section>
  <section class="card ins-card"><b class="ins-h">Biggest holdings</b>
    ${biggest.map(a => { const v = C.assetValue(a); return `<div class="ins-row" data-asset="${a.id}"><div class="grow"><span class="truncate" style="display:block">${esc(a.name)}</span><div class="hold-bar"><span style="width:${v / total * 100}%"></span></div></div>
      <div style="text-align:right;flex:none"><b>${inr(v)}</b><span class="xs muted" style="display:block">${pct(v / total)}</span></div>${icon('chevr', 'icon-svg i14 muted')}</div>`; }).join('') || '<p class="muted">No holdings yet.</p>'}</section>
  ${perf.length > 1 ? `<section class="card ins-card"><b class="ins-h">Best &amp; weakest performers</b>${[...perf.slice(0, 3), ...(perf.length > 3 ? perf.slice(-Math.min(3, perf.length - 3)).reverse() : [])].map(x => `<div class="ins-row" data-asset="${x.a.id}"><span class="grow truncate">${esc(x.a.name)}</span><b class="${x.g >= 0 ? 'pos' : 'neg'}">${inr(x.g, { sign: true })} (${pct(x.p, 1)})</b>${icon('chevr', 'icon-svg i14 muted')}</div>`).join('')}</section>` : ''}`;
  el.onclick = e => {
    const id = e.target.closest('[data-asset]')?.dataset.asset; if (id) return openAssetDetail(id);
    const hb = e.target.closest('#mi-chart .hit-bar'); if (hb) {   // update the footer only, so the chart doesn't redraw
      insUI.m = [...el.querySelectorAll('#mi-chart .hit-bar')].indexOf(hb); const mm = months[insUI.m], x = monthly[insUI.m];
      el.querySelector('#mi-sel').textContent = `${x.label}: ${inr(x.value)}`; el.querySelector('#mi-go').href = `#/money?type=All&category=Investment&from=${C.monthRange(mm)[0]}&to=${C.monthRange(mm)[1]}`; }
  };
}

// ── Allocation ──────────────────────────────────────────────────────
function allocation(el, view) {
  const sub = [['asset', 'Asset allocation'], ['geography', 'Geography'], ['sip', 'Monthly SIP plan']];
  const short = { asset: 'Allocation', geography: 'Geography', sip: 'SIP' };
  el.innerHTML = `<div class="seg">${sub.map(([k]) => `<button data-v="${k}" class="${k === view ? 'on' : ''}">${short[k]}</button>`).join('')}</div><div id="av"></div>`;
  el.querySelector('.seg').onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) nav(`#/wealth?tab=allocation&view=${v}`, { replace: true }); };
  ({ asset: assetAlloc, geography, sip })[view](el.querySelector('#av'));
}

// ── One look for every allocation: pie with % on the slices, totals, then a table (cards on a phone) with invested,
// current, P&L, allocation, and — where you set targets — the target and how much to add or reduce. Tap a row for the
// holdings inside it. Used for asset classes, portfolios, regions and currencies.
const allocUI = { by: localStorage.getItem('mm_alloc_by') === 'portfolio' ? 'portfolio' : 'class' };
const sgnInr = x => `${x >= 0 ? '+' : '−'}${inr(Math.abs(x))}`;
/** One holding's share of a group: { name, cur, invO, valO (own currency), inv, val (₹), asset id }. */
const piece = (a, f = 1) => ({ id: a.id, name: a.name, cur: a.currency || 'INR', invO: (Number(a.invested) || 0) * f, valO: (Number(a.current_value) || 0) * f, inv: C.assetInvested(a) * f, val: C.assetValue(a) * f });
const accPiece = x => { const b = Math.max(0, C.accountBalance(x) * C.fxRate(x.currency)); return { acc: x.id, name: x.name, cur: 'INR', invO: b, valO: b, inv: b, val: b }; };
/** groups: [{ key, name, color, items:[piece], t (0–1 or null) }] */
function allocCard({ title, chart, groups, edit = '', note = '', extra = '', thr = 0.05, tag = 'grp' }) {
  groups = groups.map(g => ({ ...g, inv: g.items.reduce((s, x) => s + x.inv, 0), val: g.items.reduce((s, x) => s + x.val, 0) })).filter(g => g.val > 0 || g.t);
  const total = groups.reduce((s, g) => s + g.val, 0), inv = groups.reduce((s, g) => s + g.inv, 0), pl = total - inv;
  if (!total) return `<section class="card"><div class="row between base"><h2>${esc(title)}</h2>${edit}</div><p class="muted small">Add holdings to see this.</p></section>`;
  const targets = groups.some(g => g.t != null);
  for (const g of groups) { g.share = g.val / total; g.pl = g.val - g.inv; g.gap = g.t == null ? 0 : g.share - g.t; g.diff = g.t == null ? 0 : g.t * total - g.val; }
  groups.sort((a, b) => b.val - a.val);
  const off = groups.filter(g => g.t != null && Math.abs(g.gap) > thr);
  const tgt = g => g.t == null ? '<span class="muted">—</span>' : `${pct(g.t)}<span class="xs ${Math.abs(g.gap) <= 0.005 ? 'pos' : g.diff > 0 ? 'blue' : 'amber'}" style="display:block">${Math.abs(g.gap) <= 0.005 ? 'on target' : g.diff > 0 ? `add ${inr(g.diff)}` : `reduce ${inr(-g.diff)}`}</span>`;
  return `<section class="card alc"><div class="row between base"><h2>${esc(title)}</h2>${edit}</div>
    ${targets ? `<div class="alert ${off.length ? '' : 'ok'}" style="margin-top:.75rem">${icon(off.length ? 'alert' : 'check')}<span>${off.length ? `Needs rebalancing: ${off.map(g => esc(g.name)).join(', ')} ${off.length > 1 ? 'are' : 'is'} more than ${pct(thr)} away from target.` : `Balanced. Everything is within ${pct(thr)} of its target.`}</span></div>` : ''}
    <div class="pfo-top"><div class="pfo-pie"><p class="label" style="text-align:center;margin:0 0 .375rem">${esc(chart)}</p>${pie(groups.map(g => ({ label: g.name, value: g.val, color: g.color, key: tag + g.key })), chart)}
      <div class="pfo-legend">${groups.map(g => `<span><span class="sq" style="background:${g.color}"></span>${esc(g.name)}</span>`).join('')}</div></div>
    <div class="pfo-kpis"><div><span class="label">Total invested</span><p class="val">${inr(inv)}</p></div><div><span class="label">Total current</span><p class="val">${inr(total)}</p></div>
      <div><span class="label">Profit / loss</span><p class="val ${pl >= 0 ? 'pos' : 'neg'}">${sgnInr(pl)} <small>${inv ? pct(pl / inv, 1) : ''}</small></p></div>${extra}</div></div>
    <div class="tbl-wrap"><table class="pfo-tbl"><thead><tr><th>${esc(title.replace(/^By /, ''))}</th><th>Invested</th><th>Current</th><th>P&amp;L</th><th>Allocation</th>${targets ? '<th>Target</th>' : ''}</tr></thead><tbody>
      ${groups.map(g => `<tr data-${tag}="${esc(g.key)}" class="tap"><td><span class="sq" style="background:${g.color}"></span> ${esc(g.name)} <span class="xs muted">${g.items.length}</span></td><td>${inr(g.inv)}</td><td>${inr(g.val)}</td>
        <td class="${g.pl >= 0 ? 'pos' : 'neg'}">${sgnInr(g.pl)}<span class="xs" style="display:block">${g.inv ? pct(g.pl / g.inv, 1) : '—'}</span></td><td>${pct(g.share, 1)}</td>${targets ? `<td>${tgt(g)}</td>` : ''}</tr>`).join('')}
      <tr class="tot"><td>Overall</td><td>${inr(inv)}</td><td>${inr(total)}</td><td class="${pl >= 0 ? 'pos' : 'neg'}">${sgnInr(pl)}<span class="xs" style="display:block">${inv ? pct(pl / inv, 1) : '—'}</span></td><td>100%</td>${targets ? '<td></td>' : ''}</tr></tbody></table></div>
    <div class="pfo-list">${groups.map(g => `<div class="dash-pf tap" data-${tag}="${esc(g.key)}"><div class="row between"><b class="small"><span class="sq" style="background:${g.color}"></span> ${esc(g.name)} <span class="xs muted">${g.items.length}</span></b><b class="small">${inr(g.val)} ${icon('chevr', 'icon-svg i12 muted')}</b></div>
      <div class="row between xs" style="margin-top:.25rem"><span class="muted">Invested ${inr(g.inv)}</span><span class="${g.pl >= 0 ? 'pos' : 'neg'}">${sgnInr(g.pl)} (${g.inv ? pct(g.pl / g.inv, 1) : '—'})</span></div>
      <div class="bar" style="height:5px;margin:.375rem 0 0"><span style="width:${g.share * 100}%;background:${g.color}"></span>${g.t != null ? `<i class="tick" style="left:${g.t * 100}%"></i>` : ''}</div>
      <div class="row between xs" style="margin-top:.25rem"><span class="muted">${pct(g.share, 1)} of total${g.t != null ? ` · target ${pct(g.t)}` : ''}</span>${g.t != null ? `<span class="${Math.abs(g.gap) <= 0.005 ? 'pos' : g.diff > 0 ? 'blue' : 'amber'}">${Math.abs(g.gap) <= 0.005 ? 'on target' : g.diff > 0 ? `add ${inr(g.diff)}` : `reduce ${inr(-g.diff)}`}</span>` : ''}</div></div>`).join('')}
      <div class="row between small" style="padding-top:.625rem;border-top:2px solid var(--line);font-weight:700"><span>Overall</span><span>${inr(total)} <span class="xs ${pl >= 0 ? 'pos' : 'neg'}">${sgnInr(pl)}</span></span></div></div>
    ${note ? `<p class="xs muted" style="margin:.625rem 0 0">${note}</p>` : ''}</section>`;
}
/** The holdings inside one group, like a single portfolio sheet: pie, then each holding in its own currency and in rupees. */
function groupSheet(title, items, onEdit) {
  items = [...items].sort((a, b) => b.val - a.val);
  const total = items.reduce((s, x) => s + x.val, 0) || 1, inv = items.reduce((s, x) => s + x.inv, 0), val = items.reduce((s, x) => s + x.val, 0), pl = val - inv;
  const curs = [...new Set(items.map(x => x.cur))], one = curs.length === 1 && curs[0] !== 'INR' ? curs[0] : null, foreign = items.some(x => x.cur !== 'INR');
  const fx = (n, c) => `${c === 'INR' ? '₹' : c + ' '}${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const col = i => PALETTE[i % PALETTE.length], key = x => x.id ? `a:${x.id}` : `c:${x.acc}`;
  const rows = items.map((x, i) => { const p2 = x.val - x.inv;
    return `<tr data-open="${esc(key(x))}" class="tap"><td><span class="sq" style="background:${col(i)}"></span> ${esc(x.name)}</td>${foreign ? `<td>${x.cur === 'INR' ? '<span class="muted">—</span>' : fx(x.invO, x.cur)}</td>` : ''}<td>${inr(x.inv)}</td>${foreign ? `<td>${x.cur === 'INR' ? '<span class="muted">—</span>' : fx(x.valO, x.cur)}</td>` : ''}<td>${inr(x.val)}</td>
      <td class="${p2 >= 0 ? 'pos' : 'neg'}">${sgnInr(p2)}<span class="xs" style="display:block">${x.inv ? pct(p2 / x.inv, 1) : '—'}</span></td><td>${pct(x.val / total, 1)}</td></tr>`; }).join('');
  const cards = items.map((x, i) => { const p2 = x.val - x.inv;
    return `<div class="pfo-hcard tap" data-open="${esc(key(x))}"><div class="row between"><b class="small truncate"><span class="sq" style="background:${col(i)}"></span> ${esc(x.name)}</b><span class="small">${pct(x.val / total, 1)}</span></div>
      <div class="pfo-hgrid"><div><span class="label">Invested</span><p>${x.cur !== 'INR' ? `${fx(x.invO, x.cur)}<span class="xs muted" style="display:block">${inr(x.inv)}</span>` : inr(x.inv)}</p></div>
        <div><span class="label">Current</span><p>${x.cur !== 'INR' ? `${fx(x.valO, x.cur)}<span class="xs muted" style="display:block">${inr(x.val)}</span>` : inr(x.val)}</p></div>
        <div><span class="label">P&amp;L</span><p class="${p2 >= 0 ? 'pos' : 'neg'}">${sgnInr(p2)}<span class="xs" style="display:block">${x.inv ? pct(p2 / x.inv, 1) : '—'}</span></p></div></div></div>`; }).join('');
  const sumO = k => items.reduce((s, x) => s + x[k], 0);
  sheet(title, `<div class="pfo-sheet">${items.length ? `<div class="pfo-top"><div class="pfo-pie"><p class="label" style="text-align:center;margin:0 0 .375rem">${esc(title)} allocation</p>${pie(items.map((x, i) => ({ label: x.name, value: x.val, color: col(i), key: key(x) })), title)}</div>
      <div class="pfo-kpis">${one ? `<div><span class="label">Total invested (${one})</span><p class="val">${fx(sumO('invO'), one)}</p></div>` : ''}<div><span class="label">Total invested (₹)</span><p class="val">${inr(inv)}</p></div>
        ${one ? `<div><span class="label">Total current (${one})</span><p class="val">${fx(sumO('valO'), one)}</p></div>` : ''}<div><span class="label">Total current (₹)</span><p class="val">${inr(val)}</p></div>
        <div><span class="label">Profit / loss</span><p class="val ${pl >= 0 ? 'pos' : 'neg'}">${sgnInr(pl)} <small>${inv ? pct(pl / inv, 1) : ''}</small></p></div></div></div>
    <div class="pfo-hlist">${cards}</div>
    <div class="tbl-wrap pfo-hwrap"><table class="pfo-tbl pfo-tbl-h"><thead><tr><th>Name</th>${foreign ? '<th>Invested</th>' : ''}<th>Invested (₹)</th>${foreign ? '<th>Current</th>' : ''}<th>Current (₹)</th><th>P&amp;L</th><th>Allocation</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr class="tot"><td>Total</td>${foreign ? `<td>${one ? fx(sumO('invO'), one) : ''}</td>` : ''}<td>${inr(inv)}</td>${foreign ? `<td>${one ? fx(sumO('valO'), one) : ''}</td>` : ''}<td>${inr(val)}</td><td class="${pl >= 0 ? 'pos' : 'neg'}">${sgnInr(pl)}</td><td>100%</td></tr></tfoot></table></div>`
    : '<p class="muted">Nothing in here yet.</p>'}
    <p class="xs muted" style="margin:.75rem 0 0">Tap a holding to open it.</p>
    <div class="row gap" style="margin-top:.75rem"><button class="btn ghost grow" data-close>Close</button>${onEdit ? `<button class="btn grow" data-gedit>${icon('pencil', 'icon-svg i14')} ${esc(onEdit[0])}</button>` : ''}</div></div>`,
  { wide: true, onMount(m, close) {
    m.addEventListener('click', e => {
      const o = e.target.closest('[data-open]')?.dataset.open;
      if (o) { close(); setTimeout(() => o.startsWith('a:') ? openAssetDetail(o.slice(2)) : nav(`#/accounts/${o.slice(2)}`), 60); return; }
      if (e.target.closest('[data-gedit]')) { close(); setTimeout(onEdit[1], 60); }
    });
  } });
}

/** Allocation: the same view by asset class (your risk mix) or by your portfolios (India / US / Gold, your way). */
function assetAlloc(el) {
  const by = allocUI.by, thr = (Number(S.setting('rebalance_threshold')) || 5) / 100;
  const seg = `<div class="wseg alc-by" role="tablist"><button role="tab" data-by="class" class="${by === 'class' ? 'on' : ''}">By asset class</button><button role="tab" data-by="portfolio" class="${by === 'portfolio' ? 'on' : ''}">By portfolio</button></div>`;
  let html = '', groupsCls = [], P = null;
  if (by === 'class') {
    const targets = S.settingJSON('allocation_targets', {}), g = {};
    for (const a of C.activeAssets()) if (!a.exclude_allocation) { const v = C.assetValue(a) || 1; for (const [k, x] of Object.entries(C.classSplit(a))) (g[k] ||= []).push(piece(a, x / v)); }
    for (const x of C.activeAccounts()) if (!x.exclude_allocation && C.accountBalance(x) > 0) (g['Cash & Savings'] ||= []).push(accPiece(x));
    groupsCls = [...new Set([...ASSET_CLASSES.filter(c => targets[c] > 0), ...Object.keys(g)])].map(c => ({ key: c, name: c, color: CLASS_COLORS[c] || '#64748b', items: g[c] || [], t: targets[c] > 0 ? targets[c] / 100 : (Object.keys(targets).length ? 0 : null) }));
    const tSum = Object.values(targets).reduce((s, x) => s + Number(x || 0), 0);
    html = allocCard({ title: 'By asset class', chart: 'Asset allocation', groups: groupsCls, thr, tag: 'cls',
      edit: `<button class="link small row" style="gap:.375rem" data-tedit>${icon('pencil', 'icon-svg i14')} Edit targets</button>`,
      note: `${S.setting('allocation_targets') === DEFAULT_SETTINGS.allocation_targets ? 'These are the default targets. Tap Edit targets to set your own. ' : ''}${tSum && tSum !== 100 ? `<span class="neg">Targets add up to ${tSum}%, make them 100%.</span> ` : ''}Mixed funds are split across classes. Tap a class to see what's in it.` });
  } else {
    P = PF.summary(C.activeAssets().filter(a => a.asset_type !== 'Loan Given' && !a.exclude_allocation));
    html = allocCard({ title: 'By portfolio', chart: 'Portfolio allocation', thr, tag: 'pf',
      groups: P.rows.map((x, i) => ({ key: x.id, name: x.name, color: x.id === '' ? '#94a3b8' : PALETTE[i % PALETTE.length], items: x.items.map(a => piece(a)), t: x.t })),
      edit: `<button class="link small row" style="gap:.375rem" data-pfedit>${icon('pencil', 'icon-svg i14')} Edit portfolios</button>`,
      note: 'Foreign holdings count at the rupee rate you paid, so their P&amp;L includes the currency move. Tap a portfolio to see its holdings; Edit to rename, regroup or set targets.' });
  }
  el.innerHTML = seg + html;
  el.onclick = e => {
    const b = e.target.closest('[data-by]')?.dataset.by; if (b) { allocUI.by = b; localStorage.setItem('mm_alloc_by', b); return assetAlloc(el); }
    if (e.target.closest('[data-pfedit]')) return portfolioEditor(() => assetAlloc(el));
    if (e.target.closest('[data-tedit]')) return targetsEditor(() => assetAlloc(el));
    const c = e.target.closest('[data-cls]')?.dataset.cls; if (c != null) { const g = groupsCls.find(x => x.key === c); return groupSheet(c, g?.items || [], ['Edit targets', () => targetsEditor(() => assetAlloc(el))]); }
    const p = e.target.closest('[data-pf]')?.dataset.pf; if (p != null) { const x = P.rows.find(r => r.id === p); return groupSheet(`${x?.name || 'Other'} portfolio`, (x?.items || []).map(a => piece(a)), ['Edit portfolios', () => portfolioEditor(() => assetAlloc(el))]); }
  };
}
function targetsEditor(onDone) {
  const targets = S.settingJSON('allocation_targets', {});
  sheet('Target allocation', `<form class="form" id="ta">
    <div class="grid2">${ASSET_CLASSES.map(c => `<label><span class="row" style="gap:.375rem"><span class="sq" style="background:${CLASS_COLORS[c] || '#64748b'}"></span>${esc(c)} %</span><input name="${esc(c)}" type="number" min="0" max="100" step="any" value="${targets[c] || 0}"></label>`).join('')}</div>
    <label>Flag a class when it's off by more than (%)<input name="__thr" type="number" step="any" value="${S.setting('rebalance_threshold') || 5}"></label>
    <p class="hint" id="ta-sum"></p><div class="row gap"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">Save targets</button></div></form>`, { onMount(m, close) {
    const f = m.querySelector('#ta');
    const sum = () => { const t = ASSET_CLASSES.reduce((s, c) => s + (Number(f[c].value) || 0), 0); m.querySelector('#ta-sum').innerHTML = `Total: <b>${t}%</b>${t !== 100 ? ' <span class="neg">(should be 100%)</span>' : ''}`; };
    sum(); f.oninput = sum;
    f.onsubmit = e => { e.preventDefault(); const d = formData(f); const t = {};
      ASSET_CLASSES.forEach(c => { if (Number(d[c]) > 0) t[c] = Number(d[c]); });
      S.setSetting('allocation_targets', JSON.stringify(t)); S.setSetting('rebalance_threshold', d.__thr || 5); close(); toast('Targets saved'); onDone?.(); };
  } });
}
/** Create, rename, re-rule, re-target or remove portfolios. */
function portfolioEditor(onDone) {
  let work = PF.list().map(p => ({ ...p, ids: [...(p.ids || [])] }));
  const hold = C.activeAssets().filter(a => a.asset_type !== 'Loan Given').sort((a, b) => a.name.localeCompare(b.name));
  const classes = [...new Set([...ASSET_CLASSES, ...hold.map(a => a.category)])], types = [...new Set(hold.map(a => a.asset_type))].sort();
  const valueField = (p, i) => p.by === 'geo' ? `<select data-f="v" data-i="${i}">${[['*abroad', 'Anywhere outside India'], ...GEOGRAPHIES.map(g => [g, g])].map(([v, l]) => `<option value="${esc(v)}" ${p.v === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
    : p.by === 'class' ? `<select data-f="v" data-i="${i}">${classes.map(c => `<option ${p.v === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`
    : p.by === 'type' ? `<select data-f="v" data-i="${i}">${types.map(c => `<option ${p.v === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`
    : p.by === 'tag' ? `<input data-f="v" data-i="${i}" value="${esc(p.v || '')}" placeholder="e.g. retirement">` : '';
  const body = () => `<div class="pfo-ed">${work.map((p, i) => `<div class="pfo-ed-card">
      <div class="row gap"><input class="grow" data-f="name" data-i="${i}" value="${esc(p.name)}" aria-label="Portfolio name" placeholder="Portfolio name">
        <label class="amt-in sm" style="width:6.5rem;flex:none;margin:0"><input data-f="target" data-i="${i}" type="number" min="0" max="100" step="any" value="${esc(p.target ?? '')}" placeholder="Target" aria-label="Target %"><span>%</span></label>
        <button type="button" class="icon-btn" data-up="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>${icon('chev', 'icon-svg i14 flip')}</button><button type="button" class="icon-btn" data-del="${i}" aria-label="Remove">${icon('x', 'icon-svg i14')}</button></div>
      <div class="grid2" style="margin-top:.5rem"><select data-f="by" data-i="${i}" aria-label="Takes holdings by">${PF.RULES.map(([k, l]) => `<option value="${k}" ${p.by === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${valueField(p, i) || '<span></span>'}</div>
      <details class="plan-hold" ${p.by === 'pick' ? 'open' : ''}><summary>${p.by === 'pick' ? 'Holdings in it' : 'Also add these holdings'} <span class="xs muted">(${p.ids.length} picked)</span></summary>
        <div class="plan-hlist">${hold.map(a => `<label class="check"><input type="checkbox" data-pick="${i}" value="${a.id}" ${p.ids.includes(a.id) ? 'checked' : ''}><span class="grow truncate">${esc(a.name)}</span><span class="xs muted">${esc(a.geography || 'India')}</span></label>`).join('')}</div></details>
    </div>`).join('')}</div>
    <button type="button" class="btn ghost full" data-add>${icon('plus', 'icon-svg i14')} Add a portfolio</button>
    <p class="hint" id="pfo-sum"></p>
    <div class="row gap" style="margin-top:.75rem"><button type="button" class="btn ghost" data-reset>Reset</button><button type="button" class="btn ghost grow" data-close>Cancel</button><button type="button" class="btn grow" data-save>Save</button></div>`;
  sheet('Edit portfolios', '<div id="pfe"></div>', { sub: 'Group holdings your way. Picked holdings win over rules; the rest go to the first rule that fits.', onMount(m, close) {
    const box = m.querySelector('#pfe');
    const draw = () => { box.innerHTML = body(); const t = work.reduce((s, p) => s + (Number(p.target) || 0), 0); m.querySelector('#pfo-sum').textContent = t ? `Targets add up to ${t}%${Math.abs(t - 100) > 0.01 ? ' (should be 100%)' : ''}` : 'Targets are optional. Add them to see how much to add or reduce.'; };
    draw();
    box.addEventListener('input', e => { const i = e.target.dataset.i; if (i == null) return; const f = e.target.dataset.f; work[i][f] = e.target.value;
      if (f === 'target') { const t = work.reduce((s, p) => s + (Number(p.target) || 0), 0); m.querySelector('#pfo-sum').textContent = `Targets add up to ${t}%${t && Math.abs(t - 100) > 0.01 ? ' (should be 100%)' : ''}`; } });
    box.addEventListener('change', e => {
      const i = e.target.dataset.i, f = e.target.dataset.f;
      if (f === 'by') { work[i].by = e.target.value; work[i].v = e.target.value === 'geo' ? 'India' : e.target.value === 'class' ? classes[0] : e.target.value === 'type' ? types[0] || '' : ''; return draw(); }
      if (e.target.dataset.pick != null) { const p = work[e.target.dataset.pick], id = e.target.value; p.ids = e.target.checked ? [...new Set([...p.ids, id])] : p.ids.filter(x => x !== id);
        if (e.target.checked) work.forEach((q, j) => { if (j !== Number(e.target.dataset.pick)) q.ids = q.ids.filter(x => x !== id); }); draw(); }
    });
    box.addEventListener('click', async e => {
      const d = e.target.closest('[data-del]')?.dataset.del; if (d != null) { work.splice(Number(d), 1); return draw(); }
      const u = e.target.closest('[data-up]')?.dataset.up; if (u) { const i = Number(u); [work[i - 1], work[i]] = [work[i], work[i - 1]]; return draw(); }
      if (e.target.closest('[data-add]')) { work.push({ id: 'pf_' + Math.random().toString(36).slice(2, 8), name: 'New portfolio', by: 'pick', v: '', ids: [], target: '' }); draw(); box.querySelector('.pfo-ed-card:last-child input')?.select(); return; }
      if (e.target.closest('[data-reset]')) { if (await confirmBox('Reset portfolios? This goes back to India, US, International and Gold & silver.', 'Reset')) { PF.reset(); close(); toast('Portfolios reset'); onDone?.(); } return; }
      if (e.target.closest('[data-save]')) { work = work.filter(p => String(p.name).trim()).map(p => ({ ...p, name: String(p.name).trim(), target: p.target === '' ? '' : Number(p.target) }));
        PF.save(work); close(); toast('Portfolios saved'); onDone?.(); }
    });
  } });
}
/** Geography: where your money is (region) and what it's priced in (currency), in the same look as Allocation. */
function geography(el, mode = 'All assets') {
  const list = C.activeAssets().filter(a => a.asset_type !== 'Loan Given' && (mode === 'All assets' || a.category === 'Equity'));
  const reg = {}, cur = {};
  for (const a of list) { (reg[a.geography || 'India'] ||= []).push(piece(a)); (cur[a.currency || 'INR'] ||= []).push(piece(a)); }
  const tot = list.reduce((s, a) => s + C.assetValue(a), 0) || 1, india = (reg.India || []).reduce((s, x) => s + x.val, 0);
  const glob = list.filter(a => a.geography === 'Global').length;
  const regGroups = Object.entries(reg).map(([k, items], i) => ({ key: k, name: k, color: k === 'India' ? '#0f766e' : PALETTE[(i + 1) % PALETTE.length], items, t: null }));
  const curGroups = Object.entries(cur).map(([k, items], i) => ({ key: k, name: k === 'INR' ? 'INR' : `${k} · 1 = ₹${C.fxRate(k).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`, color: k === 'INR' ? '#0f766e' : PALETTE[(i + 1) % PALETTE.length], items, t: null }));
  el.innerHTML = `
  <div class="wseg alc-by">${['All assets', 'Equity only'].map(m => `<button data-m="${m}" class="${m === mode ? 'on' : ''}">${m}</button>`).join('')}</div>
  ${allocCard({ title: 'By region', chart: 'Region allocation', groups: regGroups, tag: 'reg',
    extra: `<div><span class="label">India · International</span><p class="val">${pct(india / tot)} <small>· ${pct(1 - india / tot)}</small></p></div>`,
    note: `Where the holding invests. Set it on each holding (Country / region).${glob ? ` ${glob} holding${glob > 1 ? 's are' : ' is'} tagged Global: set a country to break ${glob > 1 ? 'them' : 'it'} out.` : ''} Tap a region to see its holdings.` })}
  ${allocCard({ title: 'By currency', chart: 'Currency exposure', groups: curGroups, tag: 'cur',
    edit: `<button class="link small row" style="gap:.375rem" data-fx>${icon('pencil', 'icon-svg i14')} Rates</button>`,
    note: `What your holdings are priced in. Separate from region: an INR fund can hold US stocks. ${fxAgo() ? `${esc(S.setting('fx_src') || 'Live rates')} · updated ${fxAgo()}` : 'Rates update automatically when online'}.` })}`;
  el.onclick = e => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (m) return geography(el, m);
    if (e.target.closest('[data-fx]')) return fxSheet(Object.keys(cur));
    const r = e.target.closest('[data-reg]')?.dataset.reg; if (r != null) return groupSheet(r, reg[r] || []);
    const c = e.target.closest('[data-cur]')?.dataset.cur; if (c != null) return groupSheet(`${c} holdings`, cur[c] || []);
  };
}
function fxAgo() { const at = S.setting('fx_at'); if (!at) return null; const m = Math.round((Date.now() - new Date(at)) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; }
function fxSheet(curList) {
  const rates = S.settingJSON('fx_rates', {}), live = S.settingJSON('fx_live', {}), manual = S.settingJSON('fx_manual', {});
  const curs = [...new Set([...(curList || []), 'USD', 'EUR', 'GBP', 'SGD', 'AED', 'CAD', 'AUD', 'JPY', 'CHF'])].filter(c => c !== 'INR');
  const def = C.FX, ago = fxAgo();
  sheet('Exchange rates', `<p class="small muted" style="margin-top:0">₹ for 1 unit of each currency. ${ago ? `Live rates update every 10 minutes · last updated <b>${ago}</b>.` : 'Live rates load automatically when you are online.'} Type a rate to use your own; it then stays fixed until you reset it.</p>
    <button class="btn ghost small" data-fxr>${lucide('refresh-cw', 'icon-svg i14')} Refresh live rates now</button>
    <form class="form" id="fx" style="margin-top:.75rem">${curs.map(c => `<div class="fx-row"><span class="fx-c">${c}</span><div class="grow"><input name="${c}" type="number" step="any" value="${rates[c] || def[c] || ''}" aria-label="${c} rate">
      <span class="xs ${manual[c] ? 'amber' : 'muted'}">${manual[c] ? `Your rate · live ${live[c] ? '₹' + live[c] : 'n/a'} <button type="button" class="link xs" data-reset="${c}">Use live</button>` : live[c] ? 'Live rate' : 'Default rate'}</span></div></div>`).join('')}
    <div class="row gap" style="margin-top:.75rem"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">Save</button></div></form>`, { onMount(el, close) {
    const f = el.querySelector('#fx');
    f.onsubmit = e => { e.preventDefault(); const d = formData(f), out = { ...rates }, man = { ...manual };
      curs.forEach(c => { const v = Number(d[c]); if (!v) return; const base = live[c] || def[c]; if (Math.abs(v - base) > 1e-6 && Math.abs(v - (rates[c] || base)) > 1e-6 || (manual[c] && Math.abs(v - base) > 1e-6)) man[c] = v; else delete man[c]; out[c] = v; });
      S.setSetting('fx_rates', JSON.stringify(out)); S.setSetting('fx_manual', JSON.stringify(man)); close(); toast('Rates saved'); };
    el.addEventListener('click', async e => {
      const r = e.target.closest('[data-reset]')?.dataset.reset;
      if (r) { const man = { ...manual }; delete man[r]; S.setSetting('fx_manual', JSON.stringify(man)); if (live[r]) S.setSetting('fx_rates', JSON.stringify({ ...rates, [r]: live[r] })); close(); toast(`${r} uses the live rate again`); return; }
      if (e.target.closest('[data-fxr]')) { e.target.closest('[data-fxr]').textContent = 'Refreshing…'; const PX = await import('../prices.js'); let ok = true; try { await PX.refreshFx({ force: true }); } catch { ok = false; } PX.refreshAll({ force: true }).catch(() => {}); if (!ok) { close(); toast('Could not reach the exchange-rate services. Check your connection and try again.', 'err'); return; } close(); toast(S.setting('fx_at') ? 'Live rates updated' : 'Could not reach the rates service'); }
    });
  } });
}

const sipUI = { m: null, open: new Set(), help: localStorage.getItem('mm_sip_help') !== '0' };
/** How much went into one plan line in a month: Investment transactions mentioning it, plus buys recorded on its linked holding. */
function sipInvested(p, m) {
  const [from, to] = C.monthRange(m), name = String(p.instrument || '').toLowerCase().trim();
  let v = 0;
  for (const t of C.txInRange(from, to)) if (t.type === 'Expense' && C.categoryOf(t) === 'Investment' && ((name && (t.description || '').toLowerCase().includes(name)) || (p.asset_id && (t.tags || '').includes(`asset:${p.asset_id}`)))) v += Number(t.amount) || 0;
  if (p.asset_id) for (const tr of S.all('Trades')) if (tr.asset_id === p.asset_id && tr.kind === 'buy' && !tr.tx_id && tr.note !== 'Opening position' && tr.date >= from && tr.date <= to) v += Number(tr.amount) || 0;
  return v;
}
function sip(el) {
  const budget = Number(S.setting('sip_budget')) || 0;
  const plan = S.all('SipPlan');
  const m = sipUI.m || C.ym(), cur = m === C.ym();
  const totalPct = plan.reduce((s2, p) => s2 + (Number(p.percent) || 0), 0);
  const rows = plan.map(p => { const planned = budget * (Number(p.percent) || 0) / 100, did = sipInvested(p, m);
    const hist = Array.from({ length: 6 }, (_, i) => C.addMonths(m, i - 5)).map(mm => ({ mm, v: sipInvested(p, mm) }));
    let streak = 0; for (let i = hist.length - (cur ? 2 : 1); i >= 0 && planned; i--) { if (hist[i].v >= planned * 0.95) streak++; else break; }
    const status = !planned ? 'none' : did >= planned * 0.95 ? 'done' : did > 0 ? 'part' : cur && Number(p.sip_day) && Number(C.today().slice(8)) < Number(p.sip_day) ? 'due' : 'pending';
    return { p, planned, did, hist, streak, status, asset: p.asset_id ? S.get('Assets', p.asset_id) : null }; });
  const inv = rows.reduce((s2, r) => s2 + r.did, 0), plannedT = rows.reduce((s2, r) => s2 + r.planned, 0);
  const ST = { done: ['Done', 'ok'], part: ['Partly', 'warn'], pending: [cur ? 'Pending' : 'Missed', 'bad'], due: [`Due on ${0}`, 'muted'], none: ['No amount', 'muted'] };
  el.innerHTML = `
  ${sipUI.help ? `<section class="card sip-help"><div class="row between"><b>How the SIP plan works</b><button class="icon-btn" data-hidehelp aria-label="Hide">${icon('x', 'icon-svg i14')}</button></div>
    <ol><li><b>Set a monthly budget</b>: the total you want to invest every month (for example ₹45,000).</li>
      <li><b>Add each instrument with a share</b>: Nifty 50 fund 50%, Flexi cap 30%, Nasdaq FoF 20%. Finora works out the rupee amount for each.</li>
      <li><b>Each month it ticks them off</b>: Investment entries whose description mentions the instrument, or buys recorded on the linked holding, count towards it.</li></ol></section>` : ''}
  <section class="card"><div class="row between"><div><b style="font-size:1rem">Monthly investment plan</b><p class="small muted" style="margin:.125rem 0 0">Track how much you invest each month in each instrument</p></div>${sipUI.help ? '' : `<button class="icon-btn" data-showhelp aria-label="How it works">${lucide('info', 'icon-svg i16')}</button>`}</div>
    <div class="row between" style="margin-top:1rem"><div><span class="label">Monthly budget</span><p class="mid" style="margin:.25rem 0 0">${budget ? inr(budget, { full: true }) : 'Not set'}</p></div><button class="btn small ghost" data-budget>${budget ? 'Change' : 'Set budget'}</button></div>
    ${budget && plan.length ? `<div class="sip-month"><button class="icon-btn" data-sm="-1" aria-label="Previous month">${icon('chevr', 'icon-svg i14 flip')}</button><b>${monthLabel(m)}</b><button class="icon-btn" data-sm="1" ${cur ? 'disabled' : ''} aria-label="Next month">${icon('chevr', 'icon-svg i14')}</button></div>
      <div class="grid3 sip-stats"><div><span class="label">Planned</span><p>${inr(plannedT)}</p></div><div><span class="label">Invested</span><p class="${inv >= plannedT ? 'pos' : ''}">${inr(inv)}</p></div><div><span class="label">${inv >= plannedT ? 'Extra' : 'Left'}</span><p>${inr(Math.abs(plannedT - inv))}</p></div></div>
      <div class="bar" style="height:8px;margin-top:.625rem"><span style="width:${plannedT ? Math.min(1, inv / plannedT) * 100 : 0}%;background:${inv >= plannedT ? 'var(--pos)' : 'var(--brand)'}"></span></div>
      <p class="xs muted" style="margin:.375rem 0 0">${rows.filter(r => r.status === 'done').length} of ${rows.length} instruments done ${cur ? 'this month' : 'in ' + monthLabel(m)}</p>` : ''}
    ${totalPct && totalPct !== 100 ? `<p class="small ${totalPct > 100 ? 'neg' : 'amber'}" style="margin:.75rem 0 0">${totalPct > 100 ? `Shares add up to ${totalPct}%, which is more than your budget.` : `${100 - totalPct}% of the budget (${inr(budget * (100 - totalPct) / 100)}) isn't assigned to any instrument yet.`}</p>` : ''}</section>
  ${plan.length ? `<section class="card p0">${rows.map(r => { const op = sipUI.open.has(r.p.id), [stl, stc] = r.status === 'due' ? [`Due on ${r.p.sip_day}${['th', 'st', 'nd', 'rd'][(r.p.sip_day % 10 > 3 || [11, 12, 13].includes(+r.p.sip_day)) ? 0 : r.p.sip_day % 10]}`, 'muted'] : ST[r.status];
    return `<div class="sip-row ${op ? 'open' : ''}"><button class="sip-main" data-sipo="${r.p.id}">${icon('chev', 'icon-svg i14 chev')}<div class="grow" style="min-width:0;text-align:left"><b class="truncate" style="display:block;font-weight:500">${esc(r.p.instrument)}</b>
        <span class="xs muted">${r.p.percent}% · plan ${inr(r.planned)} · invested ${inr(r.did)}</span></div><span class="status ${stc}">${stl}</span></button>
      <div class="bar" style="margin:0 1rem .75rem 2.75rem"><span style="width:${r.planned ? Math.min(1, r.did / r.planned) * 100 : 0}%;background:${r.status === 'done' ? 'var(--pos)' : 'var(--brand)'}"></span></div>
      ${op ? `<div class="sip-more"><p class="micro">Last 6 months</p><div class="sip-hist">${r.hist.map(h => `<div title="${monthLabel(h.mm)}: ${inr(h.v)}"><span class="sip-col"><i style="height:${r.planned ? Math.min(1, h.v / r.planned) * 100 : 0}%;background:${h.v >= r.planned * 0.95 ? 'var(--pos)' : h.v ? '#d4a20b' : 'transparent'}"></i></span><span class="xs muted">${new Date(h.mm + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short' })}</span></div>`).join('')}</div>
        <div class="det-grid" style="margin-top:.75rem"><div><span class="micro">On-track streak</span><p>${r.streak} month${r.streak === 1 ? '' : 's'}</p></div><div><span class="micro">Per year</span><p>${inr(r.planned * 12)}</p></div>
          <div><span class="micro">Invested · 6 months</span><p>${inr(r.hist.reduce((x, h) => x + h.v, 0))}</p></div><div><span class="micro">SIP date</span><p>${r.p.sip_day ? `Every month on the ${r.p.sip_day}` : 'Not set'}</p></div>
          <div><span class="micro">Linked holding</span><p>${r.asset ? `<a href="#/wealth/asset/${r.asset.id}">${esc(r.asset.name)}</a>` : 'None (matched by name)'}</p></div>${r.asset ? `<div><span class="micro">Holding value</span><p>${inr(C.assetValue(r.asset))}</p></div>` : ''}</div>
        ${r.p.notes ? `<p class="small muted">${esc(r.p.notes)}</p>` : ''}
        <div class="row gap wrap" style="margin-top:.75rem">${cur && r.did < r.planned ? `<button class="btn small" data-sippay="${r.p.id}">Record this month's ${inr(r.planned - r.did)}</button>` : ''}<button class="btn ghost small" data-sipedit="${r.p.id}">${icon('pencil', 'icon-svg i12')} Edit</button></div></div>` : ''}</div>`; }).join('')}</section>`
    : `<section class="card center"><p class="big-icon">💰</p><b>No monthly SIP plan yet</b><p class="muted">Track your monthly investments across mutual funds, stocks, and other instruments.</p><p class="xs muted">Add your SIPs to see where your money goes each month.</p></section>`}
  <button class="btn ghost full dashed" data-add>${icon('plus', 'icon-svg i14')} Add instrument</button>`;
  el.onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-hidehelp')) { sipUI.help = false; localStorage.setItem('mm_sip_help', '0'); return sip(el); }
    if (t.hasAttribute('data-showhelp')) { sipUI.help = true; localStorage.setItem('mm_sip_help', '1'); return sip(el); }
    if (t.dataset.sm) { sipUI.m = C.addMonths(m, Number(t.dataset.sm)); return sip(el); }
    if (t.dataset.sipo) { sipUI.open.has(t.dataset.sipo) ? sipUI.open.delete(t.dataset.sipo) : sipUI.open.add(t.dataset.sipo); return sip(el); }
    if (t.dataset.sippay) { const r = rows.find(x => x.p.id === t.dataset.sippay); return import('./txform.js').then(x => x.openTxForm(null, { type: 'Expense', category: 'Investment', description: `SIP · ${r.p.instrument}`, amount: Math.round(r.planned - r.did), tags: r.p.asset_id ? `asset:${r.p.asset_id}` : '' })); }
    if (t.hasAttribute('data-budget')) return sheet('Monthly SIP budget', `<form class="form" id="sb"><label>Amount you want to invest every month<input name="b" type="number" step="any" value="${budget || ''}" placeholder="e.g. 45000"></label><p class="hint">Each instrument gets its share of this as a percentage.</p><div class="row gap"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">Save</button></div></form>`,
      { center: true, onMount(mm, close) { mm.querySelector('#sb').onsubmit = ev => { ev.preventDefault(); S.setSetting('sip_budget', Number(ev.target.b.value) || 0); close(); }; } });
    const id = t.dataset.sipedit;
    if (id || t.hasAttribute('data-add')) {
      const p = id ? S.get('SipPlan', id) : { instrument: '', percent: '', asset_id: '', sip_day: '', notes: '' };
      const holds = C.activeAssets().filter(a => a.asset_type !== 'Loan Given');
      sheet(id ? 'Edit instrument' : 'Add instrument', `<form class="form" id="sp">
        <label>Linked holding (optional)<select name="asset_id">${options(holds.map(a => [a.id, a.name]), p.asset_id, { blank: 'None — I’ll type a name' })}</select></label>
        <label>Instrument name<input name="instrument" value="${esc(p.instrument)}" required placeholder="e.g. UTI Nifty 50 Index Fund"></label>
        <div class="grid2"><label>Share of budget (%)<input name="percent" type="number" step="any" value="${esc(p.percent)}" required></label><label>SIP date (day)<input name="sip_day" type="number" min="1" max="31" value="${esc(p.sip_day)}" placeholder="e.g. 5"></label></div>
        <p class="hint" id="sp-amt"></p><label>Notes<input name="notes" value="${esc(p.notes)}" placeholder="Optional"></label>
        <div class="row gap" style="margin-top:.75rem">${id ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : '<button type="button" class="btn ghost grow" data-close>Cancel</button>'}<button class="btn grow">Save</button></div></form>`, { onMount(mm, close) {
        const f = mm.querySelector('#sp'), used = totalPct - (Number(p.percent) || 0);
        const upd = () => { const pc = Number(f.percent.value) || 0; mm.querySelector('#sp-amt').textContent = budget ? `${inr(budget * pc / 100, { full: true })} a month · ${Math.max(0, 100 - used - pc)}% of the budget left after this` : 'Set a monthly budget to see the rupee amount.'; };
        f.oninput = upd; upd();
        f.asset_id.onchange = () => { const a = S.get('Assets', f.asset_id.value); if (a && !f.instrument.value) f.instrument.value = a.name; };
        f.onsubmit = ev => { ev.preventDefault(); const d = formData(f); d.percent = Number(d.percent); d.sip_day = d.sip_day ? Number(d.sip_day) : '';
          if (id) S.update('SipPlan', id, d); else S.add('SipPlan', d); close(); };
        mm.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox(`Remove ${p.instrument} from the plan?`, 'Remove')) { S.remove('SipPlan', id); close(); } });
      } });
    }
  };
}

// ── Snapshots ───────────────────────────────────────────────────────
const snapUI = { metric: 'net_worth', open: null, tab: 'items', openCls: new Set() };
const parseBr = sn => { try { return JSON.parse(sn.breakdown || '{}'); } catch { return {}; } };
function snapshots(el) {
  const w = C.wealth(), snaps = C.snapshots(), st = C.snapshotStats(), metric = snapUI.metric;
  const pts = snaps.map(s => ({ label: new Date(s.date).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), value: Number(s[metric]) || 0 }));
  const sched = S.setting('auto_snapshot') || 'Off';
  const rev = [...snaps].reverse();
  const lineItems = br => {
    const items = br.items || [];
    const group = k => { const g = {}; (items.length ? items.filter(x => x.k === k) : Object.entries(k === 'a' ? br.assets || {} : br.liabilities || {}).map(([c, v]) => ({ c, n: c, v }))).forEach(x => (g[x.c] ||= []).push(x)); return g; };
    const block = (k, title) => { const g = group(k); const n = Object.values(g).reduce((s, l) => s + l.length, 0);
      return `<p class="micro" style="margin:.75rem 0 .25rem">${title} (${n})</p>${Object.entries(g).sort((x, y) => y[1].reduce((s, i) => s + i.v, 0) - x[1].reduce((s, i) => s + i.v, 0)).map(([c, list]) => { const key = k + c, op = snapUI.openCls.has(key);
        return `<button class="snap-cls" data-cls="${esc(key)}">${icon('chevr', 'icon-svg i12 ' + (op ? 'rot' : ''))}<span class="grow">${esc(c)} <span class="xs muted">(${list.length})</span></span><b class="${k === 'l' ? 'neg' : ''}">${inr(list.reduce((s, i) => s + i.v, 0))}</b></button>
          ${op && items.length ? list.map(i => `<div class="snap-item"><span class="truncate">${esc(i.n)}</span><span>${inr(i.v)}</span></div>`).join('') : ''}`; }).join('') || '<p class="xs muted">None</p>'}`; };
    return items.length || br.assets ? block('a', 'Assets') + block('l', 'Liabilities') : '<p class="xs muted" style="margin-top:.5rem">Past entry: totals only, no line items.</p>';
  };
  const whatChanged = (sn, i) => {
    const prev = rev[i + 1]; if (!prev) return '<p class="xs muted" style="margin-top:.5rem">This is your first snapshot, so there is nothing to compare with yet.</p>';
    const d = sn.net_worth - prev.net_worth, b1 = parseBr(sn), b0 = parseBr(prev);
    const head = `<p class="small" style="margin-top:.5rem">vs ${niceDate(prev.date)} · <b class="${d >= 0 ? 'pos' : 'neg'}">${inr(d, { sign: true })}</b> <span class="xs ${d >= 0 ? 'pos' : 'neg'}">${prev.net_worth ? (d >= 0 ? '+' : '') + pct(d / Math.abs(prev.net_worth), 1) : ''}</span></p>`;
    if (!b1.assets || !b0.assets) return head + '<p class="xs muted">One of these is a past entry, which records totals only. The change above is exact; there are no line items to compare.</p>';
    const rows = []; for (const [k, src] of [['assets', 1], ['liabilities', -1]]) for (const c of new Set([...Object.keys(b1[k] || {}), ...Object.keys(b0[k] || {})])) { const x = (b1[k]?.[c] || 0) - (b0[k]?.[c] || 0); if (Math.round(x)) rows.push([c + (src < 0 ? ' (debt)' : ''), x * src]); }
    return head + (rows.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).map(([c, x]) => `<div class="snap-item"><span>${esc(c)}</span><span class="${x >= 0 ? 'pos' : 'neg'}">${inr(x, { sign: true })}</span></div>`).join('') || '<p class="xs muted">No change by category.</p>');
  };
  el.innerHTML = `
  <div class="row between" style="margin-bottom:.75rem"><span class="xs muted">${snaps.length} snapshot${snaps.length === 1 ? '' : 's'}${snaps[0] ? ' · Tracking since ' + new Date(snaps[0].date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : ''}</span>
    <div class="row" style="gap:.375rem"><button class="btn ghost sq-btn" data-past title="Add past entry" aria-label="Add past entry">${lucide('calendar')}</button><button class="btn small" data-snap>Take new snapshot</button></div></div>
  <div class="row between"><div class="seg small" style="margin:0">${[['net_worth', 'Net Worth'], ['total_assets', 'Assets'], ['total_liabilities', 'Liabilities']].map(([k, l]) => `<button data-mt="${k}" class="${k === metric ? 'on' : ''}">${l}</button>`).join('')}</div>
    <button class="btn ghost small" data-auto title="Auto snapshot schedule">${lucide('clock')} ${esc(sched)}</button></div>
  <section class="card" style="margin-top:.75rem"><span class="label">Your current net worth</span><p class="big ${w.netWorth < 0 ? 'neg' : ''}" style="font-size:1.75rem;margin:.375rem 0">${inr(w.netWorth, { full: true })}</p>
    <div class="grid2"><div><span class="label">Assets</span><p class="pos" style="font-weight:600">${inr(w.assets)}</p></div><div><span class="label">Liabilities</span><p class="neg" style="font-weight:600">${inr(w.liabilities)}</p></div></div>
    ${!snaps.length ? `<div style="border-top:1px solid var(--line);margin-top:1rem;padding-top:1rem"><p class="small">Snapshots record your net worth at a point in time so you can track growth over months.</p>
      <button class="btn full" data-snap>Take your first snapshot</button><button class="btn ghost full" data-past>Add past entry</button><p class="hint">Tracked your net worth somewhere else before this? Add those months as past entries so your chart starts with real history.</p></div>` : ''}</section>
  ${snaps.length ? `<section class="card"><h3>${{ net_worth: 'Net worth', total_assets: 'Assets', total_liabilities: 'Liabilities' }[metric]} history</h3><p class="xs muted">Values in ₹ INR</p>${pts.length > 1 ? lineChart(pts, { color: metric === 'total_liabilities' ? 'var(--neg)' : metric === 'net_worth' && pts.at(-1).value < 0 ? 'var(--neg)' : 'var(--brand)', zero: metric === 'net_worth' && pts.some(p => p.value < 0) }) : '<p class="muted small">Take one more snapshot to see the chart.</p>'}</section>` : ''}
  ${st ? `<div class="stack"><div class="stat"><span class="label">Growth</span><b class="${st.growth >= 0 ? 'pos' : 'neg'}">${inr(st.growth, { sign: true })}</b><span class="xs muted">${pct(st.growthPct, 1)} total</span></div>
    <div class="stat"><span class="label">Best month</span><b class="${st.best.d >= 0 ? 'pos' : 'neg'}">${inr(st.best.d, { sign: true })}</b><span class="xs muted">${new Date(st.best.date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span></div>
    <div class="stat"><span class="label">Avg / snapshot</span><b>${inr(st.avg, { sign: true })}</b><span class="xs muted">${snaps.length} snapshots total</span></div></div>` : ''}
  ${snaps.length ? `<section class="card p0" style="margin-top:.75rem"><div style="padding:1rem 1rem .25rem"><h3>Snapshot history</h3><p class="xs muted">Tap a snapshot to view recorded line items</p></div>
    ${rev.map((sn, i) => { const op = snapUI.open === sn.id, br = parseBr(sn);
      return `<div class="snap-row ${op ? 'open' : ''}"><div class="row gap" data-sn="${sn.id}" style="cursor:pointer">${icon('chev', 'icon-svg i14 ' + (op ? '' : 'rotm'))}<div class="grow"><b style="font-weight:500">${new Date(sn.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</b>
        ${i === 0 ? ' <span class="xs">🏆 Latest</span>' : i === rev.length - 1 ? ' <span class="xs">🌱 Baseline</span>' : ''}${sn.note ? `<span class="xs muted" style="display:block">${esc(sn.note)}</span>` : ''}${!br.assets ? '<span class="xs muted" style="display:block">Past entry</span>' : ''}</div>
        <b class="${sn.net_worth < 0 ? 'neg' : ''}">${inr(sn.net_worth)}</b>${op ? `<button class="icon-btn" data-edit="${sn.id}" aria-label="Edit label">${icon('pencil')}</button><button class="icon-btn" data-del="${sn.id}" aria-label="Delete">${lucide('trash-2')}</button>` : ''}</div>
        ${op ? `<div class="snap-body"><div class="seg small" style="margin:.5rem 0 0">${[['items', 'Line items'], ['changed', 'What changed']].map(([k, l]) => `<button data-stab="${k}" class="${snapUI.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          ${snapUI.tab === 'items' ? lineItems(br) : whatChanged(sn, i)}</div>` : ''}</div>`; }).join('')}</section>` : ''}`;
  el.onclick = async e => {
    const t = e.target.closest('[data-mt],[data-snap],[data-past],[data-auto],[data-sn],[data-stab],[data-cls],[data-edit],[data-del]'); if (!t) return;
    const ds = t.dataset;
    if (ds.mt) { snapUI.metric = ds.mt; return snapshots(el); }
    if ('snap' in ds) return sheet('Take snapshot', `<form class="form" id="ts"><label>Label <span class="xs">(optional)</span><input name="note" placeholder="e.g. Regular March audit, job change"></label>
      <p class="hint">A label helps you remember what was happening at this point in time.</p><button class="btn full">Take snapshot</button><button type="button" class="btn ghost full" data-close>Cancel</button></form>`,
      { onMount(m, close) { m.querySelector('#ts').onsubmit = ev => { ev.preventDefault(); takeSnapshot(ev.target.note.value.trim()); close(); }; } });
    if ('past' in ds) return sheet('Add past entry', `<p class="hint" style="margin-top:0">Record what you were worth on a date that has already passed. Use this for months you tracked somewhere else before moving here.</p>
      <form class="form" id="pe"><label>Date<input type="date" name="date" max="${C.today()}" required></label><label>Total assets<input name="a" type="number" step="any" placeholder="0" required></label>
      <label>Total liabilities <span class="xs">(optional)</span><input name="l" type="number" step="any" placeholder="0"></label><label>Label <span class="xs">(optional)</span><input name="note" placeholder="e.g. From my old spreadsheet"></label>
      <div class="rate-box row between"><b>Net worth</b><b id="pe-nw">₹0</b></div><p class="xs muted">Totals only. This entry plots on the chart but has no line-item breakdown, so What changed compares totals alone.</p>
      <div class="row gap"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">Add entry</button></div></form>`,
      { onMount(m, close) { const f = m.querySelector('#pe'); f.oninput = () => { m.querySelector('#pe-nw').textContent = inr((Number(f.a.value) || 0) - (Number(f.l.value) || 0), { full: true }); };
        f.onsubmit = ev => { ev.preventDefault(); const A = Number(f.a.value) || 0, L = Number(f.l.value) || 0;
          if (S.all('Snapshots').some(x => x.date === f.date.value)) return toast('There is already a snapshot on that date', 'err');
          S.add('Snapshots', { date: f.date.value, net_worth: A - L, total_assets: A, total_liabilities: L, breakdown: '', note: f.note.value.trim() }); close(); toast('Past entry added'); }; } });
    if ('auto' in ds) return menu(t, ['Off', 'Weekly', 'Biweekly', 'Monthly'].map(k => ({ label: { Off: 'Off', Weekly: 'Weekly · every Monday', Biweekly: 'Biweekly · alternate Mondays', Monthly: 'Monthly · 1st of the month' }[k],
      icon: sched === k ? icon('check') : '<span style="width:1rem"></span>', onClick: () => { S.setSetting('auto_snapshot', k); toast(k === 'Off' ? 'Auto snapshot off' : `Snapshots will be taken ${k.toLowerCase()} when you open the app`); } })));
    if (ds.sn) { snapUI.open = snapUI.open === ds.sn ? null : ds.sn; snapUI.tab = 'items'; return snapshots(el); }
    if (ds.stab) { snapUI.tab = ds.stab; return snapshots(el); }
    if (ds.cls) { snapUI.openCls.has(ds.cls) ? snapUI.openCls.delete(ds.cls) : snapUI.openCls.add(ds.cls); return snapshots(el); }
    if (ds.edit) { const sn = S.get('Snapshots', ds.edit); return sheet('Edit label', `<form class="form" id="el"><label>Label<input name="note" value="${esc(sn.note)}"></label><button class="btn full">Save</button></form>`,
      { onMount(m, close) { m.querySelector('#el').onsubmit = ev => { ev.preventDefault(); S.update('Snapshots', sn.id, { note: ev.target.note.value.trim() }); close(); }; } }); }
    if (ds.del && await confirmBox('Delete this snapshot?')) { S.remove('Snapshots', ds.del); snapUI.open = null; }
  };
}

/** Takes a snapshot on schedule (Weekly / Biweekly / Monthly) when the app opens. */
export function autoSnapshot() {
  const k = S.setting('auto_snapshot'); if (!k || k === 'Off') return;
  const last = C.snapshots().at(-1), today = new Date(C.today());
  const gap = last ? (today - new Date(last.date)) / 864e5 : Infinity;
  const due = k === 'Monthly' ? (!last || last.date.slice(0, 7) < C.today().slice(0, 7)) : gap >= (k === 'Weekly' ? 7 : 14);
  if (due) { takeSnapshot('Auto snapshot', { silent: true }); }
}
