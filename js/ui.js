// Small UI helpers: formatting, escaping, bottom sheets, toasts.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** ₹ in Indian short form: ₹65.62L, ₹1.05 Cr, ₹4.3K */
export const privacy = { hidden: (() => { try { return localStorage.getItem('mm_hide') === '1'; } catch { return false; } })() };
export function togglePrivacy() { privacy.hidden = !privacy.hidden; try { localStorage.setItem('mm_hide', privacy.hidden ? '1' : '0'); } catch {} }
const trim = x => x.includes('.') ? x.replace(/\.?0+$/, '') : x;
export function inr(n, { sign = false, full = false } = {}) {
  if (privacy.hidden) return '₹ ••••';
  n = Number(n) || 0;
  const neg = n < 0, a = Math.abs(n);
  let s;
  if (full) s = a.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  else if (a >= 1e7) s = trim((a / 1e7).toFixed(2)) + ' Cr';
  else if (a >= 1e5) s = trim((a / 1e5).toFixed(2)) + 'L';
  else if (a >= 1e3) s = trim((a / 1e3).toFixed(1)) + 'K';
  else s = a.toFixed(0);
  return (neg ? '−' : sign ? '+' : '') + '₹' + s;
}
export const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
export function niceDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t - d) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() === t.getFullYear() ? undefined : '2-digit' });
}
export const monthLabel = ymStr => new Date(ymStr + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2600);
}

/** Bottom sheet (mobile-style modal). Returns { el, close }. */
export function sheet(title, bodyHtml, { onMount } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close"><svg class="icon-svg" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div>
    <div class="sheet-body">${bodyHtml}</div></div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const close = () => { wrap.classList.remove('open'); document.body.classList.remove('no-scroll'); setTimeout(() => { wrap.remove(); window.dispatchEvent(new Event('mm:sheetclosed')); }, 250); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  const onKey = e => { if (e.key === 'Escape' && document.body.contains(wrap)) { close(); document.removeEventListener('keydown', onKey); } };
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => wrap.classList.add('open'));
  onMount?.(wrap, close);
  return { el: wrap, close };
}

export function confirmBox(message, okLabel = 'Delete') {
  return new Promise(resolve => {
    const { el, close } = sheet('Are you sure?', `<p class="muted">${esc(message)}</p>
      <div class="row gap"><button class="btn ghost grow" data-close>Cancel</button><button class="btn danger grow" id="cf-ok">${esc(okLabel)}</button></div>`);
    el.querySelector('#cf-ok').onclick = () => { resolve(true); close(); };
    el.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === el) resolve(false); });
  });
}

export function sparkline(values, w = 300, h = 60, color = 'var(--brand)') {
  if (values.length < 2) return `<svg viewBox="0 0 ${w} ${h}" class="spark"></svg>`;
  const min = Math.min(...values), max = Math.max(...values), r = max - min || 1;
  const pts = values.map((v, i) => [i / (values.length - 1) * w, h - 4 - (v - min) / r * (h - 8)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="spark" aria-hidden="true">
    <path d="${d}L${w},${h}L0,${h}Z" fill="${color}" opacity=".08"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>
    <circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3" fill="${color}"/></svg>`;
}

export const bar = (frac, color = 'var(--brand)') =>
  `<div class="bar"><span style="width:${Math.max(0, Math.min(1, frac)) * 100}%;background:${color}"></span></div>`;

export function options(list, selected, { blank } = {}) {
  return (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') +
    list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(selected) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
}

export function formData(form) {
  const d = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') d[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; }
    else d[el.name] = el.value.trim();
  }
  return d;
}

/** Line chart with y labels. points: [{label, value}] */
export function lineChart(points, { h = 170, color = 'var(--brand)', fmt = v => inr(v) } = {}) {
  if (points.length < 2) return '<p class="muted small">Not enough data yet.</p>';
  const w = 360, pad = { l: 50, r: 8, t: 8, b: 20 };
  const vals = points.map(p => p.value), min = Math.min(...vals), max = Math.max(...vals), rng = max - min || Math.abs(max) || 1;
  const x = i => pad.l + i / (points.length - 1) * (w - pad.l - pad.r);
  const y = v => pad.t + (1 - (v - min) / rng) * (h - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const ticks = [0, 0.5, 1].map(f => min + f * rng);
  const step = Math.ceil(points.length / 6);
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Line chart">
    ${ticks.map(t => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end" class="axis">${esc(fmt(t))}</text>`).join('')}
    <path d="${d}L${x(points.length - 1)},${h - pad.b}L${x(0)},${h - pad.b}Z" fill="${color}" opacity=".08"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2"/>
    ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="2.5" fill="${color}"><title>${esc(p.label)}: ${esc(fmt(p.value))}</title></circle>`).join('')}
    ${points.map((p, i) => i % step === 0 || i === points.length - 1 ? `<text x="${x(i)}" y="${h - 6}" text-anchor="middle" class="axis">${esc(p.label)}</text>` : '').join('')}
  </svg>`;
}

/** Column chart. bars: [{label, value}] */
export function barChart(bars, { h = 160, color = 'var(--brand)', fmt = v => inr(v) } = {}) {
  const w = 360, pad = { l: 44, r: 4, t: 8, b: 20 };
  const max = Math.max(1, ...bars.map(b => b.value));
  const bw = (w - pad.l - pad.r) / bars.length;
  const y = v => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Bar chart">
    ${[0, 0.5, 1].map(f => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}" class="grid"/><text x="${pad.l - 6}" y="${y(max * f) + 4}" text-anchor="end" class="axis">${esc(fmt(max * f))}</text>`).join('')}
    ${bars.map((b, i) => `<rect x="${pad.l + i * bw + bw * 0.18}" y="${y(b.value)}" width="${bw * 0.64}" height="${Math.max(0, h - pad.b - y(b.value))}" rx="3" fill="${b.color || color}"><title>${esc(b.label)}: ${esc(fmt(b.value))}</title></rect>
      <text x="${pad.l + i * bw + bw / 2}" y="${h - 6}" text-anchor="middle" class="axis">${esc(b.label)}</text>`).join('')}
  </svg>`;
}

/** Donut. parts: [{label, value, color}] */
export function donut(parts, centerTop = '', centerBottom = '') {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  let a = -Math.PI / 2; const R = 72, r = 54, cx = 80, cy = 80;
  const arcs = parts.filter(p => p.value > 0).map(p => {
    const a2 = a + p.value / total * Math.PI * 2 - 0.0001;
    const large = a2 - a > Math.PI ? 1 : 0;
    const P = (rad, ang) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
    const d = `M${P(R, a)}A${R},${R} 0 ${large} 1 ${P(R, a2)}L${P(r, a2)}A${r},${r} 0 ${large} 0 ${P(r, a)}Z`;
    a = a2 + 0.0001; return `<path d="${d}" fill="${p.color}"><title>${esc(p.label)}</title></path>`;
  }).join('');
  return `<svg viewBox="0 0 160 160" class="donut" role="img" aria-label="Donut chart">${arcs}
    <text x="80" y="78" text-anchor="middle" class="donut-t">${esc(centerTop)}</text><text x="80" y="96" text-anchor="middle" class="axis">${esc(centerBottom)}</text></svg>`;
}

export const CLASS_COLORS = { 'Equity': '#3b6fe0', 'Debt': '#0f9d8a', 'Real Estate': '#e2672a', 'Commodities': '#d4a20b', 'Cash & Savings': '#57606a',
  'Crypto': '#8e44ad', 'Alternatives': '#c2185b', 'Other': '#95a5a6' };
export const PALETTE = ['#0f766e', '#3b6fe0', '#e2672a', '#d4a20b', '#8e44ad', '#c2185b', '#0f9d8a', '#57606a', '#95a5a6', '#a16207'];
export const tabs = (list, active, base) => `<nav class="subnav">${list.map(([k, l]) => `<a href="${base}${k ? (base.includes('?') ? '&' : '?') + k : ''}" class="${k === active ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
