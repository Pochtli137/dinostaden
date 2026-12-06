// Mjölka, in the cow's stall: the two big buttons at the bottom are her two
// hands. A ring closes round the one to press next; press when it touches
// (left, right, left, right ...). On the beat the milk squirts into the
// bucket; off the beat or the wrong hand, the cow stamps and turns her head.
// 32 beats, a little faster towards the end, about 25 seconds.
//
// Controls: ← → (A D), or tap/click the buttons.
// Score: each beat 1 (within 0.12 s), 0.6 (within 0.24 s) or 0; the mean.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, Puffs, pbr, clamp, smooth, strawCarpet, loadAnimal, blankInput } from './kit.js';

const BEATS = 32, LEAD = 1.0;
const PERFECT = 0.12, OK = 0.24, LATE = 0.3;

export default class Mjolka extends MiniGame {
  static id = 'mjolka';

  async build() {
    const G = this.group;
    this.thresholds = [0.22, 0.55, 0.85];
    this.phase = 'intro'; this.pt = 0;
    const tex = '/assets/minigames/tex/';
    // beat times: 72 bpm rising to 100
    this.beats = [];
    let t = 2.2;
    for (let i = 0; i < BEATS; i++) { this.beats.push({ t, side: i % 2, q: null }); t += 60 / (72 + 28 * (i / (BEATS - 1))); }
    this.endT = t + 0.6;
    this.milk = 0; this.hits = 0; this.misses = 0;
    this.mt = 0;   // music time

    // the stall
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), pbr('weathered_planks', [3, 2.2], { base: tex, color: 0xb59a7a }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; if (this.full) G.add(floor);   // on the farm: the barn's own floor
    strawCarpet(G, 1400, { x0: -2.6, x1: 2.6, z0: -1.4, z1: 1.8 });
    if (this.full) {
      const wm = pbr('rough_pine_door', [3, 1], { base: tex, color: 0xa0522d });
      const back = new THREE.Mesh(new THREE.BoxGeometry(8, 2.6, 0.12), wm); back.position.set(0, 1.3, -1.3); back.receiveShadow = true; G.add(back);
      const beamM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
      for (const x of [-2.4, 2.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), beamM); post.position.set(x, 0.75, 0.9); post.castShadow = true; G.add(post);
        for (const y of [0.55, 1.15]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 2.3), beamM); rail.position.set(x, y, -0.2); rail.castShadow = true; G.add(rail); }
      }
      // a lantern
      const lant = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0xffe3a0, emissive: 0xffb04a, emissiveIntensity: 1.5 }));
      lant.position.set(-1.6, 1.9, -1.1); G.add(lant);
      const ll = new THREE.PointLight(0xffc070, 2.5, 6, 1.6); ll.position.set(-1.6, 1.8, -0.9); G.add(ll);
      // hay in the manger
      const manger = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 0.6), beamM); manger.position.set(-2.0, 0.6, -0.9); manger.castShadow = true; G.add(manger);
    }
    // the stool and the bucket
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.7 });
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 20), wood); seat.position.set(1.35, 0.32, 0.7); seat.castShadow = true; G.add(seat);
    for (let k = 0; k < 3; k++) { const a = k * 2.1; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.32, 8), wood); leg.position.set(1.35 + Math.cos(a) * 0.11, 0.16, 0.7 + Math.sin(a) * 0.11); leg.rotation.set(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15); leg.castShadow = true; G.add(leg); }
    this.bucket = new THREE.Group(); this.bucket.position.set(0.3, 0, 0.12); G.add(this.bucket);
    const zinc = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide });
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.32, 32, 1, true), zinc); pail.position.y = 0.16; pail.castShadow = true; pail.receiveShadow = true;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), zinc); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.005;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 8, 40), zinc); rim.rotation.x = Math.PI / 2; rim.position.y = 0.32;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.005, 6, 40, Math.PI), zinc); handle.position.y = 0.32; handle.rotation.y = 0.4;
    this.milkTop = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshPhysicalMaterial({ color: 0xfbfbf7, roughness: 0.25, clearcoat: 0.6 }));
    this.milkTop.rotation.x = -Math.PI / 2; this.milkTop.visible = false;
    this.bucket.add(pail, bottom, rim, handle, this.milkTop);

    // the cow, side on, head to the left
    this.cow = await loadAnimal('ko');
    this.cow.root.rotation.y = -Math.PI / 2;
    this.cow.root.position.set(0, 0, -0.2);
    G.add(this.cow.root);
    this.cow.play('eating');
    // her udder (the model's is small): pink, four teats, under the back half
    this.udder = new THREE.Group();
    this.udder.position.set(0.32, 0.62, -0.2);
    const pink = new THREE.MeshStandardMaterial({ color: 0xf0a3a8, roughness: 0.55 });
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), pink); bag.scale.set(0.16, 0.1, 0.14); bag.castShadow = true;
    this.udder.add(bag);
    this.teats = [];
    for (const [x, z] of [[-0.06, 0.06], [0.06, 0.06], [-0.06, -0.06], [0.06, -0.06]]) {
      const t = new THREE.Group(); t.position.set(x, -0.07, z);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.07, 10), pink); m.position.y = -0.035; m.castShadow = true;
      t.add(m); this.udder.add(t); this.teats.push({ g: t, pull: 0 });
    }
    G.add(this.udder);
    this.drops = new Bits(G, { n: 260, size: 0.012, color: 0xffffff, gravity: -9, drag: 0.2, life: 0.6 });
    this.splash = new Puffs(G, { n: 60, size: 0.05, color: 0xffffff, opacity: 0.7, rise: 0.4, life: 0.4 });

    // the hands as two big buttons, with a closing ring on each
    this.hud.input = this.hud.input || null;
    const key = (k) => `<div style="width:100%;height:100%;display:grid;place-items:center">${ICON.key(k)}</div>`;
    this.btnL = this.hud.button('L', key('←'), { left: '6%', bottom: '7%', size: 'min(24vw, 170px)' });
    this.btnR = this.hud.button('R', key('→'), { right: '6%', bottom: '7%', size: 'min(24vw, 170px)' });
    this.rings = [this.btnL, this.btnR].map((b) => {
      const r = document.createElement('div');
      r.style.cssText = 'position:absolute;inset:-6px;border-radius:50%;border:7px solid #ffd36a;opacity:0;pointer-events:none;box-shadow:0 0 18px rgba(255,211,106,.6)';
      b.appendChild(r); return r;
    });
    this.hud.count(0, ICON.drop);
    this.cam(new THREE.Vector3(0.05, 1.3, 2.05), new THREE.Vector3(0.05, 0.45, -0.15), 0, 0, 45);
  }

  tick(dt, inp) {
    this.pt += dt;
    this.drops.update(dt); this.splash.update(dt);
    this.cow.update(dt);
    this.cam(new THREE.Vector3(0.05, 1.3, 2.05), new THREE.Vector3(0.05, 0.45, -0.15), 3, dt, 45);
    if (this.phase === 'intro') { this.hud.hint([ICON.key('←'), ICON.key('→')], 'tap'); this.phase = 'play'; }
    this.mt += dt;
    // presses
    const presses = [];
    if (inp.leftPressed || inp.buttonsPressed.has('L')) presses.push(0);
    if (inp.rightPressed || inp.buttonsPressed.has('R')) presses.push(1);
    // the mouse/finger anywhere on a half of the screen counts too (not on the buttons: they press themselves)
    if (inp.pointer.pressed) presses.push(inp.pointer.x < 0 ? 0 : 1);
    for (const side of presses) this._press(side);
    // beats that went by unpressed
    for (const b of this.beats) {
      if (b.q == null && this.mt > b.t + LATE) { b.q = 0; this.misses++; this._miss(b.side, true); }
    }
    // metronome tick and the rings
    for (const b of this.beats) if (!b.ticked && this.mt >= b.t) { b.ticked = true; this.sfx.tone(b.side ? 880 : 660, 0.05, 'sine', 0.05); }
    const next = [null, null];
    for (const b of this.beats) if (b.q == null && next[b.side] == null) next[b.side] = b;
    for (let s = 0; s < 2; s++) {
      const b = next[s], r = this.rings[s], btn = s ? this.btnR : this.btnL;
      const u = b ? (b.t - this.mt) / LEAD : 9;
      if (b && u < 1 && u > -0.3) {
        const k = Math.max(0, u);
        r.style.opacity = String(Math.min(1, (1 - k) * 2));
        r.style.transform = `scale(${1 + k * 1.3})`;
        btn.classList.toggle('cue', Math.abs(u) * LEAD < OK);
      } else { r.style.opacity = '0'; btn.classList.remove('cue'); }
    }
    // teats spring back
    for (const t of this.teats) { t.pull = Math.max(0, t.pull - dt * 5); t.g.scale.y = 1 + smooth(t.pull) * 0.5; }
    // milk level
    const lvl = clamp(this.milk / (BEATS * 0.85), 0, 1);
    this.milkTop.visible = lvl > 0.01;
    this.milkTop.position.y = 0.1 + lvl * 0.2;
    this.milkTop.scale.setScalar(0.14 + lvl * 0.025);
    this.hud.setCount(0);
    if (this._cowBack && this.pt > this._cowBack) { this._cowBack = 0; this.cow.play('eating'); }
    if (this.mt > this.endT && this.phase === 'play') {
      this.phase = 'end'; this.pt = 0;
      this.hud.clearButtons(); this.hud.hideHint();
      const score = this.beats.reduce((a, b) => a + (b.q || 0), 0) / BEATS;
      this.scoreNow = score;
      if (score > 0.6) { this.sfx.moo(); this.cow.play('idle_2'); this.hud.flash('good'); }
    }
    if (this.phase === 'end' && this.pt > 1.5) this.finish(this.scoreNow, { hits: this.hits, misses: this.misses, of: BEATS, milk: +this.milk.toFixed(1) });
  }

  _press(side) {
    if (this.phase !== 'play') return;
    this.hud.hideHint();
    // the nearest open beat in time
    let best = null, bd = 1e9;
    for (const b of this.beats) { if (b.q != null) continue; const d = Math.abs(b.t - this.mt); if (d < bd) { bd = d; best = b; } }
    if (!best || bd > 0.45) { this._miss(side); return; }    // nothing near: a stray press
    if (best.side !== side || bd > OK) { best.q = 0; this.misses++; this._miss(side); return; }
    best.q = bd <= PERFECT ? 1 : 0.6;
    this.hits++;
    this._squirt(side, best.q);
  }

  _squirt(side, q) {
    const teat = this.teats[side ? 1 : 0];
    teat.pull = 1;
    const p = new THREE.Vector3(); teat.g.getWorldPosition(p); this.group.worldToLocal(p); p.y -= 0.08;
    const n = q === 1 ? 16 : 8;
    for (let i = 0; i < n; i++) this.drops.spawn(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.01, -i * 0.012, (Math.random() - 0.5) * 0.01)), new THREE.Vector3((this.bucket.position.x - p.x) * 1.5, -2.2 - Math.random(), (this.bucket.position.z - p.z) * 1.5), { s: 1 });
    this.splash.burst(new THREE.Vector3(this.bucket.position.x, 0.04 + clamp(this.milk / (BEATS * 0.85), 0, 1) * 0.28, this.bucket.position.z), 4, 0.3, 0.4);
    this.milk += q;
    this.sfx.squirt();
    if (q === 1) this.sfx.tone(side ? 1320 : 1175, 0.1, 'triangle', 0.08);
    const btn = side ? this.btnR : this.btnL;
    const r = btn.getBoundingClientRect();
    this.hud.pop(q === 1 ? ICON.star(true) : ICON.drop(), r.left + r.width / 2, r.top - 40);
  }

  _miss(side, quiet = false) {
    if (!quiet) { this.sfx.bad(); this.hud.flash('bad'); }
    const btn = side ? this.btnR : this.btnL;
    if (btn && btn.isConnected) { const r = btn.getBoundingClientRect(); this.hud.pop(ICON.cross(), r.left + r.width / 2, r.top - 40, 'bad'); }
    if (!quiet || this.misses % 3 === 0) {
      this.cow.play(side ? 'hit_right' : 'hit_left', { once: true, fade: 0.1 });
      this._cowBack = this.pt + 0.9;
      if (!quiet && Math.random() < 0.4) this.sfx.moo();
    }
  }

  after(dt) { this.cow.update(dt); this.drops.update(dt); this.splash.update(dt); }

  dispose() { this.hud.clearButtons(); }

  state() { return { phase: this.phase, mt: +this.mt.toFixed(2), hits: this.hits, misses: this.misses, milk: +this.milk.toFixed(1), judged: this.beats.filter((b) => b.q != null).length }; }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase !== 'play') return s;
    const now = this.mt + dt;   // the press lands in the next tick
    if (kind === 'bra') {
      for (const b of this.beats) {
        if (b.q != null || b.botPressed) continue;
        if (now >= b.t - 0.01) { b.botPressed = true; if (b.side) s.rightPressed = true; else s.leftPressed = true; }
        break;
      }
    } else {
      // presses about once a beat, at a sloppy time and the wrong hand half the time
      this._bn = this._bn ?? 2.4;
      if (now >= this._bn) {
        this._bn = now + 0.45 + Math.random() * 0.6;
        if (Math.random() < 0.5) s.rightPressed = true; else s.leftPressed = true;
      }
    }
    return s;
  }
}
