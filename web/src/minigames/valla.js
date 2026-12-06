// Valla får, in the pasture: she is the dog. The six sheep run from it and
// keep together; get them all into the pen in the corner before the sun
// goes round (60 s). A sheep in the pen stays there.
//
// Controls: arrows/WASD, or hold the mouse or a finger where the dog should run.
// Score: 85 % sheep in, 15 % time left when all are in.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Puffs, pbr, clamp, steer, loadAnimal, blankInput, damp, wrapAngle } from './kit.js';

const TIME = 60, N = 6;
const AREA = { x0: -11, x1: 11, z0: -8, z1: 8 };
const PEN = { x0: 6, x1: 10.4, z0: -7.4, z1: -3.2, gate: [6, -5.9, 6, -4.1] };   // gate: the opening on its west side
const DOG = 6.2, SHEEP_RUN = 3.6, SHEEP_WALK = 0.6, FEAR = 4.2;

export default class Valla extends MiniGame {
  static id = 'valla';

  async build() {
    const G = this.group;
    this.thresholds = [0.25, 0.55, 0.85];
    this.phase = 'intro'; this.pt = 0; this.inPen = 0;
    // the pasture
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(40, 32), pbr('leafy_grass', [10, 8], { color: 0xb8d090 }));
    grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; if (this.full) G.add(grass);   // on the farm: the sheep pen's own grass
    const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.06, 0.25, 4), new THREE.MeshStandardMaterial({ color: 0x6f9a44, roughness: 0.9 }), 3000);
    const M = new THREE.Matrix4();
    for (let i = 0; i < 3000; i++) { M.makeRotationY(Math.random() * 6); M.setPosition(AREA.x0 - 3 + Math.random() * 28, 0.1, AREA.z0 - 3 + Math.random() * 22); tufts.setMatrixAt(i, M); }
    tufts.receiveShadow = true; G.add(tufts);
    // fences: the pasture's edge and the pen
    this.walls = [];
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.85 });
    const fence = (x0, z0, x1, z1, collide = true) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / 2));
      for (let i = 0; i <= n; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), wood); p.position.set(x0 + (x1 - x0) * i / n, 0.5, z0 + (z1 - z0) * i / n); p.castShadow = true; G.add(p); }
      for (const y of [0.45, 0.85]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, len), wood); r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); r.rotation.y = ang; r.castShadow = true; G.add(r); }
      if (collide) this.walls.push([x0, z0, x1, z1]);
    };
    if (this.full) {
      fence(AREA.x0, AREA.z0, AREA.x1, AREA.z0); fence(AREA.x1, AREA.z0, AREA.x1, AREA.z1); fence(AREA.x1, AREA.z1, AREA.x0, AREA.z1); fence(AREA.x0, AREA.z1, AREA.x0, AREA.z0);
      const leaf = new THREE.MeshStandardMaterial({ color: 0x4d7a35, roughness: 0.8 });
      for (const [x, z] of [[-14, -6], [-13, 4], [14, 6], [3, -12], [-6, 12], [9, 11]]) {
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.4, 8), wood); tr.position.set(x, 1.2, z); tr.castShadow = true; G.add(tr);
        const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 1), leaf); cr.position.set(x, 3.4, z); cr.castShadow = true; G.add(cr);
      }
    } else this.walls.push([AREA.x0, AREA.z0, AREA.x1, AREA.z0], [AREA.x1, AREA.z0, AREA.x1, AREA.z1], [AREA.x1, AREA.z1, AREA.x0, AREA.z1], [AREA.x0, AREA.z1, AREA.x0, AREA.z0]);
    // the pen, open at the gate
    const P = PEN;
    fence(P.x0, P.z0, P.x1, P.z0); fence(P.x1, P.z0, P.x1, P.z1); fence(P.x1, P.z1, P.x0, P.z1);
    fence(P.x0, P.z1, P.x0, P.gate[3]); fence(P.x0, P.gate[1], P.x0, P.z0);
    // the open gate swung out, and a straw floor in the pen
    this.gate = new THREE.Group(); this.gate.position.set(P.x0, 0, P.gate[1]); G.add(this.gate);
    for (const y of [0.35, 0.75]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 1.8), new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.8 })); r.position.set(0, y, 0.9); r.castShadow = true; this.gate.add(r); }
    this.gate.rotation.y = -1.3;
    const straw = new THREE.Mesh(new THREE.PlaneGeometry(P.x1 - P.x0, P.z1 - P.z0), new THREE.MeshStandardMaterial({ color: 0xd8c07a, roughness: 0.95 }));
    straw.rotation.x = -Math.PI / 2; straw.position.set((P.x0 + P.x1) / 2, 0.01, (P.z0 + P.z1) / 2); straw.receiveShadow = true; G.add(straw);
    // a glow on the pen's floor so it is clear where they go
    this.penGlow = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.5, 40), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.6 }));
    this.penGlow.rotation.x = -Math.PI / 2; this.penGlow.position.set((P.x0 + P.x1) / 2, 0.03, (P.z0 + P.z1) / 2); G.add(this.penGlow);

    // the dog and the sheep
    this.dog = await loadAnimal('hund');
    this.dogPos = new THREE.Vector3(-8, 0, 5); this.dogHead = Math.PI * 0.75; this.dogV = 0;
    G.add(this.dog.root);
    this.dog.root.scale.setScalar(1.35);
    // a ring under the dog: that one is you
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 36), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.85 }));
    this.mark.rotation.x = -Math.PI / 2; G.add(this.mark);
    this.sheep = [];
    const spots = [[-3, 1], [-2, 2.2], [-1.2, 0.6], [-3.6, 2.6], [-2.3, -0.4], [-0.6, 1.9]];
    for (const [x, z] of spots.slice(0, N)) {
      const f = await loadAnimal('far');
      const pos = new THREE.Vector3(x + (this.rng() - 0.5), 0, z + (this.rng() - 0.5));
      f.root.position.copy(pos); G.add(f.root);
      f.play('eating', { fade: 0 }); f.mixer.setTime(this.rng() * 2);
      this.sheep.push({ f, pos, vel: new THREE.Vector3(), head: this.rng() * 6, inPen: false, wander: this.rng() * 6, baa: 2 + this.rng() * 6 });
    }
    this.dust = new Puffs(G, { n: 80, size: 0.4, color: 0xcbb98a, opacity: 0.3, rise: 0.2, life: 1.2 });
    this.hud.count(N, ICON.sheep);
    this.cam(this._camPos(), this._camTgt(), 0, 0, 50);
  }

  _camPos() { const c = this._focus(); return new THREE.Vector3(c.x, 8.5, c.z + 8); }
  _camTgt() { const c = this._focus(); return new THREE.Vector3(c.x, 0, c.z + 0.5); }
  _focus() {
    // between the dog and the sheep still out, kept inside the pasture
    const out = this.sheep ? this.sheep.filter((s) => !s.inPen) : [];
    const c = this.dogPos.clone();
    if (out.length) { const m = new THREE.Vector3(); out.forEach((s) => m.add(s.pos)); m.divideScalar(out.length); c.lerp(m, 0.4); }
    c.x = clamp(c.x, AREA.x0 + 5, AREA.x1 - 5); c.z = clamp(c.z, AREA.z0 + 2, AREA.z1 - 4);
    return c;
  }

  tick(dt, inp) {
    this.pt += dt;
    this.dust.update(dt);
    if (this.phase === 'intro') { this.hud.hint([ICON.key('←'), ICON.key('↑'), ICON.key('→')], 'tap'); this.phase = 'play'; this.pt = 0; }
    const left = Math.max(0, TIME - this.pt);
    if (this.phase === 'play') { this.hud.timer(left / TIME); this._dog(dt, inp); }
    else this.dogV = damp(this.dogV, 0, 6, dt);
    this._dogAnim(dt);
    this._sheep(dt);
    this.penGlow.material.opacity = 0.35 + 0.25 * Math.sin(this.t * 4);
    this.cam(this._camPos(), this._camTgt(), 2, dt);
    if (this.phase === 'play' && (this.inPen >= N || left <= 0)) {
      this.phase = 'end'; this.pt = 0; this.left = left; this.hud.timer(null); this.hud.hideHint();
      if (this.inPen >= N) { this.sfx.great(); this.hud.flash('good'); this.closing = true; } else this.sfx.ding();
    }
    if (this.closing) this.gate.rotation.y = damp(this.gate.rotation.y, 0, 4, dt);
    if (this.phase === 'end' && this.pt > 1.8) this.finish(this.inPen / N * 0.85 + (this.inPen >= N ? 0.15 * clamp(this.left / (TIME * 0.6), 0, 1) : 0), { inPen: this.inPen, of: N, left: +this.left.toFixed(1) });
  }

  _dog(dt, inp) {
    const s = steer(inp, this.camera, this.group, this.dogPos);
    if (s) {
      this.hud.hideHint();
      this.dogHead += clamp(wrapAngle(Math.atan2(s.x, s.z) - this.dogHead), -9 * dt, 9 * dt);
      this.dogV = damp(this.dogV, DOG * s.k, 6, dt);
    } else this.dogV = damp(this.dogV, 0, 8, dt);
    this.dogPos.x += Math.sin(this.dogHead) * this.dogV * dt;
    this.dogPos.z += Math.cos(this.dogHead) * this.dogV * dt;
    this._collide(this.dogPos, 0.3);
    if (this.dogV > 4 && Math.random() < dt * 8) this.dust.spawn(this.dogPos.clone().add(new THREE.Vector3(0, 0.1, 0)), new THREE.Vector3(0, 0.2, 0));
    // a bark now and then when close to sheep
    this._bark = (this._bark || 0) - dt;
    if (this._bark <= 0 && this.sheep.some((q) => !q.inPen && q.pos.distanceTo(this.dogPos) < 2.5)) { this._bark = 1.8; this.sfx.woof(); }
  }

  _dogAnim(dt) {
    const d = this.dog;
    d.root.position.copy(this.dogPos); d.root.rotation.y = this.dogHead;
    this.mark.position.set(this.dogPos.x, 0.03, this.dogPos.z); this.mark.material.opacity = this.phase === 'play' ? 0.6 + 0.25 * Math.sin(this.t * 5) : Math.max(0, this.mark.material.opacity - dt);
    if (this.dogV > 3) d.play('gallop', { speed: this.dogV / 6 });
    else if (this.dogV > 0.4) d.play('walk', { speed: Math.max(0.8, this.dogV / 1.5) });
    else d.play(this.phase === 'end' && this.inPen >= N ? 'idle_2' : 'idle');
    d.update(dt);
  }

  _inPen(p, m = 0) { return p.x > PEN.x0 + m && p.x < PEN.x1 - m && p.z > PEN.z0 + m && p.z < PEN.z1 - m; }

  _sheep(dt) {
    const S = this.sheep;
    const gateC = new THREE.Vector3(PEN.x0, 0, (PEN.gate[1] + PEN.gate[3]) / 2);
    for (const s of S) {
      const acc = new THREE.Vector3();
      const toDog = s.pos.clone().sub(this.dogPos); toDog.y = 0;
      const dd = toDog.length();
      let scared = 0;
      if (!s.inPen && dd < FEAR && this.phase === 'play') { scared = 1 - dd / FEAR; acc.addScaledVector(toDog.normalize(), 14 * scared); }
      // keep apart, keep together
      const c = new THREE.Vector3(); let nc = 0;
      for (const o of S) {
        if (o === s || o.inPen !== s.inPen) continue;
        const d = s.pos.distanceTo(o.pos);
        if (d < 1.0 && d > 0.001) acc.addScaledVector(s.pos.clone().sub(o.pos).normalize(), (1.0 - d) * 10);
        if (d < 6) { c.add(o.pos); nc++; }
      }
      if (nc) { c.divideScalar(nc); acc.addScaledVector(c.sub(s.pos), 0.6 + scared * 1.2); }
      // in the pen: drift to the middle and calm down
      if (s.inPen) acc.addScaledVector(new THREE.Vector3((PEN.x0 + PEN.x1) / 2, 0, (PEN.z0 + PEN.z1) / 2).sub(s.pos), 0.5);
      // near the gate and scared: the opening pulls a little (sheep find gaps)
      else if (scared > 0 && s.pos.distanceTo(gateC) < 3) acc.addScaledVector(gateC.clone().add(new THREE.Vector3(1.5, 0, 0)).sub(s.pos).normalize(), 3);
      // wander when calm
      s.wander += dt * (0.5 + Math.random());
      if (!scared) acc.add(new THREE.Vector3(Math.cos(s.wander), 0, Math.sin(s.wander * 0.7)).multiplyScalar(0.6));
      s.vel.addScaledVector(acc, dt);
      const max = scared ? SHEEP_RUN : SHEEP_WALK;
      s.vel.multiplyScalar(Math.exp(-(scared ? 1.2 : 2.5) * dt));
      if (s.vel.length() > max) s.vel.setLength(max);
      s.pos.addScaledVector(s.vel, dt);
      this._collide(s.pos, 0.4);
      if (s.inPen) { s.pos.x = clamp(s.pos.x, PEN.x0 + 0.5, PEN.x1 - 0.5); s.pos.z = clamp(s.pos.z, PEN.z0 + 0.5, PEN.z1 - 0.5); }
      else if (this._inPen(s.pos, 0.55)) {
        s.inPen = true; this.inPen++;
        this.hud.setCount(this.inPen);
        this.hud.popAt(ICON.check(), this.W(s.pos.x, 1.4, s.pos.z), this.camera);
        this.sfx.baa(); this.sfx.good(); this.hud.flash('good');
      }
      const v = s.vel.length();
      if (v > 0.15) s.head += clamp(wrapAngle(Math.atan2(s.vel.x, s.vel.z) - s.head), -6 * dt, 6 * dt);
      s.f.root.position.copy(s.pos); s.f.root.rotation.y = s.head;
      s.f.play(v > 1.6 ? 'gallop' : v > 0.25 ? 'walk' : 'eating', { speed: v > 1.6 ? v / 3 : 1 });
      s.f.update(dt);
      s.baa -= dt;
      if (s.baa <= 0) { s.baa = 4 + Math.random() * 8; if (scared > 0.3 || Math.random() < 0.3) this.sfx.baa(); }
    }
  }

  // push a point out of every fence (segments), r its radius
  _collide(p, r) {
    for (const [x0, z0, x1, z1] of this.walls) {
      const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz;
      const t = clamp(((p.x - x0) * dx + (p.z - z0) * dz) / l2, 0, 1);
      const cx = x0 + dx * t, cz = z0 + dz * t, ex = p.x - cx, ez = p.z - cz, d = Math.hypot(ex, ez);
      if (d < r) {
        if (d < 1e-4) { p.x += dz / Math.sqrt(l2) * r; p.z -= dx / Math.sqrt(l2) * r; continue; }
        p.x = cx + ex / d * r; p.z = cz + ez / d * r;
      }
    }
    p.x = clamp(p.x, AREA.x0 + r, AREA.x1 - r); p.z = clamp(p.z, AREA.z0 + r, AREA.z1 - r);
  }

  after(dt) { this.dust.update(dt); this._dogAnim(dt); this._sheep(dt); if (this.closing) this.gate.rotation.y = damp(this.gate.rotation.y, 0, 4, dt); }

  state() { return { phase: this.phase, t: +this.pt.toFixed(1), inPen: this.inPen, dog: [+this.dogPos.x.toFixed(1), +this.dogPos.z.toFixed(1)], sheep: this.sheep.map((s) => [+s.pos.x.toFixed(1), +s.pos.z.toFixed(1), s.inPen ? 1 : 0]) }; }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase !== 'play') return s;
    const out = this.sheep.filter((q) => !q.inPen);
    if (!out.length) return s;
    let tx, tz;
    // the gate's mouth, a little outside it
    const mouth = new THREE.Vector3(PEN.x0 - 1.0, 0, (PEN.gate[1] + PEN.gate[3]) / 2);
    if (kind === 'bra') {
      // the sheep furthest from the mouth; get behind it, on the line from the mouth through it
      let far = out[0];
      for (const q of out) if (q.pos.distanceTo(mouth) > far.pos.distanceTo(mouth)) far = q;
      const m = new THREE.Vector3(); out.forEach((q) => m.add(q.pos)); m.divideScalar(out.length);
      const pick = far.pos.distanceTo(m) > 2.5 ? far.pos : m;   // a straggler first, else the flock
      const away = pick.clone().sub(mouth); away.y = 0; away.normalize();
      const behind = pick.clone().addScaledVector(away, 2.6);
      // go round, not through: if the sheep is between the dog and that point, swing wide
      const toB = behind.clone().sub(this.dogPos), toS = pick.clone().sub(this.dogPos);
      if (toS.length() < toB.length() && toB.clone().normalize().dot(toS.clone().normalize()) > 0.6) {
        const side = new THREE.Vector3(-away.z, 0, away.x).multiplyScalar(3.5);
        const a = pick.clone().add(side), b = pick.clone().sub(side);
        const w = a.distanceTo(this.dogPos) < b.distanceTo(this.dogPos) ? a : b;
        tx = w.x; tz = w.z;
      } else { tx = behind.x; tz = behind.z; }
      const d = Math.hypot(tx - this.dogPos.x, tz - this.dogPos.z);
      if (d < 0.4) return s;
      // slow down when close, so the sheep walk rather than scatter
      const k = d < 2 ? 0.5 : 1;
      s.x = (tx - this.dogPos.x) / d * k; s.y = -(tz - this.dogPos.z) / d * k;
    } else {
      // runs straight into the middle of the flock, every time
      const m = new THREE.Vector3(); out.forEach((q) => m.add(q.pos)); m.divideScalar(out.length);
      const d = Math.hypot(m.x - this.dogPos.x, m.z - this.dogPos.z) || 1;
      s.x = (m.x - this.dogPos.x) / d; s.y = -(m.z - this.dogPos.z) / d;
    }
    return s;
  }
}
