import { get, save, load, csv, track, countries } from './lib.mjs';
const iso3of = Object.fromEntries(Object.entries(countries).map(([k, v]) => [v.iso2, k])); iso3of.EL = 'GRC'; iso3of.UK = 'GBR';
const day = d => d.toISOString().slice(0, 10);
const ago = n => day(new Date(Date.now() - n * 864e5));
const steps = s => s.filter((p, i) => i === 0 || i === s.length - 1 || p[1] !== s[i - 1][1]); // policy rates only need the days they changed

export function jsonStat(j) { // Eurostat's compact cube -> { geo: [[period, value]] }
  const dims = j.id, size = j.size, stride = size.map((_, i) => size.slice(i + 1).reduce((a, b) => a * b, 1));
  const g = dims.indexOf('geo'), t = dims.indexOf('time');
  size.forEach((s, i) => { if (i !== g && i !== t && s !== 1) throw new Error(`Eurostat sent ${s} values for ${dims[i]}`); });
  const out = {};
  for (const [geo, gi] of Object.entries(j.dimension.geo.category.index)) for (const [per, ti] of Object.entries(j.dimension.time.category.index)) {
    const v = j.value[gi * stride[g] + ti * stride[t]]; if (v != null) (out[geo] ||= []).push([per, v]);
  }
  Object.values(out).forEach(a => a.sort((x, y) => x[0].localeCompare(y[0]))); return out;
}

export async function collectMarkets(status) {
  const m = await load('markets.json', {}); m.rates ||= {}; m.series ||= {}; m.eu ||= {};
  const fred = (id, name, unit, days, link) => track(status, 'fred:' + id, async () => {
    const r = csv(await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${ago(days)}`)).filter(x => x[id] && x[id] !== '.').map(x => [x.observation_date, +x[id]]);
    if (!r.length) throw new Error('no rows'); m.series[id] = { name, unit, link: `https://fred.stlouisfed.org/series/${id}`, by: link, s: r }; return r.length;
  });
  const rate = (id, bank, iso, name, link, fn) => track(status, 'rate:' + id, async () => {
    const s = steps(await fn()); if (!s.length || s.some(p => !Number.isFinite(p[1]))) throw new Error('no usable rate');
    m.rates[id] = { bank, iso, name, link, s, checked: new Date().toISOString() }; return s.length;
  });
  const eu = (id, name, set, q, n) => track(status, 'eurostat:' + id, async () => {
    const j = await get(`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${set}?format=JSON&${q}&lastTimePeriod=${n}`, { as: 'json' });
    const raw = jsonStat(j), s = {}; for (const [g, a] of Object.entries(raw)) { const k = iso3of[g] || ({ EU27_2020: 'EU', EA: 'EA', EA20: 'EA20', EA21: 'EA21' })[g]; if (k) s[k] = a; }
    if (!Object.keys(s).length) throw new Error('no countries'); m.eu[id] = { name, link: `https://ec.europa.eu/eurostat/databrowser/view/${set}/default/table?lang=en`, updated: j.updated, s }; return Object.keys(s).length;
  });
  await Promise.all([
    track(status, 'fx', async () => {
      const j = await get(`https://api.frankfurter.dev/v1/${ago(730)}..?base=EUR`, { as: 'json' });
      const dates = Object.keys(j.rates).sort(), cur = Object.keys(j.rates[dates.at(-1)]);
      m.fx = { base: 'EUR', dates, r: Object.fromEntries(cur.map(c => [c, dates.map(d => j.rates[d][c] ?? null)])) }; return cur.length;
    }),
    fred('DCOILBRENTEU', 'Brent crude oil', 'usd/barrel', 760, 'US Energy Information Administration'),
    fred('DHHNGSP', 'Natural gas, Henry Hub', 'usd/MMBtu', 760, 'US Energy Information Administration'),
    fred('DGS10', 'US government bond yield, 10 years', '%', 760, 'US Federal Reserve Board'),
    fred('DGS2', 'US government bond yield, 2 years', '%', 760, 'US Federal Reserve Board'),
    fred('UNRATE', 'US unemployment', '%', 1900, 'US Bureau of Labor Statistics'),
    fred('CPIAUCNS', 'US consumer prices', 'index', 2300, 'US Bureau of Labor Statistics'),
    track(status, 'debt', async () => {
      const j = await get('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?fields=record_date,tot_pub_debt_out_amt&sort=-record_date&page%5Bsize%5D=520', { as: 'json' });
      m.usdebt = { link: 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/', s: j.data.map(d => [d.record_date, Math.round(+d.tot_pub_debt_out_amt)]).reverse() }; return j.data.length;
    }),
    track(status, 'btc', async () => {
      const j = await get('https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily', { as: 'json' });
      const by = {}; j.prices.forEach(([t, p]) => by[day(new Date(t))] = Math.round(p)); m.btc = { link: 'https://www.coingecko.com/en/coins/bitcoin', s: Object.entries(by), at: new Date(j.prices.at(-1)[0]).toISOString() }; return j.prices.length;
    }),
    track(status, 'yields', async () => {
      const cs = { DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', SE: 'SEK', NL: 'EUR', GR: 'EUR', PT: 'EUR' }, s = {};
      const rows = csv(await get(`https://data-api.ecb.europa.eu/service/data/IRS/M.${Object.keys(cs).join('+')}.L.L40.CI.0000.${[...new Set(Object.values(cs))].join('+')}.N.Z?lastNObservations=25&format=csvdata&detail=dataonly`));
      rows.forEach(r => { if (cs[r.REF_AREA] === r.CURRENCY_TRANS && r.OBS_VALUE) (s[iso3of[r.REF_AREA]] ||= []).push([r.TIME_PERIOD, +r.OBS_VALUE]); });
      if (!Object.keys(s).length) throw new Error('no rows'); m.yields = { link: 'https://data.ecb.europa.eu/data/datasets/IRS', s }; return Object.keys(s).length;
    }),
    rate('ecb', 'European Central Bank', 'EA', 'Deposit facility rate', 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html', async () => csv(await get('https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?startPeriod=2021-01-01&format=csvdata&detail=dataonly')).map(r => [r.TIME_PERIOD, +r.OBS_VALUE])),
    rate('fed', 'US Federal Reserve', 'USA', 'Top of target range', 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm', async () => csv(await get('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU&cosd=2021-01-01')).filter(r => r.DFEDTARU && r.DFEDTARU !== '.').map(r => [r.observation_date, +r.DFEDTARU])),
    rate('boe', 'Bank of England', 'GBR', 'Bank Rate', 'https://www.bankofengland.co.uk/monetary-policy/the-interest-rate-bank-rate', async () => csv(await get('https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/2021&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y')).map(r => [day(new Date(r.DATE + ' UTC')), +r.IUDBEDR])),
    rate('nbp', 'National Bank of Poland', 'POL', 'Reference rate', 'https://nbp.pl/en/monetary-policy/mpc-decisions/interest-rates/', async () => {
      const x = await get('https://static.nbp.pl/dane/stopy/stopy_procentowe_archiwum.xml');
      const s = [...x.matchAll(/<pozycje[^>]*obowiazuje_od="([\d-]+)"[^>]*>([\s\S]*?)<\/pozycje>/g)].map(b => [b[1], +(b[2].match(/id="ref"[^>]*oprocentowanie="([\d,]+)"/)?.[1] || 'x').replace(',', '.')]).filter(p => p[0] >= '2020-05' && Number.isFinite(p[1]));
      const now = await get('https://static.nbp.pl/dane/stopy/stopy_procentowe.xml'); const c = now.match(/id="ref"[\s\S]*?oprocentowanie="([\d,]+)"[\s\S]*?obowiazuje_od="([\d-]+)"/);
      if (!c) throw new Error('current rate missing'); s.push([c[2], +c[1].replace(',', '.')], [day(new Date()), +c[1].replace(',', '.')]); return s.sort((a, b) => a[0].localeCompare(b[0]));
    }),
    rate('boc', 'Bank of Canada', 'CAN', 'Target for the overnight rate', 'https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/', async () => (await get('https://www.bankofcanada.ca/valet/observations/V39079/json?start_date=2021-01-01', { as: 'json' })).observations.filter(o => o.V39079?.v).map(o => [o.d, +o.V39079.v])),
    rate('riks', 'Sveriges Riksbank', 'SWE', 'Policy rate', 'https://www.riksbank.se/en-gb/monetary-policy/what-is-monetary-policy/the-policy-rate/', async () => (await get(`https://api.riksbank.se/swea/v1/Observations/SECBREPOEFF/2021-01-01/${day(new Date())}`, { as: 'json' })).map(o => [o.date, o.value])),
    rate('norges', 'Norges Bank', 'NOR', 'Policy rate', 'https://www.norges-bank.no/en/topics/Monetary-policy/Policy-rate/', async () => { const t = await get('https://data.norges-bank.no/api/data/IR/B.KPRA.SD.R?startPeriod=2021-01-01&format=csv&locale=en'); return csv(t.replace(/;/g, ',')).map(r => [r.TIME_PERIOD, +r.OBS_VALUE]); }),
    rate('rba', 'Reserve Bank of Australia', 'AUS', 'Cash rate target', 'https://www.rba.gov.au/statistics/cash-rate/', async () => { const t = await get('https://www.rba.gov.au/statistics/tables/csv/f1-data.csv'); return t.split('\n').map(l => l.split(',')).filter(c => /^\d\d-\w{3}-\d{4}$/.test(c[0]) && c[1]).map(c => [day(new Date(c[0].replace(/-/g, ' ') + ' UTC')), +c[1]]).filter(p => p[0] >= '2021'); }),
    eu('hicp', 'Inflation, yearly rate', 'prc_hicp_minr', 'unit=RCH_A&coicop18=TOTAL', 25),
    eu('une', 'Unemployment', 'une_rt_m', 'age=TOTAL&sex=T&s_adj=SA&unit=PC_ACT', 25),
    eu('gdpq', 'Economic growth against the same quarter a year earlier', 'namq_10_gdp', 'unit=CLV_PCH_SM&s_adj=SCA&na_item=B1GQ', 12),
    eu('gdebt', 'Government debt', 'gov_10q_ggdebt', 'unit=PC_GDP&sector=S13&na_item=GD', 12),
  ]);
  const cpi = m.series.CPIAUCNS?.s; // turn the price index into the yearly rate people quote
  if (cpi) { const by = Object.fromEntries(cpi); m.uscpi = { link: 'https://fred.stlouisfed.org/series/CPIAUCNS', s: cpi.map(([d, v]) => { const p = by[(+d.slice(0, 4) - 1) + d.slice(4)]; return p ? [d.slice(0, 7), +((v / p - 1) * 100).toFixed(1)] : null; }).filter(Boolean) }; }
  m.updated = new Date().toISOString(); await save('markets.json', m); console.log('markets:', Object.keys(m.rates).join(' '), Object.keys(m.series).length);
}
