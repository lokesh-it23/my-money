// All the money maths. Pure functions over the store's data.
import * as S from './store.js';

export const today = () => new Date().toISOString().slice(0, 10);
export const ym = d => (d || today()).slice(0, 7);
export const monthStart = ymStr => `${ymStr}-01`;
export function addMonths(ymStr, n) {
  const [y, m] = ymStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

const exemptSet = kind => new Set(S.categories(kind).filter(c => c.exempt).map(c => c.name));

/** Category actually used: typed one, else first matching rule, else Uncategorised. */
export function categoryOf(tx) {
  if (tx.category) return tx.category;
  if (tx.type === 'Transfer') return 'Transfer';
  const d = (tx.description || '').toLowerCase();
  const rule = S.all('Rules').find(r => r.contains && d.includes(r.contains.toLowerCase()));
  return rule ? rule.category : 'Uncategorised';
}

export function txInRange(from, to, { includeExcluded = false } = {}) {
  return S.all('Transactions').filter(t => t.date >= from && t.date <= to && (includeExcluded || !t.exclude_reports));
}
export const monthRange = ymStr => [monthStart(ymStr), `${ymStr}-31`];

/** Income / spending / invested for a list of transactions. */
export function totals(txs) {
  const exE = exemptSet('expense'), exI = exemptSet('income');
  let income = 0, spending = 0, invested = 0;
  for (const t of txs) {
    const c = categoryOf(t), a = Number(t.amount) || 0;
    if (t.type === 'Income' && !exI.has(c)) income += a;
    if (t.type === 'Expense') {
      if (c === 'Investment') invested += a;
      else if (!exE.has(c)) spending += a;
    }
  }
  return { income, spending, invested, saved: income - spending, leftover: income - spending - invested };
}

export function spendByCategory(txs) {
  const exE = exemptSet('expense');
  const m = {};
  for (const t of txs) if (t.type === 'Expense') {
    const c = categoryOf(t); if (exE.has(c)) continue;
    m[c] = (m[c] || 0) + (Number(t.amount) || 0);
  }
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
export function incomeByCategory(txs) {
  const m = {};
  for (const t of txs) if (t.type === 'Income') { const c = categoryOf(t); m[c] = (m[c] || 0) + (Number(t.amount) || 0); }
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

// ── Accounts ────────────────────────────────────────────────────────
export function accountFlows(acc) {
  const since = acc.balance_as_of || '0000-00-00';
  let inflow = 0, outflow = 0;
  for (const t of S.all('Transactions')) {
    if (t.date < since) continue;
    const a = Number(t.amount) || 0;
    if (t.account_id === acc.id) {
      if (t.type === 'Income') inflow += a; else outflow += a;     // Expense and Transfer-out
    }
    if (t.type === 'Transfer' && t.to_account_id === acc.id) inflow += a;
  }
  return { inflow, outflow, balance: (Number(acc.opening_balance) || 0) + inflow - outflow };
}
export const accountBalance = acc => accountFlows(acc).balance;
export const activeAccounts = () => S.all('Accounts').filter(a => !a.archived);

// ── Wealth ──────────────────────────────────────────────────────────
/** Starting exchange rates (₹ per unit) until the user sets their own in Wealth → Allocation → Geography. */
export const FX = { INR: 1, USD: 84.5, EUR: 91, GBP: 107, SGD: 63, AED: 23, CAD: 61, AUD: 55, JPY: 0.56, CHF: 96 };
export function fxRate(cur) {
  if (!cur || cur === 'INR') return 1;
  const rates = S.settingJSON('fx_rates', {});
  return Number(rates[cur]) || FX[cur] || 1;
}
const GROWS = new Set(['Bank FD', 'Corporate FD', 'Recurring Deposit']);
/** Today's value in ₹. FDs/RDs with a rate grow on their own (quarterly compounding) until maturity. */
export function assetValue(a) {
  if (a.status === 'closed') return 0;
  let v = Number(a.current_value) || 0;
  const det = assetDetails(a);
  if ((GROWS.has(a.asset_type) || a.asset_type === 'Bond / Debenture') && det.auto !== false && Number(a.interest_rate) > 0 && a.bought_on && Number(a.invested) > 0 && !(a.asset_type === 'Bond / Debenture' && !det.auto)) {
    const end = a.maturity_date && a.maturity_date < today() ? a.maturity_date : today();
    const yrs = Math.max(0, (new Date(end) - new Date(a.bought_on)) / (365.25 * 864e5));
    const n = { Monthly: 12, Quarterly: 4, 'Half-yearly': 2, Yearly: 1, Simple: 0 }[det.compounding || 'Quarterly'];
    v = n ? Number(a.invested) * Math.pow(1 + Number(a.interest_rate) / 100 / n, n * yrs) : Number(a.invested) * (1 + Number(a.interest_rate) / 100 * yrs);
  }
  return v * fxRate(a.currency);
}
/** Average ₹ rate paid for a foreign holding: each buy at the rate on its own date (today's rate if a trade has none). */
export function avgFx(a) {
  if (!a.currency || a.currency === 'INR') return 1;
  const now = fxRate(a.currency); let u = 0, i = 0;
  for (const t of S.all('Trades')) if (t.asset_id === a.id && t.kind === 'buy') { const x = Number(t.amount) || 0; u += x; i += x * (Number(t.fx_rate) || now); }
  return u ? i / u : now;
}
/** What you put in, in ₹ — foreign holdings at the rates you actually paid, so P&L includes the currency move. */
export const assetInvested = a => (Number(a.invested) || 0) * avgFx(a);
export const activeAssets = () => S.all('Assets').filter(a => a.status !== 'closed');
export const activeLiabilities = () => S.all('Liabilities').filter(l => l.status !== 'closed');
export function wealth() {
  const accs = activeAccounts().map(a => ({ a, bal: accountBalance(a) * fxRate(a.currency) }));
  const accAssets = accs.filter(x => x.bal > 0).reduce((s, x) => s + x.bal, 0);
  const accDebt = accs.filter(x => x.bal < 0).reduce((s, x) => s - x.bal, 0);
  const byClass = {};
  for (const a of activeAssets()) byClass[a.category || 'Other'] = (byClass[a.category || 'Other'] || 0) + assetValue(a);
  byClass['Cash & Savings'] = (byClass['Cash & Savings'] || 0) + accAssets;
  const byLiab = {};
  for (const l of activeLiabilities()) byLiab[l.type || 'Other'] = (byLiab[l.type || 'Other'] || 0) + (Number(l.outstanding) || 0);
  if (accDebt) byLiab['Credit Card'] = (byLiab['Credit Card'] || 0) + accDebt;
  const assets = Object.values(byClass).reduce((a, b) => a + b, 0);
  const liabilities = Object.values(byLiab).reduce((a, b) => a + b, 0);
  return { assets, liabilities, netWorth: assets - liabilities, byClass, byLiab };
}

export function investments() {
  let invested = 0, value = 0;
  for (const a of activeAssets()) if (assetInvested(a) > 0) { invested += assetInvested(a); value += assetValue(a); }
  return { invested, value, gain: value - invested, pct: invested ? (value - invested) / invested : 0 };
}

export function snapshots() { return [...S.all('Snapshots')].sort((a, b) => a.date.localeCompare(b.date)); }

// ── Allocation ──────────────────────────────────────────────────────
/** Extra, type-specific fields of a holding (stored as JSON in the "details" column). */
export function assetDetails(a) { try { return typeof a.details === 'object' && a.details ? a.details : JSON.parse(a.details || '{}'); } catch { return {}; } }
/** Value of a holding split across asset classes (uses a custom split such as EPF 15% equity / 85% debt when set). */
export function classSplit(a) {
  const v = assetValue(a), sp = assetDetails(a).alloc;
  if (sp && typeof sp === 'object') { const t = Object.values(sp).reduce((x, y) => x + Number(y || 0), 0); if (t > 0) return Object.fromEntries(Object.entries(sp).filter(([, p]) => p > 0).map(([k, p]) => [k, v * p / t])); }
  return { [a.category || 'Other']: v };
}
export function allocation() {
  const by = {};
  for (const a of activeAssets()) if (!a.exclude_allocation) for (const [k, v] of Object.entries(classSplit(a))) by[k] = (by[k] || 0) + v;
  for (const a of activeAccounts()) if (!a.exclude_allocation) { const b = accountBalance(a); if (b > 0) by['Cash & Savings'] = (by['Cash & Savings'] || 0) + b; }
  const total = Object.values(by).reduce((x, y) => x + y, 0);
  return { by, total };
}

// ── Monthly investments (Investment transactions + holdings bought & flagged) ─
export function investedInMonth(ymStr) {
  const [from, to] = monthRange(ymStr);
  let v = 0;
  for (const t of txInRange(from, to)) if (t.type === 'Expense' && categoryOf(t) === 'Investment') v += Number(t.amount) || 0;
  const linked = new Set(S.all('Transactions').map(t => (t.tags || '').match(/asset:(\S+)/)?.[1]).filter(Boolean));
  for (const a of S.all('Assets')) if (a.count_monthly_investment && !linked.has(a.id) && a.bought_on >= from && a.bought_on <= to) v += assetInvested(a);
  return v;
}

// ── Recurring ───────────────────────────────────────────────────────
const STEP = { Weekly: 0, Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 };
function addOccur(dateIso, freq, n) {
  const d = new Date(dateIso + 'T00:00:00Z');
  if (freq === 'Weekly') d.setUTCDate(d.getUTCDate() + 7 * n);
  else { const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + STEP[freq] * n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); }
  return d.toISOString().slice(0, 10);
}
/** All occurrences from the start (or after last generated) up to `upTo`. */
export function dueDates(r, upTo = today()) {
  if (!r.active || !r.start_date) return [];
  const out = [];
  for (let i = 0; i < 400; i++) {
    const d = addOccur(r.start_date, r.frequency || 'Monthly', i);
    if (d > upTo || (r.end_date && d > r.end_date)) break;
    if (!r.last_generated || d > r.last_generated) out.push(d);
  }
  return out;
}
export function nextDue(r) {
  if (!r.active || !r.start_date) return null;
  for (let i = 0; i < 1000; i++) {
    const d = addOccur(r.start_date, r.frequency || 'Monthly', i);
    if (r.end_date && d > r.end_date) return null;
    if (d > (r.last_generated || '') && d >= today()) return d;
  }
  return null;
}
export const monthlyEquivalent = r => (Number(r.amount) || 0) * (r.frequency === 'Weekly' ? 52 / 12 : 1 / (STEP[r.frequency] || 1));
export function pendingRecurring() {
  return S.all('Recurring').flatMap(r => dueDates(r).map(date => ({ r, date })));
}

// ── Loans ───────────────────────────────────────────────────────────
export function amortize(outstanding, ratePct, emi, maxMonths = 600) {
  const r = (Number(ratePct) || 0) / 1200; let bal = Number(outstanding) || 0; const rows = [];
  emi = Number(emi) || 0;
  if (bal <= 0 || emi <= 0 || emi <= bal * r) return { rows, months: emi > 0 && bal > 0 ? Infinity : 0, interest: 0 };
  let interest = 0;
  for (let m = 1; m <= maxMonths && bal > 0.5; m++) {
    const int = bal * r, prin = Math.min(emi - int, bal);
    bal -= prin; interest += int;
    rows.push({ m, interest: int, principal: prin, balance: Math.max(0, bal) });
  }
  return { rows, months: rows.length, interest };
}
export function prepayment(outstanding, ratePct, emi, extra) {
  const base = amortize(outstanding, ratePct, emi);
  const after = Math.max(0, outstanding - extra);
  const tenure = amortize(after, ratePct, emi);
  const r = ratePct / 1200, n = base.months;
  const newEmi = n && isFinite(n) ? (r ? after * r / (1 - Math.pow(1 + r, -n)) : after / n) : 0;
  const lowerEmi = amortize(after, ratePct, newEmi);
  return { base, reduceTenure: { months: tenure.months, saved: base.interest - tenure.interest },
    reduceEmi: { emi: newEmi, saved: base.interest - lowerEmi.interest } };
}

// ── Goals ───────────────────────────────────────────────────────────
/** Calendar months from today to a date (10 years from today is exactly 120). */
export function monthsLeft(date) {
  if (!date) return 0;
  const a = new Date(today() + 'T00:00:00Z'), b = new Date(String(date).slice(0, 10) + 'T00:00:00Z');
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(), d = b.getUTCDate() - a.getUTCDate();
  if (d < 0) { m--; d += 30.44; }
  return Math.max(0, m + d / 30.44);
}
export function goalStatus(g) {
  const w = wealth();
  let current;
  if (g.track_by === 'Manual') current = Number(g.saved_manual) || 0;
  else if (g.track_by === 'Net Worth') current = w.netWorth;
  else if (g.track_by === 'Linked') { const ids = String(g.linked_ids || '').split(',').filter(Boolean);
    current = ids.reduce((s, id) => { const a = S.get('Assets', id); if (a) return s + assetValue(a); const ac = S.get('Accounts', id); return s + (ac ? Math.max(0, accountBalance(ac)) : 0); }, 0); }
  else current = allocation().by[g.track_by] || w.byClass[g.track_by] || 0;
  const months = monthsLeft(g.target_date);
  const target = (Number(g.target_amount) || 0) * Math.pow(1 + (Number(g.inflation) || 0) / 100, months / 12);
  const r = (Number(g.expected_return) || 0) / 1200;
  const grow = (pv, pmt, n) => r ? pv * Math.pow(1 + r, n) + pmt * (Math.pow(1 + r, n) - 1) / r : pv + pmt * n;
  const projected = grow(current, Number(g.monthly_contribution) || 0, months);
  let needed = 0;
  if (current < target) {
    if (months < 1) needed = target - current;
    else { const fvNow = r ? current * Math.pow(1 + r, months) : current; const gap = Math.max(0, target - fvNow);
      needed = r ? gap * r / (Math.pow(1 + r, months) - 1) : gap / months; }
  }
  const pct = target ? Math.min(1, current / target) : 0;
  const status = current >= target ? 'Done' : projected >= target ? 'On track' : 'Off track';
  return { current, target, months, projected, needed, pct, status };
}

// ── Snapshots ───────────────────────────────────────────────────────
export function snapshotStats() {
  const s = snapshots();
  if (s.length < 2) return null;
  const first = s[0], last = s.at(-1);
  let best = null;
  for (let i = 1; i < s.length; i++) { const d = s[i].net_worth - s[i - 1].net_worth; if (!best || d > best.d) best = { d, date: s[i].date }; }
  return { growth: last.net_worth - first.net_worth, growthPct: first.net_worth ? (last.net_worth - first.net_worth) / Math.abs(first.net_worth) : 0,
    best, avg: (last.net_worth - first.net_worth) / (s.length - 1) };
}

// ── XIRR (Newton + bisection fallback) ──────────────────────────────
export function xirr(flows) {
  const f = flows.filter(x => x.date && Number(x.amount)).map(x => ({ t: new Date(x.date), a: Number(x.amount) })).sort((x, y) => x.t - y.t);
  if (!f.some(x => x.a < 0) || !f.some(x => x.a > 0)) return null;
  const t0 = f[0].t;
  const npv = r => f.reduce((s, x) => s + x.a / Math.pow(1 + r, (x.t - t0) / (365 * 864e5)), 0);
  let lo = -0.99, hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
}

// ── Essentials ──────────────────────────────────────────────────────
export function essentials() {
  const m = ym();
  const months = [1, 2, 3].map(k => addMonths(m, -k)).filter(x => S.all('Transactions').some(t => t.date.startsWith(x)));
  const n = Math.max(1, months.length);
  const sum = months.reduce((acc, x) => { const t = totals(txInRange(...monthRange(x))); acc.income += t.income; acc.spending += t.spending; acc.invested += t.invested; return acc; }, { income: 0, spending: 0, invested: 0 });
  const num = k => { const v = S.setting(k); return v === '' ? null : Number(v); };
  const income = num('profile_monthly_income') ?? sum.income / n;
  const expense = num('profile_monthly_expense') ?? sum.spending / n;
  const savings = num('profile_monthly_savings') ?? income - expense;
  const age = num('profile_age');
  const w = wealth();
  const ef = activeAssets().filter(a => a.emergency_fund).reduce((s, a) => s + assetValue(a), 0)
    + activeAccounts().filter(a => a.emergency_fund).reduce((s, a) => s + Math.max(0, accountBalance(a)), 0);
  const emi = activeLiabilities().reduce((s, l) => s + (Number(l.emi) || 0), 0);
  const efTarget = Number(S.setting('emergency_months_target')) || 6, srTarget = (Number(S.setting('savings_rate_target')) || 20) / 100;
  const clamp = x => Math.max(0, Math.min(100, Math.round(x)));
  const nwYears = expense ? w.netWorth / (expense * 12) : 0, nwTarget = age ? Math.max(1, (age - 20) / 2) : 10;
  const checks = [
    { key: 'runway', name: 'Emergency fund runway', value: expense ? ef / expense : 0, fmt: v => v.toFixed(1) + ' months', target: `${efTarget} months`,
      score: clamp((expense ? ef / expense : 0) / efTarget * 100), tip: 'Months your emergency-fund holdings and accounts can cover your expenses.' },
    { key: 'savings', name: 'Savings rate', value: income ? savings / income : 0, fmt: v => (v * 100).toFixed(0) + '%', target: `${Math.round(srTarget * 100)}%+`,
      score: clamp((income ? savings / income : 0) / srTarget * 100), tip: 'Share of your income you keep each month.' },
    { key: 'emi', name: 'EMI to income', value: income ? emi / income : 0, fmt: v => (v * 100).toFixed(0) + '%', target: 'Under 30%',
      score: clamp(income ? (emi / income <= 0.3 ? 100 : 100 - (emi / income - 0.3) / 0.3 * 100) : (emi ? 0 : 100)), tip: 'Loan EMIs as a share of income. Lenders get uneasy above 40%.' },
    { key: 'debt', name: 'Debt to assets', value: w.assets ? w.liabilities / w.assets : 0, fmt: v => (v * 100).toFixed(0) + '%', target: 'Under 30%',
      score: clamp(w.assets ? (w.liabilities / w.assets <= 0.3 ? 100 : 100 - (w.liabilities / w.assets - 0.3) / 0.5 * 100) : 100), tip: 'How much of what you own is funded by loans.' },
    { key: 'invest', name: 'Investment rate', value: income ? sum.invested / n / income : 0, fmt: v => (v * 100).toFixed(0) + '%', target: '20%+',
      score: clamp((income ? sum.invested / n / income : 0) / 0.2 * 100), tip: 'Share of income going into investments.' },
    { key: 'nw', name: 'Net worth ÷ yearly expenses', value: nwYears, fmt: v => v.toFixed(1) + ' years', target: `${nwTarget.toFixed(0)}+ years`,
      score: clamp(nwYears / nwTarget * 100), tip: 'Years your net worth could fund your lifestyle. The target grows with age.' },
  ];
  const score = Math.round(checks.reduce((s, c) => s + c.score, 0) / checks.length);
  return { income, expense, savings, age, ef, emi, months: months.length, checks, score, autoIncome: sum.income / n, autoExpense: sum.spending / n };
}
export const grade = s => s >= 80 ? 'Healthy' : s >= 50 ? 'Needs work' : 'At risk';

// ── Loan terms (principal, rate, start, due date) ───────────────────
const addMo = (iso, n) => {   // pure date arithmetic: no time zones involved
  let [y, m, d] = iso.split('-').map(Number); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(d, dim)).padStart(2, '0')}`; };
const monthsBetween = (a, b) => { const x = new Date(a), y = new Date(b); return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth(); };
/** Full schedule from the loan's terms, or null when terms are missing. EMI is worked out from principal, rate and tenure, like the bank's. */
export function loanTerms(l) {
  const P = Number(l.principal) || 0, rate = Number(l.interest_rate) || 0, start = l.start_date, end = l.due_date;
  if (!P || !start || !end || end <= start) return null;
  const first = l.first_emi_date || addMo(start, 1);
  const n = Math.max(1, monthsBetween(first, end) + 1), r = rate / 1200;
  const emi = r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n;
  const rows = []; let bal = P;
  for (let k = 1; k <= n; k++) { const int = bal * r, prin = k === n ? bal : Math.min(emi - int, bal); bal = Math.max(0, bal - prin); rows.push({ k, date: addMo(first, k - 1), emi: int + prin, interest: int, principal: prin, balance: bal }); }
  const t = today(), past = rows.filter(x => x.date <= t).length;
  const interest = rows.reduce((s, x) => s + x.interest, 0);
  return { P, rate, emi, n, rows, past, interest, payable: P + interest, first, next: rows[past]?.date || null, start, end };
}
/** Prepayment on the scheduled path: extra paid once (now) or every `every` months, applied after the current instalment. */
export function loanPrepay(T, extra, every = 0, mode = 'tenure') {
  const r = T.rate / 1200; let bal = T.past ? T.rows[T.past - 1].balance : T.P, emi = T.emi, interest = T.rows.slice(0, T.past).reduce((s, x) => s + x.interest, 0), paid = 0, k = T.past;
  const take = x => { const v = Math.min(x, bal); bal -= v; paid += v; };
  take(extra);
  if (mode === 'emi') { const left = T.n - k; emi = r ? bal * r / (1 - Math.pow(1 + r, -left)) : bal / Math.max(1, left); }
  let lastDate = T.rows[Math.max(0, k - 1)]?.date || T.first;
  while (bal > 0.5 && k < T.n + 600) { k++; const int = bal * r; interest += int; bal = Math.max(0, bal - Math.min(emi - int, bal)); lastDate = addMo(T.first, k - 1);
    if (every && bal > 0.5 && (k - T.past) % every === 0) take(extra); }
  return { months: k, saved: T.interest - interest, interest, paid, end: lastDate, emi };
}
