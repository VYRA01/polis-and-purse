export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const url = u => /^https?:\/\//.test(u || '') ? esc(u) : '#/';
const nf = (v, o) => new Intl.NumberFormat('en-GB', o).format(v);
export function compact(v) { const a = Math.abs(v); for (const [n, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (a >= n) return nf(v / n, { maximumSignificantDigits: 3 }) + ' ' + w; return nf(v, { maximumFractionDigits: a < 10 && v % 1 ? 1 : 0 }); }
export function fmt(v, unit, short) {
  if (v == null) return 'no data'; if (typeof v === 'string') return v;
  const d = n => nf(v, { minimumFractionDigits: n, maximumFractionDigits: n }).replace(/^-(0(\.0+)?)$/, '$1').replace('-', '−');
  switch (unit) {
    case 'usd': return (v < 0 ? '−' : '') + '$' + compact(Math.abs(v)); case 'pct': case '%': return d(1) + '%'; case 'pctgdp': return d(1) + (short ? '%' : '% of GDP');
    case 'idx1': return d(2); case 'rate': return d(2) + '%'; case 'score100': return d(Math.abs(v % 1) < .05 ? 0 : 1); case 'dec': return d(2); case 'years': return d(1) + (short ? '' : ' years'); case 'tonnes': return d(1) + (short ? ' t' : ' tonnes');
    case 'usd2': return '$' + d(2); case 'fx': return d(v >= 100 ? 1 : v >= 10 ? 2 : 4); default: return compact(v).replace('-', '−');
  }
}
const tip = document.getElementById('tip');
export function showTip(html, x, y) { tip.innerHTML = html; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(x + 14, innerWidth - r.width - 6)) + 'px'; tip.style.top = (y + 18 + r.height > innerHeight ? y - r.height - 12 : y + 18) + 'px'; }
export const hideTip = () => tip.hidden = true;
addEventListener('scroll', hideTip, { passive: true });

export function spark(pts, step = false, w = 92, h = 26) {
  if (!pts || pts.length < 3) return ''; const v = pts.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v), s = hi - lo || 1;
  const x0 = toX(pts[0][0]), x1 = toX(pts.at(-1)[0]); let P = v.map((y, i) => [(toX(pts[i][0]) - x0) / (x1 - x0 || 1) * (w - 6), 3 + (1 - (y - lo) / s) * (h - 6)]); const e = P.at(-1);
  if (step) P = P.flatMap((p, i) => i ? [[p[0], P[i - 1][1]], p] : [p]);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${P.map(p => p.map(n => n.toFixed(1)).join()).join(' ')}" fill="none" stroke="var(--soft)" stroke-width="1.5" stroke-linejoin="round"/><circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="3" fill="var(--s1)"/></svg>`;
}
// Dates may be '2026', '2026-11', '2026-Q3' or '2026-11-05'.
export const toX = d => { d = String(d); const q = d.match(/^(\d{4})-Q(\d)$/); if (q) return +q[1] + (q[2] - 1) / 4; const [y, m = 1, day = 1] = d.split('-').map(Number); return y + (m - 1) / 12 + (day - 1) / 365; };
export const dLabel = d => { d = String(d); const p = d.split('-'); if (p.length === 1) return d; if (p[1][0] === 'Q') return `${['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][p[1][1] - 1]} ${p[0]}`; return new Date(Date.UTC(p[0], p[1] - 1, p[2] || 1)).toLocaleDateString('en-GB', { day: p[2] ? 'numeric' : undefined, month: 'short', year: 'numeric', timeZone: 'UTC' }); };
const ticks = (lo, hi, n = 4) => { const s0 = (hi - lo) / n || 1, m = 10 ** Math.floor(Math.log10(s0)), s = [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= s0 * .9) || m * 10, o = []; for (let t = Math.floor(lo / s) * s; t < hi + s * .999; t += s) o.push(+t.toPrecision(10)); return o; };

let live = []; // charts on screen, redrawn when their width changes
export const resetCharts = () => { live.forEach(o => o.disconnect()); live = []; };
export function line(el, series, unit, { step = false, h = 230, title = '' } = {}) {
  series = series.filter(s => s.pts?.length); if (!series.length) { el.innerHTML = '<p class="empty">No figures published for this.</p>'; return; }
  const all = series.flatMap(s => s.pts), xs = all.map(p => toX(p[0])), vs = all.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs); let lo = Math.min(...vs), hi = Math.max(...vs); if (lo > 0 && lo < hi * .45) lo = 0; if (lo === hi) { lo -= 1; hi += 1; }
  const T = ticks(lo, hi); lo = T[0]; hi = T.at(-1);
  el.className = 'chart'; let W = 0;
  const draw = () => {
    const w = el.clientWidth; if (!w || w === W) return; W = w;
    const lab = T.map(t => fmt(t, unit, true)), L = Math.min(104, Math.max(...lab.map(s => s.length)) * 6.6 + 10), R = 14, B = 24, top = 10;
    const X = x => L + (x - x0) / (x1 - x0 || 1) * (w - L - R), Y = v => top + (1 - (v - lo) / (hi - lo)) * (h - top - B);
    const yrs = []; const span = x1 - x0, n = Math.max(2, Math.floor((w - L) / 70)), st = [1, 2, 5, 10, 20].find(s => span / s <= n) || 50; for (let y = Math.ceil(x0 / st) * st; y <= x1 + .001; y += st) yrs.push(y);
    let g = T.map((t, i) => `<line x1="${L}" x2="${w - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t === 0 ? 'var(--soft)' : 'var(--line)'}"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${lab[i]}</text>`).join('');
    g += yrs.map(y => `<text x="${X(y)}" y="${h - 5}" text-anchor="${X(y) > w - 30 ? 'end' : X(y) < L + 14 ? 'start' : 'middle'}">${y}</text>`).join('');
    g += series.map(s => { const P = s.pts.map(p => [X(toX(p[0])), Y(p[1])]); let d = `M${P[0].map(n => n.toFixed(1))}`; for (let i = 1; i < P.length; i++) d += step ? `H${P[i][0].toFixed(1)}V${P[i][1].toFixed(1)}` : `L${P[i].map(n => n.toFixed(1))}`; const e = P.at(-1); return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="6 4"' : ''}/><circle cx="${e[0]}" cy="${e[1]}" r="4" fill="${s.color}" stroke="var(--bg)" stroke-width="2"/>`; }).join('');
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" height="${h}" role="img" aria-label="${esc(title || series.map(s => s.name).join(', '))}: line chart, ${dLabel(all[0][0])} to ${dLabel(series[0].pts.at(-1)[0])}">${g}<line class="c" y1="${top}" y2="${h - B}" stroke="var(--soft)" visibility="hidden"/></svg>`;
    const svg = el.firstChild, c = svg.querySelector('.c');
    svg.onpointermove = e => {
      const b = svg.getBoundingClientRect(), xv = x0 + (e.clientX - b.left - L) / (w - L - R) * (x1 - x0);
      const near = series.map(s => { let k = 0; if (step) { s.pts.forEach((p, i) => { if (toX(p[0]) <= xv) k = i; }); } else s.pts.forEach((p, i) => { if (Math.abs(toX(p[0]) - xv) < Math.abs(toX(s.pts[k][0]) - xv)) k = i; }); return { s, p: s.pts[k] }; });
      const x = step ? Math.min(w - R, Math.max(L, e.clientX - b.left)) : X(toX(near[0].p[0])); c.setAttribute('x1', x); c.setAttribute('x2', x); c.setAttribute('visibility', 'visible');
      const same = near.every(q => q.p[0] === near[0].p[0]);
      showTip(`<b>${step ? 'From ' : ''}${same ? dLabel(near[0].p[0]) : ''}</b>` + near.map(q => `<div><i style="background:${q.s.color}"></i>${esc(q.s.name)}: <b>${fmt(q.p[1], unit)}</b>${same ? '' : ' (' + dLabel(q.p[0]) + ')'}</div>`).join(''), e.clientX, e.clientY);
    };
    svg.onpointerleave = () => { hideTip(); c.setAttribute('visibility', 'hidden'); };
  };
  draw(); const o = new ResizeObserver(draw); o.observe(el); live.push(o);
}
export const legend = series => `<div class="legend">${series.map(s => `<span><i class="ln" style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
export const tableOf = (series, unit) => { const ds = [...new Set(series.flatMap(s => s.pts.map(p => p[0])))].sort().reverse(), m = series.map(s => Object.fromEntries(s.pts)); return `<details><summary>Show as table</summary><div class="scroll"><table><thead><tr><th>Date</th>${series.map(s => `<th class="n">${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${ds.slice(0, 400).map(d => `<tr><th>${dLabel(d)}</th>${m.map(o => `<td class="n">${o[d] == null ? '–' : fmt(o[d], unit)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`; };

// Colour classes for a map. Signed figures split at zero, government types keep their own four steps.
export const REGIMES = [['Closed autocracy', 'q0'], ['Electoral autocracy', 'q2'], ['Electoral democracy', 'q4'], ['Liberal democracy', 'q5']];
const SIGNED = new Set(['growth', 'account', 'popgrowth', 'migration']);
export function scale(ind, vals) {
  if (ind.unit === 'cat') { const m = Object.fromEntries(REGIMES); return { color: v => m[v] ? `var(--${m[v]})` : 'var(--none)', keys: REGIMES.map(([n, c]) => [n, `var(--${c})`]) }; }
  const s = vals.filter(Number.isFinite).sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))], f = v => fmt(v, ind.unit, true); if (!s.length) return { color: () => 'var(--none)', keys: [] };
  if (SIGNED.has(ind.id)) {
    const neg = s.filter(v => v < 0), pos = s.filter(v => v >= 0), a = neg.length ? neg[neg.length >> 1] : -1, b = pos.length ? pos[pos.length >> 1] : 1;
    return { color: v => `var(--${v < a ? 'n2' : v < 0 ? 'n1' : v < b ? 'p1' : 'p2'})`, keys: [[`below ${f(a)}`, 'var(--n2)'], [`${f(a)} to 0`, 'var(--n1)'], [`0 to ${f(b)}`, 'var(--p1)'], [`above ${f(b)}`, 'var(--p2)']] };
  }
  const cut = [...new Set([1, 2, 3, 4, 5].map(i => q(i / 6)))].filter(c => c > s[0]); const col = i => `var(--q${Math.round(i * 5 / Math.max(1, cut.length))})`;
  return { color: v => col(cut.filter(c => v >= c).length), keys: [...cut, null].map((c, i) => [i === 0 ? `below ${f(c ?? s.at(-1))}` : c === null ? `${f(cut.at(-1))} or more` : `${f(cut[i - 1])} to ${f(c)}`, col(i)]) };
}
export function mapSvg(map, get, ind, names, on) {
  const vals = {}; for (const s of [...map.shapes, ...map.dots]) if (s.id) vals[s.id] = get(s.id); const sc = scale(ind, Object.values(vals));
  const at = (id, name) => id && names[id] ? `data-c="${id}" class="${id === on ? 'on' : ''}" style="fill:${vals[id] == null ? 'var(--none)' : sc.color(vals[id])}"` : `class="x" data-n="${esc(name)}" style="fill:var(--none)"`;
  return `<svg class="map" viewBox="0 0 ${map.w} ${map.h}" role="img" aria-label="World map: ${esc(ind.name)}">${map.shapes.map(s => `<path d="${s.d}" ${at(s.id, s.name)}/>`).join('')}${map.dots.map(s => `<circle cx="${s.x}" cy="${s.y}" r="3.4" ${at(s.id, '')}/>`).join('')}</svg><div class="legend">${sc.keys.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}<span><i style="background:var(--none)"></i>No data</span></div>`;
}
