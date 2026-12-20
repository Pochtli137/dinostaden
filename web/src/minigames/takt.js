// Takten (docs/kastellholmen.md): left, right, left, right, in time. A ring
// closes round the hand to use next; press when it touches. Three scenes:
//
//   flagga   hoist the naval ensign on Kastellet hand over hand: every pull in
//            time lifts it a bit, a ship glides past on the water and fires two
//            shots when it is up (quests/flaggkuppen.js, quests/larmet.js)
//   marsch   march in step with the guard over Kastellholmsbron: her boots
//            beside the guard's, seen from above (quests/flaggkuppen.js)
//   klocka   ring the pavilion's bell, ding to the left and dong to the right,
//            so that everybody goes indoors (quests/larmet.js)
//
// Easy (Kim: "det ska inte vara svårt"): the window is wide, a beat missed is
// only a beat missed, the tempo is calm, and the thing still gets done (the
// flag reaches the top at the end whatever happens).
//
// Controls: ← and → (A and D), or the two big buttons, or a tap on the left
// or right half of the screen.
//
// What a quest sets (its spot's `game`): variant, beats, bpm0 and bpm1 (the
// tempo from the first beat to the last), ship (flagga: a ship glides past).
//
// Score: each beat 1 within PERFECT s, 0.6 within OK s, else 0; the game's
// score is 0.15 + 0.85 x the mean. Stars at 0.25, 0.55 and 0.85.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Puffs, blankInput, clamp, damp } from './kit.js';
import { FlagPole, KASTELL, buildCorvette } from '../kastellholmen.js';

export const DEFAULTS = {
  flagga: { variant: 'flagga', beats: 18, bpm0: 60, bpm1: 80, ship: true },
  marsch: { variant: 'marsch', beats: 22, bpm0: 76, bpm1: 92, step: 0.62 },
  klocka: { variant: 'klocka', beats: 14, bpm0: 56, bpm1: 64 },
};
const PERFECT = 0.13, OK = 0.27, LEAD = 0.9, LATE = 0.3, START = 2.0;
const param = (k) => (typeof location !== 'undefined' ? new URLSearchParams(location.search).get(k) : null);
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.8, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide });
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

export default class Takt extends MiniGame {
  static id = 'takt';

  async build() {
    const ctx = this.ctx, G = this.group;
    const given = (ctx.spot && ctx.spot.game) || {};
    const v = given.variant || param('variant') || 'flagga';
    this.cfg = { ...(DEFAULTS[v] || DEFAULTS.flagga), ...given };
    this.v = this.cfg.variant;
    this.thresholds = [0.25, 0.55, 0.85];
    const n = this.cfg.beats;
    this.beats = [];
    let t = START;
    for (let i = 0; i < n; i++) { this.beats.push({ t, side: i % 2, q: null }); t += 60 / (this.cfg.bpm0 + (this.cfg.bpm1 - this.cfg.bpm0) * (i / Math.max(1, n - 1))); }
    this.endT = t + 0.4;
    this.mt = 0; this.hits = 0; this.misses = 0; this.good = 0; this.phase = 'play'; this.pt = 0;
    this.puffs = new Puffs(G, { n: 80, size: 0.9, color: 0xe8e4da, opacity: 0.7, rise: 1.4, life: 2.4 });
    this['_' + this.v]();
    // the two hands as big buttons, a closing ring on each
    const key = (k) => `<div style="width:100%;height:100%;display:grid;place-items:center">${ICON.key(k)}</div>`;
    this.btnL = this.hud.button('L', key('←'), { left: '6%', bottom: '7%', size: 'min(24vw, 170px)' });
    this.btnR = this.hud.button('R', key('→'), { right: '6%', bottom: '7%', size: 'min(24vw, 170px)' });
    this.btnL.dataset.id = 'L'; this.btnR.dataset.id = 'R';
    this.rings = [this.btnL, this.btnR].map((b) => {
      const r = document.createElement('div');
      r.style.cssText = 'position:absolute;inset:-6px;border-radius:50%;border:7px solid #ffd36a;opacity:0;pointer-events:none;box-shadow:0 0 18px rgba(255,211,106,.6)';
      b.appendChild(r); return r;
    });
    this.hud.timer(1);
    this.hud.hint([ICON.key('←'), ICON.key('→')], 'tap');
    this.sfx.pop();
  }

  // ---------------------------------------------------------------- the flag
  _flagga() {
    const G = this.group, K = KASTELL;
    const kast = this.ctx.side && this.ctx.side.c && this.ctx.side.c.kastell;
    this.kast = kast || null;
    let top;
    if (kast && !this.full) {
      // the real pole on the tower: the camera hangs by the roof, the water behind
      top = kast.flag.position.y;
      this.pole = kast.pole;
    } else {
      top = 6;
      this.pole = new FlagPole(); this.pole.group.position.set(0, top, 0); G.add(this.pole.group);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, top, 16), M('#c9594a')); roof.position.y = top / 2; G.add(roof);
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), M('#2f6f86', { r: 0.4 })); sea.rotation.x = -Math.PI / 2; sea.position.y = -8; G.add(sea);
      this.scene.background = new THREE.Color(0xa9cfe6);
    }
    this.pole.set(0);
    this.k = 0;
    // the halyard: a rope beside the pole that runs when she pulls
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, K.POLE_M, 6), M('#e8dcc0'));
    this.rope.position.set(-0.22, top + K.POLE_M / 2, 0.1); G.add(this.rope);
    this.knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), M('#b0302a')); G.add(this.knot);
    this.top = top;
    this.camP = new THREE.Vector3(-2.2, top + 3.2, 9.5); this.camT = new THREE.Vector3(1.4, top + 5.6, 0); this.fov = 52;
    // the ship that glides past, far out on the water, and salutes at the end
    if (this.cfg.ship) {
      this.ship = buildCorvette();
      const y = (this.full ? -8 : K.WATER_Y) - 0.6;
      this.ship.position.set(-150, y, -150); this.ship.scale.setScalar(1.25);
      G.add(this.ship);
      this.shipY = y;
    }
  }
  // ---------------------------------------------------------------- the march over the bridge
  _marsch() {
    const G = this.group;
    const plank = M('#8d8f92', { r: 0.9 }), rail = M('#3d4a44', { r: 0.6 });
    if (this.full) { G.add(box(8, 0.2, 80, plank, 0, -0.1, -30)); for (const sx of [-4, 4]) G.add(box(0.14, 1.0, 80, rail, sx, 0.5, -30)); this.scene.background = new THREE.Color(0x6e96ad); }
    // two pairs of boots: the guard's (black) and hers (white with pink soles), a step forward on each beat
    const boot = (c, sole) => { const g = new THREE.Group(); g.add(box(0.13, 0.1, 0.3, M(c, { r: 0.5 }), 0, 0.07, 0), box(0.135, 0.03, 0.31, M(sole), 0, 0.015, 0)); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g; };
    this.walkers = [{ x: -0.55, c: '#1b1d1f', s: '#0c0d0e', her: false }, { x: 0.55, c: '#f4f1ea', s: '#ff7d9c', her: true }].map((w) => {
      const L = boot(w.c, w.s), R = boot(w.c, w.s);
      L.position.set(w.x - 0.13, 0, 0); R.position.set(w.x + 0.13, 0, 0);
      G.add(L, R);
      return { ...w, feet: [L, R], z: [0, 0], lift: [0, 0] };
    });
    // the guard's cap seen from above, and her hair, so that it is plain who is who
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 16), M('#1d3557')); cap.position.set(-0.55, 1.75, 0.1); G.add(cap); this.cap = cap;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), M('#e7c98a')); hair.position.set(0.55, 1.55, 0.1); G.add(hair); this.hair = hair;
    this.step = this.cfg.step || 0.62; this.walked = 0;   // m a foot goes each time it steps (a quest may set it: sido/quests/flaggkuppen.js)
    this.camP = new THREE.Vector3(1.1, 3.3, 2.3); this.camT = new THREE.Vector3(0, 0.3, -1.3); this.fov = 46;
  }
  // ---------------------------------------------------------------- the bell
  _klocka() {
    const G = this.group;
    const wood = M('#6b4f35'), brass = M('#c9a23a', { r: 0.35, m: 0.8 });
    G.add(box(0.16, 3.2, 0.16, wood, -0.9, 1.6, 0), box(0.16, 3.2, 0.16, wood, 0.9, 1.6, 0), box(2.2, 0.16, 0.2, wood, 0, 3.2, 0));
    this.bell = new THREE.Group(); this.bell.position.set(0, 3.1, 0);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 0.62, 18, 1, true), brass); b.position.y = -0.42; b.material.side = THREE.DoubleSide;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), brass); crown.position.y = -0.12;
    const clap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M('#3b2a1d')); clap.position.y = -0.72;
    this.bell.add(b, crown, clap);
    G.add(this.bell);
    this.swing = 0; this.swingV = 0;
    if (this.full) { const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), M('#7d8f5a', { r: 1 })); ground.rotation.x = -Math.PI / 2; G.add(ground); this.scene.background = new THREE.Color(0xa9cfe6); }
    this.camP = new THREE.Vector3(0.8, 2.3, 4.6); this.camT = new THREE.Vector3(0, 2.5, 0); this.fov = 48;
  }

  tick(dt, inp) {
    this.pt += dt; this.mt += dt;
    this.cam(this.camP, this.camT, this.t < 0.05 ? 0 : 3, dt, this.fov);
    this.puffs.update(dt);
    // presses: the keys, the buttons, or a tap on a half of the screen
    if (this.phase === 'play') {
      if (inp.leftPressed || inp.buttonsPressed.has('L')) this._press(0);
      if (inp.rightPressed || inp.buttonsPressed.has('R')) this._press(1);
      if (inp.pointer.pressed) this._press(inp.pointer.x < 0 ? 0 : 1);
      for (const b of this.beats) if (b.q == null && this.mt > b.t + LATE) { b.q = 0; this.misses++; this._beat(b, 0); }
    }
    // the metronome's tick and the rings
    for (const b of this.beats) if (!b.ticked && this.mt >= b.t) { b.ticked = true; this.sfx.tone(b.side ? 880 : 660, 0.05, 'sine', 0.06); }
    const next = [null, null];
    for (const b of this.beats) if (b.q == null && next[b.side] == null) next[b.side] = b;
    for (let s = 0; s < 2; s++) {
      const b = next[s], r = this.rings[s], btn = s ? this.btnR : this.btnL;
      const u = b ? (b.t - this.mt) / LEAD : 9;
      if (b && u < 1 && u > -0.3 && this.phase === 'play') { const k = Math.max(0, u); r.style.opacity = String(Math.min(1, (1 - k) * 2)); r.style.transform = `scale(${1 + k * 1.3})`; btn.classList.toggle('cue', Math.abs(u) * LEAD < OK); }
      else { r.style.opacity = '0'; btn.classList.remove('cue'); }
    }
    const done = this.beats.filter((b) => b.q != null).length;
    this.hud.timer(1 - done / this.beats.length);
    this['_tick_' + this.v](dt);
    if (this.phase === 'play' && this.mt > this.endT) {
      this.phase = 'end'; this.pt = 0;
      this.hud.clearButtons(); this.hud.hideHint();
      this.scoreNow = this.beats.reduce((a, b) => a + (b.q || 0), 0) / this.beats.length;
      this._finale();
    }
    if (this.phase === 'end' && this.pt > (this.v === 'flagga' && this.cfg.ship ? 3.4 : 1.8)) this.finish(0.15 + 0.85 * this.scoreNow, { hits: this.hits, misses: this.misses, of: this.beats.length, variant: this.v });
  }

  _press(side) {
    this.hud.hideHint();
    let best = null, bd = 1e9;
    for (const b of this.beats) { if (b.q != null) continue; const d = Math.abs(b.t - this.mt); if (d < bd) { bd = d; best = b; } }
    if (!best || bd > 0.45) { this.sfx.tick(); return; }                          // nothing near: a stray press
    if (best.side !== side || bd > OK) { best.q = 0; this.misses++; this._beat(best, 0); return; }
    best.q = bd <= PERFECT ? 1 : 0.6;
    this.hits++;
    this._beat(best, best.q);
  }

  // what the scene does on a beat (q 0: missed)
  _beat(b, q) {
    if (q > 0) { this.good++; if (q >= 1) this.sfx.good(); else this.sfx.pop(); } else { this.sfx.bad(); this.hud.flash('bad'); }
    if (this.v === 'flagga') {
      this.pull = q > 0 ? 1 : 0.25;
    } else if (this.v === 'marsch') {
      // both step: the guard always, she with him when she was in time (else her foot lands late and short)
      for (const w of this.walkers) { const f = b.side; w.z[f] -= (w.her && q <= 0 ? 0.35 : 1) * this.step * 2; w.lift[f] = 1; }
      this.walked++;
      if (q <= 0) this.hud.pop('Otakt!', innerWidth / 2, innerHeight * 0.4, 'bad');
    } else if (this.v === 'klocka') {
      this.swingV += (b.side ? 1 : -1) * (q > 0 ? 3.2 : 1.0);
      if (q > 0) { this.sfx.tone(b.side ? 523 : 659, 1.2, 'sine', 0.3); this.sfx.tone(b.side ? 1046 : 1318, 0.7, 'sine', 0.12, 0.01); }
    }
  }

  _tick_flagga(dt) {
    // the flag climbs with the good pulls, and reaches the top at the end whatever happened
    const want = this.phase === 'end' ? 1 : clamp(this.good / (this.beats.length * 0.9), 0, 0.97);
    this.k = damp(this.k, want, this.phase === 'end' ? 2.5 : 5, dt);
    this.pole.set(this.k);
    if (this.pole !== (this.kast && this.kast.pole)) this.pole.wave(this.t);
    this.pull = Math.max(0, (this.pull || 0) - dt * 3);
    this.ropeY = (this.ropeY || 0) + (this.pull || 0) * dt * 2.2;
    this.knot.position.set(-0.22, this.top + 1.0 + ((this.ropeY * 1.0) % (KASTELL.POLE_M - 1.4)), 0.1);
    if (this.ship) {
      // she glides past from the right to the left over the whole song
      const u = clamp(this.mt / (this.endT + 2.5), 0, 1.2);
      this.ship.position.x = -150 + 300 * u; this.ship.position.z = -150 + 14 * Math.sin(u * 2);
      this.ship.position.y = this.shipY + 0.25 * Math.sin(this.t * 0.9);
      if (this.phase === 'end') for (const at of [0.5, 1.5]) {
        if (this.pt >= at && !(this['_shot' + at])) {
          this['_shot' + at] = true;
          const p = this.ship.position.clone().add(new THREE.Vector3(22, 6, 0));
          this.puffs.burst(p, 16, 5, 2.5, { s: 3.5 });
          this.sfx.thump(); this.sfx.tone(60, 0.8, 'sawtooth', 0.45, 0, 28); this.sfx.hiss(1.0, 420, 0.5, 0.4, 0, 100);
          this.hud.pop('PANG!', innerWidth * (0.42 + 0.12 * at), innerHeight * 0.35);
        }
      }
    }
  }
  _tick_marsch(dt) {
    // the feet come down, the bridge goes by under them (the camera goes with the two)
    let front = 0;
    for (const w of this.walkers) for (let f = 0; f < 2; f++) {
      w.lift[f] = Math.max(0, w.lift[f] - dt * 4);
      const foot = w.feet[f];
      foot.position.z = damp(foot.position.z, w.z[f], 12, dt);
      foot.position.y = Math.sin(Math.PI * w.lift[f]) * 0.12;
      front = Math.min(front, foot.position.z);
    }
    const mid = (this.walkers[0].feet[0].position.z + this.walkers[0].feet[1].position.z) / 2;
    this.cap.position.z = damp(this.cap.position.z, mid - 0.05, 8, dt);
    const her = this.walkers[1], hm = (her.feet[0].position.z + her.feet[1].position.z) / 2;
    this.hair.position.z = damp(this.hair.position.z, hm - 0.05, 8, dt);
    this.camP.z = damp(this.camP.z, mid + 2.3, 4, dt); this.camT.z = damp(this.camT.z, mid - 1.3, 4, dt);
  }
  _tick_klocka(dt) {
    // the bell swings and settles
    this.swingV += -this.swing * 9 * dt; this.swingV *= Math.exp(-0.9 * dt);
    this.swing += this.swingV * dt;
    this.bell.rotation.z = clamp(this.swing, -0.9, 0.9);
  }

  _finale() {
    if (this.scoreNow > 0.5) { this.sfx.great(); this.hud.flash('good'); }
    if (this.v === 'flagga') { if (this.kast) this.kast.setFlag(1); }
    if (this.v === 'klocka') this.hud.pop('Alla in!', innerWidth / 2, innerHeight * 0.35);
    if (this.v === 'marsch') this.hud.pop('Givakt!', innerWidth / 2, innerHeight * 0.35);
  }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase !== 'play') return s;
    if (kind === 'bra') {
      // the hand of the next beat, as it falls
      const b = this.beats.find((q) => q.q == null);
      if (b && this.mt >= b.t - 0.02) { if (b.side) s.rightPressed = true; else s.leftPressed = true; s.pressed.add(b.side ? 'ArrowRight' : 'ArrowLeft'); }
    } else {
      // any hand, any time
      this._bt = (this._bt ?? 1.5) - dt;
      if (this._bt <= 0) { this._bt = 0.35 + this.rng() * 0.75; const r = this.rng() < 0.5; if (r) s.rightPressed = true; else s.leftPressed = true; s.pressed.add(r ? 'ArrowRight' : 'ArrowLeft'); }
    }
    return s;
  }

  state() { const done = this.beats.filter((b) => b.q != null).length; return { variant: this.v, beat: done, beats: this.beats.length, hits: this.hits, misses: this.misses, phase: this.phase, k: this.k != null ? +this.k.toFixed(2) : null }; }

  dispose() {
    this.hud.timer(null);
    // the real flag stays where the quest wants it (flaggkuppen.js sets it after the game)
  }
}
