// Dinosaurs into the houses (Kim 2026-10-29: "dom ska kunna gå in i
// husen"; TODO.md punkt 2, docs/uppdrag.md 7, docs/regi.md).
//
// Raptors already walk into the rooms. Here:
// - A triceratops that hunts her into a shop stands within 3 m of the door,
//   winds up 0.75 s, rams the doorway (trike_impact, drama_door_smash, shake
//   0.25), and the door becomes 2.6 m wide in the nav grid in memory: bit 8
//   (trike) on the room's cells where a 1.1 m body fits, plus a passage
//   2.6 m wide through the wall. A dark broken edge round the door (a decal)
//   and stones on the street. Then it walks in.
// - A T. rex does not fit under the 3 m ceilings (every room has 3.0). It
//   breaks the facade at the door (drama_facade_crumble, dust, a 3 x 3.5 m
//   hole as a decal), the body stays in the street and it reaches in with
//   head and neck: the bite counts from the head, up to 4 m in.
// - Hiding still holds: the bite needs sight from the head through hide.js
//   (crouched on a spot she is found only within 1.5 m, or 3 m in front),
//   and the search's stops (3.5 and 3.2 m, dinos.js SEARCH) are untouched.
//
// dinos.js is not changed by this file: extendDino(Dino, env) adds what the
// director and the missions call (summon, scare, roam, drive, sightCap,
// makeLeader, breach) and the states they need, by wrapping Dino's update,
// hear and spawn. The integrator can keep it that way (one call in main.js)
// or move the methods into dinos.js. env (mutable, read every frame):
//   level        interiorAt(x, z), interiors
//   fx           a BreakFx (below), or null
//   onNavChanged () => void: main.js forgets its distance fields (G.fieldT = -99)
//   has(name)    () => bool: is a sound name loaded (raptor_leader_call)
//   onAttack(d)  an attack on her begins (main.js: director.note({ type: 'attack' }))
//   autoBreach   default true: a hunting trike or T. rex breaks in by itself
//   lod          { camera, frame }: off-screen animals animate every 4th
//                frame, far ones every 2nd (set per frame with lodFrame)
//   cull         default false: hide animals outside the camera's frustum
//                (and beyond the sun's shadow box), see docs/regi.md "Kostnad"

import * as THREE from 'three';
import { clamp, damp, dist2, headingOf, turnToward, wrap } from './util.js';
import { addDitherHole } from './level.js';

const BIT = { hero: 1, raptor: 2, trex: 4, trike: 8 };
const LOST = 4;            // s, as dinos.js SEARCH.LOST
export const BREAK = {
  TRIKE_STAND: 2.4,        // m from the door to the triceratops' nose when it winds up (within 3 m)
  TRIKE_WIND: 0.75,        // s
  TRIKE_DOOR: 2.6,         // m: the doorway after the ram
  TRIKE_CLEAR: 1.1,        // m: the body's radius, as nav.radius.trike
  PASS_OUT: 1.8, PASS_IN: 2.2, PASS_IN_MAX: 4.0,   // m: the passage through the wall, out and in from the door line
  TREX_STAND: 0.6,         // m between the T. rex's head and the facade before it breaks it
  TREX_WIND: 1.1,          // s from roar to crumble
  TREX_HOLE: [3, 3.5],     // m wide, high
  TREX_REACH: 4,           // m in from the door line at most
  TREX_BITE: 1.6,          // m from the head, as dinos.js
  TREX_GIVEUP: 7,          // s unseen at the facade before it leaves
  TREX_REACH_MAX: 25,      // s at the facade at most, seen or not (crouched in plain sight in Slottsboden it never left, 2026-11-21)
  AUTO_R: 14,              // m from the door: a hunter this close breaks in by itself
  AUTO_SEEN: 8,            // s since it last saw her
  SHAKE_DOOR: 0.25, SHAKE_FACADE: 0.3,
  LEADER_KEEP: [12, 18], LEADER_CALL: 7, LEADER_SCALE: 1.3, LEADER_HP: 4,
  SCARE_D: 40, DRIVE_GAP: 6,
};

// ---------------------------------------------------------------- the door
export function doorOf(it) {
  const [a, b] = it.door;
  const ex = b[0] - a[0], ez = b[1] - a[1], w = Math.hypot(ex, ez) || 1;
  const mid = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 };
  const inw = { x: it.inward[0], z: it.inward[1] };
  return { a, b, mid, inw, along: { x: ex / w, z: ez / w }, w, wallT: it.wall_t ?? 0.5, ceiling: it.ceiling ?? 3.0, doorH: it.door_h ?? 2.4 };
}

// Where a walker of `type` stands to break in (outside, on its own cells,
// within 3 m of the door for a triceratops), or null when it cannot get there.
export function standFor(nav, it, type, front = 2) {
  const D = doorOf(it), bit = BIT[type];
  // the pivot `front` behind the nose; the nose TRIKE_STAND (trike) or
  // TREX_STAND (T. rex) out from the door
  const back = front + (type === 'trike' ? BREAK.TRIKE_STAND : BREAK.TREX_STAND);
  const want = { x: D.mid.x - D.inw.x * back, z: D.mid.z - D.inw.z * back };
  const k = nav.nearestOk(want.x, want.z, bit, 3);
  if (k < 0) return null;
  const x = nav.cx(k), z = nav.cz(k);
  const out = -((x - D.mid.x) * D.inw.x + (z - D.mid.z) * D.inw.z);
  if (out < 0.5) return null;                      // not outside the facade
  if (type === 'trike' && dist2(x, z, D.mid.x, D.mid.z) - front > 3.0) return null;   // the nose within 3 m of the door
  return { x, z };
}

// What a dinosaur does at this door: 'door' (triceratops rams it), 'facade'
// (T. rex breaks the wall and reaches in), 'walk' (raptor, or a door already
// broken wide enough), or 'none'.
export function planBreakin(nav, it, d) {
  if (!it || !it.door || !it.inward) return { kind: 'none' };
  const type = d.type;
  if (type === 'raptor') return { kind: 'walk' };
  const stand = standFor(nav, it, type, d.kind ? d.kind.front : 3);
  if (type === 'trike') {
    // walk in only where a ram has opened the nav; a facade broken by a
    // T. rex is only drawn, so the triceratops rams it too
    if ((it._broken === 'door' || it._broken === 'facade') && it._navPatched) return { kind: 'walk', stand };
    return stand ? { kind: 'door', stand } : { kind: 'none' };
  }
  return stand ? { kind: 'facade', stand } : { kind: 'none' };
}

// ---------------------------------------------------------------- the nav grid in memory
function pointInPoly(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) c = !c;
  }
  return c;
}

// Write `bit` on window cell k, and on the island's grid behind a CityNav
// window (so the patch survives a move of the window).
function setBit(nav, k, bit) {
  if (nav.writeK) { nav.writeK(k, bit, true); return; }   // over bits (city.js BitNav): the window and beyond
  nav.mask[k] |= bit;
  if (nav.full && nav.j0 !== undefined) {
    const j = k % nav.w, i = (k - j) / nav.w;
    nav.full[(nav.i0 + i) * nav.fw + nav.j0 + j] |= bit;
  }
}

// The triceratops' door: bit 8 on the interior's cells (hero cells) with at
// least TRIKE_CLEAR to anything the hero cannot stand on, and on a passage
// TRIKE_DOOR wide through the wall from PASS_OUT outside to PASS_IN inside
// (made deeper, up to PASS_IN_MAX, until it meets the room's cells). The
// components of bit 8 are joined to the street's. Returns { added, inside,
// connected, passIn }.
export function patchNavForTrike(nav, it) {
  const D = doorOf(it), bit = BIT.trike, c = nav.cell;
  const poly = it.poly;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  x0 -= 4; z0 -= 4; x1 += 4; z1 += 4;
  const j0 = Math.max(0, nav.col(x0)), j1 = Math.min(nav.w - 1, nav.col(x1));
  const i0 = Math.max(0, nav.row(z0)), i1 = Math.min(nav.h - 1, nav.row(z1));
  if (j1 < j0 || i1 < i0) return { added: 0, inside: 0, connected: false };
  const W = j1 - j0 + 1, H = i1 - i0 + 1, m = nav.mask;
  // chamfer distance (m) to the nearest cell the hero cannot stand on
  const dist = new Float32Array(W * H);
  for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) dist[i * W + j] = (m[(i0 + i) * nav.w + j0 + j] & BIT.hero) ? 1e9 : 0;
  const d1 = c, d2 = c * Math.SQRT2;
  for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
    const k = i * W + j; let v = dist[k];
    if (j > 0) v = Math.min(v, dist[k - 1] + d1);
    if (i > 0) { v = Math.min(v, dist[k - W] + d1); if (j > 0) v = Math.min(v, dist[k - W - 1] + d2); if (j < W - 1) v = Math.min(v, dist[k - W + 1] + d2); }
    dist[k] = v;
  }
  for (let i = H - 1; i >= 0; i--) for (let j = W - 1; j >= 0; j--) {
    const k = i * W + j; let v = dist[k];
    if (j < W - 1) v = Math.min(v, dist[k + 1] + d1);
    if (i < H - 1) { v = Math.min(v, dist[k + W] + d1); if (j < W - 1) v = Math.min(v, dist[k + W + 1] + d2); if (j > 0) v = Math.min(v, dist[k + W - 1] + d2); }
    dist[k] = v;
  }
  // a hero cell's centre is at least nav.radius.hero from the walls already
  const need = BREAK.TRIKE_CLEAR - (nav.radius && nav.radius.hero ? nav.radius.hero : 0.35) + c * 0.5;
  const added = new Set();
  let inside = 0;
  for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
    const x = nav.x0 + (j0 + j + 0.5) * c, z = nav.z0 + (i0 + i + 0.5) * c;
    if (!pointInPoly(poly, x, z)) continue;
    if (dist[i * W + j] < need) continue;
    const k = (i0 + i) * nav.w + j0 + j;
    if (!(m[k] & bit)) added.add(k);
    inside++;
  }
  // the passage, deepened until it touches the room's cells
  const half = BREAK.TRIKE_DOOR / 2;
  const passage = (pin) => {
    const out = [];
    const r = Math.max(half, pin, BREAK.PASS_OUT) + 1;
    for (let jj = nav.col(D.mid.x - r); jj <= nav.col(D.mid.x + r); jj++) for (let ii = nav.row(D.mid.z - r); ii <= nav.row(D.mid.z + r); ii++) {
      if (jj < 0 || ii < 0 || jj >= nav.w || ii >= nav.h) continue;
      const x = nav.x0 + (jj + 0.5) * c, z = nav.z0 + (ii + 0.5) * c;
      const u = (x - D.mid.x) * D.along.x + (z - D.mid.z) * D.along.z;
      const v = (x - D.mid.x) * D.inw.x + (z - D.mid.z) * D.inw.z;
      if (Math.abs(u) > half || v < -BREAK.PASS_OUT || v > pin) continue;
      const k = ii * nav.w + jj;
      // the broken wall itself always; the street and the room only where she can stand
      if (v > -0.2 && v < D.wallT + 0.1) out.push(k);
      else if (m[k] & BIT.hero) out.push(k);
    }
    return out;
  };
  let pin = BREAK.PASS_IN, pass = passage(pin);
  const touches = (cells) => cells.some((k) => {
    const j = k % nav.w, i = (k - j) / nav.w;
    for (const [oj, oi] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (i + oi) * nav.w + j + oj; if (added.has(q) || ((m[q] & bit) && pointInPoly(poly, nav.cx(q), nav.cz(q)))) return true; }
    return false;
  });
  while (!touches(pass) && pin < BREAK.PASS_IN_MAX) { pin += 0.25; pass = passage(pin); }
  for (const k of pass) if (!(m[k] & bit)) added.add(k);
  for (const k of added) setBit(nav, k, bit);
  // kept in world coordinates (the city's window moves), for resetBreaks()
  it._navAdded = (it._navAdded || []).concat([...added].map((k) => [nav.cx(k), nav.cz(k)]));
  breakGen++;
  // join the components: everything new takes the label of the street cell outside
  const stand = nav.nearestOk(D.mid.x - D.inw.x * (BREAK.PASS_OUT + 0.5), D.mid.z - D.inw.z * (BREAK.PASS_OUT + 0.5), bit, 3);
  let connected = false, reached = 0;
  if (stand >= 0) {
    const comp = nav.comp && nav.comp[bit];
    const lab = comp ? comp[stand] : 0;
    const seen = new Set([stand]), q = [stand];
    for (let h = 0; h < q.length; h++) {
      const k = q[h], j = k % nav.w, i = (k - j) / nav.w;
      if (pointInPoly(poly, nav.cx(k), nav.cz(k)) && (k % 1 === 0)) reached++;
      for (const [oj, oi] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jj = j + oj, ii = i + oi;
        if (jj < 0 || ii < 0 || jj >= nav.w || ii >= nav.h) continue;
        const nk = ii * nav.w + jj;
        if (seen.has(nk) || !(m[nk] & bit)) continue;
        // stay near the house: the street's component is already labelled
        if (!added.has(nk) && !pointInPoly(poly, nav.cx(nk), nav.cz(nk)) && dist2(nav.cx(nk), nav.cz(nk), D.mid.x, D.mid.z) > 6) continue;
        seen.add(nk); q.push(nk);
        if (comp) { if (nav.setLabel) nav.setLabel(bit, nk, lab); else comp[nk] = lab; }
      }
    }
    connected = reached > 0;
  }
  it._navPatched = true;
  return { added: added.size, inside, reached, connected, passIn: pin };
}

// Spela igen: every door and facade whole again. The trike's cells come out
// of the nav (window and island grid), the components are counted again,
// _broken and _navPatched are cleared, BreakFx loses its holes, stones and
// dust, and every dinosaur forgets its paths. Not on Försök igen: the broken
// houses stay broken within the round, as the dead stay dead.
//   resetBreaks(level, { nav, fx, dinos, onNavChanged }) -> number of houses mended
export function resetBreaks(level, { nav = level && level.nav, fx = null, dinos = [], onNavChanged = null } = {}) {
  let mended = 0, cells = 0;
  for (const it of (level && level.interiors) || []) {
    if (!it._navAdded && !it._broken && !it._navPatched) continue;
    for (const [x, z] of it._navAdded || []) { clearBit(nav, x, z, BIT.trike); cells++; }
    it._navAdded = null; it._navPatched = false; it._broken = null;
    mended++;
  }
  if (cells && nav) {
    if (nav.recountIsland) nav.recountIsland(BIT.trike);                // CityNav: the island's labels again (about 100 ms, on Spela igen)
    else if (nav._lazyComp) nav.comp = nav._lazyComp();
    else if (nav._components && nav.comp) nav.comp[BIT.trike] = nav._components(BIT.trike);
  }
  breakGen++;
  for (const d of dinos || []) { d.trail = null; d._seedCache = null; d._wide = null; }
  if (fx && fx.reset) fx.reset();
  if (onNavChanged) onNavChanged();
  return mended;
}

function clearBit(nav, x, z, bit) {
  if (!nav) return;
  if (nav.writeAt) { nav.writeAt(x, z, bit, false); return; }
  const k = nav.index(x, z);
  if (k >= 0) nav.mask[k] &= ~bit;
  if (nav.full && nav.fx0 !== undefined) {
    const j = Math.floor((x - nav.fx0) / nav.cell), i = Math.floor((z - nav.fz0) / nav.cell);
    if (j >= 0 && i >= 0 && j < nav.fw && i < nav.fh) nav.full[i * nav.fw + j] &= ~bit;
  }
}

// ---------------------------------------------------------------- the long way round
// dinos.js _toward plans in a window 16 m round the target and the animal.
// A summon round a block (Stortorget to Storkyrkans gård, 47 m straight)
// found no way: the animal looked about, left and wandered (domarna
// 2026-10-29: 13 of 21 arrivals never came within 47 m of her; mission 3's
// T. rex never reached the yard). For an animal that is sent somewhere
// (a summon, a break-in, a roam, a scare) and finds nothing, a wider field:
// WIDE_PAD round both, then WIDE_PAD2 once, at most WIDE_MAX a side, one
// new field per frame for all animals, cached per target cell.
const WIDE_PAD = 40, WIDE_PAD2 = 90, WIDE_MAX = 300;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
let breakGen = 0;
const wideStats = { fields: 0, ms: 0, maxMs: 0, used: 0, failed: 0 };
export function wideFieldStats() { return { ...wideStats, ms: +wideStats.ms.toFixed(1), maxMs: +wideStats.maxMs.toFixed(2) }; }

function wideField(nav, bit, seed, ax, az, pad) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const sj = seed % nav.w, si = (seed - sj) / nav.w;
  const aj = clamp(nav.col(ax), 0, nav.w - 1), ai = clamp(nav.row(az), 0, nav.h - 1);
  const p = Math.ceil(pad / nav.cell), cap = Math.ceil(WIDE_MAX / nav.cell);
  let j0 = Math.max(0, Math.min(sj, aj) - p), j1 = Math.min(nav.w - 1, Math.max(sj, aj) + p);
  let i0 = Math.max(0, Math.min(si, ai) - p), i1 = Math.min(nav.h - 1, Math.max(si, ai) + p);
  if (j1 - j0 > cap) { const c = (sj + aj) >> 1; j0 = Math.max(0, c - (cap >> 1)); j1 = Math.min(nav.w - 1, j0 + cap); }
  if (i1 - i0 > cap) { const c = (si + ai) >> 1; i0 = Math.max(0, c - (cap >> 1)); i1 = Math.min(nav.h - 1, i0 + cap); }
  const W = j1 - j0 + 1, H = i1 - i0 + 1, m = nav.mask, NW = nav.w;
  const dist = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  if (sj >= j0 && sj <= j1 && si >= i0 && si <= i1) { const s0 = (si - i0) * W + (sj - j0); q[qt++] = s0; dist[s0] = 0; }
  const ok = (x, y) => (m[(i0 + y) * NW + j0 + x] & bit) !== 0;
  while (qh < qt) {
    const k = q[qh++], x = k % W, y = (k - x) / W, dk = dist[k] + 1;
    for (let d = 0; d < 8; d++) {
      const nx = x + N8[d][0], ny = y + N8[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nk = ny * W + nx;
      if (dist[nk] >= 0 || !ok(nx, ny)) continue;
      if (d >= 4 && (!ok(nx, y) || !ok(x, ny))) continue;
      dist[nk] = dk; q[qt++] = nk;
    }
  }
  if (t0) { const ms = performance.now() - t0; wideStats.ms += ms; wideStats.maxMs = Math.max(wideStats.maxMs, ms); }
  wideStats.fields++;
  return { at(k) { const j = k % NW, i = (k - j) / NW; return j < j0 || j > j1 || i < i0 || i > i1 ? -1 : dist[(i - i0) * W + (j - j0)]; } };
}

function steerWide(nav, f, bit, x, z, look = 28) {
  let k = nav.index(x, z);
  if (k < 0 || f.at(k) < 0) {
    k = nav.nearestOk(x, z, bit, 3);
    if (k < 0 || f.at(k) < 0) return null;
    return { x: nav.cx(k), z: nav.cz(k) };
  }
  const m = nav.mask, W = nav.w;
  let best = k, first = -1, cur = k;
  for (let s = 0; s < look; s++) {
    const x0 = cur % W, y0 = (cur - x0) / W;
    let nb = -1, nd = f.at(cur);
    for (let d = 0; d < 8; d++) {
      const nx = x0 + N8[d][0], ny = y0 + N8[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= nav.h) continue;
      const nk = ny * W + nx;
      if (d >= 4 && (!(m[y0 * W + nx] & bit) || !(m[ny * W + x0] & bit))) continue;
      const v = f.at(nk);
      if (v >= 0 && v < nd) { nd = v; nb = nk; }
    }
    if (nb < 0) break;
    cur = nb;
    if (first < 0) first = cur;
    if (nav.gridLos(x, z, nav.cx(cur), nav.cz(cur), bit)) best = cur;
    if (f.at(cur) === 0) break;
  }
  if (best === k && first >= 0) best = first;
  return { x: nav.cx(best), z: nav.cz(best) };
}

// Is this animal sent somewhere (it does not just follow her)?
function sent(d) {
  return (d.state === 'search' && d.search && d.search.summon) || d.state === 'breach' || d.state === 'roam' || d.state === 'scare';
}

// ---------------------------------------------------------------- what you see and hear
// Decals, stones and dust for the break-ins and the T. rex through a
// facade. Materials are made once (call warm(renderer, camera) at boot,
// before compileAsync, so no shader is built in the middle of a fight).
export class BreakFx {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'breakfx';
    scene.add(this.group);
    this.holes = [];
    this.maxHoles = opts.maxHoles || 12;
    this.dustMat = new THREE.SpriteMaterial({ map: softDot(), color: 0x9c968c, transparent: true, depthWrite: false, opacity: 0 });
    this.dust = [];
    for (let i = 0; i < 64; i++) { const s = new THREE.Sprite(this.dustMat.clone()); s.visible = false; this.group.add(s); this.dust.push({ s, life: 0, max: 1, v: new THREE.Vector3() }); }
    const geo = new THREE.DodecahedronGeometry(1, 0);
    this.stoneMat = new THREE.MeshLambertMaterial({ color: 0x8d8478 });
    this.stones = new THREE.InstancedMesh(geo, this.stoneMat, 400);
    this.stones.count = 0;
    this.stones.castShadow = false;
    this.stones.receiveShadow = true;
    this.stones.frustumCulled = false;
    this.group.add(this.stones);
    this.nStones = 0;
    // door: the triceratops' 2.6 x 2.8 m round a 1.4 x 2.4 m doorway;
    // facade: the T. rex's 3 x 3.5 m round the same doorway (every door on
    // the island is 1.4 x 2.4 m, city.json); wall: a corner the T. rex broke
    // coming out (director.js), no opening
    this.holeTex = { door: holeTexture([1.4 / 2.6, 2.4 / 2.8], 7), facade: holeTexture([1.4 / 3, 2.4 / 3.5], 11), wall: holeTexture(null, 13) };
    this.holeMat = { door: holeMaterial(this.holeTex.door), facade: holeMaterial(this.holeTex.facade), wall: holeMaterial(this.holeTex.wall) };
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._e = new THREE.Euler();
    this.shake = opts.shake || (() => {});
  }

  // A plane on each material so the programs are built at boot.
  warm(renderer, camera) {
    const tmp = [];
    for (const m of [...Object.values(this.holeMat), this.stoneMat]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), m); o.position.set(0, -50, 0); this.group.add(o); tmp.push(o); }
    for (const d of this.dust.slice(0, 1)) { d.s.visible = true; d.s.position.set(0, -50, 0); }
    try { renderer.compile(this.scene, camera); } catch (e) { /* old three */ }
    for (const o of tmp) { this.group.remove(o); o.geometry.dispose(); }
    this.dust[0].s.visible = false;
  }

  // A broken edge round an opening in a facade, as a decal 3 cm off the
  // wall on the street side. kinds 'door' and 'facade' keep the doorway
  // clear (it is an opening in the mesh, and the room shows through it);
  // round it, and all over 'wall', the wall is broken but not through: the
  // rubble and brick under the plaster (the hole is drawn, not cut). house:
  // hidden while that house is cut away (the facade is gone then).
  hole({ x, z, nx, nz, w, h, kind = 'facade', house = null, y0 = 0 }) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.holeMat[kind]);
    m.position.set(x + nx * 0.03, y0 + h / 2, z + nz * 0.03);
    m.rotation.set(0, Math.atan2(nx, nz), 0);
    m.renderOrder = 2;
    m.userData.house = house;
    this.group.add(m);
    this.holes.push(m);
    if (this.holes.length > this.maxHoles) { const o = this.holes.shift(); this.group.remove(o); o.geometry.dispose(); }
    return m;
  }

  // Stones on the ground in front of (x, z), thrown along (nx, nz).
  rubble({ x, z, n = 16, nx = 0, nz = 0, spread = 2.5, size = [0.06, 0.26] }) {
    const r = Math.random;
    for (let i = 0; i < n; i++) {
      const k = this.nStones++ % this.stones.instanceMatrix.count;
      const a = r() * Math.PI * 2, d = r() * spread;
      const s = size[0] + Math.pow(r(), 2) * (size[1] - size[0]);
      this._p.set(x + Math.cos(a) * d * 0.6 + nx * d * 0.8, s * 0.45, z + Math.sin(a) * d * 0.6 + nz * d * 0.8);
      this._e.set(r() * 3, r() * 3, r() * 3);
      this._q.setFromEuler(this._e);
      this._s.set(s, s * (0.5 + r() * 0.5), s * (0.7 + r() * 0.5));
      this._m.compose(this._p, this._q, this._s);
      this.stones.setMatrixAt(k, this._m);
    }
    this.stones.count = Math.min(this.nStones, this.stones.instanceMatrix.count);
    this.stones.instanceMatrix.needsUpdate = true;
  }

  // A cloud of dust that rises and spreads for about 2.5 s.
  puff({ x, y = 1.5, z, r = 2, n = 16 }) {
    let used = 0;
    for (const d of this.dust) {
      if (d.life > 0) continue;
      d.life = d.max = 1.8 + Math.random() * 1.4;
      d.s.position.set(x + (Math.random() - 0.5) * r, y * (0.3 + Math.random()), z + (Math.random() - 0.5) * r);
      d.v.set((Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 1.6);
      d.size = r * (0.5 + Math.random() * 0.6);
      d.s.visible = true;
      if (++used >= n) break;
    }
  }

  // The director's fx(name, opts) in one call.
  fx(name, o) {
    if (name === 'hole') return this.hole(o);
    if (name === 'rubble') return this.rubble(o);
    if (name === 'dust') return this.puff(o);
    if (name === 'shake') return this.shake(o.s);
  }

  update(dt, level) {
    const inside = level && level.inside ? level.inside.house : null;
    for (const h of this.holes) h.visible = !(inside && h.userData.house === inside);
    for (const d of this.dust) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) { d.s.visible = false; continue; }
      const k = 1 - d.life / d.max;
      d.s.position.addScaledVector(d.v, dt);
      d.v.multiplyScalar(Math.exp(-dt * 0.8));
      d.s.scale.setScalar(d.size * (0.6 + k * 1.6));
      d.s.material.opacity = 0.55 * Math.sin(Math.min(1, k * 4) * Math.PI / 2) * (1 - k);
    }
  }

  reset() {
    for (const h of this.holes) { this.group.remove(h); h.geometry.dispose(); }
    this.holes = [];
    this.nStones = 0; this.stones.count = 0;
    for (const d of this.dust) { d.life = 0; d.s.visible = false; }
  }
}

// A decal on a facade is part of the wall: it opens with the wall round her
// (the dither hole), goes with the cutaway and rides the hills as the
// facade does (addDitherHole, level.js), so it does not stand alone between
// the camera and her where the wall has opened.
function holeMaterial(map) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.04, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, toneMapped: true });
  addDitherHole(m);
  return m;
}

function canvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

function softDot() {
  const c = canvas(64, 64);
  if (!c) return null;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// A ragged break with lighter broken plaster at its rim and the wall's
// rubble and brick inside, darker into the break and under its upper edge.
// (Until 2026-11-21 the inside was one flat near-black, 97 % opaque: a 3 x
// 3.5 m disc that read as a black blob on the screen, Kim: "en stor svart
// blaffa", and over a shop's doorway it hid the room and her as she walked
// through.) open: the doorway kept clear, as fractions of the decal's width
// and height from the ground (it is an opening in the mesh), or null.
function holeTexture(open, seed) {
  const W = 256, H = 256, c = canvas(W, H);
  if (!c) return null;
  const g = c.getContext('2d');
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const ringPts = (cx, cy, rx, ry, jag) => {
    const p = [];
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, k = 1 - jag * r(); p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
    return p;
  };
  const path = (p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const cy = open ? H * 0.58 : H * 0.55;
  g.fillStyle = 'rgba(150,138,122,0.95)';      // broken plaster and stone at the rim
  path(ringPts(W / 2, cy, W * 0.49, H * 0.46, 0.16)); g.fill();
  const inner = ringPts(W / 2, cy, W * 0.42, H * 0.40, 0.18);
  const top = Math.min(...inner.map((q) => q[1])), bot = Math.max(...inner.map((q) => q[1]));
  g.save();
  path(inner); g.clip();
  // the wall behind the plaster: lime mortar with rubble stone and old brick
  g.fillStyle = 'rgb(112,100,88)'; g.fillRect(0, 0, W, H);
  for (let y = 0, row = 0; y < H; y += 7, row++) {
    for (let x = -((row % 2) * 9); x < W; x += 18) {
      const k = r(), stone = r() < 0.3;
      const col = stone ? [118 + 24 * k, 112 + 20 * k, 100 + 16 * k] : [128 + 30 * k, 78 + 16 * k, 60 + 10 * k];
      g.fillStyle = `rgb(${col.map((v) => v | 0).join(',')})`;
      g.fillRect(x + 1, y + 1, stone ? 26 : 16, 5);
    }
  }
  // depth: darker into the middle of the break and under its upper edge,
  // which shades the inside; never black
  const rg = g.createRadialGradient(W / 2, cy, 0, W / 2, cy, W * 0.42);
  rg.addColorStop(0, 'rgba(24,18,14,0.42)'); rg.addColorStop(0.7, 'rgba(24,18,14,0.18)'); rg.addColorStop(1, 'rgba(24,18,14,0.05)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  const lg = g.createLinearGradient(0, top, 0, top + (bot - top) * 0.3);
  lg.addColorStop(0, 'rgba(20,16,12,0.45)'); lg.addColorStop(1, 'rgba(20,16,12,0)');
  g.fillStyle = lg; g.fillRect(0, 0, W, H);
  g.restore();
  // cracks out from the rim
  g.strokeStyle = 'rgba(40,34,30,0.8)'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2; let x = W / 2 + Math.cos(a) * W * 0.44, y = cy + Math.sin(a) * H * 0.42;
    g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += Math.cos(a + (r() - 0.5)) * 9; y += Math.sin(a + (r() - 0.5)) * 9; g.lineTo(x, y); }
    g.stroke();
  }
  // the ground line: nothing below the street
  g.clearRect(0, H - 2, W, 2);
  if (open) {
    const dw = W * open[0], dh = H * open[1];
    g.clearRect((W - dw) / 2, H - dh, dw, dh);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---------------------------------------------------------------- Dino, extended
export function extendDino(Dino, env = {}) {
  const P = Dino.prototype;
  if (P._drama) return env;
  P._drama = true;
  const orig = { update: P.update, hear: P.hear, spawn: P.spawn, toward: P._toward };

  // The long way round for an animal that is sent (see wideField above).
  P._toward = function (ctx, x, z) {
    const r = orig.toward.call(this, ctx, x, z);
    if (r || !sent(this)) return r;
    const nav = ctx.nav, seed = this._seedCache ? this._seedCache.seed : -1;
    if (seed < 0) return null;
    const key = seed + ':' + (nav.gen ?? 0) + ':' + breakGen;
    // this frame's field is taken by another animal: straight at it for one
    // frame (a null would end the summon's goto in dinos.js)
    const wait = () => ({ x: nav.cx(seed), z: nav.cz(seed), d: dist2(this.pos.x, this.pos.z, nav.cx(seed), nav.cz(seed)), end: { x: nav.cx(seed), z: nav.cz(seed) }, wait: true });
    let W = this._wide;
    if (!W || W.key !== key || (W.pad === WIDE_PAD && W.failed && !W.f2)) {
      if (W && W.key === key && W.failed) {
        if (env._wideT === ctx.t) return wait();             // one new field per frame for everyone
        env._wideT = ctx.t;
        W.f2 = true; W.pad = WIDE_PAD2; W.f = wideField(nav, this.bit, seed, this.pos.x, this.pos.z, WIDE_PAD2); W.failed = false;
      } else {
        if (env._wideT === ctx.t) return wait();
        env._wideT = ctx.t;
        W = this._wide = { key, pad: WIDE_PAD, f: wideField(nav, this.bit, seed, this.pos.x, this.pos.z, WIDE_PAD), failed: false, f2: false };
      }
    }
    const st = steerWide(nav, W.f, this.bit, this.pos.x, this.pos.z);
    if (!st) { W.failed = true; wideStats.failed++; return null; }
    wideStats.used++;
    const tx = nav.cx(seed), tz = nav.cz(seed);
    return { x: st.x, z: st.z, d: dist2(this.pos.x, this.pos.z, tx, tz), end: { x: tx, z: tz } };
  };

  P.spawn = function (x, z, t) {
    if (this._rulesBase) this.rules = this._rulesBase;
    if (this._leaderScale) { this.model.scale.setScalar(this.kind.scale); this._leaderScale = 0; for (const m of this.mats) if (m.userData.baseColor) m.color.copy(m.userData.baseColor); }
    this.leader = false; this.boss = false; this.mission = false; this.arrivalKind = null; this.br = null; this.scr = null; this.rm = null; this.dv = null; this._cap = null; this.breaching = null;
    orig.spawn.call(this, x, z, t);
    this.spawnedAt = t;
  };

  // A shot does not turn back an animal that is running from something,
  // or one that is breaking in (it already knows where she is).
  P.hear = function (t, x, z, sound, hide) {
    if (this.state === 'scare' || this.state === 'breach' || this.state === 'drive') { const h = hide || this.hideRef; if (h && h.reveal) h.reveal(t); return; }
    return orig.hear.call(this, t, x, z, sound, hide);
  };

  P.summon = function (t, x, z, hunt = false) {
    if (this.dead) return;
    if (this.state === 'chase' || this.state === 'windup' || this.state === 'charge' || this.state === 'breach') return;
    this.lastKnown = { x, z };
    this.trail = null; this.trailExact = true; this._seedCache = null; this.goal = null;
    this.home = [x, z];
    this.state = 'search';
    this.search = { phase: 'goto', since: t, lostAt: t, summon: true, until: t + 70, fast: hunt };
  };

  P.scare = function (t, x, z, s = 6, nav = null) {
    if (this.dead) return;
    const dx = this.pos.x - x, dz = this.pos.z - z, L = Math.hypot(dx, dz) || 1;
    this.scr = { x, z, until: t + s, ux: dx / L, uz: dz / L, tx: null, tz: null };
    this.state = 'scare'; this.attackT = -1; this.search = null; this.trail = null; this._seedCache = null;
  };

  P.roam = function (t, x, z) {
    if (this.dead) return;
    this.rm = { x, z, until: t + 90 };
    this.state = 'roam'; this.trail = null; this._seedCache = null; this.goal = null;
  };

  P.drive = function (t, runners, s = 6) {
    if (this.dead) return;
    this.dv = { runners, until: t + s };
    this.state = 'drive'; this.trail = null; this._seedCache = null;
  };

  P.sightCap = function (r, until) { this._cap = { r, until }; };

  P.makeLeader = function (t = 0) {
    this.leader = true;
    this._leaderScale = BREAK.LEADER_SCALE;
    this.model.scale.setScalar(this.kind.scale * BREAK.LEADER_SCALE);
    this.hp = BREAK.LEADER_HP;
    for (const m of this.mats) { if (!m.userData.baseColor) m.userData.baseColor = m.color.clone(); m.color.copy(m.userData.baseColor).multiplyScalar(0.55); }
    this.nextLeaderCall = t + 2;
  };

  // Break into `it` (an entry of level.interiors): the triceratops rams the
  // door, the T. rex breaks the facade and reaches in, a raptor walks in.
  P.breach = function (it, t = 0) {
    if (this.dead || !it) return false;
    if (this.type === 'raptor') { const D = doorOf(it); this.summon(t, D.mid.x + D.inw.x, D.mid.z + D.inw.z, true); return true; }
    this.br = { it, phase: 'approach', since: t, D: doorOf(it), plan: null };
    this.state = 'breach'; this.attackT = -1; this.search = null; this.trail = null; this._seedCache = null;
    return true;
  };

  P.update = function (dt, ctx) {
    if (this.removed) return;
    if (!this.dead) {
      pre(this, dt, ctx, env);
      const h = STATES[this.state];
      if (h) { h(this, dt, ctx, env); return; }
      if (this.leader && this.state === 'chase' && leaderChase(this, dt, ctx)) { leaderCall(this, ctx, env); return; }
    }
    const was = this.attackT;
    // a summon that ends (it got there and saw nobody, or found no way) is
    // not a hunter giving up: missions.js counts dino_gave_up as T. rex
    // having lost her (mission 2's hiding), so it is logged under its own name
    const S = this.search;
    if (this.state === 'search' && S && S.summon && ctx.log) {
      const lg = ctx.log, id = this.id;
      ctx.log = (e) => lg(e && e.name === 'dino_gave_up' && e.id === id ? { ...e, name: 'dino_summon_end' } : e);
      try { orig.update.call(this, dt, ctx); } finally { ctx.log = lg; }
    } else orig.update.call(this, dt, ctx);
    // an attack on her begins: the director counts it (env.onAttack)
    if (was < 0 && this.attackT >= 0 && env.onAttack) env.onAttack(this);
    if (this.leader && !this.dead) leaderCall(this, ctx, env);
  };

  return env;
}

// Per frame, before the step: the sight cap, a summon that must not sniff
// for her or give up after 8 s, and the automatic break-in.
function pre(d, dt, ctx, env) {
  const t = ctx.t;
  if (!d._rulesBase) d._rulesBase = d.rules;
  if (d._cap) {
    if (t < d._cap.until) { if (d.rules === d._rulesBase) d.rules = { ...d._rulesBase, detect: d._cap.r }; }
    else { d.rules = d._rulesBase; d._cap = null; }
  }
  const S = d.search;
  if (d.state === 'search' && S && S.summon) {
    if (S.phase === 'goto') { if (t < S.until) S.since = t; }   // dinos.js gives up a goto after 8 s; a summon walks 60 to 120 m
    if (S.phase === 'sniff') { S.phase = 'leave'; S.since = t; S.until = t + 12; d.trail = null; }   // the sniff follows her real track: a summoned animal does not know it
  }
  if (env.autoBreach !== false && t >= (d._noBreachUntil ?? -1) && (d.type === 'trike' || d.type === 'trex') && (d.state === 'chase' || (d.state === 'search' && !(S && S.summon))) && env.level && env.level.interiorAt) {
    const h = ctx.hero;
    if (!h.dead && t - (d.lastSeen ?? -99) < BREAK.AUTO_SEEN) {
      const it = env.level.interiorAt(h.pos.x, h.pos.z);
      if (it && it.door && it.inward) {
        const D = doorOf(it);
        if (dist2(d.pos.x, d.pos.z, D.mid.x, D.mid.z) < BREAK.AUTO_R) {
          const plan = planBreakin(ctx.nav, it, d);
          if (plan.kind === 'door' || plan.kind === 'facade' || (plan.kind === 'walk' && d.type === 'trex')) d.breach(it, t);
        }
      }
    }
  }
}

// The tail of dinos.js's update for a state handled here: turn, move on the
// nav grid, clips from the distance covered.
function moveTail(d, dt, ctx, moveH, speed, gait) {
  const R = d.rules;
  d.heading = turnToward(d.heading, moveH, R.turn * dt);
  const align = clamp(Math.cos(wrap(moveH - d.heading)), 0.15, 1);
  const v = speed * align;
  const px = d.pos.x, pz = d.pos.z;
  d._move(dt, ctx, Math.sin(d.heading) * v, -Math.cos(d.heading) * v);
  const real = dist2(px, pz, d.pos.x, d.pos.z) / Math.max(dt, 1e-4);
  d.realV = damp(d.realV || 0, real, 12, dt);
  let g = gait;
  if (g === 'run' && d.realV < 0.5 * R.run) g = d.realV < 0.2 ? 'idle' : 'walk';
  if (g === 'idle' && d.realV > 0.6) g = 'walk';
  d._unstick(dt, ctx, v);
  d._anim(dt, d.realV, ctx, g);
}

function flash(d, dt) {
  d.flash = Math.max(0, d.flash - dt * 12);
  for (const m of d.mats) m.emissive.setRGB(d.flash * 0.45, d.flash * 0.1, d.flash * 0.06);
}

// Seen: as in dinos.js update (the Hide's rules), switching to the chase.
function spotted(d, ctx) {
  const h = ctx.hero, dd = dist2(d.pos.x, d.pos.z, h.pos.x, h.pos.z);
  const hide = ctx.hide || ctx.nav.hide || null;
  if (hide && hide.sync) hide.sync(ctx.t, h);
  if (!d._sees(ctx, dd, hide)) return false;
  d.state = 'chase'; d.search = null; d.lastSeen = ctx.t; d.lastKnown = { x: h.pos.x, z: h.pos.z }; d.trailExact = false;
  ctx.sound.play(d.snd.spot, d.headPos());
  ctx.log({ type: 'game', name: 'dino_spotted', id: d.id, dino: d.type });
  return true;
}

const STATES = {
  scare(d, dt, ctx) {
    flash(d, dt);
    const S = d.scr, t = ctx.t, nav = ctx.nav;
    // a reachable point SCARE_D away, within 70 deg of straight away from the scare
    if (S.tx === null) {
      const comp = nav.comp && nav.comp[d.bit], here = nav.nearestOk(d.pos.x, d.pos.z, d.bit, 3);
      const a0 = Math.atan2(S.ux, -S.uz);
      for (let i = 0; i < 16 && S.tx === null; i++) {
        const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.16;
        const k = nav.nearestOk(d.pos.x + Math.sin(a) * BREAK.SCARE_D, d.pos.z - Math.cos(a) * BREAK.SCARE_D, d.bit, 6);
        if (k >= 0 && (!comp || here < 0 || comp[k] === comp[here])) { S.tx = nav.cx(k); S.tz = nav.cz(k); }
      }
      if (S.tx === null) { S.tx = d.pos.x + S.ux * BREAK.SCARE_D; S.tz = d.pos.z + S.uz * BREAK.SCARE_D; }
    }
    const st = d._toward(ctx, S.tx, S.tz);
    if (t >= S.until || (st && st.d < 2)) { d.state = 'wander'; d.home = [d.pos.x, d.pos.z]; d.idleUntil = t + 0.5; d.scr = null; d.trail = null; d._anim(dt, 0, ctx, 'idle'); return; }
    // no path: straight away from it, the walls slide it along
    const h = st ? headingOf(st.x - d.pos.x, st.z - d.pos.z) : Math.atan2(S.ux, -S.uz);
    moveTail(d, dt, ctx, h, d.rules.run, 'run');
  },

  roam(d, dt, ctx) {
    flash(d, dt);
    if (spotted(d, ctx)) { d.rm = null; return; }
    const S = d.rm, t = ctx.t;
    const st = d._toward(ctx, S.x, S.z);
    if (!st || st.d < 1.5 || t > S.until) { d.state = 'wander'; d.home = [d.pos.x, d.pos.z]; d.idleUntil = t + 1; d.rm = null; d.trail = null; d._anim(dt, 0, ctx, 'idle'); return; }
    moveTail(d, dt, ctx, headingOf(st.x - d.pos.x, st.z - d.pos.z), d.kind.walkGround * d.rules.walkTs * 1.2, 'walk');
  },

  drive(d, dt, ctx) {
    flash(d, dt);
    const S = d.dv, t = ctx.t;
    const live = S.runners.filter((p) => !p.inside && !p.boarded);
    if (t >= S.until || !live.length) { d.state = 'wander'; d.dv = null; d.idleUntil = t; d.trail = null; d._anim(dt, 0, ctx, 'idle'); return; }
    live.sort((a, b) => dist2(a.pos.x, a.pos.z, d.pos.x, d.pos.z) - dist2(b.pos.x, b.pos.z, d.pos.x, d.pos.z));
    const p = live[0], gap = dist2(p.pos.x, p.pos.z, d.pos.x, d.pos.z);
    const st = d._toward(ctx, p.pos.x, p.pos.z);
    if (!st) { d._anim(dt, 0, ctx, 'idle'); return; }
    const speed = gap > BREAK.DRIVE_GAP + 1 ? d.rules.run : gap < BREAK.DRIVE_GAP - 1 ? d.rules.run * 0.4 : Math.max(2, p.speed || 4);
    if (t > d.nextCall) { ctx.sound.play(d.snd.call, d.headPos()); d.nextCall = t + 2 + d.rng() * 2; }
    moveTail(d, dt, ctx, headingOf(st.x - d.pos.x, st.z - d.pos.z), speed, 'run');
  },

  breach(d, dt, ctx, env) {
    flash(d, dt);
    const B = d.br, t = ctx.t, h = ctx.hero, D = B.D, it = B.it;
    if (h.dead) { endBreach(d, ctx, 'wander'); d._anim(dt, 0, ctx, 'idle'); return; }
    const lv = env.level;
    const inIt = lv && lv.interiorAt ? lv.interiorAt(h.pos.x, h.pos.z) : null;
    const inHouse = !!inIt && (inIt === it || (inIt.house && inIt.house === it.house));
    // she left the house: back to the hunt (dinos.js), unless the body is already in
    if (!inHouse && B.phase !== 'reach' && B.phase !== 'charge') {
      if (spotted(d, ctx) || t - B.since > 3) { endBreach(d, ctx, d.state === 'chase' ? 'chase' : 'search'); return; }
    }
    if (!B.plan) {
      B.plan = planBreakin(ctx.nav, it, d);
      if (B.plan.kind === 'none') { endBreach(d, ctx, 'search'); return; }
      if (B.plan.kind === 'walk' && d.type === 'trike') { enterAfter(d, ctx); return; }
      if (d.type === 'trex' && (it._broken === 'facade')) B.phase = 'go_reach';
    }
    const R = d.rules, head = d.headPos();
    if (B.phase === 'approach' || B.phase === 'go_reach') {
      const s = B.plan.stand;
      const st = d._toward(ctx, s.x, s.z);
      if (!st) { endBreach(d, ctx, 'search'); return; }
      if (st.d > 0.8 && t - B.since < 25) { moveTail(d, dt, ctx, headingOf(st.x - d.pos.x, st.z - d.pos.z), R.run, 'run'); return; }
      B.phase = B.phase === 'go_reach' ? 'reach' : d.type === 'trike' ? 'windup' : 'smash';
      B.since = t; B.at = t;
      if (d.type === 'trike') ctx.sound.play('trike_snort', head);
      else ctx.sound.play('trex_roar', head, { force: true });
      ctx.log({ type: 'game', name: 'dino_breach', id: d.id, dino: d.type, it: it.id, phase: B.phase });
    }
    const inH = headingOf(D.inw.x, D.inw.z);
    if (B.phase === 'windup' || B.phase === 'smash') {
      d.heading = turnToward(d.heading, inH, R.turn * 1.5 * dt);
      d._anim(dt, 0, ctx, 'idle');
      d._place();
      if (B.phase === 'windup' && t - B.since >= BREAK.TRIKE_WIND) { B.phase = 'charge'; B.since = t; ctx.sound.play('trike_charge', head); }
      if (B.phase === 'smash' && t - B.since >= BREAK.TREX_WIND) { crumble(d, ctx, env); B.phase = 'reach'; B.since = t; B.lastSee = t; }
      return;
    }
    if (B.phase === 'charge') {
      d.heading = inH;
      d.pos.x += D.inw.x * R.charge * dt; d.pos.z += D.inw.z * R.charge * dt;
      const nose = (d.pos.x - D.mid.x) * D.inw.x + (d.pos.z - D.mid.z) * D.inw.z + d.kind.front;
      d._anim(dt, R.charge, ctx, 'run');
      d._place();
      if (nose >= 0.3) ram(d, ctx, env);
      return;
    }
    if (B.phase === 'reach') { reach(d, dt, ctx, env); return; }
  },
};

function endBreach(d, ctx, to) {
  const t = ctx.t;
  d.br = null;
  if (to === 'chase') { d.state = 'chase'; return; }
  if (to === 'wander') { d.state = 'wander'; d.goal = null; d.idleUntil = t + 0.5; return; }
  d.state = 'search';
  d._noBreachUntil = t + 30;
  d.lastKnown = d.lastKnown || { x: d.pos.x, z: d.pos.z };
  d.search = { phase: 'leave', since: t, until: t + 12, lostAt: t };
  d.trail = null; d._seedCache = null;
}

function enterAfter(d, ctx) {
  const h = ctx.hero, t = ctx.t;
  d.br = null;
  d.state = 'chase'; d.lastSeen = t; d.lastKnown = { x: h.pos.x, z: h.pos.z }; d.trailExact = false;
  d.trail = null; d._seedCache = null; d.cooldownUntil = t + 0.6; d.search = null;
}

// The triceratops hits the doorway: sound, shake, dust and stones, the
// broken edge, and the door 2.6 m wide in the nav grid.
function ram(d, ctx, env) {
  const it = d.br.it, D = d.br.D;
  ctx.sound.play('trike_impact', { x: D.mid.x, y: 1.2, z: D.mid.z }, { force: true });
  ctx.sound.play('drama_door_smash', { x: D.mid.x, y: 1.2, z: D.mid.z }, { force: true });
  ctx.shake(BREAK.SHAKE_DOOR);
  if (!it._navPatched) {
    const r = patchNavForTrike(ctx.nav, it);
    d.br.patch = r;
    ctx.log({ type: 'game', name: 'nav_patched', it: it.id, ...r });
    if (env.onNavChanged) env.onNavChanged(it);
  }
  if (!it._broken) it._broken = 'door';
  const fx = env.fx;
  if (fx) {
    fx.hole({ x: D.mid.x - D.inw.x * 0.02, z: D.mid.z - D.inw.z * 0.02, nx: -D.inw.x, nz: -D.inw.z, w: BREAK.TRIKE_DOOR, h: 2.8, kind: 'door', house: it.house });
    fx.rubble({ x: D.mid.x - D.inw.x * 0.6, z: D.mid.z - D.inw.z * 0.6, nx: -D.inw.x, nz: -D.inw.z, n: 22, spread: 2.2 });
    fx.rubble({ x: D.mid.x + D.inw.x * 0.8, z: D.mid.z + D.inw.z * 0.8, nx: D.inw.x, nz: D.inw.z, n: 10, spread: 1.6, size: [0.05, 0.18] });
    fx.puff({ x: D.mid.x, y: 1.4, z: D.mid.z, r: 2.4, n: 18 });
  }
  ctx.log({ type: 'game', name: 'dino_breach', id: d.id, dino: d.type, it: it.id, phase: 'rammed' });
  enterAfter(d, ctx);
}

// The T. rex breaks the facade: sound, shake, dust, stones and the hole.
function crumble(d, ctx, env) {
  const it = d.br.it, D = d.br.D;
  ctx.sound.play('drama_facade_crumble', { x: D.mid.x, y: 2, z: D.mid.z }, { force: true });
  ctx.shake(BREAK.SHAKE_FACADE);
  it._broken = 'facade';
  const fx = env.fx;
  if (fx) {
    fx.hole({ x: D.mid.x - D.inw.x * 0.02, z: D.mid.z - D.inw.z * 0.02, nx: -D.inw.x, nz: -D.inw.z, w: BREAK.TREX_HOLE[0], h: BREAK.TREX_HOLE[1], kind: 'facade', house: it.house });
    fx.rubble({ x: D.mid.x - D.inw.x * 0.8, z: D.mid.z - D.inw.z * 0.8, nx: -D.inw.x, nz: -D.inw.z, n: 34, spread: 3.2, size: [0.08, 0.34] });
    fx.puff({ x: D.mid.x - D.inw.x * 0.5, y: 2.2, z: D.mid.z - D.inw.z * 0.5, r: 3.2, n: 26 });
  }
  ctx.log({ type: 'game', name: 'dino_breach', id: d.id, dino: d.type, it: it.id, phase: 'crumbled' });
}

// The T. rex at the broken facade: the body in the street, the head in as
// far as she is (up to 4 m past the door line), bites what it sees from the
// head. Gives up after TREX_GIVEUP s without sight.
function reach(d, dt, ctx, env) {
  const B = d.br, D = B.D, t = ctx.t, h = ctx.hero, R = d.rules;
  const front = d.kind.front;
  const hide = ctx.hide || ctx.nav.hide || null;
  if (hide && hide.sync) hide.sync(t, h);
  const lv = env.level;
  const inIt = lv && lv.interiorAt ? lv.interiorAt(h.pos.x, h.pos.z) : null;
  const inHouse = !!inIt && (inIt === B.it || (inIt.house && inIt.house === B.it.house));
  const depth = (h.pos.x - D.mid.x) * D.inw.x + (h.pos.z - D.mid.z) * D.inw.z;
  const side = (h.pos.x - D.mid.x) * D.along.x + (h.pos.z - D.mid.z) * D.along.z;
  const want = clamp(depth - 0.9, 0.4, BREAK.TREX_REACH);
  const lat = clamp(side, -0.7, 0.7);
  // the head at `want` in: the body's pivot `front` behind it, never more than 0.6 m inside
  const bx = D.mid.x + D.inw.x * Math.min(want - front, 0.6) + D.along.x * lat;
  const bz = D.mid.z + D.inw.z * Math.min(want - front, 0.6) + D.along.z * lat;
  const px = d.pos.x, pz = d.pos.z;
  d.pos.x = damp(d.pos.x, bx, 3, dt); d.pos.z = damp(d.pos.z, bz, 3, dt);
  const inH = headingOf(D.inw.x, D.inw.z);
  const toH = headingOf(h.pos.x - d.pos.x, h.pos.z - d.pos.z);
  const off = clamp(wrap(toH - inH), -0.5, 0.5);
  d.heading = turnToward(d.heading, inH + off, R.turn * dt);
  const head = d.headPos();
  const headD = dist2(head.x, head.z, h.pos.x, h.pos.z);
  const sees = !h.dead && inHouse && ctx.nav.los(head.x, head.z, h.pos.x, h.pos.z) && (!hide || hide.canSee(t, head.x, head.z, d.heading, R.detect, h.pos.x, h.pos.z));
  if (sees) { B.lastSee = t; d.lastSeen = t; d.lastKnown = { x: h.pos.x, z: h.pos.z }; }
  // the bite, as dinos.js but from this head
  if (d.attackT >= 0) {
    const a = d.actions.attack, dur = a ? a.getClip().duration / a.timeScale : 0.8, prev = d.attackT;
    d.attackT += dt;
    if (prev < dur * R.hitAt && d.attackT >= dur * R.hitAt && headD < BREAK.TREX_BITE + 0.9 && sees) ctx.damageHero(R.bite, d);
    if (d.attackT >= dur) { d.attackT = -1; d.cooldownUntil = t + R.cooldown; }
  } else if (sees && headD < BREAK.TREX_BITE && t >= d.cooldownUntil) {
    d.attackT = 0;
    if (env.onAttack) env.onAttack(d);
    if (d.actions.attack) { d.actions.attack.reset().play(); d.actions.attack.timeScale = 1; }
    ctx.sound.play(d.snd.attack, head, { force: true });
    ctx.log({ type: 'game', name: 'dino_attack', id: d.id, dino: d.type, reach: +want.toFixed(2) });
  } else if (t > d.nextCall) { ctx.sound.play(d.snd.call, head); d.nextCall = t + 2.5 + d.rng() * 2; }
  B.headIn = +((head.x - D.mid.x) * D.inw.x + (head.z - D.mid.z) * D.inw.z).toFixed(2);
  B.bodyIn = +((d.pos.x - D.mid.x) * D.inw.x + (d.pos.z - D.mid.z) * D.inw.z).toFixed(2);
  const v = dist2(px, pz, d.pos.x, d.pos.z) / Math.max(dt, 1e-4);
  d.realV = damp(d.realV || 0, v, 12, dt);
  d._anim(dt, d.realV, ctx, d.realV > 0.4 ? 'walk' : 'idle');
  d._place();
  // out of the house, or nothing seen for a while: off it goes
  if (!inHouse && d.attackT < 0) { endBreach(d, ctx, 'chase'); d.lastSeen = t; return; }
  if ((t - (B.lastSee ?? B.since) > BREAK.TREX_GIVEUP || t - B.since > BREAK.TREX_REACH_MAX) && d.attackT < 0) { ctx.log({ type: 'game', name: 'dino_gave_up', id: d.id, dino: d.type, at: 'facade' }); endBreach(d, ctx, 'search'); }
}

// The flock leader keeps 12 to 18 m from her while it sees her (it calls,
// the others come), and bites only when she comes within reach.
function leaderChase(d, dt, ctx) {
  const h = ctx.hero, t = ctx.t;
  const dd = dist2(d.pos.x, d.pos.z, h.pos.x, h.pos.z);
  const hide = ctx.hide || ctx.nav.hide || null;
  if (d.attackT >= 0 || dd < 3 || dd > BREAK.LEADER_KEEP[1] || h.dead) return false;
  if (!d._sees(ctx, dd, hide)) return false;
  d.lastSeen = t; d.lastKnown = { x: h.pos.x, z: h.pos.z };
  flash(d, dt);
  const toH = headingOf(h.pos.x - d.pos.x, h.pos.z - d.pos.z);
  const side = d.id % 2 ? 1 : -1;
  if (dd < BREAK.LEADER_KEEP[0]) moveTail(d, dt, ctx, toH + Math.PI + side * 0.4, d.rules.run * 0.7, 'run');
  else moveTail(d, dt, ctx, toH + side * Math.PI / 2, d.kind.walkGround * d.rules.walkTs * 1.6, 'walk');
  return true;
}

function leaderCall(d, ctx, env) {
  const t = ctx.t;
  if (d.state !== 'chase' || t < (d.nextLeaderCall ?? 0)) return;
  d.nextLeaderCall = t + BREAK.LEADER_CALL;
  const own = env.has ? env.has('raptor_leader_call') : false;
  ctx.sound.play(own ? 'raptor_leader_call' : 'raptor_call', d.headPos(), own ? { force: true } : { force: true, rate: 0.75 });
  ctx.log({ type: 'game', name: 'leader_call', id: d.id, x: +d.pos.x.toFixed(1), z: +d.pos.z.toFixed(1) });
}

// ---------------------------------------------------------------- cost: level of detail
// Per frame, before the dinosaurs' update: which are in the camera's
// frustum, and how often each one's mixer runs. Off screen: every 4th frame
// (or hidden altogether with env.cull), beyond 40 m: every 2nd.
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere();
export function lodFrame(env, camera, dinos, hero) {
  if (!env.lod && !env.cull) return;
  env.frame = (env.frame || 0) + 1;
  camera.updateMatrixWorld();
  _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _fr.setFromProjectionMatrix(_pm);
  for (const d of dinos) {
    if (d.removed) continue;
    _sph.center.set(d.pos.x, d.kind.height * 0.5, d.pos.z);
    _sph.radius = d.kind.length * 0.6 + 0.5;
    const inView = _fr.intersectsSphere(_sph);
    const dc = dist2(d.pos.x, d.pos.z, camera.position.x, camera.position.z);
    const shadow = hero ? dist2(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z) < 14 : false;
    d._lod = !inView ? 4 : dc > 40 ? 2 : 1;
    if (env.cull) d.model.visible = inView || shadow;
    if (env.lod && !d._lodWrapped) wrapMixer(d, env);
  }
}

function wrapMixer(d, env) {
  d._lodWrapped = true;
  const m = d.mixer, up = m.update.bind(m);
  let acc = 0;
  m.update = (dt) => {
    const n = env.lod && !d.dead ? d._lod || 1 : 1;
    if (n > 1) {
      acc += dt;
      if (((env.frame || 0) + d.id) % n !== 0) return m;
      dt = acc; acc = 0;
    } else if (acc) { dt += acc; acc = 0; }
    return up(dt);
  };
}
