// Navigation grid and wall geometry from the level file.
//
// nav.png: R channel is a bitmask per 0.25 m cell (hero 1, raptor 2, trex 4,
// trike 8). Row i spans z0 + i*cell .. z0 + (i+1)*cell, column j spans
// x0 + j*cell likewise (docs/slice-karta.md). A bit is set where the cell
// centre is at least that walker's radius inside the walkable area.
//
// Walls are 2D segments [x1, z1, x2, z2]; they stand full height, so line of
// sight and bullets are tested in plan view.

export const BITS = { hero: 1, raptor: 2, trex: 4, trike: 8 };

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Nav {
  constructor(level, mask) {
    const n = level.nav;
    this.cell = n.cell;
    this.x0 = n.origin[0];
    this.z0 = n.origin[1];
    this.w = n.w;
    this.h = n.h;
    this.radius = n.radius || { hero: 0.35, raptor: 0.5, trex: 1.6, trike: 1.1 };
    this.mask = mask;
    this.walls = level.walls || [];
    this.boundary = level.boundary || [];
    this.solid = this.walls.concat(this.boundary);
    this.comp = {};
    for (const b of Object.values(BITS)) this.comp[b] = this._components(b);
  }

  static async load(level, url) {
    const n = level.nav;
    let mask = new Uint8Array(n.w * n.h);
    try {
      const blob = await (await fetch(url)).blob();
      const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      const px = g.getImageData(0, 0, bmp.width, bmp.height).data;
      for (let i = 0; i < n.w * n.h; i++) mask[i] = px[i * 4];
    } catch (e) {
      console.warn('nav.png missing, everything walkable', e);
      mask.fill(15);
    }
    return new Nav(level, mask);
  }

  col(x) { return Math.floor((x - this.x0) / this.cell); }
  row(z) { return Math.floor((z - this.z0) / this.cell); }
  index(x, z) {
    const j = this.col(x), i = this.row(z);
    if (j < 0 || i < 0 || j >= this.w || i >= this.h) return -1;
    return i * this.w + j;
  }
  cx(idx) { return this.x0 + ((idx % this.w) + 0.5) * this.cell; }
  cz(idx) { return this.z0 + (Math.floor(idx / this.w) + 0.5) * this.cell; }
  ok(x, z, bit) {
    const k = this.index(x, z);
    return k >= 0 && (this.mask[k] & bit) !== 0;
  }
  okIdx(k, bit) { return k >= 0 && (this.mask[k] & bit) !== 0; }

  _components(bit) {
    const lab = new Int32Array(this.w * this.h).fill(-1);
    let next = 0;
    const q = new Int32Array(this.w * this.h);
    for (let s = 0; s < lab.length; s++) {
      if (lab[s] >= 0 || !(this.mask[s] & bit)) continue;
      let qh = 0, qt = 0;
      q[qt++] = s; lab[s] = next;
      while (qh < qt) {
        const k = q[qh++];
        const x = k % this.w, y = (k - x) / this.w;
        for (let d = 0; d < 4; d++) {
          const nx = x + N8[d][0], ny = y + N8[d][1];
          if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
          const nk = ny * this.w + nx;
          if (lab[nk] < 0 && (this.mask[nk] & bit)) { lab[nk] = next; q[qt++] = nk; }
        }
      }
      next++;
    }
    return lab;
  }

  // Nearest cell with the bit, by expanding rings, within maxR metres.
  nearestOk(x, z, bit, maxR = 20) {
    const j0 = this.col(x), i0 = this.row(z);
    const R = Math.ceil(maxR / this.cell);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= R; r++) {
      for (let di = -r; di <= r; di++) {
        for (let dj = -r; dj <= r; dj++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = i0 + di, j = j0 + dj;
          if (i < 0 || j < 0 || i >= this.h || j >= this.w) continue;
          const k = i * this.w + j;
          if (!(this.mask[k] & bit)) continue;
          const d = di * di + dj * dj;
          if (d < bd) { bd = d; best = k; }
        }
      }
      if (best >= 0 && r * r > bd) break;
    }
    return best;
  }

  // Breadth-first distance field (in steps, 8-connected, no corner cutting)
  // from the seed cell over cells with the bit. Unreached cells are -1.
  field(bit, seed) {
    const dist = new Int32Array(this.w * this.h).fill(-1);
    if (seed < 0) return dist;
    const q = new Int32Array(this.w * this.h);
    let qh = 0, qt = 0;
    q[qt++] = seed; dist[seed] = 0;
    const W = this.w, H = this.h, m = this.mask;
    while (qh < qt) {
      const k = q[qh++];
      const x = k % W, y = (k - x) / W;
      const dk = dist[k] + 1;
      for (let d = 0; d < 8; d++) {
        const nx = x + N8[d][0], ny = y + N8[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nk = ny * W + nx;
        if (dist[nk] >= 0 || !(m[nk] & bit)) continue;
        if (d >= 4 && (!(m[y * W + nx] & bit) || !(m[ny * W + x] & bit))) continue;
        dist[nk] = dk; q[qt++] = nk;
      }
    }
    return dist;
  }

  // Next steering point for a walker at (x, z): walk down the distance field
  // up to `look` cells and keep the farthest cell still in straight grid
  // sight. Returns null when the walker's cell is unreached.
  steer(field, bit, x, z, look = 28) {
    let k = this.index(x, z);
    if (k < 0 || field[k] < 0) {
      k = this.nearestOk(x, z, bit, 3);
      if (k < 0 || field[k] < 0) return null;
      return { x: this.cx(k), z: this.cz(k), d: field[k] };
    }
    let best = k, first = -1;
    let cur = k;
    const m = this.mask;
    for (let s = 0; s < look; s++) {
      const x0 = cur % this.w, y0 = (cur - x0) / this.w;
      let nb = -1, nd = field[cur];
      for (let d = 0; d < 8; d++) {
        const nx = x0 + N8[d][0], ny = y0 + N8[d][1];
        if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
        const nk = ny * this.w + nx;
        // same no-corner-cutting rule as field(): a diagonal step needs both
        // orthogonal neighbours, otherwise the descent runs through a wall
        if (d >= 4 && (!(m[y0 * this.w + nx] & bit) || !(m[ny * this.w + x0] & bit))) continue;
        if (field[nk] >= 0 && field[nk] < nd) { nd = field[nk]; nb = nk; }
      }
      if (nb < 0) break;
      cur = nb;
      if (first < 0) first = cur;
      if (this.gridLos(x, z, this.cx(cur), this.cz(cur), bit)) best = cur;
      if (field[cur] === 0) break;
    }
    // No descent cell in straight sight (a corner cell): take the first step,
    // so the walker never gets its own cell back as the goal.
    if (best === k && first >= 0) best = first;
    return { x: this.cx(best), z: this.cz(best), d: field[k] };
  }

  // Straight line stays on cells with the bit (sampled every half cell).
  gridLos(ax, az, bx, bz, bit) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(len / (this.cell * 0.5)));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      if (!this.ok(ax + dx * t, az + dz * t, bit)) return false;
    }
    return true;
  }

  // Plan-view sight between two points, blocked by house walls only
  // (the invisible boundary walls close alleys, not sight).
  los(ax, az, bx, bz) {
    for (const w of this.walls) {
      if (segX(ax, az, bx, bz, w[0], w[1], w[2], w[3]) !== null) return false;
    }
    return true;
  }

  // Ray against house walls. Returns {t, x, z, nx, nz} or null.
  // skip: optional array by wall index, truthy for walls to leave out
  // (the camera over a house that is cut away).
  ray(ax, az, dx, dz, maxT, skip) {
    let best = null;
    const bx = ax + dx * maxT, bz = az + dz * maxT;
    for (let i = 0; i < this.walls.length; i++) {
      if (skip && skip[i]) continue;
      const w = this.walls[i];
      const t = segX(ax, az, bx, bz, w[0], w[1], w[2], w[3]);
      if (t !== null && (!best || t < best.t)) {
        let nx = -(w[3] - w[1]), nz = w[2] - w[0];
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
        best = { t, nx, nz };
      }
    }
    if (best) {
      best.t *= maxT;
      best.x = ax + dx * best.t;
      best.z = az + dz * best.t;
    }
    return best;
  }

  // Push a circle out of every wall and boundary segment (in place), but
  // the ones in skip (by index into solid, walls first).
  collide(p, r, skip) {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (let i = 0; i < this.solid.length; i++) {
        if (skip && skip[i]) continue;
        const w = this.solid[i];
        const ex = w[2] - w[0], ez = w[3] - w[1];
        const l2 = ex * ex + ez * ez || 1e-9;
        let t = ((p.x - w[0]) * ex + (p.z - w[1]) * ez) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = w[0] + ex * t, cz = w[1] + ez * t;
        const dx = p.x - cx, dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d < r && d > 1e-6) {
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }
}

// Segment-segment intersection, returns t along the first segment or null.
export function segX(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = cx - ax, qz = cz - az;
  const t = (qx * sz - qz * sx) / den;
  const u = (qx * rz - qz * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return t;
}
