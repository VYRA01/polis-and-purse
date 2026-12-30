// Compares what the site shows with separate, narrower queries to each source. Run: node test/live.mjs
import { load, get } from '../collect/lib.mjs';
const w = await load('world.json'), m = await load('markets.json'), j = u => get(u, { as: 'json' }); let bad = 0;
const eq = (n, a, b, tol = .001) => { const ok = Math.abs(a - b) <= Math.abs(b) * tol + 1e-9; if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', n, a, b); };
const wb = { gdp: 'NY.GDP.MKTP.CD', inflation: 'FP.CPI.TOTL.ZG', unemployment: 'SL.UEM.TOTL.ZS', life: 'SP.DYN.LE00.IN', gini: 'SI.POV.GINI' };
await Promise.all([
  ...Object.entries(wb).flatMap(([id, c]) => ['POL', 'KEN', 'BRA'].map(async k => { const r = (await j(`https://api.worldbank.org/v2/country/${k}/indicator/${c}?format=json&mrnev=1`))[1][0]; eq(`${id} ${k} ${r.date}`, w.latest[k][id][0], r.value); if (+r.date !== w.latest[k][id][1]) { bad++; console.log('BAD  year', id, k); } })),
  ...['PL', 'DE', 'ES'].flatMap(g => [['hicp', 'prc_hicp_minr?unit=RCH_A&coicop18=TOTAL'], ['une', 'une_rt_m?age=TOTAL&sex=T&s_adj=SA&unit=PC_ACT']].map(async ([id, q]) => { const r = await j(`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${q}&format=JSON&geo=${g}&lastTimePeriod=1`), k = { PL: 'POL', DE: 'DEU', ES: 'ESP' }[g], v = Object.values(r.value)[0]; if (v != null) eq(`${id} ${k}`, m.eu[id].s[k].at(-1)[1], v); })),
  (async () => { const r = await j('https://api.nbp.pl/api/exchangerates/rates/A/EUR?format=json'); eq('euro in zloty, ECB against NBP', m.fx.r.PLN.at(-1), r.rates[0].mid, .01); })(),
  (async () => { const r = await j('https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0'), d = r.Results.series[0].data, a = d[0], b = d.find(x => +x.year === a.year - 1 && x.period === a.period); eq('US inflation, FRED against BLS', m.uscpi.s.at(-1)[1], +((a.value / b.value - 1) * 100).toFixed(1)); })(),
  (async () => { const r = await j('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json'); eq('Fed target', m.rates.fed.s.at(-1)[1], r.refRates[0].targetRateTo); })(),
]);
console.log(bad ? bad + ' differences' : 'everything matches'); process.exit(bad ? 1 : 0);
