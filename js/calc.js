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

export function txInRange(from, to) {
  return S.all('Transactions').filter(t => t.date >= from && t.date <= to);
}
export const monthRange = ymStr => [monthStart(ymStr), `${ymStr}-31`];

/** Income / spending / invested for a list of transactions (FinBoom's rules). */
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
export const assetValue = a => Number(a.current_value) || 0;   // INR only for now
export function wealth() {
  const accs = activeAccounts().map(a => ({ a, bal: accountBalance(a) }));
  const accAssets = accs.filter(x => x.bal > 0).reduce((s, x) => s + x.bal, 0);
  const accDebt = accs.filter(x => x.bal < 0).reduce((s, x) => s - x.bal, 0);
  const byClass = {};
  for (const a of S.all('Assets')) byClass[a.category || 'Other'] = (byClass[a.category || 'Other'] || 0) + assetValue(a);
  byClass['Cash & Savings'] = (byClass['Cash & Savings'] || 0) + accAssets;
  const byLiab = {};
  for (const l of S.all('Liabilities')) byLiab[l.type || 'Other'] = (byLiab[l.type || 'Other'] || 0) + (Number(l.outstanding) || 0);
  if (accDebt) byLiab['Credit Card'] = (byLiab['Credit Card'] || 0) + accDebt;
  const assets = Object.values(byClass).reduce((a, b) => a + b, 0);
  const liabilities = Object.values(byLiab).reduce((a, b) => a + b, 0);
  return { assets, liabilities, netWorth: assets - liabilities, byClass, byLiab };
}

export function investments() {
  let invested = 0, value = 0;
  for (const a of S.all('Assets')) if (Number(a.invested) > 0) { invested += Number(a.invested); value += assetValue(a); }
  return { invested, value, gain: value - invested, pct: invested ? (value - invested) / invested : 0 };
}

export function snapshots() { return [...S.all('Snapshots')].sort((a, b) => a.date.localeCompare(b.date)); }
