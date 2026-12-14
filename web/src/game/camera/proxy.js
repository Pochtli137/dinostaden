// The camera's voxel proxy of the level's meshes (lanterns, signs, eaves):
// built in slices round her, and the push that keeps the lens clear of it.

import * as THREE from 'three';
import { A, G, W, log } from '../state.js';
import { dist2, afterFrame } from '../../util.js';
import { cutUniforms } from '../../level.js';
import { PROXY_R } from './common.js';
import { RYCK, note } from '../../ryck.js';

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
// back to back.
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
export function proxyTiles(rg) {
  return A.level.tiles.filter((t) => t.root && t.state === 'shown' && t.x1 >= rg.x0 - 2 && t.x0 <= rg.x0 + rg.nx * PROXY.cs + 2 && t.z1 >= rg.z0 - 2 && t.z0 <= rg.z0 + rg.nz * PROXY.cs + 2);
}

function proxyMeshes(rg) {
  const out = [];
  const roots = rg && rg.city ? proxyTiles(rg).map((t) => t.root) : [A.level.group];
  for (const root of roots) root.traverse((o) => {
    if (!o.isMesh || o.name === 'shadow_catcher') return;
    for (let p = o; p; p = p.parent) {
      if (p.userData && p.userData.cameraIgnore) return;
      if (/^ground/i.test(p.name || '')) return;
    }
    out.push(o);
  });
  return out;
}

export const PROXY_SLICE = { play: 3, stepped: 12 };
const sliceMs = () => (G.manual ? PROXY_SLICE.stepped : PROXY_SLICE.play);
const pause = () => { if (RYCK.on) note('kamerans voxelkopia'); return G.manual ? new Promise((r) => setTimeout(r, 0)) : afterFrame(); };

export async function buildCamProxy() {
  if (PROXY.building && PROXY.buildLevel === A.level) return;
  PROXY.building = true;
  PROXY.buildLevel = A.level;
  const gen = PROXY.gen || 0, myLevel = A.level;
  const t0 = performance.now();
  const nav = A.level.nav, cs = nav.cell;
  const rg = proxyRegion();
  const nx = rg.nx, nz = rg.nz, ny = Math.ceil(PROXY_TOP / cs), x0 = rg.x0, z0 = rg.z0;
  // Columns the camera can reach: walkable cells dilated by 1.25 m.
  const R = Math.ceil(1.25 / cs);
  let slice = performance.now();
  const stale = () => (PROXY.gen || 0) !== gen || myLevel !== A.level;   // the area was swapped meanwhile
  // (the nav window can move during a pause: the mask is read in one go, the rest works on the copy)
  let walk = nav.mask;
  if (rg.city) {
    walk = new Uint8Array(nx * nz);
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
      const k = nav.index(x0 + (j + 0.5) * cs, z0 + (i + 0.5) * cs);
      walk[i * nx + j] = k >= 0 ? nav.mask[k] : 0;
    }
  }
  if (performance.now() - slice > sliceMs()) { await pause(); slice = performance.now(); if (stale()) return; }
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
  if (performance.now() - slice > sliceMs()) { await pause(); slice = performance.now(); if (stale()) return; }
  const occ = new Uint8Array(nx * nz * ny);
  // the meshes and the tiles' signature from the same moment (no pause between them)
  const meshes = proxyMeshes(rg);
  const sig = rg.city ? proxyTiles(rg).map((t) => t.id).sort().join(',') : null;
  const xMin = x0, xMax = x0 + nx * cs, zMin = z0, zMax = z0 + nz * cs, h = cs * 0.5;
  const v = new THREE.Vector3();
  const box = new THREE.Box3();
  for (const m of meshes) {
    if (performance.now() - slice > sliceMs()) { await pause(); slice = performance.now(); if (stale()) return; }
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
      if ((i & 4095) === 4095 && performance.now() - slice > sliceMs()) { await pause(); slice = performance.now(); if (stale()) return; }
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
      if ((t & 127) === 0 && performance.now() - slice > sliceMs()) {
        await pause();
        slice = performance.now();
        if (stale()) return;
      }
    }
  }
  if ((PROXY.gen || 0) !== gen || myLevel !== A.level) return;
  Object.assign(PROXY, { occ, nx, nz, ny, x0, z0, cs, state: 'ready', meshes: meshes.length, sig, cx: rg.cx, cz: rg.cz, ms: Math.round(performance.now() - t0), building: false });
  PROXY.builds = (PROXY.builds || 0) + 1;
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
