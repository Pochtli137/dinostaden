// Paketet, for Nora the courier in Mårten Trotzigs gränd (sido/quests/trotzig.js):
// the narrowest lane in Stockholm, 90 cm at its narrowest. Three parcels on
// a little trolley; turn each one so it fits through the gap, then push.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): there is no clock and
// no way to lose a parcel. A push that does not fit only bumps against the
// walls and rolls back ("Bonk!"); the frame in the gap glows green as soon
// as the parcel fits; after a few seconds the button that helps glows too.
//
// Controls: ← → (A D) or the round button with the arrow round it: spin the
// parcel a quarter turn (about the up axis). ↑ ↓ (W S) or the button with
// the arrow over it: tip it onto its side (about the lane's axis). Space,
// Enter or the big hand: push.
//
// The set's frame (trotzig.js places().game): origin on the lane's middle
// line a little above the gap, local -z down the lane (where the trolley
// goes), local +z back up towards Prästgatan. The two plastered corners that
// make the 90 cm gap are the game's own, only while it plays: the lane in
// the game's city is wider than the real one.
//
// Score per parcel: 1 without a bump, 0.6 after one, 0.35 after more; the
// game's score 0.15 + 0.85 x the mean. Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, blankInput, clamp, damp, pbr } from './kit.js';

const GAP = 0.9;              // m, the lane at its narrowest (sv.wikipedia.org/wiki/Mårten_Trotzigs_gränd)
const FIT = 0.84;             // m, what fits through it on the trolley
const GAP_Z = -1.3;           // the gap's middle, set-local
const START_Z = 1.1;          // the trolley waits here
const PUSH_V = 2.2, BACK_V = 2.6;
const CUE_AFTER = 5;          // s before the helping button glows
const PACKS = [
  // size [across, up, along] as it comes, in metres; what it is, and what the label says
  { size: [1.5, 0.42, 0.42], color: '#c9a06a', label: 'LAMPA' },
  { size: [1.2, 0.95, 0.12], color: '#d8b27a', label: 'TAVLA' },
  { size: [1.1, 0.5, 0.98], color: '#b88a55', label: 'SKÅP' },
];

const BTN = {
  spin: '<svg viewBox="0 0 100 100"><ellipse cx="50" cy="58" rx="34" ry="14" fill="none" stroke="#fff8ea" stroke-width="9"/><path d="M70 30 L86 52 L60 56 Z" fill="#fff8ea"/><rect x="36" y="24" width="28" height="30" rx="3" fill="#c9a06a" stroke="#5b4636" stroke-width="4"/></svg>',
  tip: '<svg viewBox="0 0 100 100"><path d="M24 70 A30 30 0 0 1 72 30" fill="none" stroke="#fff8ea" stroke-width="9" stroke-linecap="round"/><path d="M62 18 L84 30 L64 44 Z" fill="#fff8ea"/><rect x="40" y="52" width="40" height="20" rx="3" fill="#c9a06a" stroke="#5b4636" stroke-width="4"/></svg>',
  push: '<svg viewBox="0 0 100 100"><path d="M50 84 L50 26 M30 44 L50 22 L70 44" fill="none" stroke="#fff8ea" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const parcelIcon = (on) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect x="14" y="24" width="72" height="56" rx="5" fill="${on ? '#c9a06a' : 'none'}" stroke="${on ? '#6b4a2a' : '#fff8ea'}" stroke-width="6" ${on ? '' : 'stroke-dasharray="9 7"'}/>${on ? '<rect x="44" y="24" width="12" height="56" fill="#e9d9b0"/>' : ''}</svg>`;

// a word painted on a plane (the label, the tape's "90 cm")
function wordTex(text, { w = 256, h = 96, bg = null, fg = '#3b2a1d', font = 'bold 56px Avenir Next, Avenir, Arial' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// a cardboard parcel w x h x d with tape and a label on the side that faces back up the lane
function parcel(p) {
  const g = new THREE.Group();
  const [w, h, d] = p.size;
  const card = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.92 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), card));
  const tape = new THREE.MeshStandardMaterial({ color: '#e9d9b0', roughness: 0.6 });
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, Math.min(0.08, h * 0.3), d + 0.004), tape); g.add(t1);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.08, w * 0.3), h + 0.004, d + 0.004), tape); g.add(t2);
  // the label on both big faces
  const lw = Math.min(w, h) > 0.3 ? Math.min(0.5, w * 0.6) : Math.min(0.5, Math.max(w, h) * 0.5);
  const lab = new THREE.MeshStandardMaterial({ map: wordTex(p.label, { bg: '#fbf6ea' }), roughness: 0.7 });
  const big = [[w, h, d, 'z'], [d, h, w, 'x'], [w, d, h, 'y']].sort((a, b) => b[0] * b[1] - a[0] * a[1])[0];
  for (const s of [1, -1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(lw, lw * 0.375), lab);
    if (big[3] === 'z') { m.position.set(w * 0.2, h * 0.15, s * (d / 2 + 0.003)); if (s < 0) m.rotation.y = Math.PI; }
    else if (big[3] === 'x') { m.position.set(s * (w / 2 + 0.003), h * 0.15, 0); m.rotation.y = s * Math.PI / 2; }
    else { m.position.set(0, s * (h / 2 + 0.003), 0); m.rotation.x = -s * Math.PI / 2; }
    g.add(m);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// the trolley: a flat board on four small wheels, top at 0.14 m
function trolley() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#7b5532', roughness: 0.85 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.5), wood); board.position.y = 0.12; g.add(board);
  const rub = new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.6 });
  for (const x of [-0.25, 0.25]) for (const z of [-0.19, 0.19]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), rub);
    wh.rotation.z = Math.PI / 2; wh.position.set(x, 0.05, z); g.add(wh);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: '#c8342c', roughness: 0.5 }));
  handle.position.set(0, 0.14, 0.25); handle.rotation.x = -0.4; g.add(handle);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// the box's extent along x, y, z for an orientation (rounded to quarter turns)
function extents(size, q) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
  const h = size.map((s) => s / 2);
  // column-major: R[i][j] = m[j * 4 + i]
  const e = [0, 1, 2].map((i) => 2 * (Math.abs(m[i]) * h[0] + Math.abs(m[4 + i]) * h[1] + Math.abs(m[8 + i]) * h[2]));
  return { w: e[0], h: e[1], d: e[2] };
}
function snapQ(q) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const e = m.elements;
  for (let i = 0; i < 16; i++) e[i] = Math.round(e[i]);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
const QY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const QZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);

export default class Paketet extends MiniGame {
  static id = 'paketet';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.2, 0.5, 0.8];
    this.nora = ctx.npcs ? ctx.npcs.get('Nora') : null;
    // her parcels on Prästgatan are on the trolley now (back on the street if the game is left unfinished)
    this.pile = ctx.side && ctx.side.active ? ctx.side.active.q._set : null;
    if (this.pile) this.pile.visible = false;
    // the two plastered corners that make the gap
    const plaster = pbr('white_stucco', [1, 2], { color: 0xefe3cf });
    for (const s of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.7, 4.2, 0.6), plaster);
      wall.position.set(s * (GAP / 2 + 0.85), 2.1, GAP_Z);
      wall.castShadow = true; wall.receiveShadow = true;
      G.add(wall);
      // a darker plinth at the foot
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.35, 0.62), new THREE.MeshStandardMaterial({ color: '#6d6157', roughness: 0.95 }));
      foot.position.set(s * (GAP / 2 + 0.85), 0.175, GAP_Z); G.add(foot);
    }
    // the frame in the gap: white while the parcel does not fit, green when it does
    this.frameMat = new THREE.MeshBasicMaterial({ color: 0xfff8ea, transparent: true, opacity: 0.85, depthWrite: false });
    const fr = new THREE.Group();
    const bar = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), this.frameMat); m.position.set(x, y, 0); fr.add(m); };
    bar(0.03, 2.2, -GAP / 2 + 0.02, 1.1); bar(0.03, 2.2, GAP / 2 - 0.02, 1.1); bar(GAP - 0.04, 0.03, 0, 0.03);
    fr.position.set(0, 0, GAP_Z + 0.31);
    G.add(fr); this.frame = fr;
    // the tape measure across the gap, with "90 cm"
    const tape = new THREE.Mesh(new THREE.BoxGeometry(GAP, 0.05, 0.01), new THREE.MeshStandardMaterial({ color: '#f2c81c', roughness: 0.5 }));
    tape.position.set(0, 2.05, GAP_Z + 0.32); G.add(tape);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshBasicMaterial({ map: wordTex('90 cm', { bg: '#f2c81c', fg: '#2a1d10' }), transparent: true }));
    lab.position.set(0, 2.27, GAP_Z + 0.33); G.add(lab);
    // the trolley and the parcels
    this.cart = trolley(); G.add(this.cart);
    this.k = 0; this.bumps = 0; this.per = []; this.turns = 0;
    this.cz = START_Z;
    this._next(true);
    // Nora waits on the other side of the gap
    if (this.nora) {
      const p = this.W(0.15, 0, GAP_Z - 2.2);
      const f = this.W(0, 0, START_Z);
      this.nora.walk = null;
      this.nora.place(p.x, p.z, ((Math.atan2(f.x - p.x, -(f.z - p.z)) * 180 / Math.PI) + 360) % 360);
      this.nora.pose('idle'); this.nora.look = { x: f.x, z: f.z, y: 0.8 }; this.nora.calling = false; this.nora.model.visible = true;
    }
    // the screen
    this.hud.count(PACKS.length, parcelIcon);
    this.bSpin = this.hud.button('spin', BTN.spin, { left: '4vw', bottom: '5vh', size: 130 });
    this.bTip = this.hud.button('tip', BTN.tip, { left: 'calc(4vw + 150px)', bottom: '5vh', size: 130 });
    this.bPush = this.hud.button('push', BTN.push, { right: '4vw', bottom: '5vh', size: 150 });
    this.hud.hint([ICON.key('←'), ICON.key('↑'), ICON.key('Mellanslag', 230)], 'tap');
    this.sfx.pop();
  }

  _next(first = false) {
    if (this.box) { this.group.remove(this.box); this.box = null; }
    const p = PACKS[this.k];
    if (!p) return;
    this.pack = p;
    this.box = parcel(p);
    this.qT = new THREE.Quaternion();
    this.box.quaternion.copy(this.qT);
    this.group.add(this.box);
    this.cz = START_Z; this.phase = 'ready'; this.st = 0; this.tries = 0; this.hinted = 0;
    if (!first) this.sfx.pop();
  }

  get ext() { return extents(this.pack.size, this.qT); }
  get fits() { return this.ext.w <= FIT; }
  // which turn would make it fit: 'spin', 'tip' or null (it fits, or neither does on its own)
  get helper() {
    if (this.fits) return null;
    const s = snapQ(QY.clone().multiply(this.qT)), t = snapQ(QZ.clone().multiply(this.qT));
    if (extents(this.pack.size, s).w <= FIT) return 'spin';
    if (extents(this.pack.size, t).w <= FIT) return 'tip';
    return 'spin';
  }

  _turn(kind, dir = 1) {
    const q = kind === 'spin' ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dir * Math.PI / 2) : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), dir * Math.PI / 2);
    this.qT = snapQ(q.multiply(this.qT));
    this.turns++;
    this.sfx.swish();
    this.st = 0;
    this.hud.hideHint();
    if (this.fits) this.sfx.tick();
  }

  tick(dt, inp) {
    this.st += dt;
    const B = inp.buttonsPressed;
    if (this.phase === 'ready') {
      if (inp.leftPressed || B.has('spin')) this._turn('spin', 1);
      else if (inp.rightPressed) this._turn('spin', -1);
      else if (inp.upPressed || B.has('tip')) this._turn('tip', 1);
      else if (inp.downPressed) this._turn('tip', -1);
      else if ((inp.actPressed && !inp.pointer.pressed) || B.has('push') || inp.pressed.has('KeyE')) { this.phase = 'push'; this.st = 0; this.tries++; this.hud.hideHint(); this.sfx.pop(); }
    } else if (this.phase === 'push') {
      const e = this.ext;
      if (this.fits) {
        this.cz -= PUSH_V * dt;
        if (this.cz < GAP_Z - 1.4) { this.phase = 'handed'; this.st = 0; this._handed(); }
      } else {
        const stop = GAP_Z + 0.3 + e.d / 2 + 0.01;
        this.cz = Math.max(stop, this.cz - PUSH_V * dt);
        if (this.cz <= stop) { this.phase = 'bonk'; this.st = 0; this._bonk(); }
      }
    } else if (this.phase === 'bonk') {
      if (this.st > 0.35) this.cz = Math.min(START_Z, this.cz + BACK_V * dt);
      if (this.cz >= START_Z) { this.phase = 'ready'; this.st = 0; }
    } else if (this.phase === 'handed') {
      if (this.st > 1.0) {
        this.k++;
        this.hud.setCount(this.k);
        if (this.k >= PACKS.length) { this._end(); return; }
        this._next();
      }
    }
    // the parcel on the trolley, turning to its orientation
    this.box.quaternion.slerp(this.qT, 1 - Math.exp(-14 * dt));
    const lifted = extents(this.pack.size, this.box.quaternion);
    this.cart.position.set(0, 0, this.cz);
    if (this.phase === 'handed') {
      // Nora takes it: it rises a little and goes to her side
      const k = clamp(this.st / 0.8, 0, 1);
      this.box.position.set(0.15 * k, 0.14 + lifted.h / 2 + k * 0.5, this.cz - k * 0.4);
      this.box.scale.setScalar(1 - k * 0.15);
    } else {
      this.box.position.set(0, 0.14 + lifted.h / 2 + (this.phase === 'bonk' && this.st < 0.25 ? Math.sin(this.st * 40) * 0.02 : 0), this.cz);
      this.box.scale.setScalar(1);
    }
    // the frame: green when it fits
    const fit = this.fits;
    this.frameMat.color.set(fit ? 0x8ee06a : 0xfff8ea);
    this.frameMat.opacity = fit ? 0.95 : 0.55 + 0.3 * Math.abs(Math.sin(this.t * 2));
    // the buttons: the one that helps glows after a while; push glows when it fits
    const cue = this.phase === 'ready' ? (fit ? 'push' : (this.st > CUE_AFTER || this.tries > 0 ? this.helper : null)) : null;
    this.bSpin.classList.toggle('cue', cue === 'spin');
    this.bTip.classList.toggle('cue', cue === 'tip');
    this.bPush.classList.toggle('cue', cue === 'push');
    if (cue && cue !== 'push' && this.hinted !== this.k + 1 && this.st > CUE_AFTER) {
      this.hinted = this.k + 1;
      this.hud.hint(cue === 'spin' ? [ICON.key('←'), ICON.key('→')] : [ICON.key('↑'), ICON.key('↓')], 'tap');
    }
    // the camera behind the trolley, up the lane, the gap ahead
    const fwd = this.phase === 'push' || this.phase === 'handed' ? Math.min(1.2, (START_Z - this.cz) * 0.4) : 0;
    this.cam(this._onGround(new THREE.Vector3(0.5, 1.5, START_Z + 2.3 - fwd)), this._onGround(new THREE.Vector3(0, 0.55, START_Z - 1.4 - fwd)), this.t < 0.05 ? 0 : 3, dt, 55);
  }

  _bonk() {
    this.bumps++;
    this.sfx.thump(); this.hud.flash('bad');
    this.hud.popAt('Bonk!', this.W(0, 1.6, GAP_Z + 0.5), this.camera, 'bad');
    if (this.nora) this.nora.gesture('no');
  }

  _handed() {
    const b = this.tries - 1;
    this.per.push(b <= 0 ? 1 : b === 1 ? 0.6 : 0.35);
    this.sfx.good(); this.hud.flash('good');
    this.hud.popAt(ICON.check(), this.W(0, 1.8, GAP_Z - 0.8), this.camera);
    if (this.nora) this.nora.gesture('nod');
  }

  _end() {
    const mean = this.per.reduce((a, b) => a + b, 0) / Math.max(1, this.per.length);
    this.finish(0.15 + 0.85 * mean, { parcels: this.k, bumps: this.bumps, turns: this.turns, per: this.per, t: +this.t.toFixed(1) });
  }

  // The hills (terrain.js): at render the camera is lifted by the ground under her, and the set by the
  // ground under each vertex. A set-local camera point lifted by its own ground keeps the camera over the set.
  _onGround(v) { const L = this.ctx.side && this.ctx.side.c.lift; if (!L) return v; const w = this.W(v.x, 0, v.z); v.y += L(w.x, w.z); return v; }

  botInput(kind) {
    const s = blankInput();
    if (this.phase !== 'ready' || this.st < 0.6) return s;
    if (kind === 'bra') {
      if (this.fits) s.actPressed = true;
      else if (this.helper === 'tip') s.upPressed = true;
      else s.leftPressed = true;
    } else {
      const r = this.rng();
      if (r < 0.4) s.actPressed = true; else if (r < 0.7) s.leftPressed = true; else s.upPressed = true;
    }
    return s;
  }

  dispose() {
    if (this.nora) this.nora.look = null;
    if (this.pile && this.k < PACKS.length) this.pile.visible = true;
  }
}
