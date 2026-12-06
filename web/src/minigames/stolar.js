// Stolar, for the priest by Storkyrkan (sido/quests/stolar.js): a concert on
// Slottsbacken tonight and the chairs are still on the trolley. She walks to
// the trolley (a chair goes into her arms by itself) and to a ring on the
// cobbles (it goes down by itself, facing the music stands). Eight chairs in
// two rows.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): moving is the only thing
// to do; any empty ring takes the chair, the next one glows, there is no
// clock to lose to, and the time only adds to the score.
//
// Controls: arrows or WASD as the screen sees them, or a finger (or the
// mouse) held where she should walk.
//
// The set's frame (stolar.js places().game): origin in the middle of the
// rows, local -z towards the music stands (and the church behind them), the
// trolley behind the rows on the right. The priest (ctx.npcs 'Prästen')
// stands by the stands and nods at each chair.
//
// Score: 0.3 for playing, + 0.5 x chairs / 8, + up to 0.2 for time (all of it
// within 50 s, none after 140 s). Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, blankInput, clamp, damp, gltf, loadHeroine, steer, wrapAngle } from './kit.js';
import { chair, chairCart, musicStand } from '../sido/saker.js';

const N = 8;
const SPEED = 2.8;
const AREA = { x0: -3.6, x1: 3.6, z0: -2.2, z1: 3.6 };
const CART = { x: 2.6, z: 2.7 };
const FRONT = -1.0, BACK = 0.15;
// the order the rings glow in: the front row from the middle out, then the back row
const SPOTS = [[-0.45, FRONT], [0.45, FRONT], [-1.35, FRONT], [1.35, FRONT], [-0.45, BACK], [0.45, BACK], [-1.35, BACK], [1.35, BACK]].map(([x, z]) => ({ x, z, full: false }));
const TIME_FULL = 50, TIME_NONE = 140;

const chairIcon = (on) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="${on ? '#5b3a1e' : '#fff8ea'}" stroke-width="7" stroke-linecap="round" ${on ? '' : 'stroke-dasharray="9 7"'}><path d="M30 12 L30 90 M30 52 L72 52 L72 90"/><path d="M30 16 L66 16 L66 40 L30 40"/></g>${on ? '<rect x="30" y="16" width="36" height="24" fill="#a0703f"/><rect x="30" y="47" width="42" height="9" fill="#a0703f"/>' : ''}</svg>`;

export default class Stolar extends MiniGame {
  static id = 'stolar';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.2, 0.5, 0.8];
    this.spots = SPOTS.map((s) => ({ ...s, full: false }));
    // the music stands where the choir will sing, facing the rows
    this.stands = [-1.1, 0, 1.1].map((x) => { const m = musicStand(); m.position.set(x, 0, -2.9); G.add(m); return m; });
    // the trolley with the chairs
    this.cart = chairCart(); this.cart.position.set(CART.x, 0, CART.z); this.cart.rotation.y = -0.3; G.add(this.cart);
    this.stack = this.cart.userData.stack.slice(0, N);
    // the quest's own trolley in the street steps aside while this one is played with
    const set = ctx.side && ctx.side.active && ctx.side.active.q._set;
    if (set && set.userData.cart) set.userData.cart.visible = false;
    this.cart.userData.stack.slice(N).forEach((c) => { c.visible = false; });
    // the rings on the cobbles
    this.rings = this.spots.map((s) => {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.set(s.x, 0.03, s.z); G.add(r);
      return r;
    });
    this.placed = [];
    // the heroine
    const kind = ctx.heroKind === 'kille' ? 'boy' : 'girl';
    this.her = await loadHeroine(kind);
    try {
      const side = await gltf(`/assets/anims/side_${kind}15.glb`);
      for (const c of side.animations) if (!this.her.actions[c.name]) this.her.actions[c.name] = this.her.mixer.clipAction(c);
    } catch (e) { console.warn('stolar: side clips', e); }
    G.add(this.her.root);
    this.pos = new THREE.Vector3(1.6, 0, 2.2); this.head = Math.PI; this.vel = 0;
    this.her.play('idle', { fade: 0 });
    this.held = null; this.k = 0; this.liftT = 0;
    // the priest by the stands, looking at the rows
    this.priest = ctx.npcs ? ctx.npcs.get('Prästen') : null;
    if (this.priest) {
      const p = this.W(-2.1, 0, -2.6), q = this.W(-2.1, 0, 0);
      this.priest.place(p.x, p.z, ((Math.atan2(q.x - p.x, -(q.z - p.z)) * 180 / Math.PI) + 360) % 360);
      this.priest.look = null; this.priest.calling = false; this.priest.pose('idle');
    }
    // the screen
    this.hud.count(N, chairIcon);
    this.hud.hint([ICON.key('←'), ICON.key('↑'), ICON.key('→'), ICON.key('↓')], 'tap');
    this.sfx.pop();
  }

  get phase() { return this.k >= N ? 'klart' : this.held ? 'bar' : 'hamtar'; }

  get next() { return this.spots.findIndex((s) => !s.full); }

  tick(dt, inp) {
    const G = this.group;
    // walking: the arrows as the screen sees them, or a finger held where to go
    const s = steer(inp, this.camera, G, this.pos);
    if (s && this.liftT <= 0) {
      this.hud.hideHint();
      const want = Math.atan2(s.x, s.z);
      this.head += clamp(wrapAngle(want - this.head), -10 * dt, 10 * dt);
      this.vel = damp(this.vel, SPEED * s.k, 10, dt);
    } else this.vel = damp(this.vel, 0, 12, dt);
    this.pos.x = clamp(this.pos.x + Math.sin(this.head) * this.vel * dt, AREA.x0, AREA.x1);
    this.pos.z = clamp(this.pos.z + Math.cos(this.head) * this.vel * dt, AREA.z0, AREA.z1);
    // round the trolley, not through it (the chairs already out she slips between: no getting stuck in the rows)
    for (const o of [{ x: CART.x, z: CART.z, r: 0.75 }]) {
      const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d = Math.hypot(dx, dz), m = o.r + 0.25;
      if (d < m && d > 1e-4) { this.pos.x = o.x + dx / d * m; this.pos.z = o.z + dz / d * m; }
    }
    this.liftT -= dt;
    // the trolley: a chair into her arms
    if (!this.held && this.k + (this.held ? 1 : 0) < N && Math.hypot(this.pos.x - CART.x, this.pos.z - CART.z) < 1.25) {
      const c = this.stack.pop();
      if (c) c.visible = false;
      this.held = chair(); G.add(this.held);
      this.liftT = 0.35;
      this.her.play('pickup', { once: true, restart: true });
      this.sfx.pop();
    }
    // a ring: the chair down on it
    if (this.held && this.liftT <= 0) {
      const i = this.spots.findIndex((sp) => !sp.full && Math.hypot(this.pos.x - sp.x, this.pos.z - sp.z) < 0.62);
      if (i >= 0) this._place(i);
    }
    // her clips
    const moving = this.vel > 0.3;
    if (this.liftT > 0) { /* the pickup plays */ }
    else if (this.held) this.her.play(moving ? (this.her.has('carry') ? 'carry' : 'walk') : (this.her.has('carry_idle') ? 'carry_idle' : 'idle'), { speed: moving ? this.vel / 1.25 : 1 });
    else this.her.play(moving ? (this.vel > 2 ? 'jog' : 'walk') : 'idle', { speed: moving ? (this.vel > 2 ? this.vel / 3.4 : this.vel / 1.3) : 1 });
    this.her.root.position.copy(this.pos);
    this.her.root.rotation.y = this.head;
    this.her.update(dt);
    // the chair in her arms
    if (this.held) {
      const f = Math.min(1, 1 - this.liftT / 0.35);
      this.held.position.set(this.pos.x + Math.sin(this.head) * 0.38, 0.55 + f * 0.25, this.pos.z + Math.cos(this.head) * 0.38);
      this.held.rotation.set(0, this.head + Math.PI / 2, 0);
    }
    // the rings: the next one glows and bobs, a full one is gone
    const nx = this.next;
    this.rings.forEach((r, i) => {
      const sp = this.spots[i];
      r.visible = !sp.full;
      const on = i === nx;
      r.material.color.set(on ? 0xffd36a : 0xffffff);
      r.material.opacity = on ? 0.75 + Math.sin(this.t * 6) * 0.2 : 0.45;
      const sc = on ? 1 + Math.sin(this.t * 6) * 0.08 : 1;
      r.scale.set(sc, sc, sc);
    });
    // the camera behind the rows, up high, the stands and the church ahead
    const cx = clamp(this.pos.x * 0.3, -1, 1);
    this.cam(new THREE.Vector3(cx, 6.3, 7.6), new THREE.Vector3(cx * 0.6, 0, -0.4), this.t < 0.05 ? 0 : 2.5, dt, 50);
    if (this.k >= N) { this._doneT = (this._doneT || 0) + dt; if (this._doneT > 0.9) this._end(); }
    if (this.t > 180 && !this.done) this._end();
  }

  _place(i) {
    const sp = this.spots[i];
    sp.full = true;
    const c = this.held; this.held = null;
    c.position.set(sp.x, 0, sp.z);
    c.rotation.set(0, Math.PI, 0);                 // the seat facing the stands (-z), the back towards the camera (checked in the pictures)
    this.placed.push(c);
    this.k++;
    this.hud.setCount(this.k);
    this.sfx.thump(); this.sfx.good(); this.hud.flash('good');
    this.hud.popAt(ICON.check(), this.W(sp.x, 1.2, sp.z), this.camera);
    if (this.priest) this.priest.gesture('nod');
  }

  _end() {
    const n = this.k / N;
    const tb = clamp(1 - (this.t - TIME_FULL) / (TIME_NONE - TIME_FULL), 0, 1);
    this.finish(Math.max(0.21, 0.3 + 0.5 * n + 0.2 * tb * n), { chairs: this.k, t: +this.t.toFixed(1) });
  }

  // where she should go now: the trolley, or the next ring
  get goal() {
    if (!this.held) return { x: CART.x - 0.9, z: CART.z - 0.6 };
    const i = this.next;
    return i >= 0 ? this.spots[i] : null;
  }

  // the bot walks with the arrows: the camera looks along -z, so screen up is -z and right is +x
  botInput(kind) {
    const s = blankInput();
    const g = this.goal;
    if (!g || this.liftT > 0) return s;
    const dx = g.x - this.pos.x, dz = g.z - this.pos.z;
    if (kind === 'dalig' && Math.sin(this.t * 0.7) > 0.6) return s;
    if (Math.abs(dx) > 0.15) { s.x = Math.sign(dx); if (dx > 0) s.right = true; else s.left = true; }
    if (Math.abs(dz) > 0.15) { s.y = -Math.sign(dz); if (dz < 0) s.up = true; else s.down = true; }
    return s;
  }

  // the chairs stay out on Slottsbacken after the game (the quest's set in the street), the trolley as empty as she left it
  end() {
    const set = this.ctx.side && this.ctx.side.active && this.ctx.side.active.q._set;
    if (set && set.userData.rows) {
      const kept = this.detail && this.detail.cancelled ? 0 : this.k;
      if (kept) for (const c of this.placed) set.userData.rows.attach(c);
      const cart = set.userData.cart;
      if (cart) { cart.visible = true; cart.userData.stack.forEach((c, i) => { c.visible = i < N - kept; }); }
    }
    this.placed = [];
    return super.end();
  }
}
