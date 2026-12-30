import { get, save, load, csv, pool, track, countries, sig } from './lib.mjs';
import { INDICATORS } from './indicators.mjs';
const FROM = 1990;
export async function collectWorld(status) {
  // The running year is left out: a half-finished year would look like a sudden fall.
  const to = new Date().getUTCFullYear(), all = {};
  await pool(INDICATORS, 5, ind => track(status, 'ind:' + ind.id, async () => {
    const data = {}; let world = {}, updated = null;
    if (ind.src === 'worldbank') {
      const j = await get(`https://api.worldbank.org/v2/country/all/indicator/${ind.code}?format=json&date=${FROM}:${to}&per_page=20000`, { as: 'json' });
      if (!Array.isArray(j[1])) throw new Error('no data returned'); if (j[0].pages > 1) throw new Error('more than one page'); updated = j[0].lastupdated;
      for (const r of j[1]) { if (r.value === null || +r.date >= to) continue; if (r.countryiso3code === 'WLD') world[r.date] = sig(r.value); else if (countries[r.countryiso3code]) (data[r.countryiso3code] ||= {})[r.date] = sig(r.value); }
    } else {
      const rows = csv(await get(`https://ourworldindata.org/grapher/${ind.code}.csv?csvType=full&useColumnShortNames=true`)); if (!rows.length) throw new Error('no rows');
      const col = ind.col && ind.col in rows[0] ? ind.col : Object.keys(rows[0]).find(k => !['entity', 'code', 'year', 'owid_region'].includes(k));
      for (const r of rows) { if (+r.year < FROM || +r.year >= to || r[col] === '' || r[col] == null) continue; const v = ind.unit === 'cat' ? r[col] : sig(+r[col]); if (ind.unit !== 'cat' && !Number.isFinite(v)) continue; const k = r.code === 'OWID_KOS' ? 'XKX' : r.code; if (k === 'OWID_WRL') world[r.year] = v; else if (countries[k]) (data[k] ||= {})[r.year] = v; }
    }
    if (Object.keys(data).length < 20) throw new Error('too few countries');
    const link = ind.src === 'worldbank' ? `https://data.worldbank.org/indicator/${ind.code}` : `https://ourworldindata.org/grapher/${ind.code}`;
    all[ind.id] = { ...ind, link, updated, data, world }; await save(`ind/${ind.id}.json`, all[ind.id]); return Object.keys(data).length;
  }));
  for (const i of INDICATORS) all[i.id] ||= await load(`ind/${i.id}.json`);
  // One small file with the newest value for every country, ranked among countries measured in the last five years of that series.
  const latest = {}, meta = [];
  for (const { id } of INDICATORS) {
    const d = all[id]; if (!d) continue; let maxY = 0; for (const s of Object.values(d.data)) for (const y in s) if (+y > maxY) maxY = +y;
    const rows = Object.entries(d.data).map(([k, s]) => { const y = Math.max(...Object.keys(s).map(Number)); return [k, s[y], y]; });
    const ranked = d.unit === 'cat' ? [] : rows.filter(r => r[2] > maxY - 5 && countries[r[0]].un).sort((a, b) => b[1] - a[1]); const pos = {}; ranked.forEach((r, i) => pos[r[0]] = ranked.findIndex(x => x[1] === r[1]) + 1);
    rows.forEach(([k, v, y]) => { (latest[k] ||= {})[id] = pos[k] ? [v, y, pos[k]] : [v, y]; });
    const { data, world, ...m } = d; meta.push({ ...m, maxY, ranked: ranked.length });
  }
  const list = Object.fromEntries(Object.entries(countries).filter(([k, c]) => c.un || (latest[k] && Object.keys(latest[k]).length > 8) || ['TWN', 'PSE', 'XKX', 'VAT'].includes(k)).map(([k, { alt, num, ...c }]) => [k, c]));
  await save('world.json', { updated: new Date().toISOString(), indicators: meta, countries: list, latest });
  for (const k of Object.keys(list)) await save(`country/${k}.json`, Object.fromEntries(INDICATORS.filter(i => all[i.id]?.data[k]).map(i => [i.id, all[i.id].data[k]])));
  console.log('world:', meta.length, 'indicators', Object.keys(list).length, 'countries');
}
