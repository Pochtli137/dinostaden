// The room-code handshake as the game sees it (docs/multiplayer.md): five calls, whatever carries
// them. HttpSignal posts them to /api/rum (api/rum.js on Vercel, scripts/rum_stub.mjs at home);
// another carrier needs the same five methods and nothing else in the game changes.
//   create()                  -> { code, key }
//   offers(code, key, seats)  -> [{ id, sdp, hero }]
//   answer(code, key, id, sdp)
//   join(code, sdp, hero)     -> { id }       throws Error('none' | 'full' | ...)
//   wait(code, id)            -> sdp or null
//   close(code, key)
export class HttpSignal {
  constructor(url = '/api/rum') { this.url = url; }
  async _post(body) {
    const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    let j = null;
    try { j = await r.json(); } catch { /* not JSON: an error page */ }
    if (!r.ok) throw new Error((j && j.error) || 'net');
    return j || {};
  }
  create() { return this._post({ op: 'create' }); }
  async offers(code, key, seats) { return (await this._post({ op: 'offers', code, key, seats })).offers || []; }
  answer(code, key, id, sdp) { return this._post({ op: 'answer', code, key, id, sdp }); }
  join(code, sdp, hero) { return this._post({ op: 'join', code, sdp, hero }); }
  async wait(code, id) { return (await this._post({ op: 'wait', code, id })).sdp || null; }
  close(code, key) { return this._post({ op: 'close', code, key }).catch(() => null); }
}
