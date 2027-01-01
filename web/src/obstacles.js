// The one place where a standing thing reports its footprint (docs/kod.md
// Kollisioner). Everything put out in code (the side quests' sets, the
// bicycles, Kastellholmen's things, the dressing's pots, the beacons' kit)
// goes through here, so that
//   - the nav knows it: the walkers' bits are taken off the cells it covers,
//     each by its own radius, on the island's whole grid and in the window,
//     and the crowd, the followers, the dinosaurs and the bots plan round it;
//   - it is solid: push() takes a circle out of its boxes (hero.js,
//     people.js, follow.js, bike.js, sido/npc.js call it after nav.collide),
//     so nobody cuts its corner and she slides along it.
//
//   const T = thingsOf(level.nav);              one per nav, made when first asked
//   const h = T.addBox({ x, z, hw, hd, rot });  a box in plan (rot: about y, as Object3D.rotation.y)
//   const h = T.addCircle(x, z, r);
//   const h = T.addObject(obj);                 from the object's real geometry, cut between
//                                               OBST.BAND over the ground, in the object's own frame
//   const h = T.track(obj);                     the same, made again when the object or a part of
//                                               it moves, appears or goes (looked at every TRACK_S)
//   T.remove(h);   T.update(dt) every frame;    T.push(p, r) -> true when p was moved
//   T.escape(p, r, ok, force)                   out of a thing she stands in the middle of, or (force)
//   T.pinched(p, r, ok)                         out of a crevice between a thing and a wall (hero.js)
//
// A footprint that would cut a street in two for a walker (the hero's cells
// on one side no longer joined to those on the other, inside a window round
// it) is not taken off that walker's cells: it is logged and kept in
// T.cuts, and scripts/kollision.mjs fails on it. The walls stay where they
// are: this is only for what is put out after the nav was made.

import { BITS } from './nav.js';

export const OBST = {
  BAND: [0.25, 1.2],       // m over the ground: what a body walks into (a kerb is under it, a sign over it)
  CELL: 0.125,             // m, the raster a footprint is read in
  SLACK: 0.07,             // m less than the walker's radius when its cells are taken: push() decides the last bit, not the grid
  BUCKET: 2,               // m, the boxes' grid
  REACH: 0.6,              // m, the largest circle push() is asked for
  ASKEW: 0.8,              // a part that fills less of its box than this is tried turned (FIT_STEP degrees a step)
  FIT_STEP: 5,
  SPARSE: 0.35,            // a part of a footprint that fills less of its box than this (a ring, an L) is cut in blocks
  BLOCK: 4,                // cells a side of such a block (0.5 m)
  BIG: 256,                // cells: only parts larger than this are cut in blocks
  ROOM: 0.375,             // m: a part whose box holds an empty square this large (the gap between two stools) is cut in blocks too
  TRACK_S: 0.4,            // s between looks at the tracked objects
  MOVED: 0.05,             // m a tracked box may move before its cells are made again
  CUT_PAD: 3,              // m round a footprint: the window the cut test looks in
  PROTECT: 0.25,           // m round a kept place (protect) where no cell is taken
  LANE: 0.45,              // m to each side of a door's walking line (and round a star spot) that optional things are cut back to: her radius and 0.1 m
  CUT_MIN: 12,             // cells: a part smaller than this is a pocket, not a street
  MIN_HALF: 0.04,          // m, the thinnest half side of a box
  PINCH: 0.03,             // m a circle may be in a thing after a step, between it and a wall, before the step is not taken
  OUT_M: 5,                // m: how far escape() looks for a free place for someone standing in a thing
  OUT_STEP: 0.25,          // m between the rings it looks in
  ROOMY: 48,               // cells of her ground joined to a place (3 m²) for escape() to take it for a street's side and not a pocket
  TRY_M: 0.4,              // m: the step pinched() tries each way
};
const THING = 64;   // a cell a thing took walkers' bits from (never a walker's own bit: nav.js BITS are 1 to 8, the farm's 16 and 32)
// the walkers' bits and radii: nav.js BITS, and the farm's small and large animals (farm.js ANIMAL: 16 and 32)
const RADII = { [BITS.hero]: 0.35, [BITS.raptor]: 0.5, [BITS.trex]: 1.6, [BITS.trike]: 1.1, 16: 0.42, 32: 0.9 };
const ALL_BITS = 63;

// May a walker of the hero's cells stand at (x, z), as far as the walls go? nav.ok(), and also a
// cell that only a thing took: push() decides how near a thing she comes, exactly, and a cell
// of CELL m is too coarse to (a cell taken 0.28 m from a box reaches 0.45 m from it, and she
// stuck to a stand she should slide along). For the fallbacks after nav.collide and push();
// the planners keep to nav.ok().
export function standOk(nav, x, z) { return nav.ok(x, z, BITS.hero) || (!!nav.things && nav.things.floor(x, z)); }

// The things after the walls, for a walker's step from (ox, oz) to p (after nav.collide): out of
// every box, the walls once more, and where a wall then holds her in a thing (pinched between the
// two) she stays where she was: no step that ends in a thing unless she already stood in one.
// Without this the two pushed her back and forth and she shook. True when a thing moved her.
export function solid(nav, p, r, ox, oz) {
  const T = nav.things;
  if (!T || !T.push(p, r)) return false;
  nav.collide(p, r);
  if (T.blocked(p.x, p.z, r - OBST.PINCH) && !T.blocked(ox, oz, r - OBST.PINCH)) { p.x = ox; p.z = oz; }
  return true;
}

export function thingsOf(nav) {
  if (!nav) return null;
  return nav.things || (nav.things = new Obstacles(nav));
}

// The level's own loose geometry, baked (scripts/kollision_baka.mjs -> <area>/things.json): boxes
// for what the tiles' meshes have standing on walkable cells. Optional, each of them: the part
// of one that stands in a door's walking line (a door's own leaf in its doorway, the corner of a
// shelf beside it) is cut away and the rest of it is solid; one that would close a way is left
// out. ?saker=0: without the file.
export async function loadBaked(level) {
  const nav = level && level.nav;
  if (!nav || !level.base || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('saker') === '0')) return 0;
  // (the world of several regions, city.js: every part's file, as one)
  const get = (base) => fetch(base + 'things.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  let d = null;
  if (level.parts) {
    // (asked for only where the set's index says the part has the file: a block has none)
    const all = (await Promise.all(level.parts.filter((p) => !p.index || p.index.things).map((p) => get(p.base)))).filter((q) => q && Array.isArray(q.boxes));
    d = { kinds: [], boxes: [] };
    for (const q of all) { const at = d.kinds.length; d.kinds.push(...(q.kinds || [])); for (const b of q.boxes) d.boxes.push([b[0], b[1], b[2], b[3], b[4], b[5] + at]); }
  } else d = await get(level.base);
  if (!d || !Array.isArray(d.boxes) || level.nav !== nav) return 0;
  const T = thingsOf(nav), DEG = Math.PI / 180;
  // the star spots and both sides of every door stay hers: their cells are kept, and an optional
  // thing is cut back to LANE m from the line she walks through the door (1.2 m out to 1.2 m in)
  const keep = [], L = level.data || {};
  for (const s of L.star_spots || []) { keep.push([s.pos[0], s.pos[2]]); T.lane(s.pos[0], s.pos[2], s.pos[0], s.pos[2]); }
  for (const it of L.interiors || []) {
    if (!it.door) continue;
    const [[ax, az], [bx, bz]] = it.door, [nx, nz] = it.inward || [0, 0], mx = (ax + bx) / 2, mz = (az + bz) / 2;
    for (const d of [-1.2, -0.6, 0, 0.6, 1.2]) keep.push([mx + nx * d, mz + nz * d]);
    T.lane(mx - nx * 1.2, mz - nz * 1.2, mx + nx * 1.2, mz + nz * 1.2);
  }
  T.protect(keep);
  // what a room's door has standing in the street, said with the room (city.json interiors[].solids, boxes as the
  // file's: Storkyrkan's portal, tools/slice/storkyrkan.py): it stands out of the wall less than her radius, where
  // she has no cell, so the bake, which looks on cells she may walk, never sees it
  for (const it of L.interiors || []) for (const b of it.solids || []) T.addBox({ x: b[0], z: b[1], hw: b[2], hd: b[3], rot: b[4] * DEG }, { owner: 'nivå:' + (b[5] || 'dörr'), optional: true });
  // and what a landmark's wall has standing outside the line that stops her, by less than her radius (city.json
  // solids, scripts/kollision_vagg.mjs: the grille and the tile panels of the station's wall on Munkbroleden)
  for (const b of L.solids || []) T.addBox({ x: b[0], z: b[1], hw: b[2], hd: b[3], rot: b[4] * DEG }, { owner: 'nivå:' + (b[5] || 'vägg'), optional: true });
  for (const b of d.boxes) T.addBox({ x: b[0], z: b[1], hw: b[2], hd: b[3], rot: b[4] * DEG }, { owner: 'nivå:' + (d.kinds[b[5]] || ''), optional: true });
  T.stats.baked = d.boxes.length;
  return d.boxes.length;
}

export class Obstacles {
  constructor(nav) {
    this.nav = nav;
    this.boxes = new Map();      // id -> box
    this.buckets = new Map();    // bucket key -> [box]
    this.orig = new Map();       // cell (island index) -> its bits before anything was taken
    this.tracked = [];
    this.cuts = [];
    this.n = 0; this.t = 0; this.trackT = 0;
    this.stats = { boxes: 0, cells: 0, pushes: 0, tracked: 0, remade: 0, left: 0 };
    const r = nav.radius || {};
    this.radii = { ...RADII };
    for (const [name, bit] of Object.entries(BITS)) if (r[name]) this.radii[bit] = r[name];
  }

  // ------------------------------------------------------------ the grid (the island's whole one where there is one)
  // (over bits, city.js BitNav: the island's grid is a window that moves, so the cells are counted in the world's
  // whole extent, nav.ww x nav.wh from (nav.wx0, nav.wz0), and read and written through worldGet and worldSet)
  get _m() { return this.nav.full || this.nav.mask; }
  get _far() { return this.nav.worldGet ? this.nav : null; }
  get _w() { return this.nav.worldGet ? this.nav.ww : this.nav.full ? this.nav.fw : this.nav.w; }
  get _h() { return this.nav.worldGet ? this.nav.wh : this.nav.full ? this.nav.fh : this.nav.h; }
  get _x0() { return this.nav.worldGet ? this.nav.wx0 : this.nav.full ? this.nav.fx0 : this.nav.x0; }
  get _z0() { return this.nav.worldGet ? this.nav.wz0 : this.nav.full ? this.nav.fz0 : this.nav.z0; }
  _set(k, v) {
    const nav = this.nav;
    if (nav.worldSet) { nav.worldSet(k, v); return; }
    this._m[k] = v;
    if (nav.full && nav.mask && nav.j0 !== undefined) {
      const j = (k % nav.fw) - nav.j0, i = Math.floor(k / nav.fw) - nav.i0;
      if (j >= 0 && i >= 0 && j < nav.w && i < nav.h) nav.mask[i * nav.w + j] = v;
    }
  }

  // Places that must stay hers whatever is put out (the star spots, the doors' two sides): no
  // cell within PROTECT m of one is taken, and a footprint that would leave one in a pocket of
  // its own counts as closing a way, however small the pocket.
  protect(points, r = OBST.PROTECT) {
    const nav = this.nav, c = nav.cell, W = this._w, H = this._h, X0 = this._x0, Z0 = this._z0, R = Math.ceil(r / c);
    this.kept = this.kept || new Set();
    for (const [x, z] of points) {
      const j0 = Math.floor((x - X0) / c), i0 = Math.floor((z - Z0) / c);
      for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) {
        const j = j0 + dj, i = i0 + di;
        if (j < 0 || i < 0 || j >= W || i >= H || (di * di + dj * dj) * c * c > r * r) continue;
        this.kept.add(i * W + j);
      }
    }
  }

  // A line she must always be able to walk (through a door), or a place (a star spot: a line of
  // no length): an optional thing gives way to it. The part of its box nearer the line than
  // LANE m is cut away (_clip) and the rest stays solid, so a shelf beside a door is a shelf and
  // she still never sticks in the door.
  lane(ax, az, bx, bz) { (this.lanes || (this.lanes = [])).push([ax, az, bx, bz]); }
  _laneDist(x, z) {
    let best = Infinity;
    for (const [ax, az, bx, bz] of this.lanes) {
      const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)) : 0;
      const d = Math.hypot(x - ax - vx * t, z - az - vz * t);
      if (d < best) best = d;
    }
    return best;
  }
  // The box without what lies in a lane: null when no lane is near it, else the pieces left
  // (boxes in its own frame; none when all of it stood in the lane). Read in cells of CELL m.
  _clip(b) {
    if (!this.lanes) return null;
    const R = Math.hypot(b.hw, b.hd), rot = b.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
    const near = this.lanes.filter(([ax, az, bx, bz]) => { const mx = (ax + bx) / 2, mz = (az + bz) / 2; return Math.hypot(b.x - mx, b.z - mz) < R + Math.hypot(bx - ax, bz - az) / 2 + OBST.LANE; });
    if (!near.length) return null;
    const all = this.lanes;
    this.lanes = near;
    const C = OBST.CELL, nj = Math.max(1, Math.round(b.hw * 2 / C)), ni = Math.max(1, Math.round(b.hd * 2 / C)), cw = b.hw * 2 / nj, ch = b.hd * 2 / ni;
    const keep = new Uint8Array(nj * ni), slack = Math.hypot(cw, ch) / 2;
    let gone = 0;
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
      const lx = -b.hw + (j + 0.5) * cw, lz = -b.hd + (i + 0.5) * ch;
      if (this._laneDist(b.x + lx * c + lz * s, b.z - lx * s + lz * c) < OBST.LANE + slack) gone++; else keep[i * nj + j] = 1;
    }
    this.lanes = all;
    if (!gone) return null;
    // the cells left, as few boxes as rows of equal runs make
    const out = [], open = new Map();   // 'j0:j1' -> [j0, j1, i0, i1] still growing
    const done = (r) => { const lx = -b.hw + (r[0] + r[1] + 1) * cw / 2, lz = -b.hd + (r[2] + r[3] + 1) * ch / 2; out.push({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c, hw: (r[1] - r[0] + 1) * cw / 2, hd: (r[3] - r[2] + 1) * ch / 2, rot }); };
    for (let i = 0; i <= ni; i++) {
      const runs = new Map();
      if (i < ni) for (let j = 0; j < nj; j++) { if (!keep[i * nj + j]) continue; let j1 = j; while (j1 + 1 < nj && keep[i * nj + j1 + 1]) j1++; runs.set(j + ':' + j1, [j, j1]); j = j1; }
      for (const [k, r] of open) if (runs.has(k)) { r[3] = i; runs.delete(k); } else { done(r); open.delete(k); }
      for (const [k, r] of runs) open.set(k, [r[0], r[1], i, i]);
    }
    return out;
  }

  // ------------------------------------------------------------ adding and removing
  addBox(b, opts = {}) {
    // (optional: out of the doors' lanes first, each piece left a box of its own)
    if (opts.optional && !opts.piece) {
      const pieces = this._clip(b);
      if (pieces) {
        this.stats.clipped = (this.stats.clipped || 0) + 1;
        if (!pieces.length) { this.stats.left++; this.stats.leftKept = (this.stats.leftKept || 0) + 1; return null; }
        const ids = pieces.map((q) => this.addBox(q, { ...opts, piece: true })).filter((id) => id != null);
        return ids.length ? ids : null;
      }
    }
    const box = {
      id: ++this.n, x: b.x, z: b.z, hw: Math.max(OBST.MIN_HALF, b.hw), hd: Math.max(OBST.MIN_HALF, b.hd), rot: b.rot || 0,
      owner: opts.owner || '', bits: opts.bits ?? ALL_BITS, solid: opts.solid !== false, cells: null,
    };
    box.c = Math.cos(box.rot); box.s = Math.sin(box.rot);
    box.R = Math.hypot(box.hw, box.hd);
    box.optional = !!opts.optional;
    this.boxes.set(box.id, box);
    this._stamp(box);
    // optional (a plant by a wall, the level's own baked things): where it would close the way
    // for her it is left out altogether (what stood in a door's lane was cut away above)
    if (box.optional && box.cut && box.cut.includes(BITS.hero)) { this.stats.leftCut = (this.stats.leftCut || 0) + 1; this.remove(box.id); this.stats.left++; return null; }
    // (a thing that is not optional stays, solid, beside a kept place: a pot by a door. Whether she
    // still gets through is for scripts/kollision.mjs to try: its reach check counts solid things)
    if (box.inKept) this.stats.byKept = (this.stats.byKept || 0) + 1;
    if (box.solid) this._bucket(box, true);
    this.stats.boxes = this.boxes.size;
    return box.id;
  }
  addCircle(x, z, r, opts = {}) { return this.addBox({ x, z, hw: r * 0.9, hd: r * 0.9, rot: Math.PI / 4 }, opts); }
  // every box of an object's footprint; returns their ids
  addObject(obj, opts = {}) { return footprint(obj, opts).map((b) => this.addBox(b, opts)); }
  remove(h) {
    if (h == null) return;
    if (h && h.tracked) { const i = this.tracked.indexOf(h); if (i >= 0) this.tracked.splice(i, 1); this.remove(h.ids); h.ids = []; this.stats.tracked = this.tracked.length; return; }
    const ids = Array.isArray(h) ? h.flat() : [h];
    const gone = [];
    for (const id of ids) { const b = this.boxes.get(id); if (!b) continue; this.boxes.delete(id); if (b.solid) this._bucket(b, false); gone.push(b); }
    if (!gone.length) return;
    // their cells back as they were, then every box still there that reaches them takes its own again
    let changed = false;
    const far = this._far;
    for (const b of gone) if (b.cells) for (const k of b.cells) { const o = this.orig.get(k); if (o !== undefined && (far ? far.worldGet(k) : this._m[k]) !== o) { this._set(k, o); changed = true; } }
    for (const o of this.boxes.values()) if (o.cells && gone.some((b) => Math.hypot(b.x - o.x, b.z - o.z) < b.R + o.R + 4)) this._stamp(o, true);
    if (changed) this._changed();
    this.stats.boxes = this.boxes.size;
  }
  // An object whose footprint is made again when it changes: its parts'
  // places and whether they are shown (the wrapper's own `visible` is the
  // drawing's, opts.rootVisible false: the side quests' sets are not drawn
  // far from the camera but stand there all the same).
  track(obj, opts = {}) {
    const h = { tracked: true, obj, opts, ids: [], sig: null, boxes: [] };
    this.tracked.push(h);
    this.stats.tracked = this.tracked.length;
    this._retrack(h);
    return h;
  }
  update(dt) {
    this.t += dt;
    if (this.t - this.trackT < OBST.TRACK_S || !this.tracked.length) return;
    this.trackT = this.t;
    for (const h of this.tracked) this._retrack(h);
  }
  _retrack(h) {
    const sig = signature(h.obj, h.opts);
    if (sig === h.sig) return;
    h.sig = sig;
    const boxes = sig === 'gone' ? [] : footprint(h.obj, h.opts);
    const same = boxes.length === h.boxes.length && boxes.every((b, i) => { const a = h.boxes[i]; return Math.abs(a.x - b.x) < OBST.MOVED && Math.abs(a.z - b.z) < OBST.MOVED && Math.abs(a.hw - b.hw) < OBST.MOVED && Math.abs(a.hd - b.hd) < OBST.MOVED && Math.abs(a.rot - b.rot) < 0.02; });
    if (same) return;
    this.remove(h.ids);
    h.boxes = boxes;
    h.ids = boxes.map((b) => this.addBox(b, h.opts));
    this.stats.remade++;
  }
  dispose() {
    for (const [k, o] of this.orig) this._set(k, o);
    this.orig.clear(); this.boxes.clear(); this.buckets.clear(); this.tracked.length = 0;
    this._changed();
    if (this.nav.things === this) this.nav.things = null;
  }

  // ------------------------------------------------------------ solid: a circle out of the boxes
  _bucket(b, on) {
    const B = OBST.BUCKET, r = b.R + OBST.REACH;
    for (let i = Math.floor((b.z - r) / B); i <= Math.floor((b.z + r) / B); i++) for (let j = Math.floor((b.x - r) / B); j <= Math.floor((b.x + r) / B); j++) {
      const key = i * 65536 + j;
      let l = this.buckets.get(key);
      if (on) { if (!l) this.buckets.set(key, (l = [])); l.push(b); }
      else if (l) { const q = l.indexOf(b); if (q >= 0) l.splice(q, 1); if (!l.length) this.buckets.delete(key); }
    }
  }
  near(x, z) { return this.buckets.get(Math.floor(z / OBST.BUCKET) * 65536 + Math.floor(x / OBST.BUCKET)) || null; }
  // Push the circle p {x, z} of radius r out of every box (in place). True when it moved.
  // skip: an owner whose boxes are left out (her own bicycle while she rides it).
  push(p, r, skip) {
    let moved = false;
    for (let it = 0; it < 2; it++) {
      const l = this.near(p.x, p.z);
      if (!l) return moved;
      let again = false;
      for (let q = 0; q < l.length; q++) {
        const b = l[q];
        if (skip && b.owner === skip) continue;
        const dx = p.x - b.x, dz = p.z - b.z;
        if (dx * dx + dz * dz > (b.R + r) * (b.R + r)) continue;
        // into the box's frame (rot about y: local x is (c, -s), local z is (s, c) in plan)
        const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
        const qx = lx < -b.hw ? -b.hw : lx > b.hw ? b.hw : lx, qz = lz < -b.hd ? -b.hd : lz > b.hd ? b.hd : lz;
        let ox = lx - qx, oz = lz - qz;
        const d2 = ox * ox + oz * oz;
        if (d2 >= r * r) continue;
        let nx, nz;
        if (d2 > 1e-10) { const d = Math.sqrt(d2), k = r / d; nx = qx + ox * k; nz = qz + oz * k; }
        else {
          // the centre inside: out through the nearest side
          const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz);
          if (px < pz) { nx = (lx < 0 ? -1 : 1) * (b.hw + r); nz = lz; } else { nx = lx; nz = (lz < 0 ? -1 : 1) * (b.hd + r); }
        }
        p.x = b.x + nx * b.c + nz * b.s;
        p.z = b.z - nx * b.s + nz * b.c;
        moved = again = true;
      }
      if (!again) break;
    }
    if (moved) this.stats.pushes++;
    return moved;
  }
  // The way out from the boxes nearer than R to (x, z), into out {x, z}: each box's direction
  // away from its nearest point, weighted 1 at the box and 0 at R (not normalised: its length
  // says how near). False when none is that near. For walkers who give things room in good
  // time (people.js steer), on top of push(), which only stops them going in.
  avoid(x, z, R, out) {
    const l = this.near(x, z);
    out.x = 0; out.z = 0;
    if (!l) return false;
    let any = false;
    for (let q = 0; q < l.length; q++) {
      const b = l[q], dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz > (b.R + R) * (b.R + R)) continue;
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const qx = lx < -b.hw ? -b.hw : lx > b.hw ? b.hw : lx, qz = lz < -b.hd ? -b.hd : lz > b.hd ? b.hd : lz;
      const ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz);
      if (d >= R || d < 1e-5) continue;
      const k = (1 - d / R) / d;
      out.x += (ox * b.c + oz * b.s) * k; out.z += (-ox * b.s + oz * b.c) * k;
      any = true;
    }
    return any;
  }
  // How far along the ray from (x, z) towards (dx, dz), a unit vector, a circle of radius r can go
  // before it meets a box, at most maxT; -1 when the way is free. Stepped (0.25 m, then halved
  // back to the first touch): the boxes are few and the ray short (the bicycle's braking).
  ray(x, z, dx, dz, maxT, r = 0.3) {
    const p = { x: 0, z: 0 };
    const hits = (t) => { p.x = x + dx * t; p.z = z + dz * t; const px = p.x, pz = p.z; return this.push(p, r) && (this.stats.pushes--, Math.abs(p.x - px) + Math.abs(p.z - pz) > 1e-6); };
    for (let t = 0.25; t <= maxT; t += 0.25) {
      if (!hits(t)) continue;
      let lo = t - 0.25, hi = t;
      for (let k = 0; k < 4; k++) { const m = (lo + hi) / 2; if (hits(m)) hi = m; else lo = m; }
      return hi;
    }
    return -1;
  }
  // nearer than r to a box?
  blocked(x, z, r) { const p = { x, z }; return this.push(p, r) && (this.stats.pushes--, true); }

  // Out for good: when p's middle stands in a box (a thing put down where she stood, a restart, a
  // door) or she is pinched (force: pinched() said so), the nearest place within OUT_M where a
  // circle of r is clear of every box, ok(x, z) says she may stand, no wall lies between (the
  // cells as they were before the things took any) and she is not pinched again. True when p moved.
  escape(p, r, ok, force = false) {
    if (!force && !this.blocked(p.x, p.z, r * 0.5)) return false;
    const q = { x: 0, z: 0 }, nav = this.nav;
    // (first to ground no thing has taken a cell of, with ROOMY cells of such ground joined to it:
    // the street's side of the thing, not a pocket of floor between it and the wall behind it;
    // then, where there is none, to any ground of hers)
    for (const free of [true, false]) for (let d = OBST.OUT_STEP; d <= OBST.OUT_M; d += OBST.OUT_STEP) for (let a = 0; a < 16; a++) {
      q.x = p.x + Math.cos(a * Math.PI / 8) * d; q.z = p.z + Math.sin(a * Math.PI / 8) * d;
      if (!ok(q.x, q.z) || (free && !nav.ok(q.x, q.z, BITS.hero)) || this.blocked(q.x, q.z, r) || !this._open(p.x, p.z, q.x, q.z)) continue;
      nav.collide(q, r);
      if (!ok(q.x, q.z) || (free && !this._roomy(q.x, q.z)) || this.blocked(q.x, q.z, r) || this.pinched(q, r, ok)) continue;
      p.x = q.x; p.z = q.z; this.stats.escapes = (this.stats.escapes || 0) + 1;
      return true;
    }
    return false;
  }
  // Pinched: from p a circle of r gets nowhere whichever of eight ways it tries (TRY_M, the walls
  // and the things applied): a crevice between a thing and a wall that she was pushed into.
  pinched(p, r, ok) {
    // (as she moves, hero.js: off the ground she may stand on, any step that the walls and things let her take is hers)
    const nav = this.nav, q = { x: 0, z: 0 }, here = ok(p.x, p.z);
    for (let a = 0; a < 8; a++) {
      q.x = p.x + Math.cos(a * Math.PI / 4) * OBST.TRY_M; q.z = p.z + Math.sin(a * Math.PI / 4) * OBST.TRY_M;
      nav.collide(q, r); this.push(q, r); nav.collide(q, r);
      if (!this.blocked(q.x, q.z, r - OBST.PINCH) && (ok(q.x, q.z) || !here) && Math.hypot(q.x - p.x, q.z - p.z) > OBST.TRY_M * 0.6) return false;
    }
    return true;
  }
  // Is (x, z) ground of hers now, joined to at least ROOMY cells of the same (a street, a room:
  // not a pocket between a thing and a wall)? A flood over her cells as they are, stopped at ROOMY.
  _roomy(x, z) {
    const nav = this.nav, c = nav.cell, far = this._far, m = far ? null : this._m, W = this._w, H = this._h;
    const at = far ? (k) => far.worldGet(k) : (k) => m[k];
    const j0 = Math.floor((x - this._x0) / c), i0 = Math.floor((z - this._z0) / c);
    if (j0 < 0 || i0 < 0 || j0 >= W || i0 >= H || !(at(i0 * W + j0) & BITS.hero)) return false;
    const seen = new Set([i0 * W + j0]), st = [i0 * W + j0];
    while (st.length && seen.size < OBST.ROOMY) {
      const k = st.pop(), j = k % W;
      for (const n of [j > 0 ? k - 1 : -1, j < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * H && !seen.has(n) && (at(n) & BITS.hero)) { seen.add(n); st.push(n); }
    }
    return seen.size >= OBST.ROOMY;
  }
  // a cell that was the hero's (or the walker's of `bit`) before a thing took it: ground she may stand on (standOk)
  floor(x, z, bit = BITS.hero) {
    const c = this.nav.cell, j = Math.floor((x - this._x0) / c), i = Math.floor((z - this._z0) / c);
    if (j < 0 || i < 0 || j >= this._w || i >= this._h) return false;
    const o = this.orig.get(i * this._w + j);
    return o !== undefined && !!(o & bit);
  }
  // a straight way over cells that were the hero's before any thing was put out (no wall between)
  _open(ax, az, bx, bz) {
    const nav = this.nav, c = nav.cell, m = this._m, far = this._far, W = this._w, H = this._h, X0 = this._x0, Z0 = this._z0;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (c * 0.5)));
    for (let q = 0; q <= n; q++) {
      const j = Math.floor((ax + (bx - ax) * q / n - X0) / c), i = Math.floor((az + (bz - az) * q / n - Z0) / c);
      if (j < 0 || i < 0 || j >= W || i >= H) return false;
      const k = i * W + j, o = this.orig.get(k);
      if (!((o === undefined ? (far ? far.worldGet(k) : m[k]) : o) & BITS.hero)) return false;
    }
    return true;
  }

  // ------------------------------------------------------------ the nav: the walkers' bits off the cells
  _dist(b, x, z) {
    const dx = x - b.x, dz = z - b.z;
    const lx = Math.abs(dx * b.c - dz * b.s) - b.hw, lz = Math.abs(dx * b.s + dz * b.c) - b.hd;
    return lx <= 0 && lz <= 0 ? 0 : Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
  }
  _stamp(b, quiet = false) {
    const nav = this.nav, m = this._m, far = this._far;
    if (!m || !b.bits) return;
    const c = nav.cell, W = this._w, H = this._h, X0 = this._x0, Z0 = this._z0;
    let maxR = 0;
    const bits = [];
    for (const [bit, r] of Object.entries(this.radii)) if (b.bits & bit) { bits.push([+bit, Math.max(0, r - OBST.SLACK)]); if (r > maxR) maxR = r; }
    const reach = b.R + maxR, heroR = Math.max(0, (this.radii[BITS.hero] || 0.35) - OBST.SLACK);
    const j0 = Math.max(0, Math.floor((b.x - reach - X0) / c)), j1 = Math.min(W - 1, Math.floor((b.x + reach - X0) / c));
    const i0 = Math.max(0, Math.floor((b.z - reach - Z0) / c)), i1 = Math.min(H - 1, Math.floor((b.z + reach - Z0) / c));
    if (j1 < j0 || i1 < i0) return;
    // which bits may be taken without cutting that walker's ground in two
    let take = 0;
    for (const [bit, r] of bits) {
      if (b.cut && b.cut.includes(bit)) continue;
      if (this._cuts(b, bit, r)) { (b.cut || (b.cut = [])).push(bit); if (!b.optional) this.cuts.push({ owner: b.owner, bit, x: +b.x.toFixed(2), z: +b.z.toFixed(2), hw: +b.hw.toFixed(2), hd: +b.hd.toFixed(2) }); if (bit === BITS.hero && !b.optional) console.warn(`obstacles: ${b.owner || 'a thing'} at ${b.x.toFixed(1)}, ${b.z.toFixed(1)} would close the way, left open in the nav`); }
      else take |= bit;
    }
    const cells = b.cells || (b.cells = []);
    let changed = false;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * W + j, v = far ? far.worldGet(k) : m[k];
      if (!(v & take)) continue;
      const d = this._dist(b, X0 + (j + 0.5) * c, Z0 + (i + 0.5) * c);
      // a kept place (protect): its cells stay, and the box is known to stand in one
      if (this.kept && this.kept.has(k)) { if ((v & BITS.hero) && d < heroR) b.inKept = true; continue; }
      let nv = v;
      for (const [bit, r] of bits) if ((take & bit) && d < r) nv &= ~bit;
      if (nv === v) continue;
      if (!this.orig.has(k)) this.orig.set(k, v);
      // (THING stays on the cell: the camera reads a cell with no bits at all as a house,
      // camera/common.js and proxy.js, and a pot or a bicycle is not one)
      this._set(k, nv | THING);
      cells.push(k);
      if ((v ^ nv) & BITS.hero) changed = true;
    }
    this.stats.cells = this.orig.size;
    if (changed && !quiet) this._changed();
  }
  // Would taking `bit` within r of the box cut the walker's cells in a window
  // round it in two? The cells joined before must be joined after, counting
  // only parts of CUT_MIN cells or more that reach the window's edge (a
  // pocket between two things is not a street).
  _cuts(b, bit, r) {
    const nav = this.nav, m = this._m, far = this._far, c = nav.cell, W = this._w, H = this._h, X0 = this._x0, Z0 = this._z0;
    const reach = b.R + r + OBST.CUT_PAD;
    const j0 = Math.max(0, Math.floor((b.x - reach - X0) / c)), j1 = Math.min(W - 1, Math.floor((b.x + reach - X0) / c));
    const i0 = Math.max(0, Math.floor((b.z - reach - Z0) / c)), i1 = Math.min(H - 1, Math.floor((b.z + reach - Z0) / c));
    const w = j1 - j0 + 1, h = i1 - i0 + 1;
    if (w < 3 || h < 3) return false;
    const before = new Int16Array(w * h).fill(-1), after = new Int16Array(w * h).fill(-1), open = new Uint8Array(w * h), st = [];
    let any = false;
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
      const k = (i0 + i) * W + j0 + j;
      if (!((far ? far.worldGet(k) : m[k]) & bit)) continue;
      const kept = this.kept && this.kept.has(k);
      open[i * w + j] = !kept && this._dist(b, X0 + (j0 + j + 0.5) * c, Z0 + (i0 + i + 0.5) * c) < r ? 1 : kept ? 3 : 2;
      if (open[i * w + j] === 1) any = true;
    }
    if (!any) return false;
    const label = (lab, min) => {
      let n = 0;
      const info = [];
      for (let s = 0; s < w * h; s++) {
        if (open[s] < min || lab[s] >= 0) continue;
        let size = 0, edge = false;
        st.push(s); lab[s] = n;
        while (st.length) {
          const q = st.pop(), j = q % w, i = (q - j) / w;
          size++;
          if (j === 0 || i === 0 || j === w - 1 || i === h - 1) edge = true;
          if (open[q] === 3) { edge = true; size += OBST.CUT_MIN; }   // a kept place: never a pocket
          if (j > 0 && open[q - 1] >= min && lab[q - 1] < 0) { lab[q - 1] = n; st.push(q - 1); }
          if (j < w - 1 && open[q + 1] >= min && lab[q + 1] < 0) { lab[q + 1] = n; st.push(q + 1); }
          if (i > 0 && open[q - w] >= min && lab[q - w] < 0) { lab[q - w] = n; st.push(q - w); }
          if (i < h - 1 && open[q + w] >= min && lab[q + w] < 0) { lab[q + w] = n; st.push(q + w); }
        }
        info.push({ size, edge });
        n++;
      }
      return info;
    };
    label(before, 1);
    const parts = label(after, 2);
    // per part before: the street-sized parts after
    const seen = new Map();
    for (let s = 0; s < w * h; s++) {
      if (after[s] < 0) continue;
      const p = parts[after[s]];
      if (!p.edge || p.size < OBST.CUT_MIN) continue;
      let set = seen.get(before[s]);
      if (!set) seen.set(before[s], (set = new Set()));
      set.add(after[s]);
      if (set.size > 1) return true;
    }
    return false;
  }
  // The hero's cells changed: fields and paths made before are old (the
  // crowd, the followers, the bots and the dinosaurs' fields all watch
  // nav.gen, which the island's window also counts up when it moves).
  _changed() { if (this.nav.gen !== undefined) this.nav.gen++; }
}

// ---------------------------------------------------------------- footprints from geometry
// What of an object's parts counts: shown, a mesh that is not a figure, a
// sprite, a glow or marked userData.noCollide (on it or above it).
function solidMesh(o, root, opts) {
  if (!o.isMesh || o.isSkinnedMesh) return false;
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (!m || m.visible === false || (m.transparent && (m.opacity < 0.5 || m.depthWrite === false))) return false;
  for (let p = o; p; p = p.parent) {
    if (p.userData && p.userData.noCollide) return false;
    if (p === root) return opts.rootVisible === false || p.visible !== false;
    if (p.visible === false) return false;
  }
  return true;
}
function signature(obj, opts) {
  if (!obj.parent) return 'gone';
  obj.updateWorldMatrix(true, true);
  let s = 0, n = 0;
  obj.traverse((o) => {
    if (!o.isMesh || !solidMesh(o, obj, opts)) return;
    const e = o.matrixWorld.elements;
    n++;
    s = (s * 31 + Math.round(e[12] * 50) * 7 + Math.round(e[14] * 50) * 13 + Math.round(e[13] * 50) * 3 + Math.round(e[0] * 100) + Math.round(e[10] * 100) * 5 + (o.isInstancedMesh ? o.count * 17 : 0)) | 0;
  });
  return n + ':' + s;
}

const _A = new Float64Array(24), _B = new Float64Array(24);
function clipY(src, n, dst, y, above) {
  let m = 0;
  for (let a = 0; a < n; a++) {
    const b = (a + 1) % n, ay = src[a * 3 + 1], by = src[b * 3 + 1];
    const ain = above ? ay >= y : ay <= y, bin = above ? by >= y : by <= y;
    if (ain) { dst[m * 3] = src[a * 3]; dst[m * 3 + 1] = ay; dst[m * 3 + 2] = src[a * 3 + 2]; m++; }
    if (ain !== bin) { const t = (y - ay) / (by - ay); dst[m * 3] = src[a * 3] + (src[b * 3] - src[a * 3]) * t; dst[m * 3 + 1] = y; dst[m * 3 + 2] = src[a * 3 + 2] + (src[b * 3 + 2] - src[a * 3 + 2]) * t; m++; }
  }
  return m;
}

// The boxes of an object's footprint: its meshes' triangles cut to the band
// (opts.band, metres over opts.ground or 0), drawn into a raster in the
// object's own frame (its heading in the world), each joined part a box in
// that frame; a sparse part (a ring of chairs, an L) is cut in blocks.
// opts.pad: metres added round every box.
export function footprint(obj, opts = {}) {
  const band = opts.band || OBST.BAND, g0 = opts.ground || 0, C = OBST.CELL, pad = opts.pad || 0;
  obj.updateWorldMatrix(true, true);
  const E = obj.matrixWorld.elements;
  // the frame: the object's local z in plan
  const yaw = Math.atan2(E[8], E[10]), c = Math.cos(yaw), s = Math.sin(yaw), ox = E[12], oz = E[14];
  const polys = [];   // flat: n, then n * (lx, lz)
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const tri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const lo = Math.min(ay, by, cy), hi = Math.max(ay, by, cy);
    if (hi < band[0] + g0 || lo > band[1] + g0) return;
    _A[0] = ax; _A[1] = ay; _A[2] = az; _A[3] = bx; _A[4] = by; _A[5] = bz; _A[6] = cx; _A[7] = cy; _A[8] = cz;
    let n = clipY(_A, 3, _B, band[0] + g0, true);
    if (n < 2) return;
    n = clipY(_B, n, _A, band[1] + g0, false);
    if (n < 2) return;
    polys.push(n);
    for (let q = 0; q < n; q++) {
      const dx = _A[q * 3] - ox, dz = _A[q * 3 + 2] - oz;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      polys.push(lx, lz);
      if (lx < x0) x0 = lx; if (lx > x1) x1 = lx; if (lz < z0) z0 = lz; if (lz > z1) z1 = lz;
    }
  };
  const mesh = (o, M) => {
    const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    if (!pos) return;
    const e = M.elements, n = pos.count, w = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      w[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; w[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; w[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const idx = o.geometry.index, nt = idx ? idx.count / 3 : n / 3;
    for (let f = 0; f < nt; f++) {
      const a = (idx ? idx.getX(f * 3) : f * 3) * 3, b = (idx ? idx.getX(f * 3 + 1) : f * 3 + 1) * 3, d = (idx ? idx.getX(f * 3 + 2) : f * 3 + 2) * 3;
      tri(w[a], w[a + 1], w[a + 2], w[b], w[b + 1], w[b + 2], w[d], w[d + 1], w[d + 2]);
    }
  };
  let _im = null;
  obj.traverse((o) => {
    if (!o.isMesh || !solidMesh(o, obj, opts)) return;
    if (o.isInstancedMesh) {
      _im = _im || o.matrixWorld.clone();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _im); _im.premultiply(o.matrixWorld); mesh(o, _im); }
    } else mesh(o, o.matrixWorld);
  });
  if (!polys.length) return [];
  // the raster
  const W = Math.min(1024, Math.ceil((x1 - x0) / C) + 3), H = Math.min(1024, Math.ceil((z1 - z0) / C) + 3);
  const X0 = x0 - C, Z0 = z0 - C;
  const grid = new Uint8Array(W * H);
  const mark = (x, z) => { const j = Math.floor((x - X0) / C), i = Math.floor((z - Z0) / C); if (j >= 0 && i >= 0 && j < W && i < H) grid[i * W + j] = 1; };
  for (let p = 0; p < polys.length;) {
    const n = polys[p++], P = p;
    p += n * 2;
    let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity, area = 0;
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n, ax = polys[P + a * 2], az = polys[P + a * 2 + 1], bx = polys[P + b * 2], bz = polys[P + b * 2 + 1];
      if (ax < bx0) bx0 = ax; if (ax > bx1) bx1 = ax; if (az < bz0) bz0 = az; if (az > bz1) bz1 = az;
      area += ax * bz - bx * az;
      const L = Math.hypot(bx - ax, bz - az), st = Math.max(1, Math.ceil(L / (C * 0.5)));
      for (let q = 0; q <= st; q++) mark(ax + (bx - ax) * q / st, az + (bz - az) * q / st);
    }
    if (n < 3 || Math.abs(area) < 1e-4 || bx1 - bx0 < C || bz1 - bz0 < C) continue;
    const sg = area > 0 ? 1 : -1;
    for (let z = (Math.floor((bz0 - Z0) / C) + 0.5) * C + Z0; z <= bz1; z += C) for (let x = (Math.floor((bx0 - X0) / C) + 0.5) * C + X0; x <= bx1; x += C) {
      let inside = true;
      for (let a = 0; a < n && inside; a++) { const b = (a + 1) % n; if (((polys[P + b * 2] - polys[P + a * 2]) * (z - polys[P + a * 2 + 1]) - (polys[P + b * 2 + 1] - polys[P + a * 2 + 1]) * (x - polys[P + a * 2])) * sg < -1e-9) inside = false; }
      if (inside) mark(x, z);
    }
  }
  // the joined parts (8 neighbours), a box each
  const out = [], st = [];
  const box = (j0, i0, j1, i1) => {
    const lx = X0 + (j0 + j1 + 1) * C / 2, lz = Z0 + (i0 + i1 + 1) * C / 2;
    out.push({ x: ox + lx * c + lz * s, z: oz - lx * s + lz * c, hw: (j1 - j0 + 1) * C / 2 + pad, hd: (i1 - i0 + 1) * C / 2 + pad, rot: yaw });
  };
  // the smallest box round a part's cells over the turns 0, FIT_STEP .. 90 degrees (in cells)
  const fit = (cells) => {
    let best = null;
    for (let deg = 0; deg < 90; deg += OBST.FIT_STEP) {
      const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const k of cells) { const j = k % W, i = (k - j) / W, u = j * ca + i * sa, v = -j * sa + i * ca; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const area = (u1 - u0 + 1) * (v1 - v0 + 1);
      if (!best || area < best.area * 0.97) best = { a, ca, sa, u0, u1, v0, v1, area };
    }
    return best;
  };
  const tilted = (f) => {
    const um = (f.u0 + f.u1) / 2, vm = (f.v0 + f.v1) / 2;
    const lx = X0 + (um * f.ca - vm * f.sa + 0.5) * C, lz = Z0 + (um * f.sa + vm * f.ca + 0.5) * C;
    out.push({ x: ox + lx * c + lz * s, z: oz - lx * s + lz * c, hw: (f.u1 - f.u0 + 1) * C / 2 + pad, hd: (f.v1 - f.v0 + 1) * C / 2 + pad, rot: yaw - f.a });
  };
  // is there, in the part's box, a square of ROOM m with none of its cells in it?
  const room = (cells, j0, i0, j1, i1) => {
    const R = Math.round(OBST.ROOM / C), w = j1 - j0 + 1, h = i1 - i0 + 1;
    if (w < R || h < R || cells.length > w * h - R * R) return false;
    // sums over the box: sum[(i + 1) * (w + 1) + j + 1] = cells of the part in rows 0..i, columns 0..j
    const sum = new Int32Array((w + 1) * (h + 1));
    for (const k of cells) { const j = k % W, i = (k - j) / W; sum[(i - i0 + 1) * (w + 1) + (j - j0 + 1)] = 1; }
    for (let i = 1; i <= h; i++) for (let j = 1; j <= w; j++) sum[i * (w + 1) + j] += sum[(i - 1) * (w + 1) + j] + sum[i * (w + 1) + j - 1] - sum[(i - 1) * (w + 1) + j - 1];
    for (let i = R; i <= h; i++) for (let j = R; j <= w; j++) if (sum[i * (w + 1) + j] - sum[(i - R) * (w + 1) + j] - sum[i * (w + 1) + j - R] + sum[(i - R) * (w + 1) + j - R] === 0) return true;
    return false;
  };
  for (let k0 = 0; k0 < W * H; k0++) {
    if (grid[k0] !== 1) continue;
    let j0 = W, j1 = -1, i0 = H, i1 = -1, n = 0;
    const cells = [];
    st.push(k0); grid[k0] = 2;
    while (st.length) {
      const k = st.pop(), j = k % W, i = (k - j) / W;
      n++; cells.push(k);
      if (j < j0) j0 = j; if (j > j1) j1 = j; if (i < i0) i0 = i; if (i > i1) i1 = i;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const jj = j + dj, ii = i + di;
        if (jj < 0 || ii < 0 || jj >= W || ii >= H) continue;
        const q = ii * W + jj;
        if (grid[q] === 1) { grid[q] = 2; st.push(q); }
      }
    }
    const boxCells = (j1 - j0 + 1) * (i1 - i0 + 1);
    // a part that lies askew in the frame (a van in a set that is itself not turned): the
    // tightest box round its cells, turned in steps of FIT_STEP degrees
    if (n >= 6 && n / boxCells < OBST.ASKEW) { const f = fit(cells); if (f.area < boxCells * 0.85) { tilted(f); continue; } }
    // (one box unless the part is sparse, or its box holds an empty square she could stand in:
    // between the stools at a counter, inside a U)
    if ((boxCells <= OBST.BIG || n / boxCells >= OBST.SPARSE) && !room(cells, j0, i0, j1, i1)) { box(j0, i0, j1, i1); continue; }
    // sparse: the blocks that hold any of it, each as tight as its cells
    const blocks = new Map();
    for (const k of cells) {
      const j = k % W, i = (k - j) / W, key = Math.floor(i / OBST.BLOCK) * 4096 + Math.floor(j / OBST.BLOCK);
      const b = blocks.get(key);
      if (!b) blocks.set(key, [j, i, j, i]);
      else { if (j < b[0]) b[0] = j; if (i < b[1]) b[1] = i; if (j > b[2]) b[2] = j; if (i > b[3]) b[3] = i; }
    }
    for (const b of blocks.values()) box(b[0], b[1], b[2], b[3]);
  }
  return out;
}
