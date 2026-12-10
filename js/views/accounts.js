// Accounts: banks, cards, cash, wallets, brokers — balance = opening + entries since "balance as of".
import * as S from '../store.js';
import * as C from '../calc.js';
import { ACCOUNT_TYPES } from '../schema.js';
import { inr, esc, sheet, options, formData, toast, confirmBox, niceDate } from '../ui.js';

const ICON = { 'Bank account': '🏦', 'Credit card': '💳', 'Cash': '💵', 'Wallet': '📱', 'Broker': '📈', 'Other': '📦' };

export function openAccountForm(existing = null) {
  const a = existing || { type: 'Bank account', name: '', bank: '', last4: '', opening_balance: '', balance_as_of: C.today(), emergency_fund: false, exclude_allocation: false, notes: '' };
  sheet(existing ? 'Edit account' : 'Add account', `<form id="acf" class="form">
    <div class="type-grid">${ACCOUNT_TYPES.map(t => `<label><input type="radio" name="type" value="${t}" ${a.type === t ? 'checked' : ''}><span>${ICON[t]}<br>${t}</span></label>`).join('')}</div>
    <label>Name<input name="name" value="${esc(a.name)}" required placeholder="e.g. HDFC Savings"></label>
    <div class="grid2"><label>Bank / provider<input name="bank" value="${esc(a.bank)}"></label><label>Last 4 digits<input name="last4" value="${esc(a.last4)}" inputmode="numeric" maxlength="4"></label></div>
    <div class="grid2"><label>Opening balance<input name="opening_balance" type="number" step="0.01" value="${esc(a.opening_balance)}" placeholder="0"></label>
      <label>Balance as of<input name="balance_as_of" type="date" value="${esc(a.balance_as_of)}"></label></div>
    <p class="hint">Entries dated on or after this date change the balance. For a credit card, enter what you owe as a negative number.</p>
    <label id="cl-wrap" ${a.type === 'Credit card' ? '' : 'hidden'}>Total credit limit (optional)<input name="credit_limit" type="number" step="any" value="${esc(a.credit_limit)}"></label>
    <label class="check"><input type="checkbox" name="is_default" ${a.is_default ? 'checked' : ''}> Default account for new entries</label>
    <label class="check"><input type="checkbox" name="emergency_fund" ${a.emergency_fund ? 'checked' : ''}> Part of emergency fund</label>
    <label class="check"><input type="checkbox" name="exclude_allocation" ${a.exclude_allocation ? 'checked' : ''}> Exclude from allocation</label>
    <label>Note<input name="notes" value="${esc(a.notes)}"></label>
    ${existing ? '<button type="button" class="btn ghost full" id="adj">Adjust balance</button>' : ''}
    <div class="row gap">${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button><button type="button" class="btn ghost" id="arch">' + (a.archived ? 'Unarchive' : 'Archive') + '</button>' : ''}<button class="btn grow">Save</button></div>
  </form>`, { onMount(el, close) {
    const f = el.querySelector('#acf');
    f.addEventListener('change', ev => { if (ev.target.name === 'type') el.querySelector('#cl-wrap').hidden = f.type.value !== 'Credit card'; });
    el.querySelector('#adj')?.addEventListener('click', () => { close(); setTimeout(() => adjust(existing), 260); });
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f);
      d.opening_balance = Number(d.opening_balance) || 0; d.currency = 'INR'; d.credit_limit = d.credit_limit ? Number(d.credit_limit) : '';
      if (d.is_default) S.all('Accounts').filter(x => x.is_default && x.id !== existing?.id).forEach(x => S.update('Accounts', x.id, { is_default: false }));
      if (existing) S.update('Accounts', existing.id, d); else S.add('Accounts', { ...d, archived: false });
      toast('Saved'); close();
    };
    el.querySelector('#arch')?.addEventListener('click', () => { S.update('Accounts', existing.id, { archived: !existing.archived }); close(); });
    el.querySelector('#del')?.addEventListener('click', async () => {
      const used = S.all('Transactions').filter(t => t.account_id === existing.id || t.to_account_id === existing.id).length;
      if (await confirmBox(used ? `${used} entries use this account. They will stay, but without an account. Archive instead if you just stopped using it.` : 'Delete this account?')) {
        S.remove('Accounts', existing.id); close(); toast('Deleted');
      }
    });
  } });
}

function adjust(a) {
  sheet(`Adjust balance · ${a.name}`, `<form class="form" id="adjf"><p class="hint">Type what your bank shows now. The balance is set to that and new entries move it from there. Nothing you've entered is changed.</p>
    <label>Balance today<input name="bal" type="number" step="any" value="${Math.round(C.accountBalance(a) * 100) / 100}" required></label><button class="btn full">Set balance</button></form>`, { onMount(el, close) {
    el.querySelector('#adjf').onsubmit = e => {
      e.preventDefault();
      const target = Number(e.target.bal.value), d = C.today();
      const todayFlows = C.accountFlows({ ...a, balance_as_of: d, opening_balance: 0 }).balance;   // entries dated today
      S.update('Accounts', a.id, { opening_balance: target - todayFlows, balance_as_of: d });
      close(); toast('Balance updated');
    };
  } });
}

export function render(root, { query }) {
  const accs = S.all('Accounts');
  const groups = ACCOUNT_TYPES.map(t => [t, accs.filter(a => a.type === t && !a.archived)]).filter(([, l]) => l.length);
  const archived = accs.filter(a => a.archived);
  const total = accs.filter(a => !a.archived).reduce((s, a) => s + C.accountBalance(a), 0);
  root.innerHTML = `
  <div class="row between"><h1>Accounts</h1><button class="btn small" data-add>+ Add account</button></div>
  <p class="muted">Your banks, investments, cards and cash</p>
  ${accs.length ? `<section class="card"><p class="eyebrow">Total across accounts</p><p class="big ${total < 0 ? 'neg' : ''}">${inr(total)}</p></section>` : ''}
  ${groups.map(([t, list]) => `<p class="eyebrow pad">${ICON[t]} ${t}</p><section class="card flush"><ul class="list">${list.map(a => {
    const f = C.accountFlows(a);
    return `<li data-acc="${a.id}"><div class="grow"><b>${esc(a.name)}</b>${a.is_default ? ' <span class="tag">Default</span>' : ''}<span class="muted small">${esc([a.bank, a.last4 && '••' + a.last4].filter(Boolean).join(' · '))}${a.emergency_fund ? ' · emergency fund' : ''}${a.credit_limit ? ' · ' + inr(Number(a.credit_limit) + f.balance) + ' available' : ''}</span>
      <span class="muted small">In ${inr(f.inflow)} · Out ${inr(f.outflow)} since ${niceDate(a.balance_as_of)}</span></div>
      <b class="${f.balance < 0 ? 'neg' : ''}">${inr(f.balance, { full: true })}</b></li>`; }).join('')}</ul></section>`).join('')}
  ${!accs.length ? `<section class="card center"><p class="big-icon">🏦</p><b>No accounts yet</b><p class="muted">Add your banks and brokers to manage balances and transactions in one place.</p><button class="btn" data-add>Add your first account</button></section>` : ''}
  ${archived.length ? `<p class="eyebrow pad">Archived</p><section class="card flush"><ul class="list">${archived.map(a => `<li data-acc="${a.id}"><div class="grow muted">${esc(a.name)}</div><span class="muted">${inr(C.accountBalance(a))}</span></li>`).join('')}</ul></section>` : ''}`;
  root.onclick = e => {
    if (e.target.closest('[data-add]')) openAccountForm();
    const id = e.target.closest('[data-acc]')?.dataset.acc;
    if (id) openAccountForm(S.get('Accounts', id));
  };
  if (query.get('new')) { history.replaceState(null, '', '#/accounts'); openAccountForm(); }
}
