// Lyktan (docs/kastellholmen.md): a round light she moves over something half
// hidden, and what the light finds is counted.
//
//   vrak    the nameless wreck by Kastellholmen's west shore, seen from above
//           through murky water: find every pair of ribs, and the tape measure
//           runs out along the keel (sido/quests/vraket.js)
//   utkik   from the east cliff in the evening haze: find the swimmers with
//           the spyglass before they reach the shore (sido/quests/larmet.js)
//
// Easy (Kim: "det ska inte vara svårt"): the light is wide, a thing is found
// after a blink under it, nothing can be lost, and the clock is generous.
//
// Controls: the mouse or a finger where the light should be, or the arrows
// (WASD) to move it.
//
// What a quest may set (its spot's `game`, see DEFAULTS): seconds, radius,
// speed, hold, and for the swimmers n and swim.
//
// The set's frame: vrak: origin at the wreck's middle on the ground's level,
// local +x from the stern to the bow, the camera on local +z. utkik: origin
// at the lookout, the water out along local -z.
//
// Score: 0.2 for playing + 0.5 x the share found + 0.3 x the share of the
// time left when all are found. Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Puffs, blankInput, clamp, damp, loadDino, pointerOnPlane } from './kit.js';
import { KASTELL, buildWreck } from '../kastellholmen.js';

export const DEFAULTS = {
  vrak: {
    variant: 'vrak',
    seconds: 75,        // the clock
    radius: 2.6,        // m: the light's circle
    speed: 9,           // m/s with the arrows
    hold: 0.25,         // s under the light before a pair of ribs is counted
    meters: 30,         // what the tape says at the end
  },
  utkik: {
    variant: 'utkik',
    seconds: 60,
    radius: 4.2,
    speed: 16,
    hold: 0.35,
    n: 5,               // swimmers
    swim: 0.7,          // m/s towards the shore
  },
};

const MURK = { vrak: '#0f2a2c', utkik: '#31404f' };
const param = (k) => (typeof location !== 'undefined' ? new URLSearchParams(location.search).get(k) : null);

export default class Lykta extends MiniGame {
  static id = 'lykta';

  async build() {
    const ctx = this.ctx, G = this.group;
    const given = (ctx.spot && ctx.spot.game) || {};
    const v = given.variant || param('variant') || 'vrak';
    this.cfg = { ...(DEFAULTS[v] || DEFAULTS.vrak), ...given };
    this.v = this.cfg.variant;
    this.thresholds = [0.2, 0.5, 0.8];
    this.items = [];        // { x, z, w (half width across), t (s under the light), found, mark, vx, vz }
    this.found = 0;
    this.lamp = new THREE.Vector3();
    this._lastP = null; this._useP = false;
    this.endT = null;
    if (this.v === 'utkik') await this._utkik(); else this._vrak();
    this.n = this.items.length;
    // the murk: everything outside the light's circle, with a soft inner edge
    const R = this.cfg.radius;
    const ring = new THREE.RingGeometry(R * 0.72, 260, 56, 2);
    const P = ring.attributes.position, col = new Float32Array(P.count * 4), c = new THREE.Color(MURK[this.v] || MURK.vrak);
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
    this.hud.count(this.n, this.v === 'utkik' ? ICON.flag : ICON.check);
    this.hud.timer(1);
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('↑'), ICON.key('↓')], 'drag');
    this.sfx.pop();
  }

  // ---------------------------------------------------------------- the wreck
  _vrak() {
    const G = this.group, K = KASTELL, cfg = this.cfg;
    const kast = this.ctx.side && this.ctx.side.c && this.ctx.side.c.kastell;
    // the real wreck steps aside while this one, lifted clear of the game's water, plays
    this.real = kast ? kast.wreck : null;
    if (this.real) this.real.visible = false;
    const len = kast ? kast.wreckLen : 29.5;
    this.len = len;
    const top = K.WATER_Y + 1.25;                      // the copy's waterline, over the game's water
    this.planeY = top + 1.2;                           // the murk, over the tallest rib
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshStandardMaterial({ color: '#31524a', roughness: 1 }));
    bed.rotation.x = -Math.PI / 2; bed.position.y = top - 1.0; G.add(bed);
    if (this.full) { const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: MURK.vrak })); sea.rotation.x = -Math.PI / 2; sea.position.y = top - 1.2; G.add(sea); }
    const w = buildWreck(len, K.WRECK_RIBS);
    const shade = w.getObjectByName('wreck_shade'); if (shade) w.remove(shade);
    w.position.set(-len / 2, top, 0);
    G.add(w);
    for (const r of w.userData.ribs) {
      // the pair's mark: a bright bar across the hull, shown over the murk once found
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, r.w * 2 + 0.5), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
      bar.position.set(r.x - len / 2, this.planeY + 0.05, 0); bar.renderOrder = 22;
      G.add(bar);
      this.items.push({ x: r.x - len / 2, z: 0, w: r.w, t: 0, found: false, mark: bar });
    }
    // the tape measure along the keel: grows to the furthest rib found from the stern
    this.tape = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.22), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, toneMapped: false }));
    this.tape.renderOrder = 23; this.tape.position.set(-len / 2, this.planeY + 0.08, 0); this.tape.scale.x = 0.001;
    G.add(this.tape);
    this.tapeTo = 0; this.tapeK = 0;
    this.area = { x0: -len / 2 - 4, x1: len / 2 + 4, z0: -8, z1: 8 };
    this.start = { x: -len / 2 - 1, z: 2.5 };
    this.camP = new THREE.Vector3(0, top + 25, 13); this.camT = new THREE.Vector3(0, top, -0.5); this.fov = 46;
    this.puffs = new Puffs(G, { n: 40, size: 0.5, color: 0xcfe6df, opacity: 0.5, rise: 0.6, life: 1.2 });
    cfg.n = this.items.length;
  }

  // ---------------------------------------------------------------- the swimmers (larmet.js)
  async _utkik() {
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
      this.items.push({ x, z, w: 1.2, t: 0, found: false, mark: flag, obj: g, fig, vx: Math.sin(g.rotation.y) * cfg.swim, vz: Math.cos(g.rotation.y) * cfg.swim });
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
      if (it.vx !== undefined && this.endT == null) {
        it.x += it.vx * dt; it.z += it.vz * dt;
        it.obj.position.x = it.x; it.obj.position.z = it.z;
        it.mark.position.set(it.x, this.planeY + 2.2, it.z); it.mark.rotation.z = Math.PI;
      }
      if (it.found) { it.mark.material.opacity = Math.min(1, it.mark.material.opacity + dt * 4); continue; }
      const dx = Math.abs(this.lamp.x - it.x), dz = Math.abs(this.lamp.z - it.z);
      const over = this.v === 'vrak' ? dx < cfg.radius * 0.55 && dz < it.w + cfg.radius * 0.6 : Math.hypot(dx, dz) < cfg.radius * 0.8;
      it.t = over ? it.t + dt : Math.max(0, it.t - dt * 2);
      if (it.t >= cfg.hold && this.endT == null) this._find(it);
    }
    if (this.tape) {
      this.tapeK = damp(this.tapeK, this.tapeTo, 4, dt);
      const L = Math.max(0.001, this.tapeK);
      this.tape.scale.x = L; this.tape.position.x = -this.len / 2 + L / 2;
    }
    this.puffs.update(dt);
    const left = clamp(1 - this.t / cfg.seconds, 0, 1);
    if (this.endT == null) this.hud.timer(left);
    if (this.endT == null && (this.found >= this.n || left <= 0)) {
      this.endT = this.t; this.leftAtEnd = left;
      if (this.found >= this.n) {
        this.sfx.great(); this.hud.flash('good');
        if (this.tape) { this.tapeTo = this.len; this.hud.pop(`${cfg.meters} meter!`, innerWidth / 2, innerHeight * 0.3); }
      }
    }
    if (this.endT != null && this.t - this.endT > 1.6) {
      const share = this.found / this.n;
      this.finish(0.2 + 0.5 * share + (share >= 1 ? 0.3 * this.leftAtEnd : 0), { found: this.found, of: this.n, left: +(this.leftAtEnd * cfg.seconds).toFixed(1), variant: this.v });
    }
  }

  _find(it) {
    it.found = true; this.found++;
    this.hud.setCount(this.found);
    this.sfx.good();
    const at = this.W(it.x, this.planeY, it.z);
    this.hud.popAt(String(this.found), at, this.camera);
    this.puffs.burst(new THREE.Vector3(it.x, this.planeY - 0.6, it.z), 6, 1.2, 0.6);
    if (this.tape) this.tapeTo = Math.max(this.tapeTo, it.x + this.len / 2);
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

  state() { return { variant: this.v, found: this.found, n: this.n, lamp: [+this.lamp.x.toFixed(1), +this.lamp.z.toFixed(1)], left: +(clamp(1 - this.t / this.cfg.seconds, 0, 1) * this.cfg.seconds).toFixed(1) }; }

  dispose() {
    if (this.real) this.real.visible = true;
    this.hud.timer(null);
  }
}
