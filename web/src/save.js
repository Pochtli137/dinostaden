// Profiles and saving (docs/skargarden.md, "Narrativet och profilerna").
//
//   const saves = new Saves({ enabled, cloud });
//   await saves.load()            // IndexedDB, migrate(), storage.persist()
//   saves.current, saves.list     // the chosen profile, all of them
//   saves.create(name, hero)      // a new profile, chosen
//   saves.select(id)
//   saves.note(e, missionList)    // main.js log events: mission start/done/won, star_found
//   await saves.fetchCode(code)   // a profile from another device (the cloud's claim_profile)
//   await saves.flush()           // the writes and the cloud sync done (tests)
//
// Local first: every change is written to IndexedDB at once and copied to
// the cloud in the background (Supabase, anonymous sign-in, one row per
// profile). Without IndexedDB the profiles live in memory for the session;
// without a network the cloud copy waits for the next change or 'online'.
// Nothing here throws into the game.
//
// The cloud: project dinostaden (eu-north-1). The URL and the publishable
// key are public by design; the table is guarded by RLS (only the owners
// read and write their row) and a profile on a new device is fetched with
// its code through the RPC claim_profile, never by reading the table.

import { createStore, get, set } from 'idb-keyval';

export const SCHEMA = 6;
// The cloud copy is on only when the build has an address for it (web/.env.local, see .env.example):
// a clone or a fork without one saves locally only and never writes to someone else's database.
const CLOUD_URL = import.meta.env.VITE_CLOUD_URL || '';
const CLOUD_KEY = import.meta.env.VITE_CLOUD_KEY || '';
const KEY = 'save';
const SESSION = 'cloud-session';
const AREAS = { gamla_stan: true, skeppsholmen: false };
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I/L

const now = () => Date.now();
const uuid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
function newCode() {
  const b = new Uint8Array(6);
  try { crypto.getRandomValues(b); } catch { for (let i = 0; i < 6; i++) b[i] = Math.random() * 256 | 0; }
  return 'DINO-' + [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}
export function normCode(s) {
  let c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.startsWith('DINO')) c = c.slice(4);
  return 'DINO-' + c;
}

export function blankProfile(name, hero) {
  const t = now();
  return {
    id: uuid(), name: String(name || 'Spelare').slice(0, 24), hero: hero === 'kille' ? 'kille' : 'tjej',
    completed: [],                         // mission ids
    areas: { ...AREAS },
    stars: [],                             // star spot ids found
    checkpoint: { index: 0, id: null },    // the mission to continue at
    region: 'gamla_stan',                  // where Fortsätt starts (region.js): the area she last stepped ashore in
    best: 0,                               // the furthest mission index begun
    won: false,
    missions: MISSION_LIST,                // which list checkpoint.index counts in (2: the five)
    regions: {},                           // another area's own missions: { skeppsholmen: { checkpoint, completed, done } }
    minigames: {},                         // the best stars per minigame on the farm: { agg: 3, ... }
    side: { done: {}, cards: [] },         // the side quests (sido/index.js): { done: { bashqim: { t, stars } }, cards: ['bashqim', ...] }
    story: {},                             // the story's moments seen (story.js): { intro: true, sms1: true, ... }; Nytt spel clears it
    kod: {},                               // the programs she has written for the things that have one (kod/program.js): { vaktare: { v, rules } }
    svanodla: { seen: 0, fed: 0, best: 0 }, // the swan lizard by the ferry (svanodla.js): times she came up, cake pieces eaten, best stars
    code: null, synced: 0, created: t, updated: t,
  };
}

// The missions' list a checkpoint index counts in. 1 (or none): the nine of
// 2026-10-29 to 2026-11-21. 2: the five (Kim 2026-11-21, "man gör 5 uppdrag i
// gamla stan"). A checkpoint in one of the four that went (Helikoptern,
// Klockan, Draken, Barnet) moves to the nearest of the five, the earlier one
// on a tie, so nobody skips a mission they have not played.
const MISSION_LIST = 2;
const NINE = ['nodblosset', 'helikoptern', 'klockan', 'pharmarium', 'draken', 'radion', 'barnet', 'kallaren', 'baten'];
const FIVE = ['nodblosset', 'pharmarium', 'radion', 'kallaren', 'baten'];
const NINE_TO_FIVE = { nodblosset: 0, helikoptern: 0, klockan: 1, pharmarium: 1, draken: 1, radion: 2, barnet: 2, kallaren: 3, baten: 4 };
export function fiveFromNine(cp) {
  const id = cp && cp.id && NINE_TO_FIVE[cp.id] != null ? cp.id : NINE[Math.max(0, Math.min(8, (cp && cp.index) || 0))];
  const k = NINE_TO_FIVE[id];
  return { index: k, id: k > 0 ? FIVE[k] : null };
}

// How far a profile has come, one number (the cloud's progress column and
// the conflict rule: the profile that has come furthest wins). It never
// goes down within a profile (Nytt spel makes a new profile, save.js restart).
export function progressOf(p) {
  if (!p) return -1;
  const areas = Object.values(p.areas || {}).filter(Boolean).length;
  const done = (p.completed || []).length + Object.values(p.regions || {}).reduce((n, r) => n + ((r && r.completed) || []).length, 0);
  return areas * 1e7 + (p.won ? 1e6 : 0) + Math.min(99, done) * 1e4 + Math.min(99, p.best || 0) * 100 + Math.min(99, (p.stars || []).length);
}
export function furthest(a, b) {
  if (!a) return b; if (!b) return a;
  const pa = progressOf(a), pb = progressOf(b);
  if (pa !== pb) return pa > pb ? a : b;
  return (b.updated || 0) > (a.updated || 0) ? b : a;
}

// Old save files up to SCHEMA. One step per version: add `if (f.schema === 1)
// { ...; f.schema = 2; }` when the profile changes, never edit an old step.
export function migrate(f) {
  if (!f || typeof f !== 'object' || !f.profiles) return { schema: SCHEMA, current: null, profiles: {} };
  if (!f.schema) f.schema = 1;
  // 1 to 2: the five missions (the profile's own `missions` field does the
  // work in fixProfile, so a cloud row from an old device is moved too)
  if (f.schema === 1) f.schema = 2;
  // 2 to 3: the farm's missions per area and the minigames' stars (fixProfile adds the empty fields)
  if (f.schema === 2) f.schema = 3;
  // 3 to 4: the side quests and their postcards (fixProfile adds side)
  if (f.schema === 3) f.schema = 4;
  // 4 to 5: the story's moments seen (story.js; fixProfile adds the empty field)
  if (f.schema === 4) f.schema = 5;
  // 5 to 6: the swan lizard by the ferry (svanodla.js; fixProfile adds the empty record)
  if (f.schema === 5) f.schema = 6;
  if (f.schema > SCHEMA) console.warn('save: schema ' + f.schema + ' is newer than ' + SCHEMA + ', read as is');
  for (const id of Object.keys(f.profiles)) f.profiles[id] = fixProfile(f.profiles[id]);
  if (f.current && !f.profiles[f.current]) f.current = null;
  return f;
}
function fixProfile(p) {
  const b = blankProfile(p && p.name, p && p.hero);
  const old = !(p && p.missions >= MISSION_LIST);
  const q = { ...b, ...(p || {}) };
  // a checkpoint in the nine: the nearest of the five ('best' stays, it only
  // counts towards progress and must not go down against the cloud's row)
  if (old) { q.checkpoint = fiveFromNine(q.checkpoint); q.missions = MISSION_LIST; }
  q.areas = { ...AREAS, ...(q.areas || {}) };
  q.completed = Array.isArray(q.completed) ? q.completed : [];
  q.stars = Array.isArray(q.stars) ? q.stars : [];
  q.checkpoint = { index: 0, id: null, ...(q.checkpoint || {}) };
  q.regions = q.regions && typeof q.regions === 'object' ? q.regions : {};
  for (const [id, r] of Object.entries(q.regions)) q.regions[id] = regionRecord(r);
  q.minigames = q.minigames && typeof q.minigames === 'object' ? q.minigames : {};
  q.side = sideRecord(q.side);
  q.story = q.story && typeof q.story === 'object' ? q.story : {};
  q.svanodla = svanRecord(q.svanodla);
  q.kod = q.kod && typeof q.kod === 'object' ? q.kod : {};
  if (typeof q.region !== 'string' || !q.areas[q.region]) q.region = 'gamla_stan';
  return q;
}
function svanRecord(s) {
  const n = (v) => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
  return { seen: n(s && s.seen), fed: n(s && s.fed), best: Math.min(3, n(s && s.best)) };
}
function sideRecord(s) {
  const done = s && s.done && typeof s.done === 'object' ? s.done : {};
  const cards = Array.isArray(s && s.cards) ? s.cards.filter((c) => typeof c === 'string') : [];
  return { done, cards };
}
// Two profiles' side quests together: a postcard once found is kept on every device (save.js _adopt, the cloud).
export function mergeSide(a, b) {
  const A = sideRecord(a), B = sideRecord(b);
  const done = { ...B.done, ...A.done };
  return { done, cards: [...new Set([...A.cards, ...B.cards])] };
}
function regionRecord(r) {
  return { checkpoint: { index: 0, id: null, ...((r && r.checkpoint) || {}) }, completed: Array.isArray(r && r.completed) ? r.completed : [], done: !!(r && r.done) };
}
// Where the missions of an area continue (Fortsätt): Gamla stan's are the
// profile's own checkpoint, another area's are in regions[id].
export function checkpointIn(p, region) {
  if (!p) return { index: 0, id: null };
  if (!region || region === 'gamla_stan') return p.checkpoint;
  return regionRecord(p.regions && p.regions[region]).checkpoint;
}

// The profile as stored in the cloud row (data): no device-local fields.
const cloudData = (p) => { const { synced, ...d } = p; return d; };

export class Saves {
  constructor({ enabled = true, cloud = true, log = () => {} } = {}) {
    this.enabled = enabled; this.cloudOn = enabled && cloud && !!CLOUD_URL; this.log = log;
    this.file = { schema: SCHEMA, current: null, profiles: {} };
    this.stored = false;            // IndexedDB works
    this.ready = false;
    this.cloudState = 'off';        // off | idle | busy | ok | error | offline
    this._w = Promise.resolve();
    this._sync = Promise.resolve();
    this._syncTimer = 0;
    this._listeners = new Set();
    this.store = null;
  }

  onChange(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { for (const f of this._listeners) try { f(this); } catch (e) { console.warn('save listener', e); } }

  async load() {
    if (!this.enabled) { this.ready = true; return this; }
    try {
      this.store = createStore('dinostaden', 'save');
      const f = await get(KEY, this.store);
      this.file = migrate(f || null);
      this.stored = true;
    } catch (e) { console.warn('save: no IndexedDB, profiles last this session', e); this.store = null; }
    try { if (navigator.storage && navigator.storage.persist) this.persisted = await navigator.storage.persist(); } catch { /* not offered */ }
    this.ready = true;
    this._emit();
    if (this.cloudOn) {
      this.cloudState = 'idle';
      setTimeout(() => this.sync(), 1500);
      try { window.addEventListener('online', () => this.sync()); } catch { /* no window */ }
    }
    return this;
  }

  get list() { return Object.values(this.file.profiles).sort((a, b) => (b.updated || 0) - (a.updated || 0)); }
  get current() { return this.file.profiles[this.file.current] || null; }

  create(name, hero) {
    const p = blankProfile(name, hero);
    this.file.profiles[p.id] = p;
    this.file.current = p.id;
    this._changed(p);
    return p;
  }
  // Nytt spel: the current profile from nothing (Kim 2026-12-06: no side quest done, nothing
  // unlocked). A new id and a new cloud row: the old row would win over an empty one (the furthest
  // wins, here and in the table's trigger) and bring everything back, so it is deleted.
  restart(hero) {
    const old = this.current;
    if (!old) return null;
    const p = blankProfile(old.name, hero);
    delete this.file.profiles[old.id];
    this.file.profiles[p.id] = p;
    this.file.current = p.id;
    this._changed(p);
    if (old.code) this.removeCloud(old.id).catch(() => {});
    return p;
  }
  select(id) { if (!this.file.profiles[id]) return null; this.file.current = id; this._write(); this._emit(); return this.current; }

  // Change the current profile and save it.
  update(fn) {
    const p = this.current;
    if (!p || !this.enabled) return null;
    try { fn(p); } catch (e) { console.warn('save update', e); }
    this._changed(p);
    return p;
  }

  // main.js log events. Mission start: the checkpoint (a Fortsätt starts
  // there). Mission done: completed. The boat: won, Skeppsholmen open.
  note(e, list = []) {
    if (!this.enabled || !this.current || !e) return;
    // the best stars per minigame, wherever it is played
    if (e.type === 'mission' && e.name === 'minigame_done' && e.game) {
      const n = Math.max(0, Math.min(3, e.stars | 0));
      if (((this.current.minigames || {})[e.game] || 0) < n) this.update((p) => { p.minigames = p.minigames || {}; p.minigames[e.game] = n; });
      return;
    }
    // another area's missions (list.region, farm_missions.js): their own checkpoint and record
    if (list.region && list.region !== 'gamla_stan') { this._noteRegion(e, list); return; }
    if (e.type === 'mission' && e.name === 'start') {
      this.update((p) => {
        p.checkpoint = { index: e.index, id: e.id || null };
        p.best = Math.max(p.best || 0, e.index || 0);
      });
    } else if (e.type === 'mission' && e.name === 'done') {
      this.update((p) => {
        const id = e.id || (list[e.index] && list[e.index].id) || 'm' + e.index;
        if (!p.completed.includes(id)) p.completed.push(id);
        const n = e.index + 1;
        if (n < list.length) { p.checkpoint = { index: n, id: list[n].id }; p.best = Math.max(p.best || 0, n); }
      });
    } else if (e.type === 'mission' && e.name === 'won') {
      this.update((p) => { p.won = true; p.areas.skeppsholmen = true; for (const m of list) if (!p.completed.includes(m.id)) p.completed.push(m.id); });
    } else if (e.type === 'game' && e.name === 'star_found' && e.id) {
      this.update((p) => { if (!p.stars.includes(e.id)) p.stars.push(e.id); });
    }
  }

  // The swan lizard came up by the ferry and was fed (svanodla.js): once more seen, the pieces she ate, the best stars.
  svanSeen(stars = 0, fed = 0) {
    if (!this.enabled || !this.current) return;
    this.update((p) => { const r = svanRecord(p.svanodla); p.svanodla = { seen: r.seen + 1, fed: r.fed + (fed | 0), best: Math.max(r.best, Math.min(3, stars | 0)) }; });
  }
  // A side quest done (sido/index.js): its postcard, and the best stars of its minigame.
  sideDone(id, stars = 0) {
    return this.update((p) => {
      p.side = sideRecord(p.side);
      const was = p.side.done[id];
      p.side.done[id] = { t: (was && was.t) || now(), stars: Math.max((was && was.stars) || 0, stars | 0) };
      if (!p.side.cards.includes(id)) p.side.cards.push(id);
    });
  }

  _noteRegion(e, list) {
    if (e.type !== 'mission' || !['start', 'done', 'won'].includes(e.name)) return;
    this.update((p) => {
      p.regions = p.regions || {};
      const r = (p.regions[list.region] = regionRecord(p.regions[list.region]));
      if (e.name === 'start') r.checkpoint = { index: e.index, id: e.id || null };
      else if (e.name === 'done') {
        const id = e.id || (list[e.index] && list[e.index].id) || 'm' + e.index;
        if (!r.completed.includes(id)) r.completed.push(id);
        const n = e.index + 1;
        if (n < list.length) r.checkpoint = { index: n, id: list[n].id };
      } else { r.done = true; for (const m of list) if (!r.completed.includes(m.id)) r.completed.push(m.id); }
    });
  }

  _changed(p) { p.updated = Math.max(now(), (p.updated || 0) + 1); this._write(); this._emit(); this._scheduleSync(); }

  _write() {
    if (!this.store) return this._w;
    const snap = JSON.parse(JSON.stringify(this.file));
    this._w = this._w.then(() => set(KEY, snap, this.store)).catch((e) => { console.warn('save: write failed', e); });
    return this._w;
  }

  async flush() {
    await this._w;
    if (this.cloudOn) { clearTimeout(this._syncTimer); await this.sync(); }
    await this._w;
    return this.state();
  }

  state() {
    const p = this.current;
    return {
      enabled: this.enabled, stored: this.stored, persisted: !!this.persisted, cloud: this.cloudState,
      current: p ? { ...p } : null, profiles: this.list.map((q) => ({ id: q.id, name: q.name, hero: q.hero, checkpoint: q.checkpoint.index, code: q.code })),
    };
  }

  // ------------------------------------------------------------ the cloud
  _scheduleSync() {
    if (!this.cloudOn) return;
    clearTimeout(this._syncTimer);
    this._syncTimer = setTimeout(() => this.sync(), 1500);
  }

  sync() {
    if (!this.cloudOn) return Promise.resolve();
    this._sync = this._sync.then(() => this._syncNow()).catch((e) => {
      this.cloudState = (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error';
      console.warn('save: cloud sync', e && e.message ? e.message : e);
    });
    return this._sync;
  }

  async _syncNow() {
    const profiles = this.list;
    if (!profiles.length) return;
    this.cloudState = 'busy';
    let changed = false;
    // what the cloud has of ours: the furthest wins, here and there
    const coded = profiles.filter((p) => p.code);
    if (coded.length) {
      const rows = await this._rest('profiles?select=id,data,progress,updated_at&id=in.(' + coded.map((p) => p.id).join(',') + ')');
      for (const r of rows || []) {
        const p = this.file.profiles[r.id];
        if (p && this._adopt(p, r)) changed = true;
      }
    }
    for (const p of profiles) {
      if (!p.code) { await this._insert(p); changed = true; continue; }
      if (p.synced === p.updated) continue;
      let rows = await this._patch(p);
      // not ours any more (a new anonymous user after the session was lost):
      // the code makes us an owner again
      if (!rows.length) { await this._rpc('claim_profile', { p_code: p.code }); rows = await this._patch(p); }
      if (rows.length && !this._adopt(p, rows[0])) p.synced = p.updated;
      changed = true;
    }
    this.cloudState = 'ok';
    if (changed) { this._write(); this._emit(); }
  }

  // The cloud row came further than ours: take it (keep our device fields).
  _adopt(p, r) {
    const remote = r && r.data ? fixProfile({ ...r.data, id: p.id, code: p.code || r.data.code }) : null;
    if (!remote) return false;
    const side = mergeSide(p.side, remote.side);
    if (furthest(p, remote) === p) { if (side.cards.length > p.side.cards.length) { p.side = side; p.updated = Math.max(now(), (p.updated || 0) + 1); } return false; }
    Object.assign(p, remote);
    p.side = side;
    p.synced = p.updated;
    return true;
  }

  async _insert(p) {
    const s = await this._session();
    for (let k = 0; k < 5; k++) {
      const code = newCode();
      const body = { id: p.id, owners: [s.uid], code, data: cloudData({ ...p, code }), progress: progressOf(p), updated_at: new Date(p.updated).toISOString() };
      const r = await this._fetch('/rest/v1/profiles', { method: 'POST', body: JSON.stringify(body), headers: { Prefer: 'return=minimal' } }, true);
      if (r.ok) { p.code = code; p.synced = p.updated; return; }
      const err = await r.json().catch(() => ({}));
      if (r.status === 409 && /code/.test(err.message || err.details || '')) continue;   // the code was taken: draw again
      throw new Error('insert ' + r.status + ' ' + (err.message || ''));
    }
  }

  _patch(p) {
    return this._rest('profiles?id=eq.' + p.id + '&select=id,data,progress,updated_at', {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ data: cloudData(p), progress: progressOf(p), updated_at: new Date(p.updated).toISOString() }),
    });
  }

  // A profile from another device by its code. Resolves to the profile
  // (now chosen), null when no profile has the code; throws when the cloud
  // cannot be reached (the menu says so).
  async fetchCode(code) {
    if (!this.cloudOn) throw new Error('molnet är av');
    const r = await this._rpc('claim_profile', { p_code: normCode(code) });
    if (!r || !r.data) return null;
    const remote = fixProfile({ ...r.data, id: r.id, code: r.code });
    remote.synced = remote.updated;
    const have = this.file.profiles[r.id];
    if (have) { if (furthest(have, remote) !== have) Object.assign(have, remote); }
    else this.file.profiles[r.id] = remote;
    this.file.current = r.id;
    this._write(); this._emit();
    return this.current;
  }

  // The cloud row gone (the owners' delete policy); the tests clean up with it.
  async removeCloud(id) {
    if (!this.cloudOn) return false;
    await this._rest('profiles?id=eq.' + id, { method: 'DELETE' });
    return true;
  }

  // ------------------------------------------------------------ REST and the anonymous session
  async _session() {
    let s = this._s || (this.store ? await get(SESSION, this.store).catch(() => null) : null);
    if (s && s.exp - 60 > now() / 1000) return (this._s = s);
    if (s && s.refresh) {
      const r = await this._fetch('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh }) }, false);
      if (r.ok) return this._keep(await r.json());
    }
    // signInAnonymously
    const r = await this._fetch('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ data: {} }) }, false);
    if (!r.ok) throw new Error('anonymous sign-in ' + r.status);
    return this._keep(await r.json());
  }
  async _keep(j) {
    const s = { token: j.access_token, refresh: j.refresh_token, exp: j.expires_at || Math.floor(now() / 1000) + (j.expires_in || 3600), uid: j.user && j.user.id };
    this._s = s;
    if (this.store) await set(SESSION, s, this.store).catch(() => {});
    return s;
  }
  async _fetch(path, opt = {}, auth = true) {
    const headers = { apikey: CLOUD_KEY, 'Content-Type': 'application/json', ...(opt.headers || {}) };
    if (auth) headers.Authorization = 'Bearer ' + (await this._session()).token;
    return fetch(CLOUD_URL + path, { ...opt, headers });
  }
  async _rest(path, opt) {
    let r = await this._fetch('/rest/v1/' + path, opt || {});
    if (r.status === 401) { this._s = null; if (this.store) await set(SESSION, null, this.store).catch(() => {}); r = await this._fetch('/rest/v1/' + path, opt || {}); }
    if (!r.ok) throw new Error(path.split('?')[0] + ' ' + r.status + ' ' + (await r.text()).slice(0, 160));
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  _rpc(fn, args) { return this._rest('rpc/' + fn, { method: 'POST', body: JSON.stringify(args) }); }
}
