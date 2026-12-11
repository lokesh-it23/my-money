import { nav } from '../nav.js';
// More: settings, categories, rules, data export, sign out.
import * as S from '../store.js';
import { esc, sheet, options, formData, toast, confirmBox } from '../ui.js';
import * as goals from './goals.js';
import * as essentials from './essentials.js';
import * as calculators from './calculators.js';
import * as M from './menu.js';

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

export function render(root, ctx) {
  const subs = { import: async (r) => (await import('./importer.js')).render(r), activity: renderActivity, goals: goals.render, essentials: essentials.render, calculators: calculators.render, settings: M.renderSettings, help: M.renderHelp };
  if (subs[ctx.sub]) return subs[ctx.sub](root, ctx);
  M.renderMorePage(root, ctx.app);
}

/** All recent activity: transactions, trades, new holdings and loans, snapshots. */
async function renderActivity(root) {
  const { activity } = await import('./overview.js');
  const list = activity(300);
  const groups = {}; for (const x of list) (groups[x.date.slice(0, 7)] ||= []).push(x);
  root.innerHTML = `<a class="back-link" href="#/">← Overview</a><h1 style="margin:.25rem 0 0">Activity</h1><p class="page-sub">Everything you added or changed, newest first</p>
    ${Object.entries(groups).map(([m, l]) => `<p class="label" style="margin:1rem 0 .375rem">${new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
      <section class="card p0"><ul class="list recent" style="padding:0 1rem">${l.map(x => `<li ${x.attr}><span class="act-ic ${x.tone}">${x.ic}</span>
        <div class="grow" style="min-width:0"><div class="truncate">${esc(x.title)}</div><span class="xs muted">${esc(x.kind)} · ${new Date(x.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></div>
        <b class="${x.tone === 'pos' ? 'pos' : ''}" style="white-space:nowrap">${x.amt}</b></li>`).join('')}</ul></section>`).join('') || '<section class="card center"><p class="muted">Nothing yet.</p></section>'}`;
  root.onclick = async e => {
    const tx = e.target.closest('[data-tx]')?.dataset.tx; if (tx) { const { openTxForm } = await import('./txform.js'); return openTxForm(S.get('Transactions', tx)); }
    const as = e.target.closest('[data-asset]')?.dataset.asset; if (as) { nav(`#/wealth/asset/${as}`); return; }
    if (e.target.closest('[data-loan]')) nav(`#/wealth/loan/${e.target.closest('[data-loan]').dataset.loan}`);
    if (e.target.closest('[data-snapshot]')) nav('#/wealth?tab=insights&view=snapshots');
  };
}

/** Money → Settings: recurring, categories, rules, budget rules. */
export function renderMoneySettings(root) {
  const exE = S.categories('expense').filter(c => c.exempt).map(c => c.name), exI = S.categories('income').filter(c => c.exempt).map(c => c.name);
  const custom = S.categories().filter(c => c.custom);
  root.innerHTML = `<h1>Money settings</h1><p class="muted">Recurring, categories &amp; budget rules</p>
  <nav class="subnav"><a href="#/money">Transactions</a><a href="#/money/budget">Budget</a><a href="#/money/insights">Insights</a><a class="on" href="#/money/settings">Settings</a></nav>
  <section class="card flush"><ul class="list nav-list">
    <li><a href="#/money/recurring"><b>Recurring payments</b><span class="muted small" style="display:block">Rent, salary and bills that repeat. You confirm each one when it's due · ${S.all('Recurring').filter(r => r.active).length} of ${S.all('Recurring').length} active</span></a></li>
    <li><button data-act="cats"><b>Categories</b><span class="muted small" style="display:block">Add, rename, reorder, merge — choose icons and colours</span></button></li>
    <li><button data-act="rules"><b>Categorisation rules</b><span class="muted small" style="display:block">Send matching descriptions to a category · ${S.all('Rules').length} rules</span></button></li>
    <li><button data-act="cats"><b>Budget rules</b><span class="muted small" style="display:block">Categories excluded from spending totals</span></button></li>
  </ul></section>
  <section class="card"><p class="eyebrow">Exempt expense categories</p><p class="small">${exE.length ? `${exE.length} exempt: ${esc(exE.join(', '))}` : 'None exempt'}</p>
    <p class="eyebrow" style="margin-top:10px">Exempt income categories</p><p class="small">${exI.length ? esc(exI.join(', ')) : 'None exempt'}</p>
    <p class="eyebrow" style="margin-top:10px">Custom categories</p><p class="small">${custom.length ? esc(custom.map(c => c.name).join(', ')) : 'None yet. Add your own income or expense categories.'}</p></section>`;
  root.onclick = e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'cats') import('./catmanager.js').then(m => m.openCatManager('expense'));
    if (act === 'rules') rulesSheet();
  };
}
