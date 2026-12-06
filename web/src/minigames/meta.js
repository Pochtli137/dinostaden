// Meta, for Olle outside Gamla Stans Fisk (sido/quests/fiskaffaren.js): float
// fishing from the quay at Mälartorget. The fish swim past in the water and
// she sees them; Olle wants one kind at a time (the bubble shows which), and
// she puts the float in the way of that fish and keeps it out of the way of
// the others. A fish that reaches the float bites and comes up by itself: the
// right one into the bucket, a wrong one back into the lake.
//
// Another game than fiska.js on Slottskajen (cast, wait, strike, reel: timing):
// here nothing is timed, she aims and chooses, and learns the four fish apart.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): the right kind of fish
// turns towards the float when it is near, the others must swim right into it, a wrong fish only costs a moment, the right kind gets a
// gold ring on the water after a few seconds, and one of the kind he wants is
// always on its way. Three stars need all five and either speed or no wrong
// fish.
//
// Controls: the arrows or WASD move the float; a finger (or the mouse) held on
// the water and the float goes there.
//
// The set's frame (fiskaffaren.js places().game): origin where she stands,
// local -z out over the water, the quay's edge at local z = -EDGE. Things on
// the water are kept off the hills' lift (terrSkip) at the water's own height
// (water.js WATER.Y); the rod and the bucket by her are lifted by hand to the
// ground under her (terrain.js groundAt), as in fiska.js.
//
// Score: 0.3 for playing, + 0.45 x fish / FISKAR, + up to 0.25 for time,
// - FEL_AVDRAG per wrong fish (at most 0.16). Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, blankInput, clamp, gltf, loadHeroine, lerp, pointerOnPlane } from './kit.js';
import { fish, bucket, rod, FISH } from '../sido/saker.js';
import { WATER } from '../water.js';
import { groundAt } from '../terrain.js';

// ---------------- Rattarna
export const METE = {
  FISKAR: 5,               // hur många rätta fiskar Olle vill ha
  FLOTE_FART: 3.0,         // hur fort flötet flyttas med pilarna (meter per sekund)
  FLOTE_FART_FINGER: 4.5,  // hur fort flötet följer fingret (meter per sekund)
  FISK_FART: 1.0,          // alla fiskars fart (1 = vanligt, 0.5 = hälften så fort, 2 = dubbelt)
  FISKAR_I_VATTNET: 6,     // hur många fiskar som simmar samtidigt
  FISK_STORLEK: 2.4,       // hur stora fiskarna ritas (1 = som i verkligheten)
  NAPP_AVSTAND: 0.55,      // hur nära flötet den rätta fisken måste komma för att nappa (meter)
  FEL_NAPP: 0.42,          // hur nära en fel fisk måste komma för att nappa (meter; mindre = snällare)
  NYFIKEN: 0.8,            // hur långt ifrån den rätta fisken ser flötet och svänger dit (meter)
  TIPS_EFTER: 7,           // sekunder utan fångst innan rätt fisk får en guldring omkring sig
  TID_FULL: 45,            // klar inom så här många sekunder ger hela tidsbonusen
  TID_INGEN: 120,          // efter så här många sekunder finns ingen tidsbonus kvar
  FEL_AVDRAG: 0.04,        // poäng som en fel fisk kostar
  MAXTID: 200,             // spelet slutar av sig självt efter så här många sekunder
  // fiskarna: hur fort var och en simmar (meter per sekund) och hur ofta den kommer (större tal = oftare)
  ARTER: {
    abborre: { fart: 0.95, ofta: 3 },   // randig, röda fenor
    gos: { fart: 0.8, ofta: 2 },        // grå med svaga band
    gadda: { fart: 0.6, ofta: 2 },      // lång och grön med ljusa fläckar
    oring: { fart: 1.5, ofta: 2 },      // havsöring: silvrig med prickar, snabbast
  },
};

const KINDS = Object.keys(METE.ARTER);
const EDGE = 0.9;                              // m from her to the quay's edge
const XW = 6.5;                                // the fish swim from -XW to XW along the quay
const Z_NEAR = -EDGE - 1.6, Z_FAR = -EDGE - 6.6;   // the float's water, near and far
const LANES = [-3.0, -4.3, -5.6, -6.9];
const FX = 5.2;                                // the float's reach to the sides

// a fish from the side, each kind told by its shape and marks (the bubble and the count)
export function fishSvg(kind, on = true) {
  const dash = on ? '' : 'stroke-dasharray="9 7"';
  const st = on ? '#24323a' : '#fff8ea';
  const body = {
    abborre: { d: 'M10 38 C24 12 60 10 80 36 C62 60 26 62 10 38 Z', fill: '#b9b45a', fin: '#e0602a', tail: 'M78 36 L96 22 L92 36 L96 52 Z' },
    gos: { d: 'M6 38 C24 20 62 18 82 36 C64 54 26 56 6 38 Z', fill: '#d9c079', fin: '#a08a52', tail: 'M80 36 L97 23 L93 36 L97 50 Z' },
    gadda: { d: 'M2 39 L14 33 C34 26 66 26 84 36 C66 48 34 50 14 44 Z', fill: '#7fb43c', fin: '#c9743a', tail: 'M82 36 L98 25 L94 36 L98 48 Z' },
    oring: { d: 'M8 38 C24 16 62 14 82 36 C64 58 26 60 8 38 Z', fill: '#e3ebf2', fin: '#6f8fb0', tail: 'M80 36 L97 21 L92 36 L97 52 Z' },
  }[kind] || null;
  if (!body) return '';
  const marks = !on ? '' : {
    abborre: [30, 40, 50, 60, 70].map((x) => `<path d="M${x} 20 L${x - 3} 46" stroke="#33421c" stroke-width="5" stroke-linecap="round"/>`).join('') + '<path d="M36 56 L44 66 L50 56 Z M58 54 L66 62 L70 52 Z" fill="#e0602a"/>',
    gos: [30, 42, 54, 66].map((x) => `<path d="M${x} 24 L${x - 2} 38" stroke="#5a4a22" stroke-width="6" stroke-linecap="round" opacity=".7"/>`).join('') + '<path d="M30 22 L34 10 L40 20 L44 9 L50 20 L54 10 L58 22 Z" fill="#a08a52" stroke="#24323a" stroke-width="2"/>',
    gadda: [[26, 34], [36, 40], [46, 33], [56, 41], [66, 35], [40, 31], [60, 31], [30, 42], [72, 39]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="2" fill="#ece8aa"/>`).join('') + '<path d="M62 27 L72 18 L76 30 Z" fill="#b9743a"/>',
    oring: [[30, 28], [40, 24], [50, 28], [60, 25], [68, 31], [36, 34], [56, 34], [46, 20]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#2a3640"/>`).join('') + '<path d="M40 16 L50 8 L56 17 Z" fill="#6f8fb0"/>',
  }[kind];
  return `<svg viewBox="0 0 100 72" xmlns="http://www.w3.org/2000/svg"><path d="${body.tail}" fill="${on ? body.fin : 'none'}" stroke="${st}" stroke-width="3" stroke-linejoin="round" ${dash}/><path d="${body.d}" fill="${on ? body.fill : 'none'}" stroke="${st}" stroke-width="4" stroke-linejoin="round" ${dash}/>${marks}${on ? `<circle cx="${kind === 'gadda' ? 20 : 24}" cy="${kind === 'gadda' ? 36 : 33}" r="3.2" fill="#101820"/>` : ''}</svg>`;
}

const CSS = `
.mt-want { position: absolute; left: 50%; top: 84px; transform: translateX(-50%); width: 132px; padding: 8px 10px 6px; border-radius: 26px; background: #fff8ea; border: 4px solid #6b4a2a; display: grid; place-items: center; box-shadow: 0 6px 16px rgba(0,0,0,.35); transition: transform .18s; }
.mt-want.new { transform: translateX(-50%) scale(1.18); }
.mt-want svg { width: 104px; height: 74px; display: block; }
.mt-want b { font: 800 22px "Avenir Next", Avenir, Arial, sans-serif; color: #3b2a1d; }
`;

export default class Meta extends MiniGame {
  static id = 'meta';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.2, 0.5, 0.8];
    // the ground under her (the hills lift what stands there; the water has its own height)
    this.L = groundAt(G.position.x, G.position.z) || 0;
    this.waterY = WATER.Y;
    this.abs = new THREE.Group(); this.abs.name = 'meta_abs'; this.abs.userData.terrSkip = true;
    G.add(this.abs);
    if (this.full) {
      // the test page: a quay and water of its own
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: '#3f6f8a', roughness: 0.25, metalness: 0.1 }));
      sea.rotation.x = -Math.PI / 2; sea.position.set(0, this.waterY, -EDGE - 20); this.abs.add(sea);
      const quay = new THREE.Mesh(new THREE.BoxGeometry(60, 2, 12), new THREE.MeshStandardMaterial({ color: '#9b9384', roughness: 0.9 }));
      quay.position.set(0, -1, -EDGE + 6); G.add(quay);
    }
    // the heroine (her own figure; the one in the world is hidden while the game plays)
    const kind = ctx.heroKind === 'kille' ? 'boy' : 'girl';
    this.her = await loadHeroine(kind);
    try {
      const side = await gltf(`/assets/anims/side_${kind}15.glb`);
      for (const c of side.animations) if (!this.her.actions[c.name]) this.her.actions[c.name] = this.her.mixer.clipAction(c);
    } catch (e) { console.warn('meta: side clips', e); }
    G.add(this.her.root);
    this.her.root.rotation.y = Math.PI;      // facing the water (local -z)
    this.her.play(this.her.has('carry_idle') ? 'carry_idle' : 'idle', { fade: 0 });
    this.hand = this.her.model.getObjectByName('hand_r') || this.her.model.getObjectByName('hand_l');
    // the rod, the line, the float
    this.rod = rod(); this.abs.add(this.rod);
    this.rodA = 0.7; this.rodYaw = 0;
    const lineGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, () => new THREE.Vector3()));
    this.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf4f1ea, transparent: true, opacity: 0.85 }));
    this.line.frustumCulled = false; this.abs.add(this.line);
    this.float = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: '#e0302a', roughness: 0.4 }), white = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.4 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), red);
    const bot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 6), red); stick.position.y = 0.2;
    this.float.add(top, bot, stick); this.float.visible = false; this.abs.add(this.float);
    // rings on the water: where the float lands, where a fish bites, and the gold one round the kind he wants
    this.rings = [];
    for (let i = 0; i < 5; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.visible = false; this.abs.add(r); this.rings.push({ m: r, t: 9 });
    }
    this.gold = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.92, 40), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.visible = false; this.abs.add(r); this.gold.push(r);
    }
    this.splash = new Bits(this.abs, { n: 90, size: 0.03, color: 0xe8f4f8, gravity: -9, drag: 0.4, life: 0.9 });
    // the bucket beside her, on the quay
    this.bucket = bucket(); this.bucket.position.set(0.8, this.L, 0.2); this.abs.add(this.bucket);
    this.inBucket = [];
    // the fish in the water
    this.fish = [];
    this.spawnT = 0;
    // what he wants: every kind once, then one more, in a shuffled order
    const order = KINDS.slice();
    while (order.length < METE.FISKAR) order.push(KINDS[Math.floor(this.rng() * KINDS.length)]);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    this.order = order.slice(0, METE.FISKAR);
    this.k = 0; this.wrong = 0; this.sinceCatch = 0;
    this.olle = ctx.npcs ? ctx.npcs.get('Olle') : null;
    // the float: where it is and where it lies when cast
    this.fx = 0; this.fz = -5.0;
    this.fpos = new THREE.Vector3(0, this.waterY, this.fz);
    this.phase = 'cast'; this.pt = 0; this.hooked = null;
    // the first fish are in the water already, spread out, none right at the float
    for (let i = 0; i < METE.FISKAR_I_VATTNET - 1; i++) this._spawn(true);
    // the screen
    const st = document.createElement('style'); st.textContent = CSS; this.hud.el.appendChild(st);
    this.hud.count(METE.FISKAR, (on) => fishSvg(on ? this._lastKind || 'abborre' : 'abborre', on));
    this.want = document.createElement('div'); this.want.className = 'mt-want'; this.hud.el.appendChild(this.want);
    this._want();
    this.hud.hint([ICON.key('←'), ICON.key('↑'), ICON.key('↓'), ICON.key('→')], 'drag');
    this.sfx.swish();
    // the first picture is already the game's: her pose and the camera in place
    this.her.update(0);
    this._rodAndLine(0);
    this._view(0);
  }

  get wanted() { return this.order[this.k] || null; }

  _want() {
    const k = this.wanted;
    if (!k) { this.want.style.display = 'none'; return; }
    this.want.innerHTML = fishSvg(k, true) + `<b>${FISH[k].name}</b>`;
    this.want.classList.add('new'); setTimeout(() => this.want && this.want.classList.remove('new'), 260);
  }

  // a fish swims in from one side, in a lane with nobody at that end
  _spawn(spread = false) {
    const want = this.wanted;
    const has = (k) => this.fish.some((f) => f.kind === k && f.state === 'swim' && f.dir * f.x < XW * 0.4);
    let kind;
    if (want && !has(want)) kind = want;
    else {
      const bag = []; for (const k of KINDS) for (let i = 0; i < METE.ARTER[k].ofta; i++) bag.push(k);
      kind = bag[Math.floor(this.rng() * bag.length)];
    }
    const dir = this.rng() < 0.5 ? 1 : -1;
    const free = LANES.filter((z) => !this.fish.some((f) => Math.abs(f.lane - z) < 0.1 && f.dir === dir && f.dir * f.x < -XW + 3.5));
    const lane = (free.length ? free : LANES)[Math.floor(this.rng() * (free.length ? free.length : LANES.length))];
    const m = fish(kind, true);
    m.scale.setScalar(METE.FISK_STORLEK);
    // seen against the dark water: no mirror of it in the skin, and a little light of its own
    m.traverse((o) => { if (o.isMesh && o.material) { o.material.metalness = 0; o.material.roughness = 0.6; if (o.material.map) { o.material.emissive = new THREE.Color(0xffffff); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0.3; } else if (o.material.color) { o.material.emissive = o.material.color.clone(); o.material.emissiveIntensity = 0.25; } } });
    this.abs.add(m);
    const f = { kind, m, dir, lane, x: -dir * (XW + 1), z: lane, v: METE.ARTER[kind].fart * (0.85 + this.rng() * 0.3), ph: this.rng() * 6, state: 'swim', len: FISH[kind].len * METE.FISK_STORLEK, h: FISH[kind].h * METE.FISK_STORLEK };
    if (spread) {
      f.x = (this.rng() * 2 - 1) * XW;
      // none of the first ones on top of the float
      if (Math.abs(f.x - this.fx) < 2 && Math.abs(f.z - this.fz) < 1.2) f.x += f.x < this.fx ? -2.5 : 2.5;
    }
    this.fish.push(f);
    return f;
  }

  _wy(x, z) { return this.waterY + Math.sin(this.t * 1.7 + x * 0.9) * 0.02 + Math.cos(this.t * 1.3 + z * 0.7) * 0.015; }

  _ring(x, z, s = 1) {
    const r = this.rings.find((q) => q.t > 1.2) || this.rings[0];
    r.t = 0; r.s = s; r.m.position.set(x, this.waterY + 0.02, z); r.m.visible = true;
  }

  // a word over a place on the water (abs heights) where the flat camera sees it
  _pop(html, x, y, z, cls = '') {
    this.hud.popAt(html, this.group.localToWorld(new THREE.Vector3(x, y - this.L, z)), this.camera, cls);
  }

  tick(dt, inp) {
    this.pt += dt;
    const sp = METE.FISK_FART;
    // ---- the float follows the arrows or the finger
    if (this.phase === 'fish') {
      let tx = null, tz = null, v = METE.FLOTE_FART;
      if (inp.pointer.down) {
        const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, this.camera, this.waterY - this.L);
        if (p) { const l = this.group.worldToLocal(p.clone()); tx = l.x; tz = l.z; v = METE.FLOTE_FART_FINGER; }
      }
      if (tx != null) {
        const dx = clamp(tx, -FX, FX) - this.fx, dz = clamp(tz, Z_FAR, Z_NEAR) - this.fz, d = Math.hypot(dx, dz);
        if (d > 0.02) { const s = Math.min(d, v * dt) / d; this.fx += dx * s; this.fz += dz * s; this._moved = true; }
      } else if (inp.x || inp.y) {
        const n = Math.hypot(inp.x, inp.y) || 1;
        this.fx = clamp(this.fx + (inp.x / n) * v * dt, -FX, FX);
        this.fz = clamp(this.fz - (inp.y / n) * v * dt, Z_FAR, Z_NEAR);
        this._moved = true;
      }
      if (this._moved && this.t > 4) this.hud.hideHint();
      this.fpos.set(this.fx, this._wy(this.fx, this.fz) + 0.03, this.fz);
      this.sinceCatch += dt;
    }
    // ---- the fish
    for (const f of this.fish) {
      if (f.state !== 'swim') continue;
      let v = f.v * sp;
      // curious: a fish of the kind he wants that has the float ahead and near turns towards it (the others keep to their lanes)
      const ahead = (this.fx - f.x) * f.dir, dz = this.fz - f.z;
      if (this.phase === 'fish' && f.kind === this.wanted && ahead > -0.2 && ahead < 2.6 && Math.abs(dz) < METE.NYFIKEN) f.z += clamp(dz, -0.7 * dt, 0.7 * dt);
      else f.z += clamp(f.lane - f.z, -0.25 * dt, 0.25 * dt);
      f.x += f.dir * v * dt;
      const y = this.waterY + f.h * 0.12;
      f.m.position.set(f.x, y, f.z + Math.sin(this.t * 0.9 + f.ph) * 0.08);
      f.m.rotation.set(0, f.dir * Math.PI / 2 + Math.sin(this.t * 7 * (0.6 + f.v) + f.ph) * 0.16, 0);
      // a little wake now and then
      if (Math.floor((this.t + f.ph) * 0.8) !== Math.floor((this.t + f.ph - dt) * 0.8)) this._ring(f.x - f.dir * f.len * 0.3, f.z, 0.35);
      // its mouth at the float: a bite
      if (this.phase === 'fish' && Math.hypot(f.x + f.dir * f.len * 0.4 - this.fx, f.z - this.fz) < (f.kind === this.wanted ? METE.NAPP_AVSTAND : METE.FEL_NAPP)) this._bite(f);
      if (f.dir * f.x > XW + 1.2) f.state = 'gone';
    }
    this.fish = this.fish.filter((f) => f.state !== 'gone' || (this.abs.remove(f.m), false));
    this.spawnT -= dt;
    const swimming = this.fish.filter((f) => f.state === 'swim').length;
    if (swimming < METE.FISKAR_I_VATTNET && this.spawnT <= 0 && this.k < METE.FISKAR) { this._spawn(); this.spawnT = 0.9 / sp; }
    // ---- the gold ring round the kind he wants, after a while without a catch
    const hint = this.phase === 'fish' && this.sinceCatch > METE.TIPS_EFTER;
    const targets = hint ? this.fish.filter((f) => f.state === 'swim' && f.kind === this.wanted) : [];
    this.gold.forEach((r, i) => {
      const f = targets[i];
      r.visible = !!f;
      if (f) { const s = f.len * 0.75 * (1 + Math.sin(this.t * 5) * 0.08); r.position.set(f.x, this.waterY + 0.03, f.z); r.scale.set(s, s, s); }
    });
    // ---- the phases
    const f = this.hooked;
    if (this.phase === 'cast') {
      // back over her shoulder, then out: the float flies to where it lay
      const k = this.pt / 0.8;
      this.rodA = k < 0.35 ? lerp(0.7, 1.85, k / 0.35) : lerp(1.85, 0.45, clamp((k - 0.35) / 0.3, 0, 1));
      const to = new THREE.Vector3(this.fx, this.waterY, this.fz);
      if (k > 0.5) {
        const q = clamp((k - 0.5) / 0.5, 0, 1);
        this.fpos.lerpVectors(this._tip(), to, q); this.fpos.y += Math.sin(q * Math.PI) * 1.6;
        this.float.visible = true;
      } else this.float.visible = false;
      if (k >= 1) {
        this.fpos.copy(to); this._ring(to.x, to.z, 0.9); this.sfx.hiss(0.2, 1600, 1, 0.2);
        this.splash.burst(to.clone().setY(this.waterY + 0.05), 8, 1.1, 1.4);
        this.phase = 'fish'; this.pt = 0;
      }
    } else if (this.phase === 'fish') {
      this.rodA = lerp(this.rodA, 0.5, 1 - Math.exp(-3 * dt));
    } else if (this.phase === 'bite') {
      // the float goes under and the rod bends: the fish is on
      this.fpos.y = this._wy(this.fx, this.fz) - 0.08 - Math.abs(Math.sin(this.pt * 12)) * 0.08;
      this.rodA = lerp(this.rodA, 0.32, 1 - Math.exp(-8 * dt));
      f.m.position.set(this.fx - f.dir * f.len * 0.4 + Math.sin(this.pt * 20) * 0.08, this.waterY + f.h * 0.1, this.fz + Math.cos(this.pt * 17) * 0.08);
      f.m.rotation.y = f.dir * Math.PI / 2 + Math.sin(this.pt * 22) * 0.5;
      if (Math.floor(this.pt * 6) !== Math.floor((this.pt - dt) * 6)) this._ring(this.fx, this.fz, 0.6);
      if (this.pt > 0.55) this._lift(f);
    } else if (this.phase === 'up') {
      // up out of the water in a high arc: into the bucket, or (a wrong one) back into the lake further out
      const dur = f.right ? 1.05 : 1.15;
      const k = clamp(this.pt / dur, 0, 1);
      const p = new THREE.Vector3().lerpVectors(f.from, f.to, k); p.y += Math.sin(k * Math.PI) * (f.right ? 2.3 : 1.7);
      f.m.position.copy(p);
      f.m.rotation.set(Math.sin(this.t * 14) * 0.5, Math.PI * 0.5 + k * 3.2, Math.PI / 2);
      this.rodA = lerp(this.rodA, f.right ? 1.15 : 0.9, 1 - Math.exp(-6 * dt));
      if (k >= 1) this._landed(f);
    } else if (this.phase === 'done') {
      this.rodA = lerp(this.rodA, 1.0, 1 - Math.exp(-3 * dt));
      if (this.pt > 0.9) { this._end(); return; }
    }
    // the rings fade out as they grow
    for (const r of this.rings) {
      r.t += dt;
      if (!r.m.visible) continue;
      const s = (0.15 + r.t * 0.9) * (r.s || 1);
      r.m.scale.set(s, s, s);
      r.m.material.opacity = Math.max(0, 0.7 - r.t * 0.6);
      if (r.t > 1.2) r.m.visible = false;
    }
    this.splash.update(dt);
    this.her.update(dt);
    this._rodAndLine(dt);
    this.float.position.copy(this.fpos);
    if (this.phase !== 'cast') this.float.visible = this.phase === 'fish' || this.phase === 'bite';
    this._view(dt);
    if (this.t > METE.MAXTID && !this.done) this._end();
  }

  // the camera high over her, the whole of the float's water in the picture below the bubble
  _view(dt) {
    this.cam(new THREE.Vector3(0.6, 5.4, 3.3), new THREE.Vector3(0, this.waterY - this.L, -4.2), this.t < 0.05 ? 0 : 2.5, dt, 52);
  }

  _bite(f) {
    f.state = 'hooked'; this.hooked = f; f.right = f.kind === this.wanted;
    this.phase = 'bite'; this.pt = 0;
    this.sfx.hiss(0.18, 2200, 1.4, 0.25); this.sfx.tone(880, 0.12, 'triangle', 0.2);
    this._pop('Napp!', this.fx, this.waterY + 1.0, this.fz);
    this.splash.burst(new THREE.Vector3(this.fx, this.waterY + 0.05, this.fz), 12, 1.5, 1.8);
    this.gold.forEach((r) => { r.visible = false; });
  }

  _lift(f) {
    this.phase = 'up'; this.pt = 0;
    f.from = f.m.position.clone();
    f.to = f.right ? this.bucket.position.clone().add(new THREE.Vector3(0, 0.35, 0))
      : new THREE.Vector3(clamp(this.fx + f.dir * 3.5, -XW, XW), this.waterY, Math.max(Z_FAR - 1.5, this.fz - 3));
    this.splash.burst(f.from.clone().setY(this.waterY + 0.05), 26, 2.2, 2.8);
    this._ring(this.fx, this.fz, 1.2);
    this.sfx.hiss(0.3, 1800, 1, 0.3);
    if (f.right) { this.sfx.great(); this.hud.flash('good'); this._pop(FISH[f.kind].name + '!', this.fx, this.waterY + 2.6, this.fz, 'big'); if (this.olle) this.olle.gesture('nod'); }
    else { this.sfx.bad(); this._pop(FISH[f.kind].name + '? Fel fisk!', this.fx, this.waterY + 2.6, this.fz, 'bad'); if (this.olle) this.olle.gesture('no'); }
  }

  _landed(f) {
    this.hooked = null;
    if (f.right) {
      f.m.position.set(this.bucket.position.x + (this.rng() - 0.5) * 0.08, this.bucket.position.y + 0.27, this.bucket.position.z + (this.rng() - 0.5) * 0.06);
      f.m.rotation.set(-1.2, this.rng() * 6, 0);
      f.m.scale.setScalar(Math.min(1, 0.36 / FISH[f.kind].len));
      f.state = 'bucket'; this.inBucket.push(f.m);
      this._lastKind = f.kind;
      this.k++; this.hud.setCount(this.k); this.sfx.ding();
      this.sinceCatch = 0;
      this._want();
      if (this.k >= METE.FISKAR) { this.phase = 'done'; this.pt = 0; return; }
    } else {
      // back in the lake with a splash, and it swims off
      this.wrong++;
      this.splash.burst(f.to.clone().setY(this.waterY + 0.05), 16, 1.8, 2.2); this._ring(f.to.x, f.to.z, 1); this.sfx.hiss(0.2, 1500, 1, 0.2);
      f.state = 'gone';
    }
    this.fish = this.fish.filter((q) => q.state !== 'gone' || (this.abs.remove(q.m), false));
    this.phase = 'cast'; this.pt = 0; this.sfx.swish();
  }

  // the rod's tip in the set's frame, the water's heights (abs)
  _tip() {
    this.rod.updateMatrixWorld(true);
    return this.abs.worldToLocal(this.rod.userData.tip.getWorldPosition(new THREE.Vector3()));
  }

  _rodAndLine(dt) {
    // the rod from her right hand, pitched by rodA, turned a little towards the float
    let base = new THREE.Vector3(0.22, 1.0, -0.25);
    if (this.hand) { this.her.root.updateMatrixWorld(true); base = this.abs.worldToLocal(this.hand.getWorldPosition(new THREE.Vector3())); }
    base.y += this.L;
    this.rodYaw = lerp(this.rodYaw, clamp(Math.atan2(this.fx, -this.fz) * 0.8, -0.7, 0.7), 1 - Math.exp(-5 * dt));
    const c = Math.cos(this.rodA);
    const dir = new THREE.Vector3(Math.sin(this.rodYaw) * c, Math.sin(this.rodA), -Math.cos(this.rodYaw) * c).normalize();
    this.rod.position.copy(base).addScaledVector(dir, -0.3);
    this.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    // she turns a little with the rod
    this.her.root.rotation.y = Math.PI - this.rodYaw * 0.5;
    const tip = this._tip();
    const pos = this.line.geometry.attributes.position;
    const f = this.hooked;
    const end = this.phase === 'up' && f ? f.m.position : this.float.visible ? this.fpos : tip.clone().add(new THREE.Vector3(0, -0.5, 0));
    const taut = this.phase === 'bite' || this.phase === 'up';
    const n = pos.count, sag = taut ? 0.05 : 0.5;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      pos.setXYZ(i, lerp(tip.x, end.x, k), lerp(tip.y, end.y, k) - Math.sin(k * Math.PI) * sag, lerp(tip.z, end.z, k));
    }
    pos.needsUpdate = true;
  }

  _end() {
    const n = this.k / METE.FISKAR;
    const tb = clamp(1 - (this.t - METE.TID_FULL) / (METE.TID_INGEN - METE.TID_FULL), 0, 1);
    const pen = Math.min(0.16, METE.FEL_AVDRAG * this.wrong);
    this.finish(Math.max(0.21, 0.3 + 0.45 * n + 0.25 * tb * n - pen), { fish: this.k, wrong: this.wrong, t: +this.t.toFixed(1) });
  }

  // Where a careful player wants the float now: in front of the nearest fish of the kind he wants, and
  // out of the lane of a wrong fish about to reach it. The bot steers there, and the headless players
  // (scripts/sido_spel/fiskaffaren.mjs) press the keys or hold the finger that a player would.
  aim() {
    const swim = this.fish.filter((f) => f.state === 'swim');
    const mouth = (f, t = 0) => f.x + f.dir * (f.len * 0.4 + f.v * METE.FISK_FART * t);
    // a wrong fish whose mouth is about to reach the float: out of its way first, to the gap between two lanes
    const danger = swim.find((f) => f.kind !== this.wanted && Math.abs(f.z - this.fz) < METE.FEL_NAPP + 0.25 && (this.fx - mouth(f)) * f.dir > -0.6 && (this.fx - mouth(f, 1.3)) * f.dir < 0.5);
    if (danger) {
      const side = this.fz >= danger.z ? 1 : -1;
      let z = danger.z + side * 0.66;
      if (z > Z_NEAR || z < Z_FAR) z = danger.z - side * 0.66;
      return { x: this.fx, z, dodge: true };
    }
    // the nearest fish of the kind he wants that no wrong fish swims in front of: just ahead of its nose
    const cands = swim.filter((f) => f.kind === this.wanted && f.dir * f.x < FX - 0.8).map((f) => {
      const tx = clamp(mouth(f) + f.dir * 0.7, -FX, FX);
      const blocked = swim.some((o) => o !== f && o.kind !== this.wanted && Math.abs(o.z - f.z) < 0.5 && Math.abs(mouth(o) - tx) < 1.6);
      return { f, tx, blocked, d: Math.hypot(tx - this.fx, f.z - this.fz) };
    }).filter((c) => !c.blocked).sort((a, b) => a.d - b.d);
    const c = cands[0];
    if (c) return { x: c.tx, z: clamp(c.f.z, Z_FAR, Z_NEAR) };
    // nobody to go for: wait in a gap between two lanes
    const gap = LANES.map((z) => z + 0.66).filter((z) => z <= Z_NEAR).sort((a, b) => Math.abs(a - this.fz) - Math.abs(b - this.fz))[0];
    return { x: this.fx, z: gap ?? this.fz };
  }
  // a place on the water as screen pixels (for a finger)
  screenOf(x, z) {
    const v = this.group.localToWorld(new THREE.Vector3(x, this.waterY - this.L, z)).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }

  // 'bra' steers the float to aim(); 'dalig' drags it back and forth across the water without looking
  botInput(kind) {
    const s = blankInput();
    if (this.phase !== 'fish') return s;
    if (kind !== 'bra') {
      s.x = Math.sin(this.t * 0.9) > 0 ? 1 : -1; s.y = Math.sin(this.t * 0.37) > 0 ? 1 : -1;
      return s;
    }
    const a = this.aim(), dx = a.x - this.fx, dz = a.z - this.fz;
    if (Math.abs(dx) > 0.12) s.x = Math.sign(dx);
    if (Math.abs(dz) > 0.12) s.y = -Math.sign(dz);
    return s;
  }

  dispose() {
    if (this.want) { this.want.remove(); this.want = null; }
  }
}
