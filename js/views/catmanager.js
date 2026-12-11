// Manage categories: icon, colour, rename, hide, "don't count", reorder, merge, delete. Opens over the add-entry form so nothing is lost.
import * as S from '../store.js';
import { sheet, esc, toast, confirmBox, colorField, bindColorFields, pickIcon, menu } from '../ui.js';
import { icon } from '../icons.js';
import { catBadge, catStyle, lucide } from '../caticons.js';

const TYPE = k => k === 'income' ? 'Income' : 'Expense';
const uses = name => S.all('Transactions').filter(t => t.category === name).length;

/** List of categories for one kind (with a tab to switch). onDone() runs when it closes. */
export function openCatManager(kind = 'expense', onDone) {
  let k = kind;
  const draw = el => {
    const list = S.categories(k), counts = {}; S.all('Transactions').forEach(t => { counts[t.category] = (counts[t.category] || 0) + 1; });
    el.querySelector('.sheet-body').innerHTML = `
      <div class="row between" style="margin-bottom:.75rem"><div class="wseg">${['expense', 'income'].map(x => `<button data-k="${x}" class="${x === k ? 'on' : ''}">${x === 'expense' ? 'Expense' : 'Income'}</button>`).join('')}</div>
        <button class="btn small" data-new>${icon('plus', 'icon-svg i14')} New</button></div>
      <p class="xs muted" style="margin:0 0 .5rem">Tap a category to change its name, icon or colour. Use the arrows to reorder how they appear when you add an entry.</p>
      <div class="cm-list">${list.map((c, i) => `<div class="cm-row ${c.hidden ? 'off' : ''}" data-id="${c.id}">${catBadge(c.name, TYPE(k), 'md')}
        <div class="grow" style="min-width:0"><b class="truncate" style="display:block;font-weight:500">${esc(c.name)}</b><span class="xs muted">${counts[c.name] || 0} entr${counts[c.name] === 1 ? 'y' : 'ies'}${c.hidden ? ' · hidden' : ''}${c.exempt ? ' · not counted in totals' : ''}${c.custom ? ' · yours' : ''}</span></div>
        <button class="icon-btn sm" data-up="${c.id}" ${i ? '' : 'disabled'} aria-label="Move up">${lucide('chevron-up', 'icon-svg i16')}</button><button class="icon-btn sm" data-down="${c.id}" ${i < list.length - 1 ? '' : 'disabled'} aria-label="Move down">${lucide('chevron-down', 'icon-svg i16')}</button>
        <button class="icon-btn sm" data-eye="${c.id}" aria-label="${c.hidden ? 'Show' : 'Hide'}">${icon(c.hidden ? 'eyeoff' : 'eye', 'icon-svg i16')}</button></div>`).join('')}</div>`;
  };
  sheet('Manage categories', '', { onMount(el) {
    draw(el);
    el.querySelector('.sheet-body').onclick = e => {
      const t = e.target.closest('button');
      const sw = e.target.closest('[data-k]'); if (sw) { k = sw.dataset.k; return draw(el); }
      if (t?.hasAttribute('data-new')) return editCategory(null, k, () => draw(el));
      const mv = t?.dataset.up || t?.dataset.down;
      if (mv) { const list = S.categories(k), i = list.findIndex(c => c.id === mv), j = t.dataset.up ? i - 1 : i + 1; if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]]; S.bulk(() => list.forEach((c, n) => { if (c.sort_order !== n + 1) S.update('Categories', c.id, { sort_order: n + 1 }); })); return draw(el); }
      if (t?.dataset.eye) { const c = S.get('Categories', t.dataset.eye); S.update('Categories', c.id, { hidden: !c.hidden }); return draw(el); }
      const row = e.target.closest('[data-id]'); if (row) editCategory(S.get('Categories', row.dataset.id), k, () => draw(el));
    };
  } });
  window.addEventListener('mm:sheetclosed', function f() { if (!document.querySelector('.sheet-wrap .cm-list')) { removeEventListener('mm:sheetclosed', f); onDone?.(); } });
}

/** Add or edit one category. */
export function editCategory(cat, kind, onSaved) {
  const isNew = !cat; let ic = cat ? catStyle(cat.name, TYPE(kind))[0] : 'tag', col = cat ? catStyle(cat.name, TYPE(kind))[1] : '#3b82f6';
  const n = cat ? uses(cat.name) : 0;
  const preview = el => { el.querySelector('#ce-prev').innerHTML = `<span class="cat-badge lg" style="background:${col}">${lucide(ic, 'icon-svg')}</span>`; };
  sheet(isNew ? `New ${kind} category` : 'Edit category', `<form class="form" id="cef">
    <div class="row gap" style="align-items:center"><button type="button" id="ce-prev" class="ce-prev" aria-label="Change icon"></button>
      <label class="grow" style="margin:0">Name<input name="name" value="${esc(cat?.name || '')}" maxlength="40" required placeholder="e.g. Pets, Fuel, Gym"></label></div>
    <p class="flabel">Icon</p><button type="button" class="picker" id="ce-ic"><span>${lucide(ic, 'icon-svg i16')} <span id="ce-icn">${esc(ic.replace(/-/g, ' '))}</span></span>${icon('chev', 'icon-svg i16 muted')}</button>
    <p class="flabel">Colour</p>${colorField('color', col)}
    <div class="tog-card">
      <label class="switch"><span><b>${icon('eyeoff', 'icon-svg i14')} Hide from the picker</b><span class="hint">Old entries keep it; it just won't show when you add new ones.</span></span><input type="checkbox" class="toggle" name="hidden" ${cat?.hidden ? 'checked' : ''}></label>
      <label class="switch"><span><b>${lucide('circle-slash', 'icon-svg i14')} Don't count in ${kind} totals</b><span class="hint">For money that just moves — investments, card bills, transfers.</span></span><input type="checkbox" class="toggle" name="exempt" ${cat?.exempt ? 'checked' : ''}></label></div>
    ${!isNew ? `<p class="xs muted">${n} entr${n === 1 ? 'y uses' : 'ies use'} this category.${cat.custom ? '' : ' Built-in categories can be renamed, restyled or hidden.'}</p>` : ''}
    <div class="row gap" style="margin-top:.75rem">${!isNew ? `<button type="button" class="btn ghost" data-more aria-label="More">${icon('more')}</button>` : ''}<button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow">${isNew ? 'Add category' : 'Save'}</button></div></form>`,
  { onMount(el, close) {
    const f = el.querySelector('#cef'); preview(el);
    bindColorFields(el, hex => { col = hex; preview(el); });
    const chooseIcon = () => pickIcon({ current: ic, color: col }, name => { ic = name; el.querySelector('#ce-ic span').innerHTML = `${lucide(ic, 'icon-svg i16')} <span>${esc(ic.replace(/-/g, ' '))}</span>`; preview(el); });
    el.querySelector('#ce-ic').onclick = chooseIcon; el.querySelector('#ce-prev').onclick = chooseIcon;
    el.querySelector('[data-more]')?.addEventListener('click', e => menu(e.currentTarget, [
      { label: 'Merge into another…', icon: lucide('merge', 'icon-svg'), onClick: () => mergeCategory(cat, kind, () => { close(); onSaved?.(); }) },
      ...(!cat.custom ? [{ label: 'Reset icon & colour', icon: lucide('rotate-ccw', 'icon-svg'), onClick: () => { S.update('Categories', cat.id, { icon: '', color: '' }); close(); onSaved?.(); toast('Reset'); } }] : []),
      ...(cat.custom ? [{ label: 'Delete', icon: lucide('trash-2', 'icon-svg'), danger: true, onClick: () => deleteCategory(cat, kind, () => { close(); onSaved?.(); }) }] : [])]));
    f.onsubmit = e => {
      e.preventDefault();
      const name = f.name.value.trim(); if (!name) return;
      const clash = S.categories(kind).find(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== cat?.id);
      if (clash) return toast(`“${clash.name}” already exists — use Merge to combine them`, 'err');
      const d = { name, icon: ic, color: f.color.value, hidden: f.hidden.checked, exempt: f.exempt.checked };
      if (isNew) S.add('Categories', { ...d, kind, custom: true, sort_order: S.categories(kind).length + 1 });
      else S.bulk(() => { if (name !== cat.name) renameEverywhere(cat.name, name); S.update('Categories', cat.id, d); });
      close(); toast(isNew ? `“${name}” added` : 'Saved'); onSaved?.(name);
    };
  } });
}

/** Rename keeps every entry, budget, rule and recurring item pointing at the category. */
function renameEverywhere(from, to) {
  for (const tab of ['Transactions', 'Recurring', 'Budgets', 'Rules']) S.all(tab).filter(r => r.category === from).forEach(r => S.update(tab, r.id, { category: to }));
}

function mergeCategory(cat, kind, done) {
  const others = S.categories(kind).filter(c => c.id !== cat.id);
  sheet(`Merge “${cat.name}”`, `<p class="hint" style="margin-top:0">All ${uses(cat.name)} entries, budgets and rules move to the category you pick. ${cat.custom ? `“${esc(cat.name)}” is then deleted.` : `“${esc(cat.name)}” is then hidden.`}</p>
    <div class="cm-list">${others.map(c => `<button class="cm-row" data-to="${esc(c.name)}">${catBadge(c.name, TYPE(kind))}<span class="grow" style="text-align:left">${esc(c.name)}</span></button>`).join('')}</div>`, { center: true, onMount(el, close) {
    el.querySelector('.cm-list').onclick = async e => { const to = e.target.closest('[data-to]')?.dataset.to; if (!to) return;
      if (!await confirmBox(`Move everything from “${cat.name}” to “${to}”?`, 'Merge')) return;
      S.bulk(() => { renameEverywhere(cat.name, to); cat.custom ? S.remove('Categories', cat.id) : S.update('Categories', cat.id, { hidden: true }); });
      close(); toast(`Merged into ${to}`); done(); };
  } });
}

async function deleteCategory(cat, kind, done) {
  const n = uses(cat.name);
  if (n) { toast(`${n} entries use it — merge it into another category instead`); return mergeCategory(cat, kind, done); }
  if (await confirmBox(`Delete “${cat.name}”?`)) { S.remove('Categories', cat.id); toast('Deleted'); done(); }
}
