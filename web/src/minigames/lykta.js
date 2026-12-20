// Lyktan (docs/kastellholmen.md): a round light she moves over something half
// hidden, and what the light finds is counted. From the east cliff in the
// evening haze: find the swimmers with the spyglass before they reach the
// shore (sido/quests/larmet.js).
//
// Easy (Kim: "det ska inte vara svårt"): the light is wide, a thing is found
// after a blink under it, nothing can be lost, and the clock is generous.
//
// Controls: the mouse or a finger where the light should be, or the arrows
// (WASD) to move it.
//
// What a quest may set (its spot's `game`, see DEFAULTS): seconds, radius,
// speed, hold, n and swim.
//
// The set's frame: origin at the lookout, the water out along local -z.
//
// Score: 0.2 for playing + 0.5 x the share found + 0.3 x the share of the
// time left when all are found. Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Puffs, blankInput, clamp, damp, loadDino, pointerOnPlane } from './kit.js';
import { KASTELL } from '../kastellholmen.js';

export const DEFAULTS = {
  seconds: 60,        // the clock
  radius: 4.2,        // m: the light's circle
  speed: 16,          // m/s with the arrows
  hold: 0.35,         // s under the light before a swimmer is counted
  n: 5,               // swimmers
  swim: 0.7,          // m/s towards the shore
};

const MURK = '#31404f';

export default class Lykta extends MiniGame {
  static id = 'lykta';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.cfg = { ...DEFAULTS, ...((ctx.spot && ctx.spot.game) || {}) };
    this.thresholds = [0.2, 0.5, 0.8];
    this.items = [];        // { x, z, t (s under the light), found, mark, obj, fig, vx, vz }
    this.found = 0;
    this.lamp = new THREE.Vector3();
    this._lastP = null; this._useP = false;
    this.endT = null;
    await this._swimmers();
    this.n = this.items.length;
    // the murk: everything outside the light's circle, with a soft inner edge
    const R = this.cfg.radius;
    const ring = new THREE.RingGeometry(R * 0.72, 260, 56, 2);
    const P = ring.attributes.position, col = new Float32Array(P.count * 4), c = new THREE.Color(MURK);
    for (let i = 0; i < P.count; i++) {
      const r = Math.hypot(P.getX(i), P.getY(i));
      col[4 * i] = c.r; col[4 * i + 1] = c.g; col[4 * i + 2] = c.b; col[4 * i + 3] = r < R * 0.8 ? 0 : 0.9;
    }
    // (the ring's radial segments are spread evenly; pull the middle one in to the light's edge)
    for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getY(i)); if (r > R * 0.8 && r < 200) { const k = (R * 1.05) / r; P.setXY(i, P.getX(i) * k, P.getY(i) * k); } }
    ring.setAttribute('color', new THREE.BufferAttribute(col, 4));
    this.murk = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    this.murk.rotation.x = -Math.PI / 2; this.murk.renderOrder = 20; this.murk.frustumCulled = false;
    G.add(this.murk);
    // the light's rim
    this.rim = new THREE.Mesh(new THREE.RingGeometry(R * 0.98, R * 1.06, 56), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, toneMapped: false }));
    this.rim.rotation.x = -Math.PI / 2; this.rim.renderOrder = 21; this.rim.frustumCulled = false;
    G.add(this.rim);
    this.lamp.set(this.start.x, 0, this.start.z);
    // the screen: what is found, the clock, how to play
    this.hud.count(this.n, ICON.flag);
    this.hud.timer(1);
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('↑'), ICON.key('↓')], 'drag');
    this.sfx.pop();
  }

  // ---------------------------------------------------------------- the swimmers (larmet.js)
  async _swimmers() {
    const G = this.group, cfg = this.cfg;
    const y = this.full ? 0 : KASTELL.WATER_Y + 0.4;
    this.planeY = y + 2.2;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: '#25404d', roughness: 0.6 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, y, -200); G.add(sea);
    const wake = new THREE.MeshBasicMaterial({ color: 0xdfeef2, transparent: true, opacity: 0.7, depthWrite: false });
    for (let i = 0; i < cfg.n; i++) {
      // a raptor swimming: the game's own raptor, the water up to its back, a wake behind
      const g = new THREE.Group();
      let fig = null;
      try { fig = await loadDino('raptor'); } catch (e) { fig = null; }
      if (fig) { fig.root.position.y = -0.95; fig.root.rotation.x = -0.12; fig.play('run', { fade: 0, speed: 0.55 + 0.1 * i }); g.add(fig.root); }
      else { const b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 6), new THREE.MeshStandardMaterial({ color: '#4d6b3a' })); b.scale.set(0.7, 0.5, 1.8); g.add(b); }
      for (const s of [1, -1]) { const wk = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 3.6), wake); wk.rotation.x = -Math.PI / 2; wk.rotation.z = s * 0.32; wk.position.set(s * 0.8, 0.04, -2.2); g.add(wk); }
      const x = -22 + (i + 0.5) * (44 / cfg.n) + (this.rng() - 0.5) * 4, z = -36 - this.rng() * 16;
      g.position.set(x, y, z);
      g.rotation.y = Math.atan2(-x * 0.25, 1);        // towards the shore under the lookout
      g.scale.setScalar(2.2);
      G.add(g);
      // the mark once seen: a red pennant that follows it, over the haze
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 4), new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
      flag.renderOrder = 22; G.add(flag);
      this.items.push({ x, z, t: 0, found: false, mark: flag, obj: g, fig, vx: Math.sin(g.rotation.y) * cfg.swim, vz: Math.cos(g.rotation.y) * cfg.swim });
    }
    this.area = { x0: -30, x1: 30, z0: -62, z1: -12 };
    this.start = { x: 0, z: -26 };
    this.camP = new THREE.Vector3(0, 15, 6); this.camT = new THREE.Vector3(0, 0, -34); this.fov = 50;
    this.puffs = new Puffs(G, { n: 30, size: 0.7, color: 0xffffff, opacity: 0.5, rise: 0.5, life: 1.0 });
  }

  tick(dt, inp) {
    const cfg = this.cfg, A = this.area;
    this.cam(this.camP, this.camT, this.t < 0.05 ? 0 : 3, dt, this.fov);
    // the light: under the pointer when it moves or is held, else by the arrows
    const p = inp.pointer;
    const moved = this._lastP && (Math.abs(p.px - this._lastP.x) > 1 || Math.abs(p.py - this._lastP.y) > 1);
    this._lastP = { x: p.px, y: p.py };
    if (inp.x || inp.y) this._useP = false; else if (p.down || moved) this._useP = true;
    if (this._useP) {
      const w = pointerOnPlane(p.x, p.y, this.camera, this.group.position.y + this.planeY);
      if (w) { const l = this.group.worldToLocal(w.clone()); this.lamp.x = damp(this.lamp.x, l.x, 18, dt); this.lamp.z = damp(this.lamp.z, l.z, 18, dt); this.hud.hideHint(); }
    } else if (inp.x || inp.y) {
      this.lamp.x += inp.x * cfg.speed * dt; this.lamp.z -= inp.y * cfg.speed * dt;
      this.hud.hideHint();
    }
    this.lamp.x = clamp(this.lamp.x, A.x0, A.x1); this.lamp.z = clamp(this.lamp.z, A.z0, A.z1);
    this.murk.position.set(this.lamp.x, this.planeY, this.lamp.z);
    this.rim.position.set(this.lamp.x, this.planeY + 0.02, this.lamp.z);
    this.rim.material.opacity = 0.7 + 0.2 * Math.sin(this.t * 5);
    // what the light is over
    for (const it of this.items) {
      if (it.fig) it.fig.update(dt);
      if (this.endT == null) {
        it.x += it.vx * dt; it.z += it.vz * dt;
        it.obj.position.x = it.x; it.obj.position.z = it.z;
        it.mark.position.set(it.x, this.planeY + 2.2, it.z); it.mark.rotation.z = Math.PI;
      }
      if (it.found) { it.mark.material.opacity = Math.min(1, it.mark.material.opacity + dt * 4); continue; }
      const dx = Math.abs(this.lamp.x - it.x), dz = Math.abs(this.lamp.z - it.z);
      const over = Math.hypot(dx, dz) < cfg.radius * 0.8;
      it.t = over ? it.t + dt : Math.max(0, it.t - dt * 2);
      if (it.t >= cfg.hold && this.endT == null) this._find(it);
    }
    this.puffs.update(dt);
    const left = clamp(1 - this.t / cfg.seconds, 0, 1);
    if (this.endT == null) this.hud.timer(left);
    if (this.endT == null && (this.found >= this.n || left <= 0)) {
      this.endT = this.t; this.leftAtEnd = left;
      if (this.found >= this.n) { this.sfx.great(); this.hud.flash('good'); }
    }
    if (this.endT != null && this.t - this.endT > 1.6) {
      const share = this.found / this.n;
      this.finish(0.2 + 0.5 * share + (share >= 1 ? 0.3 * this.leftAtEnd : 0), { found: this.found, of: this.n, left: +(this.leftAtEnd * cfg.seconds).toFixed(1) });
    }
  }

  _find(it) {
    it.found = true; this.found++;
    this.hud.setCount(this.found);
    this.sfx.good();
    const at = this.W(it.x, this.planeY, it.z);
    this.hud.popAt(String(this.found), at, this.camera);
    this.puffs.burst(new THREE.Vector3(it.x, this.planeY - 0.6, it.z), 6, 1.2, 0.6);
  }

  // where a good player points now: the next thing not found (world), for the tests' finger
  botPoint() {
    const it = this.items.filter((q) => !q.found).sort((a, b) => a.x - b.x)[0];
    return it ? this.W(it.x, this.planeY, it.z) : null;
  }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.endT != null) return s;
    if (kind === 'bra') {
      // the next one from the left, straight to it
      const it = this.items.filter((q) => !q.found).sort((a, b) => a.x - b.x)[0];
      if (!it) return s;
      const dx = it.x - this.lamp.x, dz = it.z - this.lamp.z;
      if (Math.abs(dx) > 0.5) s.x = Math.sign(dx);
      if (Math.abs(dz) > 0.5) s.y = -Math.sign(dz);
    } else {
      // wanders about without a plan
      this._bt = (this._bt || 0) - dt;
      if (this._bt <= 0) { this._bt = 0.7 + this.rng() * 0.8; this._bx = Math.round(this.rng() * 2 - 1); this._by = Math.round(this.rng() * 2 - 1); }
      s.x = this._bx; s.y = this._by;
    }
    return s;
  }

  state() { return { found: this.found, n: this.n, lamp: [+this.lamp.x.toFixed(1), +this.lamp.z.toFixed(1)], left: +(clamp(1 - this.t / this.cfg.seconds, 0, 1) * this.cfg.seconds).toFixed(1) }; }

  dispose() { this.hud.timer(null); }
}
