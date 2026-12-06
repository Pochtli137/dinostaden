// 2D acoustic geometry of the level: facade segments in the Three.js ground
// plane (x east, z south, metres), ray casts, occlusion, edge diffraction and
// image sources of first and second order (Allen & Berkley 1979, here in plan
// view: facades are vertical planes, so a 2D mirror is exact for them).
//
// Only `walls` from the level file are acoustic surfaces. The invisible
// `boundary` lines close the play area for walking, but the alleys behind
// them stay open to sound, so they reflect nothing.
//
// No dependency on three or on Web Audio: tests/acoustics.html and node can
// use it directly.

export const C_SOUND = 343; // m/s, dry air at 20 C

const EPS = 1e-6;

export class Walls {
  constructor(segs, cell = 8) {
    this.cell = cell;
    this.seg = segs.map(([x1, z1, x2, z2], i) => {
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz) || 1e-9;
      return { i, x1, z1, x2, z2, dx, dz, len, ux: dx / len, uz: dz / len };
    }).filter((s) => s.len > 0.05);
    // unique vertices for edge diffraction
    const vk = new Map();
    for (const s of this.seg) for (const [x, z] of [[s.x1, s.z1], [s.x2, s.z2]]) vk.set(`${x.toFixed(3)},${z.toFixed(3)}`, [x, z]);
    this.verts = [...vk.values()];
    // uniform grid over segment bounding boxes
    this.grid = new Map();
    for (const s of this.seg) {
      const c0x = Math.floor(Math.min(s.x1, s.x2) / cell), c1x = Math.floor(Math.max(s.x1, s.x2) / cell);
      const c0z = Math.floor(Math.min(s.z1, s.z2) / cell), c1z = Math.floor(Math.max(s.z1, s.z2) / cell);
      for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
        const k = cx * 100003 + cz;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(s);
      }
    }
    this.stamp = new Uint32Array(this.seg.length + 1);
    this.stampId = 1;
    this.seg.forEach((s, j) => { s.j = j; });
  }

  // Segments whose grid cells touch the axis-aligned box.
  _box(x0, z0, x1, z1) {
    const c = this.cell, out = [];
    const id = ++this.stampId;
    if (id > 4e9) { this.stamp.fill(0); this.stampId = 1; }
    for (let cx = Math.floor(Math.min(x0, x1) / c); cx <= Math.floor(Math.max(x0, x1) / c); cx++) {
      for (let cz = Math.floor(Math.min(z0, z1) / c); cz <= Math.floor(Math.max(z0, z1) / c); cz++) {
        const a = this.grid.get(cx * 100003 + cz);
        if (!a) continue;
        for (const s of a) if (this.stamp[s.j] !== id) { this.stamp[s.j] = id; out.push(s); }
      }
    }
    return out;
  }

  near(x, z, r) {
    return this._box(x - r, z - r, x + r, z + r).filter((s) => distPointSeg(x, z, s) <= r);
  }

  // Does the open segment a->b cross a facade? skip: segments to ignore.
  blocked(ax, az, bx, bz, skip1 = null, skip2 = null) {
    for (const s of this._box(ax, az, bx, bz)) {
      if (s === skip1 || s === skip2) continue;
      const h = segHit(ax, az, bx, bz, s);
      if (h && h.t > 1e-4 && h.t < 1 - 1e-4) return true;
    }
    return false;
  }

  // Shortest path from the listener (lx, lz, ly) to a source (sx, sz, sy)
  // over the roofs: every facade the plan line crosses is a screen of height
  // H, and the path is the upper convex hull of the screen tops (Maekawa
  // edge diffraction over the eaves, generalised to several edges). Returns
  // {path, detour} (detour 0 when the straight line already clears every
  // eave), or null when the plan line crosses no facade.
  roofPath(lx, lz, ly, sx, sz, sy, H) {
    const D = Math.hypot(sx - lx, sz - lz);
    if (D < 1e-6) return null;
    const ts = [];
    for (const s of this._box(lx, lz, sx, sz)) {
      const h = segHit(lx, lz, sx, sz, s);
      if (h && h.t > 1e-4 && h.t < 1 - 1e-4) ts.push(h.t * D);
    }
    if (!ts.length) return null;
    ts.sort((a, b) => a - b);
    const pts = [[0, ly], ...ts.map((x) => [x, H]), [D, sy]];
    // upper hull (monotone chain over increasing x)
    const hull = [];
    for (const p of pts) {
      while (hull.length >= 2) {
        const [ax, ay] = hull[hull.length - 2], [bx, by] = hull[hull.length - 1];
        if ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) >= 0) hull.pop(); else break;
      }
      hull.push(p);
    }
    let path = 0;
    for (let i = 1; i < hull.length; i++) path += Math.hypot(hull[i][0] - hull[i - 1][0], hull[i][1] - hull[i - 1][1]);
    const direct = Math.hypot(D, sy - ly);
    return { path, detour: Math.max(0, path - direct) };
  }

  // First facade hit along a ray, or null within maxD.
  ray(x, z, dx, dz, maxD = 60) {
    const bx = x + dx * maxD, bz = z + dz * maxD;
    let best = null;
    for (const s of this._box(x, z, bx, bz)) {
      const h = segHit(x, z, bx, bz, s);
      if (h && h.t > 1e-5 && (!best || h.t < best.t)) best = { t: h.t, s };
    }
    if (!best) return null;
    return { d: best.t * maxD, s: best.s };
  }

  // Local shape of the street at (x, z): the street width is the shortest
  // sum of two opposite ray hits (the perpendicular to the street minimises
  // it), `closed` the fraction of rays that hit a facade within 15 m.
  metrics(x, z, nRays = 72, maxD = 60) {
    const d = new Float64Array(nRays);
    const segs = new Array(nRays);
    let closed = 0, sum = 0;
    for (let k = 0; k < nRays; k++) {
      const th = (k / nRays) * Math.PI * 2;
      const h = this.ray(x, z, Math.sin(th), -Math.cos(th), maxD);
      d[k] = h ? h.d : Infinity;
      segs[k] = h ? h.s : null;
      if (h && h.d <= 15) closed++;
      sum += Math.min(d[k], maxD);
    }
    let best = Infinity, kb = -1;
    for (let k = 0; k < nRays / 2; k++) {
      const s = d[k] + d[k + nRays / 2];
      if (s < best) { best = s; kb = k; }
    }
    let parallel = 0;
    if (kb >= 0 && isFinite(best)) {
      // how parallel the two facades are (1 = parallel, the flutter case)
      const sa = segs[kb], sb = segs[kb + nRays / 2];
      parallel = Math.abs(sa.ux * sb.ux + sa.uz * sb.uz);
    }
    const th = (kb / nRays) * Math.PI * 2;
    return {
      width: isFinite(best) ? best : Infinity,
      a: kb >= 0 ? d[kb] : Infinity,
      b: kb >= 0 ? d[kb + nRays / 2] : Infinity,
      across: [Math.sin(th), -Math.cos(th)],
      parallel,
      closed: closed / nRays,
      meanFree: sum / nRays,
    };
  }

  // Shortest path from s to l bent around one facade corner, for a blocked
  // direct path (Maekawa-style edge diffraction). Returns {path, detour, vx, vz}.
  diffraction(sx, sz, lx, lz, maxR = 60) {
    const direct = Math.hypot(lx - sx, lz - sz);
    let best = null;
    const r = Math.min(maxR, direct * 0.75 + 10);
    const cand = this.verts.filter(([vx, vz]) => Math.hypot(vx - (sx + lx) / 2, vz - (sz + lz) / 2) <= r);
    for (const [vx0, vz0] of cand) {
      // nudge the vertex 2 cm off the corner so it does not touch its own walls
      const ox = vx0 - (sx + lx) / 2, oz = vz0 - (sz + lz) / 2;
      const on = Math.hypot(ox, oz) || 1;
      const vx = vx0 + (ox / on) * 0.02, vz = vz0 + (oz / on) * 0.02;
      const p = Math.hypot(vx - sx, vz - sz) + Math.hypot(lx - vx, lz - vz);
      if (best && p >= best.path) continue;
      if (this.blocked(sx, sz, vx, vz) || this.blocked(vx, vz, lx, lz)) continue;
      best = { path: p, detour: p - direct, vx, vz };
    }
    return best;
  }

  // Image sources up to second order between source s and listener l
  // (both {x, z}). Each path: {order, path, wall: [ids], points: [[x,z]...],
  // arrive: [dx, dz] unit direction from the listener toward the last bounce}.
  imageSources(s, l, { maxOrder = 2, radius = 50, maxPath = 120 } = {}) {
    const cand = this.near(l.x, l.z, radius);
    const out = [];
    const firsts = [];
    for (const w of cand) {
      const sideS = side(s.x, s.z, w);
      if (Math.abs(sideS) < EPS) continue;
      const [ix, iz] = mirror(s.x, s.z, w);
      firsts.push({ w, ix, iz, sideS });
      if (side(l.x, l.z, w) * sideS <= 0) continue;
      const h = segHit(l.x, l.z, ix, iz, w);
      if (!h || h.t <= 0 || h.t >= 1) continue;
      const rx = l.x + (ix - l.x) * h.t, rz = l.z + (iz - l.z) * h.t;
      const path = Math.hypot(ix - l.x, iz - l.z);
      if (path > maxPath) continue;
      if (this.blocked(s.x, s.z, rx, rz, w) || this.blocked(rx, rz, l.x, l.z, w)) continue;
      out.push({ order: 1, path, wall: [w.i], points: [[rx, rz]], arrive: unit(rx - l.x, rz - l.z) });
    }
    if (maxOrder < 2) return out;
    for (const f of firsts) {
      for (const w2 of cand) {
        if (w2 === f.w) continue;
        // listener and the first image must face the second wall from the same side
        const sl = side(l.x, l.z, w2), si = side(f.ix, f.iz, w2);
        if (Math.abs(sl) < EPS || sl * si <= 0) continue;
        const [jx, jz] = mirror(f.ix, f.iz, w2);
        const path = Math.hypot(jx - l.x, jz - l.z);
        if (path > maxPath) continue;
        const h2 = segHit(l.x, l.z, jx, jz, w2);
        if (!h2 || h2.t <= 0 || h2.t >= 1) continue;
        const r2x = l.x + (jx - l.x) * h2.t, r2z = l.z + (jz - l.z) * h2.t;
        // second bounce point must be in front of the first wall, like the source
        if (side(r2x, r2z, f.w) * f.sideS <= 0) continue;
        const h1 = segHit(r2x, r2z, f.ix, f.iz, f.w);
        if (!h1 || h1.t <= 0 || h1.t >= 1) continue;
        const r1x = r2x + (f.ix - r2x) * h1.t, r1z = r2z + (f.iz - r2z) * h1.t;
        if (this.blocked(s.x, s.z, r1x, r1z, f.w) || this.blocked(r1x, r1z, r2x, r2z, f.w, w2) ||
            this.blocked(r2x, r2z, l.x, l.z, w2)) continue;
        out.push({ order: 2, path, wall: [f.w.i, w2.i], points: [[r1x, r1z], [r2x, r2z]], arrive: unit(r2x - l.x, r2z - l.z) });
      }
    }
    return out;
  }
}

// --- small helpers -----------------------------------------------------------

function unit(x, z) { const n = Math.hypot(x, z) || 1; return [x / n, z / n]; }

// signed side of point relative to the segment's line (cross product)
function side(x, z, s) { return s.ux * (z - s.z1) - s.uz * (x - s.x1); }

function mirror(x, z, s) {
  const px = x - s.x1, pz = z - s.z1;
  const t = px * s.ux + pz * s.uz;
  const fx = s.x1 + s.ux * t, fz = s.z1 + s.uz * t;
  return [2 * fx - x, 2 * fz - z];
}

function distPointSeg(x, z, s) {
  const t = Math.max(0, Math.min(s.len, (x - s.x1) * s.ux + (z - s.z1) * s.uz));
  return Math.hypot(x - (s.x1 + s.ux * t), z - (s.z1 + s.uz * t));
}

// Intersection of segment a->b with wall s: {t along a->b, u along wall} or null.
function segHit(ax, az, bx, bz, s) {
  const rx = bx - ax, rz = bz - az;
  const den = rx * s.dz - rz * s.dx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = s.x1 - ax, qz = s.z1 - az;
  const t = (qx * s.dz - qz * s.dx) / den;
  const u = (qx * rz - qz * rx) / den;
  if (u < -1e-7 || u > 1 + 1e-7 || t < 0 || t > 1) return null;
  return { t, u };
}

// Air absorption, ISO 9613-1 at 20 C and 70 % RH (dB/km per octave band):
// 63 0.09, 125 0.34, 250 1.13, 500 2.80, 1k 4.98, 2k 9.02, 4k 22.9, 8k 76.6.
// A first-order fit above 4 kHz gives the frequency where a path of d metres
// has lost 3 dB, used as the cutoff of a gentle lowpass.
export function airCutoff(d) {
  const a8k = 0.0766; // dB/m at 8 kHz
  if (d < 1) return 20000;
  return Math.max(1500, Math.min(20000, 8000 * Math.pow(3 / (a8k * d), 1 / 1.74)));
}
