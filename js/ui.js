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
export function sheet(title, bodyHtml, { onMount, center = false, sub = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap' + (center ? ' center' : '');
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
    const { el, close } = sheet('Are you sure?', `<p class="muted center" style="margin-top:0">${esc(message)}</p>
      <div class="dlg-actions"><button class="btn ${okLabel === 'Delete' ? 'danger' : ''} full" id="cf-ok">${esc(okLabel)}</button><button class="btn ghost full" data-close>Cancel</button></div>`, { center: true });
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
export function barChart(bars, { h = 160, color = 'var(--brand)', fmt = v => inr(v), every = 1, thin = .64 } = {}) {
  const w = 360, pad = { l: 44, r: 4, t: 8, b: 20 };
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
  t1.textContent = arc ? arc.dataset.c1 : t1.dataset.def; t2.textContent = arc ? arc.dataset.c2 : t2.dataset.def;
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
  const [label, ...rest] = target.dataset.tip.split(': ');
  tipEl.innerHTML = rest.length ? `<span>${esc(label)}</span><b>${esc(rest.join(': '))}</b>` : `<b>${esc(label)}</b>`;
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
window.addEventListener('hashchange', hideTip);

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
