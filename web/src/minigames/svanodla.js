// Mata svanödlan (Kim 2026-12-01): the huge, kind swan lizard has come up
// beside Djurgårdsfärjan and lays her long neck in over the rail. The heroine
// stands at the rail with a cake and throws her a piece at a time; she
// catches the ones that come near her mouth. Nothing can go wrong: a piece
// that misses plops into the water and she looks after it.
//
// Controls: ← → move where the piece will go (the ring) and Space or Enter
// throws; or tap or click where it should go, and it is thrown there; or
// the two arrow buttons and the big cake button.
//
// On the ferry (svanodla.js Svan): ctx.creature is her figure (SvanFigure),
// already afloat, ctx.follow() gives the feeding place's frame on the moving
// ferry every frame, ctx.hero stands at the rail. On the test page
// (tests/minispel.html?spel=svanodla) the game builds its own bit of deck,
// water and her.
//
// The set's frame: origin at the heroine's place by the rail on the deck,
// local -z out over the water, +z in over the deck where the camera stands.
//
// Score: 0.15 for playing + 0.85 x the share of the pieces she caught.
// Stars at 0.25, 0.55 and 0.85 (one piece, four, seven of eight).

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Puffs, blankInput, clamp, damp, pointerOnPlane } from './kit.js';
import { SVANODLA, SvanFigure } from '../svanodla.js';

// Everything one may want to change.
export const MATA = {
  PIECES: 8,            // pieces of cake
  FLY_S: 0.85,          // s a piece is in the air
  CATCH_R: 0.7,         // m to either side of her head that still counts
  HEAD_V: 1.5,          // m/s her head moves towards a flying piece (higher = easier)
  SWAY: 2.4,            // m her head sways to either side while she waits
  SWAY_S: 5.2,          // s for a sway there and back
  AIM_V: 3.4,           // m/s the ring moves with the arrows
  REACH: 3.4,           // m to either side the ring can go
  OUT: 3.3,             // m out over the water where her head waits
  UP: 2.3,              // m over the deck
  PAUSE: 0.9,           // s after a piece before the next can be thrown
};

const svg = (inner) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const cakeIcon = (on = true) => svg(`<path d="M10 78 L90 78 L90 56 Q50 30 10 56 Z" fill="${on ? '#f6d9a8' : 'rgba(255,248,234,.35)'}" stroke="#5b4636" stroke-width="5" stroke-linejoin="round"/><path d="M10 56 Q50 30 90 56 L90 64 Q50 40 10 64 Z" fill="${on ? '#fff8ea' : 'rgba(255,248,234,.2)'}" stroke="#5b4636" stroke-width="4"/><circle cx="50" cy="38" r="9" fill="${on ? '#e0443a' : 'rgba(255,248,234,.3)'}" stroke="#5b4636" stroke-width="4"/>`);
const arrow = (d) => svg(`<path d="${d > 0 ? 'M36 18 L70 50 L36 82' : 'M64 18 L30 50 L64 82'}" fill="none" stroke="#fff8ea" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`);
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.7, metalness: 0 });

// a slice of cake: sponge, cream on top and round the back, a strawberry
function cakeSlice() {
  const g = new THREE.Group();
  const wedge = (r, h, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10, 1, false, -0.42, 0.84), m); o.position.y = y; return o; };
  g.add(wedge(0.3, 0.13, 0.065, M('#e9c58a')), wedge(0.305, 0.03, 0.145, M('#fff6e6', { r: 0.5 })), wedge(0.3, 0.02, 0.07, M('#d9534f', { r: 0.5 })));
  const berry = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), M('#d82f2f', { r: 0.4 })); berry.position.set(0, 0.19, 0.2); g.add(berry);
  g.children.forEach((c) => { c.position.z -= 0.15; });
  return g;
}
// the whole cake on its stand, with the slices still left
function cakeStand(n) {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.05, 20), M('#f1efe8', { r: 0.4 })); stand.position.y = 0.025; g.add(stand);
  const slices = [];
  for (let i = 0; i < n; i++) { const s = cakeSlice(); s.rotation.y = (i / n) * Math.PI * 2; s.position.y = 0.05; s.scale.setScalar(0.9); g.add(s); slices.push(s); }
  g.userData.slices = slices;
  return g;
}

export default class MataSvanodla extends MiniGame {
  static id = 'svanodla';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.25, 0.55, 0.85];
    this.n = ctx.pieces || MATA.PIECES;
    this.left = this.n; this.caught = 0; this.missed = 0;
    this.aim = 0; this.cool = 0.6; this.fly = null; this.mood = 0; this.endT = null;
    this.headX = 0; this.headY = MATA.UP; this.swayT = 0;
    this.waterY = ctx.waterY != null && !this.full ? ctx.waterY - (ctx.origin ? ctx.origin.y : 0) : -1.15;
    if (this.full) this._deck();
    // her: the ferry's own figure, or one of our own
    this.own = !ctx.creature;
    this.fig = ctx.creature || await SvanFigure.load();
    this.figHome = this.fig.root.parent;
    G.add(this.fig.root);
    this.fig.root.position.set(SVANODLA.PLATS[0], this.waterY, SVANODLA.PLATS[1]);
    this.fig.root.rotation.y = SVANODLA.PLATS[2];
    if (this.own) this.fig.rise = 1;
    // the cake on a small table beside her, a slice in the air when thrown
    const table = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), M('#6b4f35')); top.position.y = 0.72; table.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.72, 8), M('#6b4f35')); leg.position.y = 0.36; table.add(leg);
    this.cake = cakeStand(this.n); this.cake.position.y = 0.74; table.add(this.cake);
    table.position.set(1.15, 0, -0.1);
    this.cake.scale.setScalar(1.25);
    table.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    G.add(table);
    this.slice = cakeSlice(); this.slice.visible = false; G.add(this.slice);
    // where the piece will go: a ring out over the water at her head's height
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false }));
    this.ring.renderOrder = 10; G.add(this.ring);
    this.splash = new Puffs(G, { n: 60, size: 0.28, color: 0xe9f4f7, opacity: 0.7, rise: 0.2, life: 0.9, gravity: -3 });
    this.crumbs = new Puffs(G, { n: 60, size: 0.12, color: 0xfff1d0, opacity: 0.9, rise: 0.1, life: 0.8, gravity: -4 });
    this.hearts = new Puffs(G, { n: 30, size: 0.3, color: 0xff7d9c, opacity: 0.85, rise: 1.2, life: 1.3 });
    // the heroine at the rail (the game's own on the ferry: she stands where the ferry holds her)
    this.hero = ctx.hero || null;
    // the screen: the pieces left, the buttons, how to play
    this.hud.count(this.n, cakeIcon);
    this.btnL = this.hud.button('L', arrow(-1), { left: '4vw', bottom: '6vh', size: 120 });
    this.btnR = this.hud.button('R', arrow(1), { left: 'calc(4vw + 140px)', bottom: '6vh', size: 120 });
    this.btnT = this.hud.button('T', cakeIcon(true), { right: '4vw', bottom: '6vh', size: 150 });
    for (const [b, id] of [[this.btnL, 'L'], [this.btnR, 'R'], [this.btnT, 'T']]) b.dataset.id = id;
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('Mellanslag', 230)], 'tap');
    this.sfx.pop();
  }

  // the test page's bit of ferry: the deck, the bulwark with its rail, the water
  _deck() {
    const G = this.group;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(14, 0.2, 6), M('#8a6d4c')); deck.position.set(0, -0.1, 2.4); deck.receiveShadow = true; G.add(deck);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 0.96, 0.1), M('#eeebe2')); wall.position.set(0, 0.48, -0.55); G.add(wall);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(14, 0.06, 0.16), M('#6b4f35')); rail.position.set(0, 0.99, -0.55); G.add(rail);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#2f6f86', roughness: 0.35 })); sea.rotation.x = -Math.PI / 2; sea.position.y = this.waterY; G.add(sea);
    this.scene.background = new THREE.Color(0xa9cfe6);
  }

  // her mouth in the set's frame
  _mouth(out = new THREE.Vector3()) { return this.group.worldToLocal(this.fig.mouthAt(out)); }

  tick(dt, inp) {
    const C = MATA, G = this.group, ctx = this.ctx;
    // on the ferry the set goes with it
    if (ctx.follow) { const f = ctx.follow(); G.position.set(f.x, f.y, f.z); G.rotation.y = f.heading; G.updateMatrixWorld(true); }
    this.cam(new THREE.Vector3(2.9, 2.6, 4.9), new THREE.Vector3(0.2, 2.2, -3.6), this.t < 0.05 ? 0 : 5, dt, 54);
    this.cool = Math.max(0, this.cool - dt);
    this.mood = Math.max(0, this.mood - dt);
    // ---- where the piece will go
    const p = inp.pointer;
    let throwNow = false;
    const btnL = inp.left || inp.buttons.L, btnR = inp.right || inp.buttons.R;
    if (btnL || btnR) { this.aim = clamp(this.aim + ((btnR ? 1 : 0) - (btnL ? 1 : 0)) * C.AIM_V * dt, -C.REACH, C.REACH); this.hud.hideHint(); }
    if (p.pressed) {
      // a tap or a click where it should go: the point on the upright plane out by her head
      const w = this._planePoint(p.x, p.y);
      if (w) { this.aim = clamp(w.x, -C.REACH, C.REACH); throwNow = true; this.hud.hideHint(); }
    }
    if (inp.pressed.has('Space') || inp.pressed.has('Enter') || inp.buttonsPressed.has('T')) { throwNow = true; this.hud.hideHint(); }
    if (throwNow && !this.fly && this.cool <= 0 && this.left > 0 && this.endT == null) this._throw();
    this.ring.position.set(this.aim, C.UP, -C.OUT);
    this.ring.visible = !this.fly && this.left > 0 && this.endT == null;
    this.ring.rotation.y = 0; this.ring.scale.setScalar(1 + 0.06 * Math.sin(this.t * 6));
    this.btnT.classList.toggle('down', this.cool > 0 || !!this.fly);
    // ---- her head: sways while she waits, goes for a piece in the air
    this.swayT += dt;
    let wantX = Math.sin(this.swayT * 2 * Math.PI / C.SWAY_S) * C.SWAY, wantY = C.UP + 0.25 * Math.sin(this.swayT * 1.7);
    let open = 0.12 + 0.1 * Math.sin(this.t * 2.4);
    if (this.fly) {
      const d = this.fly.to.x - this.headX;
      this.headX += clamp(d, -C.HEAD_V * dt, C.HEAD_V * dt);
      this.headY = damp(this.headY, this.fly.to.y, 5, dt);
      open = 0.55 + 0.45 * clamp(this.fly.k * 1.4, 0, 1);
    } else {
      this.headX = damp(this.headX, wantX, 2.2, dt); this.headY = damp(this.headY, wantY, 3, dt);
      if (this.mood > 0) open = this.happy ? 0.25 + 0.2 * Math.abs(Math.sin(this.t * 14)) : 0.05;   // she chews, or shuts her mouth and looks after it
    }
    if (this.endT != null) { this.headX = damp(this.headX, 0.3, 2, dt); this.headY = damp(this.headY, 1.75 + 0.2 * Math.sin((this.t - this.endT) * 5), 4, dt); open = 0.1; }
    const goal = this._goal || (this._goal = new THREE.Vector3());
    this.fig.goal = G.localToWorld(goal.set(this.headX, this.headY, -C.OUT));
    this.fig.mouth = damp(this.fig.mouth, open, 10, dt);
    this.fig.pose(dt, this.t);
    // ---- the piece in the air
    if (this.fly) {
      const F = this.fly;
      F.k = Math.min(1, F.k + dt / C.FLY_S);
      const k = F.k;
      this.slice.position.lerpVectors(F.from, F.to, k);
      this.slice.position.y += Math.sin(Math.PI * k) * 1.5;
      this.slice.rotation.set(k * 5, k * 3, k * 2);
      if (k >= 1) this._land();
    }
    this.splash.update(dt); this.crumbs.update(dt); this.hearts.update(dt);
    // ---- the end: she bows her thanks
    if (this.endT == null && this.left <= 0 && !this.fly && this.cool <= 0) { this.endT = this.t; this.sfx.great(); if (this.caught >= this.n * 0.5) this.hud.flash('good'); }
    if (this.endT != null && this.t - this.endT > 2.2) this.finish(0.15 + 0.85 * this.caught / this.n, { caught: this.caught, missed: this.missed, pieces: this.n });
  }

  // the pointer on the upright plane out by her head (the set's frame)
  _planePoint(nx, ny) {
    const cam = this.camera, ray = this._ray || (this._ray = new THREE.Raycaster());
    ray.setFromCamera({ x: nx, y: ny }, cam);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion()));
    const at = this.group.localToWorld(new THREE.Vector3(0, 0, -MATA.OUT));
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, at), hit = new THREE.Vector3();
    return ray.ray.intersectPlane(pl, hit) ? this.group.worldToLocal(hit) : null;
  }

  _throw() {
    const C = MATA;
    this.left--;
    const s = this.cake.userData.slices[this.left]; if (s) s.visible = false;
    this.hud.setCount(this.left);
    this.fly = { k: 0, from: new THREE.Vector3(0.25, 1.25, -0.2), to: new THREE.Vector3(this.aim, C.UP, -C.OUT) };
    this.slice.visible = true;
    this.sfx.swish();
  }

  _land() {
    const C = MATA, F = this.fly;
    this.fly = null; this.slice.visible = false; this.cool = C.PAUSE;
    // caught when her head has come to where the piece lands (her neck follows the head's place a blink behind)
    const d = Math.abs(this.headX - F.to.x);
    const at = this.group.localToWorld(F.to.clone());
    if (d <= C.CATCH_R) {
      this.caught++; this.happy = true; this.mood = 1.0;
      this.sfx.good(); this.sfx.pop();
      this.hud.popAt('Mums!', at, this.camera);
      this.crumbs.burst(F.to, 10, 1.2, 1.0);
      this.hearts.burst(F.to.clone().add(new THREE.Vector3(0, 0.5, 0)), 3, 0.5, 0.8);
    } else {
      this.missed++; this.happy = false; this.mood = 0.8;
      this.sfx.tone(300, 0.12, 'sine', 0.2, 0, 160); this.sfx.hiss(0.3, 1400, 0.8, 0.2, 0.25);
      this.hud.popAt('Plask!', at, this.camera, 'bad');
      this.splash.burst(new THREE.Vector3(F.to.x, this.waterY + 0.1, F.to.z), 12, 1.6, 2.2);
    }
  }

  // where a good player throws now (world): at her mouth, when it is where the ring can be; for the tests' finger
  botPoint() {
    if (this.fly || this.cool > 0 || this.left <= 0 || this.endT != null) return null;
    const m = this._mouth();
    return this.group.localToWorld(new THREE.Vector3(clamp(m.x, -MATA.REACH, MATA.REACH), MATA.UP, -MATA.OUT));
  }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.fly || this.cool > 0 || this.left <= 0 || this.endT != null) return s;
    if (kind === 'bra') {
      // the ring to where her head is, then throw
      const d = clamp(this.headX, -MATA.REACH, MATA.REACH) - this.aim;
      if (Math.abs(d) > 0.3) { if (d > 0) s.right = true; else s.left = true; s.x = Math.sign(d); }
      else s.pressed.add('Space');
    } else {
      // throws at once, wherever the ring happens to be, and wanders with it
      this._bt = (this._bt || 0) - dt;
      if (this._bt <= 0) { this._bt = 0.5 + this.rng() * 0.6; this._bd = this.rng() < 0.5 ? -1 : 1; s.pressed.add('Space'); }
      if (this._bd > 0) s.right = true; else s.left = true;
    }
    return s;
  }

  state() { return { left: this.left, caught: this.caught, missed: this.missed, aim: +this.aim.toFixed(2), head: +this.headX.toFixed(2), flying: !!this.fly, ended: this.endT != null }; }

  dispose() {
    // her figure back to the crossing (or away, if it was our own)
    if (this.fig) { this.fig.goal = null; this.fig.mouth = 0; if (this.own) this.fig.dispose(); else if (this.figHome) this.figHome.add(this.fig.root); }
  }
}
