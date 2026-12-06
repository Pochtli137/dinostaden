// Djurgårdsfärjan: the crossing between two areas is the loading (docs/skargarden.md).
//
//   const ferry = new Ferry({ scene, sound, envTex, log });
//   ferry.place('gamla_stan', open)       // lie at that area's pier; open: she can board
//   ferry.atGangway(hero)                 // she stands at the gangway of the docked ferry
//   ferry.begin({ to, hero, swap, arrive, from? })   // board, cross, swap the areas, step ashore
//   ferry.update(dt, { t, hero, camera, look, level })  // every frame while crossing (main.js)
//
// The ferry: a double-ended Djurgården ferry about 24 m long, a dark hull,
// a white superstructure with the saloon's windows, an upper deck and a
// wheelhouse, built here like the boat in beacons.js. A pontoon at each pier
// (region.js REGIONS[id].pier: the quay point and its normal out over the
// water). The route is Djurgårdsfärjan 82 from OSM (region.js FERRY_ROUTE)
// as a Catmull-Rom curve from pier to pier, run in about 70 s (1.3 km).
//
// The crossing: she walks onto the aft deck, the ferry casts off and turns
// onto the route, she stands on deck while the camera is free (mouse or
// trackpad, main.js passes the look deltas), and out on the water, at 40 %
// of the way, swap() tears the old area down and builds the next (main.js
// enterRegion). The water under it is the game's one (water.js), with the
// ferry's wake on it. If the next area is not in by the last
// 90 m the ferry slows and waits. Alongside, she walks ashore and arrive()
// gives the game back.
//
// The timetable (Kim 2026-11-22: "man ska kunna åka båt över"): with the
// service on (setService(on, here), ferryflow.js) the ferry goes back and forth
// by herself. She lies at a pier DWELL s (DWELL_FAR at the pier of the area
// that is not loaded), toots WARN_S s before she goes, casts off, crosses
// and lies at the other pier. Out of sight (more than FAST_NEAR m from the
// heroine) she runs up to FAST_MAX times faster, so a missed ferry is back
// in about a minute. She boards by walking to the gangway while the ferry
// lies there; then the ferry goes within BOARD_WAIT s. Where the ferry runs
// (mode 'service') the pier has a gate on the quay at the gangway, open only
// while the ferry lies there, and a sign beside it: where the ferry goes and
// a clock face with the time left. Before Båten is done (mode 'closed') and
// while the last mission's boat comes (mode 'mission') there is no ferry, no
// gate and no sign: the pier is as it was (Kim: "den ska låsas upp efter dom
// fem uppdragen och SEN kan den finnas där").

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { REGIONS, FERRY_ROUTE } from './region.js';
import { getWater } from './water.js';
import { clamp, damp, dampAngle, dist2, headingOf, pointInRing, wrap } from './util.js';

export const FERRY = {
  WATER: -1.35,
  DECK_Y: -0.2,         // the deck's top, in the game's y (the quay is 0)
  PONT_W: 2.4,          // the pontoon, out from the quay edge
  PONT_L: 20,
  PONT_GAP: 0.25,       // quay edge to the pontoon (where the edge stands out furthest along it)
  HL: 11.5, HB: 3.2,    // the hull's half length and half beam (the ends 0.25 m longer, the strake 0.06 m wider)
  GAP: 0.45,            // the hull's side to the pontoon or the quay alongside; the fenders fill most of it
  BERTH_R: 14,          // m of quay edge round the pier that give its direction
  STANDOFF: 24,         // m out from the berth where she turns along the quay and comes in sideways (and goes out)
  HOLE_OUT: 10, HOLE_A: 30, HOLE_TAPER: 40, HOLE_STEP: 6,   // the backdrop's hole round the berth (widenHole)
  CROSS_S: 70,          // s for the crossing
  ACCEL_S: 9,
  SWAP_AT: 0.4,         // share of the way when the areas are swapped
  HOLD_M: 90,           // m before the end: wait there if the next area is not in
  TURN_M: 30,           // m at each end where she turns from alongside onto the route
  SPOT: [2.0, 7.8],     // her place on the aft deck: x toward the quay side, z aft (local)
  CAM: { dist: 7.5, pitch: 16, min: 4, max: 70 },
  // the deck she walks on while crossing (Kim 2026-12-01: "man ska kunna gå runt på båten"): the saloon
  // amidships with a side deck either side of it, the open decks fore and aft with their benches
  SALOON: [1.9, 6.25],  // the saloon's half width and half length
  BENCH: [6.55, 1.3, 0.225],   // the benches against the saloon's two ends: |z| of the middle, half length across, half depth
  RAIL: 0.13,           // the bulwark's inner face, in from the hull's side
  CAM_FOLLOW: 2.4,      // how fast the camera comes round behind her as she walks (1/s; 0 = never)
  LOOK_KEYS: 1.7,       // rad/s the arrow keys turn the view on deck
  BOARD_R: 2.2,         // m from the gangway's quay end that boards her
  // the timetable
  DWELL: 30,            // s alongside at the pier she is at
  DWELL_FAR: 10,        // s alongside at the other pier (nobody there to watch)
  WARN_S: 10,           // s before she goes: a short toot
  BOARD_WAIT: 3,        // s at most from her on deck to casting off
  FAST_NEAR: 300, FAST_FAR: 700, FAST_MAX: 4,   // m from the heroine: the empty ferry runs faster out of sight
  ENGINE_R: 160,        // m: the empty ferry's engine is heard within this (as the mission's boat, beacon_kinds.js)
  GATE_OUT: 1.05,       // m in from the quay edge: the gate across the gangway's top
  GATE_HALF: 0.85,      // m either side of the gangway's middle: the gate's posts
  SIGN_AT: [1.9, 1.6],  // the sign: m along the quay from the gangway, m in from the edge
  SIGN_DIAL_S: 120,     // s on the full clock face
};

const _v = new THREE.Vector3();

// ------------------------------------------------------------------ the model
function colored(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
function box(w, h, d, hex, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return colored(g, hex);
}
function cyl(r0, r1, h, hex, x, y, z, seg = 10) {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg);
  g.translate(x, y, z);
  return colored(g, hex);
}

// The hull's plan: double-ended, rounded at both ends (local z is the length).
function hullShape(halfL, halfB, inset = 0) {
  const L = halfL - inset, B = halfB - inset, s = new THREE.Shape();
  s.moveTo(-B, -L * 0.72); s.lineTo(-B, L * 0.72);
  s.quadraticCurveTo(-B * 0.95, L, 0, L + 0.25);
  s.quadraticCurveTo(B * 0.95, L, B, L * 0.72);
  s.lineTo(B, -L * 0.72);
  s.quadraticCurveTo(B * 0.95, -L, 0, -L - 0.25);
  s.quadraticCurveTo(-B * 0.95, -L, -B, -L * 0.72);
  return s;
}
function slab(shape, top, depth, hex) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(Math.PI / 2);          // shape y -> local z, depth -> down
  g.translate(0, top, 0);
  return colored(g, hex);
}

// a wall between two outlines (the bulwark round the deck)
function ring(outer, inner, top, h, hex) {
  outer.holes.push(new THREE.Path(inner.getPoints(10).reverse()));
  return slab(outer, top, h, hex);
}

// The ferry's model: Djurgårdsfärjan here and the last mission's boat in
// beacons.js (the same boat, so nothing changes when she steps aboard).
// Local z is the length (forward -z, as headingOf), y 0 the deck.
export function buildFerry(envTex) {
  const root = new THREE.Group();
  root.name = 'ferry';
  const HL = FERRY.HL, HB = FERRY.HB;
  const WHITE = 0xeeebe2, HULL = 0x1c2a39, TRIM = 0x7b2b22, DECK = 0x8a6d4c, ROOF = 0xd9d6cc, DARK = 0x16202b;
  const parts = [
    slab(hullShape(HL, HB), 0.0, 2.0, HULL),                     // the hull, deck level down below the water
    slab(hullShape(HL + 0.06, HB + 0.06), -0.18, 0.16, TRIM),     // a rubbing strake
    slab(hullShape(HL, HB, 0.08), 0.06, 0.06, DECK),              // the deck
    // the bulwark: white, waist high, round the hull's edge, with a wooden handrail on it
    ring(hullShape(HL, HB), hullShape(HL, HB, 0.09), 1.02, 0.96, WHITE),
    ring(hullShape(HL + 0.02, HB + 0.02), hullShape(HL, HB, 0.13), 1.06, 0.06, 0x6b4f35),
    // the saloon amidships, the upper deck on it, the wheelhouse on that
    box(FERRY.SALOON[0] * 2, 2.2, FERRY.SALOON[1] * 2, WHITE, 0, 1.16, 0),
    box(4.5, 0.14, 13.4, ROOF, 0, 2.33, 0),
    box(0.06, 0.8, 13.0, WHITE, 2.22, 2.8, 0), box(0.06, 0.8, 13.0, WHITE, -2.22, 2.8, 0),   // the upper deck's rails
    box(2.8, 1.45, 2.6, WHITE, 0, 3.12, 0),
    box(3.1, 0.1, 2.9, ROOF, 0, 3.9, 0),
    cyl(0.05, 0.05, 2.6, 0x2a2a2a, 0, 5.2, 0, 6),               // the mast
    cyl(0.32, 0.36, 0.9, DARK, 0, 4.4, 0.9, 12),                // a short funnel
    // benches on the open decks
    // (against the saloon's ends since 2026-12-01: along the rails they shut the side decks off)
    box(FERRY.BENCH[1] * 2, 0.45, FERRY.BENCH[2] * 2, 0x6b4f35, 0, 0.3, FERRY.BENCH[0]), box(FERRY.BENCH[1] * 2, 0.45, FERRY.BENCH[2] * 2, 0x6b4f35, 0, 0.3, -FERRY.BENCH[0]),
  ];
  // fenders along both sides, hung from the bulwark against the hull
  for (const sx of [1, -1]) for (const z of [-8, -4, 0, 4, 8]) parts.push(cyl(0.15, 0.15, 0.9, 0x1b1d1f, sx * (HB + 0.15), -0.3, z, 10));
  // lifebuoys on the saloon's ends
  for (const z of [6.27, -6.27]) {
    const t = new THREE.TorusGeometry(0.3, 0.08, 8, 16);
    t.translate(1.6, 1.3, z);
    parts.push(colored(t, 0xe2552a));
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMap: envTex || null, envMapIntensity: 0.35 });
  const body = new THREE.Mesh(mergeGeometries(parts), mat);
  body.receiveShadow = true;
  body.castShadow = false;
  root.add(body);
  // the saloon's and the wheelhouse's windows: dark glass with a warm light inside
  const win = [];
  for (const sx of [1, -1]) {
    for (let i = 0; i < 7; i++) win.push(box(0.05, 0.85, 1.25, 0xffffff, sx * (FERRY.SALOON[0] + 0.02), 1.45, -5.1 + i * 1.7));
    win.push(box(0.05, 0.7, 2.0, 0xffffff, sx * 1.42, 3.3, 0));
  }
  for (const sz of [1, -1]) { win.push(box(3.6, 0.85, 0.05, 0xffffff, 0, 1.45, sz * 6.27)); win.push(box(2.2, 0.7, 0.05, 0xffffff, 0, 3.3, sz * 1.32)); }
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x18222c, roughness: 0.08, metalness: 0, envMap: envTex || null, envMapIntensity: 1.0, emissive: new THREE.Color(1.0, 0.72, 0.42), emissiveIntensity: 0.08 });
  root.add(new THREE.Mesh(mergeGeometries(win), glassMat));
  // navigation lights: port red, starboard green, white on the mast
  const lamp = (hex, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: hex })); m.position.set(x, y, z); root.add(m); };
  lamp(0xff2a1c, -1.45, 3.5, -1.3); lamp(0x22ff55, 1.45, 3.5, -1.3); lamp(0xfff4e0, 0, 6.5, 0);
  // (the wake and the water against the hull are the water's: water.js boat())
  root.traverse((o) => { o.userData.cameraIgnore = true; if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  return { root, glassMat, halfL: HL + 0.25, halfB: HB };
}

// ------------------------------------------------------------------ the berth
// Where the ferry lies at a pier, from the area's own quay edge (city.json
// boundary named kajkanten), not from a fixed offset: the edge's direction
// over BERTH_R m round the pier point (region.js pier, the nearest edge point
// to it), the pontoon PONT_GAP off the edge where it stands out furthest
// along the pontoon, and the hull GAP off the pontoon, or off the quay where
// that stands out further along her length (a crooked quay, a corner).
//   { x, z, heading }         her middle and heading (along the quay)
//   { ex, ez, nx, nz, tx, tz } the quay point, out over the water, along it
//   pont, off                  quay edge to the pontoon's inner side, to her middle
//   gap, clear                 hull to pontoon, hull to the nearest quay along her length
const _segD = (ax, az, bx, bz, x, z) => {
  const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
  const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
  const px = ax + ex * u, pz = az + ez * u;
  return { x: px, z: pz, d: Math.hypot(px - x, pz - z) };
};
export function berthAt(D, pier) {
  const B = (D && D.boundary) || [], names = (D && D.boundary_names) || [];
  const segs = [];
  for (let i = 0; i < B.length; i++) {
    if (names[i] && names[i] !== 'kajkanten') continue;
    if (_segD(...B[i], pier.x, pier.z).d < 80) segs.push(B[i]);
  }
  const HBS = FERRY.HB + 0.06, HLE = FERRY.HL + 0.25;
  if (!segs.length) {
    // no quay edge in the data: the pier as region.js gives it, a straight edge
    const off = FERRY.PONT_GAP + FERRY.PONT_W + FERRY.GAP + HBS;
    return { x: pier.x + pier.nx * off, z: pier.z + pier.nz * off, heading: headingOf(-pier.nz, pier.nx), ex: pier.x, ez: pier.z, nx: pier.nx, nz: pier.nz, tx: -pier.nz, tz: pier.nx, pont: FERRY.PONT_GAP, off, gap: FERRY.GAP, clear: null, src: 'pier' };
  }
  let e = null;
  for (const s of segs) { const r = _segD(...s, pier.x, pier.z); if (!e || r.d < e.d) e = r; }
  // the edge in 0.25 m steps
  const pts = [];
  for (const [ax, az, bx, bz] of segs) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25));
    for (let k = 0; k <= n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n, k < n ? Math.atan2(bz - az, bx - ax) : null, Math.hypot(bx - ax, bz - az) / n]);
  }
  // the direction: doubled angles, weighted by length, within BERTH_R of the pier point
  let sx = 0, sz = 0;
  for (const [x, z, a, l] of pts) if (a != null && Math.hypot(x - e.x, z - e.z) < FERRY.BERTH_R) { sx += l * Math.cos(2 * a); sz += l * Math.sin(2 * a); }
  const th = 0.5 * Math.atan2(sz, sx);
  let nx = Math.sin(th), nz = -Math.cos(th);
  if (nx * pier.nx + nz * pier.nz < 0) { nx = -nx; nz = -nz; }
  const tx = -nz, tz = nx;
  // how far out the edge stands within `half` m along, either way
  const outMost = (half) => {
    let m = -Infinity;
    for (const [x, z] of pts) {
      const a = (x - e.x) * tx + (z - e.z) * tz, c = (x - e.x) * nx + (z - e.z) * nz;
      if (Math.abs(a) <= half && c > -30 && c < 30 && c > m) m = c;
    }
    return m === -Infinity ? 0 : m;
  };
  const qP = Math.max(0, outMost(FERRY.PONT_L / 2 + 0.3)), qH = outMost(HLE + 0.5);
  const pont = qP + FERRY.PONT_GAP;
  const off = Math.max(pont + FERRY.PONT_W + FERRY.GAP, qH + FERRY.GAP) + HBS;
  return {
    x: e.x + nx * off, z: e.z + nz * off, heading: headingOf(tx, tz),
    ex: e.x, ez: e.z, nx, nz, tx, tz, pont, off,
    gap: +(off - HBS - pont - FERRY.PONT_W).toFixed(2), clear: +(off - HBS - qH).toFixed(2), src: 'kajkanten',
  };
}

// A point on her in the world: lx to her right, lz aft (as Ferry._local).
export function berthLocal(b, lx, lz) {
  const h = b.heading, rx = Math.cos(h), rz = Math.sin(h), fx = Math.sin(h), fz = -Math.cos(h);
  return { x: b.x + rx * lx - fx * lz, z: b.z + rz * lx - fz * lz };
}
// The quay end of the gangway down to the pontoon.
export function berthGangway(b) { return { x: b.ex - b.nx * 0.6, z: b.ez - b.nz * 0.6 }; }
// The way aboard from the quay: down the gangway, along the pontoon to the
// opening in its rail, over onto her aft deck ({x, z, y} each; y the deck's).
// lz: how far aft along her (FERRY.SPOT[1] is her own place).
export function berthWalk(b, lz = FERRY.SPOT[1]) {
  const side = Math.cos(b.heading) * -b.nx + Math.sin(b.heading) * -b.nz >= 0 ? 1 : -1;   // her quay side (local x)
  const top = berthGangway(b);
  const pontMid = b.pont + FERRY.PONT_W / 2;
  const at = berthLocal(b, 0, lz);
  const along = (at.x - b.ex) * b.tx + (at.z - b.ez) * b.tz;
  const P = (a, c, y) => ({ x: b.ex + b.tx * a + b.nx * c, z: b.ez + b.tz * a + b.nz * c, y });
  const deck = berthLocal(b, side * (FERRY.HB - 1.0), lz);
  return [
    { ...top, y: 0 },
    P(0, pontMid, FERRY.DECK_Y),
    P(along, pontMid, FERRY.DECK_Y),
    { ...deck, y: FERRY.DECK_Y + 0.06 },
  ];
}

// The saloon's aft door: where the people who go aboard go in.
export function berthSaloon(b) { return berthLocal(b, 0, FERRY.SPOT[1] - 1.2); }

// A pontoon along the quay at a berth (berthAt), with bollards and a gangway down from the quay.
function buildPier(b) {
  const g = new THREE.Group();
  g.name = 'pier';
  const L = FERRY.PONT_L, Wd = FERRY.PONT_W;
  const parts = [
    box(Wd, 0.55, L, 0x2b2e31, 0, -0.5, 0),                    // the float
    box(Wd, 0.08, L, 0x7d6448, 0, FERRY.DECK_Y - 0.04, 0),      // the deck boards
    // the rail on the water side, open where she steps aboard (her place aft, FERRY.SPOT, at either end)
    box(0.12, 0.6, L / 2 - 9.5, 0x8a8c8e, Wd / 2 - 0.06, FERRY.DECK_Y + 0.3, (L / 2 + 9.5) / 2),
    box(0.12, 0.6, 12.4, 0x8a8c8e, Wd / 2 - 0.06, FERRY.DECK_Y + 0.3, 0),
    box(0.12, 0.6, L / 2 - 9.5, 0x8a8c8e, Wd / 2 - 0.06, FERRY.DECK_Y + 0.3, -(L / 2 + 9.5) / 2),
    cyl(0.14, 0.16, 0.45, 0x1a1a1a, Wd / 2 - 0.3, FERRY.DECK_Y + 0.2, L / 2 - 1.2, 10),
    cyl(0.14, 0.16, 0.45, 0x1a1a1a, Wd / 2 - 0.3, FERRY.DECK_Y + 0.2, -L / 2 + 1.2, 10),
    // (the sign is on the quay by the gangway: buildSign)
  ];
  const geo = mergeGeometries(parts);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  g.add(mesh);
  // the gangway from 0.9 m in on the quay down onto the pontoon's inner 0.25 m
  const rl = b.pont + 0.9 + 0.25;
  const ramp = new THREE.Mesh(colored(new THREE.BoxGeometry(rl, 0.07, 1.4), 0x6b5a45), mesh.material);
  ramp.position.set(-Wd / 2 - b.pont / 2 - 0.325, FERRY.DECK_Y / 2, 0);   // its middle, from the pontoon's
  ramp.rotation.z = -Math.atan2(-FERRY.DECK_Y, rl);    // down towards the water (+x)
  g.add(ramp);
  // local x out over the water (n), local z along the quay (t)
  const c = b.pont + Wd / 2;
  g.position.set(b.ex + b.nx * c, 0, b.ez + b.nz * c);
  g.rotation.y = Math.atan2(b.nx, b.nz) - Math.PI / 2;
  g.traverse((o) => { o.userData.cameraIgnore = true; });
  g.userData.terrSkip = true;
  return g;
}

// ------------------------------------------------------------------ gate and sign
// Both stand on the quay at the gangway's top, in a frame where local x runs
// along the quay (t) and local z in over the land (-n): placeAtGangway().
function placeAtGangway(o, b, along, inland) {
  o.position.set(b.ex + b.tx * along - b.nx * inland, 0, b.ez + b.tz * along - b.nz * inland);
  o.rotation.set(0, Math.atan2(-b.tz, b.tx), 0);
  o.updateMatrixWorld(true);
}
// A white gate with red bars across the gangway's top, swinging in over the quay when it opens.
function buildGate() {
  const g = new THREE.Group();
  g.name = 'ferry_gate';
  const H = FERRY.GATE_HALF, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  g.add(new THREE.Mesh(mergeGeometries([
    cyl(0.06, 0.06, 1.25, 0x3a3f44, -H, 0.62, 0, 8), cyl(0.06, 0.06, 1.25, 0x3a3f44, H, 0.62, 0, 8),
    cyl(0.075, 0.075, 0.06, 0xd8d4c8, -H, 1.27, 0, 8), cyl(0.075, 0.075, 0.06, 0xd8d4c8, H, 1.27, 0, 8),
  ]), mat));
  const pivot = new THREE.Group();
  pivot.position.x = -H;
  const L = 2 * H - 0.1;
  pivot.add(new THREE.Mesh(mergeGeometries([
    box(L, 0.07, 0.05, 0xeeebe2, 0.05 + L / 2, 1.0, 0), box(L, 0.07, 0.05, 0xeeebe2, 0.05 + L / 2, 0.25, 0),
    box(0.06, 0.82, 0.05, 0xeeebe2, 0.08, 0.62, 0), box(0.06, 0.82, 0.05, 0xeeebe2, L + 0.02, 0.62, 0),
    box(L - 0.1, 0.16, 0.04, 0xc0392b, 0.05 + L / 2, 0.72, 0), box(L - 0.1, 0.16, 0.04, 0xc0392b, 0.05 + L / 2, 0.47, 0),
  ]), mat));
  g.add(pivot);
  g.traverse((o) => { o.userData.cameraIgnore = true; });
  g.userData.terrSkip = true;
  return { group: g, pivot, angle: 0 };
}
// The sign by the gangway: a canvas on a post, drawn again when what it says changes.
function buildSign() {
  const g = new THREE.Group();
  g.name = 'ferry_sign';
  const W = 1.6, Hh = 1.1, cy = 2.05;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 352;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const back = new THREE.Mesh(mergeGeometries([
    cyl(0.05, 0.05, cy, 0x3a3f44, 0, cy / 2, -0.06, 8),
    box(W + 0.08, Hh + 0.08, 0.05, 0x22303d, 0, cy, -0.04),
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.set(0, cy, -0.01);
  // the face looks in over the quay (+z local is inland)
  g.add(back, face);
  g.traverse((o) => { o.userData.cameraIgnore = true; });
  g.userData.terrSkip = true;
  return { group: g, canvas, ctx: canvas.getContext('2d'), tex, key: '' };
}
// What the sign says: { head, sub, t1, t2 (beside the clock), k (0..1 of the clock face; null: no clock), color }.
function drawSign(s, v) {
  const c = s.ctx, Wd = s.canvas.width, Hd = s.canvas.height;
  c.fillStyle = v.color; c.fillRect(0, 0, Wd, Hd);
  c.strokeStyle = '#ffffff'; c.lineWidth = 8; c.strokeRect(10, 10, Wd - 20, Hd - 20);
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'bold 70px system-ui, -apple-system, Helvetica, Arial, sans-serif';
  c.fillText(v.head, Wd / 2, 70, Wd - 50);
  c.font = '600 40px system-ui, -apple-system, Helvetica, Arial, sans-serif';
  c.fillText(v.sub, Wd / 2, 135, Wd - 50);
  if (v.k != null) {
    // a kitchen timer: the red part is the time left, the whole face SIGN_DIAL_S
    const x = 130, y = 250, r = 72;
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    if (v.k > 0) { c.fillStyle = '#e2552a'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, v.k)); c.closePath(); c.fill(); }
    c.strokeStyle = '#22303d'; c.lineWidth = 5;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r0 = i % 3 ? r - 12 : r - 20; c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4)); c.stroke(); }
    c.fillStyle = '#22303d'; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.textAlign = 'left';
    c.font = '600 40px system-ui, -apple-system, Helvetica, Arial, sans-serif';
    c.fillText(v.t1, 225, 218, Wd - 250);
    c.font = 'bold 58px system-ui, -apple-system, Helvetica, Arial, sans-serif';
    c.fillText(v.t2, 225, 278, Wd - 250);
  } else {
    c.font = 'bold 54px system-ui, -apple-system, Helvetica, Arial, sans-serif';
    c.fillText(v.t2, Wd / 2, 250, Wd - 50);
  }
  s.tex.needsUpdate = true;
}
// Seconds as a nine-year-old reads them: "om 25 sek", "om 2 min".
function inTime(sec) {
  if (sec >= 60) { const m = Math.ceil(sec / 60 - 0.25); return 'om ' + m + ' min'; }
  return 'om ' + Math.max(5, Math.ceil(sec / 5) * 5) + ' sek';
}

// ------------------------------------------------------------------ the ferry
export class Ferry {
  constructor({ scene, sound = null, envTex = null, log = () => {}, regions = REGIONS, route = FERRY_ROUTE }) {
    this.scene = scene; this.sound = sound; this.log = log;
    this.regions = regions; this.route = route;
    const b = buildFerry(envTex);
    this.root = b.root; this.glassMat = b.glassMat; this.hull = { halfL: b.halfL, halfB: b.halfB };
    this.group = new THREE.Group();
    this.group.name = 'ferry_all';
    this.group.userData.terrSkip = true;      // its own heights: on the water, not on the hills
    this.group.userData.cameraIgnore = true;
    this.group.add(this.root);
    // the berths: from region.js until the area's quay edge is in (fit)
    this.piers = {};
    this.berths = {};
    for (const id of [route.from, route.to]) {
      const p = regions[id] && regions[id].pier;
      if (!p) continue;
      this.berths[id] = berthAt(null, p);
      this.piers[id] = buildPier(this.berths[id]);
      this.group.add(this.piers[id]);
    }
    // the gate and the sign at each pier, made once (only placed again when a berth is fitted)
    this.gates = {}; this.signs = {};
    this.mode = {};           // per pier: 'service' (the ferry runs, runs()) | 'closed' (before Båten) | 'mission' (the last mission's boat comes)
    if (typeof document !== 'undefined') for (const id of Object.keys(this.berths)) {
      this.gates[id] = buildGate(); this.group.add(this.gates[id].group);
      this.signs[id] = buildSign(); this.group.add(this.signs[id].group);
      this._extras(id);
    }
    // the timetable
    this.service = false;     // she goes back and forth by herself
    this.carrying = false;    // the heroine is aboard (begin to _ashore)
    this.here = null;         // the area that is loaded (ferryflow.js)
    this.left = 0;            // s until she casts off, while she lies at a pier
    this.crossEst = 40;       // s an empty crossing took last (the signs' estimate)
    // the water is the game's, the same under the ferry the whole way (water.js)
    this.water = getWater();
    scene.add(this.group);
    this.pos = new THREE.Vector3();
    this.heading = 0;
    this.phase = 'none';      // none | docked | boarding | castoff | sailing | docking | alighting
    this.at = null;           // the area whose pier she lies at
    this.open = false;
    this.cam = { yaw: 0, pitch: FERRY.CAM.pitch * Math.PI / 180, dist: FERRY.CAM.dist };
    this.stats = { crossings: 0, swapMs: null, crossS: null, waitedS: 0 };
    this.t = 0;
  }

  // ---------------------------------------------------------------- docked
  // the gate and the sign at `id`'s gangway, from its berth
  _extras(id) {
    const b = this.berths[id];
    if (!b) return;
    if (this.gates[id]) placeAtGangway(this.gates[id].group, b, 0, FERRY.GATE_OUT);
    if (this.signs[id]) placeAtGangway(this.signs[id].group, b, FERRY.SIGN_AT[0], FERRY.SIGN_AT[1]);
  }
  dockPose(id) {
    const b = this.berths[id];
    return { x: b.x, z: b.z, heading: b.heading, p: this.regions[id].pier, b };
  }

  // The area `id` is loaded (main.js): its berth from its own quay edge, and
  // the pontoon there. Under way to it, the end of the way follows.
  fit(id, data) {
    const p = this.regions[id] && this.regions[id].pier;
    if (!p || !data) return null;
    const b = berthAt(data, p);
    this.berths[id] = b;
    if (this.piers[id]) { this.group.remove(this.piers[id]); this.piers[id].traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    this.piers[id] = buildPier(b);
    this.group.add(this.piers[id]);
    this._extras(id);
    if (this.moving && this.to === id && this.curve) {
      const P = this.curve.points, u0 = this.s / this.L;
      P[P.length - 1].set(b.x, 0, b.z);
      this.curve.updateArcLengths();
      this.L = this.curve.getLength();
      this.s = u0 * this.L;
      this.endHeading = b.heading;
    } else if (this.at === id && !this.busy && !this.moving) this._dock(id);   // the timer goes on
    this.log({ type: 'game', name: 'ferry_berth', id, gap: b.gap, clear: b.clear, off: +b.off.toFixed(2), pont: +b.pont.toFixed(2) });
    return b;
  }
  // The backdrop's hole for this area (region.js outline: the island it
  // replaces) widened round the berth: the backdrop's shore slopes on some
  // metres under the water past the outline and stood up through her hull
  // where she lies and comes in. The ring nearest the berth gets points every
  // HOLE_STEP m, moved HOLE_OUT m out within HOLE_A m along the quay either
  // side of her and less and less over the next HOLE_TAPER m (no step in the shore).
  widenHole(id, rings) {
    const b = this.berths[id];
    if (!b || !rings || !rings.length) return rings;
    if (typeof rings[0][0] === 'number') rings = [rings];
    let k = -1, kd = Infinity;
    rings.forEach((r, i) => { for (const [x, z] of r) { const d = Math.hypot(x - b.ex, z - b.ez); if (d < kd) { kd = d; k = i; } } });
    if (k < 0 || kd > 120) return rings;
    const R = rings[k], n = R.length;
    const A0 = FERRY.HL + FERRY.HOLE_A, A1 = A0 + FERRY.HOLE_TAPER;
    const weight = (x, z) => {
      const a = Math.abs((x - b.ex) * b.tx + (z - b.ez) * b.tz), c = (x - b.ex) * b.nx + (z - b.ez) * b.nz;
      if (Math.abs(c) > 60) return 0;
      const u = clamp((A1 - a) / (A1 - A0), 0, 1);
      return u * u * (3 - 2 * u);
    };
    const out = [];
    for (let i = 0; i < n; i++) {
      const [ax, az] = R[i], [bx, bz] = R[(i + 1) % n];
      const L = Math.hypot(bx - ax, bz - az) || 1;
      // the edge's normal away from the island
      let ox = (bz - az) / L, oz = -(bx - ax) / L;
      if (pointInRing(R, (ax + bx) / 2 + ox * 0.5, (az + bz) / 2 + oz * 0.5)) { ox = -ox; oz = -oz; }
      const steps = weight(ax, az) > 0 || weight(bx, bz) > 0 || L > 2 * FERRY.HOLE_STEP ? Math.max(1, Math.ceil(L / FERRY.HOLE_STEP)) : 1;
      for (let s = 0; s < steps; s++) {
        const x = ax + (bx - ax) * s / steps, z = az + (bz - az) * s / steps, w = weight(x, z);
        if (s > 0 && w === 0) continue;
        out.push([x + ox * FERRY.HOLE_OUT * w, z + oz * FERRY.HOLE_OUT * w]);
      }
    }
    const res = rings.slice();
    res[k] = out;
    return res;
  }

  // Lie at `id`'s pier from now, a whole stay. open false: the ferry is not
  // there (the pontoon is) and the timetable stops.
  place(id, open = true) {
    if (this.busy) return;
    this._engine(false);
    this.at = id; this.open = !!open; this.service = this.open;
    this.left = this._dwell(id);
    this._warned = false;
    const d = this.regions[id] && this.regions[id].pier ? this.dockPose(id) : null;
    if (!d) { this.root.visible = false; this.phase = 'none'; return; }
    this._dock(id);
    this.root.visible = this.open;
    this.phase = this.open ? 'docked' : 'none';
    this._pose(0);
  }
  // alongside at the berth (the berth may have moved: fit)
  _dock(id) {
    const d = this.dockPose(id);
    this.pos.set(d.x, FERRY.DECK_Y, d.z);
    this.heading = d.heading;
  }
  // how long she lies at `id`: the whole stay where the heroine is, short at the other end
  _dwell(id) { return id === this.here || !this.here ? FERRY.DWELL : FERRY.DWELL_FAR; }

  // The timetable on or off (ferryflow.js, every second). here: the area that
  // is loaded. On: she goes on from where she is; from off she starts with a
  // whole stay at `here`. Off: she is not there. Nothing changes while she
  // carries the heroine.
  setService(on, here) {
    if (this.carrying) return;
    if (here && here !== this.here) {
      // another area without the ferry (Fortsätt, a test's jump): a whole stay at its pier
      this.here = here;
      if (on) { this.place(here, true); return; }
    }
    if (!on) { if (this.service || this.phase !== 'none' || this.root.visible) this.place(this.at || here, false); return; }
    if (!this.service) this.place(here, true);
  }

  get busy() { return this.carrying && this.phase !== 'docked' && this.phase !== 'none'; }
  get moving() { return this.phase === 'castoff' || this.phase === 'sailing' || this.phase === 'docking'; }

  // The quay end of the gangway at the current pier, and whether she is there.
  gangway(id = this.at) {
    const b = this.berths[id];
    return b ? { ...berthGangway(b), p: { x: b.ex, z: b.ez, nx: b.nx, nz: b.nz }, b } : null;
  }
  // (after she steps ashore she has to leave the gangway once before it boards her again)
  atGangway(hero) {
    if (this.phase !== 'docked' || !this.open || !hero) return false;
    const g = this.gangway();
    if (!g) return false;
    const d = dist2(hero.pos.x, hero.pos.z, g.x, g.z);
    if (d > FERRY.BOARD_R + 1.5) this.armed = true;
    return this.armed !== false && d <= FERRY.BOARD_R;
  }

  // the other end of the route from `id`
  other(id) { return id === this.route.from ? this.route.to : this.route.from; }

  // ---------------------------------------------------------------- the crossing
  // to: the area to go to. swap: async () => the next area is in (main.js
  // enterRegion). arrive: () => she is ashore. from: { x, z, heading } when
  // the ferry takes over from another boat already under way (the last
  // mission's), else she boards at the pier.
  begin({ to, hero, swap, arrive, from = null }) {
    if (this.busy) return false;
    this._engine(false);
    const a = this.at || this.other(to);
    this._route(a, to, from);
    this.carrying = true; this.service = true; this.open = true;
    this.hero = hero; this.swapFn = swap; this.arriveFn = arrive;
    this.swapped = false; this.ready = false;
    this.deck = null; this.hold = false; this.freeze = null; this.camLook = null; this.cam.boom = 0;
    // the camera: behind her on the deck, looking forward
    this.cam.yaw = 0; this.cam.pitch = FERRY.CAM.pitch * Math.PI / 180; this.cam.dist = FERRY.CAM.dist;
    const A = this.dockPose(a);
    if (from) {
      this.pos.set(from.x, FERRY.DECK_Y, from.z);
      this.heading = this.startHeading;
      this.phase = 'castoff'; this.phaseT = 0; this._tooted = true;
      this._pose(0);
      this._putAboard();
    } else {
      this.pos.set(A.x, FERRY.DECK_Y, A.z);
      this.heading = A.heading;
      this._pose(0);
      this.phase = 'boarding'; this.phaseT = 0;
      this._walk = this._walkPlan(true);
    }
    this.t0 = performance.now();
    this.log({ type: 'game', name: 'ferry_begin', from: a, to, L: Math.round(this.L), takeover: !!from, left: +this.left.toFixed(1) });
    return true;
  }

  // The way from pier a to pier `to` along the OSM way (either direction);
  // from: a boat already under way joins it ahead of itself.
  _route(a, to, from = null) {
    const A = this.dockPose(a), B = this.dockPose(to);
    this.to = to; this.fromId = a;
    this.T = 0; this.v = 0; this.s = 0; this.waited = 0;
    // the curve: pier to pier along the OSM way, either direction
    const pts = this.route.path.slice(1, -1).map(([x, z]) => new THREE.Vector3(x, 0, z));
    if (a !== this.route.from) pts.reverse();
    const start = from ? new THREE.Vector3(from.x, 0, from.z) : new THREE.Vector3(A.x, 0, A.z);
    // from a boat under way: join the route ahead of it (skip the points behind)
    let k = 0;
    if (from) { let best = Infinity; pts.forEach((q, i) => { const d = q.distanceTo(start); if (d < best) { best = d; k = i; } }); if (pts[k] && pts[k + 1] && pts[k].distanceTo(pts[k + 1]) > start.distanceTo(pts[k + 1])) k++; }
    this.curve = new THREE.CatmullRomCurve3([start, ...pts.slice(k), new THREE.Vector3(B.x, 0, B.z)], false, 'centripetal');
    this.L = this.curve.getLength();
    this.vmax = this.L / Math.max(20, FERRY.CROSS_S - FERRY.ACCEL_S - 4);
    this.endHeading = B.heading;
    this.startHeading = from ? from.heading * Math.PI / 180 : A.heading;
    this.root.visible = true;
  }

  // The empty ferry casts off from the pier she lies at (the timetable).
  _depart() {
    const a = this.at, to = this.other(a);
    if (!this.berths[to]) return;
    this._route(a, to);
    this.ready = true; this.swapped = true;     // nothing to load, nobody to wait for
    this.phase = 'castoff'; this.phaseT = 0; this._tooted = false;
    this.armed = true;      // standing at the gangway when she comes back boards her
    this.log({ type: 'game', name: 'ferry_depart', from: a, to, empty: true });
  }

  // her place on deck in the world (and the local frame's axes)
  _local(lx, lz, out = _v) {
    const h = this.heading, rx = Math.cos(h), rz = Math.sin(h), fx = Math.sin(h), fz = -Math.cos(h);
    return out.set(this.pos.x + rx * lx - fx * lz, this.pos.y, this.pos.z + rz * lx - fz * lz);
  }
  // which side (local x sign) faces the quay at the area `id`
  _quaySide(id) {
    const b = this.berths[id], h = this.heading;
    return Math.cos(h) * -b.nx + Math.sin(h) * -b.nz >= 0 ? 1 : -1;
  }
  _spot() {
    const side = this.at ? this._quaySide(this.at) : 1;
    return this._local(FERRY.SPOT[0] * side, FERRY.SPOT[1], new THREE.Vector3());
  }

  // aboard: quay -> gangway -> pontoon -> the opening in its rail -> her place
  // on deck; ashore the other way and on in over the quay (berthWalk, the
  // same way the people from the last mission go aboard)
  _walkPlan(aboard) {
    const id = aboard ? this.fromId : this.to;
    const b = this.berths[id];
    const spot = this._spot();
    const w = berthWalk({ ...b, x: this.pos.x, z: this.pos.z, heading: this.heading }, FERRY.SPOT[1]);
    w[w.length - 1] = { x: spot.x, z: spot.z, y: FERRY.DECK_Y };
    // ashore far enough in that the camera behind her is over the quay, not the water
    const quay = { x: b.ex - b.nx * 12, z: b.ez - b.nz * 12, y: 0 };
    let pts = aboard ? w : [...w.slice(1).reverse(), quay];
    // ashore from wherever she stands on the deck: round the saloon by the side deck on the quay's side
    if (!aboard && this.deck) {
      const side = this._quaySide(id), D = this.deck, S = FERRY.SALOON, c = S[1] + 0.65, sx = (S[0] + FERRY.HB) / 2;
      const way = [];
      if (D.z < c - 0.3) {
        if (Math.abs(D.z) <= c && Math.sign(D.x) !== side) way.push([-side * sx, c]);            // the far side deck: aft round the saloon
        else { if (D.z < -c + 0.3 && Math.abs(D.x) < S[0] + 0.4) way.push([side * sx, -c]); way.push([side * sx, c]); }   // the fore deck or the near side deck
      }
      pts = [...way.map(([x, z]) => { const p = this._local(x, z, new THREE.Vector3()); return { x: p.x, z: p.z, y: FERRY.DECK_Y, deck: true }; }), ...pts];
    }
    return { pts, i: 0, aboard };
  }

  // The deck under her feet while the ferry is under way. Her place is kept in the ferry's own frame
  // (this.deck), so she goes with the ferry as it moves and turns; the hero's own step runs in the
  // world with the deck's edges as its walls (deckClamp). ctx.input: forward, back, left, right as
  // the camera sees them, or the touch stick; this.freeze = { x, z, heading } holds her at a place
  // (the swan lizard's minigame, svanodla.js).
  _onDeck(dt, ctx) {
    const hero = this.hero, h = this.heading;
    if (!this.deck) { const side = this.at ? this._quaySide(this.at) : 1; this.deck = { x: FERRY.SPOT[0] * side, z: FERRY.SPOT[1], h: hero.heading - h, hd0: h }; }
    const D = this.deck;
    if (this.freeze) { D.x = damp(D.x, this.freeze.x, 6, dt); D.z = damp(D.z, this.freeze.z, 6, dt); }
    // onto the deck where the ferry is now, turned with it
    const w = this._local(D.x, D.z);
    hero.pos.x = w.x; hero.pos.z = w.z;
    hero.heading += wrap(h - D.hd0); D.hd0 = h;
    const inp = (!this.freeze && ctx.input) || {};
    let camH = h + this.cam.yaw, go = { forward: !!inp.forward, back: !!inp.back, left: !!inp.left, right: !!inp.right };
    if (inp.stick) { camH += Math.atan2(inp.stick.x, inp.stick.y); go = { forward: true }; }
    const self = this;
    this._deckNav = this._deckNav || {
      ok() { return true; },
      collide(p, r) {
        const hh = self.heading, dx = p.x - self.pos.x, dz = p.z - self.pos.z;
        const l = deckClamp({ x: dx * Math.cos(hh) + dz * Math.sin(hh), z: -(dx * Math.sin(hh) - dz * Math.cos(hh)) }, r);
        const o = self._local(l.x, l.z);
        p.x = o.x; p.z = o.z;
      },
    };
    const moving = go.forward || go.back || go.left || go.right;
    hero.update(dt, ctx.t, go, { nav: this._deckNav, camHeading: camH, aimHeading: hero.heading, frozen: !!this.freeze, bodies: [] });
    if (this.freeze) hero.heading = dampAngle(hero.heading, h + this.freeze.heading, 8, dt);
    // back into the ferry's frame
    const dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z;
    D.x = dx * Math.cos(h) + dz * Math.sin(h); D.z = -(dx * Math.sin(h) - dz * Math.cos(h));
    D.moving = moving && hero.speed > 0.5;
    D.walked = (D.walked || 0) + hero.speed * dt;
    hero._place();
    hero.model.position.y = this.root.position.y;
  }

  _putAboard() {
    const s = this._spot();
    const h = this.hero;
    h.pos.set(s.x, 0, s.z);
    h.heading = this.heading + (this.at && this._quaySide(this.at) > 0 ? Math.PI / 2 : -Math.PI / 2) * 0;
    h._place();
  }

  update(dt, ctx) {
    this.t += dt;
    const hero = ctx.hero;
    this._piers(dt, hero);
    if (this.phase === 'none') return;
    if (this.phase === 'docked') {
      this._pose(ctx.t);
      // the timetable: a toot WARN_S s before, then she goes (with or without the heroine)
      if (this.service && !this.carrying) {
        this.left -= dt;
        if (!this._warned && this.left <= FERRY.WARN_S && this.at === this.here) { this._warned = true; this._play('boat_horn', 0.45); }
        if (this.left <= 0) this._depart();
      }
      return;
    }
    if (!this.carrying) { this._runEmpty(dt, ctx); return; }
    this.phaseT += dt;
    this.T += dt;
    if (this.phase === 'boarding') this.left -= dt;
    if (ctx.level && ctx.level.catcher) ctx.level.catcher.visible = this.phase === 'boarding' || this.phase === 'alighting';
    if (this.phase === 'boarding' || this.phase === 'alighting') {
      this._pose(ctx.t);
      // waypoint by waypoint; 4 s on one (turning circles round it) and she goes on to the next
      const w = this._walk, n = w.pts.length, R = 0.5;
      let q = w.pts[w.i], d = dist2(hero.pos.x, hero.pos.z, q.x, q.z);
      w.t = (w.t || 0) + dt;
      if (w.i < n - 1 && (d < R || w.t > (q.deck ? 9 : 4))) { w.i++; w.t = 0; q = w.pts[w.i]; d = dist2(hero.pos.x, hero.pos.z, q.x, q.z); }
      const last = w.i === n - 1 && (d < R || w.t > 4);
      if (last) { hero.pos.x = q.x; hero.pos.z = q.z; }
      hero.update(dt, ctx.t, last ? {} : { forward: true }, { nav: FREE_NAV, camHeading: headingOf(q.x - hero.pos.x, q.z - hero.pos.z), aimHeading: hero.heading, frozen: last, bodies: [] });
      // off the quay (y 0) she stands on the pontoon and the deck
      // down the gangway, then on the pontoon and the deck
      hero.model.position.y = this._deckY(hero.pos.x, hero.pos.z, w.aboard ? this.fromId : this.to);
      this._camera(ctx, dt);
      if (last) {
        // on deck: she goes when the stay is out, within BOARD_WAIT s (the horn as she casts off)
        if (w.aboard) { this.phase = 'castoff'; this.phaseT = -clamp(this.left, 0, FERRY.BOARD_WAIT); this._tooted = false; }
        else this._ashore(hero);
      }
      return;
    }
    if (this.phase === 'castoff') {
      if (!this._tooted && this.phaseT >= 0) { this._tooted = true; this._play('boat_horn', 1); }
      if (this.phaseT > 1.6) { this.phase = 'sailing'; this.phaseT = 0; this._engine(true); }
    }
    if (this.phase === 'sailing') this._sail(dt);
    this._pose(ctx.t);
    // her on the deck: she walks it (the keys or the stick as the camera sees them), carried with the ferry
    this._onDeck(dt, ctx);
    // the engine follows
    if (this._eng) this._eng.setPos({ x: this.pos.x, y: 0, z: this.pos.z });
    if (!ctx.noCamera) this._camera(ctx, dt);
    // swap the areas out on the water
    if (!this.swapped && this.s >= FERRY.SWAP_AT * this.L) {
      this.swapped = true;
      const t0 = performance.now();
      Promise.resolve(this.swapFn ? this.swapFn() : null).then(() => { this.ready = true; this.stats.swapMs = Math.round(performance.now() - t0); this.log({ type: 'game', name: 'ferry_swapped', ms: this.stats.swapMs }); })
        .catch((e) => { console.error('ferry swap', e); this.ready = true; this.failed = String(e && e.message || e); });
    }
    if (this.phase === 'docking' && this.phaseT > 1.2) {
      this.phase = 'alighting'; this.phaseT = 0;
      this.at = this.to;
      this._walk = this._walkPlan(false);
      this._engine(false);
      this._play('boat_horn', 0.7);
    }
  }

  // The empty ferry under way (the timetable): no heroine, no swap. Out of
  // her sight she runs faster (FAST_*), and her engine is heard near her.
  _runEmpty(dt, ctx) {
    this.phaseT += dt;
    this.T += dt;
    const hero = ctx.hero;
    const d = hero ? dist2(hero.pos.x, hero.pos.z, this.pos.x, this.pos.z) : Infinity;
    if (this.phase === 'castoff') {
      if (!this._tooted && this.phaseT >= 0) { this._tooted = true; this._play('boat_horn', 1); }
      if (this.phaseT > 1.6) { this.phase = 'sailing'; this.phaseT = 0; }
    }
    if (this.phase === 'sailing') {
      const u = clamp((d - FERRY.FAST_NEAR) / (FERRY.FAST_FAR - FERRY.FAST_NEAR), 0, 1);
      this._sail(dt, 1 + (FERRY.FAST_MAX - 1) * u * u * (3 - 2 * u));
    }
    this._pose(ctx.t);
    this._engine(this.phase === 'sailing' && d < FERRY.ENGINE_R);
    if (this._eng) this._eng.setPos({ x: this.pos.x, y: 0, z: this.pos.z });
    if (this.phase === 'docking' && this.phaseT > 1.2) {
      this.at = this.to;
      this._dock(this.at);
      this.phase = 'docked'; this.phaseT = 0;
      this.left = this._dwell(this.at); this._warned = false;
      this.crossEst = clamp(this.T, 15, 90);
      this._engine(false);
      this._play('boat_horn', 0.7);
      this._pose(ctx.t);
      this.log({ type: 'game', name: 'ferry_alongside', at: this.at, s: +this.T.toFixed(1), empty: true });
    }
  }

  // Whether the gate at `id` is open: while the ferry lies there and takes
  // people (or the last mission's boat comes, mode 'mission').
  gateOpen(id) {
    return this.at === id && this.root.visible && (this.phase === 'docked' || this.phase === 'boarding' || this.phase === 'alighting');
  }
  // Whether the ferry runs at `id`'s pier: only then are the gate and the sign
  // there. Before Båten is done (mode 'closed') and while the last mission's
  // boat comes (mode 'mission') the pier is as it was: the pontoon only.
  runs(id) { return (this.mode[id] || 'service') === 'service'; }
  // The gates swing, the sign where she is says what is coming, and a shut
  // gate keeps her off the gangway's top (the nav lets her walk to the quay edge).
  _piers(dt, hero) {
    for (const id in this.gates) {
      const g = this.gates[id], on = this.runs(id), want = this.gateOpen(id) ? -Math.PI / 2 : 0;
      g.group.visible = on;
      if (this.signs[id]) this.signs[id].group.visible = on;
      g.angle = on ? damp(g.angle, want, 5, dt) : want;
      if (Math.abs(g.angle - want) < 1e-3) g.angle = want;
      g.pivot.rotation.y = g.angle;
    }
    const id = this.here;
    if (!id || !this.runs(id)) return;
    if (this.signs[id]) {
      const v = this._signView(id), k = v.k == null ? -1 : Math.round(Math.min(1, v.k) * 120);
      const key = [v.head, v.sub, v.t1, v.t2, k].join('|');
      if (key !== this.signs[id].key) { this.signs[id].key = key; drawSign(this.signs[id], v); }
    }
    if (hero && !this.carrying && this.berths[id] && !this.gateOpen(id)) this.keepOut(hero, id);
  }
  keepOut(hero, id) {
    const b = this.berths[id], gw = berthGangway(b);
    const a = (hero.pos.x - gw.x) * b.tx + (hero.pos.z - gw.z) * b.tz;
    const c = (hero.pos.x - b.ex) * b.nx + (hero.pos.z - b.ez) * b.nz;     // > 0 out over the water
    const lim = -(FERRY.GATE_OUT + 0.25);
    if (Math.abs(a) < FERRY.GATE_HALF + 0.2 && c > lim && c < 1) {
      hero.pos.x += b.nx * (lim - c); hero.pos.z += b.nz * (lim - c);
      if (hero._place) hero._place();
    }
  }
  _signView(id) {
    const other = this.other(id), dest = 'till ' + ((this.regions[other] && this.regions[other].name) || other);
    if (this.at === id && (this.phase === 'docked' || this.phase === 'boarding')) {
      const s = Math.max(0, this.left);
      return { color: '#1d6b3a', head: 'GÅ OMBORD', sub: dest, t1: 'går', t2: s <= 3 ? 'nu!' : inTime(s), k: s / FERRY.SIGN_DIAL_S };
    }
    const eta = this._eta(id);
    return { color: '#1f4f7a', head: 'NÄSTA FÄRJA', sub: dest, t1: 'kommer', t2: eta <= 4 ? 'nu!' : inTime(eta), k: eta / FERRY.SIGN_DIAL_S };
  }
  // About when she is alongside at `id` (s), for the sign.
  _eta(id) {
    const cross = this.crossEst + 1.2, dwellOther = this._dwell(this.other(id));
    if (this.phase === 'docked') return this.at === id ? 0 : Math.max(0, this.left) + cross;
    if (this.moving && this.L) {
      const rest = (1 - this.s / this.L) * this.crossEst + (this.phase === 'castoff' ? 1.6 - Math.min(0, this.phaseT) : 0) + 1.2;
      return this.to === id ? rest : rest + dwellOther + cross;
    }
    return cross;
  }

  _deckY(x, z, id) {
    const b = this.berths[id], c = (x - b.ex) * b.nx + (z - b.ez) * b.nz;
    if (c > b.pont + 0.25) return this.pos.y;
    return FERRY.DECK_Y * clamp((c + 0.9) / (b.pont + 1.15), 0, 1);
  }

  _sail(dt, f = 1) {
    const left = this.L - this.s;
    const a = this.vmax / FERRY.ACCEL_S;
    let want = Math.min(this.vmax, Math.sqrt(2 * a * Math.max(0, left)) + 0.4);
    // held (svanodla.js: the swan lizard is alongside): she drifts, and never past the place where the areas are swapped
    if (this.hold) want = this.s < FERRY.SWAP_AT * this.L - 6 ? Math.min(want, FERRY.HOLD_V ?? 0.5) : 0;
    // not in yet: stop before the last stretch and wait
    if (!this.ready && left < FERRY.HOLD_M + 30) want = Math.min(want, Math.max(0, (left - FERRY.HOLD_M) * 0.3));
    if (!this.ready && left <= FERRY.HOLD_M + 1) this.waited += dt;
    this.v = this.v < want ? Math.min(want, this.v + a * dt) : Math.max(want, this.v - a * 1.6 * dt);
    this.s = Math.min(this.L, this.s + this.v * dt * f);
    const u = this.s / this.L;
    const P = this.curve.getPointAt(u);
    this.pos.x = P.x; this.pos.z = P.z;
    const T = this.curve.getTangentAt(Math.min(u, 0.999));
    let hd = Math.atan2(T.x, -T.z);
    // alongside at both ends: from the quay's heading onto the route, and back onto the next quay's
    const k0 = clamp(this.s / FERRY.TURN_M, 0, 1), k1 = clamp(left / FERRY.TURN_M, 0, 1);
    const sm = (x) => x * x * (3 - 2 * x);
    const near = (h0, h) => (Math.abs(wrap(h0 - h)) > Math.PI / 2 ? h0 + Math.PI : h0);   // double-ended: either way along the quay
    hd = hd + wrap(near(this.startHeading, hd) - hd) * (1 - sm(k0));
    hd = hd + wrap(near(this.endHeading, hd) - hd) * (1 - sm(k1));
    this.heading = dampAngle(this.heading, hd, 3, dt * f);
    if (this.s >= this.L - 0.05 && this.ready) {
      this.phase = 'docking'; this.phaseT = 0; this.v = 0;
      this.heading = near(this.endHeading, this.heading);
      if (this.carrying) {
        this.stats.crossS = +this.T.toFixed(1);
        this.stats.waitedS = +this.waited.toFixed(1);
      }
    }
  }

  _ashore(hero) {
    this.phase = 'docked'; this.phaseT = 0;
    this.armed = false;
    this.carrying = false;
    this.left = this._dwell(this.at); this._warned = false;
    this.stats.crossings++;
    this.log({ type: 'game', name: 'ferry_ashore', at: this.at, s: +this.T.toFixed(1), swapMs: this.stats.swapMs, waited: this.stats.waitedS });
    const fn = this.arriveFn; this.arriveFn = null; this.swapFn = null;
    if (fn) fn({ x: hero.pos.x, z: hero.pos.z, heading: hero.heading });
  }

  _pose(t) {
    const bob = Math.sin(t * 0.8) * 0.05;
    this.root.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
    const roll = this.phase === 'sailing' ? Math.sin(t * 0.55) * 0.018 : Math.sin(t * 0.5) * 0.008;
    this.root.rotation.set(Math.sin(t * 0.6) * 0.008, -this.heading, roll, 'YXZ');
    this.root.updateMatrixWorld();
    // the hull on the water: the wake and the foam by its speed
    if (this.root.visible) this.water.boat('ferry', { x: this.pos.x, z: this.pos.z, heading: this.heading, halfL: this.hull.halfL, halfB: this.hull.halfB, speed: this.phase === 'sailing' ? this.v : 0 });
  }

  // The free camera round her: the look deltas turn it (yaw in the ferry's frame, so a turn of the ferry
  // takes it along), the arrow keys too, and while she walks it comes round behind her by itself.
  _camera(ctx, dt = 0) {
    const cam = ctx.camera, C = this.cam, hero = ctx.hero;
    let looked = false;
    if (ctx.look && (ctx.look[0] || ctx.look[1])) {
      // (main.js: look[0] > 0 turns the view right, look[1] > 0 looks up)
      C.yaw = wrap(C.yaw + ctx.look[0]);
      C.pitch = clamp(C.pitch - ctx.look[1], FERRY.CAM.min * Math.PI / 180, FERRY.CAM.max * Math.PI / 180);
      looked = true;
    }
    const inp = ctx.input;
    if (inp && (inp.lookLeft || inp.lookRight)) { C.yaw = wrap(C.yaw + ((inp.lookRight ? 1 : 0) - (inp.lookLeft ? 1 : 0)) * FERRY.LOOK_KEYS * dt); looked = true; }
    if (inp && (inp.lookUp || inp.lookDown)) { C.pitch = clamp(C.pitch + ((inp.lookDown ? 1 : 0) - (inp.lookUp ? 1 : 0)) * 0.9 * dt, FERRY.CAM.min * Math.PI / 180, FERRY.CAM.max * Math.PI / 180); looked = true; }
    C.lookT = looked ? 0 : (C.lookT ?? 9) + dt;
    // behind her as she walks (not while she turns the view herself, nor straight after)
    // (also on her way ashore along the deck: beside her the camera stood inside the saloon)
    const ashore = this.phase === 'alighting' && hero.speed > 0.5;
    if (this.deck && (this.deck.moving || ashore) && (C.lookT > 1.2 || ashore) && FERRY.CAM_FOLLOW > 0 && this.phase !== 'boarding') {
      C.yaw = dampAngle(C.yaw, wrap(hero.heading - this.heading), ashore ? FERRY.CAM_FOLLOW * 2 : FERRY.CAM_FOLLOW, dt);
    }
    // something out on the water she should see (svanodla.js: the swan lizard comes up): the view turns to it
    if (this.camLook && C.lookT > 0.4) {
      if (ctx.t > this.camLook.until) this.camLook = null;
      else C.yaw = dampAngle(C.yaw, wrap(headingOf(this.camLook.x - hero.pos.x, this.camLook.z - hero.pos.z) - this.heading), 2.2, dt);
    }
    const yaw = this.heading + Math.PI + C.yaw;   // behind her by default (her back is to the bow, she looks out)
    const tx = hero.pos.x, ty = this.root.position.y + 1.45, tz = hero.pos.z;
    this._camT = this._camT || new THREE.Vector3(tx, ty, tz);
    this._camT.set(tx, ty, tz);
    // The saloon and the wheelhouse stand between: the camera comes in towards her until it is clear of
    // them (it was lifted over the roof before, and from there the saloon hid her on the fore deck),
    // and looks down a little more the nearer it is.
    const h = this.heading, ch = Math.cos(h), sh = Math.sin(h), S = FERRY.SALOON;
    const inSaloon = (d) => {
      const px = tx + Math.sin(yaw) * Math.cos(C.pitch) * d - this.pos.x, pz = tz - Math.cos(yaw) * Math.cos(C.pitch) * d - this.pos.z;
      const lx = px * ch + pz * sh, lz = -(px * sh - pz * ch);
      return Math.abs(lx) < S[0] + 0.7 && Math.abs(lz) < S[1] + 0.9;
    };
    let want = C.dist, clear = false;
    for (let d = C.dist; d >= 1.6; d -= 0.4) { want = d; if (!inSaloon(d)) { clear = true; break; } }
    C.boom = dt > 0 && C.boom ? damp(C.boom, want, want < C.boom ? 10 : 2.5, dt) : want;
    const pitch = C.pitch + (1 - C.boom / C.dist) * 0.5;
    const cp = Math.cos(pitch);
    cam.position.set(tx + Math.sin(yaw) * cp * C.boom, ty + Math.sin(pitch) * C.boom, tz - Math.cos(yaw) * cp * C.boom);
    if (cam.position.y < FERRY.WATER + 0.6) cam.position.y = FERRY.WATER + 0.6;
    // no clear place at any length (she walks close along the saloon with the view across it): over its roof
    if (!clear) cam.position.y = Math.max(cam.position.y, this.root.position.y + 4.7);
    cam.lookAt(this._camT);
  }

  _engine(on) {
    if (!this.sound) return;
    if (on && !this._eng) this._eng = this.sound.loop('boat_engine', { x: this.pos.x, y: 0, z: this.pos.z }, { gain: 0.8 });
    if (!on && this._eng) { this._eng.stop(1); this._eng = null; }
  }
  _play(name, gain) { if (this.sound) this.sound.play(name, { x: this.pos.x, y: 4, z: this.pos.z }, { gain }); }

  state() {
    return {
      phase: this.phase, at: this.at, to: this.to || null, open: this.open,
      x: +this.pos.x.toFixed(1), z: +this.pos.z.toFixed(1), heading: +((this.heading * 180 / Math.PI + 360) % 360).toFixed(1),
      s: this.L ? Math.round(this.s) : null, L: this.L ? Math.round(this.L) : null, v: +(this.v || 0).toFixed(1),
      swapped: !!this.swapped, ready: !!this.ready, failed: this.failed || null, ...this.stats,
      deck: this.deck ? { x: +this.deck.x.toFixed(2), z: +this.deck.z.toFixed(2), walked: +(this.deck.walked || 0).toFixed(1) } : null, hold: !!this.hold,
      service: this.service, carrying: this.carrying, here: this.here, left: +this.left.toFixed(1), mode: { ...this.mode },
      gate: this.here ? this.gateOpen(this.here) : null, sign: this.here && this.signs[this.here] ? this.signs[this.here].key : null,
    };
  }
}

// She walks the gangway and stands on deck without the area's nav (the deck is over the water).
const FREE_NAV = { collide() {}, ok() { return true; } };

// Where she can be on the deck (local x across, z along, forward -z): inside the bulwark, outside the
// saloon and the benches. p is moved to the nearest such point; r is her radius.
export function deckClamp(p, r = 0.35) {
  const B = FERRY.HB - FERRY.RAIL - r, L = FERRY.HL + 0.25 - FERRY.RAIL - r, S = 0.72 * FERRY.HL;
  const hull = () => {
    p.z = clamp(p.z, -L, L);
    const az = Math.abs(p.z);
    // the rounded ends: the width left at this far along
    const w = az <= S ? B : B * Math.sqrt(Math.max(0, 1 - ((az - S) / (L - S + 0.4)) ** 2));
    p.x = clamp(p.x, -w, w);
  };
  const out = (cx, cz, hx, hz) => {
    const dx = p.x - cx, dz = p.z - cz, px = hx + r - Math.abs(dx), pz = hz + r - Math.abs(dz);
    if (px <= 0 || pz <= 0) return;
    if (px < pz) p.x = cx + Math.sign(dx || 1) * (hx + r); else p.z = cz + Math.sign(dz || 1) * (hz + r);
  };
  hull();
  out(0, 0, FERRY.SALOON[0], FERRY.SALOON[1]);
  const [bz, bw, bd] = FERRY.BENCH;
  for (const sz of [1, -1]) out(0, sz * bz, bw, bd);
  hull();
  return p;
}
