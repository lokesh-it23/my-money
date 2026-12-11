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
/** Stocks & ETFs: NSE list and US list shipped with the app (updated weekly by their maintainers). */
export async function searchStocks(q) {
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  const [nse, us] = await Promise.all([loadList('nse'), loadList('us')]);
  const score = (sym, name) => { const s = sym.toLowerCase(), n = name.toLowerCase();
    return s === q ? 0 : s.startsWith(q) ? 1 : n.startsWith(q) ? 2 : n.includes(' ' + q) ? 3 : s.includes(q) || n.includes(q) ? 4 : 9; };
  const a = nse.map(([s, n, k]) => ({ sym: s, name: n, ex: 'NSE', etf: k === 'F', code: `NSE:${s}`, cur: 'INR', geo: 'India', sc: score(s, n) }));
  const b = us.map(([s, n, ex, cap]) => ({ sym: s, name: n, ex, code: `${ex}:${s}`, cur: 'USD', geo: 'USA', sc: score(s, n) + (cap > 10000 ? -0.5 : 0) }));
  return [...a, ...b].filter(x => x.sc < 9).sort((x, y) => x.sc - y.sc || x.name.length - y.name.length).slice(0, 8);
}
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
    const sym = String(a.name).trim().toUpperCase().replace(/-(E|BE|BZ|SM|ST)$/, '');
    const nse = await loadList('nse'), hit = nse.find(([s]) => s === sym);
    if (hit) return { ticker: `NSE:${hit[0]}`, currency: 'INR', geography: a.geography || 'India' };
    return null;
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
  if (!(q?.price > 0)) throw new Error('No price came back — try again in a moment');
  S.update('Assets', a.id, { last_price: q.price, price_at: q.date || C.today(), current_value: Math.round(Number(a.units) * q.price * 100) / 100 });
  return q;
}

// ── Refresh everything ──────────────────────────────────────────────
let running = null;
export const lastRefresh = () => Number(localStorage.getItem('mm_px_at') || 0);
export function refreshAll({ force = false } = {}) {
  // A refresh asked for while another runs (e.g. right after an import linked new holdings) runs again afterwards,
  // instead of returning the older run that started before those links existed.
  if (running) return force ? running.then(() => refreshAll({ force: true })) : running;
  if (!force && Date.now() - lastRefresh() < 3 * 3600e3) return Promise.resolve({ skipped: true });
  running = (async () => {
    const res = { updated: 0, failed: 0, stocksSkipped: 0 };
    try {
      const rates = await fxRates();
      const keep = ['USD', 'EUR', 'GBP', 'SGD', 'AED', 'CAD', 'AUD', 'JPY', 'CHF', 'HKD', 'CNY', 'SAR', 'KWD', 'QAR'];
      const manual = S.settingJSON('fx_manual', {});   // rates the user typed in stay as they set them
      S.setSetting('fx_rates', JSON.stringify(Object.fromEntries(keep.filter(k => rates[k] || manual[k]).map(k => [k, manual[k] || rates[k]]))));
      S.setSetting('fx_live', JSON.stringify(Object.fromEntries(keep.filter(k => rates[k]).map(k => [k, rates[k]]))));
      S.setSetting('fx_at', new Date().toISOString());
    } catch { res.failed++; }
    try { await linkAll(); } catch {}
    const linked = C.activeAssets().filter(a => a.ticker && Number(a.units) > 0);
    const apply = (a, q) => {
      if (!(q?.price > 0)) { res.failed++; return; }
      const patch = { last_price: q.price, price_at: q.date || C.today(), current_value: Math.round(Number(a.units) * q.price * 100) / 100 };
      if (q.currency && q.currency !== a.currency && ['INR', 'USD', 'EUR', 'GBP'].includes(q.currency)) patch.currency = q.currency;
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
