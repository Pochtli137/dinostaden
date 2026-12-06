// Duka, for the cook outside Den Gyldene Freden (sido/quests/freden.js): four
// places at a long table, the plates already out. For each place she lays
// the fork, the knife and the glass where they belong: the fork to the
// left of the plate, the knife to the right with its edge towards the plate,
// the glass above the knife.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): no clock, a wrong place
// is only "Andra sidan!" and the right place shines, and after a few
// seconds the right place shines by itself.
//
// Controls: ← (A) the left of the plate, → (D) the right, ↑ (W) above the
// knife; or tap the place (the three round buttons do the same).
//
// The set's frame (freden.js places().game): origin at the table's middle,
// the heroine on local +z, local -z towards the restaurant's door.
//
// Score: 0.22 + 0.78 x the share laid right the first time. Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, blankInput, pbr, pointerOnPlane } from './kit.js';

const TOP = 0.76;
const COVERS = [-0.93, -0.31, 0.31, 0.93];     // the places along the table (local x)
const PZ = 0.14;                                // the plates' line (local z)
const ITEMS = ['gaffel', 'kniv', 'glas'];
const SPOT = { gaffel: [-0.2, 0], kniv: [0.2, 0], glas: [0.2, -0.2] };   // from the plate
const KEY = { gaffel: 'left', kniv: 'right', glas: 'up' };
const WORD = { gaffel: 'GAFFEL', kniv: 'KNIV', glas: 'GLAS' };
const HELP = { gaffel: 'Gaffeln till vänster!', kniv: 'Kniven till höger!', glas: 'Glaset ovanför kniven!' };
const SHINE_AFTER = 5;
const ITEM_SCALE = 1.4;

const ICONS = {
  gaffel: '<svg viewBox="0 0 100 100"><rect x="46" y="44" width="8" height="50" rx="4" fill="#d9dde2" stroke="#5b4636" stroke-width="3"/><path d="M34 8 v26 a16 14 0 0 0 32 0 v-26" fill="none" stroke="#d9dde2" stroke-width="6"/><path d="M45 8 v24 M55 8 v24" stroke="#d9dde2" stroke-width="5"/></svg>',
  kniv: '<svg viewBox="0 0 100 100"><rect x="45" y="54" width="10" height="40" rx="4" fill="#3b2a1d"/><path d="M45 56 V14 C45 8 58 8 58 20 V56 Z" fill="#d9dde2" stroke="#5b4636" stroke-width="3"/></svg>',
  glas: '<svg viewBox="0 0 100 100"><path d="M30 10 H70 L64 88 H36 Z" fill="rgba(200,230,255,.55)" stroke="#d9dde2" stroke-width="5"/><path d="M33 44 H67" stroke="#d9dde2" stroke-width="3"/></svg>',
};

function fork() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.3, metalness: 0.35 });
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.13), m); h.position.z = 0.05; g.add(h);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.03), m); neck.position.z = -0.03; g.add(neck);
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.05), m); t.position.set(-0.012 + i * 0.008, 0, -0.07); g.add(t); }
  return g;
}
function knife() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.25, metalness: 0.35 });
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.1), new THREE.MeshStandardMaterial({ color: '#3b2a1d', roughness: 0.6 })); h.position.z = 0.06; g.add(h);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.004, 0.12), m); b.position.set(-0.002, 0, -0.05); g.add(b);
  return g;
}
function glass() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#bfe0ff', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.11, 18, 1, true), m); c.position.y = 0.055; g.add(c);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 18), m); base.position.y = 0.003; g.add(base);
  return g;
}
const MAKE = { gaffel: fork, kniv: knife, glas: glass };

export default class Duka extends MiniGame {
  static id = 'duka';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.2, 0.5, 0.8];
    this.cook = ctx.npcs ? ctx.npcs.get('Kocken') : null;
    // the long table, four plates
    const wood = pbr('kitchen_wood', 1, { color: 0x9a7048 });
    const cloth = new THREE.MeshStandardMaterial({ color: '#cbb894', roughness: 0.95 });
    // a bare wooden table (the white plates stand out on it), a linen runner under the plates
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.82), wood); top.position.y = TOP - 0.025; G.add(top);
    const linen = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.004, 0.46), cloth); linen.position.set(0, TOP + 0.001, PZ - 0.04); G.add(linen);
    for (const sx of [-1.2, 1.2]) for (const sz of [-0.33, 0.33]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, TOP - 0.2, 0.06), wood); l.position.set(sx, (TOP - 0.2) / 2, sz); G.add(l); }
    // a dark red runner along the far half, so the white plates and the silver stand out
    const runner = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.004, 0.22), new THREE.MeshStandardMaterial({ color: '#7a1f1f', roughness: 0.9 }));
    runner.position.set(0, TOP + 0.002, -0.3); G.add(runner);
    const china = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const rim = new THREE.MeshStandardMaterial({ color: '#2b5ea8', roughness: 0.4 });
    for (const x of COVERS) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.018, 32), china); p.position.set(x, TOP + 0.009, PZ); G.add(p);
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.005, 6, 40), rim); r.rotation.x = Math.PI / 2; r.position.set(x, TOP + 0.019, PZ); G.add(r);
    }
    // a candle in the middle, for the evening
    const cand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 12), new THREE.MeshStandardMaterial({ color: '#f6efd8', roughness: 0.6 }));
    cand.position.set(0, TOP + 0.1, -0.24); G.add(cand);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffcf5a' }));
    flame.scale.y = 1.8; flame.position.set(0, TOP + 0.225, -0.24); G.add(flame); this.flame = flame;
    G.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // the three places round the plate: soft rings, the one asked for shines
    this.marks = {};
    for (const it of ITEMS) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; G.add(m); this.marks[it] = m;
    }
    this.cur = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.17, 40), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9, depthWrite: false }));
    this.cur.rotation.x = -Math.PI / 2; G.add(this.cur);
    if (this.cook) { const lk = this.W(0, TOP, 0); this.cook.look = { x: lk.x, z: lk.z, y: TOP }; this.cook.calling = false; this.cook.pose('idle'); }
    // the screen: what she holds, big at the bottom, and three buttons for fingers
    const st = document.createElement('style');
    st.textContent = `.dk-hand { position: absolute; left: 50%; top: 76px; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 10px 22px 10px 12px; border-radius: 40px; background: rgba(40,26,14,.55); font: 800 clamp(20px, 3vw, 32px) "Avenir Next", Avenir, Arial, sans-serif; letter-spacing: .06em; }
      .dk-hand svg { width: 64px; height: 64px; }`;
    this.hud.el.appendChild(st);
    this.handEl = document.createElement('div'); this.handEl.className = 'dk-hand';
    this.hud.el.appendChild(this.handEl);
    this.hud.count(COVERS.length * ITEMS.length, (on) => (on ? ICON.check() : '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="none" stroke="#fff8ea" stroke-width="6" stroke-dasharray="9 7"/></svg>'));
    const arrow = (r) => `<svg viewBox="0 0 100 100"><path d="M36 18 L70 50 L36 82" transform="rotate(${r} 50 50)" fill="none" stroke="#fff8ea" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    this.btn = {
      left: this.hud.button('left', arrow(180), { left: '4vw', bottom: '5vh', size: 120 }),
      up: this.hud.button('up', arrow(-90), { right: 'calc(4vw + 70px)', bottom: 'calc(5vh + 130px)', size: 120 }),
      right: this.hud.button('right', arrow(0), { right: '4vw', bottom: '5vh', size: 120 }),
    };
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('↑')], 'tap');
    this.c = 0; this.i = 0; this.first = 0; this.n = 0; this.wrong = 0; this.idle = 0; this.miss = false;
    this.laid = []; this.fly = null;
    this._hand();
    this.sfx.pop();
  }

  get item() { return ITEMS[this.i]; }
  spot(it, c = this.c) { const [dx, dz] = SPOT[it]; return new THREE.Vector3(COVERS[c] + dx, TOP + 0.004, PZ + dz); }

  _hand() {
    const it = this.item;
    if (!it) return;
    this.handEl.innerHTML = ICONS[it] + WORD[it];
  }

  tick(dt, inp) {
    this.idle += dt;
    this.flame.scale.x = 1 + Math.sin(this.t * 17) * 0.12;
    if (!this.fly && this.item) {
      const B = inp.buttonsPressed;
      let pick = null;
      if (inp.leftPressed || B.has('left')) pick = 'left';
      else if (inp.rightPressed || B.has('right')) pick = 'right';
      else if (inp.upPressed || B.has('up')) pick = 'up';
      if (inp.pointer.pressed) {
        const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, this.camera, this.group.position.y + TOP);
        if (p) {
          const l = this.group.worldToLocal(p.clone());
          let best = null, bd = 0.13;
          for (const it of ITEMS) { const s = this.spot(it); const d = Math.hypot(s.x - l.x, s.z - l.z); if (d < bd) { bd = d; best = KEY[it]; } }
          if (best) pick = best;
        }
      }
      if (pick) this._lay(pick);
    }
    // the place marks: round the plate of the place she is at; the right one shines after a while or a miss
    const shine = this.idle > SHINE_AFTER || this.miss;
    for (const it of ITEMS) {
      const m = this.marks[it], s = this.spot(it);
      m.visible = !!this.item && !this.fly;
      m.position.set(s.x, TOP + 0.003, s.z);
      const on = shine && it === this.item;
      m.material.color.set(on ? 0xffd36a : 0xffffff);
      m.material.opacity = on ? 0.6 + 0.35 * Math.abs(Math.sin(this.t * 5)) : 0.3;
      m.scale.setScalar(on ? 1.25 : 1);
    }
    for (const k of Object.keys(this.btn)) this.btn[k].classList.toggle('cue', shine && this.item && KEY[this.item] === k);
    this.cur.position.set(COVERS[Math.min(this.c, COVERS.length - 1)], TOP + 0.002, PZ);
    this.cur.visible = !!this.item;
    // a thing flying from her hand to its place
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / 0.45);
      const k = f.t * f.t * (3 - 2 * f.t);
      f.o.position.lerpVectors(f.a, f.b, k); f.o.position.y += Math.sin(Math.PI * f.t) * 0.15;
      if (f.t >= 1) {
        this.fly = null;
        if (f.back) { this.group.remove(f.o); }
        else this._advance();
      }
    }
    // the camera over her side of the table, close over the place she lays; the whole table at the end
    const all = this.done || !this.item;
    const cx = all ? 0 : COVERS[Math.min(this.c, COVERS.length - 1)] * 0.8;
    this.cam(this._onGround(all ? new THREE.Vector3(0, TOP + 1.3, 1.15) : new THREE.Vector3(cx, TOP + 0.85, 0.72)), this._onGround(new THREE.Vector3(cx, TOP, all ? 0 : 0.02)), this.t < 0.05 ? 0 : 2.5, dt, 50);
  }

  _lay(pick) {
    const it = this.item;
    this.hud.hideHint();
    const right = KEY[it] === pick;
    const o = MAKE[it]();
    o.scale.setScalar(ITEM_SCALE);     // a little bigger than life, to be seen from above
    o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    this.group.add(o);
    const from = new THREE.Vector3(COVERS[this.c], TOP + 0.45, 0.6);
    if (right) {
      this.n++;
      if (!this.miss) this.first++;
      this.fly = { o, a: from, b: this.spot(it), t: 0 };
      this.sfx.good();
      if (it === 'glas') this.sfx.ding();
    } else {
      // it goes to the wrong place, hops and comes back
      this.wrong++; this.miss = true;
      const w = pick === 'left' ? 'gaffel' : pick === 'right' ? 'kniv' : 'glas';
      this.fly = { o, a: from, b: this.spot(w), t: 0, back: true };
      this.sfx.bad();
      this.hud.popAt(HELP[it], this.W(COVERS[this.c], TOP + 0.35, PZ), this.camera, 'bad');
      if (this.cook) this.cook.gesture('no');
    }
  }

  _advance() {
    this.hud.setCount(this.n);
    this.idle = 0; this.miss = false;
    this.i++;
    if (this.i >= ITEMS.length) {
      this.i = 0; this.c++;
      this.hud.popAt(ICON.check(), this.W(COVERS[this.c - 1], TOP + 0.3, PZ), this.camera);
      if (this.cook) this.cook.gesture('nod');
      if (this.c >= COVERS.length) { this.hud.flash('good'); this._end(); return; }
    }
    this._hand();
  }

  _end() {
    const k = this.first / (COVERS.length * ITEMS.length);
    this.finish(0.22 + 0.78 * k, { laid: this.n, wrong: this.wrong, first: this.first, t: +this.t.toFixed(1) });
  }

  // The hills (terrain.js): at render the camera is lifted by the ground under her, and the set by the
  // ground under each vertex. A set-local camera point lifted by its own ground keeps the camera over the set.
  _onGround(v) { const L = this.ctx.side && this.ctx.side.c.lift; if (!L) return v; const w = this.W(v.x, 0, v.z); v.y += L(w.x, w.z); return v; }

  botInput(kind) {
    const s = blankInput();
    if (this.fly || this.idle < 0.5 || !this.item) return s;
    const want = KEY[this.item];
    const pick = kind === 'bra' ? want : ['left', 'right', 'up'][Math.floor(this.rng() * 3)];
    s[pick + 'Pressed'] = true;
    return s;
  }

  dispose() {
    if (this.cook) this.cook.look = null;
  }
}
