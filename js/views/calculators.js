// 10 financial calculators. Everything runs on the device; nothing is saved.
import * as C from '../calc.js';
import { inr, esc, lineChart } from '../ui.js';

const f = (n, d = 0) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: d });
const rs = n => '₹' + f(Math.round(n));
const yrs = n => `${f(n, 1)} years`;

const CALCS = {
  xirr: { group: 'Returns', name: 'XIRR Calculator', desc: 'Annualized return on SIPs and irregular investments.', custom: true },
  sip: { group: 'Returns', name: 'SIP Calculator', desc: 'Future value of a monthly SIP, with optional step-up.',
    inputs: [['amt', 'Monthly SIP (₹)', 10000], ['rate', 'Expected return (% / yr)', 12], ['years', 'Years', 15], ['step', 'Yearly step-up (%)', 0]],
    calc({ amt, rate, years, step }) {
      const r = rate / 1200; let fv = 0, inv = 0, sip = amt; const pts = [];
      for (let m = 1; m <= years * 12; m++) { if (m > 1 && (m - 1) % 12 === 0) sip *= 1 + step / 100; fv = (fv + sip) * (1 + r); inv += sip; if (m % 12 === 0) pts.push({ label: 'Y' + m / 12, value: fv }); }
      return { main: ['Future value', rs(fv)], rows: [['Total invested', rs(inv)], ['Wealth gained', rs(fv - inv)]], chart: pts };
    } },
  lumpsum: { group: 'Returns', name: 'Lumpsum Calculator', desc: 'Growth of a one-time investment over time.',
    inputs: [['amt', 'Amount (₹)', 100000], ['rate', 'Expected return (% / yr)', 12], ['years', 'Years', 10]],
    calc({ amt, rate, years }) { const fv = amt * Math.pow(1 + rate / 100, years);
      return { main: ['Future value', rs(fv)], rows: [['Invested', rs(amt)], ['Wealth gained', rs(fv - amt)]], chart: Array.from({ length: Math.max(1, Math.round(years)) }, (_, i) => ({ label: 'Y' + (i + 1), value: amt * Math.pow(1 + rate / 100, i + 1) })) }; } },
  cagr: { group: 'Returns', name: 'CAGR Calculator', desc: 'Compound annual growth rate between two values.',
    inputs: [['a', 'Starting value (₹)', 100000], ['b', 'Ending value (₹)', 250000], ['years', 'Years', 7]],
    calc({ a, b, years }) { const c = a > 0 && years > 0 ? Math.pow(b / a, 1 / years) - 1 : 0;
      return { main: ['CAGR', (c * 100).toFixed(2) + '%'], rows: [['Absolute return', ((b / a - 1) * 100).toFixed(1) + '%']] }; } },
  emi: { group: 'Loans', name: 'EMI Calculator', desc: 'Monthly instalment, total interest, and principal breakup.',
    inputs: [['p', 'Loan amount (₹)', 2500000], ['rate', 'Interest rate (% / yr)', 8.5], ['years', 'Tenure (years)', 20]],
    calc({ p, rate, years }) { const r = rate / 1200, n = years * 12; const emi = r ? p * r / (1 - Math.pow(1 + r, -n)) : p / n;
      const s = C.amortize(p, rate, emi); const pts = s.rows.filter(x => x.m % 12 === 0).map(x => ({ label: 'Y' + x.m / 12, value: x.balance }));
      return { main: ['Monthly EMI', rs(emi)], rows: [['Total interest', rs(emi * n - p)], ['Total payment', rs(emi * n)], ['Interest share', ((emi * n - p) / (emi * n) * 100).toFixed(1) + '%']], chart: pts, color: 'var(--neg)' }; } },
  inflation: { group: 'Planning', name: 'Inflation Calculator', desc: 'How fast the prices you pay really rose each year.',
    inputs: [['a', 'Price then (₹)', 50], ['b', 'Price now (₹)', 90], ['years', 'Years between', 8]],
    calc({ a, b, years }) { const c = a > 0 && years > 0 ? Math.pow(b / a, 1 / years) - 1 : 0;
      return { main: ['Yearly inflation', (c * 100).toFixed(2) + '%'], rows: [['Total rise', ((b / a - 1) * 100).toFixed(0) + '%'], ['₹100 then is worth today', rs(100 * b / a)]] }; } },
  future: { group: 'Planning', name: 'Future Cost Calculator', desc: 'What a goal will cost after inflation, and the SIP to fund it.',
    inputs: [['cost', 'Cost today (₹)', 1000000], ['infl', 'Inflation (% / yr)', 6], ['years', 'Years away', 10], ['rate', 'Expected return (% / yr)', 11]],
    calc({ cost, infl, years, rate }) { const fv = cost * Math.pow(1 + infl / 100, years), r = rate / 1200, n = years * 12;
      const sip = n ? (r ? fv * r / ((Math.pow(1 + r, n) - 1) * (1 + r)) : fv / n) : fv;
      return { main: ['Future cost', rs(fv)], rows: [['Monthly SIP needed', rs(sip)], ['Lumpsum needed today', rs(fv / Math.pow(1 + rate / 100, years))]] }; } },
  retirement: { group: 'Planning', name: 'Retirement Calculator', desc: 'The corpus you need and the SIP to reach it.',
    inputs: [['age', 'Current age', 24], ['ret', 'Retirement age', 60], ['life', 'Life expectancy', 85], ['exp', 'Monthly expense today (₹)', 40000],
      ['infl', 'Inflation (% / yr)', 6], ['pre', 'Return before retirement (%)', 11], ['post', 'Return after retirement (%)', 7], ['have', 'Savings already invested (₹)', 500000]],
    calc({ age, ret, life, exp, infl, pre, post, have }) {
      const y = Math.max(0, ret - age), N = Math.max(0, life - ret), e1 = exp * 12 * Math.pow(1 + infl / 100, y), i = infl / 100, r = post / 100;
      const corpus = Math.abs(r - i) < 1e-4 ? e1 * N : e1 * (1 - Math.pow((1 + i) / (1 + r), N)) / (r - i) * (1 + r);
      const rm = pre / 1200, n = y * 12, fvHave = have * Math.pow(1 + rm, n), gap = Math.max(0, corpus - fvHave);
      const sip = n ? (rm ? gap * rm / ((Math.pow(1 + rm, n) - 1) * (1 + rm)) : gap / n) : gap;
      return { main: ['Corpus needed', rs(corpus)], rows: [['Monthly expense at retirement', rs(e1 / 12)], ['Your savings will grow to', rs(fvHave)], ['Monthly SIP needed', rs(sip)]] }; } },
  swp: { group: 'Planning', name: 'SWP with Inflation', desc: 'How long your corpus lasts with inflation-linked withdrawals.',
    inputs: [['corpus', 'Starting corpus (₹)', 20000000], ['w', 'Monthly withdrawal, year 1 (₹)', 100000], ['g', 'Withdrawal grows by (% / yr)', 6], ['rate', 'Return on corpus (% / yr)', 8]],
    calc({ corpus, w, g, rate }) {
      let bal = corpus, total = 0, months = 0, wd = w; const r = rate / 1200, pts = [{ label: 'Y0', value: bal }];
      while (bal > 0 && months < 1200) { if (months && months % 12 === 0) wd *= 1 + g / 100; const take = Math.min(bal, wd); bal = (bal - take) * (1 + r); total += take; months++;
        if (months % 12 === 0) pts.push({ label: 'Y' + months / 12, value: bal }); }
      return { main: ['Corpus lasts', months >= 1200 ? '100+ years' : yrs(months / 12)], rows: [['Total withdrawn', rs(total)], ['Last monthly withdrawal', rs(wd)]], chart: pts.filter((_, i) => i % Math.max(1, Math.ceil(pts.length / 25)) === 0) }; } },
  fd: { group: 'Planning', name: 'FD Calculator', desc: 'Maturity value of a fixed deposit.',
    inputs: [['p', 'Deposit (₹)', 100000], ['rate', 'Interest rate (% / yr)', 7], ['years', 'Years', 5], ['m', 'Compounding per year (4 = quarterly)', 4]],
    calc({ p, rate, years, m }) { const v = p * Math.pow(1 + rate / 100 / (m || 4), (m || 4) * years);
      return { main: ['Maturity value', rs(v)], rows: [['Interest earned', rs(v - p)], ['Effective yearly yield', ((Math.pow(1 + rate / 100 / (m || 4), m || 4) - 1) * 100).toFixed(2) + '%']] }; } },
};

let xflows = [{ date: '2024-01-05', amount: -10000 }, { date: '2024-04-05', amount: -10000 }, { date: '2024-07-05', amount: -10000 }, { date: '2025-01-05', amount: -10000 }, { date: C.today(), amount: 46000 }];

export function render(root, { query }) {
  const key = query.get('c');
  if (!key || !CALCS[key]) {
    const groups = {}; for (const [k, c] of Object.entries(CALCS)) (groups[c.group] ||= []).push([k, c]);
    root.innerHTML = `<h1>Financial calculators</h1><p class="muted">10 tools to plan and measure your money. Every calculation runs on your device.</p>
      ${Object.entries(groups).map(([g, list]) => `<p class="eyebrow pad">${esc(g)}</p><section class="card flush"><ul class="list">${list.map(([k, c]) =>
        `<li onclick="location.hash='#/more/calculators?c=${k}'"><div class="grow"><b>${esc(c.name)}</b><span class="muted small">${esc(c.desc)}</span></div><span class="muted">→</span></li>`).join('')}</ul></section>`).join('')}`;
    return;
  }
  const c = CALCS[key];
  root.innerHTML = `<a class="small" href="#/more/calculators">← All calculators</a><h1>${esc(c.name)}</h1><p class="muted">${esc(c.desc)}</p>
    <section class="card"><form class="form" id="cf">${c.custom ? '' : c.inputs.map(([n, l, v]) => `<label>${esc(l)}<input name="${n}" type="number" step="any" value="${v}"></label>`).join('')}</form><div id="co"></div></section>`;
  const form = root.querySelector('#cf'), out = root.querySelector('#co');
  if (key === 'xirr') return xirrUI(form, out);
  const draw = () => {
    const v = Object.fromEntries(c.inputs.map(([n]) => [n, Number(form[n].value) || 0]));
    const r = c.calc(v);
    out.innerHTML = `<div class="calc-out"><p class="eyebrow">${esc(r.main[0])}</p><p class="big">${esc(r.main[1])}</p>
      ${r.rows.map(([k, x]) => `<div class="kv small"><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')}</div>
      ${r.chart?.length > 1 ? lineChart(r.chart, { h: 150, color: r.color || 'var(--brand)', fmt: n => inr(n) }) : ''}`;
  };
  draw(); form.oninput = draw;
}

function xirrUI(form, out) {
  const draw = () => {
    const x = C.xirr(xflows);
    form.innerHTML = `<p class="hint">Enter each investment as a negative amount and today's value (or what you received) as a positive amount.</p>
      ${xflows.map((fl, i) => `<div class="row gap"><input type="date" data-i="${i}" data-k="date" value="${fl.date}" class="grow"><input type="number" step="any" data-i="${i}" data-k="amount" value="${fl.amount}" class="grow"><button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove row">✕</button></div>`).join('')}
      <button type="button" class="btn small ghost" data-addrow>+ Add row</button>`;
    out.innerHTML = `<div class="calc-out"><p class="eyebrow">XIRR (annual return)</p><p class="big">${x === null ? '—' : (x * 100).toFixed(2) + '%'}</p>
      ${x === null ? '<p class="small muted">Need at least one negative and one positive amount.</p>' : `<div class="kv small"><span>Total invested</span><b>${rs(-xflows.filter(a => a.amount < 0).reduce((s, a) => s + Number(a.amount), 0))}</b></div>
      <div class="kv small"><span>Total received / value</span><b>${rs(xflows.filter(a => a.amount > 0).reduce((s, a) => s + Number(a.amount), 0))}</b></div>`}</div>`;
  };
  draw();
  form.onchange = e => { const i = e.target.dataset.i; if (i !== undefined) { xflows[i][e.target.dataset.k] = e.target.dataset.k === 'amount' ? Number(e.target.value) : e.target.value; draw(); } };
  form.onclick = e => {
    if (e.target.dataset.rm !== undefined) { xflows.splice(Number(e.target.dataset.rm), 1); draw(); }
    if (e.target.hasAttribute('data-addrow')) { xflows.push({ date: C.today(), amount: 0 }); draw(); }
  };
}
