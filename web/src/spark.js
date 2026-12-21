// The kick scooter by Mormor's house on Skeppsholmen (Kim 2026-12-14: "det ska också finnas en
// spark på skeppsholmen vid mormors hus, den ska gå lika snabbt som cykeln. det är en mekanisk
// spark, inte en elspark."). docs/fordon.md, Sparkcykeln.
//
// It is the bicycle's class (bike.js) with its own model, measures and pose: taken with E, the tap
// or the touch button, steered in an arc, braked by itself before walls and people, left with E
// where she stops; home again by Mormor's house as the motorcycle is at Mynttorget (vehicles.js
// Motor, HOME_BACK). It goes twice as fast as she runs (Kim 2026-12-21: "den ska gå dubbelt så
// fort som att springa"): its speeds and what follows from them are its own numbers in SPARK, the
// rest is the bicycle's (SPARK spreads BIKE). What else is its own: it lives on Skeppsholmen and
// Kastellholmen (REGION), she stands on the deck and kicks, there is no motor and no sound of one,
// only the tyres on the gravel and her foot against the ground.
//
//   new Spark({ scene, sound, log, env })      (game/boot.js, one of the garage's: vehicles.js Garage)
//
// She has no scooter clip: her standing clip is the base, and each frame her hips are set over the
// deck, her left foot on it, her hands on the grips (bike.js _hands) and her right foot where the
// kick has it: on the deck behind the left one while she rolls or stands, and out to the ground
// beside the deck, back along it and up again while she kicks (_kick).

import * as THREE from 'three';
import { BIKE, GEO, Q, V, ik2, riderOf, setWorldQuat, smooth, turnWorld } from './bike.js';
import { Motor } from './vehicles.js';
import { DEG, clamp, damp, yawOfHeading } from './util.js';

// ---------------------------------------------------------------- rattarna: sparkcykeln
// Everything about how the kick scooter feels. Change a number, save, and try it.
export const SPARK = {
  // ---- det som inte står här nedanför är cykelns, tal för tal (bike.js BIKE) ----
  ...BIKE,
  // ---- fart (meter per sekund): dubbelt så fort som hon springer (Kim 2026-12-21). Till fots joggar hon 5,0 och
  // springer 7,5 (hero.js JOG och SPRINT); talen här är de dubbla, skrivna för hand: ändras hennes löpfarter ändras de här
  CRUISE: 10.0,         // W, eller spaken en bit ut: dubbla joggen
  TOP: 15.0,            // W + Shift, eller spaken långt ut: dubbla sprinten (54 km/h)
  // ---- det som följer med farten. Cykeln går 10 som mest; där det står "gånger 1,5" tar det lika många sekunder som på cykeln ----
  ACCEL: 6.3,           // hur fort hon kommer upp i fart: cykelns 4,2 gånger 1,5 (tre sekunder från stilla till högsta fart, som förut)
  BRAKE: 16.5,          // S bromsar: cykelns 11 gånger 1,5 (en sekund från högsta fart till stilla, som förut)
  ROLL: 0.9,            // hur fort den tappar fart när hon slutar sparka: cykelns 0,6 gånger 1,5
  ROLL_TOUCH: 5.5,      // med fingrar (ingen broms på skärmen): så fort stannar den när tummen släpper spaken (cykelns 2,6 gav 16 m från 10 m/s; det här ger 18 m från 15)
  GRIP: 12.75,          // hur tvärt hon kan svänga i fart: cykelns 8,5 gånger 1,5 (lika många grader per sekund i högsta fart som förut)
  // folk och djur i vägen: hon ser dem så långt fram som hon behöver för att hinna sakta in (motorcykelns tre tal,
  // bike.js _people). Cykelns fasta 7 m räckte till 10 m/s; i 15 var däcket en meter från en ko i 10,6 m/s
  PEOPLE_DECEL: 8,      // så hårt saktar den in för någon i vägen (m/s per sekund): därav hur långt fram hon ser dem
  PEOPLE_GAP: 2.6,      // meter från sparkcykelns mitt där den har saktat in klart
  PEOPLE_BRAKE: 13,     // så hårt bromsar den som mest för någon i vägen
  // ---- sparken (benet som sparkar är det högra; det vänstra står på plattan) ----
  KICK_GAP_START: 0.04, // sekunder mellan två sparkar när hon tar fart (täta sparkar)
  KICK_GAP_CRUISE: 1.0,  // sekunder mellan två sparkar när hon håller farten (glesa)
  KICK_ACC: 2.0,        // m/s per sekund: så fort farten ska öka för att sparkarna ska vara som tätast
  KICK_REACH_S: 0.16,   // sekunder från plattan till marken
  KICK_STANCE_S: 0.30,  // sekunder som foten är i marken som längst (från stilla). I fart står foten still mot marken och lämnar den när steget är slut: 0,025 s i 15 m/s
  KICK_STRIDE: 0.38,    // meter som foten går bakåt längs marken, som längst
  KICK_FOLLOW_S: 0.14,  // sekunder som foten svingar ut bakåt efter frånskjutet
  KICK_BACK_S: 0.24,    // sekunder tillbaka till plattan
  KICK_OUT: 0.16,       // meter till höger om sparkcykelns mitt där foten sätts i
  KICK_AHEAD: 0.10,     // meter framför sparkcykelns mitt där foten sätts i
  KICK_LIFT: 0.20,      // meter som fotleden lyfts bakom henne efter frånskjutet
  KICK_LEAN: 10,        // grader lutning i en sväng över vilken hon inte börjar en spark (hon rullar genom svängen)
  // ---- kroppen ----
  LEG_GLIDE: 0.955,     // hur sträckta benen är när hon rullar (1 = raka)
  LEG_KICK: 0.865,      // ... och benet hon står på när den andra foten är i marken (hon sjunker ner i sparken)
  TORSO: 8,             // grader framåtlutning när hon rullar
  TORSO_FAST: 3,        // grader till i högsta fart
  TORSO_KICK: 11,       // grader till medan hon sparkar
  HIP_BACK: 0.05,       // meter bakom sparkcykelns mitt som höfterna är när hon rullar ...
  HIP_KICK: 0.07,       // ... och så mycket längre fram i sparken (över foten hon står på)
  BAR_OVER_HIP: 0.10,   // meter över höften som styret ställs (styrstången skjuts ut efter hennes längd)
  FOOT_DOWN: false,     // stilla står hon kvar med båda fötterna på plattan
  PARK_LEAN: -9,        // grader den lutar på stödet
  PARK_STEER: -18,      // grader styret är vridet när den står
  PROMPT_Y: 0.9,        // meter över marken där E visas
  // ---- var den står: vid mormors hus (boningshuset på gården), mot väggen till vänster om köksdörren, nosen längs väggen ----
  HOME: { x: 1001.57, z: -30.83, heading: 80.4 },
  HOME_BACK: 70,        // meter: går hon så här nära mormors hus när sparkcykeln står längre bort än så från henne, står den hemma igen
  COLOURS: [0xe2531a],  // lacken: orange, syns mot grus och gräs
  // ---- (not for tuning) ----
  KIND: 'spark', FILE: '/assets/spark.glb', ROOT: 'Spark', LOG: 'spark', OWNER: 'spark', REGION: 'skeppsholmen',
  WORD_ON: 'Åk', WORD_OFF: 'Kliv av', FIRE_WORD: 'Plinga', SHOP_SLOTS: null,
};

// Where things are on the model (metres; blender/spark.py), not for tuning by feel.
export const SPARK_GEO = {
  ...GEO,
  // (the axles are 0.43 m ahead of its middle and 0.40 m behind, the tyres end 0.53 and 0.50 m out)
  WHEEL_R: 0.10, WHEELBASE: 0.83, FRONT: 0.43, REAR: 0.40, WALL_R: 0.2, BODY_R: 0.35, THING_HW: 0.13,
  SIDE: 0.5,
  DECK: 0.095,            // the deck's top over the ground
  // the circles along the wheels that an animal is kept out of, beside her own at the middle: [along, radius]
  // (bike.js ride and shell; the farm's animals step out of them too, farm.js). They reach 0.1 m past the tyres' ends.
  WHEELS: [[0.41, 0.22], [0.2, 0.22], [-0.2, 0.22], [-0.38, 0.22]],
};

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const lerp = (a, b, u) => a + (b - a) * u;

export class Spark extends Motor {
  constructor(o) {
    super(o, SPARK, SPARK_GEO);
    // the kick: ph 'deck' (the foot stands on the deck), 'reach', 'stance', 'follow', 'back'; f, s, y: the kicking
    // foot's ankle ahead of the scooter's middle, to her right of it and over the ground (m); pitch: toes down (rad)
    // (slide: the furthest the foot has moved over the ground while it was down, m; down: where it landed)
    this.kick = { ph: 'deck', t: 0, gap: 0, n: 0, w: 0, acc: 0, v0: 0, f: 0, s: 0, y: 0, pitch: 0, from: null, air: 0, slide: 0, down: null };
    this.stats.kicks = 0;
  }

  // ---------------------------------------------------------------- the model
  _bind(N) {
    this.parts = { steer: N('Steer'), wheelF: N('WheelF'), wheelR: N('WheelR'), stand: N('Stand'), stem: N('Stem') };
    this.pts = { gripL: N('P_grip_l'), gripR: N('P_grip_r'), gripxL: N('P_gripx_l'), gripxR: N('P_gripx_r'), footF: N('P_foot_f'), footB: N('P_foot_b') };
    this.steerAxis = V().subVectors(N('SteerTop').position, this.parts.steer.position).normalize();
    // (the bar slides along the column: Stem is the column's child, StemAxis a point further up it from Stem's origin)
    const stem = this.parts.stem, top = N('StemAxis');
    this.stem0 = stem.position.clone();
    this.stemAxis = V().subVectors(top.position, V().addVectors(this.parts.steer.position, stem.position)).normalize();
    this.barY = this.parts.steer.position.y + stem.position.y;     // the grips' height over the ground at the middle setting
  }
  _setParts(parked) {
    const P = this.parts;
    P.wheelF.rotation.x = P.wheelR.rotation.x = this.wheel;
    P.steer.quaternion.setFromAxisAngle(this.steerAxis, -this.steerVis);
    P.stand.visible = parked;
  }
  // the bar to her height: BAR_OVER_HIP over her hips as she stands on the deck
  _fit(h, r) {
    if (this._fitFor === h) return;
    this._fitFor = h;
    this.seat = 0;
    if (!r || !r.ok) return;
    const hip = this.G.DECK + r.ankleY + this.C.LEG_GLIDE * r.leg;
    this.bar = clamp((hip + this.C.BAR_OVER_HIP - this.barY) / Math.max(0.2, this.stemAxis.y), -0.14, 0.12);
    this.parts.stem.position.copy(this.stem0).addScaledVector(this.stemAxis, this.bar);
  }

  // ---------------------------------------------------------------- the sounds: the tyres on the ground, no motor
  _sounds(dt, riding) {
    if (!this.sound) return;
    const v = Math.abs(this.v), pos = { x: this.pos.x, y: 0.2, z: this.pos.z };
    if (riding && v > 0.4 && (!this._roll || this._roll.dead)) this._roll = this.sound.loop('bike_roll', pos, { gain: 0 });
    this._rollG = damp(this._rollG || 0, riding ? clamp(v / 8, 0, 1) * 0.8 : 0, 6, dt);
    if (this._roll) { this._roll.setPos(pos); this._roll.setGain(this._rollG); }
    if (!riding && this._rollG < 0.01) this._stopLoops();
  }
  _stopLoops() {
    if (this._roll) { this._roll.stop(); this._roll = null; }
    this._rollG = 0;
  }
  mount() {
    const ok = super.mount();
    if (ok) { const K = this.kick; K.ph = 'deck'; K.t = 0; K.gap = 0; K.w = 0; K.acc = 0; K.v0 = 0; this._poseT = null; }
    return ok;
  }

  // ---------------------------------------------------------------- the farm's animals in her way
  // As a vehicle with people in Gamla stan (bike.js _people), with the same numbers: the nearest animal ahead inside
  // the scooter's width sets a speed she can pass at, hears the bell and steps aside (farm.js _separate). One that
  // cannot step aside holds the scooter (farm.js bodies): she does not ride through it.
  // She sees them as far ahead as she needs to slow down in (PEOPLE_DECEL, as the motorcycle sees people): 16.7 m at
  // 15 m/s. With the bicycle's fixed 7 m the tyre was a metre from a cow at 10.6 m/s, and the cow had stepped 1.4 m.
  _people(dt, t, A, fx, fz, bodies) {
    let cap = super._people(dt, t, A, fx, fz, bodies);
    const farm = A.farm, C = this.C;
    if (!farm || !farm.animals || this.v < 0.8) return cap;
    const rx = -fz, rz = fx;
    const far = Math.max(C.PEOPLE_R, (this.v * this.v) / (2 * C.PEOPLE_DECEL) + C.PEOPLE_GAP);
    for (const a of farm.animals) {
      if (a.hidden) continue;
      const dx = a.pos.x - this.pos.x, dz = a.pos.z - this.pos.z, r = a.S.r;
      const ahead = dx * fx + dz * fz, lat = dx * rx + dz * rz;
      if (ahead < 0.2 || ahead > far + r || Math.abs(lat) > C.PEOPLE_W + r) continue;
      const sg = lat >= 0 ? 1 : -1;
      a.aside = { x: rx * sg * C.PEOPLE_ASIDE, z: rz * sg * C.PEOPLE_ASIDE, until: t + 0.2 };
      // (down to PEOPLE_SLOW at PEOPLE_GAP from the animal's near side, slowing PEOPLE_DECEL on the way there)
      const c = Math.sqrt(C.PEOPLE_SLOW * C.PEOPLE_SLOW + 2 * C.PEOPLE_DECEL * Math.max(0, ahead - r - C.PEOPLE_GAP));
      if (cap == null || c < cap) { cap = c; this._blockLat = lat; }
      if (t - (this._bellT || -9) > 2.2) this._bell(t);
    }
    return cap;
  }

  // ---------------------------------------------------------------- the kick
  // The kicking foot's ankle for this frame. While she takes speed the kicks follow each other at
  // once; holding her speed she kicks now and then and stands on the deck between; rolling without
  // the gas, braking or standing still both feet are on the deck. In the ground the foot goes back
  // under her exactly as fast as the ground does, so it stands still on the ground, and it leaves
  // the ground when the stride is used up: at speed the contact is short (15 m/s: 0.025 s, two
  // frames). Held to the leg's own pace (4.2 m/s at most, 0.09 s in the ground) it slid 0.44 m over
  // the ground in each kick at 10 m/s and 0.87 m at 15 (scripts/spark_fart_prov.mjs).
  _kick(dt, r) {
    const C = this.C, K = this.kick, v = Math.abs(this.v);
    const deck = { f: this._deckB.f, s: this._deckB.s, y: this.G.DECK + r.ankleY, pitch: 0 };
    K.acc = damp(K.acc, clamp((v - K.v0) / Math.max(dt, 1e-3), -6, 6), 6, dt);
    K.v0 = v;
    K.t += dt;
    const go = (ph) => { K.ph = ph; K.t = 0; K.from = { f: K.f, s: K.s, y: K.y, pitch: K.pitch }; };
    const to = (T, u, arc = 0) => {
      const e = smooth(u), F = K.from;
      K.f = lerp(F.f, T.f, e); K.s = lerp(F.s, T.s, e); K.y = lerp(F.y, T.y, e) + arc * Math.sin(Math.PI * clamp(u, 0, 1)); K.pitch = lerp(F.pitch, T.pitch, e);
    };
    if (K.ph === 'deck') {
      K.f = deck.f; K.s = deck.s; K.y = deck.y; K.pitch = 0;
      K.gap -= dt;
      // (not leaned over in a turn: the foot would not reach the ground beside the deck, and nobody kicks there)
      if (this.riding && this.pedalling && this.v > 0.15 && K.gap <= 0 && Math.abs(this.lean) < C.KICK_LEAN * DEG) go('reach');
    }
    if (K.ph === 'reach') {
      // (the gas let go before the foot is down: back to the deck)
      if (!this.pedalling || Math.abs(this.lean) > C.KICK_LEAN * 1.5 * DEG) go('back');
      else {
        to({ f: C.KICK_AHEAD, s: C.KICK_OUT, y: r.ankleY + 0.015, pitch: 4 * DEG }, K.t / C.KICK_REACH_S, 0.035);
        if (K.t >= C.KICK_REACH_S) {
          go('stance'); K.n++; this.stats.kicks++;
          K.T = Math.min(C.KICK_STRIDE / Math.max(v, 0.3), C.KICK_STANCE_S);
          if (this.sound) this.sound.play('step_hero_jog', { x: this.pos.x, y: 0, z: this.pos.z }, { gain: 0.75 });
        }
      }
    } else if (K.ph === 'stance') {
      const step = v * dt;      // what the ground went under her this frame
      // (its time is up, the stride is used up, or she leans into a turn: off the ground now, and this frame is
      // the swing's first, not one more on the ground: the foot would be dragged what the ground went)
      if (K.t >= K.T || K.f - step < C.KICK_AHEAD - C.KICK_STRIDE || Math.abs(this.lean) > C.KICK_LEAN * 1.5 * DEG) { go('follow'); K.t = dt; }
      else {
        K.f -= step;
        // the heel lifts through the push: she leaves the ground off her toes
        const u = Math.max(clamp(K.t / K.T, 0, 1), clamp((C.KICK_AHEAD - K.f) / C.KICK_STRIDE, 0, 1));
        K.pitch = lerp(4, 38, u * u) * DEG;
        K.y = r.ankleY + 0.015 + 0.075 * u * u;
      }
    }
    if (K.ph === 'follow') {
      to({ f: K.from.f - 0.16, s: C.KICK_OUT - 0.03, y: r.ankleY + C.KICK_LIFT, pitch: 55 * DEG }, K.t / C.KICK_FOLLOW_S);
      if (K.t >= C.KICK_FOLLOW_S) go('back');
    } else if (K.ph === 'back') {
      to(deck, K.t / C.KICK_BACK_S, 0.03);
      if (K.t >= C.KICK_BACK_S) {
        K.ph = 'deck'; K.t = 0;
        // the next one: at once while she takes speed, after a while on the deck when she holds it
        K.gap = lerp(C.KICK_GAP_CRUISE, C.KICK_GAP_START, clamp(K.acc / C.KICK_ACC, 0, 1));
      }
    }
    // how much of the kick is in her body: she sinks on the standing leg and leans into it
    const want = K.ph === 'reach' || K.ph === 'stance' ? 1 : K.ph === 'follow' ? 0.55 : 0;
    K.w = damp(K.w, want, want > K.w ? 16 : 9, dt);
  }

  // ---------------------------------------------------------------- her pose on the scooter
  _pose(h, k, t) {
    const r = riderOf(h);
    if (!r.ok || k <= 0) { h._place(); return; }
    this._fit(h, r);
    const C = this.C, G = this.G, K = this.kick, rig = this.rig, M = h.model, root = this.root;
    if (!this._deckB) {
      // her feet's places on the deck, in the scooter's frame (m ahead of its middle, to her right)
      const a = this.pts.footF.position, b = this.pts.footB.position;
      this._deckF = { f: a.z, s: -a.x }; this._deckB = { f: b.z, s: -b.x };
    }
    const dt = this._poseT == null ? 0 : clamp(t - this._poseT, 0, 0.05);
    this._poseT = t;
    this._kick(dt, r);
    const bq = root.quaternion;
    const up = V().copy(Y).applyQuaternion(bq), left = V().copy(X).applyQuaternion(bq), fw = V().copy(Z).applyQuaternion(bq);
    // her model: turned with the scooter (the lean too)
    const hq = Q().setFromAxisAngle(Y, yawOfHeading(h.heading));
    M.quaternion.copy(hq).slerp(bq, k);
    M.position.set(h.pos.x, 0, h.pos.z);
    if (k < 1 && this._from) M.position.set(this._from.x + (h.pos.x - this._from.x) * k, 0, this._from.z + (h.pos.z - this._from.z) * k);
    M.updateMatrixWorld(true);
    // her feet as they stand flat on the ground in the clip, toes forward
    const mqi = M.getWorldQuaternion(Q()).invert();
    const flat = {};
    for (const s of ['l', 'r']) {
      const L = r.legs[s];
      const rel = mqi.clone().multiply(L.foot.getWorldQuaternion(Q()));
      let yaw = 0;
      if (L.ball) { const d = L.ball.getWorldPosition(V()).sub(L.foot.getWorldPosition(V())).applyQuaternion(mqi); yaw = Math.atan2(d.x, d.z); }
      flat[s] = Q().setFromAxisAngle(Y, -yaw).multiply(rel);
    }
    // ---- the torso: a little forward, more at speed and in the kick; the hips turn a little with the kicking leg
    const fast = clamp((Math.abs(this.v) - C.CRUISE) / Math.max(0.1, C.TOP - C.CRUISE), 0, 1);
    const lean = (C.TORSO + C.TORSO_FAST * fast + C.TORSO_KICK * K.w) * DEG;
    const swing = clamp((K.f - this._deckB.f) / 0.4, -1, 1) * (K.ph === 'deck' ? 0 : 1) * 7 * DEG;      // the right hip forward with the foot, back with it
    const chest0 = (r.spine[2] || r.pelvis).getWorldQuaternion(Q());
    turnWorld(rig, r.pelvis, Q().setFromAxisAngle(left, lean * 0.5 * k).premultiply(Q().setFromAxisAngle(up, swing * k)).premultiply(Q().setFromAxisAngle(fw, 3.5 * DEG * K.w * k)));
    if (r.spine[1]) turnWorld(rig, r.spine[1], Q().setFromAxisAngle(left, lean * 0.32 * k).premultiply(Q().setFromAxisAngle(up, -swing * 0.6 * k)));
    if (r.spine[2]) turnWorld(rig, r.spine[2], Q().setFromAxisAngle(left, lean * 0.18 * k).premultiply(Q().setFromAxisAngle(up, (-swing * 0.4 - this.steerVis * 0.4) * k)));
    // ---- her hips over the deck: as high as the standing leg's stretch has them, lower in the kick
    const at = (f, s, y) => V().copy(root.position).addScaledVector(fw, f).addScaledVector(left, -s).addScaledVector(up, y);
    const ext = lerp(C.LEG_GLIDE, C.LEG_KICK, K.w);
    const hipNow = r.legs.l.thigh.getWorldPosition(V()).add(r.legs.r.thigh.getWorldPosition(V())).multiplyScalar(0.5);
    const hipTo = at(-C.HIP_BACK + C.HIP_KICK * K.w, 0.01 * K.w, G.DECK + r.ankleY + ext * r.leg);
    M.position.addScaledVector(hipTo.sub(hipNow), k);
    M.updateMatrixWorld(true);
    // ---- the legs: the left foot on the deck, the right one where the kick has it
    let eFoot = 0, air = 0;
    for (const s of ['l', 'r']) {
      const L = r.legs[s], sg = s === 'l' ? 1 : -1;
      let ankle, footQ;
      if (s === 'l') {
        ankle = at(this._deckF.f, this._deckF.s, G.DECK + r.ankleY);
        footQ = bq.clone().multiply(Q().setFromAxisAngle(Y, 6 * DEG)).multiply(flat[s]);
      } else {
        // (on the deck in the scooter's frame, it leans with it; on the ground in the world's, flat: weighed by how far out the foot is)
        const out = clamp((K.s - this._deckB.s) / Math.max(0.01, C.KICK_OUT - this._deckB.s), 0, 1);
        const inFrame = at(K.f, K.s, K.y);
        const fx = Math.sin(this.heading), fz = -Math.cos(this.heading);
        const flatAt = V().set(this.pos.x + fx * K.f + Math.cos(this.heading) * K.s, K.y, this.pos.z + fz * K.f + Math.sin(this.heading) * K.s);
        // (in the ground it stands where it landed: how far from there it is now)
        if (K.ph !== 'stance') K.down = null;
        else if (!K.down) K.down = { x: flatAt.x, z: flatAt.z };
        else K.slide = Math.max(K.slide, Math.hypot(flatAt.x - K.down.x, flatAt.z - K.down.z));
        ankle = inFrame.lerp(flatAt, out);
        const yawOut = lerp(-24, -6, out) * DEG;                    // on the deck the foot stands turned out behind the other
        const base = bq.clone().slerp(Q().setFromAxisAngle(Y, yawOfHeading(this.heading)), out);
        footQ = base.multiply(Q().setFromAxisAngle(Y, yawOut)).multiply(Q().setFromAxisAngle(X, K.pitch)).multiply(flat[s]);
      }
      const pole = L.thigh.getWorldPosition(V()).addScaledVector(fw, 1.0).addScaledVector(left, sg * 0.12).addScaledVector(up, 0.2);
      ik2(rig, L.thigh, L.calf, L.foot, V().lerpVectors(L.foot.getWorldPosition(V()), ankle, k), pole);
      setWorldQuat(rig, L.foot, L.foot.getWorldQuaternion(Q()).slerp(footQ, k));
      const miss = L.foot.getWorldPosition(V()).distanceTo(ankle);
      if (s === 'l') eFoot = miss; else if (K.ph === 'stance') air = miss;
    }
    K.air = air;
    // ---- the arms: the palms on the grips (bike.js)
    const eHand = this._hands(r, k, up, left, fw, chest0);
    M.updateMatrixWorld(true);
    if (k >= 1) {
      this.fit.foot = Math.max(eFoot, air); this.fit.hand = eHand;
      this.fit.maxFoot = Math.max(this.fit.maxFoot, eFoot, air); this.fit.maxHand = Math.max(this.fit.maxHand, eHand);
    }
  }

  state() {
    const K = this.kick, r3 = (x) => +x.toFixed(3);
    return { ...super.state(), bar: r3(this.bar || 0), kick: { ph: K.ph, n: K.n, w: r3(K.w), f: r3(K.f), s: r3(K.s), y: r3(K.y), air: r3(K.air), acc: r3(K.acc), slide: r3(K.slide) } };
  }
}
