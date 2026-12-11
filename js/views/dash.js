// Dashboard layout: which cards the Overview shows and in what order. Saved in your sheet's Settings tab (`dash_layout`),
// so it follows you to every device. The extra cards (charts, portfolios, goal planner, bills…) live here.
import * as S from '../store.js';
import * as C from '../calc.js';
import * as PF from '../portfolios.js';
import { inr, pct, esc, barChart, lineChart, donut, CLASS_COLORS, niceDate } from '../ui.js';
import { icon } from '../icons.js';
import { widget as plannerWidget } from './planner.js';

/** [key, name, what it shows, on by default, top area?] */
export const WIDGETS = [
  ['networth', 'Net worth', 'Your net worth and its trend line', true, true],
  ['quick', 'Quick add', 'Buttons for expense, asset, snapshot and import', true, true],
  ['month', 'This month', 'Money in, out and saved, with your budget pace', true, true],
  ['recent', 'Recent activity', 'Your last few entries', true, true],
  ['fixes', 'Quick fixes', 'Small things to tidy up, like missing loan terms', true, false],
  ['wealth', 'Wealth', 'Assets vs liabilities by class', true, false],
  ['inv', 'Investments', 'Gain, invested vs value, top holdings', true, false],
  ['goals', 'Goals', 'Progress of each goal', true, false],
  ['planner', 'Goal planner', 'SIP needed for your planned goals vs what you invest', true, false],
  ['cashflow', 'Income vs spending', 'Bar chart of the last 6 months', true, false],
  ['alloc', 'Asset allocation', 'Donut of your holdings by class, with targets', true, false],
  ['portfolios', 'Portfolios', 'India / US / Gold (or your own groups) with P&L', false, false],
  ['nwtrend', 'Net worth chart', 'Line chart from your snapshots', false, false],
  ['spend', 'Top spending', 'Where this month\'s money went', false, false],
  ['upcoming', 'Upcoming bills & SIPs', 'Recurring items due in the next 30 days', false, false],
];
export const isTop = k => !!WIDGETS.find(w => w[0] === k)?.[4];

/** Saved order + on/off, with any newer cards added in their default state. */
export function layout() {
  const saved = S.settingJSON('dash_layout', null), out = [];
  if (Array.isArray(saved)) for (const [k, on] of saved) if (WIDGETS.some(w => w[0] === k) && !out.some(x => x[0] === k)) out.push([k, !!on]);
  for (const w of WIDGETS) if (!out.some(x => x[0] === w[0])) out.push([w[0], w[3]]);
  return out;
}
export const shown = k => layout().find(x => x[0] === k)?.[1] ?? true;
export const saveLayout = l => S.setSetting('dash_layout', JSON.stringify(l));
export const resetLayout = () => S.setSetting('dash_layout', '');

const head = (label, href, link = 'Details →') => `<div class="row between base" style="margin-bottom:.75rem"><span class="label">${label}</span>${href ? `<a class="arrow-link" href="${href}">${link}</a>` : ''}</div>`;

function cashflow() {
  const months = Array.from({ length: 6 }, (_, i) => C.addMonths(C.ym(), i - 5));
  const rows = months.map(m => ({ m, ...C.totals(C.txInRange(...C.monthRange(m))) }));
  if (!rows.some(r => r.income || r.spending)) return `<section class="card">${head('Income vs spending', '#/money/insights')}<p class="muted small">Log income and expenses to see the last 6 months here.</p></section>`;
  const lbl = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short' });
  const bars = rows.flatMap(r => [{ label: lbl(r.m), value: r.income, color: 'var(--pos)' }, { label: lbl(r.m), value: r.spending, color: 'var(--neg)' }]);
  const avgSave = rows.reduce((s, r) => s + r.income - r.spending, 0) / rows.length;
  return `<section class="card">${head('Income vs spending · 6 months', '#/money/insights')}
    ${barChart(bars, { h: 150, every: 2, thin: .8 })}
    <div class="row wrap xs" style="gap:.25rem 1rem;margin-top:.375rem"><span class="row" style="gap:.375rem"><span class="sq" style="background:var(--pos)"></span>Income</span><span class="row" style="gap:.375rem"><span class="sq" style="background:var(--neg)"></span>Spending</span>
      <span class="grow" style="text-align:right">Saved on average <b class="${avgSave >= 0 ? 'pos' : 'neg'}">${inr(avgSave)}</b>/mo</span></div></section>`;
}
function alloc() {
  const { by, total } = C.allocation(); if (!total) return `<section class="card">${head('Asset allocation', '#/wealth?tab=allocation')}<p class="muted small">Add holdings to see your mix.</p></section>`;
  const t = S.settingJSON('allocation_targets', {}), rows = Object.entries(by).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return `<section class="card">${head('Asset allocation', '#/wealth?tab=allocation&view=asset', 'Rebalance →')}
    <div class="dash-alloc"><div class="donut-box" style="max-width:9.5rem">${donut(rows.map(([k, v]) => ({ label: k, value: v, color: CLASS_COLORS[k] || '#64748b' })), inr(total), 'Total')}</div>
    <div class="grow">${rows.map(([k, v]) => { const tg = Number(t[k]) || 0, d = v / total - tg / 100; return `<div class="legend-row"><span class="sq" style="background:${CLASS_COLORS[k] || '#64748b'}"></span><span class="grow truncate">${esc(k)}</span><span class="p">${pct(v / total, 1)}</span>${tg ? `<span class="xs ${Math.abs(d) <= .05 ? 'muted' : d > 0 ? 'amber' : 'blue'}" style="width:3.25rem;text-align:right">${d >= 0 ? '+' : '−'}${(Math.abs(d) * 100).toFixed(0)}%</span>` : ''}</div>`; }).join('')}
      ${Object.keys(t).length ? '<p class="xs muted" style="margin:.375rem 0 0">± is how far each class is from your target.</p>' : ''}</div></div></section>`;
}
function portfolios() {
  const P = PF.summary(); if (!P.rows.length) return '';
  return `<section class="card">${head('Portfolios', '#/wealth?tab=allocation&view=geography', 'Edit →')}
    ${P.rows.sort((a, b) => b.val - a.val).map(x => `<div class="dash-pf"><div class="row between"><b class="small truncate">${esc(x.name)}</b><span class="small">${inr(x.val)} <span class="xs ${x.pl >= 0 ? 'pos' : 'neg'}">${x.pl >= 0 ? '+' : '−'}${inr(Math.abs(x.pl))} (${x.inv ? pct(x.pl / x.inv, 1) : '—'})</span></span></div>
      <div class="bar" style="height:5px;margin:.375rem 0 0"><span style="width:${x.share * 100}%" data-tip="${esc(x.name)}: ${pct(x.share, 1)}"></span>${x.t != null ? `<i class="tick" style="left:${x.t * 100}%" data-tip="Target ${pct(x.t)}"></i>` : ''}</div>
      <div class="row between xs muted" style="margin-top:.25rem"><span>Invested ${inr(x.inv)}</span><span>${pct(x.share, 1)}${x.t != null ? ` of ${pct(x.t)} target` : ''}</span></div></div>`).join('')}</section>`;
}
function nwtrend() {
  const sn = C.snapshots().slice(-24);
  if (sn.length < 2) return `<section class="card">${head('Net worth chart', '#/wealth?tab=insights&view=snapshots', 'Snapshots →')}<p class="muted small">Take a snapshot each month and your net worth chart builds up here.</p></section>`;
  return `<section class="card">${head('Net worth chart', '#/wealth?tab=insights&view=snapshots', 'History →')}${lineChart(sn.map(s => ({ label: new Date(s.date).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), value: Number(s.net_worth) })), { h: 160, dots: sn.length < 14 })}</section>`;
}
function spend() {
  const list = C.spendByCategory(C.txInRange(...C.monthRange(C.ym()))).slice(0, 5), tot = list.reduce((s, [, v]) => s + v, 0);
  return `<section class="card">${head('Top spending this month', '#/money/insights')}
    ${list.length ? list.map(([c, v]) => `<div class="dash-pf"><div class="row between small"><span class="truncate">${esc(c)}</span><b>${inr(v)}</b></div><div class="bar" style="height:5px;margin:.375rem 0 0"><span style="width:${v / list[0][1] * 100}%;background:var(--neg)" data-tip="${esc(c)}: ${pct(v / tot)} of the top 5"></span></div></div>`).join('') : '<p class="muted small">No spending logged this month.</p>'}</section>`;
}
function upcoming() {
  const end = new Date(C.today()); end.setDate(end.getDate() + 30); const lim = end.toISOString().slice(0, 10);
  const due = S.all('Recurring').filter(r => r.active).map(r => ({ r, d: C.nextDue(r) })).filter(x => x.d && x.d <= lim).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 6);
  return `<section class="card">${head('Next 30 days', '#/money/recurring', 'Recurring →')}
    ${due.length ? due.map(({ r, d }) => `<div class="row between small dash-due"><span class="truncate"><span class="xs muted" style="display:inline-block;width:3.75rem">${new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>${esc(r.description)}</span><b class="${r.type === 'Income' ? 'pos' : ''}">${r.type === 'Income' ? '+' : ''}${inr(r.amount)}</b></div>`).join('')
      : '<p class="muted small">Nothing due in the next 30 days. Set up salary, bills and SIPs in Recurring.</p>'}</section>`;
}
export const EXTRA = { planner: plannerWidget, cashflow, alloc, portfolios, nwtrend, spend, upcoming };

/** Settings → Dashboard: switch cards on/off and move them up or down. */
export function settingsHtml() {
  const l = layout();
  return `<section class="card"><h2>Overview cards</h2><p class="hint">Pick what your Overview shows and the order. Saved to your Google Sheet, so every device gets the same dashboard.</p>
    <ul class="dash-set">${l.map(([k, on], i) => { const w = WIDGETS.find(x => x[0] === k); return `<li class="${on ? '' : 'off'}"><div class="grow" style="min-width:0"><b class="small">${esc(w[1])}</b>${w[4] ? ' <span class="chip-mini">Top</span>' : ''}<span class="xs muted" style="display:block">${esc(w[2])}</span></div>
      <button class="icon-btn" data-dmv="${i}|-1" aria-label="Move ${esc(w[1])} up" ${i ? '' : 'disabled'}>${icon('chev', 'icon-svg i14 flip')}</button><button class="icon-btn" data-dmv="${i}|1" aria-label="Move ${esc(w[1])} down" ${i < l.length - 1 ? '' : 'disabled'}>${icon('chev', 'icon-svg i14')}</button>
      <input type="checkbox" class="toggle" data-don="${esc(k)}" ${on ? 'checked' : ''} aria-label="Show ${esc(w[1])}"></li>`; }).join('')}</ul>
    <div class="row gap" style="margin-top:.75rem"><a class="btn ghost grow" href="#/">See Overview</a><button class="btn ghost" data-dreset>Reset to default</button></div></section>`;
}
export function settingsBind(root, rerender) {
  root.addEventListener('click', e => {
    const mv = e.target.closest('[data-dmv]')?.dataset.dmv;
    if (mv) { const [i, d] = mv.split('|').map(Number), l = layout(), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; saveLayout(l); rerender(); }
    if (e.target.closest('[data-dreset]')) { resetLayout(); rerender(); }
  });
  root.addEventListener('change', e => { const k = e.target.dataset.don; if (!k) return; saveLayout(layout().map(([x, on]) => [x, x === k ? e.target.checked : on])); rerender(); });
}
