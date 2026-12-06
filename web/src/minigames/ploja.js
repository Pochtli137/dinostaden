// Plöja, on the field: the tractor drives on its own; keep it on the white
// line to the flag so the furrow comes out straight. Stones and the slope
// push it off. Three rows, the tractor turns at the end of each by itself.
//
// Controls: ← → (A D), or hold the left or right button (or half of the screen).
// Score: per row 1 - mean distance from the line / 1.1 m; the mean of the three.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Puffs, pbr, clamp, smooth, blankInput, damp, wrapAngle, starsFor } from './kit.js';

const ROWS = [-2.6, 0, 2.6];
const Z0 = 16, Z1 = -16;            // a row runs from Z0 to Z1 (and back on the next)
const SPEED = 4.2, TURN = 0.75;
const FURROW_W = 1.3;

function tractor() {
  const T = new THREE.Group();
  const red = new THREE.MeshPhysicalMaterial({ color: 0xc8281c, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.3 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.9 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xf0c21a, roughness: 0.4, metalness: 0.2 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fc4d8, roughness: 0.05, transparent: true, opacity: 0.35 });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; T.add(b); return b; };
  box(0.9, 0.55, 1.5, 0, 0.95, 0.55, red);           // hood
  box(1.0, 0.25, 2.3, 0, 0.62, 0.2, dark);           // chassis
  box(1.2, 0.12, 0.9, 0, 1.15, -0.55, dark);         // floor of the cab
  const grill = box(0.8, 0.45, 0.04, 0, 0.92, 1.31, dark);
  for (let i = 0; i < 5; i++) box(0.76, 0.03, 0.05, 0, 0.75 + i * 0.08, 1.33, new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 1, roughness: 0.3 }));
  grill.visible = true;
  // the cab: posts, roof, glass
  for (const [x, z] of [[-0.55, -0.15], [0.55, -0.15], [-0.55, -0.95], [0.55, -0.95]]) box(0.06, 1.1, 0.06, x, 1.75, z, dark);
  box(1.3, 0.08, 1.0, 0, 2.32, -0.55, red);
  box(1.06, 0.9, 0.02, 0, 1.75, -0.15, glass);
  box(0.02, 0.9, 0.78, -0.55, 1.75, -0.55, glass); box(0.02, 0.9, 0.78, 0.55, 1.75, -0.55, glass);
  box(0.45, 0.35, 0.4, 0, 1.38, -0.75, dark);        // seat
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 10), dark); pipe.position.set(0.3, 1.6, 0.95); pipe.castShadow = true; T.add(pipe);
  // wheels
  const wheel = (r, w, x, z) => {
    const g = new THREE.Group(); g.position.set(x, r, z);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28), tyre); t.rotation.z = Math.PI / 2; t.castShadow = true;
    const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 20), rim); h.rotation.z = Math.PI / 2;
    g.add(t, h);
    for (let i = 0; i < 14; i++) { const lug = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.05, 0.07), tyre); const a = (i / 14) * Math.PI * 2; lug.position.set(0, Math.cos(a) * r, Math.sin(a) * r); lug.rotation.x = -a; t.parent || g.add(lug); g.add(lug); }
    T.add(g); return g;
  };
  const rear = [wheel(0.75, 0.42, -0.78, -0.6), wheel(0.75, 0.42, 0.78, -0.6)];
  const front = [wheel(0.42, 0.24, -0.62, 1.05), wheel(0.42, 0.24, 0.62, 1.05)];
  for (const w of rear) { const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.46, 20, 1, true, 0, Math.PI), red); fender.rotation.set(0, 0, Math.PI / 2); fender.position.copy(w.position); fender.rotation.x = 0; fender.rotateY(Math.PI / 2); fender.rotation.set(Math.PI / 2, 0, Math.PI / 2); T.add(fender); }
  // the plough behind: a beam and three blades
  const plough = new THREE.Group(); plough.position.set(0, 0, -1.5); T.add(plough);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.9, roughness: 0.35 });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.6), dark); beam.position.set(0, 0.55, -0.4); beam.rotation.y = 0.35; beam.castShadow = true; plough.add(beam);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.5), steel); b.position.set(-0.35 + i * 0.35, 0.22, -0.1 - i * 0.28); b.rotation.set(0.5, 0.5, 0); b.castShadow = true; plough.add(b);
  }
  return { root: T, rear, front, plough, pipeTop: new THREE.Vector3(0.3, 2.08, 0.95) };
}

export default class Ploja extends MiniGame {
  static id = 'ploja';

  async build() {
    const G = this.group;
    this.thresholds = [0.15, 0.5, 0.8];
    this.phase = 'intro'; this.pt = 0;
    this.row = 0; this.rowQ = []; this.dev = 0; this.devN = 0;
    const tex = '/assets/minigames/tex/';
    if (this.full) {
      const field = new THREE.Mesh(new THREE.PlaneGeometry(34, 50), pbr('leafy_grass', [8, 12], { color: 0xc8c070 }));
      field.rotation.x = -Math.PI / 2; field.receiveShadow = true; G.add(field);
      // stubble: short sticks across the field
      const n = 9000;
      const stub = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0xd8c27a, roughness: 0.9 }), n);
      const M = new THREE.Matrix4();
      for (let i = 0; i < n; i++) { M.makeRotationY(Math.random() * 6); M.setPosition(-15 + Math.random() * 30, 0.05, -22 + Math.random() * 44); stub.setMatrixAt(i, M); }
      stub.receiveShadow = true; G.add(stub);
      // a fence and some trees round the field
      const wood = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.8 });
      for (let z = -22; z <= 22; z += 2.5) for (const x of [-7.5, 7.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), wood); p.position.set(x, 0.5, z); p.castShadow = true; G.add(p); }
      for (const x of [-7.5, 7.5]) for (const y of [0.45, 0.85]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 44), wood); r.position.set(x, y, 0); r.castShadow = true; G.add(r); }
      const leaf = new THREE.MeshStandardMaterial({ color: 0x4d7a35, roughness: 0.8 });
      for (let i = 0; i < 14; i++) {
        const x = (i % 2 ? 1 : -1) * (10 + Math.random() * 5), z = -24 + i * 3.6;
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 2, 8), wood); tr.position.set(x, 1, z); tr.castShadow = true; G.add(tr);
        const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4 + Math.random() * 0.6, 1), leaf); cr.position.set(x, 2.8, z); cr.castShadow = true; G.add(cr);
      }
    }
    // the white line and the flag for each row
    this.lines = ROWS.map((x) => {
      const g = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0 });
      for (let z = Z1; z < Z0; z += 1.2) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.75), m); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.03, z + 0.6); g.add(d); }
      G.add(g); return { g, m };
    });
    this.flag = new THREE.Group(); G.add(this.flag);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0xf2efe8 })); pole.position.y = 1.2; pole.castShadow = true;
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55, 8, 4), new THREE.MeshStandardMaterial({ color: 0xe0402a, side: THREE.DoubleSide, roughness: 0.7 }));
    this.cloth.position.set(0.47, 2.1, 0); this.cloth.castShadow = true;
    this.flag.add(pole, this.cloth);
    this.clothBase = this.cloth.geometry.attributes.position.array.slice();
    // stones: bumps that push the tractor
    this.stones = [];
    const stoneM = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 });
    for (const x of ROWS) for (let z = Z0 - 5; z > Z1 + 3; z -= 4 + this.rng() * 3) {
      const sx = x + (this.rng() - 0.5) * 0.6, s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + this.rng() * 0.1, 0), stoneM);
      s.position.set(sx, 0.08, z); s.castShadow = true; G.add(s);
      this.stones.push({ x: sx, z, hit: false, m: s, side: this.rng() < 0.5 ? -1 : 1 });
    }
    // the furrow: a ribbon of turned soil behind the plough
    const cap = 1400;
    this.fPos = new Float32Array(cap * 2 * 3); this.fUv = new Float32Array(cap * 2 * 2);
    const idx = [];
    for (let i = 0; i < cap - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.fPos, 3).setUsage(THREE.DynamicDrawUsage));
    fg.setAttribute('uv', new THREE.BufferAttribute(this.fUv, 2).setUsage(THREE.DynamicDrawUsage));
    const nrm = new Float32Array(cap * 2 * 3); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    fg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    fg.setIndex(idx); fg.setDrawRange(0, 0);
    this.furrow = new THREE.Mesh(fg, pbr('brown_mud_02', 1, { base: tex, color: 0x8a6a52, normal: 1.6 }));
    this.furrow.receiveShadow = true; this.furrow.frustumCulled = false;
    G.add(this.furrow);
    this.fN = 0; this.fDist = 0; this.fBreak = true; this._fLast = null;

    this.tr = tractor();
    G.add(this.tr.root);
    this.smoke = new Puffs(G, { n: 120, size: 0.35, color: 0x6a6a6a, opacity: 0.45, rise: 0.8, life: 1.6 });
    this.dust = new Puffs(G, { n: 160, size: 0.6, color: 0x8a7058, opacity: 0.35, rise: 0.15, life: 1.6 });
    this.pos = new THREE.Vector3(ROWS[0], 0, Z0 + 2); this.head = Math.PI; this.steer = 0; this.yawKick = 0;
    this._place(0);
    this._startRow(0);
    this.btnL = this.hud.button('L', `<div style="width:100%;height:100%;display:grid;place-items:center">${ICON.key('←')}</div>`, { left: '5%', bottom: '7%', size: 'min(22vw, 150px)' });
    this.btnR = this.hud.button('R', `<div style="width:100%;height:100%;display:grid;place-items:center">${ICON.key('→')}</div>`, { right: '5%', bottom: '7%', size: 'min(22vw, 150px)' });
    this.hud.count(ROWS.length, ICON.flag);
    this.cam(this._camPos(), this._camTgt(), 0, 0, 55);
  }

  _fwd() { return new THREE.Vector3(Math.sin(this.head), 0, Math.cos(this.head)); }
  _camPos() { const f = this._fwd(); return this.pos.clone().addScaledVector(f, -7.5).add(new THREE.Vector3(0, 4.6, 0)); }
  _camTgt() { const f = this._fwd(); return this.pos.clone().addScaledVector(f, 7).add(new THREE.Vector3(0, 0.5, 0)); }

  _startRow(i) {
    this.row = i;
    this.dir = i % 2 ? 1 : -1;               // -1: towards -z
    this.rowX = ROWS[i];
    this.lines.forEach((l, k) => { l.target = k === i ? 0.9 : 0; });
    this.flag.position.set(this.rowX, 0, this.dir < 0 ? Z1 - 1 : Z0 + 1);
    this.dev = 0; this.devN = 0; this.fBreak = true;
    this.drift = this.rng() * 6;
  }

  _place(dt) {
    const T = this.tr.root;
    T.position.copy(this.pos);
    T.rotation.y = this.head;
    const bump = this._bumpT > 0 ? Math.sin(this._bumpT * 20) * 0.04 * this._bumpT : 0;
    T.rotation.z = bump; T.position.y = Math.abs(bump) * 2;
    const roll = SPEED * dt;
    for (const w of this.tr.rear) w.rotation.x += roll / 0.75;
    for (const w of this.tr.front) { w.rotation.x += roll / 0.42; w.rotation.y = this.steer * 0.5; }
  }

  tick(dt, inp) {
    this.pt += dt;
    this.smoke.update(dt); this.dust.update(dt);
    for (const l of this.lines) l.m.opacity = damp(l.m.opacity, l.target || 0, 3, dt);
    this._waveFlag();
    if (this.phase === 'intro') {
      // roll up to the start of the first row
      this.pos.z -= SPEED * 0.6 * dt; this._place(dt * 0.6);
      this.cam(this._camPos(), this._camTgt(), 2, dt);
      if (this.pt > 1.4) { this.phase = 'row'; this.pt = 0; this.engine = this.sfx.engine(); this.hud.hint([ICON.key('←'), ICON.key('→')], 'side'); }
      return;
    }
    if (this.engine) this.engine.set(this.phase === 'row' ? 0.8 : 0.5);
    if (this.phase === 'row') this._drive(dt, inp);
    else if (this.phase === 'turn') this._turn(dt);
    else if (this.phase === 'end') { this.cam(new THREE.Vector3(0, 13, this.pos.z > 0 ? Z0 + 9 : Z1 - 9), new THREE.Vector3(0, 0, this.pos.z > 0 ? 2 : -2), 1.2, dt); if (this.pt > 2.6) this.finish(this.rowQ.reduce((a, b) => a + b, 0) / ROWS.length, { rows: this.rowQ.map((q) => +q.toFixed(2)) }); }
    // exhaust
    if (Math.random() < dt * 14) { const p = this.tr.pipeTop.clone(); this.tr.root.localToWorld(p); this.group.worldToLocal(p); this.smoke.spawn(p, new THREE.Vector3(0, 0.6, 0)); }
  }

  _drive(dt, inp) {
    let want = 0;
    if (inp.left || inp.buttons.L) want += 1;     // left turns the nose left (heading +)
    if (inp.right || inp.buttons.R) want -= 1;
    if (inp.pointer.down && !inp.buttons.L && !inp.buttons.R) want += inp.pointer.x < 0 ? 1 : -1;
    // the camera sits behind, so a bigger heading always turns the nose left on the screen
    if (want) this.hud.hideHint();
    this.steer = damp(this.steer, want, 6, dt);
    // the slope pushes, stones kick
    this.drift += dt;
    const push = Math.sin(this.drift * 0.45) * 0.2 + Math.sin(this.drift * 1.3) * 0.1;
    this.yawKick = damp(this.yawKick, 0, 2.5, dt);
    this.head += (this.steer * TURN + this.yawKick) * dt;
    const f = this._fwd();
    this.pos.addScaledVector(f, SPEED * dt);
    this.pos.x += push * dt;
    this.pos.x = clamp(this.pos.x, -6.6, 6.6);
    for (const s of this.stones) {
      if (s.hit) continue;
      if (Math.abs(s.z - this.pos.z) < 0.6 && Math.abs(s.x - this.pos.x) < 0.9) {
        s.hit = true; this.yawKick += s.side * 0.5; this._bumpT = 0.6; this.sfx.thump();
        this.dust.burst(new THREE.Vector3(s.x, 0.2, s.z), 6, 0.6, 0.3);
      }
    }
    this._bumpT = Math.max(0, (this._bumpT || 0) - dt);
    this._place(dt);
    this.cam(this._camPos(), this._camTgt(), 3, dt);
    // the furrow and how straight it is
    const pl = new THREE.Vector3(0, 0, -1.9); this.tr.root.localToWorld(pl); this.group.worldToLocal(pl);
    const ax = new THREE.Vector3(0, 0, -0.6); this.tr.root.localToWorld(ax); this.group.worldToLocal(ax);
    const off = Math.abs(ax.x - this.rowX);
    this.dev += off * dt; this.devN += dt;
    this._furrowAdd(pl);
    if (Math.random() < dt * 10) this.dust.spawn(pl.clone().add(new THREE.Vector3(0, 0.2, 0)), new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.3, 0));
    // little rewards on the way: a star every 2.5 s spent close to the line
    this._goodT = off < 0.3 ? (this._goodT || 0) + dt : 0;
    if (this._goodT > 2.5) { this._goodT = 0; this.hud.popAt(ICON.star(true), this.W(pl.x, 1.2, pl.z), this.camera); this.sfx.pop(); }
    const endZ = this.dir < 0 ? Z1 : Z0;
    if ((this.dir < 0 && this.pos.z <= endZ) || (this.dir > 0 && this.pos.z >= endZ)) {
      const mean = this.dev / Math.max(0.1, this.devN);
      const q = clamp(1 - mean / 1.1, 0, 1);
      this.rowQ.push(q);
      this.hud.setCount(this.rowQ.length);
      const st = starsFor(q, this.thresholds);
      this.hud.popAt(st >= 2 ? ICON.check() : ICON.flag(), this.W(this.pos.x, 2.5, this.pos.z), this.camera, 'big');
      if (st >= 2) { this.sfx.good(); this.hud.flash('good'); } else this.sfx.ding();
      this.lines[this.row].target = 0;
      if (this.row + 1 < ROWS.length) {
        this.phase = 'turn'; this.pt = 0;
        this._tFrom = this.pos.clone(); this._hFrom = this.head;
        this._tTo = new THREE.Vector3(ROWS[this.row + 1], 0, endZ - this.dir * 0.5);
      } else { this.phase = 'end'; this.pt = 0; this.hud.clearButtons(); if (this.engine) this.engine.set(0.3); }
    }
  }

  _turn(dt) {
    // a half ellipse out past the end of the row and into the next
    const k = clamp(this.pt / 2.6, 0, 1);
    const at = (e) => {
      const a = this._tFrom, b = this._tTo, ph = Math.PI * e;
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, rx = a.x - mx, rz = Math.abs(b.x - a.x) * 0.8;
      return new THREE.Vector3(mx + rx * Math.cos(ph), 0, a.z + this.dir * rz * Math.sin(ph) + (b.z - a.z) * e);
    };
    const e = smooth(k), p = at(e), q = at(Math.min(1, e + 0.01));
    if (q.distanceTo(p) > 1e-5) this.head = Math.atan2(q.x - p.x, q.z - p.z);
    this.pos.copy(p);
    this._place(dt);
    this.cam(this._camPos(), this._camTgt(), 2.5, dt);
    this.fBreak = true;
    if (k >= 1) {
      this.head = this.dir < 0 ? 0 : Math.PI;
      this.pos.copy(this._tTo);
      this._startRow(this.row + 1);
      this.phase = 'row'; this.pt = 0;
    }
  }

  _furrowAdd(p) {
    if (this._fLast && !this.fBreak && p.distanceTo(this._fLast) < 0.25) return;
    if (this.fN >= this.fPos.length / 6 - 1) return;
    const f = this._fwd();
    const side = new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(FURROW_W / 2);
    const i = this.fN;
    if (this.fBreak && this._fLast) {
      // a gap between rows: zero-width pairs at the old end and the new start, so the strip does not join up
      this._fPair(i, this._fLast, side, this.fDist, true); this.fN++;
      this._fPair(this.fN, p, side, this.fDist, true); this.fN++;
      this.fBreak = false; this._fLast = p.clone(); return;
    }
    this.fBreak = false;
    this.fDist += this._fLast ? p.distanceTo(this._fLast) : 0;
    this._fPair(i, p, side, this.fDist);
    this.fN++;
    this._fLast = p.clone();
    const g = this.furrow.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true;
    g.setDrawRange(0, Math.max(0, (this.fN - 1) * 6));
    g.computeBoundingSphere();
  }

  _fPair(i, p, side, d, flat = false) {
    const y = 0.035;
    const s = flat ? 0 : 1;
    this.fPos.set([p.x - side.x * s, y, p.z - side.z * s, p.x + side.x * s, y, p.z + side.z * s], i * 6);
    this.fUv.set([0, d / 1.3, 1, d / 1.3], i * 4);
  }

  _waveFlag() {
    const a = this.cloth.geometry.attributes.position, b = this.clothBase;
    for (let i = 0; i < a.count; i++) { const x = b[i * 3]; a.setZ(i, Math.sin(this.t * 6 + x * 6) * 0.08 * (x + 0.45)); }
    a.needsUpdate = true;
  }

  after(dt) { this.smoke.update(dt); this.dust.update(dt); this._waveFlag(); }

  dispose() { if (this.engine) this.engine.stop(); this.hud.clearButtons(); }

  state() { return { phase: this.phase, row: this.row, x: +this.pos.x.toFixed(2), z: +this.pos.z.toFixed(2), off: +(this.pos.x - (this.rowX || 0)).toFixed(2), rows: this.rowQ.map((q) => +q.toFixed(2)) }; }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase !== 'row') return s;
    // steer the plough onto the line, in screen terms (right = +x going -z, -x going +z)
    const pl = new THREE.Vector3(0, 0, -0.6); this.tr.root.localToWorld(pl); this.group.worldToLocal(pl);
    const sgn = this.dir < 0 ? 1 : -1;
    const err = (pl.x - this.rowX) * sgn;                  // how far right of the line
    const rate = Math.sin(this.head) * sgn;                // moving right (per m/s of speed)
    let u = err * 1.0 + rate * 2.2;                        // > 0: go left
    if (kind === 'dalig') {
      // late and clumsy: reacts to where it was a second ago, overshoots, often lets go
      // a distracted driver: looks away two seconds out of three, and lets small errors be
      if (Math.floor(this.t / 1.0) % 3 !== 0 || Math.abs(err) < 0.5) u = 0;
    }
    if (u > 0.08) s.left = true; else if (u < -0.08) s.right = true;
    return s;
  }
}
