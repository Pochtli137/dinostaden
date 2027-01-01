// What every camera shares: the boom's limits along the nav grid, the cut
// house it may reach over, the in-house cutaway (updateInside lives in
// inside.js), the figures' fade, the indoor light, the sun's shadow frustum
// and the dither hole round her, and what the camera sees (inView).

import * as THREE from 'three';
import { camera, hemi, renderer, roomLamp, sc, sun } from '../render.js';
import { cutUniforms, holeUniforms } from '../../level.js';
import { segX } from '../../nav.js';
import { A, G, W, params, tmpA, tmpB } from '../state.js';
import { DEG, clamp, damp, pointInFlat } from '../../util.js';

// ---------------------------------------------------------------- sight
// What the camera sees: in its frustum and in clear sight of it through the
// walls. The director and the spawn zones bring no animal in where it shows,
// and the people are moved only out of it.
export const _vf = new THREE.Frustum(), _vm = new THREE.Matrix4(), _vs = new THREE.Sphere();
export function updateView() { camera.updateMatrixWorld(); _vf.setFromProjectionMatrix(_vm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
export function inView(x, z, r = 1.5) { _vs.center.set(x, 1.5, z); _vs.radius = r; return _vf.intersectsSphere(_vs) && A.level.nav.los(camera.position.x, camera.position.z, x, z); }
export const view = { get x() { return camera.position.x; }, get z() { return camera.position.z; }, sees: inView };

// Game camera: 7 m behind, 4.5 m up, aimed 1.2 m above the hero, 50 deg fov.
// The boom is shortened where it would leave the walkable street (a facade
// across a 5 m street, the level's open ends, the boundary lines over the
// alleys), so the camera never stands in or behind a house (judge M1, M2).
// The camera's yaw trails the aim by about 70 ms and the boom draws in with
// damping, so a fast turn sweeps instead of jumping; it keeps its 4.5 m
// height when the boom is short, which looks down on the hero and the
// animal instead of over her shoulder. The pilot pose is unchanged.
export const CAM_BACK = 7, CAM_UP = 4.5, CAM_AIM = 1.2, CAM_MIN = 1.6, CAM_CLEAR = 0.5, CAM_TIGHT = 0.3;
// While she is inside a house that is cut away (CUT.over, set per frame by
// updateCameraRE4), the camera stays above the cut height, so the cut
// street facade of that house no longer limits the boom, and neither do
// furniture cells in its rooms: they are below the camera. Every other
// wall (to the next room, to the house's solid mass under the dark wall
// caps, to a neighbour) still stops it, and the camera cranes up instead
// (updateCameraRE4), so it never hangs right over a cap or a partition.
// Props and furniture tops are the voxel proxy's job (it skips cut voxels).
export const CUT = { over: false, key: null, skip: null, rings: null };
function cutRooms() {
  const it = A.level._cut;
  if (!it) return null;
  if (CUT.key !== it) {
    CUT.key = it; CUT.skip = null;
    CUT.rings = (A.level.interiors || []).filter((q) => q.house === it.house).map((q) => q._xz || Float64Array.from(q.poly.flat()));
  }
  return CUT.rings;
}
export function inCutRoom(x, z) {
  const rings = cutRooms();
  if (!rings) return false;
  for (const r of rings) if (pointInFlat(r, x, z)) return true;
  return false;
}
export function cutSkip() {
  const it = A.level._cut;
  if (!it) return null;
  cutRooms();
  if (CUT.skip) return CUT.skip;
  const nav = A.level.nav, skip = new Uint8Array(nav.solid.length);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of (it.hide_poly || it.poly)) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  const was = cutUniforms.uCutOn.value;
  cutUniforms.uCutOn.value = 1; // isCutAway answers only while the cut shows
  // Only the street facade is left out: a room on one side, the cut band
  // over the street on the other. A wall between two rooms of the house
  // stays: the camera went over the partition, which then hid her below
  // the waist from 0.4 m above its top.
  const hide = Float64Array.from((it.hide_poly || it.poly).flat());
  const band = (x, z) => !pointInFlat(hide, x, z) && A.level.isCutAway(x, 99, z, true);
  for (let i = 0; i < nav.walls.length; i++) {
    const w = nav.walls[i];
    if (Math.max(w[0], w[2]) < x0 - 2 || Math.min(w[0], w[2]) > x1 + 2 || Math.max(w[1], w[3]) < z0 - 2 || Math.min(w[1], w[3]) > z1 + 2) continue;
    const mx = (w[0] + w[2]) / 2, mz = (w[1] + w[3]) / 2, l = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1;
    const nx = -(w[3] - w[1]) / l * 0.3, nz = (w[2] - w[0]) / l * 0.3;
    const a = [mx + nx, mz + nz], b = [mx - nx, mz - nz];
    if ((inCutRoom(...a) && band(...b)) || (inCutRoom(...b) && band(...a))) skip[i] = 1;
  }
  cutUniforms.uCutOn.value = was;
  CUT.skip = skip;
  return skip;
}
export function overCutCell(x, z) {
  return CUT.over && inCutRoom(x, z);
}

export function boomLimit(ax, az, dx, dz, maxT) {
  const nav = A.level.nav;
  let lim = maxT;
  const hw = nav.ray(ax, az, dx, dz, maxT, CUT.over ? cutSkip() : null);
  if (hw) lim = Math.min(lim, hw.t);
  const bx = ax + dx * maxT, bz = az + dz * maxT;
  // a fence (city.json boundary_names 'staket', Skeppsholmen's paddocks) holds her, not the camera
  const names = A.level.data && A.level.data.boundary_names;
  for (let i = 0; i < nav.boundary.length; i++) {
    if (names && names[i] === 'staket') continue;
    const w = nav.boundary[i];
    const t = segX(ax, az, bx, bz, w[0], w[1], w[2], w[3]);
    if (t !== null) lim = Math.min(lim, t * maxT);
  }
  // off the nav grid, or outside the walkable polygon, counts as solid. A
  // cell no walker may use is not enough: the 0.35 m band along every wall
  // is such a cell, and a boom running along a wall hit it every other
  // sample and jumped between 7 m and 0.4 m from one frame to the next
  // while the hero stood still. Solid is no walkable cell within 0.4 m;
  // the walls themselves are in nav.ray and nav.collide.
  const solid = (x, z) => {
    if (overCutCell(x, z)) return false;
    for (const [ox, oz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) {
      const k = nav.index(x + ox, z + oz);
      if (k >= 0 && nav.mask[k] !== 0) return false;
    }
    return true;
  };
  const step = nav.cell * 0.5;
  for (let t = step; t < lim; t += step) {
    if (solid(ax + dx * t, az + dz * t)) { lim = t; break; }
  }
  return lim;
}

// The boom's limit for a line 0.4 m wide: the thin ray plus two parallel
// to it 0.2 m to each side. A thin line grazing a doorway's jamb jumps
// between the jamb and the room behind it as the pivot drifts a few cm;
// the wide one keeps the boom clear of the edge.
export function boomLimitWide(ax, az, dx, dz, maxT) {
  let l = boomLimit(ax, az, dx, dz, maxT);
  for (const o of [0.2, -0.2]) {
    const ox = ax - dz * o, oz = az + dx * o;
    if (houseCell(ox, oz)) continue;
    l = Math.min(l, boomLimit(ox, oz, dx, dz, maxT));
  }
  return l;
}
export function indoorLight() {
  const inW = cutUniforms.uCutOn.value;
  if (G.sunBase != null) sun.intensity = G.sunBase * (1 - 0.8 * inW);
  if (G.hemiBase != null) hemi.intensity = G.hemiBase * (1 - 0.5 * inW);
  roomLamp.intensity = 2 * inW;
  if (W.hero) roomLamp.position.set(W.hero.pos.x, 2.4, W.hero.pos.z);
}

// Sun, shadow frustum and the dither hole, after either camera.
const _tailP = new THREE.Vector3(), _tailQ = new THREE.Vector3(), _tailSize = new THREE.Vector2(), _sunDir0 = new THREE.Vector3(0.3, 0.5, 0.5).normalize();
export function cameraTail(dt, snap) {
  // Sun and its tight shadow frustum follow the hero.
  const sd = G.sunDir || _sunDir0;
  // The frustum centre is snapped to whole shadow-map texels across the
  // light, so the figures' shadow edges do not crawl as she moves.
  const texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
  const lr = tmpA.set(0, 1, 0).cross(sd).normalize(), lu = tmpB.copy(sd).cross(lr);
  const ca = Math.round((W.hero.pos.x * lr.x + W.hero.pos.z * lr.z) / texel) * texel;
  const cb = Math.round((W.hero.pos.x * lu.x + W.hero.pos.z * lu.z) / texel) * texel;
  const cw = W.hero.pos.x * sd.x + W.hero.pos.z * sd.z;
  const tx = lr.x * ca + lu.x * cb + sd.x * cw, ty = lr.y * ca + lu.y * cb + sd.y * cw, tz = lr.z * ca + lu.z * cb + sd.z * cw;
  sun.target.position.set(tx, ty, tz);
  sun.position.set(tx + sd.x * 40, ty + sd.y * 40, tz + sd.z * 40);

  // Dither hole around the hero, only while a house wall stands between her
  // and the camera. It opened for anything nearer the camera than her, so
  // lanterns, signs and awnings broke up as she ran under them; now it
  // grows and shrinks over a few frames instead of popping.
  const cdx = camera.position.x - W.hero.pos.x, cdz = camera.position.z - W.hero.pos.z, cl = Math.hypot(cdx, cdz);
  const blocked = cl > 0.3 && !!A.level.nav.ray(W.hero.pos.x, W.hero.pos.z, cdx / cl, cdz / cl, cl);
  G.hole = snap ? (blocked ? 1 : 0) : damp(G.hole || 0, blocked ? 1 : 0, 10, dt);
  camera.updateMatrixWorld();
  const p = _tailP.set(W.hero.pos.x, 0.9, W.hero.pos.z);
  const depth = -_tailQ.copy(p).applyMatrix4(camera.matrixWorldInverse).z;
  p.project(camera);
  const size = renderer.getDrawingBufferSize(_tailSize);
  holeUniforms.uHoleCenter.value.set((p.x * 0.5 + 0.5) * size.x, (p.y * 0.5 + 0.5) * size.y);
  const pxPerM = size.y / 2 / (Math.tan((camera.fov * DEG) / 2) * Math.max(depth, 0.5));
  holeUniforms.uHoleRadius.value.set(Math.max(1, 1.15 * pxPerM * G.hole), Math.max(1, 1.45 * pxPerM * G.hole));
  holeUniforms.uHeroDepth.value = depth;
  holeUniforms.uHoleOn.value = G.hole > 0.02 ? 1 : 0;
}

// ---------------------------------------------------------------- the camera's state
// What is left of the free orbit of 2026-10-29 (docs/slice-kamera.md, taken
// out 2026-11-22): its boom, pitch and field of view are where C starts,
// and the Resident Evil 4 camera keeps its step limit and its clearance indoors.
// (clearIn, the lens's distance to a wall's line in the cut house: 0.2, not 0.15, since
// 2026-12-14. A partition's faces stand 0.075 m from its line, and its door casings beyond.)
// ?lins=0: the camera as it was before the lens was kept out of the walls (2026-12-14), to compare.
export const LENS_ON = params.get('lins') !== '0';
export const CAM = { boom: 6.0, pitch: 24 * DEG, fov: 55, clearIn: LENS_ON ? 0.2 : 0.15, maxStep: 0.3 };
// The props push radius, 0.35 m (0.35 from a voxel centre is at least
// 0.17 m from the surface; the near plane's corners are 0.11 m out). With
// 0.45 the push off a facade fought the 0.25 m the plan keeps from it, and
// with her back to a wall the camera shook.
export const PROXY_R = 0.35;
// C: the camera now (camInfo reads it; the fields of the free orbit stay, at rest)
export const C = {
  yaw: 0, pitch: CAM.pitch, pitchGoal: CAM.pitch, boom: CAM.boom, zoom: CAM.boom, fov: CAM.fov,
  lead: new THREE.Vector2(), push: new THREE.Vector3(), arrow: 0, lastTurn: -99, followW: 0, keysSig: '',
  inW: 0, inside: null, cutaway: null, lim: 0, clearance: 1, snaps: 0, house: false,
};

// No walkable cell within 0.4 m: inside a house, or off the level. With
// cutOk, a point inside the house being cut away does not count: the camera
// may stand over its cut walls (between two shops in one house).
export function houseCell(x, z, cutOk = false) {
  const nav = A.level.nav;
  if (cutOk && A.level._cut && cutUniforms.uCutOn.value >= 0.5 && typeof A.level.isCutAway === 'function' && A.level.isCutAway(x, 99, z)) return false;
  for (const [ox, oz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) {
    const k = nav.index(x + ox, z + oz);
    if (k >= 0 && nav.mask[k] !== 0) return false;
  }
  return true;
}

// A wall of the nav within r of (x, z) in plan (the boundary lines are no walls to see through;
// skip: the cut house's street facade, which is not drawn).
export function wallWithin(x, z, r, skip) {
  const nav = A.level.nav;
  if (nav.wallsNear) {                       // the city's nav: its walls in buckets
    const near = nav.wallsNear(x, z, r);
    for (let k = 0; k < near.length; k++) if (!skip || !skip[near[k]]) return true;
    return false;
  }
  const walls = nav.walls, r2 = r * r;
  for (let i = 0; i < walls.length; i++) {
    if (skip && skip[i]) continue;
    const w = walls[i];
    const ex = w[2] - w[0], ez = w[3] - w[1];
    let t = ((x - w[0]) * ex + (z - w[1]) * ez) / (ex * ex + ez * ez || 1e-9);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - w[0] - ex * t, dz = z - w[1] - ez * t;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}

// How far (x, z) is from the middle of the nearest cell she could stand on before the things
// were put out (obstacles.js keeps those cells' bits), up to 0.6 m. Her cells begin 0.35 m from
// every wall and from what the builders cut out of the ground (a pillar in the church), so a
// place within 0.3 m of one is not in any of that.
export function standGap(x, z) {
  const nav = A.level.nav, T = nav.things, full = !!nav.full;
  // (over bits, city.js BitNav: the cells are counted in the world's extent, as obstacles.js keeps them)
  const far = nav.worldGet ? nav : null;
  const m = full ? nav.full : nav.mask, w = far ? nav.ww : full ? nav.fw : nav.w, h = far ? nav.wh : full ? nav.fh : nav.h;
  const x0 = far ? nav.wx0 : full ? nav.fx0 : nav.x0, z0 = far ? nav.wz0 : full ? nav.fz0 : nav.z0, c = nav.cell;
  const cj = Math.floor((x - x0) / c), ci = Math.floor((z - z0) / c);
  let best = 0.36;
  for (let i = ci - 2; i <= ci + 2; i++) {
    if (i < 0 || i >= h) continue;
    for (let j = cj - 2; j <= cj + 2; j++) {
      if (j < 0 || j >= w) continue;
      const k = i * w + j;
      let v = (far ? far.worldGet(k) : m[k]) & 1;
      if (!v && T) { const o = T.orig.get(k); v = o !== undefined ? o & 1 : 0; }
      if (!v) continue;
      const dx = x0 + (j + 0.5) * c - x, dz = z0 + (i + 0.5) * c - z, d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

// The lens's near plane. Out in the street it is 0.1 m; where the lens is close to a wall, a
// ceiling or a thing it comes in to 0.04 m, so its corners reach 0.06 m from the lens and not
// 0.15: a camera held 0.2 m off a wall cut it open with the near plane's corner and showed the
// inside of the house (Kim 2026-12-14: "man clippar genom väggar om man står i ett hörn").
// Only where it is close: at 0.04 the depth buffer is coarser far off (2 cm at 100 m).
// G.nearT says the game's camera set it this frame; any other camera gets 0.1 back (render.js).
export const NEAR = { open: 0.1, tight: 0.04 };
export function lensNear(tight) {
  if (!LENS_ON) return;
  const n = tight ? NEAR.tight : NEAR.open;
  G.nearT = G.t;
  if (camera.near !== n) { camera.near = n; camera.updateProjectionMatrix(); }
}

export function smooth01(x) { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }

export function heroFade(a, h = W.hero) {
  const cur = h.camFade ?? 1;
  if (a === cur || (a < 1 && Math.abs(cur - a) < 0.01)) return;
  const was = cur < 1, now = a < 1;
  h.camFade = a;
  h.model.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const u = m.userData;
      if (u.camOpacity === undefined) { u.camOpacity = m.opacity; u.camTransparent = m.transparent; u.camDepthWrite = m.depthWrite; }
      m.opacity = u.camOpacity * a;
      if (was !== now) { m.transparent = now || u.camTransparent; m.depthWrite = now ? false : u.camDepthWrite; m.needsUpdate = true; }
    }
  });
}
