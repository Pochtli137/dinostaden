// The pterosaurs by the ferry (the owner 2026-12-06: "En flygande pterodactyl när man åker
// båt"; 2026-12-13: "jag vill ha 4 flygödlor när man åker båten. dom ska flyga när varandra men
// behöver inte vara synkade. en kan sätta sig på relingen och liksom hänga där"): while she
// crosses on Djurgårdsfärjan four pterosaurs come down from behind in a loose flock, glide along
// beside her low over the water, slowly past, make a wide turn out over the water ahead and come
// back in beside the bow, and climb away ahead. Each has its own size, its own beat and its own
// place in the flock. One of them, the smallest, leaves the others, comes in to the ferry's rail,
// brakes with its wings wide, sits there with its wings folded a good part of the crossing, and
// lifts and joins the others again before the ferry lands. Peaceful, only to look at: nothing to
// do, no line, no stop, nothing to walk into.
//
//   W.flyg = new Flyg({ scene, camera, ferry: () => W.ferry, hero: () => W.hero, svan: () => W.svan, sound, log, params })
//   W.flyg.begin()                // a crossing begins (ferryflow.js crossTo)
//   W.flyg.update(dt, t)          // every frame of the crossing (ferryflow.js updateFerry)
//   W.flyg.cancel()               // the crossing is over or was cut short
//
// They come after the areas are swapped (ferry.js SWAP_AT), the swan lizard before (svanodla.js
// keeps the ferry on the near side of the swap while she is there), so they never meet.
// ?flygodla=0 without them.
//
// The model is built in Blender (blender/flygodla.py: no CC0 pterosaur was to be found), flat
// and straight, and posed here every frame: the wing beat that runs out along the wing, the
// glide, the bank in the turns, the head that turns to the ferry, the wings folded and the legs
// under the one that sits.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { FERRY } from './ferry.js';
import { loadMissionSfx } from './beacons.js';

// Everything one may want to change.
export const FLYGODLA = {
  FRAN: 0.42,            // where on the way they come, as a share of the crossing (the areas are swapped at 0.40: keep it over that)
  STORLEK: 1.9,          // the largest one's size (1 = 6.6 m from wing tip to wing tip)
  SLAG_HZ: 1.25,         // wing beats a second (each one's own share of it in FLOCK)
  // The flock's way in the ferry's own frame: [s, m out to her side of the ferry, m over the water, m ahead of where she stands].
  // Down from behind, in beside her and slowly past, low over the water where the deck's view has them
  // large; a wide turn out over the water ahead and back in beside the bow; then ahead and up, away.
  // They keep abeam of her while they are near (ahead of her the ferry's house is in the way of the view)
  // and never go round the far side.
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
  // The four. storlek: share of STORLEK; slag: share of SLAG_HZ; fas: where in its beat it starts (rad);
  // efter: s behind the first on the way (keep them small: in the turns the ones behind cut across the ones ahead); plats: its place beside the way [m further out, m higher, m ahead];
  // glid: how much it glides (0 beats most of the time .. 1 glides most of it)
  FLOCK: [
    { storlek: 1.0, slag: 1.0, fas: 0.0, efter: 0.0, plats: [0, 0, 0], glid: 0.5 },
    { storlek: 0.8, slag: 1.14, fas: 2.3, efter: 0.5, plats: [7, 2.6, -9], glid: 0.3 },
    { storlek: 0.9, slag: 0.9, fas: 4.1, efter: 0.9, plats: [14, 5.2, 3], glid: 0.75 },
    { storlek: 0.55, slag: 1.3, fas: 1.2, efter: -0.3, plats: [-2, 0.8, 11], glid: 0.2 },
  ],
  DRIV: 1.2,             // m each one drifts round its place in the flock
  LAGST: 0.6,            // m over the water the lowest wing tip is kept, whatever the way says
  SE: [5.5, 30],         // s of the way during which the view turns to them (unless the player turns the view herself)
  // its calls: [s of the way, which one]; the one that sits calls once more when it has landed (SITT.ROP)
  ROP: [[6, 0], [17, 2], [25.5, 1]],
  KVAR: 23,              // s of the way after which they fly on to the end though the ferry has landed
  // The one that sits on the rail.
  SITT: {
    VEM: 3,              // which of the four
    IN: 3.4,             // s of the way when it leaves the flock for the rail
    LANDA_S: 4.2,        // s from there until its feet are on the rail
    LYFT: 24.6,          // s of the way when it lifts again (the flock is on its way back in beside the bow)
    LYFT_M: 45,          // m of the crossing left: it lifts by then at the latest
    MINST_S: 15,         // s of the crossing that must be left for it to come in at all
    AVSTAND: 3.6,        // m from where she stands, at the least
    SKYGG: 2.8,          // m: she comes this near and it lifts (nothing sits within reach)
    VRID: 8,             // degrees its body is turned towards her from straight across the rail
    RESNING: 52,         // degrees its body is raised as it sits (0 = level, as it flies)
    TILLBAKA_S: 4.5,     // s from the rail back to its place in the flock
    ROP: 1.6,            // s after it has landed: its call
    STRACK: [7.5, 14],   // s after it has landed: it spreads its wings for a moment
  },
  RELING_Y: 1.06,        // the handrail's top over the ferry's deck (ferry.js buildFerry)
  RELING_IN: 0.055,      // its middle, in from the hull's side
};

// The poses, degrees. The wings (BRAKE, SPREAD): [droop, sweep back] at the shoulder, the elbow and the wrist; the
// legs: hip, knee and foot (0 = held straight back, as it flies).
export const POSE = {
  // folded as it sits: where the arm, the forearm and the wing finger point, and to which side of each what is
  // left of the membrane lies; in its own frame [out to its side, up from its back, forward]. The arm back
  // along the flank, the forearm forward again, the finger back and up past its back.
  FOLD: [
    [[0.15, -0.25, -0.95], [0, -1, 0]],
    [[0.10, 0.15, 0.98], [0, -1, 0]],
    [[-0.05, 0.55, -0.83], [0, -1, 0]],
  ],
  FOLD_MEM: [-66, 0.06, 0.2],       // the membrane's inner part: droop, and how much of its span and of its chord is left
  FOLD_CHORD: [0.2, 0.2, 0.2],      // how much of the membrane's chord is left behind the arm, the forearm and the finger
  // spread to dry as it sits (a cormorant's): up and out, half open
  SPREAD: [[28, -29], [8, -10], [-14, 34]],
  SPREAD_MEM: [28, 0.8, 0.9],
  SPREAD_CHORD: [0.9, 0.9, 0.9],
  BRAKE: [[14, -8], [5, -6], [3, -4]],
  LEG_SIT: [-85, 105, -70],
  LEG_BRAKE: [-48, 20, -30],
  NECK_SIT: [-10, 68],               // the neck up and the head down again, so that the beak is level
};

const DEG = Math.PI / 180;
const TIP_LEN = 1.82;                // the wing's outer bone, wrist to tip (blender/flygodla.py)
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const smoother = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- the figure
let _gltf = null;
export class FlygFigure {
  static async load(o) {
    if (!_gltf) {
      _gltf = new GLTFLoader().loadAsync('/assets/flygodla.glb').then((g) => {
        // one material for them all
        g.scene.traverse((m) => { if (m.material) { m.material.roughness = 0.72; m.material.side = THREE.DoubleSide; } });
        return g;
      });
    }
    const g = await _gltf;
    return new FlygFigure(cloneSkinned(g.scene), o);
  }

  // o: { size, hz, phase }
  constructor(scene, o = {}) {
    this.size = o.size ?? FLYGODLA.STORLEK;
    this.hz = o.hz ?? FLYGODLA.SLAG_HZ;
    this.root = new THREE.Group();
    this.root.name = 'flygodla';
    this.model = scene;
    this.root.add(scene);
    this.root.scale.setScalar(this.size);
    this.bones = {};
    this.tris = 0; this.meshes = 0;
    scene.traverse((m) => {
      if (m.isBone) this.bones[m.name] = m;
      if (m.isMesh || m.isSkinnedMesh) {
        m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.userData.cameraIgnore = true; m.userData.noCollide = true;
        this.meshes++; this.tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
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
      // across the bone in the wing's plane: the way the membrane's chord is drawn in to it
      const c = this.rest[n].az.clone(); c.y = 0;
      this.rest[n].c = c.lengthSq() > 1e-6 ? c.normalize() : new THREE.Vector3(1, 0, 0);
      this.rest[n].q = q;                                     // the bone's frame in the figure's
    }
    this._fold = { of: null, l: [], r: [] };                 // the folded wing's bones, worked out from POSE.FOLD
    this.phase = o.phase ?? 0;   // of the wing beat
    this.power = 0.3;      // 0 gliding .. 1 beating hard
    this.calm = 0;         // 0 .. 1 the wings held still as it soars: the slow beat of its glide taken off (minigames/flygtur.js)
    this.look = 0;         // rad the head turns to a side
    this.nod = 0;          // rad the head looks down
    this.mouth = 0;        // 0 shut .. 1 open
    this.fold = 0;         // 0 the wings out .. 1 folded
    this.spread = 0;       // 0 .. 1 the wings held up and out to dry as it sits
    this.brake = 0;        // 0 .. 1 the wings held up and forward against the air, the legs reaching down
    this.sit = 0;          // 0 the legs held back .. 1 under it, the neck up
    this.squat = 0;        // -1 .. 1 its knees more or less bent as it sits
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion();
    this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3();
    this._m = new THREE.Matrix4();
  }

  // The folded wing: each bone's own turn, from where POSE.FOLD says it points.
  _folded() {
    const F = this._fold;
    if (F.of === POSE.FOLD) return F;
    F.of = POSE.FOLD;
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), A = new THREE.Matrix4(), B = new THREE.Matrix4();
    const frame = (m, along, across) => { Y.copy(along).normalize(); Z.crossVectors(across, Y).normalize(); X.crossVectors(Y, Z); return m.makeBasis(X, Y, Z); };
    for (const [side, sx] of [['l', 1], ['r', -1]]) {
      let parent = this.rest.body ? this.rest.body.q.clone() : new THREE.Quaternion();
      F[side] = [];
      for (let i = 0; i < 3; i++) {
        const R = this.rest['wing_' + side + i];
        if (!R) { F[side].push(null); continue; }
        // the bone's frame at rest (along it, and the way its membrane's chord runs), and the same folded
        const y0 = new THREE.Vector3(0, 1, 0).applyQuaternion(R.q), c0 = R.c.clone().applyQuaternion(R.q);
        const d = POSE.FOLD[i][0], m = POSE.FOLD[i][1];
        const y1 = new THREE.Vector3(sx * d[0], d[1], d[2]), c1 = new THREE.Vector3(-sx * m[0], -m[1], -m[2]);
        frame(A, y0, c0); frame(B, y1, c1);
        const turn = new THREE.Quaternion().setFromRotationMatrix(B.multiply(A.invert()));
        const q = turn.multiply(R.q);                         // its frame in the figure's, folded
        F[side].push(parent.clone().invert().multiply(q));
        parent = q;
      }
    }
    return F;
  }

  // a scale by s along the unit vector c (and nothing across it)
  _along(c, s) {
    const k = s - 1, e = this._m.elements;
    e[0] = 1 + k * c.x * c.x; e[1] = k * c.x * c.y; e[2] = k * c.x * c.z; e[3] = 0;
    e[4] = k * c.y * c.x; e[5] = 1 + k * c.y * c.y; e[6] = k * c.y * c.z; e[7] = 0;
    e[8] = k * c.z * c.x; e[9] = k * c.z * c.y; e[10] = 1 + k * c.z * c.z; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    return this._m;
  }

  // The membrane's chord drawn in to a bone: s of it is left. The bone's own matrix is set by hand,
  // so that the bone after it (whose parent's chord is sp) is not sheared by it.
  _chord(name, s, parent, sp) {
    const b = this.bones[name];
    if (!b) return;
    if (s > 0.999 && sp > 0.999) { b.matrixAutoUpdate = true; return; }
    b.matrixAutoUpdate = false;
    b.updateMatrix();
    b.matrix.multiply(this._along(this.rest[name].c, s));
    if (parent && sp <= 0.999) b.matrix.premultiply(this._along(this.rest[parent].c, 1 / sp));
    b.matrixWorldNeedsUpdate = true;
  }

  _turn(name, ...turns) {
    const R = this.rest[name], b = this.bones[name];
    if (!R || !b) return;
    b.quaternion.copy(R.local);
    for (const [axis, a] of turns) b.quaternion.multiply(this._q.setFromAxisAngle(R[axis], a));
  }

  // Pose it for this frame. power: how hard it beats its wings; the beat runs out along the wing
  // (the hand after the arm), the wings are swept back a little on the way up. The fold, the
  // brake and the sit (set on the figure) are laid over it.
  pose(dt, power) {
    this.power = damp(this.power, power, 2.5, dt);
    const p = this.power, f = smooth(this.fold), sp = smooth(this.spread), br = this.brake, open = 1 - f, sit = this.sit;
    const base = 1 - 0.8 * clamp(this.calm, 0, 1);
    this.phase += dt * 2 * Math.PI * this.hz * (0.75 + 0.35 * p);
    const ph = this.phase;
    const beat = (lag) => Math.sin(ph - lag);
    const P = POSE;
    for (const [side, sx] of [['l', 1], ['r', -1]]) {
      // (a turn about the forward axis: the left wing up is a positive turn, the right wing a negative one)
      const sweep = 4 + 9 * p * Math.max(0, Math.cos(ph - 0.6));   // back on the way up
      const fly = [
        [7 + (4 * base + 30 * p) * beat(0) + br * P.BRAKE[0][0], sweep * 0.5 + br * P.BRAKE[0][1]],
        [-5 + (3 * base + 22 * p) * beat(0.9) + br * P.BRAKE[1][0], sweep + br * P.BRAKE[1][1]],
        [-8 + (5 * base + 26 * p) * beat(1.7) + br * P.BRAKE[2][0], sweep * 1.4 + br * P.BRAKE[2][1]],
      ];
      let cp = 1;
      const folded = f > 0 ? this._folded()[side] : null;
      for (let i = 0; i < 3; i++) {
        // (out of the fold the arm is raised first, then the forearm and the finger open: nothing hangs on the way)
        const spi = folded ? smooth(this.spread * 1.8 - 0.4 * i) : sp;
        const a = lerp(fly[i][0], P.SPREAD[i][0], spi), s = lerp(fly[i][1], P.SPREAD[i][1], spi);
        const n = 'wing_' + side + i, bone = this.bones[n];
        if (folded && folded[i] && spi < 1) {
          // folded, and from there out to the spread
          this._turn(n, ['az', sx * P.SPREAD[i][0] * DEG], ['ay', sx * P.SPREAD[i][1] * DEG]);
          this._q2.copy(bone.quaternion);
          this._turn(n, ['az', sx * fly[i][0] * DEG], ['ay', sx * fly[i][1] * DEG]);
          bone.quaternion.slerp(folded[i], f).slerp(this._q2, spi);
        } else this._turn(n, ['az', sx * a * DEG], ['ay', sx * s * DEG]);
        const c = lerp(lerp(1, P.FOLD_CHORD[i], f), P.SPREAD_CHORD[i], folded ? smooth(this.spread * 1.8 - 0.8) : sp);
        this._chord(n, c, i ? 'wing_' + side + (i - 1) : null, cp);
        cp = c;
      }
      // the membrane's inner part goes with the arm's beat, and is drawn in to the arm as the wing folds
      const mem = this.bones['mem_' + side];
      if (mem) {
        this._turn('mem_' + side, ['az', sx * lerp(lerp(fly[0][0], P.FOLD_MEM[0], f), P.SPREAD_MEM[0], sp) * DEG]);
        mem.scale.set(1, lerp(lerp(1, P.FOLD_MEM[1], f), P.SPREAD_MEM[1], sp), 1);
        this._chord('mem_' + side, lerp(lerp(1, P.FOLD_MEM[2], f), P.SPREAD_MEM[2], sp), null, 1);
      }
      // the legs: held back as it flies, reaching down as it brakes, under it as it sits
      const k = clamp(sit + br * (1 - sit), 0, 1), sq = this.squat * sit;
      const L = P.LEG_SIT, B = P.LEG_BRAKE;
      const leg = [lerp(B[0], L[0], sit) * k - 9 * sq, lerp(B[1], L[1], sit) * k + 20 * sq, lerp(B[2], L[2], sit) * k - 11 * sq];
      this._turn('leg_' + side + '0', ['ax', leg[0] * DEG]);
      this._turn('leg_' + side + '1', ['ax', leg[1] * DEG]);
      this._turn('foot_' + side, ['ax', leg[2] * DEG]);
    }
    // the neck up and the head level (a pelican's S), the head turned to what it looks at
    const up = Math.max(sit, br);                 // (its body raised: the head down again by as much)
    this._turn('neck', ['ax', lerp(-24, P.NECK_SIT[0], up) * DEG], ['ay', this.look * 0.45]);
    this._turn('head', ['ax', lerp(27, P.NECK_SIT[1], up) * DEG + this.nod + 0.3 * br * (1 - sit)], ['ay', this.look * 0.55]);
    this._turn('jaw', ['ax', 22 * DEG * clamp(this.mouth, 0, 1)]);
    // the body rides up on the downstroke
    this.model.position.y = -0.1 * p * Math.cos(ph) * open;
    this.model.rotation.x = -0.035 * p * Math.sin(ph) * open;
  }

  // the middle between its ankles, in the world (after pose; updates its matrices)
  feet(out) {
    this.root.updateMatrixWorld(true);
    const a = this.bones.foot_l, b = this.bones.foot_r;
    if (!a || !b) return out.setFromMatrixPosition(this.root.matrixWorld);
    return out.setFromMatrixPosition(a.matrixWorld).add(this._v.setFromMatrixPosition(b.matrixWorld)).multiplyScalar(0.5);
  }

  // the lowest of its body, its wrists, its wing tips and its feet, in the world's y (after its matrices are updated)
  lowest() {
    let y = Infinity;
    for (const n of ['body', 'wing_l2', 'wing_r2', 'foot_l', 'foot_r', 'head']) { const b = this.bones[n]; if (b) y = Math.min(y, b.matrixWorld.elements[13]); }
    for (const n of ['wing_l2', 'wing_r2']) { const b = this.bones[n]; if (b) y = Math.min(y, this._v.set(0, TIP_LEN, 0).applyMatrix4(b.matrixWorld).y); }
    return y;
  }

  dispose() { if (this.root.parent) this.root.parent.remove(this.root); }
}

// ---------------------------------------------------------------- the crossing's moment
export class Flyg {
  constructor(c) {
    this.c = c;
    this.state = 'none';       // none | flying
    this.coming = false;
    this.birds = null;         // the four, when their figures are in
    this.fig = null;           // the first one's figure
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
    this.pos = new THREE.Vector3();           // the first one's place
    this.heading = 0; this.pitch = 0; this.bank = 0; this.side = 1; this.h0 = 0;
    this.lookAt = new THREE.Vector3();        // where the view is turned, in the ferry's own frame
    this.calls = 0;
    this._l = new THREE.Vector3(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3();
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._e = new THREE.Euler(); this._m = new THREE.Matrix4();
  }

  // a crossing begins
  begin() {
    this.cancel();
    this.coming = !this.off;
    if (this.coming && this.c.sound && !this._sfx) this._sfx = loadMissionSfx(this.c.sound, undefined, 'manifest_bronto.json').catch(() => {});
    if (this.coming && !this.birds && !this._loading) {
      const F = FLYGODLA;
      this._loading = Promise.all(F.FLOCK.map((b) => FlygFigure.load({ size: F.STORLEK * b.storlek, hz: F.SLAG_HZ * b.slag, phase: b.fas }))).then((figs) => {
        this.birds = figs.map((fig, i) => {
          this.group.add(fig.root);
          const b = F.FLOCK[i];
          return {
            i, fig, def: b, state: 'flock', pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(),
            heading: 0, pitch: 0, bank: 0, first: true, k: 0, callT: 0,
            // its own slow drift round its place, and its own turns of beating and gliding
            w: [0.53 + 0.11 * i, 0.71 - 0.07 * i, 0.43 + 0.09 * i], p: [1.3 * i, 2.1 * i + 0.5, 0.7 * i + 1.1], lazyW: 0.9 - 0.13 * i + 0.05 * i * i, lazyP: 1 + 1.7 * i,
            perch: null, from: new THREE.Vector3(), t0: 0, sat: 0, tl: 0, sits: 0, low: 0,
          };
        });
        this.fig = figs[0];
        // build their shader now, while they are still far from the view, and not in the frame they first show
        const c = this.c;
        if (c.renderer && c.renderer.compile) { this.group.visible = true; try { c.renderer.compile(this.group, c.camera, c.scene); } catch (e) { /* old three */ } this.group.visible = this.state === 'flying'; }
      }).catch((e) => { console.warn('flygödlorna', e); this.coming = false; });
    }
    return this.coming;
  }

  // a place on the flock's way at time t, in the ferry's frame: (out to its side, up, ahead)
  _way(t, out) {
    const T = this.times, n = T.length;
    let i = 0;
    while (i < n - 2 && t > T[i + 1]) i++;
    const k = clamp((t - T[i]) / (T[i + 1] - T[i]), 0, 1);
    return this.curve.getPoint((i + k) / (n - 1), out);
  }
  // (out to her side, m over the water, ahead of where she stood) to the world
  _world(x, y, z, F, out) {
    const h = F.heading;
    // the ferry's bow is (sin h, -cos h), her starboard side (cos h, sin h)
    const a = z + this.h0;
    return out.set(F.pos.x + Math.cos(h) * x * this.side + Math.sin(h) * a, FERRY.WATER + y, F.pos.z + Math.sin(h) * x * this.side - Math.cos(h) * a);
  }
  // one's place in the flock at time t, in the world
  _slot(b, t, F, out) {
    const d = b.def, D = FLYGODLA.DRIV, end = this.times[this.times.length - 1];
    const l = this._way(clamp(t - d.efter, 0, end), this._l);
    return this._world(
      l.x + d.plats[0] + D * Math.sin(t * b.w[0] + b.p[0]),
      l.y + d.plats[1] + 0.5 * D * Math.sin(t * b.w[1] + b.p[1]),
      l.z + d.plats[2] + D * Math.sin(t * b.w[2] + b.p[2]), F, out);
  }
  // a place in the ferry's own frame (x to starboard, y over the deck, z aft) to the world, with the ferry's roll and bob
  _onFerry(l, F, out) { return out.copy(l).applyMatrix4(F.root.matrixWorld); }
  // where she stands in the ferry's frame
  _heroLocal(F, out) {
    const hero = this.c.hero();
    if (!hero || !hero.pos) return null;
    const h = F.heading, dx = hero.pos.x - F.pos.x, dz = hero.pos.z - F.pos.z;
    return out.set(dx * Math.cos(h) + dz * Math.sin(h), 0, -(dx * Math.sin(h) - dz * Math.cos(h)));
  }

  // A point on the rail's middle on the flock's side, in the ferry's own frame. q: -1 .. 1 along the
  // straight side (fore to aft), beyond that round the hull's rounded end towards the middle of the
  // bow or the stern (ferry.js hullShape). out: { x, z, nx, nz } with (nx, nz) in over the deck.
  _rail(q, out) {
    const B = FERRY.HB - FLYGODLA.RELING_IN, L = FERRY.HL - FLYGODLA.RELING_IN, S = 0.72 * L, s = this.side;
    if (Math.abs(q) <= 1) { out.x = s * B; out.z = q * S; out.nx = -s; out.nz = 0; return out; }
    const e = Math.sign(q), u = Math.min(Math.abs(q) - 1, 0.95), v = 1 - u;
    // a quadratic curve from the side's end (B, S) by (0.95 B, L) to the middle of the end (0, L + 0.25)
    out.x = s * (v * v * B + 2 * u * v * 0.95 * B);
    out.z = e * (v * v * S + 2 * u * v * L + u * u * (L + 0.25));
    const tx = s * (2 * v * (0.95 * B - B) + 2 * u * (0 - 0.95 * B)), tz = e * (2 * v * (L - S) + 2 * u * (L + 0.25 - L)), tl = Math.hypot(tx, tz) || 1;
    // across the tangent, the way that points in over the deck
    let nx = -tz / tl, nz = tx / tl;
    if (nx * -out.x + nz * -out.z < 0) { nx = -nx; nz = -nz; }
    out.nx = nx; out.nz = nz;
    return out;
  }

  // The place on the rail for the one that sits: on the flock's side of the ferry, AVSTAND m from
  // her, in her sight (the saloon not between) and in the view as it is turned to the flock (the
  // camera on her other side, looking out over her: ferry.js _camera). Null when there is none.
  _perch(F) {
    const S = FLYGODLA.SITT, H = this._heroLocal(F, this._a);
    if (!H) return null;
    const sal = FERRY.SALOON, side = this.side;
    const clear = (ax, az, bx, bz) => {
      // a line of sight against the saloon's plan (and the upper deck's edge over it)
      for (let k = 0.04; k < 1; k += 0.04) { const px = ax + (bx - ax) * k, pz = az + (bz - az) * k; if (Math.abs(px) < sal[0] + 0.4 && Math.abs(pz) < sal[1] + 0.2) return false; }
      return true;
    };
    const cx = H.x - side * FERRY.CAM.dist, cz = H.z, P = {};
    let best = null;
    for (const view of [true, false]) {
      for (let q = -1.95; q <= 1.95 + 1e-6; q += 0.025) {
        this._rail(q, P);
        const d = Math.hypot(P.x - H.x, P.z - H.z);
        if (d < S.AVSTAND || !clear(H.x, H.z, P.x, P.z)) continue;
        let cost = d - S.AVSTAND;
        if (view) {
          const a = Math.atan2(P.z - cz, (P.x - cx) * side);
          if (Math.abs(a) > 31 * DEG || !clear(cx, cz, P.x, P.z)) continue;
          cost += Math.abs(a) * 1.5;
        }
        if (!best || cost < best.cost) best = { x: P.x, z: P.z, nx: P.nx, nz: P.nz, cost, d };
      }
      if (best) break;
    }
    if (!best) return null;
    // it sits across the rail looking in over the deck, turned a little towards her
    let yaw = Math.atan2(best.nx, best.nz);
    yaw += clamp(wrap(Math.atan2(H.x - best.x, H.z - best.z) - yaw), -S.VRID * DEG, S.VRID * DEG);
    return { l: new THREE.Vector3(best.x, FLYGODLA.RELING_Y, best.z), yaw, d: best.d, ox: -best.nx, oz: -best.nz };
  }

  update(dt, t) {
    const F = this.c.ferry(), V = FLYGODLA;
    if (!F) return;
    if (this.state === 'none') {
      const svan = this.c.svan && this.c.svan();
      if (!this.coming || !this.birds || F.phase !== 'sailing' || !F.swapped || !F.L || F.s < V.FRAN * F.L || F.hold || (svan && svan.state !== 'none')) return;
      // on the side of the ferry she stands on (in the middle: the side the view is turned to), counted from where she stands
      const cam = this.c.camera, d = cam.getWorldDirection(this._l), h = F.heading, hero = this.c.hero();
      const hx = hero && hero.pos ? hero.pos.x - F.pos.x : 0, hz = hero && hero.pos ? hero.pos.z - F.pos.z : 0;
      const right = hx * Math.cos(h) + hz * Math.sin(h);
      this.h0 = clamp(hx * Math.sin(h) - hz * Math.cos(h), -20, 20);
      this.side = Math.abs(right) > 0.6 ? Math.sign(right) : d.x * Math.cos(h) + d.z * Math.sin(h) < 0 ? -1 : 1;
      this.state = 'flying'; this.t = 0; this.called = 0; this.calls = 0;
      this.coming = false;
      for (const b of this.birds) {
        b.state = 'flock'; b.first = true; b.k = 0; b.perch = null; b.shy = false; b.sat = 0; b.sits = 0; b.callT = 0; b.pitch = 0; b.bank = 0;
        b.fig.fold = b.fig.spread = b.fig.brake = b.fig.sit = b.fig.squat = 0; b.fig.look = 0; b.fig.nod = 0; b.fig.phase = b.def.fas;
        this._slot(b, 0, F, b.pos); b.prev.copy(b.pos);
        b.fig.root.visible = true;
      }
      this.pos.copy(this.birds[0].pos);
      this.group.visible = true;
      this.seen++;
      this.c.log({ type: 'game', name: 'flygodla', side: this.side, s: Math.round(F.s), n: this.birds.length });
    }
    if (dt <= 0) return;
    this.t += dt;
    const end = this.times[this.times.length - 1] + Math.max(...V.FLOCK.map((b) => b.efter));
    if (this.t >= end || (F.phase !== 'sailing' && F.phase !== 'docking' && this.t < V.KVAR)) { this._gone(F); return; }
    for (const b of this.birds) this._bird(b, dt, F);
    const lead = this.birds[0];
    this.pos.copy(lead.pos); this.heading = lead.heading; this.pitch = lead.pitch; this.bank = lead.bank;
    // their calls, one at a time
    const R = V.ROP;
    if (this.called < R.length && this.t >= R[this.called][0]) { this._call(this.birds[R[this.called][1]] || lead, 0.9); this.called++; }
    // The view turns to them as they come down beside her (ferry.js camLook: not while the player turns
    // the view herself): to the middle of the ones in the air. The one that sits has its place on the rail
    // chosen so that it is in that view (_perch).
    if (this.t >= V.SE[0] && this.t < V.SE[1]) {
      const to = this._a.set(0, 0, 0);
      let n = 0;
      for (const b of this.birds) if (b.state === 'flock' && b.fig.root.visible) { to.add(b.pos); n++; }
      if (n) to.multiplyScalar(1 / n); else to.copy(lead.pos);
      // (smoothed in the ferry's own frame: the ferry goes on under it)
      to.applyMatrix4(this._m.copy(F.root.matrixWorld).invert());
      if (!this._look) this.lookAt.copy(to);
      this.lookAt.x = damp(this.lookAt.x, to.x, 1.6, dt); this.lookAt.z = damp(this.lookAt.z, to.z, 1.6, dt); this.lookAt.y = 0;
      to.copy(this.lookAt).applyMatrix4(F.root.matrixWorld);
      F.camLook = { x: to.x, z: to.z, until: t + 0.5 }; this._look = true;
    } else if (this._look) { this._look = false; if (F.camLook && F.camLook.until < t + 1) F.camLook = null; }
  }

  _call(b, gain) {
    b.callT = 0.9; this.calls++;
    if (this.c.sound) this.c.sound.play('flygodla_call', { x: b.pos.x, y: b.pos.y, z: b.pos.z }, { gain });
  }

  // one of them, one frame
  _bird(b, dt, F) {
    const V = FLYGODLA, S = V.SITT, fig = b.fig, t = this.t, d = b.def;
    const end = this.times[this.times.length - 1];
    if (t - d.efter >= end && b.state === 'flock') { fig.root.visible = false; return; }
    const sitter = b.i === S.VEM;
    const left = F.L - F.s, sailing = F.phase === 'sailing';
    const H = this._heroLocal(F, this._b);
    const near = () => !!(H && b.perch && Math.hypot(H.x - b.perch.l.x, H.z - b.perch.l.z) < S.SKYGG);
    // ---- the one that sits: when it leaves the flock, lands, lifts
    if (sitter) {
      if (b.state === 'flock' && !b.sits && t >= S.IN && t < S.IN + 2 && sailing && left - S.LYFT_M > Math.max(F.v, 1) * S.MINST_S) {
        b.perch = this._perch(F);
        if (b.perch) { b.state = 'landing'; b.t0 = t; b.sits++; }
      } else if (b.state === 'landing') {
        if (!sailing || left < S.LYFT_M || near()) this._leave(b, F);
        else if (t >= b.t0 + S.LANDA_S) { b.state = 'sitting'; b.sat = 0; b.shift = 0; this.c.log({ type: 'game', name: 'flygodla_sitter', x: +b.perch.l.x.toFixed(2), z: +b.perch.l.z.toFixed(2) }); }
      } else if (b.state === 'sitting') {
        b.sat += dt;
        if (near()) { b.shy = true; this._leave(b, F); fig.phase = Math.PI * 0.5; }     // she comes too near: off at once
        else if (!sailing || left < S.LYFT_M || t >= S.LYFT) { b.state = 'lifting'; b.tl = 0; }
      } else if (b.state === 'lifting') {
        b.tl += dt;
        if (b.tl >= 0.45) { this._leave(b, F); fig.phase = Math.PI * 0.5; }     // off on the first beat down
      } else if (b.state === 'leaving') {
        b.tl += dt;
        if (b.tl >= S.TILLBAKA_S) b.state = 'flock';
      }
    }
    // ---- where it is: R, the point that is flown (its body's middle in the air, its feet on the rail)
    const R = this._slot(b, t, F, this._a);
    let k = 0, brake = 0, fold = 0, sit = 0, spread = 0;
    if (b.state === 'landing') {
      const tau = b.t0 + S.LANDA_S - t, e = smooth(tau / 2.2), pc = b.perch;
      // in over the rail from out on the water, from astern and above, slower and slower
      const P = this._onFerry(this._c.set(pc.l.x + pc.ox * 5 * e, pc.l.y + 2.6 * e + 0.3 * Math.sin(Math.PI * clamp(tau / 1.1, 0, 1)), pc.l.z + pc.oz * 5 * e + 4 * e), F, this._c);
      R.lerp(P, smoother((t - b.t0) / (S.LANDA_S * 0.72)));
      k = smooth((1.5 - tau) / 1.3);
      brake = smooth((2.0 - tau) / 1.2);
      sit = smooth((0.7 - tau) / 0.7) * 0.6;
    } else if (b.state === 'sitting' || b.state === 'lifting') {
      this._onFerry(b.perch.l, F, R);
      k = 1; sit = 1;
      // the wings fold when it has landed; it spreads them for a moment now and then, and before it lifts
      const st = S.STRACK.reduce((m, s0) => Math.max(m, smooth((b.sat - s0) / 0.8) * (1 - smooth((b.sat - s0 - 2.0) / 0.9))), 0);
      fold = smooth((b.sat - 0.25) / 1.3);
      spread = st;                                            // up and out over its back, its body where it was
      brake = 1 - smooth(b.sat / 0.9);
      if (b.state === 'lifting') { const u = smooth(b.tl / 0.45); fold *= 1 - u; spread *= 1 - u; brake = Math.max(brake, u); }
    } else if (b.state === 'leaving') {
      const e = smooth(b.tl / (b.shy ? 1.0 : 1.6)), pc = b.perch;
      // up and out from the rail, the ferry going on under it, and over to its place in the flock
      const P = this._onFerry(this._c.set(b.from.x + pc.ox * 4.5 * e, b.from.y + 2.8 * e, b.from.z + pc.oz * 4.5 * e + 3.5 * e), F, this._c);
      R.lerpVectors(P, R, smoother(b.tl / S.TILLBAKA_S));
      k = b.k0 * (1 - smooth(b.tl / 0.9));
      brake = b.brake0 * (1 - smooth((b.tl - 0.2) / 1.2));
      sit = b.sit0 * (1 - smooth(b.tl / 0.8));
    }
    b.k = k;
    // ---- which way it flies over the water: its way in the ferry's frame and the ferry's own speed together
    b.pos.copy(R);
    b.vel.copy(b.pos).sub(b.prev).divideScalar(dt);
    b.prev.copy(b.pos);
    const sp = Math.hypot(b.vel.x, b.vel.z);
    let turn = 0;
    if (sp > 1.5) {
      const hd = Math.atan2(b.vel.x, b.vel.z);
      if (b.first) { b.heading = hd; b.first = false; }
      const was = b.heading;
      b.heading = was + wrap(hd - was) * (1 - Math.exp(-4 * dt));
      turn = wrap(b.heading - was) / dt;
      b.pitch = damp(b.pitch, clamp(Math.atan2(b.vel.y, sp), -0.45, 0.45) + brake * 0.4, 2.5, dt);
    }
    b.bank = damp(b.bank, clamp(turn * 1.5, -0.75, 0.75) * (1 - k), 2.2, dt);
    // never a wing tip in the water: the lower it banks, the higher it is kept
    const half = 3.3 * fig.size;
    const floor = FERRY.WATER + V.LAGST + half * (Math.abs(Math.sin(b.bank)) + 0.36) * (1 - k);
    if (k < 1 && b.pos.y < floor) b.pos.y = floor;
    const q = this._q.setFromEuler(this._e.set(-b.pitch, b.heading, -b.bank, 'YXZ'));
    if (k > 0) {
      // on the rail: turned as the ferry is, raised, across the rail
      const qp = this._q2.setFromEuler(this._e.set(-S.RESNING * DEG, b.perch.yaw + (b.shift || 0) * 0.5, (b.shift || 0), 'YXZ')).premultiply(F.root.quaternion);
      q.slerp(qp, k);
      if (k >= 1) { this._e.setFromQuaternion(q, 'YXZ'); b.heading = this._e.y; b.pitch = 0; }
    }
    fig.root.quaternion.copy(q);
    fig.root.position.copy(b.pos);
    // ---- how it beats its wings: on the way up and when it is slow, and it glides on the way down; each in its own turns
    const climb = b.vel.y;
    const lazy = 0.5 + 0.5 * Math.sin(t * b.lazyW + b.lazyP);
    let power = clamp(0.2 + 0.36 * smooth((lazy - d.glid * 0.8) / 0.5) - 0.12 * d.glid + climb * 0.16 + (sp < 9 ? 0.3 : 0), 0.06, 1);
    if (brake > 0) power = lerp(power, 1, brake);
    if (b.state === 'sitting') power = 0.2 * brake;
    fig.fold = fold; fig.spread = spread; fig.brake = brake; fig.sit = sit;
    // ---- the head: to her while it is near; the one that sits looks about, and at her
    const hero = this.c.hero();
    if (hero && hero.pos) {
      const dx = hero.pos.x - b.pos.x, dz = hero.pos.z - b.pos.z, dist = Math.hypot(dx, dz);
      let want = dist < 60 ? clamp(wrap(Math.atan2(dx, dz) - b.heading), -55 * DEG, 55 * DEG) : 0;
      if (b.state === 'sitting') {
        // at her most of the time, out over the water and along the rail in between
        const g = Math.sin(b.sat * 0.37 + 0.8) + 0.6 * Math.sin(b.sat * 0.93);
        want = clamp(wrap(Math.atan2(dx, dz) - b.heading), -75 * DEG, 75 * DEG) * (g > -0.75 ? 1 : -0.5) + 0.12 * Math.sin(b.sat * 1.9);
        fig.nod = damp(fig.nod, (dist < 8 ? 0.22 : 0.05) + 0.06 * Math.sin(b.sat * 1.3), 3, dt);
        // it shifts its weight from foot to foot, and settles in its knees as it lands
        b.shift = damp(b.shift || 0, 0.07 * Math.sin(b.sat * 0.55 + 1) * smooth(b.sat / 3), 2, dt);
        fig.squat = damp(fig.squat, 0.9 * Math.exp(-b.sat * 2.2) * Math.cos(b.sat * 7) + 0.08 * Math.sin(b.sat * 1.1), 14, dt);
      } else { fig.nod = damp(fig.nod, 0, 3, dt); fig.squat = damp(fig.squat, b.state === 'lifting' ? 0.9 : 0, 10, dt); }
      fig.look = damp(fig.look, want, b.state === 'sitting' ? 3 : 2, dt);
    }
    // its call, the beak open
    if (sitter && b.state === 'sitting' && b.sat >= S.ROP && b.sat - dt < S.ROP) this._call(b, 0.7);
    b.callT = Math.max(0, b.callT - dt);
    fig.mouth = Math.sin(Math.PI * clamp(b.callT / 0.9, 0, 1));
    fig.pose(dt, power);
    // its feet on the rail: the figure is moved so that they are where R is (all the way when it sits)
    if (k > 0) {
      const f = fig.feet(this._c);
      fig.root.position.x -= k * (f.x - R.x); fig.root.position.y -= k * (f.y - 0.035 * fig.size - R.y); fig.root.position.z -= k * (f.z - R.z);
    }
  }

  // off the rail (or off its way in to it), from where it is, back to the flock
  _leave(b, F) {
    b.k0 = b.k; b.brake0 = Math.max(b.fig.brake, 0.6); b.sit0 = b.fig.sit;
    b.from.copy(b.prev).applyMatrix4(this._m.copy(F.root.matrixWorld).invert());
    b.state = 'leaving'; b.tl = 0;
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

  // For the tests. The first one's place and course as before; `flock` has all four: where each is,
  // what it does (flock | landing | sitting | lifting | leaving), its beat, its lowest point over the
  // water, and for the one on the rail its feet against the rail's top.
  status() {
    const r = (x) => +x.toFixed(2), r3 = (x) => +x.toFixed(3);
    const F = this.c.ferry && this.c.ferry(), flying = this.state === 'flying';
    const flock = (this.birds || []).map((b) => {
      const o = { i: b.i, state: b.state, visible: flying && b.fig.root.visible, size: r(b.fig.size), hz: r(b.fig.hz), phase: r3(b.fig.phase), power: r(b.fig.power),
        fold: r(b.fig.fold), spread: r(b.fig.spread), pos: [r3(b.fig.root.position.x), r3(b.fig.root.position.y), r3(b.fig.root.position.z)], heading: r(b.heading), bank: r(b.bank) };
      if (flying && o.visible) {
        const f = b.fig.feet(new THREE.Vector3());
        o.low = r(b.fig.lowest() - FERRY.WATER);
        if (b.perch && F && b.state !== 'flock') {
          const rail = b.perch.l.clone().applyMatrix4(F.root.matrixWorld);
          const inv = F.root.matrixWorld.clone().invert();
          o.feet = [r3(f.x), r3(f.y), r3(f.z)]; o.rail = [r3(rail.x), r3(rail.y), r3(rail.z)];
          o.feetLocal = f.clone().applyMatrix4(inv).toArray().map(r3);       // in the ferry's own frame: it must not move while it sits
          o.perch = [r(b.perch.l.x), r(b.perch.l.y), r(b.perch.l.z)]; o.sat = r(b.sat);
        }
      }
      return o;
    });
    const s = flock.find((o) => o.state === 'sitting');
    return { state: this.state, coming: this.coming, off: this.off, loaded: !!this.fig, seen: this.seen, t: r(this.t), side: this.side || 0,
      pos: [r(this.pos.x), r(this.pos.y), r(this.pos.z)], heading: r(this.heading), pitch: r(this.pitch), bank: r(this.bank),
      power: this.fig ? r(this.fig.power) : 0, tris: this.fig ? this.fig.tris : 0, meshes: this.fig ? this.fig.meshes : 0,
      n: flock.length, calls: this.calls, sits: s ? s.i : -1, flock };
  }
}
