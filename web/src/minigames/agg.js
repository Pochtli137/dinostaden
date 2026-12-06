// Samla ägg, in the barn: thirteen heaps of hay, eight eggs hidden in them,
// thirty seconds. Run into a heap and it bursts; an egg flies up into the
// row of eggs at the top. Heaps with an egg glint now and then; the empty
// ones have a chick that runs out. The hens walk about and flee from her.
//
// Controls: arrows/WASD, or hold the mouse or a finger where she should run.
// Score: eggs found of eight (all eight before time: a little extra).

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, Puffs, pbr, clamp, smooth, steer, hayMaterial, strawCarpet, loadHeroine, loadAnimal, blankInput, damp, wrapAngle } from './kit.js';

const TIME = 30, EGGS = 8;
const AREA = { x0: -5, x1: 5, z0: -3.8, z1: 3.8 };
const SPEED = 3.4;
const HEAPS = [[-3.6, -2.6], [-1.2, -2.9], [1.5, -2.5], [3.8, -2.8], [-4.0, 0.2], [-1.6, 0.3], [0.9, -0.3], [3.3, 0.4], [-2.9, 2.7], [0.2, 2.6], [3.0, 2.9], [4.3, -0.9], [-1.4, 1.6]];
const BALES = [[-0.2, -1.4, 0.3], [2.3, 1.6, -0.4], [-3.1, -1.2, 1.2]];   // x, z, yaw

export default class Agg extends MiniGame {
  static id = 'agg';

  async build() {
    const G = this.group;
    this.thresholds = [0.3, 0.7, 0.96];
    this.phase = 'intro'; this.pt = 0;
    this.found = 0;
    const tex = '/assets/minigames/tex/';

    // floor and walls of the barn
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 9.2), pbr('weathered_planks', [4, 3.2], { base: tex, color: 0xb59a7a }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; if (this.full) G.add(floor);   // on the farm: the barn's own floor
    strawCarpet(G, 2600, AREA);
    if (this.full) {
      const wm = pbr('rough_pine_door', [3, 1], { base: tex, color: 0xa0522d });
      const wall = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, 0.12), wm); m.position.set(x, 1.2, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; G.add(m); };
      wall(11.6, 0, -4.6, 0); wall(9.2, -5.8, 0, Math.PI / 2); wall(9.2, 5.8, 0, Math.PI / 2);
      const beamM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
      for (const x of [-5.8, -2, 2, 5.8]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), beamM); p.position.set(x, 1.3, -4.5); p.castShadow = true; G.add(p); }
      const trim = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.16, 0.2), beamM); trim.position.set(0, 2.45, -4.6); G.add(trim);
    }
    // bales to run round
    this.obst = [];
    const baleM = hayMaterial();
    for (const [x, z, yaw] of BALES) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.55), baleM); b.position.set(x, 0.25, z); b.rotation.y = yaw; b.castShadow = true; b.receiveShadow = true; G.add(b);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.51, 0.56), new THREE.MeshStandardMaterial({ color: 0x8a2a1a }));
      for (const dx of [-0.3, 0.3]) { const s = strap.clone(); s.position.set(x + Math.cos(yaw) * dx, 0.25, z - Math.sin(yaw) * dx); s.rotation.y = yaw; G.add(s); }
      this.obst.push({ x, z, r: 0.62 });
    }
    // a feed trough by the wall
    const tr = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 0.5), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.8 }));
    tr.position.set(-0.3, 0.175, -4.15); tr.castShadow = true; G.add(tr);

    // the heaps: eggs in eight, a chick in the others
    const order = HEAPS.map((_, i) => i).sort(() => this.rng() - 0.5);
    const eggIn = new Set(order.slice(0, EGGS));
    this.heaps = HEAPS.map(([x, z], i) => this._heap(x, z, eggIn.has(i)));
    this.hay = new Bits(G, { n: 260, geo: new THREE.BoxGeometry(0.006, 0.006, 0.12), mat: new THREE.MeshStandardMaterial({ color: 0xe0bd5c, roughness: 0.9 }), gravity: -5, drag: 1.2, life: 1.4 });
    this.dust = new Puffs(G, { n: 120, size: 0.35, color: 0xe8d6a8, opacity: 0.35, rise: 0.15, life: 1.4 });
    this.glints = new Puffs(G, { n: 40, size: 0.16, color: 0xfff6c0, opacity: 0.9, rise: 0.1, life: 0.7 });
    this.eggGeo = new THREE.SphereGeometry(1, 20, 14);
    this.eggM = new THREE.MeshStandardMaterial({ color: 0xf2e3c8, roughness: 0.45 });
    this.flying = [];

    // her, the hens, the chicks
    this.girl = await loadHeroine();
    this.girl.root.position.set(0, 0, 3.4); this.girl.root.rotation.y = Math.PI;
    G.add(this.girl.root);
    this.pos = new THREE.Vector3(0, 0, 3.4); this.head = Math.PI; this.vel = 0;
    this.hens = [];
    for (const [x, z] of [[-2.5, -0.9], [2.0, -1.2], [4.2, 1.8]]) {
      const h = await loadAnimal('hona');
      h.root.position.set(x, 0, z); G.add(h.root);
      this.hens.push({ f: h, pos: h.root.position, head: this.rng() * 6, goal: null, wait: this.rng() * 2, flee: 0 });
    }
    this.chicks = [];
    this.hud.count(EGGS, ICON.egg);
    this.cam(this._camPos(), this._camTgt(), 0);
    this.camera.fov = 48; this.camera.updateProjectionMatrix();
  }

  _heap(x, z, egg) {
    const geo = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i);
      const k = 1 + 0.12 * Math.sin(a * 3 + x) + 0.08 * Math.sin(a * 7 + z) + (Math.random() - 0.5) * 0.06;
      p.setXYZ(i, p.getX(i) * k, y * (1 + (Math.random() - 0.5) * 0.08), p.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, hayMaterial());
    const s = 0.62 + Math.random() * 0.2;
    m.scale.set(s, 0.52 + Math.random() * 0.16, s * (0.9 + Math.random() * 0.2));
    m.position.set(x, 0, z); m.rotation.y = Math.random() * 6; m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
    // straws sticking out of it
    const n = 140;
    strawCarpet(this.group, n, null, { onto: () => { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * s * 0.95; const h = m.scale.y * Math.sqrt(Math.max(0, 1 - (r / s) ** 2)); return { x: x + Math.cos(a) * r, y: h * 0.96, z: z + Math.sin(a) * r, tilt: 1.4 }; } });
    return { x, z, r: s, mesh: m, egg, searched: false, glintT: 1 + Math.random() * 3, base: m.scale.clone(), squash: 0 };
  }

  _camPos() { return new THREE.Vector3(clamp(this.pos.x * 0.7, -2.8, 2.8), 6.0, clamp(this.pos.z * 0.6, -1.4, 1.8) + 4.4); }
  _camTgt() { return new THREE.Vector3(clamp(this.pos.x * 0.7, -2.8, 2.8), 0, clamp(this.pos.z * 0.6, -1.4, 1.8) + 0.1); }

  tick(dt, inp) {
    this.pt += dt;
    this.hay.update(dt); this.dust.update(dt); this.glints.update(dt);
    this.cam(this._camPos(), this._camTgt(), 3, dt);
    if (this.phase === 'intro') {
      this.hud.hint([ICON.key('←'), ICON.key('↑'), ICON.key('→')], 'tap');
      this.phase = 'play'; this.pt = 0;
    }
    const left = Math.max(0, TIME - this.pt);
    this.hud.timer(this.phase === 'play' ? left / TIME : null);
    if (this.phase === 'play') this._move(dt, inp);
    else { this.vel = damp(this.vel, 0, 8, dt); }
    this._anim(dt);
    this._hens(dt);
    this._chicks(dt);
    this._heaps(dt);
    this._fly(dt);
    if (this.phase === 'play' && (left <= 0 || this.found >= EGGS)) {
      this.phase = 'end'; this.pt = 0; this.timeLeft = left;
      this.hud.timer(null); this.hud.hideHint();
      if (this.found >= EGGS) { this.sfx.great(); this.hud.flash('good'); this.girl.play('dance'); }
      else this.sfx.ding();
    }
    if (this.phase === 'end' && this.pt > 1.6 && !this.flying.length) {
      const bonus = this.found >= EGGS ? clamp(this.timeLeft / TIME, 0, 0.3) * 0.1 : 0;
      this.finish(this.found / EGGS * 0.97 + bonus, { eggs: this.found, of: EGGS, left: +this.timeLeft.toFixed(1) });
    }
  }

  _move(dt, inp) {
    const s = steer(inp, this.camera, this.group, this.pos);
    if (s) {
      this.hud.hideHint();
      const want = Math.atan2(s.x, s.z);
      this.head += clamp(wrapAngle(want - this.head), -10 * dt, 10 * dt);
      this.vel = damp(this.vel, SPEED * s.k, 10, dt);
    } else this.vel = damp(this.vel, 0, 10, dt);
    this.pos.x += Math.sin(this.head) * this.vel * dt;
    this.pos.z += Math.cos(this.head) * this.vel * dt;
    this.pos.x = clamp(this.pos.x, AREA.x0 + 0.3, AREA.x1 - 0.3);
    this.pos.z = clamp(this.pos.z, AREA.z0 + 0.2, AREA.z1 - 0.2);
    for (const o of this.obst) {
      const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d = Math.hypot(dx, dz);
      if (d < o.r + 0.3) { const k = (o.r + 0.3) / (d || 1); this.pos.x = o.x + dx * k; this.pos.z = o.z + dz * k; }
    }
  }

  _anim(dt) {
    const g = this.girl;
    g.root.position.copy(this.pos);
    g.root.rotation.y = this.head;
    if (this.phase !== 'end') {
      if (this.vel > 2.2) g.play('jog', { speed: this.vel / 3.6 });
      else if (this.vel > 0.35) g.play('walk', { speed: Math.max(0.8, this.vel / 1.2) });
      else g.play('idle');
    }
    g.update(dt);
  }

  _heaps(dt) {
    for (const h of this.heaps) {
      // squash back after a search, flatter than before
      if (h.squash > 0) {
        h.squash = Math.max(0, h.squash - dt * 2.5);
        const k = smooth(h.squash);
        h.mesh.scale.set(h.base.x * (1.25 + k * 0.2), h.base.y * (0.45 - k * 0.15), h.base.z * (1.25 + k * 0.2));
      }
      if (h.searched) continue;
      // a glint now and then where an egg is
      if (h.egg) {
        h.glintT -= dt;
        if (h.glintT <= 0) { h.glintT = 2.5 + Math.random() * 2.5; this.glints.spawn(new THREE.Vector3(h.x + (Math.random() - 0.5) * h.r, h.base.y * 0.85, h.z + (Math.random() - 0.5) * h.r), new THREE.Vector3(0, 0.2, 0), { s: 1.2 }); this.sfx.tone(2600, 0.12, 'sine', 0.04); }
      }
      if (this.phase !== 'play') continue;
      if (Math.hypot(this.pos.x - h.x, this.pos.z - h.z) < h.r + 0.15) this._search(h);
    }
  }

  _search(h) {
    h.searched = true; h.squash = 1;
    h.mesh.material = h.mesh.material.clone(); h.mesh.material.color.setRGB(0.62, 0.56, 0.48); h.mesh.material.userData = {};
    const at = new THREE.Vector3(h.x, h.base.y * 0.6, h.z);
    this.hay.burst(at, 40, 2.2, 3.2);
    this.dust.burst(at, 10, 0.8, 0.3);
    this.sfx.rustle();
    if (h.egg) {
      const e = new THREE.Mesh(this.eggGeo, this.eggM); e.scale.set(0.06, 0.08, 0.06); e.position.copy(at); e.castShadow = true;
      this.group.add(e);
      this.flying.push({ m: e, t: 0, from: at.clone() });
      this.sfx.pop();
    } else this._chick(h);
  }

  _fly(dt) {
    for (const f of this.flying) {
      f.t += dt;
      const k = f.t;
      if (k < 0.55) {
        const e = smooth(k / 0.55);
        f.m.position.set(f.from.x, f.from.y + e * 1.1, f.from.z);
        f.m.rotation.set(0, k * 8, Math.sin(k * 12) * 0.4);
        f.m.scale.set(0.06 * (1 + e), 0.08 * (1 + e), 0.06 * (1 + e));
      } else if (!f.popped) {
        f.popped = true;
        this.found++;
        this.hud.setCount(this.found);
        this.hud.popAt(ICON.egg(true), this.W(f.m.position.x, f.m.position.y, f.m.position.z), this.camera);
        this.sfx.good(); this.hud.flash('good');
      }
      if (f.popped) f.m.scale.multiplyScalar(Math.exp(-dt * 12));
    }
    const keep = [];
    for (const f of this.flying) { if (f.t > 0.9) { this.group.remove(f.m); } else keep.push(f); }
    this.flying = keep;
  }

  async _chick(h) {
    const c = await loadAnimal('kyckling');
    if (!this.group) return;
    c.root.position.set(h.x, 0, h.z);
    this.group.add(c.root);
    const a = Math.atan2(h.x - this.pos.x, h.z - this.pos.z) + (Math.random() - 0.5);
    this.chicks.push({ f: c, head: a, t: 0 });
    this.sfx.tone(2200, 0.08, 'sine', 0.08, 0, 2800); this.sfx.tone(2400, 0.08, 'sine', 0.08, 0.12, 3000);
  }

  _chicks(dt) {
    for (const c of this.chicks) {
      c.t += dt;
      const sp = c.t < 2.5 ? 1.6 : 0;
      c.f.play(sp ? 'gallop' : (Math.sin(c.t + c.head) > 0 ? 'peck' : 'idle'));
      const p = c.f.root.position;
      p.x = clamp(p.x + Math.sin(c.head) * sp * dt, AREA.x0 + 0.2, AREA.x1 - 0.2);
      p.z = clamp(p.z + Math.cos(c.head) * sp * dt, AREA.z0 + 0.2, AREA.z1 - 0.2);
      c.f.root.rotation.y = c.head;
      c.f.update(dt);
    }
  }

  _hens(dt) {
    for (const h of this.hens) {
      const dx = h.pos.x - this.pos.x, dz = h.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      let sp = 0;
      if (d < 1.6 && this.phase === 'play') {
        if (h.flee <= 0) this.sfx.cluck();
        h.flee = 1.2; h.goal = null;
      }
      if (h.flee > 0) {
        h.flee -= dt;
        h.head += clamp(wrapAngle(Math.atan2(dx, dz) - h.head), -8 * dt, 8 * dt);
        sp = 2.4;
      } else if (h.goal) {
        const gx = h.goal.x - h.pos.x, gz = h.goal.z - h.pos.z, gd = Math.hypot(gx, gz);
        if (gd < 0.2) { h.goal = null; h.wait = 1 + Math.random() * 3; }
        else { h.head += clamp(wrapAngle(Math.atan2(gx, gz) - h.head), -4 * dt, 4 * dt); sp = 0.7; }
      } else {
        h.wait -= dt;
        if (h.wait <= 0) h.goal = { x: AREA.x0 + 0.5 + Math.random() * (AREA.x1 - AREA.x0 - 1), z: AREA.z0 + 0.5 + Math.random() * (AREA.z1 - AREA.z0 - 1) };
      }
      h.pos.x = clamp(h.pos.x + Math.sin(h.head) * sp * dt, AREA.x0 + 0.2, AREA.x1 - 0.2);
      h.pos.z = clamp(h.pos.z + Math.cos(h.head) * sp * dt, AREA.z0 + 0.2, AREA.z1 - 0.2);
      for (const o of this.obst) { const ox = h.pos.x - o.x, oz = h.pos.z - o.z, od = Math.hypot(ox, oz); if (od < o.r + 0.15) { const k = (o.r + 0.15) / (od || 1); h.pos.x = o.x + ox * k; h.pos.z = o.z + oz * k; } }
      h.f.root.rotation.y = h.head;
      h.f.play(sp > 1.5 ? 'gallop' : sp > 0 ? 'gallop' : (Math.sin(this.t * 0.7 + h.head * 3) > 0 ? 'peck' : 'idle'), { speed: sp > 1.5 ? 1.4 : 0.7 });
      h.f.update(dt);
    }
  }

  after(dt) { this.hay.update(dt); this.dust.update(dt); this.glints.update(dt); this._anim(dt); this._hens(dt); this._chicks(dt); }

  state() { return { phase: this.phase, t: +this.pt.toFixed(1), found: this.found, pos: [+this.pos.x.toFixed(2), +this.pos.z.toFixed(2)], searched: this.heaps.filter((h) => h.searched).length }; }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase !== 'play') return s;
    const good = kind === 'bra';
    if (good) {
      // the nearest heap not yet searched, round the bales
      let best = null, bd = 1e9;
      for (const h of this.heaps) { if (h.searched) continue; const d = Math.hypot(h.x - this.pos.x, h.z - this.pos.z); if (d < bd) { bd = d; best = h; } }
      if (!best) return s;
      this._goTo(s, best.x, best.z);
    } else {
      // wanders: a new random spot every 3 s, and stands still half the time
      this._wt = (this._wt || 0) - dt;
      if (this._wt <= 0 || !this._wg) { this._wt = 3; this._wg = { x: AREA.x0 + 1 + this.rng() * 8, z: AREA.z0 + 1 + this.rng() * 6 }; }
      if (Math.floor(this.t / 1.5) % 2 === 0) this._goTo(s, this._wg.x, this._wg.z);
    }
    return s;
  }

  // keys towards a point (the camera looks along -z, so up is -z)
  _goTo(s, x, z) {
    let dx = x - this.pos.x, dz = z - this.pos.z;
    for (const o of this.obst) {
      const ox = this.pos.x - o.x, oz = this.pos.z - o.z, od = Math.hypot(ox, oz);
      if (od < o.r + 0.9) { dx += (ox / od) * 1.2; dz += (oz / od) * 1.2; }
    }
    const d = Math.hypot(dx, dz) || 1;
    s.x = dx / d; s.y = -dz / d;
  }
}
