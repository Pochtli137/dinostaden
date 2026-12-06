// Things the side quests put in the street (docs/sidouppdrag.md), made here:
// Bashqim's fruit and vegetable stand, his white van, the crates. Each
// builder returns a THREE.Group standing on y = 0 that faces +z (the stand's
// customer side, the van's back doors).
//
//   fruitStand({ name })   the table, the slanted crates, the striped awning and the sign
//   van()                  a white delivery van with its back doors open
//   crate(kind)            a wooden crate full of one kind (VEG)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const VEG = {
  tomat: { name: 'tomater', color: '#d8352a', shape: 'ball', r: 0.045 },
  apple: { name: 'äpplen', color: '#7cbf3a', shape: 'ball', r: 0.045 },
  apelsin: { name: 'apelsiner', color: '#f29a1f', shape: 'ball', r: 0.05 },
  citron: { name: 'citroner', color: '#f2d23c', shape: 'ball', r: 0.04, sy: 1.25 },
  morot: { name: 'morötter', color: '#ee7a1a', shape: 'stick', r: 0.022, l: 0.16 },
  gurka: { name: 'gurkor', color: '#3f8a2c', shape: 'stick', r: 0.03, l: 0.24 },
  aubergine: { name: 'auberginer', color: '#4a2257', shape: 'ball', r: 0.05, sy: 1.6 },
};
export const VEG_ORDER = ['tomat', 'apple', 'apelsin', 'morot', 'gurka', 'citron'];

const M = {};
const mat = (c, o = {}) => (M[c + JSON.stringify(o)] = M[c + JSON.stringify(o)] || new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.75, metalness: o.m ?? 0 }));
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
// a mesh at a place (Object.assign cannot set position: it is read-only)
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
// A group's own meshes as one mesh per material (granskningen 2026-11-22: the stand, the van and
// the crates were 294 meshes, each its own draw and shadow caster, seen from Västerlånggatan and
// Stortorget). Children whose name is in keep (the crates in the stand, which the crate game adds
// to and which stay groups of their own) are left as they are; the sign keeps its own material.
function merged(g, keep = () => false) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), m4 = new THREE.Matrix4();
  const by = new Map(), old = [];
  const walk = (o) => {
    for (const c of o.children) {
      if (keep(c)) continue;
      if (c.isMesh && !Array.isArray(c.material)) {
        const geo = c.geometry.clone().applyMatrix4(m4.multiplyMatrices(inv, c.matrixWorld));
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
        if (!by.has(c.material)) by.set(c.material, []);
        by.get(c.material).push(geo);
        old.push(c);
      }
      walk(c);
    }
  };
  walk(g);
  for (const c of old) { c.parent.remove(c); c.geometry.dispose(); }
  // empty groups left behind (the produce heaps)
  const empty = [];
  g.traverse((o) => { if (o !== g && !o.isMesh && o.children.length === 0 && !keep(o)) empty.push(o); });
  for (const o of empty) o.parent.remove(o);
  for (const [mat, geos] of by) {
    const all = geos.every((q) => q.index) ? geos : geos.map((q) => (q.index ? q.toNonIndexed() : q));
    const geo = mergeGeometries(all, false);
    for (const q of geos) q.dispose();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

// the produce in a crate's top: n of one kind in a little heap
function produce(kind, w, d, rng = Math.random) {
  const V = VEG[kind] || VEG.tomat;
  const g = new THREE.Group();
  const m = mat(V.color, { r: 0.45 });
  const geo = V.shape === 'stick' ? new THREE.CylinderGeometry(V.r * 0.6, V.r, V.l, 8) : new THREE.SphereGeometry(V.r, 10, 8);
  const nx = Math.max(2, Math.floor(w / (V.r * 2.2))), nz = Math.max(2, Math.floor(d / (V.r * 2.2)));
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    for (let layer = 0; layer < 2; layer++) {
      if (layer && rng() < 0.45) continue;
      const o = new THREE.Mesh(geo, m);
      o.position.set(-w / 2 + (i + 0.5) * w / nx + (rng() - 0.5) * 0.01, V.r + layer * V.r * 1.2, -d / 2 + (k + 0.5) * d / nz + (rng() - 0.5) * 0.01);
      if (V.shape === 'stick') { o.rotation.z = Math.PI / 2; o.rotation.y = (rng() - 0.5) * 0.6; o.position.y = V.r + layer * V.r * 1.6; }
      if (V.sy) o.scale.y = V.sy;
      g.add(o);
    }
  }
  return g;
}

// a wooden crate 0.5 x 0.3 x 0.32 m, full
export function crate(kind = 'tomat', { w = 0.5, d = 0.32, h = 0.26 } = {}) {
  const g = new THREE.Group();
  g.name = 'crate_' + kind;
  const wood = mat('#b98a55', { r: 0.9 }), dark = mat('#8a6238', { r: 0.9 });
  const t = 0.018;
  g.add(at(box(w, t, d, dark), 0, t / 2, 0));
  for (const s of [-1, 1]) {
    for (const y of [0.06, 0.17]) {
      g.add(at(box(w, 0.07, t, wood), 0, y, s * (d / 2 - t / 2)));
      g.add(at(box(t, 0.07, d, wood), s * (w / 2 - t / 2), y, 0));
    }
    g.add(at(box(0.03, h, 0.03, dark), s * (w / 2 - 0.015), h / 2, d / 2 - 0.015));
    g.add(at(box(0.03, h, 0.03, dark), s * (w / 2 - 0.015), h / 2, -d / 2 + 0.015));
  }
  const p = produce(kind, w - 0.06, d - 0.06);
  p.position.y = h - 0.12;
  g.add(p);
  g.userData.kind = kind;
  g.userData.h = h;
  return merged(g);
}

function signTexture(text, sub) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 192;
  const x = c.getContext('2d');
  x.fillStyle = '#f6efdc'; x.fillRect(0, 0, 1024, 192);
  x.strokeStyle = '#2f6b2a'; x.lineWidth = 14; x.strokeRect(7, 7, 1010, 178);
  x.fillStyle = '#2f6b2a';
  x.font = '800 92px "Avenir Next", Avenir, Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 512, sub ? 80 : 98);
  if (sub) { x.font = '700 44px "Avenir Next", Avenir, Arial, sans-serif'; x.fillStyle = '#c0392b'; x.fillText(sub, 512, 150); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// the stand: 2.6 m wide, its customers' side +z, the seller behind it (-z)
// free: front-row places left without a crate (userData.free: where they are, for a basket; quests/bashqim.js)
export function fruitStand({ name = 'BASHQIMS', sub = 'FRUKT & GRÖNT', kinds = VEG_ORDER, free = [] } = {}) {
  const g = new THREE.Group();
  g.name = 'fruit_stand';
  const wood = mat('#9a6a3c', { r: 0.85 }), green = mat('#2f6b2a', { r: 0.7 }), white = mat('#f2efe6', { r: 0.8 });
  const W = 2.6, D = 1.0, H = 0.82;
  // the table with a cloth
  g.add(at(box(W, 0.06, D, wood), 0, H, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(box(0.06, H, 0.06, wood), sx * (W / 2 - 0.05), H / 2, sz * (D / 2 - 0.05)));
  g.add(at(box(W + 0.02, 0.5, 0.02, green), 0, H - 0.25, D / 2 + 0.01));
  // the display: two rows of crates, the back row raised (slots for the game: g.userData.slots)
  const slots = [];
  const per = 5;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < per; i++) {
      const x = -W / 2 + 0.28 + i * ((W - 0.56) / (per - 1));
      const z = row ? -0.2 : 0.22, y = H + 0.03 + row * 0.16;
      slots.push({ x, y, z, tilt: row ? 0.25 : 0.18 });
    }
  }
  g.userData.slots = slots;
  // half the slots full already (the game fills the rest); the back row is what the van brings
  slots.forEach((s, i) => {
    if (i >= per) return;
    if (free.includes(i)) { (g.userData.free = g.userData.free || []).push({ x: s.x, y: H + 0.03, z: s.z + 0.04 }); return; }
    const c = crate(kinds[(i + 2) % kinds.length], { w: 0.44, d: 0.3, h: 0.2 });
    c.position.set(s.x, s.y, s.z); c.rotation.x = s.tilt;
    g.add(c);
  });
  if (row1Riser) {
    g.add(at(box(W - 0.1, 0.16, 0.36, wood), 0, H + 0.08, -0.2));
  }
  // the awning: poles, a green and white striped roof sloping to the front
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, sz < 0 ? 2.45 : 2.2, 8), mat('#5b5f63', { r: 0.5, m: 0.6 }));
    pole.position.set(sx * (W / 2 + 0.05), (sz < 0 ? 2.45 : 2.2) / 2, sz * (D / 2 + 0.15));
    g.add(pole);
  }
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    const s = box(W / stripes + 0.005, 0.02, D + 0.5, i % 2 ? white : green);
    s.position.set(-W / 2 + (i + 0.5) * W / stripes, 2.33, 0);
    s.rotation.x = Math.atan2(0.25, D + 0.3);
    g.add(s);
  }
  // the valance with scallops along the front
  for (let i = 0; i < 14; i++) {
    const v = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10, Math.PI, Math.PI), i % 2 ? white : green);
    v.position.set(-W / 2 + 0.1 + i * (W - 0.2) / 13, 2.2, D / 2 + 0.26);
    g.add(v);
  }
  // the sign over the front
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.41), new THREE.MeshStandardMaterial({ map: signTexture(name, sub), roughness: 0.8 }));
  sign.position.set(0, 2.42, D / 2 + 0.3);
  sign.rotation.x = -0.1;
  g.add(sign);
  // crates stacked on the ground beside it
  for (let i = 0; i < 3; i++) {
    const c = crate(kinds[i], { w: 0.5, d: 0.32, h: 0.26 });
    c.position.set(W / 2 + 0.45, i * 0.27, -0.2 + (i % 2) * 0.03);
    c.rotation.y = (i - 1) * 0.08;
    g.add(c);
  }
  return merged(g, (o) => (o.name || '').startsWith('crate_'));
}
const row1Riser = true;

// a white van, 4.9 m long, its back (+z) doors open
export function van() {
  const g = new THREE.Group();
  g.name = 'van';
  const white = mat('#eeeeea', { r: 0.35, m: 0.1 }), glass = mat('#273038', { r: 0.1, m: 0.2 }), black = mat('#1d1f21', { r: 0.8 }), grey = mat('#9aa0a6', { r: 0.4, m: 0.5 });
  const L = 4.9, Wd = 1.95;
  const body = box(Wd, 1.75, L - 1.0, white); body.position.set(0, 0.35 + 0.875, 0.5); g.add(body);
  const cab = box(Wd, 1.25, 1.1, white); cab.position.set(0, 0.35 + 0.625, -L / 2 + 0.55); g.add(cab);
  const hood = box(Wd, 0.5, 0.4, white); hood.position.set(0, 0.6, -L / 2 + 0.2); g.add(hood);
  const wind = box(Wd - 0.12, 0.6, 0.04, glass); wind.position.set(0, 1.3, -L / 2 + 1.0); wind.rotation.x = -0.35; g.add(wind);
  for (const s of [-1, 1]) {
    const win = box(0.04, 0.5, 0.7, glass); win.position.set(s * (Wd / 2 + 0.01), 1.32, -L / 2 + 0.6); g.add(win);
    for (const z of [-L / 2 + 0.85, L / 2 - 0.75]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18), black);
      w.rotation.z = Math.PI / 2; w.position.set(s * (Wd / 2 - 0.08), 0.36, z); g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.27, 12), grey);
      hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); g.add(hub);
    }
  }
  // the open back: the floor of the load space, two doors swung out
  const floor = box(Wd - 0.12, 0.05, 0.02, grey); floor.position.set(0, 0.62, L / 2); g.add(floor);
  const inside = box(Wd - 0.14, 1.6, 0.02, mat('#4b4f55', { r: 0.9 })); inside.position.set(0, 1.25, L / 2 - 0.6); g.add(inside);
  for (const s of [-1, 1]) {
    const door = box(Wd / 2 - 0.02, 1.6, 0.05, white);
    door.geometry.translate(s * (Wd / 4), 0, 0);
    door.position.set(s * (Wd / 2), 1.2, L / 2 + 0.02);
    door.rotation.y = s * 1.75;
    g.add(door);
  }
  const bumper = box(Wd, 0.18, 0.15, black); bumper.position.set(0, 0.42, L / 2 + 0.05); g.add(bumper);
  const lights = box(Wd, 0.14, 0.06, mat('#c0392b', { r: 0.3 })); lights.position.set(0, 0.62, L / 2 + 0.03); lights.scale.x = 1.02; g.add(lights);
  return merged(g);
}

// A basket of apples for the customers to help themselves (sido/apple.js), on an upturned crate
// (stand: true) or to be put on a table. The apples are meshes of their own (userData.apples),
// so one can be seen leaving the basket.
export function appleBasket({ n = 7, stand = false } = {}) {
  const g = new THREE.Group();
  g.name = 'apple_basket';
  const wood = mat('#b98a55', { r: 0.9 }), dark = mat('#8a6238', { r: 0.9 }), wicker = mat('#c9a063', { r: 0.95 });
  const fixed = new THREE.Group();
  // the upturned crate
  const H = stand ? 0.52 : 0;
  if (stand) {
    for (const y of [0.09, 0.26, 0.43]) for (const s of [-1, 1]) {
      fixed.add(at(box(0.5, 0.12, 0.018, wood), 0, y, s * 0.19));
      fixed.add(at(box(0.018, 0.12, 0.38, wood), s * 0.24, y, 0));
    }
    fixed.add(at(box(0.52, 0.02, 0.42, dark), 0, H - 0.01, 0));
  }
  // the basket: a low wicker bowl with a rim
  const side = new THREE.MeshStandardMaterial({ color: '#c9a063', roughness: 0.95, side: THREE.DoubleSide });
  fixed.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.11, 20, 1, true), side), 0, H + 0.055, 0));
  fixed.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 20), wicker), 0, H + 0.008, 0));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.014, 6, 24), dark);
  rim.rotation.x = Math.PI / 2;
  fixed.add(at(rim, 0, H + 0.11, 0));
  g.add(merged(fixed));
  // the apples: a ring and one on top
  const apples = [];
  for (let i = 0; i < n; i++) {
    const a = apple(i % 3 === 2 ? '#8fbf3a' : '#c8281e');
    if (i < n - 1) { const t = (i / (n - 1)) * Math.PI * 2 + 0.3; a.position.set(Math.sin(t) * 0.105, H + 0.09, Math.cos(t) * 0.105); }
    else a.position.set(0, H + 0.145, 0);
    a.rotation.set((i * 1.7) % 0.5 - 0.25, i * 2.1, (i * 0.9) % 0.4 - 0.2);
    g.add(a); apples.push(a);
  }
  g.userData.apples = apples;
  g.userData.top = H + 0.16;
  return g;
}

// an apple 7 cm across with a stalk, its middle at the origin
export function apple(color = '#c8281e') {
  const g = new THREE.Group();
  g.name = 'apple';
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), mat(color, { r: 0.35 }));
  body.scale.set(1, 0.9, 1);
  body.castShadow = true;
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.02, 5), mat('#5a3d22', { r: 0.9 }));
  stalk.position.y = 0.036; stalk.rotation.z = 0.25;
  g.add(body, stalk);
  return g;
}
