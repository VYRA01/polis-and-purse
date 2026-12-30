import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
export const DATA = new URL('../public/data/', import.meta.url).pathname;
const UA = 'PolisAndPurse/1.0 (public data reader)';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function get(url, { as = 'text', tries = 3, timeout = 45000 } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      // FRED drops connections from unfamiliar agent names, so it gets the runtime's own default.
      const r = await fetch(url, { headers: url.includes('stlouisfed') ? { 'user-agent': 'curl/8.7.1' } : { 'user-agent': UA }, signal: AbortSignal.timeout(timeout) });
      if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.final = r.status < 500 && r.status !== 429; throw e; }
      return as === 'json' ? await r.json() : await r.text();
    } catch (e) { err = e; if (e.final) break; await sleep(1200 * (i + 1)); }
  }
  throw err;
}
export async function save(name, obj) {
  const p = DATA + name; await mkdir(dirname(p), { recursive: true });
  await writeFile(p + '.tmp', JSON.stringify(obj)); await rename(p + '.tmp', p);
}
export async function load(name, fallback = null) { try { return JSON.parse(await readFile(DATA + name, 'utf8')); } catch { return fallback; } }
export const countries = JSON.parse(await readFile(new URL('./countries.json', import.meta.url), 'utf8'));
export async function pool(items, n, fn) { const q = [...items.entries()], out = []; await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const [i, x] = q.shift(); out[i] = await fn(x, i); } })); return out; }
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é', pound: '£', euro: '€' };
export const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => { try { return e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m; } catch { return m; } });
export const clean = s => decode(decode((s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
export const csv = t => { const rows = []; let r = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else if (ch === '\n') { r.push(c.replace(/\r$/, '')); rows.push(r); r = []; c = ''; } else c += ch; } if (c || r.length) { r.push(c); rows.push(r); } const h = rows.shift().map(x => x.replace(/^\ufeff/, '').trim()); return rows.filter(x => x.length > 1).map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
export const sig = v => v === null ? null : Math.abs(v) >= 1000 ? Math.round(v) : +v.toPrecision(5);

// Every source reports here, so the site can show honestly what is fresh and what failed.
export async function track(status, id, fn) {
  const t = new Date().toISOString();
  try { const n = await fn(); status[id] = { ok: true, checked: t, good: t, n: n ?? null }; }
  catch (e) { status[id] = { ...(status[id] || {}), ok: false, checked: t, error: String(e.message || e).slice(0, 120) }; console.warn('  !', id, e.message); }
}
