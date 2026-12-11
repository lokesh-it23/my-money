// Phone Back, like a native app.
//  • Overview is the root. Any other tab sits one step above it, so Back from a tab goes to Overview, and Back on Overview leaves the app.
//  • Pages opened from a tab (a holding, a loan, an account…) stack on top; Back walks down one at a time.
//  • Anything that floats over a page — a sheet, a menu, a pop-up, an active search, a selection — is a "layer".
//    Back closes the top layer and keeps you on the same page.
// Every history entry carries { d } (its depth). Layer entries carry { d, layer: true } and the same URL as the page under them.

const OVERLAYS = '.sheet-wrap, .notif-panel, .pop-menu, .asof-pop, .calc-pop, .brand-pop, .fab-list';
const layers = [];            // [{ key, el, close, pushed }]
let depth = 0, pendingBack = 0, queue = [], arriveReplace = null, replacing = false, resetting = false;
const base = () => location.pathname + location.search;
const pageOf = h => (h || '').replace(/^#\/?/, '').split(/[/?]/)[0] || 'overview';
const isRoot = h => pageOf(h) === 'overview';

function run(fn) { if (pendingBack > 0) queue.push(fn); else fn(); }
function flush() { const q = queue; queue = []; q.forEach(f => f()); }
function back(n = 1) { pendingBack++; history.go(-n); }

/** Call once at start-up, after any sign-in redirect has been handled. */
export function initNav() {
  const h = location.hash;
  // The home page has a clean address (…/my-money/) — no "#/overview" on the end.
  if (!h || isRoot(h)) { history.replaceState({ d: 0 }, '', base()); depth = 0; }
  else { history.replaceState({ d: 0 }, '', base()); history.pushState({ d: 1 }, '', base() + h); depth = 1; }
}

/** Go to a page. replace=true swaps the current page instead of stacking a new one. */
export function nav(hash, { replace = false } = {}) {
  run(() => {
    if (location.hash === hash || (isRoot(hash) && !location.hash)) return;
    if (replace) { replacing = true; location.replace(base() + hash); } else location.hash = hash;
  });
}

/** Back to the page under this one (used by "← Accounts" style links). */
export function goBack(fallback) { if (depth > 0) run(() => history.back()); else nav(fallback, { replace: true }); }

/** Switch bottom-nav tab: Overview is always the single entry under the tab. */
function goTab(hash) {
  run(() => {
    if (isRoot(hash)) { if (depth > 0) back(depth); else if (location.hash !== hash) nav(hash, { replace: true }); return; }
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
  if (pendingBack > 0) { pendingBack--; if (!pendingBack) flush(); return; }
  const st = e.state || {};
  if (layers.length) {                                    // Back with something open → close it, stay put
    const L = layers.pop(); L.pushed = false; L.close?.();
    return;
  }
  if (st.layer) { back(); return; }                       // a stale layer entry: skip over it
});

/** Called by the router on every hash change. Returns false if it should not re-render. */
export function onHashChange() {
  const st = history.state;
  if (replacing) { replacing = false; history.replaceState({ d: depth }, '', location.href); }
  else if (!st || st.d == null) { depth += 1; history.replaceState({ d: depth }, '', location.href); }
  else depth = st.d;
  if (isRoot(location.hash)) { depth = 0; if (location.hash) history.replaceState({ d: 0 }, '', base()); }
  // Page changed: anything floating belonged to the old page.
  resetting = true; layers.length = 0; resetting = false;
  if (arriveReplace) { const h = arriveReplace; arriveReplace = null; nav(h, { replace: true }); return false; }
  return true;
}

// Links: sheets close first; bottom tabs and sub-tabs replace instead of stacking; "← back" links walk back.
document.addEventListener('click', e => {
  const dh = e.target.closest?.('[data-href]'); if (dh && !e.target.closest('a,button,input,select,label')) { e.preventDefault(); nav(dh.dataset.href); return; }
  const a = e.target.closest?.('a[href^="#"]'); if (!a || e.defaultPrevented || a.target) return;
  const href = a.getAttribute('href');
  if (a.closest('.bottom-nav, .side')) { if (a.hasAttribute('data-more')) return; e.preventDefault(); goTab(href); return; }
  if (a.closest('.back-link, .back') || a.matches('.back-link, .back')) { e.preventDefault(); goBack(href); return; }
  const inLayer = a.closest(OVERLAYS);
  if (inLayer) { e.preventDefault(); const L = layers.find(l => l.el === inLayer); if (L) { layers.splice(layers.indexOf(L), 1); L.close(); if (L.pushed) back(); } else closeEl(inLayer); nav(href); return; }
  if (a.closest('.subnav')) { e.preventDefault(); nav(href, { replace: true }); return; }
  if (pendingBack > 0) { e.preventDefault(); nav(href); }
}, true);

export const navDepth = () => depth;
