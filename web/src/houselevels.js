// Which house a point belongs to, and that house's level on the hills (Kim 2026-12-14: a street sign lay as
// a slanted strip across a facade at Skomakargatan / Stortorget).
//
// terrain.bin's house channel holds one level per house, read bilinearly from 1 m cells. Within a metre or so
// of a party wall the read is a blend of two houses' levels, and where the neighbours stand at different levels
// (296 of the island's 493 party walls step more than 0.5 m) everything there was sheared: the facade's last
// metres with their windows and string courses, the street signs, the flower boxes. The footprints and levels
// in terrain_houses.json (tools/terrain/house_levels.py) say which house a vertex is part of, so terrain.js can
// give it that house's level exactly (the vertex attribute aLiftFix: the house's level minus the texture's read).
//
// No three.js here: the game (terrain.js) and the search (scripts/skyltar_sok.mjs) share it.

const CELL = 8;        // m, the index's cells
const NEAR = 2.5;      // m: houses this close count as neighbours (their levels can show in a blended read)
const SLACK = 0.05;    // m: a read this far outside the neighbours' levels is something else (a carved yard, the station)

export class HouseLevels {
  // meta: terrain_houses.json { houses: [{ id, y, p: [x0, z0, x1, z1, ...] }] }
  constructor(meta) {
    this.houses = meta.houses.map((h) => {
      const p = Float64Array.from(h.p);
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
      return { id: h.id, y: h.y, p, x0, z0, x1, z1, lo: h.y, hi: h.y };
    });
    this.grid = new Map();
    this.houses.forEach((h, k) => {
      for (let j = Math.floor((h.z0 - NEAR) / CELL); j <= Math.floor((h.z1 + NEAR) / CELL); j++) {
        for (let i = Math.floor((h.x0 - NEAR) / CELL); i <= Math.floor((h.x1 + NEAR) / CELL); i++) {
          const key = i * 4096 + j;
          let a = this.grid.get(key);
          if (!a) this.grid.set(key, a = []);
          a.push(k);
        }
      }
    });
    // the levels a blended read near house k can hold: its own and its neighbours'
    const H = this.houses;
    for (let a = 0; a < H.length; a++) {
      for (let b = a + 1; b < H.length; b++) {
        const A = H[a], B = H[b];
        if (A.x1 + NEAR < B.x0 || B.x1 + NEAR < A.x0 || A.z1 + NEAR < B.z0 || B.z1 + NEAR < A.z0) continue;
        if (!this._close(A, B) && !this._close(B, A)) continue;
        A.lo = Math.min(A.lo, B.y); A.hi = Math.max(A.hi, B.y);
        B.lo = Math.min(B.lo, A.y); B.hi = Math.max(B.hi, A.y);
      }
    }
  }

  _close(A, B) {
    for (let i = 0; i < A.p.length; i += 2) if (this._dist2(B, A.p[i], A.p[i + 1]) < NEAR * NEAR) return true;
    return false;
  }

  // squared distance from (x, z) to house h's outline
  _dist2(h, x, z) {
    const p = h.p, n = p.length;
    let best = Infinity;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = p[j], az = p[j + 1], dx = p[i] - ax, dz = p[i + 1] - az;
      const L = dx * dx + dz * dz;
      const t = L > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
      const ex = x - ax - dx * t, ez = z - az - dz * t;
      const d = ex * ex + ez * ez;
      if (d < best) best = d;
    }
    return best;
  }

  _in(h, x, z) {
    if (x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1) return false;
    const p = h.p, n = p.length;
    let c = false;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const zi = p[i + 1], zj = p[j + 1];
      if ((zi > z) !== (zj > z) && x < ((p[j] - p[i]) * (z - zi)) / (zj - zi) + p[i]) c = !c;
    }
    return c;
  }

  // the house (x, z) lies in, or -1 (the last one that holds it, as the terrain's raster paints them)
  inside(x, z) {
    const a = this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (!a) return -1;
    for (let q = a.length - 1; q >= 0; q--) if (this._in(this.houses[a[q]], x, z)) return a[q];
    return -1;
  }

  // the house whose outline is nearest (x, z), within maxD metres, or -1
  near(x, z, maxD = 1) {
    const a = this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
    if (!a) return -1;
    let best = maxD * maxD, k = -1;
    for (const q of a) {
      const h = this.houses[q];
      if (x < h.x0 - maxD || x > h.x1 + maxD || z < h.z0 - maxD || z > h.z1 + maxD) continue;
      const d = this._dist2(h, x, z);
      if (d < best) { best = d; k = q; }
    }
    return k;
  }

  pick(x, z, maxD = 1) {
    const k = this.inside(x, z);
    return k >= 0 ? k : this.near(x, z, maxD);
  }

  // Is `tex`, the texture's house read somewhere at house k, a blend of k's level and its neighbours'?
  // (Otherwise something else was written there, and the texture is left to say.)
  blended(k, tex) {
    const h = this.houses[k];
    return tex >= h.lo - SLACK && tex <= h.hi + SLACK;
  }

  // What to add to the texture's read `tex` so that a vertex of house k stands on k's level (0: leave it).
  fix(k, tex) {
    if (k < 0 || !this.blended(k, tex)) return 0;
    return this.houses[k].y - tex;
  }

  // The house behind a thing on a wall at (x, z) with the wall's outward normal (nx, nz), or -1.
  behind(x, z, nx = 0, nz = 0) {
    if (nx || nz) for (const d of [0.3, 0.6, 0.9, 1.2]) { const k = this.inside(x - nx * d, z - nz * d); if (k >= 0) return k; }
    return this.pick(x, z, 1);
  }
}

// The city's street signs as the game draws them (signs.js): which sign each vertex of a tile's mesh belongs to.
// entries: [{ pos: [x, y, z], normal: [nx, 0, nz], tangent?, size: [w, h] }], P: the tile's positions (x, y, z per
// vertex). A vertex goes to the entry whose plate (its rectangle on the wall) is nearest.
export function assignSigns(entries, P) {
  const n = P.length / 3, out = new Int32Array(n).fill(-1);
  const E = entries.map((e) => {
    const nx = e.normal ? e.normal[0] : 0, nz = e.normal ? e.normal[2] : 0;
    const tx = e.tangent ? e.tangent[0] : -nz, tz = e.tangent ? e.tangent[2] : nx;
    const E0 = { x: e.pos[0], y: e.pos[1], z: e.pos[2], tx, tz, hw: (e.size ? e.size[0] : 0.5) / 2, hh: (e.size ? e.size[1] : 0.4) / 2 };
    // A hanging sign (it has wall_normal) is more than its board: the arm, its plate on the wall and the brace
    // reach from the wall to 0.96 m out and up to 3.6 m (tools/signs/build_signs.py, the board's middle 0.51 m
    // out at 3.08 m). With the board alone, the arm's plate on the wall was nearer a street plate beside it and
    // was counted as that plate's (Gåsgränd and Yxsmedsgränd, web/scripts/skyltar_sok.mjs `form`).
    if (e.wall_normal) {
      const wx = e.wall_normal[0], wz = e.wall_normal[2];
      E0.x -= wx * 0.03; E0.z -= wz * 0.03; E0.hw = 0.5;
      E0.y += 0.13; E0.hh = 0.41;
    }
    return E0;
  });
  for (let i = 0; i < n; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    let best = Infinity;
    for (let q = 0; q < E.length; q++) {
      const e = E[q], dx = x - e.x, dz = z - e.z;
      const u = Math.max(-e.hw, Math.min(e.hw, dx * e.tx + dz * e.tz));
      const ex = dx - e.tx * u, ez = dz - e.tz * u, ey = Math.max(0, Math.abs(y - e.y) - e.hh), d = ex * ex + ez * ez + ey * ey;
      if (d < best) { best = d; out[i] = q; }
    }
  }
  return out;
}
