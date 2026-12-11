import { nav, setLayer } from '../nav.js';
// Money: Transactions · Budget · Insights · Recurring
import * as S from '../store.js';
import * as C from '../calc.js';
import { FREQUENCIES } from '../schema.js';
import { inr, pct, esc, niceDate, monthLabel, sheet, options, formData, toast, confirmBox, bar, barChart, PALETTE } from '../ui.js';
import { openTxForm, pickCategory } from './txform.js';
import { icon } from '../icons.js';
import { menu, checklist } from '../ui.js';
import { catEmoji, ACC_EMOJI } from '../cats.js';
import { catBadge, catStyle, lucide, accGlyph } from '../caticons.js';
import { exportCsv } from './accounts.js';

const state = { type: 'All', month: null, q: '', bMonth: null, period: 'Month', from: '', to: '' };

export function subnav(active) {
  if (active === 'recurring') active = 'settings';
  const tabs = [['', 'Transactions'], ['budget', 'Budget'], ['insights', 'Insights'], ['settings', 'Settings']];
  return `<nav class="subnav">${tabs.map(([k, l]) => `<a href="#/money${k ? '/' + k : ''}" class="${k === active ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
}

export function render(root, { sub, query }) {
  if (!sub && query?.get('noacc')) { tstate.noacc = true; tstate.period = 'all'; state.type = 'All'; history.replaceState(null, '', '#/money'); }
  if (!sub && query?.get('category')) {   // deep link from Budget / Insights: #/money?type=Expense&category=X&from=..&to=..
    tstate.cat = query.get('category'); state.type = query.get('type') || 'All';
    if (query.get('from')) { tstate.period = 'custom'; tstate.from = query.get('from'); tstate.to = query.get('to') || C.today(); }
    history.replaceState(null, '', '#/money');
  }
  if (sub === 'settings') return import('./more.js').then(m => m.renderMoneySettings(root));
  ({ '': transactions, budget, insights, recurring })[sub || '']?.(root);
}

// ── Review & generate due recurring entries ─────────────────────────
export function dueBanner() {
  const due = C.pendingRecurring();
  return due.length ? `<div class="banner-due"><span>↻ ${due.length} recurring entr${due.length > 1 ? 'ies' : 'y'} pending</span><button class="btn small" data-review>Review &amp; generate</button></div>` : '';
}
export function reviewRecurring() {
  const due = C.pendingRecurring().sort((a, b) => a.date.localeCompare(b.date));
  if (!due.length) return toast('Nothing due');
  const acc = id => S.get('Accounts', id)?.name || '';
  sheet('Review & generate', `<p class="hint">Untick anything you didn't pay. Change an amount for this time only.</p>
    <form id="rv"><ul class="list">${due.map((d, i) => `<li><label class="check"><input type="checkbox" name="on${i}" checked></label>
      <div class="grow"><b>${esc(d.r.description)}</b><span class="muted small">${niceDate(d.date)} · ${esc(d.r.category)}${d.r.account_id ? ' · ' + esc(acc(d.r.account_id)) : ''}</span></div>
      <input class="amt" name="amt${i}" type="number" step="any" value="${d.r.amount}" aria-label="Amount"></li>`).join('')}</ul>
    <button class="btn full">Create entries</button></form>`, { onMount(el, close) {
    el.querySelector('#rv').onsubmit = e => {
      e.preventDefault();
      const f = e.target; let n = 0; const last = {};
      due.forEach((d, i) => {
        last[d.r.id] = d.date > (last[d.r.id] || '') ? d.date : last[d.r.id];
        if (!f[`on${i}`].checked) return;
        const amt = Number(f[`amt${i}`].value) || 0;
        S.add('Transactions', { date: d.date, type: d.r.type, category: d.r.category, description: d.r.description, amount: amt, account_id: d.r.account_id,
          source: 'Recurring', recurring_id: d.r.id, tags: d.r.tags });
        if (d.r.asset_id && d.r.category === 'Investment') { const a = S.get('Assets', d.r.asset_id);
          if (a) S.update('Assets', a.id, { invested: (Number(a.invested) || 0) + amt, current_value: (Number(a.current_value) || 0) + amt }); }
        n++;
      });
      for (const [id, date] of Object.entries(last)) S.update('Recurring', id, { last_generated: date });
      close(); toast(`${n} entr${n === 1 ? 'y' : 'ies'} added`);
    };
  } });
}

// ── Transactions ────────────────────────────────────────────────────
const tstate = { acc: 'All', cat: '', period: 'month', from: '', to: '', sort: 'new', min: '', max: '', sel: new Set(), search: false };
function txRange() {
  const t = C.today();
  if (tstate.period === 'month') return C.monthRange(state.month);
  if (tstate.period === 'last30') { const d = new Date(t); d.setDate(d.getDate() - 29); return [d.toISOString().slice(0, 10), t]; }
  if (tstate.period === '12m') { const d = new Date(t); d.setFullYear(d.getFullYear() - 1); d.setDate(d.getDate() + 1); return [d.toISOString().slice(0, 10), t]; }
  if (tstate.period === 'ytd') return [t.slice(0, 4) + '-01-01', t];
  if (tstate.period === 'custom') return [tstate.from || '0000-01-01', tstate.to || '9999-12-31'];
  return ['0000-01-01', '9999-12-31'];
}
function txPeriodLabel() {
  if (tstate.period !== 'month') return { last30: 'Last 30 Days', '12m': 'Last 12 Months', ytd: 'Year to Date', all: 'All Time', custom: (() => { const f = tstate.from, t = tstate.to; if (f && t && f.slice(0, 7) === t.slice(0, 7) && f.endsWith('-01') && t >= C.monthRange(f.slice(0, 7))[1]) return monthLabel(f.slice(0, 7)); const d = x => x ? new Date(x).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '…'; return `${d(f)} – ${d(t)}`; })() }[tstate.period];
  const cur = C.ym();
  return state.month === cur ? 'This Month' : state.month === C.addMonths(cur, -1) ? 'Last Month' : new Date(state.month + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}
function filteredTx() {
  const [from, to] = txRange(), q = state.q.toLowerCase();
  const min = tstate.min === '' ? -Infinity : Number(tstate.min), max = tstate.max === '' ? Infinity : Number(tstate.max);
  const list = S.all('Transactions').filter(t => t.date >= from && t.date <= to)
    .filter(t => state.type === 'All' || t.type === state.type)
    .filter(t => tstate.acc === 'All' || t.account_id === tstate.acc || t.to_account_id === tstate.acc)
    .filter(t => !tstate.cat || C.categoryOf(t) === tstate.cat)
    .filter(t => !tstate.noacc || (!t.account_id && t.type !== 'Transfer'))
    .filter(t => Number(t.amount) >= min && Number(t.amount) <= max)
    .filter(t => !q || `${t.description} ${C.categoryOf(t)} ${t.tags} ${t.notes} ${t.amount}`.toLowerCase().includes(q));
  const by = { new: (a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at), old: (a, b) => (a.date + a.created_at).localeCompare(b.date + b.created_at),
    big: (a, b) => b.amount - a.amount, small: (a, b) => a.amount - b.amount }[tstate.sort];
  return list.sort(by);
}
const signed = t => t.type === 'Income' ? Number(t.amount) : t.type === 'Expense' ? -Number(t.amount) : 0;

function transactions(root) {
  state.month = state.month || C.ym();
  const txs = filteredTx();
  const [from, to] = txRange();
  const tot = C.totals(C.txInRange(from, to).filter(t => tstate.acc === 'All' || t.account_id === tstate.acc || t.to_account_id === tstate.acc));
  const accName = id => S.get('Accounts', id)?.name || '';
  const accEmoji = id => { const a = S.get('Accounts', id); return a ? accGlyph(a, ACC_EMOJI[a.type]) : ''; };
  for (const id of [...tstate.sel]) if (!txs.some(t => t.id === id)) tstate.sel.delete(id);
  const selSum = txs.filter(t => tstate.sel.has(t.id)).reduce((s, t) => s + signed(t), 0);
  const filtersOn = !!tstate.cat || tstate.sort !== 'new' || tstate.min !== '' || tstate.max !== '';
  root.innerHTML = `
  <div class="row between" style="margin-top:.75rem"><div><h1 style="margin:0">Transactions</h1><p class="page-sub">${txs.length} entr${txs.length === 1 ? 'y' : 'ies'}</p></div>
    <div class="row"><button class="icon-btn" data-search aria-label="Search">${icon('search')}</button><button class="icon-btn" data-kebab aria-label="More options">${icon('more')}</button></div></div>
  ${tstate.search || state.q ? `<input class="search full-search" type="search" placeholder="Search description, category, tags, amount…" value="${esc(state.q)}" aria-label="Search">` : ''}
  ${subnav('')}${dueBanner()}
  <div class="seg">${['Expense', 'Income', 'Transfer', 'All'].map(x => `<button data-type="${x}" class="${state.type === x ? 'on' : ''}">${x}</button>`).join('')}</div>
  <div class="filter-row">
    <label class="pill-select">${icon('money', 'icon-svg i14')}<select data-acc aria-label="Account"><option value="All">All accounts</option>${C.activeAccounts().map(a => `<option value="${a.id}" ${tstate.acc === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
    <div class="period"><button data-m="-1" ${tstate.period === 'month' ? '' : 'disabled'} aria-label="Previous">‹</button><button class="period-l" data-period>${esc(txPeriodLabel())}</button><button data-m="1" ${tstate.period === 'month' && state.month < C.ym() ? '' : 'disabled'} aria-label="Next">›</button></div>
    <button class="icon-btn round ${filtersOn ? 'on' : ''}" data-filter aria-label="Sort and filter">${icon('sliders')}</button>
  </div>
  ${tstate.noacc ? `<div class="chip-wrap" style="margin-top:.625rem"><span class="chip on">No account <button class="mini" data-clrnoacc aria-label="Clear filter">${icon('x', 'icon-svg i12')}</button></span></div>` : ''}
  ${tstate.cat ? `<div class="chip-wrap" style="margin-top:.625rem"><span class="chip on">${catBadge(tstate.cat, state.type === 'Income' ? 'Income' : 'Expense', 'sm')} ${esc(tstate.cat)} <button class="mini" data-clrcat aria-label="Clear category filter">${icon('x', 'icon-svg i12')}</button></span></div>` : ''}
  <section class="card grid3 tight" style="margin:.75rem 0"><div><span class="label">In</span><p class="pos" style="font-weight:600">${inr(tot.income)}</p></div>
    <div><span class="label">Out</span><p class="neg" style="font-weight:600">${inr(tot.spending)}</p></div><div><span class="label">Invested</span><p style="font-weight:600">${inr(tot.invested)}</p></div></section>
  ${tstate.sel.size ? `<div class="row between xs" style="margin:.25rem 0 .5rem"><span><b>${tstate.sel.size}</b> selected</span><button class="link xs" data-selall>${tstate.sel.size === txs.length ? 'Clear' : 'Select all'}</button></div>` : ''}
  ${txs.length ? `<section class="card p0">${txs.map(x => { const cat = C.categoryOf(x), on = tstate.sel.has(x.id);
    return `<div class="tx-row ${on ? 'sel' : ''}" data-tx="${x.id}"><input type="checkbox" class="tx-check" data-check="${x.id}" ${on ? 'checked' : ''} aria-label="Select">
      <div class="grow"><div class="truncate" style="font-weight:500">${esc(x.description || cat)}</div>
        <div class="chips-line"><span class="cat-chip ${x.type === 'Income' ? 'g' : x.type === 'Transfer' ? 'b' : 'a'}">${lucide(catStyle(cat, x.type)[0], 'icon-svg i12')} ${esc(x.type === 'Transfer' ? 'Transfer' : cat)}</span>
          <span class="acc-chip">${accEmoji(x.account_id)} ${esc(accName(x.account_id))}${x.type === 'Transfer' ? ' → ' + esc(accName(x.to_account_id)) : ''}</span>
          <span class="xs muted">${new Date(x.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}${x.source === 'Recurring' ? ' · ↻' : ''}${x.exclude_reports ? ' · not in reports' : ''}</span></div></div>
      <b class="${x.type === 'Income' ? 'pos' : x.type === 'Expense' ? 'neg' : ''}" style="white-space:nowrap">${x.type === 'Income' ? '+' : x.type === 'Expense' ? '−' : ''}${inr(x.amount, { full: true }).replace('−', '')}</b></div>`; }).join('')}</section>`
    : `<section class="card center"><p class="muted">No transactions in this period.</p></section>`}
  ${tstate.sel.size ? `<div class="bulk-bar"><div><b>${tstate.sel.size} selected</b><span class="xs ${selSum >= 0 ? 'pos' : 'neg'}">${selSum >= 0 ? '+' : '−'}${inr(Math.abs(selSum), { full: true })}</span></div>
    <button class="btn ghost small" data-bulk>${icon('more')} Actions</button><button class="btn ghost small danger-ic" data-bulkdel aria-label="Delete selected">${icon('x')}</button><button class="icon-btn" data-clear aria-label="Clear selection">${icon('x')}</button></div>` : ''}`;

  root.onclick = async e => {
    const chk = e.target.closest('[data-check]');
    if (chk) { const id = chk.dataset.check; chk.checked ? tstate.sel.add(id) : tstate.sel.delete(id); return transactions(root); }
    const b = e.target.closest('button');
    if (b?.dataset.type) { state.type = b.dataset.type; return transactions(root); }
    if (b?.dataset.m && !b.disabled) { state.month = C.addMonths(state.month, Number(b.dataset.m)); tstate.period = 'month'; return transactions(root); }
    if (b?.hasAttribute('data-search')) { tstate.search = !tstate.search; if (!tstate.search) state.q = ''; transactions(root); return root.querySelector('.full-search')?.focus(); }
    if (b?.hasAttribute('data-kebab')) return menu(b, [
      { label: 'Export CSV', icon: icon('download'), disabled: !txs.length, onClick: () => exportCsv(`finora-transactions-${C.today()}`, txs) },
      { label: 'Import from bank / CSV', icon: icon('up'), onClick: () => { nav('#/more/import'); } },
      '-',
      { label: 'Manage recurring templates', icon: icon('repeat'), onClick: () => { nav('#/money/recurring'); } },
      { label: 'Money settings', icon: icon('settings'), onClick: () => { nav('#/money/settings'); } },
    ]);
    if (b?.hasAttribute('data-period')) return menu(b, [
      ...[['last30', 'Last 30 Days'], ['month0', 'This Month'], ['month1', 'Last Month'], ['12m', 'Last 12 Months'], ['ytd', 'Year to Date'], ['all', 'All Time'], ['custom', 'Custom…']].map(([k, l]) => ({ label: l, onClick: () => {
        if (k.startsWith('month')) { tstate.period = 'month'; state.month = C.addMonths(C.ym(), -Number(k.slice(5))); }
        else if (k === 'custom') return customRange(root);
        else tstate.period = k;
        transactions(root); } })),
      '-',
      ...[0, 1, 2, 3].map(i => C.addMonths(C.ym(), -i)).map(m => ({ label: new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }), onClick: () => { tstate.period = 'month'; state.month = m; transactions(root); } })),
    ]);
    if (b?.hasAttribute('data-filter')) return filterSheet(root);
    if (b?.hasAttribute('data-clrcat')) { tstate.cat = ''; return transactions(root); }
    if (b?.hasAttribute('data-clrnoacc')) { tstate.noacc = false; return transactions(root); }
    if (b?.hasAttribute('data-selall')) { if (tstate.sel.size === txs.length) tstate.sel.clear(); else txs.forEach(t => tstate.sel.add(t.id)); return transactions(root); }
    if (b?.hasAttribute('data-clear')) { tstate.sel.clear(); return transactions(root); }
    if (b?.hasAttribute('data-bulkdel')) { const n = tstate.sel.size; if (await confirmBox(`Delete ${n} entr${n === 1 ? 'y' : 'ies'}? This can't be undone.`)) { tstate.sel.forEach(id => S.remove('Transactions', id)); tstate.sel.clear(); toast(`${n} deleted`); } return; }
    if (b?.hasAttribute('data-bulk')) return bulkMenu(b, root);
    if (b?.hasAttribute('data-review')) return reviewRecurring();
    const tx = e.target.closest('[data-tx]')?.dataset.tx; if (tx && !e.target.closest('input')) openTxForm(S.get('Transactions', tx));
  };
  root.onchange = e => { if (e.target.matches('[data-acc]')) { tstate.acc = e.target.value; transactions(root); } };
  const s = root.querySelector('.full-search');
  if (s) s.oninput = () => { state.q = s.value; const pos = s.selectionStart; transactions(root); const n = root.querySelector('.full-search'); n.focus(); n.setSelectionRange(pos, pos); };
  // Phone Back: first clears a selection, then closes the search — and stays on Transactions.
  setLayer('tx-search', !!(tstate.search || state.q), () => { tstate.search = false; state.q = ''; document.activeElement?.blur(); transactions(root); });
  setLayer('tx-sel', tstate.sel.size > 0, () => { tstate.sel.clear(); transactions(root); });
}

function customRange(root) {
  sheet('Custom period', `<form class="form" id="cr"><div class="grid2"><label>From<input type="date" name="from" value="${tstate.from}"></label><label>To<input type="date" name="to" value="${tstate.to || C.today()}"></label></div><button class="btn full">Apply</button></form>`,
    { onMount(el, close) { el.querySelector('#cr').onsubmit = e => { e.preventDefault(); tstate.from = e.target.from.value; tstate.to = e.target.to.value; tstate.period = 'custom'; close(); }; } });
}

function filterSheet(root) {
  sheet('Sort & filter', `<form class="form" id="ff"><p class="flabel">Sort by</p>
    <div class="radio-list">${[['new', 'Newest first'], ['old', 'Oldest first'], ['big', 'Largest amount'], ['small', 'Smallest amount']].map(([k, l]) => `<label><input type="radio" name="sort" value="${k}" ${tstate.sort === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <label>Category<select name="cat"><option value="">All categories</option>${[...new Set([...S.categories('expense'), ...S.categories('income')].map(c => c.name))].map(c => `<option ${tstate.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <p class="flabel">Amount (INR)</p><div class="grid2"><label>Min<input type="number" name="min" step="any" value="${tstate.min}" placeholder="0"></label><label>Max<input type="number" name="max" step="any" value="${tstate.max}" placeholder="No limit"></label></div>
    <div class="row gap"><button type="button" class="btn ghost grow" id="ff-reset">Reset</button><button class="btn grow">Apply</button></div></form>`, { onMount(el, close) {
    const f = el.querySelector('#ff');
    f.onsubmit = e => { e.preventDefault(); tstate.cat = f.cat.value; tstate.sort = f.sort.value; tstate.min = f.min.value; tstate.max = f.max.value; close(); };
    el.querySelector('#ff-reset').onclick = () => { tstate.cat = ''; tstate.sort = 'new'; tstate.min = ''; tstate.max = ''; close(); };
  } });
}

function bulkMenu(btn, root) {
  const ids = [...tstate.sel], rows = ids.map(id => S.get('Transactions', id)).filter(Boolean);
  const done = msg => { toast(msg); tstate.sel.clear(); };
  menu(btn, [
    { label: 'Change category', icon: icon('pie'), onClick: () => sheet('Change category', `<form class="form" id="bc"><label>Category<select name="c">${options([...S.categories('expense'), ...S.categories('income')].filter(c => !c.hidden).map(c => [c.name, `${c.name} (${c.kind})`]))}</select></label><button class="btn full">Apply to ${rows.length}</button></form>`,
      { onMount(el, close) { el.querySelector('#bc').onsubmit = e => { e.preventDefault(); rows.filter(r => r.type !== 'Transfer').forEach(r => S.update('Transactions', r.id, { category: e.target.c.value })); close(); done('Category updated'); }; } }) },
    { label: 'Add tags', icon: icon('plus'), onClick: () => sheet('Add tags', `<form class="form" id="bt"><label>Tags (comma separated)<input name="t" required placeholder="e.g. trip, goa"></label><button class="btn full">Add to ${rows.length}</button></form>`,
      { onMount(el, close) { el.querySelector('#bt').onsubmit = e => { e.preventDefault(); const add = e.target.t.value.split(',').map(x => x.trim()).filter(Boolean);
        rows.forEach(r => S.update('Transactions', r.id, { tags: [...new Set([...String(r.tags || '').split(',').map(x => x.trim()).filter(Boolean), ...add])].join(', ') })); close(); done('Tags added'); }; } }) },
    { label: 'Description', icon: icon('pencil'), onClick: () => sheet('Set description', `<form class="form" id="bd"><label>Description<input name="d" required></label><button class="btn full">Apply to ${rows.length}</button></form>`,
      { onMount(el, close) { el.querySelector('#bd').onsubmit = e => { e.preventDefault(); rows.forEach(r => S.update('Transactions', r.id, { description: e.target.d.value })); close(); done('Description updated'); }; } }) },
    { label: rows.every(r => r.exclude_reports) ? 'Include in reports' : 'Leave out of reports', icon: icon('eyeoff'), onClick: () => { const v = !rows.every(r => r.exclude_reports); rows.forEach(r => S.update('Transactions', r.id, { exclude_reports: v })); done(v ? 'Left out of reports' : 'Included in reports'); } },
    { label: 'Clone', icon: icon('repeat'), onClick: () => { rows.forEach(r => { const { id, created_at, updated_at, ...rest } = r; S.add('Transactions', { ...rest, recurring_id: '', source: 'One-off' }); }); done(`${rows.length} cloned`); } },
  ]);
}

// ── CSV import ──────────────────────────────────────────────────────
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
function toIsoDate(s) {
  s = String(s).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  const d = new Date(s); return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}
function importCsv() {
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,text/csv' });
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    const rows = parseCsv(await file.text()); if (rows.length < 2) return toast('That file has no rows', 'err');
    const head = rows[0].map(h => h.trim().toLowerCase());
    const col = (...names) => head.findIndex(h => names.includes(h));
    const ci = { date: col('date', 'txn date', 'transaction date', 'value date'), type: col('type'), cat: col('category'), desc: col('description', 'narration', 'details', 'remarks', 'particulars'),
      amt: col('amount', 'amount (inr)'), debit: col('debit', 'withdrawal', 'withdrawal amt.', 'dr'), credit: col('credit', 'deposit', 'deposit amt.', 'cr'), acc: col('account'), to: col('to_account', 'to account'), tags: col('tags'), notes: col('notes', 'note') };
    if (ci.date < 0 || (ci.amt < 0 && ci.debit < 0 && ci.credit < 0)) return toast('Need at least "date" and "amount" (or debit/credit) columns', 'err');
    const accByName = n => S.all('Accounts').find(a => a.name.toLowerCase() === String(n || '').trim().toLowerCase())?.id || '';
    const num = v => Number(String(v ?? '').replace(/[₹,\s]/g, '')) || 0;
    const parsed = rows.slice(1).map(r => {
      let amount = ci.amt >= 0 ? num(r[ci.amt]) : num(r[ci.credit]) - num(r[ci.debit]);
      let type = ci.type >= 0 ? String(r[ci.type]).trim() : '';
      if (!['Expense', 'Income', 'Transfer'].includes(type)) type = amount < 0 ? 'Expense' : (ci.amt >= 0 ? 'Expense' : 'Income');
      return { date: toIsoDate(r[ci.date]), type, category: ci.cat >= 0 ? r[ci.cat].trim() : '', description: ci.desc >= 0 ? r[ci.desc].trim() : '', amount: Math.abs(amount),
        account_id: ci.acc >= 0 ? accByName(r[ci.acc]) : tstate.acc !== 'All' ? tstate.acc : (S.all('Accounts').find(a => a.is_default)?.id || ''),
        to_account_id: ci.to >= 0 ? accByName(r[ci.to]) : '', tags: ci.tags >= 0 ? r[ci.tags] : '', notes: ci.notes >= 0 ? r[ci.notes] : '', source: 'Import' };
    }).filter(t => t.date && t.amount > 0);
    const skipped = rows.length - 1 - parsed.length;
    sheet('Import from CSV', `<p><b>${parsed.length}</b> entries ready to import${skipped ? `, <span class="neg">${skipped} skipped</span> (no date or amount)` : ''}.</p>
      <p class="hint">Columns found: ${esc(head.join(', '))}. Missing categories are filled by your rules when shown.</p>
      <section class="card p0" style="max-height:14rem;overflow:auto">${parsed.slice(0, 8).map(t => `<div class="tx-row"><div class="grow"><div class="truncate">${esc(t.description || t.category || t.type)}</div><span class="xs muted">${t.date} · ${t.type}</span></div><b>${inr(t.amount, { full: true })}</b></div>`).join('')}${parsed.length > 8 ? `<p class="hint center">…and ${parsed.length - 8} more</p>` : ''}</section>
      <button class="btn full" id="imp-go" ${parsed.length ? '' : 'disabled'}>Import ${parsed.length} entries</button>`, { onMount(el, close) {
      el.querySelector('#imp-go').onclick = () => { parsed.forEach(t => S.add('Transactions', t)); close(); toast(`${parsed.length} entries imported`); };
    } });
  };
  inp.click();
}

// ── Budget ──────────────────────────────────────────────────────────
function budget(root) {
  state.bMonth = state.bMonth || C.ym();
  const m = state.bMonth, cur = m === C.ym();
  const cats = S.categories('expense').filter(c => !c.exempt && !c.hidden).map(c => c.name);
  const plan = Object.fromEntries(S.all('Budgets').filter(b => b.month === m).map(b => [b.category, Number(b.amount) || 0]));
  const spent = Object.fromEntries(C.spendByCategory(C.txInRange(...C.monthRange(m))));
  const planned = Object.entries(plan).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const totalPlan = planned.reduce((s, [, v]) => s + v, 0), inPlan = planned.reduce((s, [c]) => s + (spent[c] || 0), 0);
  const unplanned = Object.entries(spent).filter(([c, v]) => !plan[c] && v > 0).sort((a, b) => b[1] - a[1]);
  const outside = unplanned.reduce((s, [, v]) => s + v, 0);
  const days = new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate(), day = cur ? Number(C.today().slice(8)) : days;
  const used = totalPlan ? inPlan / totalPlan : 0;
  root.innerHTML = `<div class="row between" style="margin-top:.75rem"><div><h1 style="margin:0">Budget</h1><p class="page-sub">Plan your month, then watch how it goes</p></div>
    <a class="icon-btn" href="#/money/settings" aria-label="Budget rules">${icon('settings')}</a></div>${subnav('budget')}
  <div class="row" style="gap:.25rem;margin-bottom:.75rem"><button class="icon-btn" data-m="-1" aria-label="Previous month">${icon('chevr', 'icon-svg flip')}</button><b style="font-size:1.125rem">${esc(monthLabel(m))}</b><button class="icon-btn" data-m="1" aria-label="Next month">${icon('chevr')}</button></div>
  ${planned.length ? `<section class="card"><div class="row between start"><div><span class="xs muted">Spent this month</span><p class="big" style="font-size:1.75rem;margin:.25rem 0">${inr(inPlan + outside, { full: true })}</p>
      <span class="xs muted">${inr(inPlan, { full: true })} in plan of ${inr(totalPlan, { full: true })}</span></div><button class="btn ghost small" data-plan>${icon('pencil', 'icon-svg i14')} Edit</button></div>
    <div class="bar" style="height:8px;margin-top:.875rem"><span style="width:${Math.min(1, used) * 100}%;background:${used > 1 ? 'var(--neg)' : 'var(--blue)'}" data-tip="Plan used: ${pct(used)} · ${inr(inPlan)} of ${inr(totalPlan)}"></span></div>
    <div class="row between xs" style="margin-top:.375rem"><span class="muted">${pct(used)} of plan used</span><b class="${inPlan > totalPlan ? 'neg' : ''}">${inPlan <= totalPlan ? inr(totalPlan - inPlan, { full: true }) + ' left in plan' : inr(inPlan - totalPlan, { full: true }) + ' over plan'}</b></div>
    ${outside ? `<div class="row between small" style="margin-top:.875rem;padding-top:.75rem;border-top:1px solid var(--line)"><span><b>${inr(outside, { full: true })}</b> spent outside your plan</span><button class="link small" data-review-out>Review ${icon('chevr', 'icon-svg i12')}</button></div>` : ''}
    <p class="xs muted" style="margin-top:.75rem">Day ${day} of ${days}</p></section>
  ${planned.map(([c, v]) => { const sp = spent[c] || 0, f = v ? sp / v : 0, proj = cur && day ? sp / day * days : sp;
    const col = sp > v ? 'var(--neg)' : f > 0.85 ? '#d4a20b' : 'var(--blue)';
    return `<section class="card tight bud-cat" data-cat="${esc(c)}"><div class="row between"><span class="row" style="gap:.5rem">${catBadge(c, 'Expense', 'sm')}<b style="font-weight:600">${esc(c)}</b></span><span class="xs muted">${pct(f)}</span></div>
      <div class="bar" style="height:6px;margin:.625rem 0 .375rem"><span style="width:${Math.min(1, f) * 100}%;background:${col}" data-tip="${esc(c)}: ${inr(sp)} of ${inr(v)}"></span></div>
      <div class="row between xs"><span class="${sp > v ? 'neg' : 'muted'}">${inr(sp, { full: true })} / ${inr(v, { full: true })}</span><span class="${sp > v ? 'neg' : 'muted'}">${sp > v ? inr(sp - v, { full: true }) + ' over' : inr(v - sp, { full: true }) + ' left'}</span></div>
      ${cur && sp > 0 ? `<p class="xs ${proj > v ? 'amber' : 'pos'}" style="margin-top:.375rem">${icon(proj > v ? 'trendup' : 'check', 'icon-svg i12')} ${proj > v ? `On track to spend ${inr(proj)} this month` : `On pace · about ${inr(proj)} by month end`}</p>` : ''}</section>`; }).join('')}`
  : `<section class="card center"><p class="big-icon">🧾</p><b>No plan for ${esc(monthLabel(m))} yet</b><p class="muted">Pick the categories you want to watch and set an amount for each. Auto-suggest uses your last 3 months.</p><button class="btn" data-plan>Create monthly plan</button></section>`}
  ${unplanned.length ? `<section class="card" id="not-in"><div class="row between"><div><b>Not in your budget</b><p class="xs muted">${unplanned.length} categor${unplanned.length === 1 ? 'y' : 'ies'} you spent in but never planned for.</p></div><b>${inr(outside)}</b></div>
    ${unplanned.map(([c, v]) => `<div class="row between" style="padding:.5rem 0;border-top:1px solid var(--line);margin-top:.5rem"><span class="row" style="gap:.5rem">${catBadge(c, 'Expense', 'sm')} ${esc(c)}</span><span class="row gap"><span class="small">${inr(v)}</span><button class="btn ghost small" data-addcat="${esc(c)}" data-v="${v}">${icon('plus', 'icon-svg i14')} Add</button></span></div>`).join('')}</section>` : ''}
  <p class="hint">Investment and Credit Card Payment aren't counted as spending. Change this in Money → Settings.</p>`;
  root.onclick = e => {
    const bc = !e.target.closest('button') && e.target.closest('.bud-cat')?.dataset.cat;
    if (bc) { const [f, t] = C.monthRange(m); nav(`#/money?type=Expense&category=${encodeURIComponent(bc)}&from=${f}&to=${t}`); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m) { state.bMonth = C.addMonths(m, Number(b.dataset.m)); budget(root); }
    if (b.hasAttribute('data-plan')) planSheet(m, cats, plan);
    if (b.hasAttribute('data-review-out')) root.querySelector('#not-in')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (b.dataset.addcat) { S.add('Budgets', { month: m, category: b.dataset.addcat, amount: Math.ceil(Number(b.dataset.v) / 500) * 500 || 500 }); toast(`${b.dataset.addcat} added to your plan`); }
  };
}

function planSheet(m, cats, plan) {
  const prev = Object.fromEntries(S.all('Budgets').filter(b => b.month === C.addMonths(m, -1)).map(b => [b.category, b.amount]));
  const avg = {};
  for (let k = 1; k <= 3; k++) for (const [c, v] of C.spendByCategory(C.txInRange(...C.monthRange(C.addMonths(m, -k))))) avg[c] = (avg[c] || 0) + v / 3;
  const rows = { ...plan };
  sheet(`Monthly plan · ${monthLabel(m)}`, `<div class="row gap"><button class="btn small ghost" data-fill="auto">${icon('sparkles', 'icon-svg i14')} Auto-suggest</button><button class="btn small ghost" data-fill="copy">${lucide('copy', 'icon-svg i14')} Copy from last month</button></div>
    <form class="form" id="bp"><div id="bp-rows"></div><div class="row between" style="margin-top:1rem"><p class="flabel" style="margin:0">Add categories</p>
      <span class="row" style="gap:.25rem"><button type="button" class="btn ghost small" data-newcat>${icon('plus', 'icon-svg i14')} New category</button><a class="btn ghost small" href="#/money/settings" data-manage>${icon('sliders', 'icon-svg i14')} Manage</a></span></div>
    <div class="new-cat" id="bp-new" hidden><div class="row gap"><input class="search" id="bp-nn" placeholder="e.g. Pets, Gifts, Fuel" maxlength="40" style="flex:1 1 0;width:auto"><button type="button" class="btn ghost small" data-nc-cancel>Cancel</button><button type="button" class="btn small" data-nc-add>Add</button></div></div>
    <div class="chip-wrap" id="bp-chips"></div>
    <div class="row between" style="margin:1rem 0 .5rem"><span class="muted">Total</span><b id="bp-total"></b></div><button class="btn full">Save budget</button></form>`, { onMount(el, close) {
    const draw = () => {
      const keys = Object.keys(rows);
      el.querySelector('#bp-rows').innerHTML = keys.length ? keys.map(c => `<div class="plan-row">${catBadge(c, 'Expense', 'sm')}<span class="grow">${esc(c)}${avg[c] ? `<span class="xs muted" style="display:block">avg ${inr(avg[c])}</span>` : ''}</span>
        <input data-c="${esc(c)}" type="number" min="0" step="any" value="${rows[c] || ''}" placeholder="0"><button type="button" class="mini" data-rm="${esc(c)}" aria-label="Remove">${lucide('trash-2')}</button></div>`).join('')
        : '<p class="hint">No categories yet. Tap one below to start.</p>';
      el.querySelector('#bp-chips').innerHTML = cats.filter(c => !(c in rows)).map(c => `<button type="button" class="chip" data-add="${esc(c)}">${icon('plus', 'icon-svg i12')} ${esc(c)}</button>`).join('');
      total();
    };
    const total = () => { el.querySelector('#bp-total').textContent = inr(Object.values(rows).reduce((s, v) => s + (Number(v) || 0), 0), { full: true }); };
    draw();
    el.addEventListener('input', e => { if (e.target.dataset.c) { rows[e.target.dataset.c] = e.target.value; total(); } });
    el.addEventListener('click', e => {
      const k = e.target.closest('[data-fill]')?.dataset.fill;
      if (k) { cats.forEach(c => { const v = k === 'auto' ? Math.round((avg[c] || 0) / 100) * 100 : Number(prev[c]); if (v) rows[c] = v; }); draw(); }
      const ad = e.target.closest('[data-add]')?.dataset.add; if (ad) { rows[ad] = Math.round((avg[ad] || 0) / 100) * 100 || ''; draw(); el.querySelector(`[data-c="${CSS.escape(ad)}"]`)?.focus(); }
      const rm = e.target.closest('[data-rm]')?.dataset.rm; if (rm) { delete rows[rm]; draw(); }
      if (e.target.closest('[data-newcat]')) { el.querySelector('#bp-new').hidden = false; el.querySelector('#bp-nn').focus(); }
      if (e.target.closest('[data-nc-cancel]')) el.querySelector('#bp-new').hidden = true;
      if (e.target.closest('[data-nc-add]')) addNew();
      if (e.target.closest('[data-manage]')) close();
    });
    const addNew = () => {
      const name = el.querySelector('#bp-nn').value.trim(); if (!name) return;
      const ex = S.categories('expense').find(c => c.name.toLowerCase() === name.toLowerCase());
      if (!ex) { S.add('Categories', { id: S.newId('Categories'), kind: 'expense', name, exempt: false, hidden: false, custom: true, sort_order: 100 + S.categories('expense').length }); cats.push(name); }
      rows[ex?.name || name] = ''; el.querySelector('#bp-nn').value = ''; el.querySelector('#bp-new').hidden = true; draw(); toast(ex ? `${ex.name} added to the plan` : `Category “${name}” created`);
      el.querySelector(`[data-c="${CSS.escape(ex?.name || name)}"]`)?.focus();
    };
    el.querySelector('#bp-nn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addNew(); } });
    el.querySelector('#bp').onsubmit = e => {
      e.preventDefault();
      const existing = S.all('Budgets').filter(b => b.month === m);
      existing.forEach(b => { if (!(Number(rows[b.category]) > 0)) S.remove('Budgets', b.id); });
      Object.entries(rows).forEach(([c, v]) => { v = Number(v) || 0; if (!v) return; const row = existing.find(b => b.category === c);
        if (row) { if (Number(row.amount) !== v) S.update('Budgets', row.id, { amount: v }); } else S.add('Budgets', { month: m, category: c, amount: v }); });
      close(); toast('Budget saved');
    };
  } });
}

// ── Insights ────────────────────────────────────────────────────────
/** Short observations shown one at a time, like FinBoom's insight cards. */
function insightList(t, left, exp, spends) {
  const out = [];
  if (t.income) out.push(left >= 0
    ? { tone: 'blue', icon: 'bulb', html: `<b>${inr(left)} (${pct(left / t.income)}) of income is left over.</b> That's income minus spending and investments, so it's still in your accounts or went somewhere not logged yet. If you invested it, pick "Investment" as the category.` }
    : { tone: 'red', icon: 'alert', html: `<b>You spent and invested ${inr(-left)} more than you earned.</b> Check for big one-off costs or income that wasn't logged.` });
  if (t.income) { const r = t.invested / t.income; out.push(r >= 0.2
    ? { tone: 'green', icon: 'bulb', html: `<b>${pct(r)} invested this period.</b> Keep it consistent and let compounding do the rest.` }
    : { tone: 'amber', icon: 'bulb', html: `<b>Only ${pct(r)} of income was invested.</b> Aim for 20% or more; an automatic SIP right after payday makes it easy.` }); }
  if (exp.length && t.spending) { const [c, v] = exp[0]; if (v / t.spending >= 0.4) out.push({ tone: 'amber', icon: 'alert', html: `<b>${esc(c)} is ${pct(v / t.spending)} of your spending.</b> Tap to see every ${esc(c)} entry.`, go: `#/money?type=Expense&category=${encodeURIComponent(c)}` }); }
  const big = [...spends].sort((a, b) => b.amount - a.amount)[0];
  if (big && t.spending && big.amount / t.spending >= 0.25) out.push({ tone: 'blue', icon: 'bulb', html: `<b>One expense made up ${pct(big.amount / t.spending)} of spending:</b> ${esc(big.description || C.categoryOf(big))}, ${inr(big.amount)}.` });
  return out;
}
function periodRange() {
  const m = C.ym();
  switch (state.period) {
    case 'Last Mo': { const p = C.addMonths(m, -1); return [C.monthStart(p), `${p}-31`, 1, monthLabel(p)]; }
    case '12M': return [C.monthStart(C.addMonths(m, -11)), C.today(), 12, 'Last 12 months'];
    case 'YTD': return [`${m.slice(0, 4)}-01-01`, C.today(), Number(m.slice(5)), `Year to date ${m.slice(0, 4)}`];
    case 'Custom': { const f = state.from || C.monthStart(m), t = state.to || C.today();
      const n = Math.max(1, (Number(t.slice(0, 4)) - Number(f.slice(0, 4))) * 12 + Number(t.slice(5, 7)) - Number(f.slice(5, 7)) + 1); return [f, t, n, `${niceDate(f)} – ${niceDate(t)}`]; }
    default: if (state.period.startsWith('M:')) { const p = state.period.slice(2); return [C.monthStart(p), C.monthRange(p)[1], 1, monthLabel(p)]; }
      return [C.monthStart(m), C.today(), 1, monthLabel(m)];
  }
}
function insights(root) {
  const [from, to, n, label] = periodRange();
  const inAcc = x => !state.iAccs || state.iAccs.has(x.account_id) || state.iAccs.has(x.to_account_id);
  const inCat = x => !state.iCats || x.type === 'Transfer' || state.iCats.has(C.categoryOf(x));
  const txs = C.txInRange(from, to).filter(inAcc).filter(inCat), t = C.totals(txs);
  const trend = Array.from({ length: 6 }, (_, i) => C.addMonths(C.ym(), i - 5)).map(m => ({ label: new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
    value: C.totals(C.txInRange(...C.monthRange(m)).filter(inAcc).filter(inCat)).spending, m }));
  const exp = C.spendByCategory(txs), inc = C.incomeByCategory(txs.filter(x => x.type === 'Income'));
  const exE = new Set(S.categories('expense').filter(c => c.exempt).map(c => c.name));
  const spends = txs.filter(x => x.type === 'Expense' && !exE.has(C.categoryOf(x)));
  const rec = spends.filter(x => x.source === 'Recurring').reduce((s, x) => s + Number(x.amount), 0);
  const biggest = [...spends].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const life = C.spendByCategory(S.all('Transactions').filter(x => !x.exclude_reports));
  const left = t.income - t.spending - t.invested;
  const lastExp = [...S.all('Transactions')].filter(x => x.type === 'Expense').sort((a, b) => b.date.localeCompare(a.date))[0];
  const recEntries = S.all('Recurring').filter(r => r.active && r.type === 'Expense' && r.category !== 'Investment');
  root.innerHTML = `<h1>Money insights</h1><p class="muted">${esc(label)}${lastExp ? ' · last expense ' + niceDate(lastExp.date) : ''}</p>${subnav('insights')}
  <div class="filter-row ins-filters">
    <button class="pill-btn" data-iperiod>${lucide('calendar', 'icon-svg i14')} <span class="truncate">${esc({ Month: 'This Month', 'Last Mo': 'Last Month', '12M': 'Last 12 Months', YTD: 'Year to Date', Custom: 'Custom' }[state.period] || label)}</span> ${icon('chev', 'icon-svg i12')}</button>
    <button class="pill-btn ${state.iAccs ? 'on' : ''}" data-iaccs>${icon('money', 'icon-svg i14')} <span class="truncate">${state.iAccs ? `${state.iAccs.size} account${state.iAccs.size === 1 ? '' : 's'}` : 'All accounts'}</span> ${icon('chev', 'icon-svg i12')}</button>
    <button class="pill-btn ${state.iCats ? 'on' : ''}" data-icats>${lucide('tag', 'icon-svg i14')} <span class="truncate">${state.iCats ? `${state.iCats.size} categor${state.iCats.size === 1 ? 'y' : 'ies'}` : 'All categories'}</span> ${icon('chev', 'icon-svg i12')}</button></div>
  ${state.period === 'Custom' ? `<div class="grid2 form"><label>From<input type="date" id="cf" value="${state.from || C.monthStart(C.ym())}"></label><label>To<input type="date" id="ct" value="${state.to || C.today()}"></label></div>` : ''}
  <div class="mi-stats">
    <div class="mi-stat"><span class="mi-ic pos-bg">${icon('trendup', 'icon-svg i18')}</span><div><span class="xs muted">Total Income</span><b class="pos">${inr(t.income)}</b><span class="xs muted">${inr(t.income / n)}/mo</span></div></div>
    <div class="mi-stat"><span class="mi-ic neg-bg">${icon('trenddown', 'icon-svg i18')}</span><div><span class="xs muted">Total Expenses</span><b class="neg">${inr(t.spending)}</b><span class="xs muted">${inr(t.spending / n)}/mo</span></div></div>
    <div class="mi-stat"><span class="mi-ic blue-bg">${lucide('briefcase', 'icon-svg i18')}</span><div><span class="xs muted">Total Invested</span><b class="blue">${inr(t.invested)}</b><span class="xs muted">${inr(t.invested / n)}/mo · ${pct(t.income ? t.invested / t.income : 0)} of income</span></div></div></div>
  ${(() => { const ins = insightList(t, left, exp, spends); const hidden = sessionStorage.getItem('mm_ins_x_' + from + to); if (!ins.length || hidden) return '';
    const k = (state.insIdx || 0) % ins.length, it = ins[k];
    return `<div class="ins-stack ${ins.length > 1 ? 'more' : ''}"><section class="insight-card tone-${it.tone}" data-ins-go="${esc(it.go || '')}"><span class="ins-ic">${icon(it.icon, 'icon-svg i16')}</span><p class="grow">${it.html}</p>
      <span class="ins-act">${ins.length > 1 ? `<button class="mini" data-insn aria-label="Next insight">${icon('chevr', 'icon-svg i14')}</button>` : ''}<button class="mini" data-insx aria-label="Dismiss">${icon('x', 'icon-svg i14')}</button></span></section></div>`; })()}
  <section class="card"><div class="row between"><span class="label">Spending · last 6 months</span><span class="xs muted">tap a bar</span></div>${barChart(trend, { h: 150, color: 'var(--neg)' })}</section>
  <section class="card"><p class="eyebrow">Expenses by category · % of expenses</p>
    ${exp.length ? `<p class="mid">${inr(t.spending)}</p>${exp.map(([c, v], i) => `<div class="cat-line" data-cat="${esc(c)}"><div class="kv small" style="margin-top:.5rem"><span class="row" style="gap:.5rem">${catBadge(c, 'Expense', 'sm')} ${esc(c)}</span><span><b>${pct(v / t.spending)}</b> ${inr(v)} ${icon('chevr', 'icon-svg i12 muted')}</span></div>${bar(v / t.spending, PALETTE[i % PALETTE.length], `${c}: ${inr(v)} · ${pct(v / t.spending)}`)}</div>`).join('')}` : '<p class="muted">No spending in this period.</p>'}</section>
  <section class="card"><p class="eyebrow">Income by category · % of income</p>
    ${inc.length ? inc.map(([c, v]) => `<div class="cat-line" data-cat="${esc(c)}"><div class="kv small"><span class="row" style="gap:.5rem">${catBadge(c, 'Income', 'sm')} ${esc(c)}</span><span><b>${pct(t.income ? v / t.income : 0)}</b> ${inr(v)} ${icon('chevr', 'icon-svg i12 muted')}</span></div>${bar(t.income ? v / t.income : 0, 'var(--pos)', `${c}: ${inr(v)}`)}</div>`).join('') : '<p class="muted">No income in this period.</p>'}</section>
  <section class="card"><p class="eyebrow">Recurring vs one-off</p><p class="hint">Recurring counts spends you added from recurring entries (Source = Recurring).</p>
    <div class="split"><span style="flex:${rec};background:#3b6fe0" data-tip="Recurring: ${inr(rec)}"></span><span style="flex:${Math.max(0, t.spending - rec)};background:var(--muted)" data-tip="One-off: ${inr(t.spending - rec)}"></span></div>
    <div class="stat-grid"><div><b>${inr(rec)}</b><span class="small muted"> ${pct(t.spending ? rec / t.spending : 0)} recurring · ${inr(rec / n)}/mo</span></div>
      <div><b>${inr(t.spending - rec)}</b><span class="small muted"> ${pct(t.spending ? (t.spending - rec) / t.spending : 0)} one-off</span></div></div>
    ${recEntries.length ? `<p class="eyebrow pad">From your recurring entries</p>${recEntries.map(r => `<div class="kv small"><span>${esc(r.description)} <span class="muted">· ${esc(r.category)}</span></span><span>${inr(r.amount, { full: true })}</span></div>`).join('')}` : ''}</section>
  <section class="card"><p class="eyebrow">Biggest single expenses</p>${biggest.length ? `<ul class="list">${biggest.map((x, i) => `<li data-tx="${x.id}"><span class="qi">${i + 1}</span><div class="grow"><b>${esc(x.description || C.categoryOf(x))}</b><span class="muted small">${esc(C.categoryOf(x))} · ${niceDate(x.date)}</span></div><b>${inr(x.amount, { full: true })}</b></li>`).join('')}</ul>` : '<p class="muted">None.</p>'}</section>
  <details class="card"><summary><b>Lifetime totals</b> <span class="muted small">Everything since you started, by category</span></summary>
    ${life.map(([c, v]) => `<div class="kv small"><span>${esc(c)}</span><span>${inr(v)}</span></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</details>`;
  root.onchange = null;
  root.onclick = e => {
    const pb = e.target.closest('[data-iperiod]');
    if (pb) return menu(pb, [...[['Month', 'This Month'], ['Last Mo', 'Last Month'], ['12M', 'Last 12 Months'], ['YTD', 'Year to Date'], ['Custom', 'Custom…']].map(([k, l]) => ({ label: l, icon: state.period === k ? icon('check') : '<span style="width:1rem"></span>', onClick: () => { state.period = k; insights(root); } })),
      '-', ...[2, 3, 4, 5, 6, 7].map(i => C.addMonths(C.ym(), -i)).map(mm => ({ label: monthLabel(mm), icon: state.period === 'M:' + mm ? icon('check') : '<span style="width:1rem"></span>', onClick: () => { state.period = 'M:' + mm; insights(root); } }))]);
    const ab = e.target.closest('[data-iaccs]');
    if (ab) { const accs = S.all('Accounts').filter(a => a.status !== 'closed' && !a.archived);
      return checklist(ab, 'Accounts', accs.map(a => ({ value: a.id, label: a.name, icon: `<span>${accGlyph(a, ACC_EMOJI[a.type])}</span>`, note: a.type })), state.iAccs, v => { state.iAccs = v; insights(root); }); }
    const cb = e.target.closest('[data-icats]');
    if (cb) return checklist(cb, 'Categories', [{ group: 'Expense' }, ...S.categories('expense').filter(c => !c.hidden).map(c => ({ value: c.name, label: c.name, icon: catBadge(c.name, 'Expense', 'sm') })),
      { group: 'Income' }, ...S.categories('income').filter(c => !c.hidden).map(c => ({ value: c.name, label: c.name, icon: catBadge(c.name, 'Income', 'sm') }))], state.iCats, v => { state.iCats = v; insights(root); });
    if (e.target.closest('[data-insx]')) { sessionStorage.setItem('mm_ins_x_' + from + to, '1'); return insights(root); }
    if (e.target.closest('[data-insn]')) { state.insIdx = (state.insIdx || 0) + 1; return insights(root); }
    const ig = e.target.closest('[data-ins-go]'); if (ig) { const g = ig.dataset.insGo; nav(g ? g : `#/money?type=All&category=&from=${from}&to=${to}`); return; }
    const cat = e.target.closest('[data-cat]')?.dataset.cat;
    if (cat) { const list = txs.filter(x => C.categoryOf(x) === cat).sort((a, b) => b.date.localeCompare(a.date)), sum = list.reduce((s, x) => s + Number(x.amount), 0);
      return sheet(cat, `<p class="muted small">${esc(label)} · ${list.length} entr${list.length === 1 ? 'y' : 'ies'} · <b>${inr(sum, { full: true })}</b></p>
        <section class="card p0">${list.map(x => `<div class="tx-row" data-tx="${x.id}"><div class="grow"><div class="truncate">${esc(x.description || cat)}</div><span class="xs muted">${niceDate(x.date)}${x.account_id ? ' · ' + esc(S.get('Accounts', x.account_id)?.name || '') : ''}</span></div><b>${inr(x.amount, { full: true })}</b></div>`).join('')}</section>`,
        { onMount(el, close) { el.onclick = ev => { const id = ev.target.closest('[data-tx]')?.dataset.tx; if (id) { close(); setTimeout(() => openTxForm(S.get('Transactions', id)), 260); } }; } }); }
    const tx = e.target.closest('[data-tx]')?.dataset.tx; if (tx) openTxForm(S.get('Transactions', tx));
  };
  root.querySelector('#cf')?.addEventListener('change', e => { state.from = e.target.value; insights(root); });
  root.querySelector('#ct')?.addEventListener('change', e => { state.to = e.target.value; insights(root); });
}

// ── Recurring ───────────────────────────────────────────────────────
export function openRecurringForm(existing = null, preset = {}) {
  const r = existing || { type: preset.type || 'Expense', description: preset.description || '', category: preset.category || '', amount: preset.amount || '',
    account_id: preset.account_id || '', frequency: 'Monthly', start_date: preset.date || C.today(), end_date: '', active: true, asset_id: '', tags: '', notes: '' };
  const accounts = C.activeAccounts().map(a => [a.id, a.name]);
  const holdings = C.activeAssets().filter(a => ['PPF', 'EPF / VPF', 'NPS', 'SSY', 'Recurring Deposit', 'Equity Mutual Fund', 'Debt Mutual Fund'].includes(a.asset_type)).map(a => [a.id, a.name]);
  sheet(existing ? 'Edit recurring entry' : 'New recurring entry', `<form id="rf" class="form">
    <div class="seg">${['Expense', 'Income'].map(x => `<label><input type="radio" name="type" value="${x}" ${r.type === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div>
    <div class="grid2"><label>Amount<input name="amount" type="number" step="any" value="${esc(r.amount)}" required></label>
      <label>Frequency<select name="frequency">${options(FREQUENCIES, r.frequency)}</select></label></div>
    <label>Description<input name="description" value="${esc(r.description)}" required placeholder="e.g. Rent, Salary, Netflix"></label>
    <p class="flabel">Category</p><button type="button" class="picker" id="rf-catb"></button><input type="hidden" name="category" value="${esc(r.category)}">
    <label>Account (optional)<select name="account_id">${options(accounts, r.account_id, { blank: 'None' })}</select></label>
    <div class="grid2"><label>Start date (first due)<input name="start_date" type="date" value="${esc(r.start_date)}" required></label>
      <label>End date (optional)<input name="end_date" type="date" value="${esc(r.end_date)}"></label></div>
    <label id="rf-hold">Adds to holding (Investment only)<select name="asset_id">${options(holdings, r.asset_id, { blank: 'None' })}</select></label>
    <div class="row gap">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : ''}<button class="btn grow">Save</button></div></form>`, { onMount(el, close) {
    const f = el.querySelector('#rf'), btn = el.querySelector('#rf-catb');
    const kind = () => f.type.value === 'Income' ? 'income' : 'expense';
    const fill = () => {             // the chosen category stays chosen (the old dropdown snapped back to the first one)
      const v = f.category.value;
      btn.innerHTML = v ? `<span class="row" style="gap:.5rem">${catBadge(v, f.type.value, 'sm')}${esc(v)}</span>${icon('chev', 'icon-svg i16 muted')}` : `<span class="muted">Choose…</span>${icon('chev', 'icon-svg i16 muted')}`;
      el.querySelector('#rf-hold').hidden = !(f.type.value === 'Expense' && v === 'Investment'); };
    fill();
    btn.onclick = () => pickCategory(kind(), f.category.value, name => { f.category.value = name; fill(); });
    f.onchange = e => { if (e.target.name === 'type') { f.category.value = ''; fill(); } };
    f.onsubmit = e => { e.preventDefault(); const d = formData(f); d.amount = Number(d.amount);
      if (!d.category) return toast('Choose a category', 'err');
      if (d.category !== 'Investment') d.asset_id = '';
      if (existing) S.update('Recurring', existing.id, d);
      else S.add('Recurring', { ...d, active: true, last_generated: preset.generatedThrough || '' });
      close(); toast('Saved'); };
    el.querySelector('#del')?.addEventListener('click', async () => { if (await confirmBox('Delete this recurring entry? Entries already added stay.')) { S.remove('Recurring', existing.id); close(); } });
  } });
}

function recurring(root) {
  const list = S.all('Recurring');
  const mIn = list.filter(r => r.active && r.type === 'Income').reduce((s, r) => s + C.monthlyEquivalent(r), 0);
  const mOut = list.filter(r => r.active && r.type === 'Expense').reduce((s, r) => s + C.monthlyEquivalent(r), 0);
  root.innerHTML = `<h1>Recurring payments</h1><p class="muted">Rent, salary and bills that repeat. You confirm each one when it's due.</p>${subnav('recurring')}${dueBanner()}
  <section class="card stat-grid"><div><p class="eyebrow">Monthly in</p><p class="mid pos">${inr(mIn)}</p></div><div><p class="eyebrow">Monthly out</p><p class="mid neg">${inr(mOut)}</p></div>
    <div><p class="eyebrow">Active</p><p class="mid">${list.filter(r => r.active).length} of ${list.length}</p></div></section>
  ${list.length ? `<section class="card flush"><ul class="list">${list.map(r => { const nx = C.nextDue(r), due = C.dueDates(r).length;
    return `<li data-rec="${r.id}"><span class="qi ${r.type === 'Income' ? 'pos' : 'neg'}">↻</span><div class="grow ${r.active ? '' : 'muted'}"><b>${esc(r.description)}</b>
      <span class="muted small">${esc(r.frequency)} · ${esc(r.category)}${r.active ? (due ? ` · <span class="neg">${due} due</span>` : nx ? ' · next ' + niceDate(nx) : '') : ' · paused'}</span></div>
      <div style="text-align:right"><b>${inr(r.amount, { full: true })}</b><button class="link small" data-toggle="${r.id}" style="display:block;margin-left:auto">${r.active ? 'Pause' : 'Resume'}</button></div></li>`; }).join('')}</ul></section>`
    : `<section class="card center"><p class="muted">No recurring entries yet. Add rent, salary or a subscription once, then confirm it each time it falls due.</p></section>`}
  <button class="btn full" data-add>+ Add recurring entry</button>`;
  root.onclick = e => {
    const t = e.target.dataset.toggle;
    if (t) { e.stopPropagation(); const r = S.get('Recurring', t); S.update('Recurring', t, { active: !r.active }); return; }
    if (e.target.closest('[data-review]')) return reviewRecurring();
    if (e.target.closest('[data-add]')) return openRecurringForm();
    const id = e.target.closest('[data-rec]')?.dataset.rec; if (id) openRecurringForm(S.get('Recurring', id));
  };
}
