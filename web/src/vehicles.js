// The motorcycle at Mynttorget and the car at Slussen (Kim 2026-12-06: "lägg in att man ska kunna
// hämta en motorcykel vid mynttorget och en bil vid slusstorget. dom ska gå snabbt."), and the
// garage that holds them and the bicycle for the frame (game/update.js, game/touch.js).
// docs/fordon.md.
//
// Both are the bicycle's class (bike.js) with their own numbers and model: taken with E, the
// tap or the touch button, steered in an arc, braked by themselves before walls and people,
// left with E where she stops. What is theirs: the engine's sound, the horn on the fire key, the
// pose without pedalling, the car's four corners against the walls and its rule for alleys.
//
//   W.rides = new Garage([bike, new Motorcycle({...}), new Car({...})]);
//   W.rides.guard() / restore() / before(R) / controls(dt, input, R) / ride(dt, t, input, ctx)
//   W.rides.update(dt, ctx) / act() / label() / bodies() / riding / on / ready

import * as THREE from 'three';
import { BIKE, GEO, Bike } from './bike.js';
import { BITS } from './nav.js';
import { DEG, clamp, damp, dist2 } from './util.js';

// ---------------------------------------------------------------- rattarna: motorcykeln
// Everything about how the motorcycle feels. Change a number, save, and try it.
export const MOTO = {
  ...BIKE,
  // ---- fart (meter per sekund; hon springer 7,5 och cykeln går 10) ----
  CRUISE: 11.0,         // W, eller spaken en bit ut
  TOP: 16.0,            // W + Shift, eller spaken långt ut (58 km/h)
  STREAM_LEAD: 5,       // sekunder framåt som stadens delar laddas mot medan hon kör (till fots och på cykeln: runt henne)
  ACCEL: 8.0,           // hur fort den kommer upp i fart (m/s per sekund)
  ROLL: 2.4,            // motorbroms: hur fort den tappar fart när hon släpper gasen ...
  DRAG: 0.05,           // ... plus så här mycket gånger farten
  ROLL_TOUCH: 6.0,      // med fingrar: så fort stannar den när tummen släpper spaken
  BRAKE: 15,            // S bromsar (m/s per sekund)
  REVERSE: 1.3,         // S stilla: hon backar med fötterna
  HILL: 0.35,           // hur mycket backarna känns (motorn orkar: nästan inget)
  // ---- sväng ----
  GRIP: 12.5,           // hur tvärt hon kan svänga i fart (större = tvärare)
  TURN_MAX: 150,        // grader per sekund som mest (i låg fart)
  TURN_STILL: 140,      // grader per sekund när hon står stilla och vrider den
  LEAN_MAX: 32,         // grader som den lutar i en tvär sväng
  UTURN: 3.5,           // farten när spaken dras bakåt och hon vänder
  // ---- hjälpen ----
  WALL_BRAKE: 12,       // hur hårt den bromsar själv framför en vägg
  WALL_GAP: 1.4,        // meter kvar till väggen när den har bromsat klart
  WALL_SLOW: 2.4,       // farten den bromsar ner till
  PEOPLE_R: 7,          // meter framför som hon minst ser folk och tutar ...
  PEOPLE_DECEL: 8,      // ... och längre i fart: så långt att den hinner bromsa så här hårt (m/s per sekund)
  PEOPLE_BRAKE: 13,     // så hårt bromsar den som mest för folk
  PEOPLE_GAP: 2.6,      // meter från fordonets mitt där den har bromsat klart
  PEOPLE_W: 0.95,       // hur brett framför som räknas som "i vägen"
  PEOPLE_SLOW: 2.0,     // farten förbi någon som står i vägen
  PEOPLE_ASIDE: 1.8,    // hur fort folk kliver undan (m/s)
  DINO_SLOW: 5.0,       // farten förbi en dinosaurie som står i vägen (den flyttar sig inte: hon glider runt)
  // ---- kroppen ----
  TORSO: 13,            // grader framåtlutning i lugn fart
  TORSO_FAST: 9,        // grader till i högsta fart
  FOOT_TILT: 6,         // grader som hälen är lyft på fotpinnen
  PEDALS: false,        // inga pedaler som går runt
  PARK_LEAN: -10,       // grader den lutar på stödet
  PARK_STEER: -20,      // grader styret är vridet när den står
  // ---- ta och lämna ----
  REACH: 2.2,           // meter från motorcykeln som E tar den
  BITE_OFF: false,      // true: ett bett tar henne av
  BITE_SLOW: 0.5,       // annars tappar hon så här stor del av farten vid ett bett
  // ---- var den står: Mynttorget, vid kajen mot Stallkanalen, mellan de två kurerna, nosen längs kajen österut ----
  HOME: { x: -101.0, z: -219.0, heading: 62 },
  // ---- kameran: så mycket längre bak och högre upp än till fots (meter)
  CAM: { boom: 1.4, up: 0.35 },
  HOME_BACK: 70,        // meter: går hon så här nära Mynttorget när motorcykeln står längre bort än så från henne, står den hemma igen
  COLOURS: [0xb3261e],  // lacken
  // ---- (not for tuning) ----
  KIND: 'moto', FILE: '/assets/motorcykel.glb', ROOT: 'Motorcykel', LOG: 'moto', OWNER: 'moto',
  WORD_ON: 'Kör', WORD_OFF: 'Kliv av', FIRE_WORD: 'Tuta', SHOP_SLOTS: null,
  ENGINE: 'moto_engine', HORN: 'moto_horn', START: 'moto_start', HORN_GAP: 0.7,
  RATE: [0.72, 1.75],   // the engine loop's playback rate standing and at top speed
};

// ---------------------------------------------------------------- rattarna: bilen
export const CAR = {
  ...MOTO,
  // ---- fart ----
  CRUISE: 10.0,         // W, eller spaken en bit ut
  TOP: 14.0,            // W + Shift, eller spaken långt ut (50 km/h)
  STREAM_LEAD: 5,       // sekunder framåt som stadens delar laddas mot medan hon kör (till fots och på cykeln: runt henne)
  ACCEL: 6.5,
  ROLL: 2.2,
  ROLL_TOUCH: 5.5,
  BRAKE: 14,
  REVERSE: 3.5,         // S stilla: bilen backar (så kommer hon ut ur en återvändsgränd)
  HILL: 0.3,
  // ---- sväng ----
  GRIP: 11,
  TURN_MAX: 85,         // grader per sekund som mest
  TURN_STILL: 55,       // stilla vrider den sig på stället (inte som en riktig bil: hon ska aldrig fastna)
  LEAN_MAX: 4,          // grader som karossen kränger ...
  LEAN_K: -0.14,        // ... utåt i svängen (minus), inte inåt som en cykel
  STEER_GAIN: 2.6,      // rattens utslag gånger hjulens
  // ---- hjälpen ----
  WALL_BRAKE: 11,
  WALL_GAP: 1.0,        // meter från nosen till väggen när den har bromsat klart
  WALL_SLOW: 2.0,
  STICK_REVERSE: true,  // med fingrar: spaken rakt bakåt backar bilen (cykeln och motorcykeln vänder i stället)
  SIDESTEP: 1.8,        // m/s i sidled förbi en dinosaurie som står mitt framför nosen, medan hon gasar
  MIN_WALK: 3.3,        // meter gångbar bredd som gatan måste ha för att bilen ska köra in (gatan är cirka 0,7 m bredare än så): smalare gränder stannar den framför
  PEOPLE_W: 1.1,
  PEOPLE_GAP: 3.4,
  PEOPLE_STOP: 2.7,     // meter från bilens mitt (nosen är 1,75): står någon närmare än så rakt framför stannar bilen helt
  PEOPLE_ASIDE: 2.0,
  PEOPLE_CLEAR: 0.5,    // meter utanför bilens väg som folk ändå kliver undan, och längs hela bilens sida: de går inte tillbaka in i vägen förrän den är förbi
  SWING_WAIT: 0.4,      // sekunder bilen står mot en vägg tvärs över sin väg, med bara gas eller bara back och ratten rak, innan den själv vrider sig längs gatan
  PEOPLE_WAIT: 0.5,     // sekunder bilen står och väntar på någon som inte går undan innan den glider i sidled förbi
  DINO_SLOW: 4.0,
  // ---- kroppen ----
  TORSO: -7,            // grader: hon lutar sig lite bakåt mot ryggstödet
  TORSO_FAST: 0,
  FOOT_TILT: -24,       // grader: hälen i golvet, tårna upp mot pedalerna
  FOOT_DOWN: false,     // ingen fot i marken när den står
  PARK_LEAN: 0,
  PARK_STEER: 0,
  // ---- ta och lämna ----
  REACH: 2.7,           // meter från bilens mitt som E tar den
  MOUNT_S: 0.5,
  PROMPT_Y: 1.25,
  // ---- var den står: Slussplan, vid körbanans norra kant framför kvarteret med grönt tak, nosen österut längs gatan ----
  HOME: { x: 146.4, z: 340.5, heading: 111 },
  // ---- kameran: så mycket längre bak och högre upp än till fots (meter), och mitt bakom bilen (hon sitter till vänster)
  CAM: { boom: 3.4, up: 1.0, side: 0.33 },
  HOME_BACK: 70,
  COLOURS: [0xe0a51a],
  // ---- (not for tuning) ----
  KIND: 'car', FILE: '/assets/bil.glb', ROOT: 'Bil', LOG: 'car', OWNER: 'car',
  WORD_ON: 'Kör', WORD_OFF: 'Kliv ur', FIRE_WORD: 'Tuta',
  ENGINE: 'car_engine', HORN: 'car_horn', START: 'car_start', HORN_GAP: 0.8,
  RATE: [0.75, 1.7],
};

// Where things are on the models (metres), not for tuning by feel.
const MOTO_GEO = {
  ...GEO,
  WHEEL_R: 0.31, WHEELBASE: 1.44, FRONT: 0.74, REAR: 0.70, WALL_R: 0.3, BODY_R: 0.45, THING_HW: 0.3, THING_HD: 1.05,
  SIDE: 0.72,
  // the circles along the wheels that an animal is kept out of, beside her own at the middle: [along, radius]
  // (bike.js ride and shell). With her circle alone the front wheel stood 0.4 m into a raptor that met her nose to
  // nose. Close enough together that an animal's body stays 0.1 m from the line between the wheels' ends.
  WHEELS: [[0.6, 0.25], [0.45, 0.25], [0.3, 0.25], [-0.3, 0.25], [-0.45, 0.25], [-0.58, 0.25]],
};
const CAR_GEO = {
  ...GEO,
  WHEEL_R: 0.30, WHEELBASE: 2.16, FRONT: 1.08, REAR: 1.08, NOSE: 1.76, WALL_R: 0.28, BODY_R: 0.85, THING_HW: 0.8, THING_HD: 1.78,
  SIDE: 1.3,
  // the circles kept on her side of the walls: [along, to the right, radius]: the four corners, the middle of
  // the nose and of the tail, and along the sides (no gap wider than 0.2 m: a lamp post's base, two cells of
  // wall, went in between the corners of the nose and held the car for good at Slussplan)
  PROBES: [[1.46, 0.5, 0.28], [1.46, -0.5, 0.28], [-1.46, 0.5, 0.28], [-1.46, -0.5, 0.28], [1.46, 0, 0.28], [-1.46, 0, 0.28],
    [0.73, 0.5, 0.28], [0.73, -0.5, 0.28], [0, 0.5, 0.28], [0, -0.5, 0.28], [-0.73, 0.5, 0.28], [-0.73, -0.5, 0.28]],
  // the circles people and dinosaurs do not come into: [along, radius]
  PUSH: [[1.05, 0.8], [0, 0.8], [-1.05, 0.8]],
  // the lines ahead a wall is looked for along (to the right of the middle): out to the car's sides and no more
  // than 0.2 m apart (a lamp post's base is 0.24 m across: between lines 0.3 m apart, and outside the outermost
  // at 0.6, the car met it at full speed)
  RAYS: [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.78, -0.78],
  EXITS: [[2.5, 0], [-2.5, 0]],      // where she steps out when neither side is free: past the nose, past the tail
  STRICT: true,                      // a step or a turn that leaves a corner beyond a wall is not taken
};

const EDGE = 1.0;       // metres: a wall this near past a point the alley rule reads makes it the street's edge (the mask ends 0.35 m from the wall, and two cells; more along a line that meets the wall askew. At 1.2 the car backed 2.8 m into a mouth: bil_tvars_prov.mjs GRAND=1)
const SWING_ROOM = 5;   // metres of street beside the car, wide enough for it, that it turns toward by itself (vehicles.js _swingOut)
const SWING_ACROSS = 7.6; // metres between the walls along the car's line, at most, for it to turn by itself: its length and 4 m (the places found were 4.2 to 6.6 m)
const SWING_CLEAR = 0.25; // seconds the turn goes untouched by a wall before the gas takes the car on again
const SWING_MOST = 100 * DEG; // the most it turns by itself before it has driven free
const SWING_STEP = 0.03; // metres a frame the walls may move the car while it turns by itself (the corner that leads swings 0.013 m toward the wall)
const Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();

// ---------------------------------------------------------------- what the two have in common
// (exported: the kick scooter, spark.js, stands at home and comes back there by the same rule, with no engine)
export class Motor extends Bike {
  constructor(o, cfg, geo) {
    super({ ...o, cfg, geo });
    this.stats.horns = 0;
  }
  // where it stands from the start (and again when she comes back for it)
  home() { const H = this.C.HOME; return { x: H.x, z: H.z, heading: H.heading * DEG, slot: 0 }; }
  _fit(h) { this._fitFor = h; this.seat = 0; }       // the seat does not slide
  _stopLoops() {
    if (this._eng) { this._eng.stop(0.25); this._eng = null; }
    if (this._roll) { this._roll.stop(); this._roll = null; }
    this._engG = this._rollG = 0;
  }
  // the engine: a loop whose level and pitch follow the speed and the throttle; the tyres on the cobbles
  _sounds(dt, riding) {
    if (!this.sound) return;
    const C = this.C, v = Math.abs(this.v), u = clamp(v / C.TOP, 0, 1.1);
    const pos = { x: this.pos.x, y: 0.5, z: this.pos.z };
    if (riding) {
      if (!this._eng || this._eng.dead) this._eng = this.sound.loop(C.ENGINE, pos, { gain: 0, rate: C.RATE[0] });
      if (v > 0.4 && (!this._roll || this._roll.dead)) this._roll = this.sound.loop('bike_roll', pos, { gain: 0 });
    }
    const gas = riding && this.gas ? 1 : 0;
    this._engG = damp(this._engG || 0, riding ? 0.38 + 0.37 * u + 0.25 * gas : 0, riding ? 7 : 5, dt);
    this._engR = damp(this._engR || C.RATE[0], C.RATE[0] + (C.RATE[1] - C.RATE[0]) * clamp(u * 0.92 + 0.08 * gas, 0, 1), 6, dt);
    this._rollG = damp(this._rollG || 0, riding ? clamp(v / 14, 0, 0.8) : 0, 6, dt);
    if (this._eng) { this._eng.setPos(pos); this._eng.setGain(this._engG); if (this._eng.setRate) this._eng.setRate(this._engR); }
    if (this._roll) { this._roll.setPos(pos); this._roll.setGain(this._rollG); }
    if (!riding && this._engG < 0.01 && this._rollG < 0.01 && (this._eng || this._roll)) this._stopLoops();
  }
  mount() {
    const ok = super.mount();
    if (ok && this.sound && this.C.START) this.sound.play(this.C.START, { x: this.pos.x, y: 0.5, z: this.pos.z }, {});
    return ok;
  }
  update(dt, ctx) {
    super.update(dt, ctx);
    if (!this.ready || !this.on || this.riding || this.k > 0) return;
    // She can always fetch it where it is fetched: when she comes back to its place and it stands
    // far from her (left somewhere, or out of her mind), it stands at home again.
    const h = this.env.hero(), H = this.C.HOME, R = this.C.HOME_BACK;
    if (!h || this.slot != null || !R) return;
    if (dist2(h.pos.x, h.pos.z, H.x, H.z) < R && dist2(h.pos.x, h.pos.z, this.pos.x, this.pos.z) > R) {
      this.park(this.home());
      this.log({ type: this.C.LOG, name: 'home' });
    }
  }
}

// ---------------------------------------------------------------- the motorcycle
export class Motorcycle extends Motor {
  constructor(o) { super(o, MOTO, MOTO_GEO); }
  _bind(N) {
    this.parts = { steer: N('Steer'), wheelF: N('WheelF'), wheelR: N('WheelR'), stand: N('Stand') };
    this.pts = { saddle: N('P_saddle'), gripL: N('P_grip_l'), gripR: N('P_grip_r'), gripxL: N('P_gripx_l'), gripxR: N('P_gripx_r'), pedalL: N('P_pedal_l'), pedalR: N('P_pedal_r') };
    this.steerAxis = new THREE.Vector3().subVectors(N('SteerTop').position, this.parts.steer.position).normalize();
  }
  _setParts(parked) {
    const P = this.parts;
    P.wheelF.rotation.x = P.wheelR.rotation.x = this.wheel;
    P.steer.quaternion.setFromAxisAngle(this.steerAxis, -this.steerVis);
    P.stand.visible = parked;
  }
}

// ---------------------------------------------------------------- the car
const FAN = [0, 30, -30, 60, -60].map((d) => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]);
export class Car extends Motor {
  constructor(o) { super(o, CAR, CAR_GEO); }
  _bind(N) {
    this.parts = { steer: N('Steer'), wheels: [N('WheelFL'), N('WheelFR'), N('WheelRL'), N('WheelRR')] };
    this.pts = { saddle: N('P_saddle'), gripL: N('P_grip_l'), gripR: N('P_grip_r'), gripxL: N('P_gripx_l'), gripxR: N('P_gripx_r'), pedalL: N('P_pedal_l'), pedalR: N('P_pedal_r') };
    this.steerAxis = new THREE.Vector3().subVectors(N('SteerTop').position, this.parts.steer.position).normalize();
  }
  _setParts() {
    const P = this.parts, W = P.wheels;
    _q.setFromAxisAngle(Y, -this.steerVis);
    W[0].quaternion.copy(_q); W[0].rotateX(this.wheel);
    W[1].quaternion.copy(_q); W[1].rotateX(this.wheel);
    W[2].rotation.x = W[3].rotation.x = this.wheel;
    P.steer.quaternion.setFromAxisAngle(this.steerAxis, -this.steerVis * this.C.STEER_GAIN);
  }
  // Is the street wide enough for the car with its middle at (x, z)? Read on the nav's grid: the
  // walkable width through the point across the car's line and 30 and 60 degrees to either side of
  // that (the narrowest counts: a car that comes at an alley's mouth at an angle reads the alley's
  // own width). The cells a thing in the street took count as street: the things are solid by
  // themselves, this is about the walls.
  _wide(nav, x, z, rx, rz) {
    const M = this.C.MIN_WALK, c = Math.max(0.2, nav.cell || 0.25);
    const ok = (px, pz) => { const k = nav.index(px, pz); return k >= 0 && (nav.mask[k] & 65) !== 0; };
    if (!ok(x, z)) return null;
    for (const [ca, sa] of FAN) {
      const dx = rx * ca - rz * sa, dz = rz * ca + rx * sa;
      let w = c;
      for (const s of [1, -1]) for (let e = c; e <= M; e += c) { if (!ok(x + dx * s * e, z + dz * s * e)) break; w += c; }
      if (w < M) return false;
    }
    return true;
  }
  // The way ahead (sign 1) or behind (-1) too narrow for the car: how far from its middle, or -1.
  // A wall itself is the wall ray's (bike.js ride); this is the alley whose mouth is open.
  // (A point with a wall across the car's line less than EDGE m past it is the street's own edge, not a mouth: in
  // the outermost cells along a wall that runs askew on the grid the fan's lines are cut by the steps of the edge
  // and read one cell wide. Across a street some 6 m between the walls that held the car both ways: bil_tvars_prov.mjs)
  _alley(nav, fx, fz, look, sign) {
    const wall = nav.ray ? nav.ray(this.pos.x, this.pos.z, fx * sign, fz * sign, look + EDGE) : null;
    for (let d = this.G.NOSE + 0.3; d <= look; d += 0.75) {
      if (wall && d > wall.t - EDGE) return -1;
      const w = this._wide(nav, this.pos.x + fx * d * sign, this.pos.z + fz * d * sign, -fz, fx);
      if (w == null) return -1;
      if (!w) return d;
    }
    return -1;
  }
  // Open street ahead of a place (the car's whole width, 4 m past its nose, and no alley too narrow)?
  _open(nav, x, z, fx, fz) {
    if (!nav.los(this.pos.x, this.pos.z, x, z)) return false;
    const far = this.G.NOSE + 4, rx = -fz, rz = fx;
    for (const s of [0, 0.39, -0.39, 0.78, -0.78]) if (nav.ray(x + rx * s, z + rz * s, fx, fz, far)) return false;
    if (nav.things && nav.things.ray(x, z, fx, fz, far, 0.8) >= 0) return false;
    for (let d = 0; d <= far; d += 0.75) if (!this._wide(nav, x + fx * d, z + fz * d, rx, rz)) return false;
    return true;
  }
  // Does the car stand free of the walls and the things at a place?
  _fits(nav, x, z, heading) {
    if (this._beyond(nav, x, z, heading)) return false;
    const fx = Math.sin(heading), fz = -Math.cos(heading), sx = Math.cos(heading), sz = Math.sin(heading);
    for (const [off, side, wr] of this.G.PROBES) {
      const q = { x: x + fx * off + sx * side, z: z + fz * off + sz * side }, qx = q.x, qz = q.z;
      nav.collide(q, wr);
      if (nav.things) nav.things.push(q, wr);
      if (q.x !== qx || q.z !== qz) return false;
    }
    return true;
  }
  // Held with the gas in by something small (a lamp post's base, two cells of wall in an open square)
  // while the street is open 1.3 m to one side: the car slides that way, SIDESTEP m/s, until it is past.
  // A facade, a dead end or an alley's mouth has no open street beside it, and there it stands.
  _slipPast(nav, p, fx, fz, dt, heading) {
    const rx = -fz, rz = fx, first = this._slip || (this.steerIn < -0.2 ? -1 : 1);
    this._slip = 0;
    for (const sg of [first, -first]) {
      if (!this._open(nav, p.x + rx * sg * 1.3, p.z + rz * sg * 1.3, fx, fz)) continue;
      // (and a little back: it rests against the thing, and a place that touches does not fit; a post between two
      // of the nose's circles sits 0.15 m in between them. No place that fits on this side: the other side)
      const k = this.C.SIDESTEP * dt * sg;
      for (const b of [0.005, 0.02, 0.06, 0.16]) {
        const nx = p.x + rx * k - fx * b, nz = p.z + rz * k - fz * b;
        if (this._fits(nav, nx, nz, heading)) { p.x = nx; p.z = nz; this._slip = sg; return; }
      }
    }
  }
  // How far the street goes on from a place along a line: to a wall or to where it is too narrow for the car (14 m at most).
  _room(nav, x, z, dx, dz) {
    const hit = nav.ray(x, z, dx, dz, 14), far = hit ? hit.t : 14;
    for (let d = 1.5; d < far; d += 0.75) if (!this._wide(nav, x + dx * d, z + dz * d, -dz, dx)) return d;
    return far;
  }
  // Held by a wall across its way with only the gas or only the back in and nothing steered,
  // SWING_WAIT seconds: the car turns by itself where it stands, TURN_STILL degrees a second, its nose (backing:
  // its tail) toward the side where the street goes on furthest (5 m at least), and keeps that side until it drives free. Across
  // a narrow street W and S alone moved it a metre between the walls and no further. push 1 the gas, -1 backing.
  // Returns what it turned; p is moved off the wall as little as the turn needs. No turn that fits: none
  // (the other way round only where the street goes on both ways: toward the side with less street it turned
  // into the alley it stood before).
  _swingOut(nav, p, fx, fz, dt, heading, push) {
    if (!this._swing) {
      // (only across a street: walls before the nose and behind the tail. With one wall and the street open the other
      // way she drives off that way, and the car stops at a house front or a thing as it always did)
      const a = nav.ray(p.x, p.z, fx, fz, SWING_ACROSS), b = nav.ray(p.x, p.z, -fx, -fz, SWING_ACROSS);
      if (!a || !b || a.t + b.t > SWING_ACROSS) return 0;
      const r = this._room(nav, p.x, p.z, -fz, fx), l = this._room(nav, p.x, p.z, fz, -fx);
      // (no street to turn along, a dead end or a street that narrows to an alley ahead: it stands, as before)
      if (Math.max(r, l) < SWING_ROOM) return 0;
      this._swing = (r >= l ? 1 : -1) * push;
      this._swingBoth = Math.min(r, l) >= SWING_ROOM;      // street both ways: when the turn does not fit one way round, the other
      this._swingNo = 0; this._swingHold = 0; this._swingSum = 0;
    }
    // (a quarter turn and a little lays it along the street; pushed round by the walls it went on, 245 degrees at one place)
    if (this._swingSum > SWING_MOST) return 0;
    // (turned, the walls move it out as they do every frame, and the turn is taken when that is a little and leaves it
    // free. Tried at places a little back and on instead, it went 5 mm back each frame and the gas took it on again:
    // the collision judge counted that as shaking, 7 times at the three places)
    const h = heading + this._swing * this.C.TURN_STILL * DEG * dt;
    const q = { x: p.x, z: p.z }, hx = Math.sin(h), hz = -Math.cos(h), sx = Math.cos(h), sz = Math.sin(h);
    let rest = 0;
    for (let pass = 0; pass < 3; pass++) {
      rest = 0;
      for (const [off, side, wr] of this.G.PROBES) {
        const c = { x: q.x + hx * off + sx * side, z: q.z + hz * off + sz * side }, cx = c.x, cz = c.z;
        nav.collide(c, wr);
        if (nav.things) nav.things.push(c, wr);
        q.x += c.x - cx; q.z += c.z - cz;
        rest = Math.max(rest, Math.hypot(c.x - cx, c.z - cz));
      }
      if (rest === 0) break;
    }
    if (rest < 0.002 && Math.hypot(q.x - p.x, q.z - p.z) <= SWING_STEP && !this._beyond(nav, q.x, q.z, h)) {
      // moved out by a wall, it does not gather way toward that wall again: the gas would take it in, the next turn out
      // (nor for SWING_CLEAR seconds after: it pivots where it stands until the turn has gone that long untouched)
      if (Math.hypot(q.x - p.x, q.z - p.z) > 1e-4) this._swingHold = SWING_CLEAR;
      if (this._swingHold > 0) { this._swingHold -= dt; this._swingStill = true; }
      p.x = q.x; p.z = q.z; this._swingNo = 0;
      this._swingSum += Math.abs(h - heading);
      return h - heading;
    }
    if (this._swingBoth && (this._swingNo += dt) > 0.15) { this._swing = -this._swing; this._swingNo = 0; }
    return 0;
  }
  // Stopped for someone who stands where they are (a second, the horn sounded): the car slides sideways
  // away from them, sg 1 to its right, until they are out of its way. Never toward them.
  _slipAside(nav, p, fx, fz, dt, heading, sg) {
    const k = this.C.SIDESTEP * dt * sg, nx = p.x - fz * k, nz = p.z + fx * k;
    if (this._fits(nav, nx, nz, heading)) { p.x = nx; p.z = nz; }
  }
  // The car does not drive into a street too narrow for it: it brakes in time and stands at the
  // mouth, and she walks on or backs away. Standing in such a place already (put there), any way
  // out is open.
  _gate(nav, v, fx, fz) {
    this.narrow = false;
    if (Math.abs(v) < 0.01) return v;
    if (this._wide(nav, this.pos.x, this.pos.z, -fz, fx) === false) return v;
    const gap = this.G.NOSE + 1.4;
    const d = this._alley(nav, fx, fz, gap + (v * v) / (2 * this.C.BRAKE) + 1, Math.sign(v));
    if (d < 0) return v;
    const max = Math.sqrt(2 * this.C.BRAKE * Math.max(0, d - gap));
    this.narrow = max < 0.3;
    return this.narrow ? 0 : Math.sign(v) * Math.min(Math.abs(v), max);
  }
}

// ---------------------------------------------------------------- the garage
// The bicycle, the motorcycle, the car and the kick scooter (spark.js) as one thing for the frame: she rides one at a time.
const ICONS = {
  bike: null,     // (index.html's own)
  moto: '<circle cx="11" cy="32" r="8" fill="none" stroke="currentColor" stroke-width="3.2"/><circle cx="37" cy="32" r="8" fill="none" stroke="currentColor" stroke-width="3.2"/><path d="M11 32l8-12h12l6 12M19 20l6 12h12M28 20l5-7h5M17 16h9" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  spark: '<circle cx="10" cy="36" r="4.5" fill="none" stroke="currentColor" stroke-width="3.2"/><circle cx="38" cy="36" r="4.5" fill="none" stroke="currentColor" stroke-width="3.2"/><path d="M15.5 36h14l4-5M38 31L33.5 10M27 10h12" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  car: '<circle cx="13" cy="33" r="5.5" fill="none" stroke="currentColor" stroke-width="3.2"/><circle cx="35" cy="33" r="5.5" fill="none" stroke="currentColor" stroke-width="3.2"/><path d="M7.5 33H5v-8l6-2 4-9h14l6 9 8 2v8h-2.5M18.5 33h11M17 23h16" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
};
export class Garage {
  // (a motorcycle or a car whose model did not load is left out: the game goes on without it)
  constructor(list) { this.list = list.filter((v, i) => v && (i === 0 || v.ready)); }
  get(kind) { return this.list.find((v) => (v.C.KIND || 'bike') === kind) || null; }
  get cur() { for (const v of this.list) if (v.riding) return v; return null; }
  get riding() { return !!this.cur; }
  cam() { const v = this.cur; return (v && v.C.CAM) || null; }
  shell() { const v = this.cur; return v && v.shell ? v.shell() : null; }      // (what a dinosaur does not walk into: bike.js)
  // where the island should be streamed toward while she rides something fast: STREAM_LEAD seconds ahead of her (or null)
  lead() {
    const v = this.cur;
    if (!v || !v.C.STREAM_LEAD || v.v < 3) return null;
    const d = v.v * v.C.STREAM_LEAD;
    return { x: v.pos.x + Math.sin(v.heading) * d, z: v.pos.z - Math.cos(v.heading) * d };
  }
  get ready() { return this.list.some((v) => v.ready); }
  get on() { return this.list.some((v) => v.ready && v.on); }
  get snapCam() { return this.list.some((v) => v.snapCam); }
  set snapCam(x) { for (const v of this.list) v.snapCam = x; }
  guard() { for (const v of this.list) v.guard(); }
  restore() { for (const v of this.list) v.restore(); }
  before(R) { const c = this.cur; if (c) c.before(R); }
  controls(dt, input, R) { const c = this.cur; return c ? c.controls(dt, input, R) : null; }
  ride(dt, t, input, ctx) { const c = this.cur; return c ? c.ride(dt, t, input, ctx) : []; }
  update(dt, ctx) { for (const v of this.list) v.update(dt, ctx); }
  bodies() { let out = []; for (const v of this.list) if (v.ready) out = out.concat(v.bodies()); return out; }
  // the one E would take now (the first that offers itself), or the one she rides
  _next() { return this.cur || this.list.find((v) => v.ready && v.offer()) || null; }
  act() { const v = this._next(); return v ? v.act() : false; }
  label() { const v = this._next(); return v ? v.label() : null; }
  // the touch button's picture for the one label() is about (null: the bicycle's, index.html's own)
  icon() { const v = this._next(); return v ? ICONS[v.C.KIND || 'bike'] : null; }
  // what the fire key does while she rides: the word on the touch button
  fireWord() { const c = this.cur; return c ? c.C.FIRE_WORD || 'Plinga' : null; }
  state() { const o = {}; for (const v of this.list) o[v.C.KIND || 'bike'] = v.state(); return o; }
}
