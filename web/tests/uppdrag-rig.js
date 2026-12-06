// Test rig for web/tests/uppdrag.html: stand-ins for what other parts build,
// so the missions can be played and judged before the hookup.
//
//   patchDinos(Dino)     summon, scare, makeLeader, breach on dinos.js's Dino
//                        (the dinos.js owner builds the real ones, docs/uppdrag.md 9)
//   TestDirector         the calls missions.js makes on director.js: setMission,
//                        override (siege), release, request, ensureBoss, note,
//                        musicFloor. No phases, no ambient arrivals.
//   (the followers are src/follow.js, used by the game too)
//
// None of this is loaded by the game.

import * as THREE from 'three';
import { BITS } from '../src/nav.js';
import { dist2 } from '../src/util.js';

const P2 = (x, z) => ({ x, z });

// ---------------------------------------------------------------- dinos.js stand-ins

export function patchDinos(Dino) {
  const proto = Dino.prototype;
  if (proto.__mPatched) return;
  proto.__mPatched = true;
  // Go to (x, z) without knowing where she is, look round, then wander.
  if (!proto.summon) proto.summon = function (t, x, z, keep = 45) {
    if (this.dead) return;
    this._mSummon = { x, z, until: t + keep };
    this.lastKnown = { x, z };
    this.trailExact = true;
    this.trail = null;
    this.goal = null;
    if (this.state === 'chase' && t - this.lastSeen < 2) return;   // she is in sight: keep at her
    this.state = 'search';
    this.search = { phase: 'goto', since: t, lostAt: t };
  };
  if (!proto.scare) proto.scare = function (t, x, z, s = 6) {
    if (this.dead) return;
    const dx = this.pos.x - x, dz = this.pos.z - z, l = Math.hypot(dx, dz) || 1;
    this._mScared = t + s;
    this.summon(t, this.pos.x + dx / l * 40, this.pos.z + dz / l * 40, s + 10);
    this.state = 'search';
    this.lastSeen = -99;
  };
  if (!proto.makeLeader) proto.makeLeader = function () {
    this.leader = true;
    this.model.scale.multiplyScalar(1.3);
    this.rules = { ...this.rules, hp: 4 };
    this.hp = 4;
    for (const m of this.mats) if (m.color) m.color.multiplyScalar(0.55);
    this._mCall = 0;
  };
  // Stand-in: walk to the door and make the noise; the real one (dinos.js)
  // opens the door in the nav (triceratops) or reaches in (T. rex).
  if (!proto.breach) proto.breach = function (it) {
    if (this.dead || !it) return;
    const [a, b] = it.door, n = it.inward;
    const c = P2((a[0] + b[0]) / 2 - n[0] * (this.type === 'trex' ? 3.5 : 2.5), (a[1] + b[1]) / 2 - n[1] * (this.type === 'trex' ? 3.5 : 2.5));
    this._mBreach = { it, c, done: false };
    this.summon(this._mT || 0, c.x, c.z, 60);
  };
  // dinos.js _toward plans in a window of the grid 16 m round the target and
  // the animal; a summon whose way goes round a block (Stortorget to
  // Storkyrkans gård, 47 m straight) found no way and gave up at once
  // (measured 2026-10-29). The stand-in falls back to nav.field (130 m).
  const toward = proto._toward;
  proto._toward = function (ctx, x, z) {
    const r = toward.call(this, ctx, x, z);
    if (r || !this._mSummon) return r;
    const nav = ctx.nav, key = nav.index(x, z) + ':' + nav.gen;
    if (!this._mField || this._mField.key !== key) {
      const seed = this._seedNear(nav, x, z, 30);
      this._mField = { key, f: seed >= 0 ? nav.field(this.bit, seed) : null };
    }
    const st = this._mField.f ? nav.steer(this._mField.f, this.bit, this.pos.x, this.pos.z) : null;
    return st ? { x: st.x, z: st.z, d: dist2(this.pos.x, this.pos.z, x, z), end: { x, z } } : null;
  };
  const hear = proto.hear;
  proto.hear = function (t, ...rest) { if (this._mScared && t < this._mScared) return; return hear.call(this, t, ...rest); };
  const update = proto.update;
  proto.update = function (dt, ctx) {
    const t = ctx.t;
    this._mT = t;
    const S = this._mSummon;
    if (S && !this.dead) {
      const d = dist2(this.pos.x, this.pos.z, S.x, S.z);
      if (this.state === 'search' && this.search && this.search.phase === 'goto' && d > 3 && t < S.until) this.search.since = t;
      if ((this.state === 'chase' && t - this.lastSeen < 1 && !(this._mScared && t < this._mScared)) || t > S.until) this._mSummon = null;
    }
    if (this._mScared && t < this._mScared && this.state === 'chase') { this.state = 'search'; this.search = { phase: 'goto', since: t, lostAt: t }; }
    const B = this._mBreach;
    if (B && !B.done && dist2(this.pos.x, this.pos.z, B.c.x, B.c.z) < 3.5) {
      B.done = true;
      const p = { x: B.c.x, y: 2, z: B.c.z };
      if (this.type === 'trike') { ctx.sound.play('trike_impact', p); ctx.sound.play('drama_door_smash', p); }
      else if (this.type === 'trex') { ctx.sound.play('drama_facade_crumble', p); ctx.sound.play('trex_roar', p); }
      if (ctx.shake) ctx.shake(this.type === 'trex' ? 0.3 : 0.25);
      ctx.log({ type: 'game', name: 'breach_stub', id: this.id, dino: this.type, interior: B.it.id });
    }
    if (this.leader && !this.dead && t > (this._mCall || 0)) {
      this._mCall = t + 7;
      ctx.sound.play('raptor_leader_call', this.headPos());
    }
    return update.call(this, dt, ctx);
  };
}

// ---------------------------------------------------------------- director.js stand-in

export class TestDirector {
  constructor({ level, rng, spawn, remove, sound, log, dinos, hero, dusk }) {
    Object.assign(this, { level, rng, spawnFn: spawn, removeFn: remove, sound, log, dinosFn: dinos, heroFn: hero, dusk });
    this.t = 0; this.ov = null; this.mission = null; this.pending = []; this.requests = [];
  }
  get nav() { return this.level.nav; }
  reset() { this.ov = null; this.pending = []; }
  setMission(o) { this.mission = o; }
  override(o) { this.ov = { ...o, t0: this.t, fired: new Set() }; this.log({ type: 'director', name: 'override', groups: o.siege ? o.siege.groups.length : 0 }); }
  release() { this.ov = null; }
  musicFloor() { return this.mission && this.mission.floor != null ? this.mission.floor * (this.ov ? 1 : 0.6) : 0; }
  note() {}
  get phase() { return this.ov ? 'override' : 'build'; }

  // A walkable cell for `type`, in the ring round (x, z), towards `from` (a
  // compass word or a point), out of the hero's sight, not in a room.
  spot(type, x, z, ring = [50, 80], from = null, tries = 60) {
    const nav = this.nav, bit = BITS[type], hero = this.heroFn();
    let dir = null;
    if (typeof from === 'string') dir = { west: [-1, 0], east: [1, 0], south: [0, 1], north: [0, -1] }[from] || null;
    else if (from && from.x != null) { const l = Math.hypot(from.x - x, from.z - z) || 1; dir = [(from.x - x) / l, (from.z - z) / l]; }
    for (let i = 0; i < tries; i++) {
      let a = this.rng() * Math.PI * 2;
      if (dir) a = Math.atan2(dir[1], dir[0]) + (this.rng() - 0.5) * 1.4;
      const r = ring[0] + this.rng() * (ring[1] - ring[0]);
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!nav.ok(px, pz, bit)) continue;
      if (this.level.interiorAt && this.level.interiorAt(px, pz)) continue;
      if (hero && i < tries - 10 && nav.los(hero.pos.x, hero.pos.z, px, pz)) continue;
      return P2(px, pz);
    }
    const k = nav.nearestOk(x + (dir ? dir[0] * ring[0] : 0), z + (dir ? dir[1] * ring[0] : 0), bit, 30);
    return k >= 0 ? P2(nav.cx(k), nav.cz(k)) : null;
  }
  group(type, n, at, ring, from, summonTo) {
    const p = this.spot(type, at.x, at.z, ring, from);
    if (!p) { this.log({ type: 'director', name: 'no_spot', dino: type }); return []; }
    const out = [];
    for (let i = 0; i < n; i++) {
      const d = this.spawnFn(type, p.x + (i % 2) * 1.5, p.z + Math.floor(i / 2) * 1.5, { arrival: true });
      if (d) out.push(d);
    }
    this.sound.play(type === 'raptor' ? 'raptor_call' : type === 'trike' ? 'trike_bellow' : 'trex_roar', { x: p.x, y: 2, z: p.z });
    if (summonTo) for (const d of out) this.pending.push({ at: this.t + 0.5 + this.rng(), d, x: summonTo.x + (this.rng() - 0.5) * 8, z: summonTo.z + (this.rng() - 0.5) * 8 });
    this.log({ type: 'director', name: 'arrival', dino: type, n: out.length, x: +p.x.toFixed(1), z: +p.z.toFixed(1) });
    return out;
  }
  ensureBoss(type, near) {
    const alive = this.dinosFn().filter((d) => d.type === type && !d.dead && !d.removed);
    if (alive.length) return alive.reduce((a, b) => (dist2(a.pos.x, a.pos.z, near.x, near.z) <= dist2(b.pos.x, b.pos.z, near.x, near.z) ? a : b));
    const p = this.spot(type, near.x, near.z, [25, 60]) || near;
    return this.spawnFn(type, p.x, p.z, { arrival: true, boss: true });
  }
  request(name, o = {}) {
    this.requests.push({ name, t: +this.t.toFixed(1) });
    this.log({ type: 'director', name: 'request', what: name });
    const hero = this.heroFn();
    if (name === 'scare') { for (const d of this.dinosFn()) if (!d.dead && dist2(d.pos.x, d.pos.z, o.x, o.z) < o.r) d.scare(this.t, o.x, o.z, o.s); return null; }
    if (name === 'trex_reveal') {
      const from = o.from === 'skeppsbron' ? P2(230, -150) : null;
      const d = this.group('trex', 1, o.near, o.ring || [70, 110], from, null)[0];
      if (d) { d.summon(this.t, o.near.x, o.near.z); d.lastSeen = this.t; }
      return d || null;
    }
    // as director.js: 'summon' sends the living, 'arrival' brings new ones
    if (name === 'summon') { const x = o.x ?? hero.pos.x, z = o.z ?? hero.pos.z; const l = this.dinosFn().filter((d) => !d.dead && (!o.type || d.type === o.type) && (!o.r || dist2(d.pos.x, d.pos.z, x, z) <= o.r)); for (const d of l) d.summon(this.t, x, z); return l.length > 0; }
    if (name === 'arrival') { const a = o.about || hero.pos; return this.group(o.type || 'raptor', o.n || 1, a, o.ring || [60, 90], o.dir || null, o.noSummon ? null : (o.summonTo || a)); }
    if (name === 'trex_breach_street') {
      const d = this.ensureBoss('trex', hero.pos);
      const p = this.spot('trex', hero.pos.x, hero.pos.z, [20, 35], o.x != null ? P2(o.x, o.z) : null);
      if (d && p) { d.pos.set(p.x, 0, p.z); d._place(); d.summon(this.t, hero.pos.x, hero.pos.z); this.sound.play('drama_facade_crumble', { x: p.x, y: 3, z: p.z }); this.sound.play('trex_roar', { x: p.x, y: 4, z: p.z }); }
      return d;
    }
    if (name === 'power_out') { if (this.dusk) this.dusk.powerOut(o.x, o.z, o.r); this.sound.play('power_down', { x: hero.pos.x + 20, y: 4, z: hero.pos.z }); return true; }
    if (name === 'bells') { this.sound.play('church_bell', { x: -25.9, y: 40, z: -80.4 }); return null; }
    return null;
  }
  update(dt, ctx) {
    this.t = ctx.t;
    if (this.ov && this.ov.siege) {
      const S = this.ov.siege;
      S.groups.forEach((g, i) => {
        if (this.ov.fired.has(i) || this.t - this.ov.t0 < g.t) return;
        this.ov.fired.add(i);
        const ds = this.group(g.type, g.n, S.at, g.ring || [50, 80], g.from || null, g.summon ? S.at : null);
        const it = g.breach ? (this.level.interiors || []).find((q) => q.id === g.breach) : null;
        if (it) for (const d of ds) d.breach(it);
      });
    }
    const due = this.pending.filter((q) => q.at <= this.t);
    this.pending = this.pending.filter((q) => q.at > this.t);
    for (const q of due) if (!q.d.dead) q.d.summon(this.t, q.x, q.z);
  }
  state() { return { phase: this.phase, mission: this.mission, override: !!this.ov, requests: this.requests.slice(-20) }; }
}

// ---------------------------------------------------------------- people.js
// The followers (scripted, escort, stay, board, place) moved to
// web/src/follow.js (extendCrowd on people.js's Crowd), which the game uses.
