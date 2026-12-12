// Portfolios: your own groups of holdings (India, US, Gold… or anything you like), each with an optional target share.
// A portfolio takes holdings by a rule (country, asset class, product type, tag) and/or holdings you tick by hand;
// ticked holdings win, then rules in list order, and anything left over shows as "Other". Saved in Settings → `portfolios`.
import * as S from './store.js';
import * as C from './calc.js';

export const RULES = [['geo', 'Country / region'], ['class', 'Asset class'], ['type', 'Product type'], ['tag', 'Tag'], ['pick', 'Only holdings I pick']];
export const DEFAULT = [
  { id: 'pf_in', name: 'India', by: 'geo', v: 'India', ids: [], target: '' },
  { id: 'pf_us', name: 'US', by: 'geo', v: 'USA', ids: [], target: '' },
  { id: 'pf_gl', name: 'International', by: 'geo', v: '*abroad', ids: [], target: '' },
  { id: 'pf_au', name: 'Gold & silver', by: 'class', v: 'Commodities', ids: [], target: '' },
];
export function list() {
  const v = S.settingJSON('portfolios', null);
  return Array.isArray(v) && v.length ? v : DEFAULT;
}
export const save = arr => S.setSetting('portfolios', JSON.stringify(arr));
export const reset = () => S.setSetting('portfolios', '');

const gold = a => a.category === 'Commodities' || /gold|silver/i.test(`${a.asset_type} ${a.name}`);
function matches(p, a) {
  const geo = a.geography || 'India';
  if (p.by === 'geo') return p.v === '*abroad' ? geo !== 'India' : geo === p.v;
  if (p.by === 'class') return p.v === 'Commodities' ? gold(a) : a.category === p.v;
  if (p.by === 'type') return a.asset_type === p.v;
  if (p.by === 'tag') return String(a.tags || '').toLowerCase().split(/[,\s]+/).includes(String(p.v || '').toLowerCase());
  return false;
}
/** Which portfolio a holding lands in (its id), or '' for Other. Gold is checked before countries so GOLDBEES isn't "India". */
export function placeOf(a, ps = list()) {
  const picked = ps.find(p => (p.ids || []).includes(a.id)); if (picked) return picked.id;
  const order = [...ps.filter(p => p.by === 'class' || p.by === 'type' || p.by === 'tag'), ...ps.filter(p => p.by === 'geo')];
  return order.find(p => matches(p, a))?.id || '';
}
/** Totals per portfolio: invested (at the rupee rates you paid), value now, P&L, share, target and the gap to it. */
export function summary(assets = C.activeAssets().filter(a => a.asset_type !== 'Loan Given')) {
  const ps = list(), g = Object.fromEntries([...ps.map(p => [p.id, { ...p, inv: 0, val: 0, items: [] }]), ['', { id: '', name: 'Other', inv: 0, val: 0, items: [], target: '' }]]);
  for (const a of assets) { const x = g[placeOf(a, ps)]; x.inv += C.assetInvested(a); x.val += C.assetValue(a); x.items.push(a); }
  const rows = Object.values(g).filter(x => x.items.length || x.id), total = rows.reduce((s, x) => s + x.val, 0), inv = rows.reduce((s, x) => s + x.inv, 0);
  for (const x of rows) { x.share = total ? x.val / total : 0; x.pl = x.val - x.inv; x.t = x.target === '' || x.target == null ? null : Number(x.target) / 100; x.gapAmt = x.t == null ? 0 : x.t * total - x.val; }
  return { rows: rows.filter(x => x.items.length || x.t), total, inv, targets: rows.some(x => x.t != null) };
}

/** "holdings in India", "Commodities holdings + 2 picked"… for the portfolio sheet. */
export function describe(p) {
  const n = (p.ids || []).length, picked = n ? `${n} holding${n > 1 ? 's' : ''} you picked` : '';
  const rule = p.by === 'geo' ? (p.v === '*abroad' ? 'holdings outside India' : `holdings in ${p.v}`) : p.by === 'class' ? `${p.v} holdings` : p.by === 'type' ? `${p.v} holdings` : p.by === 'tag' ? `holdings tagged “${p.v}”` : '';
  return [rule, picked].filter(Boolean).join(' plus ') || 'nothing yet';
}
