// The road network as the traffic drives it (docs/innerstad-trafik.md). No three.js: it runs in node.
//
// The data is the road graph per block (tools/innerstad/trafik_baka.py, out of OpenStreetMap): edges
// with a class, a one-way, a layer and who may use them. From them this makes LANES, one per edge,
// direction and kind of vehicle: the edge's line moved to the right of the way it is driven, cut to
// where the ground can be driven, joined at the nodes with curves (JOINS), and kept only where a
// vehicle that drives in also can drive on (a lane that ends with no way on and no room to turn
// round is not used).
//
// Nothing here knows a place: no coordinate, no street name, no area. The ground is asked through a
// function the caller gives (the nav's walkable cells); the graph says who may drive there and which way.
// The ground is known only in a window round her (the nav's): a lane that leaves the window far from
// her is OPEN there (the world goes on: a vehicle drives out and is gone, or comes in), one that ends
// on ground that cannot be driven is a dead end.
//
//   const net = new Net();
//   net.addBlock('0_0', json); net.dropBlock('0_0');
//   net.rebuild({ ok(x, z), win: { x0, z0, x1, z1 }, hx, hz })   // after the window moved, she walked on, or a block came
//   net.lanes.car / net.lanes.bike                               // the live lanes
//   pointAt(line, s, out) / dirAt(line, s, out)                  // a lane or a join as a line
//
// Lanes and joins are the same objects from one rebuild to the next (a vehicle holds on to them).

export const NET = {
  STEP: 1.0,             // metres between a lane's points
  // the classes a car drives on (service roads, yards and pedestrian streets are left to those on foot)
  CAR_HW: ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
    'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'],
  BIKE_ON_PEDESTRIAN: false,   // cyclists on pedestrian streets where the data lets bicycles go (a choice: docs)
  // calm city speeds, m/s, by class (the hero runs 7.5 and her own car goes 11 to 16)
  CAR_V: { motorway: 8.5, trunk: 8.5, primary: 8.0, secondary: 7.5, tertiary: 7.0, unclassified: 6.0, residential: 5.5, living_street: 3.5 },
  CAR_V_OF_MAX: 0.62,    // of the signed speed where there is one (50 km/h: 8.6 m/s)
  CAR_V_MIN: 3.5, CAR_V_MAX: 8.5,
  BIKE_V: 4.6,           // a cyclist's pace (she jogs 5.0)
  // to the right of the edge's line, metres
  CAR_OFF_TWO: 1.5,      // a car on a two-way street (on a one-way: on the line)
  BIKE_OFF_TWO: 0.6,     // a cyclist on a two-way cycleway
  BIKE_BESIDE: 1.5,      // a cyclist on a street: this far to the right of where the cars go
  OPEN_MIN: 110,         // metres from her, at least, for a lane that leaves the window to count as going on
  CONFLICT: 0.35,        // metres between two vehicles' sides, at least, for two joins at a node not to be in each other's way
  mode: {
    car: { half: 0.55, minSpan: 14, trim: [2.5, 7], turnMin: 3.0, turnMax: 30, side: 0.8 },
    bike: { half: 0.18, minSpan: 8, trim: [1.5, 4], turnMin: 1.2, turnMax: 16, side: 0.3 },
  },
};
const CAR_SET = new Set(NET.CAR_HW);
const MODES = ['car', 'bike'];
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);

// May this kind of vehicle drive this edge at all (the data's word and the class)?
export function uses(e, mode) {
  if (e.lay < 0) return false;
  if (mode === 'car') return !!e.car && CAR_SET.has(e.hw);
  if (!e.bike) return false;
  if (e.cls === 'cycle' || e.hw === 'cycleway') return true;
  if (CAR_SET.has(e.hw)) return true;
  return NET.BIKE_ON_PEDESTRIAN && e.hw === 'pedestrian';
}
// The ways it may be driven: 1 along the edge's points, -1 against them.
export function dirs(e) { return e.ow > 0 ? [1] : e.ow < 0 ? [-1] : [1, -1]; }
// Where a lane may run, to the right of the edge's line: where it is meant to, then nearer the line where that
// cannot be driven. On a two-way street never so near the line that those who come the other way are met.
function offsets(e, mode) {
  if (mode === 'car') return e.ow ? [0] : [NET.CAR_OFF_TWO, NET.CAR_OFF_TWO * 0.77];
  if (e.cls === 'cycle' || e.hw === 'cycleway') return e.ow ? [0] : [NET.BIKE_OFF_TWO, NET.BIKE_OFF_TWO * 0.75];
  const c = e.ow ? 0 : NET.CAR_OFF_TWO;
  return [c + NET.BIKE_BESIDE, c + NET.BIKE_BESIDE / 2, c];
}
function speedOf(e, mode) {
  if (mode === 'bike') return NET.BIKE_V;
  const base = NET.CAR_V[e.hw.replace('_link', '')] || 5.5;
  const v = e.ms ? Math.min(base, (e.ms / 3.6) * NET.CAR_V_OF_MAX) : base;
  return Math.max(NET.CAR_V_MIN, Math.min(NET.CAR_V_MAX, e.hw.endsWith('_link') ? v * 0.8 : v));
}

// ---------------------------------------------------------------- lines
// A polyline as points every h metres: { n, h, len, px, pz }.
function resample(xs, zs, step) {
  const m = xs.length;
  const cum = new Float64Array(m);
  for (let i = 1; i < m; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  const len = cum[m - 1];
  const n = Math.max(2, Math.round(len / step) + 1), h = len / (n - 1) || 1e-6;
  const px = new Float64Array(n), pz = new Float64Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.min(len, i * h);
    while (k < m - 2 && cum[k + 1] < s) k++;
    const d = cum[k + 1] - cum[k], t = d > 1e-9 ? (s - cum[k]) / d : 0;
    px[i] = xs[k] + (xs[k + 1] - xs[k]) * t; pz[i] = zs[k] + (zs[k + 1] - zs[k]) * t;
  }
  return { n, h, len, px, pz };
}
// The line moved off metres to the right of the way it runs (x east, z south: right of (dx, dz) is (-dz, dx)).
function offsetLine(xs, zs, off) {
  const m = xs.length, ox = new Float64Array(m), oz = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1);
    let ax = xs[i] - xs[a], az = zs[i] - zs[a], bx = xs[b] - xs[i], bz = zs[b] - zs[i];
    const al = Math.hypot(ax, az), bl = Math.hypot(bx, bz);
    if (al > 1e-9) { ax /= al; az /= al; } if (bl > 1e-9) { bx /= bl; bz /= bl; }
    if (al <= 1e-9) { ax = bx; az = bz; } if (bl <= 1e-9) { bx = ax; bz = az; }
    let tx = ax + bx, tz = az + bz;
    const tl = Math.hypot(tx, tz);
    if (tl < 1e-6) { tx = bx; tz = bz; } else { tx /= tl; tz /= tl; }
    const k = off / Math.max(0.5, tx * bx + tz * bz);     // (the mitre at a bend, no further out than twice)
    ox[i] = xs[i] - tz * k; oz[i] = zs[i] + tx * k;
  }
  return [ox, oz];
}
export function pointAt(L, s, out) {
  const f = Math.max(0, Math.min(L.n - 1.000001, s / L.h)), i = Math.floor(f), t = f - i;
  out.x = L.px[i] + (L.px[i + 1] - L.px[i]) * t; out.z = L.pz[i] + (L.pz[i + 1] - L.pz[i]) * t;
  return out;
}
export function dirAt(L, s, out) {
  const i = Math.max(0, Math.min(L.n - 2, Math.floor(s / L.h)));
  const dx = L.px[i + 1] - L.px[i], dz = L.pz[i + 1] - L.pz[i], l = Math.hypot(dx, dz) || 1;
  out.x = dx / l; out.z = dz / l;
  return out;
}
const _p = { x: 0, z: 0 }, _q = { x: 0, z: 0 }, _d = { x: 0, z: 0 }, _e = { x: 0, z: 0 };
// Do two lines come nearer each other than d?
function near(a, b, d) {
  const d2 = d * d;
  for (let i = 0; i < a.n; i++) for (let k = 0; k < b.n; k++) { const x = a.px[i] - b.px[k], z = a.pz[i] - b.pz[k]; if (x * x + z * z < d2) return true; }
  return false;
}

export class Net {
  constructor() {
    this.edges = new Map();       // id -> edge (with xs, zs and a bounding box)
    this.blocks = new Map();      // key -> { ids, parking }
    this.refs = new Map();        // edge id -> how many loaded blocks hold it
    this.geo = new Map();         // line id -> a lane's line, with what was read of the ground along it
    this.all = new Map();         // lane id -> lane
    this.lanes = { car: [], bike: [] };
    this.blocked = new Map();     // lane id -> s: where a thing stood in the way for good (the traffic tells: block())
    this.gen = 0;
    this.stats = { edges: 0, lanes: 0, live: 0, car: 0, bike: 0, joins: 0, ms: 0 };
  }
  // The ground is another (a new area): everything read from it is forgotten.
  reset() {
    this.geo.clear(); this.blocked.clear();
    for (const L of this.all.values()) { L.live = false; L.gone = true; L.succ = []; }
    this.all.clear(); this.lanes = { car: [], bike: [] }; this.dirty = true;
  }

  addBlock(key, data) {
    if (this.blocks.has(key)) return;
    const ids = [];
    for (const e of data.edges || []) {
      ids.push(e.id);
      this.refs.set(e.id, (this.refs.get(e.id) || 0) + 1);
      if (this.edges.has(e.id)) continue;       // (an edge over a block's border is whole in both blocks, same id)
      const m = e.pts.length / 2, xs = new Float64Array(m), zs = new Float64Array(m);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < m; i++) { const x = e.pts[2 * i], z = e.pts[2 * i + 1]; xs[i] = x; zs[i] = z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      this.edges.set(e.id, { id: e.id, a: e.a, b: e.b, hw: e.hw, cls: e.cls, ow: e.ow, ms: e.ms, lay: e.lay, br: e.br, car: e.car, bike: e.bike, name: e.name, len: e.len, kerb: e.kerb || 0, xs, zs, x0, x1, z0, z1 });
    }
    this.blocks.set(key, { ids, parking: data.parking || [] });
    this.dirty = true;
  }
  dropBlock(key) {
    const b = this.blocks.get(key);
    if (!b) return;
    for (const id of b.ids) {
      const n = (this.refs.get(id) || 1) - 1;
      if (n > 0) { this.refs.set(id, n); continue; }
      this.refs.delete(id); this.edges.delete(id);
      for (const k of [...this.geo.keys()]) if (k.startsWith(id + '+') || k.startsWith(id + '-')) this.geo.delete(k);
    }
    this.blocks.delete(key);
    this.dirty = true;
  }
  parking() { const out = []; for (const b of this.blocks.values()) for (const p of b.parking) out.push(p); return out; }
  // A thing stands in a lane for good (the traffic waited at it): the lane ends before it from the next rebuild on,
  // for as long as the thing stands there.
  block(L, s) { this.blocked.set(L.id, s); this.dirty = true; }

  _line(e, dir, mode, off) {
    const id = e.id + (dir > 0 ? '+' : '-') + mode[0] + ':' + off;
    let g = this.geo.get(id);
    if (g) return g;
    let xs = e.xs, zs = e.zs;
    if (dir < 0) { xs = Float64Array.from(xs).reverse(); zs = Float64Array.from(zs).reverse(); }
    if (off) [xs, zs] = offsetLine(xs, zs, off);
    g = resample(xs, zs, NET.STEP);
    g.off = off; g.sp = undefined; g.st = null; g.joins = new Map();
    g.x0 = Infinity; g.x1 = -Infinity; g.z0 = Infinity; g.z1 = -Infinity;
    for (let i = 0; i < g.n; i++) { const x = g.px[i], z = g.pz[i]; if (x < g.x0) g.x0 = x; if (x > g.x1) g.x1 = x; if (z < g.z0) g.z0 = z; if (z > g.z1) g.z1 = z; }
    this.geo.set(id, g);
    return g;
  }

  // Can the ground be driven at a point of a line: the middle and a vehicle's half width to each side?
  _okAt(ok, x, z, nx, nz, half) { return ok(x, z) && ok(x + nx * half, z + nz * half) && ok(x - nx * half, z - nz * half); }
  // The longest stretch of a line that can be driven: { s0, s1, atStart, atEnd, winStart, winEnd } or null.
  // (winStart, winEnd: it goes on past the window there. The ground along a line is read once, when the whole
  // line lies inside the window; after that only the window's edge is laid over what was read.)
  _span(g, ok, win, half, minSpan) {
    const whole = !win || (g.x0 > win.x0 + 1 && g.x1 < win.x1 - 1 && g.z0 > win.z0 + 1 && g.z1 < win.z1 - 1);
    if (whole && g.sp !== undefined) return g.sp;
    const n = g.n, st = new Uint8Array(n), had = g.st;
    let outside = false;
    for (let i = 0; i < n; i++) {
      const x = g.px[i], z = g.pz[i];
      if (!whole && (x < win.x0 + 1 || x > win.x1 - 1 || z < win.z0 + 1 || z > win.z1 - 1)) { st[i] = 2; outside = true; continue; }
      if (had) { st[i] = had[i]; continue; }
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = g.px[b] - g.px[a], dz = g.pz[b] - g.pz[a], l = Math.hypot(dx, dz) || 1;
      st[i] = this._okAt(ok, x, z, -dz / l, dx / l, half) ? 1 : 0;
    }
    let best = null, run = -1;
    for (let i = 0; i <= n; i++) {
      if (i < n && st[i] === 1) { if (run < 0) run = i; } else if (run >= 0) {
        if (!best || i - 1 - run > best[1] - best[0]) best = [run, i - 1];
        run = -1;
      }
    }
    let res = null;
    if (best) {
      const s0 = best[0] * g.h, s1 = best[1] * g.h;
      if (s1 - s0 >= Math.min(minSpan, g.len - 1e-3) && s1 - s0 > 1.5) {
        res = { s0, s1, atStart: best[0] === 0, atEnd: best[1] === n - 1, winStart: best[0] > 0 && st[best[0] - 1] === 2, winEnd: best[1] < n - 1 && st[best[1] + 1] === 2 };
      }
    }
    if (!outside) { g.sp = res; g.st = st; }
    return res;
  }

  // A curve as a line of points, driven where every point of it can be; null otherwise.
  _curve(ok, half, pts) {
    const xs = Float64Array.from(pts, (p) => p[0]), zs = Float64Array.from(pts, (p) => p[1]);
    const g = resample(xs, zs, 0.75);
    for (let i = 0; i < g.n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(g.n - 1, i + 1);
      const dx = g.px[b] - g.px[a], dz = g.pz[b] - g.pz[a], l = Math.hypot(dx, dz) || 1;
      if (!this._okAt(ok, g.px[i], g.pz[i], -dz / l, dx / l, half)) return null;
    }
    return g;
  }
  // From lane L into lane M at the node they share: off L a little before its end, onto M a little after its start.
  _join(ok, L, M) {
    const K = NET.mode[L.mode];
    const tl = Math.max(0.5, Math.min(K.trim[1], Math.max(K.trim[0], 0.4 * (L.s1 - L.s0)), 0.45 * (L.s1 - L.s0)));
    const tm = Math.max(0.5, Math.min(K.trim[1], Math.max(K.trim[0], 0.4 * (M.s1 - M.s0)), 0.45 * (M.s1 - M.s0)));
    const sL = L.s1 - tl, sM = M.s0 + tm;
    pointAt(L, sL, _p); dirAt(L, sL, _d); pointAt(M, sM, _q); dirAt(M, sM, _e);
    // the control point: where the two lanes' lines meet, when that is between them
    const cr = _d.x * _e.z - _d.z * _e.x, dist = Math.hypot(_q.x - _p.x, _q.z - _p.z);
    let cx, cz;
    const t = Math.abs(cr) > 0.08 ? ((_q.x - _p.x) * _e.z - (_q.z - _p.z) * _e.x) / cr : -1;
    if (t > 0.2 * dist && t < 2.5 * dist + 1) { cx = _p.x + _d.x * t; cz = _p.z + _d.z * t; }
    else { cx = (_p.x + _d.x * dist * 0.5 + _q.x - _e.x * dist * 0.5) / 2; cz = (_p.z + _d.z * dist * 0.5 + _q.z - _e.z * dist * 0.5) / 2; }
    const pts = [], n = Math.max(4, Math.ceil(dist / 0.7));
    for (let i = 0; i <= n; i++) { const u = i / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; pts.push([a * _p.x + b * cx + c * _q.x, a * _p.z + b * cz + c * _q.z]); }
    const g = this._curve(ok, K.half, pts);
    if (!g) return null;
    // how sharp: the turn's angle (a crossing straight on is driven at the lane's pace, a corner slowly)
    const turn = Math.acos(Math.max(-1, Math.min(1, _d.x * _e.x + _d.z * _e.z)));
    return { n: g.n, h: g.h, len: g.len, px: g.px, pz: g.pz, sL, sM, from: L, to: M, turn, key: 'n' + L.to, id: L.id + '>' + M.id, mode: L.mode, side: K.side, round: false, held: 0, conf: [], confSeen: new Map() };
  }
  // Where lane L ends with no lane to go on into: round, onto a lane that runs the other way beside it.
  _round(ok, L, lanes) {
    const K = NET.mode[L.mode];
    pointAt(L, L.s1, _p); dirAt(L, L.s1, _d);
    const ex = _p.x, ez = _p.z, fx = _d.x, fz = _d.z, keep = K.trim[1] + 2;
    let best = null;
    for (const M of lanes) {
      if (M === L || M.s1 - M.s0 < keep + 4) continue;
      if (M.x1 < ex - K.turnMax - 8 || M.x0 > ex + K.turnMax + 8 || M.z1 < ez - K.turnMax - 8 || M.z0 > ez + K.turnMax + 8) continue;
      for (let s = M.s0 + 1; s <= M.s1 - keep; s += 2) {
        pointAt(M, s, _q); dirAt(M, s, _e);
        if (fx * _e.x + fz * _e.z > -0.6) continue;
        const rx = _q.x - ex, rz = _q.z - ez, along = rx * fx + rz * fz, lat = Math.abs(-rx * fz + rz * fx);
        if (lat < K.turnMin || lat > K.turnMax || along > 4 || along < -14) continue;
        const score = lat + Math.abs(along + 4) * 0.5;
        if (!best || score < best.score) best = { M, s, lat, score };
      }
    }
    if (!best) return null;
    // a loop that bulges forward three quarters of its handles: start that far before the lane's end
    for (const f of [1, 0.7, 0.45]) {
      const k = Math.max(2.2, Math.min(12, best.lat * 0.8)) * f, back = 0.75 * k + 1.5;
      const sT = L.s1 - back;
      if (sT < L.s0 + 1) continue;
      pointAt(L, sT, _p); dirAt(L, sT, _d);
      // the point of the other lane abeam of where the turn starts
      let sQ = best.s, bd = Infinity;
      for (let s = Math.max(best.M.s0 + 1, best.s - 16); s <= Math.min(best.M.s1 - keep, best.s + 16); s += 1) {
        pointAt(best.M, s, _q);
        const a = (_q.x - _p.x) * _d.x + (_q.z - _p.z) * _d.z;
        if (Math.abs(a) < bd) { bd = Math.abs(a); sQ = s; }
      }
      pointAt(best.M, sQ, _q); dirAt(best.M, sQ, _e);
      const pts = [], n = 20;
      for (let i = 0; i <= n; i++) {
        const u = i / n, a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, c = 3 * u * u * (1 - u), d = u ** 3;
        pts.push([a * _p.x + b * (_p.x + _d.x * k) + c * (_q.x - _e.x * k) + d * _q.x, a * _p.z + b * (_p.z + _d.z * k) + c * (_q.z - _e.z * k) + d * _q.z]);
      }
      const g = this._curve(ok, K.half, pts);
      if (g) return { n: g.n, h: g.h, len: g.len, px: g.px, pz: g.pz, sL: sT, sM: sQ, from: L, to: best.M, turn: Math.PI, key: 'u' + L.id, id: L.id + '@' + best.M.id, mode: L.mode, side: K.side, round: true, held: 0, conf: [], confSeen: new Map() };
    }
    return null;
  }

  // Everything again from the ground as it is known now: which stretches can be driven, how they join, which
  // are worth driving into.
  //   ok(x, z): can the ground be driven there; win: the part of the world ok() knows, { x0, z0, x1, z1 }, or
  //   null for all of it; hx, hz: where she is; thing(x, z, r): does a thing stand there now (for block()).
  rebuild({ ok, win = null, hx = 0, hz = 0, thing = null }) {
    const t0 = now();
    const lanes = { car: [], bike: [] }, seen = new Set();
    let ne = 0, nj = 0;
    for (const e of this.edges.values()) {
      if (win && (e.x1 < win.x0 || e.x0 > win.x1 || e.z1 < win.z0 || e.z0 > win.z1)) continue;
      ne++;
      for (const mode of MODES) {
        if (!uses(e, mode)) continue;
        const K = NET.mode[mode];
        for (const dir of dirs(e)) {
          const id = e.id + (dir > 0 ? '+' : '-') + mode[0];
          let L = this.all.get(id);
          // where it is meant to go; where that cannot be driven, nearer the edge's line (kept once chosen)
          let g = null, sp = null;
          for (const off of L ? [L.off] : offsets(e, mode)) {
            const g2 = this._line(e, dir, mode, off), sp2 = this._span(g2, ok, win, K.half, K.minSpan);
            if (sp2 && (!sp || sp2.s1 - sp2.s0 > sp.s1 - sp.s0 + 3)) { g = g2; sp = sp2; }
            if (sp && sp.atStart && sp.atEnd) break;
          }
          if (!sp) continue;
          if (!L) {
            L = { id, e, dir, mode, from: dir > 0 ? e.a : e.b, to: dir > 0 ? e.b : e.a, v: speedOf(e, mode), succ: [], x0: e.x0 - 4, x1: e.x1 + 4, z0: e.z0 - 4, z1: e.z1 + 4 };
            this.all.set(id, L);
          }
          L.g = g; L.off = g.off; L.n = g.n; L.h = g.h; L.len = g.len; L.px = g.px; L.pz = g.pz;
          L.sp = sp; L.s0 = sp.s0; L.s1 = sp.s1; L.atStart = sp.atStart; L.atEnd = sp.atEnd;
          // a thing that stood in the way for good: the lane ends before it while it stands there
          const bs = this.blocked.get(id);
          if (bs !== undefined) {
            pointAt(L, bs, _p);
            if (thing && bs > L.s0 && bs < L.s1 && thing(_p.x, _p.z, K.side)) { L.s1 = Math.max(L.s0, bs - 6); L.atEnd = false; L.cut = true; }
            else { this.blocked.delete(id); L.cut = false; }
          } else L.cut = false;
          pointAt(L, L.s0, _p); L.openStart = sp.winStart && Math.hypot(_p.x - hx, _p.z - hz) >= NET.OPEN_MIN;
          pointAt(L, L.s1, _p); L.openEnd = !L.cut && sp.winEnd && Math.hypot(_p.x - hx, _p.z - hz) >= NET.OPEN_MIN;
          L.succ = []; L.live = L.s1 - L.s0 > 1.5; L.gone = false;
          seen.add(L); lanes[mode].push(L);
        }
      }
    }
    for (const [id, L] of this.all) if (!seen.has(L)) { L.live = false; L.gone = true; L.succ = []; this.all.delete(id); }
    const byKey = new Map();
    for (const mode of MODES) {
      const list = lanes[mode], starts = new Map();
      for (const L of list) if (L.atStart && L.live) (starts.get(L.from) || starts.set(L.from, []).get(L.from)).push(L);
      for (const L of list) {
        if (!L.live || !L.atEnd) continue;
        for (const M of starts.get(L.to) || []) {
          if (M.e === L.e) continue;      // (back the way it came: only by turning round, below)
          // (read once for the two lanes as they are; read again when either is cut otherwise)
          let c = L.g.joins.get(M.id);
          if (!c || c.a !== L.s0 || c.b !== L.s1 || c.c !== M.s0 || c.d !== M.s1 || c.gM !== M.g) { c = { a: L.s0, b: L.s1, c: M.s0, d: M.s1, gM: M.g, j: this._join(ok, L, M) }; L.g.joins.set(M.id, c); }
          if (c.j) { c.j.from = L; c.j.to = M; L.succ.push(c.j); }
        }
      }
      // (a lane that ends on ground that cannot be driven, or at a node with no way on: round, where there is room)
      const alive = list.filter((M) => M.live);
      for (const L of list) if (L.live && !L.succ.length && !L.openEnd) { const r = this._round(ok, L, alive); if (r) L.succ.push(r); }
      // a lane is worth driving into when there is a way on from it, and from there, and so on
      for (let changed = true; changed;) {
        changed = false;
        for (const L of list) {
          if (!L.live) continue;
          L.succ = L.succ.filter((j) => j.to.live);
          if (!L.succ.length && !L.openEnd) { L.live = false; changed = true; }
        }
      }
      lanes[mode] = list.filter((L) => L.live);
      for (const L of lanes[mode]) for (const j of L.succ) { nj++; j.conf = []; if (!j.round) (byKey.get(j.key) || byKey.set(j.key, []).get(j.key)).push(j); }
    }
    // which joins at a node are in each other's way: those into the same lane, and those whose curves come too near
    for (const js of byKey.values()) {
      for (let i = 0; i < js.length; i++) for (let k = i + 1; k < js.length; k++) {
        const a = js[i], b = js[k];
        if (a.from === b.from) continue;
        let c = a.confSeen.get(b);
        if (c === undefined) { c = a.to === b.to || near(a, b, a.side + b.side + NET.CONFLICT); a.confSeen.set(b, c); }
        if (c) { a.conf.push(b); b.conf.push(a); }
      }
    }
    this.lanes = lanes; this.gen++; this.dirty = false;
    this.stats = { edges: ne, lanes: this.all.size, live: lanes.car.length + lanes.bike.length, car: lanes.car.length, bike: lanes.bike.length, joins: nj, ms: now() - t0 };
    return this.stats;
  }

  // The live network by street, for the document and the judge: metres of lane per name, class and kind.
  summary() {
    const rows = new Map();
    for (const mode of MODES) for (const L of this.lanes[mode]) {
      const k = mode + '|' + (L.e.name || '-') + '|' + L.e.hw + '|' + L.e.ow;
      rows.set(k, (rows.get(k) || 0) + (L.s1 - L.s0));
    }
    return [...rows].map(([k, m]) => { const [mode, name, hw, ow] = k.split('|'); return { mode, name, hw, ow: +ow, m: Math.round(m) }; }).sort((a, b) => b.m - a.m);
  }
}
