// Goals: target, date, tracked by net worth / asset class / linked holdings / manual.
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES, GOAL_TEMPLATES } from '../schema.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, bar } from '../ui.js';

const DEFAULTS = { 'Retirement Corpus': [25000000, 25], 'Emergency Fund': [600000, 1], 'Home Purchase': [2000000, 5], 'Education Fund': [1500000, 10],
  'Vacation Fund': [300000, 1], 'Bike Purchase': [200000, 1], 'Car Purchase': [1000000, 3], 'Wedding Expense': [1500000, 3], 'Other': [100000, 1] };
const statusCls = s => s === 'Off track' ? 'bad' : 'ok';

export function openGoalForm(existing = null) {
  const g = existing || { name: '', template: 'Emergency Fund', target_amount: '', target_date: '', track_by: 'Manual', linked_ids: '', saved_manual: '',
    monthly_contribution: '', inflation: 6, expected_return: 10, notes: '' };
  const linkables = [...C.activeAssets().map(a => [a.id, a.name]), ...C.activeAccounts().map(a => [a.id, a.name + ' (account)'])];
  const linked = new Set(String(g.linked_ids || '').split(',').filter(Boolean));
  sheet(existing ? 'Edit goal' : 'New goal', `<form id="gf" class="form">
    <label>Template<select name="template" id="gf-t">${options(GOAL_TEMPLATES, g.template)}</select></label>
    <label>Goal name<input name="name" value="${esc(g.name)}" required></label>
    <div class="grid2"><label>Target amount (today's ₹)<input name="target_amount" type="number" step="any" value="${esc(g.target_amount)}" required></label>
      <label>Target date<input name="target_date" type="date" value="${esc(g.target_date)}" required></label></div>
    <label>Track progress by<select name="track_by" id="gf-tb">${options([['Manual', 'Amount I enter'], ['Net Worth', 'Net worth (all assets)'], ...ASSET_CLASSES.map(c => [c, c]), ['Linked', 'Specific assets or accounts']], g.track_by)}</select></label>
    <label id="gf-saved">Saved so far<input name="saved_manual" type="number" step="any" value="${esc(g.saved_manual)}"></label>
    <fieldset id="gf-links" class="form" style="border:0;padding:0;margin:0">${linkables.map(([id, n]) => `<label class="check"><input type="checkbox" name="ln_${id}" ${linked.has(id) ? 'checked' : ''}> ${esc(n)}</label>`).join('') || '<p class="hint">Add assets or accounts first.</p>'}</fieldset>
    <div class="grid2"><label>Monthly contribution<input name="monthly_contribution" type="number" step="any" value="${esc(g.monthly_contribution)}"></label>
      <label>Expected return % / yr<input name="expected_return" type="number" step="any" value="${esc(g.expected_return)}"></label></div>
    <label>Inflation % / yr (grows the target)<input name="inflation" type="number" step="any" value="${esc(g.inflation)}"></label>
    <label>Notes<input name="notes" value="${esc(g.notes)}"></label>
    <div class="row gap">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : ''}<button class="btn grow">Save goal</button></div></form>`,
  { onMount(el, close) {
    const f = el.querySelector('#gf');
    const sync = () => { el.querySelector('#gf-saved').hidden = f.track_by.value !== 'Manual'; el.querySelector('#gf-links').hidden = f.track_by.value !== 'Linked'; };
    sync(); f.track_by.onchange = sync;
    f.template.onchange = () => { const [amt, yrs] = DEFAULTS[f.template.value] || [];
      if (!f.name.value) f.name.value = f.template.value;
      if (!f.target_amount.value && amt) f.target_amount.value = amt;
      if (!f.target_date.value && yrs) { const d = new Date(); d.setFullYear(d.getFullYear() + yrs); f.target_date.value = d.toISOString().slice(0, 10); } };
    if (!existing) f.template.onchange();
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f);
      d.linked_ids = Object.keys(d).filter(k => k.startsWith('ln_') && d[k]).map(k => k.slice(3)).join(',');
      Object.keys(d).filter(k => k.startsWith('ln_')).forEach(k => delete d[k]);
      for (const k of ['target_amount', 'saved_manual', 'monthly_contribution', 'inflation', 'expected_return']) d[k] = d[k] === '' ? '' : Number(d[k]);
      if (existing) S.update('Goals', existing.id, d); else S.add('Goals', { ...d, currency: 'INR' });
      close(); toast('Goal saved');
    };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('Delete this goal?')) { S.remove('Goals', existing.id); close(); } });
  } });
}

export function goalCard(g) {
  const s = C.goalStatus(g);
  return `<li data-goal="${g.id}"><div class="grow"><div class="row between gap"><b>${esc(g.name)}</b><span class="status ${statusCls(s.status)}">${s.status}</span></div>
    ${bar(s.pct, s.status === 'Off track' ? '#c97a1a' : 'var(--brand)')}
    <div class="row between small muted"><span>${pct(s.pct)} complete · ${inr(s.target)} by ${g.target_date ? new Date(g.target_date).getFullYear() : '—'}</span><span>${s.needed > 0 ? 'invest ' + inr(s.needed) + '/mo' : 'covered'}</span></div></div></li>`;
}

export function render(root) {
  const goals = S.all('Goals');
  const st = goals.map(C.goalStatus);
  const off = st.filter(s => s.status === 'Off track').length;
  root.innerHTML = `<div class="row between"><h1>Goals</h1><button class="btn small" data-add>+ New goal</button></div>
  <p class="muted">${goals.length} active goal${goals.length === 1 ? '' : 's'}${off ? ` · <span class="neg">${off} off-track</span>` : ''}</p>
  ${goals.length ? `<section class="card flush"><ul class="list">${goals.map(goalCard).join('')}</ul></section>
    <section class="card"><p class="eyebrow">Monthly investing needed for all goals</p><p class="mid">${inr(st.reduce((s, x) => s + x.needed, 0))}</p>
    <p class="hint">Targets grow with inflation until their date. "Invest ₹/mo" is what you'd need to invest each month at the expected return to reach the target.</p></section>`
  : `<section class="card center"><p class="big-icon">🎯</p><b>No goals yet</b><p class="muted">Set goals like retirement, a home or an emergency fund and track your progress.</p><button class="btn" data-add>Create new goal</button></section>`}
  <p class="center small"><a href="#/more/calculators">📈 Inflation & future-cost calculators →</a></p>`;
  root.onclick = e => {
    if (e.target.closest('[data-add]')) openGoalForm();
    const id = e.target.closest('[data-goal]')?.dataset.goal; if (id) openGoalForm(S.get('Goals', id));
  };
}
