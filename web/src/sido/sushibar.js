// The sushi bar inside Mogges (quests/mogges.js, docs/sidouppdrag.md uppdrag 15) and the food of
// the sushi game (minigames/sushi.js), all in code: the city's tile has a plain restaurant there
// and is not rebuilt for this.
//
// The room's things are in real size. The food is in the game's size, about three times life, to be
// seen from the camera over the counter; the glass case shows it scaled down.

import * as THREE from 'three';

const M = {};
const mat = (c, o = {}) => {
  const k = c + JSON.stringify(o);
  if (!M[k]) {
    M[k] = new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.75, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide, transparent: o.op != null, opacity: o.op ?? 1, emissive: o.em ?? '#000000', emissiveIntensity: o.ei ?? 1, depthWrite: o.op == null });
    M[k].userData.shared = true;
  }
  return M[k];
};
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r1, r2, h, m, n = 20, open = false) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n, 1, open), m);
const ball = (r, m, w = 16, h = 10) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const shadows = (g) => { g.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } }); return g; };

export const COUNTER_TOP = 0.92;     // the counter's top over the floor (the game lays its board on it)
export const COUNTER_D = 0.72;

const C = {
  rice: '#fbfaf3', nori: '#1c2a22', lax: '#f08a4b', laxFat: '#fbd9c0', raka: '#f7b8a0', rakaRed: '#e2603a',
  gurka: '#7cb84e', gurkaSkin: '#2f7a3a', hinoki: '#d9b98a', wood: '#a87c4c', dark: '#3a2a20', lacquer: '#2a1a17', red: '#c8352c',
  indigo: '#27406f', paper: '#f6efe0', steel: '#d7dde2', tuna: '#b5303a',
};

// ---------------------------------------------------------------- the food (the game's size)

// a pressed lump of rice, 13 cm long
export function riceBall() {
  const g = new THREE.Group();
  const b = ball(1, mat(C.rice, { r: 0.95 }), 18, 12);
  b.scale.set(0.062, 0.03, 0.036); b.position.y = 0.027;
  g.add(b);
  // a few grains standing out, so it reads as rice and not as an egg
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.75 + (i % 3) * 0.08;
    const s = ball(0.008, mat(C.rice, { r: 0.95 }), 6, 4);
    s.scale.set(1.6, 0.8, 1);
    s.position.set(Math.cos(a) * 0.055 * r, 0.03 + Math.sin(i * 1.7) * 0.012, Math.sin(a) * 0.031 * r);
    s.rotation.y = a; g.add(s);
  }
  return g;
}

// a slice bent over the rice: salmon with its pale stripes, or a butterflied prawn with its tail
export function topping(kind = 'lax') {
  const g = new THREE.Group();
  const W = kind === 'lax' ? 0.158 : 0.14, D = kind === 'lax' ? 0.066 : 0.056;
  const geo = new THREE.BoxGeometry(W, 0.014, D, 10, 1, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (W / 2), z = p.getZ(i) / (D / 2);
    p.setY(i, p.getY(i) - 0.02 * x * x - 0.008 * z * z);
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, mat(kind === 'lax' ? C.lax : C.raka, { r: 0.45 })));
  const n = kind === 'lax' ? 5 : 6;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + (W / (n + 1)) * (i + 1), k = x / (W / 2);
    const s = box(kind === 'lax' ? 0.007 : 0.009, 0.004, D * 0.96, mat(kind === 'lax' ? C.laxFat : C.rakaRed, { r: 0.5 }));
    s.position.set(x, 0.0065 - 0.02 * k * k, 0); s.rotation.y = kind === 'lax' ? 0.45 : 0; s.rotation.z = -0.5 * k * 0.6;
    g.add(s);
  }
  if (kind === 'raka') {
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 8), mat(C.rakaRed, { r: 0.5 }));
      t.scale.z = 0.3; t.rotation.z = Math.PI / 2 + 0.15; t.rotation.y = s * 0.5;
      t.position.set(W / 2 + 0.014, -0.018, s * 0.012); g.add(t);
    }
  }
  return g;
}

export function nigiri(kind = 'lax') {
  const g = new THREE.Group();
  g.add(riceBall());
  const t = topping(kind); t.position.y = 0.06; g.add(t);
  return g;
}

// the sheet of seaweed, the rice spread on it and the strip of filling (a roll's three layers)
export function noriSheet(w = 0.27, d = 0.2) { return box(w, 0.004, d, mat(C.nori, { r: 0.55 })); }
export function riceLayer(w = 0.25, d = 0.15) {
  const g = new THREE.Group();
  g.add(box(w, 0.012, d, mat(C.rice, { r: 0.95 })));
  for (let i = 0; i < 14; i++) { const s = ball(0.007, mat(C.rice, { r: 0.95 }), 6, 4); s.position.set(((i * 0.37) % 1 - 0.5) * w * 0.9, 0.007, ((i * 0.61) % 1 - 0.5) * d * 0.9); g.add(s); }
  return g;
}
export function fillStrip(kind = 'lax', w = 0.25) {
  if (kind === 'gurka') {
    const g = new THREE.Group();
    g.add(box(w, 0.018, 0.026, mat(C.gurka, { r: 0.5 })));
    g.add(at(box(w, 0.019, 0.006, mat(C.gurkaSkin, { r: 0.5 })), 0, 0, 0.012));
    return g;
  }
  return box(w, 0.018, 0.03, mat(C.lax, { r: 0.45 }));
}

// one piece of a cut roll, lying (axis x) as in the uncut roll: seaweed round it, rice and the filling at its ends
export function makiPiece(kind = 'lax', len = 0.06, r = 0.036) {
  const g = new THREE.Group();
  const side = cyl(r, r, len, mat(C.nori, { r: 0.55 }), 20, true); side.rotation.z = Math.PI / 2; g.add(side);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 20), mat(C.rice, { r: 0.95 }));
    cap.rotation.y = s * Math.PI / 2; cap.position.x = s * len / 2; g.add(cap);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r * 0.42, 14), mat(kind === 'gurka' ? C.gurka : C.lax, { r: 0.5 }));
    fill.rotation.y = s * Math.PI / 2; fill.position.x = s * (len / 2 + 0.0008); g.add(fill);
  }
  return g;
}

// a bowl with one thing to take: 'ris', 'nori' (a stack on a tray), 'lax', 'gurka', 'raka'
export function bowlOf(kind) {
  const g = new THREE.Group(); g.name = 'bowl_' + kind;
  if (kind === 'nori') {
    g.add(at(box(0.17, 0.012, 0.14, mat(C.lacquer, { r: 0.35 })), 0, 0.006, 0));
    for (let i = 0; i < 5; i++) { const s = box(0.15, 0.004, 0.12, mat(C.nori, { r: 0.55 })); s.position.set((i % 2) * 0.004, 0.015 + i * 0.005, 0); s.rotation.y = (i - 2) * 0.03; g.add(s); }
    return g;
  }
  const wall = cyl(0.086, 0.058, 0.055, mat(C.lacquer, { r: 0.3, side: THREE.DoubleSide }), 24, true); wall.position.y = 0.0275; g.add(wall);
  g.add(at(cyl(0.058, 0.058, 0.006, mat(C.lacquer, { r: 0.3 }), 24), 0, 0.003, 0));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.004, 6, 28), mat(C.red, { r: 0.35 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.055; g.add(rim);
  if (kind === 'ris') {
    const m = ball(1, mat(C.rice, { r: 0.95 }), 18, 10); m.scale.set(0.076, 0.04, 0.076); m.position.y = 0.04; g.add(m);
    for (let i = 0; i < 12; i++) { const a = i * 2.4; const s = ball(0.008, mat(C.rice, { r: 0.95 }), 6, 4); s.position.set(Math.cos(a) * 0.05 * ((i % 4) / 4 + 0.2), 0.074 - ((i % 4) / 4) * 0.02, Math.sin(a) * 0.05 * ((i % 4) / 4 + 0.2)); g.add(s); }
  } else if (kind === 'lax' || kind === 'raka') {
    for (let i = 0; i < 3; i++) { const t = topping(kind); t.scale.setScalar(0.72); t.position.set(0, 0.05 + i * 0.012, -0.03 + i * 0.03); t.rotation.set(0.25, (i - 1) * 0.25, 0); g.add(t); }
  } else if (kind === 'gurka') {
    for (let i = 0; i < 6; i++) { const s = fillStrip('gurka', 0.13); s.position.set(0, 0.05 + (i % 2) * 0.014, -0.045 + i * 0.018); s.rotation.y = (i % 3 - 1) * 0.12; g.add(s); }
  }
  return g;
}

// the rolling mat of bamboo
export function rollingMat(w = 0.32, d = 0.25) {
  const g = new THREE.Group(), n = 16;
  for (let i = 0; i < n; i++) g.add(at(box(w, 0.006, d / n - 0.002, mat(i % 2 ? '#c9b071' : '#bfa463', { r: 0.7 })), 0, 0.003, -d / 2 + (i + 0.5) * (d / n)));
  for (const x of [-w * 0.36, 0, w * 0.36]) g.add(at(box(0.004, 0.007, d, mat('#f1ead8', { r: 0.8 })), x, 0.0035, 0));
  return g;
}

// the wooden serving board on two feet (geta)
export function servingBoard(w = 0.34, d = 0.22, color = C.hinoki) {
  const g = new THREE.Group();
  g.add(at(box(w, 0.016, d, mat(color, { r: 0.6 })), 0, 0.03, 0));
  for (const s of [-1, 1]) g.add(at(box(0.03, 0.022, d, mat(color, { r: 0.6 })), s * w * 0.32, 0.011, 0));
  return g;
}

export function knife() {
  const g = new THREE.Group();
  g.add(at(box(0.11, 0.022, 0.02, mat(C.dark, { r: 0.6 })), -0.13, 0, 0));
  const b = box(0.2, 0.05, 0.004, mat(C.steel, { r: 0.2, m: 0.6 })); b.position.set(0.03, -0.012, 0); g.add(b);
  return g;
}

// ---------------------------------------------------------------- the room (real size)

// The counter: length L along x, the cook on -z and the guests on +z, its top at COUNTER_TOP.
// The middle (|x| < 0.7) is left bare for the game's board; opts.dress: the things at its ends.
export function sushiCounter(L = 4.2, { dress = true } = {}) {
  const g = new THREE.Group(); g.name = 'sushi_counter';
  const D = COUNTER_D, T = COUNTER_TOP;
  g.add(at(box(L, 0.1, D - 0.16, mat(C.dark, { r: 0.8 })), 0, 0.05, -0.02));
  g.add(at(box(L, T - 0.15, D - 0.1, mat(C.wood, { r: 0.7 })), 0, 0.1 + (T - 0.15) / 2, -0.02));
  // slats on the guests' side
  const n = Math.round(L / 0.14);
  for (let i = 0; i < n; i++) g.add(at(box(0.05, T - 0.2, 0.02, mat(i % 2 ? '#b98d57' : '#c79a62', { r: 0.7 })), -L / 2 + (i + 0.5) * (L / n), 0.1 + (T - 0.2) / 2, D / 2 - 0.045));
  g.add(at(box(L + 0.08, 0.05, D, mat(C.hinoki, { r: 0.55 })), 0, T - 0.025, 0));
  g.add(at(box(L + 0.08, 0.012, 0.03, mat(C.dark, { r: 0.6 })), 0, T - 0.056, D / 2 - 0.015));
  if (dress) {
    const c = glassCase(1.15); c.position.set(-L / 2 + 0.75, T, -0.12); g.add(c);
    const tub = riceTub(); tub.position.set(L / 2 - 0.45, T, -0.1); g.add(tub);
    const cb = at(box(0.42, 0.025, 0.26, mat('#e6cfa0', { r: 0.6 })), L / 2 - 1.05, T + 0.0125, -0.08); g.add(cb);
    const k = knife(); k.position.set(L / 2 - 1.02, T + 0.036, -0.06); k.rotation.set(Math.PI / 2, 0, 0.2); g.add(k);
    const cat = luckyCat(); cat.position.set(-L / 2 + 0.16, T, 0.1); cat.rotation.y = 0.5; g.add(cat);
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Group();
      b.add(at(cyl(0.028, 0.034, 0.1, mat('#2b1810', { r: 0.25 }), 14), 0, 0.05, 0));
      b.add(at(cyl(0.014, 0.02, 0.03, mat(i ? '#3f8a3f' : C.red, { r: 0.4 }), 12), 0, 0.115, 0));
      b.position.set(L / 2 - 0.82 - i * 0.09, T, 0.22); g.add(b);
    }
    // chopsticks in a holder
    const h = new THREE.Group();
    h.add(at(cyl(0.035, 0.03, 0.09, mat(C.lacquer, { r: 0.3 }), 14), 0, 0.045, 0));
    for (let i = 0; i < 6; i++) { const s = box(0.005, 0.2, 0.005, mat('#c9a76a', { r: 0.6 })); s.position.set(Math.cos(i) * 0.014, 0.12, Math.sin(i) * 0.014); s.rotation.set(Math.sin(i * 2) * 0.12, 0, Math.cos(i * 3) * 0.12); h.add(s); }
    h.position.set(L / 2 - 1.08, T, 0.22); g.add(h);
  }
  return shadows(g);
}

// the glass case for the fish on the counter
export function glassCase(w = 1.1) {
  const g = new THREE.Group(); g.name = 'neta_case';
  const d = 0.3, h = 0.2;
  g.add(at(box(w, 0.03, d, mat(C.dark, { r: 0.5 })), 0, 0.015, 0));
  g.add(at(box(w - 0.04, 0.012, d - 0.04, mat('#3d7a3a', { r: 0.6 })), 0, 0.036, 0));     // a leaf-green tray
  const blocks = [C.lax, C.tuna, '#f4ede2', C.raka, C.lax, C.tuna];
  blocks.forEach((c, i) => {
    const b = box(0.13, 0.04, 0.09, mat(c, { r: 0.4 }));
    b.position.set(-w / 2 + 0.13 + i * ((w - 0.26) / (blocks.length - 1)), 0.062, (i % 2 ? 0.03 : -0.03)); b.rotation.y = (i % 2 ? 0.2 : -0.15); g.add(b);
  });
  const glass = mat('#cfe8f2', { r: 0.05, op: 0.2, side: THREE.DoubleSide });
  const gl = box(w, h, d, glass); gl.position.y = 0.03 + h / 2; gl.renderOrder = 2; g.add(gl);
  const fr = mat(C.steel, { r: 0.3, m: 0.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(box(0.012, h, 0.012, fr), sx * (w / 2 - 0.006), 0.03 + h / 2, sz * (d / 2 - 0.006)));
  for (const sz of [-1, 1]) g.add(at(box(w, 0.012, 0.012, fr), 0, 0.03 + h, sz * (d / 2 - 0.006)));
  for (const sx of [-1, 1]) g.add(at(box(0.012, 0.012, d, fr), sx * (w / 2 - 0.006), 0.03 + h, 0));
  return g;
}

// the wooden tub of rice with its paddle (hangiri)
export function riceTub() {
  const g = new THREE.Group(); g.name = 'rice_tub';
  const w = cyl(0.2, 0.2, 0.12, mat('#d6b684', { r: 0.6, side: THREE.DoubleSide }), 28, true); w.position.y = 0.06; g.add(w);
  g.add(at(cyl(0.2, 0.2, 0.01, mat('#d6b684', { r: 0.6 }), 28), 0, 0.005, 0));
  for (const y of [0.03, 0.095]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.202, 0.006, 6, 32), mat('#b0723a', { r: 0.35, m: 0.5 })); b.rotation.x = Math.PI / 2; b.position.y = y; g.add(b); }
  const r = ball(1, mat(C.rice, { r: 0.95 }), 20, 10); r.scale.set(0.185, 0.05, 0.185); r.position.y = 0.09; g.add(r);
  const p = new THREE.Group();
  p.add(at(box(0.07, 0.008, 0.1, mat('#e6cfa0', { r: 0.6 })), 0, 0, -0.08));
  p.add(at(box(0.022, 0.008, 0.16, mat('#e6cfa0', { r: 0.6 })), 0, 0, 0.05));
  p.position.set(0.06, 0.15, 0.04); p.rotation.set(-0.5, 0.6, 0); g.add(p);
  return g;
}

// the waving cat (maneki-neko)
export function luckyCat() {
  const g = new THREE.Group(); g.name = 'lucky_cat';
  const w = mat('#fbf8f0', { r: 0.35 }), red = mat(C.red, { r: 0.4 }), gold = mat('#e2b33c', { r: 0.3, m: 0.5 }), ink = mat('#2a1c18', { r: 0.5 });
  const body = ball(1, w, 18, 12); body.scale.set(0.07, 0.085, 0.065); body.position.y = 0.08; g.add(body);
  g.add(at(ball(0.062, w, 18, 12), 0, 0.19, 0.005));
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.04, 4), w); e.position.set(s * 0.04, 0.25, 0); g.add(e);
    const ie = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.024, 4), red); ie.position.set(s * 0.04, 0.247, 0.012); g.add(ie);
    g.add(at(ball(0.008, ink, 8, 6), s * 0.024, 0.2, 0.057));
    const foot = ball(1, w, 10, 8); foot.scale.set(0.028, 0.02, 0.035); foot.position.set(s * 0.04, 0.02, 0.05); g.add(foot);
  }
  g.add(at(ball(0.007, mat('#e58a8a', { r: 0.5 }), 8, 6), 0, 0.183, 0.062));
  const col = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.01, 8, 20), red); col.rotation.x = Math.PI / 2; col.position.y = 0.14; g.add(col);
  g.add(at(ball(0.016, gold, 10, 8), 0, 0.128, 0.052));
  const arm = cyl(0.02, 0.018, 0.1, w, 10); arm.position.set(0.066, 0.2, 0.01); arm.rotation.z = -0.15; g.add(arm);
  g.add(at(ball(0.024, w, 10, 8), 0.073, 0.255, 0.015));
  const coin = cyl(0.03, 0.03, 0.008, gold, 16); coin.rotation.x = Math.PI / 2; coin.scale.y = 1; coin.position.set(-0.03, 0.075, 0.064); g.add(coin);
  return g;
}

// a round bar stool with a red cushion
export function stool() {
  const g = new THREE.Group(); g.name = 'stool';
  g.add(at(cyl(0.17, 0.17, 0.05, mat('#a8322c', { r: 0.8 }), 20), 0, 0.64, 0));
  g.add(at(cyl(0.165, 0.165, 0.03, mat(C.dark, { r: 0.6 }), 20), 0, 0.6, 0));
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const l = box(0.035, 0.6, 0.035, mat(C.dark, { r: 0.6 })); l.position.set(Math.cos(a) * 0.14, 0.3, Math.sin(a) * 0.14); l.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08); g.add(l);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 20), mat(C.steel, { r: 0.3, m: 0.6 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.22; g.add(ring);
  return shadows(g);
}

// A paper lantern hanging on a cord of length drop from where it is put (its top), glowing by itself (no light of its own)
export function paperLantern(color = C.red, drop = 0.5, s = 1) {
  const g = new THREE.Group(); g.name = 'paper_lantern';
  g.add(at(cyl(0.004, 0.004, drop, mat('#1b1b1b', { r: 0.6 }), 6), 0, -drop / 2, 0));
  const b = new THREE.Group(); b.position.y = -drop - 0.21 * s; b.scale.setScalar(s); g.add(b);
  const body = ball(1, mat(color, { r: 0.7, em: color, ei: 0.75 }), 20, 14); body.scale.set(0.16, 0.2, 0.16); b.add(body);
  for (let i = -3; i <= 3; i++) {
    const y = i * 0.05, r = 0.16 * Math.sqrt(Math.max(0.05, 1 - (y / 0.2) ** 2));
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r + 0.001, 0.003, 4, 24), mat('#7a1d18', { r: 0.6 })); rib.rotation.x = Math.PI / 2; rib.position.y = y; b.add(rib);
  }
  for (const sy of [-1, 1]) b.add(at(cyl(0.07, 0.07, 0.03, mat('#1b1b1b', { r: 0.5 }), 16), 0, sy * 0.2, 0));
  return g;
}

// The short curtain of a Japanese doorway (noren): a pole and three cloths, w wide, hanging drop below where it is put.
// Its face is local +z; the white round mark is on both sides of the middle cloth.
export function noren(w = 1.4, drop = 0.5) {
  const g = new THREE.Group(); g.name = 'noren';
  const pole = cyl(0.016, 0.016, w + 0.16, mat(C.dark, { r: 0.6 }), 10); pole.rotation.z = Math.PI / 2; g.add(pole);
  const cloth = mat(C.indigo, { r: 0.9, side: THREE.DoubleSide }), white = mat('#f4f1e8', { r: 0.9, side: THREE.DoubleSide });
  const pw = w / 3 - 0.015;
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + (i + 0.5) * (w / 3);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(pw, drop), cloth); c.position.set(x, -drop / 2 - 0.01, 0); c.rotation.x = (i - 1) * 0.04; g.add(c);
    if (i === 1) for (const s of [-1, 1]) {
      // a fish in a ring, in white
      const ring = new THREE.Mesh(new THREE.RingGeometry(pw * 0.3, pw * 0.37, 28), white); ring.position.set(x, -drop * 0.5, s * 0.004); g.add(ring);
      const body = new THREE.Mesh(new THREE.CircleGeometry(pw * 0.16, 20), white); body.scale.set(1.25, 0.6, 1); body.position.set(x - pw * 0.03, -drop * 0.5, s * 0.004); g.add(body);
      const tail = new THREE.Mesh(new THREE.CircleGeometry(pw * 0.09, 3), white); tail.position.set(x + pw * 0.2, -drop * 0.5, s * 0.004); tail.rotation.z = Math.PI; g.add(tail);
    } else {
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(pw * 0.5, 0.012), white); l.position.set(x, -drop * 0.72 - k * 0.035, s * 0.004); g.add(l); }
    }
  }
  return g;
}

// the wooden tablets of the menu on the wall behind the cook, and a shelf of cups (face local +z)
export function menuWall(w = 3.2) {
  const g = new THREE.Group(); g.name = 'menu_wall';
  const n = 8;
  g.add(at(box(w, 0.03, 0.02, mat(C.dark, { r: 0.6 })), 0, 0.42, 0.01));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n);
    g.add(at(box(0.1, 0.38, 0.012, mat(i % 3 ? '#e6cfa0' : '#dcc18c', { r: 0.6 })), x, 0.2, 0.012));
    // brush strokes, not letters
    for (let k = 0; k < 4; k++) { const s = box(0.05 - (k % 2) * 0.02, 0.012, 0.004, mat('#2a1c18', { r: 0.6 })); s.position.set(x + ((i + k) % 3 - 1) * 0.008, 0.33 - k * 0.07, 0.02); s.rotation.z = ((i * 7 + k * 3) % 5 - 2) * 0.25; g.add(s); }
    g.add(at(box(0.03, 0.03, 0.004, mat(C.red, { r: 0.5 })), x, 0.04, 0.02));
  }
  // the shelf under them
  g.add(at(box(w, 0.03, 0.18, mat(C.wood, { r: 0.7 })), 0, -0.2, 0.09));
  for (let i = 0; i < 7; i++) {
    const x = -w / 2 + 0.3 + i * ((w - 0.6) / 6);
    if (i === 3) {
      const pot = new THREE.Group();
      const b = ball(0.075, mat('#3b4a3f', { r: 0.4 }), 16, 10); b.scale.y = 0.8; b.position.y = 0.06; pot.add(b);
      const sp = cyl(0.012, 0.018, 0.08, mat('#3b4a3f', { r: 0.4 }), 8); sp.position.set(0.085, 0.075, 0); sp.rotation.z = -0.9; pot.add(sp);
      const hd = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 6, 16, Math.PI), mat(C.dark, { r: 0.5 })); hd.position.y = 0.11; pot.add(hd);
      pot.position.set(x, -0.185, 0.09); g.add(pot);
    } else g.add(at(cyl(0.035, 0.028, 0.06, mat(i % 2 ? '#e8e2d2' : '#5a7d8c', { r: 0.4 }), 14), x, -0.155, 0.09));
  }
  return shadows(g);
}

// the box of fish the van left outside the door: white foam, blue tape, a fish drawn on its lid
export function fishBox() {
  const g = new THREE.Group(); g.name = 'fish_box';
  const W = 0.56, H = 0.3, D = 0.38;
  g.add(at(box(W, H, D, mat('#f3f5f4', { r: 0.9 })), 0, H / 2, 0));
  g.add(at(box(W + 0.02, 0.05, D + 0.02, mat('#e9eeee', { r: 0.9 })), 0, H + 0.015, 0));
  g.add(at(box(0.06, H + 0.062, D + 0.024, mat('#2c6bc8', { r: 0.5 })), 0, (H + 0.05) / 2, 0));
  const blue = mat('#2c6bc8', { r: 0.6, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const body = new THREE.Mesh(new THREE.CircleGeometry(0.06, 18), blue); body.scale.set(1.5, 0.7, 1); body.rotation.x = -Math.PI / 2; body.position.set(sx * 0.16 - 0.015, H + 0.042, 0); g.add(body);
    const tail = new THREE.Mesh(new THREE.CircleGeometry(0.04, 3), blue); tail.rotation.set(-Math.PI / 2, 0, Math.PI); tail.position.set(sx * 0.16 + 0.085, H + 0.042, 0); g.add(tail);
  }
  return shadows(g);
}
