// The room-code handshake for multiplayer (docs/multiplayer.md): two devices find each other by a
// short code and swap one WebRTC offer and one answer. Nothing of the game goes through here, and
// nothing is kept: a room lives ROOM_S seconds after the host last asked, an offer OFFER_S.
// The logic only; the store is handed in ({ get, set, del, push, list }, values are strings):
// api/rum.js gives it Vercel's key-value store, scripts/rum_stub.mjs a Map on 127.0.0.1.
//   create                          -> { code, key }           the host opens a room
//   offers { code, key, seats }     -> { offers: [{ id, sdp, hero }] }   the host asks, every 2 s
//   answer { code, key, id, sdp }   -> { ok }                  the host answers one guest
//   join   { code, sdp, hero }      -> { id }                  a guest knocks with its offer
//   wait   { code, id }             -> { sdp } or {}           the guest asks for its answer
//   close  { code, key }            -> { ok }
// Children play this: a code is all there is. No names, no lists of rooms, no text from a player
// is stored or passed on but the offer itself and 'tjej' or 'kille'.

export const ROOM_S = 600, OFFER_S = 90, MAX_SEATS = 3, MAX_SDP = 12000, MAX_PENDING = 6;
// no vowels (no words), and none of 0 O 1 I L that are read as each other
const ALPHABET = 'BCDFGHJKMNPQRSTVWXZ23456789';
export const CODE_LEN = 5;
const rnd = (n, abc) => { let s = ''; const a = new Uint32Array(n); crypto.getRandomValues(a); for (let i = 0; i < n; i++) s += abc[a[i] % abc.length]; return s; };
export const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
const isSdp = (s) => typeof s === 'string' && s.length > 20 && s.length <= MAX_SDP && s.startsWith('v=0');
const bad = (status, error) => ({ status, json: { error } });
const ok = (json) => ({ status: 200, json });

export async function rum(store, body) {
  if (!body || typeof body !== 'object') return bad(400, 'bad');
  const op = body.op;
  if (op === 'create') {
    for (let i = 0; i < 8; i++) {
      const code = rnd(CODE_LEN, ALPHABET), key = rnd(24, ALPHABET);
      // (nx: a code in use is never handed out twice)
      if (await store.set('rum:' + code, JSON.stringify({ key, seats: MAX_SEATS }), ROOM_S, true)) return ok({ code, key });
    }
    return bad(503, 'busy');
  }
  const code = cleanCode(body.code);
  if (code.length !== CODE_LEN) return bad(404, 'none');
  const raw = await store.get('rum:' + code);
  if (!raw) return bad(404, 'none');
  const room = JSON.parse(raw);
  const q = 'rum:' + code + ':q', o = (id) => 'rum:' + code + ':o:' + id, a = (id) => 'rum:' + code + ':a:' + id;

  if (op === 'join') {
    if (!isSdp(body.sdp)) return bad(400, 'bad');
    const ids = await store.list(q);
    let pending = 0;
    for (const id of ids) if (await store.get(o(id))) pending++;
    if (room.seats <= 0 || pending >= Math.min(room.seats, MAX_PENDING)) return bad(409, 'full');
    const id = rnd(10, ALPHABET);
    await store.set(o(id), JSON.stringify({ sdp: body.sdp, hero: body.hero === 'kille' ? 'kille' : 'tjej' }), OFFER_S);
    await store.push(q, id, ROOM_S);
    return ok({ id });
  }
  if (op === 'wait') {
    const id = String(body.id || '').replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const sdp = await store.get(a(id));
    if (sdp) { await store.del(a(id)); return ok({ sdp }); }
    return ok({});
  }
  // the host's own
  if (typeof body.key !== 'string' || body.key !== room.key) return bad(403, 'key');
  if (op === 'offers') {
    const seats = Math.max(0, Math.min(MAX_SEATS, body.seats | 0));
    await store.set('rum:' + code, JSON.stringify({ key: room.key, seats }), ROOM_S);
    const out = [];
    for (const id of await store.list(q)) {
      const v = await store.get(o(id));
      if (v) out.push({ id, ...JSON.parse(v) });
    }
    return ok({ offers: out });
  }
  if (op === 'answer') {
    const id = String(body.id || '').replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (!isSdp(body.sdp) || !(await store.get(o(id)))) return bad(400, 'bad');
    await store.del(o(id));
    await store.set(a(id), body.sdp, OFFER_S);
    return ok({ ok: true });
  }
  if (op === 'close') {
    for (const id of await store.list(q)) { await store.del(o(id)); await store.del(a(id)); }
    await store.del(q); await store.del('rum:' + code);
    return ok({ ok: true });
  }
  return bad(400, 'bad');
}

// A store in memory (the local stub and the tests): the same five calls as the key-value store.
export function memoryStore(now = () => Date.now()) {
  const m = new Map();
  const live = (k) => { const e = m.get(k); if (!e) return null; if (e.until <= now()) { m.delete(k); return null; } return e; };
  return {
    async get(k) { const e = live(k); return e && typeof e.v === 'string' ? e.v : null; },
    async set(k, v, ttl, nx = false) { if (nx && live(k)) return false; m.set(k, { v, until: now() + ttl * 1000 }); return true; },
    async del(k) { m.delete(k); },
    async push(k, v, ttl) { const e = live(k); const l = e && Array.isArray(e.v) ? e.v : []; l.push(v); m.set(k, { v: l, until: now() + ttl * 1000 }); },
    async list(k) { const e = live(k); return e && Array.isArray(e.v) ? e.v.slice() : []; },
    size: () => m.size,
  };
}
