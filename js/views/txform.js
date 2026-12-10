// Add / edit an expense, income or transfer.
import * as S from '../store.js';
import { today, categoryOf } from '../calc.js';
import { sheet, esc, options, formData, toast, confirmBox } from '../ui.js';

export function openTxForm(existing = null, defaults = {}) {
  const t = existing || { type: defaults.type || 'Expense', date: today(), amount: '', account_id: defaults.account_id || (S.all('Accounts').find(a => a.is_default && !a.archived) || S.all('Accounts').find(a => !a.archived))?.id || '',
    to_account_id: '', category: '', description: '', tags: '', notes: '', source: 'One-off' };
  const accounts = S.all('Accounts').filter(a => !a.archived || a.id === t.account_id).map(a => [a.id, a.name]);
  const body = `<form id="txf" class="form" autocomplete="off">
    <div class="seg" role="radiogroup" aria-label="Type">
      ${['Expense', 'Income', 'Transfer'].map(x => `<label><input type="radio" name="type" value="${x}" ${t.type === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}
    </div>
    <label class="amount-field"><span>₹</span><input name="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0" value="${esc(t.amount)}" required aria-label="Amount"></label>
    <div class="grid2">
      <label>Date<input name="date" type="date" value="${esc(t.date)}" required></label>
      <label><span id="acc-label">${t.type === 'Transfer' ? 'From account' : 'Account'}</span>
        <select name="account_id">${options(accounts, t.account_id, { blank: accounts.length ? 'None' : 'No accounts yet' })}</select></label>
    </div>
    <label id="to-wrap" ${t.type === 'Transfer' ? '' : 'hidden'}>To account<select name="to_account_id">${options(accounts, t.to_account_id, { blank: 'Choose' })}</select></label>
    <label>Category<select name="category" id="cat-sel"></select></label>
    <label>Description<input name="description" value="${esc(t.description)}" placeholder="e.g. Swiggy, salary, rent"></label>
    <div class="grid2">
      <label>Tags<input name="tags" value="${esc(t.tags)}" placeholder="comma separated"></label>
      <label>Entry<select name="source">${options(['One-off', 'Recurring'], t.source || 'One-off')}</select></label>
    </div>
    <label>Note<input name="notes" value="${esc(t.notes)}"></label>
    <label class="check"><input type="checkbox" name="exclude_reports" ${t.exclude_reports ? 'checked' : ''}> Leave out of reports <span class="hint">(still changes the account balance)</span></label>
    ${existing ? '' : '<label class="check" id="rec-wrap"><input type="checkbox" name="make_recurring"> Set as recurring</label>'}
    <p class="hint" id="rule-hint"></p>
    <div class="row gap">
      ${existing ? '<button type="button" class="btn danger ghost" id="del">Delete</button>' : '<button type="submit" class="btn ghost grow" data-next>Save &amp; next</button>'}
      <button type="submit" class="btn grow">Save</button>
    </div></form>`;
  sheet(existing ? 'Edit entry' : 'Add entry', body, { onMount(el, close) {
    const f = el.querySelector('#txf');
    const catSel = f.querySelector('#cat-sel');
    const fillCats = () => {
      const type = f.type.value;
      const kind = type === 'Income' ? 'income' : 'expense';
      const list = S.categories(kind).filter(c => !c.hidden || c.name === t.category).map(c => c.name);
      catSel.innerHTML = options(list, t.category, { blank: type === 'Transfer' ? 'None (transfer)' : 'Auto (from rules)' });
      el.querySelector('#to-wrap').hidden = type !== 'Transfer';
      el.querySelector('#acc-label').textContent = type === 'Transfer' ? 'From account' : 'Account';
    };
    const hint = () => {
      const c = !catSel.value && f.description.value ? categoryOf({ type: f.type.value, description: f.description.value }) : '';
      el.querySelector('#rule-hint').textContent = c && c !== 'Uncategorised' ? `Will be filed under ${c} (from your rules)` : '';
    };
    fillCats(); hint();
    f.addEventListener('change', e => { if (e.target.name === 'type') { t.category = ''; fillCats(); } hint(); });
    f.description.addEventListener('input', hint);
    setTimeout(() => f.amount.focus(), 250);
    let next = false;
    f.querySelector('[data-next]')?.addEventListener('click', () => { next = true; });
    f.onsubmit = e => {
      e.preventDefault();
      const d = formData(f);
      d.amount = Number(d.amount);
      if (!(d.amount > 0)) { toast('Enter an amount', 'err'); next = false; return; }
      if (d.type === 'Transfer' && (!d.account_id || !d.to_account_id || d.account_id === d.to_account_id)) { toast('Pick two different accounts', 'err'); next = false; return; }
      if (d.type !== 'Transfer') d.to_account_id = '';
      const makeRec = d.make_recurring; delete d.make_recurring;
      if (makeRec && d.type !== 'Transfer') d.source = 'Recurring';
      if (existing) S.update('Transactions', existing.id, d); else S.add('Transactions', d);
      if (makeRec && d.type !== 'Transfer') { close(); setTimeout(() => import('./money.js').then(m => m.openRecurringForm(null, { ...d, category: d.category || categoryOf(d), generatedThrough: d.date })), 280); return; }
      toast('Saved');
      close();
      if (next) setTimeout(() => openTxForm(null, { type: d.type, account_id: d.account_id }), 280);
    };
    el.querySelector('#del')?.addEventListener('click', async () => {
      if (await confirmBox('This entry will be deleted from your sheet.')) { S.remove('Transactions', existing.id); close(); toast('Deleted'); }
    });
  } });
}
