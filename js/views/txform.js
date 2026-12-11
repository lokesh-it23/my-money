// Add / edit an expense or income (grouped rows, category grid, calculator, repeat), a transfer, or several entries at once.
import * as S from '../store.js';
import { today, categoryOf, activeAccounts, accountBalance } from '../calc.js';
import { sheet, esc, options, toast, confirmBox, menu, inr } from '../ui.js';
import { icon } from '../icons.js';
import { catBadge, lucide, accGlyph } from '../caticons.js';
import { ACC_EMOJI } from '../cats.js';
import { FREQUENCIES } from '../schema.js';

const defaultAcc = () => (S.all('Accounts').find(a => a.is_default && !a.archived) || S.all('Accounts').find(a => !a.archived))?.id || '';
const accLabel = id => { const a = S.get('Accounts', id); return a ? `<span class="acc-pill">${accGlyph(a, ACC_EMOJI[a.type])} ${esc(a.name)}</span>` : '<span class="muted">None</span>'; };
const fmtDate = d => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** Category grid in its own sheet. Calls onPick(name). */
export function pickCategory(kind, current, onPick) {
  let q = '';
  const draw = el => {
    const list = S.categories(kind).filter(c => !c.hidden || c.name === current).filter(c => !q || c.name.toLowerCase().includes(q));
    el.querySelector('.cat-grid').innerHTML = list.map(c => `<button type="button" data-c="${esc(c.name)}" class="${c.name === current ? 'on' : ''}">${catBadge(c.name, kind === 'income' ? 'Income' : 'Expense', 'lg')}<span>${esc(c.name)}</span></button>`).join('')
      || '<p class="hint">No category matches. Tap + to add it.</p>';
  };
  sheet('Pick a category', `<div class="row gap" style="justify-content:flex-end;margin-bottom:.75rem"><input type="search" class="search cat-q" placeholder="Search…" hidden style="flex:1;width:auto">
      <button type="button" class="btn ghost sq-btn" data-s aria-label="Search">${icon('search')}</button><button type="button" class="btn ghost sq-btn" data-new aria-label="New category">${icon('plus')}</button>
      <button type="button" class="btn ghost sq-btn" data-manage aria-label="Manage categories">${icon('sliders')}</button></div>
      <form class="new-cat" hidden><p class="flabel" style="margin-top:0">New ${kind} category</p><div class="row gap"><input class="search" name="n" placeholder="e.g. Pets, Gifts, Fuel" maxlength="40" style="flex:1;width:auto" required>
        <button type="button" class="btn ghost small" data-nc-cancel>Cancel</button><button class="btn small">Add</button></div></form><div class="cat-grid"></div>`,
  { onMount(el, close) {
    draw(el);
    const qi = el.querySelector('.cat-q');
    el.querySelector('[data-s]').onclick = () => { qi.hidden = !qi.hidden; if (!qi.hidden) qi.focus(); else { q = ''; qi.value = ''; draw(el); } };
    qi.oninput = () => { q = qi.value.toLowerCase(); draw(el); };
    const nc = el.querySelector('.new-cat');
    el.querySelector('[data-new]').onclick = () => import('./catmanager.js').then(m => m.editCategory(null, kind, name => { if (name) { close(); onPick(name); } }));
    el.querySelector('[data-manage]').onclick = () => import('./catmanager.js').then(m => m.openCatManager(kind, () => { if (document.body.contains(el)) draw(el); }));
    el.querySelector('[data-nc-cancel]').onclick = () => { nc.hidden = true; };
    nc.onsubmit = e => {
      e.preventDefault();
      const name = nc.n.value.trim(); if (!name) return;
      const exists = S.categories(kind).find(c => c.name.toLowerCase() === name.toLowerCase());
      if (!exists) S.add('Categories', { id: S.newId('Categories'), kind, name, exempt: false, hidden: false, custom: true, sort_order: 100 + S.categories(kind).length });
      close(); toast(exists ? `Using ${exists.name}` : `Category “${name}” added`); onPick(exists?.name || name);
    };
    el.querySelector('.cat-grid').onclick = e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c) { close(); onPick(c); } };
  } });
}

/** Small calculator under the amount; returns the result to set(). */
function calculator(anchor, start, set) {
  document.querySelector('.calc-pop')?.remove();
  const pop = document.createElement('div'); pop.className = 'calc-pop';
  let expr = start ? String(start) : '';
  const keys = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '00', '.', '='];
  pop.innerHTML = `<div class="calc-screen"><span class="calc-expr"></span><b class="calc-res"></b></div><div class="calc-keys">${keys.map(k => `<button type="button" data-k="${k}" class="${k === '=' ? 'eq' : /[÷×−+%]/.test(k) ? 'op' : k === 'C' || k === '⌫' ? 'fn' : ''}">${k}</button>`).join('')}</div>`;
  document.body.appendChild(pop);
  const place = () => {
    const r = anchor.getBoundingClientRect(), h = pop.offsetHeight, w = Math.min(320, innerWidth - 24);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.right - w)) + 'px';
    const above = r.top - h - 8, below = r.bottom + 8;
    pop.style.top = (above >= 12 ? above : Math.min(below, innerHeight - h - 12)) + 'px';   // open above the amount when there's room
  };
  place(); addEventListener('resize', place);
  const evaluate = () => {
    const js = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
    if (!/^[\d+\-*/.() ]*$/.test(js) || !js) return null;
    try { const v = Function(`"use strict";return (${js})`)(); return Number.isFinite(v) ? Math.round(v * 100) / 100 : null; } catch { return null; }
  };
  const draw = () => { pop.querySelector('.calc-expr').textContent = expr || '0'; const v = evaluate(); pop.querySelector('.calc-res').textContent = v != null && /[÷×−+%]/.test(expr) ? '= ' + v : ''; };
  draw();
  const close = () => { pop.remove(); document.removeEventListener('pointerdown', out, true); removeEventListener('resize', place); document.removeEventListener('keydown', key); };
  const out = e => { if (!pop.contains(e.target) && !e.target.closest('[data-calc]')) close(); };
  const key = e => { const k = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: '⌫', Escape: 'esc' }[e.key] || e.key;
    if (k === 'esc') { e.stopPropagation(); return close(); }
    const b = pop.querySelector(`[data-k="${CSS.escape(k)}"]`); if (b) { e.preventDefault(); b.click(); } };
  document.addEventListener('keydown', key);
  setTimeout(() => document.addEventListener('pointerdown', out, true));
  pop.onclick = e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    if (k === 'C') expr = ''; else if (k === '⌫') expr = expr.slice(0, -1);
    else if (k === '=') { const v = evaluate(); if (v != null) { set(v); close(); return; } }
    else expr += k;
    draw();
  };
}

export function openTxForm(existing = null, defaults = {}) {
  const type0 = existing?.type || defaults.type || 'Expense';
  if (type0 === 'Transfer') return openTransferForm(existing, defaults);
  const t = existing ? { ...existing } : { type: type0, date: today(), amount: defaults.amount || '', account_id: defaults.account_id ?? defaultAcc(), category: defaults.category || '',
    description: defaults.description || '', tags: defaults.tags || '', notes: '', source: 'One-off', exclude_reports: false };
  const rec = { on: false, frequency: 'Monthly', day: '', end: '' };
  const title = () => `${existing ? 'Edit' : 'Add'} ${t.type}`;
  sheet(title(), `<form id="txf" class="form entry" autocomplete="off" novalidate>
    <div class="seg full" role="tablist">${['Expense', 'Income'].map(x => `<button type="button" data-kind="${x}" class="${t.type === x ? 'on' : ''}">${icon(x === 'Expense' ? 'down' : 'up', 'icon-svg i14')} ${x}</button>`).join('')}</div>
    <p class="group-label">Details</p>
    <div class="rows">
      <div class="frow" id="amt-row"><span>Amount</span><div class="fval"><input name="amount" inputmode="decimal" placeholder="₹0" value="${esc(t.amount)}" aria-label="Amount">
        <button type="button" class="mini" data-calc aria-label="Calculator">${lucide('calculator')}</button><span class="cur">INR</span></div></div>
      <div class="frow"><span>Account</span><div class="fval"><button type="button" class="link-val" data-acc>${accLabel(t.account_id)}</button>${t.account_id ? `<button type="button" class="mini" data-noacc aria-label="No account">${icon('x', 'icon-svg i14')}</button>` : ''}</div></div>
      <div class="frow"><span>Date</span><div class="fval"><label class="date-val"><span>${fmtDate(t.date)}</span>${lucide('calendar')}<input type="date" name="date" value="${esc(t.date)}" aria-label="Date"></label>
        ${existing ? '' : `<button type="button" class="mini box" data-rec aria-label="Repeat">${lucide('refresh-cw')}</button>`}</div></div>
      <div class="rec-pop" hidden><div class="grid2"><label>Frequency<select name="rfreq">${options(FREQUENCIES, 'Monthly')}</select></label><label>Day of month<input name="rday" type="number" min="1" max="31" placeholder="${t.date.slice(8)}"></label></div>
        <label>Ends on (optional)<input type="date" name="rend"></label><div class="row gap" style="justify-content:flex-end"><button type="button" class="btn ghost small" data-reccancel>Cancel</button><button type="button" class="btn small" data-recset>Set recurring</button></div></div>
      <div class="frow" data-cat><span>Category</span><div class="fval"><span class="cat-val"></span>${icon('chevr', 'icon-svg i16 muted')}</div></div>
    </div>
    <p class="hint" id="rule-hint" style="margin:.375rem .25rem 0"></p>
    <p class="group-label">Notes</p>
    <div class="rows">
      <div class="frow"><span>Description</span><div class="fval"><input name="description" value="${esc(t.description)}" placeholder="${t.type === 'Income' ? 'Salary' : 'What was this for?'}"></div></div>
      <div class="frow"><span>Tags</span><div class="fval"><input name="tags" value="${esc(t.tags)}" placeholder="comma, separated"></div></div>
      <div class="frow"><span>Note</span><div class="fval"><input name="notes" value="${esc(t.notes)}" placeholder="Extra details"></div></div>
      <label class="frow"><span>Leave out of reports</span><div class="fval"><input type="checkbox" class="toggle" name="exclude_reports" ${t.exclude_reports ? 'checked' : ''}></div></label>
    </div>
    <div class="entry-actions">${existing ? `<button type="button" class="btn danger ghost" data-del>${lucide('trash-2')} Delete</button>` : `<button type="button" class="btn ghost grow" data-save="next">${icon('plus', 'icon-svg i14')} Save &amp; next</button>`}
      <button type="button" class="btn grow" data-save="one">${lucide('save')} Save</button></div>
    ${existing ? '' : `<p class="center" style="margin-top:.75rem"><button type="button" class="link small" data-bulk>Add several at once →</button></p>`}
  </form>`, { onMount(el, close) {
    const f = el.querySelector('#txf');
    const drawCat = () => {
      const c = t.category;
      el.querySelector('.cat-val').innerHTML = c ? `${catBadge(c, t.type, 'sm')} ${esc(c)}` : '<span class="muted">Choose</span>';
      const auto = !c && f.description.value ? categoryOf({ type: t.type, description: f.description.value }) : '';
      el.querySelector('#rule-hint').textContent = auto && auto !== 'Uncategorised' ? `Will be filed under ${auto} (from your rules)` : '';
    };
    drawCat();
    const amt = f.amount;
    amt.addEventListener('input', () => { amt.value = amt.value.replace(/[^\d.]/g, ''); });
    if (!existing) setTimeout(() => amt.focus(), 280);
    f.description.addEventListener('input', drawCat);
    f.date.addEventListener('change', () => { el.querySelector('.date-val span').textContent = fmtDate(f.date.value || today()); });
    el.onclick = e => {
      const k = e.target.closest('[data-kind]')?.dataset.kind;
      if (k && k !== t.type) { t.type = k; t.category = ''; el.querySelectorAll('[data-kind]').forEach(b => b.classList.toggle('on', b.dataset.kind === k));
        el.querySelector('.sheet-head h2').textContent = title(); f.description.placeholder = k === 'Income' ? 'Salary' : 'What was this for?'; drawCat(); }
      if (e.target.closest('[data-calc]')) calculator(el.querySelector('#amt-row'), amt.value, v => { amt.value = v; });
      const accBtn = e.target.closest('[data-acc]');
      if (accBtn) menu(accBtn, activeAccounts().map(a => ({ label: `${a.name} · ${inr(accountBalance(a))}`, icon: `<span>${accGlyph(a, ACC_EMOJI[a.type])}</span>`,
        onClick: () => { t.account_id = a.id; accBtn.innerHTML = accLabel(a.id); } })).concat(activeAccounts().length ? [] : [{ label: 'No accounts yet — add one in Accounts', disabled: true }]));
      if (e.target.closest('[data-noacc]')) { t.account_id = ''; el.querySelector('[data-acc]').innerHTML = accLabel(''); e.target.closest('[data-noacc]').remove(); }
      if (e.target.closest('[data-rec]')) el.querySelector('.rec-pop').hidden = !el.querySelector('.rec-pop').hidden;
      if (e.target.closest('[data-reccancel]')) { rec.on = false; el.querySelector('.rec-pop').hidden = true; el.querySelector('[data-rec]').classList.remove('on'); }
      if (e.target.closest('[data-recset]')) { rec.on = true; rec.frequency = f.rfreq.value; rec.day = f.rday.value; rec.end = f.rend.value; el.querySelector('.rec-pop').hidden = true;
        el.querySelector('[data-rec]').classList.add('on'); toast(`Repeats ${rec.frequency.toLowerCase()}`); }
      if (e.target.closest('[data-cat]')) pickCategory(t.type === 'Income' ? 'income' : 'expense', t.category, c => { t.category = c; drawCat(); });
      if (e.target.closest('[data-bulk]')) { close(); setTimeout(() => openBulkForm(t.type, t.account_id), 280); }
      const sv = e.target.closest('[data-save]')?.dataset.save; if (sv) save(sv === 'next');
      if (e.target.closest('[data-del]')) (async () => { if (await confirmBox('This entry will be deleted from your sheet.')) { S.remove('Transactions', existing.id); close(); toast('Deleted'); } })();
    };
    const save = next => {
      const amount = Number(amt.value);
      if (!(amount > 0)) { toast('Enter an amount', 'err'); amt.focus(); return; }
      const d = { type: t.type, amount, date: f.date.value || today(), account_id: t.account_id, to_account_id: '', category: t.category, description: f.description.value.trim(),
        tags: f.tags.value.trim(), notes: f.notes.value.trim(), exclude_reports: f.exclude_reports.checked, source: existing?.source || 'One-off' };
      if (rec.on) {
        const start = rec.day ? d.date.slice(0, 8) + String(Math.min(28, Number(rec.day))).padStart(2, '0') : d.date;
        const r = S.add('Recurring', { type: d.type, description: d.description || d.category || categoryOf(d), category: d.category || categoryOf(d), amount, account_id: d.account_id,
          frequency: rec.frequency, start_date: start, end_date: rec.end, active: true, last_generated: d.date, tags: d.tags, notes: '' });
        d.source = 'Recurring'; d.recurring_id = r.id;
      }
      if (existing) S.update('Transactions', existing.id, d); else S.add('Transactions', d);
      toast(existing ? 'Entry updated' : `${d.type} added`);
      close();
      if (next) setTimeout(() => openTxForm(null, { type: d.type, account_id: d.account_id }), 280);
    };
    f.onsubmit = e => { e.preventDefault(); save(false); };
  } });
}

export function openTransferForm(existing = null, defaults = {}) {
  const accs = activeAccounts();
  if (accs.length < 2 && !existing) {
    return sheet('Record transfer', `<p>Transfers move money between two accounts you own. You currently have ${accs.length ? 'one account' : 'no accounts'}.</p>
      <a class="btn full" href="#/accounts?new=1">Add another account</a>`);
  }
  const t = existing || { date: today(), amount: '', account_id: defaults.account_id || defaultAcc(), to_account_id: '', description: '', tags: '' };
  const opts = sel => options(S.all('Accounts').filter(a => !a.archived || a.id === sel).map(a => [a.id, `${(a.icon || '').startsWith('i:') ? '' : (a.icon || ACC_EMOJI[a.type] || '🏦')} ${a.name}`]), sel, { blank: 'Destination account' });
  sheet(existing ? 'Edit transfer' : 'Record transfer', `<p class="page-sub" style="margin-top:-.25rem">Move money between your accounts</p>
    <form class="form" id="trf"><label>From<select name="account_id">${opts(t.account_id)}</select></label>
    <div class="center muted" style="margin:-.25rem 0;font-size:1.1rem">↓</div>
    <label>To<select name="to_account_id">${opts(t.to_account_id)}</select></label>
    <label>Amount<div class="row gap"><input name="amount" inputmode="decimal" value="${esc(t.amount)}" placeholder="0" style="flex:1"><span class="cur">INR</span></div></label>
    <label>Date<input type="date" name="date" value="${esc(t.date)}"></label>
    <label>Description <span class="xs">(optional)</span><input name="description" value="${esc(t.description)}" placeholder="e.g. Monthly savings transfer"></label>
    <label>Tags <span class="xs">(optional)</span><input name="tags" value="${esc(t.tags)}" placeholder="comma, separated"></label>
    <div class="row gap">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : '<button type="button" class="btn ghost grow" data-close>Cancel</button>'}<button class="btn grow">Save transfer</button></div></form>`,
  { onMount(el, close) {
    const f = el.querySelector('#trf');
    f.onsubmit = e => {
      e.preventDefault();
      const d = { type: 'Transfer', account_id: f.account_id.value, to_account_id: f.to_account_id.value, amount: Number(f.amount.value), date: f.date.value || today(),
        description: f.description.value.trim(), tags: f.tags.value.trim(), category: '', source: 'One-off' };
      if (!(d.amount > 0)) return toast('Enter an amount', 'err');
      if (!d.account_id || !d.to_account_id || d.account_id === d.to_account_id) return toast('Pick two different accounts', 'err');
      if (existing) S.update('Transactions', existing.id, d); else S.add('Transactions', d);
      close(); toast('Transfer saved');
    };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('Delete this transfer?')) { S.remove('Transactions', existing.id); close(); } });
  } });
}

/** Several entries at once, sharing one account. */
export function openBulkForm(type = 'Expense', accountId = defaultAcc()) {
  const kind = type === 'Income' ? 'income' : 'expense';
  const rows = [{ date: today(), amount: '', category: '', description: '', notes: '', tags: '' }];
  const draw = el => {
    el.querySelector('.bulk-rows').innerHTML = rows.map((r, i) => `<div class="bulk-entry" data-i="${i}"><div class="row between"><span class="xs muted">Entry ${i + 1}</span>
      <span><button type="button" class="mini" data-dup="${i}" aria-label="Duplicate">${lucide('copy')}</button><button type="button" class="mini" data-rm="${i}" ${rows.length < 2 ? 'disabled' : ''} aria-label="Remove">${lucide('trash-2')}</button></span></div>
      <div class="grid2"><input type="date" data-f="date" value="${r.date}"><input data-f="amount" inputmode="decimal" placeholder="₹ 0" value="${esc(r.amount)}"></div>
      <select data-f="category">${options(S.categories(kind).filter(c => !c.hidden).map(c => c.name), r.category, { blank: 'Pick a category' })}</select>
      <input data-f="description" placeholder="Description (optional)" value="${esc(r.description)}">
      <div class="grid2"><input data-f="notes" placeholder="Note" value="${esc(r.notes)}"><input data-f="tags" placeholder="Tags" value="${esc(r.tags)}"></div></div>`).join('');
  };
  sheet(`Add ${type === 'Income' ? 'incomes' : 'expenses'}`, `<form class="form bulk" id="bk"><label>Account<select name="acc">${options(activeAccounts().map(a => [a.id, a.name]), accountId, { blank: 'None' })}</select></label>
    <div class="bulk-rows"></div><div class="row between" style="margin-top:.75rem"><button type="button" class="btn ghost small" data-add>${icon('plus', 'icon-svg i14')} Add row</button>
    <span class="row gap"><button type="button" class="btn ghost small" data-close>Cancel</button><button class="btn small">${lucide('save')} Save all</button></span></div></form>`,
  { onMount(el, close) {
    draw(el);
    const f = el.querySelector('#bk');
    f.addEventListener('input', e => { const i = e.target.closest('[data-i]')?.dataset.i, k = e.target.dataset.f; if (i != null && k) rows[i][k] = e.target.value; });
    f.addEventListener('change', e => { const i = e.target.closest('[data-i]')?.dataset.i, k = e.target.dataset.f; if (i != null && k) rows[i][k] = e.target.value; });
    el.onclick = e => {
      if (e.target.closest('[data-add]')) { rows.push({ ...rows.at(-1), amount: '', description: '', notes: '' }); draw(el); }
      const dup = e.target.closest('[data-dup]')?.dataset.dup; if (dup != null) { rows.splice(Number(dup) + 1, 0, { ...rows[dup] }); draw(el); }
      const rm = e.target.closest('[data-rm]')?.dataset.rm; if (rm != null && rows.length > 1) { rows.splice(Number(rm), 1); draw(el); }
    };
    f.onsubmit = e => {
      e.preventDefault();
      const good = rows.filter(r => Number(r.amount) > 0);
      if (!good.length) return toast('Enter at least one amount', 'err');
      good.forEach(r => S.add('Transactions', { type, date: r.date || today(), amount: Number(r.amount), category: r.category, description: r.description, notes: r.notes, tags: r.tags,
        account_id: f.acc.value, to_account_id: '', source: 'One-off', exclude_reports: false }));
      close(); toast(`${good.length} ${type === 'Income' ? 'incomes' : 'expenses'} added`);
    };
  } });
}
