// Small UI helpers: formatting, escaping, bottom sheets, toasts.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** ₹ in Indian short form: ₹65.62L, ₹1.05 Cr, ₹4.3K */
export function inr(n, { sign = false, full = false } = {}) {
  n = Number(n) || 0;
  const neg = n < 0, a = Math.abs(n);
  let s;
  if (full) s = a.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  else if (a >= 1e7) s = (a / 1e7).toFixed(2) + ' Cr';
  else if (a >= 1e5) s = (a / 1e5).toFixed(2) + 'L';
  else if (a >= 1e3) s = (a / 1e3).toFixed(1) + 'K';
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
    <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></div>
    <div class="sheet-body">${bodyHtml}</div></div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const close = () => { wrap.classList.remove('open'); document.body.classList.remove('no-scroll'); setTimeout(() => { wrap.remove(); window.dispatchEvent(new Event('mm:sheetclosed')); }, 250); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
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
