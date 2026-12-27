// Kastellholmen's own things, made here in code on their real places (no
// baking; docs/kastellholmen.md): the flagpole on Kastellet's stair tower with
// the three-tongued naval ensign, the nameless wreck by the west shore, the
// four saluting guns on the terrace and the history board on Örlogsvägen; and
// the large pterosaur that sits on the stair tower (tornodla.js).
//
//   A.kastell = new Kastellholmen({ scene })      (game/area.js regionDrama, Skeppsholmen only)
//   A.kastell.update(dt, t, camera)               // every frame: the flag in the wind, far things hidden
//   A.kastell.setFlag(k)                          // 0 down at the foot of the pole .. 1 at the top
//   A.kastell.flagK                               // where it is now
//   A.kastell.odla                                // the pterosaur on the tower (tornodla.js), null with ?tornodla=0
//   A.kastell.dispose()
//
// The places are OSM's, in the game's frame (metres, x east, z south, origin
// Stortorget; tools/pilot/views.py ll2xy, the same projection as the build):
// the flagpole node 12276969332, the wreck way 1476272712, Kastellet way
// 49744847 with its parts, the board node 13752380802. The guns are not in
// OSM: they stand on the round terrace south of the tower (the low part of
// the building's outline, 3 m), facing out over the water.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundAt, liftAt } from './terrain.js';
import { thingsOf } from './obstacles.js';
import { TornOdla } from './tornodla.js';

// Everything one may want to change is here.
export const KASTELL = {
  FLAG_AT: [1100.2, 255.3],     // the flagpole on the stair tower's roof
  ROOF_M: 22,                   // the stair tower's height (OSM part 440218403)
  POLE_M: 11,                   // the pole's length
  FLAG_W: 4.2, FLAG_H: 2.6,     // the ensign (it is a big one, seen from the ferry)
  FLAG_WIND: 1.0,               // how hard it blows (0 = hangs still)
  WRECK_STERN: [927.8, 221.2],  // the wreck's two ends: the stern out in the water ...
  WRECK_BOW: [955.6, 231.2],    // ... and the bow by the shore
  WRECK_RIBS: 14,               // pairs of ribs (the wreck under the surface has as many: dyk/scen.js)
  WRECK_TOP: 0.6,               // m the tallest ribs, by the shore, stand over the water
  WATER_Y: -1.35,               // the water's surface (ferry.js FERRY.WATER)
  TERRACE_MID: [1102.0, 268.0], // the middle of the round terrace
  TERRACE_M: 3,                 // its height
  GUN_R: 12.6,                  // m from the middle to the guns
  GUN_BEARINGS: [142, 166, 194, 218],   // degrees (0 = north, clockwise): the four guns point out over the water
  BOARD_AT: [1061.1, 280.1], BOARD_FACE: 300,   // the history board, and where its front faces
  FAR: 260,                     // m from the camera: the wreck, the guns and the board are not drawn further off
};

const DEG = Math.PI / 180;
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.8, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide });
function geo(g, x, y, z, rx = 0, ry = 0, rz = 0) {
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
  g.translate(x, y, z);
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  return n;
}
const one = (parts, material, shadow = true) => { const m = new THREE.Mesh(mergeGeometries(parts, false), material); m.castShadow = shadow; m.receiveShadow = true; return m; };

// ---------------------------------------------------------------- the ensign
// Sweden's naval ensign: blue with the yellow cross, swallow-tailed with the
// cross's arm as a third tongue. Drawn once on a canvas; the cuts are alpha.
function ensignTexture() {
  const W = 512, H = 320, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // proportions 5:2:9 along the hoist side's fly (to the cut), 4:2:4 up the hoist; the tails beyond
  const u = H / 10, cut = 16 * u * (W / (26 * u));
  g.fillStyle = '#005293';
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(cut, 4 * u); g.lineTo(W, 5 * u); g.lineTo(cut, 6 * u); g.lineTo(W, H); g.lineTo(0, H); g.closePath();
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#fecb00';
  const sx = W / 26;
  g.fillRect(5 * sx, 0, 2 * sx + 2, H);       // the upright
  g.fillRect(0, 4 * u, W, 2 * u);             // the arm, out into the middle tongue
  g.restore();
  // the middle tongue is the cross's own arm, pointed
  g.fillStyle = '#fecb00';
  g.beginPath(); g.moveTo(cut - 2, 4 * u); g.lineTo(W, 5 * u); g.lineTo(cut - 2, 6 * u); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- the wreck
// A warship from around 1600, sunk on purpose and filled with stone as the
// footing of a bridge (vrak.se 2026-03-06): the keel, pairs of ribs whose tips
// stand just over the water, a few strakes of planking and the stones inside.
// Local frame: +x from the stern to the bow, y up, the water at 0.
export function buildWreck(len, nRibs) {
  const wood = [], stone = [], top = KASTELL.WRECK_TOP;
  const half = 3.25;                               // 6.5 m wide (sv.wikipedia Örlogsfartyget vid Kastellholmen)
  const plan = (u) => half * Math.sin(Math.PI * (0.12 + 0.84 * u)) ** 0.6;      // full amidships, drawn in at both ends
  wood.push(geo(new THREE.BoxGeometry(len, 0.35, 0.45), len / 2, -0.75, 0));               // the keelson
  const ribs = [];
  for (let i = 0; i < nRibs; i++) {
    const u = (i + 0.5) / nRibs, x = u * len, w = plan(u);
    // she lies with the bow up the shore: the ribs stand highest there and go under towards the stern,
    // and they are worn down unevenly
    const tip = top * (0.25 + 0.75 * u) - 0.5 * (1 - u) - 0.22 * (0.5 + 0.5 * Math.sin(i * 2.4 + 0.7));
    ribs.push({ x, w, tip });
    for (const s of [1, -1]) {
      const h = 0.95 + tip + (s > 0 ? 0 : 0.1 * Math.sin(i * 1.9));
      wood.push(geo(new THREE.BoxGeometry(0.34, h, 0.36), x, -0.95 + h / 2, s * (w - 0.1), -s * 0.3, 0, 0));
      wood.push(geo(new THREE.BoxGeometry(0.24, 0.22, w), x, -0.82, s * w / 2));             // the floor timber
    }
    // the stones she was filled with
    for (let k = 0; k < 3; k++) {
      const r = 0.3 + 0.24 * Math.abs(Math.sin(i * 7.1 + k * 2.3));
      const z = (Math.sin(i * 3.3 + k * 1.7)) * w * 0.55;
      stone.push(geo(new THREE.IcosahedronGeometry(r, 0), x + Math.sin(i + k) * 0.3, -0.6 + r * 0.25 + 0.45 * u, z, i, k, 0));
    }
  }
  // what is left of the planking along both sides, a strake that rises towards the bow
  for (const s of [1, -1]) for (const [a, b] of [[0.2, 0.5], [0.56, 0.9]]) {
    const L = (b - a) * len, um = (a + b) / 2;
    wood.push(geo(new THREE.BoxGeometry(L, 0.34, 0.09), um * len, -0.42 + 0.4 * um, s * plan(um) * 0.97, 0, s * 0.03, -0.012));
  }
  // the stem by the shore, leaning out of the water
  wood.push(geo(new THREE.BoxGeometry(0.36, 2.0, 0.36), len - 0.3, 0.0, 0, 0, 0, -0.45));
  const g = new THREE.Group();
  g.name = 'kastell_wreck';
  g.add(one(wood, mat('#4a3a2a', { r: 0.95 }), false), one(stone, mat('#5f615a', { r: 0.95 }), false));
  // what is under the surface, seen through the water: the hull's dark plan just over it (the game's water is not see-through)
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const d = c.getContext('2d');
  d.fillStyle = 'rgba(38, 30, 20, 0.62)';
  d.beginPath();
  for (let i = 0; i <= 64; i++) { const u = i / 64; d.lineTo(u * 512, 64 - plan(u) / half * 56); }
  for (let i = 64; i >= 0; i--) { const u = i / 64; d.lineTo(u * 512, 64 + plan(u) / half * 56); }
  d.closePath(); d.filter = 'blur(5px)'; d.fill();
  d.filter = 'none'; d.strokeStyle = 'rgba(20, 15, 10, 0.5)'; d.lineWidth = 5;
  for (const r of ribs) { d.beginPath(); d.moveTo(r.x / len * 512, 64 - r.w / half * 54); d.lineTo(r.x / len * 512, 64 + r.w / half * 54); d.stroke(); }
  d.beginPath(); d.moveTo(8, 64); d.lineTo(504, 64); d.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(len, half * 2.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2; shade.position.set(len / 2, 0.035, 0); shade.renderOrder = 2;
  g.add(shade);
  return g;
}

// ---------------------------------------------------------------- a saluting gun
// An iron barrel on a low wooden carriage with four small wheels. Local -z is the muzzle.
export function buildGun() {
  const iron = [], wood = [];
  gunParts(iron, wood, 0, -0.3, 0, 0);
  const g = new THREE.Group();
  g.add(one(iron, mat('#23272a', { r: 0.5, m: 0.6 })), one(wood, mat('#5b4028', { r: 0.85 })));
  return g;
}
function gunParts(iron, wood, x, y, z, ry) {
  const M = new THREE.Matrix4().makeRotationY(ry).multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)).setPosition(x, y + 0.3, z);
  const put = (list, g) => { g.applyMatrix4(M); list.push(g); };
  put(iron, geo(new THREE.CylinderGeometry(0.11, 0.17, 1.9, 12), 0, 0.72, -0.25, Math.PI / 2 - 0.05, 0, 0));
  put(iron, geo(new THREE.CylinderGeometry(0.135, 0.135, 0.1, 12), 0, 0.77, -1.16, Math.PI / 2, 0, 0));      // the muzzle ring
  put(iron, geo(new THREE.SphereGeometry(0.13, 10, 8), 0, 0.67, 0.72));                                      // the cascabel
  for (const sx of [1, -1]) {
    put(wood, geo(new THREE.BoxGeometry(0.12, 0.46, 1.5), sx * 0.26, 0.4, 0));                               // the cheeks
    for (const sz of [-0.45, 0.45]) put(wood, geo(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 12), sx * 0.38, 0.19, sz, 0, 0, Math.PI / 2));
  }
  put(wood, geo(new THREE.BoxGeometry(0.64, 0.1, 1.5), 0, 0.2, 0));
}

// ---------------------------------------------------------------- the ship of 1990
// a grey corvette as HMS Stockholm was in 1990, far off on the water: hull, house, mast, a gun forward (local +x is her bow)
export function buildCorvette() {
  const g = new THREE.Group();
  const grey = mat('#8a949c', { r: 0.6 }), dark = mat('#5b6268', { r: 0.6 });
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
  const hull = new THREE.Shape();
  hull.moveTo(-25, -3.4); hull.lineTo(16, -3.4); hull.quadraticCurveTo(23, -2.6, 25, 0); hull.quadraticCurveTo(23, 2.6, 16, 3.4); hull.lineTo(-25, 3.4); hull.closePath();
  const hg = new THREE.ExtrudeGeometry(hull, { depth: 3.4, bevelEnabled: false }); hg.rotateX(Math.PI / 2); hg.translate(0, 2.4, 0);
  g.add(new THREE.Mesh(hg, grey));
  g.add(box(16, 3.2, 5.4, grey, -2, 4.0, 0), box(7, 2.4, 4.4, grey, 0, 6.8, 0), box(0.5, 7, 0.5, dark, -1, 11.5, 0), box(3.2, 0.3, 0.3, dark, -1, 13, 0));
  g.add(box(2.6, 1.6, 2.6, dark, 14, 3.2, 0));
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 8), dark); barrel.rotation.z = Math.PI / 2 - 0.25; barrel.position.set(16.6, 4.0, 0); g.add(barrel);
  // her own ensign at the stern
  g.add(box(0.12, 3, 0.12, dark, -24, 3.9, 0));
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), new THREE.MeshBasicMaterial({ color: 0x005293, side: THREE.DoubleSide })); fl.position.set(-25.3, 4.6, 0); g.add(fl);
  g.traverse((o) => { o.userData.cameraIgnore = true; });
  return g;
}

// ---------------------------------------------------------------- the pole and its flag
// The white pole with its gilded knob and the ensign on it: on Kastellet's
// tower, and on its own in the hoisting minigame's test scene (minigames/takt.js).
export class FlagPole {
  constructor() {
    const K = KASTELL;
    const g = new THREE.Group();
    g.name = 'kastell_flag';
    g.add(one([
      geo(new THREE.CylinderGeometry(0.07, 0.11, K.POLE_M, 10), 0, K.POLE_M / 2, 0),
      geo(new THREE.CylinderGeometry(0.2, 0.26, 0.3, 10), 0, 0.15, 0),
    ], mat('#f1efe8', { r: 0.5 }), false));
    g.add(one([geo(new THREE.SphereGeometry(0.16, 10, 8), 0, K.POLE_M + 0.1, 0)], mat('#d9a520', { r: 0.35, m: 0.6 }), false));
    // the cloth: a grid waved on the CPU (a hundred vertices), its hoist edge along the pole
    const cloth = new THREE.PlaneGeometry(K.FLAG_W, K.FLAG_H, 14, 6);
    cloth.translate(K.FLAG_W / 2, 0, 0);
    this.cloth = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: ensignTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }));
    this.cloth.frustumCulled = false;
    this._rest = cloth.attributes.position.array.slice();
    g.add(this.cloth);
    this.group = g;
    this.k = 1;
    this.set(1);
  }
  // k: 0 at the foot of the pole, 1 hoisted
  set(k) {
    const K = KASTELL;
    this.k = Math.max(0, Math.min(1, k));
    const lo = K.FLAG_H / 2 + 0.6, hi = K.POLE_M - K.FLAG_H / 2 - 0.15;
    this.cloth.position.set(0.09, lo + (hi - lo) * this.k, 0);
  }
  // the wind: waves that grow away from the pole, the fly end sagging a little
  wave(t) {
    const K = KASTELL, a = this.cloth.geometry.attributes.position, r = this._rest, w = K.FLAG_WIND;
    for (let i = 0; i < a.count; i++) {
      const x = r[3 * i], y = r[3 * i + 1], u = x / K.FLAG_W;
      a.array[3 * i + 2] = w * u * (0.34 * Math.sin(x * 2.1 - t * 5.2 + y * 0.8) + 0.16 * Math.sin(x * 4.7 - t * 8.1));
      a.array[3 * i + 1] = y - u * u * 0.28 + w * u * 0.07 * Math.sin(x * 1.7 - t * 4.3);
    }
    a.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
}

// ---------------------------------------------------------------- everything
export class Kastellholmen {
  constructor({ scene, nav = null, level = null, sound = null, hero = null, odla = true }) {
    this.scene = scene;
    this.nav = nav;
    this.group = new THREE.Group();
    this.group.name = 'kastellholmen';
    this.near = new THREE.Group();          // hidden far from the camera
    this.group.add(this.near);
    this.t = 0;
    this._flag();
    this._wreck();
    this._guns();
    this._board();
    scene.add(this.group);
    // the pterosaur on the stair tower (in a group of its own: true heights)
    this.odla = odla ? new TornOdla({ scene, level, sound, hero }) : null;
    // what stands where she walks is solid and in the nav (obstacles.js): the board, and the
    // wreck's bow on the shore; the guns stand on the terrace, where the nav does not reach
    const T = thingsOf(nav);
    if (T) { this._things = [T.addObject(this.board, { owner: 'kastell:tavla' }), T.addObject(this.wreck, { owner: 'kastell:vrak' })]; this._T = T; }
  }

  // what stands on a roof is lifted as the house under it, the rest as the ground
  _roofY(x, z, h) { return h + liftAt(x, h, z) - groundAt(x, z); }

  _flag() {
    const K = KASTELL, [x, z] = K.FLAG_AT;
    this.pole = new FlagPole();
    const g = this.pole.group;
    g.position.set(x, this._roofY(x, z, K.ROOF_M), z);
    this.flag = g; this.cloth = this.pole.cloth;
    this.poleTop = new THREE.Vector3(x, g.position.y + K.POLE_M, z);
    this.group.add(g);
  }
  // k: 0 at the foot of the pole, 1 hoisted
  setFlag(k) { this.pole.set(k); }
  get flagK() { return this.pole.k; }
  // the flag's middle in the world (for a camera or a marker)
  flagAt(out = new THREE.Vector3()) { return out.set(this.flag.position.x + KASTELL.FLAG_W / 2, this.flag.position.y + this.cloth.position.y, this.flag.position.z); }

  _wreck() {
    const K = KASTELL, [sx, sz] = K.WRECK_STERN, [bx, bz] = K.WRECK_BOW;
    const len = Math.hypot(bx - sx, bz - sz);
    const g = buildWreck(len, K.WRECK_RIBS);
    g.position.set(sx, K.WATER_Y, sz);
    g.rotation.y = -Math.atan2(bz - sz, bx - sx);
    this.wreck = g; this.wreckLen = len;
    this.near.add(g);
  }

  _guns() {
    const K = KASTELL, [cx, cz] = K.TERRACE_MID;
    const iron = [], wood = [];
    this.guns = K.GUN_BEARINGS.map((deg) => {
      const b = deg * DEG, dx = Math.sin(b), dz = -Math.cos(b);
      const x = cx + dx * K.GUN_R, z = cz + dz * K.GUN_R, y = this._roofY(x, z, K.TERRACE_M);
      gunParts(iron, wood, x, y, z, -b);
      return { x, z, y, bearing: deg, dx, dz };
    });
    const g = new THREE.Group();
    g.name = 'kastell_guns';
    g.add(one(iron, mat('#23272a', { r: 0.5, m: 0.6 })), one(wood, mat('#5b4028', { r: 0.85 })));
    this.near.add(g);
  }

  _board() {
    const K = KASTELL, [x, z] = K.BOARD_AT;
    const g = new THREE.Group();
    g.name = 'kastell_board';
    g.position.set(x, 0, z);
    g.rotation.y = -K.BOARD_FACE * DEG + Math.PI;
    const c = document.createElement('canvas'); c.width = 512; c.height = 320;
    const d = c.getContext('2d');
    d.fillStyle = '#f3ecd9'; d.fillRect(0, 0, 512, 320);
    d.fillStyle = '#1d3557'; d.fillRect(0, 0, 512, 64);
    d.fillStyle = '#f3ecd9'; d.font = '700 38px Georgia, serif'; d.textBaseline = 'middle'; d.fillText('KASTELLHOLMEN', 22, 34);
    d.fillStyle = '#3b2a1d'; d.font = '26px Georgia, serif';
    ['1640  en bro på sänkta skepp', '1848  Kastellet', '1880  bron av i dag', '1990  flaggan'].forEach((s, i) => d.fillText(s, 26, 108 + i * 52));
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    face.position.set(0, 1.25, 0.036); face.rotation.x = -0.18;
    g.add(face);
    g.add(one([
      geo(new THREE.BoxGeometry(1.3, 0.85, 0.06), 0, 1.25, 0, -0.18, 0, 0),
      geo(new THREE.BoxGeometry(0.08, 1.0, 0.08), -0.5, 0.5, -0.06), geo(new THREE.BoxGeometry(0.08, 1.0, 0.08), 0.5, 0.5, -0.06),
    ], mat('#2c3a33', { r: 0.6, m: 0.3 })));
    this.board = g;
    this.near.add(g);
  }

  update(dt, t, camera) {
    this.t = t;
    const K = KASTELL;
    if (this.odla) this.odla.update(dt, t, camera);
    if (camera) {
      // the wreck, the guns and the board only near (the flag is a landmark and always drawn)
      const p = camera.position, c = K.TERRACE_MID;
      const d = Math.min(Math.hypot(p.x - c[0], p.z - c[1]), Math.hypot(p.x - K.WRECK_BOW[0], p.z - K.WRECK_BOW[1]));
      const vis = d < K.FAR;
      if (this.near.visible !== vis) this.near.visible = vis;
      this._flagNear = Math.hypot(p.x - K.FLAG_AT[0], p.z - K.FLAG_AT[1]) < 900;
    }
    if (this._flagNear === false) return;
    this.pole.wave(t);
  }

  state() {
    const r = (v) => +v.toFixed(2);
    return {
      flag: { x: KASTELL.FLAG_AT[0], z: KASTELL.FLAG_AT[1], y: r(this.flag.position.y), k: r(this.flagK), ground: r(groundAt(...KASTELL.FLAG_AT)) },
      wreck: { stern: KASTELL.WRECK_STERN, bow: KASTELL.WRECK_BOW, len: r(this.wreckLen), ribs: KASTELL.WRECK_RIBS, ground: r(groundAt(...KASTELL.WRECK_BOW)) },
      guns: this.guns.map((q) => ({ x: r(q.x), z: r(q.z), y: r(q.y), bearing: q.bearing, ground: r(groundAt(q.x, q.z)) })),
      board: { x: KASTELL.BOARD_AT[0], z: KASTELL.BOARD_AT[1], ground: r(groundAt(...KASTELL.BOARD_AT)) },
      near: this.near.visible,
      odla: this.odla ? this.odla.state() : null,
    };
  }

  dispose() {
    if (this._T) for (const h of this._things) this._T.remove(h);
    if (this.odla) { this.odla.dispose(); this.odla = null; }
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (m.map) m.map.dispose(); m.dispose(); }
    });
  }
}
