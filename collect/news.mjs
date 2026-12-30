import { get, save, load, clean, decode, pool, track, countries } from './lib.mjs';
import { FEEDS } from './feeds.mjs';

export function parseFeed(xml) {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || [];
  const pick = (b, ...tags) => { for (const t of tags) { const m = b.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`)); if (m) return m[1]; } return ''; };
  return blocks.map(b => {
    let link = clean(pick(b, 'link')) || decode((b.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || b.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '');
    if (!/^https?:\/\//.test(link)) link = clean(pick(b, 'guid'));
    const d = new Date(clean(pick(b, 'pubDate', 'dc:date', 'published', 'updated')));
    return { title: clean(pick(b, 'title')), link, t: isNaN(d) ? null : d.toISOString(), hint: clean(pick(b, 'description', 'summary')).slice(0, 400) };
  }).filter(x => x.title && /^https?:\/\//.test(x.link));
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EXTRA = {
  USA: ['US', 'U.S.', 'America', 'American', 'Americans', 'Trump', 'White House', 'Congress', 'Pentagon', 'Washington', 'Federal Reserve', 'the Fed'],
  GBR: ['UK', 'U.K.', 'Britain', 'British', 'England', 'Scotland', 'Scottish', 'Wales', 'Downing Street', 'Westminster', 'Bank of England'],
  RUS: ['Kremlin', 'Putin', 'Moscow'], CHN: ['Beijing', 'Xi Jinping'], UKR: ['Kyiv', 'Zelensky', 'Zelenskyy'], DEU: ['Berlin', 'Bundestag'], FRA: ['Paris', 'Macron'],
  PSE: ['Gaza', 'West Bank', 'Palestinian', 'Palestinians', 'Hamas'], KOR: ['South Korea', 'South Korean', 'Seoul'], PRK: ['North Korea', 'North Korean', 'Pyongyang'],
  TUR: ['Turkey', 'Turkish', 'Türkiye', 'Ankara', 'Erdogan'], CZE: ['Czech'], COD: ['DR Congo', 'DRC', 'Congolese', 'Kinshasa'], COG: ['Congo-Brazzaville'], CIV: ['Ivory Coast', 'Ivorian'],
  IND: ['Delhi', 'Modi'], JPN: ['Tokyo'], ARE: ['UAE', 'Dubai', 'Emirati', 'Abu Dhabi'], SAU: ['Saudi', 'Riyadh'], NLD: ['Dutch'], HUN: ['Budapest'], POL: ['Sejm', 'Tusk', 'Warsaw'], ISR: ['Netanyahu', 'Israeli'], MMR: ['Burma'], CPV: ['Cape Verde'], VNM: ['Hanoi'],
};
const SKIP = new Set(['Georgia', 'Jordan', 'Chad', 'Guinea', 'Niger', 'Congo', 'American', 'Dominican', 'Mali', 'Georgian']); // also people, places or parts of other names
const rules = Object.entries(countries).filter(([k, c]) => c.un || ['PSE', 'TWN', 'XKX', 'GRL', 'HKG'].includes(k)).map(([k, c]) => {
  const w = [...new Set([c.name, c.demonym, c.demonym && c.demonym + 's', c.name.length > 4 && c.capital.length > 4 ? c.capital : '', ...(EXTRA[k] || [])])].filter(x => x && x.length > 1 && !SKIP.has(x));
  return [k, w.length ? new RegExp(`(?<![\\w-])(?:${w.map(esc).join('|')})(?![\\w])`) : null];
}).filter(r => r[1]);
rules.push(['GEO', /\bTbilisi\b|\bGeorgian (?:Dream|government|president|parliament)\b/], ['JOR', /\bJordanian|\bAmman\b/], ['TCD', /\bChadian|N'Djamena|\bChad(?='s| (?:and|says|army|president|government|rebels))/], ['NER', /\bNiger\b(?! (?:Delta|State))|\bNiamey\b/], ['MLI', /\bMalian|\bBamako\b/], ['GIN', /(?<!New |Equatorial )\bGuinea\b(?!-Bissau)|\bConakry\b/]);
export const tagCountries = s => { const t = s.replace(/New Mexico|New Jersey|Indiana\b|South China Sea/g, ''); const hit = rules.filter(([, r]) => r.test(t)).map(r => r[0]); return hit.filter(k => !(k === 'IND' && /Indian(?:apolis| Ocean)/.test(t) && !/\bIndia\b/.test(t))); };

const POL = /\b(elect\w*|vot(?:e|es|ed|er|ers|ing)|parliament\w*|president\w*|prime minister|minister\w*|government\w*|senat\w*|congress\w*|sanction\w*|treat(?:y|ies)|diploma\w*|coup|protest\w*|law(?:s|maker|makers)?|court|war|ceasefire|troops|military|missile\w*|strike[s]? on|nato|un|eu|summit|opposition|party|coalition|referendum|constitution\w*|refugee\w*|migra\w*|asylum|border|embassy|trump|putin|policy|cabinet|impeach\w*|corruption|human rights|attack\w*|rebel\w*|militar\w*|regime|sovereign\w*|governor|mayor|democra\w*|republican\w*|labour|tory|tories|hostage\w*|drone\w*|peace)\b/i;
const ECO = /\b(econom\w*|inflation|interest rate\w*|gdp|central bank|tariff\w*|trade|export\w*|import\w*|stock\w*|market\w*|bank\w*|budget|tax\w*|debt|deficit|jobs|unemployment|wage\w*|oil|gas prices?|energy prices?|currency|dollar|euro|yen|yuan|bond\w*|investor\w*|investment|recession|growth|fed|ecb|imf|world bank|opec|consumer\w*|manufactur\w*|industr\w*|housing|mortgage\w*|prices?|billion|trillion|merger|earnings|shares|crypto\w*|bitcoin)\b/i;
const NOT = /\b(football|soccer|cricket|tennis|premier league|world cup|olympic\w*|nba|nfl|rugby|celebrity|box office|album|recipe\w*|horoscope|quiz|movie|film review|actor|actress|singer|grammy|oscars?|lottery|podcast)\b/i;
export function topics(title, hint, feedTopic) {
  const s = title + ' ' + hint, out = [];
  if (NOT.test(title) && !feedTopic) return out;
  if (feedTopic === 'politics' || POL.test(title) || (POL.test(hint) && !feedTopic)) out.push('politics');
  if (ECO.test(title) || (feedTopic === 'economy' && ECO.test(hint))) out.push('economy');
  if (!out.length && feedTopic === 'economy' && !NOT.test(title)) out.push('economy');
  return out;
}

const STOP = new Set('a an the of to in on for and or with at by from as is are was be been has have had it its his her their after over into amid says say said will new how what why who when where up out not no than more about could would may can us uk world news live update updates latest first year years day days this that he she they we you'.split(' '));
const words = s => [...new Set(s.toLowerCase().replace(/['’]s\b/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/(ing|ed|es|s)$/, '')))];
export function cluster(items) {
  const df = {}; items.forEach(i => { i._w = words(i.title); i._w.forEach(w => df[w] = (df[w] || 0) + 1); });
  const N = items.length, idf = w => Math.log(1 + N / df[w]);
  const groups = [];
  for (const i of items) {
    const wi = i._w.reduce((a, w) => a + idf(w), 0); let best = null, bs = 0;
    for (const g of groups) {
      if (Math.abs(new Date(g.items[0].t) - new Date(i.t)) > 36e5 * 40) continue;
      for (const j of g.items.slice(0, 6)) {
        const shared = i._w.filter(w => j._w.includes(w)); if (shared.length < 3) continue;
        const wj = j._w.reduce((a, w) => a + idf(w), 0), s = shared.reduce((a, w) => a + idf(w), 0) / Math.min(wi, wj);
        if (s > bs) { bs = s; best = g; }
      }
    }
    if (best && bs >= 0.38) best.items.push(i); else groups.push({ items: [i] });
  }
  items.forEach(i => delete i._w);
  return groups;
}

export async function collectNews(status) {
  const old = await load('news.json', { items: [] }), now = Date.now();
  const fresh = [];
  await pool(FEEDS, 10, f => track(status, 'feed:' + f.id, async () => {
    const list = parseFeed(await get(f.url, { tries: 2, timeout: 20000 }));
    if (!list.length) throw new Error('feed was empty');
    for (const x of list) {
      const t = x.t ? Math.min(new Date(x.t).getTime(), now) : now;
      const tp = topics(x.title, x.hint, f.topic); if (f.kind === 'official' && !tp.length) tp.push('politics');
      if (!tp.length) continue;
      let cc = tagCountries(x.title); if (!cc.length) cc = tagCountries(x.hint).slice(0, 3);
      if (f.id === 'nfp' && !cc.includes('POL')) cc.push('POL');
      fresh.push({ title: x.title.slice(0, 220), link: x.link, t: new Date(t).toISOString(), src: f.name, kind: f.kind, topics: tp, cc });
    }
    return list.length;
  }));
  const seen = new Map();
  for (const x of [...fresh, ...old.items]) { const k = x.link.split(/[?#]/)[0], k2 = x.src + x.title; if (!seen.has(k) && !seen.has(k2)) { seen.set(k, x); seen.set(k2, x); } }
  // Official releases are rare, so they stay a month; press headlines stay five days.
  const items = [...new Set(seen.values())].filter(x => now - new Date(x.t) < 864e5 * (x.kind === 'official' ? 30 : 5)).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 1800);
  const press = items.filter(x => x.kind === 'press' && now - new Date(x.t) < 36e5 * 48);
  const top = cluster(press).map(g => {
    const srcs = [...new Set(g.items.map(i => i.src))];
    const newest = Math.max(...g.items.map(i => +new Date(i.t))), age = (now - newest) / 36e5;
    const cc = {}; g.items.forEach(i => i.cc.forEach(c => cc[c] = (cc[c] || 0) + 1));
    const one = srcs.map(s => g.items.find(i => i.src === s));
    return { score: srcs.length * Math.exp(-age / 30), n: srcs.length, newest: new Date(newest).toISOString(), topics: [...new Set(g.items.flatMap(i => i.topics))], cc: Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]), items: one.slice(0, 10).map(i => ({ title: i.title, link: i.link, src: i.src, t: i.t })) };
  }).filter(g => g.n >= 2).sort((a, b) => b.score - a.score).slice(0, 40);
  if (!items.length) throw new Error('no news at all');
  await save('news.json', { updated: new Date().toISOString(), items, top });
  console.log(`news: ${items.length} headlines, ${top.length} shared stories`);
}
