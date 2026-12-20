// The figures of the dive (minigames/dyk.js): she who swims, with the strokes made in code on her
// bones (the heroes have no swimming clip), the big sea lizard (blender/havsodla.py) and the raptors
// paddling at the surface seen from below.
//
//   Rig        aims a figure's bones in the figure's own frame (each bone toward a direction)
//   Swimmer    the heroine lying in the water: pose(dt, { effort, lamp }) -> her hand and head
//   SeaLizard  the big one: pose(dt, t, speed), eyes that answer the lamp
//   Paddler    a raptor at the surface

import * as THREE from 'three';
import { loadHeroine, loadDino, gltf, clamp, damp, lerp, smooth } from '../minigames/kit.js';
import { makeGlint } from './scen.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();

// ---------------------------------------------------------------- bones aimed in the figure's frame
// The pose the figure has when the rig is made is its rest. A bone is then either aimed (its line to
// its child turned to a direction, the shortest way from rest) or turned (an angle round an axis),
// both given in the figure's own frame and not in its parent bone's; a bone left alone follows its parent.
export class Rig {
  constructor(model, child = {}) {
    this.model = model; this.list = []; this.b = {};
    model.updateMatrixWorld(true);
    const mi = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    const inv = _m.copy(model.matrixWorld).invert().clone();
    model.traverse((o) => {
      if (!o.isBone) return;
      const qm0 = o.getWorldQuaternion(new THREE.Quaternion()).premultiply(mi);
      const R = { bone: o, q0: o.quaternion.clone(), qm0, qm: qm0.clone(), up: qm0.clone().multiply(_q.copy(o.quaternion).invert()), dir0: null, parent: null, set: false };
      this.list.push(R); this.b[o.name] = R;
    });
    for (const R of this.list) {
      R.parent = R.bone.parent && R.bone.parent.isBone ? this.b[R.bone.parent.name] : null;
      const want = child[R.bone.name];
      const c = (want && this.b[want] && this.b[want].bone) || R.bone.children.find((k) => k.isBone);
      if (c) R.dir0 = c.getWorldPosition(new THREE.Vector3()).sub(R.bone.getWorldPosition(_v)).transformDirection(inv);
    }
  }
  has(name) { return !!this.b[name]; }
  // the bone's line to its child along d (the figure's frame; need not be unit)
  aim(name, d) {
    const R = this.b[name];
    if (!R || !R.dir0) return;
    R.qm.setFromUnitVectors(R.dir0, _v.copy(d).normalize()).multiply(R.qm0); R.set = true;
  }
  // the bone turned from its rest by `angle` round `axis` (the figure's frame)
  turn(name, axis, angle) {
    const R = this.b[name];
    if (!R) return;
    R.qm.setFromAxisAngle(axis, angle).multiply(R.qm0); R.set = true;
  }
  // the bone goes with its parent as when left alone, and is turned by `angle` round `axis` on top of
  // that (the axis in the figure's frame at rest, carried along by the parent): a jaw on a head that turns
  rel(name, axis, angle) {
    const R = this.b[name];
    if (!R) return;
    (R.relq = R.relq || new THREE.Quaternion()).setFromAxisAngle(axis, angle); R.set = 'rel';
  }
  apply() {
    for (const R of this.list) {
      const P = R.parent, pq = P ? P.qm : R.up;
      if (!R.set) { R.bone.quaternion.copy(R.q0); R.qm.copy(pq).multiply(R.q0); continue; }
      if (R.set === 'rel') {
        R.qm.copy(R.relq).multiply(R.qm0);
        if (P) R.qm.premultiply(_q.copy(P.qm).multiply(_q2.copy(P.qm0).invert()));
      }
      R.bone.quaternion.copy(pq).invert().multiply(R.qm);
      R.set = false;
    }
  }
}

// a direction between two keys of [x, y, z], t 0..1
const mix3 = (a, b, t, out) => out.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
// a value along keys [[at, v], ...] over a cycle 0..1 (the first key again at 1), eased
function keyed(keys, p, out) {
  const n = keys.length;
  for (let i = 0; i < n; i++) {
    const a = keys[i], b = keys[(i + 1) % n], p0 = a[0], p1 = i + 1 < n ? b[0] : b[0] + 1;
    if (p >= p0 && p < p1) { const t = smooth((p - p0) / (p1 - p0)); return out ? mix3(a[1], b[1], t, out) : lerp(a[1], b[1], t); }
  }
  return out ? out.fromArray(keys[0][1]) : keys[0][1];
}

// ---------------------------------------------------------------- she who swims
// In her own frame (the model standing): +y is toward her head, which is forward when she lies in
// the water, +z is her front, which is down, +x is her left.
// The right arm holds the lamp out ahead. The left arm and the legs swim: a breast stroke with one
// arm, the legs drawn up and kicked out like a frog's, and a glide between in which the legs are
// never quite still.
const ARM = {      // the left arm over a stroke: [at, upper arm, forearm]
  upper: [[0.0, [0.16, 0.97, 0.12]], [0.3, [0.2, 0.96, 0.14]], [0.48, [0.8, 0.52, 0.28]], [0.64, [0.62, -0.3, 0.5]], [0.8, [0.3, 0.25, 0.9]]],
  fore: [[0.0, [0.02, 1, 0.1]], [0.3, [0.06, 1, 0.12]], [0.48, [0.62, 0.72, 0.3]], [0.64, [-0.15, 0.5, 0.82]], [0.8, [-0.12, 0.96, 0.3]]],
};
const LEG = {      // the legs: how far the knees are drawn up, and how far apart
  bend: [[0.0, 0], [0.34, 0], [0.62, 1], [0.8, 0.05]],
  spread: [[0.0, 0], [0.36, 0], [0.56, 0.7], [0.7, 1], [0.84, 0.35]],
};
export const SWIM = { STROKE: 1.45, IDLE: 2.9, CHEST: 1.16, FLUTTER: [0.11, 4.6] };      // s per stroke swimming and treading; her chest over her feet (m); the legs' small paddling in the glide (how far, rad/s)

export class Swimmer {
  static async load(kind = 'girl') { return new Swimmer(await loadHeroine(kind)); }

  constructor(fig) {
    this.fig = fig;
    this.root = new THREE.Group(); this.root.name = 'dyk_swimmer';       // at her chest; +z is where she swims
    this.bank = new THREE.Group();                                       // the roll into a turn, the body's rock with the kick
    const lie = new THREE.Group();
    lie.rotation.x = Math.PI / 2;                                        // standing -> lying, the face down
    fig.root.position.y = -SWIM.CHEST;
    lie.add(fig.root); this.bank.add(lie); this.root.add(this.bank);
    this.root.updateMatrixWorld(true);
    this.rig = new Rig(fig.model, { spine_03: 'neck_01', hand_l: 'middle_01_l', hand_r: 'middle_01_r', pelvis: 'spine_01' });
    // the lamp in her right hand
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.5 }));
    body.rotation.x = Math.PI / 2;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), new THREE.MeshBasicMaterial({ color: 0xfff6d8 }));
    lens.position.z = 0.102;
    this.torch = new THREE.Group(); this.torch.add(body, lens);
    this.ph = 0; this.tt = 0; this.effort = 0; this.roll = 0;
    this.hand = new THREE.Vector3(); this.head = new THREE.Vector3();
    this._d = new THREE.Vector3(); this._d2 = new THREE.Vector3(); this._l = new THREE.Vector3();
    this.kick = 0;        // 0..1: the push of the kick now (the game lets her speed pulse with it)
  }

  // effort 0 (treading water) .. 1 (swimming); turn -1..1 (banks her); lamp: where the lamp points (world, unit)
  pose(dt, { effort = 0, turn = 0, lamp = null } = {}) {
    this.effort = damp(this.effort, effort, 3, dt);
    const e = this.effort;
    this.ph = (this.ph + dt / lerp(SWIM.IDLE, SWIM.STROKE, e)) % 1;
    const p = this.ph, r = this.rig, d = this._d, d2 = this._d2;
    const amp = 0.35 + 0.65 * e;                                  // treading water: the same stroke, smaller
    // ---- the legs
    const bend = keyed(LEG.bend, p) * amp, spread = keyed(LEG.spread, p) * amp;
    this.kick = clamp(1 - Math.abs(p - 0.76) / 0.1, 0, 1);
    // (long legs paddle a little, one up as the other goes down, the knee giving after the thigh)
    this.tt += dt;
    const long = clamp(1 - bend * 3, 0, 1), F = SWIM.FLUTTER;
    for (const s of [1, -1]) {
      const n = s > 0 ? 'l' : 'r';
      const f = s * Math.sin(this.tt * F[1]) * F[0] * long, f2 = s * Math.sin(this.tt * F[1] - 0.9) * F[0] * long;
      r.aim('thigh_' + n, d.set(s * (0.07 + 0.6 * spread), -1 + 0.5 * bend, 0.42 * bend + f));
      r.aim('calf_' + n, d.set(s * (0.05 + 0.55 * spread), -1 + 1.3 * bend, -0.8 * bend - 0.04 + f2 * 1.8 - Math.abs(f) * 0.6));
      r.aim('foot_' + n, d.set(s * (0.1 + 0.5 * spread), -1 + 0.7 * bend, 0.25 - 0.5 * bend + f2));
    }
    // ---- the left arm strokes
    keyed(ARM.upper, p, d); d.lerp(d2.set(0.3, 0.9, 0.2), 1 - amp); r.aim('upperarm_l', d);
    keyed(ARM.fore, p, d); d.lerp(d2.set(0.2, 0.95, 0.2), 1 - amp); r.aim('lowerarm_l', d); r.aim('hand_l', d);
    // ---- the right arm holds the lamp out, along where it points (in her own frame)
    const l = this._l.set(0, 1, 0.08);
    if (lamp) { this.fig.model.updateWorldMatrix(true, false); l.copy(lamp).transformDirection(_m.copy(this.fig.model.matrixWorld).invert()); l.y = Math.max(l.y, 0.35); l.normalize(); }
    r.aim('upperarm_r', d.set(-0.22, 0.9, 0.2).lerp(l, 0.55));
    r.aim('lowerarm_r', d.copy(l).lerp(d2.set(-0.05, 1, 0.1), 0.2));
    r.aim('hand_r', l);
    // ---- the back a little hollow and the head up, to see ahead
    const rock = Math.sin(p * Math.PI * 2 - 1.2) * 0.05 * amp;
    r.turn('spine_02', X, -0.08 + rock);
    r.turn('spine_03', X, -0.2 + rock);
    r.turn('neck_01', X, -0.5);
    r.turn('Head', X, -0.95 + 0.08 * Math.sin(p * Math.PI * 2));
    r.apply();
    this.roll = damp(this.roll, -turn * 0.45, 3, dt);
    this.bank.rotation.set(rock * 0.8, 0, this.roll);
    this.root.updateMatrixWorld(true);
    r.b.hand_r.bone.getWorldPosition(this.hand);
    r.b.Head.bone.getWorldPosition(this.head);
    if (lamp) {
      this.torch.position.copy(this.hand).addScaledVector(lamp, 0.1);
      this.torch.lookAt(_v.copy(this.torch.position).add(lamp));
    }
  }
}

// ---------------------------------------------------------------- the big one
// A sea lizard as long as a bus (blender/havsodla.py: a long head with jaws, four paddles, a deep
// tail). Nothing of it hunts in code here: the dive (dyk.js) moves it; this is its body. It swims with
// its tail, a wave running down the spine, and the paddles trail.
export const HAV = { LEN: 13.5, HEAD: 5.2, WAVE: 0.75, EYE: 0.085 };       // m long; its head ahead of its middle (m); the wave down the spine (per m/s); the eye's glint (m)
export class SeaLizard {
  static async load() { return new SeaLizard(await gltf('/assets/havsodla.glb')); }

  constructor(g) {
    this.root = new THREE.Group(); this.root.name = 'dyk_havsodla';      // +z is where it swims
    this.model = g.scene;        // (one of it: the file's own scene, not a clone)
    this.model.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; if (o.material) { o.material.roughness = 0.62; o.material.metalness = 0; } } });
    this.root.add(this.model);
    this.root.updateMatrixWorld(true);
    this.rig = new Rig(this.model);
    this.spine = ['spine_0', 'spine_1', 'spine_2', 'spine_3', 'tail_0', 'tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5'].filter((n) => this.rig.has(n));
    // its two eyes answer the lamp
    this.eyes = [makeGlint(0xd8ffd0, HAV.EYE * 2.6), makeGlint(0xd8ffd0, HAV.EYE * 2.6)];
    this.eyeAt = [new THREE.Vector3(), new THREE.Vector3()];
    this.ph = 0; this.jaw = 0.12; this.bend = 0;
    this.headPos = new THREE.Vector3();
    this._d = new THREE.Vector3();
  }

  // speed m/s (the tail beats with it), bend -1..1 (the body curved into a turn), jaw 0..1 open
  pose(dt, { speed = 1.5, bend = 0, jaw = 0.12 } = {}) {
    this.ph += dt * (0.5 + HAV.WAVE * speed);
    this.bend = damp(this.bend, bend, 1.5, dt);
    this.jaw = damp(this.jaw, jaw, 4, dt);
    const r = this.rig, n = this.spine.length;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      // the wave grows toward the tail; the head end holds nearly still
      const a = (0.04 + 0.5 * u * u) * Math.sin(this.ph * 2 - u * 5.2) * clamp(0.35 + speed * 0.3, 0.3, 1.2) + this.bend * 0.16 * (0.4 + u);
      r.turn(this.spine[i], Y, a);
    }
    r.turn('neck', Y, -0.06 * Math.sin(this.ph * 2) - this.bend * 0.25);
    r.turn('head', Y, -0.05 * Math.sin(this.ph * 2 + 0.5) - this.bend * 0.3);
    r.rel('jaw', X, this.jaw * 0.6);
    for (const [nm, s, back] of [['flip_fl', 1, 0], ['flip_fr', -1, 0], ['flip_bl', 1, 1], ['flip_br', -1, 1]]) {
      const w = Math.sin(this.ph * 1.1 + back * 1.6) * 0.22;
      r.rel(nm, Z, s * (0.35 + w));         // lifting and falling a little as it goes
    }
    r.apply();
    this.root.updateMatrixWorld(true);
    const eb = ['eye_l', 'eye_r'];
    for (let i = 0; i < 2; i++) { const b = r.b[eb[i]]; if (b) b.bone.getWorldPosition(this.eyeAt[i]); this.eyes[i].position.copy(this.eyeAt[i]); }
    if (r.b.head) r.b.head.bone.getWorldPosition(this.headPos);
  }
}

// ---------------------------------------------------------------- a raptor at the surface
// The raptors of Larmet på Kastellet swim over from Gamla stan. From below: the belly in the
// surface, the tail trailing, the legs paddling under it.
export class Paddler {
  static async load() { return new Paddler(await loadDino('raptor')); }
  constructor(fig) {
    this.fig = fig;
    this.root = new THREE.Group(); this.root.name = 'dyk_paddler';
    // the body lying in the surface, the head held up out of it: only what hangs under the water is seen
    fig.root.rotation.x = -0.22;
    fig.root.position.y = -0.95;
    this.root.add(fig.root);
    fig.play(fig.has('run') ? 'run' : 'walk', { fade: 0, speed: 0.55 });
    this.t = 0;
  }
  update(dt) { this.t += dt; this.fig.update(dt); this.fig.root.position.y = -0.95 + 0.05 * Math.sin(this.t * 2.1); }
}
