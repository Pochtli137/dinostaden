// What the roof flight keeps over and inside (docs/takflyg.md; a prototype behind ?takflyg=1): the
// flight's own field (flygtur/falt.js) for each of the two areas, Skeppsholmen and Gamla stan, and one
// edge round both with Strömmen between them open.
//
//   const F = new WideField(water)          // the edge at once (the water's shore field is one for all areas)
//   F.set('skeppsholmen', field)            // an area's heights, built while that area's hills are loaded
//   F.gate = (x, z) => m                    // more edge, set by the game: a shore whose area is not in yet
//   F.floor / floor0 / roof / top / water / edge / inward: as flygtur/falt.js
//
// The heights are each area's own baked map (scripts/flyghojd_bake.mjs, REGION=gamla_stan for Gamla
// stan's). West of SPLIT Gamla stan's are asked, east of it Skeppsholmen's; the line lies in open water.

import { FALT } from '../flygtur/falt.js';

// Everything one may want to change is here.
export const TAKFALT = {
  SPLIT: 450,                 // m east: the line in Strömmen between the two areas' heights
  CELL: 4,                    // m: the edge's cells
  X: [-640, 1400], Z: [-640, 760],   // the edge's own map
  OUT: 190,                   // m out over the water from the shores of the islands she flies over (the flight's own is 130: Strömmen is 200 m wide)
  KEEP: 70,                   // m: never nearer another shore
  NEAR: 60,                   // m: land inside a baked map this near an island is the island's (jetties, the quays)
  SEEDS: [[760, 50], [1100, 255], [0, 0]],   // a place on each island: Skeppsholmen, Kastellholmen, Gamla stan (Stortorget)
  MAPS: ['/assets/regions/skeppsholmen/', '/assets/city/'],
};

// m to the nearest marked cell (two sweeps over the eight neighbours)
function distance(mark, w, h, cell) {
  const d = new Float32Array(mark.length), d1 = cell, d2 = cell * Math.SQRT2;
  for (let k = 0; k < d.length; k++) d[k] = mark[k] ? 0 : 1e6;
  const pull = (k, n, s) => { const v = d[n] + s; if (v < d[k]) d[k] = v; };
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (i > 0) pull(k, k - 1, d1);
      if (j > 0) { pull(k, k - w, d1); if (i > 0) pull(k, k - w - 1, d2); if (i < w - 1) pull(k, k - w + 1, d2); }
    }
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i;
      if (i < w - 1) pull(k, k + 1, d1);
      if (j < h - 1) { pull(k, k + w, d1); if (i < w - 1) pull(k, k + w + 1, d2); if (i > 0) pull(k, k + w - 1, d2); }
    }
  }
  return d;
}

export class WideField {
  constructor() {
    this.parts = {};            // area id -> the flight's Field
    this.gate = null;
    this.real = true;
    this.E = null;
  }

  // The edge: so far out from the islands she flies over, never nearer another shore. maps: the two baked
  // maps' { x0, z0, cell, w, h } (what is an island's own land is asked inside them only).
  build(water, maps) {
    const T = TAKFALT, cell = T.CELL, x0 = T.X[0], z0 = T.Z[0], w = Math.ceil((T.X[1] - x0) / cell), h = Math.ceil((T.Z[1] - z0) / cell);
    const shore = (x, z) => (water && water.shore ? water.shoreAt(x, z) : -1);
    const land = new Uint8Array(w * h), inMap = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * w + i;
      land[k] = shore(x, z) < 0 ? 1 : 0;
      for (const m of maps) if (x >= m.x0 && z >= m.z0 && x < m.x0 + m.w * m.cell && z < m.z0 + m.h * m.cell) inMap[k] = 1;
    }
    const isle = new Uint8Array(w * h), stack = [];
    for (const [x, z] of T.SEEDS) { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); if (i >= 0 && j >= 0 && i < w && j < h) stack.push(j * w + i); }
    while (stack.length) {
      const k = stack.pop();
      if (isle[k] || !inMap[k] || !land[k]) continue;
      isle[k] = 1;
      const i = k % w, j = (k - i) / w;
      if (i > 0) stack.push(k - 1); if (i < w - 1) stack.push(k + 1); if (j > 0) stack.push(k - w); if (j < h - 1) stack.push(k + w);
    }
    const near = distance(isle, w, h, cell), other = new Uint8Array(w * h);
    for (let k = 0; k < other.length; k++) {
      if (land[k] && !isle[k] && inMap[k] && near[k] < T.NEAR) isle[k] = 1;
      other[k] = land[k] && !isle[k] ? 1 : 0;
    }
    const dI = distance(isle, w, h, cell), dO = distance(other, w, h, cell), E = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, rim = Math.min(i, j, w - 1 - i, h - 1 - j) * cell - cell;
      E[k] = Math.min(T.OUT - dI[k], dO[k] - T.KEEP, rim);
    }
    Object.assign(this, { x0, z0, w, h, cell, E, isle, other });
    return this;
  }
  static async load(water) {
    const maps = await Promise.all(TAKFALT.MAPS.map((b) => fetch(b + 'flyghojd.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    // (an area without its baked heights cannot be flown over: no wide field, and the flight is the old one)
    if (maps.some((m) => !m || !m.w)) return null;
    return new WideField().build(water, maps);
  }

  set(id, field) { this.parts[id] = field; }
  has(id) { return !!this.parts[id]; }
  // whose heights are asked at x: Gamla stan's west of the line, Skeppsholmen's east of it (the other's where one is missing: its own map's rim is water or a shore of a set height)
  _at(x) {
    const P = this.parts, a = x < TAKFALT.SPLIT ? P.gamla_stan : P.skeppsholmen;
    return a || P.skeppsholmen || P.gamla_stan;
  }
  floor(x, z) { return this._at(x).floor(x, z); }
  floor0(x, z) { return this._at(x).floor0(x, z); }
  roof(x, z) { return this._at(x).roof(x, z); }
  top(x, z) { return this._at(x).top(x, z); }
  water(x, z) { return this._at(x).water(x, z); }

  _bil(a, x, z) {
    const fx = (x - this.x0) / this.cell - 0.5, fz = (z - this.z0) / this.cell - 0.5;
    const i = Math.max(0, Math.min(this.w - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.h - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), k = j * this.w + i;
    return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + this.w] * (1 - u) + a[k + this.w + 1] * u) * v;
  }
  edge(x, z) {
    const e = this._bil(this.E, x, z);
    return this.gate ? Math.min(e, this.gate(x, z)) : e;
  }
  inward(x, z, out) {
    const d = this.cell;
    const gx = this.edge(x + d, z) - this.edge(x - d, z), gz = this.edge(x, z + d) - this.edge(x, z - d), l = Math.hypot(gx, gz) || 1;
    out.x = gx / l; out.z = gz / l;
    return out;
  }
}
export { FALT };
