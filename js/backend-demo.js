// Demo backend: same interface as the Google backend, but data lives only in this browser.
import { TABS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS, SCHEMA_VERSION } from './schema.js';

const BASE_KEY = 'mm_demo_db_v2';
// Profiles in demo mode: each one is its own data set in this browser.
const PKEY = 'mm_demo_profiles', AKEY = 'mm_demo_profile';
const readProfiles = () => { try { const l = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (Array.isArray(l) && l.length) return l; } catch {} return [{ id: 'main', name: 'Me', emoji: '🙂', color: '#2563eb', primary: true }]; };
let active = localStorage.getItem(AKEY) || 'main';
const KEYOF = id => id === 'main' ? BASE_KEY : `${BASE_KEY}_${id}`;
let KEY = KEYOF(active);
export const name = 'demo';
export const isConfigured = () => true;
export const sheetUrl = () => null;

let db = null;
const user = { email: 'demo@example.com', name: 'Demo user' };

export async function signIn() { return user; }
export function currentUser() { return user; }
export function hasValidToken() { return true; }
export function signOut() { readProfiles().forEach(p => localStorage.removeItem(KEYOF(p.id))); [PKEY, AKEY].forEach(k => localStorage.removeItem(k)); active = 'main'; KEY = KEYOF(active); db = null; }
export const cacheId = () => active === 'main' ? 'demo' : `demo_${active}`;
export async function listProfiles() { return readProfiles(); }
export const activeProfile = () => active;
export async function switchProfile(id) { active = id; KEY = KEYOF(id); localStorage.setItem(AKEY, id); db = null; await connect(); }
export async function createProfile(meta, { copyFrom } = {}) {
  const id = 'p' + Date.now().toString(36), list = readProfiles(); list.push({ id, ...meta }); localStorage.setItem(PKEY, JSON.stringify(list));
  localStorage.setItem(KEYOF(id), JSON.stringify(blank(copyFrom))); return id;
}
export async function updateProfile(id, meta) { localStorage.setItem(PKEY, JSON.stringify(readProfiles().map(p => p.id === id ? { ...p, ...meta } : p))); }
export async function deleteProfile(id) { localStorage.setItem(PKEY, JSON.stringify(readProfiles().filter(p => p.id !== id))); localStorage.removeItem(KEYOF(id)); }
/** An empty data set: default categories and settings (optionally your categories, rules and settings from another profile). */
function blank(copyFrom) {
  const s = Object.fromEntries(Object.keys(TABS).map(t => [t, []]));
  s.Categories = copyFrom?.Categories?.length ? structuredClone(copyFrom.Categories) : DEFAULT_CATEGORIES.map(c => ({ ...c }));
  s.Settings = copyFrom?.Settings?.length ? structuredClone(copyFrom.Settings).filter(x => !/^(import_log|dismissed|fx_|profile_)/.test(x.key)) : Object.entries({ ...DEFAULT_SETTINGS, schema_version: String(SCHEMA_VERSION) }).map(([key, value]) => ({ key, value, description: '' }));
  if (copyFrom?.Rules) s.Rules = structuredClone(copyFrom.Rules);
  return s;
}

const iso = d => d.toISOString().slice(0, 10);
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const monthDay = (monthsBack, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - monthsBack); d.setDate(day); return iso(d); };

function seed() {
  const now = new Date().toISOString();
  const s = Object.fromEntries(Object.keys(TABS).map(t => [t, []]));
  s.Categories = DEFAULT_CATEGORIES.map(c => ({ ...c }));
  s.Settings = Object.entries({ ...DEFAULT_SETTINGS, schema_version: String(SCHEMA_VERSION), sip_budget: '45000' })
    .map(([key, value]) => ({ key, value, description: '' }));
  const acc = (id, name, type, bank, opening, ef = false) => ({ id, name, type, bank, last4: '', opening_balance: opening,
    balance_as_of: monthDay(3, 1), currency: 'INR', emergency_fund: ef, exclude_allocation: false, archived: false, created_at: now, updated_at: now });
  s.Accounts = [acc('acc_hdfc', 'HDFC Savings', 'Bank account', 'HDFC Bank', 320000, true), acc('acc_cash', 'Cash', 'Cash', '', 6000),
    acc('acc_cc', 'HDFC Credit Card', 'Credit card', 'HDFC Bank', -12000), acc('acc_zer', 'Zerodha', 'Broker', 'Zerodha', 15000)];
  let n = 0;
  const tx = (date, type, category, description, amount, account_id, extra = {}) =>
    s.Transactions.push({ id: `tx_demo${++n}`, date, type, category, description, amount, account_id, to_account_id: '', tags: '',
      source: 'One-off', recurring_id: '', notes: '', created_at: now, updated_at: now, ...extra });
  for (const m of [2, 1, 0]) {
    const rec = { source: 'Recurring' };
    tx(monthDay(m, 1), 'Income', 'Salary', 'Salary', 168000, 'acc_hdfc', rec);
    tx(monthDay(m, 1), 'Expense', 'Housing & Rent', 'Rent', 20000, 'acc_hdfc', rec);
    tx(monthDay(m, 5), 'Expense', 'Investment', 'UTI Nifty 50 Index Fund', 22500, 'acc_hdfc', rec);
    tx(monthDay(m, 5), 'Expense', 'Investment', 'Parag Parikh Flexi Cap', 13500, 'acc_hdfc', rec);
    tx(monthDay(m, 5), 'Expense', 'Investment', 'Motilal Oswal Nasdaq 100 FoF', 9000, 'acc_hdfc', rec);
    tx(monthDay(m, 5), 'Expense', 'Subscriptions', 'Netflix + Spotify', 650, 'acc_cc', rec);
    if (m > 0) {
      tx(monthDay(m, 4), 'Expense', 'Groceries', 'BigBasket + DMart', 12000 + m * 900, 'acc_cc');
      tx(monthDay(m, 10), 'Expense', 'Utilities', 'Electricity + broadband', 4100 + m * 100, 'acc_hdfc', rec);
      tx(monthDay(m, 14), 'Expense', 'Food & Dining', 'Swiggy & Zomato', 7800 + m * 600, 'acc_cc');
      tx(monthDay(m, 20), 'Expense', 'Shopping', 'Amazon & Myntra', 6400 + m * 1500, 'acc_cc');
      tx(monthDay(m, 26), 'Transfer', 'Credit Card Payment', 'Credit card bill', 27000, 'acc_hdfc', { to_account_id: 'acc_cc' });
    }
  }
  tx(daysAgo(6), 'Expense', 'Groceries', 'BigBasket + DMart', 14200, 'acc_cc');
  tx(daysAgo(4), 'Expense', 'Food & Dining', 'Swiggy & Zomato', 9600, 'acc_cc');
  tx(daysAgo(2), 'Expense', 'Transport', 'Uber & fuel', 5200, 'acc_hdfc');
  tx(daysAgo(1), 'Income', 'Dividend', 'Dividend payout', 3200, 'acc_zer');
  tx(daysAgo(0), 'Expense', 'Utilities', 'Electricity + broadband', 4300, 'acc_hdfc', { source: 'Recurring' });
  const asset = (id, name, category, asset_type, invested, current_value, extra = {}) => ({ id, name, category, asset_type, units: '', avg_price: '',
    bought_on: '', invested, current_value, currency: 'INR', ticker: '', account_id: '', geography: 'India', count_monthly_investment: false,
    emergency_fund: false, exclude_allocation: false, interest_rate: '', maturity_date: '', counterparty: '', expected_back: '', realized_gain: 0, status: 'active', tags: '', notes: '', created_at: now, updated_at: now, ...extra });
  s.Assets = [asset('as_flat', '2BHK, Whitefield', 'Real Estate', 'Property', 5000000, 6500000),
    asset('as_nifty', 'UTI Nifty 50 Index Fund', 'Equity', 'Equity Mutual Fund', 610000, 862000, { count_monthly_investment: true }),
    asset('as_epf', 'EPF / VPF', 'Debt', 'EPF / VPF', 781000, 781000),
    asset('as_ppfc', 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth', 'Equity', 'Equity Mutual Fund', 480000, 634000, { count_monthly_investment: true, ticker: 'AMFI:122639', units: 6527.3, avg_price: 73.54, last_price: 97.13 }),
    asset('as_ppf', 'PPF (SBI)', 'Debt', 'PPF', 523000, 523000),
    asset('as_nasdaq', 'Motilal Oswal Nasdaq 100 FoF', 'Equity', 'Equity Mutual Fund', 310000, 420000, { geography: 'USA' }),
    asset('as_hdfcb', 'HDFC Bank Limited', 'Equity', 'Direct Stock', 180750, 241750, { units: 250, avg_price: 723, ticker: 'NSE:HDFCBANK', last_price: 967 }),
    asset('as_fd', 'SBI Fixed Deposit', 'Debt', 'Bank FD', 500000, 500000, { emergency_fund: true, interest_rate: 7.1, bought_on: '2025-12-01', maturity_date: '2028-12-01' }),
    asset('as_ravi', 'Loan to Ravi', 'Debt', 'Loan Given', 20000, 12000, { counterparty: 'Ravi', bought_on: monthDay(4, 12), expected_back: monthDay(-3, 1), count_monthly_investment: false }),
    asset('as_sgb', 'Sovereign Gold Bond', 'Commodities', 'Digital (ETF / SGB / MF)', 250000, 318000)];
  const liab = (id, name, type, outstanding, interest_rate, emi, start_date, principal, lender) => ({ id, name, type, lender, currency: 'INR', outstanding,
    interest_rate, emi, start_date, principal, due_date: '', first_emi_date: '', account_id: 'acc_hdfc', status: 'active', notes: '', created_at: now, updated_at: now });
  s.Liabilities = [liab('li_home', 'SBI Home Loan', 'Home Loan', 3820000, 8.5, 38500, '2019-06-15', 4500000, 'SBI'),
    liab('li_car', 'Car Loan (Axis)', 'Vehicle Loan', 418000, 9.2, 13200, '2023-03-01', 750000, 'Axis Bank')];
  const nwNow = 6800000;
  s.Snapshots = Array.from({ length: 8 }, (_, i) => ({ id: `sn_demo${i}`, date: monthDay(8 - i, 10),
    net_worth: Math.round(nwNow * (0.88 + i * 0.015)), total_assets: Math.round(nwNow * (0.88 + i * 0.015) + 4300000), total_liabilities: 4300000, breakdown: '', note: i === 0 ? 'Year start' : i === 5 ? 'Bonus received' : '', created_at: now, updated_at: now }));
  s.Goals = [
    { id: 'go_ef', name: 'Emergency fund', template: 'Emergency Fund', target_amount: 400000, currency: 'INR', target_date: monthDay(-7, 28), track_by: 'Manual', linked_ids: '', saved_manual: 250000, monthly_contribution: 20000, inflation: 0, expected_return: 6, notes: '', created_at: now, updated_at: now },
    { id: 'go_car', name: 'Car upgrade', template: 'Car Purchase', target_amount: 800000, currency: 'INR', target_date: monthDay(-24, 28), track_by: 'Manual', linked_ids: '', saved_manual: 120000, monthly_contribution: 15000, inflation: 6, expected_return: 10, notes: '', created_at: now, updated_at: now },
    { id: 'go_ret', name: 'Retirement corpus', template: 'Retirement Corpus', target_amount: 50000000, currency: 'INR', target_date: '2056-12-31', track_by: 'Net Worth', linked_ids: '', saved_manual: '', monthly_contribution: 45000, inflation: 6, expected_return: 11, notes: '', created_at: now, updated_at: now }];
  const rec = (id, type, description, category, amount, account_id, frequency, start_date, last_generated) => ({ id, type, description, category, amount, account_id,
    frequency, start_date, end_date: '', active: true, asset_id: '', last_generated, tags: '', notes: '', created_at: now, updated_at: now });
  const d0 = new Date().getDate(), upto = day => monthDay(day <= d0 ? 0 : 1, day);
  s.Recurring = [rec('re_sal', 'Income', 'Salary', 'Salary', 168000, 'acc_hdfc', 'Monthly', monthDay(6, 1), upto(1)),
    rec('re_rent', 'Expense', 'Rent', 'Housing & Rent', 20000, 'acc_hdfc', 'Monthly', monthDay(6, 1), upto(1)),
    rec('re_elec', 'Expense', 'Electricity + broadband', 'Utilities', 4300, 'acc_hdfc', 'Monthly', monthDay(6, 10), upto(10)),
    rec('re_ott', 'Expense', 'Netflix + Spotify', 'Subscriptions', 650, 'acc_cc', 'Monthly', monthDay(6, 5), upto(5)),
    rec('re_sip', 'Expense', 'Index fund SIPs', 'Investment', 45000, 'acc_hdfc', 'Monthly', monthDay(6, 5), upto(5)),
    rec('re_gym', 'Expense', 'Gym membership', 'Personal Care', 1800, 'acc_cc', 'Monthly', monthDay(6, 1), monthDay(1, 1))];
  const ym = iso(new Date()).slice(0, 7);
  s.Budgets = [['Housing & Rent', 20000], ['Groceries', 14000], ['Food & Dining', 9000], ['Transport', 6000], ['Utilities', 5000],
    ['Shopping', 8000], ['Subscriptions', 1000], ['Entertainment', 3000]].map(([category, amount], i) =>
    ({ id: `bu_demo${i}`, month: ym, category, amount, created_at: now, updated_at: now }));
  s.SipPlan = [['UTI Nifty 50 Index Fund', 50], ['Parag Parikh Flexi Cap', 30], ['Motilal Oswal Nasdaq 100 FoF', 20]]
    .map(([instrument, percent], i) => ({ id: `sp_demo${i}`, instrument, asset_id: '', percent, notes: '', created_at: now, updated_at: now }));
  s.Rules = [['swiggy', 'Food & Dining'], ['zomato', 'Food & Dining'], ['uber', 'Transport'], ['bigbasket', 'Groceries'], ['amazon', 'Shopping']]
    .map(([contains, category], i) => ({ id: `ru_demo${i}`, contains, category, created_at: now, updated_at: now }));
  return s;
}

const persist = () => localStorage.setItem(KEY, JSON.stringify(db));
const keyOf = tab => TABS[tab][0];

export async function connect() {
  db = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (!db) { db = seed(); persist(); }
  return 'demo';
}
export async function loadAll() { return structuredClone(db); }
export async function insert(tab, obj) { db[tab].push(structuredClone(obj)); persist(); }
export async function insertMany(tab, objs) { for (const o of objs) db[tab].push(structuredClone(o)); persist(); }
export async function update(tab, key, obj) {
  const k = keyOf(tab); const i = db[tab].findIndex(r => String(r[k]) === String(key));
  if (i < 0) db[tab].push(structuredClone(obj)); else db[tab][i] = structuredClone(obj);
  persist();
}
export async function remove(tab, key) { const k = keyOf(tab); db[tab] = db[tab].filter(r => String(r[k]) !== String(key)); persist(); }
export async function exportXlsx() { return null; }
