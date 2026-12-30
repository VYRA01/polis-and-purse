// One-time build of things that rarely change: country list, map shapes, fonts.
import { writeFile, copyFile, mkdir } from 'node:fs/promises';
import { FEEDS } from './feeds.mjs';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { geoNaturalEarth1, geoEquirectangular, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
const require = createRequire(import.meta.url);
const all = require('world-countries');
const topo = require('world-atlas/countries-110m.json');
const topo50 = require('world-atlas/countries-50m.json');
await mkdir('public/data', { recursive: true });
await mkdir('public/fonts', { recursive: true });

const countries = {};
for (const c of all) {
  countries[c.cca3] = {
    name: c.name.common, official: c.name.official, iso2: c.cca2, num: c.ccn3, flag: c.flag,
    capital: c.capital?.[0] || '', region: c.region, sub: c.subregion, area: c.area, latlng: c.latlng,
    languages: Object.values(c.languages || {}), borders: c.borders,
    currency: Object.entries(c.currencies || {}).map(([k, v]) => `${v.name} (${k})`),
    cur: Object.keys(c.currencies || {})[0] || '',
    demonym: c.demonyms?.eng?.m || '', un: !!c.unMember, alt: c.altSpellings,
  };
}
countries.UNK && (countries.XKX = { ...countries.UNK, iso2: 'XK' }, delete countries.UNK);
await writeFile('collect/countries.json', JSON.stringify(countries));

const W = 960, H = 470;
const byNum = Object.fromEntries(Object.entries(countries).map(([k, v]) => [v.num, k]));
const fc = feature(topo, topo.objects.countries);
fc.features = fc.features.filter(f => f.id !== '010');
const proj = geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], fc);
const path = geoPath(proj).digits(1);
const nameToIso = { Kosovo: 'XKX' };
const shapes = fc.features.map(f => ({ id: byNum[f.id] || nameToIso[f.properties.name] || null, name: f.properties.name, d: path(f) }));
// Small states missing from the coarse map become dots so they can still be read and clicked.
const have = new Set(shapes.map(s => s.id));
const dots = feature(topo50, topo50.objects.countries).features
  .map(f => ({ id: byNum[f.id], c: f })).filter(x => x.id && !have.has(x.id) && countries[x.id].un)
  .map(x => { const p = path.centroid(x.c); return { id: x.id, x: +p[0].toFixed(1), y: +p[1].toFixed(1) }; });
await writeFile('public/data/map.json', JSON.stringify({ w: W, h: H, shapes, dots }));
// The globe: outlines to draw, plus a raster that says which country owns each point.
// The raster is made here because browsers may add noise when a page reads its own canvas back.
const GW = 4096, GH = 2048, flat = geoPath(geoEquirectangular().translate([1800, 900]).scale(1800 / Math.PI).precision(0.5)).digits(1);
const g50 = feature(topo50, topo50.objects.countries).features.map(f => ({ id: byNum[f.id] || nameToIso[f.properties.name] || null, name: f.properties.name, d: flat(f) || '' })).filter(x => x.d);
const ids = new Uint8Array(GW * GH);
g50.forEach((c, n) => {
  const rows = new Map();
  for (const ring of c.d.split('M').slice(1)) {
    const p = ring.replace('Z', '').split('L').map(q => q.split(',').map(v => v / 3600 * GW));
    p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[1] === b[1]) return; const [t, u] = a[1] < b[1] ? [a, b] : [b, a]; for (let y = Math.ceil(t[1] - 0.5); y < u[1] - 0.5; y++) { const x = t[0] + (y + 0.5 - t[1]) / (u[1] - t[1]) * (u[0] - t[0]); rows.has(y) ? rows.get(y).push(x) : rows.set(y, [x]); } });
  }
  for (const [y, xs] of rows) { if (y < 0 || y >= GH) continue; xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) ids.fill(n + 1, y * GW + Math.max(0, Math.round(xs[i])), y * GW + Math.min(GW, Math.round(xs[i + 1]))); }
});
if (g50.length > 254) throw new Error('too many shapes for one byte');
const runs = []; for (let i = 0; i < ids.length;) { let j = i + 1; while (j < ids.length && ids[j] === ids[i] && j - i < 65535) j++; runs.push(ids[i], (j - i) & 255, (j - i) >> 8); i = j; }
await writeFile('public/data/globe.bin', Uint8Array.from(runs));
await writeFile('public/data/globe.json', JSON.stringify({ w: GW, h: GH, shapes: g50 }));
await mkdir('public/vendor', { recursive: true });
await build({ entryPoints: ['collect/three-entry.mjs'], bundle: true, minify: true, format: 'esm', outfile: 'public/vendor/three.js', legalComments: 'none' });
await copyFile('node_modules/three/LICENSE', 'public/vendor/three-LICENSE.txt');
for (const s of ['latin', 'latin-ext']) await copyFile(`node_modules/@fontsource-variable/archivo/files/archivo-${s}-standard-normal.woff2`, `public/fonts/archivo-${s}.woff2`);
await writeFile('public/data/feeds.json', JSON.stringify(FEEDS.map(({ url, topic, ...f }) => f)));
console.log('countries', Object.keys(countries).length, 'shapes', shapes.length, 'unmatched', shapes.filter(s => !s.id).map(s => s.name), 'dots', dots.length);
