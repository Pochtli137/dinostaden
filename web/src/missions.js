// The missions' runner: Gamla stan's five (gamla_missions.js, the default
// list and places) and the farm's seven (farm_missions.js, with its own). On
// on the island, off with ?uppdrag=0.
//
//   const m = new Missions({ level, scene, sound, beacons, director, crowd, hide, rng, log,
//                            setLine, onEnd, dusk, spawn, teleport, onFail, minigame });
//   minigame(game, step) -> a running minigame { finished, result, skip(), cancel() }
//                         (farm.js missionOptions, wired in game/area.js; docs/minispel.md)
//   m.start(i)            // mission i (0-based), its setup and first step
//   m.update(dt, { t, hero, dinos, input })
//   m.note(e)             // { type: 'kill', dino } | { type: 'scared_off', dino } (the toy blaster) | 'inside' (id) | 'outside'
//                         // | 'hero_died' | 'star' | 'shot' (x, z)
//   m.retry()             // Försök igen: this mission's checkpoint, setup again
//   m.reset()             // Spela igen: everything from mission 1
//   m.checkpoint()        // { x, z, heading (rad), headingDeg }
//   m.index, m.step, m.line, m.done, m.failed, m.state()
//   m.bot(dt, ctx, hooks) // ?uppdrag=test: a bot that teleports through the steps
//   m.interlude = (done, next, go) => bool   // story.js: a moment between two missions; true holds the runner until go()
//
// Nothing here draws on the screen except the one goal line (setLine). Time,
// danger and the party are in the world: the flare burning down, the rotor
// coming closer, the ferry's horn, people coming up the cellar stairs.


import { dist2 } from './util.js';
import { Guide } from './guide.js';
import { berthWalk, berthSaloon } from './ferry.js';
import { MISSIONS, places } from './gamla_missions.js';

const DEG = Math.PI / 180;

export const MISSION = {
  PICKUP_R: 2.0,           // was 1.2: she ran past the radio on the table (Kim 2026-11-01 "svårt att ta beacons")
  LAMP_FREE: 2.0, FLARE_FREE: 0.6,   // m of open ground round a floodlight and a flare (clearSpot)
  LAMP_TAKE: 3.5,          // m from a step's floodlight: standing in its light counts as there
  ESCORT_ARRIVE: 7,        // m from the gangway: a follower goes aboard
  BOARD_HERO: 14,          // m: a follower this close to her goes aboard when she is within ESCORT_ARRIVE + 6 of it (was 6, Kim 2026-11-21 "gör den lite enklare")
  LINE_MAX: 45,
  BOSS_FAR: 110,           // m: a boss further than this from where a mission wants it is moved there
};


const P2 = (x, z) => ({ x, z });
const d2 = (a, b) => dist2(a.x, a.z, b.x, b.z);

// ---------------------------------------------------------------- the runner

export class Missions {
  constructor({ level, scene, sound, beacons, director, crowd, hide, rng, log, setLine, onEnd, onFail, dusk, spawn, teleport, minigame, list = MISSIONS, places: placesFn = null, harbour = null, onTitle = null } = {}) {
    this.level = level; this.scene = scene; this.sound = sound; this.beacons = beacons; this.director = director;
    this.crowd = crowd; this.hide = hide; this.rng = rng || Math.random; this.log = log || (() => {});
    this.setLineFn = setLine || (() => {}); this.onEnd = onEnd || (() => {}); this.onFail = onFail || null;
    this.dusk = dusk || null; this.spawnFn = spawn || null; this.teleportFn = teleport || null;
    this.minigameFn = minigame || null; this.mg = null;
    this.list = list;
    // the quiet at the quay in Båten (harbour.js) and the mission's name over
    // the screen when it begins (announce.js); both optional
    this.harbour = harbour; this.onTitle = onTitle;
    // another area's list brings its own places (farm_missions.js gardPlaces)
    this.P = placesFn ? placesFn(level) : places(level);
    this.T = 0;                 // round clock (s), from update's ctx.t
    this.i = -1; this.si = 0; this.mt = 0; this.st = 0;
    this.flags = {}; this.persist = {};
    this.timers = [];
    this.bea = [];              // { id, scope }
    this.people = new Map();    // name -> Person
    this.insideId = null;
    this.result = null; this.failReason = null; this._line = '';
    this._pose = null; this._poseUntil = 0;
    this.hero = null; this.dinos = [];
    this.trace = [];
    this.times = [];
    // the way to the step's place, for the paper on the wind (beacons.js 'trail')
    this.guide = level && level.nav ? new Guide(level.nav) : null;
    this._trailId = null;
  }

  // The paper that blows ahead of her towards the step's place: one beacon
  // for the whole evening, quiet when there is no place to go to.
  _trail() {
    if (!this.beacons || !this.guide || (this._trailId != null && this.beacons.has(this._trailId))) return;
    this._trailId = this.beacons.add({ kind: 'trail', guide: this.guide, hero: () => this.hero, off: () => !this.mission || !!this.result || this.hero == null });
  }

  // Where the step wants her: its place (reach, pickup, minigame), the
  // party's goal (escort). Nothing for holding out, and nothing for waiting
  // unless the wait has a place of its own (at: the sneak up Kastellbacken,
  // sido/quests/flaggkuppen.js). A step whose place moves says it itself:
  // way(M) -> { x, z } | null, asked every frame (the farm's evening: the
  // nearest animals still waiting, then the barn; farm_missions.js).
  _wayGoal(s) {
    const P = this.P;
    if (!s) return null;
    if (s.way) return s.way(this) || null;
    if (s.type === 'survive' || s.type === 'harbour') return null;
    if (s.type === 'wait') return s.at ? s.at(P) || null : null;
    if (s.type === 'minigame') return s.at ? s.at(P) : null;
    const g = s.at ? s.at(P) : s.to ? s.to(P) : this.mission.goal(P);
    return g || null;
  }

  // ---------------------------------------------------------- public API
  get index() { return this.i; }
  get step() { return this.si; }
  get line() { return this._line; }
  get done() { return this.result === 'won'; }
  get failed() { return this.result === 'failed'; }
  get mission() { return this.list[this.i] || null; }
  get heroPose() { return this.T < this._poseUntil ? this._pose : null; }

  start(index = 0, how = 'jump') {
    const m = this.list[index];
    if (!m) return;
    const from = this.i;
    // Försök igen near where she was (Kim 2026-11-22): the mission's resume(M) chose a step and a
    // place when she fell (_fail); setup reads M.resumed, and the steps before it are not played
    this.resumed = how === 'retry' ? this._resume || null : null;
    this._resume = null;
    if (how === 'jump') { this._clearWorld(how); this.persist = {}; }   // a jump (tests, ?uppdrag=test) starts the mission as if fresh
    else if (how !== 'next') this._clearWorld(how);
    else { this._dropScoped('mission'); this._dropScoped('step'); }
    this.i = index; this.si = -1; this.mt = 0; this.st = 0; this._held = false;
    this.timers = []; this.flags = {}; this.result = null; this.failReason = null; this.leftGame = null; this.mgAway = null;
    this.tries = how === 'retry' ? (this.tries || 0) + 1 : 0;
    this.log({ type: 'mission', name: 'start', id: m.id, index, how, from });
    this.times.push({ id: m.id, how, t: this.T });
    // (a mission's evening may be a function of what is done: hjalp_missions.js)
    if (this.dusk) this.dusk.set(typeof m.dusk === 'function' ? m.dusk(this) : m.dusk, how === 'next' ? 60 : how === 'retry' ? 0 : 2);
    this.dir('setMission', {});
    if (m.setup) m.setup(this, how);
    this._startStep(this.resumed ? this.resumed.step : 0);
    if (this.resumed) this.log({ type: 'mission', name: 'resume', id: m.id, step: this.resumed.step, x: Math.round(this.resumed.at.x), z: Math.round(this.resumed.at.z) });
    // the mission's name, large and short (not on a retry: she has seen it)
    if (how !== 'retry' && this.onTitle) try { this.onTitle(m, index, this.list.length); } catch (err) { console.warn('mission title', err); }
    if (how === 'jump' && this.teleportFn) { const c = this.checkpoint(); this.teleportFn(c.x, c.z, c.headingDeg); }
  }

  retry() { if (this.harbour && this.harbour.reset) this.harbour.reset(); if (this.i < 0) { this.start(0, 'new'); return; } this.start(this.i, 'retry'); }

  // Spela igen. Puts her on mission 1's checkpoint itself (teleport), so
  // the order against main.js resetRound() does not matter: before this
  // fix resetRound() read checkpoint() while i was still 8 and she began
  // the evening at Tullgränd (domarna 2026-10-29).
  reset() {
    if (this.harbour && this.harbour.reset) this.harbour.reset();
    this._clearWorld('new');
    this.persist = {};
    if (this.crowd && this.crowd.releaseScripted) this.crowd.releaseScripted([...this.people.values()]);
    this.people.clear();
    this.i = -1;
    if (this.dusk && this.dusk.reset) this.dusk.reset(0);
    // (a list whose place is read from what is done says where it begins: hjalp_missions.js first)
    this.start(this.list.first ? this.list.first(this) || 0 : 0, 'new');
    if (this.teleportFn) { const c = this.checkpoint(); this.teleportFn(c.x, c.z, c.headingDeg); }
  }

  checkpoint() {
    const m = this.mission || this.list[0];
    // after a fall the place resume() chose (round.js reads this before retry())
    const r = this.result === 'failed' && this._resume ? this._resume : null;
    const c = r ? r.at : m.checkpoint(this.P, this);
    const p = this.snap(c);
    return { x: p.x, z: p.z, heading: c.heading * DEG, headingDeg: c.heading };
  }

  // The nearest cell `bit` can stand on (hero by default), within 4 m; the
  // point itself where the nav window does not reach it.
  snap(p, bit = 1) {
    const nav = this.level.nav;
    if (!nav || !nav.ok || nav.ok(p.x, p.z, bit)) return { x: p.x, z: p.z };
    const k = nav.nearestOk(p.x, p.z, bit, 4);
    return k >= 0 ? { x: nav.cx(k), z: nav.cz(k) } : { x: p.x, z: p.z };
  }

  note(e) {
    if (!e) return;
    if (e.type === 'inside') this.insideId = e.id || (e.it && e.it.id) || this.insideId || 'inside';
    else if (e.type === 'outside') this.insideId = null;
    else if (e.type === 'hero_died') this._fail('hero_died');
    else if (e.type === 'star') { this.persist.star = true; this.persist.starId = e.id || null; }
    else if (e.type === 'kill' || e.type === 'scared_off') this.flags.lastKill = e.dino;
  }

  update(dt, ctx) {
    this.T = ctx.t ?? this.T + dt;
    this.hero = ctx.hero; this.dinos = ctx.dinos || this.dinos;
    if (this.beacons && this.dusk) this.beacons.setDusk(this.dusk.k);
    if (!this.mission || this.result === 'won' && !this.timers.length) return;
    // between two missions while the story has a moment (story.js): nothing runs until it hands back
    if (this._held) return;
    // the hero's interior from the level when nobody calls note()
    if (this.hero && this.level.interiorAt) { const it = this.level.interiorAt(this.hero.pos.x, this.hero.pos.z); this.insideId = it ? it.id : null; }
    if (this.hero && this.hero.dead && this.result !== 'failed') this._fail('hero_died');
    this.mt += dt; this.st += dt;
    // timers (mission time); a failed mission runs none
    if (this.result !== 'failed') {
      const due = this.timers.filter((q) => q.at <= this.mt);
      if (due.length) { this.timers = this.timers.filter((q) => q.at > this.mt); for (const q of due) { if (q.scope === 'step' && q.si !== this.si) continue; try { q.fn(); } catch (err) { console.warn('mission timer', err); } } }
    }
    if (this.result) return;
    const m = this.mission, s = m.steps[this.si];
    if (!s) return;
    if (s.tick) s.tick(this, dt);
    // a step whose place moves: the papers follow it (the guide keeps its field while the place stays within a metre)
    if (s.way && this.guide) { const g = s.way(this); if (g) this.guide.setGoal(g.x, g.z); else this.guide.setGoal(null); }
    const reason = s.fail ? s.fail(this) : null;
    if (reason) { this._fail(reason); return; }
    if (this._stepDone(s, dt)) this._nextStep();
    if (this.trace.length < 4000 && (this._trT = (this._trT || 0) + dt) >= 0.5) { this._trT = 0; this.trace.push([+this.T.toFixed(1), this.i, this.si]); }
  }

  state() {
    const m = this.mission;
    return {
      index: this.i, id: m ? m.id : null, step: this.si, stepType: m && m.steps[this.si] ? m.steps[this.si].type : null,
      stepT: +this.st.toFixed(2), missionT: +this.mt.toFixed(2), line: this._line, result: this.result, failReason: this.failReason, tries: this.tries || 0,
      inside: this.insideId,
      people: [...this.people.entries()].map(([n, p]) => ({ name: n, id: p.id, state: p.state, x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1) })),
      aboard: this.flags.aboard ? this.flags.aboard.size : this.persist.boat ? this.persist.boat.size : 0,
      boss: this.boss ? { type: this.boss.type, id: this.boss.id, state: this.boss.state, dead: this.boss.dead, x: +this.boss.pos.x.toFixed(1), z: +this.boss.pos.z.toFixed(1) } : null,
      beacons: this.beacons ? this.beacons.state().length : 0,
      flags: Object.fromEntries(Object.entries(this.flags).filter(([, v]) => typeof v !== 'object' || v === null).map(([k, v]) => [k, v])),
      star: !!this.persist.star, timers: this.timers.length, times: this.times,
    };
  }

  // ---------------------------------------------------------- helpers for the mission data (M.*)
  dir(fn, ...args) {
    const D = this.director;
    if (fn === 'setMission') {
      const m = this.mission;
      if (!m) return null;
      const s = m.steps[Math.max(0, this.si)] || m.steps[0];
      const goal = (s && s.at ? s.at(this.P) : s && s.to ? s.to(this.P) : m.goal(this.P)) || m.goal(this.P);
      const o = { index: this.i, tension: m.tension, goal: { x: goal.x, z: goal.z }, floor: m.floor, trexAllowed: this.i >= 2 || !!this.persist.trexSeen, noArrivals: false, ...(args[0] || {}) };
      this._mset = o;
      if (D && D.setMission) try { D.setMission(o); } catch (err) { console.warn('director.setMission', err); }
      return o;
    }
    if (!D || typeof D[fn] !== 'function') { this.log({ type: 'mission', name: 'director_missing', fn }); return null; }
    try { return D[fn](...args); } catch (err) { console.warn('director.' + fn, err); return null; }
  }
  at(s, fn) { this.timers.push({ at: s, fn, scope: 'mission' }); }
  after(s, fn) { this.timers.push({ at: this.mt + s, fn, scope: 'mission' }); }
  afterStep(s, fn) { this.timers.push({ at: this.mt + s, fn, scope: 'step', si: this.si }); }
  play(name, pos, opts) { if (this.sound) this.sound.play(name, pos ? { x: pos.x, y: pos.y ?? 1.5, z: pos.z } : null, opts); }
  pose(name, s) { this._pose = name; this._poseUntil = this.T + s; }
  add(spec, scope = 'mission') {
    if (!this.beacons || !spec) return null;
    // a floodlight or a flare stands on open ground, never in the fountain
    // (Kim 2026-11-01: "det står ofta något i vägen ... fontänen stod mitt i ljuset")
    if ((spec.kind === 'lamp' || spec.kind === 'flare') && !spec.fixed) {
      const q = this.clearSpot(spec.x, spec.z, spec.kind === 'lamp' ? MISSION.LAMP_FREE : MISSION.FLARE_FREE);
      if (q.x !== spec.x || q.z !== spec.z) this.log({ type: 'mission', name: 'beacon_moved', kind: spec.kind, d: +Math.hypot(q.x - spec.x, q.z - spec.z).toFixed(1) });
      spec = { ...spec, x: q.x, z: q.z };
    }
    const id = this.beacons.add(spec);
    if (id != null) this.bea.push({ id, scope, si: this.si });
    return id;
  }
  // The nearest point (within 10 m) with a free disc of radius R round it on
  // the hero's island grid; with no room for R, half of it; else (x, z).
  clearSpot(x, z, R) {
    const n = this.level && this.level.nav;
    if (!n || !n.full) return P2(x, z);
    const c = n.cell, w = n.fw, h = n.fh, m = n.full;
    // (over bits, city.js BitNav: the grid is a window, any place is asked for with cellAt)
    const ok = n.cellAt ? (px, pz) => (n.cellAt(px, pz) & 1) !== 0 : (px, pz) => { const j = Math.floor((px - n.fx0) / c), i = Math.floor((pz - n.fz0) / c); return i >= 0 && j >= 0 && i < h && j < w && (m[i * w + j] & 1) !== 0; };
    const free = (px, pz, r) => {
      for (let dz = -r; dz <= r; dz += c) for (let dx = -r; dx <= r; dx += c) if (dx * dx + dz * dz <= r * r && !ok(px + dx, pz + dz)) return false;
      return true;
    };
    for (const r of [R, R / 2]) {
      if (free(x, z, r)) return P2(x, z);
      for (let d = 0.5; d <= 10; d += 0.5) {
        for (let a = 0; a < 32; a++) {
          const t = (a / 32) * 2 * Math.PI, px = x + Math.sin(t) * d, pz = z - Math.cos(t) * d;
          if (free(px, pz, r)) return P2(px, pz);
        }
      }
    }
    return P2(x, z);
  }
  remove(id, fade = 1) { if (id == null || !this.beacons) return; this.beacons.remove(id, fade); this.bea = this.bea.filter((b) => b.id !== id); }
  // A beacon carried across missions by name (the helicopter, the boat): the
  // existing one, or a new one from make(), or (fresh) always a new one.
  named(name, make, fresh = false) {
    let id = this.named_get(name);
    if (id != null && fresh && make) { this.beacons.remove(id, 0); id = null; }
    if (id == null && make) { id = this.beacons.add(make()); this.namedMap().set(name, id); }
    return id != null ? this.beacons.get(id) : null;
  }
  named_get(name) { const id = this.namedMap().get(name); if (id == null) return null; if (!this.beacons.has(id)) { this.namedMap().delete(name); return null; } return id; }
  namedMap() { return this._named || (this._named = new Map()); }

  spawnDino(type, x, z, opts = {}) {
    // the mission's own animals (the raptor in the school): the director's caps never thin them
    if (this.spawnFn) { const d = this.spawnFn(type, x, z, opts); if (d) d.mission = true; return d; }
    this.log({ type: 'mission', name: 'spawn_missing', dino: type });
    return null;
  }
  // The director's ensureBoss, else a spawn of our own at `near` (out of sight is the director's job).
  // A boss further than BOSS_FAR from `near` is moved there, out of her
  // sight (the city's nav is a 320 m window round her: an animal outside it
  // cannot walk, so a boss left on the far side of the island would never come).
  ensureBoss(type, near, fresh = false, key = type) {
    this.persist.bosses = this.persist.bosses || {};
    const keep = (d) => { d.boss = true; if (d2(d.pos, near) > MISSION.BOSS_FAR) this.relocate(d, near); this.persist.bosses[key] = d; return d; };
    const have = this.persist.bosses[key];
    if (!fresh && have && !have.dead && !have.removed) return keep(have);
    if (!fresh && type === 'trex') {
      const alive = (this.dinos || []).filter((d) => d.type === 'trex' && !d.dead && !d.removed);
      if (alive.length) return keep(alive.reduce((a, b) => (d2(a.pos, near) <= d2(b.pos, near) ? a : b)));
    }
    let d = this.dir('ensureBoss', type, near);
    if (!d || d.dead) d = this.spawnDino(type, near.x, near.z, { boss: true });
    if (!d) return null;
    d.boss = true;      // the director's Försök igen clears round the checkpoint, never a boss
    return keep(d);
  }
  // A walkable cell for d within ring of near, out of her sight and not in a room; d is moved there.
  relocate(d, near, ring = [20, 50]) {
    const nav = this.level.nav, h = this.hero;
    for (let i = 0; i < 80; i++) {
      const a = this.rng() * Math.PI * 2, r = ring[0] + this.rng() * (ring[1] - ring[0]);
      const x = near.x + Math.cos(a) * r, z = near.z + Math.sin(a) * r;
      if (!nav.ok(x, z, d.bit)) continue;
      if (this.level.interiorAt && this.level.interiorAt(x, z)) continue;
      if (h && i < 70 && nav.los(h.pos.x, h.pos.z, x, z)) continue;
      d.pos.set(x, 0, z); d.state = 'wander'; d.search = null; d.goal = null; d.trail = null;
      if (d._place) d._place();
      this.log({ type: 'mission', name: 'relocate', dino: d.type, id: d.id, x: +x.toFixed(1), z: +z.toFixed(1) });
      return true;
    }
    return false;
  }
  // New animals for the mission (director.js request 'arrival': out of
  // sight, heard first, then sent to the place), else spawned here.
  arrival(type, n, ring, at, dir) {
    const r = this.dir('request', 'arrival', { type, n, ring, about: { x: at.x, z: at.z }, dir: dir || undefined, summonTo: { x: at.x, z: at.z, r: 6 }, now: true });
    if (r) return Array.isArray(r) ? r : [];
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, rr = ring[0] + this.rng() * (ring[1] - ring[0]);
      const d = this.spawnDino(type, at.x + Math.cos(a) * rr, at.z + Math.sin(a) * rr, { arrival: true });
      if (d) { this.relocate(d, at, ring); this.summon(d, at.x, at.z); out.push(d); }
    }
    return out;
  }
  summon(d, x, z) {
    if (!d || d.dead) return;
    if (d.summon) d.summon(this.T, x, z);
    else if (d.hear) d.hear(this.T, x, z, this.sound, this.hide);
  }
  // when the director cannot scare: dinosaurs of `type` within r run 40 m away
  scareFallback(p, r, s, type = null) {
    for (const d of this.dinos || []) {
      if (d.dead || (type && d.type !== type) || dist2(d.pos.x, d.pos.z, p.x, p.z) > r) continue;
      if (d.scare && !this.director) d.scare(this.T, p.x, p.z, s);
    }
  }
  // People (people.js: crowd.scripted, person.escort/stay/board).
  person(name, variant, at, opts = {}) {
    at = this.snap(at);
    let p = this.people.get(name);
    const h = opts.heading ?? this.rng() * 360;
    if (p && !(this.persist.boat && this.persist.boat.has(name))) {
      if (opts.replace) {
        p._mBoarding = false;
        if (p.place) p.place(at.x, at.z, h * DEG);
        if (p.stay) p.stay(opts.pose);
      }
      return p;
    }
    if (!this.crowd || !this.crowd.scripted) { this.log({ type: 'mission', name: 'crowd_scripted_missing' }); return null; }
    p = this.crowd.scripted([variant], at, { inside: opts.inside || null, pose: opts.pose || 'stand', name })[0] || null;
    if (p) this.people.set(name, p);
    return p;
  }
  party(name, p) { if (p !== undefined) { if (p) this.people.set(name, p); return p; } return this.people.get(name) || null; }
  escort(p) { if (p && p.escort && this.hero) p.escort(this.hero); }
  // A follower within ESCORT_ARRIVE of `at` walks to it and goes aboard;
  // the set is flags[key] (helicopter) or persist[key] (the boat, kept over Försök igen).
  // force: aboard wherever they stand (the quiet at the quay, when the ferry is alongside).
  boardIfNear(p, at, key, side = 1.5, persist = false, force = false) {
    if (!p) return;
    const set = persist ? (this.persist[key] = this.persist[key] || new Set()) : (this.flags[key] = this.flags[key] || new Set());
    const name = p._mname || this._nameOf(p);
    if (set.has(name) || p._mBoarding) return;
    if (!force && (p.state === 'lost' || p.state === 'flee' || p.state === 'hide')) return;
    // near it themselves, or near her while she is at it: they trail a few
    // metres behind her, and with her 7 m off the rotor they stood at 9.5 m
    // and nobody went aboard (Kim 2026-11-20: "vid helikoptern ... inget händer")
    const h = this.hero;
    const hereAt = h && dist2(h.pos.x, h.pos.z, at.x, at.z) <= MISSION.ESCORT_ARRIVE + 6;
    if (!force && dist2(p.pos.x, p.pos.z, at.x, at.z) > MISSION.ESCORT_ARRIVE && !(hereAt && dist2(p.pos.x, p.pos.z, h.pos.x, h.pos.z) <= MISSION.BOARD_HERO)) return;
    p._mBoarding = true;
    const done = () => { set.add(name); p._mBoarding = false; (persist ? this.persist : this.flags)[key + 'T'] = this.T; this.log({ type: 'mission', name: 'aboard', who: name, n: set.size }); };
    // the last walkable cell by the door or the gangway (the deck itself is over the water)
    const B = persist ? this.P.berth : null;
    const q = this.snap({ x: at.x - (B ? B.nx * side : -side), z: at.z - (B ? B.nz * side : 0) });
    // the boat: on from there down the gangway, along the pontoon and over
    // onto her aft deck (ferry.js berthWalk, as she goes aboard herself),
    // then in at the saloon's door
    const way = B && this._boatDocked() ? [...berthWalk(B), { ...berthSaloon(B), y: -0.14 }] : null;
    if (p.board) p.board(q.x, q.z, done, way); else done();
  }
  _boatDocked() { const b = this.named('boat'); return !!(b && b.docked); }
  _nameOf(p) { for (const [n, q] of this.people) if (q === p) return n; return 'p' + p.id; }
  isAboard(p) { const n = p._mname || this._nameOf(p); return !!((this.flags.aboard && this.flags.aboard.has(n)) || (this.persist.boat && this.persist.boat.has(n))); }

  finish(r) {
    this.result = 'won';
    this.setLine('');
    this.log({ type: 'mission', name: 'won', ...r });
    if (!r.ferry) this.onEnd(r);
  }

  setLine(s) {
    s = s || '';
    if (s.length > MISSION.LINE_MAX) console.warn('mission line over ' + MISSION.LINE_MAX + ': ' + s);
    if (s === this._line) return;
    this._line = s;
    this.setLineFn(s);
  }

  // ---------------------------------------------------------- internals
  _startStep(i) {
    const m = this.mission;
    this._dropScoped('step');
    this._mgStop();
    this.si = i; this.st = 0; this.holdT = 0;
    const s = m.steps[i];
    if (!s) return;
    this.lampId = null;
    if (s.beacon) { const spec = s.beacon(this.P); const id = spec ? this.add(spec, 'step') : null; if (spec && spec.kind === 'lamp') this.lampId = id; }
    this.setLine(s.line);
    if (this.guide) { const g = this._wayGoal(s); if (g) this.guide.setGoal(g.x, g.z); else this.guide.setGoal(null); }
    this._trail();
    if (this.director && i > 0) this.dir('setMission', this._mset ? { floor: this._mset.floor, trexAllowed: this._mset.trexAllowed } : {});
    if (s.start) s.start(this);
    if (s.type === 'minigame') this._mgStart(s);
    this.log({ type: 'mission', name: 'step', id: m.id, step: i, kind: s.type });
  }

  // a minigame step: main.js starts the game (camera, controls, screen) and hands back the run
  _mgStart(s) {
    if (!this.minigameFn) { this.mg = null; this.log({ type: 'mission', name: 'minigame_missing', game: s.game }); return; }
    this.mg = this.minigameFn(s.game, s) || null;
    this.log({ type: 'mission', name: 'minigame', game: s.game });
  }

  _mgStop() { if (this.mg && !this.mg.finished && this.mg.cancel) this.mg.cancel(); this.mg = null; this.mgAway = null; }

  _nextStep() {
    const m = this.mission, s = m.steps[this.si];
    this.log({ type: 'mission', name: 'step_done', id: m.id, step: this.si });
    if (s.type === 'reach' || s.type === 'pickup') this.play('ui_select', null, { gain: 0.8 });
    if (s.done) s.done(this);
    if (this.si + 1 < m.steps.length) { this._startStep(this.si + 1); return; }
    this.log({ type: 'mission', name: 'done', id: m.id, index: this.i, t: +this.mt.toFixed(1) });
    if (this.i + 1 < this.list.length) {
      const n = this.i + 1;
      const go = () => { if (!this._held) return; this._held = false; this.start(n, 'next'); };
      this._held = true;
      let held = false;
      try { held = !!(this.interlude && this.interlude(m, n, go)); } catch (err) { console.warn('mission interlude', err); }
      if (!held) { this._held = false; this.start(n, 'next'); }
    }
    else if (this.result !== 'won') this.result = 'ending';
  }

  _stepDone(s, dt) {
    const h = this.hero;
    if (!h) return false;
    const at = s.at ? s.at(this.P) : null;
    switch (s.type) {
      case 'reach': {
        const inOk = s.inside ? this.insideId === s.inside : true;
        // in the step's floodlight counts too: the light is what she runs to
        const lamp = this.lampId != null && this.beacons ? this.beacons.get(this.lampId) : null;
        const inLamp = !s.inside && lamp && dist2(h.pos.x, h.pos.z, lamp.pos.x, lamp.pos.z) <= MISSION.LAMP_TAKE;
        const near = at && (s.inside ? inOk : inLamp || dist2(h.pos.x, h.pos.z, at.x, at.z) <= s.r);
        this.holdT = near ? this.holdT + dt : 0;
        // the light answers: brighter as she stands in it (beacons.js lamp)
        if (lamp && lamp.setTake) lamp.setTake(near ? Math.min(1, s.hold ? this.holdT / s.hold : 1) : 0);
        return this.holdT >= (s.hold || 0) && near;
      }
      case 'survive': return this.st >= s.time && !h.dead;
      case 'pickup': {
        if (!at || dist2(h.pos.x, h.pos.z, at.x, at.z) > MISSION.PICKUP_R) return false;
        // not through a wall: a thing in a house is taken from inside it
        const it = this.level && this.level.interiorAt ? this.level.interiorAt(at.x, at.z) : null;
        return !it || this.insideId === it.id;
      }
      case 'escort': {
        const list = s.party === 'party' ? this.flags.party || [] : [this.party(s.party)];
        if (!list.some(Boolean)) { if (!this.flags.noParty) { this.flags.noParty = true; this.log({ type: 'mission', name: 'party_missing', id: this.mission.id }); } return true; }
        if (s.complete) return s.complete(this);
        const to = s.to(this.P);
        let n = 0;
        for (const p of list) {
          if (!p) continue;
          if (s.inside && this.level.interiorAt) { const it = this.level.interiorAt(p.pos.x, p.pos.z); if (it && it.id === s.inside) { n++; continue; } }
          // she inside and they at her heels in the doorway: in (they walk 2 m behind her, and with
          // her just inside they stood on the threshold and the step never ended, 2026-11-21)
          if (s.inside && this.insideId === s.inside && dist2(p.pos.x, p.pos.z, h.pos.x, h.pos.z) < 4) { n++; continue; }
          if (dist2(p.pos.x, p.pos.z, to.x, to.z) < 2.5) n++;
        }
        return n >= s.n;
      }
      case 'wait': return !!s.until(this);
      case 'talk': return !!s.until(this);   // a side quest's talk (sido/index.js talkTo): done when the talk is
      case 'harbour': return false;          // it ends with finish(), from harbour.js or the fallback
      case 'minigame': {
        if (this.leftGame) return false;   // she left the game (below): whoever owns the mission takes it from here
        // She left a game whose step says comeBack (below): the step stands without the game. It begins
        // again when she has gone comeBack.away m from where she was put back and stands within
        // comeBack.back m of the step's place.
        if (this.mgAway) {
          const w = this.mgAway, c = s.comeBack;
          if (!w.from) w.from = { x: h.pos.x, z: h.pos.z };
          if (!w.gone) w.gone = dist2(h.pos.x, h.pos.z, w.from.x, w.from.z) > c.away;
          else if (at && dist2(h.pos.x, h.pos.z, at.x, at.z) < c.back) { this.mgAway = null; this.setLine(s.line); this._mgStart(s); }
          return false;
        }
        if (!this.mg) return true;   // no minigames wired (logged in _mgStart)
        if (!this.mg.finished) return false;
        // She left it (Escape or the cross, minigames/index.js leave()): nothing is counted. The step
        // before, when it is a talk, is asked again: the person has the task as before she said yes.
        // A step with comeBack: { away, back, line, left(M) } keeps its place in the mission and waits for her to
        // come back to it (sido/quests/flaggkuppen.js: the hoisting comes after the sneak, not after a talk).
        // Without either the mission stands still with leftGame set, for its owner (sido/index.js drops the quest).
        if (this.mg.left) {
          this.mg = null;
          this.log({ type: 'mission', name: 'minigame_left', game: s.game });
          const prev = this.mission.steps[this.si - 1];
          if (prev && prev.type === 'talk') { this.flags.leftGame = (this.flags.leftGame || 0) + 1; this._startStep(this.si - 1); }
          else if (s.comeBack) { this.mgAway = { from: null, gone: false }; if (s.comeBack.line) this.setLine(s.comeBack.line); if (s.comeBack.left) s.comeBack.left(this); }
          else this.leftGame = s.game;
          return false;
        }
        const r = this.mg.result || { stars: 0 };
        const best = (this.persist.minigames = this.persist.minigames || {});
        best[s.game] = Math.max(best[s.game] || 0, r.stars || 0);
        this.log({ type: 'mission', name: 'minigame_done', game: s.game, stars: r.stars, score: r.score });
        if ((r.stars || 0) >= (s.need ?? 1)) { this.mg = null; return true; }
        this._mgStart(s);   // not enough stars: once more
        return false;
      }
      default: return false;
    }
  }

  _fail(reason) {
    if (this.result === 'failed' || this.result === 'won') return;
    this.result = 'failed';
    this.failReason = reason;
    // where Försök igen begins: the mission's resume(M, fell) -> { step, at: { x, z, heading deg } } or
    // null for its checkpoint; fell is where she was and the step she was on
    const h = this.hero;
    this.fell = h ? { x: h.pos.x, z: h.pos.z, heading: ((h.heading || 0) / DEG + 360) % 360, step: this.si } : null;
    try { this._resume = this.mission && this.mission.resume && this.fell ? this.mission.resume(this, this.fell) || null : null; } catch (err) { console.warn('mission resume', err); this._resume = null; }
    this.log({ type: 'mission', name: 'failed', id: this.mission && this.mission.id, reason });
    if (this.mission && this.mission.steps[this.si] && this.mission.steps[this.si].type === 'survive') this.dir('release');
    if (reason !== 'hero_died') { if (this.onFail) this.onFail({ reason, index: this.i }); else this.onEnd({ failed: true, reason, index: this.i }); }
  }

  _dropScoped(scope) {
    const keep = [];
    for (const b of this.bea) { if (b.scope === scope) this.beacons.remove(b.id, scope === 'step' ? 1.5 : 2); else keep.push(b); }
    this.bea = keep;
  }

  // Försök igen or a jump: every beacon goes at once (the named too), the
  // director's scene is released, and the people not aboard stay where they
  // are until the setup places them.
  _clearWorld(how) {
    if (this.beacons) { for (const b of this.bea) this.beacons.remove(b.id, 0); for (const id of this.namedMap().values()) this.beacons.remove(id, 0); }
    this.bea = []; this.namedMap().clear();
    this.timers = [];
    this._mgStop();
    this.dir('release');
    this.boss = null;
    this.setLine('');
    for (const p of this.people.values()) { if (p) p._mBoarding = false; if (p && p.stay && !(this.persist.boat && this.persist.boat.has(this._nameOf(p)))) p.stay(); }
  }

  // ---------------------------------------------------------- ?uppdrag=test: a bot that plays the steps
  // hooks: { teleport(x, z, headingDeg), kill(d), calm(d), placePerson(p, x, z) }
  // It walks nowhere: it teleports to each step's place, puts the party
  // beside it and waits out the timed steps. It proves the missions' logic and wiring, not that they are
  // playable (that is for Kim and the children).
  bot(dt, ctx, hooks) {
    this.update(dt, ctx);
    if (this.result === 'failed' || this.result === 'won') return;
    const m = this.mission, s = m && m.steps[this.si];
    if (!s) return;
    this._botT = (this._botT || 0) - dt;
    if (this._botT > 0) return;
    this._botT = 0.25;
    const P = this.P, h = this.hero;
    const tp = (p0, hd = 0) => { const p = this.snap(p0); if (dist2(h.pos.x, h.pos.z, p.x, p.z) > 0.3) hooks.teleport(p.x, p.z, hd); };
    const partyOf = () => (s.party === 'party' ? this.flags.party || [] : [this.party(s.party)]).filter(Boolean);
    if (s.bot) { s.bot(this, hooks, tp); return; }   // a step that knows its own bot (farm_missions.js)
    switch (s.type) {
      case 'reach':
        if (s.inside) { const it = [P.pharmarium, P.school, P.freden].find((q) => q && q.id === s.inside); if (it) tp(it.mid); else if (s.at) tp(s.at(P)); }
        else tp(s.at(P));
        break;
      case 'pickup': tp(s.at(P)); break;
      case 'survive': break;
      case 'wait': break;
      case 'escort': {
        const to = s.to(P);
        // into the step's house (it was always Den Gyldene Freden, the nine's last: mission 2 of the five hung at the school)
        const room = s.inside ? [P.pharmarium, P.school, P.freden].find((q) => q && q.id === s.inside) : null;
        if (room) tp(room.mid); else tp({ x: to.x - 4, z: to.z - 2 });
        partyOf().forEach((p, k) => { if (!p._mBoarding && !this.isAboard(p) && hooks.placePerson) hooks.placePerson(p, (room ? room.mid.x : to.x - 3) + (k % 3) * 0.6, (room ? room.mid.z : to.z - 2) + Math.floor(k / 3) * 0.6); });
        break;
      }
      case 'minigame': if (s.at) tp(s.at(P)); if (this.mg && this.mg.skip && this.st > 1) this.mg.skip(Math.max(2, s.need ?? 1)); break;
      default: break;
    }
  }
}
