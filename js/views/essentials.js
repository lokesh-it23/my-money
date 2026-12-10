// Essentials: financial health check.
import * as S from '../store.js';
import * as C from '../calc.js';
import { inr, esc, sheet, formData, toast, bar } from '../ui.js';

export function render(root) {
  const e = C.essentials();
  const cls = s => s >= 80 ? 'ok' : s >= 50 ? 'warn' : 'bad';
  root.innerHTML = `<h1>Essentials</h1><p class="muted">Financial health check</p>
  <nav class="subnav"><a class="on" href="#/more/essentials">Essentials</a><a href="#/more/goals">Goals</a></nav>
  ${!e.expense ? `<section class="card"><b>Monthly expense data required</b><p class="muted small">Add a few expenses, or fill in your financial profile below, to calculate your health scores.</p></section>` : ''}
  <section class="card"><div class="row between"><div><p class="eyebrow">Overall health score</p><p class="big">${e.score}<span class="muted" style="font-size:18px">/100</span></p></div>
    <span class="status ${cls(e.score)}">${C.grade(e.score)}</span></div>${bar(e.score / 100, e.score >= 80 ? 'var(--pos)' : e.score >= 50 ? '#d4a20b' : 'var(--neg)')}</section>
  <section class="card flush"><ul class="list">${e.checks.map(c => `<li><div class="grow"><div class="row between gap"><b>${esc(c.name)}</b><span class="status ${cls(c.score)}">${C.grade(c.score)}</span></div>
    <span class="small"><b>${esc(c.fmt(c.value))}</b> <span class="muted">· target ${esc(c.target)}</span></span>${bar(c.score / 100, c.score >= 80 ? 'var(--pos)' : c.score >= 50 ? '#d4a20b' : 'var(--neg)')}
    <span class="hint">${esc(c.tip)}</span></div></li>`).join('')}</ul></section>
  <section class="card"><div class="row between"><h2>Financial profile</h2><button class="link small" data-edit>✎ Edit</button></div>
    <p class="hint">Used for health scores. All fields are optional — blanks use your average from the last ${e.months || 3} months.</p>
    <div class="kv small"><span>Age</span><b>${e.age ?? '—'}</b></div>
    <div class="kv small"><span>Monthly income</span><b>${inr(e.income)}</b></div>
    <div class="kv small"><span>Monthly expense</span><b>${inr(e.expense)}</b></div>
    <div class="kv small"><span>Monthly savings</span><b>${inr(e.savings)}</b></div>
    <div class="kv small"><span>Emergency fund set aside</span><b>${inr(e.ef)}</b></div>
    <div class="kv small"><span>Total monthly EMIs</span><b>${inr(e.emi)}</b></div>
    <p class="hint">Mark holdings and accounts as "Part of emergency fund" to count them in your runway.</p></section>`;
  root.querySelector('[data-edit]').onclick = () => sheet('Financial profile', `<form class="form" id="pf">
    <label>Age<input name="profile_age" type="number" value="${esc(S.setting('profile_age'))}"></label>
    <label>Monthly income<input name="profile_monthly_income" type="number" step="any" value="${esc(S.setting('profile_monthly_income'))}" placeholder="auto: ${Math.round(e.autoIncome)}"></label>
    <label>Monthly expense<input name="profile_monthly_expense" type="number" step="any" value="${esc(S.setting('profile_monthly_expense'))}" placeholder="auto: ${Math.round(e.autoExpense)}"></label>
    <label>Monthly savings<input name="profile_monthly_savings" type="number" step="any" value="${esc(S.setting('profile_monthly_savings'))}" placeholder="auto: income − expense"></label>
    <div class="grid2"><label>Emergency fund target (months)<input name="emergency_months_target" type="number" value="${esc(S.setting('emergency_months_target'))}"></label>
      <label>Savings rate target (%)<input name="savings_rate_target" type="number" value="${esc(S.setting('savings_rate_target'))}"></label></div>
    <button class="btn full">Save</button></form>`, { onMount(el, close) {
    el.querySelector('#pf').onsubmit = ev => { ev.preventDefault(); const d = formData(ev.target);
      for (const [k, v] of Object.entries(d)) if (String(v) !== String(S.setting(k))) S.setSetting(k, v);
      close(); toast('Profile saved'); };
  } });
}
