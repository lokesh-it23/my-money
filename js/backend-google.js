// Google backend: sign-in (Google Identity Services) + Google Sheets as the database.
import { GOOGLE_CLIENT_ID, SCOPES, SHEET_TITLE, SHEET_TAG } from './config.js';
import { TABS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS, SCHEMA_VERSION } from './schema.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const TOKEN_KEY = 'mm_token';
const SHEET_KEY = 'mm_sheet_id';

let tokenClient = null;
let token = null;            // { access_token, expires_at }
let pending = null;          // promise of an in-flight token request
let sheetId = localStorage.getItem(SHEET_KEY);
let tabIds = {};             // tab title → numeric sheetId (for row deletes)
let headers = {};            // tab title → column names exactly as they are in the sheet
let user = JSON.parse(localStorage.getItem('mm_user') || 'null');

export const name = 'google';
export const isConfigured = () => !!GOOGLE_CLIENT_ID;

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = res; s.onerror = () => rej(new Error('Could not load Google sign-in. Check your connection.'));
    document.head.appendChild(s);
  });
}

function savedToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (t && t.expires_at > Date.now() + 60_000) return t;
  } catch {}
  return null;
}

/** Ask Google for an access token. interactive=true shows the account chooser. */
export async function signIn(interactive = true) {
  await loadGis();
  if (!tokenClient) {
    tokenClient = google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: SCOPES, callback: () => {} });
  }
  if (pending) return pending;
  pending = new Promise((resolve, reject) => {
    tokenClient.callback = (resp) => {
      pending = null;
      if (resp.error) return reject(new Error(resp.error_description || resp.error));
      token = { access_token: resp.access_token, expires_at: Date.now() + resp.expires_in * 1000 };
      sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));
      resolve(token);
    };
    tokenClient.error_callback = (err) => { pending = null; reject(new Error(err.message || err.type || 'Sign-in was cancelled')); };
    tokenClient.requestAccessToken({ prompt: interactive && !user ? 'select_account' : '', login_hint: user?.email });
  });
  await pending;
  if (!user) {
    user = await api('https://www.googleapis.com/oauth2/v3/userinfo');
    localStorage.setItem('mm_user', JSON.stringify({ email: user.email, name: user.name, picture: user.picture }));
  }
  return user;
}

export function currentUser() { return user; }
export function hasValidToken() { token = token || savedToken(); return !!token; }

export function signOut() {
  if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token.access_token, () => {});
  token = null; user = null; sheetId = null;
  sessionStorage.removeItem(TOKEN_KEY);
  ['mm_user', SHEET_KEY].forEach(k => localStorage.removeItem(k));
}

async function api(url, opts = {}, retry = true) {
  token = token || savedToken();
  if (!token) await signIn(false);
  const res = await fetch(url, {
    ...opts,
    headers: { Authorization: `Bearer ${token.access_token}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...opts.headers },
  });
  if (res.status === 401 && retry) { token = null; sessionStorage.removeItem(TOKEN_KEY); await signIn(false); return api(url, opts, false); }
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).error.message; } catch {}
    const e = new Error(`Google API ${res.status}: ${msg}`); e.status = res.status; throw e;
  }
  return res.status === 204 ? null : res.json();
}

// ── Finding / creating the user's sheet ─────────────────────────────
async function findSheet() {
  const q = `appProperties has { key='${SHEET_TAG.key}' and value='${SHEET_TAG.value}' } and trashed=false`;
  const r = await api(`${DRIVE}?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`);
  return r.files?.[0]?.id || null;
}

async function createSheet() {
  const sheets = Object.entries(TABS).map(([title, cols], i) => ({
    properties: { title, index: i, gridProperties: { frozenRowCount: 1, columnCount: Math.max(cols.length, 26) } },
    data: [{ rowData: [{ values: cols.map(c => ({ userEnteredValue: { stringValue: c }, userEnteredFormat: { textFormat: { bold: true } } })) }] }],
  }));
  const ss = await api(SHEETS, { method: 'POST', body: JSON.stringify({ properties: { title: SHEET_TITLE }, sheets }) });
  await api(`${DRIVE}/${ss.spreadsheetId}`, {
    method: 'PATCH',
    body: JSON.stringify({ appProperties: { [SHEET_TAG.key]: SHEET_TAG.value }, description: 'Data for the My Money app. Edit with care: the first row of each tab must stay as it is.' }),
  });
  sheetId = ss.spreadsheetId;
  headers = Object.fromEntries(Object.entries(TABS).map(([t, c]) => [t, [...c]]));
  // Seed categories and settings
  await appendRows('Categories', DEFAULT_CATEGORIES.map(c => toRow('Categories', c)));
  await appendRows('Settings', Object.entries({ ...DEFAULT_SETTINGS, schema_version: String(SCHEMA_VERSION) })
    .map(([key, value]) => [key, value, '']));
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
    if (e.status === 404 || e.status === 403) {  // sheet deleted or not accessible → start fresh
      sheetId = await createSheet(); localStorage.setItem(SHEET_KEY, sheetId); await ensureSchema();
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
  token = token || savedToken();
  if (!token) await signIn(false);
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const res = await fetch(`${DRIVE}/${sheetId}/export?mimeType=${encodeURIComponent(mime)}`, { headers: { Authorization: `Bearer ${token.access_token}` } });
  if (!res.ok) throw new Error('Export failed: ' + res.status);
  return res.blob();
}
