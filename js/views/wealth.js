// Wealth: Assets · Liabilities · Insights · Allocation (asset / geography / SIP plan) · Snapshots
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES, GEOGRAPHIES, DEFAULT_SETTINGS } from '../schema.js';
import { icon } from '../icons.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, bar, lineChart, barChart, donut, CLASS_COLORS, PALETTE, menu } from '../ui.js';
import { lucide } from '../caticons.js';
import { renderAssets, openAssetForm, openAssetDetail, openAddPicker, renderAssetPage, assetsHeader } from './assets.js';
import { renderLiabilities, openLoanForm, renderLoanPage } from './loans.js';
import { takeSnapshot } from './overview.js';

const TABS = [['assets', 'Assets'], ['liabilities', 'Liabilities'], ['insights', 'Insights'], ['allocation', 'Allocation']];

export function render(root, { query, sub, id }) {
  if (sub === 'asset') return renderAssetPage(root, id);
  if (sub === 'loan') return renderLoanPage(root, id);
  let tab = query.get('tab') || 'assets';
  if (tab === 'snapshots') { tab = 'insights'; query.set('view', 'snapshots'); }
  if (query.get('new') === 'asset') { history.replaceState(null, '', '#/wealth'); setTimeout(() => openAddPicker('asset'), 50); }
  if (query.get('new') === 'liability') { history.replaceState(null, '', '#/wealth?tab=liabilities'); setTimeout(() => openAddPicker('liability'), 50); }
  const nAssets = S.all('Assets').filter(a => a.status !== 'closed').length;
  const HEAD = { assets: ['Assets', `${nAssets} asset${nAssets === 1 ? '' : 's'}`], liabilities: ['Liabilities', 'Track your debts'], insights: ['Insights', 'Gains, asset classes and biggest holdings'], allocation: ['Allocation', 'Asset allocation & rebalancing'] }[tab] || ['Wealth', ''];
  root.innerHTML = `<div class="pg-head"><div style="min-width:0"><h1>${HEAD[0]}</h1><p class="page-sub">${esc(HEAD[1])}</p></div><div class="pg-act" id="wact"></div></div>
    <nav class="subnav sticky">${TABS.map(([k, l]) => `<a href="#/wealth?tab=${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav><div id="wtab"></div>`;
  const el = root.querySelector('#wtab'), act = root.querySelector('#wact');
  if (tab === 'assets') { renderAssets(el, query.get('cls')); assetsHeader(act, el); }
  else if (tab === 'liabilities') renderLiabilities(el, act);
  else if (tab === 'insights') insightsTab(el, query.get('view') || 'investments');
  else allocation(el, query.get('view') || 'asset');
}

// ── Insights (Investments | Snapshots) ──────────────────────────────
function insightsTab(el, view) {
  el.innerHTML = `<div class="seg">${[['investments', 'Investments'], ['snapshots', 'Snapshots']].map(([k, l]) => `<button data-iv="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="iv"></div>`;
  el.querySelector('.seg').onclick = e => { const v = e.target.closest('[data-iv]')?.dataset.iv; if (v) location.hash = `#/wealth?tab=insights&view=${v}`; };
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
    <div class="row between" style="margin-top:.75rem"><span style="font-size:.9375rem">${esc(sel.label)}: ${inr(sel.value)}</span><a class="arrow-link small" href="#/money?type=All&category=Investment&from=${C.monthRange(selM)[0]}&to=${C.monthRange(selM)[1]}">See transactions ${icon('chevr', 'icon-svg i12')}</a></div>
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
    const hb = e.target.closest('#mi-chart .hit-bar'); if (hb) { insUI.m = [...el.querySelectorAll('#mi-chart .hit-bar')].indexOf(hb); insights(el); }
  };
}

// ── Allocation ──────────────────────────────────────────────────────
function allocation(el, view) {
  const sub = [['asset', 'Asset allocation'], ['geography', 'Geography'], ['sip', 'Monthly SIP plan']];
  const short = { asset: 'Allocation', geography: 'Geography', sip: 'SIP' };
  el.innerHTML = `<div class="seg">${sub.map(([k]) => `<button data-v="${k}" class="${k === view ? 'on' : ''}">${short[k]}</button>`).join('')}</div><div id="av"></div>`;
  el.querySelector('.seg').onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) location.hash = `#/wealth?tab=allocation&view=${v}`; };
  ({ asset: assetAlloc, geography, sip })[view](el.querySelector('#av'));
}

const allocUI = { open: new Set(), sel: null };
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
    <div class="split tall">${tgtList.map(c => `<span style="flex:${targets[c]};background:${CLASS_COLORS[c]}" data-tip="${esc(c)} target: ${targets[c]}% · ${inr(total * targets[c] / 100)}"></span>`).join('')}</div>
    <div class="row wrap" style="gap:.375rem 1rem;margin-top:.625rem">${tgtList.map(c => `<span class="row xs" style="gap:.375rem"><span class="sq" style="background:${CLASS_COLORS[c]}"></span><span class="muted">${esc(c)}</span><b>${targets[c]}%</b></span>`).join('')}</div>
    ${tSum !== 100 ? `<p class="neg small" style="margin-top:.5rem">Targets add up to ${tSum}% — make them 100%.</p>` : ''}</section>
  <section class="panel"><h3 style="margin-bottom:.75rem">Current allocation</h3>
    ${total ? `<div class="alert ${off.length ? '' : 'ok'}">${icon(off.length ? 'alert' : 'check')}<span>${off.length ? `Needs rebalancing. ${off.length} categor${off.length > 1 ? 'ies are' : 'y is'} off by over ${pct(thr)}.` : 'Balanced. Every category is within ' + pct(thr) + ' of its target.'}</span></div>` : '<p class="muted small">Add assets to see your allocation.</p>'}
    ${total ? `<div class="donut-box">${donut(rows.map(r => ({ label: r.c, value: r.cur, color: CLASS_COLORS[r.c] })), inr(total), 'Total')}
    <div style="margin-top:.75rem">${rows.filter(r => r.cur > 0).map(r => `<div class="legend-row" data-k="${esc(r.c)}"><span class="sq" style="background:${CLASS_COLORS[r.c]}"></span><span class="grow truncate">${esc(r.c)}</span><span class="p">${pct(r.act, 1)}</span><span class="v">${inr(r.cur)}</span></div>`).join('')}</div></div>
    <div class="tva"><h3 style="margin-bottom:.25rem">Target vs Actual</h3>
      ${rows.map(r => `<div class="tva-row" data-tva="${esc(r.c)}"><div class="row" style="gap:.375rem">${icon('chevr', 'icon-svg i14 muted' + (allocUI.open.has(r.c) ? ' rot' : ''))}<span class="sq" style="background:${CLASS_COLORS[r.c]}"></span><span style="font-weight:500">${esc(r.c)}</span>
        <span class="ml-auto row" style="gap:.5rem"><b>${pct(r.act, 1)}</b><span class="xs muted">/ ${pct(r.tgt)}</span><span class="gap-pill ${gapTone(r)}">${sgn(r.gap)}</span></span></div>
        <div style="margin:.25rem 0 0 1.625rem">${Math.abs(r.gap) <= 0.005 ? '<span class="small pos" style="font-weight:600">On target</span>' : r.diff > 0 ? `<span class="small blue" style="font-weight:600">Add ${inr(r.diff)}</span>` : `<span class="small amber" style="font-weight:600">Reduce ${inr(-r.diff)}</span>`}<span class="xs muted" style="margin-left:.375rem">(${inr(r.cur)})</span></div>
        ${allocUI.open.has(r.c) ? `<div class="tva-sub">${(() => { const by = {}; for (const a of C.activeAssets()) if (!a.exclude_allocation) { const v = C.classSplit(a)[r.c]; if (v) by[a.asset_type] = (by[a.asset_type] || 0) + v; }
          if (r.c === 'Cash & Savings') { const cash = C.activeAccounts().filter(x => !x.exclude_allocation).reduce((s2, x) => s2 + Math.max(0, C.accountBalance(x)), 0); if (cash) by['Bank & cash accounts'] = (by['Bank & cash accounts'] || 0) + cash; }
          return Object.entries(by).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<div class="snap-item"><span>${esc(k)}</span><span><b>${pct(total ? v / total : 0, 1)}</b> <span class="xs muted">${inr(v)}</span></span></div>`).join('') || '<p class="xs muted">Nothing held in this class yet.</p>'; })()}</div>` : ''}</div>`).join('')}
    </div>` : ''}</section>
  ${total && rows.length ? `<section class="panel"><h3 class="row" style="gap:.5rem">${icon('target', 'icon-svg i16')} Insights</h3>
    ${over.gap > 0.02 ? `<div class="insight a">${icon('bulb')}<div><b>Trim ${esc(over.c)}</b><p>Overweight by ${(over.gap * 100).toFixed(1)}%. Reducing ${inr(-over.diff)} brings it to your ${pct(over.tgt)} target.</p></div></div>` : ''}
    ${under.gap < -0.02 ? `<div class="insight">${icon('bulb')}<div><b>Boost ${esc(under.c)}</b><p>Underweight by ${(-under.gap * 100).toFixed(1)}%. Adding ${inr(under.diff)} closes the gap to ${pct(under.tgt)}.</p></div></div>
      <div class="insight">${icon('bulb')}<div><b>Next investment</b><p>Route your next SIP or lump-sum to ${esc(under.c)} for the biggest impact on balance.</p></div></div>` : ''}
    ${rows.filter(r => Math.abs(r.gap) <= 0.02 && r.tgt).map(r => `<div class="insight g">${icon('check')}<div><b>${esc(r.c)} on target</b><p>Well within your target range.</p></div></div>`).join('')}</section>` : ''}`;
  el.addEventListener('click', e => {
    const tv = e.target.closest('[data-tva]')?.dataset.tva; if (tv) { allocUI.open.has(tv) ? allocUI.open.delete(tv) : allocUI.open.add(tv); return assetAlloc(el); }
  }, { once: true });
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
    ${Object.entries(cur).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span><b>${pct(v / total, 1)}</b> ${inr(v)}</span></div>${bar(v / total, '#3b6fe0', `${k}: ${inr(v)}`)}`).join('')}
    <button class="link small" data-fx>Set exchange rates →</button></section>`;
  el.onclick = e => {
    if (e.target.dataset.m) geography(el, e.target.dataset.m);
    if (e.target.hasAttribute('data-fx')) fxSheet();
  };
}

function fxSheet() {
  const rates = S.settingJSON('fx_rates', {});
  const curs = ['USD', 'EUR', 'GBP', 'SGD', 'AED', 'CAD', 'AUD', 'JPY', 'CHF'];
  const def = C.FX;
  sheet('Exchange rates (₹ per unit)', `<form class="form" id="fx">${curs.map(c => `<label>${c}<input name="${c}" type="number" step="any" value="${rates[c] || def[c]}"></label>`).join('')}
    <p class="hint">Used to convert holdings in other currencies to ₹. Update them when you like.</p><button class="btn full">Save</button></form>`, { onMount(el, close) {
    el.querySelector('#fx').onsubmit = e => { e.preventDefault(); const d = formData(e.target); const out = {}; curs.forEach(c => out[c] = Number(d[c]) || def[c]); S.setSetting('fx_rates', JSON.stringify(out)); close(); toast('Rates saved'); };
  } });
}

function sip(el) {
  const budget = Number(S.setting('sip_budget')) || 0;
  const plan = S.all('SipPlan');
  const m = C.ym(), [from, to] = C.monthRange(m);
  const txs = C.txInRange(from, to).filter(t => t.type === 'Expense' && C.categoryOf(t) === 'Investment');
  const done = name => txs.filter(t => (t.description || '').toLowerCase().includes(name.toLowerCase())).reduce((s, t) => s + Number(t.amount), 0);
  const totalPct = plan.reduce((s, p) => s + (Number(p.percent) || 0), 0);
  el.innerHTML = `
  <section class="card"><div class="row between"><div><h2>Monthly investment plan</h2><p class="muted small">Track how much you invest each month in each instrument</p></div></div>
    <div class="row between"><div><p class="eyebrow">Monthly budget</p><p class="mid">${inr(budget, { full: true })}</p></div><button class="btn small ghost" data-budget>${budget ? 'Change' : 'Set budget'}</button></div>
    ${totalPct && totalPct !== 100 ? `<p class="neg small">Split adds up to ${totalPct}% — make it 100%.</p>` : ''}</section>
  ${plan.length ? `<section class="card flush"><ul class="list">${plan.map(p => { const planned = budget * (Number(p.percent) || 0) / 100, did = done(p.instrument);
    return `<li data-sip="${p.id}"><div class="grow"><b>${esc(p.instrument)}</b><span class="muted small">${p.percent}% · plan ${inr(planned)} · invested ${inr(did)} this month</span>${bar(planned ? did / planned : 0, did >= planned ? 'var(--pos)' : 'var(--brand)')}</div>
      <span class="status ${did >= planned && planned ? 'ok' : did ? 'warn' : 'bad'}">${did >= planned && planned ? 'Done' : did ? 'Partly' : 'Pending'}</span></li>`; }).join('')}</ul></section>`
    : `<section class="card center"><p class="big-icon">💰</p><b>No monthly SIP plan yet</b><p class="muted">Enter a total monthly amount, then add each instrument as a percentage — e.g. Nifty 50 at 50%.</p></section>`}
  <button class="btn full" data-add>+ Add instrument</button>
  <p class="hint">"Invested this month" matches Investment transactions whose description contains the instrument name.</p>`;
  el.onclick = e => {
    if (e.target.closest('[data-budget]')) sheet('Monthly SIP budget', `<form class="form" id="sb"><label>Amount per month<input name="b" type="number" step="any" value="${budget || ''}"></label><button class="btn full">Save</button></form>`,
      { onMount(m, close) { m.querySelector('#sb').onsubmit = ev => { ev.preventDefault(); S.setSetting('sip_budget', Number(ev.target.b.value) || 0); close(); }; } });
    const id = e.target.closest('[data-sip]')?.dataset.sip;
    if (id || e.target.closest('[data-add]')) {
      const p = id ? S.get('SipPlan', id) : { instrument: '', percent: '', asset_id: '' };
      sheet(id ? 'Edit instrument' : 'Add instrument', `<form class="form" id="sp"><label>Instrument<input name="instrument" value="${esc(p.instrument)}" required list="sp-list"></label>
        <datalist id="sp-list">${C.activeAssets().map(a => `<option value="${esc(a.name)}">`).join('')}</datalist>
        <label>% of monthly budget<input name="percent" type="number" step="any" value="${esc(p.percent)}" required></label>
        <div class="row gap">${id ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : ''}<button class="btn grow">Save</button></div></form>`, { onMount(m, close) {
        m.querySelector('#sp').onsubmit = ev => { ev.preventDefault(); const d = formData(ev.target); d.percent = Number(d.percent);
          if (id) S.update('SipPlan', id, d); else S.add('SipPlan', d); close(); };
        m.querySelector('#del')?.addEventListener('click', () => { S.remove('SipPlan', id); close(); });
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
  ${snaps.length ? `<section class="card"><h3>${{ net_worth: 'Net worth', total_assets: 'Assets', total_liabilities: 'Liabilities' }[metric]} history</h3><p class="xs muted">Values in ₹ INR</p>${pts.length > 1 ? lineChart(pts, { color: metric === 'total_liabilities' ? 'var(--neg)' : 'var(--brand)' }) : '<p class="muted small">Take one more snapshot to see the chart.</p>'}</section>` : ''}
  ${st ? `<div class="stack"><div class="stat"><span class="label">Growth</span><b class="${st.growth >= 0 ? 'pos' : 'neg'}">${inr(st.growth, { sign: true })}</b><span class="xs muted">${pct(st.growthPct, 1)} total</span></div>
    <div class="stat"><span class="label">Best month</span><b class="pos">${inr(st.best.d, { sign: true })}</b><span class="xs muted">${new Date(st.best.date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span></div>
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
