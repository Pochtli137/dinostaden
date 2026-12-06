// Hiding in the houses (Kim 2026-10-29: "man ska också kunna göma sig i
// husen"). docs/slice-gomma.md has the rules and how they were tested.
//
// - Hiding spots: 2 to 3 per interior, found at load from the interior's own
//   data (door, inward, furniture with pos/ax/ay/w/d/h) on cells the hero can
//   walk, so any level that lists interiors in this shape gets spots without
//   a hand-made table: behind a counter, bar or kitchen bench, between
//   shelves or racks, behind crates (a table only in a room that has
//   nothing higher).
// - Crouch: a toggle (C). Crouched on a spot (within SPOT_R), no dinosaur
//   sees her unless it stands within NEAR, or within FRONT in front of her
//   (facing her, with free sight past the furniture). Crouched anywhere
//   else, the sight range is halved.
// - Furniture from COVER_H up hides a crouching hero from the other side.
// - A shot reveals her for REVEAL seconds (dinos.js: shots carry 40 m).
//
// dinos.js reads ctx.hide, else the Hide made over the level's nav
// (nav.hide, set by the constructor), else setActiveHide's. Without one the
// dinosaurs behave as before.

import { BITS, segX } from './nav.js';
import { dist2, wrap, headingOf } from './util.js';

export const HIDE = {
  SPOT_R: 0.9,       // m: crouched this close to a spot counts as on it
  NEAR: 1.5,         // m: a dinosaur this close finds her anyway
  FRONT: 3.0,        // m: ... or this close, facing her, with free sight
  FRONT_CONE: 45,    // deg either side of the dinosaur's heading
  CROUCH_RANGE: 0.5, // sight range factor when crouched off a spot
  COVER_LOW: 0.7,    // m: a room with fewer than 2 spots also takes tables and desks
  COVER_H: 0.85,     // m: furniture at least this high hides a crouching hero
                     // (her head is 0.82 to 0.97 m up in crouch_idle/crouch_walk;
                     // a 0.75 m table or desk does not hide her)
  REVEAL: 1.5,       // s: a shot shows her to anything with clear sight
  SPACING: 2.0,      // m between two spots in the same interior
  PER_ROOM: 3,       // spots per interior at most
  DOOR_MIN: 2.5,     // m from the door's inner side at least
};

const DEG = Math.PI / 180;

// Furniture as an oriented rectangle, whatever the source writes:
// pos [x, z] | [x, y, z] | {x, z}; axes ax/ay or yaw; size w/d/h or size [].
function rect(f) {
  const p = Array.isArray(f.pos) ? (f.pos.length >= 3 ? [f.pos[0], f.pos[2]] : f.pos) : f.pos ? [f.pos.x, f.pos.z] : [f.x, f.z];
  let ax = f.ax, ay = f.ay;
  if (!ax) {
    const y = f.yaw ?? f.rot ?? 0;
    ax = [Math.cos(y), Math.sin(y)];
  }
  if (!ay) ay = [-ax[1], ax[0]];
  const s = f.size || [];
  const w = f.w ?? s[0] ?? 1, d = f.d ?? s[1] ?? 1, h = f.h ?? s[2] ?? 1;
  return { type: f.type || 'prop', room: f.room || null, cx: p[0], cz: p[1], ax, ay, hw: w / 2, hd: d / 2, h, z0: f.z0 || 0 };
}

// Does the segment a-b cross the rectangle r? Slab test in its own axes.
function segRect(ax, az, bx, bz, r, grow = 0) {
  const ux = ax - r.cx, uz = az - r.cz, vx = bx - r.cx, vz = bz - r.cz;
  const a1 = ux * r.ax[0] + uz * r.ax[1], a2 = ux * r.ay[0] + uz * r.ay[1];
  const b1 = vx * r.ax[0] + vz * r.ax[1], b2 = vx * r.ay[0] + vz * r.ay[1];
  let t0 = 0, t1 = 1;
  for (const [p, q, e] of [[a1, b1, r.hw + grow], [a2, b2, r.hd + grow]]) {
    const dd = q - p;
    if (Math.abs(dd) < 1e-9) { if (p < -e || p > e) return false; continue; }
    let s0 = (-e - p) / dd, s1 = (e - p) / dd;
    if (s0 > s1) [s0, s1] = [s1, s0];
    t0 = Math.max(t0, s0); t1 = Math.min(t1, s1);
    if (t0 > t1) return false;
  }
  return true;
}

function inRect(x, z, r, grow = 0) {
  const ux = x - r.cx, uz = z - r.cz;
  return Math.abs(ux * r.ax[0] + uz * r.ax[1]) <= r.hw + grow && Math.abs(ux * r.ay[0] + uz * r.ay[1]) <= r.hd + grow;
}

// Cover: at least COVER_H high, standing on the floor, and wide enough to
// crouch behind (a counter, a desk, crates, a rack; not a 0.5 m pedestal, a
// picture on the wall or a mirror).
const isCover = (r, h = HIDE.COVER_H) => r.h >= h && Math.min(r.hw, r.hd) * 2 >= 0.3 && Math.max(r.hw, r.hd) * 2 >= 0.95 && r.z0 < 0.3;

const KIND = (type) => /counter|desk|bar|kitchen|stove/.test(type) ? 'bakom disken'
  : /rack|shelf|gondola|frames|fridge|rail/.test(type) ? 'mellan hyllorna'
  : /table/.test(type) ? 'bakom bordet'
  : /crates/.test(type) ? 'bakom lådorna'
  : 'bakom ' + type;

// Door as [middle, inward] whatever the source writes: a segment [[x,z],[x,z]],
// a point, or {x, z}; inward [x, z] or derived from the floor polygon.
function doorOf(it) {
  const d = it.door || it.entrance || (it.doors && it.doors[0]);
  if (!d) return null;
  let m;
  if (Array.isArray(d) && Array.isArray(d[0])) m = [(d[0][0] + d[1][0]) / 2, (d[0][1] + d[1][1]) / 2];
  else if (Array.isArray(d)) m = d.length >= 3 ? [d[0], d[2]] : d;
  else m = [d.x, d.z];
  let n = it.inward;
  if (!n && it.poly) {
    let cx = 0, cz = 0;
    for (const [x, z] of it.poly) { cx += x; cz += z; }
    cx /= it.poly.length; cz /= it.poly.length;
    const l = Math.hypot(cx - m[0], cz - m[1]) || 1;
    n = [(cx - m[0]) / l, (cz - m[1]) / l];
  }
  return { x: m[0], z: m[1], nx: n ? n[0] : 0, nz: n ? n[1] : 0 };
}

function bboxOf(poly, pad) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return [x0 - pad, z0 - pad, x1 + pad, z1 + pad];
}

// The hiding spots of one interior. level gives interiorAt (the spot must
// lie in this interior) and nav (hero-walkable, reachable from the door).
// stats (optional) counts why candidates were dropped, for tests.
// fromStreet: judge "out of sight" from 1.5 m outside the door instead of
// from just inside it (the fallback for an open room: through the doorway
// from the street, less of the room shows).
export function spotsFor(it, level, coverH = HIDE.COVER_H, stats = null, fromStreet = false) {
  const why = (k) => { if (stats) stats[k] = (stats[k] || 0) + 1; };
  const nav = level.nav;
  const door = doorOf(it);
  if (!nav || !door) return [];
  const rects = (it.furniture || []).map(rect);
  const cover = rects.filter((r) => isCover(r));
  const inX = door.x + door.nx * 0.8, inZ = door.z + door.nz * 0.8;
  const eye = fromStreet ? { x: door.x - door.nx * 1.5, z: door.z - door.nz * 1.5 } : { x: inX, z: inZ };
  const comp = nav.comp && nav.comp[BITS.hero];
  const dk = nav.nearestOk(inX, inZ, BITS.hero, 2);
  const doorComp = comp && dk >= 0 ? comp[dk] : null;
  // Sight against the walls near this room only: the whole island has
  // thousands of wall segments, and nav.los tests every one of them.
  const bb = bboxOf(it.poly || [[door.x, door.z]], 3);
  const near = (nav.walls || []).filter((w) => Math.max(w[0], w[2]) >= bb[0] && Math.min(w[0], w[2]) <= bb[2] && Math.max(w[1], w[3]) >= bb[1] && Math.min(w[1], w[3]) <= bb[3]);
  const los = (ax, az, bx, bz) => !near.some((w) => segX(ax, az, bx, bz, w[0], w[1], w[2], w[3]) !== null);
  // Out of sight from just inside the door: a wall, a tall shelf (both
  // wall segments) or a piece of cover furniture between.
  const hiddenFrom = (x, z, px, pz) => !los(x, z, px, pz) || cover.some((r) => segRect(x, z, px, pz, r) && !inRect(px, pz, r, 0.05));
  const cands = [];
  rects.forEach((r, fi) => {
    if (!isCover(r, coverH)) return;
    const sides = [];
    for (const s of [1, -1]) {
      sides.push([r.ay[0] * s, r.ay[1] * s, r.hd]);
      sides.push([r.ax[0] * s, r.ax[1] * s, r.hw]);
    }
    for (const [nx, nz, half] of sides) {
      for (const off of [0.5, 0.65, 0.8]) {
        const x = r.cx + nx * (half + off), z = r.cz + nz * (half + off);
        if (!nav.ok(x, z, BITS.hero)) { why('cell'); continue; }
        if (level.interiorAt && level.interiorAt(x, z) !== it) { why('room'); continue; }
        if (Math.hypot(x - inX, z - inZ) < HIDE.DOOR_MIN) { why('door_near'); continue; }
        const k = nav.index(x, z);
        if (doorComp !== null && comp[k] !== doorComp) { why('unreached'); continue; }
        if (!hiddenFrom(eye.x, eye.z, x, z)) { why('seen_from_door'); continue; }
        // Enclosure: of 16 rays 1.2 m long, how many are stopped by walls
        // or furniture (cells the hero cannot enter).
        let shut = 0;
        for (let a = 0; a < 16; a++) {
          const t = (a * Math.PI) / 8, ex = x + Math.sin(t) * 1.2, ez = z - Math.cos(t) * 1.2;
          if (!nav.gridLos(x, z, ex, ez, BITS.hero) || !los(x, z, ex, ez)) shut++;
        }
        const low = r.h < 1.7 ? 2 : 0;
        cands.push({ x, z, fi, type: r.type, kind: KIND(r.type), room: r.room, score: shut + low + 0.1 * Math.hypot(x - inX, z - inZ) });
        break;
      }
    }
  });
  cands.sort((a, b) => b.score - a.score);
  const out = [], usedType = new Set();
  // First pass: one spot per kind of place; second: fill up to PER_ROOM.
  for (const pass of [0, 1]) {
    for (const c of cands) {
      if (out.length >= HIDE.PER_ROOM) break;
      if (out.includes(c)) continue;
      if (pass === 0 && usedType.has(c.kind)) continue;
      if (out.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < HIDE.SPACING)) continue;
      out.push(c);
      usedType.add(c.kind);
    }
  }
  return out.map((c, i) => ({
    id: (it.id ?? it.name ?? 'rum') + '#' + i, interior: it.id ?? null, x: +c.x.toFixed(3), z: +c.z.toFixed(3),
    kind: c.kind, furniture: c.type, room: c.room, score: +c.score.toFixed(2),
  }));
}

export class Hide {
  constructor(level) {
    this.level = level;
    this.nav = level.nav;
    this.spots = [];
    this.byInterior = new Map();
    this.cover = new Map();
    // The whole island (city.js): the nav grid is a 320 m window, and a spot
    // is tested on its cells. Interiors outside the window are done with the
    // window moved over them, and the window goes back where it was.
    const nav = this.nav, list = level.interiors || [];
    const city = !!(nav && nav.full && nav.recentre);
    const inWin = (it) => (it.poly || []).every(([x, z]) => nav.index(x - 3, z - 3) >= 0 && nav.index(x + 3, z + 3) >= 0);
    const back = city ? [nav._cx, nav._cz] : null;
    const todo = new Set(list);
    let moves = 0;
    while (todo.size) {
      let batch = [...todo].filter((it) => !city || inWin(it));
      if (!batch.length) {
        const it = todo.values().next().value, d = doorOf(it);
        if (d && nav.recentre(d.x, d.z, true)) moves++;
        batch = [...todo].filter(inWin);
        if (!batch.length) batch = [it];
      }
      for (const it of batch) { todo.delete(it); this._spotsOf(it, level); }
    }
    if (city && moves) nav.recentre(back[0], back[1], true);
    this.windowMoves = moves;
    this.reset();
    // dinos.js finds the Hide on the nav it already gets every frame, so
    // making one is enough to switch the rules on (no module singleton to
    // share between copies of this module, e.g. after a hot reload).
    if (this.nav) this.nav.hide = this;
  }

  _spotsOf(it, level) {
    {
      let s = spotsFor(it, level);
      // A café with only tables and a bar: behind a table too (it hides her
      // less, but the spot rule does not ask how high the furniture is).
      if (s.length < 2) s = spotsFor(it, level, HIDE.COVER_LOW);
      // An open room (everything in sight from inside the door): out of
      // sight from the street through the doorway.
      if (s.length < 2) { const t = spotsFor(it, level, HIDE.COVER_LOW, null, true); if (t.length > s.length) s = t; }
      this.byInterior.set(it, s);
      this.spots.push(...s);
      this.cover.set(it, (it.furniture || []).map(rect).filter((r) => isCover(r)));
    }
  }

  reset() {
    this.crouch = false;
    this.revealedUntil = -1;
    this.t = null;
    this.inside = null;
    this.spot = null;
  }

  setCrouch(on) { this.crouch = !!on; return this.crouch; }
  toggleCrouch() { return this.setCrouch(!this.crouch); }

  // Once per frame (dinos.js calls it lazily too, once per t). input.sprint
  // while moving stands her up; dead, she is not crouching.
  update(t, hero, input) {
    if (this.t === t && !input) return this;
    this.t = t;
    if (!hero || hero.dead) this.crouch = false;
    if (input && input.sprint && (input.forward || input.back || input.left || input.right)) this.crouch = false;
    const it = hero && this.level.interiorAt ? this.level.interiorAt(hero.pos.x, hero.pos.z) : null;
    this.inside = it || null;
    this.spot = null;
    if (it && this.crouch) {
      let bd = HIDE.SPOT_R;
      for (const s of this.byInterior.get(it) || []) {
        const d = dist2(s.x, s.z, hero.pos.x, hero.pos.z);
        if (d <= bd) { bd = d; this.spot = s; }
      }
    }
    return this;
  }
  sync(t, hero) { return this.t === t ? this : this.update(t, hero); }

  reveal(t) { this.revealedUntil = Math.max(this.revealedUntil, t + HIDE.REVEAL); }
  revealed(t) { return t < this.revealedUntil; }

  // Cover furniture of the interiors at either end crosses a-b.
  covered(ax, az, bx, bz) {
    const its = new Set([this.inside, this.level.interiorAt ? this.level.interiorAt(ax, az) : null]);
    for (const it of its) {
      if (!it) continue;
      for (const r of this.cover.get(it) || []) if (segRect(ax, az, bx, bz, r) && !inRect(bx, bz, r, 0.05) && !inRect(ax, az, r, 0.05)) return true;
    }
    return false;
  }

  // Can a dinosaur at (x, z) facing `heading`, with sight range `range`, see
  // the hero at (hx, hz)? Walls are the caller's nav.los; this is the rest.
  // Returns false or true; why (for tests) in this.why.
  canSee(t, x, z, heading, range, hx, hz) {
    const d = dist2(x, z, hx, hz);
    const crouched = this.crouch && !this.revealed(t);
    if (!crouched) { this.why = 'sight'; return d <= range; }
    if (this.spot) {
      if (d <= HIDE.NEAR) { this.why = 'near'; return true; }
      if (d <= HIDE.FRONT) {
        const off = Math.abs(wrap(headingOf(hx - x, hz - z) - heading));
        if (off <= HIDE.FRONT_CONE * DEG && !this.covered(x, z, hx, hz)) { this.why = 'front'; return true; }
      }
      this.why = 'hidden';
      return false;
    }
    if (d > range * HIDE.CROUCH_RANGE) { this.why = 'far'; return false; }
    if (d > HIDE.NEAR && this.covered(x, z, hx, hz)) { this.why = 'cover'; return false; }
    this.why = 'crouched';
    return true;
  }

  state() {
    return { crouch: this.crouch, inside: this.inside ? (this.inside.id ?? true) : null, spot: this.spot ? this.spot.id : null, revealed: this.t != null && this.revealed(this.t) };
  }
}

let active = null;
export function setActiveHide(h) { active = h || null; return active; }
export function activeHide() { return active; }
