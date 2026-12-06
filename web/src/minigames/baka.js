// Baka kakor, in the farmhouse kitchen: stir the bowl, roll the dough out to
// the ring, cut out stars, and take the tray out of the oven when the
// cookies are golden. Four steps, about a minute, the steps as pictograms
// across the top.
//
// Controls (all steps work with each):
//   stir:  drag round the bowl (mouse/finger), or tap ← → (A D) or Space fast
//   roll:  drag up and down, or ↑ ↓ (W S)
//   cut:   tap/click where the star goes (the cutter follows the mouse), or arrows + Space
//   oven:  Space, click or tap when they are golden
// Score: 20 % stirring speed, 15 % rolling speed, 30 % stars cut (7 fit), 35 % how golden.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, Puffs, pbr, paintTexture, clamp, lerp, smooth, easeOut, pointerOnPlane, toScreen, blankInput, wrapAngle } from './kit.js';

const TOP = 0.9;                       // bench top height
const BOWL = new THREE.Vector3(-0.55, TOP, 0);
const DOUGH = new THREE.Vector3(0.2, TOP, 0.0);
const TRAY = new THREE.Vector3(-0.6, TOP, 0.04);
const OVEN = new THREE.Vector3(1.6, 0, -0.02);   // the stove's floor centre
const OPEN = { x0: -0.28, x1: 0.28, y0: 0.2, y1: 0.6, z: 0.31 };   // oven opening, relative to OVEN
const STIR_ROUNDS = 6;
const R0 = 0.085, H0 = 0.075, R_GOAL = 0.2;      // dough puck: start radius and thickness, the ring
const STAR_R = 0.05, STAR_GAP = 0.1, CUT_N = 7;
const BAKE_S = 10, GOLD = 0.6;
const DOUGH_C = new THREE.Color('#efd6a0');
const BAKE_C = [[0, '#efd6a0'], [0.45, '#e8bb6a'], [GOLD, '#d58f3a'], [0.8, '#8f4f1e'], [1, '#2a1a10']].map(([k, c]) => [k, new THREE.Color(c)]);

function bakeColor(b, out) {
  for (let i = 1; i < BAKE_C.length; i++) {
    if (b <= BAKE_C[i][0]) { const [k0, c0] = BAKE_C[i - 1], [k1, c1] = BAKE_C[i]; return out.copy(c0).lerp(c1, (b - k0) / (k1 - k0)); }
  }
  return out.copy(BAKE_C[BAKE_C.length - 1][1]);
}

function starShape(ro, ri, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? ri : ro;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  return s;
}

function noiseTex(size = 128, k = 40) {
  const { canvas, g, tex } = paintTexture(size, size, '#808080');
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * k; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; }
  g.putImageData(img, 0, 0);
  tex.colorSpace = THREE.NoColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
  tex.userData.canvas = canvas;
  return tex;
}

export default class Baka extends MiniGame {
  static id = 'baka';

  async build() {
    const G = this.group;
    this.thresholds = [0.12, 0.5, 0.82];
    this.phase = 'intro'; this.pt = 0;
    this.parts = { stir: 0, roll: 0, cut: 0, bake: 0 };
    this.bump = noiseTex();
    this.flour = new Bits(G, { n: 160, size: 0.0035, color: 0xfbf7ee, gravity: -2.5, drag: 2.5, life: 1.2 });
    this.steam = new Puffs(G, { n: 160, size: 0.09, color: 0xffffff, opacity: 0.4, rise: 0.25, life: 1.8 });

    // ---- the kitchen
    if (this.full) {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), pbr('wood_floor', 3));
      floor.rotation.x = -Math.PI / 2; floor.position.set(0.3, 0, 1.5); floor.receiveShadow = true; G.add(floor);
      const wallM = pbr('painted_plaster_wall', 2, { color: 0xf3ead8 });
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), wallM);
      wall.position.set(0.3, 1.5, -0.4); wall.receiveShadow = true; G.add(wall);
      const side = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), wallM);
      side.rotation.y = Math.PI / 2; side.position.set(-1.6, 1.5, 1.6); side.receiveShadow = true; G.add(side);
      // a window with daylight over the bench
      const win = new THREE.Group(); win.position.set(-0.2, 1.62, -0.395); G.add(win);
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.75), new THREE.MeshBasicMaterial({ color: 0xdff0ff }));
      win.add(sky);
      const fm = new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.5 });
      for (const [w, h, x, y] of [[1.0, 0.06, 0, 0.4], [1.0, 0.08, 0, -0.41], [0.06, 0.85, -0.47, 0], [0.06, 0.85, 0.47, 0], [0.04, 0.75, 0, 0], [0.9, 0.04, 0, 0.05]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), fm); b.position.set(x, y, 0.02); b.castShadow = true; win.add(b);
      }
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.16), fm); sill.position.set(0, -0.45, 0.07); win.add(sill);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.1, 16), new THREE.MeshStandardMaterial({ color: 0xb8643a, roughness: 0.8 }));
      pot.position.set(0.3, -0.38, 0.08); win.add(pot);
      for (let i = 0; i < 7; i++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: 0x4f8a3a, roughness: 0.7 }));
        const a = i * 0.9; leaf.position.set(0.3 + Math.cos(a) * 0.04, -0.3 + (i % 3) * 0.03, 0.08 + Math.sin(a) * 0.04); leaf.scale.set(1, 1.5, 0.6); win.add(leaf);
      }
      const lamp = new THREE.PointLight(0xfff0d8, 1.2, 4, 1.5); lamp.position.set(0.2, 2.1, 0.6); G.add(lamp);
      const dayl = new THREE.SpotLight(0xe8f2ff, 6, 5, 0.9, 0.6, 1.2); dayl.position.set(-0.2, 1.7, 0.1); dayl.target.position.set(-0.2, TOP, 0.2); G.add(dayl, dayl.target);
    }

    // ---- the bench
    const bench = new THREE.Group(); G.add(bench);
    const topM = pbr('kitchen_wood', [2.3, 0.72]);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 0.72), topM);
    top.position.set(0, TOP - 0.025, 0); top.receiveShadow = true; top.castShadow = true; bench.add(top);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.24, TOP - 0.05, 0.66), new THREE.MeshStandardMaterial({ color: 0x7c9a8c, roughness: 0.6 }));
    cab.position.set(0, (TOP - 0.05) / 2, -0.02); cab.receiveShadow = true; bench.add(cab);
    for (let i = 0; i < 4; i++) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.02), new THREE.MeshStandardMaterial({ color: 0x86a597, roughness: 0.55 }));
      door.position.set(-0.83 + i * 0.553, 0.44, 0.315); bench.add(door);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 8), new THREE.MeshStandardMaterial({ color: 0xd9c08a, metalness: 1, roughness: 0.3 }));
      knob.position.set(-0.83 + i * 0.553 + (i % 2 ? -0.2 : 0.2), 0.62, 0.33); bench.add(knob);
    }
    // the ring the dough should reach: dashes on the bench
    this.ring = new THREE.Group(); this.ring.position.set(DOUGH.x, TOP + 0.001, DOUGH.z); G.add(this.ring);
    this.ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0 });
    for (let i = 0; i < 36; i++) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.006), this.ringM);
      const a = (i / 36) * Math.PI * 2; d.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 2);
      d.position.set(Math.cos(a) * R_GOAL, 0, Math.sin(a) * R_GOAL); this.ring.add(d);
    }
    // props: flour bag, sugar jar, egg box
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.09), new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.95 }));
    bag.position.set(-1.0, TOP + 0.12, -0.2); bag.rotation.y = 0.3; bag.castShadow = true; G.add(bag);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.05, 0.092), new THREE.MeshStandardMaterial({ color: 0x3f6db0, roughness: 0.8 }));
    band.position.copy(bag.position).add(new THREE.Vector3(0, 0.03, 0)); band.rotation.y = 0.3; G.add(band);
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0.0, transparent: true, opacity: 0.45 }));
    jar.position.set(-0.82, TOP + 0.08, -0.25); G.add(jar);
    const sugar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 24), new THREE.MeshStandardMaterial({ color: 0xfaf8f4, roughness: 0.9 }));
    sugar.position.set(-0.82, TOP + 0.05, -0.25); G.add(sugar);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 24), new THREE.MeshStandardMaterial({ color: 0xc23b2a, roughness: 0.5 }));
    lid.position.set(-0.82, TOP + 0.17, -0.25); G.add(lid);

    this._bowl(); this._spoon(); this._doughPuck(); this._pin(); this._stove(); this._trayBuild(); this._cutter();

    this.hud.steps([ICON.bowl(), ICON.pin(), ICON.cutter(), ICON.oven()]);
    this.cam(new THREE.Vector3(0.3, 1.65, 2.3), new THREE.Vector3(0.1, 0.9, 0), 0, 0, 50);
  }

  // ------------------------------------------------------------ the pieces
  _bowl() {
    const outer = [[0, 0], [0.07, 0], [0.085, 0.006], [0.14, 0.03], [0.185, 0.075], [0.205, 0.12], [0.212, 0.135]].map(([x, y]) => new THREE.Vector2(x, y));
    const inner = [[0.212, 0.135], [0.198, 0.135], [0.19, 0.12], [0.17, 0.08], [0.13, 0.04], [0.07, 0.018], [0, 0.015]].map(([x, y]) => new THREE.Vector2(x, y));
    this.bowl = new THREE.Group(); this.bowl.position.copy(BOWL); this.group.add(this.bowl);
    const om = new THREE.MeshPhysicalMaterial({ color: 0x4d78a8, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
    const im = new THREE.MeshPhysicalMaterial({ color: 0xf6f1e6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
    const o = new THREE.Mesh(new THREE.LatheGeometry(outer, 48), om); o.castShadow = true; o.receiveShadow = true;
    const i = new THREE.Mesh(new THREE.LatheGeometry(inner, 48), im); i.receiveShadow = true;
    this.bowl.add(o, i);
    // what is in it, painted: flour, sugar, butter, an egg; the stirring paints dough over it
    this.mix = paintTexture(256, 256, '#e9dfcc');
    const g = this.mix.g;
    const blob = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    blob(95, 110, 70, '#fbfaf6'); blob(75, 95, 40, '#ffffff');
    for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`; g.fillRect(150 + Math.random() * 70, 60 + Math.random() * 60, 2, 2); }
    blob(170, 170, 46, '#f8f1d8'); blob(165, 175, 20, '#f5b52a'); blob(160, 168, 6, '#fff2b0');
    g.fillStyle = '#f7e08a'; g.fillRect(70, 160, 60, 46); g.fillStyle = '#fbe9a6'; g.fillRect(70, 160, 60, 10);
    this.mix.tex.needsUpdate = true;
    this.surface = new THREE.Mesh(new THREE.CircleGeometry(0.17, 48), new THREE.MeshStandardMaterial({ map: this.mix.tex, roughness: 0.9, bumpMap: this.bump, bumpScale: 0.6 }));
    this.surface.rotation.x = -Math.PI / 2; this.surface.position.y = 0.075; this.bowl.add(this.surface);
    // the dough growing out of it
    this.mound = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: DOUGH_C, roughness: 0.85, bumpMap: this.bump, bumpScale: 1.2 }));
    this.mound.position.y = 0.06; this.mound.scale.set(0.001, 0.001, 0.001); this.mound.castShadow = true; this.bowl.add(this.mound);
    this.stirA = 0; this.stirW = 0; this.stirDone = 0; this.mixK = 0;
  }

  _spoon() {
    const wood = new THREE.MeshStandardMaterial({ color: 0xc48a4c, roughness: 0.6, bumpMap: this.bump, bumpScale: 0.5 });
    this.spoon = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), wood); head.scale.set(0.028, 0.008, 0.042); head.castShadow = true;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.3, 10), wood); handle.position.y = 0.16; handle.castShadow = true;
    this.spoon.add(head, handle);
    this.bowl.add(this.spoon);
    this._placeSpoon();
  }

  _placeSpoon() {
    const a = this.stirA, r = 0.085;
    this.spoon.position.set(Math.cos(a) * r, 0.075, Math.sin(a) * r);
    const dir = new THREE.Vector3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize();
    this.spoon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.spoon.rotateY(a);
  }

  _doughPuck() {
    const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.8, 0)];
    for (let i = 1; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; pts.push(new THREE.Vector2(0.8 + Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.5)); }
    pts.push(new THREE.Vector2(0, 1));
    this.doughM = new THREE.MeshStandardMaterial({ color: DOUGH_C, roughness: 0.85, bumpMap: this.bump, bumpScale: 1.0 });
    this.puck = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), this.doughM);
    this.puck.castShadow = true; this.puck.receiveShadow = true; this.puck.visible = false;
    this.group.add(this.puck);
    this.R = R0; this.H = H0;
    this._setPuck();
  }

  _setPuck() {
    this.puck.position.set(DOUGH.x, TOP, DOUGH.z);
    this.puck.scale.set(this.R, this.H, this.R);
  }

  _pin() {
    const wood = new THREE.MeshStandardMaterial({ color: 0xdcae72, roughness: 0.55, bumpMap: this.bump, bumpScale: 0.4 });
    this.pin = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.44, 24), wood); body.rotation.z = Math.PI / 2; body.castShadow = true;
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.1, 12), wood); hl.rotation.z = Math.PI / 2; hl.position.x = -0.27; hl.castShadow = true;
    const hr = hl.clone(); hr.position.x = 0.27;
    this.pin.add(body, hl, hr);
    this.pin.position.set(DOUGH.x, TOP + 0.4, -0.25);
    this.pin.visible = false;
    this.group.add(this.pin);
    this.pinZ = -0.22; this.pinSpin = 0;
  }

  _cutter() {
    const outer = starShape(STAR_R + 0.004, (STAR_R + 0.004) * 0.5);
    outer.holes.push(new THREE.Path(starShape(STAR_R, STAR_R * 0.5).getPoints().reverse()));
    const geo = new THREE.ExtrudeGeometry(outer, { depth: 0.035, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    this.cutter = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xdfe5ea, metalness: 1, roughness: 0.22 }));
    this.cutter.castShadow = true; this.cutter.visible = false;
    this.group.add(this.cutter);
    this.cut = { x: DOUGH.x, z: DOUGH.z, press: 0, list: [], bad: 0 };
    // star cookies share one geometry
    this.cookieGeo = new THREE.ExtrudeGeometry(starShape(STAR_R - 0.002, (STAR_R - 0.002) * 0.52), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 4 });
    this.cookieGeo.rotateX(-Math.PI / 2);
    this.cookieGeo.computeBoundingBox();
  }

  _sheet() {
    // the rolled dough as a disc whose top gets star-shaped holes (alpha)
    this.sheetAlpha = paintTexture(512, 512, '#ffffff');
    this.sheetAlpha.tex.colorSpace = THREE.NoColorSpace;
    const m = this.doughM.clone(); m.alphaMap = this.sheetAlpha.tex; m.alphaTest = 0.5;
    this.sheet = new THREE.Group(); this.sheet.position.set(DOUGH.x, TOP, DOUGH.z);
    const topD = new THREE.Mesh(new THREE.CircleGeometry(this.R, 96), m); topD.rotation.x = -Math.PI / 2; topD.position.y = this.H; topD.receiveShadow = true; topD.castShadow = true;
    const side = new THREE.Mesh(new THREE.CylinderGeometry(this.R, this.R, this.H, 96, 1, true), this.doughM); side.position.y = this.H / 2; side.castShadow = true;
    this.sheet.add(topD, side);
    this.group.add(this.sheet);
    this.puck.visible = false;
  }

  _holeAt(x, z) {
    // dough-local x, z -> the alpha canvas (circle uv: u = x / 2R + .5, v = .5 - z / 2R as seen from above)
    const g = this.sheetAlpha.g, S = 512, R = this.R;
    const cx = (x / (2 * R) + 0.5) * S, cy = (z / (2 * R) + 0.5) * S, k = S / (2 * R);
    g.fillStyle = '#000'; g.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = (i % 2 ? STAR_R * 0.5 : STAR_R) * k;
      const px = cx + Math.cos(a) * r, py = cy - Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.fill();
    this.sheetAlpha.tex.needsUpdate = true;
  }

  _trayBuild() {
    this.tray = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x3b3d42, metalness: 0.85, roughness: 0.4 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.008, 0.3), m); base.receiveShadow = true; base.castShadow = true; base.position.y = 0.004;
    this.tray.add(base);
    for (const [w, d, x, z] of [[0.46, 0.008, 0, 0.146], [0.46, 0.008, 0, -0.146], [0.008, 0.3, 0.226, 0], [0.008, 0.3, -0.226, 0]]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, d), m); r.position.set(x, 0.009, z); this.tray.add(r);
    }
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.27), new THREE.MeshStandardMaterial({ color: 0xbfae8a, roughness: 0.95 }));
    paper.rotation.x = -Math.PI / 2; paper.position.y = 0.0095; this.tray.add(paper);
    this.tray.position.copy(TRAY); this.tray.position.y = TOP; this.tray.visible = false;
    this.group.add(this.tray);
    this.cookies = [];
    this.cookieM = new THREE.MeshStandardMaterial({ color: DOUGH_C.clone(), roughness: 0.8, bumpMap: this.bump, bumpScale: 1.5 });
  }

  _stove() {
    const S = this.stove = new THREE.Group(); S.position.copy(OVEN); this.group.add(S);
    const enamel = new THREE.MeshPhysicalMaterial({ color: 0xefe8da, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x1f2023, metalness: 0.6, roughness: 0.55 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e9ec, metalness: 1, roughness: 0.18 });
    const inside = new THREE.MeshStandardMaterial({ color: 0x2a2523, roughness: 0.8 });
    const W = 0.8, Hh = 0.86, D = 0.64, zf = 0.31;
    const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; S.add(b); return b; };
    box(0.04, Hh, D, -W / 2 + 0.02, Hh / 2, 0, enamel);
    box(0.04, Hh, D, W / 2 - 0.02, Hh / 2, 0, enamel);
    box(W, Hh, 0.04, 0, Hh / 2, -D / 2 + 0.02, enamel);
    box(W + 0.04, 0.04, D + 0.04, 0, Hh + 0.02, 0, iron);                       // the iron top
    box(W, OPEN.y0, 0.04, 0, OPEN.y0 / 2, zf - 0.02, enamel);                   // under the door
    box(W, Hh - OPEN.y1, 0.04, 0, (Hh + OPEN.y1) / 2, zf - 0.02, enamel);       // over it, the knobs
    box(W / 2 + OPEN.x0 + 0.02, OPEN.y1 - OPEN.y0, 0.04, (-W / 2 + OPEN.x0) / 2 - 0.01, (OPEN.y0 + OPEN.y1) / 2, zf - 0.02, enamel);
    box(W / 2 - OPEN.x1 + 0.02, OPEN.y1 - OPEN.y0, 0.04, (W / 2 + OPEN.x1) / 2 + 0.01, (OPEN.y0 + OPEN.y1) / 2, zf - 0.02, enamel);
    for (let k = 0; k < 4; k++) { const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 16), iron); kn.rotation.x = Math.PI / 2; kn.position.set(-0.24 + k * 0.16, 0.73, zf + 0.01); S.add(kn); }
    for (const x of [-0.18, 0.18]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 8, 32), chrome); ring.rotation.x = Math.PI / 2; ring.position.set(x, Hh + 0.045, 0); S.add(ring); }
    // the oven's inside
    const cav = new THREE.Group(); S.add(cav);
    const cw = OPEN.x1 - OPEN.x0, ch = OPEN.y1 - OPEN.y0, cd = 0.5;
    const pane = (w, h, x, y, z, ry, rx, m = inside) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.set(rx || 0, ry || 0, 0); p.receiveShadow = true; cav.add(p); return p; };
    this.glowM = new THREE.MeshStandardMaterial({ color: 0x2a2523, emissive: 0xff6a1a, emissiveIntensity: 0, roughness: 0.8 });
    pane(cw, ch, 0, (OPEN.y0 + OPEN.y1) / 2, zf - cd, 0, 0, this.glowM);
    pane(cd, ch, OPEN.x0, (OPEN.y0 + OPEN.y1) / 2, zf - cd / 2, Math.PI / 2);
    pane(cd, ch, OPEN.x1, (OPEN.y0 + OPEN.y1) / 2, zf - cd / 2, -Math.PI / 2);
    pane(cw, cd, 0, OPEN.y0, zf - cd / 2, 0, -Math.PI / 2);
    pane(cw, cd, 0, OPEN.y1, zf - cd / 2, 0, Math.PI / 2);
    for (const y of [0.3, 0.46]) { const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, cd, 6), chrome); rail.rotation.x = Math.PI / 2; rail.position.set(OPEN.x0 + 0.01, y, zf - cd / 2); cav.add(rail); const r2 = rail.clone(); r2.position.x = OPEN.x1 - 0.01; cav.add(r2); }
    // heating elements glowing at the top
    this.coilM = new THREE.MeshStandardMaterial({ color: 0x331a10, emissive: 0xff3a0a, emissiveIntensity: 0, roughness: 0.6 });
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.15 - k * 0.04, 0.005, 6, 32), this.coilM); c.rotation.x = Math.PI / 2; c.position.set(0, OPEN.y1 - 0.02, zf - 0.25); cav.add(c); }
    this.ovenLight = new THREE.PointLight(0xff8a3a, 0, 1.2, 1.6); this.ovenLight.position.set(0, OPEN.y1 - 0.06, zf - 0.22); S.add(this.ovenLight);
    // the door, hinged at its bottom edge
    this.door = new THREE.Group(); this.door.position.set(0, OPEN.y0 - 0.02, zf + 0.012); S.add(this.door);
    const dw = cw + 0.08, dh = ch + 0.06;
    const fr = (w, h, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.025), enamel); b.position.set(x, y, 0); b.castShadow = true; this.door.add(b); };
    fr(dw, 0.07, 0, 0.035); fr(dw, 0.07, 0, dh - 0.035); fr(0.07, dh, -dw / 2 + 0.035, dh / 2); fr(0.07, dh, dw / 2 - 0.035, dh / 2);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(dw - 0.13, dh - 0.13), new THREE.MeshPhysicalMaterial({ color: 0x14100e, transparent: true, opacity: 0.28, roughness: 0.04, metalness: 0, clearcoat: 1 }));
    glass.position.set(0, dh / 2, 0.006); this.door.add(glass);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, dw - 0.16, 12), chrome); handle.rotation.z = Math.PI / 2; handle.position.set(0, dh - 0.02, 0.05); this.door.add(handle);
    for (const x of [-(dw - 0.2) / 2, (dw - 0.2) / 2]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8), chrome); st.rotation.x = Math.PI / 2; st.position.set(x, dh - 0.02, 0.03); this.door.add(st); }
    this.doorOpen = 0;
  }

  // ------------------------------------------------------------ the steps
  _go(phase) {
    this.phase = phase; this.pt = 0;
    const hud = this.hud;
    const keys = (l) => l.map((k) => ICON.key(k, k.length > 1 ? 180 : 100));
    if (phase === 'blanda') { hud.setStep(0); hud.hint(keys(['←', '→']), 'circle'); this.sfx.pop(); }
    if (phase === 'kavla') { hud.setStep(1); hud.hint(keys(['↑', '↓']), 'updown'); }
    if (phase === 'stick') { hud.setStep(2); hud.hint([...keys(['←', '→']), ICON.key('Mellanslag', 300)], 'tap'); this.cutter.visible = true; }
    if (phase === 'ugn') { hud.setStep(3); hud.hint([ICON.key('Mellanslag', 300)], 'tap'); this._gauge(true); }
    if (phase === 'ut') { hud.hideHint(); this._gauge(false); }
  }

  _gauge(on) {
    if (!on) { if (this.gaugeEl) { this.gaugeEl.remove(); this.gaugeEl = null; } return; }
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:50%;top:104px;transform:translateX(-50%);width:min(520px,70vw);height:34px;border-radius:18px;border:4px solid rgba(255,248,234,.85);background:linear-gradient(90deg,#efd6a0 0%,#e8bb6a 38%,#d58f3a 58%,#8f4f1e 80%,#2a1a10 100%);box-shadow:0 6px 18px rgba(0,0,0,.3)';
    d.innerHTML = `<div style="position:absolute;left:${(GOLD - 0.08) * 100}%;width:16%;top:-10px;bottom:-10px;border:4px solid #ffd36a;border-radius:12px"></div><div style="position:absolute;left:${GOLD * 100}%;top:-58px;width:52px;height:52px;transform:translateX(-50%)">${ICON.star(true)}</div><div class="mk" style="position:absolute;left:0;top:-14px;width:10px;height:54px;margin-left:-5px;border-radius:5px;background:#fff8ea;box-shadow:0 0 0 3px #5b4636"></div>`;
    this.hud.el.appendChild(d);
    this.gaugeEl = d; this.gaugeMk = d.querySelector('.mk');
  }

  tick(dt, inp) {
    this.pt += dt;
    const P = this.phase;
    this.flour.update(dt); this.steam.update(dt);
    if (P === 'intro') {
      this.cam(new THREE.Vector3(0.3, 1.65, 2.3), new THREE.Vector3(0.1, 0.9, 0), 4, dt);
      if (this.pt > 1.2) this._go('blanda');
      return;
    }
    if (P === 'blanda') return this._tickStir(dt, inp);
    if (P === 'till_bank') return this._tickToBench(dt);
    if (P === 'kavla') return this._tickRoll(dt, inp);
    if (P === 'stick') return this._tickCut(dt, inp);
    if (P === 'till_ugn') return this._tickToOven(dt);
    if (P === 'ugn') return this._tickBake(dt, inp);
    if (P === 'ut') return this._tickOut(dt);
  }

  _tickStir(dt, inp) {
    this.cam(new THREE.Vector3(BOWL.x, 1.5, 0.55), new THREE.Vector3(BOWL.x, TOP + 0.04, -0.02), 3, dt, 50);
    let dA = 0;
    // fingers and mouse: the angle round the bowl's centre on the screen
    const c = toScreen(this.W(BOWL.x, TOP + 0.08, BOWL.z), this.camera);
    if (inp.pointer.down) {
      const a = Math.atan2(inp.pointer.py - c.y, inp.pointer.px - c.x);
      if (this._pa != null) { const d = wrapAngle(a - this._pa); dA += clamp(Math.abs(d), 0, 0.6) * (Math.sign(d) || 1); }
      this._pa = a;
    } else this._pa = null;
    // keys: each press a push
    const pushes = ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown'].filter((k) => inp.pressed.has(k)).length;
    if (pushes) this.stirW = Math.min(11, this.stirW + 2.3 * pushes);
    this.stirW *= Math.exp(-2.2 * dt);
    if (Math.abs(dA) > 0) this.stirW = Math.max(this.stirW * 0.5, 0);
    dA += this.stirW * dt;
    if (Math.abs(dA) > 0.002 && this.pt > 0.2) this.hud.hideHint();
    this.stirA += dA;
    this.stirDone += Math.abs(dA);
    const k = clamp(this.stirDone / (STIR_ROUNDS * Math.PI * 2), 0, 1);
    // paint dough where the spoon goes
    if (Math.abs(dA) > 0) {
      const g = this.mix.g, x = 128 + Math.cos(this.stirA) * 0.085 / 0.17 * 128, y = 128 + Math.sin(this.stirA) * 0.085 / 0.17 * 128;
      g.globalAlpha = 0.18 + k * 0.4; g.strokeStyle = '#ead09a'; g.lineWidth = 46 + k * 40; g.lineCap = 'round';
      g.beginPath(); g.moveTo(this._lx ?? x, this._ly ?? y); g.lineTo(x, y); g.stroke(); g.globalAlpha = 1;
      if (k > 0.5) { g.globalAlpha = (k - 0.5) * 0.06; g.fillStyle = '#ead09a'; g.fillRect(0, 0, 256, 256); g.globalAlpha = 1; }
      this.mix.tex.needsUpdate = true;
      this._lx = x; this._ly = y;
      if (Math.random() < Math.min(1, Math.abs(dA) * 6)) this.flour.burst(new THREE.Vector3(BOWL.x + Math.cos(this.stirA) * 0.09, TOP + 0.1, BOWL.z + Math.sin(this.stirA) * 0.09), 2, 0.25, 0.5);
      if ((this._tickN = (this._tickN || 0) + Math.abs(dA)) > 1.2) { this._tickN = 0; this.sfx.swish(); }
    }
    const m = smooth(k);
    this.mound.scale.set(0.02 + m * 0.12, 0.01 + m * 0.07, 0.02 + m * 0.12);
    this.mound.rotation.y = this.stirA * 0.3;
    this._placeSpoon();
    if (k >= 1) {
      const tt = this.pt;
      this.parts.stir = clamp(1 - (tt - 5) / 11, 0.15, 1);
      this.hud.popAt(ICON.check(), this.W(BOWL.x, TOP + 0.2, BOWL.z), this.camera);
      this.sfx.good(); this.hud.flash('good');
      this.timeStir = tt;
      this._go('till_bank');
    }
  }

  _tickToBench(dt) {
    // the dough jumps from the bowl to the bench, the bowl moves away
    const k = clamp(this.pt / 0.9, 0, 1), e = smooth(k);
    this.cam(new THREE.Vector3(DOUGH.x, 1.55, 0.55), new THREE.Vector3(DOUGH.x, TOP, 0.0), 2.5, dt, 50);
    if (!this.puck.visible) { this.puck.visible = true; this.spoon.visible = false; }
    const from = new THREE.Vector3(BOWL.x, TOP + 0.08, BOWL.z), to = new THREE.Vector3(DOUGH.x, TOP, DOUGH.z);
    this.puck.position.lerpVectors(from, to, e); this.puck.position.y += Math.sin(k * Math.PI) * 0.25;
    this.puck.scale.set(R0, H0, R0);
    this.mound.visible = k < 0.05;
    this.bowl.position.lerpVectors(BOWL, new THREE.Vector3(-0.95, TOP, -0.2), e);
    this.ringM.opacity = 0.85 * e;
    if (k >= 1) {
      this.sfx.thump();
      this.flour.burst(new THREE.Vector3(DOUGH.x, TOP + 0.02, DOUGH.z), 20, 0.5, 0.6);
      this.pin.visible = true;
      this._go('kavla');
    }
  }

  _tickRoll(dt, inp) {
    this.cam(new THREE.Vector3(DOUGH.x, 1.55, 0.55), new THREE.Vector3(DOUGH.x, TOP, 0.0), 3, dt, 50);
    // the pin drops in
    const lim = 0.3;
    let dz = 0;
    if (inp.pointer.down) dz += inp.pointer.dy * (0.9 / innerHeight);
    if (inp.y) dz += -inp.y * 0.85 * dt;
    const z0 = this.pinZ;
    this.pinZ = clamp(this.pinZ + dz, -lim, lim);
    const moved = Math.abs(this.pinZ - z0);
    if (moved > 0.0005 && this.pt > 0.3) this.hud.hideHint();
    // flatten when over the dough
    const over = Math.abs(this.pinZ - DOUGH.z) < this.R + 0.01;
    if (over && moved > 0) {
      const before = this.R;
      this.R = Math.min(R_GOAL, this.R + moved * 0.042 * (1.15 - (this.R - R0) / (R_GOAL - R0) * 0.3));
      this.H = H0 * (R0 * R0) / (this.R * this.R);
      if (Math.floor(before * 100) !== Math.floor(this.R * 100)) this.sfx.tick();
      if (Math.random() < moved * 40) this.flour.burst(new THREE.Vector3(DOUGH.x + (Math.random() - 0.5) * 0.4, TOP + 0.01, this.pinZ), 1, 0.2, 0.3);
    }
    this.pinSpin += (this.pinZ - z0) / 0.032;
    this._setPuck();
    const y = TOP + 0.032 + (over ? this.H * 0.92 : 0);
    this.pin.position.set(DOUGH.x, lerp(this.pin.position.y, y, this.pt < 0.4 ? 0.15 : 0.5), this.pinZ);
    this.pin.children[0].rotation.x = this.pinSpin;
    const k = (this.R - R0) / (R_GOAL - R0);
    this.ringM.color.setRGB(1 - k * 0.5, 1, 1 - k * 0.5);
    if (this.R >= R_GOAL - 1e-4) {
      this.parts.roll = clamp(1 - (this.pt - 5) / 12, 0.15, 1);
      this.timeRoll = this.pt;
      this.ringM.color.set(0x8fe07a);
      this.hud.popAt(ICON.check(), this.W(DOUGH.x, TOP + 0.1, DOUGH.z), this.camera);
      this.sfx.good(); this.hud.flash('good');
      this.pin.visible = false;
      this._sheet();
      this.tray.visible = true;
      this._go('stick');
    }
  }

  _free(x, z) {
    // x, z relative to the dough centre: on the dough and not on a cut star
    if (Math.hypot(x, z) > this.R - STAR_R * 0.75) return false;
    return this.cut.list.every((c) => Math.hypot(c.x - x, c.z - z) >= STAR_GAP);
  }

  _tickCut(dt, inp) {
    this.cam(new THREE.Vector3(DOUGH.x - 0.05, 1.68, 0.5), new THREE.Vector3(DOUGH.x - 0.25, TOP, 0.0), 3, dt, 50);
    this.ringM.opacity = Math.max(0, this.ringM.opacity - dt);
    const C = this.cut;
    let press = false;
    if (C.press <= 0) {
      if (inp.x || inp.y) { C.x += inp.x * 0.32 * dt; C.z -= inp.y * 0.32 * dt; this.hud.hideHint(); }
      if (inp.pointer.pressed || (!inp.touch && (inp.pointer.dx || inp.pointer.dy))) {
        const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, this.camera, this.group.position.y + TOP);
        if (p) { const l = this.group.worldToLocal(p.clone()); C.x = l.x; C.z = l.z; }
      }
      C.x = clamp(C.x, DOUGH.x - 0.32, DOUGH.x + 0.32); C.z = clamp(C.z, DOUGH.z - 0.3, DOUGH.z + 0.3);
      press = inp.pressed.has('Space') || inp.pressed.has('Enter') || inp.pointer.pressed;
    }
    if (press) { C.press = 0.32; this.hud.hideHint(); this._cutDone = false; }
    let y = TOP + this.H + 0.03;
    if (C.press > 0) {
      C.press -= dt;
      const k = 1 - C.press / 0.32;
      y = TOP + this.H + 0.03 - Math.sin(k * Math.PI) * 0.035;
      if (k > 0.5 && !this._cutDone) {
        this._cutDone = true;
        const lx = C.x - DOUGH.x, lz = C.z - DOUGH.z;
        if (this._free(lx, lz)) {
          C.list.push({ x: lx, z: lz });
          this._holeAt(lx, lz);
          this._flyCookie(new THREE.Vector3(C.x, TOP + this.H, C.z));
          this.sfx.pop(); this.hud.popAt(ICON.star(true), this.W(C.x, TOP + 0.08, C.z), this.camera);
        } else { C.bad++; this.sfx.bad(); this.hud.flash('bad'); this.hud.popAt(ICON.cross(), this.W(C.x, TOP + 0.08, C.z), this.camera, 'bad'); }
      }
    }
    this.cutter.position.set(C.x, y, C.z);
    const okHere = this._free(C.x - DOUGH.x, C.z - DOUGH.z);
    this.cutter.material.color.set(okHere ? 0xe6f2e0 : 0xf2d6d0);
    this._flyTick(dt);
    // done: all seven, or no room left, or 25 s
    const room = this._roomLeft();
    if (this.cookies.length >= CUT_N || !room || this.pt > 25) {
      if (!this._cutEnd) this._cutEnd = this.pt;
      if (this.pt - this._cutEnd > 0.9 && this.cookies.every((c) => c.k >= 1)) {
        this.parts.cut = clamp(this.cookies.length / CUT_N - C.bad * 0.03, 0, 1);
        this.cutter.visible = false;
        this.sfx.good();
        this._go('till_ugn');
      }
    }
  }

  _roomLeft() {
    for (let r = 0; r <= this.R; r += 0.02) for (let a = 0; a < Math.PI * 2; a += 0.2) if (this._free(Math.cos(a) * r, Math.sin(a) * r)) return true;
    return false;
  }

  _trayPos(i) { const col = i % 4, row = Math.floor(i / 4); return new THREE.Vector3(-0.15 + col * 0.1, 0.012, row ? 0.06 : -0.06); }

  _flyCookie(from) {
    const m = new THREE.Mesh(this.cookieGeo, this.cookieM);
    m.castShadow = true; m.receiveShadow = true;
    m.position.copy(from);
    this.group.add(m);
    this.cookies.push({ m, from: from.clone(), to: this._trayPos(this.cookies.length), k: 0 });
  }

  _flyTick(dt) {
    for (const c of this.cookies) {
      if (c.k >= 1) continue;
      c.k = Math.min(1, c.k + dt / 0.55);
      const e = smooth(c.k);
      const to = this.tray.localToWorld(c.to.clone()); this.group.worldToLocal(to);
      c.m.position.lerpVectors(c.from, to, e); c.m.position.y += Math.sin(c.k * Math.PI) * 0.18;
      c.m.rotation.y = e * Math.PI * 2;
      if (c.k >= 1) { this.group.remove(c.m); c.m.position.copy(c.to); c.m.rotation.y = 0; this.tray.add(c.m); this.sfx.tick(); }
    }
  }

  _tickToOven(dt) {
    // the sheet goes, the tray slides into the oven, the door closes
    const k = clamp(this.pt / 2.2, 0, 1);
    if (this.sheet) { this.sheet.position.y -= dt * 0.15; if (this.pt > 0.5) { this.group.remove(this.sheet); this.sheet = null; } }
    this.cam(new THREE.Vector3(OVEN.x - 0.05, 0.86, 1.25), new THREE.Vector3(OVEN.x, 0.42, 0), 2.2, dt, 50);
    this.doorOpen = k < 0.15 ? smooth(k / 0.15) : k > 0.75 ? 1 - smooth((k - 0.75) / 0.25) : 1;
    this.door.rotation.x = this.doorOpen * Math.PI / 2 * 0.98;
    const s = smooth(clamp((k - 0.15) / 0.55, 0, 1));
    const a = new THREE.Vector3(TRAY.x, TOP, TRAY.z), b = new THREE.Vector3(OVEN.x, 0.62, 0.75), c = new THREE.Vector3(OVEN.x, 0.302, -0.05);
    if (s < 0.6) this.tray.position.lerpVectors(a, b, smooth(s / 0.6)); else this.tray.position.lerpVectors(b, c, smooth((s - 0.6) / 0.4));
    if (this.pt > 2.2) { this.sfx.thump(); this.bake = 0; this._go('ugn'); }
  }

  _tickBake(dt, inp) {
    this.cam(new THREE.Vector3(OVEN.x, 0.6, 0.74), new THREE.Vector3(OVEN.x, 0.33, -0.06), 3, dt, 50);
    this.bake = Math.min(1, this.bake + dt / BAKE_S);
    const b = this.bake;
    bakeColor(b, this.cookieM.color);
    this.glowM.emissiveIntensity = 0.25 + 0.1 * Math.sin(this.t * 7);
    this.coilM.emissiveIntensity = 2.2 + 0.4 * Math.sin(this.t * 5);
    this.ovenLight.intensity = 1.6 + 0.2 * Math.sin(this.t * 9);
    if (this.gaugeMk) this.gaugeMk.style.left = (b * 100) + '%';
    if (!this._goldCue && b > GOLD - 0.06) { this._goldCue = true; this.sfx.ding(); }
    if (b > 0.85 && Math.random() < dt * 20) this.steam.spawn(new THREE.Vector3(OVEN.x + (Math.random() - 0.5) * 0.3, 0.64, 0.33), new THREE.Vector3(0, 0.3, 0.05), { s: 1.2 });
    const press = inp.actPressed || inp.buttonsPressed.size > 0;
    if (press && this.pt > 0.3 || b >= 1) {
      this.parts.bake = b >= 1 ? 0 : clamp(1 - Math.abs(b - GOLD) / 0.24, 0, 1);
      this.bakeAt = b;
      const good = this.parts.bake > 0.6;
      if (good) { this.sfx.great(); this.hud.flash('good'); this.hud.popAt(ICON.check(), this.W(OVEN.x, 0.8, 0.3), this.camera, 'big'); }
      else { this.sfx.bad(); this.hud.popAt(b < GOLD ? ICON.clock() : ICON.cross(), this.W(OVEN.x, 0.8, 0.3), this.camera, 'bad'); }
      this._go('ut');
    }
  }

  _tickOut(dt) {
    const k = clamp(this.pt / 1.6, 0, 1);
    this.cam(new THREE.Vector3(OVEN.x - 0.1, 1.15, 1.25), new THREE.Vector3(OVEN.x, 0.55, 0.3), 2, dt, 50);
    this.doorOpen = smooth(clamp(k / 0.35, 0, 1));
    this.door.rotation.x = this.doorOpen * Math.PI / 2 * 0.98;
    const s = smooth(clamp((k - 0.3) / 0.7, 0, 1));
    this.tray.position.lerpVectors(new THREE.Vector3(OVEN.x, 0.302, -0.05), new THREE.Vector3(OVEN.x, 0.9, 0.62), s);
    this.ovenLight.intensity *= Math.exp(-2 * dt); this.coilM.emissiveIntensity *= Math.exp(-2 * dt);
    if (Math.random() < dt * 30) this.steam.spawn(this.tray.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.03, (Math.random() - 0.5) * 0.2)), new THREE.Vector3(0, 0.35, 0), { s: 1 + Math.random() });
    if (this.pt > 2.2) {
      const p = this.parts;
      const score = 0.2 * p.stir + 0.15 * p.roll + 0.3 * p.cut + 0.35 * p.bake;
      this.finish(score, { parts: { ...p }, cookies: this.cookies.length, bad: this.cut.bad, bakeAt: +this.bakeAt.toFixed(2), stirS: +(this.timeStir || 0).toFixed(1), rollS: +(this.timeRoll || 0).toFixed(1) });
    }
  }

  // under the stars: steam keeps rising
  after(dt) { this.steam.update(dt); if (Math.random() < dt * 20) this.steam.spawn(this.tray.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.03, (Math.random() - 0.5) * 0.2)), new THREE.Vector3(0, 0.3, 0), { s: 1 + Math.random() }); }

  dispose() { this._gauge(false); this.hud.steps([]); }

  state() {
    return { phase: this.phase, pt: +this.pt.toFixed(2), stir: +(this.stirDone / (STIR_ROUNDS * Math.PI * 2)).toFixed(2), R: +this.R.toFixed(3), cookies: this.cookies.length, bad: this.cut.bad, bake: +(this.bake || 0).toFixed(2), parts: this.parts };
  }

  // ------------------------------------------------------------ bots
  botInput(kind, dt) {
    const s = blankInput(), good = kind === 'bra';
    this._bt = (this._bt || 0) + dt;
    const P = this.phase;
    if (P === 'blanda') {
      const rate = good ? 9 : 2.5;
      if (this._bt > 1 / rate) { this._bt = 0; s.pressed.add(this._bk ? 'ArrowLeft' : 'ArrowRight'); this._bk = !this._bk; }
    } else if (P === 'kavla') {
      if (this._dir == null) this._dir = 1;
      if (this.pinZ > 0.27) this._dir = -1; if (this.pinZ < -0.27) this._dir = 1;
      const on = good || (Math.floor(this.t * 1.5) % 2 === 0);
      s.y = on ? -this._dir : 0;   // ↓ (y -1) moves the pin towards the camera (+z)
    } else if (P === 'stick') {
      const C = this.cut;
      if (!this._spots) {
        const r = 0.108;
        this._spots = good ? [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r])]
          : Array.from({ length: 9 }, () => [(Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.24]);
        this._si = 0;
      }
      const sp = this._spots[this._si];
      if (sp && C.press <= 0) {
        const tx = DOUGH.x + sp[0], tz = DOUGH.z + sp[1];
        const dx = tx - C.x, dz = tz - C.z;
        if (Math.hypot(dx, dz) < 0.008) { s.pressed.add('Space'); this._si++; }
        else { s.x = Math.abs(dx) > 0.004 ? Math.sign(dx) : 0; s.y = Math.abs(dz) > 0.004 ? -Math.sign(dz) : 0; if (!good) { s.x *= 0.6; s.y *= 0.6; } }
      }
    } else if (P === 'ugn') {
      const at = good ? GOLD : 0.9;
      if (this.bake >= at) s.pressed.add('Space');
    }
    s.actPressed = s.pressed.has('Space');
    return s;
  }
}
