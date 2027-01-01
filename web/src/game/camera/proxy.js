// The camera's voxel proxy of the level's meshes (lanterns, signs, eaves):
// built in slices round her, and the push that keeps the lens clear of it.

import * as THREE from 'three';
import { A, G, W, log, params } from '../state.js';
import { dist2 } from '../../util.js';
import { workJob, outOfLine } from '../../budget.js';
import { cutUniforms } from '../../level.js';
import { PROXY_R } from './common.js';
import { RYCK, note } from '../../ryck.js';
import { tileVoxelSteps, composeTile, keepable } from './voxels.js';

// ---------------------------------------------------------------- camera proxy
// Voxels of 0.25 m over the nav grid, 0 to 11 m up, set where any level
// mesh surface passes (both facade variants, the ground left out), only in
// columns within 1.25 m of a walkable cell: the camera never goes further.
// Built in slices after loading and rebuilt when the level's mesh count
// changes (interiors added later). Nodes with userData.cameraIgnore (on
// them or a parent) are left out.
// The slices: while the game runs in real time, one of PROXY_SLICE.play ms
// after each drawn frame, so a rebuild (every 24 m she moves, every tile
// shown) never takes a frame's time. Slices of 12 ms back to back, as they
// were, held the main thread through the next frame's start: one frame in
// about two hundred was 33 ms for it (scripts/ryck.mjs). Stepped by hand
// (the tests' fast mode, which waits for the proxy) the slices stay 12 ms
// back to back; and in real time too when the frames' pace would not have
// the proxy ready before she is out of the one in use (hurry, below).
export const PROXY = { occ: null, nx: 0, nz: 0, ny: 0, x0: 0, z0: 0, cs: 0.25, state: 'none', meshes: -1, ms: 0, building: false, checkT: 0 };
const PROXY_TOP = 11;

// On the island the proxy covers 96 x 96 m round her (PROXY_CITY), from
// the tiles that reach into that square and are shown; the slice's covers
// its whole nav grid as before.
export const PROXY_CITY = { half: 48, move: 24 };
function proxyRegion() {
  const nav = A.level.nav;
  if (!A.level.tiles) return { x0: nav.x0, z0: nav.z0, nx: nav.w, nz: nav.h, city: false };
  const cs = PROXY.cs, c = W.hero ? W.hero.pos : { x: A.level.data.spawn.hero.pos[0], z: A.level.data.spawn.hero.pos[1] };
  const x0 = Math.floor((c.x - PROXY_CITY.half) / cs) * cs, z0 = Math.floor((c.z - PROXY_CITY.half) / cs) * cs;
  const n = Math.round((2 * PROXY_CITY.half) / cs);
  return { x0, z0, nx: n, nz: n, cx: c.x, cz: c.z, city: true };
}
// (by what the tile's meshes cover, not its 64 m square alone: a landmark built into one tile
// reaches far outside it. The station on Munkbroleden is 150 m long and stands in the tile
// t-4_2, 57 m beyond its square to the north: by its far end the proxy held nothing of it, no
// push off its wall and pillars, and the lens stood inside them. Found 2026-12-14.)
const _tb = new THREE.Box3();
function tileBox(t) {
  // (the memo is keyed on the root's id, not on the root: as a reference it held a dropped tile's whole tree,
  // with the arrays of every geometry in it, for as long as the tile stayed dropped. That was 450 to 700 MB
  // over a walk round Gamla stan, every tile of the island in the end, and no bound in a world with more tiles.
  // Found 2027-01-01 from the heap's own picture: the only reference to the tree was this one.)
  if (t._pxRoot !== t.root.id) {
    t._pxRoot = t.root.id;
    _tb.setFromObject(t.root);
    t._pxBox = _tb.isEmpty() ? [t.x0, t.z0, t.x1, t.z1] : [Math.min(t.x0, _tb.min.x), Math.min(t.z0, _tb.min.z), Math.max(t.x1, _tb.max.x), Math.max(t.z1, _tb.max.z)];
  }
  return t._pxBox;
}
export function proxyTiles(rg) {
  const x1 = rg.x0 + rg.nx * PROXY.cs + 2, z1 = rg.z0 + rg.nz * PROXY.cs + 2;
  return A.level.tiles.filter((t) => {
    if (!t.root || t.state !== 'shown') return false;
    const b = tileBox(t);
    return b[2] >= rg.x0 - 2 && b[0] <= x1 && b[3] >= rg.z0 - 2 && b[1] <= z1;
  });
}

// the meshes under a root that the proxy is made of
function rootMeshes(root, out = []) {
  root.traverse((o) => {
    if (!o.isMesh || o.name === 'shadow_catcher') return;
    for (let p = o; p; p = p.parent) {
      if (p.userData && p.userData.cameraIgnore) return;
      if (/^ground/i.test(p.name || '')) return;
    }
    out.push(o);
  });
  return out;
}
function proxyMeshes(rg) {
  const out = [];
  const roots = rg && rg.city ? proxyTiles(rg).map((t) => t.root) : [A.level.group];
  for (const root of roots) rootMeshes(root, out);
  return out;
}

// On the island a tile's voxels are made once and kept while its root lives (voxels.js): a build lays the
// kept tiles into the window, and passes triangles only for a tile it has not met. The window comes out
// the same byte for byte (scripts/voxelkopia.mjs in the game, blender/cache/artefakter/ryck/verktyg/
// cmp_voxels.sh in Node over every tile). ?voxeldelar=0 builds each window from the triangles, as before.
export const PROXY_KEPT = { on: params.get('voxeldelar') !== '0' };
const KEPT = new WeakMap();   // a tile's root -> its voxels (freed with the root)
// What the window build reads of a tile's meshes, as one number: which meshes, their geometry, vertices
// and index (by identity, version and count), where they stand and their boxes. A tile's meshes do not
// change once it is shown (city.js _loadTile: static); were one to, the tile's voxels are made anew.
const _f64 = new Float64Array(1), _u32 = new Uint32Array(_f64.buffer);
function meshMark(ms) {
  let h = ms.length | 0;
  const add = (x) => { _f64[0] = x; h = (Math.imul(h, 31) + _u32[0]) | 0; h = (Math.imul(h, 31) + _u32[1]) | 0; };
  for (const m of ms) {
    const g = m.geometry, p = g && g.attributes.position, ix = g && g.index, b = g && g.boundingBox, e = m.matrixWorld.elements;
    h = (Math.imul(h, 31) + (g ? g.id : -1)) | 0;
    h = (Math.imul(h, 31) + (p ? p.version * 131 + p.count : -1)) | 0;
    h = (Math.imul(h, 31) + (ix ? ix.version * 131 + ix.count : -1)) | 0;
    for (let i = 0; i < 15; i++) if ((i & 3) !== 3) add(e[i]);
    if (b) { add(b.min.x); add(b.min.y); add(b.min.z); add(b.max.x); add(b.max.y); add(b.max.z); }
  }
  return h;
}

export const PROXY_SLICE = { play: 3, stepped: 12 };
// Must a build in real time go back to back, as builds went before? When no proxy is in use where she
// stands, and when what is left of the build at the frames' pace (by the last build's work or by the
// meshes done, whichever is more, with half as much again) takes longer than she has to the edge of the
// square in use at her speed. Once it must, the build stays so. (At 3 ms a frame and the CPU slowed four times a build took 1.6 to 7.3 s: on the
// scooter at 14 m/s she was outside the proxy's square, where the lens has nothing to push off, in 24 %
// of the samples, and never with 12 ms slices. blender/cache/artefakter/ryck/verktyg/proxyprov.mjs,
// 2026-12-22.)
function hurry(pace, now) {
  if (pace.urgent || !A.level.tiles) return pace.urgent;   // (a slice level's proxy covers its whole grid)
  const h = W.hero && W.hero.pos;
  if (!PROXY.occ || PROXY.cx === undefined || !h) return (pace.urgent = true);
  if (pace.t) {
    const dt = (now - pace.t) / 1000;
    if (dt > 0) { pace.v = Math.max(Math.hypot(h.x - pace.x, h.z - pace.z) / dt, pace.v * 0.9); pace.gap = Math.max(1000 / 60, now - pace.t); }
  }
  pace.t = now; pace.x = h.x; pace.z = h.z;
  const left = PROXY_CITY.half - Math.max(Math.abs(h.x - PROXY.cx), Math.abs(h.z - PROXY.cz));
  if (left <= 0) return (pace.urgent = true);
  if (pace.v < 0.5) return false;
  let rest;   // ms of work left
  if (pace.kept) rest = (pace.total - pace.done) * (PROXY.perMesh || 1) + 2;   // (the tiles to make, by what a mesh has cost; the laying together)
  else {
    const f = pace.total ? 0.1 + 0.9 * pace.done / pace.total : 0.05;   // (the grid's preparation counted as a tenth)
    rest = Math.max(0, Math.max(PROXY.work || 0, pace.work / f) - pace.work);
  }
  const eta = pace.eta = rest / PROXY_SLICE.play * pace.gap / 1000;   // s, at one slice a frame
  return (pace.urgent = eta * 1.5 > left / pace.v);
}

export async function buildCamProxy() {
  if (PROXY.building && PROXY.buildLevel === A.level) return;
  PROXY.building = true;
  PROXY.buildLevel = A.level;
  const gen = PROXY.gen || 0, myLevel = A.level;
  const t0 = performance.now();
  let slice = performance.now();
  const stale = () => { const s = (PROXY.gen || 0) !== gen || myLevel !== A.level; if (s) job.end(); return s; };   // the area was swapped meanwhile
  const pace = { work: 0, v: 0, gap: 1000 / 60, done: 0, total: 0, urgent: false, kept: false, t: 0, x: 0, z: 0, eta: 0 };
  // in the line of the work after the frame (budget.js): needed when she reaches the window's edge
  const job = workJob('kamerans voxelkopia', PROXY_SLICE.play, () => {
    const h = W.hero && W.hero.pos;
    if (!PROXY.occ || PROXY.cx === undefined || !h) return 0;
    // (the time to the edge at her speed, less the time the work left takes at one slice a frame: hurry())
    return Math.min(60, Math.max(0, Math.max(0, PROXY_CITY.half - Math.max(Math.abs(h.x - PROXY.cx), Math.abs(h.z - PROXY.cz))) / Math.max(0.5, pace.v) - 1.5 * (pace.eta || 0)));
  });
  const due = () => (G.manual || pace.urgent ? performance.now() - slice > PROXY_SLICE.stepped : job.due());
  const worked = () => pace.work + performance.now() - slice;   // ms of work so far
  const rest = async () => {
    const now = performance.now();
    pace.work += now - slice;
    const fast = G.manual || hurry(pace, now);
    if (RYCK.on && now - slice > 0.2) note('kamerans voxelkopia');
    // in a hurry: out of the line, slice after slice between the frames (the others give way)
    if (fast) { job.end(); if (!G.manual) outOfLine(now - slice); await new Promise((r) => setTimeout(r, 0)); }
    else await job.rest();
    slice = performance.now();
  };
  // in real time the build starts after the frame that asked for it (checkCamProxy, in update()): the nav
  // mask's copy below, in one go, was 5.6 ms of that frame with the CPU slowed four times, and with the
  // slices of 12 ms the first of them too (12.5 to 14.6 ms: verktyg/huvudprov.mjs, 2026-12-22)
  if (!G.manual) { await job.rest(); slice = performance.now(); if (stale()) return; }
  const nav = A.level.nav, cs = nav.cell;
  const rg = proxyRegion();
  const nx = rg.nx, nz = rg.nz, ny = Math.ceil(PROXY_TOP / cs), x0 = rg.x0, z0 = rg.z0;
  // Columns the camera can reach: walkable cells dilated by 1.25 m.
  const R = Math.ceil(1.25 / cs);
  // (the nav window can move during a pause: the mask is read in one go, the rest works on the copy)
  let walk = nav.mask;
  if (rg.city) {
    walk = new Uint8Array(nx * nz);
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
      const k = nav.index(x0 + (j + 0.5) * cs, z0 + (i + 0.5) * cs);
      walk[i * nx + j] = k >= 0 ? nav.mask[k] : 0;
    }
  }
  if (due()) { await rest(); if (stale()) return; }
  const rowD = new Uint8Array(nx * nz), near = new Uint8Array(nx * nz);
  for (let i = 0; i < nz; i++) {
    let lastOn = -1e9;
    for (let j = 0; j < nx; j++) { if (walk[i * nx + j]) lastOn = j; if (j - lastOn <= R) rowD[i * nx + j] = 1; }
    lastOn = 1e9;
    for (let j = nx - 1; j >= 0; j--) { if (walk[i * nx + j]) lastOn = j; if (lastOn - j <= R) rowD[i * nx + j] = 1; }
  }
  for (let j = 0; j < nx; j++) {
    let lastOn = -1e9;
    for (let i = 0; i < nz; i++) { if (rowD[i * nx + j]) lastOn = i; if (i - lastOn <= R) near[i * nx + j] = 1; }
    lastOn = 1e9;
    for (let i = nz - 1; i >= 0; i--) { if (rowD[i * nx + j]) lastOn = i; if (lastOn - i <= R) near[i * nx + j] = 1; }
  }
  if (due()) { await rest(); if (stale()) return; }
  const occ = new Uint8Array(nx * nz * ny);
  let meshes, sig;
  pace.kept = rg.city && PROXY_KEPT.on && keepable(cs, PROXY_TOP, Math.max(nx, nz) * cs);
  if (pace.kept) {
    // The tiles and their signature from the same moment, as the meshes below; then each tile's kept
    // voxels, made here in slices for a tile that has none (or whose meshes are not the ones kept), and
    // all of them laid into the window.
    const tiles = proxyTiles(rg), use = [], todo = [];
    sig = tiles.map((t) => t.id).sort().join(',');
    let count = 0, bytes = 0;
    for (const t of tiles) {
      const ms = rootMeshes(t.root), k = KEPT.get(t.root);
      count += ms.length;
      if (k && k.cs === cs && k.mark === meshMark(ms)) use.push(k);
      else { todo.push({ t, root: t.root, ms }); pace.total += ms.length; }
    }
    meshes = { length: count };
    for (const d of todo) {
      if (due()) { await rest(); if (stale()) return; }
      if (d.t.root !== d.root) continue;   // dropped during a pause
      const w0 = worked(), it = tileVoxelSteps(d.ms, cs, PROXY_TOP);
      let r;
      while (!(r = it.next()).done) { if (r.value) pace.done++; if (due()) { await rest(); if (stale()) return; } }
      const per = (worked() - w0) / Math.max(1, d.ms.length);
      PROXY.perMesh = PROXY.perMesh ? PROXY.perMesh * 0.7 + per * 0.3 : per;
      const k = r.value;
      k.cs = cs; k.mark = meshMark(d.ms);
      if (d.t.root === d.root) { KEPT.set(d.root, k); use.push(k); }
      PROXY.keptMade = (PROXY.keptMade || 0) + 1;
    }
    for (const k of use) {
      if (due()) { await rest(); if (stale()) return; }
      composeTile(k, occ, near, x0, z0, nx, nz, cs);
      bytes += k.bytes;
    }
    PROXY.keptBytes = bytes;
  } else {
  // the meshes and the tiles' signature from the same moment (no pause between them)
  meshes = proxyMeshes(rg);
  sig = rg.city ? proxyTiles(rg).map((t) => t.id).sort().join(',') : null;
  const xMin = x0, xMax = x0 + nx * cs, zMin = z0, zMax = z0 + nz * cs, h = cs * 0.5;
  const v = new THREE.Vector3();
  const box = new THREE.Box3();
  pace.total = meshes.length;
  for (const m of meshes) {
    pace.done++;
    if (due()) { await rest(); if (stale()) return; }
    if (!m.geometry || !m.parent) continue;   // its tile was dropped during a pause
    const g = m.geometry, pos = g.attributes.position, idx = g.index;
    if (!pos) continue;
    m.updateWorldMatrix(true, false);
    if (rg.city) {
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
      if (box.max.x < xMin || box.min.x > xMax || box.max.z < zMin || box.min.z > zMax || box.max.y < 0.35 || box.min.y > PROXY_TOP) continue;
    }
    const wp = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z;
      if ((i & 4095) === 4095 && due()) { await rest(); if (stale()) return; }
    }
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      let i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      const y0 = wp[i0 * 3 + 1], y1 = wp[i1 * 3 + 1], y2 = wp[i2 * 3 + 1];
      if (Math.max(y0, y1, y2) < 0.35 || Math.min(y0, y1, y2) > PROXY_TOP) continue;
      const xa = wp[i0 * 3], xb = wp[i1 * 3], xc = wp[i2 * 3], za = wp[i0 * 3 + 2], zb = wp[i1 * 3 + 2], zc = wp[i2 * 3 + 2];
      if (Math.max(xa, xb, xc) < xMin || Math.min(xa, xb, xc) > xMax || Math.max(za, zb, zc) < zMin || Math.min(za, zb, zc) > zMax) continue;
      // Origin at the vertex opposite the longest edge, so a sliver gets
      // few samples along its short side.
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
          if (y < 0.35 || y >= PROXY_TOP) continue;
          const col = Math.floor((ax + ux * fa + wx * fb - x0) / cs), row = Math.floor((az + uz * fa + wz * fb - z0) / cs);
          if (col < 0 || row < 0 || col >= nx || row >= nz) continue;
          const k = row * nx + col;
          if (near[k]) occ[Math.floor(y / cs) * nx * nz + k] = 1;
        }
      }
      if ((t & 127) === 0 && due()) { await rest(); if (stale()) return; }
    }
  }
  }
  if (stale()) return;
  Object.assign(PROXY, { occ, nx, nz, ny, x0, z0, cs, state: 'ready', meshes: meshes.length, sig, cx: rg.cx, cz: rg.cz, ms: Math.round(performance.now() - t0), building: false });
  PROXY.builds = (PROXY.builds || 0) + 1;
  if (pace.urgent) PROXY.hurried = (PROXY.hurried || 0) + 1;
  PROXY.work = worked();
  PROXY.kept = !!pace.kept;
  job.end();
  log({ type: 'game', name: 'cam_proxy', meshes: meshes.length, ms: PROXY.ms, city: rg.city });
}

// Rebuild the proxy when the level's mesh count changes (checked every 2 s);
// on the island when she is 24 m from its centre, or when a tile in its
// square is shown or dropped (checked every 0.5 s).
export function checkCamProxy() {
  if (PROXY.building || !A.level) return;
  const city = !!A.level.tiles;
  if (G.t - PROXY.checkT < (city ? 0.5 : 2)) return;
  PROXY.checkT = G.t;
  let again;
  if (city) {
    const rg = proxyRegion();
    const moved = PROXY.cx === undefined || dist2(rg.cx, rg.cz, PROXY.cx, PROXY.cz) > PROXY_CITY.move;
    const sig = PROXY.occ ? proxyTiles({ x0: PROXY.x0, z0: PROXY.z0, nx: PROXY.nx, nz: PROXY.nz }).map((t) => t.id).sort().join(',') : null;
    again = moved || sig !== PROXY.sig;
  } else again = proxyMeshes().length !== PROXY.meshes;
  if (again) buildCamProxy().catch((e) => { PROXY.building = false; console.warn('camera proxy', e); });
}

// Visit the occupied voxel centres within the proxy radius of p.
export function proxyNear(p, fn, withCut = false) {
  const P = PROXY;
  if (!P.occ) return;
  const cs = P.cs, r = Math.ceil(PROXY_R / cs);
  const cj = Math.floor((p.x - P.x0) / cs), ci = Math.floor((p.z - P.z0) / cs), cl = Math.floor(p.y / cs);
  const layer = P.nx * P.nz;
  // Voxels of the house cut away right now are not drawn: no push from them.
  // Once the cut is let go (fading back in, _cutWant 0) they count again at
  // once: they are drawn a few frames later, and a camera that had stepped
  // toward them in the meantime stood 0.16 m from them ('snurr').
  const cut = !withCut && A.level && A.level._cut && A.level._cutWant !== 0 && cutUniforms.uCutOn.value >= 0.5 && typeof A.level.isCutAway === 'function';
  for (let l = Math.max(0, cl - r); l <= Math.min(P.ny - 1, cl + r); l++) {
    for (let i = Math.max(0, ci - r); i <= Math.min(P.nz - 1, ci + r); i++) {
      const base = l * layer + i * P.nx;
      for (let j = Math.max(0, cj - r); j <= Math.min(P.nx - 1, cj + r); j++) {
        if (!P.occ[base + j]) continue;
        const x = P.x0 + (j + 0.5) * cs, y = (l + 0.5) * cs, z = P.z0 + (i + 0.5) * cs;
        if (cut && A.level.isCutAway(x, y, z)) continue;
        fn(x, y, z);
      }
    }
  }
}

// Does a thing in the street (obstacles.js: a box {x, z, hw, hd, c, s, R}) stand at the height y?
// The proxy's voxels inside the box, grown by 0.1 m, in the layers at y and next to it: a pillar
// or a tree does, a bench or a pot under the lens does not. Kept on the box per proxy build
// (not while a house is cut away: its voxels come and go).
export function boxReaches(b, y) {
  const P = PROXY;
  if (!P.occ) return false;
  const cs = P.cs, l = Math.floor(y / cs);
  if (l < 0 || l >= P.ny) return false;
  const cut = A.level && A.level._cut && A.level._cutWant !== 0 && cutUniforms.uCutOn.value >= 0.5 && typeof A.level.isCutAway === 'function';
  if (!cut) {
    if (b._pxGen !== P.builds || b._pxAt !== P.x0 * 4096 + P.z0) { b._pxGen = P.builds; b._pxAt = P.x0 * 4096 + P.z0; b._px = {}; }
    if (b._px[l] !== undefined) return b._px[l];
  }
  const layer = P.nx * P.nz, g = 0.1, R = b.R + g;
  const j0 = Math.max(0, Math.floor((b.x - R - P.x0) / cs)), j1 = Math.min(P.nx - 1, Math.floor((b.x + R - P.x0) / cs));
  const i0 = Math.max(0, Math.floor((b.z - R - P.z0) / cs)), i1 = Math.min(P.nz - 1, Math.floor((b.z + R - P.z0) / cs));
  let hit = false;
  for (let q = Math.max(0, l - 1); q <= Math.min(P.ny - 1, l + 1) && !hit; q++) {
    for (let i = i0; i <= i1 && !hit; i++) {
      for (let j = j0; j <= j1; j++) {
        if (!P.occ[q * layer + i * P.nx + j]) continue;
        const x = P.x0 + (j + 0.5) * cs, z = P.z0 + (i + 0.5) * cs;
        const dx = x - b.x, dz = z - b.z;
        if (Math.abs(dx * b.c - dz * b.s) > b.hw + g || Math.abs(dx * b.s + dz * b.c) > b.hd + g) continue;
        if (cut && A.level.isCutAway(x, (q + 0.5) * cs, z)) continue;
        hit = true; break;
      }
    }
  }
  if (!cut) b._px[l] = hit;
  return hit;
}

// Is (x, y, z) inside something solid of the level: an occupied voxel within PROXY_INSIDE m
// both ways along two of the three axes (up and down in a cornice over her, the four sides in
// a pilaster)? The proxy holds surfaces, not volumes: deep in a cornice 0.7 m thick the lens is
// 0.25 m from the nearest surface voxel and the clearance calls it free. (Slottet's west
// cornice over the pavement and the station's on Munkbroleden, the whole picture stone,
// 2026-12-20.) A wall beside the lens, an eave over it or a narrow lane are one axis at most.
const PROXY_INSIDE = 1.25;
export function proxyInside(x, y, z) {
  const P = PROXY;
  if (!P.occ) return false;
  const cs = P.cs, layer = P.nx * P.nz, n = Math.round(PROXY_INSIDE / cs);
  const j0 = Math.floor((x - P.x0) / cs), i0 = Math.floor((z - P.z0) / cs), l0 = Math.floor(y / cs);
  const cut = A.level && A.level._cut && A.level._cutWant !== 0 && cutUniforms.uCutOn.value >= 0.5 && typeof A.level.isCutAway === 'function';
  const hit = (dj, di, dl) => {
    for (let s = 1; s <= n; s++) {
      const j = j0 + dj * s, i = i0 + di * s, l = l0 + dl * s;
      if (j < 0 || i < 0 || l < 0 || j >= P.nx || i >= P.nz || l >= P.ny) return false;
      if (!P.occ[l * layer + i * P.nx + j]) continue;
      if (cut && A.level.isCutAway(P.x0 + (j + 0.5) * cs, (l + 0.5) * cs, P.z0 + (i + 0.5) * cs)) continue;
      return true;
    }
    return false;
  };
  let pairs = (hit(0, 0, 1) && hit(0, 0, -1)) ? 1 : 0;
  if (hit(1, 0, 0) && hit(-1, 0, 0)) pairs++;
  if (pairs === 0) return false;
  if (pairs === 1 && hit(0, 1, 0) && hit(0, -1, 0)) pairs++;
  return pairs >= 2;
}

// Distance from p to the nearest occupied voxel centre, capped at the radius.
export function camClearance(p) {
  let d = PROXY_R;
  proxyNear(p, (x, y, z) => { d = Math.min(d, Math.hypot(p.x - x, p.y - y, p.z - z)); });
  return d;
}

// Push p (in place) until no occupied voxel centre is within the radius:
// by the deepest overlap, along the overlap-weighted mean direction away
// from the voxels, which is continuous as the camera moves. Three passes.
export function camPush(p) {
  const R = PROXY_R;
  for (let it = 0; it < 3; it++) {
    let dmin = R, ax = 0, ay = 0, az = 0;
    proxyNear(p, (x, y, z) => {
      const dx = p.x - x, dy = p.y - y, dz = p.z - z, d = Math.hypot(dx, dy, dz);
      if (d >= R) return;
      dmin = Math.min(dmin, d);
      const w = (R - d) / Math.max(d, 1e-3);
      ax += dx * w; ay += dy * w; az += dz * w;
    });
    if (dmin >= R) return;
    const al = Math.hypot(ax, ay, az);
    if (al < 1e-6) { p.y -= R - dmin; continue; }
    const k = (R - dmin + 0.01) / al;
    p.x += ax * k; p.y += ay * k; p.z += az * k;
  }
}
