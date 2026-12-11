// In-memory copy of the sheet + offline-safe write queue.
// Screens read from here instantly; writes show at once and sync to the sheet in the background.
import { TABS, NUMERIC, BOOL, DEFAULT_SETTINGS } from './schema.js';

let backend = null;
let db = Object.fromEntries(Object.keys(TABS).map(t => [t, []]));
const listeners = new Set();
export const status = { state: 'idle', pending: 0, error: null, lastSync: null };

// Each profile keeps its own offline copy and write queue on this device.
const cid = () => backend.cacheId?.() || backend.name;
const cacheKey = () => `mm_cache_${cid()}`;
const queueKey = () => `mm_queue_${cid()}`;
const readQueue = () => JSON.parse(localStorage.getItem(queueKey()) || '[]');
const writeQueue = q => { localStorage.setItem(queueKey(), JSON.stringify(q)); status.pending = q.length; };

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => fn()); }

function normalize(tab, row) {
  const out = {};
  for (const c of TABS[tab]) {
    let v = row[c];
    if (v === undefined || v === null) v = '';
    if (NUMERIC.has(c)) v = v === '' ? '' : Number(v);
    else if (BOOL.has(c)) v = v === true || String(v).toUpperCase() === 'TRUE';
    else v = String(v);
    out[c] = v;
  }
  return out;
}

export function useBackend(b) {
  backend = b;
  // Move a copy saved before profiles existed (one cache per app) to this profile's slot.
  if (cid() !== backend.name && !localStorage.getItem(cacheKey()) && localStorage.getItem(`mm_cache_${backend.name}`) && !cid().endsWith('_none')) {
    localStorage.setItem(cacheKey(), localStorage.getItem(`mm_cache_${backend.name}`)); localStorage.removeItem(`mm_cache_${backend.name}`);
    const q = localStorage.getItem(`mm_queue_${backend.name}`); if (q) { localStorage.setItem(queueKey(), q); localStorage.removeItem(`mm_queue_${backend.name}`); }
  }
  const cached = JSON.parse(localStorage.getItem(cacheKey()) || 'null');
  db = cached ? Object.fromEntries(Object.keys(TABS).map(t => [t, Array.isArray(cached[t]) ? cached[t] : []]))   // older caches may lack newer tabs (e.g. Trades)
    : Object.fromEntries(Object.keys(TABS).map(t => [t, []]));
  status.pending = readQueue().length;
}
export const getBackend = () => backend;

/** Switch to another profile: its saved copy shows at once, then it syncs. Unsaved changes of the current profile are sent first. */
export async function switchProfile(id) {
  try { await flush(); } catch {}
  await backend.switchProfile(id);
  useBackend(backend); emit();
  return refresh();
}
/** A snapshot of the current profile's categories, rules and settings — to start a new profile with them. */
export const setupCopy = () => ({ Categories: structuredClone(db.Categories), Rules: structuredClone(db.Rules), Settings: structuredClone(db.Settings) });

function saveCache() { localStorage.setItem(cacheKey(), JSON.stringify(db)); }

/** Pull everything from the sheet (pending local writes are re-applied on top). */
export async function refresh() {
  status.state = 'syncing'; emit();
  try {
    await flush();
    const data = await backend.loadAll();
    db = Object.fromEntries(Object.keys(TABS).map(t => [t, (data[t] || []).map(r => normalize(t, r))]));
    for (const op of readQueue()) applyLocal(op);
    saveCache();
    status.state = 'synced'; status.error = null; status.lastSync = new Date();
  } catch (e) {
    status.state = e.auth ? 'auth' : navigator.onLine ? 'error' : 'offline'; status.error = e.message;
  }
  emit();
}

// ── Reading ─────────────────────────────────────────────────────────
export const all = tab => db[tab] || [];
export const get = (tab, id) => (db[tab] || []).find(r => r.id === id);
export const categories = kind => db.Categories.filter(c => (!kind || c.kind === kind)).sort((a, b) => a.sort_order - b.sort_order);
export function setting(key) {
  const row = db.Settings.find(s => s.key === key);
  return row ? row.value : (DEFAULT_SETTINGS[key] ?? '');
}
export function settingJSON(key, fallback) { try { return JSON.parse(setting(key)) ?? fallback; } catch { return fallback; } }

// ── Writing ─────────────────────────────────────────────────────────
const prefix = { Transactions: 'tx', Accounts: 'ac', Assets: 'as', Liabilities: 'li', Goals: 'go', Recurring: 're', Budgets: 'bu',
  Snapshots: 'sn', SipPlan: 'sp', Trades: 'tr', Categories: 'cat', Rules: 'ru' };
export const newId = tab => `${prefix[tab] || 'id'}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function applyLocal(op) {
  const k = TABS[op.tab][0];
  const list = db[op.tab];
  const i = list.findIndex(r => String(r[k]) === String(op.key));
  if (op.op === 'remove') { if (i >= 0) list.splice(i, 1); }
  else if (i >= 0) list[i] = normalize(op.tab, op.obj);
  else list.push(normalize(op.tab, op.obj));
}

let bulkOps = null;
function enqueue(op) {
  applyLocal(op);
  if (bulkOps) { bulkOps.push(op); return; }
  saveCache();
  writeQueue([...readQueue(), op]);
  emit();
  flush();
}
/** Run many add/update/remove calls as one change: one save, one re-render, and inserts sent to the sheet in batches. */
export function bulk(fn) {
  bulkOps = [];
  try { fn(); } finally { const ops = bulkOps; bulkOps = null; if (ops.length) { saveCache(); writeQueue([...readQueue(), ...ops]); emit(); flush(); } }
}

export function add(tab, obj) {
  const now = new Date().toISOString();
  const row = { ...obj, id: obj.id || newId(tab), created_at: now, updated_at: now };
  enqueue({ op: 'insert', tab, key: row.id, obj: row });
  return row;
}
export function update(tab, id, patch) {
  const cur = get(tab, id); if (!cur) return;
  const row = { ...cur, ...patch, updated_at: new Date().toISOString() };
  enqueue({ op: 'update', tab, key: id, obj: row });
  return row;
}
export function remove(tab, id) { enqueue({ op: 'remove', tab, key: id }); }

export function setSetting(key, value) {
  const exists = db.Settings.some(s => s.key === key);
  const obj = { key, value: String(value), description: db.Settings.find(s => s.key === key)?.description || '' };
  enqueue({ op: exists ? 'update' : 'insert', tab: 'Settings', key, obj });
}

let flushing = null;
export function flush() {
  if (flushing) return flushing;
  flushing = (async () => {
    let q = readQueue();
    while (q.length) {
      if (!navigator.onLine) { status.state = 'offline'; break; }
      const op = q[0];
      status.state = 'saving'; emit();
      try {
        let n = 1;
        if (op.op === 'insert' && backend.insertMany) {   // consecutive inserts into the same tab go in one request
          while (n < q.length && n < 500 && q[n].op === 'insert' && q[n].tab === op.tab) n++;
          if (n > 1) await backend.insertMany(op.tab, q.slice(0, n).map(x => x.obj)); else await backend.insert(op.tab, op.obj);
        }
        else if (op.op === 'insert') await backend.insert(op.tab, op.obj);
        else if (op.op === 'update') await backend.update(op.tab, op.key, op.obj);
        else await backend.remove(op.tab, op.key);
        q = readQueue().slice(n); writeQueue(q);
        status.state = q.length ? 'saving' : 'synced'; status.error = null; status.lastSync = new Date();
      } catch (e) {
        status.state = e.auth ? 'auth' : navigator.onLine ? 'error' : 'offline'; status.error = e.message;
        break;
      }
    }
    emit();
  })().finally(() => { flushing = null; });
  return flushing;
}

window.addEventListener('online', () => flush());

export function clearLocal() {
  if (!backend) return;
  localStorage.removeItem(cacheKey()); localStorage.removeItem(queueKey());
  db = Object.fromEntries(Object.keys(TABS).map(t => [t, []]));
}
