// Essentials: financial health check — profile, overall score out of 10, and five cards
// (Emergency fund, Savings rate, Term insurance, Health insurance, Debt ratio).
import * as S from '../store.js';
import * as C from '../calc.js';
import { inr, pct, esc, sheet, toast } from '../ui.js';
import { icon } from '../icons.js';

const ui = { open: new Set(), profile: false };
const LIQUID_TYPES = new Set(['Savings Account', 'Cash', 'Bank FD', 'Corporate FD', 'Recurring Deposit', 'Liquid Fund', 'Debt Mutual Fund', 'Arbitrage Fund']);
const ST = { 2: ['Perfect', 'ok'], 1: ['Good', 'warn'], 0: ['Risky', 'bad'] };
const num = k => { const v = S.setting(k); return v === '' || v == null ? null : Number(v); };

// Years to financial independence by savings rate (5% real return, 4% withdrawal), interpolated.
const FI = [[0.1, 51], [0.2, 37], [0.3, 28], [0.4, 22], [0.5, 17], [0.6, 12.5], [0.65, 10.5], [0.7, 8.5], [0.8, 5.5], [0.9, 2.5]];
function yearsToFI(r) {
  if (r <= 0) return Infinity; if (r < FI[0][0]) return 51 + (FI[0][0] - r) * 200;
  for (let i = 1; i < FI.length; i++) if (r <= FI[i][0]) { const [a, ya] = FI[i - 1], [b, yb] = FI[i]; return ya + (yb - ya) * (r - a) / (b - a); }
  return 2.5;
}

function liquidCandidates() {
  return [...C.activeAssets().filter(a => a.category === 'Cash & Savings' || LIQUID_TYPES.has(a.asset_type)).map(a => ({ id: a.id, name: a.name, kind: a.asset_type, v: C.assetValue(a), auto: true })),
    ...C.activeAccounts().filter(a => a.type !== 'Credit card' && a.type !== 'Broker').map(a => ({ id: a.id, name: a.name, kind: a.type, v: Math.max(0, C.accountBalance(a) * C.fxRate(a.currency)), auto: true })),
    ...C.activeAssets().filter(a => a.emergency_fund && !(a.category === 'Cash & Savings' || LIQUID_TYPES.has(a.asset_type))).map(a => ({ id: a.id, name: a.name, kind: a.asset_type, v: C.assetValue(a), auto: true }))];
}

function model() {
  const e = C.essentials(), w = C.wealth();
  const age = num('profile_age'), income = num('profile_monthly_income') ?? e.autoIncome, expense = num('profile_monthly_expense') ?? e.autoExpense;
  const savings = num('profile_monthly_savings') ?? Math.max(0, income - expense);
  const chosen = String(S.setting('ef_ids') || '').split(',').filter(Boolean);
  const cands = liquidCandidates(), efItems = chosen.length ? cands.filter(c => chosen.includes(c.id)) : cands;
  const ef = efItems.reduce((s, c) => s + c.v, 0), runway = expense ? ef / expense : 0;
  const efS = runway >= 6 ? 2 : runway >= 3 ? 1 : 0;
  const sr = income ? savings / income : 0, srS = sr >= 0.3 ? 2 : sr >= 0.2 ? 1 : 0;
  const term = num('term_cover'), idealTerm = Math.max(0, 25 * expense * 12 - w.netWorth);
  const termS = term == null ? 0 : idealTerm <= 0 || term >= idealTerm ? 2 : term >= idealTerm / 2 ? 1 : 0;
  const deps = num('health_dependents') ?? 0, health = num('health_cover');
  const hMin = 500000 * (deps >= 2 ? 1.5 : 1), hGood = 1000000 * (deps >= 2 ? 1.5 : 1);
  const healthS = health == null ? 0 : health >= hGood ? 2 : health >= hMin ? 1 : 0;
  const dr = w.assets ? w.liabilities / w.assets : (w.liabilities ? 1 : 0), drS = dr <= 0.1 ? 2 : dr <= 0.3 ? 1 : 0;
  const score = efS + srS + termS + healthS + drS;
  return { age, income, expense, savings, ef, efItems, cands, chosen, runway, efS, sr, srS, term, idealTerm, termS, deps, health, hMin, hGood, healthS, dr, drS, score, w,
    auto: { income: e.autoIncome, expense: e.autoExpense } };
}

const scale = (frac, marks, color) => `<div class="ess-scale"><div class="bar" style="height:8px"><span style="width:${Math.max(0, Math.min(1, frac)) * 100}%;background:${color}"></span></div>
  <div class="row between xs muted" style="margin-top:.25rem">${marks.map(m => `<span>${m}</span>`).join('')}</div></div>`;
const colorOf = s => s === 2 ? 'var(--pos)' : s === 1 ? '#d4a20b' : 'var(--neg)';

function card(key, emoji, title, s, value, sub, body, details) {
  const op = ui.open.has(key), [lab, cls] = ST[s];
  return `<section class="card ess-card"><button class="ess-head" data-open="${key}"><span class="ess-emo">${emoji}</span><div class="grow" style="text-align:left"><b>${title}</b><span class="xs muted" style="display:block">${sub}</span></div>
      <span class="status ${cls}">${lab}</span>${icon('chev', 'icon-svg i14 ' + (op ? '' : 'rotm'))}</button>
    <p class="mid" style="margin:.625rem 0 .25rem">${value}</p>${body}${op ? `<div class="ess-more">${details}</div>` : ''}</section>`;
}

export function render(root) {
  const m = model();
  const label = m.score >= 9 ? 'Excellent' : m.score >= 7 ? 'Good' : m.score >= 4 ? 'Getting There' : 'Needs Attention';
  const fi = yearsToFI(m.sr);
  const invalid = m.income && m.income < m.expense + m.savings - 1;
  root.innerHTML = `<div style="margin-top:.75rem"><h1 style="margin:0">Essentials</h1><p class="page-sub">Your financial health at a glance</p></div>
  <section class="card"><button class="ess-head" data-profile><span class="ess-emo">👤</span><div class="grow" style="text-align:left"><b>Financial profile</b><span class="xs muted" style="display:block">${m.age ? m.age + ' yrs · ' : ''}${inr(m.income)}/mo income · ${inr(m.expense)}/mo expense</span></div>${icon('chev', 'icon-svg i14 ' + (ui.profile ? '' : 'rotm'))}</button>
    ${ui.profile ? `<form class="form" id="pf" style="margin-top:.75rem">
      <div class="grid2"><label>Age<input name="profile_age" type="number" value="${esc(S.setting('profile_age'))}" placeholder="e.g. 28"></label>
        <label>Monthly income<input name="profile_monthly_income" type="number" step="any" value="${esc(S.setting('profile_monthly_income'))}" placeholder="auto: ${Math.round(m.auto.income)}"></label></div>
      <div class="grid2"><label>Monthly expense<input name="profile_monthly_expense" type="number" step="any" value="${esc(S.setting('profile_monthly_expense'))}" placeholder="auto: ${Math.round(m.auto.expense)}"></label>
        <label>Monthly savings<input name="profile_monthly_savings" type="number" step="any" value="${esc(S.setting('profile_monthly_savings'))}" placeholder="auto: income − expense"></label></div>
      <p class="neg xs" id="pf-err" ${invalid ? '' : 'hidden'}>Income should be ≥ expense + savings</p>
      <p class="hint">Blank fields use your average from the last 3 months of transactions.</p><button class="btn full">Save profile</button></form>` : ''}</section>
  <section class="card ess-score"><span class="label">Overall score</span><div class="row between" style="align-items:flex-end"><p class="big" style="margin:.25rem 0 0">${m.score}<span class="muted" style="font-size:1.125rem">/10</span></p><b class="${m.score >= 7 ? 'pos' : m.score >= 4 ? 'amber' : 'neg'}">${label}</b></div>
    <div class="ess-dots">${[['Emergency', m.efS], ['Savings', m.srS], ['Term', m.termS], ['Health', m.healthS], ['Debt', m.drS]].map(([n, s]) => `<span data-tip="${n}: ${ST[s][0]}"><i style="background:${colorOf(s)}"></i>${n}</span>`).join('')}</div></section>
  ${!m.expense ? `<section class="card"><b>Monthly expense data needed</b><p class="muted small" style="margin:.25rem 0 0">Add a few expenses or fill in your financial profile to calculate these checks.</p></section>` : ''}

  ${card('ef', '🛟', 'Emergency fund', m.efS, `${m.runway.toFixed(1)} months`, `${inr(m.ef)} in liquid assets`,
    scale(m.runway / 12, ['0', '3m', '6m', '12m+'], colorOf(m.efS)),
    `<p class="small">Based on <b>${inr(m.expense)}</b> monthly expenses:</p>
    ${[3, 6, 12].map(k => `<div class="kv small"><span>${k} months</span><span>${inr(m.expense * k)} ${m.ef >= m.expense * k ? '<span class="pos">✓</span>' : `<span class="xs neg">gap ${inr(m.expense * k - m.ef)}</span>`}</span></div>`).join('')}
    <div class="row between" style="margin-top:.75rem"><span class="label">Counted assets · ${m.chosen.length ? 'chosen by you' : 'auto-detected'}</span><button class="link xs" data-ef-change>Change</button></div>
    ${m.efItems.map(c => `<div class="kv small"><span class="truncate">${esc(c.name)} <span class="xs muted">${esc(c.kind)}</span></span><span>${inr(c.v)}</span></div>`).join('') || '<p class="xs muted">No liquid assets found. Add a savings account, FD or liquid fund.</p>'}
    <p class="hint">Keep 6 months of expenses in cash & savings, FDs/RDs or liquid/debt funds you can reach within days. Don't count equity: it can fall just when you need it.</p>`)}

  ${card('sr', '💰', 'Savings rate', m.srS, pct(m.sr), `${inr(m.savings)} of ${inr(m.income)} a month`,
    scale(m.sr / 0.8, ['0', '20%', '50%', '80%+'], colorOf(m.srS)) + `<p class="xs muted" style="margin:.5rem 0 0">Time to financial independence at this rate: <b>${Number.isFinite(fi) ? (fi < 3 ? 'under 3' : fi.toFixed(fi < 10 ? 1 : 0)) + ' years' : 'never'}</b></p>`,
    `<p class="label" style="margin-top:.25rem">Monthly budget breakdown</p>
    <div class="split" style="margin:.5rem 0">${m.income ? `<span style="flex:${m.expense};background:var(--neg)" data-tip="Expenses ${inr(m.expense)}"></span><span style="flex:${m.savings};background:var(--pos)" data-tip="Savings ${inr(m.savings)}"></span><span style="flex:${Math.max(0, m.income - m.expense - m.savings)};background:var(--line)" data-tip="Unassigned"></span>` : ''}</div>
    <div class="kv small"><span>Income</span><b>${inr(m.income)}</b></div><div class="kv small"><span>Expenses</span><span class="neg">${inr(m.expense)} · ${pct(m.income ? m.expense / m.income : 0)}</span></div><div class="kv small"><span>Savings</span><span class="pos">${inr(m.savings)} · ${pct(m.sr)}</span></div>
    <table class="tbl" style="margin-top:.75rem"><thead><tr><th>Savings rate</th><th>Years to FI</th></tr></thead><tbody>${FI.map(([r, y]) => `<tr class="${Math.abs(r - m.sr) < 0.05 ? 'hl' : ''}"><td>${Math.round(r * 100)}%</td><td>${r === 0.9 ? '&lt;3' : y}</td></tr>`).join('')}</tbody></table>
    <p class="hint">Assumes a 5% real return and a 4% withdrawal rate. Aim for 20%+; every extra 10% cuts years off.</p>`)}

  ${card('term', '🛡️', 'Term insurance', m.termS, m.term == null ? 'Not entered' : inr(m.term), `Ideal cover ${inr(m.idealTerm)}`,
    `<form class="row gap ess-in" data-set="term_cover"><input type="number" step="any" placeholder="Enter cover amount" value="${m.term ?? ''}" aria-label="Term cover"><button class="btn small">Save</button></form>`,
    `<p class="small">Ideal cover = 25 × yearly expenses − net worth<br><span class="muted">= 25 × ${inr(m.expense * 12)} − ${inr(m.w.netWorth)} = <b>${inr(m.idealTerm)}</b></span></p>
    ${m.term != null && m.idealTerm > m.term ? `<p class="small neg">Shortfall: ${inr(m.idealTerm - m.term)}</p>` : ''}
    <p class="hint">Pure term plans are the cheapest way to replace your income for dependents. Skip endowment and ULIP policies for this.</p>`)}

  ${card('health', '🏥', 'Health insurance', m.healthS, m.health == null ? 'Not entered' : inr(m.health), `Recommended ${inr(m.hMin)} minimum · ${inr(m.hGood)} good`,
    `<form class="ess-in" data-set="health_cover"><div class="row gap"><input type="number" step="any" placeholder="Enter cover amount" value="${m.health ?? ''}" aria-label="Health cover"><button class="btn small">Save</button></div></form>`,
    `<label class="small">Dependents covered<select data-deps>${[0, 1, 2, 3, 4, 5].map(n => `<option ${n === m.deps ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <p class="hint">Medical costs rise ~14% a year. A base policy plus a cheap super top-up is the easiest way to reach ${inr(m.hGood)}+. Don't rely only on employer cover.</p>`)}

  ${card('debt', '⚖️', 'Debt ratio', m.drS, pct(m.dr), `${inr(m.w.liabilities)} owed on ${inr(m.w.assets)} of assets`,
    scale(m.dr / 0.5, ['0', '10%', '30%', '50%+'], colorOf(m.drS)),
    `<div class="kv small"><span>Net worth</span><b>${inr(m.w.netWorth)}</b></div>
    <div class="kv small"><span>Under 10%</span><span class="pos">Perfect</span></div><div class="kv small"><span>10–30%</span><span class="amber">Good</span></div><div class="kv small"><span>Over 30%</span><span class="neg">Risky</span></div>
    <p class="hint">Clear high-interest debt (credit cards, personal loans) first. Home loans are fine within this range.</p>`)}`;

  root.onclick = e => {
    const op = e.target.closest('[data-open]')?.dataset.open; if (op) { ui.open.has(op) ? ui.open.delete(op) : ui.open.add(op); return render(root); }
    if (e.target.closest('[data-profile]')) { ui.profile = !ui.profile; return render(root); }
    if (e.target.closest('[data-ef-change]')) return efSheet(m);
  };
  root.onchange = e => { if (e.target.matches('[data-deps]')) S.setSetting('health_dependents', e.target.value); };
  root.querySelectorAll('.ess-in').forEach(f => f.onsubmit = ev => { ev.preventDefault(); S.setSetting(f.dataset.set, f.querySelector('input').value); toast('Saved'); });
  const pf = root.querySelector('#pf');
  if (pf) {
    pf.oninput = () => { const v = k => Number(pf[k].value || pf[k].placeholder.replace(/\D/g, '')) || 0;
      const inc = v('profile_monthly_income'), ex = v('profile_monthly_expense'), sv = pf.profile_monthly_savings.value === '' ? Math.max(0, inc - ex) : Number(pf.profile_monthly_savings.value);
      root.querySelector('#pf-err').hidden = !(inc && inc < ex + sv - 1); };
    pf.onsubmit = ev => { ev.preventDefault(); if (!root.querySelector('#pf-err').hidden) return toast('Income should be ≥ expense + savings', 'err');
      for (const k of ['profile_age', 'profile_monthly_income', 'profile_monthly_expense', 'profile_monthly_savings']) if (String(pf[k].value) !== String(S.setting(k) ?? '')) S.setSetting(k, pf[k].value);
      ui.profile = false; toast('Profile saved'); };
  }
}

function efSheet(m) {
  const sel = new Set(m.chosen.length ? m.chosen : m.cands.map(c => c.id));
  sheet('Emergency fund assets', `<p class="hint" style="margin-top:0">Pick what you could reach within a few days. Auto-detect counts savings, cash, FDs/RDs and liquid or debt funds.</p>
    <form class="form" id="efs">${m.cands.map(c => `<label class="check"><input type="checkbox" value="${c.id}" ${sel.has(c.id) ? 'checked' : ''}> <span class="grow">${esc(c.name)} <span class="xs muted">${esc(c.kind)}</span></span><span class="small">${inr(c.v)}</span></label>`).join('') || '<p class="muted">No liquid assets yet.</p>'}
    <div class="row gap" style="margin-top:.75rem"><button type="button" class="btn ghost grow" data-auto>Use auto-detect</button><button class="btn grow">Save</button></div></form>`, { onMount(el, close) {
    const f = el.querySelector('#efs');
    el.querySelector('[data-auto]').onclick = () => { S.setSetting('ef_ids', ''); close(); toast('Using auto-detected assets'); };
    f.onsubmit = e => { e.preventDefault(); const ids = [...f.querySelectorAll('input:checked')].map(i => i.value);
      S.setSetting('ef_ids', ids.length === m.cands.length ? '' : ids.join(',') || 'none'); close(); toast('Emergency fund updated'); };
  } });
}
