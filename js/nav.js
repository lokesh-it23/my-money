// Navigation with clean addresses (…/my-money/wealth/asset/123 — no "#") and phone Back like a native app.
//  • Overview is the root. Any other tab sits one step above it, so Back from a tab goes to Overview, and Back on Overview leaves the app.
//  • Pages opened from a tab (a holding, a loan, an account…) stack on top; Back walks down one at a time.
//  • Anything that floats over a page — a sheet, a menu, a pop-up, an active search, a selection — is a "layer".
//    Back closes the top layer and keeps you on the same page.
// Inside the app a page is still written "#/wealth?tab=x" (links, nav()); only the address bar shows the clean form.
// Every history entry carries { d } (its depth). Layer entries carry { d, layer: true } and the same URL as the page under them.

export const BASE = window.__BASE || '/';
/** Current page as "#/path?query". */
export function cur() {
  const p = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '';
  return '#/' + p.replace(/^\/+/, '').replace(/index\.html$/, '') + location.search;
}
/** "#/wealth?tab=x" → "/my-money/wealth?tab=x" */
export const toUrl = h => BASE + String(h || '').replace(/^#?\/?/, '');
const OVERLAYS = '.sheet-wrap, .notif-panel, .pop-menu, .asof-pop, .calc-pop, .brand-pop, .fab-list';
const layers = [];            // [{ key, el, close, pushed }]
let depth = 0, pendingBack = 0, queue = [], arriveReplace = null, resetting = false, lastRoute = '';
const pageOf = h => (h || '').replace(/^#\/?/, '').split(/[/?]/)[0] || 'overview';
const isRoot = h => pageOf(h) === 'overview';

function run(fn) { if (pendingBack > 0) queue.push(fn); else fn(); }
function flush() { const q = queue; queue = []; q.forEach(f => f()); }
function back(n = 1) { pendingBack++; history.go(-n); }

/** Call once at start-up, after any sign-in redirect has been handled. Old "#/…" links are turned into clean ones. */
export function initNav() {
  const target = location.hash.startsWith('#/') ? location.hash : cur();
  history.replaceState({ d: 0 }, '', BASE); depth = 0;
  if (!isRoot(target)) { history.pushState({ d: 1 }, '', toUrl(target)); depth = 1; }
  lastRoute = cur(); fixSvgRefs();
}
const same = (a, b) => isRoot(a) && isRoot(b) ? true : a === b;
function changed() { lastRoute = cur(); resetting = true; layers.length = 0; resetting = false; window.dispatchEvent(new Event('mm:route')); }
function go(h, replace) {
  const url = isRoot(h) ? BASE : toUrl(h);
  if (replace) history.replaceState({ d: depth }, '', url); else history.pushState({ d: ++depth }, '', url);
  fixSvgRefs(); changed();
}
/** Go to a page. replace=true swaps the current page instead of stacking a new one. */
export function nav(hash, { replace = false } = {}) { run(() => { if (!same(cur(), hash)) go(hash, replace); }); }
/** Change the address without redrawing (e.g. dropping "?new=1" after opening a form). */
export function replaceRoute(hash) { history.replaceState({ ...(history.state || {}), d: depth }, '', isRoot(hash) ? BASE : toUrl(hash)); lastRoute = cur(); fixSvgRefs(); }

/** Back to the page under this one (used by "← Accounts" style links). */
export function goBack(fallback) { if (depth > 0) run(() => history.back()); else nav(fallback, { replace: true }); }

/** Switch bottom-nav tab: Overview is always the single entry under the tab. */
function goTab(hash) {
  run(() => {
    if (isRoot(hash)) { if (depth > 0) back(depth); return; }
    if (depth === 0) nav(hash);
    else if (depth === 1) nav(hash, { replace: true });
    else { arriveReplace = hash; history.go(-(depth - 1)); }
  });
}

/** Register a layer (search, selection…). Calling again with active=false dismisses it. */
export function setLayer(key, active, close) {
  const L = layers.find(l => l.key === key);
  if (active && !L) addLayer({ key, close });
  else if (!active && L) dismiss(L);
}

function addLayer(L) {
  layers.push(L);
  run(() => { if (!layers.includes(L)) return; history.pushState({ d: depth, layer: true }, '', location.href); L.pushed = true; });
}
function dismiss(L) {                      // closed on screen (× / tap outside / Save) → drop its history entry too
  const i = layers.indexOf(L); if (i < 0) return;
  layers.splice(i, 1);
  if (L.pushed && !resetting) back();
}

// With <base href> set, an SVG reference like fill="url(#grad)" points at the base address, not this page, so the
// gradient vanishes (the logo turned white, chart fills disappeared). Point every reference at the current address.
const REF_SEL = '[fill^="url("],[stroke^="url("],[filter^="url("],[mask^="url("],[clip-path^="url("]';
export function fixSvgRefs(root = document) {
  const here = location.href.split('#')[0];
  const all = root.querySelectorAll ? [...(root.matches?.(REF_SEL) ? [root] : []), ...root.querySelectorAll(REF_SEL)] : [];
  for (const el of all) for (const a of ['fill', 'stroke', 'filter', 'mask', 'clip-path']) {
    const v = el.getAttribute(a); if (!v || !v.startsWith('url(')) continue;
    const m = v.match(/#([^)'"\s]+)/); if (m) { const nv = `url("${here}#${m[1]}")`; if (nv !== v) el.setAttribute(a, nv); }
  }
}
new MutationObserver(muts => { for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) fixSvgRefs(n); }).observe(document.documentElement, { childList: true, subtree: true });
addEventListener('mm:route', () => fixSvgRefs());
addEventListener('popstate', () => setTimeout(() => fixSvgRefs()));

// Watch for sheets and pop-ups appearing / disappearing anywhere.
const closeEl = el => {
  if (el.matches('.sheet-wrap')) { const x = el.querySelector('[data-close]'); x ? x.click() : el.remove(); }
  else if (el.matches('.fab-list')) { document.querySelector('.fab-dim')?.remove(); document.getElementById('fab')?.classList.remove('open'); el.remove(); }
  else el.remove();
};
new MutationObserver(muts => {
  for (const m of muts) {
    for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches(OVERLAYS) && !layers.some(l => l.el === n)) addLayer({ el: n, close: () => closeEl(n) });
    for (const n of m.removedNodes) if (n.nodeType === 1) { const L = layers.find(l => l.el === n); if (L) dismiss(L); }
    if (m.type === 'attributes' && m.attributeName === 'hidden' && m.target.matches?.('.picker-pop, .link-res, [data-layer]')) {   // in-sheet drop-downs (bank picker…)
      const n = m.target, L = layers.find(l => l.el === n);
      if (!n.hidden && !L) addLayer({ el: n, close: () => { n.hidden = true; } }); else if (n.hidden && L) dismiss(L);
      continue;
    }
    if (m.type === 'attributes') {                 // a sheet starts closing (class "open" removed) → treat as closed now
      const n = m.target, L = layers.find(l => l.el === n);
      if (n.matches('.sheet-wrap') && L && L.wasOpen && !n.classList.contains('open')) dismiss(L);
      if (n.matches('.sheet-wrap') && L && n.classList.contains('open')) L.wasOpen = true;
    }
  }
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });

window.addEventListener('popstate', e => {
  const st = e.state || {};
  if (pendingBack > 0) { pendingBack--; if (cur() !== lastRoute) { depth = st.d ?? 0; changed(); } if (!pendingBack) flush(); return; }
  if (layers.length) {                                    // Back with something open → close it, stay put
    const L = layers.pop(); L.pushed = false; L.close?.();
    return;
  }
  if (st.layer && cur() === lastRoute) { back(); return; } // a stale layer entry: skip over it
  if (cur() !== lastRoute) {
    depth = st.d ?? 0;
    if (arriveReplace) { const h = arriveReplace; arriveReplace = null; go(h, true); return; }
    changed();
    if (st.layer) back();
  }
});

// Links: sheets close first; bottom tabs and sub-tabs replace instead of stacking; "← back" links walk back.
document.addEventListener('click', e => {
  const dh = e.target.closest?.('[data-href]'); if (dh && !e.target.closest('a,button,input,select,label')) { e.preventDefault(); nav(dh.dataset.href); return; }
  const a = e.target.closest?.('a[href^="#/"]'); if (!a || e.defaultPrevented || a.target) return;
  const href = a.getAttribute('href');
  if (a.closest('.bottom-nav, .side')) { if (a.hasAttribute('data-more')) return; e.preventDefault(); goTab(href); return; }
  if (a.closest('.back-link, .back') || a.matches('.back-link, .back')) { e.preventDefault(); goBack(href); return; }
  const inLayer = a.closest(OVERLAYS);
  if (inLayer) { e.preventDefault(); const L = layers.find(l => l.el === inLayer); if (L) { layers.splice(layers.indexOf(L), 1); L.close(); if (L.pushed) back(); } else closeEl(inLayer); nav(href); return; }
  if (a.closest('.subnav')) { e.preventDefault(); nav(href, { replace: true }); return; }
  e.preventDefault(); nav(href);
}, true);

export const navDepth = () => depth;
