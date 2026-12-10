// The Vercel function for the room-code handshake (POST /api/rum; the logic is in _rum.js, the
// file with the underscore is no route). Its store is the project's key-value store (Upstash Redis
// from Vercel's Marketplace) over its REST API, so the function needs no package: the store's
// address and token come as environment variables when the store is connected to the project
// (KV_REST_API_URL and KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL and _TOKEN).
// Not deployed and never run against a real store yet: docs/multiplayer.md "Före live".
import { rum } from './_rum.js';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// one Redis command as a JSON array (Upstash REST): ["SET", key, value, "EX", "600"] -> { result }
async function redis(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('store ' + r.status);
  return (await r.json()).result;
}
const store = {
  get: (k) => redis('GET', k),
  set: async (k, v, ttl, nx = false) => (await redis('SET', k, v, 'EX', String(ttl), ...(nx ? ['NX'] : []))) === 'OK',
  del: (k) => redis('DEL', k),
  push: async (k, v, ttl) => { await redis('RPUSH', k, v); await redis('EXPIRE', k, String(ttl)); },
  list: async (k) => (await redis('LRANGE', k, '0', '-1')) || [],
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function POST(request) {
  if (!URL_ || !TOKEN) return json(503, { error: 'store' });
  let body = null;
  try {
    const text = await request.text();
    if (text.length > 16000) return json(413, { error: 'bad' });
    body = JSON.parse(text);
  } catch { return json(400, { error: 'bad' }); }
  try {
    const r = await rum(store, body);
    return json(r.status, r.json);
  } catch (e) {
    console.error('rum', e);
    return json(503, { error: 'store' });
  }
}
