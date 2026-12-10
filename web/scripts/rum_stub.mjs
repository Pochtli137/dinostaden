// The local stand-in for the Vercel function api/rum.js (docs/multiplayer.md): the same logic
// (api/_rum.js) over a store in memory, on 127.0.0.1 only.
//   as a Vite plugin: the dev and test servers answer POST /api/rum themselves (vite.config.js,
//     src/tests/vite.test.config.mjs)
//   alone: node scripts/rum_stub.mjs [port]   (default 5196; ?rum=http://127.0.0.1:5196/api/rum)
import http from 'http';
import { pathToFileURL } from 'url';
import { memoryStore, rum } from '../api/_rum.js';

const store = memoryStore();
async function handle(req, res) {
  const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' }); res.end(JSON.stringify(body)); };
  if (req.method === 'OPTIONS') return send(204, {});
  if (req.method !== 'POST') return send(405, { error: 'bad' });
  let text = '';
  for await (const c of req) { text += c; if (text.length > 16000) return send(413, { error: 'bad' }); }
  let body = null;
  try { body = JSON.parse(text); } catch { return send(400, { error: 'bad' }); }
  const r = await rum(store, body);
  send(r.status, r.json);
}

export function rumStub() {
  return {
    name: 'dinostaden-rum-stub',
    configureServer(server) {
      server.middlewares.use('/api/rum', (req, res) => { handle(req, res).catch((e) => { res.statusCode = 500; res.end(String(e)); }); });
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = +(process.argv[2] || 5196);
  http.createServer((req, res) => { handle(req, res).catch((e) => { res.statusCode = 500; res.end(String(e)); }); }).listen(port, '127.0.0.1', () => console.log('rum stub on http://127.0.0.1:' + port + '/api/rum'));
}
