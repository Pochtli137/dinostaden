// The dive at the wreck (Vraket utan namn at Maja, docs/kastellholmen.md A). Kim 2026-12-14: "man måste
// simma ner. i vattnet finns dinosar. det närmaste vi kommer horror i detta spelet. tänk thalassofobia."
//
// She goes in at the west quay and swims down to the wreck herself, in dark water, with a lamp. Maja has
// put five yellow flags on the wreck: the tape's beginning at the stem, the ribs where she is widest
// (6.5 m), the stones, the cannon balls, the tape's end at the sternpost (32 m). The lamp held on a flag
// finds it, and a found flag keeps glowing: they are the way back. With all five she swims up at the ladder.
//
// What is in the water is dyk/regi.js: raptors paddling at the surface, and a sea lizard as long as a bus
// that comes nearer the longer she stays and the further she swims from the wreck. The lamp on its head
// turns it away. If something reaches her she is taken up to the quay (nothing is shown, nobody dies), the
// flags she found stay found, and she can dive again: nothing is lost but the way.
//
// The water is a scene of its own (dyk/scen.js), drawn instead of the world while she is under (base.js
// stage()). Its darkness is in that scene only.
//
// Keys: W swims where she looks and S back, A and D turn, Space and C go up and down and tip the gaze
// with them; the mouse looks (click to hold it). Touch: a stick under the left thumb (forward, back, turn),
// the right thumb looks, two buttons go up and down.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Puffs, blankInput, clamp, damp, lerp, smooth, wrapAngle } from './kit.js';
import { DYK, buildSet, bottomY } from '../dyk/scen.js';
import { Swimmer, SeaLizard, Paddler } from '../dyk/figurer.js';
import { Regi, REGI } from '../dyk/regi.js';
import { loadMissionSfx } from '../beacons.js';
import { KASTELL } from '../kastellholmen.js';
import { liftAt } from '../terrain.js';

export const DIVE = {
  SWIM: 1.3, BACK: 0.6, RISE: 1.0,             // m/s: where she looks, backwards, straight up and down (the water is heavy: she cannot get away fast)
  TURN: 1.5, TIP: 0.85,                        // rad/s: the keys' and the stick's turn; the gaze tipped by up and down
  LOOK: { mouse: 0.0024, touch: 0.0046, max: 1.2, rest: -0.14 },      // rad per px; the gaze's limit; where it settles
  CAM: { back: 3.2, up: 1.2, near: 1.8, fov: 62, lag: 9 },      // the eye behind her and over her (m); with a wall behind her never nearer than `near`, and higher
  HOLD: 0.85, FIND: 4.5,                       // s of lamp on a flag finds it; from this near (m): she swims along the wreck to each
  START: { x: DYK.LADDER.x + 3.0, y: -1.5, z: DYK.LADDER.z },      // where she is when the water closes over her: pushed off from the ladder
  TOP: -0.8,                                   // she is never nearer the surface than this (m): it is the ceiling
  POST: [0.45, 0.8],                           // m she keeps from the stem's and the sternpost's sides (her middle); m/s she slides round one met head on
  UP: { r: 2.4, y: -1.9 },                     // with all five: this near the ladder and this near the surface she is up
  PLUNGE: 1.0, TAKEN: 1.25, RISE_S: 1.5,       // s: the camera out over the water and into it; the dark when something has her; up through the surface
  BREATH: [3.4, 1.5],                          // s between her bubbles: calm, afraid
  STICK: 62,                                   // px: the stick's reach
};

const flagIcon = (on) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M30 8 L30 94" stroke="${on ? '#fff8ea' : 'rgba(255,248,234,.55)'}" stroke-width="7" stroke-linecap="round"/><path d="M33 12 L86 28 L33 46 Z" fill="${on ? '#ffd21a' : 'none'}" stroke="${on ? '#8a5a08' : 'rgba(255,248,234,.55)'}" stroke-width="5" stroke-linejoin="round" ${on ? '' : 'stroke-dasharray="9 7"'}/></svg>`;
const arrow = (up) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="${up ? 'M50 22 L80 62 L20 62 Z' : 'M50 78 L80 38 L20 38 Z'}" fill="#fff8ea"/></svg>`;

// What the dive remembers over a catch or a leaving: with the adventure while it lasts (the mission's flags), else with the spot.
function memory(ctx) {
  const M = ctx.side && ctx.side.active && ctx.side.active.M;
  const home = M ? M.flags : (ctx.spot || (ctx.memory = ctx.memory || {}));
  if (!home.dyk) home.dyk = { found: [], caught: 0, dives: 0, up: null };
  return home.dyk;
}

// A sheet over the whole picture: the splash going in, the dark when something has her, the light coming
// up, and the dark that comes in from the edges with her fear.
function buildVeil() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, fog: false,
    uniforms: { uCol: { value: new THREE.Color(0, 0, 0) }, uA: { value: 0 }, uEdge: { value: 0 } },
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA, uEdge; varying vec2 vP;
      void main() {
        float e = smoothstep(0.5, 1.3, length(vP)) * uEdge;
        float a = clamp(uA + e * (1.0 - uA), 0.0, 1.0);
        gl_FragColor = vec4(uCol * uA / max(a, 0.001), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  m.frustumCulled = false; m.renderOrder = 50; m.name = 'dyk_veil';
  return m;
}

export default class Dyk extends MiniGame {
  static id = 'dyk';

  async build() {
    const ctx = this.ctx, D = DIVE;
    this.thresholds = [0.25, 0.55, 0.85];
    this.mem = memory(ctx);
    this.mem.dives++; this.mem.up = null;
    const set = this.set = buildSet(this.rng);
    this.eye = new THREE.PerspectiveCamera(D.CAM.fov, innerWidth / innerHeight, 0.08, 300);
    this.veil = buildVeil();
    set.scene.add(this.eye, this.veil);
    const kind = ctx.heroKind === 'kille' ? 'boy' : 'girl';
    // (and the wreck's wood has its maps before the first picture)
    const [, sw, big, ...pads] = await Promise.all([set.ready, Swimmer.load(kind), SeaLizard.load(), ...Array.from({ length: REGI.RAPTOR.n }, () => Paddler.load())]);
    this.sw = sw; this.big = big;
    for (const o of [sw.root, sw.torch, big.root, ...pads.map((p) => p.root)]) set.scene.add(set.wet(o));
    set.scene.add(...big.eyes);
    this.regi = new Regi(set, big, pads, this.rng);
    this.regi.caught = this.mem.caught;
    // a small light by her, so she is seen against the dark she swims into
    this.glow = new THREE.PointLight(0xa8e0d0, 1.0, 4.5, 2);
    set.scene.add(this.glow);
    this.bubbles = new Puffs(set.scene, { n: 90, size: 0.07, color: 0xd8f4ec, opacity: 0.6, rise: 1.5, drag: 0.9, life: 2.4 });
    // the flags found on an earlier dive are found still
    for (const f of set.finds) { f.k = 0; f.found = this.mem.found.includes(f.id); if (f.found) this._lit(f); }

    this.pos = new THREE.Vector3(D.START.x, D.START.y, D.START.z);
    this.vel = new THREE.Vector3(0, -2.2, 0);
    this.yaw = 0; this.pitch = -0.35;
    this.gaze = new THREE.Vector3(1, 0, 0); this.body = new THREE.Vector3(1, 0, 0);
    this.lampAt = new THREE.Vector3().copy(this.pos);
    this.swum = 0; this.breath = 1.2; this.lookT = 9; this.callT = 0;
    this._lx = 0; this._ly = 0; this._w = new THREE.Vector3(); this._u = new THREE.Vector3(); this._c = new THREE.Vector3(); this._t = new THREE.Vector3();
    this.phase = 'plunge'; this.pt = 0;

    this.hud.count(set.finds.length, flagIcon);
    this.hud.setCount(this._n());
    this.hud.hint([ICON.key('W'), ICON.key('A'), ICON.key('D')], 'drag');
    this._hook();
    this._sound();
    if (this.full) this._under();            // no world to go in from (the test page): under at once
    else { this._c0 = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() }; }
    this._frame(0, { fwd: 0, turn: 0, rise: 0, lx: 0, ly: 0 });
  }

  _n() { return this.set.finds.filter((f) => f.found).length; }
  _lit(f) { f.cloth.material.emissiveIntensity = 0.9; f.glint.material.color.set(0xfff0a0); }

  // ------------------------------------------------------------ the fingers and the mouse
  // (the kit's input follows one pointer; here two thumbs work at once, and the mouse looks)
  _hook() {
    const el = this.ctx.inputEl && this.ctx.inputEl.requestPointerLock ? this.ctx.inputEl : null;
    const S = this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    const L = this.finger = { id: null, x: 0, y: 0 };
    const base = document.createElement('div'), knob = document.createElement('div');
    base.style.cssText = `position:absolute;width:${DIVE.STICK * 2}px;height:${DIVE.STICK * 2}px;margin:-${DIVE.STICK}px 0 0 -${DIVE.STICK}px;border-radius:50%;border:3px solid rgba(255,248,234,.4);background:rgba(20,30,30,.25);display:none`;
    knob.style.cssText = 'position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(255,248,234,.6)';
    base.appendChild(knob); this.hud.el.appendChild(base);
    this._stickEl = base;
    const place = (x, y) => {
      let dx = x - S.ox, dy = y - S.oy;
      const d = Math.hypot(dx, dy), R = DIVE.STICK;
      if (d > R) { dx *= R / d; dy *= R / d; }
      S.x = dx / R; S.y = -dy / R;
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    };
    const touchUi = () => {
      if (this._btns) return;
      this._btns = [this.hud.button('up', arrow(true), { right: 28, bottom: 168, size: 104 }), this.hud.button('down', arrow(false), { right: 28, bottom: 44, size: 104 })];
      this._btns[0].dataset.id = 'up'; this._btns[1].dataset.id = 'down';
    };
    if (matchMedia && matchMedia('(pointer: coarse)').matches) touchUi();
    this._on = [
      ['pointerdown', (e) => {
        if (e.target && e.target.closest && e.target.closest('.mg-btn')) return;
        if (e.pointerType === 'mouse') { this._mouse = true; if (el && document.pointerLockElement !== el) { try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* not allowed */ } } return; }
        touchUi();
        if (e.clientX < innerWidth * 0.5) {
          if (S.id != null) return;
          S.id = e.pointerId; S.ox = e.clientX; S.oy = e.clientY; S.x = S.y = 0;
          base.style.left = S.ox + 'px'; base.style.top = S.oy + 'px'; base.style.display = 'block'; knob.style.transform = '';
        } else if (L.id == null) { L.id = e.pointerId; L.x = e.clientX; L.y = e.clientY; }
      }],
      ['pointermove', (e) => {
        if (e.pointerType === 'mouse') { if (document.pointerLockElement || this._mouse) { this._lx += (e.movementX || 0) * DIVE.LOOK.mouse; this._ly -= (e.movementY || 0) * DIVE.LOOK.mouse; } return; }
        if (e.pointerId === S.id) place(e.clientX, e.clientY);
        else if (e.pointerId === L.id) { this._lx += (e.clientX - L.x) * DIVE.LOOK.touch; this._ly -= (e.clientY - L.y) * DIVE.LOOK.touch; L.x = e.clientX; L.y = e.clientY; }
      }],
      ['pointerup', (e) => this._lift(e)], ['pointercancel', (e) => this._lift(e)],
      // the lock let go (Escape while the mouse is held): that is the way out, as the cross is
      ['pointerlockchange', () => { if (el && this._locked && !document.pointerLockElement && this.phase === 'swim') this.out = 'left'; this._locked = !!el && document.pointerLockElement === el; }, document],
    ];
    for (const [n, fn, t] of this._on) (t || window).addEventListener(n, fn);
  }
  _lift(e) {
    if (e.pointerType === 'mouse') { this._mouse = false; return; }
    if (e.pointerId === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; this._stickEl.style.display = 'none'; }
    if (e.pointerId === this.finger.id) this.finger.id = null;
  }

  // what she is asked to do this frame, from the keys, the stick, the buttons, the mouse and the thumbs
  _intent(inp) {
    const h = inp.held, b = inp.buttons || {};
    const I = { fwd: inp.y, turn: inp.x, rise: (h.has('Space') || h.has('KeyE') || b.up ? 1 : 0) - (h.has('KeyC') || h.has('KeyQ') || b.down ? 1 : 0), lx: 0, ly: 0 };
    if (!this.ctx.bot) {
      I.fwd = clamp(I.fwd + this.stick.y, -1, 1); I.turn = clamp(I.turn + this.stick.x, -1, 1);
      I.lx = this._lx; I.ly = this._ly;
    }
    this._lx = this._ly = 0;
    return I;
  }

  // ------------------------------------------------------------ the sounds
  _sound() {
    const s = this.snd = this.ctx.sound || null;          // the game's sound (sound.js); none on the test page
    if (!s) return;
    loadMissionSfx(s, undefined, 'manifest_dyk.json').then(() => { this._sfxIn = true; }).catch(() => {});
  }
  _play(name, gain = 1) { if (this.snd && this._sfxIn) this.snd.play(name, null, { gain }); }
  _loops(dt) {
    const s = this.snd;
    if (!s || !this._sfxIn || !this.under) return;
    if (!this.water || this.water.dead) this.water = s.loop('dyk_under', null, { gain: 0.9 });
    if (!this.heart || this.heart.dead) this.heart = s.loop('hero_heartbeat_low', null, { gain: 0 });
    const th = this.phase === 'taken' ? 1 : this.regi.threat;
    // her heart comes up with what is near, and the water goes quiet under it
    this.heart.setGain(1.7 * clamp((th - 0.22) / 0.6, 0, 1) ** 1.3);
    if (this.heart.setRate) this.heart.setRate(0.85 + 0.6 * th);
    this.water.setGain(this.phase === 'taken' ? 0.2 : 0.9 - 0.55 * smooth(clamp((th - 0.3) / 0.5, 0, 1)));
  }

  // ------------------------------------------------------------ in, up and taken
  // under the surface: the water's scene is the picture from here
  _under() {
    this.under = true; this.phase = 'swim'; this.pt = 0;
    this.stage(this.set.scene, this.eye);
    if (this.snd && this.snd.hush) this.snd.hush(true);
    this.veil.material.uniforms.uCol.value.setRGB(0.75, 1.0, 0.92); this.veil.material.uniforms.uA.value = 1;
    this._splash = 1;
    for (let i = 0; i < 40; i++) this.bubbles.spawn(this._t.set(this.pos.x + (Math.random() - 0.5) * 1.6, -0.2 - Math.random() * 1.2, this.pos.z + (Math.random() - 0.5) * 1.6), new THREE.Vector3((Math.random() - 0.5) * 0.6, -1.5 * Math.random(), (Math.random() - 0.5) * 0.6), { s: 0.6 + Math.random() * 1.6 });
    this._play('dyk_plums', 1);
    if (this.ctx.log) this.ctx.log({ type: 'dyk', name: 'under', dive: this.mem.dives, found: this._n() });
  }
  // Where the world's camera meets the water: beside the wreck a little out from her bow (the spot's
  // `water`), h m over the surface. The world is drawn with the camera lifted by the ground under her
  // (terrain.js lift()) and the water is not lifted, so that lift is taken off here.
  _surface(h, out = this._t) {
    const sp = this.ctx.spot, w = sp.water;
    return out.set(w.x, KASTELL.WATER_Y + h - liftAt(sp.stand.x, 0, sp.stand.z), w.z);
  }
  // the world's camera goes from where it stood out over the water, and then down to it
  _plunge(dt) {
    this.pt += dt;
    const sp = this.ctx.spot, c0 = this._c0, k = clamp(this.pt / DIVE.PLUNGE, 0, 1), e = smooth(k);
    if (sp && sp.water && c0) {
      const w = sp.water, to = this._surface(0.15);
      this.camera.position.set(lerp(c0.p.x, to.x, e), lerp(c0.p.y, to.y, k * k * k), lerp(c0.p.z, to.z, e));      // (over the quay's edge first: the height goes last)
      const m = new THREE.Matrix4().lookAt(to, this._surface(-3, this._w).add(this._u.set(w.dx * 1.8, 0, w.dz * 1.8)), THREE.Object3D.DEFAULT_UP);
      this.camera.quaternion.copy(c0.q).slerp(new THREE.Quaternion().setFromRotationMatrix(m), smooth(k));
    }
    if (k >= 1) this._under();
  }
  // something has her: the dark, and then she is on the quay (the runner puts her out: index.js `out`)
  _taken(dt) {
    this.pt += dt;
    const u = this.veil.material.uniforms;
    u.uCol.value.setRGB(0, 0, 0); u.uA.value = smooth(clamp(this.pt / 0.32, 0, 1));
    if (this.pt >= DIVE.TAKEN && !this.out && !this.done) {
      this.mem.caught++;
      if (this.ctx.log) this.ctx.log({ type: 'dyk', name: 'taken', by: this.by, found: this._n() });
      // with every flag found there is nothing left down there: up is up, however she came
      if (this._n() === this.set.finds.length) this._up('caught');
      else { this.mem.up = 'caught'; this.out = 'caught'; }
    }
  }
  // up at the ladder with all five: through the surface into the light
  _rise(dt) {
    this.pt += dt;
    const k = clamp(this.pt / DIVE.RISE_S, 0, 1), u = this.veil.material.uniforms;
    this.pos.lerp(this._t.set(DYK.LADDER.x + 0.75, -0.3, DYK.LADDER.z), 1 - Math.exp(-2.5 * dt));
    this.pitch = damp(this.pitch, 0.9, 2, dt);
    u.uCol.value.setRGB(0.85, 1.0, 0.95); u.uA.value = smooth(clamp((k - 0.45) / 0.55, 0, 1));
    if (k >= 1) this._up('done');
  }
  // She is up with every flag found (how: 'done' by the ladder, 'caught' taken up): the world again while
  // the stars come, from just over the water beside the wreck's bow, looking back at the quay. A star less
  // for each time something had her.
  _up(how) {
    this.mem.up = how;
    const sp = this.ctx.spot;
    if (!this.full && sp && sp.water) {
      this.stage(null);
      if (this.snd && this.snd.hush) this.snd.hush(false);
      this.camera.position.copy(this._surface(0.32));
      this.camera.lookAt(sp.stand.x, 1.3, sp.stand.z);
      this._bob = this.camera.position.y;
    }
    this._play('dyk_upp', 1);
    const c = this.mem.caught;
    this.finish(c === 0 ? 1 : c === 1 ? 0.7 : 0.4, { found: this._n(), caught: c, dives: this.mem.dives });
  }
  // (the stars are up: she bobs at the surface)
  after(dt) { this.t += dt; if (this._bob != null) this.camera.position.y = this._bob + 0.04 * Math.sin(this.t * 2.2); }

  // ------------------------------------------------------------ a frame
  tick(dt, inp) {
    if (this.phase === 'plunge') { this._plunge(dt); return; }
    const I = this.phase === 'swim' ? this._intent(inp) : { fwd: 0, turn: 0, rise: 0, lx: 0, ly: 0 };
    if (this.phase === 'taken') this._taken(dt);
    if (this.phase === 'up') this._rise(dt);
    if (this.done) return;
    this._frame(dt, I);
    if (this.phase !== 'swim') return;
    // ---- the flags: the lamp held on one finds it
    for (const f of this.set.finds) {
      const l = this.set.lit(f.pos, this.lampAt, this.gaze, 22);
      if (f.found) { f.glint.material.opacity = damp(f.glint.material.opacity, 0.3 + 0.5 * l, 8, dt); continue; }
      const near = this.set.lit(f.pos, this.lampAt, this.gaze, DIVE.FIND);
      f.k = clamp(f.k + (near > 0.2 ? dt / DIVE.HOLD : -dt * 0.6), 0, 1);
      // the reflex answers the lamp from far off, and swells as she holds the lamp on it
      f.glint.material.opacity = damp(f.glint.material.opacity, clamp(l * 1.5, 0, 1), 10, dt);
      f.glint.scale.setScalar(0.34 + 0.5 * f.k);
      if (f.k >= 1) {
        f.found = true; this.mem.found.push(f.id); this._lit(f);
        this.hud.setCount(this._n());
        this.hud.popAt(f.say || flagIcon(true), f.pos, this.eye, 'good');       // (the two flags at the tapes' ends say what the tape reads)
        this.sfx.tone(700, 0.16, 'sine', 0.16); this.sfx.tone(1050, 0.3, 'sine', 0.14, 0.12);
        this._play('dyk_fynd', 1);
        if (this.ctx.log) this.ctx.log({ type: 'dyk', name: 'found', id: f.id, n: this._n() });
      }
    }
    const all = this._n() === this.set.finds.length;
    // with all five the lantern over the ladder calls her up
    this.set.call(all);
    // ---- up, or taken
    if (this.regi.taken) { this.phase = 'taken'; this.pt = 0; this.by = this.regi.taken; this._play('dyk_tag', 1); this.hud.hideHint(); return; }
    if (all && this.pos.y > DIVE.UP.y && Math.hypot(this.pos.x - DYK.LADDER.x, this.pos.z - DYK.LADDER.z) < DIVE.UP.r) { this.phase = 'up'; this.pt = 0; this.hud.hideHint(); }
  }

  // her, the water and what is in it, a frame on
  _frame(dt, I) {
    const D = DIVE, set = this.set, pos = this.pos;
    // ---- the gaze
    if (I.lx || I.ly) this.lookT = 0; else this.lookT += dt;
    this.yaw = wrapAngle(this.yaw + I.lx + I.turn * D.TURN * dt);
    this.pitch += I.ly + I.rise * D.TIP * dt;
    // left alone it settles a little under level, where the wreck is (not while the mouse or a thumb has it)
    if (!I.rise && this.lookT > 1.5 && this.phase === 'swim') this.pitch = damp(this.pitch, D.LOOK.rest, 0.5, dt);
    this.pitch = clamp(this.pitch, -D.LOOK.max, D.LOOK.max);
    const cp = Math.cos(this.pitch), g = this.gaze.set(Math.cos(this.yaw) * cp, Math.sin(this.pitch), Math.sin(this.yaw) * cp);
    // ---- she swims
    const want = this._w.copy(g).multiplyScalar(I.fwd > 0 ? D.SWIM * I.fwd : D.BACK * I.fwd);
    want.y += D.RISE * I.rise;
    if (I.fwd > 0.1) want.multiplyScalar(0.8 + 0.9 * this.sw.kick);        // she goes in pushes, with the kick
    this.vel.lerp(want, 1 - Math.exp(-2.4 * dt));
    pos.addScaledVector(this.vel, dt);
    this.swum += this.vel.length() * dt;
    if (this.phase !== 'up') {
      pos.y = Math.min(pos.y, D.TOP);
      const floor = Math.max(bottomY(pos.x, pos.z) + 0.5, set.over(pos) + 0.45);
      if (pos.y < floor) { pos.y = floor; if (this.vel.y < 0) this.vel.y = 0; }
      pos.x = Math.max(pos.x, DYK.QUAY_X + 0.6);
      const mid = this._t.set(DYK.LEN / 2, pos.y, 0), far = pos.distanceTo(mid);
      if (far > DYK.REACH) pos.sub(mid).multiplyScalar(DYK.REACH / far).add(mid);
      // round the stem and the sternpost, not through them (straight out from the ladder she met the stem
      // and swam through it, and the eye behind her stood in it, 2026-12-20)
      set.clear(pos, D.POST[0], D.POST[1] * dt);
    }
    // ---- her body: along the gaze, a little behind it
    this.body.lerp(this._u.set(g.x, g.y * 0.85, g.z), 1 - Math.exp(-5 * dt)).normalize();
    this.sw.root.position.copy(pos);
    this.sw.root.lookAt(this._t.copy(pos).add(this.body));
    const effort = this.phase === 'swim' ? clamp(Math.abs(I.fwd) + Math.abs(I.rise) * 0.7, 0, 1) : 0.2;
    this.sw.pose(dt, { effort, turn: clamp(I.turn + I.lx * 8, -1, 1), lamp: g });
    this.lampAt.copy(this.sw.hand).addScaledVector(g, 0.22);
    this.glow.position.copy(pos).addScaledVector(g, -0.9); this.glow.position.y += 0.9;
    // ---- what is in the water
    this.regi.update(dt, { pos, gaze: g, from: this.lampAt, dir: g, found: this._n(), home: this._n() === set.finds.length });
    if (this.phase === 'taken') {
      // it comes on (the dark is over the picture before it is there)
      const B = this.regi.B;
      B.pos.addScaledVector(this._t.copy(pos).sub(this.big.headPos).normalize(), 7 * dt); B.jaw = damp(B.jaw, 0.8, 6, dt);
    }
    // ---- her breath
    this.breath -= dt;
    if (this.breath <= 0 && this.under) {
      this.breath = lerp(D.BREATH[0], D.BREATH[1], this.regi.threat) * (0.85 + 0.3 * Math.random());
      for (let i = 0; i < 6; i++) this.bubbles.spawn(this._t.copy(this.sw.head).addScaledVector(g, 0.15), new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3), { s: 0.5 + Math.random() });
      this._play('dyk_bubblor', 0.5);
    }
    this.bubbles.update(dt);
    // ---- the eye: behind her and a little over, looking where she looks
    const up = this._u.set(-Math.cos(this.yaw) * Math.sin(this.pitch), cp, -Math.sin(this.yaw) * Math.sin(this.pitch));
    // (with the quay wall behind her it comes in close, and draws back as she swims out)
    const room = g.x > 0.05 ? (pos.x - (DYK.QUAY_X + 0.45)) / g.x : 99, back = clamp(room, D.CAM.near, D.CAM.back);
    const at = this._c.copy(pos).addScaledVector(g, -back).addScaledVector(up, D.CAM.up + (D.CAM.back - back) * 0.8);
    // (never in the bottom, in the stones or through the surface)
    at.x = Math.max(at.x, DYK.QUAY_X + 0.3);
    set.clear(at, 0.3);
    at.y = clamp(at.y, Math.max(bottomY(at.x, at.z) + 0.35, set.over(at) + 0.6), -0.5);
    if (dt === 0) this.eye.position.copy(at); else this.eye.position.lerp(at, 1 - Math.exp(-D.CAM.lag * dt));
    this.eye.up.copy(up);
    this.eye.lookAt(this._t.copy(pos).addScaledVector(g, 8).addScaledVector(up, 0.3));
    const asp = innerWidth / innerHeight;
    if (Math.abs(this.eye.aspect - asp) > 1e-3) { this.eye.aspect = asp; this.eye.updateProjectionMatrix(); }
    // ---- the water and the lamp; the dark at the edges comes in with her fear
    set.update(dt, this.t, this.eye, this.lampAt, g, this.regi.shade);
    const u = this.veil.material.uniforms;
    if (this._splash > 0) { this._splash = Math.max(0, this._splash - dt / 0.6); u.uA.value = this._splash * this._splash; }
    u.uEdge.value = damp(u.uEdge.value, 0.25 + 0.6 * this.regi.threat, 3, dt);
    this._loops(dt);
    // the big one calls, far off, when it passes
    const st = this.regi.B.state;
    if (st !== this._bst) { if (st === 'pass' || st === 'over') this._play('dyk_rop', st === 'over' ? 0.9 : 0.6); if (st === 'flee') this._play('dyk_svep', 0.9); this._bst = st; }
    if (this.swum > 5 || this.t > 9) this.hud.hideHint();
  }

  // ------------------------------------------------------------ the bots
  // 'bra': to each flag in turn with the lamp on it, the lamp on the big one when it comes, and up at
  // the ladder. 'dalig': straight out over the deep past the stern, and waits there. Keys only (W A D,
  // Space and C), so a script can press the same keys or push the same stick and buttons.
  botInput(kind) {
    const inp = blankInput();
    if (this.phase !== 'swim') return inp;
    const B = this.regi.B, t = this._t;
    let stand = 0.6;
    const next = this.set.finds.find((f) => !f.found);
    if (kind === 'dalig') { t.set(DYK.LEN + 13, -9, 7); stand = 1; }
    else if (B.state === 'stalk' && this.big.headPos.distanceTo(this.pos) < 13) { t.copy(this.big.headPos); stand = 99; }
    else if (next) { t.copy(next.pos); stand = 2.6; }
    else t.set(DYK.LADDER.x + 0.9, -0.5, DYK.LADDER.z);
    // (the lamp is in her hand, a little off her own line: aim from it)
    const dx = t.x - this.pos.x, dy = t.y - this.pos.y, dz = t.z - this.pos.z, d = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz);
    const ey = wrapAngle(Math.atan2(dz, dx) - this.yaw), ep = Math.atan2(dy, Math.max(flat, 0.3)) - this.pitch;
    if (Math.abs(ey) > 0.07) inp.x = ey > 0 ? 1 : -1;
    if (Math.abs(ep) > 0.09) inp.held.add(ep > 0 ? 'Space' : 'KeyC');
    if (d > stand && Math.abs(ey) < 0.6) inp.y = 1;
    inp.left = inp.x < 0; inp.right = inp.x > 0; inp.up = inp.y > 0;
    return inp;
  }

  state() {
    const r = (v) => +v.toFixed(2), next = this.set.finds.find((f) => !f.found);
    return {
      phase: this.phase, under: !!this.under, pos: [r(this.pos.x), r(this.pos.y), r(this.pos.z)], yaw: r(this.yaw), pitch: r(this.pitch),
      found: this.set.finds.filter((f) => f.found).map((f) => f.id), n: this.set.finds.length, next: next ? next.id : null, k: next ? r(next.k) : null,
      caught: this.mem.caught, dives: this.mem.dives, by: this.by || null, out: this.out || null, regi: this.regi.state(),
      touch: !!this._btns, stick: this.stick.id != null ? [r(this.stick.x), r(this.stick.y)] : null,
    };
  }

  dispose() {
    for (const [n, fn, t] of this._on || []) (t || window).removeEventListener(n, fn);
    if (this._stickEl) this._stickEl.remove();
    if (this.water) this.water.stop(0.4);
    if (this.heart) this.heart.stop(0.4);
    if (this.snd && this.snd.hush) this.snd.hush(false);
    this.stage(null);
    this.set.dispose();
  }
}
