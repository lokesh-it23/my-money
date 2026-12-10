// More: settings, categories, rules, data export, sign out.
import * as S from '../store.js';
import { esc, sheet, options, formData, toast, confirmBox } from '../ui.js';
import * as goals from './goals.js';
import * as essentials from './essentials.js';
import * as calculators from './calculators.js';

function categoriesSheet() {
  const draw = el => {
    const body = el.querySelector('.sheet-body');
    const kind = body.dataset.kind || 'expense';
    body.innerHTML = `<div class="seg small">${['expense', 'income'].map(k => `<button data-k="${k}" class="${k === kind ? 'on' : ''}">${k === 'expense' ? 'Expense' : 'Income'}</button>`).join('')}</div>
      <p class="hint">Hide categories you don't use. "Exempt" categories don't count in spending/income totals (e.g. Investment, Credit Card Payment).</p>
      <ul class="list">${S.categories(kind).map(c => `<li><div class="grow ${c.hidden ? 'muted' : ''}">${esc(c.name)}${c.custom ? ' <span class="tag">custom</span>' : ''}</div>
        <label class="check small"><input type="checkbox" data-ex="${c.id}" ${c.exempt ? 'checked' : ''}> Exempt</label>
        <button class="link small" data-hide="${c.id}">${c.hidden ? 'Show' : 'Hide'}</button>
        ${c.custom ? `<button class="link small neg" data-del="${c.id}">Delete</button>` : ''}</li>`).join('')}</ul>
      <form class="row gap" id="newcat"><input name="name" placeholder="New ${kind} category" required class="grow"><button class="btn small">Add</button></form>`;
    body.dataset.kind = kind;
    body.querySelector('#newcat').onsubmit = e => {
      e.preventDefault();
      const name = e.target.name.value.trim();
      if (S.categories().some(c => c.name.toLowerCase() === name.toLowerCase())) return toast('That category already exists', 'err');
      S.add('Categories', { kind, name, exempt: false, hidden: false, custom: true, sort_order: 100 + S.categories(kind).length });
      draw(el);
    };
  };
  sheet('Categories', '', { onMount(el) {
    draw(el);
    el.addEventListener('click', e => {
      const t = e.target, body = el.querySelector('.sheet-body');
      if (t.dataset.k) { body.dataset.kind = t.dataset.k; draw(el); }
      if (t.dataset.hide) { const c = S.get('Categories', t.dataset.hide); S.update('Categories', c.id, { hidden: !c.hidden }); draw(el); }
      if (t.dataset.del) { S.remove('Categories', t.dataset.del); draw(el); }
    });
    el.addEventListener('change', e => { if (e.target.dataset.ex) S.update('Categories', e.target.dataset.ex, { exempt: e.target.checked }); });
  } });
}

function rulesSheet() {
  const draw = el => {
    const cats = S.categories().filter(c => !c.hidden).map(c => c.name);
    el.querySelector('.sheet-body').innerHTML = `<p class="hint">When you leave Category empty, the first rule whose text appears in the description picks the category.</p>
      <ul class="list">${S.all('Rules').map(r => `<li><div class="grow">“${esc(r.contains)}” → <b>${esc(r.category)}</b></div><button class="link small neg" data-del="${r.id}">Delete</button></li>`).join('') || '<li class="muted">No rules yet</li>'}</ul>
      <form class="form" id="newrule"><div class="grid2"><label>Description contains<input name="contains" required placeholder="e.g. swiggy"></label>
      <label>Category<select name="category">${options(cats, '')}</select></label></div><button class="btn">Add rule</button></form>`;
    el.querySelector('#newrule').onsubmit = e => { e.preventDefault(); S.add('Rules', formData(e.target)); draw(el); };
  };
  sheet('Categorisation rules', '', { onMount(el) {
    draw(el);
    el.addEventListener('click', e => { if (e.target.dataset.del) { S.remove('Rules', e.target.dataset.del); draw(el); } });
  } });
}

export function render(root, { sub, app }) {
  const subs = { goals, essentials, calculators };
  if (subs[sub]) return subs[sub].render(root, arguments[1]);
  const b = S.getBackend();
  const u = b.currentUser();
  const url = b.sheetUrl();
  root.innerHTML = `<h1>More</h1>
  <section class="card flush"><ul class="list nav-list">
    <li><a href="#/more/goals">🎯 Goals</a></li>
    <li><a href="#/more/essentials">❤️ Essentials · health check</a></li>
    <li><a href="#/more/calculators">🧮 Calculators</a></li>
    <li><a href="#/money/recurring">↻ Recurring payments</a></li>
  </ul></section>
  <p class="eyebrow pad">Money settings</p>
  <section class="card flush"><ul class="list nav-list">
    <li><button data-act="cats">🏷️ Categories &amp; budget rules</button></li>
    <li><a href="#/money/budget">📊 Budget</a></li>
    <li><button data-act="rules">⚙️ Categorisation rules</button></li>
  </ul></section>
  <p class="eyebrow pad">Your data</p>
  <section class="card">
    <p><b>${esc(u?.name || '')}</b><br><span class="muted small">${esc(u?.email || '')}${b.name === 'demo' ? ' · Demo mode (data stays in this browser)' : ''}</span></p>
    ${url ? `<a class="btn ghost full" href="${url}" target="_blank" rel="noopener">Open my Google Sheet ↗</a>` : ''}
    <button class="btn ghost full" data-act="export">Download all data (.xlsx)</button>
    <button class="btn ghost full" data-act="sync">Sync now</button>
    <p class="hint">Status: ${esc(S.status.state)}${S.status.pending ? ` · ${S.status.pending} change(s) waiting to save` : ''}${S.status.lastSync ? ` · last synced ${S.status.lastSync.toLocaleTimeString()}` : ''}${S.status.error ? `<br><span class="neg">${esc(S.status.error)}</span>` : ''}</p>
  </section>
  <section class="card"><button class="btn danger ghost full" data-act="out">${b.name === 'demo' ? 'Leave demo (clears demo data)' : 'Sign out'}</button></section>
  <p class="center muted small">My Money · your data lives in your own Google Drive</p>`;
  root.onclick = async e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'cats') categoriesSheet();
    if (act === 'rules') rulesSheet();
    if (act === 'sync') { await S.refresh(); toast(S.status.state === 'synced' ? 'Up to date' : S.status.error || S.status.state); }
    if (act === 'export') {
      try {
        const blob = await b.exportXlsx();
        if (!blob) return toast('Export works after you sign in with Google', 'err');
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `my-money-${new Date().toISOString().slice(0, 10)}.xlsx`; a.click();
      } catch (err) { toast(err.message, 'err'); }
    }
    if (act === 'out' && await confirmBox(b.name === 'demo' ? 'Demo data in this browser will be cleared.' : 'You will be signed out on this device. Your sheet stays in Google Drive.', b.name === 'demo' ? 'Leave demo' : 'Sign out')) app.signOut();
  };
}
