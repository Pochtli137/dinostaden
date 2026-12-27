// What the flight from Kastellet's top keeps over and inside (minigames/flygtur.js,
// docs/kastellholmen.md D): a floor of true heights and an edge round the two islands.
//
//   const F = await loadField(level)        // the area's (Skeppsholmen): cached on the level
//   const F = standInField()                // a round island with a tower: the test page
//   F.floor(x, z)    m: the body is kept over this (plus a clearance): everything that stands within a
//                    wing's length, and a slope down from it that she can climb, so no wall comes at her
//   F.floor0(x, z)   m: the same without the tower she leaves from and its flagpole: the floor of the leap and of
//                    the landing (the pole stands 2 m behind her on the crest, and no floor that keeps her
//                    clear of it lets her off the tower)
//   F.roof(x, z)     m: what stands here and just beside (the camera is kept over this)
//   F.top(x, z)      m: the surface straight under (ground, water, a roof, a crown): where her shadow lies
//                    (the flagpole is in the floor only: a camera or a shadow does not climb a pole)
//   F.edge(x, z)     m inside the edge (0 on it, negative outside); F.inward(x, z, out) the way in
//   F.water(x, z)    is it open water here
//
// The heights are the tiles' own, read top-down once into flyghojd.bin (scripts/flyghojd_bake.mjs) and
// lifted onto the hills here (terrain.js liftAt). The silhouette blocks were not good enough: they
// have Kastellet as one 7 m block. The edge is the water's shore field (water.js shoreAt): so far out
// from the two islands, and never nearer another shore than KEEP.

import { liftAt } from '../terrain.js';

// Everything one may want to change is here.
export const FALT = {
  CELL: 4,          // m: the field's cells
  PAD: 220,         // m of water round the baked map that the field covers
  WING: 6,          // m: what stands this near counts as under her (half her wings and a little)
  SLOPE: 0.62,      // the floor falls away from a thing by this much a metre: what she can climb at (about 32 degrees)
  CAM: 4,           // m: the same for the camera
  WATER_Y: -1.35,   // the water's surface (kastellholmen.js KASTELL.WATER_Y)
  OUT: 130,         // m out over the water from the islands' shores
  KEEP: 70,         // m: never nearer another shore (the backdrop's) than this
  NEAR: 60,         // m: land inside the baked map this near an island is the island's (jetties, pontoons)
  SHORE_H: 30,      // m: the height taken for land outside the baked map (never flown over: the edge is KEEP short of it)
  SEEDS: [[760, 50], [1100, 255]],   // a place on each island: Skeppsholmen and Kastellholmen
  // things that are not in the tiles: [x, z, flat height, m round]; the flagpole on Kastellet's stair tower (kastellholmen.js)
  EXTRA: [[1100.2, 255.3, 33.5, 1]],
  // the tower she leaves from: [x, z, m round, flat height]: within this far of it, what stands higher than this
  // counts as this high in floor0 (the round tower beside the stair tower is 18 m)
  TOWER: [1100.2, 255.3, 5, 18.5],
};

class Field {
  constructor(o) { Object.assign(this, o); }
  _bil(a, x, z) {
    const fx = (x - this.x0) / this.cell - 0.5, fz = (z - this.z0) / this.cell - 0.5;
    const i = Math.max(0, Math.min(this.w - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.h - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), k = j * this.w + i;
    return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + this.w] * (1 - u) + a[k + this.w + 1] * u) * v;
  }
  _cell(a, x, z) {
    const i = Math.max(0, Math.min(this.w - 1, Math.floor((x - this.x0) / this.cell))), j = Math.max(0, Math.min(this.h - 1, Math.floor((z - this.z0) / this.cell)));
    return a[j * this.w + i];
  }
  floor(x, z) { return this._bil(this.G, x, z); }
  floor0(x, z) { return this._bil(this.G0, x, z); }
  roof(x, z) { return this._bil(this.C, x, z); }
  top(x, z) { return this._bil(this.R, x, z); }
  edge(x, z) { return this._bil(this.E, x, z); }
  water(x, z) { return this._cell(this.W, x, z) === 1; }
  inward(x, z, out) {
    const d = this.cell;
    const gx = this.edge(x + d, z) - this.edge(x - d, z), gz = this.edge(x, z + d) - this.edge(x, z - d), l = Math.hypot(gx, gz) || 1;
    out.x = gx / l; out.z = gz / l;
    return out;
  }
}

// the largest value within r cells (a disc), and the cone under every value (slope per cell)
function widen(a, w, h, r) {
  const out = new Float32Array(a.length), offs = [];
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (di * di + dj * dj <= r * r + 1) offs.push([di, dj]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let m = -1e9;
    for (const [di, dj] of offs) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= w || y >= h) continue; const v = a[y * w + x]; if (v > m) m = v; }
    out[j * w + i] = m;
  }
  return out;
}
function cone(a, w, h, drop) {
  const g = Float32Array.from(a), d1 = drop, d2 = drop * Math.SQRT2;
  const pull = (k, n, d) => { const v = g[n] - d; if (v > g[k]) g[k] = v; };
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
  return g;
}
// m to the nearest marked cell (two sweeps, as the cone)
function distance(mark, w, h, cell) {
  const d = new Float32Array(mark.length);
  for (let k = 0; k < d.length; k++) d[k] = mark[k] ? 0 : 1e6;
  const neg = Float32Array.from(d, (v) => -v);
  const g = cone(neg, w, h, cell);
  for (let k = 0; k < d.length; k++) d[k] = -g[k];
  return d;
}

function finish(F) {
  const { w, h, cell } = F, r = Math.max(1, Math.round(FALT.WING / cell));
  // (the floor is laid over the heights with what is not in the tiles; the shadow and the camera go by the tiles' own)
  F.G = cone(widen(F.RX || F.R, w, h, r), w, h, FALT.SLOPE * cell);
  F.G0 = F.R0 ? cone(widen(F.R0, w, h, r), w, h, FALT.SLOPE * cell) : F.G;
  delete F.R0; delete F.RX;
  F.C = widen(F.R, w, h, Math.max(1, Math.round(FALT.CAM / cell)));
  return new Field(F);
}

export async function loadField(level) {
  if (level._flygField) return level._flygField;
  const [meta, buf] = await Promise.all([
    fetch(level.base + 'flyghojd.json').then((r) => r.json()),
    fetch(level.base + 'flyghojd.bin').then((r) => r.arrayBuffer()),
  ]);
  const B = new Uint8Array(buf), cell = FALT.CELL, n = Math.round(cell / meta.cell);
  const x0 = meta.x0 - FALT.PAD, z0 = meta.z0 - FALT.PAD;
  const w = Math.ceil((meta.w * meta.cell + 2 * FALT.PAD) / cell), h = Math.ceil((meta.h * meta.cell + 2 * FALT.PAD) / cell);
  const water = level.water && level.water.shore ? level.water : null;
  const shore = (x, z) => (water ? water.shoreAt(x, z) : -1);
  const R = new Float32Array(w * h), W = new Uint8Array(w * h), land = new Uint8Array(w * h), inMap = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * w + i;
    // the baked cells under this one
    const bi = Math.floor((x - cell / 2 - meta.x0) / meta.cell), bj = Math.floor((z - cell / 2 - meta.z0) / meta.cell);
    let flat = -1;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const ii = bi + a, jj = bj + b;
      if (ii < 0 || jj < 0 || ii >= meta.w || jj >= meta.h) continue;
      flat = Math.max(flat, B[jj * meta.w + ii] * meta.step);
    }
    const sd = shore(x, z);
    land[k] = sd < 0 ? 1 : 0;
    if (flat < 0) { R[k] = sd < 0 ? FALT.SHORE_H : FALT.WATER_Y; W[k] = sd < 0 ? 0 : 1; continue; }
    inMap[k] = 1;
    if (flat < 0.75 && sd > 1) { R[k] = FALT.WATER_Y; W[k] = 1; continue; }
    R[k] = Math.max(FALT.WATER_Y, flat + liftAt(x, flat, z));
  }
  // (the heights without the tower she leaves from, before the flagpole is set on it)
  const R0 = Float32Array.from(R);
  {
    const [tx, tz, tr, ty] = FALT.TOWER, cap = ty + liftAt(tx, ty, tz);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
      if (Math.hypot(x - tx, z - tz) < tr + cell * 0.71 && R0[j * w + i] > cap) R0[j * w + i] = cap;
    }
  }
  const RX = Float32Array.from(R);
  for (const [x, z, y, r] of FALT.EXTRA) {
    const top = y + liftAt(x, y, z);
    for (let dz = -r; dz <= r; dz += cell / 2) for (let dx = -r; dx <= r; dx += cell / 2) {
      const i = Math.floor((x + dx - x0) / cell), j = Math.floor((z + dz - z0) / cell);
      if (i >= 0 && j >= 0 && i < w && j < h) RX[j * w + i] = Math.max(RX[j * w + i], top);
    }
  }
  // the two islands: the land that hangs together with the seeds, inside the baked map
  const isle = new Uint8Array(w * h), stack = [];
  for (const [x, z] of FALT.SEEDS) { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); stack.push(j * w + i); }
  while (stack.length) {
    const k = stack.pop();
    if (isle[k] || !inMap[k] || !(land[k] || !water)) continue;
    isle[k] = 1;
    const i = k % w, j = (k - i) / w;
    if (i > 0) stack.push(k - 1); if (i < w - 1) stack.push(k + 1); if (j > 0) stack.push(k - w); if (j < h - 1) stack.push(k + w);
  }
  // (a jetty or a pontoon that the cells do not join to its island is the island's all the same: land within NEAR of it)
  const near = distance(isle, w, h, cell);
  const other = new Uint8Array(w * h);
  for (let k = 0; k < other.length; k++) {
    if (land[k] && !isle[k] && inMap[k] && near[k] < FALT.NEAR) isle[k] = 1;
    other[k] = land[k] && !isle[k] ? 1 : 0;
  }
  const dI = distance(isle, w, h, cell), dO = distance(other, w, h, cell);
  const E = new Float32Array(w * h);
  for (let k = 0; k < E.length; k++) E[k] = Math.min(FALT.OUT - dI[k], dO[k] - FALT.KEEP);
  // (the field's own rim is outside the edge too)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const rim = Math.min(i, j, w - 1 - i, h - 1 - j) * cell - cell; const k = j * w + i; if (rim < E[k]) E[k] = rim; }
  const F = finish({ x0, z0, w, h, cell, R, R0, RX, W, E, isle, other, real: true });
  level._flygField = F;
  return F;
}

// The test page (tests/minispel.html?spel=flygtur): a round island in open water with a tower on it.
export function standInField({ tower = [0, 0, 22], island = 70, ground = 2, trees = [] } = {}) {
  const cell = FALT.CELL, half = 400, w = Math.ceil(2 * half / cell), h = w, x0 = -half, z0 = -half;
  const R = new Float32Array(w * h), R0 = new Float32Array(w * h), W = new Uint8Array(w * h), E = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * w + i, d = Math.hypot(x, z);
    W[k] = d > island ? 1 : 0;
    R[k] = d > island ? FALT.WATER_Y : ground;
    for (const t of trees) if (Math.hypot(x - t[0], z - t[1]) < 3.5) R[k] = Math.max(R[k], ground + t[2]);
    R0[k] = R[k];
    if (Math.abs(x - tower[0]) < 4 && Math.abs(z - tower[1]) < 4) R[k] = tower[2];
    E[k] = island + FALT.OUT - d;
  }
  return finish({ x0, z0, w, h, cell, R, R0, W, E, real: false });
}
