// The pterosaur by the ferry (the owner 2026-12-06: "En flygande pterodactyl när man åker
// båt"): while she crosses on Djurgårdsfärjan a pterosaur comes down from behind, glides along
// beside her low over the water, slowly past, makes a wide turn out over the water ahead and
// comes back in beside the bow, and climbs away ahead. Peaceful, only to look at: nothing to do, no line, no stop.
//
//   W.flyg = new Flyg({ scene, camera, ferry: () => W.ferry, hero: () => W.hero, svan: () => W.svan, sound, log, params })
//   W.flyg.begin()                // a crossing begins (ferryflow.js crossTo)
//   W.flyg.update(dt, t)          // every frame of the crossing (ferryflow.js updateFerry)
//   W.flyg.cancel()               // the crossing is over or was cut short
//
// It comes after the areas are swapped (ferry.js SWAP_AT), the swan lizard before (svanodla.js
// keeps the ferry on the near side of the swap while she is there), so the two never meet.
// ?flygodla=0 without it.
//
// The model is built in Blender (blender/flygodla.py: no CC0 pterosaur was to be found), flat
// and straight, and posed here every frame: the wing beat that runs out along the wing, the
// glide, the bank in the turns, the head that turns to the ferry.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FERRY } from './ferry.js';
import { loadMissionSfx } from './beacons.js';

// Everything one may want to change.
export const FLYGODLA = {
  FRAN: 0.42,            // where on the way it comes, as a share of the crossing (the areas are swapped at 0.40: keep it over that)
  STORLEK: 1.9,          // its size (1 = 6.6 m from wing tip to wing tip)
  SLAG_HZ: 1.25,         // wing beats a second
  // Its way in the ferry's own frame: [s, m out to her side of the ferry, m over the water, m ahead of where she stands].
  // Down from behind, in beside her and slowly past, low over the water where the deck's view has it
  // large; a wide turn out over the water ahead and back in beside the bow; then ahead and up, away.
  // It keeps abeam of her while it is near (ahead of her the ferry's house is in the way of the view)
  // and never goes round the far side.
  VAG: [
    [0, 60, 30, -120],
    [3.5, 22, 9, -30],
    [6, 14, 4.0, -10],
    [9.5, 12, 3.0, -3],
    [13, 12, 3.2, 3],
    [15.5, 13, 4.5, 14],
    [18, 26, 7, 34],
    [20.5, 40, 8, 26],
    [23, 32, 6, 6],
    [25.5, 15, 4.0, -2],
    [28, 13, 4.2, 10],
    [30.5, 20, 12, 60],
    [34, 50, 40, 140],
  ],
  SE: [5.5, 30],         // s of its way during which the view turns to it (unless the player turns the view herself)
  ROP: [7, 24],          // s of its way when it calls
  KVAR: 23,              // s of its way after which it flies on to the end though the ferry has landed
};

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- the figure
let _gltf = null;
export class FlygFigure {
  static async load() {
    if (!_gltf) _gltf = new GLTFLoader().loadAsync('/assets/flygodla.glb');
    const g = await _gltf;
    return new FlygFigure(g.scene);
  }

  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = 'flygodla';
    this.model = scene;
    this.root.add(scene);
    this.root.scale.setScalar(FLYGODLA.STORLEK);
    this.bones = {};
    this.tris = 0; this.meshes = 0;
    scene.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh || o.isSkinnedMesh) {
        o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.userData.cameraIgnore = true; o.userData.noCollide = true;
        if (o.material) { o.material.roughness = 0.72; o.material.side = THREE.DoubleSide; }
        this.meshes++; this.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      }
    });
    // the rest pose in its own frame: each bone's orientation, and the axes it is turned about
    this.root.updateMatrixWorld(true);
    const inv = this.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.rest = {};
    for (const [n, b] of Object.entries(this.bones)) {
      const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv), qi = q.clone().invert();
      this.rest[n] = {
        local: b.quaternion.clone(),
        ax: new THREE.Vector3(1, 0, 0).applyQuaternion(qi),   // its own sideways axis: nodding
        ay: new THREE.Vector3(0, 1, 0).applyQuaternion(qi),   // up: turning to a side, sweeping a wing back
        az: new THREE.Vector3(0, 0, 1).applyQuaternion(qi),   // forward: the wing beat
      };
    }
    this.phase = 0;        // of the wing beat
    this.power = 0.3;      // 0 gliding .. 1 beating hard
    this.look = 0;         // rad the head turns to a side
    this.mouth = 0;        // 0 shut .. 1 open
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion();
  }

  _turn(name, ...turns) {
    const R = this.rest[name], b = this.bones[name];
    if (!R || !b) return;
    b.quaternion.copy(R.local);
    for (const [axis, a] of turns) b.quaternion.multiply(this._q.setFromAxisAngle(R[axis], a));
  }

  // Pose it for this frame. power: how hard it beats its wings; the beat runs out along the wing
  // (the hand after the arm), the wings are swept back a little on the way up.
  pose(dt, power) {
    const F = FLYGODLA;
    this.power = damp(this.power, power, 2.5, dt);
    const p = this.power;
    this.phase += dt * 2 * Math.PI * F.SLAG_HZ * (0.75 + 0.35 * p);
    const ph = this.phase;
    const beat = (lag) => Math.sin(ph - lag);
    for (const [side, sx] of [['l', 1], ['r', -1]]) {
      // (a turn about the forward axis: the left wing up is a positive turn, the right wing a negative one)
      const a0 = (7 + (4 + 30 * p) * beat(0)) * DEG;
      const a1 = (-5 + (3 + 22 * p) * beat(0.9)) * DEG;
      const a2 = (-8 + (5 + 26 * p) * beat(1.7)) * DEG;
      const sweep = (4 + 9 * p * Math.max(0, Math.cos(ph - 0.6))) * DEG;   // back on the way up
      this._turn('wing_' + side + '0', ['az', sx * a0], ['ay', sx * sweep * 0.5]);
      this._turn('wing_' + side + '1', ['az', sx * a1], ['ay', sx * sweep]);
      this._turn('wing_' + side + '2', ['az', sx * a2], ['ay', sx * sweep * 1.4]);
    }
    // the neck up and the head level (a pelican's S), the head turned to what it looks at
    this._turn('neck', ['ax', -24 * DEG], ['ay', this.look * 0.45]);
    this._turn('head', ['ax', 27 * DEG], ['ay', this.look * 0.55]);
    this._turn('jaw', ['ax', 22 * DEG * clamp(this.mouth, 0, 1)]);
    // the body rides up on the downstroke
    this.model.position.y = -0.1 * p * Math.cos(ph);
    this.model.rotation.x = -0.035 * p * Math.sin(ph);
  }

  dispose() { if (this.root.parent) this.root.parent.remove(this.root); }
}

// ---------------------------------------------------------------- the crossing's moment
export class Flyg {
  constructor(c) {
    this.c = c;
    this.state = 'none';       // none | flying
    this.coming = false;
    this.fig = null;
    this.t = 0;
    this.seen = 0;
    this.off = !!(c.params && c.params.get('flygodla') === '0');
    this.group = new THREE.Group();
    this.group.name = 'flyg';
    this.group.visible = false;
    this.group.userData.terrSkip = true;      // its own heights, over the water (as the ferry's)
    c.scene.add(this.group);
    const V = FLYGODLA.VAG;
    this.times = V.map((p) => p[0]);
    this.curve = new THREE.CatmullRomCurve3(V.map((p) => new THREE.Vector3(p[1], p[2], p[3])), false, 'centripetal');
    this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.heading = 0; this.pitch = 0; this.bank = 0; this.side = 1; this.h0 = 0;
    this._l = new THREE.Vector3();
  }

  // a crossing begins
  begin() {
    this.cancel();
    this.coming = !this.off;
    if (this.coming && this.c.sound && !this._sfx) this._sfx = loadMissionSfx(this.c.sound, undefined, 'manifest_bronto.json').catch(() => {});
    if (this.coming && !this.fig && !this._loading) this._loading = FlygFigure.load().then((f) => { this.fig = f; this.group.add(f.root);
      // build its shader now, while it is still far from the view, and not in the frame it first shows
      const c = this.c;
      if (c.renderer && c.renderer.compile) { this.group.visible = true; try { c.renderer.compile(this.group, c.camera, c.scene); } catch (e) { /* old three */ } this.group.visible = this.state === 'flying'; }
    }).catch((e) => { console.warn('flygödlan', e); this.coming = false; });
    return this.coming;
  }

  // its place on its way at time t, in the ferry's frame: (out to its side, up, ahead)
  _way(t, out) {
    const T = this.times, n = T.length;
    let i = 0;
    while (i < n - 2 && t > T[i + 1]) i++;
    const k = clamp((t - T[i]) / (T[i + 1] - T[i]), 0, 1);
    return this.curve.getPoint((i + k) / (n - 1), out);
  }
  _world(t, F, out) {
    const l = this._way(t, this._l), h = F.heading;
    // the ferry's bow is (sin h, -cos h), her starboard side (cos h, sin h)
    const a = l.z + this.h0;
    out.set(F.pos.x + Math.cos(h) * l.x * this.side + Math.sin(h) * a, FERRY.WATER + l.y, F.pos.z + Math.sin(h) * l.x * this.side - Math.cos(h) * a);
    return out;
  }

  update(dt, t) {
    const F = this.c.ferry(), V = FLYGODLA;
    if (!F) return;
    if (this.state === 'none') {
      const svan = this.c.svan && this.c.svan();
      if (!this.coming || !this.fig || F.phase !== 'sailing' || !F.swapped || !F.L || F.s < V.FRAN * F.L || F.hold || (svan && svan.state !== 'none')) return;
      // on the side of the ferry she stands on (in the middle: the side the view is turned to), counted from where she stands
      const cam = this.c.camera, d = cam.getWorldDirection(this._l), h = F.heading, hero = this.c.hero();
      const hx = hero && hero.pos ? hero.pos.x - F.pos.x : 0, hz = hero && hero.pos ? hero.pos.z - F.pos.z : 0;
      const right = hx * Math.cos(h) + hz * Math.sin(h);
      this.h0 = clamp(hx * Math.sin(h) - hz * Math.cos(h), -20, 20);
      this.side = Math.abs(right) > 0.6 ? Math.sign(right) : d.x * Math.cos(h) + d.z * Math.sin(h) < 0 ? -1 : 1;
      this.state = 'flying'; this.t = 0; this.called = 0;
      this.coming = false;
      this._world(0, F, this.pos); this.prev.copy(this.pos);
      this._first = true;
      this.group.visible = true;
      this.seen++;
      this.c.log({ type: 'game', name: 'flygodla', side: this.side, s: Math.round(F.s) });
    }
    if (dt <= 0) return;
    this.t += dt;
    const end = this.times[this.times.length - 1];
    if (this.t >= end || (F.phase !== 'sailing' && F.phase !== 'docking' && this.t < V.KVAR)) { this._gone(F); return; }
    this._world(this.t, F, this.pos);
    // which way it flies over the water: its way in the ferry's frame and the ferry's own speed together
    this.vel.copy(this.pos).sub(this.prev).divideScalar(dt);
    this.prev.copy(this.pos);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    let turn = 0;
    if (sp > 1.5) {
      const hd = Math.atan2(this.vel.x, this.vel.z);
      if (this._first) { this.heading = hd; this._first = false; }
      const was = this.heading;
      this.heading = was + wrap(hd - was) * (1 - Math.exp(-4 * dt));
      turn = wrap(this.heading - was) / dt;
      this.pitch = damp(this.pitch, clamp(Math.atan2(this.vel.y, sp), -0.45, 0.45), 2.5, dt);
    }
    this.bank = damp(this.bank, clamp(turn * 1.5, -0.75, 0.75), 2.2, dt);
    const fig = this.fig;
    this.group.position.copy(this.pos);
    this.group.rotation.set(-this.pitch, this.heading, -this.bank, 'YXZ');
    // it beats its wings on the way up and when it is slow, and glides on the way down
    const climb = this.vel.y;
    const lazy = 0.5 + 0.5 * Math.sin(this.t * 0.9 + 1);
    const power = clamp(0.22 + 0.2 * lazy + climb * 0.16 + (sp < 9 ? 0.3 : 0), 0.06, 1);
    // the head to the ferry while it is near
    const hero = this.c.hero();
    if (hero && hero.pos) {
      const dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      const want = dist < 60 ? clamp(wrap(Math.atan2(dx, dz) - this.heading), -55 * DEG, 55 * DEG) : 0;
      fig.look = damp(fig.look, want, 2, dt);
    }
    // its call, the beak open
    const R = V.ROP;
    if (this.called < R.length && this.t >= R[this.called]) {
      this.called++; this.callT = 0.9;
      if (this.c.sound) this.c.sound.play('flygodla_call', { x: this.pos.x, y: this.pos.y, z: this.pos.z }, { gain: 0.9 });
    }
    this.callT = Math.max(0, (this.callT || 0) - dt);
    fig.mouth = Math.sin(Math.PI * clamp(this.callT / 0.9, 0, 1));
    fig.pose(dt, power);
    // the view turns to it as it comes down beside her (ferry.js camLook: not while the player turns the view herself)
    if (this.t >= V.SE[0] && this.t < V.SE[1]) { F.camLook = { x: this.pos.x, z: this.pos.z, until: t + 0.5 }; this._look = true; }
    else if (this._look) { this._look = false; if (F.camLook && F.camLook.until < t + 1) F.camLook = null; }
  }

  _gone(F) {
    if (this._look && F && F.camLook) F.camLook = null;
    this._look = false;
    this.state = 'none';
    this.group.visible = false;
  }

  // the crossing was cut short, or a new one begins
  cancel() {
    const F = this.c.ferry && this.c.ferry();
    if (this.state !== 'none') this._gone(F);
    this.coming = false;
  }

  status() {
    const r = (x) => +x.toFixed(2);
    return { state: this.state, coming: this.coming, off: this.off, loaded: !!this.fig, seen: this.seen, t: r(this.t), side: this.side || 0,
      pos: [r(this.pos.x), r(this.pos.y), r(this.pos.z)], heading: r(this.heading), pitch: r(this.pitch), bank: r(this.bank),
      power: this.fig ? r(this.fig.power) : 0, tris: this.fig ? this.fig.tris : 0, meshes: this.fig ? this.fig.meshes : 0 };
  }
}
