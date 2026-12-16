// The brontosaurs on Skeppsholmen (the owner 2026-12-06: "Lite brontosaurus som betar fridfullt
// från träden på Skeppsholmen"): a few huge and peaceful sauropods that stand by the trees and
// browse the crowns. The neck goes up, the head chews, the neck comes down, and now and then
// they walk slowly on to the next tree. They hunt nobody, hurt nobody and cannot be hurt; they
// are not among the dinosaurs of dinos.js and director.js, so nobody is afraid of them.
//
//   A.bronto = new Brontos({ scene, level: A.level, sound: W.sound, hero: () => W.hero })   (game/area.js, Skeppsholmen only)
//   A.bronto.update(dt, t, camera)        // every frame (game/update.js)
//   A.bronto.status()                     // for the tests (hooks.js)
//
// Each one has a round of its own, a circle on a lawn (BRONTO.HERD: found with the island's
// nav, its trees and its streets, off the roads, the pier, the farm and the adventures' places),
// and stops on it where a tree's crown is within its neck's reach. The body is a box in
// obstacles.js that goes with it: she walks round it and the nav plans round it. It waits while
// she stands in its way.
//
// The model is Quaternius' Apatosaurus (CC0) through blender/dinos.py, as the other dinosaurs.
// Only its idle clip is played (the breathing). The legs, the neck and the tail are posed here
// every frame: the source's walk clip moves its four feet at four different speeds over the
// ground (0.42 to 1.41 m/s, blender/cache/dino_bronto_stats.json), so no body speed keeps them
// from sliding. Here a foot on the ground stays where it was put, and the leg is solved to it.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rideAs } from './terrain.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { thingsOf } from './obstacles.js';
import { loadMissionSfx } from './beacons.js';

// Everything one may want to change.
export const BRONTO = {
  // where they live: the middle and the radius of each one's round, which way it walks it
  // (1 or -1) and where on it it starts (rad)
  HERD: [
    { x: 838, z: -44, r: 12, dir: 1, at: 0.6 },     // the lawn north of the farm's pastures, seen from the cattle lane
    { x: 990, z: 60, r: 10, dir: -1, at: 2.4 },     // the lawn south of the pier, by the path to Kastellholmen
    { x: 826, z: 102, r: 10, dir: 1, at: 4.0 },     // the edge of the grove in the south
  ],
  SCALE: 1,              // 1 = 21 m from snout to tail
  WALK: 0.7,             // m/s
  ACCEL: 0.25,           // m/s2
  STRIDE: 2.0,           // m the body goes in one cycle of the four feet (the fore leg reaches 1 m each way from under its shoulder)
  SWING: 0.25,           // share of the cycle a foot is in the air (three feet on the ground at a time)
  LIFT: 0.3,             // m a foot is lifted
  GRAZE_S: [24, 46],     // s at a tree
  NECK_UP_S: 3.4,        // s for the neck to go up to the crown, and
  NECK_DOWN_S: 2.8,      // down again
  CHEW_HZ: 1.3,
  TUG_S: [5, 9],         // s between the tugs at a branch
  CROWN_R: 0.32,         // a tree's crown as a share of its height (blender/region_skeppsholmen.py: 0.28 to 0.36)
  BITE_Y: 0.55,          // where it bites, as a share of the tree's height (the crown's lower edge), and
  BITE_MAX: 8.6,         // m over the ground at most
  CARRY: [38, 8, -14],   // degrees over the level the lower neck, the upper neck and the head are carried at while it walks
  NECK_YAW: 62,          // degrees the neck turns to a side
  WAY: [2.7, 7.5, 4.5],  // it waits while she is this near its side, ahead of it and behind it (m)
  BOX: [1.3, 3.4],       // the body's footprint: half width and half length (m)
  BOX_MOVED: 0.45,       // m the body goes before the footprint is laid again
  SHOW: 190,             // m from the camera: further off it is not drawn
  POSE: 130,             // m from the camera: further off it stands as it stood (no posing)
  HEAR_CHEW: 30, HEAR_STEP: 45, HEAR_CALL: 90,   // m from her
  CALL_S: [28, 60],      // s between its low calls
};

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const frac = (x) => x - Math.floor(x);
const LEGS = [
  // [upper leg, lower leg, foot, when in the cycle it steps]: left hind, left fore, right hind, right fore
  ['BackUpLegL', 'BackLowLegL', 'BackFootL', 0],
  ['FrontUpLegL', 'FrontLowLegL', 'FrontFootL', 0.25],
  ['BackUpLegR', 'BackLowLegR', 'BackFootR', 0.5],
  ['FrontUpLegR', 'FrontLowLegR', 'FrontFootR', 0.75],
];
const TAIL = ['Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5'];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qm = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
// The game is flat (terrain.js): every place here is on y = 0, and the shader lifts each vertex by
// the ground under it, the trees' too. So a foot on y = 0 stands on the lawn wherever it is.
const groundAt = () => 0;

let _gltf = null;
function loadModel() {
  if (!_gltf) _gltf = new GLTFLoader().loadAsync('/assets/bronto.glb');
  return _gltf;
}

// a small generator of its own, so that a seeded run is the same every time
function lcg(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- one brontosaur
export class Bronto {
  constructor(gltf, home, i, ctx) {
    this.i = i;
    this.home = home;
    this.ctx = ctx;
    this.rnd = lcg(977 + i * 131);
    const S = BRONTO.SCALE;
    this.model = skClone(gltf.scene);
    this.model.name = 'bronto_' + i;
    this.model.scale.setScalar(S);
    this.tris = 0; this.meshes = 0;
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.frustumCulled = false;
        o.userData.noCollide = true;   // its footprint is the box below, not its skin in the rest pose
        this.meshes++; this.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      }
    });
    rideAs(this.model, 6 * S, 3 * S);   // on the hills: one piece leaning with the slope under its four legs (terrain.js)
    this.bones = {};
    this.model.traverse((o) => { if (o.isBone) this.bones[o.name.replace(/[.\s]/g, '')] = o; });
    this.mixer = new THREE.AnimationMixer(this.model);
    const idle = gltf.animations.find((a) => a.name === 'idle');
    if (idle) { this.idle = this.mixer.clipAction(idle); this.idle.play(); this.idle.time = this.rnd() * idle.duration; this.idle.timeScale = 0.8; }

    // ---- the rest pose in the model's own frame (metres, +z forward): where each joint is and how each bone is turned
    this.model.position.set(0, 0, 0); this.model.rotation.set(0, 0, 0);
    this.model.updateMatrixWorld(true);
    const at = (n) => new THREE.Vector3().setFromMatrixPosition(this.bones[n].matrixWorld);
    const rq = (n) => this.bones[n].getWorldQuaternion(new THREE.Quaternion());
    this.legs = LEGS.map(([up, low, foot, off]) => {
      const h = at(up), k = at(low), a = at(foot);
      const line = a.clone().sub(h), t = k.clone().sub(h).dot(line) / line.lengthSq();
      return {
        up: this.bones[up], low: this.bones[low], foot: this.bones[foot], off,
        l1: k.distanceTo(h), l2: a.distanceTo(k),
        d1: k.clone().sub(h).normalize(), d2: a.clone().sub(k).normalize(),
        q1: rq(up), q2: rq(low), footLocal: this.bones[foot].quaternion.clone(),
        pole: k.clone().sub(h.clone().addScaledVector(line, t)).normalize(),   // which way the knee points
        // its own place on the ground: under the hip, as far as the leg lets the foot go both ways from there
        // (the rest pose has the hind foot 1.5 m behind its hip, the leg all but straight)
        home: new THREE.Vector3(a.x, 0, h.z + (/Front/.test(up) ? 0.1 : -0.25) * S), footY: a.y,
        planted: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), k: 1, yaw: 0, yawFrom: 0, yawTo: 0, phase: 0,
        slip: 0,
      };
    });
    const sh = at('Shoulders'), nk = at('Neck'), hd = at('Head');
    this.neck = {
      b: [this.bones.Shoulders, this.bones.Neck, this.bones.Head],
      q: [rq('Shoulders'), rq('Neck'), rq('Head')],
      d: [nk.clone().sub(sh).normalize(), hd.clone().sub(nk).normalize(), new THREE.Vector3(0, 1, 0).applyQuaternion(rq('Head')).normalize()],   // (a bone points along its own y)
      l1: nk.distanceTo(sh), l2: hd.distanceTo(nk) + 0.75 * S,   // (the second link: the neck's end and most of the head)
      head: 0.95 * S,
      base: sh.clone(),
    };
    this.tail = TAIL.map((n, j) => {
      const b = this.bones[n], nx = this.bones[TAIL[j + 1]];
      return { b, local: b.quaternion.clone(), ax: new THREE.Vector3(0, 1, 0).applyQuaternion(rq(n).invert()), len: nx ? at(TAIL[j + 1]).distanceTo(at(n)) : 2.2 * S };
    });
    const fz = (this.legs[1].home.z + this.legs[3].home.z) / 2, bz = (this.legs[0].home.z + this.legs[2].home.z) / 2;
    this.wheel = [fz, bz];

    // ---- its round and the trees along it
    this.s = home.at * home.r;                // m along the round
    this.v = 0;
    this.reach = 0;                           // 0 the neck as the clip holds it .. 1 in the crown
    this.state = 'graze'; this.st = 0;
    this.stops = this._stops(ctx.trees || []);
    this.stop = this._nextStop(this.s - 0.01, true);
    if (this.stop) this.s = this.stop.s;
    this.left = 6 + this.rnd() * 20;          // s left at this tree
    this.tug = 3 + this.rnd() * 4; this.tugK = 0;
    this.chewT = this.rnd() * 3; this.callT = 8 + this.rnd() * 30;
    this.box = null; this.boxAt = null;
    this.mouth = new THREE.Vector3();
    this.waiting = false;
    this.far = false;
    this._plant();
  }

  // Stand it at s on its round, at once (the start, and the tests): the feet where the walk would
  // have them at this place in the cycle.
  _plant() {
    this.v = 0;
    this._place();
    for (const L of this.legs) {
      const B = BRONTO, ph = frac(this.s / B.STRIDE + L.off), stance = (1 - B.SWING) * B.STRIDE;
      const ahead = ph < B.SWING ? stance * 0.5 : stance * (0.5 - (ph - B.SWING) / (1 - B.SWING));
      this._homeAt(this.s + ahead, L, L.planted);
      L.yaw = this.heading; L.k = 1; L.phase = ph;
    }
    this._pose(0, 0);
    this._footprint(true);
  }
  // at its tree with the neck up and `left` s to stay there, whatever it was doing (the tests)
  standAtTree(left = 6) {
    if (this.state !== 'graze') { this.stop = this._nextStop(this.s - 3.01); if (this.stop) this.s = this.stop.s; this._plant(); }
    this.far = false; this.state = 'graze'; this.reach = 1; this.left = left; this.waiting = false;
  }

  // where the body is s metres along its round: the place and the heading (rotation.y)
  _at(s, out = {}) {
    const H = this.home, a = (s / H.r) * H.dir;
    out.x = H.x + Math.cos(a) * H.r; out.z = H.z + Math.sin(a) * H.r;
    out.heading = Math.atan2(-Math.sin(a) * H.dir, Math.cos(a) * H.dir);
    return out;
  }
  // a foot's own place under the body when the body is at s (on the ground)
  _homeAt(s, L, out) {
    const P = this._at(s, this._tmpAt || (this._tmpAt = {})), c = Math.cos(P.heading), sn = Math.sin(P.heading);
    out.set(P.x + L.home.x * c + L.home.z * sn, 0, P.z - L.home.x * sn + L.home.z * c);
    out.y = groundAt(out.x, out.z);
    return out;
  }

  // Where on the round a tree's crown is within reach: the bite is on this side of the crown, at
  // its lower edge; the body stands where the bite is ahead of the shoulders, a little to a side.
  _stops(trees) {
    const H = this.home, out = [], P = {}, S = BRONTO.SCALE;
    // (the neck all but stretched to the bite: bent double to a near one its head hangs as a hook)
    const full = this.neck.l1 + this.neck.l2, reachMin = full * 0.8, reachMax = full * 0.95, shoulder = this.neck.base.z, baseY = this.neck.base.y;
    for (const [tx, tz, th] of trees) {
      const d = Math.hypot(tx - H.x, tz - H.z);
      if (Math.abs(d - H.r) > 9 * S || Math.abs(d - H.r) < 2.2) continue;
      const cr = th * BRONTO.CROWN_R;
      let best = null;
      for (let k = 0; k < 96; k++) {
        const s = (k / 96) * 2 * Math.PI * H.r;
        this._at(s, P);
        const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
        const sx = P.x + fx * shoulder, sz = P.z + fz * shoulder;
        // the bite: from the trunk towards the shoulders, most of the crown's radius out
        const dx = sx - tx, dz = sz - tz, dd = Math.hypot(dx, dz) || 1;
        const bx = tx + (dx / dd) * cr * 0.78, bz = tz + (dz / dd) * cr * 0.78;
        const by = Math.min(BRONTO.BITE_MAX * S, th * BRONTO.BITE_Y);
        const ax = bx - sx, az = bz - sz, flat = Math.hypot(ax, az), dist = Math.hypot(flat, by - baseY);
        const bearing = Math.atan2(ax * fz - az * fx, ax * fx + az * fz);
        if (dist < reachMin || dist > reachMax || Math.abs(bearing) > 50 * DEG || dd < cr * 0.78 + 1.5) continue;
        const cost = Math.abs(dist - full * 0.88) + Math.abs(bearing) * 2.5;
        if (!best || cost < best.cost) best = { s, cost, x: bx, z: bz, y: by, tree: [tx, tz, th] };
      }
      if (best) out.push(best);
    }
    out.sort((a, b) => a.s - b.s);
    // not two stops nearer than 6 m along the round: the better one stays
    const kept = [];
    for (const q of out) {
      const last = kept[kept.length - 1];
      if (last && q.s - last.s < 6) { if (q.cost < last.cost) kept[kept.length - 1] = q; } else kept.push(q);
    }
    return kept;
  }
  // the next stop along the round after s (a full turn on when there is only one)
  _nextStop(s, same = false) {
    if (!this.stops.length) return null;
    const lap = 2 * Math.PI * this.home.r, here = ((s % lap) + lap) % lap, base = s - here;
    for (const q of this.stops) if (q.s > here + (same ? -1e-6 : 3)) return { ...q, s: base + q.s };
    return { ...this.stops[0], s: base + lap + this.stops[0].s };
  }

  _place() {
    const P = this._at(this.s, this._P || (this._P = {}));
    this.x = P.x; this.z = P.z; this.heading = P.heading;
    const c = Math.cos(P.heading), sn = Math.sin(P.heading);
    const gf = groundAt(P.x + this.wheel[0] * sn, P.z + this.wheel[0] * c), gb = groundAt(P.x + this.wheel[1] * sn, P.z + this.wheel[1] * c);
    this.y = (gf + gb) / 2;
    this.pitch = -Math.atan2(gf - gb, this.wheel[0] - this.wheel[1]);
  }

  // is she (or anyone the game names) in its way
  _blocked() {
    const hero = this.ctx.hero && this.ctx.hero();
    if (!hero || !hero.pos) return false;
    const dx = hero.pos.x - this.x, dz = hero.pos.z - this.z, c = Math.cos(this.heading), sn = Math.sin(this.heading);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c, W = BRONTO.WAY;
    return Math.abs(lx) < W[0] && lz < W[1] && lz > -W[2];
  }

  update(dt, t, camera) {
    const B = BRONTO;
    const cd = camera ? Math.hypot(camera.position.x - this.x, camera.position.z - this.z) : 0;
    this.model.visible = cd < B.SHOW;
    this.far = cd > B.POSE;
    if (this.far) return;
    this.st += dt;
    const hero = this.ctx.hero && this.ctx.hero();
    const hd = hero && hero.pos ? Math.hypot(hero.pos.x - this.x, hero.pos.z - this.z) : 1e9;

    // ---- what it does
    if (this.state === 'graze') {
      this.reach = Math.min(1, this.reach + dt / B.NECK_UP_S);
      this.left -= dt;
      if (this.left <= 0 && this.stops.length > 1) { this.state = 'lower'; this.st = 0; }
    } else if (this.state === 'lower') {
      this.reach = Math.max(0, this.reach - dt / B.NECK_DOWN_S);
      if (this.reach <= 0) { this.state = 'walk'; this.st = 0; this.stop = this._nextStop(this.s); }
    } else if (this.state === 'walk') {
      const left = this.stop ? this.stop.s - this.s : 0;
      this.waiting = this._blocked();
      let want = this.waiting ? 0 : Math.min(B.WALK, Math.sqrt(2 * B.ACCEL * 0.8 * Math.max(0, left)) + 0.03);
      this.v = this.v < want ? Math.min(want, this.v + B.ACCEL * dt) : Math.max(want, this.v - B.ACCEL * 2.5 * dt);
      this.s += this.v * dt;
      if (left <= 0.02) {
        this.s = this.stop ? this.stop.s : this.s; this.v = 0;
        this.state = 'graze'; this.st = 0;
        this.left = B.GRAZE_S[0] + this.rnd() * (B.GRAZE_S[1] - B.GRAZE_S[0]);
      }
    }
    this._place();
    this._feet(dt, hd);
    this._pose(dt, t);
    this._footprint(false);
    this._sounds(dt, hd);
  }

  // ---- the feet: on the ground a foot stays where it was put; in its turn it is lifted to where
  // the body will stand over it
  _feet(dt, hd) {
    const B = BRONTO, moving = this.v > 0.01;
    for (const L of this.legs) {
      const ph = frac(this.s / B.STRIDE + L.off);
      if (moving && ph < L.phase - 0.5 && L.k >= 1) {
        // its turn: to where its own place will be in the middle of the time it then stands
        L.k = 0;
        L.from.copy(L.planted); L.yawFrom = L.yaw;
        const sDown = this.s + (B.SWING - ph) * B.STRIDE + (1 - B.SWING) * B.STRIDE * 0.5;
        this._homeAt(sDown, L, L.to);
        L.yawTo = this._at(sDown, this._tmpAt).heading;
      }
      L.phase = ph;
      if (L.k < 1) {
        // along with the body while it walks; by the clock when the body has stopped with the foot in the air
        L.k = Math.min(1, moving ? Math.max(L.k, ph < B.SWING ? ph / B.SWING : 1) : L.k + dt / 0.9);
        const k = sm(L.k);
        L.planted.lerpVectors(L.from, L.to, k);
        L.planted.y = L.from.y + (L.to.y - L.from.y) * k + B.LIFT * BRONTO.SCALE * Math.sin(Math.PI * L.k);
        let dy = L.yawTo - L.yawFrom; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        L.yaw = L.yawFrom + dy * k;
        if (L.k >= 1) {
          L.planted.copy(L.to); L.yaw = L.yawTo;
          if (hd < B.HEAR_STEP && this.ctx.sound) this.ctx.sound.play('bronto_step', { x: L.to.x, y: L.to.y, z: L.to.z }, { gain: 0.7 });
        }
      }
    }
  }

  // ---- the pose: the body over its feet, the legs solved to them, the neck to the crown, the tail along the round
  _pose(dt, t) {
    const B = BRONTO, S = B.SCALE, m = this.model;
    // the body: a little down and up with the steps, a little over to the side that carries
    const cyc = (this.s / B.STRIDE) * 2 * Math.PI, walkK = clamp(this.v / B.WALK, 0, 1);
    const bob = 0.03 * S * walkK * Math.sin(cyc * 2) - 0.05 * S, sway = 0.07 * S * walkK * Math.sin(cyc);
    const c = Math.cos(this.heading), sn = Math.sin(this.heading);
    m.position.set(this.x + sway * c, this.y + bob, this.z - sway * sn);
    m.rotation.set(this.pitch, this.heading, 0.018 * walkK * Math.sin(cyc), 'YXZ');
    this.mixer.update(dt);
    m.updateMatrixWorld(true);
    _qm.copy(m.quaternion); _qi.copy(_qm).invert();

    // the legs: two bones to the foot
    for (const L of this.legs) {
      // the foot bone on the place (its parent is the root bone, which stands with the model)
      const fp = L.foot.parent;
      _p.set(L.planted.x, L.planted.y + L.footY, L.planted.z);
      L.foot.position.copy(fp.worldToLocal(_v.copy(_p)));
      // (turned as it was put down, not with the body)
      let dyaw = L.yaw - this.heading; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      L.footAx = L.footAx || new THREE.Vector3(0, 1, 0).applyQuaternion(L.foot.getWorldQuaternion(new THREE.Quaternion()).premultiply(_qi).invert());
      L.foot.quaternion.copy(L.footLocal).multiply(_q.setFromAxisAngle(L.footAx, dyaw));
      // hip to ankle
      const hip = _w.setFromMatrixPosition(L.up.matrixWorld);
      const dir = _v.copy(_p).sub(hip);
      const l1 = L.l1, l2 = L.l2;
      const d = clamp(dir.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
      dir.normalize();
      const pole = _u.copy(L.pole).applyQuaternion(_qm);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
      // the knee, then each bone turned from its rest direction to its new one
      const knee = this._knee || (this._knee = new THREE.Vector3());
      knee.copy(hip).addScaledVector(dir, l1 * ca).addScaledVector(pole, l1 * sa);
      const d1 = this._d1 || (this._d1 = new THREE.Vector3());
      d1.copy(knee).sub(hip).normalize().applyQuaternion(_qi);
      const qUp = _q.setFromUnitVectors(L.d1, d1).multiply(L.q1).premultiply(_qm);
      L.up.parent.getWorldQuaternion(_q2);
      L.up.quaternion.copy(_q2.invert()).multiply(qUp);
      const d2 = d1.copy(hip).addScaledVector(dir, d).sub(knee).normalize().applyQuaternion(_qi);
      const qLow = _q2.setFromUnitVectors(L.d2, d2).multiply(L.q2).premultiply(_qm);
      L.low.quaternion.copy(qUp).invert().multiply(qLow);
    }

    // the neck: carried low and forward while it walks, up into the crown at a tree; the head
    // chews and now and then tugs at a branch. (The source's own neck stands straight up with the
    // head hanging as a hook: its three bones are all posed here, always.)
    const N = this.neck, r = sm(this.reach);
    {
      const chewing = this.reach >= 1 && this.state === 'graze' && !!this.stop;
      if (chewing) {
        this.tug -= dt;
        if (this.tug <= 0) { this.tug = B.TUG_S[0] + this.rnd() * (B.TUG_S[1] - B.TUG_S[0]); this.tugK = 1; }
      }
      this.tugK = Math.max(0, this.tugK - dt / 0.9);
      const tug = Math.sin(Math.PI * this.tugK) * (this.tugK > 0 ? 1 : 0);
      const base = _w.setFromMatrixPosition(N.b[0].matrixWorld);
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
      const l1 = N.l1, l2 = N.l2;
      // carried: the long lower neck 38 degrees up, the upper neck nearly level, the head a little down; nodding with the steps
      const nod = 0.035 * walkK * Math.sin(cyc * 2 + 0.6) + 0.02 * Math.sin(t * 0.6 + this.i);
      let e1 = B.CARRY[0] * DEG + nod, e2 = B.CARRY[1] * DEG + nod * 1.5, e3 = B.CARRY[2] * DEG, yaw = 0.05 * Math.sin(t * 0.23 + this.i * 1.7);
      if (r > 0.001 && this.stop) {
        const ax = this.stop.x - base.x, az = this.stop.z - base.z;
        const yawC = clamp(Math.atan2(ax * fz - az * fx, ax * fx + az * fz), -B.NECK_YAW * DEG, B.NECK_YAW * DEG) + (chewing ? 0.03 * Math.sin(t * 0.5 + this.i) : 0);
        let dh = Math.max(1.2, Math.hypot(ax, az) - N.head * 0.6) - 0.5 * S * tug, dv = this.stop.y - (base.y - this.y) - 0.45 * S * tug + (chewing ? 0.05 * Math.sin(t * 0.8) : 0);
        let d = Math.hypot(dh, dv);
        const dmax = (l1 + l2) * 0.985;
        if (d > dmax) { dh *= dmax / d; dv *= dmax / d; d = dmax; }
        const e = Math.atan2(dv, dh);
        const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
        const c1 = Math.min(82 * DEG, e + A * 0.9);                 // the neck arches over
        const c2 = Math.atan2(dv - Math.sin(c1) * l1, dh - Math.cos(c1) * l1);
        const chew = chewing ? Math.sin(t * 2 * Math.PI * B.CHEW_HZ + this.i) : 0;
        const c3 = c2 * 0.45 - 0.12 + 0.06 * chew - 0.35 * tug;     // the head a good deal more level than the neck
        e1 += (c1 - e1) * r; e2 += (c2 - e2) * r; e3 += (c3 - e3) * r; yaw += (yawC - yaw) * r;
      }
      const hx = Math.sin(this.heading + yaw), hz = Math.cos(this.heading + yaw);   // the neck's plane
      const els = [e1, e2, e3];
      this.neckNow = [e1, e2, e3, yaw, base.x, base.y, base.z];
      const pq = this._pq || (this._pq = new THREE.Quaternion());
      N.b[0].parent.getWorldQuaternion(pq);
      for (let j = 0; j < 3; j++) {
        const el = els[j];
        _v.set(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).applyQuaternion(_qi);
        const qw = _q.setFromUnitVectors(N.d[j], _v).multiply(N.q[j]).premultiply(_qm);
        N.b[j].quaternion.copy(pq).invert().multiply(qw);
        pq.copy(qw);
      }
      // where the mouth is (for the sounds and the tests)
      const out = Math.cos(e1) * l1 + Math.cos(e2) * l2;
      this.mouth.set(base.x + hx * out, base.y + Math.sin(e1) * l1 + Math.sin(e2) * l2, base.z + hz * out);
    }

    // the tail: bent along the round behind it, and swaying slowly
    const bend = -this.home.dir / this.home.r;
    for (let j = 0; j < this.tail.length; j++) {
      const T = this.tail[j];
      // (the last bone carries the whole tip: bent as the others it stands out as a hook)
      const a = bend * T.len * (j < 4 ? 0.9 : 0.35) + (0.05 + 0.05 * walkK) * Math.sin(t * 0.7 + this.i * 2 - j * 0.8 + cyc * walkK);
      T.b.quaternion.copy(T.local).multiply(_q.setFromAxisAngle(T.ax, a));
    }
  }

  // ---- the body's box in the nav and against her (obstacles.js); it goes with the body
  _footprint(force) {
    const T = this.ctx.things;
    if (!T) return;
    if (!force && this.boxAt && Math.hypot(this.x - this.boxAt[0], this.z - this.boxAt[1]) < BRONTO.BOX_MOVED) return;
    if (this.box != null) T.remove(this.box);
    const S = BRONTO.SCALE, mid = (this.wheel[0] + this.wheel[1]) / 2;
    const bx = this.x + Math.sin(this.heading) * mid, bz = this.z + Math.cos(this.heading) * mid;
    this.box = T.addBox({ x: bx, z: bz, hw: BRONTO.BOX[0] * S, hd: BRONTO.BOX[1] * S, rot: this.heading }, { owner: 'bronto:' + this.i });
    this.boxAt = [this.x, this.z];
  }

  _sounds(dt, hd) {
    const snd = this.ctx.sound, B = BRONTO;
    if (!snd) return;
    if (this.state === 'graze' && this.reach >= 1) {
      this.chewT -= dt;
      if (this.chewT <= 0) { this.chewT = 2.2 + this.rnd() * 1.6; if (hd < B.HEAR_CHEW) snd.play('bronto_chew', { x: this.mouth.x, y: this.mouth.y, z: this.mouth.z }, { gain: 0.8 }); }
    }
    this.callT -= dt;
    if (this.callT <= 0) { this.callT = B.CALL_S[0] + this.rnd() * (B.CALL_S[1] - B.CALL_S[0]); if (hd < B.HEAR_CALL) snd.play('bronto_call', { x: this.x, y: this.y + 4, z: this.z }, { gain: 0.8 }); }
  }

  status() {
    const r = (x) => +x.toFixed(3);
    return {
      i: this.i, state: this.state, x: r(this.x), z: r(this.z), y: r(this.y), heading: r(this.heading), v: r(this.v), s: r(this.s), reach: r(this.reach),
      waiting: this.waiting, far: this.far, visible: this.model.visible, stops: this.stops.length, left: r(this.left),
      stop: this.stop ? { x: r(this.stop.x), y: r(this.stop.y), z: r(this.stop.z), tree: this.stop.tree } : null,
      mouth: [r(this.mouth.x), r(this.mouth.y), r(this.mouth.z)],
      feet: this.legs.map((L) => ({ x: r(L.planted.x), y: r(L.planted.y), z: r(L.planted.z), k: r(L.k) })),
      box: this.boxAt, tris: this.tris, meshes: this.meshes,
      neck: (this.neckNow || []).map(r), neckLen: [r(this.neck.l1), r(this.neck.l2)], neckBase: this.neck.base.toArray().map(r),
    };
  }

  dispose() {
    if (this.box != null && this.ctx.things) this.ctx.things.remove(this.box);
    this.box = null;
    if (this.model.parent) this.model.parent.remove(this.model);
    this.mixer.stopAllAction();
  }
}

// ---------------------------------------------------------------- all of them
export class Brontos {
  constructor(c) {
    this.c = c;
    this.list = [];
    this.group = new THREE.Group();
    this.group.name = 'brontos';
    c.scene.add(this.group);
    this.gone = false;
    const level = c.level, trees = (level && level.data && level.data.trees) || [];
    const ctx = { hero: c.hero, sound: c.sound, trees, things: level && level.nav ? thingsOf(level.nav) : null };
    // their sounds and the pterosaur's (tools/audio/sfx/bronto_sfx.py)
    if (c.sound) loadMissionSfx(c.sound, undefined, 'manifest_bronto.json').catch(() => {});
    this.ready = loadModel().then((g) => {
      if (this.gone) return;
      BRONTO.HERD.forEach((h, i) => { const b = new Bronto(g, h, i, ctx); this.group.add(b.model); this.list.push(b); });
      // build their shader and send their textures now, right after the areas are swapped, and not in
      // the frame the first of them comes within BRONTO.SHOW of the view out on the water
      const r = c.renderer;
      if (r && c.camera) {
        try {
          this.group.traverse((o) => { const m = o.material; if (m && r.initTexture) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) if (m[k]) r.initTexture(m[k]); });
          // (update() sets each one's visibility again in the next frame)
          this.list.forEach((q) => { q.model.visible = true; });
          if (r.compileAsync) r.compileAsync(this.group, c.camera, c.scene).catch(() => {}); else r.compile(this.group, c.camera, c.scene);
        } catch (e) { /* old three */ }
      }
    }).catch((e) => console.warn('brontosaurierna', e));
  }
  update(dt, t, camera) { for (const b of this.list) b.update(dt, t, camera); }
  status() { return this.list.map((b) => b.status()); }
  dispose() {
    this.gone = true;
    for (const b of this.list) b.dispose();
    this.list.length = 0;
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
