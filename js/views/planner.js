// Goal Planner — the "goal based investment" sheet, saved: one row per goal with years, expected return, today's cost and
// inflation → the amount needed then, the monthly SIP for it (rounded up like CEILING(…, 1000)), and what that SIP grows to
// at 12 %, 14 % and your own "lucky" return. Each goal can count holdings you already have and the SIP you run for it,
// so the page shows whether what you invest today is enough, and the gap if not.
import * as S from '../store.js';
import * as C from '../calc.js';
import { inr, pct, esc, sheet, formData, toast, confirmBox } from '../ui.js';
import { icon } from '../icons.js';
import { replaceRoute } from '../nav.js';

const TEMPLATES = [['🚗', 'Car down payment', 1000000, 5], ['🏠', 'House purchase', 5000000, 15], ['🎓', 'Child education', 2500000, 15], ['💍', 'Marriage', 1500000, 8],
  ['🏖️', 'Retirement', 10000000, 25], ['✈️', 'World trip', 500000, 3], ['🛡️', 'Emergency fund', 600000, 2], ['🎉', "Parents' 60th", 300000, 7]];

const num = v => Number(v) || 0;
export const lucky = () => num(S.setting('plan_lucky')) || 16;
export const roundTo = () => Math.max(1, num(S.setting('plan_round')) || 1000);

/** Years left until the plan's date (never below one month). */
export function yearsLeft(p) {
  if (!p.target_date) return 0;
  const a = new Date(C.today() + 'T00:00:00Z'), b = new Date(p.target_date + 'T00:00:00Z');
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(), d = b.getUTCDate() - a.getUTCDate();
  if (d < 0) { m--; d += 30.44; }
  return Math.max(1 / 12, (m + d / 30.44) / 12);   // whole calendar months, so "10 years" is exactly 10
}
/** The date that is `years` from today (whole months, so it round-trips with yearsLeft). */
export function dateIn(years) {
  const d = new Date(C.today() + 'T00:00:00Z'), m = Math.round(Number(years) * 12), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + m); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString().slice(0, 10);
}
/** All the numbers for one plan, using the sheet's formulas. */
export function planCalc(p) {
  const years = yearsLeft(p), n = Math.max(1, Math.round(years * 12)), roi = num(p.expected_return), infl = num(p.inflation), today = num(p.today_value);
  const r = roi / 1200, R = roundTo();
  const fv = today * Math.pow(1 + infl / 100, years);                                    // = today × (1 + inflation)^years
  const ids = String(p.linked_ids || '').split(',').filter(Boolean), held = ids.map(id => S.get('Assets', id)).filter(Boolean);
  const have = held.reduce((s, a) => s + C.assetValue(a), 0), haveThen = have * Math.pow(1 + roi / 100, years);
  const need = Math.max(0, fv - haveThen);
  const sipExact = r ? need * r / (Math.pow(1 + r, n) - 1) : need / n;                  // = FV·(r/12) / ((1 + r/12)^(12·years) − 1)
  const sip = need > 0 ? Math.ceil(sipExact / R) * R : 0;
  const grow = (pc, amt = sip) => { const q = pc / 1200; return q ? amt * (Math.pow(1 + q, n) - 1) / q : amt * n; };   // = −FV(pc/12, n, SIP)
  const now = num(p.current_sip), projected = haveThen + grow(roi, now);
  return { years, n, fv, sip, sipExact, have, haveThen, need, now, projected, gap: sip - now, at12: grow(12), at14: grow(14), atLucky: grow(lucky()), held };
}
/** Average invested per month over the last 3 full months (what the app saw you invest). */
export function avgInvesting() {
  let s = 0; for (let k = 1; k <= 3; k++) s += C.investedInMonth(C.addMonths(C.ym(), -k));
  return s / 3;
}
export function summary() {
  const plans = S.all('GoalPlans'), rows = plans.map(p => ({ p, c: planCalc(p) }));
  const t = rows.reduce((a, { c }) => ({ fv: a.fv + c.fv, sip: a.sip + c.sip, now: a.now + c.now, have: a.have + c.have }), { fv: 0, sip: 0, now: 0, have: 0 });
  const avg = avgInvesting(), budget = num(S.setting('sip_budget'));
  // What you really invest each month: your SIP budget if you set one, else what the app saw over the last 3 months,
  // and never less than the SIPs you typed in for individual goals.
  const base = budget || avg, investing = Math.max(base, t.now);
  const investingFrom = investing === t.now && t.now > base ? 'the SIPs you entered for these goals' : budget ? 'your monthly SIP budget (SIP plan)' : 'what you invested on average over the last 3 months';
  return { rows, ...t, avg, budget, investing, investingFrom, gap: t.sip - investing };
}

const fmtY = y => y >= 1 ? `${(Math.round(y * 10) / 10).toLocaleString('en-IN')} yr` : `${Math.round(y * 12)} mo`;
const gapHtml = (gap, cls = '') => gap > 0.5 ? `<span class="neg ${cls}">${inr(gap)} short</span>` : `<span class="pos ${cls}">${gap < -0.5 ? `${inr(-gap)} extra` : 'covered'}</span>`;

/** Overview card. */
export function widget() {
  const s = summary();
  if (!s.rows.length) return `<section class="card plan-w"><div class="row between base"><span class="label">Goal planner</span><a class="arrow-link" href="#/more/planner">Open →</a></div>
    <p class="small muted" style="margin:.5rem 0 .75rem">Plan goals like a car, a house or retirement: what they'll cost after inflation and the SIP each needs.</p><a class="btn ghost small" href="#/more/planner?new=1">${icon('plus', 'icon-svg i14')} Plan a goal</a></section>`;
  const cov = s.sip ? Math.min(1, s.investing / s.sip) : 1;
  return `<section class="card plan-w"><div class="row between base"><span class="label">Goal planner · ${s.rows.length} goal${s.rows.length > 1 ? 's' : ''}</span><a class="arrow-link" href="#/more/planner">All →</a></div>
    <div class="grid3 plan-kpi"><div><span class="label">SIP needed</span><p class="val">${inr(s.sip)}<small>/mo</small></p></div><div><span class="label">You invest</span><p class="val">${inr(s.investing)}<small>/mo</small></p></div>
      <div><span class="label">Gap</span><p class="val">${gapHtml(s.gap)}</p></div></div>
    <div class="bar" style="height:6px;margin:.5rem 0 .25rem"><span style="width:${cov * 100}%;background:${cov >= 1 ? 'var(--pos)' : 'var(--brand)'}" data-tip="You invest ${inr(s.investing)} of ${inr(s.sip)} needed"></span></div>
    <p class="xs muted" style="margin:0 0 .5rem">${pct(cov)} covered, going by ${esc(s.investingFrom)}.</p>
    ${s.rows.sort((a, b) => b.c.gap - a.c.gap).slice(0, 3).map(({ p, c }) => `<a class="plan-mini" href="#/more/planner?edit=${encodeURIComponent(p.id)}"><span class="grow truncate">${esc(p.icon || '🎯')} ${esc(p.name)}</span><span class="xs muted">${inr(c.fv)} in ${fmtY(c.years)}</span><b class="small">${inr(c.sip)}/mo</b></a>`).join('')}
  </section>`;
}

function form(existing = null, preset = {}) {
  const p = existing ? { ...existing } : { name: '', icon: '🎯', today_value: '', target_date: '', expected_return: 12, inflation: 8, current_sip: '', linked_ids: '', ...preset };
  const yrs = p.target_date ? Math.round(yearsLeft(p) * 10) / 10 : (preset.years || '');
  const held = C.activeAssets().filter(a => a.asset_type !== 'Loan Given').sort((a, b) => C.assetValue(b) - C.assetValue(a));
  const linked = new Set(String(p.linked_ids || '').split(',').filter(Boolean));
  sheet(existing ? 'Edit goal plan' : 'Plan a goal', `<form id="pf" class="form">
    ${existing ? '' : `<div class="plan-tpl">${TEMPLATES.map(([e, n, v, y]) => `<button type="button" data-tpl="${esc(n)}" data-v="${v}" data-y="${y}" data-e="${e}">${e} ${esc(n)}</button>`).join('')}</div>`}
    <div class="row gap" style="align-items:flex-end"><label style="width:4.25rem;flex:none">Icon<input name="icon" value="${esc(p.icon || '🎯')}" maxlength="4" style="text-align:center;font-size:1.25rem"></label>
      <label class="grow">Goal name *<input name="name" value="${esc(p.name)}" required placeholder="e.g. Car down payment"></label></div>
    <div class="grid2"><label>Today's cost (₹) *<input name="today_value" type="number" step="any" min="0" value="${esc(p.today_value)}" required placeholder="1000000"></label>
      <label>Years until your goal *<input name="years" type="number" step="any" min="0.1" value="${esc(yrs)}" required placeholder="10"></label></div>
    <div class="grid2"><label>Expected return (% a year)<input name="expected_return" type="number" step="0.1" value="${esc(p.expected_return)}"></label>
      <label>Inflation (% a year)<input name="inflation" type="number" step="0.1" value="${esc(p.inflation)}"><span class="hint" style="margin:0">Use 8% if unsure</span></label></div>
    <label>SIP you already run for this (₹ a month, optional)<input name="current_sip" type="number" step="any" min="0" value="${esc(p.current_sip)}" placeholder="0"></label>
    ${held.length ? `<details class="plan-hold" ${linked.size ? 'open' : ''}><summary>Holdings already saved for this <span class="xs muted">(optional · ${linked.size} picked)</span></summary>
      <div class="plan-hlist">${held.map(a => `<label class="check"><input type="checkbox" name="h_${a.id}" ${linked.has(a.id) ? 'checked' : ''}><span class="grow truncate">${esc(a.name)}</span><span class="xs muted">${inr(C.assetValue(a))}</span></label>`).join('')}</div>
      <p class="hint">Their value today grows at your expected return and is taken off what the SIP has to build.</p></details>` : ''}
    <div class="plan-prev" id="pp"></div>
    <div class="row gap" style="margin-top:1rem">${existing ? '<button type="button" class="btn danger ghost" id="pdel">Delete</button>' : ''}<button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">${existing ? 'Save' : 'Add goal'}</button></div>
  </form>`, { onMount: (el, close) => {
    const f = el.querySelector('#pf');
    const read = () => { const d = formData(f);
      return { ...d, target_date: num(d.years) > 0 ? dateIn(d.years) : '', linked_ids: held.filter(a => f[`h_${a.id}`]?.checked).map(a => a.id).join(',') }; };
    const prev = () => { const d = read(); if (!num(d.today_value) || !d.target_date) { el.querySelector('#pp').innerHTML = '<p class="xs muted">Fill in the cost and the years to see the plan.</p>'; return; }
      const c = planCalc(d);
      el.querySelector('#pp').innerHTML = `<div class="grid2"><div><span class="label">Amount needed then</span><p class="val">${inr(c.fv, { full: true })}</p></div><div><span class="label">Monthly SIP needed</span><p class="val brand">${inr(c.sip, { full: true })}</p></div></div>
        <div class="plan-lucky"><span>At 12%: <b>${inr(c.at12)}</b></span><span>At 14%: <b>${inr(c.at14)}</b></span><span>At ${lucky()}%: <b>${inr(c.atLucky)}</b></span></div>
        ${c.have ? `<p class="xs muted" style="margin:.375rem 0 0">Your ${inr(c.have)} already saved grows to about ${inr(c.haveThen)} by then.</p>` : ''}
        ${c.now ? `<p class="xs" style="margin:.375rem 0 0">With your ${inr(c.now)}/mo you'd have about ${inr(c.projected)}: ${gapHtml(c.gap)} a month.</p>` : ''}`; };
    f.addEventListener('input', prev); prev();
    el.querySelector('.plan-tpl')?.addEventListener('click', e => { const b = e.target.closest('[data-tpl]'); if (!b) return;
      f.name.value = b.dataset.tpl; f.icon.value = b.dataset.e; if (!f.today_value.value) f.today_value.value = b.dataset.v; if (!f.years.value) f.years.value = b.dataset.y; prev(); f.today_value.focus(); });
    f.onsubmit = e => { e.preventDefault(); const d = read();
      const row = { name: d.name.trim(), icon: d.icon || '🎯', today_value: num(d.today_value), target_date: d.target_date, expected_return: num(d.expected_return), inflation: num(d.inflation), current_sip: d.current_sip === '' ? '' : num(d.current_sip), linked_ids: d.linked_ids };
      if (existing) { S.update('GoalPlans', existing.id, row); toast('Goal plan saved'); } else { S.add('GoalPlans', row); toast(`Added ${row.name}`); }
      close(); };
    el.querySelector('#pdel')?.addEventListener('click', async () => { if (await confirmBox(`Delete ${existing.name}? This removes the plan only, not your holdings.`)) { S.remove('GoalPlans', existing.id); close(); toast(`Deleted ${existing.name}`); } });
  } });
}

export function render(root, { query } = {}) {
  const s = summary(), L = lucky();
  const cov = s.sip ? Math.min(1, s.investing / s.sip) : 1;
  const card = ({ p, c }) => `<div class="plan-card" data-plan="${p.id}">
      <div class="row gap"><span class="goal-emo">${esc(p.icon || '🎯')}</span><div class="grow" style="min-width:0"><b class="truncate" style="display:block">${esc(p.name)}</b><span class="xs muted">${fmtY(c.years)} · ${num(p.expected_return)}% return · ${num(p.inflation)}% inflation</span></div>${icon('chevr', 'icon-svg i14 muted')}</div>
      <div class="plan-grid"><div><span class="label">Today</span><p>${inr(p.today_value)}</p></div><div><span class="label">Needed then</span><p>${inr(c.fv)}</p></div><div><span class="label">SIP needed</span><p class="brand"><b>${inr(c.sip)}</b>/mo</p></div>
        <div><span class="label">At 12%</span><p>${inr(c.at12)}</p></div><div><span class="label">At 14%</span><p>${inr(c.at14)}</p></div><div><span class="label">At ${L}%</span><p>${inr(c.atLucky)}</p></div></div>
      ${c.now || c.have ? `<p class="xs plan-gapline">${c.have ? `${inr(c.have)} saved · ` : ''}${c.now ? `you invest ${inr(c.now)}/mo · ` : ''}${gapHtml(c.gap)}${c.gap > 0.5 ? ' a month' : ''}</p>` : ''}
    </div>`;
  const tr = ({ p, c }) => `<tr data-plan="${p.id}"><td><span class="row gap" style="gap:.5rem"><span>${esc(p.icon || '🎯')}</span><b class="truncate">${esc(p.name)}</b></span></td><td>${fmtY(c.years)}</td><td>${num(p.expected_return)}%</td><td>${inr(p.today_value)}</td><td>${num(p.inflation)}%</td>
      <td>${inr(c.fv)}</td><td class="brand"><b>${inr(c.sip)}</b></td><td>${inr(c.at12)}</td><td>${inr(c.at14)}</td><td>${inr(c.atLucky)}</td><td>${c.now || c.have ? gapHtml(c.gap) : '<span class="muted" data-tip="Enter the SIP you run for this goal to see its gap">no SIP set</span>'}</td></tr>`;
  root.innerHTML = `<div class="row between base wrap" style="gap:.5rem"><div><h1>Goal Planner</h1><p class="muted">What each goal will cost after inflation, the SIP it needs, and whether you're investing enough.</p></div>
      <button class="btn" data-new>${icon('plus', 'icon-svg i16')} Plan a goal</button></div>
    ${s.rows.length ? `<section class="card plan-sum">
      <div class="plan-kpis"><div><span class="label">Needed then (all goals)</span><p class="val">${inr(s.fv)}</p></div><div><span class="label">SIP needed</span><p class="val brand">${inr(s.sip)}<small>/mo</small></p></div>
        <div><span class="label">You invest now</span><p class="val">${inr(s.investing)}<small>/mo</small></p></div><div><span class="label">Gap</span><p class="val">${gapHtml(s.gap)}</p></div></div>
      <div class="bar" style="height:8px;margin:.75rem 0 .375rem"><span style="width:${cov * 100}%;background:${cov >= 1 ? 'var(--pos)' : 'var(--brand)'}" data-tip="${pct(cov)} of the SIP you need"></span></div>
      <p class="xs muted" style="margin:0">"You invest now" is ${esc(s.investingFrom)}${s.now ? ` · ${inr(s.now)}/mo of it is set aside for specific goals below` : ''}${s.gap > 0.5 ? `. Add about ${inr(s.gap)} a month to stay on course.` : '. You are on course for all of them.'}</p>
    </section>
    <div class="row base wrap plan-opts"><span class="xs muted">SIPs rounded up to ₹${roundTo().toLocaleString('en-IN')} · what-ifs at 12%, 14% and</span>
      <label class="row gap xs" style="gap:.375rem;margin:0">your lucky case <input type="number" step="any" min="1" max="40" value="${L}" data-lucky class="mini-in" aria-label="Lucky case return">%</label>
      <label class="row gap xs" style="gap:.375rem;margin:0">round to ₹<select data-round class="mini-in">${[1, 100, 500, 1000].map(v => `<option ${v === roundTo() ? 'selected' : ''} value="${v}">${v.toLocaleString('en-IN')}</option>`).join('')}</select></label></div>
    <section class="card p0 plan-tbl-w"><div class="tbl-wrap"><table class="plan-tbl"><thead><tr><th>Goal</th><th>Years</th><th>Return</th><th>Today's value</th><th>Inflation</th><th>Future value</th><th>SIP / month</th><th>At 12%</th><th>At 14%</th><th>At ${L}%</th><th>Gap</th></tr></thead>
      <tbody>${s.rows.map(tr).join('')}</tbody><tfoot><tr><td>Total</td><td></td><td></td><td>${inr(s.rows.reduce((a, { p }) => a + num(p.today_value), 0))}</td><td></td><td>${inr(s.fv)}</td><td class="brand">${inr(s.sip)}</td><td></td><td></td><td></td><td>${gapHtml(s.gap)}</td></tr></tfoot></table></div></section>
    <div class="plan-cards">${s.rows.map(card).join('')}</div>`
    : `<section class="card empty-state"><p style="font-size:2rem;margin:0">🎯</p><h2>Plan your first goal</h2><p class="muted small">A car, a house, your child's education, retirement… Tell the app what it costs today and when you need it.
      It works out what it will cost then, the monthly SIP to get there, and keeps checking it against what you actually invest.</p><button class="btn" data-new>${icon('plus', 'icon-svg i16')} Plan a goal</button></section>`}`;
  root.onclick = e => {
    if (e.target.closest('[data-new]')) return form();
    const id = e.target.closest('[data-plan]')?.dataset.plan; if (id) return form(S.get('GoalPlans', id));
  };
  root.onchange = e => {
    if (e.target.matches('[data-lucky]')) { S.setSetting('plan_lucky', String(num(e.target.value) || 16)); render(root, { query }); }
    if (e.target.matches('[data-round]')) { S.setSetting('plan_round', e.target.value); render(root, { query }); }
  };
  if (query?.get('new')) { replaceRoute('#/more/planner'); setTimeout(() => form(), 50); }
  const ed = query?.get('edit'); if (ed) { replaceRoute('#/more/planner'); if (S.get('GoalPlans', ed)) setTimeout(() => form(S.get('GoalPlans', ed)), 50); }
}
