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
  else { const by = query.get('by'); if (by === 'portfolio' || by === 'class') { allocBy.v = by; localStorage.setItem('mm_alloc_by', by); } allocation(el, query.get('view') || 'asset'); }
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
  ({ asset: allocTabs, geography, sip })[view](el.querySelector('#av'));
}
/** Allocation has two tabs: by asset class (the original view) and by your portfolios (India / US / Gold, your way). */
const allocBy = { v: localStorage.getItem('mm_alloc_by') === 'portfolio' ? 'portfolio' : 'class' };
function allocTabs(el) {
  el.innerHTML = `<div class="wseg alc-by" role="tablist"><button role="tab" data-by="class" class="${allocBy.v === 'class' ? 'on' : ''}">Asset allocation</button><button role="tab" data-by="portfolio" class="${allocBy.v === 'portfolio' ? 'on' : ''}">Portfolio allocation</button></div><div id="alc"></div>`;
  el.querySelector('.alc-by').onclick = e => { const b = e.target.closest('[data-by]')?.dataset.by; if (!b) return; allocBy.v = b; localStorage.setItem('mm_alloc_by', b); allocTabs(el); };
  (allocBy.v === 'portfolio' ? portfolioAlloc : assetAlloc)(el.querySelector('#alc'));
}
const allocUI = { open: new Set(), sel: null, by: 'holding', hide: {} };
/** Lighter / darker steps of one colour, so a class's holdings stay in that class's colour family. */
function shades(hex, n) {
  const c = hex.replace('#', ''), rgb = [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16));
  return Array.from({ length: n }, (_, i) => { const t = n < 2 ? 0 : (i / (n - 1)) * .95 - .3;   // −0.3 (darker) … +0.65 (lighter)
    return '#' + rgb.map(v => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t * .8).toString(16).padStart(2, '0')).join(''); });
}
/** Inside one asset class: a donut of its holdings (or types). Untick to hide one from this chart for now — nothing is saved. */
function drill(c, total) {
  const by = {}, hide = allocUI.hide[c] || new Set();
  for (const a of C.activeAssets()) if (!a.exclude_allocation) { const v = C.classSplit(a)[c]; if (v) { const k = allocUI.by === 'type' ? (a.asset_type || 'Other') : a.name; by[k] = (by[k] || 0) + v; } }
  if (c === 'Cash & Savings') for (const x of C.activeAccounts().filter(x => !x.exclude_allocation)) { const v = Math.max(0, C.accountBalance(x) * C.fxRate(x.currency)); if (v) { const k = allocUI.by === 'type' ? 'Bank & cash accounts' : x.name; by[k] = (by[k] || 0) + v; } }
  const list = Object.entries(by).sort((x, y) => y[1] - x[1]);
  if (!list.length) return '<div class="tva-sub"><p class="xs muted">Nothing held in this class yet.</p></div>';
  const cols = shades(CLASS_COLORS[c] || '#64748b', list.length), shown = list.filter(([k]) => !hide.has(k)), sum = shown.reduce((s2, [, v]) => s2 + v, 0), all = list.reduce((s2, [, v]) => s2 + v, 0);
  return `<div class="tva-sub drill"><div class="row between" style="margin-bottom:.5rem"><div class="wseg sm"><button data-dby="holding" class="${allocUI.by === 'holding' ? 'on' : ''}">Holdings</button><button data-dby="type" class="${allocUI.by === 'type' ? 'on' : ''}">Types</button></div>
      ${hide.size ? `<button class="link xs" data-dreset="${esc(c)}">Show all</button>` : `<span class="xs muted">${list.length} item${list.length === 1 ? '' : 's'}</span>`}</div>
    <div class="donut-box">${donut(list.map(([k, v], i) => ({ label: k, value: hide.has(k) ? 0 : v, color: cols[i] })), inr(sum), hide.size ? 'Shown' : esc(c))}
      <div class="drill-list">${list.map(([k, v], i) => `<label class="legend-row ${hide.has(k) ? 'off' : ''}" data-k="${esc(k)}"><input type="checkbox" data-dc="${esc(c)}" data-dk="${esc(k)}" ${hide.has(k) ? '' : 'checked'} aria-label="Show ${esc(k)}"><span class="sq" style="background:${cols[i]}"></span><span class="grow truncate">${esc(k)}</span><span class="p">${pct(v / all, 1)}</span><span class="v">${inr(v)}</span></label>`).join('')}</div></div>
    <p class="xs muted" style="margin-top:.5rem">% of ${esc(c)} · ${pct(all / (total || 1), 1)} of your portfolio. Untick to hide from this chart — nothing is saved.</p></div>`;
}
function assetAlloc(el) {
  const targets = S.settingJSON('allocation_targets', {});
  const thr = (Number(S.setting('rebalance_threshold')) || 5) / 100;
  const { by, total } = C.allocation();
  const cats = ASSET_CLASSES.filter(c => (targets[c] || 0) > 0 || (by[c] || 0) > 0);
  const tSum = Object.values(targets).reduce((s, x) => s + Number(x || 0), 0);
  const rows = cats.map(c => { const act = total ? (by[c] || 0) / total : 0, tgt = (Number(targets[c]) || 0) / 100, gap = act - tgt;
    return { c, act, cur: by[c] || 0, tgt, tv: tgt * total, gap, diff: tgt * total - (by[c] || 0) }; });
  const off = rows.filter(r => Math.abs(r.gap) > thr);
  const over = [...rows].sort((a, b) => b.gap - a.gap)[0], under = [...rows].sort((a, b) => a.gap - b.gap)[0];
  const gapTone = r => Math.abs(r.gap) <= thr ? 'g' : r.gap > 0 ? 'r' : Math.abs(r.gap) > 0.2 ? 'r' : 'a';
  const sgn = x => (x >= 0 ? '+' : '−') + (Math.abs(x) * 100).toFixed(1).replace(/\.0$/, '') + '%';
  const tgtList = ASSET_CLASSES.filter(c => targets[c] > 0);
  el.innerHTML = `
  <section class="panel"><div class="row between" style="margin-bottom:1rem"><h3 class="row" style="gap:.5rem">Target allocation${S.setting('allocation_targets') === DEFAULT_SETTINGS.allocation_targets ? '<span class="chip-mini amberc">Default</span>' : ''}</h3><button class="link small row" style="gap:.375rem" data-edit>${icon('pencil', 'icon-svg i12')} Edit</button></div>
    <div class="donut-box tgt-box"><div class="split tall">${tgtList.map(c => `<span data-k="${esc(c)}" style="flex:${targets[c]};background:${CLASS_COLORS[c]}"></span>`).join('')}</div>
    <div class="row wrap" style="gap:.375rem 1rem;margin-top:.625rem">${tgtList.map(c => `<span class="row xs tgt-leg" data-k="${esc(c)}" style="gap:.375rem"><span class="sq" style="background:${CLASS_COLORS[c]}"></span><span class="muted">${esc(c)}</span><b>${targets[c]}%</b></span>`).join('')}</div></div>
    ${tSum !== 100 ? `<p class="neg small" style="margin-top:.5rem">Targets add up to ${tSum}% — make them 100%.</p>` : ''}</section>
  <section class="panel"><h3 style="margin-bottom:.75rem">Current allocation</h3>
    ${total ? `<div class="alert ${off.length ? '' : 'ok'}">${icon(off.length ? 'alert' : 'check')}<span>${off.length ? `Needs rebalancing. ${off.length} categor${off.length > 1 ? 'ies are' : 'y is'} off by over ${pct(thr)}.` : 'Balanced. Every category is within ' + pct(thr) + ' of its target.'}</span></div>` : '<p class="muted small">Add assets to see your allocation.</p>'}
    ${total ? `<div class="donut-box">${donut(rows.map(r => ({ label: r.c, value: r.cur, color: CLASS_COLORS[r.c] })), inr(total), 'Total')}
    <div style="margin-top:.75rem">${rows.filter(r => r.cur > 0).map(r => `<div class="legend-row" data-k="${esc(r.c)}"><span class="sq" style="background:${CLASS_COLORS[r.c]}"></span><span class="grow truncate">${esc(r.c)}</span><span class="p">${pct(r.act, 1)}</span><span class="v">${inr(r.cur)}</span></div>`).join('')}</div></div>
    <div class="tva"><h3 style="margin-bottom:.25rem">Target vs Actual</h3>
      ${rows.map(r => `<div class="tva-row" data-tva="${esc(r.c)}"><div class="row" style="gap:.375rem">${icon('chevr', 'icon-svg i14 muted' + (allocUI.open.has(r.c) ? ' rot' : ''))}<span class="sq" style="background:${CLASS_COLORS[r.c]}"></span><span style="font-weight:500">${esc(r.c)}</span>
        <span class="ml-auto row" style="gap:.5rem"><b>${pct(r.act, 1)}</b><span class="xs muted">/ ${pct(r.tgt)}</span><span class="gap-pill ${gapTone(r)}">${sgn(r.gap)}</span></span></div>
        <div style="margin:.25rem 0 0 1.625rem">${Math.abs(r.gap) <= 0.005 ? '<span class="small pos" style="font-weight:600">On target</span>' : r.diff > 0 ? `<span class="small blue" style="font-weight:600">Add ${inr(r.diff)}</span>` : `<span class="small amber" style="font-weight:600">Reduce ${inr(-r.diff)}</span>`}<span class="xs muted" style="margin-left:.375rem">(${inr(r.cur)})</span></div>
        ${allocUI.open.has(r.c) ? drill(r.c, total) : ''}</div>`).join('')}
    </div>` : ''}</section>
  ${total && rows.length ? `<section class="panel"><h3 class="row" style="gap:.5rem">${icon('target', 'icon-svg i16')} Insights</h3>
    ${over.gap > 0.02 ? `<div class="insight a">${icon('bulb')}<div><b>Trim ${esc(over.c)}</b><p>Overweight by ${(over.gap * 100).toFixed(1)}%. Reducing ${inr(-over.diff)} brings it to your ${pct(over.tgt)} target.</p></div></div>` : ''}
    ${under.gap < -0.02 ? `<div class="insight">${icon('bulb')}<div><b>Boost ${esc(under.c)}</b><p>Underweight by ${(-under.gap * 100).toFixed(1)}%. Adding ${inr(under.diff)} closes the gap to ${pct(under.tgt)}.</p></div></div>
      <div class="insight">${icon('bulb')}<div><b>Next investment</b><p>Route your next SIP or lump-sum to ${esc(under.c)} for the biggest impact on balance.</p></div></div>` : ''}
    ${rows.filter(r => Math.abs(r.gap) <= 0.02 && r.tgt).map(r => `<div class="insight g">${icon('check')}<div><b>${esc(r.c)} on target</b><p>Well within your target range.</p></div></div>`).join('')}</section>` : ''}`;
  el.onclick = e => {
    const by = e.target.closest('[data-dby]'); if (by) { allocUI.by = by.dataset.dby; return assetAlloc(el); }
    const rs = e.target.closest('[data-dreset]'); if (rs) { delete allocUI.hide[rs.dataset.dreset]; return assetAlloc(el); }
    if (e.target.closest('.tva-sub')) return;                       // clicks inside the breakdown don't fold the row
    const tv = e.target.closest('[data-tva]')?.dataset.tva; if (tv) { allocUI.open.has(tv) ? allocUI.open.delete(tv) : allocUI.open.add(tv); return assetAlloc(el); }
  };
  el.onchange = e => { const k = e.target.dataset.dk; if (k == null) return; const c = e.target.dataset.dc, h = allocUI.hide[c] ||= new Set();
    e.target.checked ? h.delete(k) : h.add(k); assetAlloc(el); };
  el.querySelector('[data-edit]').onclick = () => sheet('Target allocation', `<form class="form" id="ta">
    ${ASSET_CLASSES.map(c => `<label>${esc(c)} %<input name="${esc(c)}" type="number" min="0" max="100" step="any" value="${targets[c] || 0}"></label>`).join('')}
    <label>Flag categories off by more than (%)<input name="__thr" type="number" step="any" value="${S.setting('rebalance_threshold') || 5}"></label>
    <p class="hint" id="ta-sum"></p><button class="btn full">Save targets</button></form>`, { onMount(m, close) {
    const f = m.querySelector('#ta');
    const sum = () => { const t = ASSET_CLASSES.reduce((s, c) => s + (Number(f[c].value) || 0), 0); m.querySelector('#ta-sum').textContent = `Total: ${t}%${t !== 100 ? ' (should be 100%)' : ''}`; };
    sum(); f.oninput = sum;
    f.onsubmit = e => { e.preventDefault(); const d = formData(f); const t = {};
      ASSET_CLASSES.forEach(c => { if (Number(d[c]) > 0) t[c] = Number(d[c]); });
      S.setSetting('allocation_targets', JSON.stringify(t)); S.setSetting('rebalance_threshold', d.__thr || 5); close(); toast('Targets saved'); };
  } });
}

/** Portfolio allocation, in the same style as asset allocation: targets, current split (hover a slice or row to focus
 *  it), target vs actual with how much to add or reduce, and plain-language advice — then the invested / current / P&L table. */
const pfUI2 = { open: new Set() };
function portfolioAlloc(el) {
  const P = PF.summary(C.activeAssets().filter(a => a.asset_type !== 'Loan Given' && !a.exclude_allocation));
  const thr = (Number(S.setting('rebalance_threshold')) || 5) / 100, total = P.total;
  const rows = P.rows.sort((a, b) => b.val - a.val).map((x, i) => ({ ...x, color: pfColor(i, x), act: total ? x.val / total : 0, tgt: x.t ?? 0, has: x.t != null }))
    .map(r => ({ ...r, gap: r.act - r.tgt, diff: r.tgt * total - r.val }));
  const withT = rows.filter(r => r.has), tSum = withT.reduce((s, r) => s + r.tgt * 100, 0);
  const off = withT.filter(r => Math.abs(r.gap) > thr);
  const over = [...withT].sort((a, b) => b.gap - a.gap)[0], under = [...withT].sort((a, b) => a.gap - b.gap)[0];
  const gapTone = r => Math.abs(r.gap) <= thr ? 'g' : r.gap > 0 ? 'r' : Math.abs(r.gap) > 0.2 ? 'r' : 'a';
  const sgn = x => (x >= 0 ? '+' : '−') + (Math.abs(x) * 100).toFixed(1).replace(/\.0$/, '') + '%';
  const k = r => 'p:' + r.id;
  const drillPf = r => { const items = [...r.items].sort((a, b) => C.assetValue(b) - C.assetValue(a)); if (!items.length) return '<div class="tva-sub"><p class="xs muted">Nothing in this portfolio yet.</p></div>';
    const cols = shades(r.color.length === 7 ? r.color : '#64748b', items.length), sum = items.reduce((s, a) => s + C.assetValue(a), 0);
    return `<div class="tva-sub drill"><div class="donut-box">${donut(items.map((a, i) => ({ label: a.name, value: C.assetValue(a), color: cols[i], key: 'h:' + a.id })), inr(sum), esc(r.name))}
      <div class="drill-list">${items.map((a, i) => `<div class="legend-row" data-k="h:${a.id}" data-asset="${a.id}"><span class="sq" style="background:${cols[i]}"></span><span class="grow truncate">${esc(a.name)}</span><span class="p">${pct(C.assetValue(a) / (sum || 1), 1)}</span><span class="v">${inr(C.assetValue(a))}</span></div>`).join('')}</div></div>
      <p class="xs muted" style="margin-top:.5rem">% of ${esc(r.name)} · ${pct(r.act, 1)} of your portfolio. Tap a holding to open it.</p></div>`; };
  el.innerHTML = `
  <section class="panel"><div class="row between" style="margin-bottom:1rem"><h3>Target allocation</h3><button class="link small row" style="gap:.375rem" data-pfedit>${icon('pencil', 'icon-svg i12')} Edit</button></div>
    ${withT.length ? `<div class="donut-box tgt-box"><div class="split tall">${withT.map(r => `<span data-k="${esc(k(r))}" style="flex:${r.tgt};background:${r.color}"></span>`).join('')}</div>
      <div class="row wrap" style="gap:.375rem 1rem;margin-top:.625rem">${withT.map(r => `<span class="row xs tgt-leg" data-k="${esc(k(r))}" style="gap:.375rem"><span class="sq" style="background:${r.color}"></span><span class="muted">${esc(r.name)}</span><b>${pct(r.tgt)}</b></span>`).join('')}</div></div>
      ${Math.abs(tSum - 100) > 0.01 ? `<p class="neg small" style="margin-top:.5rem">Targets add up to ${Math.round(tSum * 10) / 10}% — make them 100%.</p>` : ''}`
    : '<p class="muted small">No targets yet. Tap Edit to name your portfolios (e.g. INDIA STOCK, US STOCK, GOLD) and give each a target %.</p>'}</section>
  <section class="panel"><div class="row between" style="margin-bottom:.75rem"><h3>Current allocation</h3><button class="link small row" style="gap:.375rem" data-pfedit>${icon('pencil', 'icon-svg i12')} Edit</button></div>
    ${total ? `${withT.length ? `<div class="alert ${off.length ? '' : 'ok'}">${icon(off.length ? 'alert' : 'check')}<span>${off.length ? `Needs rebalancing. ${off.length} portfolio${off.length > 1 ? 's are' : ' is'} off by over ${pct(thr)}.` : 'Balanced. Every portfolio is within ' + pct(thr) + ' of its target.'}</span></div>` : ''}
    <div class="donut-box">${donut(rows.map(r => ({ label: r.name, value: r.val, color: r.color, key: k(r) })), inr(total), 'Total')}
    <div style="margin-top:.75rem">${rows.filter(r => r.val > 0).map(r => `<div class="legend-row" data-k="${esc(k(r))}"><span class="sq" style="background:${r.color}"></span><span class="grow truncate">${esc(r.name)}</span><span class="p">${pct(r.act, 1)}</span><span class="v">${inr(r.val)}</span></div>`).join('')}</div></div>
    <div class="tva"><h3 style="margin-bottom:.25rem">Target vs Actual</h3>
      ${rows.map(r => `<div class="tva-row" data-tva="${esc(r.id)}"><div class="row" style="gap:.375rem">${icon('chevr', 'icon-svg i14 muted' + (pfUI2.open.has(r.id) ? ' rot' : ''))}<span class="sq" style="background:${r.color}"></span><span style="font-weight:500">${esc(r.name)}</span>
        <span class="ml-auto row" style="gap:.5rem"><b>${pct(r.act, 1)}</b>${r.has ? `<span class="xs muted">/ ${pct(r.tgt)}</span><span class="gap-pill ${gapTone(r)}">${sgn(r.gap)}</span>` : '<span class="xs muted">no target</span>'}</span></div>
        <div style="margin:.25rem 0 0 1.625rem">${!r.has ? '' : Math.abs(r.gap) <= 0.005 ? '<span class="small pos" style="font-weight:600">On target</span>' : r.diff > 0 ? `<span class="small blue" style="font-weight:600">Add ${inr(r.diff)}</span>` : `<span class="small amber" style="font-weight:600">Reduce ${inr(-r.diff)}</span>`}<span class="xs muted" style="margin-left:.375rem">(${inr(r.val)})</span></div>
        ${pfUI2.open.has(r.id) ? drillPf(r) : ''}</div>`).join('')}
    </div>` : '<p class="muted small">Add holdings to see your allocation.</p>'}</section>
  ${total && withT.length ? `<section class="panel"><h3 class="row" style="gap:.5rem">${icon('target', 'icon-svg i16')} Insights</h3>
    ${over.gap > 0.02 ? `<div class="insight a">${icon('bulb')}<div><b>Trim ${esc(over.name)}</b><p>You planned ${pct(over.tgt)} but it's ${pct(over.act, 1)} now (overweight by ${(over.gap * 100).toFixed(1)}%). Reducing ${inr(-over.diff)} brings it back to target.</p></div></div>` : ''}
    ${under.gap < -0.02 ? `<div class="insight">${icon('bulb')}<div><b>Boost ${esc(under.name)}</b><p>You planned ${pct(under.tgt)} but it's ${pct(under.act, 1)} now (underweight by ${(-under.gap * 100).toFixed(1)}%). Adding ${inr(under.diff)} closes the gap.</p></div></div>
      <div class="insight">${icon('bulb')}<div><b>Next investment</b><p>Route your next SIP or lump-sum to ${esc(under.name)} for the biggest impact on balance.</p></div></div>` : ''}
    ${withT.filter(r => Math.abs(r.gap) <= 0.02).map(r => `<div class="insight g">${icon('check')}<div><b>${esc(r.name)} on target</b><p>Within your target range.</p></div></div>`).join('')}</section>` : ''}
  ${portfolioTable(P)}`;
  el.onclick = e => {
    if (e.target.closest('[data-pfedit]')) return portfolioEditor(() => portfolioAlloc(el));
    const as = e.target.closest('.tva-sub [data-asset]')?.dataset.asset; if (as) return openAssetDetail(as);
    if (e.target.closest('.tva-sub')) return;
    const tv = e.target.closest('[data-tva]')?.dataset.tva; if (tv != null) { pfUI2.open.has(tv) ? pfUI2.open.delete(tv) : pfUI2.open.add(tv); return portfolioAlloc(el); }
    const pf = e.target.closest('[data-pf]')?.dataset.pf; if (pf != null) return portfolioSheet(pf, () => portfolioAlloc(el));
  };
}
/** Your portfolios (editable), like an "overall portfolio" sheet: a pie of how your money is split, then invested,
 *  value now, P&L, share and the gap to each target. Tap a portfolio for its own sheet. */
const pfColor = (i, x) => x.id === '' ? '#94a3b8' : PALETTE[i % PALETTE.length];
function portfolioTable(P) {
  if (!P.rows.length) return '';
  const rows = P.rows.sort((a, b) => b.val - a.val), sgn = x => (x >= 0 ? '+' : '−');
  const tgt = x => x.t == null ? '<span class="muted">—</span>' : `${pct(x.t)}<span class="xs ${Math.abs(x.gapAmt) < P.total * 0.005 ? 'pos' : x.gapAmt > 0 ? 'blue' : 'amber'}" style="display:block">${Math.abs(x.gapAmt) < P.total * 0.005 ? 'on target' : x.gapAmt > 0 ? `add ${inr(x.gapAmt)}` : `reduce ${inr(-x.gapAmt)}`}</span>`;
  const line = (x, i) => `<tr data-pf="${esc(x.id)}" class="tap"><td><span class="sq" style="background:${pfColor(i, x)}"></span> ${esc(x.name)} <span class="xs muted">${x.items.length}</span></td><td>${inr(x.inv)}</td><td>${inr(x.val)}</td>
    <td class="${x.pl >= 0 ? 'pos' : 'neg'}">${sgn(x.pl)}${inr(Math.abs(x.pl))}<span class="xs" style="display:block">${x.inv ? pct(x.pl / x.inv, 1) : '—'}</span></td><td>${pct(x.share, 1)}</td>${P.targets ? `<td>${tgt(x)}</td>` : ''}</tr>`;
  const pl = P.total - P.inv;
  return `<section class="card"><div class="row between base"><h2>Invested, current &amp; P&amp;L</h2><button class="link small row" style="gap:.375rem" data-pfedit>${icon('pencil', 'icon-svg i14')} Edit</button></div>
    <div class="pfo-top"><div class="pfo-pie donut-box"><p class="label" style="text-align:center;margin:0 0 .375rem">Portfolio allocation</p>${pie(rows.map((x, i) => ({ label: x.name, value: x.val, color: pfColor(i, x), key: 'pf' + x.id })), 'Portfolio allocation')}
      <div class="pfo-legend">${rows.map((x, i) => `<span class="pfo-lg" data-k="pf${esc(x.id)}"><span class="sq" style="background:${pfColor(i, x)}"></span>${esc(x.name)}</span>`).join('')}</div></div>
    <div class="pfo-kpis"><div><span class="label">Total invested</span><p class="val">${inr(P.inv)}</p></div><div><span class="label">Total current</span><p class="val">${inr(P.total)}</p></div>
      <div><span class="label">Profit / loss</span><p class="val ${pl >= 0 ? 'pos' : 'neg'}">${sgn(pl)}${inr(Math.abs(pl))} <small>${P.inv ? pct(pl / P.inv, 1) : ''}</small></p></div></div></div>
    <div class="tbl-wrap"><table class="pfo-tbl"><thead><tr><th>Portfolio</th><th>Invested</th><th>Current</th><th>P&amp;L</th><th>Allocation</th>${P.targets ? '<th>Target</th>' : ''}</tr></thead><tbody>
    ${rows.map(line).join('')}
    <tr class="tot"><td>Overall</td><td>${inr(P.inv)}</td><td>${inr(P.total)}</td><td class="${pl >= 0 ? 'pos' : 'neg'}">${sgn(pl)}${inr(Math.abs(pl))}<span class="xs" style="display:block">${P.inv ? pct(pl / P.inv, 1) : '—'}</span></td><td>100%</td>${P.targets ? '<td></td>' : ''}</tr></tbody></table></div>
    <div class="pfo-list">${rows.map((x, i) => `<div class="dash-pf tap" data-pf="${esc(x.id)}"><div class="row between"><b class="small"><span class="sq" style="background:${pfColor(i, x)}"></span> ${esc(x.name)} <span class="xs muted">${x.items.length}</span></b><b class="small">${inr(x.val)} ${icon('chevr', 'icon-svg i12 muted')}</b></div>
      <div class="row between xs" style="margin-top:.25rem"><span class="muted">Invested ${inr(x.inv)}</span><span class="${x.pl >= 0 ? 'pos' : 'neg'}">${sgn(x.pl)}${inr(Math.abs(x.pl))} (${x.inv ? pct(x.pl / x.inv, 1) : '—'})</span></div>
      <div class="row between xs muted" style="margin-top:.25rem"><span>${pct(x.share, 1)} of total</span>${x.t != null ? `<span>target ${tgt(x).replace('display:block', 'display:inline;margin-left:.375rem')}</span>` : ''}</div></div>`).join('')}</div>
    <p class="xs muted" style="margin:.625rem 0 0">Foreign holdings count at the rupee rate you paid, so their P&amp;L includes the currency move. Tap a portfolio to see its holdings.</p></section>`;
}
/** One portfolio's own sheet: pie of its holdings, then name · invested · current · P&L · allocation, in the holding's
 *  currency and in rupees (like "Invested amount ($) / (₹)" in a US sheet), with the totals underneath. */
function portfolioSheet(id, onDone) {
  const x = PF.summary().rows.find(r => r.id === id); if (!x) return;
  const items = [...x.items].sort((a, b) => C.assetValue(b) - C.assetValue(a)), total = x.val || 1;
  const curs = [...new Set(items.map(a => a.currency || 'INR'))], one = curs.length === 1 && curs[0] !== 'INR' ? curs[0] : null, foreign = items.some(a => (a.currency || 'INR') !== 'INR');
  const fx = (n, c) => `${c === 'INR' ? '₹' : c + ' '}${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const rows = items.map((a, i) => { const inv = C.assetInvested(a), val = C.assetValue(a), pl = val - inv, c = a.currency || 'INR';
    return `<tr data-asset="${a.id}" class="tap"><td><span class="sq" style="background:${PALETTE[i % PALETTE.length]}"></span> ${esc(a.name)}</td>
      ${foreign ? `<td>${c === 'INR' ? '<span class="muted">—</span>' : fx(a.invested, c)}</td>` : ''}<td>${inr(inv)}</td>${foreign ? `<td>${c === 'INR' ? '<span class="muted">—</span>' : fx(a.current_value, c)}</td>` : ''}<td>${inr(val)}</td>
      <td class="${pl >= 0 ? 'pos' : 'neg'}">${pl >= 0 ? '+' : '−'}${inr(Math.abs(pl))}<span class="xs" style="display:block">${inv ? pct(pl / inv, 1) : '—'}</span></td><td>${pct(val / total, 1)}</td></tr>`; }).join('');
  const cards = items.map((a, i) => { const inv = C.assetInvested(a), val = C.assetValue(a), pl = val - inv, c = a.currency || 'INR';
    return `<div class="pfo-hcard tap" data-asset="${a.id}"><div class="row between"><b class="small truncate"><span class="sq" style="background:${PALETTE[i % PALETTE.length]}"></span> ${esc(a.name)}</b><span class="small">${pct(val / total, 1)}</span></div>
      <div class="pfo-hgrid"><div><span class="label">Invested</span><p>${c !== 'INR' ? `${fx(a.invested, c)}<span class="xs muted" style="display:block">${inr(inv)}</span>` : inr(inv)}</p></div>
        <div><span class="label">Current</span><p>${c !== 'INR' ? `${fx(a.current_value, c)}<span class="xs muted" style="display:block">${inr(val)}</span>` : inr(val)}</p></div>
        <div><span class="label">P&amp;L</span><p class="${pl >= 0 ? 'pos' : 'neg'}">${pl >= 0 ? '+' : '−'}${inr(Math.abs(pl))}<span class="xs" style="display:block">${inv ? pct(pl / inv, 1) : '—'}</span></p></div></div></div>`; }).join('');
  const sumF = k => items.reduce((s, a) => s + (Number(a[k]) || 0), 0), pl = x.val - x.inv;
  sheet(`${x.name} portfolio`, `<div class="pfo-sheet">
    ${items.length ? `<div class="pfo-top"><div class="pfo-pie"><p class="label" style="text-align:center;margin:0 0 .375rem">${esc(x.name)} allocation</p>${pie(items.map((a, i) => ({ label: a.name, value: C.assetValue(a), color: PALETTE[i % PALETTE.length], key: a.id })), x.name + ' allocation')}</div>
      <div class="pfo-kpis">${one ? `<div><span class="label">Total invested (${one})</span><p class="val">${fx(sumF('invested'), one)}</p></div>` : ''}<div><span class="label">Total invested (₹)</span><p class="val">${inr(x.inv)}</p></div>
        ${one ? `<div><span class="label">Total current (${one})</span><p class="val">${fx(sumF('current_value'), one)}</p></div>` : ''}<div><span class="label">Total current (₹)</span><p class="val">${inr(x.val)}</p></div>
        <div><span class="label">Profit / loss</span><p class="val ${pl >= 0 ? 'pos' : 'neg'}">${pl >= 0 ? '+' : '−'}${inr(Math.abs(pl))} <small>${x.inv ? pct(pl / x.inv, 1) : ''}</small></p></div></div></div>
    <div class="pfo-hlist">${cards}</div>
    <div class="tbl-wrap pfo-hwrap"><table class="pfo-tbl pfo-tbl-h"><thead><tr><th>Name</th>${foreign ? '<th>Invested</th>' : ''}<th>Invested (₹)</th>${foreign ? '<th>Current</th>' : ''}<th>Current (₹)</th><th>P&amp;L</th><th>Allocation</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr class="tot"><td>Total</td>${foreign ? `<td>${one ? fx(sumF('invested'), one) : ''}</td>` : ''}<td>${inr(x.inv)}</td>${foreign ? `<td>${one ? fx(sumF('current_value'), one) : ''}</td>` : ''}<td>${inr(x.val)}</td><td class="${pl >= 0 ? 'pos' : 'neg'}">${pl >= 0 ? '+' : '−'}${inr(Math.abs(pl))}</td><td>100%</td></tr></tfoot></table></div>`
    : '<p class="muted">No holdings in this portfolio yet. Edit it to pick holdings or change its rule.</p>'}
    <p class="xs muted" style="margin:.75rem 0 0">${x.id ? `Takes ${esc(PF.describe(x))}.` : 'Holdings that no portfolio takes.'} Tap a holding to open it.</p>
    <div class="row gap" style="margin-top:.75rem"><button class="btn ghost grow" data-close>Close</button><button class="btn grow" data-pfe>${icon('pencil', 'icon-svg i14')} Edit portfolios</button></div></div>`,
  { wide: true, onMount(m, close) {
    m.addEventListener('click', e => {
      const as = e.target.closest('[data-asset]')?.dataset.asset; if (as) { close(); setTimeout(() => openAssetDetail(as), 60); return; }
      if (e.target.closest('[data-pfe]')) { close(); setTimeout(() => portfolioEditor(onDone), 60); }
    });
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
function geography(el, mode = 'All assets') {
  const list = C.activeAssets().filter(a => mode === 'All assets' || a.category === 'Equity');
  const total = list.reduce((s, a) => s + C.assetValue(a), 0) || 1;
  const india = list.filter(a => (a.geography || 'India') === 'India').reduce((s, a) => s + C.assetValue(a), 0);
  const by = {}, cur = {};
  list.forEach(a => { by[a.geography || 'India'] = (by[a.geography || 'India'] || 0) + C.assetValue(a); cur[a.currency || 'INR'] = (cur[a.currency || 'INR'] || 0) + C.assetValue(a); });
  const glob = list.filter(a => a.geography === 'Global').length;
  el.innerHTML = `
  <div class="seg small">${['All assets', 'Equity only'].map(m => `<button data-m="${m}" class="${m === mode ? 'on' : ''}">${m}</button>`).join('')}</div>
  <section class="card"><h2>India vs International</h2>
    <div class="split"><span style="flex:${india};background:var(--brand)" data-tip="India: ${inr(india)}"></span><span style="flex:${total - india};background:#3b6fe0" data-tip="International: ${inr(total - india)}"></span></div>
    <div class="stat-grid"><div><p class="mid">${pct(india / total, 1)}</p><p class="small muted">India · ${inr(india)}</p></div><div><p class="mid">${pct((total - india) / total, 1)}</p><p class="small muted">International · ${inr(total - india)}</p></div></div></section>
  <section class="card"><h2>By region</h2>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v], i) => `<div class="kv"><span>${esc(k)}</span><span><b>${pct(v / total, 1)}</b> ${inr(v)}</span></div>${bar(v / total, PALETTE[i % PALETTE.length], `${k}: ${inr(v)} · ${pct(v / total, 1)}`)}`).join('') || '<p class="muted">No holdings.</p>'}
    ${glob ? `<p class="hint">${glob} holding${glob > 1 ? 's are' : ' is'} tagged Global. Set a country on the holding to break ${glob > 1 ? 'them' : 'it'} out.</p>` : ''}</section>
  <section class="card"><h2>Currency exposure</h2><p class="muted small">What your holdings are denominated in. Separate from region: an INR fund can hold US stocks.</p>
    ${Object.entries(cur).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="kv"><span>${esc(k)}${k !== 'INR' ? ` <span class="xs muted">1 ${esc(k)} = ₹${C.fxRate(k).toLocaleString('en-IN', { maximumFractionDigits: 2 })}${S.settingJSON('fx_manual', {})[k] ? ' (your rate)' : ''}</span>` : ''}</span><span><b>${pct(v / total, 1)}</b> ${inr(v)}</span></div>${bar(v / total, '#3b6fe0', `${k}: ${inr(v)}`)}`).join('')}
    <div class="row between" style="margin-top:.75rem"><span class="xs muted">${fxAgo() ? `${esc(S.setting('fx_src') || 'Live rates')} · updated ${fxAgo()}` : 'Rates update automatically when online'}</span><button class="link small" data-fx>View / edit rates →</button></div></section>`;
  el.onclick = e => {
    if (e.target.dataset.m) geography(el, e.target.dataset.m);
    if (e.target.hasAttribute('data-fx')) fxSheet(Object.keys(cur));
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
