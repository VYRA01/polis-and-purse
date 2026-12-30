import { load, save } from './lib.mjs';
import { collectNews } from './news.mjs'; import { collectMarkets } from './markets.mjs'; import { collectPolitics } from './politics.mjs'; import { collectWorld } from './world.mjs';
const JOBS = { news: collectNews, markets: collectMarkets, politics: collectPolitics, world: collectWorld };
export async function run(which) {
  const st = await load('status.json', { sources: {}, runs: {} });
  await Promise.all(which.map(async j => { try { await JOBS[j](st.sources); st.runs[j] = new Date().toISOString(); } catch (e) { console.error(j, 'failed:', e.message); } }));
  st.updated = new Date().toISOString(); await save('status.json', st);
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const a = process.argv.slice(2); await run(!a.length || a[0] === 'all' ? Object.keys(JOBS) : a.filter(x => JOBS[x])); }
