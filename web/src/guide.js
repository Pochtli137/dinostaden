// The way to the mission's goal, for the papers that blow along it
// (beacons.js kind 'trail'; domarna 2026-10-29: the beacons were first seen
// 16 to 71 m before the goal, from narrow streets nothing above the roofs
// shows). No panel, no arrow: scraps of paper and leaves blow down the
// street ahead of her, the way she should go, as the wind does in an old town.
//
//   const g = new Guide(level.nav);
//   g.setGoal(x, z)          // null to stop
//   g.update()               // per frame: a slice of the breadth-first search
//   g.ahead(x, z, m) -> { x, z, dx, dz, left } | null   (m metres down the way)
//
// The field covers the whole island at 0.5 m (2 x 2 nav cells, walkable when
// any of the four is a hero cell; a wall band is at least 1.2 m wide, so no
// leak through a wall), from the island grid behind the city's window
// (nav.full) or the slice's own grid. It is built in slices of SLICE cells
// per frame (about 2.3 M cells for the island: some 25 frames), and the old
// field is used until the new one is done.

const SLICE = 100000;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Guide {
  constructor(nav) {
    this.nav = nav;
    this.goal = null;
    this.field = null;      // finished: { dist, W, H, x0, z0, c, goal }
    this.job = null;        // under way
    this.stats = { builds: 0, ms: 0, maxSliceMs: 0 };
  }

  _grid() {
    const n = this.nav;
    // (over bits, city.js BitNav: the grid is the world's window, and its coarse copy is kept by the nav as it moves)
    if (n.coarse && n.full) return { m: n.full, w: n.fw, h: n.fh, x0: n.fx0, z0: n.fz0, c: n.cell, walk: n.coarse() };
    if (n.full && n.fw) return { m: n.full, w: n.fw, h: n.fh, x0: n.fx0, z0: n.fz0, c: n.cell };
    return { m: n.mask, w: n.w, h: n.h, x0: n.x0, z0: n.z0, c: n.cell };
  }

  setGoal(x, z) {
    if (x == null) { this.goal = null; this.job = null; return; }
    // (the window moved, nav.shiftGen: the same goal's field is made again over the new window)
    const sg = this.nav.shiftGen;
    if (this.goal && Math.hypot(this.goal.x - x, this.goal.z - z) < 1) {
      if (sg === this._sg) return;
      x = this.goal.x; z = this.goal.z;
    }
    this._sg = sg;
    this.goal = { x, z };
    const g = this._grid();
    const W = Math.ceil(g.w / 2), H = Math.ceil(g.h / 2), c = g.c * 2;
    if (g.walk) {
      if (this.job) this._spare = this.job.dist;
      this._walk = { m: g.m, x0: g.x0, z0: g.z0, walk: g.walk };
      if (!this._q || this._q.length !== W * H) this._q = new Int32Array(W * H);
    } else
    // the coarse grid once per grid (hero cells do not change; the slice's
    // window is its whole grid, the city's island grid is fixed)
    if (!this._walk || this._walk.m !== g.m || this._walk.x0 !== g.x0 || this._walk.z0 !== g.z0) {
      const walk = new Uint8Array(W * H);
      for (let i = 0; i < g.h; i++) {
        const row = i * g.w, ci = (i >> 1) * W;
        for (let j = 0; j < g.w; j++) if (g.m[row + j] & 1) walk[ci + (j >> 1)] = 1;
      }
      this._walk = { m: g.m, x0: g.x0, z0: g.z0, walk };
      this._q = new Int32Array(W * H);
    }
    const walk = this._walk.walk, q = this._q;
    const dist = (g.walk && this._spare && this._spare.length === W * H ? this._spare : new Int32Array(W * H)).fill(-1);
    this._spare = null;
    // the goal's cell, or the nearest walkable one within 6 m
    let gj = Math.floor((x - g.x0) / c), gi = Math.floor((z - g.z0) / c), seed = -1, bd = 1e9;
    let R = Math.ceil(6 / c);
    // (a goal outside the world's window: from the window's cell nearest it, the way leads to the edge it lies beyond)
    if (g.walk && (gj < 0 || gi < 0 || gj >= W || gi >= H)) { gj = Math.max(0, Math.min(W - 1, gj)); gi = Math.max(0, Math.min(H - 1, gi)); R = Math.ceil(40 / c); }
    for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) {
      const jj = gj + dj, ii = gi + di;
      if (jj < 0 || ii < 0 || jj >= W || ii >= H || !walk[ii * W + jj]) continue;
      const d = dj * dj + di * di;
      if (d < bd) { bd = d; seed = ii * W + jj; }
    }
    if (seed < 0) { this.job = null; return; }
    dist[seed] = 0; q[0] = seed;
    this.job = { dist, q, qh: 0, qt: 1, walk, W, H, x0: g.x0, z0: g.z0, c, goal: { x, z }, ms: 0 };
  }

  update() {
    // (the world's window moved under a field being made or made: again, for the same goal)
    if (this.goal && this.nav.shiftGen !== this._sg) this.setGoal(this.goal.x, this.goal.z);
    const J = this.job;
    if (!J) return;
    const t0 = performance.now();
    const { dist, q, walk, W, H } = J;
    let { qh, qt } = J, n = 0;
    while (qh < qt && n++ < SLICE) {
      const k = q[qh++], x = k % W, y = (k - x) / W, dk = dist[k] + 1;
      for (let d = 0; d < 8; d++) {
        const nx = x + N8[d][0], ny = y + N8[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nk = ny * W + nx;
        if (dist[nk] >= 0 || !walk[nk]) continue;
        if (d >= 4 && (!walk[y * W + nx] || !walk[ny * W + x])) continue;
        dist[nk] = dk; q[qt++] = nk;
      }
    }
    J.qh = qh; J.qt = qt;
    const ms = performance.now() - t0;
    J.ms += ms;
    this.stats.maxSliceMs = Math.max(this.stats.maxSliceMs, ms);
    if (qh >= qt) {
      if (this.nav.coarse && this.field) this._spare = this.field.dist;
      this.field = { dist, W, H, x0: J.x0, z0: J.z0, c: J.c, goal: J.goal };
      this.stats.builds++; this.stats.ms = +J.ms.toFixed(1);
      this.job = null;
    }
  }

  get ready() { return !!(this.field && this.goal && this.field.goal.x === this.goal.x && this.field.goal.z === this.goal.z); }

  // m metres down the way from (x, z): the point, the direction there, and
  // how far she is from the goal along the way (left, m).
  ahead(x, z, m) {
    const F = this.field;
    if (!F || !this.ready) return null;
    const { dist, W, H, c } = F;
    let j = Math.floor((x - F.x0) / c), i = Math.floor((z - F.z0) / c);
    if (j < 0 || i < 0 || j >= W || i >= H) return null;
    let k = i * W + j;
    if (dist[k] < 0) {
      // she stands on a cell the coarse grid has not (a doorway): the nearest within 1.5 m
      let best = -1, bd = 1e9;
      for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++) {
        const jj = j + dj, ii = i + di;
        if (jj < 0 || ii < 0 || jj >= W || ii >= H) continue;
        const kk = ii * W + jj;
        if (dist[kk] >= 0 && dj * dj + di * di < bd) { bd = dj * dj + di * di; best = kk; }
      }
      if (best < 0) return null;
      k = best;
    }
    const left = dist[k] * c;
    let cur = k;
    const steps = Math.ceil(m / c);
    for (let s = 0; s < steps; s++) {
      const cx = cur % W, cy = (cur - cx) / W;
      let nb = -1, nd = dist[cur];
      for (let d = 0; d < 8; d++) {
        const nx = cx + N8[d][0], ny = cy + N8[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const v = dist[ny * W + nx];
        if (v >= 0 && v < nd) { nd = v; nb = ny * W + nx; }
      }
      if (nb < 0) break;
      cur = nb;
    }
    const px = F.x0 + ((cur % W) + 0.5) * c, pz = F.z0 + (Math.floor(cur / W) + 0.5) * c;
    const dx = px - x, dz = pz - z, L = Math.hypot(dx, dz) || 1;
    return { x: px, z: pz, dx: dx / L, dz: dz / L, left };
  }

  // The way as points every `step` m, up to `len` m from (x, z) (tests and the trail).
  path(x, z, len = 30, step = 1.5) {
    const out = [];
    let p = { x, z };
    for (let s = 0; s < len; s += step) {
      const a = this.ahead(p.x, p.z, step);
      if (!a || (Math.abs(a.x - p.x) < 1e-3 && Math.abs(a.z - p.z) < 1e-3)) break;
      out.push(a);
      p = a;
    }
    return out;
  }
}
