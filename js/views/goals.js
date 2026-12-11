// Goals: emoji, target (optionally inflated with the built-in calculator), date, tracked by net worth / asset class / linked holdings / manual.
import * as S from '../store.js';
import * as C from '../calc.js';
import { ASSET_CLASSES } from '../schema.js';
import { CURRENCIES } from './assets.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, menu } from '../ui.js';
import { icon } from '../icons.js';
import * as PL from './planner.js';
import { replaceRoute } from '../nav.js';

const EMOJIS = ['🎯', '💰', '🏠', '🚗', '✈️', '🎓', '💍', '🛡️', '👶', '❤️', '🎁', '📱', '💻', '🏖️', '🏔️', '🎸', '📚', '🏥', '🐶', '🌱', '⭐', '🔥', '💎', '🚀'];
const INFL = [[7, 'General'], [10, 'Education'], [12, 'Real Estate'], [14, 'Medical']];
const trackLabel = t => !t || t === 'Net Worth' ? 'All Assets' : t === 'Linked' ? 'Linked assets' : t === 'Manual' ? 'Manual' : t;
const ui = { sort: 'default' };

/** Savings and time progress of a goal, FinBoom style. */
export function goalProgress(g) {
  const s = { ...C.goalStatus(g) }; s.needed = PL.planCalc(g).sip;   // same rounded SIP as the Planner view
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

const TEMPLATES = [['🚗', 'Car down payment', 1000000, 5], ['🏠', 'House purchase', 5000000, 15], ['🎓', 'Child education', 2500000, 15], ['💍', 'Marriage', 1500000, 8],
  ['🏖️', 'Retirement', 10000000, 25], ['✈️', 'World trip', 500000, 3], ['🛡️', 'Emergency fund', 600000, 2], ['🎉', "Parents' 60th", 300000, 7]];
/** One form for planning and tracking: today's cost + inflation (or an exact amount), years, return, the SIP you run, and how to count savings. */
export function openGoalForm(existing = null, preset = {}) {
  const g = existing || { name: '', icon: '🎯', target_amount: '', currency: 'INR', target_date: '', track_by: 'Manual', linked_ids: '', saved_manual: '',
    monthly_contribution: '', inflation: 8, expected_return: 12, notes: '', ...preset };
  let mode = existing && !PL.usesInflation(existing) ? 'exact' : 'today';
  const yrs = g.target_date ? Math.round(PL.yearsLeft(g) * 10) / 10 : (preset.years || '');
  const linkables = [...C.activeAssets().map(a => [a.id, a.name, C.assetValue(a)]), ...C.activeAccounts().map(a => [a.id, a.name + ' (account)', Math.max(0, C.accountBalance(a))])];
  const linked = new Set(String(g.linked_ids || '').split(',').filter(Boolean));
  sheet(existing ? 'Edit goal' : 'New goal', `<form id="gf" class="form">
    ${existing ? '' : `<div class="plan-tpl">${TEMPLATES.map(([e, n, v, y]) => `<button type="button" data-tpl="${esc(n)}" data-v="${v}" data-y="${y}" data-e="${e}">${e} ${esc(n)}</button>`).join('')}</div>`}
    <div class="row gap" style="align-items:flex-end"><button type="button" class="goal-emo-btn" data-emopick aria-label="Change icon" title="Change icon">${esc(PL.goalIcon(g))}</button>
      <label class="grow" style="margin-bottom:0">Goal name *<input name="name" value="${esc(g.name)}" required placeholder="e.g. Car down payment"></label></div>
    <p class="xs muted" style="margin:.375rem 0 0">Tap an icon to use it</p><div class="emo-strip" id="gf-emo">${EMOJIS.map(e => `<button type="button" data-emo="${e}" class="${PL.goalIcon(g) === e ? 'on' : ''}">${e}</button>`).join('')}</div>
    <input type="hidden" name="icon" value="${esc(PL.goalIcon(g))}">
    <p class="flabel">Set the target by</p>
    <div class="seg full"><button type="button" data-mode="today" class="${mode === 'today' ? 'on' : ''}">Today's cost + inflation</button><button type="button" data-mode="exact" class="${mode === 'exact' ? 'on' : ''}">An exact amount</button></div>
    <div class="grid2"><label><span id="gf-amt-l">${mode === 'today' ? "Today's cost" : 'Target amount'} *</span><input name="target_amount" type="number" step="any" min="0" value="${esc(g.target_amount)}" required placeholder="1000000"></label>
      <label>Currency<select name="currency">${options(CURRENCIES, g.currency || 'INR')}</select></label></div>
    <div class="grid2"><label>Years until the goal *<input name="years" type="number" step="any" min="0.1" value="${esc(yrs)}" placeholder="10"></label>
      <label>or target date<input name="target_date" type="date" value="${esc(g.target_date)}"></label></div>
    <div class="grid2"><label>Expected return (% a year)<input name="expected_return" type="number" step="any" value="${esc(g.expected_return)}"></label>
      <label id="gf-infl">Inflation (% a year)<input name="inflation" type="number" step="any" value="${esc(mode === 'today' ? (g.inflation || 8) : '')}"><span class="hint" style="margin:0">Use 8% if unsure</span></label></div>
    <label>SIP you already run for it (₹ a month, optional)<input name="monthly_contribution" type="number" step="any" min="0" value="${esc(g.monthly_contribution)}" placeholder="0"></label>
    <label>Count savings from<select name="track_by" id="gf-tb">${options([['Manual', 'An amount I enter'], ['Linked', 'Specific holdings or accounts'], ...ASSET_CLASSES.map(c => [c, 'All my ' + c]), ['Net Worth', 'My whole net worth']], g.track_by || 'Manual')}</select></label>
    <label id="gf-saved">Saved so far (₹)<input name="saved_manual" type="number" step="any" value="${esc(g.saved_manual)}" placeholder="0"></label>
    <fieldset id="gf-links" style="border:0;padding:0;margin:0"><div class="plan-hlist" style="max-height:12rem">${linkables.map(([id, n, v]) => `<label class="check"><input type="checkbox" name="ln_${id}" ${linked.has(id) ? 'checked' : ''}><span class="grow truncate">${esc(n)}</span><span class="xs muted">${inr(v)}</span></label>`).join('') || '<p class="hint">Add assets or accounts first.</p>'}</div></fieldset>
    <div class="plan-prev" id="gf-prev"></div>
    <label>Notes<input name="notes" value="${esc(g.notes)}" placeholder="Optional"></label>
    <div class="row gap" style="margin-top:.75rem">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : ''}<button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">${existing ? 'Save goal' : 'Create goal'}</button></div></form>`,
  { onMount(el, close) {
    const f = el.querySelector('#gf');
    let iconPicked = !!(existing && existing.icon && existing.icon !== '🎯');
    const setIcon = em => { f.icon.value = em; el.querySelector('[data-emopick]').textContent = em; el.querySelectorAll('[data-emo]').forEach(b => b.classList.toggle('on', b.dataset.emo === em)); };
    f.name.addEventListener('input', () => { if (!iconPicked) setIcon(PL.guessIcon(f.name.value)); });
    const read = () => { const d = formData(f);
      d.linked_ids = Object.keys(d).filter(k => k.startsWith('ln_') && d[k]).map(k => k.slice(3)).join(',');
      Object.keys(d).filter(k => k.startsWith('ln_')).forEach(k => delete d[k]);
      if (!d.target_date && Number(d.years) > 0) d.target_date = PL.dateIn(d.years);
      for (const k of ['target_amount', 'saved_manual', 'inflation', 'expected_return', 'monthly_contribution']) d[k] = d[k] === '' ? '' : Number(d[k]);
      if (mode === 'exact') d.inflation = '';
      delete d.years; return d; };
    const prev = () => { const d = read(), box = el.querySelector('#gf-prev');
      if (!Number(d.target_amount) || !d.target_date) { box.innerHTML = '<p class="xs muted" style="margin:0">Fill in the amount and the years to see the plan.</p>'; return; }
      const c = PL.planCalc(d), L = PL.lucky();
      box.innerHTML = `<div class="grid2"><div><span class="label">Amount needed then</span><p class="val">${inr(c.fv, { full: true })}</p></div><div><span class="label">Monthly SIP needed</span><p class="val brand">${inr(c.sip, { full: true })}</p></div></div>
        ${c.sip ? `<div class="plan-lucky"><span>At 12%: <b>${inr(c.at12)}</b></span><span>At 14%: <b>${inr(c.at14)}</b></span><span>At ${L}%: <b>${inr(c.atLucky)}</b></span></div>` : ''}
        ${c.have ? `<p class="xs muted" style="margin:.375rem 0 0">${inr(c.have)} saved already, growing to about ${inr(c.haveThen)} by then.</p>` : ''}
        ${c.now ? `<p class="xs" style="margin:.375rem 0 0">With ${inr(c.now)}/mo you'd have about ${inr(c.projected)}: ${PL.gapHtml(c.gap)}${c.gap > 0.5 ? ' a month' : ''}.</p>` : ''}`; };
    const sync = () => { el.querySelector('#gf-saved').hidden = f.track_by.value !== 'Manual'; el.querySelector('#gf-links').hidden = f.track_by.value !== 'Linked';
      el.querySelector('#gf-infl').hidden = mode === 'exact'; el.querySelector('#gf-amt-l').textContent = (mode === 'today' ? "Today's cost" : 'Target amount') + ' *'; prev(); };
    sync(); f.track_by.onchange = sync;
    f.addEventListener('input', e => {
      if (e.target.name === 'years') f.target_date.value = Number(e.target.value) > 0 ? PL.dateIn(e.target.value) : '';
      if (e.target.name === 'target_date') f.years.value = e.target.value ? Math.round(C.monthsLeft(e.target.value) / 12 * 10) / 10 : '';
      prev(); });
    f.addEventListener('change', prev);
    el.addEventListener('click', e => {
      if (e.target.closest('[data-emopick]')) { el.querySelector('#gf-emo').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      const em = e.target.closest('[data-emo]')?.dataset.emo; if (em) { iconPicked = true; setIcon(em); }
      const md = e.target.closest('[data-mode]')?.dataset.mode; if (md) { mode = md; el.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === md)); if (md === 'today' && !f.inflation.value) f.inflation.value = 8; sync(); }
      const tp = e.target.closest('[data-tpl]'); if (tp) { f.name.value = tp.dataset.tpl; if (!iconPicked) setIcon(tp.dataset.e);
        if (!f.target_amount.value) f.target_amount.value = tp.dataset.v; if (!f.years.value) { f.years.value = tp.dataset.y; f.target_date.value = PL.dateIn(tp.dataset.y); } prev(); f.target_amount.focus(); }
    });
    f.onsubmit = e => {
      e.preventDefault();
      const d = read(); if (!d.target_date) { toast('Add the years or a target date', 'err'); f.years.focus(); return; }
      if (!d.template) d.template = 'Other';
      if (existing) S.update('Goals', existing.id, d); else S.add('Goals', d);
      close(); toast(existing ? `Saved ${d.name}` : `Created ${d.name}`);
    };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox(`Delete ${existing.name}? Your holdings stay as they are.`)) { S.remove('Goals', existing.id); close(); toast(`Deleted ${existing.name}`); } });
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
    <div class="row gap"><span class="goal-emo">${esc(PL.goalIcon(g))}</span><div class="grow" style="min-width:0"><b class="truncate" style="display:block">${esc(g.name)}</b><span class="xs muted">by ${yr} · ${esc(trackLabel(g.track_by))}</span></div>
      <span class="badge-st ${p.status === 'Off track' ? 'off' : 'on'}">${esc(p.status)}</span></div>
    <div class="row between xs" style="margin-top:.75rem"><span class="muted">Savings</span><span><b>${pct(Math.max(0, p.savePct))}</b> <span class="muted">${inr(p.current)} of ${inr(p.target)}</span></span></div>
    ${p.target > p.current ? `<div class="xs muted" style="text-align:right;margin-top:-.125rem">${inr(p.target - p.current)} still to invest</div>` : ''}
    <div class="bar" style="height:6px;margin:.25rem 0 .5rem"><span style="width:${sp * 100}%;background:${p.tone === 'pos' ? 'var(--pos)' : 'var(--brand)'}" data-tip="Saved ${inr(p.current)} of ${inr(p.target)}"></span></div>
    <div class="row between xs"><span class="muted">Time</span><span><b>${pct(p.timePct)}</b> <span class="muted">${esc(timeLeft(g.target_date)) || '—'}</span></span></div>
    <div class="bar" style="height:6px;margin:.25rem 0 .625rem"><span style="width:${p.timePct * 100}%;background:var(--muted)" data-tip="${pct(p.timePct)} of the time gone"></span></div>
    <p class="xs ${p.tone}" style="margin:0">${esc(p.tip)}</p></div>`;
}

export function render(root, { query } = {}) {
  PL.migratePlans();
  const view = query?.get('view') === 'planner' ? 'planner' : 'progress';
  if (query?.get('new')) { replaceRoute(`#/more/goals${view === 'planner' ? '?view=planner' : ''}`); setTimeout(() => openGoalForm(), 50); }
  const goals = S.all('Goals');
  const pr = new Map(goals.map(g => [g.id, goalProgress(g)]));
  const sorters = {
    default: (a, b) => (b.created_at || '').localeCompare(a.created_at || ''),
    'save-d': (a, b) => pr.get(b.id).savePct - pr.get(a.id).savePct, 'save-a': (a, b) => pr.get(a.id).savePct - pr.get(b.id).savePct,
    'time-a': (a, b) => (a.target_date || '9').localeCompare(b.target_date || '9'), 'time-d': (a, b) => (b.target_date || '').localeCompare(a.target_date || ''),
    'st-a': (a, b) => pr.get(a.id).status.localeCompare(pr.get(b.id).status), 'st-d': (a, b) => pr.get(b.id).status.localeCompare(pr.get(a.id).status) };
  const list = [...goals].sort(sorters[ui.sort]);
  const off = [...pr.values()].filter(s => s.status === 'Off track').length;
  root.innerHTML = `<div class="row between" style="margin-top:.75rem"><div><h1 style="margin:0">Goals</h1><p class="page-sub">Plan what each goal will cost, then track your progress to it</p></div>
    <button class="btn" data-add>${icon('plus', 'icon-svg i16')} New goal</button></div>
  ${goals.length ? `<div class="row between wrap" style="margin:.75rem 0 .75rem;gap:.5rem"><div class="seg"><button data-view="progress" class="${view === 'progress' ? 'on' : ''}">Progress</button><button data-view="planner" class="${view === 'planner' ? 'on' : ''}">Planner</button></div>
      ${view === 'progress' ? `<span class="row" style="gap:.75rem"><span class="label">${goals.length} goal${goals.length > 1 ? 's' : ''}${off ? ` · <span class="neg">${off} off-track</span>` : ''}</span><button class="btn ghost small" data-sort>${icon('sliders', 'icon-svg i14')} Sort</button></span>` : ''}</div>
    ${view === 'planner' ? PL.plannerHtml() : `${PL.summaryStrip() ? `<section class="card">${PL.summaryStrip()}<p class="xs muted" style="margin:.25rem 0 0">The SIP every goal needs vs what you invest. <a href="#/more/goals?view=planner">See the planner →</a></p></section>` : ''}
      <div class="goal-cards">${list.map(goalCard).join('')}</div>`}`
  : `<section class="card center empty-state" style="margin-top:1rem"><p class="big-icon">🎯</p><h2>Plan your first goal</h2><p class="muted small">A car, a house, your child's education, retirement… Tell the app what it costs today and when you need it.
      It works out what it will cost then and the monthly SIP to get there, then tracks your progress against what you actually invest.</p><button class="btn" data-add>${icon('plus', 'icon-svg i16')} New goal</button></section>`}`;
  root.onclick = e => {
    if (e.target.closest('[data-add]')) return openGoalForm();
    const v = e.target.closest('[data-view]')?.dataset.view; if (v) { replaceRoute(`#/more/goals${v === 'planner' ? '?view=planner' : ''}`); return render(root, { query: new URLSearchParams(v === 'planner' ? 'view=planner' : '') }); }
    const sb = e.target.closest('[data-sort]');
    if (sb) return menu(sb, [['default', 'Default (newest)'], ['save-d', 'Savings % (high → low)'], ['save-a', 'Savings % (low → high)'], ['time-a', 'Time left (soonest)'], ['time-d', 'Time left (latest)'], ['st-a', 'Status (A → Z)'], ['st-d', 'Status (Z → A)']]
      .map(([k, l]) => ({ label: l, icon: ui.sort === k ? icon('check') : '<span style="width:1rem"></span>', onClick: () => { ui.sort = k; render(root, { query }); } })));
    const id = e.target.closest('[data-goal]')?.dataset.goal; if (id) openGoalForm(S.get('Goals', id));
  };
  root.onchange = e => {
    if (e.target.matches('[data-lucky]')) { S.setSetting('plan_lucky', String(Number(e.target.value) || 16)); render(root, { query }); }
    if (e.target.matches('[data-round]')) { S.setSetting('plan_round', e.target.value); render(root, { query }); }
  };
}
