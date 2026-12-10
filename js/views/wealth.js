// Wealth (assets, liabilities, insights, allocation) — full screens arrive in the next milestone.
import * as C from '../calc.js';
import * as S from '../store.js';
import { inr, esc } from '../ui.js';

export function render(root) {
  const w = C.wealth();
  root.innerHTML = `<h1>Wealth</h1>
  <section class="card"><p class="eyebrow">Net worth</p><p class="big">${inr(w.netWorth)}</p>
    <div class="kv"><span>Assets</span><b class="pos">${inr(w.assets)}</b></div><div class="kv"><span>Liabilities</span><b class="neg">${inr(w.liabilities)}</b></div></section>
  <section class="card flush"><ul class="list">${S.all('Assets').map(a => `<li><div class="grow"><b>${esc(a.name)}</b><span class="muted small">${esc(a.category)} · ${esc(a.asset_type)}</span></div><b>${inr(a.current_value)}</b></li>`).join('')}</ul></section>
  <section class="card"><p class="muted">Adding and editing assets & loans, allocation, wealth insights and geography arrive in the next milestone.</p></section>`;
}
