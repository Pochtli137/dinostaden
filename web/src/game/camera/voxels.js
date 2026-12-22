// The camera proxy's voxels of one tile, made once and kept (game/camera/proxy.js buildCamProxy).
//
// The proxy is a window of 96 x 96 m round her, rebuilt every 24 m she moves and at every tile shown:
// each build passed every triangle of every mesh in the window again (at 15 m/s on the scooter the proxy
// was being built 40 to 49 % of the time with the CPU slowed four times, 10.7 ms of each long frame:
// scripts/ryck.mjs RUTT=spark, 2026-12-22). Here a tile's meshes are passed once, with the same samples,
// and kept by column of the world's grid with the layers as bits; a build lays the kept tiles into the
// window (composeTile).
//
// The window's voxels must come out the same, byte for byte, and do so by construction:
//
// 1. The column. The window build takes a sample's column as floor((X - x0) / cs), the kept one as
//    floor(X / cs) less the window's first column. With cs a power of two and x0 a multiple of it these
//    are the same number except where X - x0 is rounded up onto a column's edge: X under the edge by
//    less than half the spacing of the doubles there (2^-42 of a column at most, in a window under 256 m
//    with columns of 1/16 m or more: keepable, below).
// 2. What the window build skips before it samples: a mesh whose box is outside the window, and a
//    triangle whose corners all are. A sample can be in a window that skips it so only when the
//    window's edge, which is a column's edge, lies between the sample and its triangle's corners or its
//    mesh's box: a sample outside one of them (the samples reach 0.0001 of the triangle past its
//    longest edge, and the corners are rounded to 32 bits, the box not) with a column's edge between.
//    (The box's part in y is the same in every window: such a mesh is left out here as there.)
//
// A sample of either kind is not kept by column: it is kept as it is, with its triangle's reach and its
// mesh's box, and laid in with the window build's own tests and arithmetic (the "edge samples" below).
// The layer is floor(y / cs) in both. How many there are, and the proof over every tile:
// blender/cache/artefakter/ryck/verktyg/cmp_voxels.sh (Node); in the game scripts/voxelkopia.mjs.
import { Vector3, Box3 } from 'three';

const LOW = 0.35;              // m: under this the ground and the kerbs
const EDGE = 1 - 2 ** -40;     // of a column: a sample past this is kept as it is
const BLOCK = 64, SHIFT = 6;   // the columns are gathered in blocks of 64 x 64, made as they are met

// Can the tiles be kept by column for this grid and this window? (cs a power of two: X / cs and
// x0 / cs are exact; the layers over 32 in sixteen bits; span the window's side in m.)
export const keepable = (cs, top, span) => cs >= 1 / 16 && cs <= 1 && Number.isInteger(Math.log2(cs)) && Math.ceil(top / cs) <= 48 && span < 256;

// The voxels of the meshes, in steps: yields 1 after each mesh and 0 inside a long one; returns
// { n, cols, rows, lo, hi, en, ex, em, el, eb, bytes }: the n columns sorted by row then column (world
// grid), the layers 0 to 31 as bits in lo and 32 and up in hi; the en edge samples: ex six numbers each
// (X, Z, and its triangle's least and greatest x and z), em its mesh's box in eb (least and greatest x
// and z, four numbers a mesh), el its layer.
export function* tileVoxelSteps(meshes, cs, top) {
  const h = cs * 0.5, v = new Vector3(), box = new Box3();
  const LIM = 32000 * cs;      // the columns are kept in 16 bits
  const blocks = new Map();
  let lastB = NaN, lo = null, hi = null, n = 0;
  const ex = [], em = [], el = [], eb = [];
  for (const m of meshes) {
    const g = m.geometry, pos = g && g.attributes.position, idx = g && g.index;
    if (!pos) { yield 1; continue; }
    m.updateWorldMatrix(true, false);
    // (the window build's own first test of a mesh; its part in y is the same in every window)
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
    if (box.max.y < LOW || box.min.y > top) { yield 1; continue; }
    const bx0 = box.min.x, bx1 = box.max.x, bz0 = box.min.z, bz1 = box.max.z;
    // (a mesh beyond what 16 bits of columns hold, or with a box that is no box: all its samples as they are)
    const whole = bx0 >= -LIM && bx1 <= LIM && bz0 >= -LIM && bz1 <= LIM;
    let mi = -1;
    const wp = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z;
      if ((i & 4095) === 4095) yield 0;
    }
    const cnt = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < cnt; t += 3) {
      let i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      const y0 = wp[i0 * 3 + 1], y1 = wp[i1 * 3 + 1], y2 = wp[i2 * 3 + 1];
      if (Math.max(y0, y1, y2) < LOW || Math.min(y0, y1, y2) > top) continue;
      const xa = wp[i0 * 3], xb = wp[i1 * 3], xc = wp[i2 * 3], za = wp[i0 * 3 + 2], zb = wp[i1 * 3 + 2], zc = wp[i2 * 3 + 2];
      const tx0 = Math.min(xa, xb, xc), tx1 = Math.max(xa, xb, xc), tz0 = Math.min(za, zb, zc), tz1 = Math.max(za, zb, zc);
      // a sample with no column's edge between it and these is skipped by no window it is in
      const lx = whole ? Math.max(tx0, bx0) : Infinity, hx = Math.min(tx1, bx1), lz = Math.max(tz0, bz0), hz = Math.min(tz1, bz1);
      // (as the window build: origin at the vertex opposite the longest edge)
      const lab = Math.hypot(xb - xa, y1 - y0, zb - za), lbc = Math.hypot(xc - xb, y2 - y1, zc - zb), lca = Math.hypot(xa - xc, y0 - y2, za - zc);
      if (lab >= lbc && lab >= lca) { const s = i0; i0 = i2; i2 = i1; i1 = s; }
      else if (lca >= lab && lca >= lbc) { const s = i0; i0 = i1; i1 = i2; i2 = s; }
      const ax = wp[i0 * 3], ay = wp[i0 * 3 + 1], az = wp[i0 * 3 + 2];
      const ux = wp[i1 * 3] - ax, uy = wp[i1 * 3 + 1] - ay, uz = wp[i1 * 3 + 2] - az;
      const wx = wp[i2 * 3] - ax, wy = wp[i2 * 3 + 1] - ay, wz = wp[i2 * 3 + 2] - az;
      const su = Math.max(1, Math.ceil(Math.hypot(ux, uy, uz) / h)), sw = Math.max(1, Math.ceil(Math.hypot(wx, wy, wz) / h));
      for (let a = 0; a <= su; a++) {
        const fa = a / su;
        for (let b = 0; b <= sw; b++) {
          const fb = b / sw;
          if (fa + fb > 1.0001) break;
          const y = ay + uy * fa + wy * fb;
          if (y < LOW || y >= top) continue;
          const X = ax + ux * fa + wx * fb, Z = az + uz * fa + wz * fb;
          const qx = X / cs, qz = Z / cs, gx = Math.floor(qx), gz = Math.floor(qz);
          if (gx * cs <= hx && (gx + 1) * cs >= lx && gz * cs <= hz && (gz + 1) * cs >= lz && qx - gx <= EDGE && qz - gz <= EDGE) {
            const bk = (gz >> SHIFT) * 65536 + (gx >> SHIFT);
            if (bk !== lastB) {
              let bl = blocks.get(bk);
              if (!bl) { bl = { r: gz >> SHIFT, c: gx >> SHIFT, lo: new Uint32Array(BLOCK * BLOCK), hi: new Uint16Array(BLOCK * BLOCK) }; blocks.set(bk, bl); }
              lastB = bk; lo = bl.lo; hi = bl.hi;
            }
            const q = (gz & (BLOCK - 1)) * BLOCK + (gx & (BLOCK - 1)), l = Math.floor(y / cs);
            if (l < 32) lo[q] |= 1 << l; else hi[q] |= 1 << (l - 32);
            continue;
          }
          if (y !== y) continue;   // (the window build sets nothing for it)
          if (mi < 0) { mi = eb.length / 4; eb.push(bx0, bx1, bz0, bz1); }
          ex.push(X, Z, tx0, tx1, tz0, tz1); em.push(mi); el.push(Math.floor(y / cs));
        }
      }
      if ((t & 127) === 0) yield 0;
    }
    yield 1;
  }
  // the blocks by row then column, and out of them the columns in the same order
  const list = [...blocks.values()].sort((p, q) => p.r - q.r || p.c - q.c);
  for (const bl of list) { for (let q = 0; q < BLOCK * BLOCK; q++) if (bl.lo[q] || bl.hi[q]) n++; }
  yield 0;
  const out = { n, cols: new Int16Array(n), rows: new Int16Array(n), lo: new Uint32Array(n), hi: new Uint16Array(n),
    en: el.length, ex: Float64Array.from(ex), em: Uint32Array.from(em), el: Uint8Array.from(el), eb: Float64Array.from(eb), bytes: 0 };
  let i = 0;
  for (let s = 0; s < list.length;) {
    let e = s; while (e < list.length && list[e].r === list[s].r) e++;
    for (let r = 0; r < BLOCK; r++) for (let b = s; b < e; b++) {
      const bl = list[b], q0 = r * BLOCK;
      for (let c = 0; c < BLOCK; c++) {
        const q = q0 + c;
        if (bl.lo[q] || bl.hi[q]) { out.rows[i] = bl.r * BLOCK + r; out.cols[i] = bl.c * BLOCK + c; out.lo[i] = bl.lo[q]; out.hi[i] = bl.hi[q]; i++; }
      }
    }
    s = e;
    yield 0;
  }
  out.bytes = n * 10 + out.ex.byteLength + out.em.byteLength + out.el.byteLength + out.eb.byteLength;
  return out;
}

// A kept tile laid into the window's voxels (occ: layer, row, column; near: the columns the camera
// reaches). x0, z0 multiples of cs; the window nx by nz columns.
export function composeTile(vox, occ, near, x0, z0, nx, nz, cs) {
  const c0 = Math.round(x0 / cs), r0 = Math.round(z0 / cs), layer = nx * nz;
  const { n, cols, rows, lo, hi, en, ex, em, el, eb } = vox;
  // the first kept column in the window's first row
  let a = 0, b = n;
  while (a < b) { const m = (a + b) >> 1; if (rows[m] < r0) a = m + 1; else b = m; }
  for (let q = a; q < n; q++) {
    const r = rows[q] - r0;
    if (r >= nz) break;
    const c = cols[q] - c0;
    if (c < 0 || c >= nx) continue;
    const k = r * nx + c;
    if (!near[k]) continue;
    let m = lo[q], l = 0;
    while (m) { if (m & 1) occ[l * layer + k] = 1; m >>>= 1; l++; }
    m = hi[q]; l = 32;
    while (m) { if (m & 1) occ[l * layer + k] = 1; m >>>= 1; l++; }
  }
  // the edge samples: the window build's tests of the mesh and of the triangle, then its arithmetic
  const xMin = x0, xMax = x0 + nx * cs, zMin = z0, zMax = z0 + nz * cs;
  for (let i = 0; i < en; i++) {
    const p = i * 6, mb = em[i] * 4;
    if (eb[mb + 1] < xMin || eb[mb] > xMax || eb[mb + 3] < zMin || eb[mb + 2] > zMax) continue;
    if (ex[p + 3] < xMin || ex[p + 2] > xMax || ex[p + 5] < zMin || ex[p + 4] > zMax) continue;
    const col = Math.floor((ex[p] - x0) / cs), row = Math.floor((ex[p + 1] - z0) / cs);
    if (col < 0 || row < 0 || col >= nx || row >= nz) continue;
    const k = row * nx + col;
    if (near[k]) occ[el[i] * layer + k] = 1;
  }
}
