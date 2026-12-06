// Fånga grisen, in the muddy yard: the pig runs off, dodges when she gets
// close and tires after a dash. Get near and dive (the button, Space) to
// catch it. Three times; it wriggles free after each catch and is a little
// quicker. 60 seconds.
//
// Controls: arrows/WASD or hold the mouse/finger where she should run;
// Space, or the big button, dives.
// Score: 60 % catches of three, 40 % time left (of 40 s) when all three are caught.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, Puffs, pbr, clamp, steer, loadHeroine, loadAnimal, blankInput, damp, wrapAngle, smooth } from './kit.js';

const TIME = 60, CATCHES = 3;
const AREA = { x0: -6.5, x1: 6.5, z0: -5, z1: 5 };
const MUD = { x: 0.5, z: 0.3, rx: 2.8, rz: 2.0 };
const RUN = 4.7, PIG = [4.5, 4.9, 5.3], DIVE_T = 0.7;

export default class Gris extends MiniGame {
  static id = 'gris';

  async build() {
    const G = this.group;
    this.thresholds = [0.2, 0.6, 0.9];
    this.phase = 'intro'; this.pt = 0; this.caught = 0;
    const tex = '/assets/minigames/tex/';
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(22, 18), pbr('forrest_ground_01', [5, 4], { base: tex, color: 0xb0a080 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; if (this.full) G.add(ground);   // on the farm: the yard's own gravel
    // the mud: an oval with soft edges (alpha from a canvas)
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 60, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.75, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const am = new THREE.CanvasTexture(c);
    const mudM = pbr('brown_mud_02', 2, { base: tex, color: 0xb08a68, normal: 1.5 }); mudM.alphaMap = am; mudM.transparent = true; mudM.roughness = 0.35; mudM.roughnessMap = null; mudM.depthWrite = false;
    const mud = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mudM);
    mud.rotation.x = -Math.PI / 2; mud.scale.set(MUD.rx * 1.15, MUD.rz * 1.15, 1); mud.position.set(MUD.x, 0.015, MUD.z); mud.receiveShadow = true; G.add(mud);
    // the fence round the yard
    this.walls = [[AREA.x0, AREA.z0, AREA.x1, AREA.z0], [AREA.x1, AREA.z0, AREA.x1, AREA.z1], [AREA.x1, AREA.z1, AREA.x0, AREA.z1], [AREA.x0, AREA.z1, AREA.x0, AREA.z0]];
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.85 });
    for (const [x0, z0, x1, z1] of this.walls) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.6);
      for (let i = 0; i <= n; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), wood); p.position.set(x0 + (x1 - x0) * i / n, 0.55, z0 + (z1 - z0) * i / n); p.castShadow = true; G.add(p); }
      for (const y of [0.35, 0.7, 1.0]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, len), wood); r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); r.rotation.y = Math.atan2(x1 - x0, z1 - z0); r.castShadow = true; G.add(r); }
    }
    // things in the yard: a trough, a barrel, a straw heap (round obstacles)
    this.obst = [];
    const trough = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.5), wood); trough.position.set(-4.4, 0.2, -3.6); trough.castShadow = true; G.add(trough); this.obst.push({ x: -4.4, z: -3.6, r: 0.8 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 16), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.8 })); barrel.position.set(4.6, 0.45, 3.3); barrel.castShadow = true; G.add(barrel); this.obst.push({ x: 4.6, z: 3.3, r: 0.45 });
    const heap = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd6b45a, roughness: 0.95 })); heap.scale.y = 0.7; heap.position.set(4.3, 0, -3.3); heap.castShadow = true; G.add(heap); this.obst.push({ x: 4.3, z: -3.3, r: 0.9 });
    if (this.full) {
      // a sty at the back
      const sty = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 1.6), pbr('rough_pine_door', [2, 1], { base: tex, color: 0xa0522d })); sty.position.set(-1.5, 0.9, -6.6); sty.castShadow = true; sty.receiveShadow = true; G.add(sty);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.12, 2.0), new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.8 })); roof.position.set(-1.5, 1.9, -6.5); roof.rotation.x = 0.2; roof.castShadow = true; G.add(roof);
    }

    this.mudBits = new Bits(G, { n: 220, size: 0.035, color: 0x5a4030, gravity: -9, drag: 0.6, life: 0.9 });
    this.splash = new Puffs(G, { n: 80, size: 0.45, color: 0x6a5240, opacity: 0.35, rise: 0.1, life: 0.9 });
    this.girl = await loadHeroine();
    G.add(this.girl.root);
    this.pos = new THREE.Vector3(-4, 0, 3); this.head = Math.PI * 0.8; this.vel = 0;
    this.dive = 0; this.recover = 0;
    this.pig = await loadAnimal('gris');
    this.pig.root.scale.setScalar(1.15);
    G.add(this.pig.root);
    this.pp = new THREE.Vector3(2.5, 0, -1); this.ph = 0; this.pv = 0; this.stam = 3; this.tired = 0; this.juke = 0; this.held = 0; this.free = 0;
    this.hud.count(CATCHES, ICON.pig);
    this.diveBtn = this.hud.button('dyk', `<div style="width:100%;height:100%;display:grid;place-items:center">${ICON.hand('tap')}</div>`, { right: '5%', bottom: '7%', size: 'min(24vw, 160px)' });
    this.cam(this._camPos(), this._camTgt(), 0, 0, 50);
  }

  _camPos() { const c = this._focus(); return new THREE.Vector3(c.x, 7.0, c.z + 6.4); }
  _camTgt() { const c = this._focus(); return new THREE.Vector3(c.x, 0, c.z + 0.4); }
  _focus() { const c = this.pos.clone().lerp(this.pp, 0.4); c.x = clamp(c.x, -2.5, 2.5); c.z = clamp(c.z, -2.2, 2.2); return c; }

  _inMud(p) { return ((p.x - MUD.x) / MUD.rx) ** 2 + ((p.z - MUD.z) / MUD.rz) ** 2 < 1; }

  tick(dt, inp) {
    this.pt += dt;
    this.mudBits.update(dt); this.splash.update(dt);
    if (this.phase === 'intro') { this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('Mellanslag', 300)], 'tap'); this.phase = 'play'; this.pt = 0; }
    const left = Math.max(0, TIME - this.pt);
    if (this.phase === 'play') { this.hud.timer(left / TIME); this._her(dt, inp); this._pigAI(dt); }
    else if (this.phase === 'caught') this._held(dt);
    else this.vel = damp(this.vel, 0, 6, dt);
    this._anim(dt);
    this.cam(this._camPos(), this._camTgt(), 2.5, dt);
    if (this.phase === 'play' && left <= 0) this._end(0);
    if (this.phase === 'end' && this.pt > 1.8) this.finish(this.caught / CATCHES * 0.6 + (this.caught >= CATCHES ? 0.4 * clamp(this.left / 40, 0, 1) : 0), { caught: this.caught, of: CATCHES, left: +this.left.toFixed(1) });
  }

  _end(left) { this.phase = 'end'; this.pt = 0; this.left = left; this.hud.timer(null); this.hud.hideHint(); this.hud.clearButtons(); }

  _her(dt, inp) {
    const mud = this._inMud(this.pos) ? 0.72 : 1;
    if (this.dive > 0) {
      // the dive: forward, fast, no steering
      this.dive -= dt;
      const k = 1 - this.dive / DIVE_T;
      const sp = 6.0 * (1 - k) * mud;
      this.pos.x += Math.sin(this.head) * sp * dt; this.pos.z += Math.cos(this.head) * sp * dt;
      if (k > 0.1 && k < 0.6 && this.free <= 0 && this.pos.distanceTo(this.pp) < 0.85) { this._catch(); return; }
      if (this.dive <= 0) {
        this.recover = 1.1;   // a miss: she lies there a moment
        if (this._inMud(this.pos)) { this.mudBits.burst(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 30, 2.2, 3); this.splash.burst(this.pos.clone(), 6, 0.8, 0.2); this.sfx.thump(); this.sfx.hiss(0.3, 600, 1, 0.2); }
        else { this.sfx.thump(); this.splash.burst(this.pos.clone(), 4, 0.6, 0.2); }
      }
    } else if (this.recover > 0) { this.recover -= dt; this.vel = damp(this.vel, 0, 10, dt); }
    else {
      const s = steer(inp, this.camera, this.group, this.pos);
      if (s) { this.hud.hideHint(); this.head += clamp(wrapAngle(Math.atan2(s.x, s.z) - this.head), -10 * dt, 10 * dt); this.vel = damp(this.vel, RUN * s.k * mud, 8, dt); }
      else this.vel = damp(this.vel, 0, 8, dt);
      this.pos.x += Math.sin(this.head) * this.vel * dt; this.pos.z += Math.cos(this.head) * this.vel * dt;
      const want = inp.pressed.has('Space') || inp.pressed.has('Enter') || inp.buttonsPressed.has('dyk');
      if (want) { this.dive = DIVE_T; if (this.pos.distanceTo(this.pp) < 2.8 && this.tired <= 0 && Math.random() < 0.6) { this.juke = 0.45; this.jukeDir = Math.random() < 0.5 ? 1 : -1; } this.vel = 0; this.girl.play('roll', { once: true, fade: 0.08, restart: true, speed: 1.3 }); this.sfx.swish(); this.hud.hideHint(); }
      if (mud < 1 && this.vel > 2 && Math.random() < dt * 12) this.mudBits.spawn(this.pos.clone().add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3((Math.random() - 0.5) * 1.5, 1.5 + Math.random(), (Math.random() - 0.5) * 1.5));
    }
    this._keep(this.pos, 0.35);
  }

  _keep(p, r) {
    p.x = clamp(p.x, AREA.x0 + r, AREA.x1 - r); p.z = clamp(p.z, AREA.z0 + r, AREA.z1 - r);
    for (const o of this.obst) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < o.r + r) { const k = (o.r + r) / (d || 1); p.x = o.x + dx * k; p.z = o.z + dz * k; } }
  }

  _pigAI(dt) {
    const to = this.pp.clone().sub(this.pos); to.y = 0;
    const d = to.length();
    const max = PIG[Math.min(this.caught, PIG.length - 1)];
    let want = null, sp = 0;
    this.tired = Math.max(0, this.tired - dt);
    if (this.free > 0) {
      // just got loose: a dash for the open middle, out of reach
      this.free -= dt;
      want = new THREE.Vector3(MUD.x - this.pp.x, 0, MUD.z - this.pp.z).add(to.clone().normalize().multiplyScalar(2)).normalize();
      this.ph += clamp(wrapAngle(Math.atan2(want.x, want.z) - this.ph), -9 * dt, 9 * dt);
      this.pv = damp(this.pv, max * 1.1, 6, dt);
      this.pp.x += Math.sin(this.ph) * this.pv * dt; this.pp.z += Math.cos(this.ph) * this.pv * dt;
      this._keep(this.pp, 0.4);
      return;
    }
    if (d < 5.5) {
      // away from her, away from the fences
      want = to.clone().normalize();
      const wall = new THREE.Vector3();
      if (this.pp.x - AREA.x0 < 1.6) wall.x += 1.6 - (this.pp.x - AREA.x0);
      if (AREA.x1 - this.pp.x < 1.6) wall.x -= 1.6 - (AREA.x1 - this.pp.x);
      if (this.pp.z - AREA.z0 < 1.6) wall.z += 1.6 - (this.pp.z - AREA.z0);
      if (AREA.z1 - this.pp.z < 1.6) wall.z -= 1.6 - (AREA.z1 - this.pp.z);
      want.addScaledVector(wall, 1.4);
      for (const o of this.obst) { const ox = this.pp.x - o.x, oz = this.pp.z - o.z, od = Math.hypot(ox, oz); if (od < o.r + 1.2) want.add(new THREE.Vector3(ox, 0, oz).normalize().multiplyScalar(1.2)); }
      // a dodge to the side when she is close
      if (d < 2.4 && this.juke <= 0 && this.tired <= 0) { this.juke = 0.5; this.jukeDir = Math.random() < 0.5 ? 1 : -1; this.sfx.oink(); }
      if (this.juke > 0) { this.juke -= dt; want.add(new THREE.Vector3(-to.z, 0, to.x).normalize().multiplyScalar(1.6 * this.jukeDir)); }
      else this.juke = Math.max(-0.8, this.juke - dt) && this.juke;
      want.normalize();
      // stamina: a dash, then a rest
      if (this.tired > 0) sp = max * 0.45;
      else { sp = max; this.stam -= dt; if (this.stam <= 0) { this.tired = 1.3; this.stam = 2.6 + Math.random(); } }
    } else {
      this.stam = Math.min(3, this.stam + dt);
      this._wt = (this._wt || 0) - dt;
      if (this._wt <= 0) { this._wt = 1.5 + Math.random() * 2; this._wa = Math.random() * Math.PI * 2; this._ws = Math.random() < 0.5 ? 0.8 : 0; }
      want = new THREE.Vector3(Math.sin(this._wa), 0, Math.cos(this._wa)); sp = this._ws;
    }
    if (want) this.ph += clamp(wrapAngle(Math.atan2(want.x, want.z) - this.ph), -9 * dt, 9 * dt);
    this.pv = damp(this.pv, sp, 5, dt);
    this.pp.x += Math.sin(this.ph) * this.pv * dt; this.pp.z += Math.cos(this.ph) * this.pv * dt;
    this._keep(this.pp, 0.4);
    if (this._inMud(this.pp) && this.pv > 2 && Math.random() < dt * 10) this.mudBits.spawn(this.pp.clone().add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3((Math.random() - 0.5) * 1.5, 1.6, (Math.random() - 0.5) * 1.5));
    this._oinkT = (this._oinkT || 2) - dt;
    if (this._oinkT <= 0) { this._oinkT = 2 + Math.random() * 3; this.sfx.oink(); }
  }

  _catch() {
    this.caught++;
    this.hud.setCount(this.caught);
    this.hud.popAt(ICON.check(), this.W(this.pp.x, 1.5, this.pp.z), this.camera, 'big');
    this.sfx.good(); this.sfx.oink(); this.hud.flash('good');
    this.mudBits.burst(this.pp.clone().add(new THREE.Vector3(0, 0.2, 0)), 40, 2.5, 3.5);
    this.splash.burst(this.pp.clone(), 8, 1, 0.3);
    this.dive = 0; this.vel = 0;
    this.phase = 'caught'; this.held = 1.4;
    this.pig.play('jump_loop', { fade: 0.1 });
    this.girl.play('pickup', { once: true, fade: 0.1, restart: true });
  }

  _held(dt) {
    // she holds it a moment, then it wriggles free and runs
    this.held -= dt;
    this.pp.x = this.pos.x + Math.sin(this.head) * 0.7; this.pp.z = this.pos.z + Math.cos(this.head) * 0.7;
    this.ph = this.head + Math.sin(this.held * 30) * 0.3;
    if (this.held <= 0) {
      if (this.caught >= CATCHES) { this._end(Math.max(0, TIME - this.pt)); this.sfx.great(); this.girl.play('dance'); return; }
      this.phase = 'play';
      this.ph = this.head + Math.PI * (Math.random() < 0.5 ? 0.6 : -0.6);
      this.pv = 5; this.stam = 2.4; this.tired = 0; this.free = 2.2;
      this.pp.x += Math.sin(this.ph) * 0.6; this.pp.z += Math.cos(this.ph) * 0.6;
      this.recover = 0.9;
      this.sfx.oink();
    }
  }

  _anim(dt) {
    const g = this.girl;
    g.root.position.copy(this.pos); g.root.rotation.y = this.head;
    if (this.dive <= 0 && this.phase === 'play' && this.recover <= 0) {
      if (this.vel > 3.8) g.play('sprint', { speed: this.vel / 6.5 });
      else if (this.vel > 2.0) g.play('jog', { speed: this.vel / 4.5 });
      else if (this.vel > 0.35) g.play('walk');
      else g.play('idle');
    }
    g.update(dt);
    const p = this.pig;
    p.root.position.copy(this.pp); p.root.rotation.y = this.ph;
    if (this.phase === 'play') {
      if (this.pv > 2.2) p.play('gallop', { speed: this.pv / 3.6 });
      else if (this.pv > 0.3) p.play('walk', { speed: Math.max(0.8, this.pv / 1.2) });
      else p.play(this.tired > 0 ? 'idle' : 'eating');
    }
    p.update(dt);
  }

  after(dt) { this.mudBits.update(dt); this.splash.update(dt); this._anim(dt); }

  dispose() { this.hud.clearButtons(); }

  state() { return { phase: this.phase, t: +this.pt.toFixed(1), caught: this.caught, her: [+this.pos.x.toFixed(1), +this.pos.z.toFixed(1)], pig: [+this.pp.x.toFixed(1), +this.pp.z.toFixed(1)], d: +this.pos.distanceTo(this.pp).toFixed(2), tired: +this.tired.toFixed(1) }; }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase !== 'play' || this.dive > 0) return s;
    const good = kind === 'bra';
    // aim a little ahead of the pig
    const lead = good ? 0.35 : 0;
    const tx = this.pp.x + Math.sin(this.ph) * this.pv * lead, tz = this.pp.z + Math.cos(this.ph) * this.pv * lead;
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz) || 1;
    s.x = dx / d; s.y = -dz / d;
    const ang = Math.abs(wrapAngle(Math.atan2(dx, dz) - this.head));
    const dist = this.pos.distanceTo(this.pp);
    if (good ? (dist < 1.9 && ang < 0.35) : (dist < 3.2 && Math.random() < dt * 3)) s.pressed.add('Space');
    return s;
  }
}
