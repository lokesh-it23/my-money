import { goBack } from '../nav.js';
// Liabilities: FinBoom-style list (expandable rows) and a full loan page — summary, payoff progress, payments,
// cost of the loan, balance chart, EMI breakdown, prepayment calculator and a year-by-year amortization schedule.
import * as S from '../store.js';
import * as C from '../calc.js';
import { loanTypes } from '../types.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, lineChart, stackChart, menu } from '../ui.js';
import { icon } from '../icons.js';
import { lucide } from '../caticons.js';
import { LOAN_ICON } from './assets.js';
import { exportCsv } from './accounts.js';

const ui = { open: new Set(), sort: 'out', years: new Set(), schedOpen: false, pp: { every: 0, amt: '', mode: 'tenure' } };
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'SGD', 'AED', 'CAD', 'AUD', 'JPY', 'CHF'];
const fmtD = d => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
/** Results under the prepayment calculator (redrawn alone while you type, so the keyboard stays open). */
function ppOut(T, R, mode) { const pp = { mode }; return !R ? '<p class="xs muted" style="margin:0">Enter an amount to see savings.</p>' : mode === 'tenure'
        ? `<div class="det-grid"><div><span class="micro">Months saved</span><p>${ym(T.n - R.months)}</p></div><div><span class="micro">New tenure</span><p>${ym(R.months)}</p></div>
            <div><span class="micro">Interest saved</span><p class="pos">${inr(R.saved, { full: true })}</p></div><div><span class="micro">New total interest</span><p>${inr(R.interest, { full: true })}</p></div>
            <div><span class="micro">Total prepaid</span><p>${inr(R.paid, { full: true })}</p></div><div><span class="micro">Debt-free by</span><p>${new Date(R.end).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</p></div></div>`
        : `<div class="det-grid"><div><span class="micro">New EMI</span><p>${inr(R.emi, { full: true })}</p></div><div><span class="micro">EMI lower by</span><p class="pos">${inr(T.emi - R.emi, { full: true })}</p></div>
            <div><span class="micro">Interest saved</span><p class="pos">${inr(R.saved, { full: true })}</p></div><div><span class="micro">New total interest</span><p>${inr(R.interest, { full: true })}</p></div>
            <div><span class="micro">Total prepaid</span><p>${inr(R.paid, { full: true })}</p></div><div><span class="micro">Debt-free by</span><p>${new Date(R.end).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</p></div></div>`; }
const ym = (n) => { const y = Math.floor(n / 12), m = n % 12; return n <= 0 ? '-' : `${y ? y + 'y ' : ''}${m}m`.trim(); };
const autoTrack = l => String(l.auto_track) !== 'false';
const loanIcon = l => `<span class="acc-tile" style="background:color-mix(in srgb, var(--blue) 10%, var(--card));color:var(--blue);width:1.75rem;height:1.75rem">${lucide(LOAN_ICON[l.type] || 'landmark', 'icon-svg i14')}</span>`;

export function openLoanForm(existing = null, preset = {}) {
  const l = existing || { type: preset.type || 'Home Loan', name: '', lender: '', currency: 'INR', outstanding: '', interest_rate: '', emi: '', start_date: C.today(), principal: '', first_emi_date: '', due_date: '', account_id: '', notes: '', account_no: '', collateral: '' };
  const tracked = existing && autoTrack(existing);
  sheet(existing ? 'Edit liability' : 'Add liability', `<form id="lf" class="form">
    <label>Name *<input name="name" value="${esc(l.name)}" required placeholder="e.g. Home Loan - SBI"></label>
    <div class="grid2"><label>Type *<select name="type">${options(loanTypes().includes(l.type) ? loanTypes() : [...loanTypes(), l.type], l.type)}</select></label><label>Currency<select name="currency">${options(CURRENCIES, l.currency || 'INR')}</select></label></div>
    <div class="grid2"><label><span>Outstanding amount *${tracked ? ' <span class="chip-mini">Auto-tracked</span>' : ''}</span><input name="outstanding" type="number" step="any" value="${esc(l.outstanding)}" required ${tracked ? 'readonly' : ''}></label>
      <label>Interest rate (%) *<input name="interest_rate" type="number" step="any" value="${esc(l.interest_rate)}" placeholder="0 for interest-free" required></label></div>
    ${tracked ? '<p class="hint" style="margin-top:-.25rem">Updated automatically from your payments. Use Record payment, or turn off auto-tracking on the loan page to edit it.</p>' : ''}
    <div class="grid2"><label>Monthly EMI<input name="emi" type="number" step="any" value="${esc(l.emi)}"></label><label>Start date *<input name="start_date" type="date" value="${esc(l.start_date)}" required></label></div>
    <div class="grid2"><label>Principal amount<input name="principal" type="number" step="any" value="${esc(l.principal)}"></label><label>Due date<input name="due_date" type="date" value="${esc(l.due_date)}"></label></div>
    <label>First EMI date<input name="first_emi_date" type="date" value="${esc(l.first_emi_date)}"><span class="hint" style="margin:0">Optional. Set this if the first EMI was due more than a month after the loan started, so the schedule matches your bank's.</span></label>
    <details ${existing && (l.lender || l.account_no || l.collateral || l.notes) ? 'open' : ''}><summary class="small">More details</summary>
      <div class="grid2"><label>Lender / bank<input name="lender" value="${esc(l.lender)}" placeholder="e.g. SBI, HDFC"></label><label>Loan account no.<input name="account_no" value="${esc(l.account_no)}" placeholder="e.g. GL20250401"></label></div>
      <label>Collateral / security<input name="collateral" value="${esc(l.collateral)}"></label>
      <label>EMI paid from<select name="account_id">${options(C.activeAccounts().map(a => [a.id, a.name]), l.account_id, { blank: 'Choose later' })}</select></label>
      <label>Notes<input name="notes" value="${esc(l.notes)}"></label></details>
    <div class="row gap" style="margin-top:.75rem"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">${existing ? 'Save changes' : 'Add liability'}</button></div></form>`,
  { onMount(el, close) {
    el.querySelector('#lf').onsubmit = e => {
      e.preventDefault();
      const d = formData(e.target);
      for (const k of ['outstanding', 'interest_rate', 'emi', 'principal']) d[k] = d[k] === '' ? '' : Number(d[k]);
      if (!d.emi && d.principal && d.due_date && d.start_date) { const T = C.loanTerms(d); if (T) d.emi = Math.round(T.emi); }
      if (existing) S.update('Liabilities', existing.id, d); else S.add('Liabilities', { ...d, status: 'active', auto_track: true });
      toast(existing ? 'Changes saved' : 'Liability added'); close();
    };
  } });
}

function recordPayment(l) {
  const r = (Number(l.interest_rate) || 0) / 1200, out = Number(l.outstanding) || 0, tr = autoTrack(l);
  sheet('Record payment', `<p class="page-sub center" style="margin-top:-.25rem">${esc(l.name)}</p><form id="rp" class="form">
    <label>Amount<input name="amount" type="number" step="any" value="${l.emi || ''}" required></label>
    <label>Date<input name="date" type="date" value="${C.today()}"></label>
    <label>Paid from<select name="acc">${options(C.activeAccounts().map(a => [a.id, a.name]), l.account_id, { blank: 'No account (just reduce the balance)' })}</select></label>
    <p class="hint" id="rp-split"></p><div class="row gap"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">Record payment</button></div></form>`, { onMount(el, close) {
    const f = el.querySelector('#rp');
    const split = () => { const a = Number(f.amount.value) || 0, int = Math.min(a, out * r);
      el.querySelector('#rp-split').textContent = tr ? `Interest ${inr(int, { full: true })} · Principal ${inr(a - int, { full: true })} → outstanding becomes ${inr(Math.max(0, out - (a - int)), { full: true })}` : 'Auto-tracking is off, so the outstanding amount stays as it is.'; };
    split(); f.amount.oninput = split;
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f), a = Number(d.amount), int = Math.min(a, out * r);
      S.add('Transactions', { date: d.date, type: 'Expense', category: 'EMI & Loans', description: `EMI: ${l.name}`, amount: a, account_id: d.acc, tags: `loan:${l.id}`, source: 'One-off', exclude_reports: !d.acc });
      if (tr) { const left = Math.max(0, out - (a - int)); S.update('Liabilities', l.id, { outstanding: Math.round(left * 100) / 100, account_id: d.acc || l.account_id, status: left > 0 ? 'active' : 'closed' }); }
      toast('Payment recorded'); close();
    };
  } });
}

async function paidOff(l) { if (await confirmBox('It stops counting in your net worth and moves to Closed loans.', 'Mark as paid off')) { S.update('Liabilities', l.id, { status: 'closed', outstanding: 0 }); toast('Marked as paid off'); return true; } }
async function delLoan(l) { if (await confirmBox(`Delete ${l.name}? Recorded payments stay in Transactions.`)) { S.remove('Liabilities', l.id); toast('Deleted'); return true; } }

// ── List ────────────────────────────────────────────────────────────
export function renderLiabilities(el, act = null) {
  const list = S.all('Liabilities');
  const active = list.filter(l => l.status !== 'closed'), closed = list.filter(l => l.status === 'closed');
  const cards = C.activeAccounts().filter(a => a.type === 'Credit card').map(a => ({ a, bal: C.accountBalance(a) })).filter(x => x.bal < 0);
  const total = active.reduce((s, l) => s + (Number(l.outstanding) || 0), 0) + cards.reduce((s, x) => s - x.bal, 0);
  const by = { out: (a, b) => b.outstanding - a.outstanding, rate: (a, b) => b.interest_rate - a.interest_rate, emi: (a, b) => b.emi - a.emi, name: (a, b) => a.name.localeCompare(b.name) }[ui.sort];
  const rows = [...active].sort(by);
  const SORTN = { out: 'Outstanding', rate: 'Interest rate', emi: 'EMI', name: 'Name' };
  const prog = l => { const p = Number(l.principal) || 0; return p ? Math.max(0, Math.min(1, 1 - (Number(l.outstanding) || 0) / p)) : 0; };
  const actHtml = `<button class="hbtn" data-export aria-label="Export CSV">${icon('download', 'icon-svg i16')}</button><button class="hbtn primary" data-add aria-label="Add liability">${icon('plus', 'icon-svg i16')}</button>`;
  if (act) { act.innerHTML = actHtml; act.onclick = e => el.onclick(e); }
  el.innerHTML = `
  ${act ? '' : `<div class="row" style="justify-content:flex-end;gap:.375rem;margin-bottom:.625rem">${actHtml}</div>`}
  <div class="liab-total"><span class="label">Total liabilities</span><b class="neg">${inr(total, { full: true })}</b></div>
  ${rows.length + cards.length ? `<div class="row" style="justify-content:flex-end;margin:.625rem 0"><button class="btn ghost small" data-sort>${icon('sliders', 'icon-svg i14')} ${SORTN[ui.sort]} ↓</button></div>
  <section class="liab-table"><div class="liab-head"><span>Name</span><span>Outstanding ↓</span></div>
    ${rows.map(l => { const op = ui.open.has(l.id);
      return `<div class="liab-row ${op ? 'open' : ''}"><button class="liab-main" data-tog="${l.id}">${icon('chevr', 'icon-svg i14 ' + (op ? 'rot' : ''))}${loanIcon(l)}
          <span class="grow" style="min-width:0;text-align:left"><b class="truncate" style="display:block;font-weight:500">${esc(l.name)}</b>${autoTrack(l) ? '<span class="chip-mini">Tracked</span>' : ''}</span>
          <span class="mini-bar"><i style="width:${prog(l) * 100}%"></i></span><b class="neg">${inr(l.outstanding, { full: true })}</b></button>
        ${op ? `<div class="liab-more"><div class="det-grid">${[['Type', l.type], ['Outstanding', inr(l.outstanding, { full: true })], ['Principal', l.principal ? inr(l.principal, { full: true }) : '-'], ['Interest rate', (Number(l.interest_rate) || 0) + '%'],
            ['Monthly EMI', l.emi ? inr(l.emi, { full: true }) : '-'], ['Start date', fmtD(l.start_date)]].map(([k, v]) => `<div><span class="micro">${k}</span><p>${esc(v)}</p></div>`).join('')}</div>
          <div class="row gap wrap" style="margin-top:.75rem"><a class="btn small" href="#/wealth/loan/${l.id}">View details ${icon('chevr', 'icon-svg i12')}</a><button class="btn ghost small" data-edit="${l.id}">${icon('pencil', 'icon-svg i12')} Edit</button>
            <button class="btn ghost small" data-paid="${l.id}">${icon('check', 'icon-svg i12')} Paid off</button><button class="btn ghost small danger-ic" data-del="${l.id}">${lucide('trash-2', 'icon-svg i12')} Delete</button></div></div>` : ''}</div>`; }).join('')}
    ${cards.map(x => `<div class="liab-row"><a class="liab-main" href="#/accounts/${x.a.id}"><span style="width:14px"></span><span class="acc-tile" style="width:1.75rem;height:1.75rem;background:color-mix(in srgb, var(--neg) 10%, var(--card));color:var(--neg)">${lucide('credit-card', 'icon-svg i14')}</span>
      <span class="grow" style="text-align:left"><b class="truncate" style="display:block;font-weight:500">${esc(x.a.name)}</b><span class="xs muted">Credit card${x.a.credit_limit ? ` · ${inr(Number(x.a.credit_limit) + x.bal)} available` : ''}</span></span><b class="neg">${inr(-x.bal, { full: true })}</b></a></div>`).join('')}
    <div class="liab-foot">${rows.length + cards.length}/${rows.length + cards.length} liabilities</div></section>`
  : `<section class="card center" style="margin-top:1rem"><p class="big-icon">🏛️</p><b>No loans, nice!</b><p class="muted">Add home, car or personal loans to see what you owe, the interest in each EMI and when you'll be debt-free.</p><button class="btn" data-add>Add liability</button></section>`}
  ${closed.length ? `<p class="label" style="margin:1.25rem 0 .5rem">Closed loans</p><section class="liab-table">${closed.map(l => `<div class="liab-row"><a class="liab-main" href="#/wealth/loan/${l.id}"><span style="width:14px"></span>${loanIcon(l)}<span class="grow muted" style="text-align:left">${esc(l.name)}</span><span class="small pos">Paid off</span></a></div>`).join('')}</section>` : ''}`;
  el.onclick = async e => {
    const t = e.target.closest('[data-tog],[data-edit],[data-paid],[data-del],[data-add],[data-sort],[data-export]'); if (!t) return;
    const d = t.dataset, get = id => S.get('Liabilities', id);
    if (d.tog) { ui.open.has(d.tog) ? ui.open.delete(d.tog) : ui.open.add(d.tog); return renderLiabilities(el); }
    if (d.edit) return openLoanForm(get(d.edit));
    if (d.paid) return paidOff(get(d.paid));
    if (d.del) return delLoan(get(d.del));
    if ('add' in d) return import('./assets.js').then(m => m.openAddPicker('liability'));
    if ('sort' in d) return menu(t, Object.entries(SORTN).map(([k, l]) => ({ label: l, icon: ui.sort === k ? icon('check') : '<span style="width:1rem"></span>', onClick: () => { ui.sort = k; renderLiabilities(el); } })));
    if ('export' in d) { const rowsCsv = list.map(l => ({ date: l.start_date, description: l.name, type: l.type, amount: l.outstanding, category: `${l.interest_rate}% · EMI ${l.emi}`, account_id: '', tags: l.status })); exportCsv(`finora-liabilities-${C.today()}`, rowsCsv); }
  };
}

// ── Loan page ───────────────────────────────────────────────────────
export function renderLoanPage(root, id) {
  const l = S.get('Liabilities', id);
  if (!l) { root.innerHTML = '<a class="back-link" href="#/wealth?tab=liabilities">← Liabilities</a><section class="card center" style="margin-top:1rem"><p class="muted">This liability no longer exists.</p></section>'; return; }
  const out = Number(l.outstanding) || 0, P = Number(l.principal) || 0, T = C.loanTerms(l);
  const remainingM = T ? Math.max(0, T.n - T.past) : (l.due_date ? Math.max(0, (new Date(l.due_date).getFullYear() - new Date().getFullYear()) * 12 + new Date(l.due_date).getMonth() - new Date().getMonth()) : 0);
  const proj = C.amortize(out, l.interest_rate, l.emi);   // projection from today's balance and EMI (works without full terms)
  const paidPct = P ? Math.max(0, Math.min(1, 1 - out / P)) : 0;
  const payments = S.all('Transactions').filter(t => (t.tags || '').includes(`loan:${l.id}`)).sort((a, b) => b.date.localeCompare(a.date));
  const tr = autoTrack(l), closedL = l.status === 'closed';
  const mon = d => new Date(d).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

  let termsHtml = '';
  if (T) {
    const ratio = T.interest / T.P;
    const pts = [{ label: mon(T.start), value: T.P }, ...T.rows.map(r => ({ label: mon(r.date), value: r.balance }))];
    const step = Math.max(1, Math.ceil(pts.length / 60)), thin = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
    const todayIdx = Math.round(T.past / step);
    const years = {}; for (const r of T.rows) { const y = r.date.slice(0, 4); (years[y] ||= { i: 0, p: 0, rows: [] }); years[y].i += r.interest; years[y].p += r.principal; years[y].rows.push(r); }
    const ys = Object.keys(years), every = Math.max(1, Math.ceil(ys.length / 8));
    const pp = ui.pp, amt = Number(pp.amt) || 0, R = amt ? C.loanPrepay(T, amt, pp.every, pp.mode) : null;
    const cy = C.today().slice(0, 4);
    termsHtml = `
    <section class="card"><div class="row between start"><div><b>Cost of this loan</b><p class="xs muted" style="margin:0">across full tenure</p></div></div>
      <div class="kv small" style="margin-top:.75rem"><span class="micro">Principal</span><b>${inr(T.P, { full: true })}</b></div>
      <div class="kv small"><span class="micro">Total interest</span><b class="amber">${inr(T.interest, { full: true })}</b></div>
      <div class="kv small"><span class="micro">Total payable</span><b>${inr(T.payable, { full: true })}</b></div>
      <div style="border-top:1px solid var(--line);margin-top:.75rem;padding-top:.75rem"><div class="row between xs"><span>Interest-to-principal ratio</span><span>₹1 borrowed → <b>₹${ratio.toFixed(2)}</b> in interest</span></div>
        <div class="split" style="margin:.5rem 0 .25rem;height:8px"><span style="flex:${T.P};background:var(--brand)" data-tip="Principal ${inr(T.P)}"></span><span style="flex:${T.interest};background:#d97706" data-tip="Interest ${inr(T.interest)}"></span></div>
        <div class="row between xs muted"><span>${pct(T.P / T.payable)} principal</span><span>${pct(T.interest / T.payable)} interest</span></div></div></section>
    <section class="card"><div class="row between"><b>Balance over time</b><span class="xs muted">Today: ${inr(out, { full: true })}</span></div>
      ${lineChart(thin, { h: 180, color: 'var(--neg)', dots: false, marker: Math.min(todayIdx, thin.length - 1), zero: true })}
      <p class="xs muted" style="margin:.25rem 0 0">Computed from loan terms. Prepayments or missed payments aren't reflected. Edit the outstanding amount to correct.</p></section>
    <section class="card"><div class="row between"><b>EMI breakdown</b><span class="xs muted">per year</span></div><p class="xs muted" style="margin:.125rem 0 .5rem">Early payments are mostly interest. Notice how the green principal portion grows over time.</p>
      ${stackChart(ys.map(y => ({ label: y, parts: [{ name: 'Principal', value: years[y].p, color: 'var(--brand)' }, { name: 'Interest', value: years[y].i, color: '#d97706' }] })), { every })}
      <div class="row xs" style="justify-content:center;gap:1rem;margin-top:.25rem"><span><i class="sq" style="background:#d97706"></i> Interest</span><span><i class="sq" style="background:var(--brand)"></i> Principal</span></div></section>
    <section class="card" id="pp"><b>Prepayment calculator</b><p class="xs muted" style="margin:.125rem 0 .75rem">See how paying extra, once or on a schedule, affects your loan.</p>
      <p class="micro">How often</p><div class="chip-wrap" style="margin:.375rem 0 .75rem">${[[0, 'One-time'], [1, 'Monthly'], [3, 'Quarterly'], [6, 'Half-yearly'], [12, 'Yearly']].map(([k, n]) => `<button class="chip ${pp.every === k ? 'on' : ''}" data-ppe="${k}">${n}</button>`).join('')}</div>
      <p class="micro">Prepay amount</p><label class="amt-in" style="margin:.375rem 0 .75rem"><span>₹</span><input id="pp-amt" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${pp.amt ? Number(pp.amt).toLocaleString('en-IN') : ''}" aria-label="Prepay amount"></label>
      <p class="micro">Apply as</p><div class="grid2" style="margin-top:.375rem">${[['tenure', 'Reduce tenure', 'Keep EMI · finish earlier'], ['emi', 'Reduce EMI', 'Keep tenure · lower payment']].map(([k, n, d]) => `<button class="pp-opt ${pp.mode === k ? 'on' : ''}" data-ppm="${k}"><b>${n}</b><span class="xs">${d}</span></button>`).join('')}</div>
      <div id="pp-out" style="border-top:1px solid var(--line);margin-top:.875rem;padding-top:.75rem">${ppOut(T, R, pp.mode)}</div></section>
    <section class="card p0"><div class="row between" style="padding:.875rem 1rem"><button class="sched-head" data-sched>${icon('chevr', 'icon-svg i14 ' + (ui.schedOpen ? 'rot' : ''))}<span style="text-align:left"><b>Amortization schedule</b><span class="xs muted" style="display:block">${T.n} payments · ${T.past} past per schedule</span></span></button>
        <button class="btn ghost sq-btn" data-schedcsv aria-label="Download schedule">${icon('download')}</button></div>
      ${ui.schedOpen ? ys.map(y => { const Y = years[y], past = Y.rows.filter(r => r.date <= C.today()).length, op = ui.years.has(y) || (!ui.years.size && y === cy);
        return `<div class="sched-year"><button class="sched-yh ${y === cy ? 'now' : ''}" data-year="${y}">${icon('chevr', 'icon-svg i12 ' + (op ? 'rot' : ''))}<b>${y}</b><span class="xs muted">(${past ? `${past}/${Y.rows.length} past` : `${Y.rows.length} payments`})</span>${y === cy ? '<span class="chip-mini green">Now</span>' : ''}</button>
          ${op ? `<table class="tbl sched"><thead><tr><th></th><th>#</th><th>Date</th><th>EMI</th><th>Balance</th></tr></thead><tbody>${Y.rows.map(r => { const isNow = r.k === T.past;
            return `<tr class="${isNow ? 'now' : ''}" data-tip="Interest ${inr(r.interest, { full: true })} · Principal ${inr(r.principal, { full: true })}"><td>${isNow ? '<i class="now-dot"></i>' : r.date <= C.today() ? icon('check', 'icon-svg i12 muted') : ''}</td><td class="muted">${r.k}</td>
              <td>${new Date(r.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td><td>${inr(r.emi, { full: true })}</td><td>${inr(r.balance, { full: true })}</td></tr>`; }).join('')}</tbody></table>` : ''}</div>`; }).join('') : ''}</section>`;
  } else {
    const pts = proj.rows.filter((_, i) => i % Math.max(1, Math.ceil(proj.rows.length / 40)) === 0).map(r => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + r.m); return { label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), value: r.balance }; });
    termsHtml = `
    ${pts.length > 1 ? `<section class="card"><div class="row between"><b>Projected balance</b><span class="xs muted">from today at ${inr(l.emi)}/mo</span></div>${lineChart([{ label: 'Now', value: out }, ...pts], { h: 160, color: 'var(--neg)', dots: false, zero: true })}
      <div class="det-grid" style="margin-top:.5rem"><div><span class="micro">Debt-free in</span><p>${isFinite(proj.months) ? ym(proj.months) : 'Never at this EMI'}</p></div><div><span class="micro">Interest still to pay</span><p class="amber">${isFinite(proj.months) ? inr(proj.interest, { full: true }) : '-'}</p></div></div></section>` : ''}
    <section class="unlock"><b>Add loan terms to unlock more</b><p class="xs muted">Set principal, interest rate, tenure (due date) and start date to see the balance chart, EMI breakdown, prepayment calculator and amortization schedule.</p>
      <button class="btn ghost small" data-a="edit">Add loan terms</button></section>`;
  }

  root.innerHTML = `<a class="back-link" href="#/wealth?tab=liabilities">← Liabilities</a>
  <h1 style="margin:.25rem 0 0">${esc(l.name)}</h1><p class="page-sub">${esc(l.type)}${closedL ? ' · Closed' : ''}</p>
  <section class="card" style="margin-top:.75rem"><div class="row between start"><div><b>${esc(l.name)}</b><p class="xs muted" style="margin:0">${esc([l.type, l.lender, l.account_no].filter(Boolean).join(' · '))}</p></div>
      <div class="row" style="gap:.125rem"><button class="icon-btn" data-a="edit" aria-label="Edit">${icon('pencil')}</button><button class="icon-btn danger-ic" data-a="del" aria-label="Delete">${lucide('trash-2')}</button></div></div>
    <div class="det-grid" style="margin-top:.875rem"><div><span class="micro">Outstanding</span><p class="neg" style="font-size:1.125rem">${inr(out, { full: true })}</p></div><div><span class="micro">Monthly EMI</span><p style="font-size:1.125rem">${l.emi ? inr(l.emi, { full: true }) : '-'}</p></div>
      <div><span class="micro">Interest rate</span><p>+${(Number(l.interest_rate) || 0).toFixed(2)}%</p></div><div><span class="micro">Remaining</span><p>${remainingM ? ym(remainingM) : '-'}</p></div></div>
    <div style="border-top:1px solid var(--line);margin-top:.875rem;padding-top:.875rem">${closedL ? '<button class="btn ghost small" data-a="open">Reopen</button>' : `<button class="btn ghost small" data-a="close">${icon('check', 'icon-svg i14')} Mark as paid off</button>`}</div></section>
  <section class="card"><div class="row between"><span class="label">Payoff progress</span><b>${P ? pct(paidPct, 1) : '-'}</b></div>
    <div class="bar" style="height:8px;margin:.625rem 0 .375rem"><span style="width:${paidPct * 100}%;background:var(--brand)" data-tip="${inr(P - out)} paid of ${inr(P)}"></span></div>
    <div class="row between xs muted"><span>${P ? inr(Math.max(0, P - out), { full: true }) + ' paid' : 'Add the principal to see progress'}</span><span>${inr(out, { full: true })} remaining</span></div>
    <div class="det-grid" style="margin-top:.875rem"><div><span class="micro">Start</span><p>${fmtD(l.start_date)}</p></div><div><span class="micro">Maturity</span><p>${fmtD(l.due_date)}</p></div>
      ${T?.next && !closedL ? `<div><span class="micro">Next EMI</span><p>${fmtD(T.next)}</p></div>` : ''}</div></section>
  <section class="card"><div class="row between"><b>Payments</b>${tr ? '<span class="chip-mini">Auto-tracked</span>' : '<span class="chip-mini off">Manual</span>'}</div>
    ${closedL ? '' : `<div class="row gap wrap" style="margin:.75rem 0"><button class="btn small" data-a="pay">Record payment</button><button class="btn ghost small" data-a="rec">${lucide('calendar', 'icon-svg i14')} Schedule recurring</button>
      <button class="link small" data-a="track">${tr ? 'Disable' : 'Enable auto-tracking'}</button></div>`}
    ${payments.length ? `<ul class="list">${payments.map(t => `<li data-tx="${t.id}"><div class="grow"><span>${fmtD(t.date)}</span><span class="xs muted" style="display:block">${esc(S.get('Accounts', t.account_id)?.name || 'No account')}</span></div><b>${inr(t.amount, { full: true })}</b></li>`).join('')}</ul>
      <div class="row between xs muted" style="margin-top:.5rem"><span>${payments.length} payment${payments.length === 1 ? '' : 's'}</span><span>Total ${inr(payments.reduce((s, t) => s + Number(t.amount), 0), { full: true })}</span></div>`
      : '<p class="xs muted" style="margin:0">No payments recorded yet. Use “Record payment” to log your first EMI.</p>'}</section>
  ${termsHtml}
  ${l.collateral || l.notes ? `<section class="card"><div class="det-grid">${l.collateral ? `<div><span class="micro">Collateral</span><p>${esc(l.collateral)}</p></div>` : ''}${l.notes ? `<div><span class="micro">Notes</span><p>${esc(l.notes)}</p></div>` : ''}</div></section>` : ''}`;

  root.onclick = async e => {
    const tx = e.target.closest('[data-tx]')?.dataset.tx; if (tx) return (await import('./txform.js')).openTxForm(S.get('Transactions', tx));
    const pe = e.target.closest('[data-ppe]')?.dataset.ppe; if (pe != null) { ui.pp.every = Number(pe); return renderLoanPage(root, id); }
    const pm = e.target.closest('[data-ppm]')?.dataset.ppm; if (pm) { ui.pp.mode = pm; return renderLoanPage(root, id); }
    if (e.target.closest('[data-sched]')) { ui.schedOpen = !ui.schedOpen; return renderLoanPage(root, id); }
    const yr = e.target.closest('[data-year]')?.dataset.year;
    if (yr) { if (!ui.years.size) ui.years.add(C.today().slice(0, 4)); ui.years.has(yr) ? ui.years.delete(yr) : ui.years.add(yr); if (!ui.years.size) ui.years.add('none'); return renderLoanPage(root, id); }
    if (e.target.closest('[data-schedcsv]') && T) {
      const csv = ['#,Date,EMI,Interest,Principal,Balance', ...T.rows.map(r => [r.k, r.date, r.emi.toFixed(2), r.interest.toFixed(2), r.principal.toFixed(2), r.balance.toFixed(2)].join(','))].join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `${l.name.replace(/[^\w -]/g, '')} schedule.csv`; a.click(); return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'edit') return openLoanForm(l);
    if (a === 'del') { if (await delLoan(l)) goBack('#/wealth?tab=liabilities'); return; }
    if (a === 'close') return paidOff(l);
    if (a === 'open') { S.update('Liabilities', l.id, { status: 'active' }); return; }
    if (a === 'pay') return recordPayment(l);
    if (a === 'track') { S.update('Liabilities', l.id, { auto_track: !tr }); toast(tr ? 'Auto-tracking off: edit the outstanding amount yourself' : 'Auto-tracking on'); return; }
    if (a === 'rec') { const m = await import('./money.js'); return m.openRecurringForm(null, { type: 'Expense', category: 'EMI & Loans', amount: l.emi || '', description: `EMI: ${l.name}`, account_id: l.account_id || '' }); }
  };
  const inp = root.querySelector('#pp-amt');
  if (inp) inp.oninput = () => {                 // update only the results — re-drawing the page closed the phone keyboard
    const raw = inp.value.replace(/[^\d.]/g, ''), fromEnd = inp.value.length - inp.selectionStart;
    ui.pp.amt = raw; if (raw && !raw.endsWith('.')) { inp.value = Number(raw).toLocaleString('en-IN', { maximumFractionDigits: 2 }); const p = Math.max(0, inp.value.length - fromEnd); inp.setSelectionRange(p, p); }
    const L = S.get('Liabilities', id), T2 = L && C.loanTerms(L), amt = Number(raw) || 0;
    if (T2) root.querySelector('#pp-out').innerHTML = ppOut(T2, amt ? C.loanPrepay(T2, amt, ui.pp.every, ui.pp.mode) : null, ui.pp.mode);
  };
}
