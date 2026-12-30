// Serves the site and keeps its data fresh. No packages needed.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { gzipSync } from 'node:zlib'; import { extname, normalize, join } from 'node:path';
import { run } from './collect/run.mjs'; import { load } from './collect/lib.mjs';
const ROOT = new URL('./public', import.meta.url).pathname, PORT = +process.env.PORT || 4190;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  try {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
    const file = join(ROOT, p); if (!file.startsWith(ROOT + '/')) throw 0;
    let body = await readFile(file); const type = TYPES[extname(file)] || 'application/octet-stream';
    const h = { 'content-type': type, 'cache-control': extname(file) === '.woff2' ? 'max-age=31536000' : 'no-cache', 'x-content-type-options': 'nosniff' };
    if (/gzip/.test(req.headers['accept-encoding'] || '') && !type.startsWith('font')) { body = gzipSync(body); h['content-encoding'] = 'gzip'; }
    res.writeHead(200, h).end(body);
  } catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
const EVERY = { news: 10, markets: 60, politics: 180, world: 1440 }; // minutes
let busy = false;
async function tick() {
  if (busy) return; busy = true;
  try { const st = await load('status.json', { runs: {} }), due = Object.keys(EVERY).filter(k => Date.now() - new Date(st.runs?.[k] || 0) > EVERY[k] * 6e4); if (due.length) { console.log(new Date().toISOString(), 'updating', due.join(', ')); await run(due); } }
  catch (e) { console.error(e); } finally { busy = false; }
}
tick(); setInterval(tick, 60e3);
