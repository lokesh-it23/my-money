// Goal planning maths + the Planner view of Goals (the "goal based investment" sheet): per goal, years, expected return,
// today's cost and inflation → the amount needed then, the monthly SIP (rounded up like CEILING(…, 1000)) and what that
// SIP grows to at 12 %, 14 % and your own "lucky" return — plus the gap against what you actually invest.
// A goal set with inflation stores today's cost in target_amount; one without inflation stores the exact target.
import * as S from '../store.js';
import * as C from '../calc.js';
import { inr, pct, esc } from '../ui.js';
import { icon } from '../icons.js';

const num = v => Number(v) || 0;
/** A fitting icon from the goal's name (car → 🚗, house → 🏠 …) for goals still on the default 🎯. */
const ICONS = [[/car|bike|vehicle|scooter/i, '🚗'], [/house|home|flat|apartment|property|plot/i, '🏠'], [/educat|college|school|study|mba|degree|tuition/i, '🎓'],
  [/marri|wedding/i, '💍'], [/retire|pension/i, '🏖️'], [/trip|travel|vacation|holiday|tour/i, '✈️'], [/emergency|safety|rainy/i, '🛡️'], [/laptop|computer|pc\b|macbook/i, '💻'],
  [/phone|iphone|mobile/i, '📱'], [/baby|child|kid|son|daughter/i, '👶'], [/parent|mom|dad|mother|father|60/i, '🎉'], [/health|medical|surgery|hospital/i, '🏥'], [/gold|jewel/i, '🪙'],
  [/business|startup|shop/i, '💼'], [/debt|loan/i, '💳'], [/gift|festival|diwali/i, '🎁'], [/pet|dog|cat/i, '🐶'], [/camera|guitar|music/i, '🎸']];
export const guessIcon = name => ICONS.find(([re]) => re.test(name || ''))?.[1] || '🎯';
export const goalIcon = g => g.icon && g.icon !== '🎯' ? g.icon : guessIcon(g.name);
export const lucky = () => num(S.setting('plan_lucky')) || 16;
export const roundTo = () => Math.max(1, num(S.setting('plan_round')) || 1000);
export const usesInflation = g => num(g.inflation) > 0;

/** The date `years` from today in whole months, so "10 years" round-trips exactly. */
export function dateIn(years) {
  const d = new Date(C.today() + 'T00:00:00Z'), m = Math.round(Number(years) * 12), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + m); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString().slice(0, 10);
}
export const yearsLeft = g => C.monthsLeft(g.target_date) / 12;

/** Everything for one goal, with the sheet's formulas. */
export function planCalc(g) {
  const st = C.goalStatus(g), n = Math.max(1, Math.round(st.months)), years = st.months / 12, roi = num(g.expected_return), r = roi / 1200, R = roundTo();
  const fv = st.target;                                                                // = today × (1 + inflation)^years
  const have = Math.max(0, st.current), haveThen = r ? have * Math.pow(1 + r, n) : have;
  const need = Math.max(0, fv - haveThen);
  const sipExact = r ? need * r / (Math.pow(1 + r, n) - 1) : need / n;                   // = FV·(r/12) / ((1 + r/12)^(12·years) − 1)
  const sip = need > 0.5 ? Math.ceil(sipExact / R) * R : 0;
  const grow = (pc, amt = sip) => { const q = pc / 1200; return q ? amt * (Math.pow(1 + q, n) - 1) / q : amt * n; };   // = −FV(pc/12, n, SIP)
  const now = num(g.monthly_contribution);
  return { ...st, years, n, fv, today: usesInflation(g) ? num(g.target_amount) : fv, sip, sipExact, have, haveThen, need, now, gap: sip - now, at12: grow(12), at14: grow(14), atLucky: grow(lucky()) };
}
/** Average invested per month over the last 3 full months. */
export function avgInvesting() { let s = 0; for (let k = 1; k <= 3; k++) s += C.investedInMonth(C.addMonths(C.ym(), -k)); return s / 3; }
export function summary() {
  const rows = S.all('Goals').map(g => ({ g, c: planCalc(g) })).filter(x => x.c.status !== 'Done' || x.c.sip);
  const t = rows.reduce((a, { c }) => ({ fv: a.fv + c.fv, sip: a.sip + c.sip, now: a.now + c.now, today: a.today + c.today }), { fv: 0, sip: 0, now: 0, today: 0 });
  const avg = avgInvesting(), budget = num(S.setting('sip_budget')), base = budget || avg, investing = Math.max(base, t.now);
  const investingFrom = investing === t.now && t.now > base ? 'the SIPs you entered for your goals' : budget ? 'your monthly SIP budget (SIP plan)' : 'what you invested on average over the last 3 months';
  return { rows, ...t, avg, budget, investing, investingFrom, gap: t.sip - investing };
}
export const fmtY = y => y >= 1 ? `${(Math.round(y * 10) / 10).toLocaleString('en-IN')} yr` : `${Math.max(0, Math.round(y * 12))} mo`;
export const gapHtml = gap => gap > 0.5 ? `<span class="neg">${inr(gap)} short</span>` : `<span class="pos">${gap < -0.5 ? `${inr(-gap)} extra` : 'covered'}</span>`;

/** Overview strip: SIP needed for all goals vs what you invest. */
export function summaryStrip() {
  const s = summary(); if (!s.rows.length || !s.sip) return '';
  const cov = Math.min(1, s.investing / s.sip);
  return `<div class="plan-strip"><div class="grid3"><div><span class="label">SIP needed</span><p class="val">${inr(s.sip)}<small>/mo</small></p></div><div><span class="label">You invest</span><p class="val">${inr(s.investing)}<small>/mo</small></p></div><div><span class="label">Gap</span><p class="val">${gapHtml(s.gap)}</p></div></div>
    <div class="bar" style="height:6px;margin:.5rem 0 .25rem"><span style="width:${cov * 100}%;background:${cov >= 1 ? 'var(--pos)' : 'var(--brand)'}" data-tip="${pct(cov)} of the SIP your goals need"></span></div></div>`;
}

/** Planner view: totals, then the sheet-style table (desktop) or cards (phone/tablet). */
export function plannerHtml() {
  const s = summary(), L = lucky(), cov = s.sip ? Math.min(1, s.investing / s.sip) : 1;
  if (!s.rows.length) return '';
  const card = ({ g, c }) => `<div class="plan-card" data-goal="${g.id}">
      <div class="row gap"><span class="goal-emo">${esc(goalIcon(g))}</span><div class="grow" style="min-width:0"><b class="truncate" style="display:block">${esc(g.name)}</b><span class="xs muted">${fmtY(c.years)} · ${num(g.expected_return)}% return · ${num(g.inflation)}% inflation</span></div>${icon('chevr', 'icon-svg i14 muted')}</div>
      <div class="plan-grid"><div><span class="label">Today</span><p>${inr(c.today)}</p></div><div><span class="label">Needed then</span><p>${inr(c.fv)}</p></div><div><span class="label">SIP needed</span><p class="brand"><b>${inr(c.sip)}</b>/mo</p></div>
        <div><span class="label">At 12%</span><p>${inr(c.at12)}</p></div><div><span class="label">At 14%</span><p>${inr(c.at14)}</p></div><div><span class="label">At ${L}%</span><p>${inr(c.atLucky)}</p></div></div>
      <p class="xs plan-gapline">${c.have ? `${inr(c.have)} saved · ` : ''}${c.now ? `you invest ${inr(c.now)}/mo · ${gapHtml(c.gap)}${c.gap > 0.5 ? ' a month' : ''}` : c.sip ? '<span class="muted">Add the SIP you run for it to see the gap</span>' : gapHtml(0)}</p>
    </div>`;
  const tr = ({ g, c }) => `<tr data-goal="${g.id}"><td><span class="row gap" style="gap:.5rem"><span>${esc(goalIcon(g))}</span><b class="truncate">${esc(g.name)}</b></span></td><td>${fmtY(c.years)}</td><td>${num(g.expected_return)}%</td><td>${inr(c.today)}</td><td>${num(g.inflation)}%</td>
      <td>${inr(c.fv)}</td><td>${c.have ? inr(c.have) : '<span class="muted">—</span>'}</td><td class="brand"><b>${inr(c.sip)}</b></td><td>${inr(c.at12)}</td><td>${inr(c.at14)}</td><td>${inr(c.atLucky)}</td><td>${c.now ? gapHtml(c.gap) : c.sip ? '<span class="muted" data-tip="Add the SIP you run for this goal to see its gap">no SIP set</span>' : gapHtml(0)}</td></tr>`;
  return `<section class="card plan-sum">
      <div class="plan-kpis"><div><span class="label">Needed then (all goals)</span><p class="val">${inr(s.fv)}</p></div><div><span class="label">SIP needed</span><p class="val brand">${inr(s.sip)}<small>/mo</small></p></div>
        <div><span class="label">You invest now</span><p class="val">${inr(s.investing)}<small>/mo</small></p></div><div><span class="label">Gap</span><p class="val">${gapHtml(s.gap)}</p></div></div>
      <div class="bar" style="height:8px;margin:.75rem 0 .375rem"><span style="width:${cov * 100}%;background:${cov >= 1 ? 'var(--pos)' : 'var(--brand)'}" data-tip="${pct(cov)} of the SIP you need"></span></div>
      <p class="xs muted" style="margin:0">"You invest now" is ${esc(s.investingFrom)}${s.now && s.investingFrom !== 'the SIPs you entered for your goals' ? ` · ${inr(s.now)}/mo of it is set aside for specific goals` : ''}${s.gap > 0.5 ? `. Add about ${inr(s.gap)} a month to stay on course.` : '. You are on course for all of them.'}</p>
    </section>
    <div class="row base wrap plan-opts"><span class="xs muted">SIPs rounded up to ₹${roundTo().toLocaleString('en-IN')} · what-ifs at 12%, 14% and</span>
      <label class="row gap xs" style="gap:.375rem;margin:0">your lucky case <input type="number" step="any" min="1" max="40" value="${L}" data-lucky class="mini-in" aria-label="Lucky case return">%</label>
      <label class="row gap xs" style="gap:.375rem;margin:0">round to ₹<select data-round class="mini-in">${[1, 100, 500, 1000].map(v => `<option ${v === roundTo() ? 'selected' : ''} value="${v}">${v.toLocaleString('en-IN')}</option>`).join('')}</select></label></div>
    <section class="card p0 plan-tbl-w"><div class="tbl-wrap"><table class="plan-tbl"><thead><tr><th>Goal</th><th>Years</th><th>Return</th><th>Today's value</th><th>Inflation</th><th>Future value</th><th>Saved</th><th>SIP / month</th><th>At 12%</th><th>At 14%</th><th>At ${L}%</th><th>Gap</th></tr></thead>
      <tbody>${s.rows.map(tr).join('')}</tbody><tfoot><tr><td>Total</td><td></td><td></td><td>${inr(s.today)}</td><td></td><td>${inr(s.fv)}</td><td></td><td class="brand">${inr(s.sip)}</td><td></td><td></td><td></td><td>${gapHtml(s.gap)}</td></tr></tfoot></table></div></section>
    <div class="plan-cards">${s.rows.map(card).join('')}</div>`;
}
/** One-time move of goals saved in the short-lived separate planner into Goals. */
let migrating = false;
export function migratePlans() {
  if (migrating || !S.all('GoalPlans').length) return;
  migrating = true;
  setTimeout(() => { try { for (const p of [...S.all('GoalPlans')]) movePlan(p); } finally { migrating = false; } });
}
function movePlan(p) {
  {
    S.remove('GoalPlans', p.id);
    const ids = String(p.linked_ids || '');
    S.add('Goals', { name: p.name, icon: p.icon || '🎯', template: 'Other', target_amount: num(p.today_value), currency: 'INR', target_date: p.target_date, inflation: num(p.inflation),
      expected_return: num(p.expected_return), monthly_contribution: p.current_sip === '' ? '' : num(p.current_sip), track_by: ids ? 'Linked' : 'Manual', linked_ids: ids, saved_manual: ids ? '' : 0, notes: p.notes || '' });
  }
}
