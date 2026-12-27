// The roofs as a floor she can stand on (docs/takflyg.md; a prototype behind ?takflyg=1, Kim 2026-12-27:
// "kan landa på hustak i gamla stan och där uppe är det fler uppdrag"). The game is flat (nav.js): she
// walks on y = 0 and the houses are walls. Up here she walks on a height per nav cell, the top of the
// built houses (roof slopes, ridges, dormers, chimneys) as the picture draws them, baked from the tiles'
// own meshes by scripts/tak_baka.mjs into assets/city/roofs/:
//   index.json   the cell (0.25 m, the nav's own cells), the tiles that hold a roof
//   <tile>.bin   256 x 256 Uint16, value * q = metres over the sea as drawn (on the hills), 0 = no roof
// Bake again after the tiles or the hills are built again.
//
// The rules (ROOF, one line a value). No jumps and no drainpipes (the order for the prototype left them out): she comes up here on
// the pterosaur's back and leaves the same way.
//   * a roof steeper than SLIDE_DEG she cannot walk up, and on one she slides down it;
//   * a step up of more than STEP m is a wall (a chimney, a dormer's side, a taller house);
//   * the eaves are a wall too: no step off a roof, and none down more than DROP m.
// (the first bake's rules had a jump and drainpipes for what a step does not reach; without them a step is a little higher)
// hero.js moves her (hero.alt); this file answers what is under her.

import { rideLift } from './terrain.js';
import { DEG, dist2 } from './util.js';

export const ROOF = {
  STEP: 0.7,          // m up she steps (the kerb between a roof's slope and its flat top is 0.5 to 0.6 on Börshuset)
  DROP: 0.8,          // m down she steps: more is an edge, and an edge is a wall
  SAME: 0.75,         // m: cells further apart in height than this are not one surface
  SLIDE_DEG: 56,      // a steeper roof she slides down
  SLIDE_V: 3.5,       // m/s down a roof too steep
  R: 0.28,            // m: her feet's circle against chimneys, dormers and the eaves
  FETCH_R: 110,       // m: roof tiles this near are fetched
  PAD_DEG: 38,        // the steepest roof the pterosaur sets its feet on
  PAD_R: 1.1,         // m round its feet that must be one roof
  PAD_HER: [1.7, 2.6],   // m from its feet she is set down: the nearest firm place between these
};
const TAN_SLIDE = Math.tan(ROOF.SLIDE_DEG * DEG), TAN_PAD = Math.tan(ROOF.PAD_DEG * DEG);

export class Roofs {
  constructor(base, index) {
    this.base = base;
    this.cell = index.cell; this.n = index.n; this.q = index.q;
    this.size = this.n * this.cell;
    this.tiles = new Map();          // 'i,j' -> { id, x0, z0, state, h: Uint16Array }
    for (const t of index.tiles) this.tiles.set(this._key(t.x0 + 1, t.z0 + 1), { id: t.id, x0: t.x0, z0: t.z0, state: 'idle', h: null });
    this._last = null;               // the tile the last query hit
    this._needAt = null;
    this.stats = { fetched: 0, bytes: 0 };
  }

  // An area without the index has no roofs to stand on.
  static async load(base) {
    const index = await fetch(base + 'roofs/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!index || !Array.isArray(index.tiles) || !index.tiles.length) return null;
    return new Roofs(base + 'roofs/', index);
  }

  _key(x, z) { return Math.floor(x / this.size) + ',' + Math.floor(z / this.size); }

  // Fetch the roof tiles round a place (called now and then; the files are 131 kB each before gzip).
  // Resolves when the ones asked for now are in.
  need(x, z, r = ROOF.FETCH_R) {
    if (this._needAt && dist2(x, z, this._needAt.x, this._needAt.z) < 8 && r <= this._needAt.r) return this._needP || Promise.resolve();
    this._needAt = { x, z, r };
    const jobs = [];
    for (const t of this.tiles.values()) {
      if (t.state !== 'idle') { if (t.job) jobs.push(t.job); continue; }
      const dx = Math.max(t.x0 - x, 0, x - t.x0 - this.size), dz = Math.max(t.z0 - z, 0, z - t.z0 - this.size);
      if (Math.hypot(dx, dz) > r) continue;
      t.state = 'loading';
      t.job = fetch(this.base + t.id + '.bin').then((res) => (res.ok ? res.arrayBuffer() : null)).then((b) => {
        t.job = null;
        if (!b || b.byteLength !== this.n * this.n * 2) { t.state = 'failed'; return; }
        t.h = new Uint16Array(b); t.state = 'ready';
        this.stats.fetched++; this.stats.bytes += b.byteLength;
      }).catch(() => { t.job = null; t.state = 'idle'; });
      jobs.push(t.job);
    }
    return (this._needP = Promise.all(jobs));
  }

  // The top of the houses in the cell at (x, z), metres over the sea as drawn; 0 where there is none.
  top(x, z) {
    let t = this._last;
    if (!t || x < t.x0 || z < t.z0 || x >= t.x0 + this.size || z >= t.z0 + this.size) {
      t = this.tiles.get(this._key(x, z));
      if (!t) return 0;
      this._last = t;
    }
    if (!t.h) return 0;
    const j = Math.floor((x - t.x0) / this.cell), i = Math.floor((z - t.z0) / this.cell);
    return t.h[i * this.n + j] * this.q;
  }

  // What she stands on at (x, z): the cells round the point blended, leaving out the ones that are
  // another surface (more than SAME off the cell she is in: the street past the eaves, a chimney).
  surface(x, z) {
    const h0 = this.top(x, z);
    if (!h0) return 0;
    const c = this.cell, fx = x / c - 0.5, fz = z / c - 0.5;
    const j0 = Math.floor(fx), i0 = Math.floor(fz), tx = fx - j0, tz = fz - i0;
    let sum = 0, wsum = 0;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const w = (b ? tx : 1 - tx) * (a ? tz : 1 - tz);
      if (w <= 0) continue;
      const h = this.top((j0 + b + 0.5) * c, (i0 + a + 0.5) * c);
      if (!h || Math.abs(h - h0) > ROOF.SAME) continue;
      sum += h * w; wsum += w;
    }
    return wsum > 0 ? sum / wsum : h0;
  }

  // The fall of the roof at (x, z): { tan, dx, dz } with (dx, dz) pointing down it (unit, or 0).
  slope(x, z) {
    const h0 = this.surface(x, z), d = this.cell;
    if (!h0) return { tan: 0, dx: 0, dz: 0 };
    const side = (ox, oz) => { const h = this.surface(x + ox, z + oz); return h && Math.abs(h - h0) < ROOF.SAME ? h - h0 : null; };
    const xp = side(d, 0), xm = side(-d, 0), zp = side(0, d), zm = side(0, -d);
    const gx = xp != null && xm != null ? (xp - xm) / (2 * d) : xp != null ? xp / d : xm != null ? -xm / d : 0;
    const gz = zp != null && zm != null ? (zp - zm) / (2 * d) : zp != null ? zp / d : zm != null ? -zm / d : 0;
    const tan = Math.hypot(gx, gz);
    return tan > 1e-4 ? { tan, dx: -gx / tan, dz: -gz / tan } : { tan: 0, dx: 0, dz: 0 };
  }

  // May her feet's circle stand at (x, z), coming from height alt? No where something stands in the way
  // (more than STEP up) and no where the roof ends (nothing under a part of the circle, or a drop).
  blocked(x, z, alt) {
    const r = ROOF.R, k = r * 0.7071, up = alt + ROOF.STEP, down = alt - ROOF.DROP;
    const bad = (qx, qz) => { const h = this.surface(qx, qz); return !h || h > up || h < down; };
    return bad(x, z) || bad(x + r, z) || bad(x - r, z) || bad(x, z + r) || bad(x, z - r) || bad(x + k, z + k) || bad(x - k, z + k) || bad(x + k, z - k) || bad(x - k, z - k);
  }

  // Her step from (ox, oz) to p up here (p is changed in place): chimneys, dormers, taller houses and the
  // eaves are walls, a roof too steep cannot be walked up, and on one she slides. Returns her height after it.
  walk(p, ox, oz, alt, dt) {
    const s = this.slope(ox, oz), steep = s.tan > TAN_SLIDE;
    if (steep) {
      // down it, and no step of her own up it
      const up = (p.x - ox) * -s.dx + (p.z - oz) * -s.dz;
      if (up > 0) { p.x += s.dx * up; p.z += s.dz * up; }
      p.x += s.dx * ROOF.SLIDE_V * dt; p.z += s.dz * ROOF.SLIDE_V * dt;
    }
    const bad = (x, z) => {
      if (this.blocked(x, z, alt)) return true;
      if (steep) return false;
      // onto a roof too steep, upward: no
      return this.surface(x, z) > alt + 0.02 && this.slope(x, z).tan > TAN_SLIDE;
    };
    if (bad(p.x, p.z)) {
      if (!bad(p.x, oz)) p.z = oz;
      else if (!bad(ox, p.z)) p.x = ox;
      else { p.x = ox; p.z = oz; }
    }
    return this.surface(p.x, p.z) || alt;
  }

  // Room to stand at (x, z): one roof under her and round her, not too steep.
  firm(x, z, tan = TAN_SLIDE) {
    const h = this.surface(x, z);
    if (!h || this.slope(x, z).tan > tan) return false;
    for (const [ox, oz] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) { const q = this.surface(x + ox, z + oz); if (!q || Math.abs(q - h) > ROOF.SAME) return false; }
    return true;
  }

  // A place the pterosaur can set its feet at (x, z) with her beside it: { x, y, z, her: { x, z } } or null.
  // (one roof PAD_R round its feet, no steeper than PAD_DEG, and a firm place for her a step or two away
  // that she can walk to from its feet). to: { x, z } she is set down on the side towards (the star);
  // without it, the first place found.
  pad(x, z, to = null) {
    const y = this.surface(x, z);
    if (!y || this.slope(x, z).tan > TAN_PAD) return null;
    const R = ROOF.PAD_R;
    for (let a = 0; a < 8; a++) { const q = this.surface(x + Math.cos(a * Math.PI / 4) * R, z + Math.sin(a * Math.PI / 4) * R); if (!q || Math.abs(q - y) > R * TAN_PAD + 0.3) return null; }
    let best = null, bd = 1e9;
    for (const d of ROOF.PAD_HER) for (let a = 0; a < 8; a++) {
      const hx = x + Math.cos(a * Math.PI / 4) * d, hz = z + Math.sin(a * Math.PI / 4) * d;
      if (!this.firm(hx, hz) || Math.abs(this.surface(hx, hz) - y) > d * TAN_SLIDE) continue;
      // she can walk between them
      if (!this.straight(x, z, hx, hz)) continue;
      if (!to) return { x, y, z, her: { x: hx, z: hz } };
      const far = dist2(hx, hz, to.x, to.z);
      if (far < bd) { bd = far; best = { x, y, z, her: { x: hx, z: hz } }; }
    }
    return best;
  }

  // Can she walk straight from a to b up here, by the rules of walk(): nothing in the way, no edge, nothing too steep.
  straight(ax, az, bx, bz) {
    const d = dist2(ax, az, bx, bz), n = Math.max(1, Math.ceil(d / 0.2));
    let alt = this.surface(ax, az);
    if (!alt) return false;
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      if (this.blocked(x, z, alt) || this.slope(x, z).tan > TAN_SLIDE) return false;
      alt = this.surface(x, z);
    }
    return true;
  }

  // What her figure's place is raised by on a roof at height alt (as drawn): the picture lifts a figure
  // by the street under its feet (terrain.js rideLift), and the roof is where the picture has it.
  rise(x, z, alt) { return alt ? alt - rideLift(x, z, x, 2, z) : 0; }

  state() {
    let ready = 0;
    for (const t of this.tiles.values()) if (t.state === 'ready') ready++;
    return { tiles: this.tiles.size, ready, ...this.stats };
  }
}
