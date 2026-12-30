import { get, save, load, track, countries } from './lib.mjs';
const wiki = async page => { const j = await get(`https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json`, { as: 'json' }); if (!j.parse) throw new Error('page missing'); return j.parse.wikitext['*']; };
const names = {}; for (const [k, c] of Object.entries(countries)) [c.name, c.official, ...c.alt.filter(a => a.length > 3)].forEach(n => names[n.toLowerCase()] ||= k);
Object.entries(countries).forEach(([k, c]) => names[c.name.toLowerCase()] = k);
Object.assign(names, { 'east timor': 'TLS', 'ivory coast': 'CIV', 'congo, democratic republic of the': 'COD', 'democratic republic of the congo': 'COD', 'congo, republic of the': 'COG', 'republic of the congo': 'COG', 'the gambia': 'GMB', 'gambia, the': 'GMB', 'the bahamas': 'BHS', 'bahamas, the': 'BHS', 'são tomé and príncipe': 'STP', 'sao tome and principe': 'STP', 'cape verde': 'CPV', 'turkey': 'TUR', 'türkiye': 'TUR', 'czech republic': 'CZE', 'federated states of micronesia': 'FSM', 'micronesia': 'FSM', 'eswatini': 'SWZ', 'kosovo': 'XKX', 'north macedonia': 'MKD', 'vatican city': 'VAT', 'palestine': 'PSE', 'taiwan': 'TWN', 'burma': 'MMR', 'myanmar': 'MMR', 'georgia (country)': 'GEO', 'georgia': 'GEO', 'china': 'CHN', "people's republic of china": 'CHN', 'macau': 'MAC', 'ireland': 'IRL', 'republic of ireland': 'IRL', 'guinea-bissau': 'GNB' });
export const isoOf = n => names[n.trim().toLowerCase()] || names[n.trim().toLowerCase().replace(/^the /, '')] || null;
const plain = s => s.replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/\{\{ill\|([^{}]*)\}\}/gi, (m, a) => { const p = a.split('|'); return (p.find(x => x.startsWith('lt=')) || p[0]).replace('lt=', ''); })
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{(?:nowrap|small|abbr)\|([^{}|]*)[^{}]*\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/'{2,}/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function parseElections(text, year) {
  const out = []; let month = null, carry = null, on = false;
  for (const line of text.split('\n')) {
    const h = line.match(/^==+\s*(.*?)\s*==+/);
    if (h) { const i = MON.indexOf(h[1]); on = i >= 0 || /unknown|undated|tba|no fixed|date not/i.test(h[1]); month = i >= 0 ? i + 1 : null; carry = null; continue; }
    if (!on || line[0] !== '*') continue;
    let body = line.replace(/^\*+\s*/, ''); const nested = line.startsWith('**');
    const dm = body.match(/^(\d{1,2})(?:\s*(?:[–-]|and|&ndash;)\s*(\d{1,2}))?\s+([A-Z][a-z]+)(?:\s*[–-]\s*\d{1,2}\s+[A-Z][a-z]+)?\s*:\s*/);
    let date = null;
    if (dm && MON.includes(dm[3])) { date = `${year}-${String(MON.indexOf(dm[3]) + 1).padStart(2, '0')}-${dm[1].padStart(2, '0')}`; body = body.slice(dm[0].length); carry = date; }
    else if (nested) date = carry; else carry = null;
    if (!body.trim()) continue;
    const c = body.match(/^\s*\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/); if (!c) continue;
    const country = (c[2] || c[1]).replace(/^Elections in (the )?/, '');
    const what = plain(body.slice(c[0].length)).replace(/^[\s,:–-]+/, ''); const page = body.slice(c[0].length).match(/\[\[([^\]|]+)/)?.[1];
    const ref = body.match(/<ref[^>/]*>[\s\S]*?url\s*=\s*(https?:\/\/[^\s|}]+)/)?.[1] || null;
    out.push({ date, month: date ? null : month, year, country, iso: isoOf(country), what: what || 'Election', wiki: page ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(page.replace(/ /g, '_')) : null, ref });
  }
  return out;
}
export function parseLeaders(text) {
  // Notes and references sit inside the cells and contain names of other people, so they go first.
  text = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '');
  for (let i = 0; i < 4; i++) text = text.replace(/\{\{efn\s*\|(?:[^{}]|\{\{[^{}]*\}\})*\}\}/gi, '');
  const out = {}; let iso = null;
  for (const row of text.split(/\n\|-/)) {
    const f = row.match(/\{\{flag(?:country|deco)?\|([^}|]+)/i);
    if (f) iso = isoOf(f[1]); else if (/scope="?row/.test(row)) iso = null; // rows without a flag continue the country above
    if (!iso) continue;
    const list = out[iso] ||= [];
    for (const cell of row.slice(f ? f.index : 0).split(/\n\s*\|/)) for (const m of cell.matchAll(/((?:\[\[[^\]]+\]\]|[^\[\]\n–|])+?)\s*(?:–|&ndash;)\s*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) {
      const role = plain(m[1].replace(/\{\{[a-z ]*$/i, '')).replace(/[{}|]/g, '').trim(), name = plain(m[3] || m[2]);
      if (role && !list.some(p => p.name === name && p.role === role)) list.push({ role, name, wiki: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(m[2].replace(/ /g, '_')), runs: /\{\{\s*(success|operational)/i.test(cell) });
    }
  }
  for (const k in out) { out[k] = out[k].slice(0, 6); if (!out[k].length) delete out[k]; }
  return out;
}
export async function collectPolitics(status) {
  const p = await load('politics.json', {}); const y = new Date().getUTCFullYear(); p.elections ||= {};
  await Promise.all([
    ...[y, y + 1].map(yr => track(status, 'elections:' + (yr === y ? 'this' : 'next'), async () => { const e = parseElections(await wiki(`${yr} national electoral calendar`), yr); if (e.length < 5) throw new Error('calendar could not be read'); p.elections[yr] = e; return e.length; })),
    track(status, 'leaders', async () => { const l = parseLeaders(await wiki('List of current heads of state and government')); if (Object.keys(l).length < 150) throw new Error('only ' + Object.keys(l).length + ' countries read'); p.leaders = l; return Object.keys(l).length; }),
    track(status, 'usdocs', async () => { const j = await get('https://www.federalregister.gov/api/v1/documents.json?per_page=20&conditions%5Btype%5D%5B%5D=PRESDOCU&order=newest&fields%5B%5D=title&fields%5B%5D=html_url&fields%5B%5D=publication_date&fields%5B%5D=subtype', { as: 'json' }); p.usdocs = j.results.map(r => ({ title: r.title, link: r.html_url, t: r.publication_date, type: r.subtype })); return p.usdocs.length; }),
  ]);
  for (const k of Object.keys(p.elections)) if (+k < y || +k > y + 1) delete p.elections[k];
  p.updated = new Date().toISOString(); await save('politics.json', p); console.log('politics:', Object.entries(p.elections).map(([k, v]) => k + ':' + v.length).join(' '), 'leaders', Object.keys(p.leaders || {}).length);
}
