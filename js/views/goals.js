// Goals: emoji, target (optionally inflated with the built-in calculator), date, tracked by net worth / asset class / linked holdings / manual.
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES } from '../schema.js';
import { CURRENCIES } from './assets.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, menu } from '../ui.js';
import { icon } from '../icons.js';

const EMOJIS = ['🎯', '💰', '🏠', '🚗', '✈️', '🎓', '💍', '🛡️', '👶', '❤️', '🎁', '📱', '💻', '🏖️', '🏔️', '🎸', '📚', '🏥', '🐶', '🌱', '⭐', '🔥', '💎', '🚀'];
const INFL = [[7, 'General'], [10, 'Education'], [12, 'Real Estate'], [14, 'Medical']];
const trackLabel = t => !t || t === 'Net Worth' ? 'All Assets' : t === 'Linked' ? 'Linked assets' : t === 'Manual' ? 'Manual' : t;
const ui = { sort: 'default' };

/** Savings and time progress of a goal, FinBoom style. */
export function goalProgress(g) {
  const s = C.goalStatus(g);
  const start = new Date((g.created_at || C.today()).slice(0, 10)), end = g.target_date ? new Date(g.target_date) : null, now = new Date(C.today());
  const timePct = end && end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 0;
  const savePct = s.target ? s.current / s.target : 0;
  const yearsLeft = end ? Math.max(0, (end - now) / (365.25 * 864e5)) : 0;
  let tip, tone;
  if (s.current >= s.target && s.target > 0) { tip = '🎉 Goal reached. You can mark it done or raise the target.'; tone = 'pos'; }
  else if (s.current <= 0) { tip = `You're starting from zero. Investing about ${inr(s.needed)}/month gets you there by ${end ? end.getFullYear() : 'the date'}.`; tone = 'amber'; }
  else if (savePct >= timePct) { tip = `Ahead of schedule: ${pct(savePct)} saved with ${pct(timePct)} of the time gone.`; tone = 'pos'; }
  else { tip = `Behind schedule. About ${inr(s.needed)}/month for the next ${yearsLeft >= 1 ? yearsLeft.toFixed(1) + ' years' : Math.ceil(yearsLeft * 12) + ' months'} closes the gap.`; tone = 'amber'; }
  return { ...s, timePct, savePct, yearsLeft, tip, tone };
}

export function openGoalForm(existing = null) {
  const g = existing || { name: '', icon: '🎯', target_amount: '', currency: 'INR', target_date: '', track_by: 'Net Worth', linked_ids: '', saved_manual: '',
    monthly_contribution: '', inflation: '', expected_return: 12, notes: '' };
  const linkables = [...C.activeAssets().map(a => [a.id, a.name]), ...C.activeAccounts().map(a => [a.id, a.name + ' (account)'])];
  const linked = new Set(String(g.linked_ids || '').split(',').filter(Boolean));
  sheet(existing ? 'Edit goal' : 'Create new goal', `<form id="gf" class="form">
    <p class="flabel" style="margin-top:0">Icon</p><div class="emoji-grid">${EMOJIS.map(e => `<button type="button" data-emo="${e}" class="${(g.icon || '🎯') === e ? 'on' : ''}">${e}</button>`).join('')}</div>
    <input type="hidden" name="icon" value="${esc(g.icon || '🎯')}">
    <label>Goal name *<input name="name" value="${esc(g.name)}" required placeholder="e.g. Emergency Fund, Dream Home"></label>
    <button type="button" class="btn ghost small" data-infl style="margin:.25rem 0">📈 Inflation Calculator</button>
    <div class="rate-box" id="gf-calc" hidden>
      <p class="xs muted" style="margin:0 0 .5rem">What will today's cost be on the goal date?</p>
      <label>Today's value<input id="ic-v" type="number" step="any" placeholder="e.g. 100000"></label>
      <p class="flabel">Inflation rate</p><div class="chip-wrap">${INFL.map(([r, l]) => `<button type="button" class="chip ${r === 7 ? 'on' : ''}" data-ir="${r}">${r}% ${l}</button>`).join('')}</div>
      <label>Custom rate (%)<input id="ic-r" type="number" step="any" value="7"></label>
      <p class="flabel">Years</p><div class="chip-wrap">${[5, 10, 15, 20].map(y => `<button type="button" class="chip ${y === 10 ? 'on' : ''}" data-iy="${y}">${y} yrs</button>`).join('')}</div>
      <label>Years from now<input id="ic-y" type="number" step="any" value="10"></label>
      <div id="ic-out" class="ic-out"></div>
      <button type="button" class="btn small full" data-ic-use>Use as target</button></div>
    <div class="grid2"><label>Target amount *<input name="target_amount" type="number" step="any" value="${esc(g.target_amount)}" required placeholder="0"></label>
      <label>Currency<select name="currency">${options(CURRENCIES, g.currency || 'INR')}</select></label></div>
    <label>Target date *<input name="target_date" type="date" value="${esc(g.target_date)}" required></label>
    <label>Track progress by<select name="track_by" id="gf-tb">${options([['Net Worth', 'Net worth (all assets)'], ...ASSET_CLASSES.map(c => [c, c]), ['Linked', 'Specific assets or accounts'], ['Manual', 'Amount I enter']], g.track_by || 'Net Worth')}</select></label>
    <label id="gf-saved">Saved so far<input name="saved_manual" type="number" step="any" value="${esc(g.saved_manual)}"></label>
    <fieldset id="gf-links" class="form" style="border:0;padding:0;margin:0"><p class="flabel">Link assets</p>${linkables.map(([id, n]) => `<label class="check"><input type="checkbox" name="ln_${id}" ${linked.has(id) ? 'checked' : ''}> ${esc(n)}</label>`).join('') || '<p class="hint">Add assets or accounts first.</p>'}</fieldset>
    <details><summary>Planning assumptions</summary>
      <label>Expected return % / yr<input name="expected_return" type="number" step="any" value="${esc(g.expected_return)}"></label>
      <label>Grow the target with inflation (% / yr)<input name="inflation" type="number" step="any" value="${esc(g.inflation)}" placeholder="Leave blank if the target already includes inflation"></label></details>
    <label>Notes<input name="notes" value="${esc(g.notes)}" placeholder="Optional"></label>
    <div class="row gap" style="margin-top:.75rem">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : '<button type="button" class="btn ghost grow" data-close>Cancel</button>'}<button class="btn grow">${existing ? 'Save goal' : 'Create goal'}</button></div></form>`,
  { onMount(el, close) {
    const f = el.querySelector('#gf');
    const sync = () => { el.querySelector('#gf-saved').hidden = f.track_by.value !== 'Manual'; el.querySelector('#gf-links').hidden = f.track_by.value !== 'Linked'; };
    sync(); f.track_by.onchange = sync;
    const calcBox = el.querySelector('#gf-calc');
    const calc = () => {
      const v = Number(el.querySelector('#ic-v').value) || 0, r = Number(el.querySelector('#ic-r').value) || 0, y = Number(el.querySelector('#ic-y').value) || 0;
      const fv = v * Math.pow(1 + r / 100, y);
      el.querySelector('#ic-out').innerHTML = v ? `Future target amount: <b>${inr(Math.round(fv), { full: true })}</b><span class="xs muted" style="display:block">= ${inr(v)} × (1 + ${r}%)<sup>${y}</sup></span>` : '<span class="xs muted">Enter today\'s value to see the future cost.</span>';
      return Math.round(fv);
    };
    calc();
    calcBox.addEventListener('input', calc);
    el.addEventListener('click', e => {
      const em = e.target.closest('[data-emo]')?.dataset.emo; if (em) { f.icon.value = em; el.querySelectorAll('[data-emo]').forEach(b => b.classList.toggle('on', b.dataset.emo === em)); }
      if (e.target.closest('[data-infl]')) { calcBox.hidden = !calcBox.hidden; e.target.closest('[data-infl]').textContent = calcBox.hidden ? '📈 Inflation Calculator' : 'Hide Calculator'; }
      const ir = e.target.closest('[data-ir]')?.dataset.ir; if (ir) { el.querySelector('#ic-r').value = ir; el.querySelectorAll('[data-ir]').forEach(b => b.classList.toggle('on', b.dataset.ir === ir)); calc(); }
      const iy = e.target.closest('[data-iy]')?.dataset.iy; if (iy) { el.querySelector('#ic-y').value = iy; el.querySelectorAll('[data-iy]').forEach(b => b.classList.toggle('on', b.dataset.iy === iy)); calc(); }
      if (e.target.closest('[data-ic-use]')) { const fv = calc(); if (!fv) return toast('Enter today\'s value first', 'err');
        f.target_amount.value = fv; const d = new Date(); d.setMonth(d.getMonth() + Math.round((Number(el.querySelector('#ic-y').value) || 0) * 12)); f.target_date.value = d.toISOString().slice(0, 10);
        f.inflation.value = ''; toast('Target and date filled in'); }
    });
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f);
      d.linked_ids = Object.keys(d).filter(k => k.startsWith('ln_') && d[k]).map(k => k.slice(3)).join(',');
      Object.keys(d).filter(k => k.startsWith('ln_')).forEach(k => delete d[k]);
      for (const k of ['target_amount', 'saved_manual', 'inflation', 'expected_return']) d[k] = d[k] === '' ? '' : Number(d[k]);
      if (!d.template) d.template = 'Other';
      if (existing) S.update('Goals', existing.id, d); else S.add('Goals', d);
      close(); toast(existing ? 'Goal saved' : 'Goal created');
    };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('Delete this goal?')) { S.remove('Goals', existing.id); close(); } });
  } });
}

/** Time left like a sheet's DATEDIF: "1 yr 2 mo", "5 mo 12 days", "9 days". */
function timeLeft(date) {
  if (!date) return '';
  const now = new Date(C.today()), end = new Date(date); if (end <= now) return 'date passed';
  let m = (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth(); if (end.getDate() < now.getDate()) m--;
  const mid = new Date(now); mid.setMonth(mid.getMonth() + m); const d = Math.round((end - mid) / 864e5);
  const y = Math.floor(m / 12), mo = m % 12;
  return [y && `${y} yr`, mo && `${mo} mo`, !y && d && `${d} day${d === 1 ? '' : 's'}`].filter(Boolean).join(' ') + ' left';
}
export function goalCard(g) {
  const p = goalProgress(g), yr = g.target_date ? new Date(g.target_date).getFullYear() : '—';
  const sp = Math.max(0, Math.min(1, p.savePct));
  return `<div class="goal-card" data-goal="${g.id}">
    <div class="row gap"><span class="goal-emo">${esc(g.icon || '🎯')}</span><div class="grow" style="min-width:0"><b class="truncate" style="display:block">${esc(g.name)}</b><span class="xs muted">by ${yr} · ${esc(trackLabel(g.track_by))}</span></div>
      <span class="badge-st ${p.status === 'Off track' ? 'off' : 'on'}">${esc(p.status)}</span></div>
    <div class="row between xs" style="margin-top:.75rem"><span class="muted">Savings</span><span><b>${pct(Math.max(0, p.savePct))}</b> <span class="muted">${inr(p.current)} of ${inr(p.target)}</span></span></div>
    ${p.target > p.current ? `<div class="xs muted" style="text-align:right;margin-top:-.125rem">${inr(p.target - p.current)} still to invest</div>` : ''}
    <div class="bar" style="height:6px;margin:.25rem 0 .5rem"><span style="width:${sp * 100}%;background:${p.tone === 'pos' ? 'var(--pos)' : 'var(--brand)'}" data-tip="Saved ${inr(p.current)} of ${inr(p.target)}"></span></div>
    <div class="row between xs"><span class="muted">Time</span><span><b>${pct(p.timePct)}</b> <span class="muted">${esc(timeLeft(g.target_date)) || '—'}</span></span></div>
    <div class="bar" style="height:6px;margin:.25rem 0 .625rem"><span style="width:${p.timePct * 100}%;background:var(--muted)" data-tip="${pct(p.timePct)} of the time gone"></span></div>
    <p class="xs ${p.tone}" style="margin:0">${esc(p.tip)}</p></div>`;
}

export function render(root) {
  const goals = S.all('Goals');
  const pr = new Map(goals.map(g => [g.id, goalProgress(g)]));
  const sorters = {
    default: (a, b) => (b.created_at || '').localeCompare(a.created_at || ''),
    'save-d': (a, b) => pr.get(b.id).savePct - pr.get(a.id).savePct, 'save-a': (a, b) => pr.get(a.id).savePct - pr.get(b.id).savePct,
    'time-a': (a, b) => (a.target_date || '9').localeCompare(b.target_date || '9'), 'time-d': (a, b) => (b.target_date || '').localeCompare(a.target_date || ''),
    'st-a': (a, b) => pr.get(a.id).status.localeCompare(pr.get(b.id).status), 'st-d': (a, b) => pr.get(b.id).status.localeCompare(pr.get(a.id).status) };
  const list = [...goals].sort(sorters[ui.sort]);
  const off = [...pr.values()].filter(s => s.status === 'Off track').length;
  root.innerHTML = `<div class="row between" style="margin-top:.75rem"><div><h1 style="margin:0">Goals</h1><p class="page-sub">Plan for what matters and track your progress</p></div>
    <button class="btn sq-btn" data-add aria-label="New goal">${icon('plus')}</button></div>
  ${goals.length ? `<div class="row between" style="margin:.75rem 0 .5rem"><span class="label">${goals.length} active${off ? ` · <span class="neg">${off} off-track</span>` : ''}</span>
      <button class="btn ghost small" data-sort>${icon('sliders', 'icon-svg i14')} Sort</button></div>
    ${list.map(goalCard).join('')}
    <section class="card"><span class="label">Monthly investing needed for all goals</span><p class="mid" style="margin:.25rem 0">${inr([...pr.values()].reduce((s, x) => s + x.needed, 0))}</p>
    <p class="hint" style="margin:0">What you'd need to invest each month, at each goal's expected return, to reach every target on time.</p></section>`
  : `<section class="card center" style="margin-top:1rem"><p class="big-icon">🎯</p><b>No goals yet</b><p class="muted">Set goals like retirement, a home or an emergency fund and track your progress.</p><button class="btn" data-add>Create new goal</button></section>`}`;
  root.onclick = e => {
    if (e.target.closest('[data-add]')) return openGoalForm();
    const sb = e.target.closest('[data-sort]');
    if (sb) return menu(sb, [['default', 'Default (newest)'], ['save-d', 'Savings % (high → low)'], ['save-a', 'Savings % (low → high)'], ['time-a', 'Time left (soonest)'], ['time-d', 'Time left (latest)'], ['st-a', 'Status (A → Z)'], ['st-d', 'Status (Z → A)']]
      .map(([k, l]) => ({ label: l, icon: ui.sort === k ? icon('check') : '<span style="width:1rem"></span>', onClick: () => { ui.sort = k; render(root); } })));
    const id = e.target.closest('[data-goal]')?.dataset.goal; if (id) openGoalForm(S.get('Goals', id));
  };
}
