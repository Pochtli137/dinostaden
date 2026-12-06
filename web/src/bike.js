// The bicycle (Kim 2026-12-01: "fixa så att man kan få en cykel vid cykelaffären och cykla runt
// på den"). Bicycles stand outside Gamla Stans Cykel on Lilla Nygatan; she walks up, takes one
// with E (or a tap on it in the right half of the screen, or the touch button) and rides round Gamla stan. E again and she steps
// off, and the bicycle stands where she left it. docs/cykel.md.
//
//   const bike = new Bike({ scene, sound, log, env });
//   await bike.load(loader, envTex)
//   bike.guard(...)                 // first in a frame: off the bicycle when a scene takes over
//   bike.restore()                  // before the hero's mixer runs: the bones this posed go back
//   bike.before(R)                  // before the camera's controls, then
//   bike.controls(dt, input, R)     // after them: the steering (she turns in an arc)
//   bike.ride(dt, t, input, ctx)    // instead of hero.update() while she rides
//   bike.update(dt, ctx)            // every frame: the parked bicycle, the prompt, the sounds
//   bike.act()                      // E: on, or off
//
// The model is blender/cykel.py's (assets/cykel.glb): the wheels, the crank, the pedals, the
// handlebars and the saddle are their own parts. She has no cycling clip: her standing clip is
// the base, and each frame her hips are set on the saddle, her feet on the pedals and her hands
// on the grips with two-bone IK (as the story's phone, story.js), so the legs go round with the
// crank exactly, whatever the speed.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BITS } from './nav.js';
import { solid, standOk, thingsOf } from './obstacles.js';
import { groundAt } from './terrain.js';
import { keyCapCss } from './sido/marker.js';
import { DEG, clamp, damp, dist2, headingOf, wrap, yawOfHeading } from './util.js';

// ---------------- Rattarna
// Everything about how the bicycle feels. Change a number, save, and try it.
export const BIKE = {
  // ---- fart (meter per sekund; till fots joggar hon 5,0 och springer 7,5) ----
  CRUISE: 7.5,          // W, eller spaken en bit ut
  TOP: 10.0,            // W + Shift, eller spaken långt ut
  ACCEL: 4.2,           // hur fort hon kommer upp i fart (m/s per sekund)
  ROLL: 0.6,            // hur fort cykeln tappar fart när hon slutar trampa ...
  DRAG: 0.08,           // ... plus så här mycket gånger farten (luftmotstånd)
  ROLL_TOUCH: 2.6,      // med fingrar (ingen broms på skärmen): så fort stannar den när tummen släpper spaken
  BRAKE: 11,            // S bromsar (m/s per sekund)
  REVERSE: 1.3,         // S stilla: hon backar med fötterna
  HILL: 1.6,            // hur mycket backarna känns (0 = platt)
  // ---- sväng ----
  GRIP: 8.5,            // hur tvärt hon kan svänga i fart (större = tvärare)
  TURN_MAX: 150,        // grader per sekund som mest (i låg fart)
  TURN_STILL: 140,      // grader per sekund när hon står stilla och vrider cykeln
  STEER_EASE: 0.14,     // sekunder från rakt fram till fullt styrutslag
  LEAN_MAX: 24,         // grader som cykeln lutar i en tvär sväng
  UTURN: 3.5,           // farten när spaken dras bakåt och hon vänder
  // ---- hjälpen (så att hon inte kör in i väggar och folk) ----
  WALL_BRAKE: 7.5,      // hur hårt cykeln bromsar själv framför en vägg
  WALL_GAP: 1.2,        // meter kvar till väggen när den har bromsat klart
  WALL_SLOW: 2.2,       // farten den bromsar ner till
  PEOPLE_R: 7,          // meter framför som hon ser folk och plingar
  PEOPLE_W: 0.95,       // hur brett framför cykeln som räknas som "i vägen"
  PEOPLE_SLOW: 2.0,     // farten förbi någon som står i vägen
  PEOPLE_ASIDE: 1.5,    // hur fort folk kliver undan (m/s)
  // ---- kroppen ----
  GEAR: 2.6,            // hjulvarv per trampvarv
  TORSO: 17,            // grader framåtlutning i lugn fart
  TORSO_FAST: 11,       // grader till i högsta fart
  // ---- ta och lämna ----
  REACH: 2.1,           // meter från cykeln som E tar den
  MOUNT_S: 0.4,         // sekunder att sätta sig
  OFF_SPEED: 2.0,       // under den här farten kliver hon av direkt, annars bromsar hon först
  BITE_OFF: false,      // true: ett bett från en dinosaurie tar henne av cykeln
  BITE_SLOW: 0.5,       // annars tappar hon så här stor del av farten vid ett bett (0,5 = hälften kvar)
  // ---- affären: Gamla Stans Cykel, Lilla Nygatan (skylten i city/dressing.json) ----
  SHOP: { x: -127.122, z: 135.77, nx: 0.7804, nz: -0.6253 },
  SHOP_OUT: 1.25,       // meter från fasaden till cyklarnas mitt
  SHOP_GAP: 1.25,       // meter mellan cyklarna, längs fasaden
  SHOP_TURN: 58,        // grader från rakt ut: de står snett längs fasaden, med framhjulet ut mot gatan
  SHOP_SLOTS: [-0.4, 0.6, 1.6, -2.5],   // platser längs fasaden (gånger SHOP_GAP); hennes är den sista
  SHOP_OWN_OUT: 1.45,   // hennes cykel står för sig i radens andra ände, så här långt från fasaden ...
  SHOP_OWN_TURN: -70,   // ... och nästan längs gatan, så att kameran får plats bakom henne när hon sätter sig
  // lackens färger: hennes första cykel har den första, nästa hon hämtar har nästa
  COLOURS: [0x0a7d7a, 0xc93a26, 0xdc8f1e, 0x1f4f95, 0x6d3185, 0x2f7f3c],
};

// Where things are on the model and on her (metres), not for tuning by feel.
const GEO = {
  WHEEL_R: 0.335, WHEELBASE: 1.10, FRONT: 0.62, REAR: 0.56, WALL_R: 0.28, BODY_R: 0.4, THING_HW: 0.22,
  HIP_UP: 0.075,          // her hip joints over the saddle's top
  SOLE: 0.035,            // the ball joint over the pedal's top (the shoe's sole)
  LEG_EXT: 0.93,          // the leg's stretch at the bottom of the stroke (1 = straight): sets the saddle's height
  PALM: 0.078, PALM_T: 0.032, FINGER_DOWN: 28 * DEG,
  CURL: [58, 72, 46],     // degrees at the fingers' three joints round the grip
  SIDE: 0.62,             // where she stands after stepping off, beside the bicycle
};
const LN2 = Math.LN2;
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const rampTo = (v, goal, step) => v + clamp(goal - v, -step, step);

// ---------------------------------------------------------------- bones
// The mixer writes a bone only when its blended value changed (hero.js _mix), so every bone
// posed here is put back before the mixer runs again (restore), as story.js does.
class Rig {
  constructor() { this.saved = new Map(); }
  keep(b) { if (b && !this.saved.has(b)) this.saved.set(b, b.quaternion.clone()); }
  restore() { if (!this.saved.size) return; for (const [b, q] of this.saved) b.quaternion.copy(q); this.saved.clear(); }
}
const _pq = Q();
function setWorldQuat(rig, bone, qw) {
  rig.keep(bone);
  bone.parent.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(qw));
  bone.updateMatrixWorld(true);
}
function turnWorld(rig, bone, delta) {
  const w = bone.getWorldQuaternion(Q());
  setWorldQuat(rig, bone, w.premultiply(delta));
}
// Two bones (upper, lower) so the end's origin is at t, the joint between them towards pole.
function ik2(rig, up, lo, end, t, pole) {
  const a = up.getWorldPosition(V()), b = lo.getWorldPosition(V()), c = end.getWorldPosition(V());
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const d = Math.max(1e-3, Math.min((l1 + l2) * 0.999, a.distanceTo(t)));
  const dir = V().subVectors(t, a).normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const pn = V().subVectors(pole, a); pn.addScaledVector(dir, -pn.dot(dir));
  if (pn.lengthSq() < 1e-8) pn.set(0, 1, 0).addScaledVector(dir, -dir.y);
  pn.normalize();
  const joint = V().copy(a).addScaledVector(dir, l1 * cosA).addScaledVector(pn, l1 * Math.sqrt(1 - cosA * cosA));
  turnWorld(rig, up, Q().setFromUnitVectors(V().subVectors(b, a).normalize(), V().subVectors(joint, a).normalize()));
  const b2 = lo.getWorldPosition(V()), c2 = end.getWorldPosition(V());
  turnWorld(rig, lo, Q().setFromUnitVectors(V().subVectors(c2, b2).normalize(), V().subVectors(t, b2).normalize()));
}
// A hand's own frame: along the fingers (to middle_01), the palm's facing, and f x p (story.js handFrame).
function handFrame(hand, side) {
  const mid = hand.children.find((o) => /^middle_01/.test(o.name)), th = hand.children.find((o) => /^thumb_01/.test(o.name));
  const f = mid ? mid.position.clone().normalize() : new THREE.Vector3(0, 1, 0);
  const t0 = th ? th.position.clone().normalize() : new THREE.Vector3(1, 0, 0);
  const t = t0.addScaledVector(f, -t0.dot(f)).normalize();
  const p = side === 'l' ? V().crossVectors(f, t) : V().crossVectors(t, f);
  return { f, p, t: V().crossVectors(f, p) };
}
function frameRot(L, P) {
  const mL = new THREE.Matrix4().makeBasis(L.f, L.p, L.t), mP = new THREE.Matrix4().makeBasis(P.f, P.p, P.t);
  return Q().setFromRotationMatrix(mP.multiply(mL.transpose()));
}

// her bones and their measures, once per hero
function riderOf(hero) {
  if (hero._rider) return hero._rider;
  const M = hero.model, B = (n) => M.getObjectByName(n);
  const r = { pelvis: B('pelvis'), spine: [B('spine_01'), B('spine_02'), B('spine_03')], neck: B('neck_01'), head: B('Head'), legs: {}, arms: {} };
  for (const s of ['l', 'r']) {
    const hand = B('hand_' + s);
    r.legs[s] = { thigh: B('thigh_' + s), calf: B('calf_' + s), foot: B('foot_' + s), ball: B('ball_' + s) };
    r.arms[s] = {
      upper: B('upperarm_' + s), lower: B('lowerarm_' + s), hand, frame: hand ? handFrame(hand, s) : null,
      fingers: ['index', 'middle', 'ring', 'pinky'].map((f) => [1, 2, 3].map((i) => B(`${f}_0${i}_${s}`)).filter(Boolean)),
      thumb: [1, 2, 3].map((i) => B(`thumb_0${i}_${s}`)).filter(Boolean),
    };
  }
  r.ok = !!(r.pelvis && r.legs.l.thigh && r.legs.l.calf && r.legs.l.foot && r.arms.l.upper && r.arms.l.lower && r.arms.l.hand && r.arms.l.frame);
  if (r.ok) {
    M.updateMatrixWorld(true);
    const L = r.legs.l, A = r.arms.l, wp = (b) => b.getWorldPosition(V());
    r.leg = wp(L.thigh).distanceTo(wp(L.calf)) + wp(L.calf).distanceTo(wp(L.foot));
    r.arm = wp(A.upper).distanceTo(wp(A.lower)) + wp(A.lower).distanceTo(wp(A.hand));
    r.scale = M.getWorldScale(V()).x;
    r.ankleY = clamp(wp(L.foot).y - M.getWorldPosition(V()).y, 0.05, 0.14);   // the ankle over the ground when she stands
  }
  hero._rider = r;
  return r;
}

export class Bike {
  // env: { area(): A, hero(): W.hero, phase(): G.phase, camera, ferry(): W.ferry, lift(x, z): the ground's lift in the picture }
  constructor({ scene, sound, log, env }) {
    this.scene = scene; this.sound = sound; this.log = log || (() => {}); this.env = env;
    this.ready = false;
    this.riding = false;
    this.pos = { x: 0, z: 0 }; this.heading = 0;
    this.v = 0; this.yawRate = 0; this.steerIn = 0; this.steerVis = 0; this.lean = 0;
    this.crank = 1.1; this.wheel = 0;
    this.k = 0;                  // how much of her is on the bicycle (0 walking, 1 riding): the pose's weight
    this.down = 0;               // her left foot on the ground (stopped)
    this.wantOff = false;        // E at speed: brake, then off
    this.colour = 0;
    this.slot = null;            // where the bicycle stands at the shop; null once she has taken it away
    this.rig = new Rig();
    this.stats = { mounts: 0, dismounts: 0, bells: 0, maxV: 0, bumps: 0 };
    this.fit = { foot: 0, hand: 0, maxFoot: 0, maxHand: 0 };   // m, while she rides: the ball of the foot off the pedal, the wrist off its place at the grip
    this._keys();
  }

  // ---------------------------------------------------------------- the model
  async load(loader, envTex) {
    const g = await loader.loadAsync('/assets/cykel.glb');
    const root = g.scene.getObjectByName('Cykel') || g.scene;
    const N = (n) => root.getObjectByName(n);
    this.root = root;
    this.parts = { steer: N('Steer'), wheelF: N('WheelF'), wheelR: N('WheelR'), crank: N('Crank'), pedalL: N('PedalL'), pedalR: N('PedalR'), saddle: N('Saddle'), stand: N('Stand') };
    this.pts = { saddle: N('P_saddle'), gripL: N('P_grip_l'), gripR: N('P_grip_r'), gripxL: N('P_gripx_l'), gripxR: N('P_gripx_r'), pedalL: N('P_pedal_l'), pedalR: N('P_pedal_r') };
    this.steerAxis = V().subVectors(N('SteerTop').position, this.parts.steer.position).normalize();
    this.seatAxis = V().subVectors(N('SeatAxis').position, this.parts.saddle.position).normalize();
    this.saddle0 = this.parts.saddle.position.clone();
    this.crankLen = Math.abs(this.parts.pedalR.position.y);
    this.mats = {};
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false;
      const m = o.material;
      if (!this.mats[m.name]) {
        m.envMap = envTex || null; m.envMapIntensity = m.name === 'CykelMetall' ? 1.0 : m.name === 'CykelLack' ? 0.3 : 0.2;
        m.vertexColors = true;
        this.mats[m.name] = m;
      }
      o.material = this.mats[m.name];
    });
    this.paint = this.mats.CykelLack;
    // the shop's own bicycles first (baked from the same parts, parked), then hers
    this._buildShop();
    this.scene.add(root);
    root.visible = false;
    this.ready = true;
    this.park(this.slotAt(BIKE.SHOP_SLOTS.length - 1), true);
    this._prompt();
  }

  // a place in the row outside the shop: { x, z, heading }
  slotAt(i) {
    const S = BIKE.SHOP, tx = -S.nz, tz = S.nx, o = BIKE.SHOP_SLOTS[i] * BIKE.SHOP_GAP;
    const own = i === BIKE.SHOP_SLOTS.length - 1, out = own ? BIKE.SHOP_OWN_OUT : BIKE.SHOP_OUT;
    return {
      x: S.x + S.nx * out + tx * o, z: S.z + S.nz * out + tz * o,
      heading: wrap(headingOf(S.nx, S.nz) + (own ? BIKE.SHOP_OWN_TURN : BIKE.SHOP_TURN) * DEG), slot: i,
    };
  }

  _setParts(parked) {
    const P = this.parts;
    P.wheelF.rotation.x = P.wheelR.rotation.x = this.wheel;
    P.crank.rotation.x = this.crank;
    P.pedalL.rotation.x = P.pedalR.rotation.x = -this.crank;
    P.steer.quaternion.setFromAxisAngle(this.steerAxis, -this.steerVis);
    P.stand.visible = parked;
  }
  _place() {
    const r = this.root;
    r.position.set(this.pos.x, 0, this.pos.z);
    r.quaternion.setFromAxisAngle(Y, yawOfHeading(this.heading)).multiply(_pq.setFromAxisAngle(Z, this.lean));
    r.updateMatrixWorld(true);
  }

  // The three bicycles that are the shop's: one mesh per material for all of them, the paint's
  // colour baked into the vertices (three draw calls, and nothing to animate).
  _buildShop() {
    const wasWheel = this.wheel, wasCrank = this.crank;
    const geos = {};
    const n = BIKE.SHOP_SLOTS.length - 1;
    for (let i = 0; i < n; i++) {
      const s = this.slotAt(i);
      this.pos.x = s.x; this.pos.z = s.z; this.heading = s.heading;
      this.lean = -8 * DEG; this.steerVis = -22 * DEG; this.wheel = i * 1.3; this.crank = 0.6 + i * 1.9;
      this._setParts(true);
      this._place();
      const tint = new THREE.Color(BIKE.COLOURS[(i + 1) % BIKE.COLOURS.length]);
      this.root.traverse((o) => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        // one plain float colour per vertex (the file's may be normalised integers)
        const src = geo.attributes.color, col = new Float32Array(src.count * 3);
        const k = o.material.name === 'CykelLack' ? tint : null;
        for (let j = 0; j < src.count; j++) { col[j * 3] = src.getX(j) * (k ? k.r : 1); col[j * 3 + 1] = src.getY(j) * (k ? k.g : 1); col[j * 3 + 2] = src.getZ(j) * (k ? k.b : 1); }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'color') geo.deleteAttribute(a);
        (geos[o.material.name] || (geos[o.material.name] = [])).push(geo);
      });
    }
    this.shop = new THREE.Group();
    this.shop.name = 'cykelaffar';
    for (const [name, list] of Object.entries(geos)) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const mat = this.mats[name].clone();   // (hers is tinted through the material; these carry it in the vertices)
      mat.color.set(0xffffff);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      this.shop.add(mesh);
    }
    this.scene.add(this.shop);
    this.shopBodies = [];
    for (let i = 0; i < n; i++) { const s = this.slotAt(i); this.shopBodies.push(this._body(s.x, s.z)); }
    this.wheel = wasWheel; this.crank = wasCrank; this.lean = 0; this.steerVis = 0;
  }
  // The bicycles as things in the street (obstacles.js): the shop's, and her own where it
  // stands while she is off it, a box each along the frame. Looked at every frame (guard):
  // made again when the area's nav is another or her bicycle stands somewhere else.
  // off: her own away now (mount: the cells under it are hers again before she sits).
  _things(off = false) {
    const A = this.env.area(), nav = this.on && A && A.level ? A.level.nav : null;
    const T = nav ? thingsOf(nav) : null;
    const box = (x, z, heading) => { const f = (GEO.FRONT - GEO.REAR) / 2, fx = Math.sin(heading), fz = -Math.cos(heading); return { x: x + fx * f, z: z + fz * f, hw: GEO.THING_HW, hd: (GEO.FRONT + GEO.REAR) / 2 + GEO.WHEEL_R, rot: Math.PI - heading }; };
    if (T !== this._T) {
      this._T = T; this._ownBox = null; this._ownKey = null;
      if (T) for (let i = 0; i < BIKE.SHOP_SLOTS.length - 1; i++) { const s = this.slotAt(i); T.addBox(box(s.x, s.z, s.heading), { owner: 'bike:shop' }); }
    }
    if (!T) return;
    const key = this.riding || off ? null : this.pos.x.toFixed(2) + ',' + this.pos.z.toFixed(2) + ',' + this.heading.toFixed(2);
    if (key === this._ownKey) return;
    this._ownKey = key;
    if (this._ownBox != null) { T.remove(this._ownBox); this._ownBox = null; }
    if (key) this._ownBox = T.addBox(box(this.pos.x, this.pos.z, this.heading), { owner: 'bike:own' });
  }
  // a soft circle she walks round (hero.js bodies)
  _body(x, z) {
    const r0 = GEO.BODY_R;
    return {
      pos: { x, z }, dead: false,
      bodyPush(px, pz, hx, hz, r) {
        const dx = hx - px, dz = hz - pz, min = r0 + r, d2 = dx * dx + dz * dz;
        if (d2 >= min * min) return null;
        const d = Math.sqrt(d2);
        if (d < 1e-4) return { x: min, z: 0 };
        return { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
      },
    };
  }
  // what she walks round on foot: the shop's bicycles and her own where it stands
  bodies() {
    if (!this.on) return [];
    if (!this._own) this._own = this._body(0, 0);
    this._own.pos.x = this.pos.x; this._own.pos.z = this.pos.z;
    return this.riding || this.k > 0.01 ? this.shopBodies : this.shopBodies.concat(this._own);
  }

  // ---------------------------------------------------------------- where it may be
  get on() { return this.ready && this.env.area().region.id === 'gamla_stan'; }

  park(at, quiet = false) {
    this.pos.x = at.x; this.pos.z = at.z; this.heading = at.heading;
    this.slot = at.slot ?? null;
    this.v = 0; this.yawRate = 0; this.steerIn = 0; this.wantOff = false;
    this.paint.color.set(BIKE.COLOURS[this.colour % BIKE.COLOURS.length]);
    if (!quiet) this.log({ type: 'bike', name: 'park', x: +at.x.toFixed(2), z: +at.z.toFixed(2) });
  }

  // can she ride here at all: not with people following her (they cannot keep up: she stays with
  // them), not in a house, not dead
  blocked() {
    const A = this.env.area(), h = this.env.hero();
    if (!h || h.dead) return 'hero';
    if (this.env.phase() !== 'play') return 'phase';
    if (A.level.interiorAt && A.level.interiorAt(h.pos.x, h.pos.z)) return 'inside';
    if (A.crowd && A.crowd.followers && A.crowd.followers.some((p) => p.state === 'escort' || p.state === 'lost')) return 'escort';
    if ((A.side && A.side.owns) || (A.farm && A.farm.owns)) return 'scene';
    return null;
  }
  // what E would take now: her own bicycle where it stands, or a new one at the shop when hers is elsewhere
  offer() {
    const h = this.env.hero();
    if (!this.on || this.riding || !h || this.blocked()) return null;
    if (dist2(h.pos.x, h.pos.z, this.pos.x, this.pos.z) <= BIKE.REACH) return 'own';
    if (this.slot == null) {
      const s = this.slotAt(BIKE.SHOP_SLOTS.length - 1);
      const mid = this.slotAt(1);
      if (dist2(h.pos.x, h.pos.z, s.x, s.z) <= BIKE.REACH + 0.4 || dist2(h.pos.x, h.pos.z, mid.x, mid.z) <= BIKE.REACH + 1.2) return 'shop';
    }
    return null;
  }
  // the touch button's word (game/touch.js), null when there is nothing to do
  label() { return this.riding ? 'Kliv av' : this.offer() ? 'Cykla' : null; }

  // E, the tap, the touch button
  act() {
    if (!this.on) return false;
    if (this.riding) {
      if (Math.abs(this.v) > BIKE.OFF_SPEED) { this.wantOff = true; return true; }
      return this.dismount('key');
    }
    const what = this.offer();
    if (!what) return false;
    if (what === 'shop') {
      // a new one from the shop: the next colour, in her place in the row (the one she left is gone)
      this.colour++;
      this.park(this.slotAt(BIKE.SHOP_SLOTS.length - 1));
    }
    return this.mount();
  }

  mount() {
    const h = this.env.hero(), nav = this.env.area().level.nav;
    if (!h || this.riding) return false;
    this._things(true);   // her bicycle is no longer a thing in the street
    // her place is the bicycle's middle: it must be ground she can stand on
    if (!nav.ok(this.pos.x, this.pos.z, BITS.hero)) {
      const k = nav.nearestOk(this.pos.x, this.pos.z, BITS.hero, 3);
      if (k < 0) return false;
      this.pos.x = nav.cx(k); this.pos.z = nav.cz(k);
    }
    this._from = { x: h.pos.x, z: h.pos.z, heading: h.heading };
    this.riding = true; this.slot = null; this.wantOff = false;
    this.v = 0; this.steerIn = 0; this.yawRate = 0;
    this._sync = true;                // the camera's body comes over to the bicycle's heading
    this._hp = h.lastDamage;
    this._lastOut = { x: this.pos.x, z: this.pos.z, heading: this.heading };
    this._backT = 0;
    const A = this.env.area();
    if (A.hide && A.hide.crouch) A.hide.setCrouch(false);
    h.pos.x = this.pos.x; h.pos.z = this.pos.z;
    h.vel.set(0, 0);
    this.stats.mounts++;
    this.log({ type: 'bike', name: 'mount', x: +this.pos.x.toFixed(2), z: +this.pos.z.toFixed(2), colour: this.colour % BIKE.COLOURS.length });
    return true;
  }

  // snap: a scene took her over (the phase changed): she is left where she is and nothing blends
  dismount(why = 'key', snap = false) {
    const h = this.env.hero();
    if (!this.riding) return false;
    this.riding = false; this.wantOff = false;
    this.v = 0; this.yawRate = 0; this.steerIn = 0;
    if (h) {
      const nav = this.env.area().level.nav;
      if (!snap) {
        // beside the bicycle: left first (the stand's side), then right, then where she is
        const rx = Math.cos(this.heading), rz = Math.sin(this.heading);
        for (const s of [-1, 1]) {
          const x = this.pos.x + rx * s * GEO.SIDE, z = this.pos.z + rz * s * GEO.SIDE;
          if (nav.ok(x, z, BITS.hero) && nav.los(this.pos.x, this.pos.z, x, z)) { h.pos.x = x; h.pos.z = z; break; }
        }
      }
      h.heading = this.heading;
      h.vel.set(0, 0); h.speed = 0;
      if (h.unscript) h.unscript();
      // the pose lets go over a moment (update), or at once
      if (snap) { this.k = 0; this.rig.restore(); h._place(); }
    }
    this._stopLoops();
    this.stats.dismounts++;
    this.log({ type: 'bike', name: 'dismount', why, x: +this.pos.x.toFixed(2), z: +this.pos.z.toFixed(2) });
    return true;
  }

  // first in a frame (game/update.js): a scene that takes the frame over (a talk, a minigame, the
  // story, the ferry, her death) takes her off the bicycle at once, where she is
  guard() {
    if (!this.ready) return;
    this._things();
    const why = this.riding || (this.promptEl && !this.promptEl.hidden) ? this.blocked() : null;
    const taken = why === 'phase' || why === 'scene' || why === 'hero' || !this.on;
    if (taken) this._hidePrompt();
    if (this.riding && taken) this.dismount(why || 'area', true);
  }
  restore() { this.rig.restore(); }

  // ---------------------------------------------------------------- steering
  // The camera's controls (camera/re4.js) run between before() and controls(): they do the look,
  // and what they turned her (a test's turn, the bot) is taken as a wish the bicycle follows at
  // its own rate. The keys and the stick steer here: she turns in an arc that widens with speed.
  before(R) { this._b0 = R.body; }
  controls(dt, input, R) {
    if (this._sync) {
      // onto the bicycle: the camera's body is the bicycle's heading now, and the camera cuts to behind
      // her (snapCam, game/update.js). Left to come round by itself it stayed where it was until she
      // rode off and then swung through the facade beside her, a second of ground and wall (seen in
      // the frames, 2026-12-01)
      this._sync = false;
      R.lookYaw = 0; R.bodyCam = this.heading; this.snapCam = true;
      this._b0 = R.body = this.heading; R.turnV = 0;
    }
    const v = Math.abs(this.v);
    const maxYaw = (v < 1 ? BIKE.TURN_STILL + (BIKE.TURN_MAX - BIKE.TURN_STILL) * v : Math.min(BIKE.TURN_MAX, BIKE.GRIP / v / DEG)) * DEG;
    const ext = wrap(R.body - this._b0);          // what the camera's controls or a bot turned her
    let want = 0, toLook = null;
    const st = input.stick;
    this._uturn = false;
    if (Math.abs(ext) > 1e-5) {
      want = clamp(ext / (maxYaw * dt), -1, 1);
      this.steerIn = want;
    } else if (st) {
      // the stick: toward its direction off the camera
      toLook = wrap(R.lookYaw + Math.atan2(st.x, st.y));
      want = clamp(toLook / (32 * DEG), -1, 1);
      this._uturn = Math.abs(toLook) > 100 * DEG;
    } else {
      want = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      // W held while she looks aside: she steers toward the look
      if (!want && input.forward && Math.abs(R.lookYaw) > 1.5 * DEG) { toLook = R.lookYaw; want = clamp(toLook / (28 * DEG), -1, 1); }
    }
    this.steerIn = rampTo(this.steerIn, want, dt / BIKE.STEER_EASE);
    let d = this.steerIn * maxYaw * dt * (this.v < -0.2 ? -1 : 1);
    if (Math.abs(ext) > 1e-5) d = clamp(ext, -maxYaw * dt, maxYaw * dt);
    else if (toLook != null) {
      if (Math.abs(d) > Math.abs(toLook) || d * toLook < 0) d = d * toLook < 0 ? 0 : toLook;
      // the camera stays where it looks: what she turns, the look gives up
      R.lookYaw -= d; R.bodyCam = wrap(R.bodyCam + d);
    }
    this.heading = wrap(this.heading + d);
    this.yawRate = d / Math.max(dt, 1e-4);
    R.body = this.heading;
    return this.heading;
  }

  // ---------------------------------------------------------------- one frame of riding
  // Instead of hero.update(): the bicycle moves, she goes with it, and her pose is laid on.
  ride(dt, t, input, ctx) {
    const h = this.env.hero(), nav = ctx.nav, A = this.env.area();
    const fx = Math.sin(this.heading), fz = -Math.cos(this.heading);
    // ---- a bite; off by itself: people who follow her, a door or the ferry ahead
    if (h.lastDamage !== this._hp) {
      this._hp = h.lastDamage;
      if (BIKE.BITE_OFF) { this.dismount('bite'); return this._settle(dt, h); }
      // a bite: she stays on and loses speed (three minutes of free play with BITE_OFF took her off
      // fifteen times, each time beside the animal that bit her: scripts/cykel_regi.mjs)
      this.v *= BIKE.BITE_SLOW;
      this.log({ type: 'bike', name: 'bitten', v: +this.v.toFixed(2) });
    }
    // (a door or the ferry's gangway: 1.3 m ahead, and as far ahead as she needs to stop)
    const far = 1.3 + (this.v > 0 ? (this.v * this.v) / (2 * BIKE.BRAKE) : 0);
    const stop = ctx.noRide ? (ctx.noRide(this.pos.x + fx * 1.3, this.pos.z + fz * 1.3) || ctx.noRide(this.pos.x + fx * far, this.pos.z + fz * far)) : null;
    const here = ctx.noRide ? ctx.noRide(this.pos.x, this.pos.z) : null;
    if (here) {
      // she rode in where a bicycle does not go: it stays outside, she is off
      this.pos.x = this._lastOut.x; this.pos.z = this._lastOut.z; this.heading = this._lastOut.heading;
      this.dismount(here);
      return this._settle(dt, h);
    }
    const why = this.blocked();
    if (why) { this.dismount(why); return this._settle(dt, h); }
    if (!stop) { this._lastOut.x = this.pos.x; this._lastOut.z = this.pos.z; this._lastOut.heading = this.heading; }
    // stopped in front of it and still wanting on: she steps off by herself
    else if (Math.abs(this.v) < 0.4 && input.forward) { this.dismount(stop); return this._settle(dt, h); }

    // ---- speed
    const fwd = !!input.forward, back = !!input.back && !fwd;
    let target = fwd ? (input.sprint ? BIKE.TOP : BIKE.CRUISE) : 0;
    if (this._uturn) target = Math.min(target, BIKE.UTURN);
    let hard = 0;               // the bicycle brakes by itself this hard (m/s2)
    if (this.wantOff || stop) { target = 0; hard = BIKE.BRAKE; }
    // the hill under her: slower up, faster down
    const slope = (groundAt(this.pos.x + fx, this.pos.z + fz) - groundAt(this.pos.x - fx, this.pos.z - fz)) / 2;
    if (target > 0) target *= 1 - clamp(slope * BIKE.HILL * 1.6, -0.12, 0.3);
    // a wall ahead: no faster than she can stop before it
    if (this.v > BIKE.WALL_SLOW && nav.ray) {
      const look = (this.v * this.v) / (2 * BIKE.WALL_BRAKE) + BIKE.WALL_GAP + GEO.FRONT + 0.5;
      let hit = nav.ray(this.pos.x, this.pos.z, fx, fz, look);
      // (and a thing in the street as a wall: a stand, the shop's bicycles; obstacles.js)
      const th = nav.things ? nav.things.ray(this.pos.x, this.pos.z, fx, fz, look, GEO.WALL_R) : -1;
      if (th >= 0 && (!hit || th < hit.t)) hit = { t: th };
      if (hit) {
        const free = Math.max(0, hit.t - GEO.FRONT - BIKE.WALL_GAP);
        const cap = Math.sqrt(2 * BIKE.WALL_BRAKE * free) + BIKE.WALL_SLOW;
        if (cap < target || !fwd) { if (cap < this.v) hard = Math.max(hard, BIKE.WALL_BRAKE + 2); target = Math.min(target, cap); }
      }
    }
    // people ahead: she rings, they step aside, and she slows down past them
    const pc = this._people(dt, t, A, fx, fz);
    if (pc != null && pc < target) { target = pc; if (pc < this.v) hard = Math.max(hard, 6); }
    let v = this.v;
    if (back && v > 0.05) { v = Math.max(0, v - BIKE.BRAKE * dt); this._backT = 0; }
    else if (back) { this._backT += dt; if (this._backT > 0.25) v = Math.max(-BIKE.REVERSE, v - 3 * dt); }
    else {
      this._backT = 0;
      if (v < target) v = Math.min(target, v + BIKE.ACCEL * (1 - 0.4 * clamp(v / BIKE.TOP, 0, 1)) * dt);
      else if (v > target) {
        const roll = hard || ((ctx.touch && !fwd ? BIKE.ROLL_TOUCH : BIKE.ROLL) + BIKE.DRAG * Math.abs(v) + 9.81 * slope * BIKE.HILL);
        v = Math.max(Math.min(target, v), v - Math.max(roll, hard ? hard : -1.2) * dt);
      }
      if (v < 0 && !back) v = Math.min(0, v + 4 * dt);
    }
    v = clamp(v, -BIKE.REVERSE, BIKE.TOP * 1.1);
    this.pedalling = fwd && !hard && v > 0.15 && v <= target + 0.3;

    // ---- the move, the bodies and the walls
    const ox = this.pos.x, oz = this.pos.z;
    const p = { x: ox + fx * v * dt, z: oz + fz * v * dt };
    for (const d of ctx.bodies || []) {
      if (d.dead) continue;
      // (a little less than her own 0.35 on foot: the people make way for that circle (people.js
      // _separate), and with a larger one here someone standing in an alley stopped her for good)
      const q = d.bodyPush(d.pos.x, d.pos.z, p.x, p.z, 0.33);
      if (q) { p.x += q.x; p.z += q.z; }
    }
    let turned = 0, lost = 0;
    if (nav.collide) {
      // the front wheel, the back wheel and her own circle; a wall that pushes a wheel aside
      // turns the bicycle along it, and what it stops of her way forward is speed lost
      for (const off of [GEO.FRONT, -GEO.REAR]) {
        const q = { x: p.x + fx * off, z: p.z + fz * off }, qx = q.x, qz = q.z;
        nav.collide(q, GEO.WALL_R);
        if (nav.things) nav.things.push(q, GEO.WALL_R);   // the things in the street (obstacles.js)
        const dx = q.x - qx, dz = q.z - qz;
        if (dx === 0 && dz === 0) continue;
        p.x += dx; p.z += dz;
        const lat = dx * Math.cos(this.heading) + dz * Math.sin(this.heading), along = dx * fx + dz * fz;
        turned += clamp(lat / off, -4 * dt, 4 * dt);
        if (along * Math.sign(v || 1) < 0) lost = Math.max(lost, Math.abs(along));
      }
      nav.collide(p, 0.35);
      solid(nav, p, 0.35, ox, oz);
    }
    if (!standOk(nav, p.x, p.z)) {
      if (standOk(nav, p.x, oz)) p.z = oz;
      else if (standOk(nav, ox, p.z)) p.x = ox;
      else { p.x = ox; p.z = oz; }
    }
    const real = ((p.x - ox) * fx + (p.z - oz) * fz) / Math.max(dt, 1e-4);
    if (Math.abs(real) < Math.abs(v) - 0.01) {
      // held up: the speed is what she really made (a bump when it was a real stop)
      if (Math.abs(v) - Math.abs(real) > 2.5) { this.stats.bumps++; if (this.sound && Math.abs(v) > 3.5) this.sound.play('bike_bump', { x: p.x, y: 0.4, z: p.z }, { gain: clamp(Math.abs(v) / 8, 0.3, 1) }); }
      v = Math.sign(v) * Math.max(0, Math.abs(real));
    }
    this.heading = wrap(this.heading + turned);
    this.pos.x = p.x; this.pos.z = p.z;
    this.v = v;
    this.stats.maxV = Math.max(this.stats.maxV, v);
    if (this.wantOff && Math.abs(v) <= BIKE.OFF_SPEED) { this.dismount('key'); return this._settle(dt, h); }

    // ---- the wheels, the crank, the handlebars and the lean
    this.wheel += (v * dt) / GEO.WHEEL_R;
    if (this.pedalling) this.crank += (v * dt) / (GEO.WHEEL_R * BIKE.GEAR);
    const stopped = Math.abs(v) < 0.5 && !fwd;
    this.down = damp(this.down, stopped || v < -0.05 ? 1 : 0, stopped ? 7 : 12, dt);
    const steerWant = Math.abs(v) > 0.6 ? Math.atan2(GEO.WHEELBASE * this.yawRate, Math.max(Math.abs(v), 1.2)) * Math.sign(v) : this.steerIn * 16 * DEG;
    this.steerVis = damp(this.steerVis, clamp(steerWant, -30 * DEG, 30 * DEG), 14, dt);
    const leanWant = clamp(Math.atan2(v * this.yawRate, 9.81) * 0.85, -BIKE.LEAN_MAX * DEG, BIKE.LEAN_MAX * DEG) - 4.5 * DEG * this.down;
    this.lean = damp(this.lean, leanWant, 9, dt);

    // ---- she goes with it
    h.pos.x = this.pos.x; h.pos.z = this.pos.z;
    h.heading = this.heading;
    h.vel.set(fx * v, fz * v);
    h.speed = damp(h.speed, Math.abs(v), 14, dt);
    h.crouch = false; h.backpedal = false; h.dominant = 'bike';
    if (!h.dead && t - h.lastDamage > 2.5 && h.health < 100) h.health = Math.min(100, h.health + 15 * dt);
    h.hitT = Math.max(0, h.hitT - dt);
    this.k = Math.min(1, this.k + dt / BIKE.MOUNT_S);
    const base = h.actions.stand ? 'stand' : 'idle';
    h.scripted(dt, { [base]: 1 });
    this._setParts(false);
    this._place();
    this._pose(h, smooth(this.k), t);
    // ---- the bell on the fire key (her hands are on the bars, the blaster is away)
    if (input.fire && t - (this._bellT || -9) > 0.45) this._bell(t);
    this._sounds(dt, true);
    return [];
  }

  // the frames after she has stepped off: her own clips again, the pose letting go
  _settle(dt, h) {
    if (h.unscript) h.unscript();
    return [];
  }

  // People in the way (people.js): the nearest one ahead inside the bicycle's width sets a speed
  // she can pass at, hears the bell and steps aside. Returns that speed, or null.
  _people(dt, t, A, fx, fz) {
    const crowd = A.crowd;
    if (!crowd || !crowd.people || this.v < 0.8) return null;
    const rx = -fz, rz = fx;      // her right
    let cap = null;
    for (const p of crowd.people) {
      if (!p.model || !p.model.visible) continue;
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
      const ahead = dx * fx + dz * fz;
      if (ahead < 0.2 || ahead > BIKE.PEOPLE_R) continue;
      const lat = dx * rx + dz * rz;
      if (Math.abs(lat) > BIKE.PEOPLE_W + (p.radius || 0.3)) continue;
      // aside, away from her line (to the right when dead ahead), until she has passed
      let sg = lat >= 0 ? 1 : -1;
      // (the side with room: in an alley the wall may be on the side they stand toward)
      const nav = A.level.nav;
      if (!nav.ok(p.pos.x + rx * sg * 0.7, p.pos.z + rz * sg * 0.7, BITS.hero) && nav.ok(p.pos.x - rx * sg * 0.7, p.pos.z - rz * sg * 0.7, BITS.hero)) sg = -sg;
      p.aside = { x: rx * sg * BIKE.PEOPLE_ASIDE, z: rz * sg * BIKE.PEOPLE_ASIDE };
      const c = BIKE.PEOPLE_SLOW + Math.max(0, ahead - 2.2) * 1.5;
      if (cap == null || c < cap) cap = c;
      if (t - (this._bellT || -9) > 2.2 && ahead < BIKE.PEOPLE_R) this._bell(t);
    }
    return cap;
  }

  _bell(t) {
    this._bellT = t;
    this.stats.bells++;
    if (this.sound) this.sound.play('bike_bell', { x: this.pos.x, y: 1.0, z: this.pos.z }, {});
    this.log({ type: 'bike', name: 'bell' });
  }

  _sounds(dt, riding) {
    if (!this.sound) return;
    const v = Math.abs(this.v);
    const pos = { x: this.pos.x, y: 0.3, z: this.pos.z };
    if (riding && v > 0.4) {
      if (!this._roll || this._roll.dead) this._roll = this.sound.loop('bike_roll', pos, { gain: 0 });
      if (!this._tick || this._tick.dead) this._tick = this.sound.loop('bike_freewheel', pos, { gain: 0 });
    }
    this._rollG = damp(this._rollG || 0, riding ? clamp(v / 8, 0, 1) : 0, 6, dt);
    this._tickG = damp(this._tickG || 0, riding && !this.pedalling && v > 1.2 ? clamp(v / 6, 0.25, 0.8) : 0, 8, dt);
    if (this._roll) { this._roll.setPos(pos); this._roll.setGain(this._rollG); }
    if (this._tick) { this._tick.setPos(pos); this._tick.setGain(this._tickG); }
    if (!riding && this._rollG < 0.01 && this._tickG < 0.01) this._stopLoops();
  }
  _stopLoops() {
    if (this._roll) { this._roll.stop(); this._roll = null; }
    if (this._tick) { this._tick.stop(); this._tick = null; }
    this._rollG = this._tickG = 0;
  }

  // ---------------------------------------------------------------- her pose on the bicycle
  // The saddle slides to her leg length, her hips go on it, the torso leans to the bars, the
  // feet follow the pedals and the hands hold the grips; k blends it all in from where she stood.
  _fit(h, r) {
    if (this._fitFor === h) return;
    this._fitFor = h;
    // the saddle's height: at the pedal's lowest point her leg is LEG_EXT of its length
    const bb = this.parts.crank.position, px = Math.abs(this.parts.pedalL.position.x);
    const ankle = V().set(px, bb.y - this.crankLen + 0.012 + GEO.SOLE + 0.055, bb.z - 0.10);
    const want = GEO.LEG_EXT * r.leg;
    let lo = -0.16, hi = 0.14;
    for (let i = 0; i < 18; i++) {
      const s = (lo + hi) / 2;
      const hip = V().copy(this.saddle0).addScaledVector(this.seatAxis, s);
      hip.y += GEO.HIP_UP + 0.008; hip.x = px * 0.7;
      if (hip.distanceTo(ankle) < want) lo = s; else hi = s;
    }
    this.seat = clamp((lo + hi) / 2, -0.16, 0.14);
    this.parts.saddle.position.copy(this.saddle0).addScaledVector(this.seatAxis, this.seat);
  }

  _pose(h, k, t) {
    const r = riderOf(h);
    if (!r.ok || k <= 0) { h._place(); return; }
    this._fit(h, r);
    const rig = this.rig, M = h.model, root = this.root;
    const bq = root.quaternion;
    const up = V().copy(Y).applyQuaternion(bq), left = V().copy(X).applyQuaternion(bq), fw = V().copy(Z).applyQuaternion(bq);
    // her model: turned with the bicycle (the lean too)
    const hq = Q().setFromAxisAngle(Y, yawOfHeading(h.heading));
    M.quaternion.copy(hq).slerp(bq, k);
    M.position.set(h.pos.x, 0, h.pos.z);
    if (k < 1 && this._from) M.position.set(this._from.x + (h.pos.x - this._from.x) * k, 0, this._from.z + (h.pos.z - this._from.z) * k);
    M.updateMatrixWorld(true);
    // her feet as they stand flat on the ground in the clip, toes forward: the pedals' reference
    const mq = M.getWorldQuaternion(Q()), mqi = mq.clone().invert();
    const flat = {};
    for (const s of ['l', 'r']) {
      const L = r.legs[s];
      const rel = mqi.clone().multiply(L.foot.getWorldQuaternion(Q()));
      let yaw = 0;
      if (L.ball) { const d = L.ball.getWorldPosition(V()).sub(L.foot.getWorldPosition(V())).applyQuaternion(mqi); yaw = Math.atan2(d.x, d.z); }
      flat[s] = Q().setFromAxisAngle(Y, -yaw).multiply(rel);
    }
    // ---- the torso: forward from the hips, more at speed; the head stays up and looks into the turn
    const fast = clamp((Math.abs(this.v) - BIKE.CRUISE) / Math.max(0.1, BIKE.TOP - BIKE.CRUISE), 0, 1);
    const lean = BIKE.TORSO * DEG + BIKE.TORSO_FAST * DEG * fast;
    const rock = Math.sin(this.crank) * 2.2 * DEG * (this.pedalling ? 1 : 0) * k;
    const chest0 = (r.spine[2] || r.pelvis).getWorldQuaternion(Q());   // (the head undoes most of the chest's lean, below)
    turnWorld(rig, r.pelvis, Q().setFromAxisAngle(left, lean * 0.55 * k).premultiply(Q().setFromAxisAngle(fw, rock)));
    if (r.spine[1]) turnWorld(rig, r.spine[1], Q().setFromAxisAngle(left, lean * 0.3 * k));
    if (r.spine[2]) turnWorld(rig, r.spine[2], Q().setFromAxisAngle(left, lean * 0.15 * k).premultiply(Q().setFromAxisAngle(fw, -rock * 0.8)).premultiply(Q().setFromAxisAngle(up, -this.steerVis * 0.45 * k)));
    // ---- her hips on the saddle
    const hipNow = r.legs.l.thigh.getWorldPosition(V()).add(r.legs.r.thigh.getWorldPosition(V())).multiplyScalar(0.5);
    const hipTo = this.pts.saddle.getWorldPosition(V()).addScaledVector(up, GEO.HIP_UP);
    M.position.addScaledVector(hipTo.sub(hipNow), k);
    M.updateMatrixWorld(true);
    let eFoot = 0, eHand = 0;       // how far the feet and hands ended from the pedals and grips (state().fit)
    // ---- the legs: the ball of each foot on its pedal, the knee forward; the left foot down when she stands still
    for (const s of ['l', 'r']) {
      const L = r.legs[s], sg = s === 'l' ? 1 : -1;
      const ph = this.crank + (s === 'l' ? Math.PI : 0);
      const tilt = (8 + 9 * Math.sin(ph + 0.5)) * DEG;                       // the heel a little up, more at the back of the stroke
      const footQ = bq.clone().multiply(Q().setFromAxisAngle(X, tilt)).multiply(flat[s]);
      const ball = (s === 'l' ? this.pts.pedalL : this.pts.pedalR).getWorldPosition(V()).addScaledVector(up, GEO.SOLE);
      const off = L.ball ? L.ball.position.clone().multiplyScalar(r.scale).applyQuaternion(footQ) : V();
      const ankle = ball.clone().sub(off);
      if (s === 'l' && this.down > 0.001) {
        // (the ground beside the bicycle, flat in the world: the bicycle leans toward this foot)
        const gq = Q().setFromAxisAngle(Y, yawOfHeading(this.heading)).multiply(Q().setFromAxisAngle(Y, 12 * DEG)).multiply(flat[s]);
        const g = V().set(this.pos.x, 0, this.pos.z).addScaledVector(left, 0.27).addScaledVector(fw, 0.02);
        g.y = r.ankleY;
        ankle.lerp(g, smooth(this.down));
        footQ.slerp(gq, smooth(this.down));
      }
      const pole = L.thigh.getWorldPosition(V()).addScaledVector(fw, 1.0).addScaledVector(left, sg * 0.10).addScaledVector(up, 0.25);
      ik2(rig, L.thigh, L.calf, L.foot, V().lerpVectors(L.foot.getWorldPosition(V()), ankle, k), pole);
      setWorldQuat(rig, L.foot, L.foot.getWorldQuaternion(Q()).slerp(footQ, k));
      if (L.ball && !(s === 'l' && this.down > 0.001)) eFoot = Math.max(eFoot, L.ball.getWorldPosition(V()).distanceTo(ball));
    }
    // ---- the arms: the palms on the grips, the fingers round them
    const grip = (s) => {
      const g = (s === 'l' ? this.pts.gripL : this.pts.gripR).getWorldPosition(V());
      const ax = (s === 'l' ? this.pts.gripxL : this.pts.gripxR).getWorldPosition(V()).sub(g).normalize();
      const f0 = s === 'l' ? V().crossVectors(ax, up) : V().crossVectors(up, ax);
      f0.normalize();
      const c = Math.cos(GEO.FINGER_DOWN), sn = Math.sin(GEO.FINGER_DOWN);
      const f = f0.clone().multiplyScalar(c).addScaledVector(up, -sn);
      const p = up.clone().multiplyScalar(-c).addScaledVector(f0, -sn);
      return { f, p, wrist: g.clone().addScaledVector(f, -GEO.PALM * r.scale).addScaledVector(p, -GEO.PALM_T * r.scale) };
    };
    // a grip further off than the arm is long (the bars turned): she leans to it from the chest, twice over
    for (let it = 0; it < 2; it++) {
      let over = 0;
      for (const s of ['l', 'r']) over = Math.max(over, r.arms[s].upper.getWorldPosition(V()).distanceTo(grip(s).wrist) - 0.965 * r.arm);
      if (over <= 0 || !r.spine[1]) break;
      turnWorld(rig, r.spine[1], Q().setFromAxisAngle(left, Math.min(0.5, over / (0.3 * r.scale)) * k));
    }
    // the head: up again by most of what the chest leaned, a little into the turn, level in the lean
    if (r.head) {
      const lay = (r.spine[2] || r.pelvis).getWorldQuaternion(Q()).multiply(chest0.invert());
      turnWorld(rig, r.head, Q().slerp(lay.invert(), 0.85).premultiply(Q().setFromAxisAngle(up, -this.steerIn * 16 * DEG * k)));
    }
    for (const s of ['l', 'r']) {
      const Ar = r.arms[s], sg = s === 'l' ? 1 : -1;
      const { f, p, wrist } = grip(s);
      const sh = Ar.upper.getWorldPosition(V());
      const pole = sh.clone().addScaledVector(left, sg * 0.55).addScaledVector(up, -0.6).addScaledVector(fw, -0.45);
      ik2(rig, Ar.upper, Ar.lower, Ar.hand, V().lerpVectors(Ar.hand.getWorldPosition(V()), wrist, k), pole);
      eHand = Math.max(eHand, Ar.hand.getWorldPosition(V()).distanceTo(wrist));
      const hw = frameRot(Ar.frame, { f, p, t: V().crossVectors(f, p) });
      setWorldQuat(rig, Ar.hand, Ar.hand.getWorldQuaternion(Q()).slerp(hw, k));
      // the fingers curl toward the palm, joint by joint, in the hand's own frame
      const axis = V().crossVectors(Ar.frame.f, Ar.frame.p).normalize();
      for (const chain of Ar.fingers) {
        const a = axis.clone();
        chain.forEach((b, i) => {
          rig.keep(b);
          b.quaternion.premultiply(Q().setFromAxisAngle(a, GEO.CURL[i] * DEG * k));
          a.applyQuaternion(b.quaternion.clone().invert());
        });
      }
      if (Ar.thumb[0]) {
        const a = Ar.frame.f.clone();
        rig.keep(Ar.thumb[0]);
        Ar.thumb[0].quaternion.premultiply(Q().setFromAxisAngle(a, (s === 'l' ? 1 : -1) * 38 * DEG * k));
        if (Ar.thumb[1]) { rig.keep(Ar.thumb[1]); Ar.thumb[1].quaternion.premultiply(Q().setFromAxisAngle(axis.clone().applyQuaternion(Ar.thumb[0].quaternion.clone().invert()), 30 * DEG * k)); }
      }
    }
    M.updateMatrixWorld(true);
    if (k >= 1) { this.fit.foot = eFoot; this.fit.hand = eHand; this.fit.maxFoot = Math.max(this.fit.maxFoot, eFoot); this.fit.maxHand = Math.max(this.fit.maxHand, eHand); }
  }

  // ---------------------------------------------------------------- every frame
  // The parked bicycle, the pose letting go after she steps off, the prompt and the sounds.
  // ctx: { t, camera, playing }
  update(dt, ctx) {
    if (!this.ready) return;
    const on = this.on;
    if (this.root.visible !== on) this.root.visible = on;
    if (this.shop.visible !== on) this.shop.visible = on;
    if (!on) { this._hidePrompt(); this._stopLoops(); return; }
    const h = this.env.hero();
    if (!this.riding) {
      // parked: on its stand, leaning left, the bars turned; the wheels run out
      this.v = 0;
      this.lean = damp(this.lean, -8 * DEG, 8, dt);
      this.steerVis = damp(this.steerVis, -22 * DEG, 6, dt);
      this.down = 0;
      this._setParts(true);
      this._place();
      if (this.k > 0 && h) {
        // her pose lets go: hero.update() has run with her own clips, this lays what is left over them
        this.k = Math.max(0, this.k - dt / (BIKE.MOUNT_S * 0.8));
        this._from = null;
        if (this.k > 0) this._pose(h, smooth(this.k), ctx.t);
      }
      this._sounds(dt, false);
    }
    this._showPrompt(ctx);
  }
  // ---------------------------------------------------------------- the prompt, the key and the tap
  _prompt() {
    keyCapCss();
    const el = document.createElement('div');
    el.className = 'side-prompt bike-prompt';
    el.innerHTML = '<b>E</b>';
    el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.act(); });
    this.promptEl = el;
  }
  _hidePrompt() { if (this.promptEl && !this.promptEl.hidden) this.promptEl.hidden = true; this.target = null; }
  // where the thing E would take is on the screen (px), or null
  _screen(camera) {
    const what = this.offer();
    if (!what) return null;
    const at = what === 'own' ? this.pos : this.slotAt(BIKE.SHOP_SLOTS.length - 1);
    const v = V().set(at.x, 1.05 + (this.env.lift ? this.env.lift(at.x, at.z) : 0), at.z).project(camera);
    if (v.z > 1) return null;
    return { what, x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }
  _showPrompt(ctx) {
    const el = this.promptEl;
    if (!el) return;
    const sc = ctx.playing && ctx.camera ? this._screen(ctx.camera) : null;
    this.target = sc;
    if (!sc) { if (!el.hidden) el.hidden = true; return; }
    el.hidden = false;
    el.style.left = (sc.x + 26).toFixed(0) + 'px';
    el.style.top = sc.y.toFixed(0) + 'px';
  }
  _keys() {
    if (typeof addEventListener === 'undefined') return;
    // E: off the bicycle, or onto it; where a person stands to be talked to (sido/index.js) the talk wins
    addEventListener('keydown', (e) => {
      if (e.repeat || e.code !== 'KeyE' || !this.ready || this.env.phase() !== 'play') return;
      const A = this.env.area();
      if (!this.riding && A.side && A.side.target) return;
      if (!this.riding && !this.offer()) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.act();
    }, true);
    // a tap on the bicycle (touch)
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || !this.ready || this.riding || !this.target || this.env.phase() !== 'play') return;
      // (not in the left half: there a finger is the stick's thumb, and a thumb that landed near the
      // bicycle put her on it; the button Cykla is always there)
      if (e.clientX < innerWidth * 0.5 || Math.hypot(e.clientX - this.target.x, e.clientY - (this.target.y + 30)) > 80) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.act();
    }, true);
  }

  // ---------------------------------------------------------------- for the tests (hooks.js __game.bike())
  state() {
    const r2 = (x) => Math.round(x * 100) / 100;
    return {
      ready: this.ready, on: this.ready && this.on, riding: this.riding, x: r2(this.pos.x), z: r2(this.pos.z), heading: r2(((this.heading / DEG) % 360 + 360) % 360),
      v: r2(this.v), lean: r2(this.lean / DEG), steer: r2(this.steerVis / DEG), crank: r2(this.crank), k: r2(this.k), down: r2(this.down),
      slot: this.slot, colour: this.colour % BIKE.COLOURS.length, offer: this.ready ? this.offer() : null, blocked: this.ready ? this.blocked() : null,
      prompt: !!(this.promptEl && !this.promptEl.hidden), target: this.target ? { x: Math.round(this.target.x), y: Math.round(this.target.y) } : null,
      label: this.ready ? this.label() : null, seat: r2(this.seat || 0), stats: { ...this.stats, maxV: r2(this.stats.maxV) },
      shop: this.slotAt(BIKE.SHOP_SLOTS.length - 1), pedalling: !!this.pedalling,
      fit: { foot: +this.fit.foot.toFixed(3), hand: +this.fit.hand.toFixed(3), maxFoot: +this.fit.maxFoot.toFixed(3), maxHand: +this.fit.maxHand.toFixed(3) },
    };
  }
}
