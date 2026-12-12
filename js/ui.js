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
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = `toast ${kind}`; el.setAttribute('role', 'status');
  el.innerHTML = `<svg class="icon-svg" viewBox="0 0 24 24">${kind === 'err' ? '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>' : '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>'}</svg><span>${esc(msg)}</span>`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  const hide = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); };
  el.onclick = hide;
  setTimeout(hide, 2800);
}

/** Bottom sheet (mobile-style modal). Returns { el, close }. */
export function sheet(title, bodyHtml, { onMount, center = false, sub = '', wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap' + (center ? ' center' : '') + (wide ? ' wide' : '');
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-head"><h2>${esc(title)}</h2>${sub ? `<p class="sheet-sub">${esc(sub)}</p>` : ''}<button class="icon-btn" data-close aria-label="Close"><svg class="icon-svg" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div>
    <div class="sheet-body">${bodyHtml}</div></div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const close = () => { wrap.classList.remove('open'); document.body.classList.remove('no-scroll'); setTimeout(() => { wrap.remove(); window.dispatchEvent(new Event('mm:sheetclosed')); }, 250); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]') || e.target.closest('a[href^="#"]')) close(); });
  const onKey = e => { if (e.key === 'Escape' && document.body.contains(wrap)) { close(); document.removeEventListener('keydown', onKey); } };
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => wrap.classList.add('open'));
  onMount?.(wrap, close);
  return { el: wrap, close };
}

export function confirmBox(message, okLabel = 'Delete') {
  return new Promise(resolve => {
    // "Delete HDFC Savings? 21 entries use it…" → title "Delete HDFC Savings?" + the rest as the explanation.
    const m = String(message).match(/^(.{0,90}?\?)\s*(.*)$/s), title = m ? m[1] : 'Are you sure?', body = m ? m[2] : message;
    const danger = /delete|remove|stop|discard|clear|reset/i.test(okLabel + ' ' + title);
    const ic = danger ? '<svg class="icon-svg" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>' : '<svg class="icon-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>';
    const { el, close } = sheet(title, `<div class="cf-ic ${danger ? '' : 'ok'}">${ic}</div><p class="cf-t">${esc(title)}</p>${body ? `<p class="cf-m">${esc(body)}</p>` : ''}
      <div class="cf-acts"><button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : ''}" id="cf-ok">${esc(okLabel)}</button></div>`, { center: true });
    el.querySelector('#cf-ok').onclick = () => { resolve(true); close(); };
    el.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === el) resolve(false); });
  });
}

export function sparkline(values, w = 300, h = 60, color = 'var(--brand)', labels = null) {
  if (values.length < 2) return `<svg viewBox="0 0 ${w} ${h}" class="spark"></svg>`;
  const min = Math.min(...values), max = Math.max(...values), r = max - min || 1;
  const pts = values.map((v, i) => [i / (values.length - 1) * w, h - 4 - (v - min) / r * (h - 8)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="spark" aria-hidden="true">
    <defs><linearGradient id="sg${sparkline.n = (sparkline.n || 0) + 1}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d}L${w},${h}L0,${h}Z" fill="url(#sg${sparkline.n})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>
    <circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3" fill="${color}"/>
    ${labels ? hits(pts, w, h, i => `${labels[i]}: ${inr(values[i])}`) : ''}</svg>`;
}

export const bar = (frac, color = 'var(--brand)', tip = '') =>
  `<div class="bar"><span style="width:${Math.max(0, Math.min(1, frac)) * 100}%;background:${color}" ${tip ? `data-tip="${esc(tip)}"` : ''}></span></div>`;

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
export function lineChart(points, { h = 170, color = 'var(--brand)', fmt = v => inr(v), dots = true, marker = -1, zero = false } = {}) {
  if (points.length < 2) return '<p class="muted small">Not enough data yet.</p>';
  const w = 360, pad = { l: 50, r: 8, t: 8, b: 20 };
  const vals = points.map(p => p.value), min = zero ? Math.min(0, ...vals) : Math.min(...vals), max = Math.max(...vals), rng = max - min || Math.abs(max) || 1;
  const x = i => pad.l + i / (points.length - 1) * (w - pad.l - pad.r);
  const y = v => pad.t + (1 - (v - min) / rng) * (h - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const ticks = [0, 0.5, 1].map(f => min + f * rng);
  const step = Math.ceil(points.length / 6);
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Line chart">
    ${ticks.map(t => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end" class="axis">${esc(fmt(t))}</text>`).join('')}
    <path d="${d}L${x(points.length - 1)},${h - pad.b}L${x(0)},${h - pad.b}Z" fill="${color}" opacity=".08"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2"/>
    ${dots ? points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="2.5" fill="${color}"/>`).join('') : ''}
    ${marker >= 0 ? `<line x1="${x(marker)}" x2="${x(marker)}" y1="${pad.t}" y2="${h - pad.b}" stroke="var(--muted)" stroke-dasharray="3 3" opacity=".7"/>` : ''}
    ${hits(points.map((p, i) => [x(i), y(p.value)]), w, h, i => `${points[i].label}: ${fmt(points[i].value)}`, pad)}
    ${points.map((p, i) => (i % step === 0 && points.length - 1 - i >= step / 2) || i === points.length - 1 ? `<text x="${x(i)}" y="${h - 6}" text-anchor="${i === points.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}" class="axis">${esc(p.label)}</text>` : '').join('')}
  </svg>`;
}

/** Stacked column chart. bars: [{label, parts: [{name, value, color}]}] */
export function stackChart(bars, { h = 170, fmt = v => inr(v), every = 1 } = {}) {
  const w = 360, pad = { l: 44, r: 4, t: 8, b: 20 };
  const tot = b => b.parts.reduce((s, p) => s + p.value, 0), max = Math.max(1, ...bars.map(tot));
  const bw = (w - pad.l - pad.r) / bars.length, y = v => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Stacked bar chart">
    ${[0, 0.5, 1].map(f => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}" class="grid"/><text x="${pad.l - 6}" y="${y(max * f) + 4}" text-anchor="end" class="axis">${esc(fmt(max * f))}</text>`).join('')}
    ${bars.map((b, i) => { let acc = 0; return `<rect class="hit-bar" x="${pad.l + i * bw}" y="${pad.t}" width="${bw}" height="${h - pad.t - pad.b}" fill="transparent" data-tip="${esc(b.label)}: ${esc(b.parts.map(p => `${p.name} ${fmt(p.value)}`).join(' · '))}" data-dot="${pad.l + i * bw + bw / 2},${y(tot(b))}"/>
      ${b.parts.map(p => { const y0 = y(acc), y1 = y(acc += p.value); return `<rect x="${pad.l + i * bw + bw * 0.12}" y="${y1}" width="${bw * 0.76}" height="${Math.max(0, y0 - y1)}" fill="${p.color}" pointer-events="none"/>`; }).join('')}
      ${(bars.length - 1 - i) % every === 0 ? `<text x="${pad.l + i * bw + bw / 2}" y="${h - 6}" text-anchor="middle" class="axis">${esc(b.label)}</text>` : ''}`; }).join('')}
  </svg>`;
}

/** Column chart. bars: [{label, value}] */
/** Wider drawing on big screens, so labels stay normal size instead of being blown up with the card. */
const chartW = () => (typeof innerWidth === 'number' && innerWidth >= 900 ? 640 : 360);
export function barChart(bars, { h = 160, color = 'var(--brand)', fmt = v => inr(v), every = 1, thin = .64, w = chartW() } = {}) {
  const pad = { l: 44, r: 4, t: 8, b: 20 };
  const max = Math.max(1, ...bars.map(b => b.value));
  const bw = (w - pad.l - pad.r) / bars.length;
  const y = v => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Bar chart">
    ${[0, 0.5, 1].map(f => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(max * f)}" y2="${y(max * f)}" class="grid"/><text x="${pad.l - 6}" y="${y(max * f) + 4}" text-anchor="end" class="axis">${esc(fmt(max * f))}</text>`).join('')}
    ${bars.map((b, i) => `<rect class="hit-bar" x="${pad.l + i * bw}" y="${pad.t}" width="${bw}" height="${h - pad.t - pad.b}" fill="transparent" data-tip="${esc(b.label)}: ${esc(fmt(b.value))}" data-dot="${pad.l + i * bw + bw / 2},${y(b.value)}"/>
      <rect class="bar-rect" x="${pad.l + i * bw + bw * (1 - thin) / 2}" y="${y(b.value)}" width="${bw * thin}" height="${Math.max(0, h - pad.b - y(b.value))}" rx="2" fill="${b.color || color}" pointer-events="none"/>
      ${(bars.length - 1 - i) % every === 0 ? `<text x="${pad.l + i * bw + bw / 2}" y="${h - 6}" text-anchor="middle" class="axis">${esc(b.label)}</text>` : ''}`).join('')}
  </svg>`;
}

/** Donut. parts: [{label, value, color}] */
/** A full pie with the % written on each slice, like a Google Sheets pie chart. parts: [{label, value, color, key?}] */
export function pie(parts, title = '') {
  const list = parts.filter(p => p.value > 0), total = list.reduce((s, p) => s + p.value, 0);
  if (!total) return '';
  const R = 76, cx = 80, cy = 80; let a = -Math.PI / 2;
  const P = (rad, ang) => `${(cx + rad * Math.cos(ang)).toFixed(2)},${(cy + rad * Math.sin(ang)).toFixed(2)}`;
  const body = list.length === 1
    ? `<circle class="arc" cx="${cx}" cy="${cy}" r="${R}" fill="${list[0].color}" data-k="${esc(list[0].key || list[0].label)}" data-tip="${esc(list[0].label)}: 100%"></circle><text x="${cx}" y="${cy + 4}" text-anchor="middle" class="pie-l">100%</text>`
    : list.map(p => {
      const f = p.value / total, a2 = a + f * Math.PI * 2, large = f > 0.5 ? 1 : 0, mid = (a + a2) / 2;
      const d = `M${cx},${cy}L${P(R, a)}A${R},${R} 0 ${large} 1 ${P(R, a2)}Z`; a = a2;
      const lab = f >= 0.045 ? `<text x="${(cx + R * 0.62 * Math.cos(mid)).toFixed(1)}" y="${(cy + R * 0.62 * Math.sin(mid) + 3.5).toFixed(1)}" text-anchor="middle" class="pie-l">${(f * 100).toFixed(1)}%</text>` : '';
      return `<path class="arc" d="${d}" fill="${p.color}" stroke="var(--card)" stroke-width="1.2" data-k="${esc(p.key || p.label)}" data-tip="${esc(p.label)}: ${esc(inr(p.value))} · ${(f * 100).toFixed(1)}%"></path>${lab}`;
    }).join('');
  return `<svg viewBox="0 0 160 160" class="pie" role="img" aria-label="${esc(title || 'Pie chart')}">${body}</svg>`;
}
export function donut(parts, centerTop = '', centerBottom = '') {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  let a = -Math.PI / 2; const R = 72, r = 54, cx = 80, cy = 80;
  const arcs = parts.filter(p => p.value > 0).map(p => {
    const a2 = a + p.value / total * Math.PI * 2 - 0.0001;
    const large = a2 - a > Math.PI ? 1 : 0;
    const P = (rad, ang) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
    const d = `M${P(R, a)}A${R},${R} 0 ${large} 1 ${P(R, a2)}L${P(r, a2)}A${r},${r} 0 ${large} 0 ${P(r, a)}Z`;
    const mid = (a + a2) / 2; a = a2 + 0.0001;
    return `<path class="arc" d="${d}" fill="${p.color}" data-k="${esc(p.key || p.label)}" data-c1="${esc(p.label)}" data-c2="${esc(inr(p.value))} · ${(p.value / total * 100).toFixed(1)}%" data-tip="${esc(p.label)}: ${esc(inr(p.value))} · ${(p.value / total * 100).toFixed(1)}%" data-dot="${cx + R * Math.cos(mid)},${cy + R * Math.sin(mid)}"/>`;
  }).join('');
  return `<svg viewBox="0 0 160 160" class="donut" role="img" aria-label="Donut chart">${arcs}
    <text x="80" y="78" text-anchor="middle" class="donut-t" data-def="${esc(centerTop)}">${esc(centerTop)}</text><text x="80" y="96" text-anchor="middle" class="axis" data-def="${esc(centerBottom)}">${esc(centerBottom)}</text></svg>`;
}

// Hovering (or tapping) a slice or a legend row with the same data-k inside a .donut-box highlights it and fades the rest.
function donutFocus(box, k) {
  box.classList.toggle('hl', !!k);
  box.querySelectorAll('[data-k]').forEach(n => n.classList.toggle('on', n.dataset.k === k));
  const svg = box.querySelector('svg.donut'); if (!svg) return;   // a plain bar + legend (e.g. target allocation) only fades
  const [t1, t2] = svg.querySelectorAll('text'), arc = k && svg.querySelector(`.arc[data-k="${CSS.escape(k)}"]`);
  t2.textContent = arc ? arc.dataset.c2 : t2.dataset.def;
  t1.classList.remove('sm'); t1.removeAttribute('y'); t1.setAttribute('y', 78); t2.setAttribute('y', 96);
  if (!arc) { t1.textContent = t1.dataset.def; return; }
  // Long names (e.g. "Taiwan Semiconductor Manufacturing…") don't fit inside the ring: use two smaller lines, then "…"
  const name = arc.dataset.c1; if (name.length <= 13) { t1.textContent = name; return; }
  const lines = ['', '']; let i = 0;
  for (const w of name.split(/\s+/)) { if ((lines[i] + ' ' + w).trim().length > 17) { if (i === 1 || !lines[0]) { lines[i] = (lines[i] + ' ' + w).trim(); break; } i = 1; } lines[i] = (lines[i] + ' ' + w).trim(); }
  const cut = x => x.length > 17 ? x.slice(0, 16).trimEnd() + '…' : x;
  const rest = name.length > (lines[0] + ' ' + lines[1]).trim().length;
  t1.classList.add('sm'); t1.setAttribute('y', 70); t2.setAttribute('y', 101);
  t1.innerHTML = `<tspan x="80">${esc(cut(lines[0]))}</tspan>${lines[1] ? `<tspan x="80" dy="12">${esc(cut(lines[1]) + (rest && !cut(lines[1]).endsWith('…') ? '…' : ''))}</tspan>` : ''}`;
}
if (typeof document !== 'undefined' && !window.__donutHover) {
  window.__donutHover = true;
  document.addEventListener('pointerover', e => { const box = e.target.closest?.('.donut-box'); if (!box) return; const k = e.target.closest('[data-k]')?.dataset.k || null; if (e.pointerType === 'mouse') donutFocus(box, k); });
  document.addEventListener('pointerout', e => { const box = e.target.closest?.('.donut-box'); if (box && e.pointerType === 'mouse' && !box.contains(e.relatedTarget)) donutFocus(box, null); });
  document.addEventListener('click', e => { const box = e.target.closest?.('.donut-box'); if (!box) return; const k = e.target.closest('[data-k]')?.dataset.k || null;
    if (k && !e.target.closest('a,button')) donutFocus(box, box.classList.contains('hl') && box.querySelector('.on')?.dataset.k === k ? null : k); });
}

export const CLASS_COLORS = { 'Equity': '#2563eb', 'Debt': '#0d9488', 'Real Estate': '#ea580c', 'Commodities': '#ca8a04', 'Cash & Savings': '#475569',
  'Crypto': '#8e44ad', 'Alternatives': '#c2185b', 'Other': '#95a5a6' };
export const PALETTE = ['#0f766e', '#3b6fe0', '#e2672a', '#d4a20b', '#8e44ad', '#c2185b', '#0f9d8a', '#57606a', '#95a5a6', '#a16207'];
export const tabs = (list, active, base) => `<nav class="subnav">${list.map(([k, l]) => `<a href="${base}${k ? (base.includes('?') ? '&' : '?') + k : ''}" class="${k === active ? 'on' : ''}">${l}</a>`).join('')}</nav>`;

/** Invisible vertical strips over each point; hovering or touching one shows a tooltip and a guide line. */
function hits(pts, w, h, tip, pad = { t: 0, b: 0 }) {
  return pts.map(([px, py], i) => {
    const l = i ? (pts[i - 1][0] + px) / 2 : px - 6, r = i < pts.length - 1 ? (px + pts[i + 1][0]) / 2 : px + 6;
    return `<rect class="hit" x="${l}" y="0" width="${Math.max(1, r - l)}" height="${h}" fill="transparent" data-tip="${esc(tip(i))}" data-dot="${px},${py}"/>`;
  }).join('');
}

// One shared tooltip for every chart (mouse hover on desktop, touch-and-drag on phones).
let tipEl = null;
function showTip(target) {
  tipEl ||= Object.assign(document.createElement('div'), { className: 'chart-tip' });
  if (!tipEl.isConnected) document.body.appendChild(tipEl);
  const tip = target.dataset.tip, parts = tip.split(' | ');
  if (parts.length > 1) {                                   // "Title | Key: value | Key: value" → a small table
    tipEl.innerHTML = `<b class="tt-h">${esc(parts[0])}</b>${parts.slice(1).map(p => { const [k, ...v] = p.split(': '); return `<span class="tt-r"><span>${esc(k)}</span><b>${esc(v.join(': '))}</b></span>`; }).join('')}`;
    tipEl.classList.add('multi');
  } else {
    const [label, ...rest] = tip.split(': ');
    tipEl.innerHTML = rest.length ? `<span>${esc(label)}</span><b>${esc(rest.join(': '))}</b>` : `<b>${esc(label)}</b>`;
    tipEl.classList.remove('multi');
  }
  const svg = target.ownerSVGElement;
  if (!svg || target.classList.contains('arc')) {          // HTML bars, legend rows and donut slices
    document.querySelectorAll('.hover').forEach(n => n.classList.remove('hover'));
    target.classList.add('hover');
    const r = target.getBoundingClientRect();
    let sx = r.left + r.width / 2, sy = r.top;
    if (svg) { const vb = svg.viewBox.baseVal, box = svg.getBoundingClientRect(), [dx, dy] = target.dataset.dot.split(',').map(Number);
      sx = box.left + dx / vb.width * box.width; sy = box.top + dy / vb.height * box.height; }
    tipEl.style.display = 'block';
    const tw = tipEl.offsetWidth;
    tipEl.style.left = Math.min(innerWidth - tw - 8, Math.max(8, sx - tw / 2)) + 'px';
    tipEl.style.top = Math.max(8, sy - tipEl.offsetHeight - 10) + 'px';
    return;
  }
  svg.querySelectorAll('.hover').forEach(n => n.classList.remove('hover'));
  svg.querySelector('.guide')?.remove(); svg.querySelector('.guide-dot')?.remove();
  const [dx, dy] = target.dataset.dot.split(',').map(Number);
  const vb = svg.viewBox.baseVal, NS = 'http://www.w3.org/2000/svg';
  if (target.classList.contains('hit-bar')) target.nextElementSibling?.classList.add('hover');
  else {
    const g = document.createElementNS(NS, 'line'); Object.entries({ x1: dx, x2: dx, y1: 0, y2: vb.height, class: 'guide' }).forEach(([k, v]) => g.setAttribute(k, v));
    const c = document.createElementNS(NS, 'circle'); Object.entries({ cx: dx, cy: dy, r: 4, class: 'guide-dot' }).forEach(([k, v]) => c.setAttribute(k, v));
    svg.append(g, c);
  }
  const box = svg.getBoundingClientRect();
  const sx = box.left + dx / vb.width * box.width, sy = box.top + dy / vb.height * box.height;
  tipEl.style.display = 'block';
  const tw = tipEl.offsetWidth;
  tipEl.style.left = Math.min(innerWidth - tw - 8, Math.max(8, sx - tw / 2)) + 'px';
  tipEl.style.top = Math.max(8, sy - tipEl.offsetHeight - 12) + 'px';
}
function hideTip() {
  if (tipEl) tipEl.style.display = 'none';
  document.querySelectorAll('.hover').forEach(n => n.classList.remove('hover'));
  document.querySelectorAll('svg .guide, svg .guide-dot').forEach(n => n.remove());
}
document.addEventListener('pointermove', e => {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  if (el?.dataset?.tip) showTip(el); else if (tipEl?.style.display === 'block') hideTip();
}, { passive: true });
document.addEventListener('pointerdown', e => { const el = e.target.closest?.('[data-tip]'); if (el) showTip(el); else hideTip(); }, { passive: true });
document.addEventListener('scroll', hideTip, { passive: true, capture: true });
window.addEventListener('mm:route', hideTip);

/** Small pop-up menu next to a button. items: [{ label, icon (html), danger, onClick }] */
/** Dropdown checklist with "Select all"; onChange(Set of selected values | null for all). */
export function checklist(anchor, title, items, selected, onChange) {
  document.querySelector('.pop-menu')?.remove();
  const m = document.createElement('div'); m.className = 'pop-menu checklist';
  let sel = new Set(selected || items.map(i => i.value));
  const draw = () => { m.innerHTML = `<p class="micro" style="padding:.375rem .625rem .125rem">${esc(title)}</p><label class="ck"><input type="checkbox" data-all ${sel.size === items.length ? 'checked' : ''}> <b>Select all</b></label><hr>
    <div class="ck-list">${items.map(i => i === '-' ? '<hr>' : i.group ? `<p class="micro" style="padding:.375rem .625rem .125rem">${esc(i.group)}</p>` : `<label class="ck"><input type="checkbox" value="${esc(i.value)}" ${sel.has(i.value) ? 'checked' : ''}> ${i.icon || ''}<span class="grow truncate">${esc(i.label)}</span>${i.note ? `<span class="xs muted">${esc(i.note)}</span>` : ''}</label>`).join('')}</div>`; };
  items = items.filter(i => i !== '-'); const real = items.filter(i => !i.group);
  sel = new Set(selected || real.map(i => i.value)); items.length = 0; items.push(...real);
  draw(); document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(), w = Math.min(m.offsetWidth, innerWidth - 16), h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  m.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, innerHeight - h - 8) : r.bottom + 6) + 'px';
  m.onchange = e => { if (e.target.dataset.all != null) sel = e.target.checked ? new Set(real.map(i => i.value)) : new Set(); else e.target.checked ? sel.add(e.target.value) : sel.delete(e.target.value);
    draw(); onChange(sel.size === real.length ? null : new Set(sel)); };
  const close = () => { m.remove(); document.removeEventListener('pointerdown', out, true); };
  const out = e => { if (!m.contains(e.target) && !anchor.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', out, true));
  return close;
}

export function menu(anchor, items) {
  document.querySelector('.pop-menu')?.remove();
  const m = document.createElement('div'); m.className = 'pop-menu';
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" class="${it.danger ? 'danger' : ''}" ${it.disabled ? 'disabled' : ''}>${it.icon || ''}<span>${esc(it.label)}</span>${it.right ? `<span class="ml-auto pm-right">${it.right}</span>` : ''}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
  m.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
  const close = () => { m.remove(); document.removeEventListener('pointerdown', out, true); };
  const out = e => { if (!m.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', out, true));
  m.onclick = e => { const i = e.target.closest('[data-i]')?.dataset.i; if (i == null) return; close(); items[i].onClick?.(); };
  return close;
}

/* ---------- Colour picker: themed swatches + "Custom" with hue and shade sliders ---------- */
export const SWATCHES = ['#64748b', '#475569', '#3b82f6', '#2563eb', '#0ea5e9', '#06b6d4', '#14b8a6', '#059669', '#22c55e', '#84cc16', '#ca8a04', '#f59e0b', '#d97706', '#f97316', '#ef4444', '#e11d48', '#ec4899', '#d946ef', '#a855f7', '#7c3aed', '#6366f1', '#78716c'];
const hsl2hex = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
function hex2hl(hex) { const m = /^#?([\da-f]{6})$/i.exec(hex || ''); if (!m) return [210, 45]; const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round((h * 60 + 360) % 360), Math.round(l * 100)]; }
/** HTML for a colour field. Read the value from the hidden input `name`. */
export function colorField(name, value = SWATCHES[0]) {
  const custom = value && !SWATCHES.includes(value.toLowerCase()); const [h, l] = hex2hl(value);
  return `<div class="cpick" data-cpick><input type="hidden" name="${name}" value="${esc(value || SWATCHES[0])}">
    <div class="cp-sw">${SWATCHES.map(c => `<button type="button" data-c="${c}" style="--c:${c}" class="${c === (value || '').toLowerCase() ? 'on' : ''}" aria-label="Colour ${c}"></button>`).join('')}
      <button type="button" data-custom class="cp-custom ${custom ? 'on' : ''}" style="--c:${custom ? value : 'transparent'}" aria-label="Custom colour"></button></div>
    <div class="cp-adv" ${custom ? '' : 'hidden'}><div class="row gap" style="align-items:center"><span class="cp-prev" style="background:${esc(value)}"></span><code class="xs cp-hex">${esc(value)}</code></div>
      <label class="cp-l">Colour<input type="range" min="0" max="359" value="${h}" data-hue class="cp-hue"></label>
      <label class="cp-l">Shade<input type="range" min="25" max="70" value="${Math.min(70, Math.max(25, l))}" data-light class="cp-light" style="--h:${h}"></label></div></div>`;
}
/** Wire every colour field inside root. onChange(hex) optional. */
export function bindColorFields(root, onChange) {
  root.querySelectorAll('[data-cpick]').forEach(cp => {
    const inp = cp.querySelector('input[type=hidden]'), adv = cp.querySelector('.cp-adv'), hue = cp.querySelector('[data-hue]'), li = cp.querySelector('[data-light]'), cbtn = cp.querySelector('[data-custom]');
    const set = (hex, fromSwatch) => { inp.value = hex; cp.querySelectorAll('.cp-sw button').forEach(b => b.classList.toggle('on', fromSwatch ? b.dataset.c === hex : b === cbtn));
      cbtn.style.setProperty('--c', fromSwatch ? 'transparent' : hex); cp.querySelector('.cp-prev').style.background = hex; cp.querySelector('.cp-hex').textContent = hex; onChange?.(hex); };
    const slide = () => { li.style.setProperty('--h', hue.value); set(hsl2hex(+hue.value, 72, +li.value), false); };
    cp.onclick = e => { const s = e.target.closest('[data-c]'); if (s) { adv.hidden = true; return set(s.dataset.c, true); }
      if (e.target.closest('[data-custom]')) { adv.hidden = !adv.hidden; if (!adv.hidden) slide(); } };
    hue.oninput = slide; li.oninput = slide;
  });
}

/* ---------- Icon picker (grouped, searchable) ---------- */
/** Opens a sheet to pick an icon. onPick(name). color tints the preview tiles. */
export async function pickIcon({ current = '', color = '#64748b', title = 'Choose an icon' } = {}, onPick) {
  const { ICON_GROUPS } = await import('./iconlib.js'); const { lucide } = await import('./caticons.js');
  let q = '';
  const body = () => { const groups = ICON_GROUPS.map(([g, list]) => [g, list.filter(n => !q || n.includes(q) || g.toLowerCase().includes(q))]).filter(([, l]) => l.length);
    return groups.map(([g, list]) => `<p class="micro" style="margin:.75rem 0 .375rem">${esc(g)}</p><div class="ic-grid">${list.map(n => `<button type="button" data-ic="${n}" class="${n === current ? 'on' : ''}" title="${esc(n.replace(/-/g, ' '))}" style="--c:${color}">${lucide(n, 'icon-svg i18')}</button>`).join('')}</div>`).join('') || '<p class="muted small">No icon matches. Try “car”, “food”, “gift”…</p>'; };
  sheet(title, `<input type="search" class="search" id="ic-q" placeholder="Search icons — car, food, gift…" style="width:100%"><div id="ic-b">${body()}</div>`, { onMount(el, close) {
    el.querySelector('#ic-q').oninput = e => { q = e.target.value.trim().toLowerCase(); el.querySelector('#ic-b').innerHTML = body(); };
    el.querySelector('#ic-b').onclick = e => { const b = e.target.closest('[data-ic]'); if (b) { close(); onPick(b.dataset.ic); } };
  } });
}
