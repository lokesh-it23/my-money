// Live prices for holdings.
//  • Mutual funds: AMFI NAVs, read through api.mfapi.in, with mf.captnemo.in (by ISIN) as a backup (both republish AMFI's NAVAll file daily; AMFI's own
//    file can't be read by a browser app because it doesn't allow cross-site requests).
//  • Crypto: CoinGecko.   • Currency rates: open.er-api.com.
//  • Stocks & ETFs (India, US, other exchanges): Google Finance, calculated inside your own Google Sheet.
//    Yahoo Finance blocks requests from browser apps, so it can't be used without a server.
import * as S from './store.js';
import * as C from './calc.js';

const MFAPI = 'https://api.mfapi.in/mf';
const CG = 'https://api.coingecko.com/api/v3';
let lists = {};

async function json(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`); return r.json(); }
const loadList = async name => (lists[name] ||= json(`data/${name}.json`).catch(e => { delete lists[name]; throw e; }));

export const MF_TYPES = new Set(['Equity Mutual Fund', 'Hybrid Mutual Fund', 'Arbitrage Fund', 'Debt Mutual Fund', 'Liquid Fund']);
export const STOCK_TYPES = new Set(['Direct Stock', 'ETF', 'ESOP / RSU', 'Digital (ETF / SGB / MF)', 'REIT / InvIT']);
export const linkKind = type => MF_TYPES.has(type) ? 'mf' : type === 'Crypto Token' ? 'crypto' : STOCK_TYPES.has(type) ? 'stock' : null;
export const sourceOf = ticker => String(ticker || '').split(':')[0];
export const sourceLabel = t => ({ AMFI: 'AMFI', CG: 'CoinGecko' }[sourceOf(t)] || 'Google Finance');

// ── Search ──────────────────────────────────────────────────────────
/** Mutual funds grouped by scheme; Direct-Growth is marked recommended. Includes latest NAV for the top hits. */
export async function searchMF(q) {
  if (q.trim().length < 3) return [];
  const hits = (await json(`${MFAPI}/search?q=${encodeURIComponent(q.trim())}`)).slice(0, 30);
  const parse = n => {
    const direct = /direct/i.test(n), growth = /growth/i.test(n) && !/idcw|dividend/i.test(n);
    return { plan: direct ? 'Direct' : /regular/i.test(n) ? 'Regular' : '', option: growth ? 'Growth' : /idcw|dividend/i.test(n) ? 'IDCW' : '' };
  };
  const groups = new Map();
  for (const h of hits) {
    const base = h.schemeName.split(' - ')[0].trim();
    const v = { code: String(h.schemeCode), name: h.schemeName, ...parse(h.schemeName) };
    (groups.get(base) || groups.set(base, []).get(base)).push(v);
  }
  const out = [...groups.entries()].slice(0, 6).map(([base, vars]) => {
    vars.sort((a, b) => (b.plan === 'Direct') - (a.plan === 'Direct') || (b.option === 'Growth') - (a.option === 'Growth'));
    vars[0].recommended = vars[0].plan === 'Direct' && vars[0].option === 'Growth';
    return { base, variants: vars };
  });
  await Promise.all(out.flatMap(g => g.variants.slice(0, 4)).map(async v => { try { const q = await quoteMF(v.code); v.nav = q.price; v.date = q.date; } catch {} }));
  return out;
}
/** Stocks & ETFs: NSE, US (stocks + ~6,000 ETFs) and ~13,500 companies on 40 other exchanges, shipped with the app. Words can be in any order
 *  ("invesco nasdaq 100", "nasdaq invesco"), symbols match exactly (QQQ, QQQM), and a Google Finance code
 *  (LON:VUSA, TYO:7203, KRX:005930 or 005930:KRX…) is offered as-is for any exchange in the world. */
const EX_CUR = { NSE: ['INR', 'India'], BOM: ['INR', 'India'], NASDAQ: ['USD', 'USA'], NYSE: ['USD', 'USA'], NYSEARCA: ['USD', 'USA'], NYSEAMERICAN: ['USD', 'USA'], BATS: ['USD', 'USA'], OTCMKTS: ['USD', 'USA'],
  LON: ['GBP', 'UK'], ETR: ['EUR', 'Germany'], FRA: ['EUR', 'Germany'], EPA: ['EUR', 'France'], AMS: ['EUR', 'Netherlands'], EBR: ['EUR', 'Belgium'], BIT: ['EUR', 'Italy'], BME: ['EUR', 'Spain'],
  SWX: ['CHF', 'Switzerland'], STO: ['SEK', 'Sweden'], CPH: ['DKK', 'Denmark'], HEL: ['EUR', 'Finland'], OSL: ['NOK', 'Norway'], ELI: ['EUR', 'Portugal'], ISE: ['EUR', 'Ireland'], VIE: ['EUR', 'Austria'], WSE: ['PLN', 'Poland'],
  TYO: ['JPY', 'Japan'], HKG: ['HKD', 'Hong Kong'], SHA: ['CNY', 'China'], SHE: ['CNY', 'China'], TPE: ['TWD', 'Taiwan'], KRX: ['KRW', 'South Korea'], KOSDAQ: ['KRW', 'South Korea'],
  SGX: ['SGD', 'Singapore'], KLSE: ['MYR', 'Malaysia'], BKK: ['THB', 'Thailand'], IDX: ['IDR', 'Indonesia'], ASX: ['AUD', 'Australia'], NZE: ['NZD', 'New Zealand'],
  TSE: ['CAD', 'Canada'], CVE: ['CAD', 'Canada'], BVMF: ['BRL', 'Brazil'], BMV: ['MXN', 'Mexico'], JSE: ['ZAR', 'South Africa'], TADAWUL: ['SAR', 'Saudi Arabia'], TLV: ['ILS', 'Israel'],
  IST: ['TRY', 'Turkey'], QSE: ['QAR', 'Qatar'], DFM: ['AED', 'UAE'], ADX: ['AED', 'UAE'], MUTF: ['USD', 'USA'], MUTF_IN: ['INR', 'India'], INDEXNSE: ['INR', 'India'], CURRENCY: ['', ''] };
/** "005930:KRX", "KRX:005930", or a pasted google.com/finance/quote/… link → "KRX:005930" (null if it isn't a code). */
export function normaliseCode(raw) {
  let t = String(raw || '').trim(); const u = t.match(/google\.[a-z.]+\/finance\/quote\/([^?#\s]+)/i); if (u) t = decodeURIComponent(u[1]);
  const m = t.match(/^([A-Za-z0-9_.\-&]+):([A-Za-z0-9_.\-&]+)$/); if (!m) return null;
  const [x, y] = [m[1].toUpperCase(), m[2].toUpperCase()];
  if (EX_CUR[x]) return `${x}:${y}`;
  if (EX_CUR[y]) return `${y}:${x}`;                       // Google's own web address writes SYMBOL:EXCHANGE
  return /^[A-Z_]{2,9}$/.test(x) ? `${x}:${y}` : null;
}
export const exchangeInfo = code => EX_CUR[String(code).split(':')[0].toUpperCase()] || ['', 'Other'];
export async function searchStocks(q, market = 'all') {
  const raw = q.trim(); q = raw.toLowerCase(); if (q.length < 2) return [];
  const out = [];
  const code = normaliseCode(raw);                                // a Google Finance code typed or pasted
  if (code) { const [ex, sym] = code.split(':'), [cur, geo] = exchangeInfo(ex);
    out.push({ sym, name: 'Google Finance code', ex, code, cur: cur || 'USD', geo: geo || 'Other', direct: true, sc: -1 }); }
  const [nse, us, gl] = await Promise.all([loadList('nse'), loadList('us'), loadList('global').catch(() => [])]);
  const words = q.replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter(Boolean);
  const initials = n => n.replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !/^(the|of|and|inc|ltd|limited|corp|corporation|plc|sa|ag|nv|se|group|holdings?)$/.test(w)).map(w => w[0]).join('');
  const score = (sym, name) => { const s = sym.toLowerCase(), n = name.toLowerCase();
    if (s === q) return 0; if (s.startsWith(q)) return 1; if (n.startsWith(q)) return 2; if (n.includes(' ' + q) || n.includes(q)) return 3;
    if (words.length > 1 && words.every(w => n.includes(w) || s === w)) return 3.5;            // all words, any order
    if (q.length >= 3 && /^[a-z]+$/.test(q) && initials(n).startsWith(q)) return 3.8;         // TSMC, LVMH, BYD…
    return s.includes(q) ? 4 : 9; };
  // Only real matches count (raw score < 9); bigger companies then rank a little higher.
  const a = nse.map(([s, n, k]) => { const r = score(s, n); return r < 9 && { sym: s, name: n, ex: 'NSE', etf: k === 'F', code: `NSE:${s}`, cur: 'INR', geo: 'India', sc: r }; }).filter(Boolean);
  const b = us.map(([s, n, ex, cap, k]) => { const r = score(s, n); return r < 9 && { sym: s, name: n, ex, etf: k === 'F', code: `${ex}:${s}`, cur: 'USD', geo: 'USA', sc: r - (cap > 10000 ? 0.5 : 0) - (cap > 500000 ? 0.3 : 0) }; }).filter(Boolean);
  // Korea, Taiwan, China, Hong Kong, Japan, Europe, Canada, Australia… (about 13,500 companies, biggest first)
  const g = gl.map(([s, n, ex, rk]) => { const r = score(s, n); if (r >= 9) return null; const [cur, geo] = exchangeInfo(ex); return { sym: s, name: n, ex, code: `${ex}:${s}`, cur, geo, sc: r - rk * 0.15 }; }).filter(Boolean);
  const seen = new Set(out.map(x => x.code));
  const pool = market === 'india' ? a : market === 'us' ? b : market === 'global' ? g : [...a, ...b, ...g];
  out.push(...pool.filter(x => !seen.has(x.code)).sort((x, y) => x.sc - y.sc || x.name.length - y.name.length).slice(0, 15));
  return out;
}
/** Look a Google Finance code up through your sheet: { price, currency, name } or null. */
export async function checkCode(code) { const q = await quoteStocks([code]); const r = q[code]; return r && (r.price > 0 || r.name) ? r : null; }
export async function searchCrypto(q) {
  if (q.trim().length < 2) return [];
  const r = await json(`${CG}/search?query=${encodeURIComponent(q.trim())}`);
  return (r.coins || []).slice(0, 8).map(c => ({ id: c.id, name: c.name, sym: c.symbol, rank: c.market_cap_rank, code: `CG:${c.id}` }));
}

// ── Quotes ──────────────────────────────────────────────────────────
export async function quoteMF(code, isin = '') {
  try {
    const r = await json(`${MFAPI}/${code}/latest`);
    const d = r.data?.[0]; if (!d) throw new Error('No NAV');
    const [dd, mm, yy] = d.date.split('-');
    return { price: Number(d.nav), date: `${yy}-${mm}-${dd}`, name: r.meta?.scheme_name };
  } catch (e) {
    // mfapi.in sometimes fails for a single scheme; a second public NAV service looks funds up by ISIN.
    if (!isin) throw e;
    const r = await json(`https://mf.captnemo.in/nav/${encodeURIComponent(isin)}`);
    if (!(Number(r.nav) > 0)) throw e;
    return { price: Number(r.nav), date: r.date, name: r.name };
  }
}
export async function quoteCrypto(ids) {
  if (!ids.length) return {};
  const r = await json(`${CG}/simple/price?ids=${ids.map(encodeURIComponent).join(',')}&vs_currencies=inr`);
  return Object.fromEntries(Object.entries(r).map(([id, v]) => [id, { price: v.inr, currency: 'INR' }]));
}
/** Google Finance codes → price, through the user's own sheet. Empty in demo mode. */
export async function quoteStocks(codes) {
  const b = S.getBackend();
  if (!codes.length || !b?.quotes) return {};
  return b.quotes(codes);
}
/** ₹ per 1 unit of `cur` on a past date (European Central Bank reference rate, via frankfurter.app). Cached. */
export async function fxOn(cur, date) {
  if (!cur || cur === 'INR') return 1;
  if (!date || date >= C.today()) return C.fxRate(cur);
  const k = `mm_fx_${cur}_${date}`, hit = Number(localStorage.getItem(k)); if (hit > 0) return hit;
  // ECB reference rates (frankfurter.dev); currencies the ECB doesn't cover (AED, TWD, SAR…) come from the daily currency-api.
  let v = 0;
  try { v = Number((await json(`https://api.frankfurter.dev/v1/${date}?from=${encodeURIComponent(cur)}&to=INR`)).rates?.INR); } catch {}
  if (!(v > 0)) { const c = cur.toLowerCase(); v = Number((await json(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/${c}.min.json`))[c]?.inr); }
  if (!(v > 0)) throw new Error('No rate for that date');
  localStorage.setItem(k, String(v)); return v;
}
/** ₹ per unit of each currency. */
export async function fxRates() {
  const r = await json('https://open.er-api.com/v6/latest/INR');
  return Object.fromEntries(Object.entries(r.rates || {}).filter(([k, v]) => v > 0 && k !== 'INR').map(([k, v]) => [k, Math.round(1 / v * 10000) / 10000]));
}

// ── Linking holdings to a live price automatically ────────────────
// Imported holdings arrive with a symbol (GOLDBEES) or a fund name + ISIN but no price link, so they never updated
// and the app fell back to the last trade price. Link them: NSE symbol → Google Finance; fund ISIN → its AMFI scheme.
const failKey = 'mm_link_fail';
const failed = () => { try { return JSON.parse(localStorage.getItem(failKey) || '{}'); } catch { return {}; } };
export async function findLink(a) {
  const kind = /\bfund\b|scheme/i.test(a.name) && !/etf|bees/i.test(a.name) ? 'mf' : linkKind(a.asset_type);
  if (kind === 'stock' || (!kind && /^INE/i.test(a.isin || ''))) {
    const sym = String(a.name).trim().toUpperCase().replace(/-(E|BE|BZ|SM|ST)$/, ''), nm = String(a.name).trim().toLowerCase();
    const [nse, us] = await Promise.all([loadList('nse'), loadList('us')]);
    const inNse = () => { const h = nse.find(([s]) => s === sym) || nse.find(([, n]) => n.toLowerCase() === nm); return h && { ticker: `NSE:${h[0]}`, currency: 'INR', geography: a.geography || 'India' }; };
    const inUs = () => { const h = us.find(([s]) => s === sym) || us.find(([, n]) => n.toLowerCase() === nm || n.toLowerCase().replace(/[.,]/g, '') === nm.replace(/[.,]/g, '')); return h && { ticker: `${h[2]}:${h[0]}`, currency: 'USD', geography: a.geography || 'USA' }; };
    return (a.currency && a.currency !== 'INR') || /usa|us\b/i.test(a.geography || '') ? inUs() || inNse() || null : inNse() || inUs() || null;
  }
  if (kind === 'mf') {
    const q = String(a.name).replace(/\s*-\s*(direct|regular)?\s*plan.*$/i, '').replace(/\b(direct|growth|option|plan|idcw)\b/gi, '').replace(/\s+/g, ' ').trim();
    const hits = (await json(`${MFAPI}/search?q=${encodeURIComponent(q)}`)).slice(0, 25);
    if (!hits.length) return null;
    const wantDirect = !/regular/i.test(a.name), wantIdcw = /idcw|dividend/i.test(a.name);
    const rank = h => (/direct/i.test(h.schemeName) === wantDirect ? 0 : 2) + ((/idcw|dividend/i.test(h.schemeName)) === wantIdcw ? 0 : 1) + (/bonus|segregated/i.test(h.schemeName) ? 3 : 0);
    hits.sort((x, y) => rank(x) - rank(y));
    if (a.isin) for (const h of hits.slice(0, 8)) {          // confirm with the ISIN when we have one
      try { const m = (await json(`${MFAPI}/${h.schemeCode}/latest`)).meta || {}; if ([m.isin_growth, m.isin_div_reinvestment].includes(a.isin)) return { ticker: `AMFI:${h.schemeCode}`, currency: 'INR' }; } catch {}
    }
    return rank(hits[0]) === 0 ? { ticker: `AMFI:${hits[0].schemeCode}`, currency: 'INR' } : null;
  }
  return null;
}
/** Link every unlinked holding that we can, then fetch prices. Returns how many were linked. */
export async function linkAll() {
  const f = failed(), todo = C.activeAssets().filter(a => !a.ticker && Number(a.units) > 0 && !f[a.id]);
  let n = 0;
  for (const a of todo) {
    try { const l = await findLink(a); if (l) { S.update('Assets', a.id, l); n++; } else f[a.id] = Date.now(); } catch { /* offline: try again next time */ }
  }
  localStorage.setItem(failKey, JSON.stringify(f));
  return n;
}

/** Fetch today's price for one holding (the Refresh button on a holding). */
export async function refreshOne(a) {
  if (!a.ticker) { const l = await findLink(a); if (!l) throw new Error('No live price found for this holding'); S.update('Assets', a.id, l); a = S.get('Assets', a.id); }
  const src = sourceOf(a.ticker); let q;
  if (src === 'AMFI') q = await quoteMF(a.ticker.slice(5), a.isin);
  else if (src === 'CG') q = (await quoteCrypto([a.ticker.slice(3)]))[a.ticker.slice(3)];
  else { if (!S.getBackend()?.quotes) throw new Error('Share & ETF prices update when signed in with Google'); q = (await quoteStocks([a.ticker]))[a.ticker]; }
  if (q?.currency === 'GBX') q = { ...q, price: q.price / 100, currency: 'GBP' };
  if (!(q?.price > 0)) throw new Error('No price came back — try again in a moment');
  S.update('Assets', a.id, { last_price: q.price, price_at: q.date || C.today(), current_value: Math.round(Number(a.units) * q.price * 100) / 100 });
  return q;
}

// ── Refresh everything ──────────────────────────────────────────────
let running = null;
/** Exchange rates refresh on their own, much more often than prices (every ~10 minutes while the app is open):
 *  live market rates first, Google Finance (CURRENCY:XXXINR via your sheet) for anything missing, and open.er-api's
 *  daily reference rates last. Rates you typed yourself stay. */
const FX_KEEP = ['USD', 'EUR', 'GBP', 'SGD', 'AED', 'CAD', 'AUD', 'JPY', 'CHF', 'HKD', 'CNY', 'SAR', 'KWD', 'QAR', 'TWD', 'KRW', 'ZAR', 'NZD', 'SEK', 'THB', 'MYR', 'IDR', 'BHD', 'OMR', 'DKK', 'NOK', 'PLN', 'BRL', 'MXN', 'ILS', 'TRY'];
let fxRunning = null;
export function refreshFx({ force = false } = {}) {
  if (fxRunning) return fxRunning;
  if (!force && Date.now() - (Number(localStorage.getItem('mm_fx_at')) || 0) < 10 * 60e3) return Promise.resolve(false);
  return fxRunning = (async () => {
    const live = {}; let src = '';
    // 1. Live market rates (Coinbase's public rates: same as Google Finance to 2 decimals, no sign-in needed).
    try { const j = await json('https://api.coinbase.com/v2/exchange-rates?currency=INR'), r = j?.data?.rates || {};
      for (const c of FX_KEEP) { const v = Number(r[c]); if (v > 0) live[c] = Math.round(1 / v * 10000) / 10000; } if (Object.keys(live).length) src = 'Live market rate'; } catch {}
    // 2. Anything missing: Google Finance through your sheet, then the daily reference rate.
    let miss = FX_KEEP.filter(c => !live[c]);
    if (miss.length) try {
      if (S.getBackend()?.quotes) { const q = await quoteStocks(miss.map(c => `CURRENCY:${c}INR`)); for (const c of miss) { const v = q[`CURRENCY:${c}INR`]?.price; if (v > 0) live[c] = Math.round(v * 10000) / 10000; } src ||= 'Google Finance'; }
    } catch {}
    miss = FX_KEEP.filter(c => !live[c]);
    if (miss.length) try { const r = await fxRates(); for (const c of miss) if (r[c]) live[c] = r[c]; src ||= 'Daily reference rate'; } catch {}
    if (!Object.keys(live).length) throw new Error('No exchange rates');
    const manual = S.settingJSON('fx_manual', {});
    S.setSetting('fx_live', JSON.stringify(live));
    S.setSetting('fx_rates', JSON.stringify({ ...live, ...Object.fromEntries(Object.entries(manual).filter(([, v]) => Number(v) > 0)) }));
    S.setSetting('fx_at', new Date().toISOString()); S.setSetting('fx_src', src);
    localStorage.setItem('mm_fx_at', String(Date.now()));
    return true;
  })().finally(() => { fxRunning = null; });
}
export const lastRefresh = () => Number(localStorage.getItem('mm_px_at') || 0);
/** Gives foreign trades that have no exchange rate the rate on their own date (older or hand-typed trades). */
let fxFilling = null;
export function fillTradeFx() {
  return fxFilling || (fxFilling = (async () => {
    let n = 0;
    try {
      const todo = S.all('Trades').filter(t => !Number(t.fx_rate) && ['buy', 'sell', 'dividend'].includes(t.kind)).map(t => [t, S.get('Assets', t.asset_id)]).filter(([, a]) => a && a.currency && a.currency !== 'INR').slice(0, 300);
      for (const [t, a] of todo) { try { const v = await fxOn(a.currency, t.date); if (v > 0) { S.update('Trades', t.id, { fx_rate: Math.round(v * 10000) / 10000 }); n++; } } catch { break; } }
    } catch {}
    fxFilling = null; return n;
  })());
}
export function refreshAll({ force = false } = {}) {
  // A refresh asked for while another runs (e.g. right after an import linked new holdings) runs again afterwards,
  // instead of returning the older run that started before those links existed.
  fillTradeFx();   // cheap when nothing is missing; rates are cached per day
  if (!force) refreshFx().catch(() => {});   // rates keep their own, shorter clock
  if (running) return force ? running.then(() => refreshAll({ force: true })) : running;
  if (!force && Date.now() - lastRefresh() < 3 * 3600e3) return Promise.resolve({ skipped: true });
  running = (async () => {
    const res = { updated: 0, failed: 0, stocksSkipped: 0 };
    try { await refreshFx({ force: true }); } catch { res.failed++; }
    try { await linkAll(); } catch {}
    const linked = C.activeAssets().filter(a => a.ticker && Number(a.units) > 0);
    const apply = (a, q) => {
      if (q?.currency === 'GBX') q = { ...q, price: q.price / 100, currency: 'GBP' };   // London quotes come in pence
      if (!(q?.price > 0)) { res.failed++; return; }
      const patch = { last_price: q.price, price_at: q.date || C.today(), current_value: Math.round(Number(a.units) * q.price * 100) / 100 };
      if (q.currency && q.currency !== a.currency && /^[A-Z]{3}$/.test(q.currency)) patch.currency = q.currency;
      if (Math.abs(Number(a.last_price) - q.price) > 1e-9 || a.price_at !== patch.price_at) { S.update('Assets', a.id, patch); res.updated++; }
    };
    await Promise.all(linked.filter(a => sourceOf(a.ticker) === 'AMFI').map(async a => { try { apply(a, await quoteMF(a.ticker.slice(5), a.isin)); } catch { res.failed++; } }));
    const coins = linked.filter(a => sourceOf(a.ticker) === 'CG');
    try { const q = await quoteCrypto([...new Set(coins.map(a => a.ticker.slice(3)))]); coins.forEach(a => apply(a, q[a.ticker.slice(3)])); } catch { res.failed += coins.length; }
    const stocks = linked.filter(a => !['AMFI', 'CG'].includes(sourceOf(a.ticker)));
    if (stocks.length) {
      if (!S.getBackend()?.quotes) res.stocksSkipped = stocks.length;
      else try { const q = await quoteStocks([...new Set(stocks.map(a => a.ticker))]); stocks.forEach(a => apply(a, q[a.ticker])); } catch { res.failed += stocks.length; }
    }
    localStorage.setItem('mm_px_at', String(Date.now()));
    return res;
  })().finally(() => { running = null; });
  return running;
}
