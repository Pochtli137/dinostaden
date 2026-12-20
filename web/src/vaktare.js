// The guardian on Kastellholmsbron (the owner 2026-12-11: "en stor väktardinosaur vid ingången
// till Kastellholmen. Man kan inte komma in där om man inte programmerar om den, något man ska
// göra in game"; 2026-12-14: "en röd med fenor på ryggen", turned towards the one who comes, and
// "50% större"). A red tyrannosaur with fins along its back, two and a quarter times the size of
// Gamla stan's, lies in the way on the bridge with its head towards her. It hunts nobody and hurts
// nobody, and nothing hurts it: it does what its program says. The program is a few rules
// (kod/program.js) that the game runs for real, and that she reads and changes on the screen of a
// control box at either end of the bridge (kod/editor.js). While it lies on the bridge nobody gets
// past; a program that sends it aside opens the island, and what she wrote is kept with her
// profile, so the guardian stays as she programmed it.
//
//   A.vaktare = new Vaktare({ scene, level, sound, hero, saves, log, phase, lift, turn, toast, env, scale })   (game/area.js, Skeppsholmen)
//   A.vaktare.update(dt, t, camera)      // every frame (game/update.js)
//   A.vaktare.editing                    // its screen is up: the game is in the phase 'talk', so she stands
//   A.vaktare.status(), .setProgram(p), .open(), .close()   // the tests (hooks.js)
//
// The figure is assets/vaktare.glb (blender/dinos.py 'vaktare'): Quaternius' Tyrannosaurus (CC0)
// with our own skin, fins and a clip of its own for lying down on its belly.
//
// What stops her is its body where it really is: a box between each two bones of its back that are
// low enough to be in her way, as wide as its body is there, and one under each foot. Lying, that
// is all of it from edge to edge of the bridge; standing, only its feet (its belly, head and tail
// are over her head).

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { thingsOf } from './obstacles.js';
import { headingOf, yawOfHeading, wrap, clamp, damp } from './util.js';
import { decide, normalise, text } from './kod/program.js';
import { Editor } from './kod/editor.js';

// the bridge: from the abutment on Skeppsholmen (A) towards Kastellholmen along U; N is across it
const A0 = [954.0, 133.0], U = [0.4472, 0.8944], N = [-0.8944, 0.4472];
const at = (t, n) => ({ x: A0[0] + U[0] * t + N[0] * n, z: A0[1] + U[1] * t + N[1] * n });
const along = (x, z) => (x - A0[0]) * U[0] + (z - A0[1]) * U[1];
const across = (x, z) => (x - A0[0]) * N[0] + (z - A0[1]) * N[1];
const dirH = (dt, dn) => headingOf(U[0] * dt + N[0] * dn, U[1] * dt + N[1] * dn);   // the heading of a direction given along and across the bridge
const DEG = Math.PI / 180;

// Everything one may want to change. The size is the one knob SCALE; every length that depends on
// the animal is given per unit of it ("x SCALE") and the places are worked out from it in layout().
export const VAKT = {
  SCALE: 2.25,                   // 1 = the tyrannosaur of Gamla stan (9.2 m); 2.25 = 20.7 m long and 9.75 m tall (1.5 until 2026-12-14: 13.8 m)
  POST_T: 14.5,                  // m along the bridge: its middle, where the way is narrowest (6.9 m to walk on from 9.5 to 19.5)
  HALF: 3.45,                    // m: half of what she can walk on there
  NARROW: 4.6,                   // m either way from the middle: its body closes the way within this
  EDGE: 0.2,                     // m: the most that is left between its lying body and the edge of the way (she is 0.7 m wide)
  LEAN: 1,                       // 1: lying, its head is to her left as she comes; -1: to her right
  QUAY_T: 20,                    // m along: where Kastellholmen's quay begins
  ROAD: 3.2,                     // m: the road's edge on that quay, on the side it steps to
  QUAY_N: 9.75,                  // m: the quay's edge on that side
  SIDE_CLEAR: 0.5,               // m at least between its flank and the road when it has stepped aside
  WALK: 2.3,                     // m/s, x SCALE
  BACK: 1.2,                     // m/s, x SCALE: backwards
  TURN: 1.2,                     // rad/s, divided by SCALE
  STEP: 0.2,                     // m x SCALE: turning on the spot, a foot is lifted when it is this far from where the clip would have it
  STEP_S: 0.45,                  // s a foot is in the air
  STEP_LIFT: 0.18,               // m x SCALE: how high
  SETTLE: 0.04,                  // m x SCALE: when it has turned, a foot further than this from its place is put there before it walks or lies down
  DECK: 5.4,                     // m from the bridge's line: the edge of its deck on the side it steps to (5.25 to 5.5, measured)
  DECK_O: 4.25,                  // m: and on the other side (4.25 to 4.75, measured)
  WET: 5.5,                      // m either way from its middle (POST_T): there is water beside the deck (9 to 20 along)
  TUCK_LOW: 1.2,                 // m up: a piece of the end of its tail lower than this out over that water lies in it
  TUCK_IN: 0.3,                  // m: lying, the end of its tail is drawn in to this far inside the deck's edge
  TUCK_MAX: 1.4,                 // rad: at most this at each of the last two joints of its tail
  SNOUT_W: 0.25,                 // m x SCALE: aside, its snout keeps this far outside that edge when it looks after her
  HEAD_W: 0.45,                  // m x SCALE: and the bone of its head this far (half its head's width)
  WAIT: 2.27,                   // m x SCALE (3.4 m at 1.5, 5.1 m at 2.25) from the line of its back: it does not walk, turn, lie down or get up while she is this near
  NEAR: 5,                       // m x SCALE (7.5 m at 1.5, 11.25 m at 2.25) from its body, snout to the root of the tail: "någon står nära mig"
  AT_BRIDGE: 16,                 // m x SCALE (24 m at 1.5, 36 m at 2.25) from the middle of the bridge: "någon kommer till bron"
  HINT: 10,                      // m x SCALE from the middle of the bridge: the first time she comes she is told where the program is
  RUNS: 4.6,                     // m/s: "någon springer"
  THINK_S: 0.35,                 // s between two readings of the program
  ROAR_S: 3.6,                   // s between two roars
  ROAR_LEN: 1.3,                 // s a roar lasts when it lies down (the head thrown up; standing it is the model's clip)
  LIE_S: 2.2,                    // s to lie down, and to get up again
  FACE_SLACK: 2,                 // m past the middle she must be before it turns to face her side
  BOX_MOVED: 0.3,                // m a part of its back goes before its footprint is laid again
  HER: 1.75,                     // m: what of it is lower than this over the ground is in her way
  LOOK: 0.95,                    // rad: as far as its head turns after her
  LOOK_R: 14,                    // m x SCALE: it looks at her within this
  RAISE: [0.3, 0.4, -0.6],       // rad the shoulders, the neck and the head are lifted when it lies awake (the head tipped back down, to look at her)
  REST: [0.1, 0.1, 0],           // rad they are lowered when it sleeps: its chin on the ground
  CURL: [0.2, 0.12],             // rad each joint of its tail is bent towards the water aside, standing and lying: out of the crown of the tree behind it, and round its trunk
  CURL_R: 8,                     // m from the places aside: its tail is bent within this
  REACH: 4.5,                    // m from a control box, in front of its screen: the program can be opened
  BOX_ROAD: 3.0,                 // m from the middle of the road: where the boxes stand, at its edge
  BOX_CLEAR: 0.8,                // m more than NEAR between its body and her anywhere she can open a box: the program is changed out of "nära"
  SCREEN: [1.8, 1.125],          // m: a box's screen
  SCREEN_HZ: 6,                  // pictures a second of the screens while she is near (the line that decides blinks)
  CABLE_R: 0.07,                 // m: the cables from the boxes to its ankle
  SHOW: 260,                     // m from the camera: further off it is not drawn
};

// The figure at SCALE 1, measured in Blender (blender/dinos.py 'vaktare'): the bones of its back
// from the head to the tail, how far its body reaches to the left and to the right of that line
// between each two as it lies (snout to Head, Head to Neck, ... Tail5 to the tip; the line is not
// in its middle, its arms lie forward beside its neck and its legs are folded beside the root of
// its tail), and how it lies: each point of that line as metres ahead of its middle and to its left.
const FIG = {
  SPINE: ['Head', 'Neck', 'Shoulders', 'Torso', 'Hips', 'Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5'],
  LEFT: [0.49, 0.49, 0.9, 0.84, 0.74, 0.77, 0.94, 0.86, 0.32, 0.17, 0.1],
  RIGHT: [0.49, 0.5, 1.24, 0.86, 1.26, 1.59, 1.61, 1.58, 0.35, 0.17, 0.1],
  LIE: [[4.28, 0.73], [2.87, 0.43], [2.38, 0.28], [1.85, 0.17], [0.97, 0.09], [0.38, -0.03], [-0.53, 0.25], [-1.53, 0.25], [-2.44, 0.25], [-3.66, 0.25], [-4.55, 0.25], [-5.14, 0.25]],
  TRUNK: 3,                      // from this point of the line (its shoulders) back it always lies on the ground when it lies; its neck and head may be lifted
  NEAR_TO: 7,                    // "nära" is counted as far as this point (Tail2): the thin end of its tail is not it
  NOSE: 4.3, TAIL: 5.15,         // standing: its snout and the tip of its tail from its middle
  STAND: [-0.3, 1.0],            // standing: its feet are between these, behind and ahead of its middle
  FOOT: 0.62,                    // half the side of a foot's print
  PRINT: [0.4, 0.62, 0.53],      // a foot's print, standing: half its width, half its length and how far its middle is ahead of the ankle (its toes;
                                 // the mesh near the ground measured standing aside at 2.25 is 0.37, 0.6 and 0.52; until 2026-12-20 the box was 0.62 by 0.81,
                                 // 1.7 times as wide as the foot, and stood out over the road and the quay's edge where the foot does not)
  WIDE: 1.2,                     // standing: its flank from its middle (lying: 1.2 to its left and 1.4 to its right)
  STRIDE: 3.254,                 // m/s over the ground of the walk clip at its own speed
  FEET: ['BackFootL', 'BackFootR'],
  LEGS: [['BackUpLegL', 'BackLowLegL', 'BackFootL'], ['BackUpLegR', 'BackLowLegR', 'BackFootR']],   // hip to knee, knee to ankle, the foot (a child of the root, not of the leg)
  SPHERE: [0, 2.4, -0.3, 7.6],   // what it is culled by: centre and radius, every clip inside
};

// How far it must lie askew for its body to close the narrow part from edge to edge: the least
// angle from the bridge's line at which its trunk and tail reach both edges, either way round.
// (scripts/vaktare_spel.mjs tries both edges and a zigzag from both ends.)
export function skewFor(S) {
  const need = VAKT.HALF - VAKT.EDGE, k = VAKT.LEAN;
  for (let deg = 0; deg <= 75; deg++) {
    const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
    let ok = true;
    for (const face of [-1, 1]) {
      let hi = -Infinity, lo = Infinity;   // how far across its body reaches within the narrow part
      for (let i = FIG.TRUNK; i < FIG.LIE.length - 1; i++) for (let q = 0; q <= 4; q++) {
        const f = q / 4, a = FIG.LIE[i], b = FIG.LIE[i + 1];
        const fw = (a[0] + (b[0] - a[0]) * f) * S, lf = (a[1] + (b[1] - a[1]) * f) * S;
        // ahead is (face c, face k s) along and across; its left is (face k s, -face c)
        for (const w of [lf + FIG.LEFT[i] * S, lf - FIG.RIGHT[i] * S]) {   // the edge of its body on either side
          const tt = face * (c * fw + k * s * w), nn = face * (k * s * fw - c * w);
          if (Math.abs(tt) < VAKT.NARROW) { hi = Math.max(hi, nn); lo = Math.min(lo, nn); }
        }
      }
      if (hi < need || lo > -need) ok = false;
    }
    if (ok) return Math.min(75, deg + 1) * DEG;
  }
  return 75 * DEG;
}

// Where everything is for a size: the post and how it lies there (face -1: head towards
// Skeppsholmen, 1: towards Kastellholmen; its body's line is the same, it turns round on it), the
// place aside, and the two boxes, each so far from wherever its body comes that she is not "nära"
// anywhere she can open it from.
export function layout(S = VAKT.SCALE) {
  const V = VAKT, k = V.LEAN, skew = skewFor(S), c = Math.cos(skew), s = Math.sin(skew);
  const L = { S, skew, post: at(V.POST_T, 0), postH: (face) => dirH(face * c, face * k * s) };
  // aside: on Kastellholmen's quay, in the middle of the strip between the road and the water and along it, its
  // feet on the quay and its head back towards Skeppsholmen, high over the water beside the bridge (its head would be
  // in the crown of the tree at 37 m the other way round). The bridge and the road are clear of all of it.
  L.sideT = V.QUAY_T + 0.5 + (FIG.STAND[1] + FIG.FOOT) * S;
  L.sideN = -Math.max((V.ROAD + V.QUAY_N) / 2, V.ROAD + V.SIDE_CLEAR + FIG.WIDE * S);
  L.side = at(L.sideT, L.sideN);
  L.sideH = dirH(-1, 0);
  // and where it lies down to sleep aside: further in on the same strip, so that its head is on the quay too (lying,
  // it is under the crown of that tree, its tail bent round the trunk)
  L.napT = V.QUAY_T + 0.5 + FIG.LIE[0][0] * S;
  L.nap = at(L.napT, L.sideN);
  // (on its way there and back it keeps to the bridge as far as the quay)
  L.via = at(V.QUAY_T + 0.5, -Math.min(6 * Math.tan(skew), 2.2));
  // its body as far as "nära" counts, wherever it comes to rest: lying either way round, and standing aside
  const body = [];
  for (const face of [-1, 1]) for (const [f, l] of FIG.LIE.slice(0, FIG.NEAR_TO + 1)) body.push([V.POST_T + S * face * (c * f + k * s * l), S * face * (k * s * f - c * l)]);
  for (const f of [FIG.NOSE, 2, 0, FIG.LIE[FIG.NEAR_TO][0]]) body.push([L.sideT - f * S, L.sideN]);
  const R = V.NEAR * S + V.BOX_CLEAR;
  // (and clear of where its tail sweeps as it turns round aside, or it would wait for her to leave the box before it
  // could do what she just wrote)
  const sweep = (FIG.TAIL + V.WAIT) * S + V.BOX_CLEAR;
  const free = (t, n) => body.every((b) => Math.hypot(b[0] - t, b[1] - n) >= R) && [L.sideT, L.napT].every((tt) => Math.hypot(tt - t, L.sideN - n) >= sweep);
  // a box at tb along, on the side n0, looking along (nt, nn): is she clear of "nära" everywhere in front of it within reach
  const clear = (tb, n0, nt, nn) => {
    if (!free(tb, n0)) return false;
    for (let a = -90; a <= 90; a += 15) {
      const ca = Math.cos(a * DEG), sa = Math.sin(a * DEG);
      if (!free(tb + V.REACH * (nt * ca - nn * sa), n0 + V.REACH * (nt * sa + nn * ca))) return false;
    }
    return true;
  };
  // the boxes: at the road's edge to her left as she comes, their screens towards her. The program comes up on the
  // left of the picture and she turns a little to the left as it does, so the box is behind it and the animal is
  // seen whole beside it.
  L.boxes = [];
  for (const end of [-1, 1]) {
    const n0 = end * V.BOX_ROAD, nt = end * 0.94, nn = -end * 0.34;
    let tb = end < 0 ? 4 : V.QUAY_T + 3;
    for (let i = 0; i < 400 && !clear(tb, n0, nt, nn); i++) tb += end * 0.25;
    const p = at(tb, n0), her = at(tb + nt * 1.6, n0 + nn * 1.6);
    L.boxes.push({
      x: p.x, z: p.z, t: tb, n: n0, h: dirH(nt, nn), her: { x: her.x, z: her.z, h: dirH(-nt, -nn) },
      // its cable: along the road's edge to the bridge, and from there to the animal
      lane: end < 0 ? [at(tb + 2.5, n0), at(V.POST_T - 5.5, n0 * 0.95)] : [at(tb - 2.5, n0), at(V.QUAY_T + 5, n0 * 0.95)],
      far: end < 0 ? at(V.QUAY_T + 0.3, n0 * 0.95) : null,
    });
  }
  L.wait = V.WAIT * S; L.near = V.NEAR * S; L.atBridge = V.AT_BRIDGE * S; L.hint = V.HINT * S; L.turn = V.TURN / S;
  return L;
}

// What the guardian can sense and do: the words of its program.
export const VOCAB = {
  title: 'Väktaren',
  help: 'Väktaren gör som programmet säger. Tryck på en ruta för att ändra den. Den översta raden som stämmer bestämmer.',
  max: 5,
  sense: {
    nara: { label: 'någon står nära mig', test: (s) => s.near },
    bron: { label: 'någon kommer till bron', test: (s) => s.bridge },
    springer: { label: 'någon springer', test: (s) => s.runs },
    ingen: { label: 'ingen är här', test: (s) => !s.bridge && !s.near },
    alltid: { label: 'alltid', test: () => true },
    aldrig: { label: 'aldrig', test: () => false },
  },
  act: {
    hindra: { label: 'ställ dig i vägen' },
    flytta: { label: 'kliv åt sidan' },
    ryt: { label: 'ryt' },
    sov: { label: 'lägg dig och sov' },
    dansa: { label: 'dansa' },
    vakta: { label: 'stå still' },
  },
  start: [{ if: 'nara', do: 'ryt' }, { if: 'bron', do: 'hindra' }, { if: 'ingen', do: 'sov' }],
};

let _gltf = null;
function loadModel() { if (!_gltf) _gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/vaktare.glb'); return _gltf; }
const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _lat = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const _t = new THREE.Vector3(), _h = new THREE.Vector3(), _k = new THREE.Vector3(), _a = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const _kn = new THREE.Vector3(), _an = new THREE.Vector3(), _u1 = new THREE.Vector3(), _u2 = new THREE.Vector3(), _al = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const TOPPED = ['Shoulders', 'Neck', 'Head', 'Tail1', 'Tail2', 'Tail3', 'Tail4'];   // the bones that are turned on top of the clips
// a bone turned by an angle about an axis of the world, where it sits (its parents' frames as they are now)
function turnBone(bone, axis, angle) {
  if (!bone || !angle) return;
  bone.parent.getWorldQuaternion(_qp);
  _q.setFromAxisAngle(axis, angle);
  bone.quaternion.premultiply(_qp).premultiply(_q).premultiply(_qp.invert());
}
// a bone turned in the world so that the direction `from` (world, from where it sits) becomes `to`
function aimBone(bone, from, to) {
  _q.setFromUnitVectors(from, to);
  bone.parent.getWorldQuaternion(_qp);
  bone.quaternion.premultiply(_qp).premultiply(_q).premultiply(_qp.invert());
}
// a point turned about the up axis through (cx, cz) by a turn of the model's yaw
function spinAbout(p, cx, cz, a) {
  const c = Math.cos(a), s = Math.sin(a), x = p.x - cx, z = p.z - cz;
  p.x = cx + x * c + z * s; p.z = cz - x * s + z * c;
  return p;
}

// the guardian there is now (one at a time, on Skeppsholmen), for what is placed round it: Flaggkuppen's march
// (sido/quests/flaggkuppen.js) goes no further than its body. null when there is none (?vaktare=0, another area)
let live = null;
export const guardianNow = () => (live && !live.gone && live.ready ? live : null);

export class Vaktare {
  constructor(c) {
    this.c = c;
    live = this;
    this.gone = false;
    this.ready = false;
    this.S = c.scale > 0 ? c.scale : VAKT.SCALE;
    this.L = layout(this.S);
    this.group = new THREE.Group();
    this.group.name = 'vaktare';
    c.scene.add(this.group);
    this.things = c.level && c.level.nav ? thingsOf(c.level.nav) : null;
    this.program = normalise(this._saved(), VOCAB);
    // where it is and what it does: asleep in the way, its head towards Skeppsholmen, or as her program last left it
    this.where = 'post'; this.mood = 'sov'; this.face = -1;
    this.pos = { x: this.L.post.x, z: this.L.post.z }; this.heading = this.L.postH(-1);
    this.path = []; this.reverse = false; this.moving = false; this.waiting = false;
    this.line = null; this.thinkT = 0; this.roarT = 0; this.roarLeft = 0; this.burst = 0;
    this.lift = 0; this.look = 0; this.nod = 0; this.wag = 0; this.curl = 0; this.clock = 0;
    this.sense = { near: false, bridge: false, runs: false };
    this.hx = null; this.hz = null; this.hv = 0;
    this.boxIds = null; this.laid = null;
    this.editing = false; this.hinted = false; this.target = null;
    this.ik = { on: false, w: 0 }; this.feetDown = true; this.lastYaw = null; this.turning = false;
    this._decide(true);
    if (this.where === 'side') { const p = this.mood === 'sov' ? this.L.nap : this.L.side; this.pos = { x: p.x, z: p.z }; this.heading = this.L.sideH; }
    this.down = this.where === 'post' || this.mood === 'sov';
    this.lain = this.down ? 1 : 0;   // how far it has lain down: 0 it stands, 1 it lies
    this.w = { idle: this.down ? 0 : 1, walk: 0, attack: 0, jump: 0, sleep: this.down ? 1 : 0 };
    this.deep = FIG.LIE.map(() => 0.5);
    this.chain = this._restChain();
    this.feet = [];
    this._lay(true);
    this._boxes();
    this.editor = new Editor({ vocab: VOCAB, get: () => this.program, set: (p) => this.setProgram(p), line: () => this.line, close: () => this.close() });
    this._prompt();
    loadModel().then((g) => { if (!this.gone) this._build(g); }).catch((e) => console.warn('väktaren', e));
  }

  _saved() { const p = this.c.saves && this.c.saves.current; return p && p.kod ? p.kod.vaktare : null; }

  _build(gltf) {
    const m = skClone(gltf.scene);
    m.name = 'vaktare_figur';
    m.scale.setScalar(this.S);
    this.bones = {};
    m.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh) {
        o.castShadow = true; o.userData.noCollide = true;
        // (the light of the surroundings, as on the game's other figures: it is red in the evening too)
        if (this.c.env) for (const mat of Array.isArray(o.material) ? o.material : [o.material]) { mat.envMap = this.c.env; mat.envMapIntensity = /eye/i.test(mat.name) ? 1.2 : 0.35; mat.needsUpdate = true; }
        // (a sphere of its own, round every clip: it is not drawn when the camera looks away from the bridge)
        if (o.isSkinnedMesh) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(FIG.SPHERE[0], FIG.SPHERE[1], FIG.SPHERE[2]), FIG.SPHERE[3]); this.skin = o; } else o.frustumCulled = false;
      }
    });
    this.model = m;
    this.group.add(m);
    this._measure();
    this.mixer = new THREE.AnimationMixer(m);
    this.act = {};
    for (const n of ['idle', 'walk', 'attack', 'jump', 'sleep']) {
      const clip = gltf.animations.find((a) => a.name === n);
      if (!clip) continue;
      const a = this.mixer.clipAction(clip);
      if (n === 'attack') a.setLoop(THREE.LoopOnce, 1);
      a.play(); a.setEffectiveWeight(this.w[n]);
      // (lying down is this clip played to its end and getting up the same played back: its time is set by hand)
      if (n === 'sleep') { a.setLoop(THREE.LoopOnce, 1); a.paused = true; a.time = this.lain * clip.duration; }
      this.act[n] = a;
    }
    // where in the walk clip its feet stand nearest to where they stand in the idle clip: it starts walking from there,
    // so that its feet do not slide from the one to the other as it sets off (the feet are children of the root, so
    // their tracks are where they are)
    this.walkFrom = 0;
    const clip = (n) => gltf.animations.find((a) => a.name === n), walk = clip('walk'), idle = clip('idle');
    const tracks = walk && idle ? FIG.FEET.map((n) => [walk, idle].map((c) => c.tracks.find((t) => t.name === n + '.position'))) : [];
    if (tracks.length && tracks.every((p) => p[0] && p[1])) {
      const at = tracks.map(([w, i]) => [w.createInterpolant(), i.createInterpolant().evaluate(0).slice()]);
      let best = Infinity;
      for (let s = 0; s < 64; s++) {
        const time = walk.duration * s / 64;
        let e = 0;
        for (const [w, i] of at) { const p = w.evaluate(time); e += Math.hypot(p[0] - i[0], p[1] - i[1], p[2] - i[2]); }
        if (e < best) { best = e; this.walkFrom = time; }
      }
    }
    this.feet = FIG.FEET.map(() => ({ x: this.pos.x, y: 0, z: this.pos.z }));
    // its hind legs, for turning on the spot (_legs): each bone with the clip's turn and the one written over it
    const rec = (bone) => ({ bone, bq: new THREE.Quaternion(), mq: new THREE.Quaternion(2, 0, 0, 0), bp: new THREE.Vector3(), mp: new THREE.Vector3(NaN, 0, 0) });
    if (FIG.LEGS.every((l) => l.every((n) => this.bones[n]))) {
      this.legs = FIG.LEGS.map(([up, low, foot]) => ({ up: this.bones[up], low: this.bones[low], foot: this.bones[foot], home: new THREE.Vector3(), planted: new THREE.Vector3(), to: new THREE.Vector3(), yaw: 0, swing: null, rest: 1 }));
      this.legBones = this.legs.flatMap((l) => [rec(l.up), rec(l.low), rec(l.foot)]);
    }
    this._place();
    this.mixer.update(0);
    this.model.updateMatrixWorld(true);
    this._chain();
    this._lay(true);
    this.ready = true;
  }
  // The model as it was bound: the tip of its snout and of its tail, each in its bone's own frame, and how far under
  // each bone of its back its body reaches (what its underside is, wherever the bone is lifted to).
  _measure() {
    const sk = this.skin, B = this.bones;
    this.noseAt = new THREE.Vector3(); this.tipAt = new THREE.Vector3();
    if (!sk || !B.Head || !B.Tail5) return;
    const bones = sk.skeleton.bones, inv = sk.skeleton.boneInverses, g = sk.geometry;
    const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    const far = new THREE.Vector3(), near = new THREE.Vector3(), q = new THREE.Vector3(), low = new Map();
    let zMax = -Infinity, zMin = Infinity;
    for (let i = 0; i < P.count; i++) {
      q.fromBufferAttribute(P, i).applyMatrix4(sk.bindMatrix);   // (the model looks along its own +z, y is up)
      if (q.z > zMax) { zMax = q.z; far.copy(q); }
      if (q.z < zMin) { zMin = q.z; near.copy(q); }
      let j = 0, w = -1;
      for (let n = 0; n < 4; n++) { const ww = SW.getComponent(i, n); if (ww > w) { w = ww; j = SI.getComponent(i, n); } }
      const l = low.get(j);
      if (l === undefined || q.y < l) low.set(j, q.y);
    }
    const m = new THREE.Matrix4();
    const of = (name) => { const n = bones.indexOf(B[name]); return n < 0 ? null : { n, y: m.copy(inv[n]).invert().elements[13] }; };
    const ih = of('Head'), it = of('Tail5');
    if (ih) this.noseAt.copy(far).applyMatrix4(inv[ih.n]);
    if (it) this.tipAt.copy(near).applyMatrix4(inv[it.n]);
    const deep = FIG.SPINE.map((name) => { const b = of(name); return b && low.has(b.n) ? Math.max(0.1, b.y - low.get(b.n)) : 0.5; });
    this.deep = [deep[0] * 0.7, ...deep, deep[deep.length - 1]];
  }

  // ---------------------------------------------------------------- the control boxes and their cables
  _boxes() {
    this.screens = [];
    this.cables = [];
    const body = new THREE.MeshStandardMaterial({ color: 0x2c3a35, roughness: 0.6, metalness: 0.35 });
    const post = new THREE.MeshStandardMaterial({ color: 0x1a211e, roughness: 0.7, metalness: 0.4 });
    const [sw, sh] = VAKT.SCREEN;
    const ground = (x, z) => (this.c.lift ? this.c.lift(x, z) : 0);
    // the cables' light: a dash that runs along them from the box to the animal
    const dash = document.createElement('canvas'); dash.width = 64; dash.height = 4;
    const dc = dash.getContext('2d'); dc.fillStyle = '#000'; dc.fillRect(0, 0, 64, 4);
    const gr = dc.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#000'); gr.addColorStop(0.8, '#9dffbf'); gr.addColorStop(1, '#000');
    dc.fillStyle = gr; dc.fillRect(0, 0, 64, 4);
    this.dashTex = new THREE.CanvasTexture(dash); this.dashTex.wrapS = THREE.RepeatWrapping; this.dashTex.colorSpace = THREE.SRGBColorSpace;
    this.cableMat = new THREE.MeshStandardMaterial({ color: 0x151a18, roughness: 0.85, metalness: 0.1, emissive: 0xffffff, emissiveMap: this.dashTex, emissiveIntensity: 1.6 });
    for (const [i, b] of this.L.boxes.entries()) {
      const g = new THREE.Group();
      g.name = 'vaktare_box_' + i;
      g.position.set(b.x, ground(b.x, b.z), b.z);
      g.rotation.y = yawOfHeading(b.h);
      const tilt = -0.2, cy = 0.85 + sh / 2;
      const legs = [-1, 1].map((q) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, cy, 0.12), post); l.position.set(q * (sw / 2 - 0.2), cy / 2, -0.06); return l; });
      const foot = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.1, 0.1, 0.5), post); foot.position.set(0, 0.05, -0.06);
      const head = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.14, sh + 0.14, 0.16), body); head.position.set(0, cy, 0); head.rotation.x = tilt;
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 640;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      // (the plane looks along the box's own +z, which is the way she comes from)
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      scr.position.set(0, cy + 0.085 * Math.sin(-tilt), 0.085 * Math.cos(tilt)); scr.rotation.x = tilt;
      for (const o of [...legs, foot, head]) o.castShadow = true;
      g.add(...legs, foot, head, scr);
      this.group.add(g);
      if (this.things) b.thing = this.things.addBox({ x: b.x, z: b.z, hw: sw / 2 + 0.07, hd: 0.26, rot: g.rotation.y }, { owner: 'vaktare:box' + i });
      this.screens.push({ cv, tex });
      // its cable: out behind the box, along the road's edge and on to the animal's ankle
      const n = 64, ring = 6, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * ring * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n + 1) * ring * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((n + 1) * ring * 2), 2));
      const idx = [];
      for (let q = 0; q < n; q++) for (let r = 0; r < ring; r++) { const a = q * ring + r, b2 = q * ring + (r + 1) % ring, c2 = a + ring, d = b2 + ring; idx.push(a, c2, b2, b2, c2, d); }
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, this.cableMat);
      mesh.name = 'vaktare_kabel_' + i; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.noCollide = true;
      this.group.add(mesh);
      const bx = b.x - Math.sin(b.h) * 0.35, bz = b.z + Math.cos(b.h) * 0.35;   // behind the screen
      const from = [new THREE.Vector3(bx, ground(bx, bz) + 0.7, bz), ...b.lane.map((p) => new THREE.Vector3(p.x, ground(p.x, p.z) + VAKT.CABLE_R, p.z))];
      this.cables.push({ mesh, n, ring, from, far: b.far ? new THREE.Vector3(b.far.x, ground(b.far.x, b.far.z) + VAKT.CABLE_R, b.far.z) : null, to: null });
    }
    this._draw();
  }
  // the program on the boxes' screens, as it is right now: the line that decides large and lit, the others small
  _draw(lit = 1) {
    const rules = this.program.rules;
    for (const s of this.screens) {
      const d = s.cv.getContext('2d'), W = 1024, H = 640;
      d.fillStyle = '#0a1c14'; d.fillRect(0, 0, W, H);
      d.fillStyle = '#7fdc9c'; d.font = '800 50px ui-monospace, Menlo, monospace'; d.textBaseline = 'middle'; d.fillText('VÄKTAREN', 30, 50);
      d.fillStyle = '#3f7a59'; d.font = '600 30px ui-monospace, Menlo, monospace'; d.fillText('program', 330, 54);
      const big = 180, small = Math.min(64, (H - 100 - (this.line == null ? 0 : big)) / Math.max(1, rules.length - (this.line == null ? 0 : 1)));
      let y = 96;
      rules.forEach((r, i) => {
        if (i === this.line) {
          d.fillStyle = lit ? '#1f5a3e' : '#143626'; d.fillRect(12, y, W - 24, big - 10);
          d.fillStyle = lit ? '#ffd36a' : '#8a7335'; d.fillRect(12, y, 14, big - 10);
          d.font = '800 58px ui-monospace, Menlo, monospace';
          d.fillStyle = '#ffffff'; d.fillText(`${i + 1} om ${VOCAB.sense[r.if].label}`, 42, y + 48);
          d.fillStyle = lit ? '#ffe28a' : '#d9bd68'; d.fillText(`  gör ${VOCAB.act[r.do].label}`, 42, y + 122);
          y += big;
        } else {
          d.font = `600 ${Math.round(Math.min(31, small * 0.56))}px ui-monospace, Menlo, monospace`;
          d.fillStyle = '#9fd3b2'; d.fillText(`${i + 1} om ${VOCAB.sense[r.if].label}`, 42, y + small / 2);
          const w = d.measureText(`${i + 1} om ${VOCAB.sense[r.if].label}  `).width;
          d.fillStyle = '#cdb46a'; d.fillText(`gör ${VOCAB.act[r.do].label}`, 42 + w, y + small / 2);
          y += small;
        }
      });
      s.tex.needsUpdate = true;
    }
    this.litShown = lit;
  }
  // the line that decides blinks in the pace of what it does; the cables' light runs to it
  _signal(dt, camera) {
    this.clock += dt;
    const pace = this.shown === 'ryt' ? 0.28 : this.shown === 'walk' || this.shown === 'turn' ? 0.45 : this.shown === 'dansa' ? 0.36 : this.shown === 'sov' ? 1.6 : 0.8;
    const lit = (this.clock % (2 * pace)) < pace || this.line == null ? 1 : 0;
    this.drawT = (this.drawT || 0) - dt;
    if (lit !== this.litShown && this.drawT <= 0 && camera && this.L.boxes.some((b) => d2(camera.position.x, camera.position.z, b.x, b.z) < 70)) { this.drawT = 1 / VAKT.SCREEN_HZ; this._draw(lit); }
    if (this.dashTex) this.dashTex.offset.x -= dt * (this.shown === 'sov' ? 0.15 : this.shown === 'ryt' ? 1.4 : 0.6);
  }
  // a cable laid again from its box to where the ankle is now
  _cable(cb) {
    const ankle = this.bones && this.bones[FIG.FEET[0]];
    let tx = this.pos.x, tz = this.pos.z, ty = 0.15;
    if (ankle) { const e = ankle.matrixWorld.elements; tx = e[12]; ty = Math.max(0.15, e[13]); tz = e[14]; }
    if (cb.to && d2(cb.to.x, cb.to.z, tx, tz) < 0.15 && Math.abs(cb.to.y - ty) < 0.1) return;
    cb.to = new THREE.Vector3(tx, ty, tz);
    const pts = cb.from.slice();
    if (cb.far && along(tx, tz) > VAKT.QUAY_T) pts.push(cb.far);
    // (a point of the way that the ankle is at is left out, so that the cable does not double back)
    const last = pts[pts.length - 1];
    if (pts.length > 2 && d2(last.x, last.z, tx, tz) < 2.5) pts.pop();
    pts.push(cb.to);
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const g = cb.mesh.geometry, P = g.attributes.position, Nn = g.attributes.normal, T = g.attributes.uv, r = VAKT.CABLE_R;
    const p = new THREE.Vector3(), t = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
    const total = curve.getLength();
    for (let q = 0; q <= cb.n; q++) {
      const f = q / cb.n;
      curve.getPointAt(f, p); curve.getTangentAt(f, t);
      side.crossVectors(t, _up).normalize(); up.crossVectors(side, t);
      for (let a = 0; a < cb.ring; a++) {
        const an = a / cb.ring * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an), i = q * cb.ring + a;
        const nx = side.x * ca + up.x * sa, ny = side.y * ca + up.y * sa, nz = side.z * ca + up.z * sa;
        P.setXYZ(i, p.x + nx * r, p.y + ny * r, p.z + nz * r); Nn.setXYZ(i, nx, ny, nz); T.setXY(i, f * total / 2.5, a / cb.ring);
      }
    }
    P.needsUpdate = Nn.needsUpdate = T.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the program
  setProgram(p, save = true) {
    this.program = normalise(p, VOCAB);
    this.thinkT = 0;
    this._decide();
    this._draw();
    if (save && this.c.saves && this.c.saves.update) this.c.saves.update((q) => { q.kod = { ...(q.kod || {}), vaktare: this.program }; });
    if (this.c.log) this.c.log({ type: 'game', name: 'vaktare_program', program: text(this.program, VOCAB), open: this.passable });
  }
  // the program read once: which line decides, and what that makes it do
  _decide(first = false) {
    const hit = decide(this.program, VOCAB, this.sense);
    const was = this.line;
    this.line = hit ? hit.line : null;
    if (hit) {
      if (hit.do === 'hindra') { this.where = 'post'; this.mood = 'vakta'; }
      else if (hit.do === 'flytta') { this.where = 'side'; this.mood = 'vakta'; }
      else this.mood = hit.do;
    }
    if (!first && was !== this.line && this.screens) this._draw();
  }
  // nothing of it is over the bridge or the road: it is aside, at rest or on its way between where it stands and where it sleeps there
  get passable() {
    if (this.where !== 'side') return false;
    const L = this.L, t = along(this.pos.x, this.pos.z);
    return Math.abs(across(this.pos.x, this.pos.z) - L.sideN) < 1 && t > L.sideT - 1 && t < L.napT + 1 && (!this.moving || t > L.sideT + 0.5);
  }

  // ---------------------------------------------------------------- the frame
  update(dt, t, camera) {
    const h = this.c.hero && this.c.hero();
    const playing = !this.c.phase || this.c.phase() === 'play';   // (not while its own screen is up)
    const L = this.L;
    if (h && h.pos) {
      if (this.hx != null && dt > 0) this.hv = damp(this.hv, d2(h.pos.x, h.pos.z, this.hx, this.hz) / dt, 6, dt);
      this.hx = h.pos.x; this.hz = h.pos.z;
      this.heroDist = this._bodyDist(h.pos.x, h.pos.z, this.chain.length - 1);
      this.sense = { near: this._bodyDist(h.pos.x, h.pos.z, FIG.NEAR_TO) < L.near, bridge: d2(h.pos.x, h.pos.z, L.post.x, L.post.z) < L.atBridge, runs: this.hv > VAKT.RUNS };
    }
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = VAKT.THINK_S; this._decide(); }
    if (this.ready) this._body(dt, camera, h);
    this._signal(dt, camera);
    this._showPrompt(camera, h, playing);
    if (this.editing) this.editor.frame();
    // the first time she comes while it is in the way: where its program is
    if (!this.hinted && playing && h && h.pos && this.where === 'post' && (d2(h.pos.x, h.pos.z, L.post.x, L.post.z) < L.hint || L.boxes.some((b) => d2(h.pos.x, h.pos.z, b.x, b.z) < 7))) {
      this.hinted = true;
      if (this.c.toast) this.c.toast('Väktaren släpper inte förbi dig. Dess program står i styrlådan vid bron.');
    }
  }

  // the line of its back, snout to tail, before the model is there: as it lies, along its heading
  _restChain() {
    const fx = Math.sin(this.heading), fz = -Math.cos(this.heading), S = this.S, y = this.down ? 0 : 99;
    return FIG.LIE.map(([f, l]) => ({ x: this.pos.x + (fx * f + fz * l) * S, y, z: this.pos.z + (fz * f - fx * l) * S }));
  }
  // where all of it is over the ground right now, high or low: a capsule round each piece of its back line, from
  // the snout to the tip of the tail, as wide as the body is there on its wider side, and standing a circle round
  // each foot as long as the foot; and the two ends of that line. (Not _parts(): those are only what is low enough
  // to stop her, and a lifted neck is not among them.)
  footprint() {
    const c = this.chain, S = this.S, segs = [];
    for (let i = 0; i < c.length - 1; i++) segs.push({ ax: c[i].x, az: c[i].z, bx: c[i + 1].x, bz: c[i + 1].z, r: Math.max(FIG.LEFT[i], FIG.RIGHT[i]) * S });
    if (this.lain < 0.5) for (const f of this.feet) segs.push({ ax: f.x, az: f.z, bx: f.x, bz: f.z, r: (FIG.PRINT[1] + FIG.PRINT[2]) * S });
    const e = c.length - 1;
    return { segs, snout: { x: c[0].x, z: c[0].z }, tip: { x: c[e].x, z: c[e].z } };
  }
  // the same from the bones, as it stands or lies right now, and its feet
  _chain() {
    const B = this.bones, c = this.chain;
    if (!B || !B.Head) return;
    _v.copy(this.noseAt).applyMatrix4(B.Head.matrixWorld); c[0].x = _v.x; c[0].y = _v.y; c[0].z = _v.z;
    FIG.SPINE.forEach((n, i) => { const e = B[n].matrixWorld.elements; c[i + 1].x = e[12]; c[i + 1].y = e[13]; c[i + 1].z = e[14]; });
    _v.copy(this.tipAt).applyMatrix4(B.Tail5.matrixWorld); const l = c[c.length - 1]; l.x = _v.x; l.y = _v.y; l.z = _v.z;
    FIG.FEET.forEach((n, i) => { const b = B[n]; if (!b) return; const e = b.matrixWorld.elements; this.feet[i].x = e[12]; this.feet[i].y = e[13]; this.feet[i].z = e[14]; });
  }
  // how far a point is from the line of its back in plan, as far along it as the point `to`
  _bodyDist(x, z, to) {
    const c = this.chain;
    let best = Infinity;
    for (let i = 0; i < to; i++) {
      const a = c[i], b = c[i + 1], abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz || 1e-9;
      const f = clamp(((x - a.x) * abx + (z - a.z) * abz) / l2, 0, 1);
      best = Math.min(best, d2(x, z, a.x + abx * f, a.z + abz * f));
    }
    return best;
  }
  // A trip to a place: by way of VIA between the bridge and the quay, and forwards or backwards, whichever turns it
  // the least on the way. So it backs off the bridge with its head still towards her, and its large turns are made
  // on the quay, not on the bridge.
  _route(goal, goalH) {
    const L = this.L, onBridge = along(this.pos.x, this.pos.z) < VAKT.QUAY_T + 0.4;
    const pts = (goal === L.post) !== onBridge && d2(this.pos.x, this.pos.z, L.via.x, L.via.z) > 0.5 ? [L.via, goal] : [goal];
    let fwd = 0, back = 0, h = this.heading, from = this.pos;
    for (const p of pts) {
      const dir = headingOf(p.x - from.x, p.z - from.z);
      fwd += Math.abs(wrap(dir - h)); back += Math.abs(wrap(dir - h + (from === this.pos ? Math.PI : 0)));
      h = dir; from = p;
    }
    fwd += Math.abs(wrap(goalH - h)); back += Math.abs(wrap(goalH - h - Math.PI));
    this.path = pts;
    this.reverse = back < fwd;
  }

  _body(dt, camera, hero) {
    const V = VAKT, L = this.L, post = this.where === 'post';
    // at the post its head is towards the side she is on (it does not turn round in its sleep)
    if (post && hero && hero.pos && this.mood !== 'sov') {
      const t = along(hero.pos.x, hero.pos.z) - V.POST_T;
      if (Math.abs(t) > V.FACE_SLACK) this.face = t < 0 ? -1 : 1;
    }
    const goal = post ? L.post : this.mood === 'sov' ? L.nap : L.side, goalH = post ? L.postH(this.face) : L.sideH;
    const off = d2(this.pos.x, this.pos.z, goal.x, goal.z) > 0.05;
    const turned = Math.abs(wrap(goalH - this.heading)) > 0.02;
    const wants = off || turned;
    // On the bridge it lies down, whatever it does there: its body is what closes the way. Aside it lies only to sleep.
    // While she is by its body it stays as it is: it does not get up, lie down, walk or turn.
    const close = this.heroDist != null && this.heroDist < L.wait;
    const wantDown = !wants && (post || this.mood === 'sov');
    // (it lies down only with both feet under it)
    if (!close && (this.feetDown || !wantDown)) this.down = wantDown;
    this.waiting = close && (wants || this.down !== wantDown);
    const lying = this.down;
    this.lain = clamp(this.lain + (lying ? dt : -dt) / V.LIE_S, 0, 1);
    if (this.act.sleep) this.act.sleep.time = this.lain * this.act.sleep.getClip().duration;
    // On its way it walks only when it is turned nearly the right way and its feet are under it. Otherwise it turns on
    // the spot: it stands, and its feet step round under it (_legs); the walk clip played without going anywhere was
    // its legs walking on the spot.
    let walking = false, turning = false, pace = 0;   // (the walk clip stands still when it does not walk)
    if (wants && !close && !lying && this.lain <= 0) {
      if (off && (!this.path.length || this.path[this.path.length - 1] !== goal)) this._route(goal, goalH);
      if (!off) this.path.length = 0;
      let wantH = goalH, dist = 0;
      const p = this.path[0];
      if (p) {
        dist = d2(this.pos.x, this.pos.z, p.x, p.z);
        if (dist < 0.05) { this.path.shift(); this.pos.x = p.x; this.pos.z = p.z; dist = 0; } else wantH = wrap(headingOf(p.x - this.pos.x, p.z - this.pos.z) + (this.reverse ? Math.PI : 0));
      }
      const dh = wrap(wantH - this.heading);
      if (dist > 0 && Math.abs(dh) < 0.15 && this.feetDown) {
        this.heading = wrap(this.heading + clamp(dh, -L.turn * dt, L.turn * dt));
        const v = (this.reverse ? V.BACK : V.WALK) * this.S, go = Math.min(v * dt, dist);
        this.pos.x += (p.x - this.pos.x) / dist * go; this.pos.z += (p.z - this.pos.z) / dist * go;
        pace = (this.reverse ? -1 : 1) * v / (FIG.STRIDE * this.S);
        walking = true;
      } else if (Math.abs(dh) > 1e-4) {
        this.heading = wrap(this.heading + clamp(dh, -L.turn * dt, L.turn * dt));
        turning = true;
      }
    }
    this.moving = wants;
    this.turning = turning;
    // what it shows: on its way it walks or turns; there, it does what the line says (it does not dance beside her)
    const mood = walking ? 'walk' : turning ? 'turn' : !lying && (wants || wantDown || (close && this.mood === 'dansa')) ? 'vakta' : this.mood;
    const want = { idle: 0, walk: 0, attack: 0, jump: 0, sleep: 0 };
    if (lying || this.lain > 0) want.sleep = 1;     // (down, or on its way up or down)
    else if (mood === 'walk') want.walk = 1;
    else if (mood === 'dansa') want.jump = 1;
    else want.idle = 1;
    if (this.act.walk) {
      this.act.walk.timeScale = pace;
      if (walking && this.w.walk < 0.05) this.act.walk.time = this.walkFrom;   // (it sets off with its feet where they stand)
    }
    // a roar now and then, and its sound: lying it throws its head up, standing it is the model's clip
    this.roarT -= dt;
    if (mood === 'ryt' && this.roarT <= 0 && (lying ? this.lain >= 1 : this.lain <= 0)) {
      this.roarT = V.ROAR_S;
      if (lying) this.burst = V.ROAR_LEN;
      else if (this.act.attack) { this.act.attack.reset(); this.act.attack.play(); this.roarLeft = this.act.attack.getClip().duration; }
      // (a larger animal has a deeper voice)
      if (this.c.sound) this.c.sound.play('trex_roar', { x: this.chain[0].x, y: Math.max(2, this.chain[0].y), z: this.chain[0].z }, { gain: 0.9, rate: clamp(Math.sqrt(1.5 / this.S), 0.75, 1) });
    }
    if (this.roarLeft > 0) { this.roarLeft -= dt; if (mood === 'ryt' && !lying) { want.attack = 1; want.idle = 0; } }
    if (this.burst > 0) this.burst -= dt;
    for (const q of Object.keys(want)) {
      this.w[q] = damp(this.w[q], want[q], 8, dt);   // (one pace for all, so that they always add up to one)
      if (this.act[q]) this.act[q].setEffectiveWeight(this.w[q]);
    }
    this.shown = mood;
    this.lying = lying;
    const far = camera && d2(camera.position.x, camera.position.z, this.pos.x, this.pos.z) > V.SHOW;
    this.model.visible = !far;
    this._place();
    if (!far) {
      this.mixer.update(dt);
      this._legsBack();
      this._head(dt, hero, mood, lying);
      this.model.updateMatrixWorld(true);
      this.feetDown = this._legs(dt, turning);
      this._chain();
      for (const cb of this.cables) this._cable(cb);
    } else { this.ik.on = false; this.ik.w = 0; this.feetDown = true; }
    this._lay(false);
  }

  // ---------------------------------------------------------------- its feet when it turns on the spot
  // While it turns on the spot its feet stay where they are on the ground and its body turns over them; a foot that has
  // come too far from where the clip would have it is lifted and put down there, one foot at a time, and when it has
  // turned they are put where the clip has them before it walks or lies down. Each leg's two bones are solved to its
  // foot (as bronto.js does). Returns whether its feet are under it as the clip has them (nothing written over the clip).
  _legsBack() {
    // (the mixer writes a bone only when the clip's value has changed: what was written over it is taken off first)
    if (!this.legBones) return;
    for (const r of this.legBones) {
      if (r.bone.quaternion.equals(r.mq)) r.bone.quaternion.copy(r.bq); else r.bq.copy(r.bone.quaternion);
      if (r.bone.position.equals(r.mp)) r.bone.position.copy(r.bp); else r.bp.copy(r.bone.position);
    }
  }
  _legs(dt, turning) {
    const I = this.ik, V = VAKT, S = this.S, yaw = yawOfHeading(this.heading);
    const spin = this.lastYaw == null || dt <= 0 ? 0 : wrap(yaw - this.lastYaw) / dt;   // rad/s its body turns
    this.lastYaw = yaw;
    if (!this.legs) return true;
    for (const L of this.legs) L.home.setFromMatrixPosition(L.foot.matrixWorld);
    if (!I.on) {
      if (!turning) return true;
      I.on = true; I.w = 1;   // (held from the first frame: they are where the clip has them now)
      for (const L of this.legs) { L.planted.copy(L.home); L.yaw = yaw; L.swing = null; L.rest = 1; }
    }
    // the steps: the foot that is furthest from its place goes first, and never both at once
    const lim = (turning ? V.STEP : V.SETTLE) * S;
    const off = (L) => Math.hypot(L.planted.x - L.home.x, L.planted.z - L.home.z) + Math.abs(wrap(L.yaw - yaw)) * S * 0.5;
    let settled = true;
    const order = this.legs[0].swing || off(this.legs[0]) >= off(this.legs[1]) ? [0, 1] : [1, 0];
    for (const i of order) {
      const L = this.legs[i], other = this.legs[1 - i];
      if (!L.swing) {
        L.rest += dt;
        if (off(L) > lim) {
          settled = false;
          if (!other.swing && other.rest > 0.08) L.swing = { k: 0, from: L.planted.clone(), yawFrom: L.yaw };
        }
      }
      if (L.swing) {
        settled = false;
        const sw = L.swing;
        sw.k = Math.min(1, sw.k + dt / V.STEP_S);
        // where it comes down: where the clip will have it then, and a little on, as the body goes on turning
        const ahead = turning ? spin * V.STEP_S * (1.5 - sw.k) : 0;
        spinAbout(L.to.copy(L.home), this.pos.x, this.pos.z, ahead);
        const e = sw.k * sw.k * (3 - 2 * sw.k);
        L.planted.lerpVectors(sw.from, L.to, e);
        L.planted.y += V.STEP_LIFT * S * Math.sin(Math.PI * sw.k);
        L.yaw = sw.yawFrom + wrap(yaw + ahead - sw.yawFrom) * e;
        if (sw.k >= 1) { L.swing = null; L.rest = 0; }
      }
    }
    const want = turning || !settled;
    I.w = clamp(I.w + (want ? dt : -dt) / 0.2, 0, 1);
    if (!want && I.w <= 0) {
      I.on = false;
      for (const r of this.legBones) { r.mq.set(2, 0, 0, 0); r.mp.set(NaN, 0, 0); }
      return true;
    }
    for (const L of this.legs) this._leg(L, yaw, I.w);
    for (const r of this.legBones) { r.mq.copy(r.bone.quaternion); r.mp.copy(r.bone.position); }
    return false;
  }
  // one leg solved to where its foot is (w 1) or where the clip has it (w 0)
  _leg(L, yaw, w) {
    const T = _t.copy(L.home).lerp(L.planted, w), fyaw = wrap(L.yaw - yaw) * w;
    const hip = _h.setFromMatrixPosition(L.up.matrixWorld), knee = _k.setFromMatrixPosition(L.low.matrixWorld), ankle = _a.copy(L.home);
    // (the clip's ankle in the frame of the lower leg, to find it again when the upper one has turned)
    _al.copy(ankle).applyMatrix4(_m4.copy(L.low.matrixWorld).invert());
    const l1 = hip.distanceTo(knee), l2 = knee.distanceTo(ankle);
    const dir = _d.copy(T).sub(hip);
    let d = dir.length();
    if (d < 1e-6) return;
    dir.divideScalar(d);
    d = clamp(d, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
    // the knee bends the way the clip bends it
    const pole = _p.copy(knee).sub(hip);
    pole.addScaledVector(dir, -pole.dot(dir));
    if (pole.lengthSq() < 1e-8) pole.set(Math.sin(this.heading), 0, -Math.cos(this.heading));
    pole.normalize();
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const kneeN = _kn.copy(hip).addScaledVector(dir, l1 * ca).addScaledVector(pole, l1 * sa);
    const ankleN = _an.copy(hip).addScaledVector(dir, d);
    aimBone(L.up, _u1.copy(knee).sub(hip).normalize(), _u2.copy(kneeN).sub(hip).normalize());
    L.low.updateWorldMatrix(true, false);
    const at = _al.applyMatrix4(L.low.matrixWorld);   // where the ankle went with the upper leg
    const kn = _k.setFromMatrixPosition(L.low.matrixWorld);
    aimBone(L.low, _u1.copy(at).sub(kn).normalize(), _u2.copy(ankleN).sub(kn).normalize());
    L.up.updateMatrixWorld(true);
    // the foot (a child of the root): at the ankle, turned as it was put down
    L.foot.getWorldQuaternion(_qa);
    _qb.setFromAxisAngle(_up, fyaw).multiply(_qa);
    L.foot.parent.getWorldQuaternion(_qp);
    L.foot.quaternion.copy(_qp.invert().multiply(_qb));
    L.foot.position.copy(L.foot.parent.worldToLocal(_v.copy(T)));
    L.foot.updateMatrixWorld(true);
  }
  // its head, on top of the clip: lifted when it lies awake, turned after her, thrown up in a roar; and lying
  // down it dances with its head and its tail
  _head(dt, hero, mood, lying) {
    const B = this.bones, V = VAKT;
    if (!B.Head || !B.Neck || !B.Shoulders) return;
    // The mixer writes a bone only when the clip's value has changed, so while a clip stands still (it lies) the
    // bone still holds last frame's turn: that is taken off first, or the turns would add up frame after frame.
    if (!this.tops) this.tops = TOPPED.filter((n) => B[n]).map((n) => ({ bone: B[n], base: B[n].quaternion.clone(), mine: new THREE.Quaternion(2, 0, 0, 0) }));
    for (const s of this.tops) { if (s.bone.quaternion.equals(s.mine)) s.bone.quaternion.copy(s.base); else s.base.copy(s.bone.quaternion); }
    const awake = mood !== 'sov' && mood !== 'walk' && mood !== 'turn', dance = lying && mood === 'dansa';
    this.lift = damp(this.lift, lying && awake ? 1 : 0, 2.6, dt);
    this.wag = damp(this.wag, dance ? 1 : 0, 4, dt);
    const beat = this.clock * 5.4;
    // towards her: the angle from its heading to her, seen from its neck
    let yaw = 0, nod = 0;
    if (dance) yaw = Math.sin(beat) * 0.5;
    else if (awake && hero && hero.pos && !(this.roarLeft > 0)) {
      const e = B.Neck.matrixWorld.elements, dx = hero.pos.x - e[12], dz = hero.pos.z - e[14], dist = Math.hypot(dx, dz);
      if (dist < V.LOOK_R * this.S) {
        yaw = clamp(wrap(headingOf(dx, dz) - this.heading), -V.LOOK, V.LOOK);
        // it looks down at her; the nearer the more
        nod = clamp(Math.atan2(e[13] - 1.4, Math.max(dist, 1)) * 0.7, 0, 0.6);
      }
    }
    this.look = damp(this.look, yaw, dance ? 10 : 3.2, dt);
    this.nod = damp(this.nod, nod, 3.2, dt);
    // a roar lying down: up fast, held and shaken, down again
    let roar = 0, shake = 0;
    if (this.burst > 0) {
      const u = 1 - this.burst / V.ROAR_LEN;
      roar = u < 0.15 ? u / 0.15 : u > 0.75 ? (1 - u) / 0.25 : 1;
      shake = Math.sin(this.clock * 46) * 0.035 * roar;
    }
    const k = this.lift, rest = (1 - k) * this.lain, bob = Math.abs(Math.sin(beat)) * 0.2 * this.wag;
    _lat.set(1, 0, 0).applyAxisAngle(_up, yawOfHeading(this.heading));   // its own left: lifting is a turn about it
    const pitch = [V.RAISE[0] * k - V.REST[0] * rest + 0.06 * roar, V.RAISE[1] * k - V.REST[1] * rest + 0.2 * roar - this.nod * 0.5 + bob, V.RAISE[2] * k - V.REST[2] * rest + 0.38 * roar - this.nod * 0.5 - bob * 0.5];
    const turn = [0.2, 0.4, 0.4], neck = [B.Shoulders, B.Neck, B.Head];
    const pose = (look) => neck.forEach((bone, i) => {
      turnBone(bone, _lat, -pitch[i]);
      turnBone(bone, _up, -(look * turn[i] + (i ? shake : 0)));
    });
    pose(this.look);
    // Aside on the quay, its head stays off the bridge: where turning it after her would bring its snout or its head in
    // over the deck, it turns only as far as that (found by halving, the three bones set back to the clip's each time).
    if (this.where === 'side' && along(this.pos.x, this.pos.z) > V.QUAY_T && Math.abs(this.look) > 0.002 && this._overDeck()) {
      const back = () => { for (const s of this.tops) if (neck.includes(s.bone)) s.bone.quaternion.copy(s.base); };
      let lo = 0, hi = 1;
      for (let n = 0; n < 8; n++) {
        const f = (lo + hi) / 2;
        back(); pose(this.look * f);
        if (this._overDeck()) hi = f; else lo = f;
      }
      this.look *= lo;
      back(); pose(this.look);
    }
    // aside, its tail is bent out towards the water, away from the tree behind it
    this.curl = damp(this.curl, this.where === 'side' && [this.L.side, this.L.nap].some((p) => d2(this.pos.x, this.pos.z, p.x, p.z) < V.CURL_R) ? 1 : 0, 1.6, dt);
    const bend = (V.CURL[0] + (V.CURL[1] - V.CURL[0]) * this.lain) * this.curl;
    if (this.wag > 0.01 || this.curl > 0.01) ['Tail1', 'Tail2', 'Tail3', 'Tail4'].forEach((n, i) => turnBone(B[n], _up, Math.sin(beat - 0.8 - i * 0.7) * 0.2 * this.wag + bend));
    // Lying on the bridge, the end of its tail stays on the deck: where it would lie out over the water beside it (at
    // 1.5, before 2026-12-20, its tip lay 3.3 m out, down in the water), its last two joints are bent in, as little as
    // that takes (found by halving, the two bones set back to what they were each time). Standing, its tail is high.
    this.tuck = 0;
    if (this.lain > 0.01 && B.Tail3 && B.Tail4 && B.Tail5 && this._tailOut() > 0) {
      const ends = [B.Tail3, B.Tail4], had = ends.map((b) => b.quaternion.clone());
      const tuckTo = (a) => { ends.forEach((b, i) => { b.quaternion.copy(had[i]); turnBone(b, _up, a); }); return this._tailOut(); };
      const way = tuckTo(0.3) <= tuckTo(-0.3) ? 1 : -1;
      let lo = 0, hi = V.TUCK_MAX;
      if (tuckTo(way * hi) <= 0) for (let n = 0; n < 8; n++) { const f = (lo + hi) / 2; if (tuckTo(way * f) > 0) lo = f; else hi = f; }
      this.tuck = way * hi;
      tuckTo(this.tuck);
    }
    for (const s of this.tops) s.mine.copy(s.bone.quaternion);
  }
  // how far the end of its tail (Tail3 to the tip, as it is turned right now) lies out over the water beside the
  // bridge's deck, past TUCK_IN inside the edge; 0 where none of it is low there
  _tailOut() {
    const B = this.bones, V = VAKT;
    B.Tail5.updateWorldMatrix(true, false);
    let out = 0;
    const test = (x, y, z) => {
      if (y > V.TUCK_LOW || Math.abs(along(x, z) - V.POST_T) > V.WET) return;
      const n = across(x, z);
      out = Math.max(out, n - (V.DECK_O - V.TUCK_IN), -(V.DECK - V.TUCK_IN) - n);
    };
    for (const b of [B.Tail3, B.Tail4, B.Tail5]) { const e = b.matrixWorld.elements; test(e[12], e[13], e[14]); }
    _v.copy(this.tipAt).applyMatrix4(B.Tail5.matrixWorld);
    test(_v.x, _v.y, _v.z);
    return out;
  }
  // its snout or the bone of its head over the bridge's deck, on the side it steps to (as it is turned right now)
  _overDeck() {
    const B = this.bones, V = VAKT, S = this.S;
    B.Head.updateWorldMatrix(true, false);
    const e = B.Head.matrixWorld.elements;
    _v.copy(this.noseAt).applyMatrix4(B.Head.matrixWorld);
    return across(_v.x, _v.z) > -(V.DECK + V.SNOUT_W * S) || across(e[12], e[14]) > -(V.DECK + V.HEAD_W * S);
  }
  _place() { this.model.position.set(this.pos.x, 0, this.pos.z); this.model.rotation.set(0, yawOfHeading(this.heading), 0); }
  // Its footprint, where it really is: a box between each two points of its back whose underside is low enough to
  // be in her way, as wide as its body is there, and one under each foot. She walks round them, and where it lies
  // across the bridge there is no way round. The nav is not told (bits 0): the boxes are solid, laid again as it
  // moves, and nobody plans a way over that bridge.
  _parts() {
    const c = this.chain, S = this.S, out = [];
    const under = (i) => c[i].y - this.deep[i] * S;
    for (let i = 0; i < c.length - 1; i++) {
      if (Math.min(under(i), under(i + 1)) > VAKT.HER) continue;
      const a = c[i], b = c[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      // (the line runs from its snout back, so its left is (-dz, dx); the box is as wide as its body is on either side)
      const l = FIG.LEFT[i] * S, rr = FIG.RIGHT[i] * S, off = (l - rr) / 2 / len;
      out.push({ x: (a.x + b.x) / 2 - dz * off, z: (a.z + b.z) / 2 + dx * off, hw: (l + rr) / 2, hd: len / 2 + 0.05, rot: Math.atan2(dx, dz), seg: i });
    }
    const fx = Math.sin(this.heading), fz = -Math.cos(this.heading), [pw, pl, pa] = FIG.PRINT.map((q) => q * S);
    // (lying, its legs are folded under it and the bones of its feet are not where its feet are)
    if (this.lain < 0.5) for (const f of this.feet) if (f.y - 0.3 * S < VAKT.HER) out.push({ x: f.x + fx * pa, z: f.z + fz * pa, hw: pw, hd: pl, rot: yawOfHeading(this.heading), seg: -1 });
    return out;
  }
  _lay(force) {
    if (!this.things) return;
    const pts = this.chain.concat(this.feet), was = this.laid;
    if (!force && was && was.length === pts.length && pts.every((p, i) => Math.abs(p.x - was[i].x) + Math.abs(p.y - was[i].y) + Math.abs(p.z - was[i].z) < VAKT.BOX_MOVED)) return;
    if (this.boxIds) this.things.remove(this.boxIds);
    this.boxIds = [];
    this.parts = this._parts();
    for (const b of this.parts) { const id = this.things.addBox(b, { owner: 'vaktare', bits: 0 }); if (id != null) this.boxIds.push(id); }
    this.laid = pts.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  }

  // ---------------------------------------------------------------- the screen: the prompt, the key and the tap
  open() {
    if (this.editing) return;
    this.editing = true;
    this._hidePrompt();
    // the game is in a talk's phase while the screen is up: she stands, and the mouse is free for the screen without the pause
    if (this.c.setPhase) this.c.setPhase('talk');
    if (typeof document !== 'undefined' && document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    // she turns so that the guardian is seen beside the screen, which is on the left
    const h = this.c.hero && this.c.hero();
    if (h && h.pos && this.c.turn) this.c.turn(headingOf(this.pos.x - h.pos.x, this.pos.z - h.pos.z) - 0.42);
    this.editor.open();
    if (this.c.log) this.c.log({ type: 'game', name: 'vaktare_open' });
  }
  close() {
    if (!this.editing) return;
    this.editing = false;
    this.editor.close();
    if (this.c.setPhase && this.c.phase && this.c.phase() === 'talk') this.c.setPhase('play');
    if (this.c.lock) this.c.lock();
    if (this.c.log) this.c.log({ type: 'game', name: 'vaktare_close', open: this.where === 'side' });
  }
  _prompt() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('kod-prompt-css')) {
      const st = document.createElement('style');
      st.id = 'kod-prompt-css';
      st.textContent = `.kod-prompt[hidden] { display: none; } .kod-prompt { position: fixed; z-index: 12; transform: translate(-50%, -100%); cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
        background: #10231b; color: #7fdc9c; border: 2px solid #7fdc9c; border-radius: 10px; padding: 7px 11px; font: 800 15px ui-monospace, Menlo, monospace; box-shadow: 0 4px 12px rgba(0,0,0,.45); white-space: nowrap; }
        .kod-prompt b { color: #ffd36a; margin-right: 7px; } html.touch .kod-prompt b { display: none; }`;
      document.head.appendChild(st);
    }
    const el = document.createElement('div');
    el.className = 'kod-prompt';
    el.innerHTML = '<b>E</b>Programmet';
    el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.open(); });
    this.promptEl = el;
    this._key = (e) => {
      if (e.repeat || e.code !== 'KeyE' || this.editing || !this.target) return;
      if (this.c.phase && this.c.phase() !== 'play') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.open();
    };
    addEventListener('keydown', this._key, true);
  }
  _hidePrompt() { if (this.promptEl && !this.promptEl.hidden) this.promptEl.hidden = true; this.target = null; }
  _showPrompt(camera, h, playing) {
    const el = this.promptEl;
    if (!el) return;
    // the nearest box that she is in front of (its screen is read from the side she comes from)
    let best = null;
    if (playing && !this.editing && h && h.pos && camera) for (const b of this.L.boxes) {
      const dx = h.pos.x - b.x, dz = h.pos.z - b.z, d = Math.hypot(dx, dz);
      if (d < VAKT.REACH && dx * Math.sin(b.h) - dz * Math.cos(b.h) > 0 && (!best || d < best.d)) best = { b, d };
    }
    if (!best) { this._hidePrompt(); return; }
    const v = new THREE.Vector3(best.b.x, 0.85 + VAKT.SCREEN[1] + 0.35 + (this.c.lift ? this.c.lift(best.b.x, best.b.z) : 0), best.b.z).project(camera);
    if (v.z > 1) { this._hidePrompt(); return; }
    this.target = { x: clamp((v.x * 0.5 + 0.5) * innerWidth, 70, innerWidth - 70), y: clamp((-v.y * 0.5 + 0.5) * innerHeight, 50, innerHeight - 20) };
    el.hidden = false;
    el.style.left = this.target.x.toFixed(0) + 'px';
    el.style.top = this.target.y.toFixed(0) + 'px';
  }

  // ---------------------------------------------------------------- the tests
  status() {
    const r = (x) => +x.toFixed(2), L = this.L, pt = (p) => ({ x: r(p.x), z: r(p.z) });
    return {
      ready: this.ready, where: this.where, mood: this.mood, shown: this.shown || null, line: this.line, moving: this.moving, waiting: this.waiting, turning: this.turning, stepping: r(this.ik.w),
      x: r(this.pos.x), z: r(this.pos.z), heading: r(this.heading), passable: this.passable, editing: this.editing,
      prompt: !!(this.promptEl && !this.promptEl.hidden), target: this.target ? { x: Math.round(this.target.x), y: Math.round(this.target.y) } : null,
      sense: { ...this.sense }, heroDist: this.heroDist == null ? null : r(this.heroDist), asleep: r(this.w.sleep), down: r(this.lain),
      program: this.program.rules.map((q) => ({ ...q })), text: text(this.program, VOCAB),
      scale: this.S, skew: r(L.skew), face: this.face, lying: !!this.lying, reverse: this.reverse, lift: r(this.lift), look: r(this.look), curl: r(this.curl), tuck: r(this.tuck || 0),
      wait: r(L.wait), near: r(L.near), atBridge: r(L.atBridge), half: VAKT.HALF, postT: VAKT.POST_T, quayT: VAKT.QUAY_T, narrow: VAKT.NARROW, road: VAKT.ROAD, quayN: VAKT.QUAY_N,
      chain: this.chain.map((p) => ({ x: r(p.x), y: r(p.y), z: r(p.z) })), deep: this.deep.map((d) => r(d * this.S)),
      feet: this.feet.map((p) => ({ x: r(p.x), y: r(p.y), z: r(p.z) })),
      // what of it is in her way right now: each box as its middle, half its width, half its length and its turn
      parts: (this.parts || []).map((b) => ({ x: r(b.x), z: r(b.z), hw: r(b.hw), hd: r(b.hd), rot: r(b.rot), seg: b.seg })),
      post: pt(L.post), side: pt(L.side), nap: pt(L.nap), via: pt(L.via),
      boxes: L.boxes.map((b) => ({ x: r(b.x), z: r(b.z), t: r(b.t), n: r(b.n), her: { x: r(b.her.x), z: r(b.her.z), h: r(b.her.h) } })),
    };
  }

  dispose() {
    this.gone = true;
    if (live === this) live = null;
    this.close();
    if (this.editor) this.editor.dispose();
    if (this._key) removeEventListener('keydown', this._key, true);
    if (this.promptEl) this.promptEl.remove();
    if (this.things) { if (this.boxIds) this.things.remove(this.boxIds); for (const b of this.L.boxes) if (b.thing != null) { this.things.remove(b.thing); b.thing = null; } }
    if (this.mixer) this.mixer.stopAllAction();
    for (const s of this.screens || []) s.tex.dispose();
    for (const cb of this.cables || []) cb.mesh.geometry.dispose();
    if (this.dashTex) this.dashTex.dispose();
    if (this.cableMat) this.cableMat.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
