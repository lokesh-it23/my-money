// Device preferences (saved in this browser only): theme and text size.
const get = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

export const theme = () => get('mm_theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
export function applyTheme(t = theme()) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#111110' : '#f7f6f3');
}
export function setTheme(t) { set('mm_theme', t); applyTheme(t); }
export const toggleTheme = () => setTheme(theme() === 'dark' ? 'light' : 'dark');

export const SIZES = [['0.9', 'Small'], ['1', 'Default'], ['1.1', 'Large'], ['1.2', 'Larger']];
export const textSize = () => get('mm_text', '1');
export function applyTextSize(z = textSize()) { document.documentElement.style.fontSize = (16 * Number(z || 1)) + 'px'; }
export function setTextSize(z) { set('mm_text', z); applyTextSize(z); }

// Reminder switches and dismissed notifications are kept in your sheet (Settings), so the installed app,
// the browser and your other devices all show the same notifications.
import * as S from './store.js';
export const reminder = k => { const r = S.settingJSON('reminders', null); return r && k in r ? !!r[k] : get('mm_rem_' + k, '1') === '1'; };
export const setReminder = (k, on) => { set('mm_rem_' + k, on ? '1' : '0'); S.setSetting('reminders', JSON.stringify({ ...S.settingJSON('reminders', {}), [k]: !!on })); };
export function dismissedSet() { let local = []; try { local = JSON.parse(get('mm_dismiss', '[]')); } catch {} return new Set([...S.settingJSON('dismissed', []), ...local]); }
export function dismiss(k) { const d = [...dismissedSet(), k].slice(-300); set('mm_dismiss', JSON.stringify(d)); S.setSetting('dismissed', JSON.stringify(d)); }

// Install prompt (Android/desktop Chrome)
export let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
export async function installApp() {
  if (installEvent) { installEvent.prompt(); await installEvent.userChoice; installEvent = null; return true; }
  return false;
}
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
