// Wealth: Assets · Liabilities · Insights · Allocation (asset / geography / SIP plan) · Snapshots
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES, GEOGRAPHIES } from '../schema.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, bar, lineChart, barChart, donut, CLASS_COLORS, PALETTE } from '../ui.js';
import { renderAssets, openAssetForm, openAssetDetail } from './assets.js';
import { renderLiabilities, openLoanForm } from './loans.js';
import { takeSnapshot } from './overview.js';

const TABS = [['assets', 'Assets'], ['liabilities', 'Liabilities'], ['insights', 'Insights'], ['allocation', 'Allocation'], ['snapshots', 'Snapshots']];

export function render(root, { query }) {
  const tab = query.get('tab') || 'assets';
  if (query.get('new') === 'asset') { history.replaceState(null, '', '#/wealth'); setTimeout(() => openAssetForm(), 50); }
  if (query.get('new') === 'liability') { history.replaceState(null, '', '#/wealth?tab=liabilities'); setTimeout(() => openLoanForm(), 50); }
  const w = C.wealth();
  root.innerHTML = `<h1>Wealth</h1>
    <p class="muted">Net worth <b class="${w.netWorth >= 0 ? '' : 'neg'}">${inr(w.netWorth)}</b> · assets ${inr(w.assets)} · liabilities ${inr(w.liabilities)}</p>
    <nav class="subnav">${TABS.map(([k, l]) => `<a href="#/wealth?tab=${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav><div id="wtab"></div>`;
  const el = root.querySelector('#wtab');
  ({ assets: renderAssets, liabilities: renderLiabilities, insights, allocation: el2 => allocation(el2, query.get('view') || 'asset'), snapshots })[tab]?.(el);
}

// ── Insights ────────────────────────────────────────────────────────
function insights(el) {
  const inv = C.investments();
  const months = Array.from({ length: 12 }, (_, i) => C.addMonths(C.ym(), i - 11));
  const monthly = months.map(m => ({ label: new Date(m + '-01').toLocaleDateString('en-IN', { month: 'short' }), value: C.investedInMonth(m) }));
  const sum12 = monthly.reduce((s, x) => s + x.value, 0), active = monthly.filter(x => x.value > 0).length;
  const assets = C.activeAssets().filter(a => a.asset_type !== 'Loan Given');
  const byClass = {};
  for (const a of assets) { const c = byClass[a.category] ||= { v: 0, i: 0 }; c.v += C.assetValue(a); c.i += C.assetInvested(a); }
  const total = Object.values(byClass).reduce((s, c) => s + c.v, 0) || 1;
  const biggest = [...assets].sort((a, b) => C.assetValue(b) - C.assetValue(a)).slice(0, 5);
  const top5 = biggest.reduce((s, a) => s + C.assetValue(a), 0);
  const perf = assets.filter(a => C.assetInvested(a) > 0).map(a => ({ a, g: C.assetValue(a) - C.assetInvested(a), p: (C.assetValue(a) - C.assetInvested(a)) / C.assetInvested(a) })).sort((x, y) => y.p - x.p);
  el.innerHTML = `
  <section class="card stat-grid">
    <div><p class="eyebrow">Current value</p><p class="mid">${inr(inv.value, { full: true })}</p><p class="hint">Values are as you last saved them</p></div>
    <div><p class="eyebrow">Invested</p><p class="mid">${inr(inv.invested)}</p></div>
    <div><p class="eyebrow">Overall gain</p><p class="mid ${inv.gain >= 0 ? 'pos' : 'neg'}">${inr(inv.gain, { sign: true })} (${pct(inv.pct, 1)})</p></div>
  </section>
  <section class="card"><h2>Monthly investments</h2>
    <p class="muted small">${inr(sum12)} in the last 12 months${active ? `, about ${inr(sum12 / active)} in months you invested` : ''}</p>
    ${barChart(monthly)}
    <p class="hint">From Investment transactions and holdings marked "Count in monthly investments". Sales are not subtracted. <a href="#/money">See transactions →</a></p></section>
  <section class="card"><div class="row between"><h2>By asset class</h2><a class="small" href="#/wealth?tab=allocation">See allocation →</a></div>
    ${Object.entries(byClass).sort((a, b) => b[1].v - a[1].v).map(([k, c]) => `<div class="kv"><span><i class="dot" style="background:${CLASS_COLORS[k]}"></i>${esc(k)} <span class="muted small">${pct(c.v / total)}</span></span><b>${inr(c.v)}</b></div>
      <div class="row between small muted"><span>Invested ${inr(c.i)}</span><span class="${c.v - c.i >= 0 ? 'pos' : 'neg'}">${inr(c.v - c.i, { sign: true })} (${pct(c.i ? (c.v - c.i) / c.i : 0, 1)})</span></div>${bar(c.v / total, CLASS_COLORS[k])}`).join('') || '<p class="muted">No holdings yet.</p>'}</section>
  <section class="card"><h2>Biggest holdings</h2><p class="muted small">Your top ${biggest.length} are ${pct(top5 / total)} of your investments</p>
    <ul class="list">${biggest.map(a => `<li data-asset="${a.id}"><div class="grow"><b>${esc(a.name)}</b>${bar(C.assetValue(a) / total, CLASS_COLORS[a.category])}</div><div style="text-align:right"><b>${inr(C.assetValue(a))}</b><span class="small muted" style="display:block">${pct(C.assetValue(a) / total)}</span></div></li>`).join('')}</ul></section>
  ${perf.length ? `<section class="card"><h2>Best performers</h2><ul class="list">${perf.slice(0, 3).map(x => `<li data-asset="${x.a.id}"><div class="grow">${esc(x.a.name)}</div><b class="${x.g >= 0 ? 'pos' : 'neg'}">${inr(x.g, { sign: true })} (${pct(x.p, 1)})</b></li>`).join('')}</ul>
    ${perf.length > 3 ? `<p class="eyebrow pad">Weakest</p><ul class="list">${perf.slice(-3).reverse().map(x => `<li data-asset="${x.a.id}"><div class="grow">${esc(x.a.name)}</div><b class="${x.g >= 0 ? 'pos' : 'neg'}">${inr(x.g, { sign: true })} (${pct(x.p, 1)})</b></li>`).join('')}</ul>` : ''}</section>` : ''}`;
  el.onclick = e => { const id = e.target.closest('[data-asset]')?.dataset.asset; if (id) openAssetDetail(id); };
}

// ── Allocation ──────────────────────────────────────────────────────
function allocation(el, view) {
  const sub = [['asset', 'Asset allocation'], ['geography', 'Geography'], ['sip', 'Monthly SIP plan']];
  el.innerHTML = `<div class="chips">${sub.map(([k, l]) => `<button data-v="${k}" class="${k === view ? 'on' : ''}">${l}</button>`).join('')}</div><div id="av"></div>`;
  el.querySelector('.chips').onclick = e => { const v = e.target.dataset.v; if (v) location.hash = `#/wealth?tab=allocation&view=${v}`; };
  ({ asset: assetAlloc, geography, sip })[view](el.querySelector('#av'));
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
  el.innerHTML = `
  <section class="card"><div class="row between"><h2>Target allocation</h2><button class="link small" data-edit>✎ Edit</button></div>
    <div class="split">${ASSET_CLASSES.filter(c => targets[c] > 0).map(c => `<span style="flex:${targets[c]};background:${CLASS_COLORS[c]}"></span>`).join('')}</div>
    <div class="row gap wrap small">${ASSET_CLASSES.filter(c => targets[c] > 0).map(c => `<span><i class="dot" style="background:${CLASS_COLORS[c]}"></i>${esc(c)} <b>${targets[c]}%</b></span>`).join('')}</div>
    ${tSum !== 100 ? `<p class="neg small">Targets add up to ${tSum}% — make them 100%.</p>` : ''}</section>
  <section class="card"><h2>Current allocation</h2>
    ${total ? `<p class="${off.length ? 'neg' : 'pos'} small">${off.length ? `⚠ Needs rebalancing. ${off.length} categor${off.length > 1 ? 'ies are' : 'y is'} off by over ${pct(thr)}.` : '✓ Balanced. Every category is within ' + pct(thr) + ' of its target.'}</p>` : ''}
    <div class="row gap wrap">${donut(rows.map(r => ({ label: r.c, value: r.cur, color: CLASS_COLORS[r.c] })), inr(total), 'Total')}
      <div class="legend">${rows.map(r => `<div class="kv small"><span><i class="dot" style="background:${CLASS_COLORS[r.c]}"></i>${esc(r.c)}</span><span><b>${pct(r.act, 1)}</b> ${inr(r.cur)}</span></div>`).join('')}</div></div></section>
  <section class="card"><h2>Target vs actual</h2><div class="scroll-x"><table class="tbl"><thead><tr><th>Category</th><th>Actual</th><th>Target</th><th>Gap</th><th>Action</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(r.c)}</td><td>${pct(r.act, 1)}<br><span class="muted">${inr(r.cur)}</span></td><td>${pct(r.tgt)}<br><span class="muted">${inr(r.tv)}</span></td>
      <td class="${Math.abs(r.gap) > thr ? 'neg' : ''}">${r.gap >= 0 ? '+' : ''}${(r.gap * 100).toFixed(1)}%</td>
      <td>${Math.abs(r.gap) <= 0.02 ? '<span class="status ok">On track</span>' : r.diff > 0 ? `<span class="status warn">Add ${inr(r.diff)}</span>` : `<span class="status bad">Reduce ${inr(-r.diff)}</span>`}</td></tr>`).join('')}
  </tbody></table></div></section>
  ${total && rows.length ? `<section class="card"><h2>Insights</h2>
    ${over.gap > 0.02 ? `<p>💡 <b>Trim ${esc(over.c)}</b> — overweight by ${(over.gap * 100).toFixed(1)}%. Reducing ${inr(-over.diff)} brings it to your ${pct(over.tgt)} target.</p>` : ''}
    ${under.gap < -0.02 ? `<p>💡 <b>Boost ${esc(under.c)}</b> — underweight by ${(-under.gap * 100).toFixed(1)}%. Adding ${inr(under.diff)} closes the gap.</p>
      <p>💡 <b>Next investment</b> — route your next SIP or lump sum to ${esc(under.c)} for the biggest impact on balance.</p>` : ''}
    ${rows.filter(r => Math.abs(r.gap) <= 0.02 && r.tgt).map(r => `<p>✓ <b>${esc(r.c)} on target</b> — well within your target range.</p>`).join('')}</section>` : ''}`;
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
    <div class="split"><span style="flex:${india};background:var(--brand)"></span><span style="flex:${total - india};background:#3b6fe0"></span></div>
    <div class="stat-grid"><div><p class="mid">${pct(india / total, 1)}</p><p class="small muted">India · ${inr(india)}</p></div><div><p class="mid">${pct((total - india) / total, 1)}</p><p class="small muted">International · ${inr(total - india)}</p></div></div></section>
  <section class="card"><h2>By region</h2>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v], i) => `<div class="kv"><span>${esc(k)}</span><span><b>${pct(v / total, 1)}</b> ${inr(v)}</span></div>${bar(v / total, PALETTE[i % PALETTE.length])}`).join('') || '<p class="muted">No holdings.</p>'}
    ${glob ? `<p class="hint">${glob} holding${glob > 1 ? 's are' : ' is'} tagged Global. Set a country on the holding to break ${glob > 1 ? 'them' : 'it'} out.</p>` : ''}</section>
  <section class="card"><h2>Currency exposure</h2><p class="muted small">What your holdings are denominated in. Separate from region: an INR fund can hold US stocks.</p>
    ${Object.entries(cur).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span><b>${pct(v / total, 1)}</b> ${inr(v)}</span></div>${bar(v / total, '#3b6fe0')}`).join('')}
    <button class="link small" data-fx>Set exchange rates →</button></section>`;
  el.onclick = e => {
    if (e.target.dataset.m) geography(el, e.target.dataset.m);
    if (e.target.hasAttribute('data-fx')) fxSheet();
  };
}

function fxSheet() {
  const rates = S.settingJSON('fx_rates', {});
  const curs = ['USD', 'EUR', 'GBP', 'SGD', 'AED', 'CAD', 'AUD', 'JPY', 'CHF'];
  const def = { USD: 84.5, EUR: 91, GBP: 107, SGD: 63, AED: 23, CAD: 61, AUD: 55, JPY: 0.56, CHF: 96 };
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
function snapshots(el, metric = 'net_worth') {
  const w = C.wealth(), snaps = C.snapshots(), st = C.snapshotStats();
  const pts = snaps.map(s => ({ label: new Date(s.date).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), value: Number(s[metric]) || 0 }));
  const first = snaps[0];
  el.innerHTML = `
  <div class="row between"><p class="muted small">${snaps.length} snapshots${first ? ' · tracking since ' + new Date(first.date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : ''}</p><button class="btn small" data-snap>Take new snapshot</button></div>
  <section class="card"><p class="eyebrow">Your current net worth</p><p class="big">${inr(w.netWorth, { full: true })}</p>
    <div class="stat-grid"><div><p class="eyebrow">Assets</p><b class="pos">${inr(w.assets)}</b></div><div><p class="eyebrow">Liabilities</p><b class="neg">${inr(w.liabilities)}</b></div></div></section>
  <section class="card"><div class="row between"><h2>History</h2>
    <div class="seg small">${[['net_worth', 'Net worth'], ['total_assets', 'Assets'], ['total_liabilities', 'Liabilities']].map(([k, l]) => `<button data-mt="${k}" class="${k === metric ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    ${lineChart(pts, { color: metric === 'total_liabilities' ? 'var(--neg)' : 'var(--brand)' })}</section>
  ${st ? `<div class="stat-grid"><div class="stat"><span class="eyebrow">Growth</span><b class="${st.growth >= 0 ? 'pos' : 'neg'}">${inr(st.growth, { sign: true })}</b><span class="small muted">${pct(st.growthPct, 1)} total</span></div>
    <div class="stat"><span class="eyebrow">Best month</span><b class="pos">${inr(st.best.d, { sign: true })}</b><span class="small muted">${new Date(st.best.date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span></div>
    <div class="stat"><span class="eyebrow">Avg / snapshot</span><b>${inr(st.avg, { sign: true })}</b><span class="small muted">${snaps.length} snapshots total</span></div></div>` : ''}
  <section class="card flush"><ul class="list">${[...snaps].reverse().map((s, i) => `<li data-sn="${s.id}"><div class="grow"><b>${niceDate(s.date)}</b>${i === 0 ? ' <span class="tag">Latest</span>' : ''}<span class="muted small">${esc(s.note || '')}</span></div><b>${inr(s.net_worth)}</b></li>`).join('') || '<li class="muted">No snapshots yet. Take one to start your history.</li>'}</ul></section>`;
  el.onclick = async e => {
    if (e.target.closest('[data-snap]')) { takeSnapshot(); return; }
    if (e.target.dataset.mt) { snapshots(el, e.target.dataset.mt); return; }
    const id = e.target.closest('[data-sn]')?.dataset.sn; if (!id) return;
    const s = S.get('Snapshots', id); let br = {}; try { br = JSON.parse(s.breakdown || '{}'); } catch {}
    sheet(`Snapshot · ${niceDate(s.date)}`, `<div class="stat-grid"><div class="stat"><span class="eyebrow">Net worth</span><b>${inr(s.net_worth)}</b></div>
      <div class="stat"><span class="eyebrow">Assets</span><b class="pos">${inr(s.total_assets)}</b></div><div class="stat"><span class="eyebrow">Liabilities</span><b class="neg">${inr(s.total_liabilities)}</b></div></div>
      ${br.assets ? `<p class="eyebrow pad">Recorded line items</p>${Object.entries(br.assets).map(([k, v]) => `<div class="kv small"><span>${esc(k)}</span><span>${inr(v)}</span></div>`).join('')}${Object.entries(br.liabilities || {}).map(([k, v]) => `<div class="kv small"><span>${esc(k)}</span><span class="neg">${inr(v)}</span></div>`).join('')}` : ''}
      <form class="form" id="snf"><label>Note<input name="note" value="${esc(s.note)}" placeholder="e.g. Bonus received"></label><div class="row gap"><button type="button" class="btn danger ghost" id="del">Delete</button><button class="btn grow">Save note</button></div></form>`,
    { onMount(m, close) {
      m.querySelector('#snf').onsubmit = ev => { ev.preventDefault(); S.update('Snapshots', id, { note: ev.target.note.value }); close(); };
      m.querySelector('#del').onclick = async () => { if (await confirmBox('Delete this snapshot?')) { S.remove('Snapshots', id); close(); } };
    } });
  };
}
