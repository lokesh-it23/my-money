// Financial calculators. Everything runs on the device; nothing is sent anywhere.
// Formulas follow the usual Indian conventions (and match FinBoom's published examples):
//  • SIP: constant annual return, compounded monthly, each instalment at the START of the month; step-up every 12 months.
//  • Lumpsum: compounded yearly.            • EMI: reducing balance, monthly.
//  • FD: deposit × (1 + r/n)^(n·years), quarterly by default.
//  • Future cost: cost × (1 + inflation)^years; SIP at the start of each month, compounded monthly.
//  • Retirement: expenses inflated to retirement; the corpus pays them monthly (rising yearly with inflation) at the
//    post-retirement return until the plan age; savings so far reduce it; the rest is the SIP (start of month).
//  • SWP: withdrawals at the start of each month, rest compounds monthly; the withdrawal steps up once a year.
// Typed values are kept while you move around the app, so a background sync never resets them.
import * as C from '../calc.js';
import { inr, esc } from '../ui.js';

const f = (n, d = 0) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: d });
const rs = n => '₹' + f(Math.round(n));
const pc = (x, d = 2) => (Number.isFinite(x) ? (x * 100).toFixed(d) : '—') + '%';
const ym = m => { const y = Math.floor(m / 12), mo = Math.round(m % 12); return [y && `${y} year${y > 1 ? 's' : ''}`, mo && `${mo} month${mo > 1 ? 's' : ''}`].filter(Boolean).join(' ') || '0 months'; };
/** ₹ in short form for chart axes: ₹1.2Cr, ₹45L, ₹12K. */
const short = n => { const a = Math.abs(n), s = n < 0 ? '−' : ''; return a >= 1e7 ? `${s}₹${(a / 1e7).toFixed(a >= 1e8 ? 0 : 1)}Cr` : a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(a >= 1e6 ? 0 : 1)}L` : a >= 1e3 ? `${s}₹${(a / 1e3).toFixed(0)}K` : `${s}₹${Math.round(a)}`; };
const COL = { inv: '#93c5bd', gain: '#0f766e', int: '#e11d48', prin: '#0f766e', line: '#2563eb', warn: '#d97706', grey: '#94a3b8' };

// ── Detailed chart: stacked bars / areas / lines on one ₹ axis, gridlines with labels, a legend, markers for the
// moments that matter (e.g. "gains overtake what you put in"), and a hover/tap tooltip per year with every number.
function richChart(ch) {
  const n = ch.x.length; if (n < 2) return '';
  const W = typeof innerWidth === 'number' && innerWidth >= 900 ? 720 : 360, H = W > 400 ? 250 : 220, L = W > 400 ? 58 : 46, R = 10, T = 22, B = 24;
  const pw = W - L - R, ph = H - T - B, step = pw / n;
  const stacks = ch.series.filter(s => s.kind === 'bar'), others = ch.series.filter(s => s.kind !== 'bar');
  let max = 0; for (let i = 0; i < n; i++) { max = Math.max(max, stacks.reduce((s, x) => s + Math.max(0, x.values[i] || 0), 0)); for (const s of others) max = Math.max(max, s.values[i] || 0); }
  for (const h of ch.hlines || []) max = Math.max(max, h.v);
  max = max || 1; const mag = Math.pow(10, Math.floor(Math.log10(max))), nice = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(k => k * mag).find(v => v >= max * 1.04) || max * 1.1;
  const y = v => T + ph - (v / nice) * ph, xc = i => L + step * (i + 0.5);
  const grid = [0, .25, .5, .75, 1].map(k => `<line x1="${L}" x2="${W - R}" y1="${y(nice * k).toFixed(1)}" y2="${y(nice * k).toFixed(1)}" class="cg"/><text x="${L - 6}" y="${(y(nice * k) + 3.5).toFixed(1)}" text-anchor="end" class="ct">${short(nice * k)}</text>`).join('');
  const every = Math.max(1, Math.ceil(n / (W > 400 ? 14 : 7)));
  const xl = ch.x.map((l, i) => (i === n - 1 || (i % every === 0 && n - 1 - i >= every * 0.6)) ? `<text x="${xc(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="ct">${esc(l)}</text>` : '').join('');
  const bw = Math.max(2, step * (n > 40 ? 0.86 : 0.66));
  const bars = Array.from({ length: n }, (_, i) => { let base = 0; return stacks.map(s => { const v = Math.max(0, s.values[i] || 0); const y1 = y(base + v), y0 = y(base); base += v;
    return v ? `<rect x="${(xc(i) - bw / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, y0 - y1).toFixed(1)}" rx="${bw > 6 ? 1.5 : 0}" fill="${s.color}"/>` : ''; }).join(''); }).join('');
  const path = s => s.values.map((v, i) => `${i ? 'L' : 'M'}${xc(i).toFixed(1)},${y(Math.max(0, v || 0)).toFixed(1)}`).join('');
  const lines = others.map(s => s.kind === 'area'
    ? `<path d="${path(s)}L${xc(n - 1).toFixed(1)},${y(0)}L${xc(0).toFixed(1)},${y(0)}Z" fill="${s.color}" opacity=".16"/><path d="${path(s)}" fill="none" stroke="${s.color}" stroke-width="2"/>`
    : `<path d="${path(s)}" fill="none" stroke="${s.color}" stroke-width="2"${s.dash ? ' stroke-dasharray="5 4"' : ''}/>`).join('');
  const hl = (ch.hlines || []).map(h => `<line x1="${L}" x2="${W - R}" y1="${y(h.v).toFixed(1)}" y2="${y(h.v).toFixed(1)}" stroke="${h.color}" stroke-dasharray="6 4" stroke-width="1.5"/><text x="${W - R - 2}" y="${(y(h.v) - 5).toFixed(1)}" text-anchor="end" class="ct strong" fill="${h.color}">${esc(h.label)}</text>`).join('');
  const marks = (ch.marks || []).filter(m => m.i >= 0 && m.i < n).map((m, k) => `<line x1="${xc(m.i).toFixed(1)}" x2="${xc(m.i).toFixed(1)}" y1="${T - 4}" y2="${y(0)}" stroke="${m.color || COL.warn}" stroke-dasharray="3 3"/>
    <text x="${Math.min(W - R - 4, Math.max(L + 4, xc(m.i))).toFixed(1)}" y="${T - 8 + (k % 2) * 0}" text-anchor="${xc(m.i) > W - 90 ? 'end' : xc(m.i) < L + 90 ? 'start' : 'middle'}" class="ct strong" fill="${m.color || COL.warn}">${esc(m.text)}</text>`).join('');
  const topOf = i => Math.max(stacks.reduce((s, x) => s + Math.max(0, x.values[i] || 0), 0), ...others.map(s => s.values[i] || 0));
  const hits = Array.from({ length: n }, (_, i) => `<rect class="hit-col" x="${(L + step * i).toFixed(1)}" y="${T}" width="${step.toFixed(1)}" height="${ph}" fill="transparent" data-dot="${xc(i).toFixed(1)},${y(topOf(i)).toFixed(1)}" data-tip="${esc(ch.tip(i))}"/>`).join('');
  return `<figure class="rchart"><figcaption><b>${esc(ch.title)}</b>${ch.sub ? `<span>${esc(ch.sub)}</span>` : ''}</figcaption>
    <svg viewBox="0 0 ${W} ${H}" class="rc-svg" role="img" aria-label="${esc(ch.title)}">${grid}${bars}${lines}${hl}${marks}${xl}${hits}</svg>
    <div class="rc-legend">${ch.series.map(s => `<span><i style="background:${s.color}${s.dash ? ';height:2px' : s.kind === 'line' ? ';height:3px' : ''}"></i>${esc(s.name)}</span>`).join('')}${(ch.hlines || []).map(h => `<span><i style="background:${h.color};height:2px"></i>${esc(h.label)}</span>`).join('')}</div>
    ${ch.note ? `<p class="rc-note">${esc(ch.note)}</p>` : ''}</figure>`;
}
/** "Invested ₹6L | Returns ₹5.6L" split bar. */
const split = (a, b) => { const t = Math.max(1, a[1] + b[1]); return `<div class="rc-split"><div class="rc-bar"><span style="flex:${Math.max(0, a[1])};background:${a[2]}"></span><span style="flex:${Math.max(0, b[1])};background:${b[2]}"></span></div>
  <div class="row between xs"><span><i style="background:${a[2]}"></i>${esc(a[0])} <b>${rs(a[1])}</b> · ${pc(a[1] / t, 0)}</span><span><i style="background:${b[2]}"></i>${esc(b[0])} <b>${rs(b[1])}</b> · ${pc(b[1] / t, 0)}</span></div></div>`; };
const table = (head, rows) => `<details class="rc-table"><summary>Year-by-year table</summary><div class="tbl-wrap"><table class="pfo-tbl"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
const months = (years, mo) => Math.max(0, Math.round((Number(years) || 0) * 12 + (Number(mo) || 0)));

/** SIP growth month by month; returns yearly points. */
function sipRun(amt, rate, nMonths, step = 0) {
  const r = rate / 1200; let fv = 0, inv = 0, sip = amt; const yr = [];
  for (let m = 1; m <= nMonths; m++) { if (m > 1 && (m - 1) % 12 === 0) sip *= 1 + step / 100; fv = (fv + sip) * (1 + r); inv += sip; if (m % 12 === 0 || m === nMonths) yr.push({ m, fv, inv, sip }); }
  return { fv, inv, yr, sip };
}

const CALCS = {
  xirr: { group: 'Returns', name: 'XIRR Calculator', desc: 'Annualized return on SIPs and irregular investments.', custom: true },
  sip: { group: 'Returns', name: 'SIP Calculator', desc: 'Future value of a monthly SIP, with optional step-up and the cost of starting late.',
    inputs: [['amt', 'Monthly SIP (₹)', 5000], ['rate', 'Expected return (% / yr)', 12], ['years', 'Years', 10], ['mo', 'Months', 0], ['step', 'Yearly step-up (%)', 0], ['late', 'Compare: start later by (years)', 5]],
    calc({ amt, rate, years, mo, step, late }) {
      const n = months(years, mo), now = sipRun(amt, rate, n, step);
      const out = { main: ['Projected value', rs(now.fv)], rows: [['Invested', rs(now.inv)], ['Est. returns', rs(now.fv - now.inv)], ...(step ? [['SIP in the last year', rs(now.sip) + '/mo']] : [])],
        split: [['Invested', now.inv, COL.inv], ['Returns', now.fv - now.inv, COL.gain]] };
      const cross = now.yr.findIndex(p => p.fv - p.inv > p.inv);
      out.chart = { title: 'How your SIP grows', sub: 'Each bar: what you put in so far + the returns on it', x: now.yr.map(p => p.m % 12 ? `${f(p.m / 12, 1)}y` : `Y${p.m / 12}`),
        series: [{ name: 'Invested', kind: 'bar', color: COL.inv, values: now.yr.map(p => p.inv) }, { name: 'Returns', kind: 'bar', color: COL.gain, values: now.yr.map(p => p.fv - p.inv) }],
        marks: cross >= 0 ? [{ i: cross, text: 'Returns > invested', color: COL.warn }] : [],
        tip: i => { const p = now.yr[i]; return `Year ${f(p.m / 12, 1)} | Invested: ${rs(p.inv)} | Returns: ${rs(p.fv - p.inv)} | Value: ${rs(p.fv)} | SIP then: ${rs(p.sip)}/mo`; },
        note: cross >= 0 ? `From year ${f(now.yr[cross].m / 12, 1)} your returns are bigger than everything you've put in. That's compounding.` : 'Give it more years: returns overtake what you put in later on.' };
      out.table = table(['Year', 'SIP / month', 'Invested', 'Returns', 'Value'], now.yr.map(p => [f(p.m / 12, 1), rs(p.sip), rs(p.inv), rs(p.fv - p.inv), rs(p.fv)]));
      if (late > 0 && late * 12 < n) {
        const w = sipRun(amt, rate, n - late * 12, step), need = amt * now.fv / (w.fv || 1), ws = sipRun(amt, rate, n - late * 12, 10);
        out.extra = [`If you start ${f(late, 1)} year${late > 1 ? 's' : ''} later`, [['Value at the same end date', rs(w.fv)], ['What waiting costs you', rs(now.fv - w.fv)], ['Monthly SIP needed to catch up', rs(need)], ['Late start with a 10% yearly step-up', rs(ws.fv)]],
          'Same end date, fewer years of compounding. Starting early matters more than the amount.'];
      }
      return out;
    } },
  lumpsum: { group: 'Returns', name: 'Lumpsum Calculator', desc: 'Growth of a one-time investment over time.',
    inputs: [['amt', 'Total investment (₹)', 100000], ['rate', 'Expected return (% / yr)', 12], ['years', 'Years', 10], ['mo', 'Months', 0]],
    calc({ amt, rate, years, mo }) {
      const t = months(years, mo) / 12, g = 1 + rate / 100, fv = amt * Math.pow(g, t), Y = Math.ceil(t);
      const pts = Array.from({ length: Math.max(1, Y) }, (_, i) => { const tt = Math.min(t, i + 1); return { t: tt, v: amt * Math.pow(g, tt) }; });
      const dbl = rate > 0 ? Math.log(2) / Math.log(g) : Infinity, di = pts.findIndex(p => p.v >= 2 * amt);
      return { main: ['Projected value', rs(fv)], rows: [['Invested', rs(amt)], ['Est. returns', rs(fv - amt)], ['Money doubles every', Number.isFinite(dbl) ? `${f(dbl, 1)} years` : '—']],
        split: [['Invested', amt, COL.inv], ['Returns', fv - amt, COL.gain]],
        chart: { title: 'Growth of your one-time investment', sub: 'Compounded yearly', x: pts.map(p => `Y${f(p.t, 1)}`),
          series: [{ name: 'Invested', kind: 'bar', color: COL.inv, values: pts.map(() => amt) }, { name: 'Returns', kind: 'bar', color: COL.gain, values: pts.map(p => p.v - amt) }],
          marks: di >= 0 ? [{ i: di, text: 'Doubled', color: COL.warn }] : [],
          tip: i => `Year ${f(pts[i].t, 1)} | Value: ${rs(pts[i].v)} | Returns: ${rs(pts[i].v - amt)} | Growth: ${pc(pts[i].v / amt - 1, 0)}` },
        table: table(['Year', 'Value', 'Returns', 'Growth'], pts.map(p => [f(p.t, 1), rs(p.v), rs(p.v - amt), pc(p.v / amt - 1, 1)])) };
    } },
  cagr: { group: 'Returns', name: 'CAGR Calculator', desc: 'Compound annual growth rate between two values.',
    inputs: [['a', 'Starting value (₹)', 100000], ['b', 'Ending value (₹)', 250000], ['years', 'Years', 7]],
    calc({ a, b, years }) {
      const c = a > 0 && b > 0 && years > 0 ? Math.pow(b / a, 1 / years) - 1 : NaN, Y = Math.max(1, Math.ceil(years));
      const pts = Array.from({ length: Y + 1 }, (_, i) => ({ t: Math.min(i, years), v: a * Math.pow(1 + (c || 0), Math.min(i, years)) }));
      return { main: ['CAGR', pc(c)], rows: [['Absolute return', a > 0 ? pc(b / a - 1, 1) : '—'], ['Gain', rs(b - a)], ['Multiple', a > 0 ? `${f(b / a, 2)}x` : '—']],
        chart: Number.isFinite(c) ? { title: 'The steady path at this CAGR', sub: 'Real returns wobble; CAGR is the smooth yearly rate that gets you from start to end', x: pts.map(p => `Y${f(p.t, 1)}`),
          series: [{ name: `Value at ${pc(c, 1)} a year`, kind: 'area', color: COL.gain, values: pts.map(p => p.v) }], hlines: [{ v: b, label: `End ${short(b)}`, color: COL.line }],
          tip: i => `Year ${f(pts[i].t, 1)} | Value: ${rs(pts[i].v)} | Gain so far: ${rs(pts[i].v - a)}` } : null };
    } },
  emi: { group: 'Loans', name: 'EMI Calculator', desc: 'Monthly instalment, total interest, principal vs interest each year, and affordability.',
    inputs: [['p', 'Loan amount (₹)', 2000000], ['rate', 'Interest rate (% / yr)', 9], ['years', 'Tenure (years)', 20], ['pay', 'Monthly take-home pay (₹, optional)', 0]],
    calc({ p, rate, years, pay }) {
      const r = rate / 1200, n = Math.round(years * 12); if (!(p > 0 && n > 0)) return { main: ['Monthly EMI', '—'], rows: [] };
      const emi = r ? p * r / (1 - Math.pow(1 + r, -n)) : p / n, s = C.amortize(p, rate, emi + 1e-9, n + 1), Yr = [];
      for (const x of s.rows) { const k = Math.ceil(x.m / 12) - 1; (Yr[k] ||= { prin: 0, int: 0, bal: 0 }); Yr[k].prin += x.principal; Yr[k].int += x.interest; Yr[k].bal = x.balance; }
      const cross = Yr.findIndex(y => y.prin > y.int), share = pay ? emi / pay : 0, totI = emi * n - p;
      return { main: ['Monthly EMI', rs(emi)], rows: [['Principal', rs(p)], ['Total interest', rs(totI)], ['Total payment', rs(emi * n)], ['Interest share', pc(totI / (emi * n), 1)]],
        split: [['Principal', p, COL.prin], ['Interest', totI, COL.int]],
        chart: { title: 'Where each year\'s EMIs go', sub: 'Early years are mostly interest; the principal share grows over time', x: Yr.map((_, i) => `Y${i + 1}`),
          series: [{ name: 'Principal repaid', kind: 'bar', color: COL.prin, values: Yr.map(y => y.prin) }, { name: 'Interest paid', kind: 'bar', color: COL.int, values: Yr.map(y => y.int) }],
          marks: cross > 0 ? [{ i: cross, text: 'Principal > interest', color: COL.warn }] : [],
          tip: i => `Year ${i + 1} | Principal: ${rs(Yr[i].prin)} | Interest: ${rs(Yr[i].int)} | Loan left: ${rs(Yr[i].bal)}`,
          note: cross > 0 ? `For the first ${cross} year${cross > 1 ? 's' : ''} most of your EMI goes to interest; from year ${cross + 1} more goes to the loan itself. Prepaying early saves the most.` : '' },
        table: table(['Year', 'Principal', 'Interest', 'Loan left'], Yr.map((y, i) => [i + 1, rs(y.prin), rs(y.int), rs(y.bal)])),
        extra: pay ? ['Can you afford it?', [['EMI as % of take-home', pc(share, 1)], ['Comfortable EMI (30% rule)', rs(pay * 0.3)], ['Most lenders cap at (50%)', rs(pay * 0.5)]],
          share <= 0.3 ? '✓ Comfortable: the EMI is within 30% of your take-home pay.' : share <= 0.5 ? '⚠ Stretched: above the 30% comfort level, though lenders may approve it.' : '✗ Too high: most lenders won\'t approve an EMI above 50% of take-home pay.'] : null };
    } },
  inflation: { group: 'Planning', name: 'Inflation Calculator', desc: 'How fast the prices you pay really rose each year.',
    inputs: [['a', 'Price then (₹)', 50], ['b', 'Price now (₹)', 90], ['years', 'Years between', 8]],
    calc({ a, b, years }) {
      const c = a > 0 && b > 0 && years > 0 ? Math.pow(b / a, 1 / years) - 1 : NaN, Y = Math.max(1, Math.ceil(years));
      const pts = Array.from({ length: Y + 1 }, (_, i) => ({ t: Math.min(i, years), v: a * Math.pow(1 + (c || 0), Math.min(i, years)), pp: 100 / Math.pow(1 + (c || 0), Math.min(i, years)) }));
      return { main: ['Yearly inflation', pc(c)], rows: [['Total rise', a > 0 ? pc(b / a - 1, 0) : '—'], ['₹100 then buys today', a > 0 ? rs(100 * a / b) + ' worth' : '—'], ['You need today for ₹100 then', a > 0 ? rs(100 * b / a) : '—']],
        chart: Number.isFinite(c) ? { title: 'Price over the years', sub: `Rising ${pc(c, 1)} a year`, x: pts.map(p => `Y${f(p.t, 1)}`),
          series: [{ name: 'Price', kind: 'area', color: COL.int, values: pts.map(p => p.v) }],
          tip: i => `Year ${f(pts[i].t, 1)} | Price: ${rs(pts[i].v)} | ₹100 of year 0 buys: ${rs(pts[i].pp)}` } : null };
    } },
  future: { group: 'Planning', name: 'Future Cost Calculator', desc: 'What a goal will cost after inflation, and the SIP or one-time amount to fund it.',
    inputs: [['cost', 'What it costs today (₹)', 100000], ['infl', 'Price rise (% / yr)', 8], ['years', 'Years away', 15], ['rate', 'Your return (% / yr)', 12]],
    calc({ cost, infl, years, rate }) {
      const fv = cost * Math.pow(1 + infl / 100, years), r = rate / 1200, n = Math.round(years * 12);
      const sip = n ? (r ? fv * r / ((Math.pow(1 + r, n) - 1) * (1 + r)) : fv / n) : fv;
      const lump = fv / Math.pow(1 + r, n), Y = Math.max(1, Math.ceil(years));
      const pts = Array.from({ length: Y + 1 }, (_, i) => { const m = Math.min(n, i * 12); return { t: i, cost: cost * Math.pow(1 + infl / 100, Math.min(i, years)), corp: r ? sip * (Math.pow(1 + r, m) - 1) / r * (1 + r) : sip * m }; });
      return { main: ['Future cost', rs(fv)], rows: [['That is', `${f(fv / (cost || 1), 1)}x today`], ['₹' + f(cost) + ' kept as cash buys only', rs(cost / Math.pow(1 + infl / 100, years))], ['Monthly SIP needed', rs(sip)], ['Or invest once today', rs(lump)]],
        chart: { title: 'Your SIP catching up with the rising price', sub: 'The price grows with inflation; your SIP grows with your return', x: pts.map(p => `Y${p.t}`),
          series: [{ name: 'Your SIP corpus', kind: 'area', color: COL.gain, values: pts.map(p => p.corp) }, { name: 'Cost of the goal', kind: 'line', color: COL.int, values: pts.map(p => p.cost) }],
          marks: [{ i: pts.length - 1, text: 'They meet', color: COL.gain }],
          tip: i => `Year ${pts[i].t} | Goal costs: ${rs(pts[i].cost)} | SIP corpus: ${rs(pts[i].corp)}` } };
    } },
  goalplan: { group: 'Planning', name: 'Goal Planner', desc: 'Today\'s cost, inflation and years → the amount you\'ll need, the SIP for it, and what that SIP grows to if returns are better.',
    inputs: [['cost', 'Cost today (₹)', 1000000], ['years', 'Years to goal', 10], ['infl', 'Inflation (% / yr, 8 if unsure)', 8], ['rate', 'Expected return (% / yr)', 10], ['custom', 'Lucky case return (%)', 16], ['round', 'Round SIP up to (₹)', 1000]],
    calc({ cost, years, infl, rate, custom, round }) {
      const fv = cost * Math.pow(1 + infl / 100, years), n = Math.max(1, Math.round(years * 12)), R = Math.max(1, round || 1);
      const r = rate / 1200, sip = Math.ceil((r ? fv * r / (Math.pow(1 + r, n) - 1) : fv / n) / R) * R;   // = CEILING(FV·r/((1+r)^n − 1), 1000), like the sheet
      const grow = (q, m = n) => { q /= 1200; return q ? sip * (Math.pow(1 + q, m) - 1) / q : sip * m; };   // = −FV(q/12, m, SIP)
      const rates = [...new Set([rate, 12, 14, custom].filter(x => x > 0))], Y = Math.max(1, Math.ceil(years));
      const cols = [COL.gain, COL.line, '#7c3aed', COL.warn];
      return { main: ['Amount needed then', rs(fv)], rows: [['Monthly SIP needed', rs(sip)], ['Total you put in', rs(sip * n)], ...rates.filter(x => x !== rate).map(x => [`If you get ${f(x, 1)}%, it grows to`, rs(grow(x))])],
        chart: { title: 'Your SIP at different returns', sub: 'The dashed line is the amount you need', x: Array.from({ length: Y + 1 }, (_, i) => `Y${i}`),
          series: rates.map((x, k) => ({ name: `${f(x, 1)}%${x === rate ? ' (expected)' : ''}`, kind: k ? 'line' : 'area', color: cols[k % 4], values: Array.from({ length: Y + 1 }, (_, i) => grow(x, Math.min(n, i * 12))) })),
          hlines: [{ v: fv, label: `Need ${short(fv)}`, color: COL.int }],
          tip: i => [`Year ${i}`, ...rates.map(x => `At ${f(x, 1)}%: ${rs(grow(x, Math.min(n, i * 12)))}`)].join(' | ') } };
    } },
  retirement: { group: 'Planning', name: 'Retirement Calculator', desc: 'The corpus you need and the SIP to reach it.',
    inputs: [['age', 'Your age', 30], ['ret', 'Retire at', 60], ['life', 'Plan until', 85], ['exp', 'Monthly expenses today (₹)', 50000],
      ['have', 'Savings so far (₹)', 0], ['infl', 'Inflation (% / yr)', 6], ['pre', 'Return till retirement (%)', 12], ['post', 'Return after retirement (%)', 8]],
    calc({ age, ret, life, exp, infl, pre, post, have }) {
      if (!(ret > age)) return { main: ['Corpus needed', '—'], rows: [['Check your ages', 'Retire at must be more than your age']] };
      if (!(life > ret)) return { main: ['Corpus needed', '—'], rows: [['Check your ages', 'Plan until must be more than retire at']] };
      age = Math.round(age); ret = Math.round(ret); life = Math.round(life);
      const y = Math.max(0, ret - age), N = Math.max(0, life - ret), em = exp * Math.pow(1 + infl / 100, y), rp = post / 1200;
      let corpus = 0; for (let k = 0; k < N * 12; k++) corpus += em * Math.pow(1 + infl / 100, Math.floor(k / 12)) / Math.pow(1 + rp, k);
      const rm = pre / 1200, n = y * 12, fvHave = have * Math.pow(1 + rm, n), gap = Math.max(0, corpus - fvHave);
      const sip = n ? (rm ? gap * rm / ((Math.pow(1 + rm, n) - 1) * (1 + rm)) : gap / n) : gap;
      // Path: savings + SIP grow until retirement, then the corpus pays the rising expenses.
      const pts = [], ages = []; let bal = have;
      for (let m = 0; m < n; m++) { bal = (bal + sip) * (1 + rm); if ((m + 1) % 12 === 0) { pts.push(bal); ages.push(age + (m + 1) / 12); } }
      if (!n) { pts.push(corpus); ages.push(ret); }
      let b2 = corpus, e = em; const exps = [];
      for (let k = 0; k < N * 12; k++) { if (k && k % 12 === 0) e *= 1 + infl / 100; b2 = (b2 - e) * (1 + rp); if ((k + 1) % 12 === 0) { pts.push(Math.max(0, b2)); ages.push(ret + (k + 1) / 12); exps.push(e); } }
      const ri = ages.indexOf(ret);
      return { main: [`Corpus needed at ${f(ret)}`, rs(corpus)], rows: [['Covers per month at retirement', `${rs(em)}, rising with inflation until ${f(life)}`], ['Your savings will grow to', rs(fvHave)], ['Still to build', rs(gap)], ['Monthly SIP', `${rs(sip)} for ${f(y)} years`]],
        chart: { title: 'Your money from today to age ' + f(life), sub: 'Building up with the SIP, then paying your expenses', x: ages.map(a => String(Math.round(a))),
          series: [{ name: 'Your corpus', kind: 'area', color: COL.gain, values: pts }],
          marks: ri >= 0 ? [{ i: ri, text: `Retire: ${short(corpus)}`, color: COL.warn }] : [],
          tip: i => { const a = ages[i]; return a <= ret ? `Age ${Math.round(a)} | Corpus: ${rs(pts[i])} | SIP: ${rs(sip)}/mo` : `Age ${Math.round(a)} | Corpus left: ${rs(pts[i])} | Expense: ${rs(exps[i - (ri + 1)] || em)}/mo`; },
          note: 'Pension or rent income isn\'t included. Subtract it from monthly expenses first.' },
        table: table(['Age', 'Corpus'], ages.map((a, i) => [Math.round(a), rs(pts[i])])) };
    } },
  swp: { group: 'Planning', name: 'SWP with Inflation', desc: 'How long your corpus lasts with inflation-linked withdrawals.',
    inputs: [['corpus', 'Starting corpus (₹)', 10000000], ['w', 'Monthly withdrawal, year 1 (₹)', 50000], ['g', 'Yearly step-up (%)', 6], ['rate', 'Return (% / yr)', 9], ['plan', 'Plan for (years)', 30]],
    calc({ corpus, w, g, rate, plan }) {
      const r = rate / 1200, sim = (w0, cap = 1200) => { let bal = corpus, total = 0, m = 0, full = 0, wd = w0; const yr = [];
        while (bal > 0.5 && m < cap) { if (m && m % 12 === 0) wd *= 1 + g / 100; const take = Math.min(bal, wd); if (take >= wd - 0.005) full++; bal = (bal - take) * (1 + r); total += take; m++;
          if (m % 12 === 0 || bal <= 0.5) yr.push({ m, wd, bal: Math.max(0, bal), total }); }
        return { m, full, total, yr, wd, bal }; };
      const s = sim(w), lasts = s.m >= 1200, planM = Math.round(plan * 12);
      let lo = 0, hi = Math.max(corpus, w); for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (sim(mid, planM).full >= planM) lo = mid; else hi = mid; }   // largest start that pays every month of the plan in full
      const R = Math.pow(1 + r, 12) - 1, gg = g / 100, a = r ? (1 - Math.pow(1 + r, -12)) / r * (1 + r) : 12, forever = R > gg ? w * a * (1 + R) / (R - gg) : null;
      const yr = s.yr.slice(0, 100), every = Math.max(1, Math.ceil(yr.length / 40)), vis = yr.filter((_, i) => i % every === 0 || i === yr.length - 1);
      return { main: [lasts ? 'Your corpus lasts' : 'Money runs out in', lasts ? '100+ years' : ym(s.m)],
        rows: [[`Against your ${f(plan)}-year plan`, lasts || s.m >= planM ? '✓ Lasts the full plan' : `${ym(planM - s.m)} short`], [`To last ${f(plan)} years, start at`, rs(Math.floor(lo / 100) * 100) + '/mo'],
          ['Total withdrawn', rs(s.total)], [`Per month in year ${Math.ceil(Math.min(s.m, 1200) / 12)}`, rs(s.wd)], ['To never run out, start with', forever ? rs(Math.ceil(forever / 1000) * 1000) : 'Not possible (return must beat the step-up)']],
        chart: { title: 'Corpus left after each year', sub: 'Withdrawals rise every year; the rest keeps earning', x: vis.map(p => `Y${Math.ceil(p.m / 12)}`),
          series: [{ name: 'Corpus left', kind: 'area', color: COL.gain, values: vis.map(p => p.bal) }, { name: 'Total withdrawn so far', kind: 'line', color: COL.line, dash: true, values: vis.map(p => p.total) }],
          marks: !lasts ? [{ i: vis.length - 1, text: 'Runs out', color: COL.int }] : [],
          tip: i => `Year ${Math.ceil(vis[i].m / 12)} | Per month: ${rs(vis[i].wd)} | Corpus left: ${rs(vis[i].bal)} | Withdrawn so far: ${rs(vis[i].total)}` },
        table: table(['Year', 'Per month', 'Balance at end'], yr.map(p => [Math.ceil(p.m / 12), rs(p.wd), rs(p.bal)])) };
    } },
  fd: { group: 'Planning', name: 'FD Calculator', desc: 'Maturity value of a fixed deposit.',
    inputs: [['p', 'Deposit amount (₹)', 500000], ['rate', 'Interest rate (% / yr)', 7], ['years', 'Years', 5], ['mo', 'Months', 0], ['m', 'Compounding', 4, [[12, 'Monthly'], [4, 'Quarterly'], [2, 'Half-yearly'], [1, 'Yearly']]]],
    calc({ p, rate, years, mo, m }) {
      const k = m || 4, t = months(years, mo) / 12, val = tt => p * Math.pow(1 + rate / 100 / k, k * tt), v = val(t), Y = Math.max(1, Math.ceil(t));
      const pts = Array.from({ length: Y }, (_, i) => ({ t: Math.min(t, i + 1), v: val(Math.min(t, i + 1)) }));
      return { main: ['Maturity value', rs(v)], rows: [['Deposit', rs(p)], ['Interest earned', rs(v - p)], ['Effective yearly yield', pc(Math.pow(1 + rate / 100 / k, k) - 1)]],
        split: [['Deposit', p, COL.inv], ['Interest', v - p, COL.gain]],
        chart: { title: 'Your FD over time', sub: 'Before tax. FD interest is taxed at your slab rate.', x: pts.map(q => `Y${f(q.t, 1)}`),
          series: [{ name: 'Deposit', kind: 'bar', color: COL.inv, values: pts.map(() => p) }, { name: 'Interest', kind: 'bar', color: COL.gain, values: pts.map(q => q.v - p) }],
          tip: i => `Year ${f(pts[i].t, 1)} | Value: ${rs(pts[i].v)} | Interest so far: ${rs(pts[i].v - p)}` } };
    } },
};

// Values you typed, per calculator (kept for this browser session).
const VALS = (() => { try { return JSON.parse(sessionStorage.getItem('mm_calc_vals') || '{}'); } catch { return {}; } })();
const keep = () => { try { sessionStorage.setItem('mm_calc_vals', JSON.stringify(VALS)); } catch {} };

export function render(root, { query }) {
  const key = query.get('c');
  if (!key || !CALCS[key]) {
    const groups = {}; for (const [k, c] of Object.entries(CALCS)) (groups[c.group] ||= []).push([k, c]);
    root.innerHTML = `<h1>Financial calculators</h1><p class="muted">${Object.keys(CALCS).length} tools to plan and measure your money. Every calculation runs on your device.</p>
      ${Object.entries(groups).map(([g, list]) => `<p class="eyebrow pad">${esc(g)}</p><section class="card flush"><ul class="list">${list.map(([k, c]) =>
        `<li data-href="#/more/calculators?c=${k}"><div class="grow"><b>${esc(c.name)}</b><span class="muted small">${esc(c.desc)}</span></div><span class="muted">→</span></li>`).join('')}</ul></section>`).join('')}`;
    return;
  }
  const c = CALCS[key], v0 = VALS[key] || {};
  const val = (n, d) => (v0[n] ?? d);
  root.innerHTML = `<a class="small back" href="#/more/calculators">← All calculators</a><div class="row between base wrap" style="gap:.5rem"><h1>${esc(c.name)}</h1>${c.custom ? '' : '<button class="link small" data-reset>Reset to example</button>'}</div><p class="muted">${esc(c.desc)}</p>
    <div class="calc-grid"><section class="card"><form class="form calc-form" id="cf">${c.custom ? '' : c.inputs.map(([n, l, v, opts]) => opts
      ? `<label>${esc(l)}<select name="${n}">${opts.map(([k, t]) => `<option value="${k}" ${String(k) === String(val(n, v)) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`
      : `<label>${esc(l)}<input name="${n}" type="number" inputmode="decimal" step="any" value="${esc(val(n, v))}"></label>`).join('')}</form><div id="co"></div></section><div id="cx"></div></div>`;
  const form = root.querySelector('#cf'), out = root.querySelector('#co'), side = root.querySelector('#cx');
  if (key === 'xirr') return xirrUI(form, out);
  const draw = () => {
    const v = Object.fromEntries(c.inputs.map(([n]) => [n, Number(form[n].value) || 0]));
    VALS[key] = Object.fromEntries(c.inputs.map(([n]) => [n, form[n].value])); keep();
    let r; try { r = c.calc(v); } catch { r = { main: ['Result', '—'], rows: [] }; }
    out.innerHTML = `<div class="calc-out" aria-live="polite"><p class="eyebrow">${esc(r.main[0])}</p><p class="big">${esc(r.main[1])}</p>
      ${r.rows.map(([k, x]) => `<div class="kv small"><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')}</div>
      ${r.split ? split(r.split[0], r.split[1]) : ''}
      ${r.extra ? `<div class="calc-extra"><b>${esc(r.extra[0])}</b>${r.extra[1].map(([k, x]) => `<div class="kv small"><span>${esc(k)}</span><b>${esc(x)}</b></div>`).join('')}${r.extra[2] ? `<p class="small" style="margin:.5rem 0 0">${esc(r.extra[2])}</p>` : ''}</div>` : ''}`;
    side.innerHTML = r.chart ? `<section class="card">${richChart(r.chart)}${r.table || ''}</section>` : (r.table ? `<section class="card">${r.table}</section>` : '');
  };
  draw(); form.oninput = draw; form.onchange = draw;
  root.querySelector('[data-reset]')?.addEventListener('click', () => { delete VALS[key]; keep(); render(root, { query }); });
}

// ── XIRR: SIP mode (same amount every month) or any list of dated cash flows. Results update as you type.
let xmode = 'sip';
const xsip = { amt: 10000, months: 36, value: 450000 };
let xflows = [{ date: '2024-01-05', amount: -10000 }, { date: '2024-04-05', amount: -10000 }, { date: '2024-07-05', amount: -10000 }, { date: '2025-01-05', amount: -10000 }, { date: C.today(), amount: 46000 }];
function xirrUI(form, out) {
  const seg = `<div class="seg" style="margin:0 0 .75rem">${[['sip', 'SIP'], ['custom', 'Custom flows']].map(([k, l]) => `<button type="button" data-xm="${k}" class="${xmode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const sipOut = () => {
    const flows = [], d = new Date(C.today());
    for (let k = xsip.months; k >= 1; k--) { const x = new Date(d); x.setMonth(x.getMonth() - k); flows.push({ date: x.toISOString().slice(0, 10), amount: -xsip.amt }); }
    flows.push({ date: C.today(), amount: xsip.value });
    const x = xsip.amt > 0 && xsip.months > 0 && xsip.value > 0 ? C.xirr(flows) : null, inv = xsip.amt * xsip.months;
    out.innerHTML = `<div class="calc-out" aria-live="polite"><p class="eyebrow">XIRR (annual return)</p><p class="big">${x === null ? '—' : (x * 100).toFixed(2) + '%'}</p>
      <div class="kv small"><span>Total invested</span><b>${rs(inv)}</b></div><div class="kv small"><span>Gain</span><b>${rs(xsip.value - inv)} (${inv ? ((xsip.value / inv - 1) * 100).toFixed(1) : 0}% absolute)</b></div>
      <p class="hint">Assumes one instalment on the same date each month, the last one a month ago.</p></div>`;
  };
  const flowOut = () => {
    const x = C.xirr(xflows.filter(fl => fl.date && Number(fl.amount)));
    out.innerHTML = `<div class="calc-out" aria-live="polite"><p class="eyebrow">XIRR (annual return)</p><p class="big">${x === null ? '—' : (x * 100).toFixed(2) + '%'}</p>
      ${x === null ? '<p class="small muted">Need at least one negative and one positive amount.</p>' : `<div class="kv small"><span>Total invested</span><b>${rs(-xflows.filter(a => a.amount < 0).reduce((s, a) => s + Number(a.amount), 0))}</b></div>
      <div class="kv small"><span>Total received / value</span><b>${rs(xflows.filter(a => a.amount > 0).reduce((s, a) => s + Number(a.amount), 0))}</b></div>`}</div>`;
  };
  if (xmode === 'sip') {
    form.innerHTML = seg + `<label>Monthly SIP (₹)<input type="number" inputmode="decimal" step="any" data-s="amt" value="${xsip.amt}"></label><label>Duration (months)<input type="number" inputmode="numeric" data-s="months" value="${xsip.months}"></label>
      <label>Current value (₹)<input type="number" inputmode="decimal" step="any" data-s="value" value="${xsip.value}"></label>`;
    sipOut();
  } else {
    form.innerHTML = seg + `<p class="hint">Enter each investment as a negative amount and today's value (or what you received) as a positive amount.</p>
      ${xflows.map((fl, i) => `<div class="row gap"><input type="date" data-i="${i}" data-k="date" value="${fl.date}" class="grow" aria-label="Date"><input type="number" inputmode="decimal" step="any" data-i="${i}" data-k="amount" value="${fl.amount}" class="grow" aria-label="Amount"><button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove row">✕</button></div>`).join('')}
      <button type="button" class="btn small ghost" data-addrow>+ Add row</button>`;
    flowOut();
  }
  form.oninput = form.onchange = e => {
    const s = e.target.dataset.s; if (s) { xsip[s] = Number(e.target.value) || 0; return sipOut(); }
    const i = e.target.dataset.i; if (i !== undefined) { xflows[i][e.target.dataset.k] = e.target.dataset.k === 'amount' ? Number(e.target.value) : e.target.value; flowOut(); }
  };
  form.onclick = e => {
    const m = e.target.closest('[data-xm]')?.dataset.xm; if (m) { xmode = m; return xirrUI(form, out); }
    if (e.target.dataset.rm !== undefined) { xflows.splice(Number(e.target.dataset.rm), 1); return xirrUI(form, out); }
    if (e.target.hasAttribute('data-addrow')) { xflows.push({ date: C.today(), amount: 0 }); xirrUI(form, out); }
  };
}
