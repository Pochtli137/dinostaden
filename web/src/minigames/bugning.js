// Bugning, for the king on Yttre borggården (sido/quests/kungen.js): the boy
// bows, the girl curtsies, the French way. Hold the key (or the big button,
// or a finger anywhere) and she goes down; let go when the marker is in the
// gold band and she comes up again. Three greetings. The king answers each
// with a nod or a bow of his own.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): a greeting let go too
// early does not count and she just tries again, too deep is still a
// greeting, there is no clock, and three stars do not need three perfect ones.
//
// In the world, with the heroine herself (ctx.hero, the clips 'bow' and
// 'curtsy' from assets/anims/side_<girl15|boy15>.glb, their time held by
// the depth) and the king (ctx.npcs.get('Kungen')). The set's frame: origin
// between them, local -z towards the king (kungen.js places()).
//
// Score: each greeting 1 in the band, 0.6 a little short or deep, 0.5 held
// right down; the mean of three. Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, blankInput, clamp } from './kit.js';

const DOWN_S = 1.5;          // s held from standing to the deepest point
const UP_S = 0.55;           // s back up
const BAND = [0.58, 0.9];    // the gold band of the depth
const TOO_SHORT = 0.25;      // let go before this: not a greeting yet, try again
const DEEPEST = 1.12;        // held to here: she comes up by herself
const N = 3;

const CSS = `
.bg-meter { position: absolute; right: max(4vw, 24px); top: 18vh; width: 46px; height: 46vh; border-radius: 26px; background: rgba(40,26,14,.5); border: 3px solid rgba(255,248,234,.5); overflow: hidden; }
.bg-meter .band { position: absolute; left: 0; right: 0; background: linear-gradient(#ffe27a, #e9a23b); opacity: .85; }
.bg-meter .fill { position: absolute; left: 0; right: 0; top: 0; background: rgba(255,248,234,.35); }
.bg-meter .mark { position: absolute; left: -4px; right: -4px; height: 6px; border-radius: 3px; background: #fff; box-shadow: 0 0 8px rgba(0,0,0,.5); }
.bg-meter .star { position: absolute; left: 8px; width: 30px; height: 30px; }
.bg-count { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; }
.bg-count i { width: 44px; height: 44px; display: block; border-radius: 50%; border: 3px solid rgba(255,248,234,.5); background: rgba(40,26,14,.4); }
.bg-count i.on { background: #ffd36a; border-color: #fff; }
`;

export default class Bugning extends MiniGame {
  static id = 'bugning';

  async build() {
    const ctx = this.ctx;
    this.thresholds = [0.2, 0.5, 0.8];
    this.hero = ctx.hero || null;
    this.king = ctx.npcs ? ctx.npcs.get('Kungen') : null;
    this.clip = this.hero && this.hero.kind === 'kille' ? 'bow' : 'curtsy';
    this.depth = 0; this.state = 'ready'; this.st = 0;
    this.qs = []; this.tries = 0;
    this.gap = (ctx.spot && ctx.spot.gap) || 1.8;
    if (this.king) { this.king.look = this.hero; this.king.calling = false; this.king.pose('idle'); }
    if (this.hero) { this.hero.model.visible = true; }
    // the screen: the meter on the right, the greetings at the top, how to play
    const st = document.createElement('style'); st.textContent = CSS; this.hud.el.appendChild(st);
    this.meter = document.createElement('div'); this.meter.className = 'bg-meter';
    this.meter.innerHTML = `<div class="fill"></div><div class="band"></div><div class="star">${ICON.star(true)}</div><div class="mark"></div>`;
    this.hud.el.appendChild(this.meter);
    const band = this.meter.querySelector('.band');
    band.style.top = (BAND[0] / DEEPEST * 100) + '%'; band.style.height = ((BAND[1] - BAND[0]) / DEEPEST * 100) + '%';
    this.meter.querySelector('.star').style.top = (((BAND[0] + BAND[1]) / 2) / DEEPEST * 100) + '%';
    this.meter.querySelector('.star').style.transform = 'translateY(-50%)';
    this.markEl = this.meter.querySelector('.mark'); this.fillEl = this.meter.querySelector('.fill');
    this.countEl = document.createElement('div'); this.countEl.className = 'bg-count';
    this.countEl.innerHTML = '<i></i>'.repeat(N);
    this.hud.el.appendChild(this.countEl);
    this.hud.hint([ICON.key('Mellanslag', 230)], 'tap');
    this.hud.button('bow', ICON.hand('tap'), { right: '4vw', bottom: '6vh', size: 150 });
    this.sfx.pop();
  }

  _paint() {
    const k = clamp(this.depth / DEEPEST, 0, 1) * 100;
    this.markEl.style.top = `calc(${k}% - 3px)`;
    this.fillEl.style.height = k + '%';
  }

  tick(dt, inp) {
    const held = inp.act || !!inp.buttons.bow || inp.held.has('KeyE');
    const D = this.clipDur || 1;
    this.st += dt;
    if (this.state === 'ready') {
      if (held) { this.state = 'down'; this.st = 0; this.hud.hideHint(); }
    } else if (this.state === 'down') {
      this.depth = Math.min(DEEPEST, this.depth + dt / DOWN_S);
      if (!held || this.depth >= DEEPEST) this._release(this.depth >= DEEPEST);
    } else if (this.state === 'up') {
      this.depth = Math.max(0, this.depth - dt / UP_S);
      if (this.depth <= 0) { this.state = 'react'; this.st = 0; }
    } else if (this.state === 'react') {
      if (this.st > 1.3) {
        if (this.qs.length >= N) { this.finish(this.qs.reduce((a, b) => a + b, 0) / this.qs.length, { qs: this.qs, tries: this.tries, clip: this.clip }); return; }
        this.state = 'ready'; this.st = 0;
      }
    }
    // her body follows the depth: the clip's time held (t = 0 standing, 1 s deepest)
    if (this.hero && this.hero.scripted) {
      const a = this.hero.actions[this.clip];
      const dur = a ? a.getClip().duration : 1;
      const t = clamp(this.depth, 0, 1) * dur + Math.max(0, this.depth - 1) * 0.0;
      this.hero.scripted(dt, a ? { [this.clip]: 1 } : { stand: 1 }, a ? { [this.clip]: t } : null);
    }
    this._paint();
    // the camera from the side, both in the picture, a little closer while she greets
    const close = this.state === 'down' || this.state === 'up' ? 1 : 0;
    this._close = (this._close || 0) + (close - (this._close || 0)) * Math.min(1, dt * 2);
    const c = this._close;
    this.cam(new THREE.Vector3(3.4 - c * 0.5, 1.55 - c * 0.15, 0.5), new THREE.Vector3(0, 1.0 - c * 0.1, 0), this.t < 0.05 ? 0 : 3, dt, 45);
  }

  _release(deepest) {
    const d = this.depth;
    this.tries++;
    let q = null, word = '';
    if (d < TOO_SHORT) { word = 'Lite djupare!'; }
    else if (deepest) { q = 0.5; word = 'Hoppsan!'; }
    else if (d >= BAND[0] && d <= BAND[1]) { q = 1; word = 'Perfekt!'; }
    else { q = 0.6; word = d < BAND[0] ? 'Fint!' : 'Lite för djupt!'; }
    this.state = 'up'; this.st = 0;
    const at = this.king ? new THREE.Vector3(this.king.pos.x, 2.3, this.king.pos.z) : this.W(0, 2.3, -this.gap / 2);
    if (q == null) { this.sfx.tick(); this.hud.popAt(word, at, this.camera, 'bad'); this.hud.hint([ICON.key('Mellanslag', 230)], 'tap'); return; }
    this.qs.push(q);
    [...this.countEl.children].forEach((e, i) => e.classList.toggle('on', i < this.qs.length));
    if (q >= 1) { this.sfx.good(); this.hud.flash('good'); } else this.sfx.pop();
    this.hud.popAt(word, at, this.camera);
    // the king answers: a bow back for a perfect one, else a nod
    if (this.king) this.king.gesture(q >= 1 ? 'bow' : 'nod');
  }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.state === 'react' || this.state === 'up') return s;
    const want = kind === 'bra' ? 0.74 : (this._want = this._want || 0.3 + Math.random() * 0.8);
    if (this.state === 'ready' || (this.state === 'down' && this.depth < want)) s.act = true;
    else this._want = 0;
    return s;
  }

  dispose() {
    if (this.meter) this.meter.remove();
    if (this.countEl) this.countEl.remove();
    if (this.king) { this.king.look = null; }
  }
}
