// The production build served as Vercel serves it, for load-time measurements
// (src/tests/ladda.mjs): the headers from the build's vercel.json (deploy.sh
// writes it), brotli or gzip for what Vercel compresses (text, JSON, GLB, .bin, brotli at level 3 as Vercel sends it;
// not images or audio, checked 2026-11-22 with curl), ETag and 304. Loopback only.
//   node scripts/serve_dist.mjs <dir> [port]          (default 5197)
import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';

const ROOT = path.resolve(process.argv[2] || 'dist');
const PORT = +(process.argv[3] || 5197);
const conf = fs.existsSync(path.join(ROOT, 'vercel.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) : {};
// Vercel's source patterns: path-to-regexp, here only "(.*)" and literal parts
const esc = (x) => x.replace(/[.+?^${}()|[\]\\*]/g, '\\$&');
// has / missing: only the query kind, by key (deploy.sh's ?v rules)
const rules = (conf.headers || []).map((r) => ({ re: new RegExp('^' + r.source.split('(.*)').map(esc).join('(.*)') + '$'), headers: r.headers, has: r.has || [], missing: r.missing || [] }));
const fits = (r, q) => r.has.every((c) => c.type === 'query' && q.has(c.key)) && r.missing.every((c) => !(c.type === 'query' && q.has(c.key)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.ktx2': 'image/ktx2', '.txt': 'text/plain' };
const TEXT = /\.(html|js|mjs|css|json|svg|txt|bin|glb|ktx2)$/;
const cache = new Map();
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let u = decodeURIComponent(url.pathname);
  if (u.endsWith('/')) u += 'index.html';
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  const st = fs.statSync(f);
  const etag = '"' + crypto.createHash('md5').update(f + st.mtimeMs + st.size).digest('hex') + '"';
  const h = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', ETag: etag, 'Cache-Control': 'public, max-age=0, must-revalidate' };
  for (const r of rules) if (r.re.test(u) && fits(r, url.searchParams)) for (const x of r.headers) h[x.key] = x.value;
  // CACHE='no-cache': every file revalidated (a return visit after the cache rules ran out)
  if (process.env.CACHE && /^\/assets\//.test(u)) h['Cache-Control'] = process.env.CACHE;
  // AGE=100000: a return visit that many seconds later (28 h). A file whose max-age
  // plus stale-while-revalidate has run out by then is sent as no-cache, so
  // the second load revalidates exactly the files a real cache would have to
  // (WARM=1 in src/tests/ladda.mjs loads twice within minutes)
  if (process.env.AGE) {
    const cc = h['Cache-Control'], ma = /max-age=(\d+)/.exec(cc), swr = /stale-while-revalidate=(\d+)/.exec(cc);
    if (!ma || +ma[1] + (swr ? +swr[1] : 0) < +process.env.AGE) h['Cache-Control'] = 'no-cache';
  }
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); res.end(); return; }
  const ae = req.headers['accept-encoding'] || '';
  const enc = TEXT.test(f) ? (/\bbr\b/.test(ae) ? 'br' : /gzip/.test(ae) ? 'gzip' : null) : null;
  if (enc) {
    let b = cache.get(enc + f + etag);
    if (!b) {
      const raw = fs.readFileSync(f);
      b = enc === 'br' ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 3, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }) : zlib.gzipSync(raw, { level: 6 });
      cache.set(enc + f + etag, b);
    }
    h['Content-Encoding'] = enc; h['Content-Length'] = b.length; h.Vary = 'Accept-Encoding';
    res.writeHead(200, h); res.end(b); return;
  }
  h['Content-Length'] = st.size;
  res.writeHead(200, h);
  fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`serve_dist: ${ROOT} på http://127.0.0.1:${PORT}/ (${rules.length} regler)`));
