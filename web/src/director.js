// The director (docs/uppdrag.md 6 and 9, docs/regi.md): Left 4 Dead's
// pacing for Dinostaden. One number I (0 to 1, Booth's "Survivor
// Intensity") reads how hard pressed she is; the phases build, sustain,
// fade and relax decide when new dinosaurs come, and they come all the
// time (Kim 2026-10-29: "det ska komma fler dinosar hela tiden"), out of
// sight from her and from the camera, more often the longer the evening
// goes, and they are heard before they are seen.
//
// Source for the phases: Michael Booth, "The AI Systems of Left 4 Dead",
// Valve 2009 (build up to a peak, sustain 3 to 5 s, fade until a natural
// break, relax 30 to 45 s). The weights below are guesses, to be tuned
// against played time.
//
// No three.js here, so the director runs in node (tools/drama/sim_director.mjs).
// Everything it touches in the world goes through what the constructor gets:
//   nav     Nav or CityNav (ok, okIdx, index, cx, cz, nearestOk, los, comp)
//   zones   level.data.spawn.dino_zones (or spawn.dinos), [{type, pos:[x, z]}]
//   rng     () => [0, 1)
//   spawn   (type, x, z, opts) => Dino | null   (main.js keeps the pool)
//   remove  (d) => void                          (back to the pool)
//   sound   Sound (play(name, pos, opts))
//   log     (e) => void
// and, optional:
//   level   interiorAt(x, z), interiors, data.streets (alleys for alley_scream)
//   crowd   { people: [...] } for pack_run and alley_scream
//   dusk    { k, powerOut(x, z, r) }
//   fx      (name, opts) => void: 'shake' {s}, 'dust' {x, y, z, r},
//           'hole' {x, z, nx, nz, w, h}, 'rubble' {x, z, n}  (breakin.js BreakFx)
//   ring    [min, max] for arrivals, instead of DIR.RING (the slice is 56 x 82 m)
//
// A Dino is used through these fields and methods: type, pos {x, z}, dead,
// deadAt, removed, state, attackT, lastSeen, arrival, spawnedAt, and, when
// they exist (breakin.js extendDino adds them), summon, scare, roam,
// sightCap, breach. Without them the director falls back to the search that
// dinos.js already has.

export const DIR = {
  // PEAK was 0.75: in the city (p5b.mjs, a bot that shoots at 22 m) a peak came in 3 of 5 seeds at 0.65, in 1 of 3 at 0.75 (rättaren 2026-10-29, docs/regi.md)
  PEAK: 0.65, SUSTAIN: [3, 5], FADE_EXIT: 0.35, FADE_CALM: 2, RELAX: [30, 45], RELAX_TRAVEL: 60,
  // KILL was 0.15 and KILL_R [5, 25]: in the city a hunter shot at 20 to 30 m had come round
  // a corner at her, and the peak was never reached (rättaren 2026-10-29, docs/regi.md)
  HURT_PER_HP: 1 / 50, KILL: 0.2, KILL_R: [5, 35], NEAR_R: 10, NEAR_PER_S: 0.10, NEAR_MAX: 0.30,
  ATTACK: 0.08, SHOT: 0.01, SCREAM: 0.02, SCREAM_R: 20, DECAY: 0.07, ENGAGED_R: 25,
  // INTERVAL[0] is 30 in the design: 25 gave 7 arrivals in the first 180 s instead of 6 at the edge (docs/regi.md).
  // 15 to 5 (and the first at 15 s, raptors 2 to 4 at first, 3 to 5 later) since the integration (Kim 2026-10-29 evening: "MER dinosaurier som kommer hela tiden"; docs/stan-ihop.md)
  // 15 and [15, 5] until Kim 2026-11-22 ("det får inte vara många dinosar", "det ska inte vara svårt"):
  // a hunt now and then, never a stream; the game is for a nine-year-old
  // 25 and [45, 25] until Kim 2026-12-06 ("50% fler dinosar"): the pace up by half, as the caps below
  // 17 and [30, 17] until Kim 2027-01-02 ("vi behöver fler dinosar. ha så många som vi hade i ursprungsversionen
  // av spelet. samma spelmekanik som nu dock."): the numbers of the first whole Gamla stan again (2026-10-30 to
  // 2026-11-22): this pace, the caps, the sizes of the groups and the zones (game/animals.js). Nothing else is
  // touched: the speeds, the bites, the blaster, her health, the side quests' hold. DIR_FEW below is what it was.
  FIRST: 15, INTERVAL: [15, 5], ROUND: 1500, MISSIONS: 5, RETRY_P: 0.1,   // MISSIONS: the five (missions.js, 2026-11-21)
  TENSION: { 1: 1.4, 2: 1.15, 3: 1.0, 4: 0.85, 5: 0.7 },
  RING: [60, 120], AMBIENT_RING: [90, 150], AMBIENT_EVERY: [12, 20], BEHIND: 0.7, GOAL_CLEAR: 25,   // AMBIENT_EVERY: [35, 55] from 2026-11-22, [23, 37] from 2026-12-06, [12, 20] before and since 2027-01-02
  TRIES: 40, TRY_FRAMES: 10, SUMMON_JITTER: 8, SUMMON_DELAY: [0.5, 1.5],
  // CAP_NEAR and CAP_TOTAL: the design started at 12 and 18, the director's builder measured 18 and 24
  // (docs/regi.md, "Taket"). In the integrated game on the island (main.js, RE4 camera, people, missions,
  // M3 Max, 1280 x 720) CPU p95 per frame stayed at or under 8 ms up to 32 animals near her (7.8 ms;
  // 40 gave 8.1), so the design's rule (largest n within 8 ms, times 0.75) gives 24 (docs/stan-ihop.md).
  // Kim 2026-11-22: "det får inte vara många dinosar": 24 and 32 measured what the Mac could draw, not what
  // a child wants; now at most 4 in the fight within 120 m of her and 5 on the island (the playthrough
  // before: 13 to 24 within 120 m, 6 on her screen at once in Nödblosset; docs/regi.md, "Färre")
  // Kim 2026-12-06: "50% fler dinosar": 6 within 120 m and 8 on the island (4 and 5 until then; half of 5 more
  // is 7.5, taken up). Gamla stan only: no other area has spawn zones, so the director is calm there.
  // Kim 2027-01-02: as many as in the first version: 24 within 120 m and 32 on the island again.
  CAP_NEAR: 24, CAP_R: 120, CAP_TOTAL: 32, BODIES: 10, BODIES_HARD: 16, BODY_AGE: 30, BODY_FAR: 60,
  // How many come at a time ([from, to]). A hunt's raptors early (p < 0.4) and later, and the chance of a second
  // triceratops late (p > 0.6); the animals that only pass: a herd and a pair, of triceratops or raptors.
  // (one, and one or two, and never a second triceratops; a herd of 2, else 1 to 2 and 1: 2026-11-22 to 2027-01-02)
  HUNT_N: { early: [2, 4], late: [3, 5], trike2: 0.3 },
  AMBIENT_N: { herdTrike: [3, 4], herd: [2, 3], trike: [2, 3], other: [2, 2] },
  ZONE_KEEP: 4,          // places under the near cap that the spawn zones leave for the arrivals (game/animals.js): they fill to 20 near her
  EVENT_GAP: 60, BELLS_GAP: 90, CAMP: 25,
  FLOOR: { relax: 0, build: 0.30, buildRamp: 20, sustain: 0.55, fadeRate: 0.05 },
  // Mine, not in the design (docs/regi.md says why):
  ZONE_R: 150,           // m: spawn zones this close are candidates
  SPACING: 1.5,          // m between the animals of one arrival
  SUMMON_MIN: 3,         // m: the summon point is 3 to 8 m from her, never on her
  RETRY_RELAX: 30,       // s of relax after Försök igen
  RETRY_CLEAR: 50,       // m: living dinosaurs this close to the checkpoint go
  SKIP_WAIT: 2,
  SIEGE_WAIT: 8,         // s a mission's group waits for room under the caps (Kim 2026-11-22)
  NUDGE_EVERY: 8,        // s: with the near cap full, one idle animal near her is sent to search this often          // s before the next try after an arrival found no place
  CULL_FAR: 120,         // m: a living arrival this far (outside CAP_R), unseen and not hunting, may go back to the pool when the total cap blocks
  EVENT_RATE: 0.05,      // per s: chance of a drama event once the gap has passed
  EVENT_SETTLE: 8,       // s into build before an event
  HERD_SIGHT: 15, HERD_SIGHT_T: 30,
  BELL_STROKES: [3, 5], BELL_EVERY: 2.2, BELL_ARRIVAL: [6, 10],
  BREACH_AHEAD: [20, 35], PACK_R: 80, ALLEY_R: [30, 60], QUIET_LEADER: 20,
  TRACE_DT: 0.5, TRACE_MAX: 4000,
};

const BITS = { hero: 1, raptor: 2, trex: 4, trike: 8 };
const CALL = { raptor: 'raptor_call', trike: 'trike_bellow', trex: 'trex_roar' };
const HEAD_Y = { raptor: 1.2, trike: 1.6, trex: 3.5 };
const HUNTING = new Set(['chase', 'windup', 'charge']);

// Places in the game's frame (x east, z south, metres, origin Stortorget).
// Storkyrkan's tower is the one main.js already used (OSM 59.325733 N
// 18.070335 E). Tyska kyrkan from general knowledge (about 59.3236 N
// 18.0717 E), not looked up: a guess, within some tens of metres.
export const PLACES = {
  storkyrkan: { x: -25.9, y: 40, z: -80.5 },
  tyska_kyrkan: { x: 52, y: 40, z: 157 },
  stortorget: { x: 3.5, z: 4.2 },
  slottsbacken: { x: 80, z: -125 },
  skeppsbron: { x: 280, z: 120 },
  vasterlanggatan: { x: -120, z: 60 },
  jarntorget: { x: 150, z: 240 },
  kopmantorget: { x: 160, z: -10 },
};
// What the numbers were from 2026-12-06 to 2027-01-02 ("50% fler dinosar": 6 near her and 8 on the island).
// ?dinos=fa sets them (game/animals.js applyDirectorCap), to compare and to measure before and after.
export const DIR_FEW = {
  FIRST: 17, INTERVAL: [30, 17], AMBIENT_EVERY: [23, 37], CAP_NEAR: 6, CAP_TOTAL: 8,
  HUNT_N: { early: [1, 1], late: [1, 2], trike2: 0 },
  AMBIENT_N: { herdTrike: [2, 2], herd: [2, 2], trike: [1, 2], other: [1, 1] },
  ZONE_KEEP: 3,
};

const DIRS = { north: 0, east: 90, south: 180, west: 270 };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const dist = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);

export class Director {
  constructor({ nav, zones, rng, spawn, remove, sound, log, level, crowd, dusk, fx, ring } = {}) {
    this.nav = nav;
    this.zones = zones || [];
    // an area without spawn zones is calm (region.js, the test island): no
    // arrivals, nudges or events of the director's own
    this.calm = !this.zones.length;
    this.rng = rng || Math.random;
    this.spawnFn = spawn || (() => null);
    this.removeFn = remove || (() => {});
    this.sound = sound || { play() {} };
    this.logFn = log || (() => {});
    this.level = level || null;
    this.crowd = crowd || null;
    this.dusk = dusk || null;
    this.fx = fx || (() => {});
    this.ring = ring || DIR.RING;
    // Walls that belong to no house (the well on Stortorget, 1.5 m high): they
    // block the plan-view nav.los but not the sight of a 3.5 m T. rex.
    const wh = level && level.data && level.data.wall_house;
    if (wh && wh.some((h) => h === 0)) { this.lowSkip = []; wh.forEach((h, i) => { if (h === 0) this.lowSkip[i] = true; }); }
    this.mission = { index: 0, tension: 3, goal: null, floor: 0, trexAllowed: null, noArrivals: false };
    this.missionSet = false;
    this.reset('new');
  }

  // ------------------------------------------------------------ round
  // 'new': everything over, I = 0, build, p from 0. 'retry': I = 0, relax
  // for 30 s, one more try (p lowered 0.1 per try), and the living within
  // 50 m of the checkpoint go on the first update (she stands there then).
  reset(kind = 'new') {
    this.I = 0;
    this.engagedAt = -99;
    this.queue = [];            // timed actions: { at, fn, what }
    this.pending = null;        // an arrival looking for a place, frame by frame
    this.overrideO = null;
    this.quietUntil = -1;
    this.camp = { id: null, since: 0 };
    this.lastSeenT = null;
    if (kind === 'retry') {
      this.tries = (this.tries || 0) + 1;
      this._enter('relax', DIR.RETRY_RELAX, 'retry');
      this.retryClear = true;
      this.relaxGoalD = null;
      this.logFn({ type: 'director', name: 'reset', kind, tries: this.tries });
      return;
    }
    this.tries = 0;
    this.roundStart = null;
    this.t = 0;
    this.phase = 'build';
    this.phaseAt = 0;
    this.phaseUntil = 0;
    this.buildAt = 0;
    this.fadeAt = 0;
    this.fadeFrom = 0;
    this.nextArrival = null;
    this.nextAmbient = null;
    this.lastEvent = -999;
    this.lastBells = -999;
    this.powerOutDone = false;
    this.trexSeen = false;
    this.arrivals = [];         // { t, type, n, kind, ids, x, z }
    this.events = [];           // { t, name }
    this.removedBodies = 0;
    this.culled = 0;
    this.nudged = 0;
    this.lastNudge = -99;
    this.skipped = 0;
    this.trace = [];
    this.traceAt = -1;
    this.capWaits = 0;
    this.maxNear = 0;
    this.retryClear = false;
    this.leaderDead = false;
    this.logFn({ type: 'director', name: 'reset', kind });
  }

  // { index (0-based like missions.start(i): 0 is the first mission, and
  // the number of missions done), tension 1..5, goal {x, z}, floor,
  // trexAllowed, noArrivals }
  setMission(m) {
    this.mission = { index: 0, tension: 3, goal: null, floor: 0, trexAllowed: null, noArrivals: false, ...m };
    this.missionSet = true;
    if (this.phase === 'relax' && this.mission.goal && this.hero) this.relaxGoalD = this._goalD();
  }

  // A mission's scene takes over: { arrivals: false } or
  // { siege: { at: {x, z}, groups: [{ t, type, n, from, ring, breach }] } }.
  // Intensity is still counted; no arrivals or events of the director's own.
  override(o) {
    this.overrideO = { ...(o || {}), since: this.t };
    const s = this.overrideO.siege;
    if (s) for (const g of s.groups || []) this._at(this.t + (g.t || 0), () => this._siegeGroup(s, g), 'siege ' + g.type + ' x' + (g.n || 1));
    this.logFn({ type: 'director', name: 'override', siege: !!s });
  }

  release() {
    this.overrideO = null;
    // a siege's groups that have not come yet stay away
    this.queue = this.queue.filter((q) => !q.what.startsWith('siege'));
    this.logFn({ type: 'director', name: 'release' });
  }

  // ------------------------------------------------------------ notes from the game
  // { type: 'hurt', amount } | { type: 'kill', dino, d } | { type: 'scared_off', dino, d } | { type: 'shot' }
  // | { type: 'scream', x, z } | { type: 'attack' } | { type: 'leader_dead' }
  // | { type: 'inside', id } | { type: 'outside' }
  note(e) {
    if (!e) return;
    const h = this.hero;
    switch (e.type) {
      case 'hurt': this._add((e.amount || 0) * DIR.HURT_PER_HP); break;
      case 'kill':
      case 'scared_off': {   // the toy blaster (foam.js): an animal scared off for good counts as a kill did
        const d = e.d ?? (h && e.dino ? dist(h.pos.x, h.pos.z, e.dino.pos.x, e.dino.pos.z) : 99);
        this._add(DIR.KILL * clamp(1 - (d - DIR.KILL_R[0]) / (DIR.KILL_R[1] - DIR.KILL_R[0]), 0, 1));
        break;
      }
      case 'shot': this._add(DIR.SHOT); break;
      case 'attack': this._add(DIR.ATTACK); break;
      case 'scream':
        if (!h || e.x === undefined || dist(h.pos.x, h.pos.z, e.x, e.z) <= DIR.SCREAM_R) this._add(DIR.SCREAM);
        break;
      case 'leader_dead': this.quietUntil = this.t + DIR.QUIET_LEADER; this.leaderDead = true; break;
      case 'inside': if (this.camp.id !== (e.id ?? true)) this.camp = { id: e.id ?? true, since: this.t }; break;
      case 'outside': this.camp = { id: null, since: this.t }; break;
      default: break;
    }
  }

  _add(v) { this.I = clamp(this.I + v, 0, 1); }

  // ------------------------------------------------------------ the frame
  // ctx: { t, hero, dinos, view: { x, z, sees(x, z, r) }, playing }
  update(dt, ctx) {
    const { t, hero, dinos, view } = ctx;
    this.t = t; this.hero = hero; this.dinos = dinos; this.view = view;
    if (this.roundStart === null) {
      this.roundStart = t;
      this.phaseAt = this.buildAt = t;
      this.nextArrival = t + DIR.FIRST;
    }
    if (!ctx.playing || !hero || hero.dead) { this._traceStep(t); return; }

    if (this.retryClear) {
      this.retryClear = false;
      // never a mission's own animal: the boss T. rex, the flock leader
      // (missions.js marks them; domarna 2026-10-29: the leader in mission 5
      // went and the mission could not be done)
      for (const d of dinos.slice()) {
        if (d.dead || d.removed || d.boss || d.leader || d.mission) continue;
        if (dist(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z) < DIR.RETRY_CLEAR) this._remove(d, 'retry');
      }
      // the relax counts from her new start
      this.phaseAt = t; this.phaseUntil = t + DIR.RETRY_RELAX;
      this.relaxGoalD = this._goalD();
      if (this.nextArrival !== null) this.nextArrival = Math.max(this.nextArrival, t + DIR.RETRY_RELAX);
    }

    // 1. engaged, closeness and decay
    let engaged = false, closeN = 0, near = 0, alive = 0;
    for (const d of dinos) {
      if (d.dead || d.removed) continue;
      alive++;
      const dd = dist(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z);
      if (dd <= DIR.CAP_R) near++;
      const hunting = HUNTING.has(d.state);
      if (d.attackT >= 0 && dd < 12) engaged = true;
      else if (hunting && dd <= DIR.ENGAGED_R && t - (d.lastSeen ?? -99) < 0.5) engaged = true;
      if (hunting && dd <= DIR.NEAR_R) closeN++;
    }
    this.alive = alive; this.near = near;
    if (near > DIR.CAP_NEAR && this._trimNear()) this.near = --near;
    this.maxNear = Math.max(this.maxNear, near);
    if (closeN) this._add(Math.min(DIR.NEAR_PER_S * closeN, DIR.NEAR_MAX) * dt);
    if (engaged) this.engagedAt = t;
    else this.I = Math.max(0, this.I - DIR.DECAY * dt);

    // 2. phases
    this._phases(t);

    // timed actions (summons after an arrival, bells, siege groups)
    if (this.queue.length) {
      const due = this.queue.filter((q) => q.at <= t);
      if (due.length) {
        this.queue = this.queue.filter((q) => q.at > t);
        for (const q of due) q.fn();
      }
    }

    // 3. arrivals; and under build and sustain an arrival that lost her (it
    // came to where she was and she had gone on) is sent after her every
    // NUDGE_EVERY s, not only when the near cap is full (rättaren
    // 2026-10-29: in the city a third of the arrivals never came within 40 m)
    if (!this.calm) this._arrivals(t);
    if (!this.calm && !this.overrideO && (this.phase === 'build' || this.phase === 'sustain') && t - this.lastNudge >= DIR.NUDGE_EVERY && t >= this.quietUntil) { this.lastNudge = t; this._nudgeIdle(); }

    // 4. events and camping
    if (!this.calm) this._events(t, dt);

    // 5. bodies
    this._bodies();

    // 6. trace
    this._traceStep(t);
  }

  _enter(phase, dur = 0, why = null) {
    const t = this.t;
    const prev = this.phase;
    if (phase === 'fade') { this.fadeAt = t; this.fadeFrom = this._phaseFloor(t); }
    this.phase = phase;
    this.phaseAt = t;
    this.phaseUntil = dur ? t + dur : 0;
    if (phase === 'build') this.buildAt = t;
    if (phase === 'relax') this.relaxGoalD = this._goalD();
    this.logFn({ type: 'director', name: 'phase', phase, from: prev, I: +this.I.toFixed(3), why, len: +(t - (this._prevAt ?? t)).toFixed(1) });
    this._prevAt = t;
  }

  _phases(t) {
    const rr = (a) => a[0] + this.rng() * (a[1] - a[0]);
    switch (this.phase) {
      case 'build':
        if (this.I >= DIR.PEAK) this._enter('sustain', rr(DIR.SUSTAIN));
        break;
      case 'sustain':
        if (t >= this.phaseUntil) this._enter('fade');
        break;
      case 'fade':
        if (this.I < DIR.FADE_EXIT && t - this.engagedAt >= DIR.FADE_CALM) this._enter('relax', rr(DIR.RELAX));
        break;
      case 'relax': {
        const gd = this._goalD();
        const travelled = gd !== null && this.relaxGoalD !== null && this.relaxGoalD - gd >= DIR.RELAX_TRAVEL;
        if (t >= this.phaseUntil || travelled) this._enter('build', 0, travelled ? 'road' : 'time');
        break;
      }
      default: this._enter('build');
    }
  }

  _goalD() {
    const g = this.mission.goal, h = this.hero;
    return g && h ? dist(h.pos.x, h.pos.z, g.x, g.z) : null;
  }

  // ------------------------------------------------------------ pacing
  // Evening's progress p: time over 25 min or missions done over five, less
  // 0.1 per try in the current mission.
  progress() {
    const tr = this.roundStart === null ? 0 : (this.t - this.roundStart) / DIR.ROUND;
    return clamp(Math.max(tr, (this.mission.index || 0) / DIR.MISSIONS) - DIR.RETRY_P * (this.tries || 0), 0, 1);
  }

  interval() {
    const p = this.progress();
    const k = DIR.TENSION[this.mission.tension] ?? 1;
    return lerp(DIR.INTERVAL[0], DIR.INTERVAL[1], Math.pow(p, 0.8)) * k;
  }

  _trexCap() { return (this.mission.index || 0) >= 4 ? 2 : 1; }
  _trexOk() {
    const allowed = this.mission.trexAllowed ?? (this.missionSet ? this.trexSeen : true);
    return !!allowed && this._count('trex') < this._trexCap();
  }

  _count(type) { return (this.dinos || []).filter((d) => !d.dead && !d.removed && d.type === type).length; }

  // May the caps send d back to the pool? Not a boss, the flock leader, a mission's own animal or a
  // siege's, nothing that hunts or breaks in, nothing she or the camera sees. Since Kim 2026-11-22
  // ("det får inte vara många dinosar") the round's own animals and the zones' count too, not only
  // the director's arrivals: with a cap of four the five round Stortorget held it, and nothing came.
  _cullable(d) {
    return !d.dead && !d.removed && !d.boss && !d.leader && !d.mission && d.arrivalKind !== 'siege' && d.arrivalKind !== 'breach' && d.arrivalKind !== 'breakin'
      && !HUNTING.has(d.state) && d.state !== 'breach' && d.state !== 'search' && !this._seen(d.pos.x, d.pos.z, 3);
  }

  // The farthest animal within CAP_R that only strolls (not a hunt's) goes back to the pool, to make
  // room for one that comes for her.
  _swapIdle() {
    const h = this.hero;
    const idle = (this.dinos || []).filter((d) => (d.state === 'wander' || d.state === 'idle') && d.arrivalKind !== 'hunt' && dist(d.pos.x, d.pos.z, h.pos.x, h.pos.z) <= DIR.CAP_R && this._cullable(d));
    if (!idle.length) return false;
    idle.sort((a, b) => dist(b.pos.x, b.pos.z, h.pos.x, h.pos.z) - dist(a.pos.x, a.pos.z, h.pos.x, h.pos.z));
    this._remove(idle[0], 'swap');
    this.culled++;
    this.near--; this.alive--;
    return true;
  }

  // Room under the caps for n more: near (within CAP_R) and on the island.
  // hunt: a hunt may take the place of an animal that only strolls near her.
  _room(n, hunt = false) {
    if (this.near + n > DIR.CAP_NEAR) {
      if (hunt) this._swapIdle();
      return false;   // next frame, with the counts updated
    }
    if (this.alive + n > DIR.CAP_TOTAL) {
      // the total is full of animals far away: send the farthest
      // that nobody sees and that does not hunt back to the pool
      const far = (this.dinos || []).filter((d) => this._cullable(d)
        && dist(d.pos.x, d.pos.z, this.hero.pos.x, this.hero.pos.z) > DIR.CULL_FAR);
      if (!far.length) return false;
      far.sort((a, b) => dist(b.pos.x, b.pos.z, this.hero.pos.x, this.hero.pos.z) - dist(a.pos.x, a.pos.z, this.hero.pos.x, this.hero.pos.z));
      this._remove(far[0], 'far');
      this.culled++;
      return false;   // next frame, with the counts updated
    }
    return true;
  }

  _arrivals(t) {
    const o = this.overrideO;
    const hunters = !o && !this.mission.noArrivals && (this.phase === 'build' || this.phase === 'sustain') && t >= this.quietUntil;
    if (!this.pending && hunters && this.nextArrival !== null && t >= this.nextArrival) {
      this.pending = this._composeHunt();
    }
    if (!this.pending && !o && this.phase === 'relax' && !this.mission.noArrivals && t >= this.quietUntil) {
      if (this.nextAmbient === null || this.nextAmbient < this.phaseAt) this.nextAmbient = this.phaseAt + this._rr(DIR.AMBIENT_EVERY);
      if (t >= this.nextAmbient) this.pending = this._composeAmbient(false);
    }
    if (!this.pending) return;
    const P = this.pending;
    if (!this._room(P.n, P.kind === 'hunt')) {
      // a smaller group when it fits (raptors at least two), else wait; while
      // the near cap is full, an idle animal near her is sent to look for her
      // every 8 s (they had lost her and stood about, holding the cap)
      const fit = Math.min(DIR.CAP_NEAR - this.near, DIR.CAP_TOTAL - this.alive);
      const minN = P.type === 'raptor' ? 2 : 1;
      if (!P.ambient && fit >= minN && fit < P.n) P.n = fit;
      else {
        this.capWaits++;
        if (!P.ambient && (this.phase === 'build' || this.phase === 'sustain') && t - this.lastNudge >= DIR.NUDGE_EVERY) { this.lastNudge = t; this._nudgeIdle(); }
        if (P.ambient && !this._roomFor2()) { this.pending = null; this._afterArrival(P, false); }
        return;
      }
    }
    // the last half of the frames take either side of her (behind is a preference, not a wall)
    const at = this._place(P.type, P.n, P.ring, P.frames >= DIR.TRY_FRAMES / 2 ? { ...(P.opts || {}), anySide: true } : P.opts || {});
    P.frames++;
    if (at) {
      const ds = this._spawnGroup(P.type, at, { arrival: true, kind: P.kind });
      this._afterSpawn(P, ds, at);
      this.pending = null;
      this._afterArrival(P, true);
    } else if (P.frames >= DIR.TRY_FRAMES) {
      this.skipped++;
      this.logFn({ type: 'director', name: 'arrival_skipped', kind: P.kind, dino: P.type });
      this.pending = null;
      this._afterArrival(P, false);
    }
  }

  // The farthest idle animal within CAP_R that does not see her is given an
  // area near her to search (summon), so a full cap still means pressure.
  _nudgeIdle() {
    const h = this.hero;
    const idle = (this.dinos || []).filter((d) => !d.dead && !d.removed && !d.boss && !d.leader && d.arrivalKind !== 'ambient' && d.arrivalKind !== 'herd' && d.arrivalKind !== 'alley' && (d.state === 'wander' || d.state === 'idle')
      && dist(d.pos.x, d.pos.z, h.pos.x, h.pos.z) <= DIR.CAP_R && dist(d.pos.x, d.pos.z, h.pos.x, h.pos.z) > 20);
    if (!idle.length) return false;
    idle.sort((a, b) => dist(b.pos.x, b.pos.z, h.pos.x, h.pos.z) - dist(a.pos.x, a.pos.z, h.pos.x, h.pos.z));
    const d = idle[0], p = this._jitter(h.pos.x, h.pos.z, d.type);
    if (!p) return false;
    summonDino(d, this.t, p.x, p.z);
    this.nudged++;
    this.logFn({ type: 'director', name: 'nudge', id: d.id, dino: d.type });
    return true;
  }

  // Over the near cap (she walked into them): the farthest arrival within
  // CAP_R that nobody sees and that does not hunt goes back to the pool.
  _trimNear() {
    const h = this.hero;
    const cand = (this.dinos || []).filter((d) => this._cullable(d) && dist(d.pos.x, d.pos.z, h.pos.x, h.pos.z) <= DIR.CAP_R);
    if (!cand.length) return false;
    cand.sort((a, b) => dist(b.pos.x, b.pos.z, h.pos.x, h.pos.z) - dist(a.pos.x, a.pos.z, h.pos.x, h.pos.z));
    this._remove(cand[0], 'near_cap');
    this.culled++;
    return true;
  }

  _roomFor2() { return this.near + 2 <= DIR.CAP_NEAR && this.alive + 2 <= DIR.CAP_TOTAL; }

  _afterArrival(P, ok) {
    if (P.kind === 'hunt') this.nextArrival = this.t + (ok ? this.interval() : DIR.SKIP_WAIT);
    else if (P.kind === 'ambient') this.nextAmbient = this.t + this._rr(DIR.AMBIENT_EVERY);
    if (P.then) P.then(ok);
  }

  _rr(a) { return a[0] + this.rng() * (a[1] - a[0]); }
  _ri(a, b) { return a + Math.floor(this.rng() * (b - a + 1)); }

  _composeHunt(extra = {}) {
    const p = this.progress();
    const w = { raptor: 1 - 0.45 * p, trike: 0.15 + 0.25 * p, trex: this._trexOk() ? 0.10 * p : 0 };
    let r = this.rng() * (w.raptor + w.trike + w.trex), type = 'raptor';
    for (const k of ['raptor', 'trike', 'trex']) { if (r < w[k]) { type = k; break; } r -= w[k]; }
    // how many: DIR.HUNT_N (raptors 2 to 4, later 3 to 5, as in the first version; one, later one or two, 2026-11-22 to 2027-01-02)
    const H = DIR.HUNT_N;
    const n = type === 'raptor' ? this._ri(...(p < 0.4 ? H.early : H.late)) : type === 'trike' ? (p > 0.6 && this.rng() < H.trike2 ? 2 : 1) : 1;
    return { kind: 'hunt', type, n, ring: this.ring, frames: 0, ...extra };
  }

  // Relax: animals on the way that do not hunt (6.4); herd = a bigger one under build.
  _composeAmbient(herd) {
    const trikes = this.rng() < 0.6;
    const N = DIR.AMBIENT_N, n = this._ri(...(herd ? (trikes ? N.herdTrike : N.herd) : trikes ? N.trike : N.other));   // DIR.AMBIENT_N
    return { kind: herd ? 'herd' : 'ambient', ambient: true, type: trikes ? 'trike' : 'raptor', n, ring: DIR.AMBIENT_RING, frames: 0, opts: { wide: trikes } };
  }

  _spawnGroup(type, at, opts) {
    const out = [];
    for (const p of at) {
      const d = this.spawnFn(type, p.x, p.z, { arrival: true, ...opts });
      if (!d) continue;
      if (d.arrival === undefined) d.arrival = true;
      d.arrivalKind = opts.kind || null;
      if (d.spawnedAt === undefined) d.spawnedAt = this.t;
      if (opts.boss) d.boss = true;
      out.push(d);
    }
    return out;
  }

  _afterSpawn(P, ds, at) {
    if (!ds.length) return;
    const c = at[0], t = this.t;
    // heard first: the call from where they are
    this.sound.play(CALL[P.type], { x: c.x, y: HEAD_Y[P.type], z: c.z }, { gain: 1 });
    const rec = { t: +(t - (this.roundStart || 0)).toFixed(2), type: P.type, n: ds.length, kind: P.kind, ids: ds.map((d) => d.id), x: +c.x.toFixed(1), z: +c.z.toFixed(1), d: +dist(c.x, c.z, this.hero.pos.x, this.hero.pos.z).toFixed(1) };
    this.arrivals.push(rec);
    this.logFn({ type: 'director', name: 'arrival', ...rec });
    if (P.ambient) {
      // they walk the street and do not come for her; trikes see 15 m for 30 s
      const tgt = this._roamTarget(P.type, c);
      for (const d of ds) {
        if (P.type === 'trike' && d.sightCap) d.sightCap(DIR.HERD_SIGHT, t + DIR.HERD_SIGHT_T);
        if (tgt && d.roam) d.roam(t, tgt.x + (this.rng() - 0.5) * 3, tgt.z + (this.rng() - 0.5) * 3);
      }
      // and a roar far away
      if (P.kind === 'ambient') {
        const a = this.rng() * Math.PI * 2;
        this.sound.play('trex_roar', { x: this.hero.pos.x + Math.sin(a) * 170, y: 4, z: this.hero.pos.z - Math.cos(a) * 170 }, { gain: 0.8 });
      }
      return;
    }
    if (P.noSummon) return;
    const to = P.summonTo;
    this._at(t + this._rr(DIR.SUMMON_DELAY), () => {
      const h = this.hero;
      for (const d of ds) {
        if (d.dead || d.removed) continue;
        const p = to ? this._jitter(to.x, to.z, d.type, to.r ?? 4, 1) : this._jitter(h.pos.x, h.pos.z, d.type);
        if (p) summonDino(d, this.t, p.x, p.z);
      }
    }, 'summon');
  }

  // A point SUMMON_MIN to SUMMON_JITTER m from (x, z), on this walker's cells,
  // never (x, z) itself (Alien: Isolation: the director gives an area).
  _jitter(x, z, type, rMax = DIR.SUMMON_JITTER, rMin = DIR.SUMMON_MIN) {
    const nav = this.nav, bit = BITS[type] || BITS.raptor;
    for (let i = 0; i < 12; i++) {
      const a = this.rng() * Math.PI * 2, r = rMin + this.rng() * Math.max(0, rMax - rMin);
      const k = nav.nearestOk(x + Math.sin(a) * r, z - Math.cos(a) * r, bit, 3);
      if (k >= 0) return { x: nav.cx(k), z: nav.cz(k) };
    }
    const k = nav.nearestOk(x, z, bit, 12);
    return k >= 0 ? { x: nav.cx(k), z: nav.cz(k) } : null;
  }

  _roamTarget(type, from) {
    const nav = this.nav, bit = BITS[type], h = this.hero;
    for (let i = 0; i < 16; i++) {
      const a = this.rng() * Math.PI * 2, r = 30 + this.rng() * 30;
      const x = from.x + Math.sin(a) * r, z = from.z - Math.cos(a) * r;
      if (dist(x, z, h.pos.x, h.pos.z) < 60) continue;
      const k = nav.nearestOk(x, z, bit, 3);
      if (k >= 0 && this._sameComp(bit, k, nav.index(from.x, from.z))) return { x: nav.cx(k), z: nav.cz(k) };
    }
    return null;
  }

  // ------------------------------------------------------------ where
  // Not seen by her or the camera: walls between her and the point, walls
  // between the camera and the point, and the view says no (frustum).
  // Sight over the low walls: nav.los, or a ray that skips them reaches b.
  _los(ax, az, bx, bz) {
    const nav = this.nav;
    if (nav.los(ax, az, bx, bz)) return true;
    if (!this.lowSkip || !nav.ray) return false;
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1e-6;
    return !nav.ray(ax, az, dx / L, dz / L, L, this.lowSkip);
  }

  // The point and four points r/1.5 m round it (an animal's head and tail,
  // a step into the open) must all be behind walls.
  _seen(x, z, r = 1.5) {
    const h = this.hero, v = this.view, nav = this.nav;
    if (v && v.sees && v.sees(x, z, r)) return true;
    const o = Math.max(1, r / 1.5);
    for (const [ox, oz] of [[0, 0], [o, 0], [-o, 0], [0, o], [0, -o]]) {
      if (h && this._los(h.pos.x, h.pos.z, x + ox, z + oz)) return true;
      if (v && v.x !== undefined && this._los(v.x, v.z, x + ox, z + oz)) return true;
    }
    return false;
  }

  _sameComp(bit, a, b) {
    const comp = this.nav.comp && this.nav.comp[bit];
    if (!comp || a < 0 || b < 0) return true;
    return comp[a] >= 0 && comp[a] === comp[b];
  }

  _heroCell(bit) {
    const h = this.hero, nav = this.nav;
    const k = nav.index(h.pos.x, h.pos.z);
    if (nav.okIdx(k, bit)) return k;
    return nav.nearestOk(h.pos.x, h.pos.z, bit, 30);
  }

  // n places for `type`, SPACING apart, ring [min, max] from `about` (her
  // by default), out of sight, not in a room, not near the mission's goal,
  // behind her (towards the goal) in 70 % of the tries. opts: about {x, z},
  // dir (degrees, a place name or {x, z}: within 60 deg of it from `about`),
  // wide (a cell where a T. rex fits too: a broad street), near (the hero
  // field component need not match: false), allowGoal.
  _place(type, n, ring, opts = {}) {
    const nav = this.nav, h = this.hero, bit = BITS[type] || BITS.raptor;
    const about = opts.about || h.pos;
    const goal = this.mission.goal;
    let fwd = null;
    if (goal) fwd = { x: goal.x - h.pos.x, z: goal.z - h.pos.z };
    else if (this.view && this.view.x !== undefined) fwd = { x: h.pos.x - this.view.x, z: h.pos.z - this.view.z };
    const behind = this.rng() < DIR.BEHIND;
    const dirA = opts.dir !== undefined ? this._dirAngle(opts.dir, about) : null;
    const target = this._heroCell(bit);
    const zones = this.zones.filter((zn) => { const d = dist(zn.pos[0], zn.pos[1], about.x, about.z); return d >= ring[0] && d <= ring[1] && d <= DIR.ZONE_R; });
    for (let i = 0; i < DIR.TRIES; i++) {
      let x, z;
      if (zones.length && i % 3 === 0) {
        const zn = zones[Math.floor(this.rng() * zones.length)];
        x = zn.pos[0] + (this.rng() - 0.5) * 6; z = zn.pos[1] + (this.rng() - 0.5) * 6;
      } else {
        const a = dirA !== null ? dirA + (this.rng() - 0.5) * (120 * Math.PI / 180) : this.rng() * Math.PI * 2;
        const r = ring[0] + this.rng() * (ring[1] - ring[0]);
        x = about.x + Math.sin(a) * r; z = about.z - Math.cos(a) * r;
      }
      const k = nav.nearestOk(x, z, bit, 2);
      if (k < 0) continue;
      x = nav.cx(k); z = nav.cz(k);
      const d = dist(x, z, about.x, about.z);
      if (d < ring[0] || d > ring[1]) continue;
      if (dirA !== null && Math.abs(wrapA(Math.atan2(x - about.x, -(z - about.z)) - dirA)) > Math.PI / 3) continue;
      if (opts.wide && !nav.okIdx(k, BITS.trex)) continue;
      if (goal && !opts.allowGoal && dist(x, z, goal.x, goal.z) < DIR.GOAL_CLEAR) continue;
      if (this.level && this.level.interiorAt && this.level.interiorAt(x, z)) continue;
      if (fwd && !opts.about && !opts.anySide && dirA === null) {
        const s = (x - h.pos.x) * fwd.x + (z - h.pos.z) * fwd.z;
        if (behind ? s > 0 : s < 0) continue;
      }
      if (opts.near !== false && !this._sameComp(bit, k, target)) continue;
      if (this._seen(x, z, 3)) continue;
      const group = this._groupAt(x, z, n, bit);
      if (group) return group;
    }
    return null;
  }

  _dirAngle(dir, about) {
    if (typeof dir === 'number') return dir * Math.PI / 180;
    if (typeof dir === 'string' && DIRS[dir] !== undefined) return DIRS[dir] * Math.PI / 180;
    const p = typeof dir === 'string' ? PLACES[dir] : dir;
    if (p && p.x !== undefined) return Math.atan2(p.x - about.x, -(p.z - about.z));
    return null;
  }

  // The first animal at (x, z), the others SPACING apart round it, each on
  // a cell for its bit and out of sight. Null if they do not fit.
  _groupAt(x, z, n, bit) {
    const nav = this.nav, out = [{ x, z }];
    const offs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
    for (const [ox, oz] of offs) {
      if (out.length >= n) break;
      const px = x + ox * DIR.SPACING, pz = z + oz * DIR.SPACING;
      if (!nav.ok(px, pz, bit)) continue;
      if (out.some((q) => dist(q.x, q.z, px, pz) < DIR.SPACING * 0.9)) continue;
      if (this._seen(px, pz, 3)) continue;
      out.push({ x: px, z: pz });
    }
    return out.length >= n ? out : null;
  }

  // ------------------------------------------------------------ events
  _events(t, dt) {
    if (this.overrideO || this.mission.noArrivals) return;
    // camping: in the same house for 25 s during build
    if (this.camp.id && this.phase === 'build' && t - this.camp.since >= DIR.CAMP && !this.pending) {
      this.camp.since = t + DIR.EVENT_GAP;   // not again for a while
      this.request('house_breakin', { id: this.camp.id });
      return;
    }
    if (this.phase !== 'build' || t < this.quietUntil || this.pending || t - this.roundStart < DIR.FIRST) return;
    // bells: at the start of a build, at least 90 s apart
    if (t - this.buildAt < 1 && t - this.lastBells >= DIR.BELLS_GAP && t - this.lastEvent >= DIR.EVENT_GAP && this.roundStart !== null && t - this.roundStart > 30 && this.rng() < 0.5) {
      this.request('bells');
      return;
    }
    if (t - this.lastEvent < DIR.EVENT_GAP || t - this.buildAt < DIR.EVENT_SETTLE) return;
    if (this.rng() > DIR.EVENT_RATE * dt) return;
    const p = this.progress();
    const pick = [];
    if (t - this.lastBells >= DIR.BELLS_GAP) pick.push('bells');
    if (p > 0.4 && this._trexOk()) pick.push('trex_breach_street');
    if (this._peopleNear(DIR.PACK_R).length >= 3) pick.push('pack_run');
    if (this.crowd && this.level && this.level.data && this.level.data.streets) pick.push('alley_scream');
    if (p > 0.5) pick.push('herd');
    if (this.dusk && !this.powerOutDone && (this.dusk.k ?? 0) >= 0.6) pick.push('power_out');
    if (!pick.length) return;
    this.request(pick[Math.floor(this.rng() * pick.length)]);
  }

  _event(name, ok = true) {
    if (!ok) { this.logFn({ type: 'director', name: 'event_failed', event: name }); return false; }
    this.lastEvent = this.t;
    this.events.push({ t: +(this.t - (this.roundStart || 0)).toFixed(2), name });
    this.logFn({ type: 'director', name: 'event', event: name });
    return true;
  }

  _peopleNear(r) {
    const c = this.crowd, h = this.hero;
    if (!c || !c.people || !h) return [];
    return c.people.filter((p) => !p.inside && p.state !== 'flee' && p.state !== 'hide' && p.state !== 'cower' && p.state !== 'lost' && dist(p.pos.x, p.pos.z, h.pos.x, h.pos.z) <= r);
  }

  // 'bells' | 'trex_breach_street' | 'pack_run' | 'power_out' | 'house_breakin'
  // | 'alley_scream' | 'herd' | 'trex_reveal' | 'scare' | 'summon' | 'arrival'
  // Returns true when it happened (or is under way), false when there was no place.
  request(name, o = {}) {
    const h = this.hero;
    if (!h) return false;
    switch (name) {
      case 'bells': return this._bells(o);
      case 'trex_breach_street': return this._trexBreachStreet(o);
      case 'pack_run': return this._packRun(o);
      case 'power_out': {
        // without a dusk there are no lanterns to put out: say so, so the
        // mission does it itself (it called this with dusk still null in boot)
        if (!this.dusk || !this.dusk.powerOut) return this._event('power_out', false);
        const x = o.x ?? h.pos.x, z = o.z ?? h.pos.z, r = o.r ?? 250;
        this.dusk.powerOut(x, z, r);
        this.sound.play('power_down', { x: h.pos.x + 20, y: 4, z: h.pos.z }, { gain: 1 });
        this.powerOutDone = true;
        return this._event('power_out');
      }
      case 'house_breakin': return this._houseBreakin(o);
      case 'alley_scream': return this._alleyScream(o);
      case 'herd': {
        if (this.pending) return false;
        this.pending = { ...this._composeAmbient(true), kind: 'herd' };
        return this._event('herd');
      }
      case 'trex_reveal': return !!this._trexReveal(o);
      case 'scare': {
        const x = o.x ?? h.pos.x, z = o.z ?? h.pos.z, r = o.r ?? 40, s = o.s ?? 6;
        let n = 0;
        for (const d of this.dinos || []) {
          if (d.dead || d.removed || dist(d.pos.x, d.pos.z, x, z) > r) continue;
          if (d.scare) d.scare(this.t, x, z, s); else fallbackScare(d, this.t, x, z, this.nav);
          n++;
        }
        this._event('scare');
        return n > 0;
      }
      case 'summon': {
        const x = o.x ?? h.pos.x, z = o.z ?? h.pos.z;
        const list = o.dinos || (this.dinos || []).filter((d) => !d.dead && !d.removed && (o.type ? d.type === o.type : true) && (o.r ? dist(d.pos.x, d.pos.z, x, z) <= o.r : true));
        for (const d of list) { const p = this._jitter(x, z, d.type, o.jitter ?? 4, 1); if (p) summonDino(d, this.t, p.x, p.z); }
        return list.length > 0;
      }
      case 'arrival': {
        // a forced arrival: { type, n, ring, about, dir, summonTo, breach, noSummon }
        const type = o.type || 'raptor';
        const P = { kind: o.kind || 'forced', type, n: o.n || 1, ring: o.ring || this.ring, frames: 0, summonTo: o.summonTo, noSummon: o.noSummon,
          opts: { about: o.about, dir: o.dir, allowGoal: true, near: o.about ? false : undefined }, then: o.then };
        if (o.now) {
          const at = this._place(type, P.n, P.ring, P.opts);
          if (!at) return false;
          const ds = this._spawnGroup(type, at, { arrival: true, kind: P.kind, boss: o.boss });
          this._afterSpawn(P, ds, at);
          if (o.then) o.then(true, ds);
          return ds;
        }
        this.queue.push({ at: this.t, what: 'arrival', fn: () => this._queueArrival(P) });
        return true;
      }
      default: return false;
    }
  }

  // An arrival that waits for the pending slot.
  _queueArrival(P) {
    if (this.pending) { this._at(this.t + 0.2, () => this._queueArrival(P), 'arrival'); return; }
    this.pending = P;
  }

  _at(at, fn, what = '') { this.queue.push({ at, fn, what }); }

  // Bells: the nearer of Storkyrkan and Tyska kyrkan strikes 3 to 5 times,
  // and an arrival follows 6 to 10 s later. The bells mean "they are coming".
  _bells() {
    const h = this.hero;
    const ch = [PLACES.storkyrkan, PLACES.tyska_kyrkan].sort((a, b) => dist(a.x, a.z, h.pos.x, h.pos.z) - dist(b.x, b.z, h.pos.x, h.pos.z))[0];
    const n = this._ri(DIR.BELL_STROKES[0], DIR.BELL_STROKES[1]);
    for (let i = 0; i < n; i++) this._at(this.t + i * DIR.BELL_EVERY, () => this.sound.play('drama_bell', ch, { gain: 1 }), 'bell');
    this.lastBells = this.t;
    this._at(this.t + (n - 1) * DIR.BELL_EVERY + this._rr(DIR.BELL_ARRIVAL), () => {
      if (!this.overrideO) this._queueArrival(this._composeHunt({ kind: 'bells' }));
    }, 'bells arrival');
    return this._event('bells');
  }

  // A T. rex behind a corner or an alley's mouth 20 to 35 m ahead of her,
  // out of sight, with a visible street within 8 m of it: dust, stones,
  // shake, roar, a hole in the facade at the corner, and it steps out.
  _trexBreachStreet() {
    const nav = this.nav, h = this.hero, bit = BITS.trex;
    if (!this._trexOk() || !this._room(1)) return this._event('trex_breach_street', false);
    let fwd = this.mission.goal ? Math.atan2(this.mission.goal.x - h.pos.x, -(this.mission.goal.z - h.pos.z)) : null;
    if (fwd === null && this.view && this.view.x !== undefined) fwd = Math.atan2(h.pos.x - this.view.x, -(h.pos.z - this.view.z));
    if (fwd === null) fwd = h.heading || 0;
    const target = this._heroCell(bit);
    for (let i = 0; i < DIR.TRIES * 2; i++) {
      const a = fwd + (this.rng() - 0.5) * (140 * Math.PI / 180), r = this._rr(DIR.BREACH_AHEAD);
      const k = nav.nearestOk(h.pos.x + Math.sin(a) * r, h.pos.z - Math.cos(a) * r, bit, 2);
      if (k < 0 || !this._sameComp(bit, k, target)) continue;
      const x = nav.cx(k), z = nav.cz(k);
      if (this._seen(x, z, 4)) continue;
      if (this.level && this.level.interiorAt && this.level.interiorAt(x, z)) continue;
      // the corner: a wall on the line from it to her, and a point it can
      // stand on within 8 m that she does see (it steps out there)
      const toH = Math.atan2(h.pos.x - x, -(h.pos.z - z));
      let out = null;
      for (let j = 0; j < 10 && !out; j++) {
        const b = toH + (this.rng() - 0.5) * 1.6, s = 4 + this.rng() * 4;
        const q = nav.nearestOk(x + Math.sin(b) * s, z - Math.cos(b) * s, bit, 1);
        if (q >= 0 && this._los(h.pos.x, h.pos.z, nav.cx(q), nav.cz(q)) && nav.gridLos(x, z, nav.cx(q), nav.cz(q), bit)) out = { x: nav.cx(q), z: nav.cz(q) };
      }
      if (!out) continue;
      // the corner it breaks: the house next to it on the line to her. From it
      // towards her, the first house wall is the house's back; the next one is
      // its facade towards her, where the hole goes (normal towards her).
      const dx = h.pos.x - x, dz = h.pos.z - z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      const back = nav.ray ? nav.ray(x, z, ux, uz, L, this.lowSkip) : null;
      if (!back || back.t > 15) continue;
      const front = nav.ray(back.x + ux * 0.05, back.z + uz * 0.05, ux, uz, L - back.t, this.lowSkip);
      const f = front && front.t < 25 ? front : back;
      const hit = { x: f.x, z: f.z, nx: -f.nx, nz: -f.nz };
      if (f === back) { hit.nx = f.nx; hit.nz = f.nz; }
      const ds = this._spawnGroup('trex', [{ x, z }], { arrival: true, kind: 'breach' });
      if (!ds.length) return this._event('trex_breach_street', false);
      const d = ds[0];
      d.heading = toH;
      if (hit) {
        // the broken corner: plaster and stone knocked off, not a way
        // through (it comes round the corner), kept on its wall's length
        const on = alongWall(nav.walls, hit.x, hit.z, 3);
        this.fx('hole', { x: on.x, z: on.z, nx: hit.nx, nz: hit.nz, w: on.w, h: 3.5, kind: 'wall' });
        this.fx('dust', { x: hit.x + hit.nx * 1.5, y: 2, z: hit.z + hit.nz * 1.5, r: 3 });
        this.fx('rubble', { x: hit.x + hit.nx * 1.2, z: hit.z + hit.nz * 1.2, n: 18, nx: hit.nx, nz: hit.nz });
        this.sound.play('drama_facade_crumble', { x: hit.x, y: 2, z: hit.z }, { gain: 1 });
      }
      this.fx('shake', { s: 0.3 });
      this.sound.play('trex_roar', { x, y: 4, z }, { gain: 1, force: true });
      this.trexSeen = true;
      this.arrivals.push({ t: +(this.t - (this.roundStart || 0)).toFixed(2), type: 'trex', n: 1, kind: 'breach', ids: [d.id], x: +x.toFixed(1), z: +z.toFixed(1), d: +dist(x, z, h.pos.x, h.pos.z).toFixed(1) });
      this._at(this.t + 0.6, () => { if (!d.dead && !d.removed) summonDino(d, this.t, out.x, out.z, true); }, 'breach out');
      this._at(this.t + 2.2, () => { if (!d.dead && !d.removed) { const p = this._jitter(h.pos.x, h.pos.z, 'trex', 4, 1); if (p) summonDino(d, this.t, p.x, p.z, true); } }, 'breach hunt');
      return this._event('trex_breach_street');
    }
    return this._event('trex_breach_street', false);
  }

  // 3 to 5 people run past her down the street with 3 raptors 6 m behind,
  // the raptors drive them for 6 s (no harm) and then go for her if they see her.
  _packRun() {
    const h = this.hero, nav = this.nav;
    const cand = this._peopleNear(DIR.PACK_R).filter((p) => dist(p.pos.x, p.pos.z, h.pos.x, h.pos.z) > 15);
    if (cand.length < 3 || !this._room(3)) return this._event('pack_run', false);
    // a leader the camera does not see, and its neighbours
    cand.sort((a, b) => dist(b.pos.x, b.pos.z, h.pos.x, h.pos.z) - dist(a.pos.x, a.pos.z, h.pos.x, h.pos.z));
    for (const lead of cand) {
      const toH = { x: h.pos.x - lead.pos.x, z: h.pos.z - lead.pos.z }, L = Math.hypot(toH.x, toH.z) || 1;
      // raptors 6 m behind them, on the far side from her, out of sight
      const bx = lead.pos.x - (toH.x / L) * 6, bz = lead.pos.z - (toH.z / L) * 6;
      const k = nav.nearestOk(bx, bz, BITS.raptor, 2);
      if (k < 0 || this._seen(nav.cx(k), nav.cz(k), 3)) continue;
      const group = this._groupAt(nav.cx(k), nav.cz(k), 3, BITS.raptor);
      if (!group) continue;
      const runners = cand.filter((p) => dist(p.pos.x, p.pos.z, lead.pos.x, lead.pos.z) < 14).slice(0, 5);
      if (runners.length < 3) continue;
      const ds = this._spawnGroup('raptor', group, { arrival: true, kind: 'pack' });
      this._afterSpawn({ kind: 'pack', type: 'raptor', noSummon: true }, ds, group);
      const threat = { x: group[0].x, z: group[0].z };
      for (const p of runners) panic(p, this.t, threat, this.crowd);
      // the raptors run after the people for 6 s, then the usual sight takes over
      for (const d of ds) driveDino(d, this.t, runners, 6, this.nav);
      this.sound.play('raptor_shriek', { x: threat.x, y: 1.2, z: threat.z }, { gain: 1 });
      return this._event('pack_run');
    }
    return this._event('pack_run', false);
  }

  // Camping: she has stood in the same house for 25 s under build. A
  // triceratops to the door (it rams it), else a T. rex (head in), else two
  // raptors. breakin.js does the breaking (d.breach(it)).
  _houseBreakin(o) {
    const lv = this.level, nav = this.nav;
    const it = lv && lv.interiors ? lv.interiors.find((q) => q.id === (o.id ?? this.camp.id)) || (lv.interiorAt && this.hero ? lv.interiorAt(this.hero.pos.x, this.hero.pos.z) : null) : null;
    if (!it || !it.door) return this._event('house_breakin', false);
    const mid = { x: (it.door[0][0] + it.door[1][0]) / 2, z: (it.door[0][1] + it.door[1][1]) / 2 };
    const out = { x: mid.x - it.inward[0] * 2.6, z: mid.z - it.inward[1] * 2.6 };
    const near = (bit) => { const k = nav.nearestOk(out.x, out.z, bit, 3); return k >= 0 && dist(nav.cx(k), nav.cz(k), mid.x, mid.z) <= 4.5 ? k : -1; };
    let type = o.type || null;
    if (!type) type = near(BITS.trike) >= 0 ? 'trike' : near(BITS.trex) >= 0 && this._trexOk() ? 'trex' : 'raptor';
    const n = type === 'raptor' ? 2 : 1;
    if (!this._room(n)) return this._event('house_breakin', false);
    const at = this._place(type, n, o.ring || [30, 60], { about: mid, allowGoal: true, near: false });
    if (!at) return this._event('house_breakin', false);
    const ds = this._spawnGroup(type, at, { arrival: true, kind: 'breakin' });
    this._afterSpawn({ kind: 'breakin', type, noSummon: true }, ds, at);
    for (const d of ds) {
      if (type !== 'raptor' && d.breach) d.breach(it, this.t);
      else summonDino(d, this.t, mid.x - it.inward[0] * 1.0, mid.z - it.inward[1] * 1.0);
    }
    return this._event('house_breakin');
  }

  // A scream from an alley 30 to 60 m away. Half the time a person sits
  // there to be led to a door (the director rests at once), else two
  // raptors wait in the alley.
  _alleyScream() {
    const h = this.hero, nav = this.nav, streets = this.level && this.level.data && this.level.data.streets;
    if (!streets) return this._event('alley_scream', false);
    const pts = [];
    for (const s of streets) {
      if (s.kind !== 'gränd') continue;
      for (const p of s.polyline) { const d = dist(p[0], p[1], h.pos.x, h.pos.z); if (d >= DIR.ALLEY_R[0] && d <= DIR.ALLEY_R[1]) pts.push(p); }
    }
    for (let i = 0; i < 20 && pts.length; i++) {
      const p = pts[Math.floor(this.rng() * pts.length)];
      const k = nav.nearestOk(p[0], p[1], BITS.hero, 1.5);
      if (k < 0) continue;
      const x = nav.cx(k), z = nav.cz(k);
      if (this._seen(x, z, 2)) continue;
      const person = this.rng() < 0.5 ? this._personTo(x, z) : null;
      this.sound.play(person && person.kind === 'child' ? 'people_scream_child' : 'people_scream_woman', { x, y: 1.5, z }, { gain: 1 });
      if (person) {
        this._event('alley_scream');
        this.alleyPerson = person;
        if (this.phase !== 'relax') this._enter('relax', this._rr(DIR.RELAX), 'alley');
        return true;
      }
      if (!this._room(2)) return this._event('alley_scream', false);
      // two raptors in the alley or at its mouth (narrow alleys have no raptor cells), out of sight
      const at = this._groupAt(x, z, 2, BITS.raptor) || this._place('raptor', 2, [0, 12], { about: { x, z }, allowGoal: true, near: false });
      if (!at) continue;
      const ds = this._spawnGroup('raptor', at, { arrival: true, kind: 'alley' });
      this._afterSpawn({ kind: 'alley', type: 'raptor', noSummon: true }, ds, at);
      return this._event('alley_scream');
    }
    return this._event('alley_scream', false);
  }

  // A person out of sight moved to (x, z), cowering: scripted when people.js
  // has crowd.scripted, else the plain fields.
  _personTo(x, z) {
    const c = this.crowd;
    if (!c || !c.people) return null;
    const free = c.people.filter((p) => !p.inside && p.state !== 'flee' && !this._seen(p.pos.x, p.pos.z, 2));
    if (!free.length) return null;
    const p = free[Math.floor(this.rng() * free.length)];
    if (p.pos.set) p.pos.set(x, 0, z); else { p.pos.x = x; p.pos.z = z; }
    if (p.model && p.model.position) p.model.position.set(x, 0, z);
    p.state = 'cower'; p.threat = { x: x + 3, z }; p.alarmT = this.t; p.loud = true; p.goal = null; p.inside = null;
    return p;
  }

  // The T. rex shows itself (mission 2): ring [70, 110] from `near`,
  // towards `from`, out of sight; it roars and comes to `near`.
  _trexReveal(o) {
    const near = o.near || this.hero.pos;
    const at = this._place('trex', 1, o.ring || [70, 110], { about: near, dir: o.from, allowGoal: true, near: false });
    if (!at) { this._event('trex_reveal', false); return null; }
    const ds = this._spawnGroup('trex', at, { arrival: true, kind: 'reveal', boss: true });
    if (!ds.length) return null;
    this.trexSeen = true;
    this._afterSpawn({ kind: 'reveal', type: 'trex', summonTo: { x: near.x, z: near.z, r: 6 } }, ds, at);
    this._event('trex_reveal');
    return ds[0];
  }

  // A living boss of the type, else a new one out of sight near `near`.
  ensureBoss(type, near) {
    const live = (this.dinos || []).find((d) => d.boss && d.type === type && !d.dead && !d.removed);
    if (live) return live;
    if (!this.hero) return null;
    const about = near || this.hero.pos;
    const farEnough = dist(about.x, about.z, this.hero.pos.x, this.hero.pos.z) > 40;
    const at = this._place(type, 1, farEnough ? [0, 50] : [40, 90], { about, allowGoal: true, near: false })
      || this._place(type, 1, this.ring, { allowGoal: true });
    if (!at) return null;
    const ds = this._spawnGroup(type, at, { arrival: true, kind: 'boss', boss: true });
    if (!ds.length) return null;
    ds[0].boss = true;
    if (near) ds[0].home = [near.x, near.z];
    if (type === 'trex') this.trexSeen = true;
    this.arrivals.push({ t: +(this.t - (this.roundStart || 0)).toFixed(2), type, n: 1, kind: 'boss', ids: [ds[0].id], x: +at[0].x.toFixed(1), z: +at[0].z.toFixed(1), d: +dist(at[0].x, at[0].z, this.hero.pos.x, this.hero.pos.z).toFixed(1) });
    return ds[0];
  }

  // A siege group: ring [50, 80] from the scene's point, from a direction,
  // summoned to it; with breach, the animal goes for that interior's door.
  _siegeGroup(s, g) {
    if (!this.overrideO || !this.overrideO.siege) return;
    const at0 = s.at || this.hero.pos;
    const it = g.breach && this.level && this.level.interiors ? this.level.interiors.find((q) => q.id === g.breach) : null;
    const P = { kind: 'siege', type: g.type, n: g.n || 1, ring: g.ring || [50, 80], frames: 0, summonTo: it ? null : { x: at0.x, z: at0.z, r: 4 },
      noSummon: !!it, opts: { about: at0, dir: g.from, allowGoal: true, near: false } };
    // under the caps too (Kim 2026-11-22): a smaller group when it fits, else it waits up
    // to SIEGE_WAIT s for room; a breach (the scene's T. rex or triceratops) then comes anyway
    let waited = 0;
    const go = () => {
      let room = Math.min(DIR.CAP_NEAR - (this.near || 0), DIR.CAP_TOTAL - (this.alive || 0));
      while (room < P.n && this._swapIdle()) room++;
      if (room < P.n) {
        if (room >= 1) P.n = room;
        else if (waited < DIR.SIEGE_WAIT || !it) {
          waited += 1;
          if (waited <= DIR.SIEGE_WAIT * 2) this._at(this.t + 1, go, 'siege wait');
          return;
        }
      }
      const at = this._place(P.type, P.n, P.ring, P.opts) || this._place(P.type, P.n, P.ring, { ...P.opts, dir: undefined });
      if (!at) { if (++P.frames < DIR.TRY_FRAMES * 3) this._at(this.t + 0.1, go, 'siege retry'); return; }
      const ds = this._spawnGroup(P.type, at, { arrival: true, kind: 'siege' });
      this._afterSpawn(P, ds, at);
      if (it) for (const d of ds) { if (d.breach) d.breach(it, this.t); else summonDino(d, this.t, at0.x, at0.z); }
    };
    go();
  }

  // ------------------------------------------------------------ bodies
  // At most 10; more: the oldest at least 30 s dead, over 60 m away and
  // out of sight goes back to the pool. None such: keep up to 16. Never a
  // body in view.
  _bodies() {
    const h = this.hero;
    // the level's own animals (spawnIndex) are never taken: main.js resetRound(true)
    // finds them by spawnIndex, and one in the pool came back alive on Försök igen
    const bodies = (this.dinos || []).filter((d) => d.dead && !d.removed && d.spawnIndex === undefined);
    this.bodyCount = bodies.length;
    if (bodies.length <= DIR.BODIES) return;
    bodies.sort((a, b) => (a.deadAt ?? 0) - (b.deadAt ?? 0));
    let pick = bodies.find((d) => this.t - (d.deadAt ?? 0) >= DIR.BODY_AGE && dist(d.pos.x, d.pos.z, h.pos.x, h.pos.z) > DIR.BODY_FAR && !this._seen(d.pos.x, d.pos.z, 2));
    if (!pick && bodies.length > DIR.BODIES_HARD) pick = bodies.find((d) => !this._seen(d.pos.x, d.pos.z, 2));
    if (pick) { this._remove(pick, 'body'); this.removedBodies++; }
  }

  _remove(d, why) {
    this.logFn({ type: 'director', name: 'removed', id: d.id, dino: d.type, why, dead: !!d.dead });
    this.removeFn(d);
  }

  // ------------------------------------------------------------ music and state
  _phaseFloor(t) {
    const F = DIR.FLOOR;
    switch (this.phase) {
      case 'relax': return F.relax;
      case 'build': return F.build * clamp((t - this.buildAt) / F.buildRamp, 0, 1);
      case 'sustain': return F.sustain;
      case 'fade': return Math.max(0, this.fadeFrom - F.fadeRate * (t - this.fadeAt));
      default: return 0;
    }
  }

  // The floor under G.threat: main.js does G.threat = max(G.threat, director.musicFloor()).
  musicFloor() { return Math.max(this._phaseFloor(this.t), this.mission.floor || 0); }

  get intensity() { return this.I; }

  _traceStep(t) {
    if (this.roundStart === null || t - this.traceAt < DIR.TRACE_DT) return;
    this.traceAt = t;
    this.trace.push([+(t - this.roundStart).toFixed(1), +this.I.toFixed(3), this.phase[0], this.near || 0]);
    if (this.trace.length > DIR.TRACE_MAX) this.trace.shift();
  }

  state() {
    const t = this.t;
    return {
      phase: this.phase, I: +this.I.toFixed(3), p: +this.progress().toFixed(3), tries: this.tries,
      nextArrival: this.nextArrival === null ? null : +(this.nextArrival - t).toFixed(1),
      interval: +this.interval().toFixed(1),
      alive: this.alive || 0, near: this.near || 0, maxNear: this.maxNear, bodies: this.bodyCount || 0,
      cap: { near: DIR.CAP_NEAR, total: DIR.CAP_TOTAL }, capWaits: this.capWaits, culled: this.culled, nudged: this.nudged, removedBodies: this.removedBodies, skipped: this.skipped,
      arrivals: this.arrivals.slice(), events: this.events.slice(),
      override: this.overrideO ? Object.keys(this.overrideO).filter((k) => k !== 'since') : null,
      pending: this.pending ? { kind: this.pending.kind, type: this.pending.type, n: this.pending.n, frames: this.pending.frames } : null,
      music: +this.musicFloor().toFixed(3), camp: this.camp.id ? +(t - this.camp.since).toFixed(1) : null,
      trace: this.trace,
    };
  }

  // For measuring the cap: n of a type at ring distance round her, in
  // sight or not, no caps. Returns the dinosaurs.
  debugFill(type, n, ring = [15, 40]) {
    const nav = this.nav, h = this.hero, bit = BITS[type] || BITS.raptor, out = [];
    const target = this._heroCell(bit);
    for (let i = 0; i < n * 30 && out.length < n; i++) {
      const a = this.rng() * Math.PI * 2, r = ring[0] + this.rng() * (ring[1] - ring[0]);
      const k = nav.nearestOk(h.pos.x + Math.sin(a) * r, h.pos.z - Math.cos(a) * r, bit, 2);
      if (k < 0 || !this._sameComp(bit, k, target)) continue;
      const x = nav.cx(k), z = nav.cz(k);
      if (out.some((d) => dist(d.pos.x, d.pos.z, x, z) < 1.2)) continue;
      // not an arrival: the caps and the trimming leave them alone
      const d = this.spawnFn(type, x, z, { arrival: false, debug: true });
      if (d) out.push(d);
    }
    return out;
  }
}

// ------------------------------------------------------------ helpers for dinosaurs

const wrapA = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

// d.summon when it has it (breakin.js), else the search dinos.js already
// has: go to the point, look round, and wander (it does not know where she is).
export function summonDino(d, t, x, z, hunt = false) {
  if (d.summon) return d.summon(t, x, z, hunt);
  d.lastKnown = { x, z };
  d.trail = null; d.trailExact = true; d._seedCache = null; d.goal = null;
  d.home = [x, z];
  d.state = 'search';
  d.search = { phase: 'goto', since: t, lostAt: t, summon: true };
}

function fallbackScare(d, t, x, z, nav) {
  const dx = d.pos.x - x, dz = d.pos.z - z, L = Math.hypot(dx, dz) || 1;
  const k = nav.nearestOk(d.pos.x + (dx / L) * 40, d.pos.z + (dz / L) * 40, BITS[d.type] || 2, 10);
  if (k >= 0) summonDino(d, t, nav.cx(k), nav.cz(k));
}

// People run: crowd.scripted when people.js has it, else its own flight
// (the person's threat, alarm and startle, as a dinosaur in sight does).
function panic(p, t, threat, crowd) {
  if (crowd && crowd.panic) { crowd.panic(p, threat, t); return; }
  p.threat = { x: threat.x, z: threat.z };
  p.alarmT = t;
  p.loud = true;
  p.state = 'startle';
  p.until = t + 0.15;
  p.goal = null;
}

// Raptors after the people for s seconds: d.drive (breakin.js) or a summon
// to the middle of the runners.
function driveDino(d, t, runners, s, nav) {
  if (d.drive) { d.drive(t, runners, s); return; }
  const c = runners[0].pos;
  summonDino(d, t, c.x, c.z);
}

// A decal w wide centred at (x, z) on a wall: slid along the wall it lies on
// so it does not hang past the wall's end into the air at a corner, and
// narrowed to the wall when the wall is shorter. { x, z, w }.
function alongWall(walls, x, z, w) {
  for (const q of walls || []) {
    const ex = q[2] - q[0], ez = q[3] - q[1], L = Math.hypot(ex, ez);
    if (L < 1e-6) continue;
    const t = ((x - q[0]) * ex + (z - q[1]) * ez) / L;
    if (t < -0.01 || t > L + 0.01) continue;
    if (Math.abs((x - q[0]) * ez - (z - q[1]) * ex) / L > 0.02) continue;
    const ww = Math.min(w, L * 0.9), tc = Math.min(Math.max(t, ww / 2), L - ww / 2);
    return { x: q[0] + ex / L * tc, z: q[1] + ez / L * tc, w: ww };
  }
  return { x, z, w };
}
