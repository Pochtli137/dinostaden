// The world as bits on disk (docs/innerstad-motor.md): a bit is 64 x 64 m on the frame's grid, bit (bx, bz)
// from x = 64 bx and z = 64 bz, and a block is 16 x 16 bits. tools/innerstad/skar.py cuts region folders into a
// bit set: an index and, per block, a pack of the nav (per bit the mask, and the area labels) and a pack of the
// ground (per bit the ground, the house level and the cover, and the kerb's field). A pack is fetched whole and
// kept as it came, compressed; a bit is inflated when the window (city.js BitNav, terrain.js) or a reader far
// from it asks for it.
//
// The switches: ?bitar=1 runs an area from its own bit set, ?varld=1 runs the union of the areas as one world,
// ?fonster=<metres> sets the window's side (default 1 024 m, never under 640).

import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { DataUtils } from 'three';

export const BIT = 64;          // m
export const BLOCK = 16;        // bits
export const NAV_N = 256;       // nav cells a bit (0.25 m)
export const MARK_N = 64;       // ground cells a bit (1 m)
export const CURB_N = 128;      // kerb cells a bit (0.5 m)
const MAGIC = 0x54494244;       // 'DBIT'
const WORLD = '/assets/world/bitar/';
const WINDOW_BITS = 16, WINDOW_MIN = 10, WINDOW_MAX = 48;
// A world whose packs are no more than this is held whole (compressed); a larger one only round the window.
const HOLD_ALL = 48e6;
const AHEAD = 4;                // bits past the window whose packs are asked for
const WARM_MAX = 128;           // bits held unpacked ahead of a move (two strips of the largest window, and some)

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
export const BITAR = {
  on: params.get('bitar') === '1' || params.get('varld') === '1',
  world: params.get('varld') === '1',
  WORLD_SET: 'innerstaden',
};
export const bitsBase = (set) => WORLD + set + '/';
// the window's side in bits
export function windowBits() {
  const m = parseFloat(params.get('fonster'));
  return Number.isFinite(m) && m > 0 ? Math.max(WINDOW_MIN, Math.min(WINDOW_MAX, Math.ceil(m / BIT))) : WINDOW_BITS;
}
export const bitKey = (bx, bz) => (bz + 32768) * 65536 + bx + 32768;

class Lru {
  constructor(max) { this.max = max; this.m = new Map(); }
  get(k) { const v = this.m.get(k); if (v !== undefined) { this.m.delete(k); this.m.set(k, v); } return v; }
  set(k, v) { this.m.set(k, v); if (this.m.size > this.max) this.m.delete(this.m.keys().next().value); }
}
// typed views need the inflated bytes at an even place
const aligned = (u) => (u.byteOffset & 3 ? u.slice() : u);

export class Bitar {
  constructor(base, index) {
    this.base = base;
    this.index = index;
    if (index.bit !== BIT || index.block !== BLOCK) throw new Error('bitar: indexets rutnät är inte motorns (bit ' + index.bit + ' m, block ' + index.block + ' bitar)');
    this.extent = index.extent;                 // { i0, j0, i1, j1 } in bits, i1 and j1 exclusive
    this.labelBits = index.label_bits || [];
    this.packs = new Map();                     // 'nav:bx_bz' -> { u8, dv, nt } | Promise | null (none)
    this.navLru = new Lru(48);
    this.labLru = new Lru(64);
    this.listeners = [];                        // (kx, kz) => void: a block's pack came in after it was asked for
    this.stats = { packs: 0, bytes: 0, inflated: 0, inflateMs: 0, warmed: 0 };
    // bits unpacked ahead of the move that brings them in (city.js BitNav._stage): the move then only copies
    this.warm = new Map();                      // bitKey -> { nav, base, top, cover, half, curb }
    let tot = 0;
    for (const b of Object.values(index.blocks || {})) tot += (b.nav || 0) + (b.mark || 0);
    this.holdAll = tot <= HOLD_ALL;
  }

  static async open(base) {
    const r = await fetch(base + 'index.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('bitar: inget index på ' + base + ' (skär med tools/innerstad/skar.py och länka web/public/assets/world)');
    return new Bitar(base, await r.json());
  }

  has(bx, bz) { const e = this.extent; return bx >= e.i0 && bz >= e.j0 && bx < e.i1 && bz < e.j1; }

  _fetch(kind, kx, kz) {
    const key = kind + ':' + kx + '_' + kz;
    const have = this.packs.get(key);
    if (have !== undefined) return have;
    const ent = (this.index.blocks || {})[kx + '_' + kz];
    if (!ent || !ent[kind]) { this.packs.set(key, null); return null; }
    const p = fetch(this.base + kind + '/b' + kx + '_' + kz + '.bin?v=' + encodeURIComponent(this.index.built || ''))
      .then((r) => { if (!r.ok) throw new Error('bitar: ' + key + ' ' + r.status); return r.arrayBuffer(); })
      .then((buf) => {
        const dv = new DataView(buf);
        if (dv.getUint32(0, true) !== MAGIC) throw new Error('bitar: ' + key + ' är ingen pack');
        const pack = { u8: new Uint8Array(buf), dv, nt: dv.getUint32(20, true) };
        this.packs.set(key, pack);
        this.stats.packs++; this.stats.bytes += buf.byteLength;
        return pack;
      })
      .catch((e) => { console.warn(e.message || e); this.packs.set(key, null); return null; });
    this.packs.set(key, p);
    return p;
  }

  // The packs of every block the bits [bx0, bx1) x [bz0, bz1) lie in: resolves when they are in memory.
  need(bx0, bz0, bx1, bz1) {
    const e = this.extent, wait = [];
    const x0 = Math.max(bx0, e.i0), z0 = Math.max(bz0, e.j0), x1 = Math.min(bx1, e.i1), z1 = Math.min(bz1, e.j1);
    for (let kz = Math.floor(z0 / BLOCK); kz <= Math.floor((z1 - 1) / BLOCK); kz++) for (let kx = Math.floor(x0 / BLOCK); kx <= Math.floor((x1 - 1) / BLOCK); kx++) {
      for (const kind of ['nav', 'mark']) {
        const p = this._fetch(kind, kx, kz);
        if (p && p.then) wait.push(p.then(() => { for (const fn of this.listeners) fn(kx, kz); }));
      }
    }
    return wait.length ? Promise.all(wait) : null;
  }
  // The packs the window at bit (bx, bz), nx x nz bits, may read: all of a small world, else the window and AHEAD
  // bits round it. Returns a promise while any is on its way, null when all are in.
  reach(bx, bz, nx, nz) {
    const e = this.extent;
    return this.holdAll ? this.need(e.i0, e.j0, e.i1, e.j1) : this.need(bx - AHEAD, bz - AHEAD, bx + nx + AHEAD, bz + nz + AHEAD);
  }
  // Packs far from the window go (a large world only).
  trim(bx, bz, nx, nz) {
    if (this.holdAll) return;
    const x0 = Math.floor((bx - AHEAD) / BLOCK) - 1, x1 = Math.floor((bx + nx + AHEAD) / BLOCK) + 1;
    const z0 = Math.floor((bz - AHEAD) / BLOCK) - 1, z1 = Math.floor((bz + nz + AHEAD) / BLOCK) + 1;
    for (const [key, p] of this.packs) {
      if (!p || p.then) continue;
      const [kx, kz] = key.slice(key.indexOf(':') + 1).split('_').map(Number);
      if (kx < x0 || kx > x1 || kz < z0 || kz > z1) { this.packs.delete(key); this.stats.packs--; this.stats.bytes -= p.u8.length; }
    }
  }

  // One bit's piece of a pack's table, inflated: null when the bit has none, undefined when its pack is not in.
  _piece(kind, table, bx, bz) {
    if (!this.has(bx, bz)) return null;
    const kx = Math.floor(bx / BLOCK), kz = Math.floor(bz / BLOCK);
    const key = kind + ':' + kx + '_' + kz;
    let p = this.packs.get(key);
    if (p === undefined) p = this._fetch(kind, kx, kz);
    if (p === null) return null;
    if (p.then) return undefined;
    if (table >= p.nt) return null;
    const at = 24 + 8 * (256 * table + (bz - kz * BLOCK) * BLOCK + bx - kx * BLOCK);
    const off = p.dv.getUint32(at, true), len = p.dv.getUint32(at + 4, true);
    if (!len) return null;
    const t0 = performance.now();
    const out = unzlibSync(p.u8.subarray(off, off + len));
    this.stats.inflated++; this.stats.inflateMs += performance.now() - t0;
    return out;
  }

  // The nav mask of a bit as it was cut, 256 x 256 bytes (keep: held a while, for a reader far from the window).
  navBit(bx, bz, keep = false) {
    if (!keep) return this._piece('nav', 0, bx, bz);
    const key = bitKey(bx, bz);
    let a = this.navLru.get(key);
    if (a === undefined) { a = this._piece('nav', 0, bx, bz); if (a !== undefined) this.navLru.set(key, a); }
    return a;
  }
  // The area labels of a bit: per label bit (index.label_bits) the cells' local numbers, the palette to the
  // world's numbers and the local number that means none.
  labBit(bx, bz) {
    const key = bitKey(bx, bz);
    let v = this.labLru.get(key);
    if (v !== undefined) return v;
    const raw = this._piece('nav', 1, bx, bz);
    if (raw === undefined) return undefined;
    v = null;
    if (raw) {
      const u = aligned(raw), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
      const L = dv.getUint32(0, true), n = NAV_N * NAV_N;
      const heads = [];
      for (let i = 0; i < L; i++) heads.push([dv.getUint32(4 + 8 * i, true), dv.getUint32(8 + 8 * i, true)]);
      let o = 4 + 8 * L;
      v = { loc: [], pal: [], none: [] };
      for (const [np] of heads) { v.pal.push(new Uint32Array(u.buffer, u.byteOffset + o, np)); o += 4 * np; }
      for (const [, wide] of heads) {
        if (wide) { v.loc.push(new Uint16Array(u.buffer, u.byteOffset + o, n)); v.none.push(0xffff); o += 2 * n; }
        else { v.loc.push(u.subarray(o, o + n)); v.none.push(0xff); o += n; }
      }
    }
    this.labLru.set(key, v);
    return v;
  }
  // The ground of a bit: the ground and the house level in metres (64 x 64 floats each) and which region's it is.
  markBit(bx, bz) {
    const raw = this._piece('mark', 0, bx, bz);
    if (!raw) return raw;
    const u = aligned(raw), n = MARK_N * MARK_N;
    return { base: new Float32Array(u.buffer, u.byteOffset, n), top: new Float32Array(u.buffer, u.byteOffset + 4 * n, n), cover: u.subarray(8 * n, 9 * n) };
  }
  // The kerb's field of a bit, 128 x 128 bytes.
  curbBit(bx, bz) { return this._piece('mark', 1, bx, bz); }

  // A bit's ground as the window holds it, ready to copy in: the ground and the house level (floats and the
  // texture's half floats), whose it is, and the kerb. A bit outside the world reads the world's edge, as the
  // island's texture clamped at its own: the nearest bit's nearest column and row, and it is nobody's (cover 0).
  // undefined while a pack it needs is on its way.
  _ground(bx, bz) {
    const e = this.extent, M = MARK_N, n = M * M;
    const inside = bx >= e.i0 && bx < e.i1 && bz >= e.j0 && bz < e.j1;
    const raw = this._piece('mark', 0, Math.max(e.i0, Math.min(e.i1 - 1, bx)), Math.max(e.j0, Math.min(e.j1 - 1, bz)));
    if (raw === undefined) return undefined;
    const curb = inside ? this._piece('mark', 1, bx, bz) : null;
    if (curb === undefined) return undefined;
    const base = new Float32Array(n), top = new Float32Array(n), cover = new Uint8Array(n), half = new Uint16Array(2 * n);
    if (raw) {
      const u = aligned(raw), b = new Float32Array(u.buffer, u.byteOffset, n), t = new Float32Array(u.buffer, u.byteOffset + 4 * n, n);
      if (inside) { base.set(b); top.set(t); cover.set(u.subarray(8 * n, 9 * n)); }
      else {
        const cx = bx < e.i0 ? 0 : bx >= e.i1 ? M - 1 : -1, cz = bz < e.j0 ? 0 : bz >= e.j1 ? M - 1 : -1;
        for (let r = 0; r < M; r++) { const sr = cz >= 0 ? cz : r; for (let c = 0; c < M; c++) { const sc = cx >= 0 ? cx : c; base[r * M + c] = b[sr * M + sc]; top[r * M + c] = t[sr * M + sc]; } }
      }
      const toHalf = DataUtils.toHalfFloat;
      let lb = NaN, hb = 0, lt = NaN, ht = 0;
      for (let q = 0; q < n; q++) {
        const bb = base[q], tt = top[q];
        if (bb !== lb) { lb = bb; hb = toHalf(bb); }
        if (tt !== lt) { lt = tt; ht = toHalf(tt); }
        half[2 * q] = hb; half[2 * q + 1] = ht;
      }
    }
    return { base, top, cover, half, curb };
  }
  // The window's readers: a bit unpacked ahead is taken as it lies, another is unpacked now.
  navOf(bx, bz) { const w = this.warm.get(bitKey(bx, bz)); return w ? w.nav : this._piece('nav', 0, bx, bz); }
  groundOf(bx, bz) { return this.warm.get(bitKey(bx, bz)) || this._ground(bx, bz); }
  isWarm(bx, bz) { return this.warm.has(bitKey(bx, bz)); }
  // One bit unpacked ahead of a move: true when it is (or was), false while its pack is on its way.
  warmBit(bx, bz) {
    const key = bitKey(bx, bz);
    if (this.warm.has(key)) return true;
    const nav = this._piece('nav', 0, bx, bz);
    if (nav === undefined) return false;
    const g = this._ground(bx, bz);
    if (g === undefined) return false;
    g.nav = nav;
    this.warm.set(key, g);
    this.stats.warmed++;
    if (this.warm.size > WARM_MAX) this.warm.delete(this.warm.keys().next().value);
    return true;
  }
  // After a move: what was unpacked ahead and now lies in the window goes.
  usedWarm(bx, bz, nx, nz) {
    for (const key of this.warm.keys()) {
      const kx = (key % 65536) - 32768, kz = Math.floor(key / 65536) - 32768;
      if (kx >= bx && kz >= bz && kx < bx + nx && kz < bz + nz) this.warm.delete(key);
    }
  }
}
