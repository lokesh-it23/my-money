// Loans you took: list, add/edit, loan detail with payoff, schedule, prepayment and EMI recording.
import * as S from '../store.js';
import * as C from '../calc.js';
import { LIABILITY_TYPES } from '../schema.js';
import { inr, pct, esc, sheet, options, formData, toast, confirmBox, niceDate, bar, lineChart } from '../ui.js';

const monthName = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); };

export function openLoanForm(existing = null, preset = {}) {
  const l = existing || { type: preset.type || 'Home Loan', name: '', lender: '', outstanding: '', interest_rate: '', emi: '', start_date: C.today(), principal: '', first_emi_date: '', due_date: '', account_id: '', notes: '' };
  sheet(existing ? 'Edit liability' : 'Add liability', `<form id="lf" class="form">
    <label>Loan type<select name="type">${options(LIABILITY_TYPES, l.type)}</select></label>
    <label>Name<input name="name" value="${esc(l.name)}" required placeholder="e.g. Home Loan - SBI"></label>
    <div class="grid2"><label>Outstanding amount<input name="outstanding" type="number" step="any" value="${esc(l.outstanding)}" required></label>
      <label>Interest rate (%)<input name="interest_rate" type="number" step="any" value="${esc(l.interest_rate)}" placeholder="0 for interest-free"></label></div>
    <div class="grid2"><label>Monthly EMI<input name="emi" type="number" step="any" value="${esc(l.emi)}"></label>
      <label>Start date<input name="start_date" type="date" value="${esc(l.start_date)}"></label></div>
    <details ${existing ? 'open' : ''}><summary class="small muted">More details</summary>
      <div class="grid2"><label>Principal amount<input name="principal" type="number" step="any" value="${esc(l.principal)}"></label>
        <label>Lender / bank<input name="lender" value="${esc(l.lender)}"></label></div>
      <div class="grid2"><label>First EMI date<input name="first_emi_date" type="date" value="${esc(l.first_emi_date)}"></label>
        <label>Due date<input name="due_date" type="date" value="${esc(l.due_date)}"></label></div>
      <label>EMI paid from<select name="account_id">${options(C.activeAccounts().map(a => [a.id, a.name]), l.account_id, { blank: 'Choose later' })}</select></label>
      <label>Notes<input name="notes" value="${esc(l.notes)}"></label></details>
    <div class="row gap">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : ''}<button class="btn grow">Save</button></div></form>`,
  { onMount(el, close) {
    el.querySelector('#lf').onsubmit = e => {
      e.preventDefault();
      const d = formData(e.target);
      for (const k of ['outstanding', 'interest_rate', 'emi', 'principal']) d[k] = d[k] === '' ? '' : Number(d[k]);
      if (existing) S.update('Liabilities', existing.id, d); else S.add('Liabilities', { ...d, currency: 'INR', status: 'active' });
      toast('Saved'); close();
    };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('Delete this liability?')) { S.remove('Liabilities', existing.id); close(); } });
  } });
}

function recordPayment(l) {
  const r = (Number(l.interest_rate) || 0) / 1200, out = Number(l.outstanding) || 0;
  sheet('Record EMI payment', `<form id="rp" class="form">
    <label>Amount<input name="amount" type="number" step="any" value="${l.emi || ''}" required></label>
    <label>Date<input name="date" type="date" value="${C.today()}"></label>
    <label>Paid from<select name="acc">${options(C.activeAccounts().map(a => [a.id, a.name]), l.account_id, { blank: 'No account' })}</select></label>
    <p class="hint" id="rp-split"></p><button class="btn full">Record payment</button></form>`, { onMount(el, close) {
    const f = el.querySelector('#rp');
    const split = () => { const a = Number(f.amount.value) || 0, int = Math.min(a, out * r); el.querySelector('#rp-split').textContent = `Interest ${inr(int, { full: true })} · Principal ${inr(a - int, { full: true })} → outstanding becomes ${inr(Math.max(0, out - (a - int)), { full: true })}`; };
    split(); f.amount.oninput = split;
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f), a = Number(d.amount), int = Math.min(a, out * r);
      S.add('Transactions', { date: d.date, type: 'Expense', category: 'EMI & Loans', description: `EMI: ${l.name}`, amount: a, account_id: d.acc, tags: `loan:${l.id}`, source: 'Recurring' });
      const left = Math.max(0, out - (a - int));
      S.update('Liabilities', l.id, { outstanding: Math.round(left * 100) / 100, account_id: d.acc || l.account_id, status: left > 0 ? 'active' : 'closed' });
      toast('EMI recorded'); close();
    };
  } });
}

export function openLoanDetail(id) {
  const l = S.get('Liabilities', id); if (!l) return;
  const out = Number(l.outstanding) || 0, sched = C.amortize(out, l.interest_rate, l.emi);
  const principal = Number(l.principal) || 0, paidPct = principal ? Math.max(0, 1 - out / principal) : 0;
  const never = sched.months === Infinity;
  const payments = S.all('Transactions').filter(t => (t.tags || '').includes(`loan:${l.id}`)).sort((a, b) => b.date.localeCompare(a.date));
  const balancePts = sched.rows.filter((_, i) => i % Math.max(1, Math.ceil(sched.rows.length / 24)) === 0).map(r => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + r.m); return { label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), value: r.balance }; });
  sheet(l.name, `<p class="muted small">${esc(l.type)}${l.lender ? ' · ' + esc(l.lender) : ''}${l.status === 'closed' ? ' · <b>Closed</b>' : ''}</p>
    <div class="stat-grid">
      <div class="stat"><span class="eyebrow">Outstanding</span><b class="neg">${inr(out)}</b></div>
      <div class="stat"><span class="eyebrow">EMI · rate</span><b>${inr(l.emi)} · ${Number(l.interest_rate) || 0}%</b></div>
      <div class="stat"><span class="eyebrow">Debt-free</span><b>${never ? '—' : sched.months ? monthName(sched.months) : 'Paid off'}</b><span class="small muted">${never ? 'EMI below interest' : sched.months ? sched.months + ' months left' : ''}</span></div>
      <div class="stat"><span class="eyebrow">Interest still to pay</span><b>${never ? '—' : inr(sched.interest)}</b><span class="small muted">Total cost ${never ? '—' : inr(out + sched.interest)}</span></div>
    </div>
    ${principal ? `<p class="small" style="margin-top:12px">Payoff progress · ${pct(paidPct)} of ${inr(principal)} repaid</p>${bar(paidPct)}` : ''}
    ${never ? '<p class="neg small">⚠ The EMI is lower than the monthly interest, so this loan never ends at this EMI.</p>' : ''}
    ${balancePts.length > 1 ? `<p class="eyebrow pad">Balance over time</p>${lineChart(balancePts, { h: 140, color: 'var(--neg)' })}` : ''}
    <div class="row gap wrap">${l.status !== 'closed' ? '<button class="btn small" data-a="pay">Record payment</button><button class="btn small ghost" data-a="pre">Prepayment calculator</button>' : ''}
      <button class="btn small ghost" data-a="edit">Edit</button>${l.status !== 'closed' ? '<button class="btn small ghost" data-a="close">Mark as paid off</button>' : '<button class="btn small ghost" data-a="open">Reopen</button>'}</div>
    ${sched.rows.length ? `<div class="row between pad"><p class="eyebrow" style="margin:0">Amortization schedule</p><button class="btn ghost small" data-a="sched">Show schedule</button></div><div class="scroll-x" id="sched" hidden><table class="tbl"><thead><tr><th>Month</th><th>Interest</th><th>Principal</th><th>Balance</th></tr></thead>
      <tbody>${sched.rows.map(r => `<tr><td>${monthName(r.m)}</td><td>${inr(r.interest, { full: true })}</td><td>${inr(r.principal, { full: true })}</td><td>${inr(r.balance, { full: true })}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${payments.length ? `<p class="eyebrow pad">Payments recorded</p><ul class="list">${payments.map(t => `<li><div class="grow">${niceDate(t.date)}</div><b>${inr(t.amount)}</b></li>`).join('')}</ul>` : ''}`,
  { onMount(el, close) {
    el.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'sched') { const t = el.querySelector('#sched'); t.hidden = !t.hidden; e.target.closest('[data-a]').textContent = t.hidden ? 'Show schedule' : 'Hide schedule'; return; }
      if (a === 'close') { if (await confirmBox('It stops counting in your net worth and moves to Closed loans.', 'Mark as paid off')) { S.update('Liabilities', l.id, { status: 'closed', outstanding: 0 }); close(); } return; }
      if (a === 'open') { S.update('Liabilities', l.id, { status: 'active' }); close(); return; }
      close(); setTimeout(() => a === 'pay' ? recordPayment(l) : a === 'edit' ? openLoanForm(l) : prepay(l), 260);
    });
  } });
}

function prepay(l) {
  const out = Number(l.outstanding) || 0;
  sheet('Prepayment calculator', `<form class="form" id="pp"><label>Extra payment<input name="x" type="number" step="any" value="${Math.round(out * 0.1)}"></label></form><div id="pp-out"></div>`, { onMount(el) {
    const f = el.querySelector('#pp');
    const draw = () => {
      const x = Number(f.x.value) || 0, p = C.prepayment(out, Number(l.interest_rate) || 0, Number(l.emi) || 0, x);
      el.querySelector('#pp-out').innerHTML = !isFinite(p.base.months) ? '<p class="neg">EMI is below the monthly interest; add an EMI first.</p>' : `
        <div class="stat-grid"><div class="stat"><span class="eyebrow">Reduce tenure</span><b class="pos">Save ${inr(p.reduceTenure.saved)}</b><span class="small muted">${p.base.months - p.reduceTenure.months} months sooner · same EMI</span></div>
        <div class="stat"><span class="eyebrow">Reduce EMI</span><b class="pos">Save ${inr(p.reduceEmi.saved)}</b><span class="small muted">EMI ${inr(p.reduceEmi.emi, { full: true })} · same end date</span></div></div>
        <p class="hint">${p.reduceTenure.saved >= p.reduceEmi.saved ? 'Reducing tenure saves more interest.' : 'Reducing EMI saves more interest.'}</p>`;
    };
    draw(); f.x.oninput = draw;
  } });
}

export function renderLiabilities(el) {
  const list = S.all('Liabilities');
  const active = list.filter(l => l.status !== 'closed'), closed = list.filter(l => l.status === 'closed');
  const cards = C.activeAccounts().filter(a => a.type === 'Credit card').map(a => ({ a, bal: C.accountBalance(a) })).filter(x => x.bal < 0);
  const total = active.reduce((s, l) => s + (Number(l.outstanding) || 0), 0) + cards.reduce((s, x) => s - x.bal, 0);
  const emi = active.reduce((s, l) => s + (Number(l.emi) || 0), 0);
  el.innerHTML = `
  <div class="row between"><p class="muted">${active.length + cards.length} liabilities</p><button class="btn small" data-add>+ Add liability</button></div>
  <section class="card stat-grid"><div><p class="eyebrow">You owe</p><p class="mid neg">${inr(total)}</p></div><div><p class="eyebrow">Monthly EMIs</p><p class="mid">${inr(emi)}</p></div></section>
  ${active.length ? `<section class="card flush"><ul class="list">${active.map(l => {
    const s = C.amortize(l.outstanding, l.interest_rate, l.emi), p = Number(l.principal) || 0;
    return `<li data-loan="${l.id}"><div class="grow"><b>${esc(l.name)}</b><span class="muted small">${esc(l.type)} · ${Number(l.interest_rate) || 0}% · EMI ${inr(l.emi)}${s.months && isFinite(s.months) ? ' · ' + s.months + ' months left' : ''}</span>
      ${p ? bar(1 - (Number(l.outstanding) || 0) / p) : ''}</div><b class="neg">${inr(l.outstanding)}</b></li>`; }).join('')}</ul></section>` : ''}
  ${cards.length ? `<p class="eyebrow pad">Credit cards (from Accounts)</p><section class="card flush"><ul class="list">${cards.map(x => `<li onclick="location.hash='#/accounts'"><div class="grow"><b>${esc(x.a.name)}</b>${x.a.credit_limit ? `<span class="muted small">${inr(x.a.credit_limit + x.bal)} of ${inr(x.a.credit_limit)} available</span>` : ''}</div><b class="neg">${inr(-x.bal)}</b></li>`).join('')}</ul></section>` : ''}
  ${!active.length && !cards.length ? `<section class="card center"><p class="big-icon">🏛️</p><b>No loans — nice!</b><p class="muted">Add home, car or personal loans to see what you owe, the interest in each EMI and when you'll be debt-free.</p><button class="btn" data-add>Add liability</button></section>` : ''}
  ${closed.length ? `<p class="eyebrow pad">Closed loans</p><section class="card flush"><ul class="list">${closed.map(l => `<li data-loan="${l.id}"><div class="grow muted">${esc(l.name)}</div><span class="small pos">Paid off</span></li>`).join('')}</ul></section>` : ''}`;
  el.onclick = e => {
    if (e.target.closest('[data-add]')) import('./assets.js').then(m => m.openAddPicker('liability'));
    const id = e.target.closest('[data-loan]')?.dataset.loan; if (id) openLoanDetail(id);
  };
}
