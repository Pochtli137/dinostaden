// A side quest's person (docs/sidouppdrag.md): one of the people (people.js's
// variants and clips) standing on their real place in Gamla stan, with their
// own things on them (props.js) and the side clips (assets/anims/
// side_people_<f|m>.glb: wave, nod, no, fold, bow, curtsy, carry; built by
// tools/anims/build_side_clips.py).
//
//   const p = await Npc.create({ assets: crowd.assets, variant: 'p06', name: 'Bashqim', props: ['apron'] });
//   scene.add(p.model); p.place(x, z, headingDeg);
//   p.update(dt, { t, hero })      // every frame: clips, turning, the head toward `look`
//   p.calling = true                // wants something: looks for her (the wave is off, NPC.WAVE)
//   p.face(x, z) / p.faceHeading(deg) / p.look = hero | {x, z} | null
//   p.pose('talk' | 'idle' | 'fold' | 'carry' | 'crouch')   // the loop it stands in
//   p.gesture('nod' | 'bow' | 'curtsy' | 'wave' | 'no')     // once, then back to its pose
//   p.walkTo(x, z, { speed, done })  // straight there (short ways on open ground)
//   p.headWorld(v)                  // its head's world position (the talk camera)
//
// Cheap: one mixer per person, run only within 60 m of her.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { addProps } from './props.js';
import { clamp, damp, headingOf, wrap, yawOfHeading } from '../util.js';
import { groundAt, rideAs } from '../terrain.js';

const DEG = Math.PI / 180;
export const NPC = {
  NOTICE: 16,        // m: a calling person looks for her
  WAVE: false,       // the wave when she is near: off since the triangle (marker.js) shows who has a task (Kim 2026-11-22)
  WAVE_FROM: 5, WAVE_TO: 18, WAVE_EVERY: [4, 7],   // m and s: the wave when she is near but not at them
  TURN: 3.5,         // rad/s: the body turning to face
  RUN_R: 60,         // m from her: the mixer runs
  DRAW_FAR: 75,      // m from the camera: drawn no further (the crowd's VISIBLE_FAR, people.js)
  SHADOW_R: 30,      // m from the camera: drawn always and with a shadow; beyond, only in view and without
  CULL_R: 2.5,       // m: the sphere round a person for the view test (a frame's turn and the arms' reach in it)
  HEAD_YAW: 70 * DEG, HEAD_PITCH: 25 * DEG,
  WAY_EVERY: 12,     // frames between looks at the way of a walk (_way)
  WAY_STEPS: 480,    // cells a walk's field reaches from its goal (120 m)
  ARRIVE_FREE: 0.6,  // m from a walk's goal: the things in the street no longer push (the goal may be at one)
};

let loader = null;
const sideCache = {};
function sideClips(sex) {
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  const f = sex === 'm' ? 'm' : 'f';
  if (!sideCache[f]) sideCache[f] = loader.loadAsync(`/assets/anims/side_people_${f}.glb`).then((g) => g.animations).catch((e) => { console.warn('side clips', e); return []; });
  return sideCache[f];
}
// the heroes' side clips (bow, curtsy, carry, carry_idle): sido/index.js adds them to W.hero
export function heroSideClips(kind) {
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  const k = kind === 'kille' ? 'boy15' : 'girl15';
  if (!sideCache[k]) sideCache[k] = loader.loadAsync(`/assets/anims/side_${k}.glb`).then((g) => g.animations).catch((e) => { console.warn('hero side clips', e); return []; });
  return sideCache[k];
}

const LOOPS = new Set(['idle', 'talk', 'walk', 'jog', 'crouch', 'fold', 'carry', 'wave', 'no', 'sit']);

export class Npc {
  static async create({ assets, variant, name, props = [], scale = null }) {
    const V = assets.variants[variant] || Object.values(assets.variants)[0];
    const side = await sideClips(V.sex);
    return new Npc(assets, V, variant, name, props, side, scale);
  }

  constructor(assets, V, variant, name, props, side, scale) {
    this.name = name; this.variant = variant; this.sex = V.sex;
    this.child = V.role === 'child';
    this.scale = scale || V.scale || 1;
    this.model = skClone(V.gltf.scene);
    this.model.name = 'npc_' + name;
    rideAs(this.model);   // on the hills a person rides as one piece above the knees (terrain.js); what addProps hangs on it too
    this.model.scale.setScalar(this.scale);
    this.model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.act = {};
    const all = [...(assets.clips[V.sex] || []), ...(side || [])];
    for (const c of all) {
      if (this.act[c.name]) continue;
      const a = this.mixer.clipAction(c);
      if (!LOOPS.has(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      a.play(); a.setEffectiveWeight(0);
      this.act[c.name] = a;
    }
    this.ground = (assets.info && assets.info[V.sex === 'm' ? 'male' : 'female']) || null;
    this.w = {};
    this.base = 'idle'; this.cur = 'idle'; this.once = null; this.onceT = 0;
    this.pos = new THREE.Vector3();
    this.heading = 0; this.want = null;
    this.look = null; this.calling = false; this.waveT = 2 + Math.random() * 3;
    this.walk = null; this.speed = 0;
    this.head = this.model.getObjectByName('Head');
    // solid to her as the people are (hero.js ctx.bodies; sido/index.js adds it to the crowd's)
    const self = this, R = 0.3 * this.scale;
    this.body = {
      pos: this.pos, dead: false, radius: R,
      bodyPush(px, pz, x, z, r) {
        if (!self.model.visible) return null;
        const dx = x - px, dz = z - pz, min = R + r, d2 = dx * dx + dz * dz;
        if (d2 >= min * min) return null;
        const d = Math.sqrt(d2);
        if (d < 1e-4) return { x: min, z: 0 };
        return { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
      },
    };
    this._hq = new THREE.Quaternion();
    // the things they wear, fitted in the stand (props.js)
    this.act.idle && this.act.idle.setEffectiveWeight(1);
    this.mixer.update(0);
    this.model.updateMatrixWorld(true);
    this.props = addProps(this, props);
    // what cull() turns on and off: the body and the things worn, with their own shadow setting
    this._meshes = [];
    this.model.traverse((o) => { if (o.isMesh) this._meshes.push([o, o.castShadow]); });
    this._vis = true; this._shadow = true;
    this.act.idle && this.act.idle.setEffectiveWeight(0);
    this.w.idle = 1;
  }

  place(x, z, headingDeg = null) {
    this.pos.set(x, 0, z);
    if (headingDeg != null) { this.heading = headingDeg * DEG; this.want = null; }
    this.walk = null;
    this._apply();
  }
  face(x, z) { this.want = headingOf(x - this.pos.x, z - this.pos.z); }
  faceHeading(deg) { this.want = deg * DEG; }
  pose(name) { this.base = name; this.once = null; }
  gesture(name, after = null) {
    const a = this.act[name];
    if (!a) return 0;
    a.reset(); a.timeScale = 1; a.play();
    this.once = name; this.onceT = 0; this.onceAfter = after;
    return a.getClip().duration;
  }
  walkTo(x, z, { speed = 1.2, done = null, run = false } = {}) { this.walk = { x, z, speed: run ? Math.max(speed, 3) : speed, done }; }
  // The next point of a walk to W over the nav (this.nav, set by the side quests): null when the
  // goal is in straight sight over cells she may walk, or there is no nav or no way; else down a
  // field from the goal, made once a walk and again when the nav changed (the island's window
  // moved, a thing was put out).
  _way(W) {
    const nav = this.nav;
    if (!nav || !nav.gridLos || !nav.steer) return null;
    W.wayT = (W.wayT || 0) - 1;
    if (W.wayT > 0 && W.wayP !== undefined) return W.wayP;
    W.wayT = NPC.WAY_EVERY;
    W.wayP = null;
    if (nav.gridLos(this.pos.x, this.pos.z, W.x, W.z, 1)) return null;
    if (!W.field || W.gen !== nav.gen) {
      let k = nav.index(W.x, W.z);
      if (k < 0 || !nav.okIdx(k, 1)) k = nav.nearestOk(W.x, W.z, 1, 2.5);
      W.gen = nav.gen;
      W.field = k >= 0 ? (nav.fieldJob ? nav.field(1, k, W.field || undefined, NPC.WAY_STEPS) : nav.field(1, k)) : null;
    }
    if (!W.field) return null;
    const st = nav.steer(W.field, 1, this.pos.x, this.pos.z, 16);
    // the last cells: the goal itself (it may lie off the cells, in a doorway)
    W.wayP = st && st.d > 3 ? st : null;
    return W.wayP;
  }
  headWorld(v = new THREE.Vector3()) {
    if (this.head) return this.head.getWorldPosition(v);
    return v.set(this.pos.x, 1.6 * this.scale, this.pos.z);
  }
  get height() { return 1.75 * this.scale; }

  update(dt, ctx) {
    const h = ctx.hero;
    const far = h ? Math.hypot(h.pos.x - this.pos.x, h.pos.z - this.pos.z) : 0;
    // walking
    if (this.walk) {
      const W = this.walk, d = Math.hypot(W.x - this.pos.x, W.z - this.pos.z);
      if (d < 0.25) { this.walk = null; this.speed = 0; if (W.done) W.done(); }
      else {
        // round walls and things: the point to walk at (the goal itself in straight sight)
        const to = this._way(W) || W;
        const dx = to.x - this.pos.x, dz = to.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
        const s = Math.min(W.speed, d * 3);
        const p = { x: this.pos.x + dx / l * s * dt, z: this.pos.z + dz / l * s * dt };
        const T = this.nav && this.nav.things;
        if (T && d > NPC.ARRIVE_FREE) T.push(p, this.body.radius);
        this.pos.x = p.x; this.pos.z = p.z;
        this.speed = s;
        this.want = headingOf(dx, dz);
      }
    } else this.speed = damp(this.speed, 0, 8, dt);
    // calling: looks for her and waves now and then when she is near but not here
    if (this.calling && h && !this.walk && !this.once) {
      if (far < NPC.NOTICE) { this.look = h; if (far > 3) this.face(h.pos.x, h.pos.z); }
      else if (this.look === h) this.look = null;
      this.waveT -= dt;
      if (NPC.WAVE && this.waveT <= 0 && far > NPC.WAVE_FROM && far < NPC.WAVE_TO) {
        this.gesture('wave');
        this.waveT = NPC.WAVE_EVERY[0] + Math.random() * (NPC.WAVE_EVERY[1] - NPC.WAVE_EVERY[0]);
      }
    }
    // turning
    if (this.want != null) {
      const e = wrap(this.want - this.heading), st = NPC.TURN * dt;
      this.heading = wrap(this.heading + clamp(e, -st, st));
      if (Math.abs(e) < 0.01) this.want = null;
    }
    // the clips: walk while moving, else the one-shot gesture over the pose
    let tgt = this.speed > 2.4 ? 'jog' : this.speed > 0.2 ? 'walk' : this.base;
    if (this.once) {
      this.onceT += dt;
      const a = this.act[this.once], dur = a ? a.getClip().duration : 0;
      // a wave is a loop clip: one swing of its 1.2 s is enough
      const len = this.once === 'wave' ? 2.4 : dur;
      if (!a || this.onceT >= len) { const f = this.onceAfter; this.once = null; if (f) f(); }
      else tgt = this.once;
    }
    if (!this.act[tgt]) tgt = this.act.idle ? 'idle' : tgt;
    this.cur = tgt;
    const run = !h || far < NPC.RUN_R || ctx.always;
    for (const n in this.act) {
      const w = (this.w[n] = damp(this.w[n] || 0, n === tgt ? 1 : 0, 7, dt));
      this.act[n].setEffectiveWeight(w < 0.003 ? 0 : w);
    }
    const g = this.ground || {};
    if (this.act.walk) this.act.walk.timeScale = clamp(this.speed / (((g.walk && g.walk.ground_speed_mps) || 1.14) * this.scale), 0.4, 2);
    if (this.act.jog) this.act.jog.timeScale = clamp(this.speed / (((g.jog && g.jog.ground_speed_mps) || 3.9) * this.scale), 0.6, 1.6);
    this._apply();
    if (run) { this.mixer.update(dt); this._head(dt); }
    for (const p of this.props) if (p.update) p.update(dt, this);
  }

  // Drawn or not, with a shadow or not (granskningen 2026-11-22: the people were drawn with
  // their shadows in every frame wherever she was, 114 to 142 draws, frustumCulled being off
  // since a skinned mesh's bounds do not follow its bones). Within SHADOW_R of the camera as
  // before; out to DRAW_FAR only when a sphere round them is in view, without a shadow;
  // further not at all. cam null (a talk or a minigame has the frame): all drawn as before.
  // The meshes are switched, not the model, whose visible the quests use (hidden, away).
  cull(cam, frustum) {
    let vis = true, shadow = true;
    if (cam) {
      const d = Math.hypot(cam.x - this.pos.x, cam.z - this.pos.z);
      shadow = d < NPC.SHADOW_R;
      // in the flat world the game runs in: the hills lift the person by the ground under them and
      // the camera by the ground under her (terrain.js lift), so the person stands that much higher
      const dy = groundAt(this.pos.x, this.pos.z) - groundAt(cam.x, cam.z);
      vis = shadow || (d < NPC.DRAW_FAR && frustum.intersectsSphere(_cs.set(_cc.set(this.pos.x, 0.9 * this.scale + dy, this.pos.z), NPC.CULL_R)));
    }
    if (vis === this._vis && shadow === this._shadow) return;
    this._vis = vis; this._shadow = shadow;
    for (const [o, cs] of this._meshes) { o.visible = vis; o.castShadow = cs && shadow; }
  }

  // the head toward `look` (her, or a point), within its limits, eased
  _head(dt) {
    if (!this.head) return;
    const L = this.look;
    let k = 0, yaw = 0, pitch = 0;
    if (L) {
      const tx = L.pos ? L.pos.x : L.x, tz = L.pos ? L.pos.z : L.z;
      const ty = L.pos ? (L.eye ?? 1.45) : (L.y ?? 1.5);
      const hw = this.head.getWorldPosition(_v);
      yaw = wrap(headingOf(tx - this.pos.x, tz - this.pos.z) - this.heading);
      if (Math.abs(yaw) < 110 * DEG) {
        k = 1;
        yaw = clamp(yaw, -NPC.HEAD_YAW, NPC.HEAD_YAW);
        pitch = clamp(Math.atan2(ty - hw.y, Math.hypot(tx - hw.x, tz - hw.z) || 1), -NPC.HEAD_PITCH, NPC.HEAD_PITCH);
      }
    }
    this._hk = damp(this._hk || 0, k, 5, dt);
    this._hy = damp(this._hy || 0, yaw, 6, dt);
    this._hp = damp(this._hp || 0, pitch, 6, dt);
    if (this._hk < 0.01) return;
    // a turn about the world's up (a heading is clockwise: negative about +y) and a nod about the body's left
    this.model.updateMatrixWorld(true);
    const parent = this.head.parent;
    parent.getWorldQuaternion(_pq);
    this.head.getWorldQuaternion(_wq);
    const side = _v2.set(Math.cos(this.heading), 0, Math.sin(this.heading));   // the body's right in the world
    _q1.setFromAxisAngle(_up, -this._hy * this._hk);
    _q2.setFromAxisAngle(side.applyQuaternion(_q1), this._hp * this._hk);
    _wq.premultiply(_q1).premultiply(_q2);
    this.head.quaternion.copy(_pq.invert().multiply(_wq));
  }

  _apply() {
    this.model.position.copy(this.pos);
    this.model.rotation.set(0, yawOfHeading(this.heading), 0);
  }

  dispose() {
    if (this.model.parent) this.model.parent.remove(this.model);
    this.model.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
    for (const p of this.props) if (p.dispose) p.dispose();
  }
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _cs = new THREE.Sphere(), _cc = new THREE.Vector3();
const _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
export { DEG };
