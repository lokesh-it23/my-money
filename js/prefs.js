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

// In-app reminder switches
export const reminder = k => get('mm_rem_' + k, '1') === '1';
export const setReminder = (k, on) => set('mm_rem_' + k, on ? '1' : '0');

// Install prompt (Android/desktop Chrome)
export let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
export async function installApp() {
  if (installEvent) { installEvent.prompt(); await installEvent.userChoice; installEvent = null; return true; }
  return false;
}
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
