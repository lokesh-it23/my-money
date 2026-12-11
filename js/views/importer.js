import { lucide } from '../caticons.js';
// Import: bulk-add assets (broker holdings or the standard template) and income & expenses (bank statements or the standard CSV).
// Files are read on the device; nothing is uploaded anywhere except into the user's own sheet.
import * as S from '../store.js';
import * as C from '../calc.js';
import { inr, esc, toast, options } from '../ui.js';
import { icon } from '../icons.js';

const ui = { tab: 'assets', aMode: 'broker', update: true, broker: 'Zerodha', defCls: 'Stocks & Equity', tMode: 'bank', bank: 'HDFC Bank', preview: null };

const TILE = { Zerodha: ['#387ed1', 'Z'], Groww: ['#00d09c', 'G'], INDmoney: ['#000', 'IN'], Upstox: ['#6b2fa0', 'U'], 'ICICI Direct': ['#f37021', 'I'], CDSL: ['#0b4ea2', 'C'], 'Angel One': ['#e63946', 'A'],
  '5paisa': ['#0072bc', '5p'], Kuvera: ['#7b2ff7', 'K'], 'CAMS / KFintech': ['#1a6e8e', 'CAS'], Dhan: ['#d38c02', 'd'], 'Kotak Neo': ['#ed232a', 'K'], 'HDFC Securities': ['#004c8f', 'H'], Vested: ['#1abc9c', 'V'], 'Interactive Brokers': ['#d81b1b', 'IB'], 'Other / generic': ['#55514b', '•'],
  'HDFC Bank': ['#004c8f', 'HDFC'], SBI: ['#22409a', 'SBI'], 'ICICI Bank': ['#f37021', 'ICICI'], 'Axis Bank': ['#97144d', 'AXIS'], 'Kotak Mahindra Bank': ['#ed232a', 'KOTAK'], 'IDFC FIRST Bank': ['#9c1d26', 'IDFC'], 'Punjab National Bank': ['#a01c2c', 'PNB'], 'Yes Bank': ['#0055a5', 'YES'],
  'IndusInd Bank': ['#8b1d2c', 'IIB'], 'Federal Bank': ['#00539c', 'FED'], 'Bank of Baroda': ['#f26522', 'BOB'], 'Canara Bank': ['#00a0e3', 'CAN'], 'Union Bank of India': ['#d71f26', 'UBI'],
  'Bank of India': ['#ef7f1a', 'BOI'], 'Indian Bank': ['#1f3f8f', 'IB'], 'AU Small Finance Bank': ['#ec6608', 'AU'], 'RBL Bank': ['#1c2c64', 'RBL'], 'IDBI Bank': ['#00836c', 'IDBI'], 'Credit card statement': ['#334155', 'CC'] };
const tile = n => { const [c, t] = TILE[n] || ['#55514b', n.slice(0, 1)]; return `<span class="brand-tile" style="background:${c}">${esc(t)}</span>`; };
// Where to get the file — exact menu paths from each broker's own help pages. [steps, tip]
const BROKERS = {
  Zerodha: [['Open console.zerodha.com (or Kite app → tap your User ID → Console → Portfolio)', 'Portfolio → Holdings', 'Tap XLSX beside Download'], 'One file has two sheets — Equity and Mutual Funds (Coin). We read both.'],
  Groww: [['Groww app or groww.in → your profile', 'Reports → Stocks → Holdings statement', 'Pick today\'s date and download as Excel'], 'Mutual funds: Reports → Mutual funds → holdings / capital gains, as Excel.'],
  Upstox: [['Website: Upstox icon → My account → Reports → Holdings report', 'Filters → pick the date → Get Report', 'Download → Excel'], 'App: tap the Wallet icon → Reports → Holding Report.'],
  'Angel One': [['Angel One app → Portfolio', 'Choose Equity, Mutual Funds or SGB', 'Download the holdings statement as Excel'], ''],
  Dhan: [['web.dhan.co → Profile → Journal by Dhan', 'Holdings Summary → pick the date', 'Click CSV or Excel'], 'In the Dhan app you can only email it to yourself — download that attachment.'],
  'ICICI Direct': [['icicidirect.com → Portfolio → Equity (or Mutual Funds)', 'Use the Download / Export option', 'Save as Excel or CSV'], ''],
  'HDFC Securities': [['hdfcsec.com → Portfolio → Holdings', 'Export to Excel'], ''],
  Kuvera: [['kuvera.in → Portfolio', 'Use Download / Export on the holdings list'], 'If your account has no export, download a CAS from mfcentral.com instead.'],
  INDmoney: [['INDmoney app → Investments → Stocks or Mutual funds', '⋯ menu → Export holdings'], ''],
  '5paisa': [['5paisa → Portfolio → Holdings', 'Download'], ''],
  'Kotak Neo': [['Kotak Neo → Portfolio → Holdings', 'Download (CSV)'], ''],
  Vested: [['Vested → Portfolio', 'Download holdings (CSV)'], 'Values are in USD — we keep the currency and convert with live rates.'],
  'Interactive Brokers': [['Client Portal → Performance & Reports → Statements', 'Activity statement → format CSV', 'We read the Open Positions section'], ''],
  CDSL: [['cdslindia.com → Easiest login → Holdings', 'Download (Excel)'], ''],
  'CAMS / KFintech': [['mfcentral.com or camsonline.com', 'Request a Consolidated Account Statement (CAS) — detailed', 'Choose Excel if offered'], 'PDF CAS files can\'t be read here yet.'],
  'Other / generic': [['Any CSV or Excel export', 'It needs a name column, and quantity or value columns'], 'Not sure? Download our template from Standard Import.'],
};
const BANKS = {
  'HDFC Bank': 'NetBanking → Accounts → Statement → choose period → Download as Excel/Delimited.',
  SBI: 'YONO / OnlineSBI → Account statement → choose period → Download Excel.',
  'ICICI Bank': 'Internet banking → Bank accounts → Statement → Download as XLS.',
  'Axis Bank': 'Internet banking → Accounts → Statement → Download CSV/Excel.',
  'Kotak Mahindra Bank': 'Net banking → Statement → Download CSV.',
  'IDFC FIRST Bank': 'Accounts → Statement → Download (Excel).',
  'Punjab National Bank': 'Accounts → Account statement → Download (Excel).',
  'Yes Bank': 'Accounts → Statement → Download (Excel/CSV).',
  'IndusInd Bank': 'Net banking → Accounts → Account statement → Download (Excel).',
  'Federal Bank': 'FedNet → Accounts → Statement → Download (Excel/CSV).',
  'Bank of Baroda': 'bob World → Accounts → Statement → Download (Excel).',
  'Canara Bank': 'Net banking → Accounts → Account statement → Download (Excel).',
  'Union Bank of India': 'Vyom / net banking → Accounts → Statement → Download (Excel).',
  'Bank of India': 'Star Connect → Accounts → Statement → Download (Excel).',
  'Indian Bank': 'IndOASIS / net banking → Accounts → Statement → Download (Excel).',
  'AU Small Finance Bank': 'AU 0101 → Accounts → Statement → Download (Excel).',
  'RBL Bank': 'Net banking → Accounts → Statement → Download (Excel).',
  'IDBI Bank': 'Net banking → Accounts → Statement → Download (Excel).',
  'Credit card statement': 'Your card\'s net banking / app → Statement → choose month → Download as Excel or CSV (PDF can\'t be read yet). Spends become expenses; payments become income — or mark them as transfers.',
  'Other / generic': 'Any CSV or Excel statement with a date column and either amount or debit/credit columns.',
};
// Default class for template rows without a class column → [category, asset_type]
const DEF_CLASS = { 'Stocks & Equity': ['Equity', 'Direct Stock'], 'Equity Funds': ['Equity', 'Equity Mutual Fund'], 'Gold & Silver': ['Commodities', 'Physical Gold / Silver'],
  'FD & RD': ['Debt', 'Bank FD'], 'EPF / PPF / NPS': ['Debt', 'EPF / VPF'], 'Real Estate': ['Real Estate', 'Property'], 'Cash & Savings': ['Cash & Savings', 'Savings Account'],
  International: ['Equity', 'Direct Stock'], Bonds: ['Debt', 'Bond / Debenture'], 'Debt Funds': ['Debt', 'Debt Mutual Fund'], 'Liquid Funds': ['Debt', 'Liquid Fund'],
  Crypto: ['Crypto', 'Crypto Token'], 'Employer Stock': ['Equity', 'ESOP / RSU'], SSY: ['Debt', 'SSY'], 'Arbitrage Funds': ['Equity', 'Arbitrage Fund'], Commodities: ['Commodities', 'Digital (ETF / SGB / MF)'],
  ULIP: ['Equity', 'ULIP'], 'Moneyback Insurance': ['Debt', 'Moneyback'], 'Endowment Plans': ['Debt', 'Endowment'], Other: ['Other', 'Other'] };

const guide = g => { const [steps, tip] = Array.isArray(g) ? g : [g.split(' → '), '']; return `<ol class="guide">${steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>${tip ? `<p class="xs muted" style="margin:.375rem 0 0">${esc(tip)}</p>` : ''}`; };
// ── File reading ────────────────────────────────────────────────────
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  const sep = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}
export function toIsoDate(s) {
  if (typeof s === 'number' && s > 20000 && s < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + s * 864e5); return d.toISOString().slice(0, 10); }   // Excel serial date
  s = String(s ?? '').trim(); let m;
  const mon = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if ((m = s.match(/^(\d{1,2})[\/\-. ]([A-Za-z]{3,4})[\/\-., ]+(\d{2,4})/)) && mon[m[2].toLowerCase()]) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${String(mon[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return '';
}
async function loadXlsx() {             // SheetJS (Apache-2.0) ships with the app, so Excel works offline too
  if (window.XLSX) return window.XLSX;
  await new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'js/vendor/xlsx.full.min.js'; s.onload = ok; s.onerror = () => bad(new Error('Could not load the Excel reader. Save the file as CSV and try again.')); document.head.appendChild(s); });
  return window.XLSX;
}
/** Every sheet of the file as rows: [{ name, rows }]. Works out the type from the file itself, not only its name
 *  (files picked from Drive or WhatsApp on a phone often lose their extension). */
async function readSheets(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), head = buf.slice(0, 8), n = file.name.toLowerCase();
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) throw new Error('This is a PDF. PDF statements can\'t be read yet — download the Excel or CSV version instead.');
  const zip = head[0] === 0x50 && head[1] === 0x4b, ole = head[0] === 0xd0 && head[1] === 0xcf;   // .xlsx is a zip; old .xls is OLE
  if (zip || ole || /\.(xlsx|xls|xlsm)$/.test(n)) {
    const X = await loadXlsx(); const wb = X.read(buf, { type: 'array' });
    return wb.SheetNames.map(name => ({ name, rows: X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' }).filter(r => r.some(x => String(x).trim())) })).filter(sh => sh.rows.length);
  }
  let text = new TextDecoder('utf-8').decode(buf); if (text.includes('\ufffd')) text = new TextDecoder('windows-1252').decode(buf);
  return [{ name: file.name, rows: parseCsv(text.replace(/^\ufeff/, '')) }];
}
const num = v => { if (typeof v === 'number') return v; const s = String(v ?? '').replace(/[₹$,\s]/g, '').replace(/^\((.*)\)$/, '-$1'); const x = parseFloat(s); return isNaN(x) ? 0 : x; };
const norm = h => String(h ?? '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
/** Finds the header row (broker and bank exports often start with a few lines of account info). */
function findHeader(rows, keys) {
  let best = 0, bi = 0;
  rows.slice(0, 40).forEach((r, i) => { const hs = r.map(norm); const score = keys.filter(k => hs.some(h => k.some(w => h === w || h.startsWith(w + ' ')))).length; if (score > best) { best = score; bi = i; } });
  return best >= 2 ? bi : -1;
}
const pick = (hs, ...alts) => { for (const a of alts) { const i = hs.findIndex(h => h === a); if (i >= 0) return i; } for (const a of alts) { const i = hs.findIndex(h => h.startsWith(a)); if (i >= 0) return i; } return -1; };

// ── Asset parsing ───────────────────────────────────────────────────
const A_NAME = ['instrument', 'symbol', 'stock', 'scrip name', 'scrip', 'stock name', 'scheme name', 'scheme', 'fund name', 'security name', 'security', 'company name', 'company', 'trading symbol', 'tradingsymbol', 'name', 'asset name', 'fund'];
const A_QTY = ['qty', 'quantity', 'quantity available', 'available qty', 'total quantity', 'net qty', 'position', 'units', 'balance units', 'shares', 'no of shares', 'holding quantity', 'free quantity'];
const A_AVG = ['avg cost', 'average price', 'avg price', 'average buy price', 'average cost', 'buy avg', 'buy average', 'avg buy price', 'purchase nav', 'avg nav', 'average nav', 'avg trading price', 'purchase price', 'price per unit'];
const A_INV = ['invested', 'invested value', 'buy value', 'invested amount', 'cost value', 'total investment', 'purchase value', 'investment value', 'amount invested', 'total invested', 'cost basis', 'cost'];
const A_CUR = ['cur val', 'current value', 'closing value', 'market value', 'present value', 'current market value', 'value', 'valuation', 'total value'];
const A_LTP = ['ltp', 'closing price', 'previous closing price', 'prev close', 'current price', 'nav', 'last price', 'market price', 'current nav', 'close price', 'cmp', 'last traded price', 'mark price', 'close'];
// Platforms whose exports are in another currency when the file has no currency column.
const BROKER_CCY = { Vested: 'USD', 'Interactive Brokers': 'USD' };
const GEO = c => ({ INR: 'India', USD: 'USA', GBP: 'UK', EUR: 'Europe', JPY: 'Japan', HKD: 'Hong Kong', SGD: 'Singapore', CAD: 'Canada', AUD: 'Australia', CNY: 'China', TWD: 'Taiwan' }[c] || 'Global');
function parseAssets(rows, defCls) {
  const hi = findHeader(rows, [A_NAME, A_QTY, A_AVG, A_INV, A_CUR, A_LTP, ['isin']]);
  if (hi < 0) throw new Error('Couldn\'t find the columns. The file needs at least a name column and quantity or value columns.');
  const hs = rows[hi].map(norm);
  const c = { name: pick(hs, ...A_NAME), qty: pick(hs, ...A_QTY), avg: pick(hs, ...A_AVG), inv: pick(hs, ...A_INV), cur: pick(hs, ...A_CUR), ltp: pick(hs, ...A_LTP), isin: pick(hs, 'isin'),
    cls: pick(hs, 'asset class', 'class'), type: pick(hs, 'asset type', 'type', 'product type', 'category'), ccy: pick(hs, 'currency'), date: pick(hs, 'bought on', 'purchase date', 'date', 'investment date'),
    rate: pick(hs, 'interest rate', 'rate'), hint: pick(hs, 'instrument type', 'sector', 'scheme type', 'sub category', 'category'), mat: pick(hs, 'maturity date', 'maturity'), notes: pick(hs, 'notes', 'note', 'remarks'), ticker: pick(hs, 'ticker', 'code', 'scheme code') };
  if (c.name < 0) throw new Error('No name column found (for example "Instrument", "Symbol", "Scheme Name" or "Name").');
  const fundFile = hs.some(h => /scheme|fund|nav|folio/.test(h));
  const [dCat, dType] = DEF_CLASS[defCls] || DEF_CLASS['Stocks & Equity'];
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const name = String(r[c.name] ?? '').trim().replace(/-(E|BE|BZ|SM|ST|IV|GB)$/, ''); if (!name || /^(total|grand total)/i.test(name)) continue;
    const hint = c.hint >= 0 ? String(r[c.hint] ?? '').trim() : '';
    const qty = c.qty >= 0 ? num(r[c.qty]) : 0, avg = c.avg >= 0 ? num(r[c.avg]) : 0, ltp = c.ltp >= 0 ? num(r[c.ltp]) : 0;
    let inv = c.inv >= 0 ? num(r[c.inv]) : 0, cur = c.cur >= 0 ? num(r[c.cur]) : 0;
    if (!inv && qty && avg) inv = qty * avg; if (!cur && qty && ltp) cur = qty * ltp; if (!cur) cur = inv; if (!inv) inv = cur;
    if (!cur && !inv) continue;
    const isin = c.isin >= 0 ? String(r[c.isin]).trim() : '';
    let cat = dCat, type = dType;
    const tv = c.type >= 0 ? String(r[c.type]).trim() : '', cv = c.cls >= 0 ? String(r[c.cls]).trim() : '';
    const known = Object.entries(C_TYPES()).find(([, ts]) => ts.includes(tv));
    if (known) { cat = cv && C_TYPES()[cv]?.includes(tv) ? cv : known[0]; type = tv; }
    else if (DEF_CLASS[cv] || DEF_CLASS[tv]) [cat, type] = DEF_CLASS[cv] || DEF_CLASS[tv];
    else [cat, type] = guessClass(name, isin, hint, fundFile, [cat, type]);
    out.push({ name, category: cat, asset_type: type, units: qty || '', avg_price: avg || (qty && inv ? inv / qty : ''), invested: Math.round(inv * 100) / 100, current_value: Math.round(cur * 100) / 100,
      last_price: ltp || '', currency: c.ccy >= 0 && /^[A-Z]{3}$/i.test(String(r[c.ccy]).trim()) ? String(r[c.ccy]).trim().toUpperCase() : (BROKER_CCY[ui.broker] || 'INR'), bought_on: c.date >= 0 ? toIsoDate(r[c.date]) : '',
      interest_rate: c.rate >= 0 ? num(r[c.rate]) || '' : '', maturity_date: c.mat >= 0 ? toIsoDate(r[c.mat]) : '', notes: c.notes >= 0 ? String(r[c.notes]).trim() : '',
      ticker: c.ticker >= 0 && String(r[c.ticker]).trim() ? String(r[c.ticker]).trim() : '', isin: /^IN[EF]/i.test(isin) ? isin.toUpperCase() : '' });
  }
  return { rows: out, header: rows[hi] };
}
/** Asset class & type from the name / ISIN / the broker's own type column. ETFs like GOLDBEES and SILVERBEES go to Commodities. */
function guessClass(name, isin = '', hint = '', fundFile = false, dflt = ['Equity', 'Direct Stock']) {
  if ((/bees$|etf\b/i.test(name) || /^etf$/i.test(hint)) && !/\bfund\b/i.test(name))      // exchange-traded funds (GOLDBEES, ITBEES, NIFTYBEES…)
      return /gold|silv/i.test(name) ? ['Commodities', 'Digital (ETF / SGB / MF)'] : /liquid|gilt|bond|bharat bond/i.test(name) ? ['Debt', 'ETF'] : ['Equity', 'ETF'];
    else if (/^INF/i.test(isin) || fundFile || /fund|scheme|growth|direct plan|idcw/i.test(name)) {
    const t = name + ' ' + hint;
      if (/liquid|overnight|money market/i.test(t)) return ['Debt', 'Liquid Fund'];
      else if (/^debt|gilt|debt|bond|corporate|duration|credit risk|banking (&|and) psu|psu/i.test(t)) return ['Debt', 'Debt Mutual Fund'];
      else if (/arbitrage/i.test(t)) return ['Equity', 'Arbitrage Fund'];
      else if (/hybrid|balanced|asset allocation|multi asset|equity savings/i.test(t)) return ['Equity', 'Hybrid Mutual Fund'];
      else if (/gold|silver/i.test(t)) return ['Commodities', 'Digital (ETF / SGB / MF)'];
      else return ['Equity', 'Equity Mutual Fund'];
  } else if (/^INE/i.test(isin)) return /bees|etf/i.test(name) ? ['Equity', 'ETF'] : ['Equity', 'Direct Stock'];
    else if (!isin && /(gold|silver)(bees|etf|case|iete)|gold.*etf|silver.*etf/i.test(name)) return ['Commodities', 'Digital (ETF / SGB / MF)'];
    else if (!isin && /bees$|etf$/i.test(name)) return ['Equity', 'ETF'];
  return dflt;
}
let _types = null; const C_TYPES = () => (_types ||= JSON.parse(JSON.stringify(window.__ASSET_TYPES || {})));

// Where each broker keeps its list of executed trades. Zerodha's steps are from its support pages; the rest follow each app's usual menus.
const TRADEBOOKS = {
  Zerodha: [['console.zerodha.com → Reports → Tradebook', 'Segment: Equity for stocks & ETFs (Mutual funds for Coin)', 'Pick the date range → Download → CSV or XLSX'], 'Long history? Download one year at a time and import each file — trades already in Finora are skipped.'],
  Groww: [['Groww → Profile → Reports', 'Stocks → Order history / Transactions (Mutual funds → Transaction statement)', 'Choose the period → Download Excel']],
  Upstox: [['Upstox → My account → Reports', 'Trade report (Mutual funds → Trades)', 'Pick the financial year → Get report → Download Excel']],
  'Angel One': [['Angel One → Account → Reports', 'Trade history', 'Choose the dates → Download Excel']],
  Dhan: [['web.dhan.co → Profile → Journal by Dhan', 'Past trades / Trade history', 'Pick the dates → CSV or Excel']],
  'ICICI Direct': [['icicidirect.com → Portfolio & Reports', 'Trade book (Equity) or Transaction statement (MF)', 'Download Excel / CSV']],
  'HDFC Securities': [['hdfcsec.com → Reports', 'Trade book / Transaction statement', 'Download Excel']],
  Kuvera: [['kuvera.in → Portfolio → Transactions', 'Download / Export']],
  INDmoney: [['INDmoney → Investments → Stocks or Mutual funds', 'Transactions → Export']],
  '5paisa': [['5paisa → Reports → Trade book', 'Download Excel']],
  'Kotak Neo': [['Kotak Neo → Reports → Trade book / Transaction statement', 'Download']],
  Vested: [['Vested → Account → Statements / Transactions', 'Download CSV'], 'US trades are in USD — the currency is kept and converted.'],
  'Interactive Brokers': [['Client Portal → Performance & Reports → Statements', 'Activity statement as CSV', 'We read the Trades section']],
  CDSL: [['cdslindia.com → Easiest → Transactions', 'Download (Excel)'], 'Shows quantity moves; prices may be missing — check them after import.'],
  'CAMS / KFintech': [['mfcentral.com → Statements → Detailed CAS', 'Choose Excel if offered'], 'Every SIP and redemption becomes a trade with its NAV.'],
  'Other / generic': [['Any CSV or Excel with a date, buy/sell, quantity and price (or NAV) column'], 'Amount instead of price also works.'],
};
const TRADEBOOK = TRADEBOOKS.Zerodha;

// ── Trade history (tradebook) ───────────────────────────────────────
/** Also reads a hand-kept sheet like your old Google Sheets: one tab per holding, its name in the first cell, rows of
 *  Date · (Exchange rate) · Invested amount · Units · Price — buys as negative amounts, no buy/sell column needed. */
function parseTrades(rows, sheetName = '') {
  const keys = [['trade date', 'date', 'order execution time', 'transaction date', 'trade_date', 'execution date and time', 'execution date', 'order date', 'trade time'], ['trade type', 'type', 'buy sell', 'transaction type', 'side', 'action', 'order type', 'transaction description', 'transaction'], ['quantity', 'qty', 'units', 'shares'],
    ['price', 'nav', 'trade price', 'rate', 'average price', 'execution price', 'share price', 'price per unit', 'share price unit'], ['symbol', 'tradingsymbol', 'stock name', 'scheme name', 'scheme', 'fund name', 'company', 'instrument', 'security name', 'name', 'scrip']];
  const hi = findHeader(rows, keys); if (hi < 0) throw new Error('Couldn\'t find trade columns. A tradebook needs date, buy/sell, quantity and price.');
  const hs = rows[hi].map(norm);
  const c = { date: pick(hs, ...keys[0]), side: pick(hs, ...keys[1]), qty: pick(hs, ...keys[2]), price: pick(hs, ...keys[3]), name: pick(hs, ...keys[4]), isin: pick(hs, 'isin'), amt: pick(hs, 'amount', 'value', 'trade value', 'invested amount', 'investment amount'),
    id: pick(hs, 'trade id', 'trade_id', 'order id'), seg: pick(hs, 'segment', 'instrument type', 'series'), st: pick(hs, 'order status', 'status'), ccy: pick(hs, 'currency'), fx: pick(hs, 'exchange rate', 'fx rate', 'conversion rate', 'exchange rate inr') };
  if (c.date < 0 || c.qty < 0) throw new Error('Need at least a date and a quantity (units) column.');
  // No name column: the holding's name is the title above the table (first cell), else the tab name.
  const title = c.name < 0 ? (rows.slice(0, hi).flat().find(x => String(x ?? '').trim() && !/^\d/.test(String(x))) || sheetName) : '';
  if (c.name < 0 && !title) throw new Error('Need a name column (or the holding\'s name above the table).');
  const amtSigned = c.amt >= 0 && rows.slice(hi + 1, hi + 30).some(r => num(r[c.amt]) < 0);   // buys written as negative amounts
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const name = (c.name >= 0 ? String(r[c.name] ?? '') : String(title)).trim().replace(/-(E|BE|BZ|SM|ST|IV|GB)$/, '');
    let side = c.side >= 0 ? String(r[c.side] ?? '').trim().toLowerCase() : '';
    if (!side) { const u = num(r[c.qty]), a = c.amt >= 0 ? num(r[c.amt]) : 0; side = amtSigned ? (a < 0 ? 'buy' : a > 0 ? 'sell' : '') : u > 0 ? 'buy' : u < 0 ? 'sell' : ''; }
    if (!name || /^total/i.test(name)) continue;
    if (c.st >= 0 && /cancel|reject|fail|pending/i.test(String(r[c.st] ?? ''))) continue;   // only executed orders
    const kind = /^(b|buy|purchase|sip|bought|switch in|subscription)/.test(side) ? 'buy' : /^(s|sell|sold|redemption|redeem|switch out)/.test(side) ? 'sell' : null; if (!kind) continue;
    const q = Math.abs(num(r[c.qty])); let p = c.price >= 0 ? num(r[c.price]) : 0; const amt = c.amt >= 0 ? Math.abs(num(r[c.amt])) : 0; if (!p && amt && q) p = amt / q;
    const date = toIsoDate(r[c.date]); if (!q || !p || !date) continue;
    const ccy = c.ccy >= 0 && /^[A-Z]{3}$/i.test(String(r[c.ccy]).trim()) ? String(r[c.ccy]).trim().toUpperCase() : c.fx >= 0 && num(r[c.fx]) > 1 ? 'USD' : (BROKER_CCY[ui.broker] || 'INR');
    out.push({ name, isin: c.isin >= 0 && /^IN[EF]/i.test(String(r[c.isin])) ? String(r[c.isin]).trim().toUpperCase() : '', kind, units: q, price: p, date, tid: c.id >= 0 ? String(r[c.id] ?? '').trim() : '', seg: c.seg >= 0 ? String(r[c.seg] ?? '') : '',
      ccy, fx: c.fx >= 0 ? Math.abs(num(r[c.fx])) || '' : '' });
  }
  return out;
}
/** Groups trades by holding and works out what will change. */
function planTrades(trades) {
  const live = S.all('Assets').filter(a => a.status !== 'closed' || true), groups = new Map();
  for (const t of trades) { const k = t.isin || normName(t.name); if (!groups.has(k)) groups.set(k, { name: t.name, isin: t.isin, seg: t.seg, ccy: 'INR', trades: [] }); const g0 = groups.get(k); g0.trades.push(t); if (t.ccy && t.ccy !== 'INR') g0.ccy = t.ccy; }
  return [...groups.values()].map(g => {
    g.trades.sort((x, y) => x.date.localeCompare(y.date));
    const a = ui.update ? findExisting({ name: g.name, isin: g.isin, category: guessClass(g.name, g.isin, g.seg, /mf|mutual/i.test(g.seg))[0] }, live) : null;
    const have = a ? S.all('Trades').filter(t => t.asset_id === a.id) : [];
    const key = t => `${t.date}|${t.kind}|${Math.round(Number(t.units) * 1e4)}|${Math.round(Number(t.price) * 100)}`;
    const seen = new Set(have.filter(t => t.note !== 'Opening position').map(key));
    const fresh = g.trades.filter(t => !seen.has(key(t)));
    const net = g.trades.reduce((s2, t) => s2 + (t.kind === 'buy' ? t.units : -t.units), 0);
    return { ...g, _on: fresh.length > 0, asset: a?.id || '', fresh, skipped: g.trades.length - fresh.length, net, from: g.trades[0].date, to: g.trades.at(-1).date };
  });
}
/** Rebuilds a holding from its trades (average-cost method), keeping any units bought before the tradebook starts as an opening position. */
export function rebuildFromTrades(assetId, target) {
  const a = S.get('Assets', assetId); if (!a) return;
  S.all('Trades').filter(t => t.asset_id === assetId && t.note === 'Opening position').forEach(t => S.remove('Trades', t.id));
  const list = S.all('Trades').filter(t => t.asset_id === assetId && (t.kind === 'buy' || t.kind === 'sell')).sort((x, y) => (x.date + (x.kind === 'buy' ? 0 : 1)).localeCompare(y.date + (y.kind === 'buy' ? 0 : 1)));
  let units = 0, inv = 0, real = 0;
  const unitsT = list.reduce((s2, t) => s2 + (t.kind === 'buy' ? 1 : -1) * (Number(t.units) || 0), 0);
  // Units held before the first trade in the file (bought earlier than the tradebook covers).
  const gap = target && Number(target.units) - unitsT > 0.001 ? Number(target.units) - unitsT : 0;   // ignore rounding dust (it made a 0-unit trade at a huge price)
  if (gap > 0 && list.length) {
    const invT = (() => { let u = 0, i = 0; for (const t of list) { const q = Number(t.units) || 0; if (t.kind === 'buy') { u += q; i += q * Number(t.price); } else if (u > 0) { i -= q * i / u; u -= q; } } return i; })();
    let p0 = Math.max(0, (Number(target.invested) || 0) - invT) / gap; if (!(p0 > 0) || p0 > 50 * (Number(target.avg_price) || list[0].price)) p0 = Number(target.avg_price) || list[0].price;
    const d0 = new Date(list[0].date); d0.setDate(d0.getDate() - 1);
    S.add('Trades', { asset_id: assetId, date: d0.toISOString().slice(0, 10), kind: 'buy', units: Math.round(gap * 1e4) / 1e4, price: p0, amount: Math.round(gap * p0 * 100) / 100, account_id: '', note: 'Opening position' });
    list.unshift({ kind: 'buy', units: gap, price: p0 });
  }
  for (const t of list) {
    const q = Number(t.units) || 0, p = Number(t.price) || (q ? Number(t.amount) / q : 0);
    if (t.kind === 'buy') { units += q; inv += q * p; }
    else { const avg = units ? inv / units : 0, cost = Math.min(q, units) * avg, gain = q * p - cost; units = Math.max(0, units - q); inv = Math.max(0, inv - cost); real += gain;
      if (t.id && (Math.abs((Number(t.cost) || 0) - cost) > 0.01)) S.update('Trades', t.id, { cost: Math.round(cost * 100) / 100, gain: Math.round(gain * 100) / 100 }); }
  }
  const divs = S.all('Trades').filter(t => t.asset_id === assetId && t.kind === 'dividend').reduce((s2, t) => s2 + (Number(t.amount) || 0), 0);
  const px = Number(a.last_price) || (Number(a.units) ? Number(a.current_value) / Number(a.units) : 0) || list.at(-1)?.price || 0;
  const first = list.find(t => t.date)?.date;
  S.update('Assets', assetId, { units: Math.round(units * 1e4) / 1e4, invested: Math.round(inv * 100) / 100, avg_price: units ? inv / units : 0, current_value: Math.round(units * px * 100) / 100,
    realized_gain: Math.round((real + divs) * 100) / 100, status: units > 1e-6 ? 'active' : 'closed', ...(first && (!a.bought_on || first < a.bought_on) ? { bought_on: first } : {}) });
}

// ── Transaction parsing ─────────────────────────────────────────────
function parseTx(rows) {
  const keys = [['date', 'txn date', 'transaction date', 'value date', 'tran date', 'posting date'], ['narration', 'description', 'details', 'remarks', 'particulars', 'transaction details', 'transaction remarks', 'transaction description', 'merchant'],
    ['debit', 'withdrawal', 'withdrawal amt', 'withdrawal amount', 'dr', 'debit amount'], ['credit', 'deposit', 'deposit amt', 'deposit amount', 'cr', 'credit amount'], ['amount', 'amount inr', 'transaction amount'], ['balance', 'closing balance']];
  const hi = findHeader(rows, keys); if (hi < 0) throw new Error('Couldn\'t find a date column and an amount (or debit/credit) column.');
  const hs = rows[hi].map(norm);
  const c = { date: pick(hs, ...keys[0]), desc: pick(hs, ...keys[1]), debit: pick(hs, ...keys[2]), credit: pick(hs, ...keys[3]), amt: pick(hs, ...keys[4]), type: pick(hs, 'type', 'dr cr', 'cr dr'),
    cat: pick(hs, 'category'), acc: pick(hs, 'account'), tags: pick(hs, 'tags'), notes: pick(hs, 'notes', 'note') };
  if (c.date < 0 || (c.amt < 0 && c.debit < 0 && c.credit < 0)) throw new Error('Need a date column and an amount (or debit/credit) column.');
  const accByName = n => S.all('Accounts').find(a => a.name.toLowerCase() === String(n || '').trim().toLowerCase())?.id || '';
  return rows.slice(hi + 1).map(r => {
    let amount, type = c.type >= 0 ? String(r[c.type]).trim() : '';
    if (c.amt >= 0) { const raw = String(r[c.amt] ?? ''); amount = num(raw.replace(/\s*(dr|cr)\.?$/i, ''));
      if (/^(dr|debit|d)$/i.test(type) || /dr\.?$/i.test(raw.trim())) amount = -Math.abs(amount); else if (/^(cr|credit|c)$/i.test(type) || /cr\.?$/i.test(raw.trim())) amount = Math.abs(amount);
      else if (c.debit < 0 && c.credit < 0 && c.type < 0 && amount > 0 && /card|credit/i.test(hs.join(' '))) amount = -amount; }   // card statements: plain amounts are spends
    else amount = num(r[c.credit]) - num(r[c.debit]);
    if (!['Expense', 'Income', 'Transfer'].includes(type)) type = amount < 0 ? 'Expense' : 'Income';
    return { date: toIsoDate(r[c.date]), type, category: c.cat >= 0 ? String(r[c.cat]).trim() : '', description: c.desc >= 0 ? String(r[c.desc]).trim().replace(/\s+/g, ' ') : '', amount: Math.abs(amount),
      account_id: c.acc >= 0 ? accByName(r[c.acc]) : '', tags: c.tags >= 0 ? String(r[c.tags]) : '', notes: c.notes >= 0 ? String(r[c.notes]) : '', source: 'Import' };
  }).filter(t => t.date && t.amount > 0);
}

// ── Page ────────────────────────────────────────────────────────────
const log = () => S.settingJSON('import_log', []);
// Every import is kept (newest first, up to 100) so you can always see what came in and when; the list shows the last 3.
function addLog(kind, file, n) { const sub = kind === 'assets' ? (ui.aMode === 'trades' ? 'trades' : 'holdings') : 'tx';
  const l = [{ kind, sub, file, n, at: new Date().toISOString() }, ...log()].slice(0, 100); S.setSetting('import_log', JSON.stringify(l)); }

export async function render(root) {
  const qs = new URLSearchParams(location.search); if (qs.get('tab') === 'tx' && !ui._qs) { ui.tab = 'tx'; ui.acc = qs.get('acc') || ''; ui._qs = true; }
  window.__ASSET_TYPES ||= (await import('../schema.js')).ASSET_TYPES;
  const seg = (items, cur, attr, cls = '') => `<div class="wseg ${cls}">${items.map(([k, l]) => `<button data-${attr}="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const picker = (id, list, cur) => `<div class="row" style="gap:.5rem"><span class="small" style="font-weight:500">${id === 'broker' ? 'Broker' : 'Bank'}</span><button class="brand-pick" data-pick="${id}" aria-label="Change ${id} (currently ${esc(cur)})">${tile(cur)}<span>${esc(cur)}</span>${icon('chev', 'icon-svg i14 muted')}</button></div>`;
  const drop = (hint) => `<label class="dropzone" id="dz"><svg class="icon-svg i24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>${ui.busy ? `<b>${esc(ui.busy)}</b><span class="spin"></span>` : `<b>Tap to choose your file</b><span class="xs muted">or drag &amp; drop · ${hint}</span>`}<input type="file" id="file" hidden></label>${ui.err ? `<p class="imp-err">${icon('alert', 'icon-svg i14')} ${esc(ui.err)}</p>` : ''}`;
  const P = ui.preview;
  let body;
  if (ui.tab === 'assets') {
    if (ui.aMode === 'trades') body = `${ui.update ? '<div class="inote"><b>Update by Name mode:</b> trades go into the holding you already have with the same name or ISIN (GOLDBEES, “Parag Parikh Flexi Cap…”), and that holding is rebuilt from them. Trades already in Finora are skipped. Names you don\'t have yet become new holdings.</div>'
        : '<div class="inote plain"><b>Append mode:</b> every name in the file becomes a new holding with its trades, even if you already have one with the same name.</div>'}
      <div style="margin:1.25rem 0 1rem">${seg([['broker', 'Holdings'], ['trades', 'Trade history'], ['standard', 'Standard']], ui.aMode, 'am')}</div>
      <div style="margin-bottom:1rem">${seg([['0', 'Append'], ['1', 'Update by Name']], ui.update ? '1' : '0', 'up', 'small amber')}</div>
      <section class="icard"><b>Upload tradebook</b><div style="margin:.75rem 0">${drop('CSV or Excel · up to 5,000 trades')}</div>
        <p class="xs muted" style="margin:0 0 .875rem">We read the date, buy/sell, quantity and price (or NAV) columns, so any broker's trade or transaction report works.</p>
        <div style="border-top:1px solid var(--line);padding-top:1rem">${picker('broker', TRADEBOOKS, ui.broker in TRADEBOOKS ? ui.broker : 'Zerodha')}</div>
        <details class="where"><summary>${icon('chev', 'icon-svg i14')} Where do I get the trade history from ${esc(ui.broker in TRADEBOOKS ? ui.broker : 'Zerodha')}?</summary>${guide(TRADEBOOKS[ui.broker] || TRADEBOOK)}</details></section>`;
    else body = `${ui.update ? '<div class="inote"><b>Update by Name mode:</b> assets whose names match existing ones will have their value, quantity, and price updated. Assets not in this file are left untouched, and new names are added as fresh entries.</div>'
        : '<div class="inote plain"><b>Append mode:</b> every row is added as a new asset, even if one with the same name already exists.</div>'}
      <div style="margin:1.25rem 0 1rem">${seg([['broker', 'Holdings'], ['trades', 'Trade history'], ['standard', 'Standard']], ui.aMode, 'am')}</div>
      <div style="margin-bottom:1rem">${seg([['0', 'Append'], ['1', 'Update by Name']], ui.update ? '1' : '0', 'up', 'small amber')}</div>
      ${ui.aMode === 'broker' ? `<section class="icard"><b>Upload holdings file</b><div style="margin:.75rem 0">${drop('CSV or Excel · up to 500 rows')}</div>
          <p class="xs muted" style="margin:0 0 .875rem">We work out the columns from the file, so most brokers and platforms work.</p>
          <div style="border-top:1px solid var(--line);padding-top:1rem">${picker('broker', BROKERS, ui.broker)}</div>
          <details class="where"><summary>${icon('chev', 'icon-svg i14')} Where do I get this file from ${esc(ui.broker)}?</summary>${guide(BROKERS[ui.broker])}</details></section>`
      : `<section class="icard"><b>Step 1: Download Template</b><p class="small muted">Download our CSV template with example entries, fill it in, and upload it below.</p>
          <button class="btn ghost" data-tpl>${icon('download', 'icon-svg i14')} Download CSV Template</button><p class="xs muted" style="margin:.625rem 0 0">Works with any asset class: Stocks &amp; Equity, Equity Funds, Gold &amp; Silver, FD &amp; RD, EPF / PPF / NPS, etc.</p></section>
        <section class="icard"><b>Step 2: Upload File</b><label class="small" style="display:block;margin:.75rem 0">Default Asset Class (for rows without a class column)<select id="defcls" class="sel-inline" style="display:block;width:100%;margin-top:.375rem">${options(Object.keys(DEF_CLASS), ui.defCls)}</select></label>
          ${drop('.csv, .xlsx · Max 500 rows')}</section>`}`;
  } else {
    body = `<div style="margin:0 0 1rem">${seg([['bank', 'Import from Bank'], ['standard', 'Standard Import']], ui.tMode, 'tm')}</div>
      ${ui.tMode === 'bank' ? `<section class="icard"><b>Upload statement</b><div style="margin:.75rem 0">${drop('CSV or Excel · up to 2,000 rows')}</div>
          <p class="xs muted" style="margin:0 0 .875rem">We work out the date, narration and debit/credit columns from the file.</p>
          <div style="border-top:1px solid var(--line);padding-top:1rem">${picker('bank', BANKS, ui.bank)}</div>
          <label class="small" style="display:block;margin-top:.75rem">Add entries to account<select id="tacc" class="sel-inline" style="display:block;width:100%;margin-top:.375rem">${options(C.activeAccounts().map(a => [a.id, a.name]), ui.acc || S.all('Accounts').find(a => a.is_default)?.id || '', { blank: 'No account' })}</select></label>
          <details class="where"><summary>${icon('chev', 'icon-svg i14')} Where do I get this file from ${esc(ui.bank)}?</summary>${guide(BANKS[ui.bank])}</details></section>`
      : `<section class="icard"><b>Step 1: Download Template</b><p class="small muted">Columns: date, type (Expense / Income / Transfer), category, description, amount, account, tags, notes.</p>
          <button class="btn ghost" data-tpltx>${icon('download', 'icon-svg i14')} Download CSV Template</button></section>
        <section class="icard"><b>Step 2: Upload File</b><div style="margin-top:.75rem">${drop('.csv, .xlsx · Max 2,000 rows')}</div></section>`}`;
  }
  const lg = log();
  root.innerHTML = `<div style="margin-top:.75rem"><h1 style="margin:0">Import</h1><p class="page-sub">Bulk import assets, income &amp; expenses</p></div>
    <div style="margin:.75rem 0 1.25rem">${seg([['assets', 'Assets'], ['tx', 'Income &amp; Expenses']], ui.tab, 'tab')}</div>
    ${P ? previewHtml(P) : body}
    <details class="icard recent-imp" ${ui.logOpen ? 'open' : ''}><summary>${icon('chevr', 'icon-svg i14')}<b class="grow">Recent imports</b><span class="xs muted">${lg.length ? `${lg.length} in total` : 'none yet'}</span></summary>
      ${lg.length ? `<div class="imp-log">${(ui.logAll ? lg : lg.slice(0, 3)).map(x => { const sub = x.sub || (x.kind === 'assets' ? 'holdings' : 'tx');
        const [ic, label, unit] = { holdings: ['layers', 'Holdings', 'holding'], trades: ['repeat', 'Trade history', 'trade'], tx: ['receipt', 'Income & expenses', 'entr'] }[sub] || ['layers', 'Import', 'row'];
        const d = new Date(x.at), today = new Date().toDateString() === d.toDateString();
        return `<div class="imp-log-row"><span class="il-ic ${sub}">${lucide(ic, 'icon-svg i16')}</span><span class="grow" style="min-width:0"><b class="truncate" style="display:block;font-weight:500">${esc(x.file)}</b>
          <span class="il-meta"><span>${label}</span><span class="dotsep">${x.n} ${unit === 'entr' ? (x.n === 1 ? 'entry' : 'entries') : unit + (x.n === 1 ? '' : 's')}</span><span class="dotsep">${today ? 'Today' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span></span></span></div>`; }).join('')}</div>
        ${lg.length > 3 ? `<button class="il-more" data-logall>${ui.logAll ? 'Show last 3' : `Show all ${lg.length} imports`}</button>` : ''}` : ''}</details>`;

  const go = () => render(root);
  root.onclick = e => {
    const pk = e.target.closest('[data-pick]'); if (pk) return pickBrand(pk, pk.dataset.pick === 'broker' ? (ui.aMode === 'trades' ? TRADEBOOKS : BROKERS) : BANKS, pk.dataset.pick === 'broker' ? ui.broker : ui.bank, v => { ui[pk.dataset.pick] = v; go(); });
    const t = e.target.closest('[data-tab],[data-am],[data-up],[data-tm],[data-tpl],[data-tpltx],[data-cancel],[data-import],[data-all]'); if (!t) return;
    const d = t.dataset;
    if (d.tab) { ui.tab = d.tab; ui.preview = null; return go(); }
    if (d.am) { ui.aMode = d.am; return go(); }
    if (d.up) { ui.update = d.up === '1'; return go(); }
    if (d.tm) { ui.tMode = d.tm; return go(); }
    if ('tpl' in d) return download('finora-assets-template.csv', 'name,asset_class,asset_type,units,avg_price,invested,current_value,currency,bought_on,interest_rate,maturity_date,notes\nHDFC Bank,Equity,Direct Stock,10,1600,16000,17250,INR,2024-04-15,,,\nParag Parikh Flexi Cap Fund - Direct Growth,Equity,Equity Mutual Fund,250.5,62.4,15631,19200,INR,2023-06-01,,,\nSBI FD 3yr,Debt,Bank FD,,,100000,107300,INR,2024-01-10,7.1,2027-01-10,\nGold coins,Commodities,Physical Gold / Silver,10,6800,68000,78000,INR,2022-11-01,,,24K\nPPF,Debt,PPF,,,250000,312000,INR,2019-04-01,7.1,2034-03-31,\n');
    if ('tpltx' in d) return download('finora-transactions-template.csv', 'date,type,category,description,amount,account,tags,notes\n2026-12-01,Income,Salary,December salary,85000,HDFC Savings,,\n2026-12-02,Expense,Groceries,Big Basket,2350,HDFC Savings,,\n2026-12-03,Transfer,,To wallet,1000,HDFC Savings,,\n');
    if ('cancel' in d) { ui.preview = null; return go(); }
    if ('all' in d) { const on = !ui.preview.rows.every(r => r._on); ui.preview.rows.forEach(r => (r._on = on)); return go(); }
    if ('import' in d) return doImport(go);
  };
  root.onchange = e => {
    if (e.target.id === 'broker') { ui.broker = e.target.value; return go(); }
    if (e.target.id === 'bank') { ui.bank = e.target.value; return go(); }
    if (e.target.id === 'defcls') ui.defCls = e.target.value;
    if (e.target.matches('[data-row]')) { ui.preview.rows[Number(e.target.dataset.row)]._on = e.target.checked; return counts(root); }   // no redraw: the list keeps its scroll position
  };
  // Bind the picker directly: on phones the page can redraw (sync on return from the file chooser) before a bubbling change event arrives.
  root.querySelector('.recent-imp')?.addEventListener('toggle', e => { ui.logOpen = e.target.open; });
  root.querySelector('[data-logall]')?.addEventListener('click', e => { e.preventDefault(); ui.logAll = !ui.logAll; go(); });
  root.querySelectorAll('details.where').forEach(d => { d.open = !!ui.whereOpen; d.addEventListener('toggle', () => { ui.whereOpen = d.open; }); });
  const fi = root.querySelector('#file'); if (fi) fi.onchange = () => { const f = fi.files[0]; fi.value = ''; if (f) handle(f, go); };
  const dz = root.querySelector('#dz');
  if (dz) { dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0], go); }; }
}

/** After an import: link the holdings to live prices (NSE / AMFI) and fetch today's price. */
/** Foreign trades without an exchange rate get the rate on their own date (ECB reference via frankfurter.app). */
async function fillFx() {
  try { const PX = await import('../prices.js');
    const todo = S.all('Trades').filter(t => !Number(t.fx_rate) && ['buy', 'sell', 'dividend'].includes(t.kind)).map(t => [t, S.get('Assets', t.asset_id)]).filter(([, a]) => a && a.currency && a.currency !== 'INR').slice(0, 300);
    let n = 0; for (const [t, a] of todo) { try { const v = await PX.fxOn(a.currency, t.date); if (v > 0) { S.update('Trades', t.id, { fx_rate: Math.round(v * 10000) / 10000 }); n++; } } catch { break; } }
    if (n) toast(`Exchange rates added to ${n} foreign trade${n === 1 ? '' : 's'}`);
  } catch {}
}
async function linkPrices() { fillFx(); try { const PX = await import('../prices.js'); const n = await PX.linkAll(); await PX.refreshAll({ force: true }); if (n) toast(`Live prices linked for ${n} holding${n === 1 ? '' : 's'}`); } catch {} }
function counts(root) {
  const P = ui.preview; if (!P) return; const on = P.rows.filter(r => r._on).length, upd = P.rows.filter(r => r._on && r._match).length;
  if (P.kind === 'trades') { const nT = P.rows.filter(r => r._on).reduce((s2, r) => s2 + r.fresh.length, 0), b = root.querySelector('[data-import]'); if (b) { b.disabled = !nT; b.textContent = `Import ${nT} trade${nT === 1 ? '' : 's'}`; } const all = root.querySelector('[data-all]'); if (all) all.checked = on === P.rows.length; return; }
  const b = root.querySelector('[data-import]'); if (b) { b.disabled = !on; b.textContent = P.kind === 'assets' ? `Import ${on} holding${on === 1 ? '' : 's'}` : `Import ${on} entr${on === 1 ? 'y' : 'ies'}`; }
  const all = root.querySelector('[data-all]'); if (all) all.checked = on === P.rows.length;
  const sum = root.querySelector('[data-sum]'); if (sum && P.kind === 'assets') sum.textContent = `${P.rows.length} holdings found · ${on - upd} new${upd ? ` · ${upd} will update existing` : ''}. Untick any you don't want.`;
}
function pickBrand(anchor, list, cur, onPick) {
  document.querySelector('.brand-pop')?.remove();
  const p = document.createElement('div'); p.className = 'brand-pop';
  p.innerHTML = `<label class="bp-search">${icon('search', 'icon-svg i14 muted')}<input placeholder="Search…" aria-label="Search"></label><div class="bp-list"></div>`;
  const draw = q => { p.querySelector('.bp-list').innerHTML = Object.keys(list).filter(n => !q || n.toLowerCase().includes(q)).map(n => `<button data-b="${esc(n)}" class="${n === cur ? 'on' : ''}">${tile(n)}<span class="grow">${esc(n)}</span>${n === cur ? icon('check', 'icon-svg i14') : ''}</button>`).join('') || '<p class="xs muted" style="padding:.5rem">No match</p>'; };
  draw(''); document.body.appendChild(p);
  const r = anchor.getBoundingClientRect(), h = Math.min(360, p.offsetHeight);
  p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.left)) + 'px';
  p.style.top = (r.top - h - 6 > 8 ? r.top - h - 6 : r.bottom + 6) + 'px';
  const inp = p.querySelector('input'); inp.focus(); inp.oninput = () => draw(inp.value.toLowerCase());
  const close = () => { p.remove(); document.removeEventListener('pointerdown', out, true); };
  const out = e => { if (!p.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', out, true));
  p.onclick = e => { const b = e.target.closest('[data-b]')?.dataset.b; if (b) { close(); onPick(b); } };
  p.onkeydown = e => { if (e.key === 'Escape') close(); };
}

function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click(); }

/** "Parag Parikh Flexi Cap Fund - Direct Plan - Growth" and "PARAG PARIKH FLEXI CAP FUND - DIRECT PLAN" are the same holding. */
const NOISE = new Set(['fund', 'direct', 'plan', 'growth', 'option', 'regular', 'the', 'gr', 'dir', 'idcw', 'dividend', 'reinvestment', 'payout', 'ltd', 'limited', 'of', 'and', 'nse', 'bse', 'eq']);
const tokens = n => String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !NOISE.has(w));
export const normName = n => tokens(n).join(' ');
function findExisting(r, live) {
  if (r.isin) { const a = live.find(x => x.isin && x.isin.toUpperCase() === r.isin); if (a) return a; }
  const t = tokens(r.name); if (!t.length) return null;
  const sym = r.name.toUpperCase();
  const initials = n => tokens(n).map(w => w[0]).join('');
  return live.find(a => normName(a.name) === t.join(' '))
    || (t.length === 1 && t[0].length >= 3 ? live.find(a => initials(a.name) === t[0] && tokens(a.name).length >= 3) : null)           // TSMC ↔ Taiwan Semiconductor Manufacturing Company
    || (live.find(a => { const u = tokens(a.name); return u.length === 1 && u[0].length >= 3 && initials(r.name) === u[0] && t.length >= 3; })) || live.find(a => a.ticker && a.ticker.toUpperCase().replace(/^.*:/, '').replace(/\.(NS|BO)$/, '') === sym)
    || live.find(a => { const u = tokens(a.name); if (u.length < 2 || t.length < 2) return false; const [s1, s2] = u.length <= t.length ? [u, t] : [t, u]; return s1.every(w => s2.includes(w)) && a.category === r.category; }) || null;
}
async function handle(file, go) {
  ui.busy = `Reading ${file.name}…`; ui.err = ''; go();
  try {
    const sheets = await readSheets(file);
    if (!sheets.length) throw new Error('That file is empty.');
    if (ui.tab === 'assets' && ui.aMode === 'trades') {
      let trades = [], errs = [];
      for (const sh of sheets) { try { trades.push(...parseTrades(sh.rows, sh.name)); } catch (e) { errs.push(`${sh.name}: ${e.message}`); } }
      if (!trades.length) throw new Error(errs[0] || 'No buy or sell trades found in that file.');
      if (trades.length > 5000) throw new Error('That file has more than 5,000 trades. Import one year at a time.');
      ui.preview = { kind: 'trades', file: file.name, rows: planTrades(trades), n: trades.length };
    } else if (ui.tab === 'assets') {
      let list = [], errs = [];
      for (const sh of sheets) { try { list.push(...parseAssets(sh.rows, ui.aMode === 'standard' ? ui.defCls : 'Stocks & Equity').rows.map(r => ({ ...r, _sheet: sheets.length > 1 ? sh.name : '' }))); } catch (e) { errs.push(e.message); } }
      // Zerodha's file has Equity, Mutual Funds AND a Combined sheet — keep each holding once.
      const seenK = new Set(); list = list.filter(r => { const k = r.isin || normName(r.name); if (seenK.has(k)) return false; seenK.add(k); return true; });
      if (!list.length) throw new Error(errs[0] || 'No holdings found in that file.');
      if (list.length > 500) throw new Error('That file has more than 500 rows. Split it and import in parts.');
      const live = S.all('Assets').filter(a => a.status !== 'closed');
      // Update mode: matching holdings are updated. Append mode: they'd be duplicates, so they start unticked.
      list.forEach(r => { const m = findExisting(r, live)?.id || ''; r._match = ui.update ? m : ''; r._dupe = !ui.update && !!m; r._on = !r._dupe; });
      ui.preview = { kind: 'assets', file: file.name, rows: list, sheets: sheets.length };
    } else {
      let list = [], errs = [];
      for (const sh of sheets) { try { list.push(...parseTx(sh.rows)); } catch (e) { errs.push(e.message); } }
      if (!list.length) throw new Error(errs[0] || 'No entries with a date and amount found in that file.');
      if (list.length > 2000) throw new Error('That file has more than 2,000 rows. Split it and import in parts.');
      const acc = document.querySelector('#tacc')?.value || ui.acc || '';
      const seen = new Set(S.all('Transactions').map(t => `${t.date}|${t.amount}|${(t.description || '').toLowerCase()}`));
      list.forEach(t => { if (!t.account_id) t.account_id = acc; t._dup = seen.has(`${t.date}|${t.amount}|${(t.description || '').toLowerCase()}`); t._on = !t._dup; });
      ui.preview = { kind: 'tx', file: file.name, rows: list };
    }
  } catch (err) { ui.err = err.message; toast(err.message, 'err'); }
  ui.busy = ''; go();
}

function previewHtml(P) {
  const on = P.rows.filter(r => r._on).length;
  if (P.kind === 'trades') {
    const nT = P.rows.filter(r => r._on).reduce((s2, r) => s2 + r.fresh.length, 0);
    return `<section class="icard"><div class="row between"><b>${esc(P.file)}</b><button class="link small" data-cancel>Choose another file</button></div>
      <p class="small muted" style="margin:.25rem 0 .75rem">${P.n} trades in ${P.rows.length} holding${P.rows.length === 1 ? '' : 's'}. Untick any you don't want.</p>
      <div class="imp-table"><div class="imp-row head"><input type="checkbox" data-all ${on === P.rows.length ? 'checked' : ''} aria-label="Select all"><span class="grow">Holding</span><span>Trades</span></div>
      ${P.rows.map((r, i) => `<label class="imp-row"><input type="checkbox" data-row="${i}" ${r._on ? 'checked' : ''} ${r.fresh.length ? '' : 'disabled'}><span class="grow" style="min-width:0"><span class="truncate" style="display:block">${esc(r.asset ? S.get('Assets', r.asset)?.name || r.name : r.name)}</span>
        <span class="xs muted">${new Date(r.from).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} – ${new Date(r.to).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} · ${r.asset ? '<b style="color:var(--amber)">updates your holding</b>' : 'new holding'}${r.skipped ? ` · ${r.skipped} already in Finora` : ''}</span></span>
        <span class="small" style="text-align:right"><b>${r.fresh.length}</b><span class="xs muted" style="display:block">${r.fresh.filter(t => t.kind === 'buy').length} buy · ${r.fresh.filter(t => t.kind === 'sell').length} sell</span></span></label>`).join('')}</div>
      <div class="row gap" style="margin-top:.875rem"><button class="btn ghost grow" data-cancel>Cancel</button><button class="btn grow" data-import ${nT ? '' : 'disabled'}>Import ${nT} trade${nT === 1 ? '' : 's'}</button></div></section>`;
  }
  if (P.kind === 'assets') {
    const upd = P.rows.filter(r => r._on && r._match).length;
    return `<section class="icard"><div class="row between"><b>${esc(P.file)}</b><button class="link small" data-cancel>Choose another file</button></div>
      <p class="small muted" data-sum style="margin:.25rem 0 .75rem">${P.rows.length} holdings found · ${on - upd} new${upd ? ` · ${upd} will update existing` : ''}. Untick any you don't want.</p>
      <div class="imp-table"><div class="imp-row head"><input type="checkbox" data-all ${on === P.rows.length ? 'checked' : ''} aria-label="Select all"><span class="grow">Name</span><span>Units</span><span>Value</span></div>
      ${P.rows.map((r, i) => `<label class="imp-row"><input type="checkbox" data-row="${i}" ${r._on ? 'checked' : ''}><span class="grow" style="min-width:0"><span class="truncate" style="display:block">${esc(r.name)}</span><span class="xs muted">${esc(r.asset_type)}${r._dupe ? ' · <b class="amber">already in Finora — skipped</b>' : ''}${r._dupe ? ' · <b style="color:var(--amber)">already in Finora — skipped</b>' : ''}${r._match ? ' · <b style="color:var(--amber)">updates existing</b>' : ''}</span></span>
        <span class="small">${r.units ? Number(r.units).toLocaleString('en-IN', { maximumFractionDigits: 3 }) : '-'}</span><span class="small"><b>${inr(r.current_value)}</b><span class="xs muted" style="display:block">inv ${inr(r.invested)}</span></span></label>`).join('')}</div>
      <div class="row gap" style="margin-top:.875rem"><button class="btn ghost grow" data-cancel>Cancel</button><button class="btn grow" data-import ${on ? '' : 'disabled'}>Import ${on} holding${on === 1 ? '' : 's'}</button></div></section>`;
  }
  const dup = P.rows.filter(r => r._dup).length, inc = P.rows.filter(r => r._on && r.type === 'Income').reduce((s, r) => s + r.amount, 0), exp = P.rows.filter(r => r._on && r.type === 'Expense').reduce((s, r) => s + r.amount, 0);
  return `<section class="icard"><div class="row between"><b>${esc(P.file)}</b><button class="link small" data-cancel>Choose another file</button></div>
    <p class="small muted" style="margin:.25rem 0 .75rem">${P.rows.length} entries · <span class="pos">${inr(inc)} in</span> · <span class="neg">${inr(exp)} out</span>${dup ? ` · ${dup} look already imported (unticked)` : ''}. Categories are filled by your rules where they match.</p>
    <div class="imp-table"><div class="imp-row head"><input type="checkbox" data-all ${on === P.rows.length ? 'checked' : ''} aria-label="Select all"><span class="grow">Description</span><span>Amount</span></div>
    ${P.rows.slice(0, 300).map((t, i) => `<label class="imp-row"><input type="checkbox" data-row="${i}" ${t._on ? 'checked' : ''}><span class="grow" style="min-width:0"><span class="truncate" style="display:block">${esc(t.description || t.category || t.type)}</span><span class="xs muted">${t.date}${t._dup ? ' · already imported?' : ''}</span></span>
      <b class="small ${t.type === 'Income' ? 'pos' : ''}">${t.type === 'Income' ? '+' : '−'}${inr(t.amount, { full: true })}</b></label>`).join('')}${P.rows.length > 300 ? `<p class="hint center">…and ${P.rows.length - 300} more</p>` : ''}</div>
    <div class="row gap" style="margin-top:.875rem"><button class="btn ghost grow" data-cancel>Cancel</button><button class="btn grow" data-import ${on ? '' : 'disabled'}>Import ${on} entr${on === 1 ? 'y' : 'ies'}</button></div></section>`;
}

function doImport(go) {
  const P = ui.preview, list = P.rows.filter(r => r._on);
  if (P.kind === 'trades') {
    let n = 0, made = 0;
    S.bulk(() => {
      for (const g of list) {
        let id = g.asset, target = null;
        if (id) { const a = S.get('Assets', id); target = { units: a.units, invested: a.invested, avg_price: a.avg_price }; if (!a.isin && g.isin) S.update('Assets', id, { isin: g.isin }); }
        else { const [category, asset_type] = guessClass(g.name, g.isin, g.seg, /mf|mutual/i.test(g.seg));
          id = S.add('Assets', { name: g.name, isin: g.isin, category, asset_type, units: 0, invested: 0, current_value: 0, currency: g.ccy || 'INR', geography: GEO(g.ccy || 'INR'), status: 'active', realized_gain: 0, count_monthly_investment: false, bought_on: g.from }).id; made++; }
        for (const t of g.fresh) { S.add('Trades', { asset_id: id, date: t.date, kind: t.kind, units: t.units, price: t.price, amount: Math.round(t.units * t.price * 100) / 100, account_id: '', note: 'Imported from tradebook', fx_rate: t.fx || '' }); n++; }
        rebuildFromTrades(id, target);
      }
    });
    linkPrices();
    addLog('assets', P.file, n); toast(`${n} trades imported${made ? ` · ${made} new holding${made === 1 ? '' : 's'}` : ''} · saving to your sheet`);
    ui.preview = null; return go();
  }
  if (P.kind === 'assets') {
    let added = 0, updated = 0; const trades = [];
    S.bulk(() => {
      for (const r of list) {
        const { _on, _match, _sheet, _dupe, ...a } = r;
        if (_match) { const ex = S.get('Assets', _match), hasHistory = S.all('Trades').some(t => t.asset_id === _match && t.note === 'Imported from tradebook');
          if (hasHistory) { if (a.isin && !ex.isin) S.update('Assets', _match, { isin: a.isin }); rebuildFromTrades(_match, { units: a.units || ex.units, invested: a.invested, avg_price: a.avg_price }); if (a.last_price) S.update('Assets', _match, { last_price: a.last_price, current_value: Math.round(Number(S.get('Assets', _match).units) * a.last_price * 100) / 100 }); updated++; continue; }
          S.update('Assets', _match, { isin: ex.isin || a.isin || '', units: a.units || ex.units, avg_price: a.avg_price || ex.avg_price, invested: a.invested, current_value: a.current_value, last_price: a.last_price || ex.last_price }); updated++; }
        else { const row = S.add('Assets', { ...a, geography: GEO(a.currency), status: 'active', realized_gain: 0, count_monthly_investment: false, bought_on: a.bought_on || C.today() });
          trades.push({ asset_id: row.id, date: a.bought_on || C.today(), kind: 'buy', units: a.units, price: a.avg_price, amount: a.invested, account_id: '', note: 'Opening position' }); added++; }
      }
      trades.forEach(t => S.add('Trades', t));   // after the assets, so each table goes to the sheet in one request
    });
    linkPrices();
    addLog('assets', P.file, list.length); toast(`${added} added${updated ? `, ${updated} updated` : ''} · saving to your sheet`);
  } else {
    S.bulk(() => { for (const r of list) { const { _on, _dup, ...t } = r; S.add('Transactions', t); } });
    addLog('tx', P.file, list.length); toast(`${list.length} entries imported · saving to your sheet`);
  }
  ui.preview = null; go();
}
