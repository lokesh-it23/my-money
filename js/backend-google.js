// Google backend: sign-in (Google Identity Services) + Google Sheets as the database.
import { GOOGLE_CLIENT_ID, SCOPES, SHEET_TITLE, SHEET_TAG } from './config.js';
import { TABS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS, SCHEMA_VERSION } from './schema.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const TOKEN_KEY = 'mm_token';
const SHEET_KEY = 'mm_sheet_id';

let token = null;            // { access_token, expires_at }
let sheetId = localStorage.getItem(SHEET_KEY);
let tabIds = {};             // tab title → numeric sheetId (for row deletes)
let headers = {};            // tab title → column names exactly as they are in the sheet
let user = JSON.parse(localStorage.getItem('mm_user') || 'null');

export const name = 'google';
export const isConfigured = () => !!GOOGLE_CLIENT_ID;

// Sign-in uses Google's redirect flow: the app page itself goes to Google and comes straight back,
// so an installed app never opens a separate Chrome window. Tokens last about an hour and are kept on this device.
// Always come back to the app's home address (Google only accepts the exact address registered for the app).
const redirectUri = () => location.origin + (window.__BASE || location.pathname);
function savedToken() {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
    if (t && t.expires_at > Date.now() + 60_000) return t;
  } catch {}
  return null;
}

/** Go to Google to get a token. silent=true skips the account chooser and comes back at once if allowed. */
export function signIn(interactive = true, { silent = false } = {}) {
  const state = Math.random().toString(36).slice(2);
  sessionStorage.setItem('mm_oauth_state', state);
  sessionStorage.setItem('mm_oauth_return', '#/' + location.pathname.slice((window.__BASE || '/').length) + location.search);
  const p = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPES,
    include_granted_scopes: 'true', state });
  if (user?.email) p.set('login_hint', user.email);
  if (silent) p.set('prompt', 'none'); else if (interactive && !user) p.set('prompt', 'select_account');
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p);
  return new Promise(() => {});      // the page navigates away
}

/** Call once at start-up: picks up the token when Google sends the user back. */
export function handleRedirect() {
  const h = location.hash;
  if (!/(^|[#&])(access_token|error)=/.test(h)) return null;
  const p = new URLSearchParams(h.slice(1));
  const expected = sessionStorage.getItem('mm_oauth_state');
  const back = sessionStorage.getItem('mm_oauth_return') || '#/';
  sessionStorage.removeItem('mm_oauth_state');
  history.replaceState(null, '', (window.__BASE || location.pathname) + String(back).replace(/^#?\/?/, ''));
  if (!expected || p.get('state') !== expected) return { error: 'Sign-in could not be verified. Please try again.' };
  if (p.get('error')) return { error: p.get('error'), needsPrompt: ['interaction_required', 'login_required', 'consent_required', 'account_selection_required'].includes(p.get('error')) };
  token = { access_token: p.get('access_token'), expires_at: Date.now() + Number(p.get('expires_in') || 3600) * 1000 };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
  return { ok: true };
}

/** After a fresh token: make sure we know who is signed in. */
export async function loadUser() {
  if (user) return user;
  const u = await api('https://www.googleapis.com/oauth2/v3/userinfo');
  user = { email: u.email, name: u.name, picture: u.picture };
  localStorage.setItem('mm_user', JSON.stringify(user));
  return user;
}

export function currentUser() { return user; }
export function hasValidToken() { token = savedToken(); return !!token; }

export function signOut() {
  if (token) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(token.access_token), { method: 'POST' }).catch(() => {});
  token = null; user = null; sheetId = null;
  [TOKEN_KEY, 'mm_user', SHEET_KEY, PROF_KEY].forEach(k => localStorage.removeItem(k));
}

class AuthError extends Error { constructor() { super('Tap Sync to reconnect to Google'); this.auth = true; } }

async function api(url, opts = {}, attempt = 0) {
  token = savedToken();
  if (!token) throw new AuthError();
  const res = await fetch(url, {
    ...opts,
    headers: { Authorization: `Bearer ${token.access_token}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...opts.headers },
  });
  if (res.status === 401) { token = null; localStorage.removeItem(TOKEN_KEY); throw new AuthError(); }
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {   // Google's per-minute limit or a hiccup: wait and retry
    await new Promise(r => setTimeout(r, 1500 * 2 ** attempt + Math.random() * 500)); return api(url, opts, attempt + 1);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).error.message; } catch {}
    const e = new Error(`Google API ${res.status}: ${msg}`); e.status = res.status; throw e;
  }
  return res.status === 204 ? null : res.json();
}

// ── Finding / creating the user's sheet ─────────────────────────────
async function findSheet() {
  const files = await listFiles();
  // Your main sheet is the one that isn't an extra profile (extra profiles carry profile_role=extra).
  return (files.find(f => f.appProperties?.profile_role !== 'extra' && f.ownedByMe !== false) || files.find(f => f.appProperties?.profile_role !== 'extra') || files[0])?.id || null;
}
async function listFiles() {
  const q = `appProperties has { key='${SHEET_TAG.key}' and value='${SHEET_TAG.value}' } and trashed=false`;
  const r = await api(`${DRIVE}?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime,createdTime,appProperties,ownedByMe,owners(displayName,emailAddress))&orderBy=modifiedTime desc&pageSize=50`);
  return r.files || [];
}

// ── Profiles: one Google Sheet each (Me, Family, Parents…). All live in your Drive; switching just opens another sheet. ──
const PROF_KEY = 'mm_profiles';
export const cacheId = () => `google_${sheetId || 'none'}`;
export const activeProfile = () => sheetId;
const toProfile = f => { const a = f.appProperties || {}, extra = a.profile_role === 'extra';
  return { id: f.id, name: a.profile_name || (extra ? f.name.replace(/^Finora\s*[–-]\s*/, '') : 'Me'), emoji: a.profile_emoji || (extra ? '👥' : '🙂'), color: a.profile_color || '#2563eb',
    primary: !extra && f.ownedByMe !== false, shared: f.ownedByMe === false, owner: f.owners?.[0]?.displayName || f.owners?.[0]?.emailAddress || '' }; };
export function cachedProfiles() { try { return JSON.parse(localStorage.getItem(PROF_KEY) || '[]'); } catch { return []; } }
export async function listProfiles() {
  try { const list = (await listFiles()).map(toProfile);
    list.sort((x, y) => (y.primary - x.primary) || x.name.localeCompare(y.name));
    if (sheetId && !list.some(p => p.id === sheetId)) list.push({ id: sheetId, name: 'Me', emoji: '🙂', color: '#2563eb', primary: true });
    localStorage.setItem(PROF_KEY, JSON.stringify(list)); return list;
  } catch (e) { const c = cachedProfiles(); if (c.length) return c; throw e; }
}
export async function switchProfile(id) { sheetId = id; localStorage.setItem(SHEET_KEY, id); tabIds = {}; headers = {}; try { await ensureSchema(); } catch (e) { if (!e.auth) throw e; } }
export async function createProfile(meta, { copyFrom } = {}) {
  const prev = sheetId;
  const id = await createSheet(`Finora – ${meta.name}`, { profile_role: 'extra', profile_name: meta.name, profile_emoji: meta.emoji || '👥', profile_color: meta.color || '#2563eb' }, copyFrom);
  sheetId = prev; headers = {}; tabIds = {}; if (prev) await ensureSchema().catch(() => {});
  await listProfiles().catch(() => {});
  return id;
}
export async function updateProfile(id, meta) {
  const props = { profile_name: meta.name, profile_emoji: meta.emoji, profile_color: meta.color };
  const p = cachedProfiles().find(x => x.id === id);
  await api(`${DRIVE}/${id}`, { method: 'PATCH', body: JSON.stringify({ name: p?.primary ? SHEET_TITLE : `Finora – ${meta.name}`, appProperties: props }) });
  await listProfiles().catch(() => {});
}
export async function deleteProfile(id) { await api(`${DRIVE}/${id}`, { method: 'PATCH', body: JSON.stringify({ trashed: true }) }); localStorage.removeItem(`mm_cache_google_${id}`); localStorage.removeItem(`mm_queue_google_${id}`); await listProfiles().catch(() => {}); }
// Sharing a profile = sharing its Google Sheet. They get an email from Google; edits from either side sync.
export async function shareProfile(id, email, role = 'writer') { return api(`${DRIVE}/${id}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent('I shared a Finora profile with you. Open Finora and sign in with this Google account to see it.')}`, { method: 'POST', body: JSON.stringify({ type: 'user', role, emailAddress: email }) }); }
export async function listShares(id) { return (await api(`${DRIVE}/${id}/permissions?fields=permissions(id,emailAddress,role,displayName,type)`)).permissions || []; }
export async function removeShare(id, permId) { return api(`${DRIVE}/${id}/permissions/${permId}`, { method: 'DELETE' }); }
/** Open a profile someone shared with you, from its link. */
export async function addSharedProfile(linkOrId) {
  const id = (String(linkOrId).match(/[-\w]{25,}/) || [])[0]; if (!id) throw new Error('That doesn\'t look like a Google Sheets link.');
  const f = await api(`${DRIVE}/${id}?fields=id,name,appProperties,ownedByMe,owners(displayName,emailAddress)`).catch(e => { throw new Error(e.status === 404 ? 'Can\'t open that sheet. Ask the owner to share it with this Google account, then try again.' : e.message); });
  if (f.appProperties?.[SHEET_TAG.key] !== SHEET_TAG.value) throw new Error('That sheet isn\'t a Finora profile.');
  await listProfiles().catch(() => {}); return f.id;
}

async function createSheet(title = SHEET_TITLE, extraProps = {}, copyFrom = null) {
  const sheets = Object.entries(TABS).map(([title, cols], i) => ({
    properties: { title, index: i, gridProperties: { frozenRowCount: 1, columnCount: Math.max(cols.length, 26) } },
    data: [{ rowData: [{ values: cols.map(c => ({ userEnteredValue: { stringValue: c }, userEnteredFormat: { textFormat: { bold: true } } })) }] }],
  }));
  const ss = await api(SHEETS, { method: 'POST', body: JSON.stringify({ properties: { title }, sheets }) });
  await api(`${DRIVE}/${ss.spreadsheetId}`, {
    method: 'PATCH',
    body: JSON.stringify({ appProperties: { [SHEET_TAG.key]: SHEET_TAG.value, ...extraProps }, description: 'Data for the Finora app. Edit with care: the first row of each tab must stay as it is.' }),
  });
  sheetId = ss.spreadsheetId;
  headers = Object.fromEntries(Object.entries(TABS).map(([t, c]) => [t, [...c]]));
  // Seed categories and settings
  const cats = copyFrom?.Categories?.length ? copyFrom.Categories : DEFAULT_CATEGORIES;
  await appendRows('Categories', cats.map(c => toRow('Categories', c)));
  const sets = copyFrom?.Settings?.length ? copyFrom.Settings.filter(x => !/^(import_log|dismissed|fx_|profile_)/.test(x.key)).map(x => [x.key, x.value, x.description || ''])
    : Object.entries({ ...DEFAULT_SETTINGS, schema_version: String(SCHEMA_VERSION) }).map(([key, value]) => [key, value, '']);
  await appendRows('Settings', sets);
  if (copyFrom?.Rules?.length) await appendRows('Rules', copyFrom.Rules.map(r => toRow('Rules', r)));
  return sheetId;
}

/** Make sure every tab and column the app needs exists (lets old sheets upgrade to new app versions). */
async function ensureSchema() {
  const meta = await api(`${SHEETS}/${sheetId}?fields=sheets.properties(sheetId,title)`);
  tabIds = Object.fromEntries(meta.sheets.map(s => [s.properties.title, s.properties.sheetId]));
  const missing = Object.keys(TABS).filter(t => !(t in tabIds));
  if (missing.length) {
    const r = await api(`${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({
      requests: missing.map(title => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1, columnCount: Math.max(26, TABS[title].length) } } } })) }) });
    r.replies.forEach((rep, i) => { tabIds[missing[i]] = rep.addSheet.properties.sheetId; });
  }
  const tabs = Object.keys(TABS);
  const qs = tabs.map(t => `ranges=${encodeURIComponent(t + '!1:1')}`).join('&');
  const hr = await api(`${SHEETS}/${sheetId}/values:batchGet?${qs}`);
  for (const [i, vr] of hr.valueRanges.entries()) {
    const t = tabs[i];
    const have = (vr.values?.[0] || []).map(String);
    const add = TABS[t].filter(c => !have.includes(c));          // new columns go at the end, so old data never moves
    if (add.length) {
      const full = [...have, ...add];
      const width = full.length;
      if (width > 26) await api(`${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [{
        updateSheetProperties: { properties: { sheetId: tabIds[t], gridProperties: { columnCount: width } }, fields: 'gridProperties.columnCount' } }] }) });
      await writeRange(`${t}!A1:${colLetter(width)}1`, [full]);
      headers[t] = full;
    } else headers[t] = have;
  }
}

export async function connect() {
  if (!sheetId) sheetId = await findSheet();
  if (!sheetId) sheetId = await createSheet();
  localStorage.setItem(SHEET_KEY, sheetId);
  try { await ensureSchema(); }
  catch (e) {
    if (e.status === 404 || e.status === 403) {  // that profile's sheet was deleted or unshared → go back to your main sheet (or start fresh)
      sheetId = (await findSheet().catch(() => null)) || await createSheet(); localStorage.setItem(SHEET_KEY, sheetId); await ensureSchema();
    } else throw e;
  }
  return sheetId;
}

export const sheetUrl = () => sheetId ? `https://docs.google.com/spreadsheets/d/${sheetId}/edit` : null;

// ── Reading ─────────────────────────────────────────────────────────
export async function loadAll() {
  const tabs = Object.keys(TABS);
  const qs = tabs.map(t => `ranges=${encodeURIComponent(t)}`).join('&');
  const r = await api(`${SHEETS}/${sheetId}/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS`);
  const out = {};
  r.valueRanges.forEach((vr, i) => {
    const t = tabs[i];
    const [header = [], ...rows] = vr.values || [];
    out[t] = rows.filter(row => row.some(v => v !== '' && v != null))
      .map(row => Object.fromEntries(header.map((h, j) => [h, row[j] ?? ''])));
  });
  return out;
}

// ── Writing ─────────────────────────────────────────────────────────
const colLetter = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const toRow = (tab, obj) => (headers[tab]?.length ? headers[tab] : TABS[tab]).map(c => {
  const v = obj[c];
  if (v === undefined || v === null) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return v;
});

async function writeRange(range, values) {
  return api(`${SHEETS}/${sheetId}/values/${encodeURIComponent(range)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values }) });
}
async function appendRows(tab, rows) {
  return api(`${SHEETS}/${sheetId}/values/${encodeURIComponent(tab + '!A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: 'POST', body: JSON.stringify({ values: rows }) });
}
/** Row number (1-based, incl. header) of the row whose first column = key. Read fresh so manual edits to the sheet can't misplace a write. */
async function findRow(tab, key) {
  const r = await api(`${SHEETS}/${sheetId}/values/${encodeURIComponent(tab + '!A:A')}?valueRenderOption=UNFORMATTED_VALUE`);
  const idx = (r.values || []).findIndex(v => String(v[0]) === String(key));
  return idx < 1 ? -1 : idx + 1;
}

export async function insert(tab, obj) { await appendRows(tab, [toRow(tab, obj)]); }
export async function insertMany(tab, objs) { await appendRows(tab, objs.map(o => toRow(tab, o))); }

export async function update(tab, key, obj) {
  const row = await findRow(tab, key);
  if (row < 0) return insert(tab, obj);
  await writeRange(`${tab}!A${row}:${colLetter(toRow(tab, obj).length)}${row}`, [toRow(tab, obj)]);
}

export async function remove(tab, key) {
  const row = await findRow(tab, key);
  if (row < 0) return;
  if (!(tab in tabIds)) await ensureSchema();
  await api(`${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({
    requests: [{ deleteDimension: { range: { sheetId: tabIds[tab], dimension: 'ROWS', startIndex: row - 1, endIndex: row } } }] }) });
}

/** Download the whole sheet as an Excel file (every tab), for the analysis website. */
export async function exportXlsx() {
  token = savedToken();
  if (!token) throw new AuthError();
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const res = await fetch(`${DRIVE}/${sheetId}/export?mimeType=${encodeURIComponent(mime)}`, { headers: { Authorization: `Bearer ${token.access_token}` } });
  if (!res.ok) throw new Error('Export failed: ' + res.status);
  return res.blob();
}

// ── Live stock prices through Google Finance in a "Prices" tab of the user's sheet ──
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function ensurePricesTab() {
  if (!('Prices' in tabIds)) await ensureSchema().catch(() => {});
  if ('Prices' in tabIds) return;
  const r = await api(`${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: 'Prices', gridProperties: { frozenRowCount: 1, columnCount: 5 } } } }] }) });
  tabIds.Prices = r.replies[0].addSheet.properties.sheetId;
}
/** codes like "NSE:RELIANCE", "NASDAQ:AAPL" → { code: { price, currency, name } } */
let quoteQueue = Promise.resolve();
export function quotes(codes) {   // one at a time: every call rewrites the same Prices tab
  const run = quoteQueue.then(() => quotesNow(codes)); quoteQueue = run.catch(() => {}); return run;
}
async function quotesNow(codes) {
  codes = [...new Set(codes)].filter(c => /^[A-Z.]+:[^"\\]+$/i.test(c)).slice(0, 300);
  if (!codes.length) return {};
  await ensurePricesTab();
  const n = codes.length + 1;
  await api(`${SHEETS}/${sheetId}/values/${encodeURIComponent('Prices!A2:D1000')}:clear`, { method: 'POST', body: '{}' });
  const f = (c, attr) => `=IFERROR(GOOGLEFINANCE("${c}","${attr}"),"")`;
  await api(`${SHEETS}/${sheetId}/values/${encodeURIComponent(`Prices!A1:D${n}`)}?valueInputOption=USER_ENTERED`, { method: 'PUT',
    body: JSON.stringify({ values: [['code', 'price', 'currency', 'name'], ...codes.map(c => [c, f(c, 'price'), f(c, 'currency'), f(c, 'name')])] }) });
  for (let i = 0; i < 6; i++) {
    await sleep(i ? 1500 : 700);
    const r = await api(`${SHEETS}/${sheetId}/values/${encodeURIComponent(`Prices!A2:D${n}`)}?valueRenderOption=UNFORMATTED_VALUE`);
    const rows = r.values || [];
    if (rows.length >= codes.length && rows.every(v => !/loading/i.test(String(v[1] ?? '')))) {
      return Object.fromEntries(rows.map(v => [v[0], { price: Number(v[1]) || 0, currency: String(v[2] || ''), name: String(v[3] || '') }]));
    }
  }
  return {};
}
