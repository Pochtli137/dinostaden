// The quiet at the quay in Båten, the last mission (Kim 2026-11-21: "hon står
// nere vid båten och väntar på att den ska komma och att hennes hår blåser i
// vinden och måsarna skriar och man förstår att ett nytt äventyr väntar").
//
// When she and the people are down on the quay at Slussen the chase is over:
// the dinosaurs run from the ferry's light and horn, the music goes, nothing
// is on the screen (no line, no health, no keys). The evening over Saltsjön,
// the camera gliding in from the side to over her shoulder, her hair in the
// wind off the water, gulls over the quay and their cries, the ferry's
// signal far out and the ferry coming in against its own searchlight. When
// it lies alongside SKEPPSHOLMEN is written large (announce.js), then
// everyone goes aboard and it leaves under the end screen; or, when the
// ferry and the change of island exist (window.__game.ferry, ferry.js and
// region.js), the people go aboard, the scene ends and the mission's end
// (main.js endByBoat) hands her to the ferry where this boat lies.
//
//   const hb = new Harbour({ scene, sound, dusk, announce, hero: () => hero, dinos: () => dinos, setPhase, log });
//   missions.harbour = hb               // Båten's last step calls hb.begin({...})
//   hb.update(dt, t)                    // every frame, after the hero and the missions (t: game time)
//   hb.camera(camera)                   // after the game camera: the scene's camera while active
//   hb.reset()                          // Spela igen, Försök igen
//   hb.state()                          // tests
//
// The hair: a vertex shader on the heroine's Hair mesh (hero_girl.glb, from
// blender/heroes.py: Quaternius Hair_Long rigged to the head bone), weighted
// from the crown (nothing moves there) to the ends, so the hair moves with
// her head and the wind on top. Off (amplitude 0) outside this scene.
//
// ?hamn=0: the old ending (the ferry already alongside, aboard and away).

import * as THREE from 'three';
import { getWater } from './water.js';

export const HARBOUR = {
  BLEND: 2.0,          // s from the game camera to the scene's
  GLIDE: 17,           // s of the glide in from the side
  HOLD_AFTER: 3.8,     // s from alongside (and the title) to boarding
  DOCK_AT: 1.5,        // s after the quiet begins the ferry starts in
  DOCK_MAX: 30,        // s: alongside or not, the scene goes on
  GULLS: 6,
  HAIR_AMP: 1.0,
  HAIR_RAMP: 3.0,      // s for the wind to come up
  MUSIC_FADE: 2.5,     // s time constant of the music going
  SCARE_R: 60,         // m: a dinosaur this near her is sent off again
  DUSK: 0.72,          // the evening the scene settles to (missions.js Båten is 0.75)
  GLOW: 1.0,           // the glow's strength once faded in
  BACK: 6.0,           // s for the camera to draw back when the ferry is alongside
  PATH: 1.0,           // the glow's path on the water (water.js glow) at full glow
  PHONE_AT: 4.5,       // s: one last look at the phone (story.js), while the ferry is still far out
};

const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * u * (u * (u * 6 - 15) + 10); };
const lerp = (a, b, u) => a + (b - a) * u;

export class Harbour {
  constructor({ scene, sound, dusk = null, announce = null, hero, dinos, setPhase, setBody, log = () => {}, enabled = true } = {}) {
    this.scene = scene; this.sound = sound; this.dusk = dusk; this.announce = announce; this.setBody = setBody || (() => {});
    this.heroFn = hero; this.dinosFn = dinos || (() => []); this.setPhase = setPhase || (() => {});
    this.log = log; this.enabled = enabled;
    this.active = false; this.t = 0; this.T = 0;
    this.timers = [];
    this.gulls = null;
    this.hair = null;          // { mesh, uniforms }
    this.uniforms = { uHairT: { value: 0 }, uHairAmp: { value: 0 }, uHairWind: { value: new THREE.Vector3(0, 0, -1) }, uHairSpan: { value: new THREE.Vector2(1.8, 0.3) } };
    this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), from: null, fromLook: null, fov: null };
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3(); this._m = new THREE.Matrix4();
    this.events = [];
  }

  // ------------------------------------------------------------ the hair
  // Once, at load: the Hair mesh gets its own material with the wind in its
  // vertex shader (amplitude 0, so the program is built before the scene).
  prepareHair(model) {
    if (this.hair || !model) return !!this.hair;
    let mesh = null;
    model.traverse((o) => { if (!mesh && o.isMesh && /^hair/i.test(o.name)) mesh = o; });
    if (!mesh) return false;
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    this.uniforms.uHairSpan.value.set(bb.max.y, Math.max(0.05, bb.max.y - bb.min.y));
    // its own material: the eyebrows share the original (heroes.py head_materials)
    const mat = mesh.material.clone();
    const U = this.uniforms;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uHairT; uniform float uHairAmp; uniform vec3 uHairWind; uniform vec2 uHairSpan;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    // 0 at the crown, 1 at the ends; the crown holds and the ends fly
    float hw = clamp((uHairSpan.x - position.y) / uHairSpan.y, 0.0, 1.0);
    hw = hw * hw * (0.4 + 0.6 * hw);
    // slow over the head: the hair's layers lie a few mm apart and must move together
    float ph = position.x * 3.0 + position.z * 2.0;
    float gust = 0.62 + 0.38 * sin(uHairT * 1.7 + ph * 0.35) * sin(uHairT * 0.53 + 1.3);
    float flut = sin(uHairT * 9.0 + ph + position.y * 6.0) + 0.5 * sin(uHairT * 13.7 + ph * 1.7);
    vec3 side = normalize(vec3(-uHairWind.z, 0.0, uHairWind.x) + vec3(1e-5));
    transformed += uHairAmp * hw * (uHairWind * gust * 0.085 + side * flut * 0.022 + vec3(0.0, 0.022 * gust, 0.0));
  }`);
    };
    mat.customProgramCacheKey = () => 'hairwind';
    mat.name = (mat.name || 'Hair') + '_wind';
    mesh.material = mat;
    this.hair = { mesh, mat };
    return true;
  }

  // ------------------------------------------------------------ the gulls
  _makeGulls() {
    if (this.gulls) return;
    // a little light of their own: white birds against the evening, not black cut-outs
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x8a8f96, emissiveIntensity: 0.55 });
    const geo = (pts, cols) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals(); return g; };
    const W = [0.95, 0.95, 0.93], G = [0.74, 0.76, 0.79], K = [0.12, 0.12, 0.13], Y = [0.95, 0.75, 0.2];
    // the body along -z (forward), 0.55 m; a herring gull's span is about 1.4 m
    const body = geo([
      0, 0.05, -0.32, 0.07, 0, 0, -0.07, 0, 0,     0, 0.05, -0.32, 0, -0.06, 0, 0.07, 0, 0,     0, 0.05, -0.32, -0.07, 0, 0, 0, -0.06, 0,
      0.07, 0, 0, 0, 0.02, 0.26, -0.07, 0, 0,        0.07, 0, 0, 0, -0.06, 0, 0, 0.02, 0.26,      -0.07, 0, 0, 0, 0.02, 0.26, 0, -0.06, 0,
      0, 0.05, -0.32, 0.012, 0.03, -0.4, -0.012, 0.03, -0.4,
    ], [...W, ...W, ...W, ...W, ...W, ...W, ...W, ...W, ...W, ...W, ...W, ...W, ...G, ...W, ...G, ...G, ...W, ...W, ...W, ...G, ...W, ...Y, ...Y, ...Y]);
    // one wing from the shoulder out along +x: inner part, then the dark tip
    const wingR = geo([
      0, 0, -0.08, 0.36, 0, -0.06, 0.36, 0, 0.1,   0, 0, -0.08, 0.36, 0, 0.1, 0, 0, 0.12,
      0.36, 0, -0.06, 0.7, 0, 0.04, 0.36, 0, 0.1,
    ], [...G, ...G, ...G, ...G, ...G, ...G, ...G, ...K, ...G]);
    const wingL = wingR.clone(); wingL.scale(-1, 1, 1);
    const group = new THREE.Group(); group.name = 'harbour_gulls'; group.visible = false; group.userData.terrSkip = true;
    const list = [];
    for (let i = 0; i < HARBOUR.GULLS; i++) {
      const root = new THREE.Group();
      root.add(new THREE.Mesh(body, mat));
      const l = new THREE.Group(), r = new THREE.Group();
      l.position.set(-0.05, 0.02, -0.04); r.position.set(0.05, 0.02, -0.04);
      l.add(new THREE.Mesh(wingL, mat)); r.add(new THREE.Mesh(wingR, mat));
      root.add(l, r);
      root.traverse((o) => { o.frustumCulled = false; o.userData.cameraIgnore = true; o.userData.terrSkip = true; });
      group.add(root);
      list.push({ root, l, r, a: Math.random() * Math.PI * 2, rad: 7 + Math.random() * 10, h: 6 + Math.random() * 8, w: 0, flapT: Math.random() * 3, flap: false, ph: Math.random() * 10, dir: i % 3 ? 1 : -1, cx: 0, cz: 0 });
    }
    this.scene.add(group);
    this.gulls = { group, list, mats: [mat], geos: [body, wingR, wingL] };
  }

  _gullsUpdate(dt) {
    const G = this.gulls;
    if (!G || !G.group.visible) return;
    for (const g of G.list) {
      const v = 5.5 + Math.sin(this.t * 0.3 + g.ph) * 1.2;          // m/s
      g.a += g.dir * v / g.rad * dt;
      const x = g.cx + Math.cos(g.a) * g.rad, z = g.cz + Math.sin(g.a) * g.rad;
      const y = g.h + Math.sin(this.t * 0.7 + g.ph) * 1.2;
      g.root.position.set(x, y, z);
      // facing along the circle, banked into it
      const tx = -Math.sin(g.a) * g.dir, tz = Math.cos(g.a) * g.dir;
      g.root.rotation.set(0, Math.atan2(-tx, -tz), 0);
      g.root.rotateZ(-g.dir * 0.32);
      // flapping now and then, gliding with the wings a little up between
      g.flapT -= dt;
      if (g.flapT <= 0) { g.flap = !g.flap; g.flapT = g.flap ? 0.8 + Math.random() * 1.2 : 2 + Math.random() * 3; }
      g.w += dt * (g.flap ? 2.6 : 0) * Math.PI * 2;
      const beat = g.flap ? Math.sin(g.w) * 0.75 : 0.12 + Math.sin(this.t * 2 + g.ph) * 0.04;
      g.l.rotation.z = -beat; g.r.rotation.z = beat;
    }
  }

  _gullCry() {
    const G = this.gulls;
    if (!G) return;
    const g = G.list[Math.floor(Math.random() * G.list.length)];
    const p = g.root.position;
    const name = this.sound && this.sound.e && this.sound.e.sfx && this.sound.e.sfx.harbour_gull ? 'harbour_gull' : 'gull_call';
    if (this.sound) this.sound.play(name, { x: p.x, y: p.y, z: p.z }, { gain: 0.9 });
  }

  // ------------------------------------------------------------ the evening glow
  // The last of the evening low over Saltsjön, out where the ferry comes from,
  // and its path on the water: the ferry comes in against it (motljus). The
  // glow is an additive quad, no fog, outside the terrain's lift; the path is
  // the water's own (water.js glow: the waves catch a low sun there); both
  // faded in with the scene.
  _makeGlow() {
    if (this.glow) return;
    const U = { uI: { value: 0 }, uT: this.uniforms.uHairT, uCol: { value: new THREE.Color(1.0, 0.62, 0.34) } };
    const band = new THREE.Mesh(new THREE.PlaneGeometry(760, 120), new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uI; uniform vec3 uCol; varying vec2 vUv;
        void main() {
          float y = vUv.y, x = abs(vUv.x - 0.5) * 2.0;
          float a = smoothstep(0.0, 0.07, y) * pow(1.0 - y, 4.0) * (1.0 - x * x);
          // a hotter core low in the middle, where the sun went
          a += 1.6 * smoothstep(0.0, 0.05, y) * exp(-y * 14.0) * exp(-x * x * 18.0);
          gl_FragColor = vec4(uCol * a * uI, 1.0);
        }`,
    }));
    for (const m of [band]) { m.userData.terrSkip = true; m.userData.cameraIgnore = true; m.frustumCulled = false; m.renderOrder = -1; m.visible = false; this.scene.add(m); }
    this.glow = { band, U };
  }

  _placeGlow() {
    const G = this.glow, o = this.o, H = this.H;
    // towards where the ferry waits, flat
    const b = o.boat ? o.boat.pos : null;
    const d = new THREE.Vector3(b ? b.x - H.x : this.f.x, 0, b ? b.z - H.z : this.f.z).normalize();
    this.glowDir = d;
    G.band.position.set(H.x + d.x * 360, -1.35 + 50, H.z + d.z * 360);
    G.band.lookAt(H.x, -1.35 + 50, H.z);
    // the path on the water: a sun just over the horizon behind the band
    getWater().glow({ x: d.x, y: 0.035, z: d.z }, G.U.uCol.value, 0);
    G.band.visible = true;
  }

  // ------------------------------------------------------------ the scene
  // o: { quay: {x, z, nx, nz, heading}, gangway, boat (beacons.js boat handle),
  //      party, dock(), board(after), away(), win(opts) } from missions.js
  begin(o) {
    const h = this.heroFn();
    if (!h || this.active) return;
    this.o = o; this.active = true; this.t = 0; this.timers = []; this.titled = false; this.dockedAt = null; this.handed = false;
    this.events = [];
    const q = o.quay, hd = q.heading * Math.PI / 180;
    this.f = new THREE.Vector3(q.nx, 0, q.nz).normalize();            // out over the water
    this.s = new THREE.Vector3(Math.sin(hd), 0, -Math.cos(hd));       // along the quay
    // the ferry comes in from out on Saltsjön along its own way (missions.js ferryAt); the camera comes in along the quay from -s
    this.H = new THREE.Vector3(h.pos.x, 0, h.pos.z);
    this.face = h.heading;
    this.setPhase('harbour');
    this._ev('begin', { x: +h.pos.x.toFixed(1), z: +h.pos.z.toFixed(1) });
    // the music goes; what is left is the wind, the water and the gulls
    this._music(0);
    // the evening over Saltsjön: the last light low where the ferry comes from
    if (this.dusk && this.dusk.k > HARBOUR.DUSK) this.dusk.set(HARBOUR.DUSK, 8);
    this._makeGlow();
    this._placeGlow();
    // the wind and the hair
    this.uniforms.uHairWind.value.copy(this.f).negate();
    // gulls over the quay and the water in front of her
    this._makeGulls();
    for (const g of this.gulls.list) { g.cx = this.H.x + this.f.x * 12 - this.s.x * 3; g.cz = this.H.z + this.f.z * 12 - this.s.z * 3; }
    this.gulls.group.visible = true;
    this._gullNext = 1.2;
    this._gustNext = 4;
    // the water at the quay edge in front of her
    if (this.sound && this.sound.loop) this.water = this.sound.loop('harbour_water', { x: q.x, y: 0, z: q.z }, { gain: 1 });
    // the ferry: its signal far out, then in it comes
    this.at(0.6, () => { if (o.boat && o.boat.horn) o.boat.horn(0.55); this._ev('horn_far'); });
    this.at(HARBOUR.DOCK_AT, () => { if (o.dock) o.dock(); this._ev('dock'); });
    this.at(HARBOUR.PHONE_AT, () => { if (this.onPhone && this.onPhone()) this._ev('phone'); });
  }

  at(s, fn) { this.timers.push({ at: this.t + s, fn }); }
  _ev(name, extra = {}) { const e = { name, t: +this.t.toFixed(2), ...extra }; this.events.push(e); this.log({ type: 'harbour', ...e }); }

  _music(on) {
    const e = this.sound && this.sound.e;
    const bus = e && e.musicBus;
    if (!bus || !e.ctx) return;
    if (this._musicBase == null) this._musicBase = bus.gain.value;
    bus.gain.cancelScheduledValues(e.ctx.currentTime);
    bus.gain.setTargetAtTime(on ? this._musicBase : 0, e.ctx.currentTime, on ? 0.4 : HARBOUR.MUSIC_FADE);
    this._musicOff = !on;
  }

  update(dt, t) {
    this.T = t ?? this.T + dt;
    if (!this.active) return;
    this.t += dt;
    const h = this.heroFn(), o = this.o;
    const due = this.timers.filter((q) => q.at <= this.t);
    if (due.length) { this.timers = this.timers.filter((q) => q.at > this.t); for (const q of due) try { q.fn(); } catch (err) { console.warn('harbour', err); } }
    // the wind comes up
    this.uniforms.uHairT.value += dt;
    this.uniforms.uHairAmp.value = HARBOUR.HAIR_AMP * smooth(this.t / HARBOUR.HAIR_RAMP);
    if (this.hair && this.hair.mesh) {
      // the wind in the hair's own frame (her heading turns it)
      this._m.copy(this.hair.mesh.matrixWorld).invert();
      this._v.copy(this.f).negate().addScaledVector(this.s, 0.35 * Math.sin(this.t * 0.4)).normalize().transformDirection(this._m);
      this.uniforms.uHairWind.value.copy(this._v);
    }
    if (this.glow) { this.glow.U.uI.value = HARBOUR.GLOW * smooth(this.t / 6); getWater().glow(null, null, this.glow.U.uI.value * HARBOUR.PATH); }
    this._gullsUpdate(dt);
    if ((this._gullNext -= dt) <= 0) { this._gullCry(); this._gullNext = 1.4 + Math.random() * 3.2; }
    if ((this._gustNext -= dt) <= 0 && this.sound && h) { this.sound.play('wind_gust', { x: h.pos.x + this.f.x * 6, y: 2, z: h.pos.z + this.f.z * 6 }, { gain: 0.5 }); this._gustNext = 7 + Math.random() * 5; }
    // the music stays gone (a roar's duck in engine.js ramps the bus back)
    if (this._musicOff && (this._musicCheck = (this._musicCheck || 0) + dt) > 1) { this._musicCheck = 0; this._music(0); }
    // nothing hunts her here: whatever comes near is sent off again
    if ((this._scareT = (this._scareT || 0) - dt) <= 0 && h) {
      this._scareT = 3;
      for (const d of this.dinosFn() || []) {
        if (d.dead || d.removed || !d.scare) continue;
        if (Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z) < HARBOUR.SCARE_R && d.state !== 'scare') d.scare(this.T, h.pos.x, h.pos.z, 20);
      }
    }
    // she turns to the ferry
    const b = o.boat;
    if (h && !this.handed) {
      const tx = b ? b.pos.x : this.H.x + this.f.x * 30, tz = b ? b.pos.z : this.H.z + this.f.z * 30;
      const want = Math.atan2(tx - h.pos.x, -(tz - h.pos.z));
      let d = want - this.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.face += d * Math.min(1, dt * 1.2);
      h.heading = this.face;
      this.setBody(this.face);
      if (h._place) h._place();
    }
    // alongside: the title, a horn near, then aboard (or the ferry)
    const docked = b ? b.docked : this.t > 24;
    if (!this.titled && (docked || this.t > HARBOUR.DOCK_MAX)) {
      this.titled = true; this.dockedAt = this.t;
      if (this.announce) this.announce.show({ over: 'Nästa hållplats', name: 'Skeppsholmen', under: 'Djurgårdsfärjan', dur: 3.4 });
      if (b && b.horn) b.horn(0.9);
      this._ev('alongside');
      this.at(HARBOUR.HOLD_AFTER, () => this._aboard());
    }
    if (this.fadeHero != null && h) {
      this.fadeHero = Math.max(0, this.fadeHero - dt / 0.5);
      this._heroOpacity(h, this.fadeHero);
    }
  }

  _aboard() {
    const o = this.o;
    // Djurgårdsfärjan (ferry.js, region.js): when the game has it, the
    // mission's end (missions.js finish -> main.js endByBoat -> boardFromBoat)
    // takes her across from where this boat lies. The people go aboard here,
    // she stays in sight for the ferry's deck, and the scene gives the game back.
    const G = typeof window !== 'undefined' && window.__game ? window.__game : null;
    if (G && G.ferry) {
      this._ev('ferry');
      if (o.board) o.board(() => { this.release(); if (o.win) o.win(); });
      return;
    }
    // without it: aboard, away, and the end screen over the ferry leaving
    this._ev('board');
    if (o.board) o.board(() => { this.fadeHero = 1; this._ev('hero_aboard'); if (o.away) o.away(); });
  }

  _heroOpacity(h, a) {
    h.model.traverse((m) => {
      if (!m.isMesh) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        const u = mat.userData;
        if (u.hbOpacity === undefined) { u.hbOpacity = mat.opacity; u.hbTransparent = mat.transparent; }
        mat.opacity = u.hbOpacity * a; if (!mat.transparent) { mat.transparent = true; mat.needsUpdate = true; }
      }
    });
    if (a <= 0) h.model.visible = false;
  }

  // The ferry module is done with the scene: the game camera and play again.
  release() { this._ev('release'); this.active = false; this.setPhase('play'); this._end(); }

  // ------------------------------------------------------------ the camera
  // In from her side along the quay (wide, her in profile, the water beyond),
  // round to over her shoulder looking out at the ferry coming in.
  camera(cam) {
    if (!this.active || this.handed) return;
    const h = this.heroFn();
    if (!h) return;
    if (!this.cam.from) { this.cam.from = cam.position.clone(); this.cam.fromLook = cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(10).add(cam.position); this.cam.fov = cam.fov; }
    // the glide: round her from her side to behind her shoulder; when the
    // ferry is alongside, back and up so that she, the ferry and the people are in it
    const u = smooth(this.t / HARBOUR.GLIDE);
    const w = this.dockedAt == null ? 0 : smooth((this.t - this.dockedAt) / HARBOUR.BACK);
    const ang = lerp(lerp(-1.62, -0.78, u), -1.0, w);   // -pi/2 at her side, 0 straight behind her
    const r = lerp(lerp(9.5, 6.2, u), 12.5, w), y = lerp(lerp(1.45, 2.0, u), 3.6, w);
    const H = this.H, f = this.f, s = this.s;
    // behind her is -f; her side away from the ferry is -s
    const bx = -Math.cos(ang), bs = Math.sin(ang);
    this.cam.pos.set(H.x + (f.x * bx + s.x * bs) * r, y, H.z + (f.z * bx + s.z * bs) * r);
    const b = this.o.boat;
    const head = this._w.set(h.pos.x, 1.45, h.pos.z);
    const far = b ? this._v.set(b.pos.x, 2.0, b.pos.z) : this._v.set(H.x + f.x * 40, 2, H.z + f.z * 40);
    // the look leaves her for the water as the camera comes round: a point
    // from her head towards the ferry, 0.5 m out at first and 9 m at the end
    // (she stays in the frame, the ferry comes into it)
    far.sub(head); far.y *= 0.3; far.normalize();
    this.cam.look.copy(head).addScaledVector(far, lerp(lerp(0.5, 9, u), 5, w));
    // the cut from the game camera blended over the first seconds
    const k = smooth(this.t / HARBOUR.BLEND);
    cam.position.copy(this.cam.from).lerp(this.cam.pos, k);
    const look = this.cam.fromLook.clone().lerp(this.cam.look, k);
    cam.lookAt(look);
    const fov = lerp(this.cam.fov, 42, k);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // the people trail behind her, where the camera comes round: one the lens
    // would be in is not drawn until it is clear (main.js does the same for the animals)
    for (const p of this.o.party || []) {
      if (!p || !p.model || p.state === 'aboard' || p.state === 'boarding') continue;
      const d = Math.hypot(p.pos.x - cam.position.x, p.pos.z - cam.position.z);
      const hid = !!p._hbLens;
      if (hid ? d > 1.3 : d < 1.0) { p._hbLens = !hid; p.model.visible = hid; }
    }
  }

  _end() {
    if (this.gulls) this.gulls.group.visible = false;
    if (this.glow) { this.glow.band.visible = false; this.glow.U.uI.value = 0; getWater().glow(null, null, 0); }
    if (this.water) { try { this.water.stop(1.5); } catch { /* gone */ } this.water = null; }
    this.uniforms.uHairAmp.value = 0;
    if (this._musicOff) this._music(1);
    const h = this.heroFn();
    if (h && this.fadeHero != null) { h.model.visible = true; h.model.traverse((m) => { if (!m.isMesh) return; for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { const u = mat.userData; if (u.hbOpacity !== undefined) { mat.opacity = u.hbOpacity; mat.transparent = u.hbTransparent; mat.needsUpdate = true; delete u.hbOpacity; } } }); }
    this.fadeHero = null;
    this.cam.from = null;
    for (const p of (this.o && this.o.party) || []) if (p && p._hbLens) { p._hbLens = false; if (p.state !== 'aboard') p.model.visible = true; }
  }

  reset() {
    if (!this.active && !this.gulls && this.fadeHero == null) return;
    const was = this.active;
    this.active = false; this.timers = []; this.handed = false;
    this._end();
    if (was) this._ev('reset');
  }

  state() {
    return { active: this.active, t: +this.t.toFixed(2), titled: !!this.titled, dockedAt: this.dockedAt, handed: !!this.handed, hair: !!this.hair, hairAmp: +this.uniforms.uHairAmp.value.toFixed(2), events: this.events.slice() };
  }
}
