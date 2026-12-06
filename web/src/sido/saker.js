// Things for side quests 4 to 7 (docs/sidouppdrag.md), made here like
// sets.js: each builder returns a THREE.Group standing on y = 0 that faces
// +z (its front, the side the customer or the onlooker stands on).
//
//   fishStall()       the fishmonger's stall on Slottskajen: a table with ice and fish, an awning, a sign
//   fish(kind, own)   a fish (FISH: abborre, strömming, lax), about life size, nose at +z
//   bucket()          a zinc bucket with water
//   strawBarrel()     a half-sawn barrel with straw, the fishwives' winter seat
//   iceBox(kinds)     a wooden box of ice with fish on it
//   chair()           a folding chair, the seat 0.45 m up, the back at -z (one sits facing +z)
//   chairCart()       a church's trolley with chairs leaning in it (userData.stack: the chairs)
//   musicStand()      a black music stand
//   jarnpojke()       Järnpojken (Liss Eriksson 1967): a boy 15 cm high sitting with his arms round his knees
//   rod()             a fishing rod 2.2 m along +y from the handle; userData.tip

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const M = {};
// cached and shared between the sets in the street and the minigames (kit.js disposeTree passes userData.shared by)
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!M[k]) { M[k] = new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.75, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide }); M[k].userData.shared = true; } return M[k]; };
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const shadows = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };

// ------------------------------------------------------------ fish
export const FISH = {
  abborre: { name: 'Abborre', len: 0.26, h: 0.075, back: '#4d6b2c', side: '#b9b45a', belly: '#e9e2c2', fin: '#e0602a', stripes: true },
  stromming: { name: 'Strömming', len: 0.18, h: 0.04, back: '#3d6f86', side: '#c9d6dc', belly: '#f2f4f2', fin: '#9fb3bb' },
  lax: { name: 'Lax', len: 0.72, h: 0.16, back: '#4c5f6e', side: '#c7cfd3', belly: '#f1f1ec', fin: '#6d7c86', spots: true },
  // for the float fishing at Mälartorget (minigames/meta.js): the long green pike with pale spots, the
  // sand-yellow zander with dark bands, the silver-blue sea trout with dark spots (the colours told
  // apart from the quay, a little clearer than in life)
  gadda: { name: 'Gädda', len: 0.78, h: 0.1, back: '#3f6a24', side: '#7fb43c', belly: '#eef0c8', fin: '#c9743a', pale: true },
  gos: { name: 'Gös', len: 0.5, h: 0.095, back: '#7a6a3c', side: '#d9c079', belly: '#f4ecd0', fin: '#a08a52', bands: true },
  oring: { name: 'Havsöring', len: 0.58, h: 0.13, back: '#4a6f9c', side: '#e3ebf2', belly: '#ffffff', fin: '#6f8fb0', spots: true },
};

function fishSkin(F) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, F.back); g.addColorStop(0.45, F.side); g.addColorStop(1, F.belly);
  x.fillStyle = g; x.fillRect(0, 0, 256, 64);
  if (F.stripes) { x.fillStyle = 'rgba(30,40,15,.55)'; for (let i = 0; i < 6; i++) x.fillRect(60 + i * 26, 0, 10, 34); }
  if (F.pale) { x.fillStyle = 'rgba(236,232,170,.75)'; for (let i = 0; i < 34; i++) { x.beginPath(); x.ellipse(24 + Math.random() * 210, 6 + Math.random() * 34, 5, 2.4, 0, 0, 7); x.fill(); } }
  if (F.bands) { x.fillStyle = 'rgba(40,48,40,.35)'; for (let i = 0; i < 8; i++) x.fillRect(46 + i * 24, 0, 13, 26); }
  if (F.spots) { x.fillStyle = 'rgba(20,25,30,.7)'; for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(30 + Math.random() * 200, 4 + Math.random() * 22, 2.2, 0, 7); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const skins = {};
// own: materials of its own, not the shared ones (a fish kept off the hills' lift, userData.terrSkip:
// a shared material lifted for the fish on the stall would lift this one too, terrain.js terrainize)
export function fish(kind = 'abborre', own = false) {
  const F = FISH[kind] || FISH.abborre;
  const g = new THREE.Group(); g.name = 'fish_' + kind;
  let skin = own ? null : skins[kind];
  if (!skin) { const t = fishSkin(F); skin = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.25 }); if (!own) { t.userData.shared = true; skin.userData.shared = true; skins[kind] = skin; } }
  // the body: a sphere stretched along z, the skin's u round it, v head to tail
  const geo = new THREE.SphereGeometry(0.5, 20, 12);
  // the texture runs along the body: map u (round) to the canvas height and v (pole to pole) to its length
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, 1 - v, Math.abs(u - 0.5) * 2); }
  geo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(geo, skin);
  body.scale.set(F.h * 0.55, F.h, F.len * 0.82);
  g.add(body);
  const fin = own ? new THREE.MeshStandardMaterial({ color: F.fin, roughness: 0.6, side: THREE.DoubleSide }) : mat(F.fin, { r: 0.6, side: THREE.DoubleSide });
  // the tail: a flat fork behind
  const tail = new THREE.Mesh(new THREE.ConeGeometry(F.h * 0.55, F.len * 0.25, 3), fin);
  tail.rotation.x = -Math.PI / 2; tail.scale.set(0.18, 1, 1); tail.position.z = -F.len * 0.46;
  g.add(tail);
  // the fins on the back, under the belly and at the gills
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(F.h * 0.35, F.h * 0.5, 3), fin);
  dorsal.scale.set(0.12, 1, 1.6); dorsal.position.set(0, F.h * 0.55, -F.len * 0.02); g.add(dorsal);
  for (const s of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.ConeGeometry(F.h * 0.18, F.h * 0.4, 3), fin);
    pec.rotation.set(Math.PI / 2.4, 0, s * 0.9); pec.position.set(s * F.h * 0.25, -F.h * 0.15, F.len * 0.2); g.add(pec);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(F.h * 0.09, 8, 6), own ? new THREE.MeshStandardMaterial({ color: '#101010', roughness: 0.2 }) : mat('#101010', { r: 0.2 }));
    eye.position.set(s * F.h * 0.24, F.h * 0.12, F.len * 0.33); g.add(eye);
  }
  g.userData.kind = kind; g.userData.len = F.len;
  return shadows(g);
}

// ------------------------------------------------------------ the fish stall
function signTex(text, sub) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
  const x = c.getContext('2d');
  x.fillStyle = '#eef3f6'; x.fillRect(0, 0, 1024, 192);
  x.strokeStyle = '#1f4f7a'; x.lineWidth = 14; x.strokeRect(7, 7, 1010, 178);
  x.fillStyle = '#1f4f7a'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '800 96px "Avenir Next", Avenir, Arial, sans-serif'; x.fillText(text, 512, sub ? 78 : 98);
  if (sub) { x.font = '700 42px "Avenir Next", Avenir, Arial, sans-serif'; x.fillStyle = '#b0302a'; x.fillText(sub, 512, 150); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 2.2 m wide, the customers' side +z, the fishmonger behind it (-z)
export function fishStall() {
  const g = new THREE.Group(); g.name = 'fish_stall';
  const wood = mat('#7b5a3a', { r: 0.85 }), blue = mat('#1f4f7a', { r: 0.7 }), white = mat('#f2f4f4', { r: 0.8 });
  const W = 2.2, D = 0.9, H = 0.85;
  g.add(at(box(W, 0.06, D, wood), 0, H, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(box(0.06, H, 0.06, wood), sx * (W / 2 - 0.05), H / 2, sz * (D / 2 - 0.05)));
  g.add(at(box(W + 0.02, 0.5, 0.02, blue), 0, H - 0.25, D / 2 + 0.01));
  // a tray of crushed ice, fish on it in rows
  const ice = at(box(W - 0.2, 0.06, D - 0.2, mat('#e8f2f6', { r: 0.25 })), 0, H + 0.06, 0); g.add(ice);
  const kinds = ['stromming', 'abborre', 'stromming', 'abborre', 'stromming', 'abborre'];
  kinds.forEach((k, i) => {
    const f = fish(k);
    f.position.set(-W / 2 + 0.3 + (i % 3) * 0.75, H + 0.11, i < 3 ? 0.16 : -0.16);
    f.rotation.set(0, Math.PI / 2, Math.PI / 2);
    g.add(f);
  });
  // lemons for colour
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), mat('#f2d23c', { r: 0.5 })); l.scale.y = 1.3; l.position.set(-0.8 + i * 0.4, H + 0.12, 0.32); g.add(l); }
  // the awning, blue and white
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const hgt = sz < 0 ? 2.4 : 2.15;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, hgt, 8), mat('#5b5f63', { r: 0.5, m: 0.6 }));
    pole.position.set(sx * (W / 2 + 0.05), hgt / 2, sz * (D / 2 + 0.12)); g.add(pole);
  }
  for (let i = 0; i < 8; i++) {
    const s = box(W / 8 + 0.005, 0.02, D + 0.45, i % 2 ? white : blue);
    s.position.set(-W / 2 + (i + 0.5) * W / 8, 2.29, 0); s.rotation.x = Math.atan2(0.25, D + 0.25); g.add(s);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.375), new THREE.MeshStandardMaterial({ map: signTex('FISK', 'SLOTTSKAJEN'), roughness: 0.8 }));
  sign.position.set(0, 2.38, D / 2 + 0.26); sign.rotation.x = -0.1; g.add(sign);
  // a crate and a bucket beside it
  const cr = at(box(0.5, 0.28, 0.34, mat('#9a7a55', { r: 0.9 })), W / 2 + 0.4, 0.14, -0.15); g.add(cr);
  const b = bucket(); b.position.set(-W / 2 - 0.35, 0, 0.1); g.add(b);
  return shadows(g);
}

// A fishwife's seat (Stockholmskällan post 8144, Kornhamnstorg 1848): a barrel sawn half through, the
// lower half filled with straw to sit in, the other half left standing as the back. Its open side is +z.
export function strawBarrel() {
  const g = new THREE.Group(); g.name = 'straw_barrel';
  const stave = new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: 0.9, side: THREE.DoubleSide });
  const hoop = mat('#3d3f42', { r: 0.5, m: 0.6 });
  const R = 0.36, H = 0.95, SEAT = 0.46;
  const low = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.9, SEAT, 18, 1, true), stave); low.position.y = SEAT / 2; g.add(low);
  // the back: the half of the upper barrel away from +z
  const back = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.93, R, H - SEAT, 12, 1, true, Math.PI / 2, Math.PI), stave); back.position.y = SEAT + (H - SEAT) / 2; g.add(back);
  for (const y of [0.08, SEAT - 0.05]) { const h = new THREE.Mesh(new THREE.TorusGeometry(R * (y < 0.2 ? 0.93 : 1.0), 0.012, 6, 24), hoop); h.rotation.x = Math.PI / 2; h.position.y = y; g.add(h); }
  const top = new THREE.Mesh(new THREE.TorusGeometry(R * 0.94, 0.012, 6, 14, Math.PI), hoop); top.rotation.x = Math.PI / 2; top.rotation.z = Math.PI; top.position.y = H - 0.06; g.add(top);
  // the straw: a mound in the seat and a few stalks over the rim
  const straw = mat('#d9b95a', { r: 0.95 });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(R * 0.93, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), straw); mound.scale.y = 0.28; mound.position.y = SEAT - 0.04; g.add(mound);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), straw);
    st.position.set(Math.sin(a) * R * 0.8, SEAT + 0.04, Math.cos(a) * R * 0.8); st.rotation.set(Math.cos(a) * 1.1, 0, -Math.sin(a) * 1.1); g.add(st);
  }
  return shadows(g);
}

// A wooden box of crushed ice with fish on it, kinds as given (the shop's display in the street)
export function iceBox(kinds = ['abborre', 'gos', 'abborre']) {
  const g = new THREE.Group(); g.name = 'ice_box';
  const wood = mat('#9a7a55', { r: 0.9 });
  const W = 0.9, D = 0.55, H = 0.5;
  g.add(at(box(W, H, D, wood), 0, H / 2, 0));
  g.add(at(box(W - 0.06, 0.05, D - 0.06, mat('#e8f2f6', { r: 0.25 })), 0, H + 0.02, 0));
  kinds.forEach((k, i) => {
    const f = fish(k);
    f.position.set(-W / 2 + 0.2 + i * ((W - 0.4) / Math.max(1, kinds.length - 1)), H + 0.07, (i % 2 ? -0.06 : 0.06));
    f.rotation.set(0, 0.25 * (i % 2 ? 1 : -1), Math.PI / 2);
    g.add(f);
  });
  return shadows(g);
}

export function bucket() {
  const g = new THREE.Group(); g.name = 'bucket';
  const zinc = new THREE.MeshStandardMaterial({ color: '#a9b2b8', roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide });
  const side = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 20, 1, true), zinc); side.position.y = 0.15; g.add(side);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), zinc); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.005; g.add(bottom);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshStandardMaterial({ color: '#3d5a66', roughness: 0.1, metalness: 0.1 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.24; g.add(water);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.007, 6, 20, Math.PI), zinc); handle.position.y = 0.3; g.add(handle);
  g.userData.top = 0.26;
  return shadows(g);
}

// ------------------------------------------------------------ the rod
export function rod() {
  const g = new THREE.Group(); g.name = 'rod';
  const L = 2.2;
  const own = (c, r, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });   // its own: it is kept off the hills' lift
  const blank = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.014, L, 8), own('#2a2f36', 0.4, 0.3));
  blank.position.y = L / 2; g.add(blank);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 10), own('#8a6a46', 0.9)); grip.position.y = 0.12; g.add(grip);
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 14), own('#c0392b', 0.4, 0.4));
  reel.rotation.z = Math.PI / 2; reel.position.set(0.04, 0.32, 0); g.add(reel);
  const tip = new THREE.Object3D(); tip.position.y = L; g.add(tip);
  g.userData.tip = tip; g.userData.reel = reel;
  return shadows(g);
}

// ------------------------------------------------------------ chairs
export function chair(color = '#7a5232') {
  const g = new THREE.Group(); g.name = 'chair';
  const wood = mat(color, { r: 0.7 }), metal = mat('#3b3f44', { r: 0.4, m: 0.7 });
  g.add(at(box(0.42, 0.035, 0.4, wood), 0, 0.45, 0.02));
  const back = at(box(0.42, 0.24, 0.03, wood), 0, 0.74, -0.19); back.rotation.x = -0.08; g.add(back);
  for (const sx of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.47, 6), metal); fl.position.set(sx * 0.19, 0.23, 0.17); g.add(fl);
    const bl = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6), metal); bl.position.set(sx * 0.19, 0.45, -0.19); g.add(bl);
  }
  return shadows(g);
}

export function chairCart() {
  const g = new THREE.Group(); g.name = 'chair_cart';
  const metal = mat('#3b3f44', { r: 0.4, m: 0.7 });
  g.add(at(box(1.0, 0.05, 0.6, metal), 0, 0.15, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), mat('#151515', { r: 0.9 })); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.45, 0.06, sz * 0.25); g.add(w); }
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 6), metal); h.position.set(-0.5, 0.65, 0); g.add(h);
  const stack = [];
  for (let i = 0; i < 9; i++) {
    const c = chair(); c.scale.setScalar(0.98);
    c.rotation.x = -1.2; c.position.set(-0.32 + i * 0.075, 0.5, 0.05);
    c.rotation.y = Math.PI / 2;
    g.add(c); stack.push(c);
  }
  g.userData.stack = stack;
  return shadows(g);
}

export function musicStand() {
  const g = new THREE.Group(); g.name = 'music_stand';
  const black = mat('#1b1c1e', { r: 0.5, m: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 6), black); pole.position.y = 0.55; g.add(pole);
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 5), black); const a = i / 3 * Math.PI * 2; l.position.set(Math.sin(a) * 0.12, 0.12, Math.cos(a) * 0.12); l.rotation.set(Math.cos(a) * 0.8, 0, -Math.sin(a) * 0.8); g.add(l); }
  const desk = at(box(0.5, 0.34, 0.015, black), 0, 1.15, 0.04); desk.rotation.x = -0.35; g.add(desk);
  const sheet = at(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), mat('#f6f1e4', { r: 0.9 })), 0, 1.16, 0.052); sheet.rotation.x = -0.35; g.add(sheet);
  return shadows(g);
}

// ------------------------------------------------------------ Järnpojken
// After the photos on Wikimedia Commons (Category:Järnpojke): a boy 15 cm
// high on a low iron bench, knees up, forearms crossed over them, a big oval
// head turned up to the moon, the head worn shiny. Coins round him.
export function jarnpojke() {
  const g = new THREE.Group(); g.name = 'jarnpojke';
  const iron = new THREE.MeshStandardMaterial({ color: '#4a3c33', roughness: 0.62, metalness: 0.55 });
  const shiny = new THREE.MeshStandardMaterial({ color: '#d9d3ca', roughness: 0.28, metalness: 0.6, emissive: '#2a2724' });
  // the bench: 0.5 x 0.24 m, 0.1 m high, its long side across +x
  const BH = 0.1;
  g.add(at(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.02, 0.24, 2, 0.005), iron), 0, BH, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(box(0.025, BH, 0.025, iron), sx * 0.22, BH / 2, sz * 0.1));
  // the boy on it, built 1 unit high and scaled to 15 cm: soft blocks, as cast
  const b = new THREE.Group(); b.scale.setScalar(0.15); b.position.set(0, BH + 0.01, -0.02); g.add(b);
  const rb = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, r);
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); b.add(o); return o; };
  add(rb(0.34, 0.17, 0.3, 0.07), iron, 0, 0.085, -0.08);                                   // the seat
  add(rb(0.3, 0.42, 0.2, 0.08), iron, 0, 0.36, -0.13, -0.12);                              // the back, leaning a little
  for (const sx of [-1, 1]) {
    add(rb(0.13, 0.13, 0.36, 0.05), iron, sx * 0.09, 0.3, 0.05, 0.75);                     // the thighs up to the knees
    add(rb(0.12, 0.36, 0.13, 0.05), iron, sx * 0.09, 0.19, 0.2, -0.08);                    // the shins down to the bench
    add(rb(0.12, 0.06, 0.18, 0.025), iron, sx * 0.09, 0.03, 0.25);                         // the feet
    add(rb(0.1, 0.3, 0.11, 0.045), iron, sx * 0.19, 0.5, -0.01, 0.55);                     // the upper arms
  }
  add(rb(0.48, 0.12, 0.14, 0.05), iron, 0, 0.47, 0.17);                                    // the forearms crossed over the knees
  add(new THREE.CylinderGeometry(0.06, 0.08, 0.1, 12), iron, 0, 0.6, -0.08);              // the neck
  // the head: a big egg turned up towards the moon, worn bright
  const head = add(new THREE.SphereGeometry(0.17, 24, 18), shiny, 0, 0.8, -0.05, -0.65, 0, 0, 0.92, 1.25, 1.0);
  // a few coins on the bench
  const gold = mat('#c9a13c', { r: 0.35, m: 0.9 }), copper = mat('#a0623a', { r: 0.4, m: 0.9 });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.002, 14), i % 3 ? gold : copper);
    const a = i * 2.4, r = 0.07 + (i % 4) * 0.035;
    c.position.set(Math.cos(a) * r * 1.6, BH + 0.012, Math.sin(a) * r * 0.6); g.add(c);
  }
  g.userData.head = head; g.userData.headMat = shiny;
  g.userData.top = BH + 0.16;
  g.userData.benchTop = BH + 0.011;
  return shadows(g);
}
