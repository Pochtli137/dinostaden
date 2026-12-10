// Dinosaurs: wander, spot the hero with clear sight within 35 m, chase along
// the nav grid (distance field per walker bit, string-pulled), attack with a
// cooldown, take hits, die and come back after 20 s at least 40 m away.
// Trex is kept out of alleys by its nav bit (radius 1.6 m). Trike charges
// in straight lines and winds up again after each run.
//
// Rules from TODO.md (Spelregler); trike damage and attack reaches are my
// own choices (marked in docs/slice-spelet.md).
//
// Hiding (docs/slice-gomma.md): sight goes through the active Hide
// (hide.js), so a crouching hero on a hiding spot is seen only up close.
// When the hero is inside a house and no dinosaur has seen her for
// LOST s, a chaser stops tracking her live position: it goes to the place
// where it saw her last (the door, for walkers that cannot enter), looks
// round, a raptor sniffs a few metres further in, and then it walks off
// towards home. Outdoors the chase is as before (her position is known for
// 5 s, or while she is within 30 m). A shot is heard 40 m away, through
// walls, and gives her position away.

import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { footContacts, crossed } from './anim.js';
import { BITS } from './nav.js';
import { OBST } from './obstacles.js';
import { activeHide } from './hide.js';
import { clamp, damp, dist2, headingOf, turnToward, wrap, yawOfHeading } from './util.js';

// Kim 2026-11-22: "det ska inte vara svårt", for a nine-year-old. Until then: raptor run 6.5, bite 12,
// cooldown 1.1; T. rex run 5.5, bite 35, cooldown 1.9; triceratops run 4.2, charge 9, bite 25; all
// detect 35. Now every one runs slower than her jog (about 6.1 m/s), so running away always works,
// a bite takes half as much or less, they see her from shorter off, and a raptor waits 3 s between
// bites: her health comes back faster than one raptor can take it (hero.js), so one never kills her.
export const RULES = {
  raptor: { hp: 2, run: 5.0, walkTs: 1.0, bite: 6, cooldown: 3.0, hitAt: 0.35, turn: 9, detect: 25 },
  trex: { hp: 6, run: 4.4, walkTs: 0.6, bite: 15, cooldown: 2.4, hitAt: 0.45, turn: 2.6, detect: 28 },
  trike: { hp: 3, run: 3.6, charge: 7.0, walkTs: 1.0, bite: 10, cooldown: 3.0, hitAt: 0.3, turn: 3.2, detect: 25 },
};
// Outdoors a chaser that has not seen her for CHASE_FORGET s and is more than CHASE_FAR m off gives up
// (10 s and 45 m until Kim 2026-11-22).
export const CHASE_FORGET = 5, CHASE_FAR = 30;
// After TIRE.BITES bites on her an animal tires: it walks off and does not see her for TIRE.REST s
// (Kim 2026-11-22: "ger upp tidigare"; two raptors taking turns kept her health from coming back).
export const TIRE = { BITES: 3, REST: 12 };

// Hiding: seconds unseen before a chaser loses a hero who is inside, how
// far a shot carries, and the search's timings (seconds, metres).
export const SEARCH = {
  LOST: 4, HEAR: 40, STOP: 3.5, LOOK: [2, 3], LOOK_RAPTOR: [1, 1.5], SNIFF: [3, 5], SNIFF_STOP: 3.2,
  GOTO_MAX: 8, LEAVE_MAX: 12, LEAVE_FAR: 15,
};

// How near the middle of each animal comes to a thing in the street (obstacles.js push). The
// raptor's is its nav radius less the slack (what the nav itself keeps it off a thing by: nearer,
// and it stood in the handlebars of the bicycles outside the shop, whose box is the frame's). The
// large ones' is the hard stop where the nav could not take their cells (a thing in a street
// they only just fit in is left open for them): their middle stays out, not their whole width.
const THING_R = { raptor: 0.45, trex: 0.6, trike: 0.6 };
const _thing = { x: 0, z: 0 };

// A distance field (steps, 8 neighbours, no corner cutting, as nav.field)
// toward `seed` over a window of the grid that holds the seed and the point
// (ax, az) with `pad` metres around them, at most MAX_WIN metres a side.
// nav.field covers the whole grid: 1.3 ms on the slice, but the whole
// island's grid is 59 times larger (2824 x 3251 cells, 37 MB per field).
const MAX_WIN = 200;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function windowField(nav, bit, seed, ax, az, pad = 16) {
  const sj = seed % nav.w, si = (seed - sj) / nav.w;
  const aj = clamp(nav.col(ax), 0, nav.w - 1), ai = clamp(nav.row(az), 0, nav.h - 1);
  const p = Math.ceil(pad / nav.cell), cap = Math.ceil(MAX_WIN / nav.cell);
  let j0 = Math.max(0, Math.min(sj, aj) - p), j1 = Math.min(nav.w - 1, Math.max(sj, aj) + p);
  let i0 = Math.max(0, Math.min(si, ai) - p), i1 = Math.min(nav.h - 1, Math.max(si, ai) + p);
  // Too far apart: keep the window round the seed (the walker steers by
  // straight sight until it is inside the window).
  if (j1 - j0 > cap) { j0 = Math.max(0, sj - (cap >> 1)); j1 = Math.min(nav.w - 1, j0 + cap); }
  if (i1 - i0 > cap) { i0 = Math.max(0, si - (cap >> 1)); i1 = Math.min(nav.h - 1, i0 + cap); }
  const W = j1 - j0 + 1, H = i1 - i0 + 1, m = nav.mask, NW = nav.w;
  const dist = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
  const s0 = (si - i0) * W + (sj - j0);
  let qh = 0, qt = 0;
  q[qt++] = s0; dist[s0] = 0;
  const ok = (x, y) => (m[(i0 + y) * NW + j0 + x] & bit) !== 0;
  while (qh < qt) {
    const k = q[qh++], x = k % W, y = (k - x) / W, dk = dist[k] + 1;
    for (let d = 0; d < 8; d++) {
      const nx = x + N8[d][0], ny = y + N8[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nk = ny * W + nx;
      if (dist[nk] >= 0 || !ok(nx, ny)) continue;
      if (d >= 4 && (!ok(nx, y) || !ok(x, ny))) continue;
      dist[nk] = dk; q[qt++] = nk;
    }
  }
  return { at(k) { const j = k % NW, i = (k - j) / NW; return j < j0 || j > j1 || i < i0 || i > i1 ? -1 : dist[(i - i0) * W + (j - j0)]; } };
}

// nav.steer on a windowField: walk down the field up to `look` cells and
// keep the farthest one still in straight grid sight.
function steerIn(nav, f, bit, x, z, look = 28) {
  let k = nav.index(x, z);
  if (k < 0 || f.at(k) < 0) {
    k = nav.nearestOk(x, z, bit, 3);
    if (k < 0 || f.at(k) < 0) return null;
    return { x: nav.cx(k), z: nav.cz(k), d: f.at(k) };
  }
  const m = nav.mask, W = nav.w;
  let best = k, first = -1, cur = k;
  for (let s = 0; s < look; s++) {
    const x0 = cur % W, y0 = (cur - x0) / W;
    let nb = -1, nd = f.at(cur);
    for (let d = 0; d < 8; d++) {
      const nx = x0 + N8[d][0], ny = y0 + N8[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= nav.h) continue;
      const nk = ny * W + nx;
      if (d >= 4 && (!(m[y0 * W + nx] & bit) || !(m[ny * W + x0] & bit))) continue;
      const v = f.at(nk);
      if (v >= 0 && v < nd) { nd = v; nb = nk; }
    }
    if (nb < 0) break;
    cur = nb;
    if (first < 0) first = cur;
    if (nav.gridLos(x, z, nav.cx(cur), nav.cz(cur), bit)) best = cur;
    if (f.at(cur) === 0) break;
  }
  if (best === k && first >= 0) best = first;
  return { x: nav.cx(best), z: nav.cz(best), d: f.at(k) };
}

const SOUND = {
  raptor: { step: 'raptor_step', spot: 'raptor_shriek', call: 'raptor_call', attack: 'raptor_attack', hurt: 'raptor_hurt', death: 'raptor_death', near: 'raptor_breath' },
  trex: { step: 'trex_step', spot: 'trex_roar', call: 'trex_growl', attack: 'trex_attack', hurt: 'trex_hurt', death: 'trex_death', near: 'trex_growl' },
  trike: { step: 'trike_step', spot: 'trike_bellow', call: 'trike_snort', attack: 'trike_charge', hurt: 'trike_hurt', death: 'trike_death', near: 'trike_snort' },
};

export class DinoKind {
  constructor(type, gltf, speeds) {
    this.type = type;
    this.gltf = gltf;
    const s = (speeds && speeds.dinos && speeds.dinos[type]) || {};
    this.scale = s.scale || (type === 'raptor' ? 0.64 : 0.8);
    this.height = s.height_m || 1.5;
    this.length = s.length_m || 3;
    this.width = s.width_m || 0.8;
    this.walkGround = (s.walk && s.walk.ground_speed_mps) || 1;
    this.runGround = (s.run && s.run.ground_speed_mps) || 3;
    this.clips = {};
    for (const c of gltf.animations) this.clips[c.name] = c;
    // Foot contacts of walk and run, measured on a scaled copy.
    const probe = skClone(gltf.scene);
    probe.scale.setScalar(this.scale);
    const feet = [];
    probe.traverse((o) => {
      if (/Foot/i.test(o.name) && !/leaf/i.test(o.name) && (type === 'trike' || /Back/i.test(o.name))) feet.push(o);
    });
    this.contacts = {
      walk: footContacts(probe, this.clips.walk, feet),
      run: footContacts(probe, this.clips.run, feet),
    };
    // Head reach: front of the idle bounding box.
    const box = new THREE.Box3().setFromObject(probe);
    this.front = Math.max(0.5, box.max.z * 0.85);
  }
}

let nextId = 1;
// A body taken from main.js's pool is a new animal: it gets a new id, so a
// dead one's id never comes back alive (the tests follow animals by id).
export function freshDinoId() { return nextId++; }

export class Dino {
  constructor(kind, rng) {
    this.id = nextId++;
    this.kind = kind;
    this.type = kind.type;
    this.rules = RULES[kind.type];
    this.snd = SOUND[kind.type];
    this.bit = BITS[kind.type];
    this.rng = rng;
    this.model = skClone(kind.gltf.scene);
    this.model.scale.setScalar(kind.scale);
    this.mats = [];
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
        o.material = o.material.clone();
        o.material.emissive = new THREE.Color(0, 0, 0);
        this.mats.push(o.material);
      }
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const [n, c] of Object.entries(kind.clips)) {
      const a = this.mixer.clipAction(c);
      if (n === 'attack' || n === 'death' || n === 'jump') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      a.play();
      a.setEffectiveWeight(0);
      this.actions[n] = a;
    }
    this.w = { idle: 1, walk: 0, run: 0 };
    this.pos = new THREE.Vector3();
  }

  spawn(x, z, t) {
    this.pos.set(x, 0, z);
    this.heading = this.rng() * Math.PI * 2;
    this.hp = this.rules.hp;
    this.state = 'wander';
    this.dead = false;
    this.deadAt = 0;
    this.goal = null;
    this.idleUntil = t + this.rng() * 2;
    this.speed = 0;
    this.attackT = -1;
    this.cooldownUntil = t;
    this.bites = 0; this.restUntil = 0;
    this.lastSeen = -99;
    this.lastKnown = null;
    this.trail = null;
    this.trailExact = false;
    this.hiddenChase = false;
    this._seedCache = null;
    this.search = null;
    this.flash = 0;
    this.nextCall = t + 4 + this.rng() * 8;
    this.nextNear = t + 1;
    this.lastHurtSnd = -1;
    this.chargeDir = null;
    this.windUntil = 0;
    this.stuckT = 0;
    this.lastPos = { x, z };
    this.prevPhase = 0;
    this.attackW = 0;
    this.deathW = 0;
    this.model.visible = true;
    for (const n of ['attack', 'death']) if (this.actions[n]) this.actions[n].stop().play().setEffectiveWeight(0);
    this._place();
  }

  // Free what a Dino owns on the GPU: its skeleton's bone texture and its
  // cloned materials (geometry is shared with the kind).
  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
    for (const m of this.mats) m.dispose();
  }

  _place() {
    this.model.position.copy(this.pos);
    this.model.rotation.set(0, yawOfHeading(this.heading), 0);
  }

  // The body as a capsule from the hips back to the head, half as wide as
  // the animal, standing at (px, pz). Returns the push that moves a circle
  // of radius r at (x, z) out of it, or null when they do not overlap.
  bodyPush(px, pz, x, z, r) {
    const k = this.kind;
    const fx = Math.sin(this.heading), fz = -Math.cos(this.heading);
    const ax = px - fx * k.length * 0.3, az = pz - fz * k.length * 0.3;
    const vx = fx * (k.length * 0.3 + k.front * 0.8), vz = fz * (k.length * 0.3 + k.front * 0.8);
    const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
    const dx = x - (ax + vx * t), dz = z - (az + vz * t);
    const d = Math.hypot(dx, dz), min = k.width * 0.5 + r;
    if (d >= min) return null;
    // Dead centre on the spine: out to the side.
    if (d < 1e-4) return { x: -fz * min, z: fx * min };
    return { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
  }

  chest(v) { return v.set(this.pos.x, this.kind.height * 0.6, this.pos.z); }
  get radius() { return { raptor: 0.5, trex: 1.6, trike: 1.1 }[this.type]; }

  hit(t, sound, from) {
    if (this.dead) return false;
    this.hp -= 1;
    this.flash = 1;
    if (this.state === 'wander' || this.state === 'idle') { this.state = 'chase'; this.lastSeen = t; sound.play(this.snd.spot, this.headPos()); }
    if (this.hp <= 0) {
      this.dead = true;
      this.deadAt = t;
      this.state = 'dead';
      if (this.actions.death) this.actions.death.reset().play();
      sound.play(this.snd.death, this.headPos());
      return true;
    }
    if (t - this.lastHurtSnd > 0.18) { sound.play(this.snd.hurt, this.headPos()); this.lastHurtSnd = t; }
    return false;
  }

  // A shot within SEARCH.HEAR (40 m) gives the shooter away, through walls:
  // a dinosaur that is not already charging comes for the place it came
  // from, all the way (trailExact), and the hero counts as seen now. The
  // Hide is told too, so she shows to anything with clear sight for a moment.
  hear(t, x, z, sound, hide) {
    const h = hide || this.hideRef || activeHide();
    if (h && h.reveal) h.reveal(t);
    if (this.dead) return;
    if (dist2(this.pos.x, this.pos.z, x, z) > SEARCH.HEAR) return;
    this.lastSeen = t;
    this.lastKnown = { x, z };
    this.trail = null;
    this.trailExact = true;
    this.search = null;
    if (this.state === 'windup' || this.state === 'charge') return;
    if (this.state !== 'chase') {
      this.state = 'chase';
      sound.play(this.snd.spot, this.headPos());
    }
  }

  // One bite more on her; the third tires it (TIRE).
  _bit(t) {
    this.bites = (this.bites || 0) + 1;
    if (this.bites >= TIRE.BITES) { this.bites = 0; this.restUntil = t + TIRE.REST; }
  }

  // Sight of the hero: range and walls as before, then the Hide's rules
  // (crouched, on a spot, behind furniture).
  _sees(ctx, d, hide) {
    const { hero, nav, t } = ctx;
    const R = this.rules;
    if (hero.dead || d > R.detect || t < (this.restUntil || 0)) return false;
    if (!nav.los(this.pos.x, this.pos.z, hero.pos.x, hero.pos.z)) return false;
    if (!hide) return true;
    return hide.canSee(t, this.pos.x, this.pos.z, this.heading, R.detect, hero.pos.x, hero.pos.z);
  }

  // A steering point toward (x, z) over this walker's cells, from a
  // distance field cached per target cell (the hero field is not used:
  // that would follow her, not the trail). For a walker that cannot stand
  // at (x, z) (T. rex and triceratops at a shop door), the nearest cell it
  // can stand on. Returns {x, z, d (metres left)} or null.
  _toward(ctx, x, z) {
    const nav = ctx.nav;
    // The target cell itself when it is one this walker can reach (a lone
    // cell behind crates can carry the bit without joining the rest).
    const k0 = nav.index(x, z);
    const c = this._seedCache;
    const seed = c && c.k0 === k0 && c.at === this._cellComp(nav) ? c.seed : this._seedNear(nav, x, z, 30);
    this._seedCache = { k0, at: this._cellComp(nav), seed };
    if (seed < 0) return null;
    if (!this.trail || this.trail.seed !== seed) this.trail = { seed, field: windowField(nav, this.bit, seed, this.pos.x, this.pos.z), x: nav.cx(seed), z: nav.cz(seed) };
    const tx = seed === nav.index(x, z) ? x : this.trail.x, tz = seed === nav.index(x, z) ? z : this.trail.z;
    const left = dist2(this.pos.x, this.pos.z, tx, tz);
    if (nav.gridLos(this.pos.x, this.pos.z, tx, tz, this.bit)) return { x: tx, z: tz, d: left, end: { x: tx, z: tz } };
    let st = steerIn(nav, this.trail.field, this.bit, this.pos.x, this.pos.z);
    // Outside the window (it has walked off the edge): a new window.
    // Once per trail: when that does not reach it either, it is out of reach.
    if (!st && !this.trail.retried) { this.trail = { seed, field: windowField(nav, this.bit, seed, this.pos.x, this.pos.z), x: nav.cx(seed), z: nav.cz(seed), retried: true }; st = steerIn(nav, this.trail.field, this.bit, this.pos.x, this.pos.z); }
    return st ? { x: st.x, z: st.z, d: left, end: { x: tx, z: tz } } : null;
  }

  // The walker's own grid component (the cells it can reach), -1 if none.
  _cellComp(nav) {
    const comp = nav.comp && nav.comp[this.bit];
    if (!comp) return -1;
    const here = nav.index(this.pos.x, this.pos.z);
    if (here >= 0 && comp[here] >= 0) return comp[here];
    const k = nav.nearestOk(this.pos.x, this.pos.z, this.bit, 3);
    return k >= 0 ? comp[k] : -1;
  }

  // Where this walker can get closest to (x, z) when it cannot stand there
  // (her spot between two shelves, a shop door for a T. rex): walk out from
  // (x, z) over the hero's cells, the way she came, to the first cell this
  // walker can stand on and reach. nav.nearestOk alone picks the nearest
  // cell as the crow flies, which can be behind a wall, in the street
  // behind the house or in the next shop, and the field then leads there.
  _seedNear(nav, x, z, maxR) {
    const comp = nav.comp && nav.comp[this.bit];
    const mine = this._cellComp(nav);
    const k0 = nav.index(x, z);
    const start = nav.okIdx(k0, BITS.hero | this.bit) ? k0 : nav.nearestOk(x, z, BITS.hero, 1);
    if (mine < 0 || start < 0) return nav.nearestOk(x, z, this.bit, maxR);
    const W = nav.w, H = nav.h, m = nav.mask, lim = Math.ceil(maxR / nav.cell);
    const seen = new Map([[start, 0]]), q = [start];
    for (let h = 0; h < q.length; h++) {
      const k = q[h];
      if ((m[k] & this.bit) && comp[k] === mine) return k;
      const d = seen.get(k);
      if (d >= lim) continue;
      const cx = k % W, cy = (k - cx) / W;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + ox, ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nk = ny * W + nx;
        if (seen.has(nk) || !(m[nk] & (BITS.hero | this.bit))) continue;
        seen.set(nk, d + 1);
        q.push(nk);
      }
    }
    return nav.nearestOk(x, z, this.bit, maxR);
  }

  // Lost her: from chase into the search, which runs goto -> look ->
  // (raptor) sniff -> leave -> wander.
  _startSearch(t, ctx) {
    this.state = 'search';
    this.search = { phase: 'goto', since: t, lostAt: t };
    this.goal = null;
    ctx.log({ type: 'game', name: 'dino_lost', id: this.id, dino: this.type });
  }

  _searchStep(dt, ctx, d) {
    const { t, hero } = ctx;
    const R = this.rules, S = this.search;
    const rr = (a) => a[0] + this.rng() * (a[1] - a[0]);
    const out = { moveH: this.heading, speed: 0, gait: 'idle' };
    const walk = this.kind.walkGround * R.walkTs;
    const next = (phase, dur) => { S.phase = phase; S.since = t; S.until = t + (dur || 0); this.trail = phase === 'leave' ? null : this.trail; };
    if (S.phase === 'goto') {
      const k = this.lastKnown;
      const st = k ? this._toward(ctx, k.x, k.z) : null;
      const stop = this.trailExact ? 1.0 : SEARCH.STOP;
      if (!st || st.d <= stop || t - S.since > SEARCH.GOTO_MAX) next('look', rr(this.type === 'raptor' ? SEARCH.LOOK_RAPTOR : SEARCH.LOOK));
      else { out.moveH = headingOf(st.x - this.pos.x, st.z - this.pos.z); out.speed = R.run * 0.6; out.gait = 'run'; }
    } else if (S.phase === 'look') {
      // Turn to a new direction every 0.7 s, standing.
      if (!S.lookH || t > S.lookAt) { S.lookH = this.heading + (this.rng() - 0.5) * 2.4; S.lookAt = t + 0.7; }
      out.moveH = S.lookH;
      if (t >= S.until) {
        if (this.type === 'raptor' && !hero.dead) next('sniff', rr(SEARCH.SNIFF));
        else next('leave', SEARCH.LEAVE_MAX);
      }
    } else if (S.phase === 'sniff') {
      // Further in along her real track at a trot, never closer than
      // SNIFF_STOP: it smells where she went, not where she is. Standing,
      // she is in plain sight once it is in her room; crouched on a spot
      // she is not.
      const st = this._toward(ctx, hero.pos.x, hero.pos.z);
      if (st && d > SEARCH.SNIFF_STOP && st.d > 0.5) { out.moveH = headingOf(st.x - this.pos.x, st.z - this.pos.z); out.speed = R.run * 0.7; out.gait = 'run'; }
      else out.moveH = headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z) + Math.sin(t * 2.3) * 0.6;
      if (t >= S.until) next('leave', SEARCH.LEAVE_MAX);
    } else if (S.phase === 'leave') {
      // Walk off toward home until far enough from where she was lost.
      const home = this.home ? { x: this.home[0], z: this.home[1] } : null;
      const from = this.lastKnown || this.pos;
      const far = dist2(this.pos.x, this.pos.z, from.x, from.z) >= SEARCH.LEAVE_FAR;
      const st = home ? this._toward(ctx, home.x, home.z) : null;
      if (!st || far || st.d < 2 || t >= S.until) {
        this.state = 'wander';
        this.search = null;
        this.trail = null;
        this.goal = null;
        this.idleUntil = t + 0.5;
        ctx.log({ type: 'game', name: 'dino_gave_up', id: this.id, dino: this.type });
      } else { out.moveH = headingOf(st.x - this.pos.x, st.z - this.pos.z); out.speed = walk * 1.5; out.gait = 'walk'; }
    }
    return out;
  }

  headPos() {
    const f = this.kind.front;
    return { x: this.pos.x + Math.sin(this.heading) * f, y: this.kind.height * 0.75, z: this.pos.z - Math.cos(this.heading) * f };
  }

  // One AI + animation step. ctx: {nav, hero, fields, sound, log, t}
  update(dt, ctx) {
    const { nav, hero, sound, t } = ctx;
    const R = this.rules;
    this.flash = Math.max(0, this.flash - dt * 12);
    const fl = this.flash;
    for (const m of this.mats) m.emissive.setRGB(fl * 0.45, fl * 0.1, fl * 0.06);

    if (this.dead) {
      this.deathW = damp(this.deathW, 1, 16, dt);
      this._anim(dt, 0, ctx);
      return;
    }

    const d = dist2(this.pos.x, this.pos.z, hero.pos.x, hero.pos.z);
    const hide = ctx.hide || nav.hide || activeHide();
    this.hideRef = hide;
    if (hide) hide.sync(t, hero);
    const sees = this._sees(ctx, d, hide);
    if (sees) {
      if (this.state === 'wander' || this.state === 'idle' || this.state === 'search') {
        this.state = 'chase';
        this.search = null;
        sound.play(this.snd.spot, this.headPos());
        ctx.log({ type: 'game', name: 'dino_spotted', id: this.id, dino: this.type });
      }
      this.lastSeen = t;
      this.lastKnown = { x: hero.pos.x, z: hero.pos.z };
      this.trailExact = false;
    }
    if (hero.dead && this.state !== 'wander') { this.state = 'wander'; this.goal = null; this.search = null; }
    // Inside a house and unseen: track the trail, not her (see the top).
    const hidden = !sees && !!(hide && hide.inside) && !hero.dead && !!this.lastKnown;
    this.hiddenChase = hidden && this.state === 'chase';
    if (this.state === 'chase' && hidden && t - this.lastSeen > SEARCH.LOST && this.attackT < 0) this._startSearch(t, ctx);
    if (this.state === 'chase' && !hidden && t - this.lastSeen > CHASE_FORGET && d > CHASE_FAR) { this.state = 'wander'; this.goal = null; }

    let moveH = this.heading, speed = 0, gait = 'idle';

    // Attack window.
    const head = this.headPos();
    // The body stops at front + hero radius (0.35) + 0.5 m, so the head stays
    // 0.85 m from the hero's centre and the animal is not hidden behind her;
    // the reach starts the bite half a metre beyond that.
    const stopD = this.kind.front + 0.85;
    const reach = this.type === 'trex' ? 1.6 : 1.35;
    const headD = dist2(head.x, head.z, hero.pos.x, hero.pos.z);
    if (this.attackT >= 0) {
      const a = this.actions.attack;
      const dur = a ? a.getClip().duration / a.timeScale : 0.8;
      const prev = this.attackT;
      this.attackT += dt;
      if (prev < dur * R.hitAt && this.attackT >= dur * R.hitAt && headD < reach + 0.9 && !hero.dead) {
        ctx.damageHero(R.bite, this);
        this._bit(t);
      }
      if (this.attackT >= dur) { this.attackT = -1; this.cooldownUntil = t + R.cooldown; if (t < (this.restUntil || 0)) { this.state = 'wander'; this.goal = null; } }
      // Lunge: keep running at the hero until the bite lands (a raptor at
      // 6.5 m/s closes on a jogger at 5 m/s), never closer than stopD.
      const toHero = headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z);
      moveH = toHero;
      if (this.attackT < dur * R.hitAt + 0.05 && d > stopD) { speed = R.run; gait = 'run'; }
      this.heading = turnToward(this.heading, toHero, R.turn * 0.5 * dt);
    } else if (this.type === 'trike' && (this.state === 'charge' || this.state === 'windup')) {
      this._trike(dt, ctx, d);
      return;
    } else if (this.state === 'chase') {
      if (!hero.dead && headD < reach && t >= this.cooldownUntil && sees) {
        this.attackT = 0;
        if (this.actions.attack) { this.actions.attack.reset().play(); this.actions.attack.timeScale = this.type === 'raptor' ? 1.4 : 1; }
        sound.play(this.snd.attack, head, { force: true });
      } else if (this.type === 'trike' && sees && d < 26 && d > 4 && t >= this.cooldownUntil && nav.gridLos(this.pos.x, this.pos.z, hero.pos.x, hero.pos.z, this.bit)) {
        this.state = 'windup';
        this.windUntil = t + 0.75;
        sound.play('trike_snort', head);
      } else if (hidden) {
        // Lost sight of her inside: run to where she was last seen and
        // stop short of it (all the way when a shot gave her away).
        const k = this.lastKnown;
        const st = this._toward(ctx, k.x, k.z);
        const stop = this.trailExact ? 1.0 : SEARCH.STOP;
        if (st && st.d > stop) { moveH = headingOf(st.x - this.pos.x, st.z - this.pos.z); speed = R.run * (st.d > 4 ? 1 : 0.5); gait = 'run'; this.chaseWant = speed; }
        else if (st) moveH = headingOf(st.end.x - this.pos.x, st.end.z - this.pos.z);
        if (t > this.nextCall) { sound.play(this.snd.call, head); this.nextCall = t + 4 + this.rng() * 5; }
      } else {
        const f = ctx.fields[this.bit];
        let st = null;
        if (sees && nav.gridLos(this.pos.x, this.pos.z, hero.pos.x, hero.pos.z, this.bit)) st = { x: hero.pos.x, z: hero.pos.z };
        else if (f) st = nav.steer(f, this.bit, this.pos.x, this.pos.z);
        if (st) {
          const sd = dist2(this.pos.x, this.pos.z, st.x, st.z);
          // A goal on the walker's own cell (sd <= 0.2) still means "go on":
          // head for it at a walk so the next frame gets the next cell.
          if (sd > 0.2 || (st.d > 0 && sd > 0.02)) { moveH = headingOf(st.x - this.pos.x, st.z - this.pos.z); speed = sd > 0.2 ? R.run : R.run * 0.5; gait = 'run'; }
          this.chaseWant = st.d > 0 ? R.run : 0;
          // Stop short of the hero so the bite lands rather than overlapping.
          if (d < stopD) { speed = 0; gait = 'idle'; moveH = headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z); }
        } else {
          // Hero out of reach for this walker (trex at an alley): face it and wait.
          moveH = headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z);
        }
        if (t > this.nextCall) { sound.play(this.snd.call, head); this.nextCall = t + 4 + this.rng() * 5; }
      }
    } else if (this.state === 'search' && this.search) {
      const o = this._searchStep(dt, ctx, d);
      moveH = o.moveH; speed = o.speed; gait = o.gait;
      if (t > this.nextCall && d > 6) { sound.play(this.snd.call, head, { gain: 0.8 }); this.nextCall = t + 5 + this.rng() * 6; }
    } else {
      // Wander between nearby points in straight grid sight.
      if (t < this.idleUntil) {
        gait = 'idle';
      } else {
        if (!this.goal) {
          for (let i = 0; i < 12 && !this.goal; i++) {
            const a = this.rng() * Math.PI * 2, r = 3 + this.rng() * 10;
            const gx = this.pos.x + Math.sin(a) * r, gz = this.pos.z - Math.cos(a) * r;
            if (nav.gridLos(this.pos.x, this.pos.z, gx, gz, this.bit)) this.goal = { x: gx, z: gz };
          }
          if (!this.goal) this.idleUntil = t + 1;
        }
        if (this.goal) {
          const gd = dist2(this.pos.x, this.pos.z, this.goal.x, this.goal.z);
          if (gd < 0.6) { this.goal = null; this.idleUntil = t + 1 + this.rng() * 3; }
          else { moveH = headingOf(this.goal.x - this.pos.x, this.goal.z - this.pos.z); speed = this.kind.walkGround * R.walkTs; gait = 'walk'; }
        }
      }
      if (t > this.nextCall && d > 12) { sound.play(this.snd.call, head); this.nextCall = t + 7 + this.rng() * 9; }
    }

    if (t > this.nextNear && d < 9 && !hero.dead) {
      sound.play(this.snd.near, head, { gain: 0.8 });
      this.nextNear = t + 1.6 + this.rng() * 1.8;
    }

    // Turn, then move at a speed scaled by how well it faces the way.
    this.heading = turnToward(this.heading, moveH, R.turn * dt);
    const align = clamp(Math.cos(wrap(moveH - this.heading)), 0.15, 1);
    const v = speed * align;
    const px = this.pos.x, pz = this.pos.z;
    this._move(dt, ctx, Math.sin(this.heading) * v, -Math.cos(this.heading) * v);
    // The clips follow the distance actually covered, not the asked speed:
    // turning, crowding and the push from the hero slow it down (judge SP-5).
    const real = dist2(px, pz, this.pos.x, this.pos.z) / Math.max(dt, 1e-4);
    this.realV = damp(this.realV || 0, real, 12, dt);
    let animGait = gait;
    if (animGait === 'run' && this.realV < 0.5 * R.run) animGait = this.realV < 0.2 ? 'idle' : 'walk';
    if (animGait === 'idle' && this.realV > 0.6) animGait = 'walk';
    // Count a chase as wanting to move at full run, even when the steering
    // gave no speed this frame, so a walker parked on a corner cell is freed.
    this._unstick(dt, ctx, this.state === 'chase' && this.attackT < 0 && d > this.kind.front + 0.9 ? Math.max(v, this.chaseWant || 0) : v);
    this.chaseWant = 0;
    this._anim(dt, this.realV, ctx, animGait);
  }

  // An animal on a guest's device (game/multi.js, docs/multiplayer.md): put where the host said and
  // posed, with no mind of its own. s: { x, z, heading, v, gait, attack, out, down, flash, lift }.
  // ctx: { sound, hero, shake } for the steps.
  puppet(dt, s, ctx) {
    this.pos.x = s.x; this.pos.z = s.z; this.heading = s.heading;
    if (s.attack && this.attackT < 0) {
      this.attackT = 0;
      if (this.actions.attack) { this.actions.attack.reset().play(); this.actions.attack.timeScale = this.type === 'raptor' ? 1.4 : 1; }
    } else if (!s.attack) this.attackT = -1;
    // out of the fight (ran off, or shot with the pistol): nothing locks on it
    this.dead = !!s.out;
    if (s.down && !this.down && this.actions.death) this.actions.death.reset().play();
    this.down = !!s.down;
    this.deathW = damp(this.deathW, s.down ? 1 : 0, 16, dt);
    this.flash = s.flash || 0;
    for (const m of this.mats) m.emissive.setRGB(this.flash * 0.45, this.flash * 0.3, this.flash * 0.06);
    const dead = this.dead;
    this.dead = this.down;          // (_anim leaves out the steps of the dead: one that runs off still has them)
    this._anim(dt, s.v || 0, ctx, s.gait || 'idle');
    this.dead = dead;
    this._place();
    this.model.position.y = s.lift || 0;
  }

  _trike(dt, ctx, d) {
    const { hero, sound, nav, t } = ctx;
    const R = this.rules;
    if (this.state === 'windup') {
      const want = headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z);
      this.heading = turnToward(this.heading, want, R.turn * 1.5 * dt);
      if (t >= this.windUntil) {
        this.state = 'charge';
        this.chargeDir = { x: Math.sin(this.heading), z: -Math.cos(this.heading) };
        this.chargeLeft = d + 6;
        this.chargeHit = false;
        sound.play('trike_charge', this.headPos());
      }
      this._anim(dt, 0, ctx, 'idle');
      return;
    }
    const step = R.charge * dt;
    const nx = this.pos.x + this.chargeDir.x * step, nz = this.pos.z + this.chargeDir.z * step;
    let stop = false;
    // (a thing in the street stops the charge as a wall does: obstacles.js)
    if (!nav.ok(nx, nz, this.bit) || (nav.things && nav.things.blocked(nx, nz, THING_R.trike) && !nav.things.blocked(this.pos.x, this.pos.z, THING_R.trike))) {
      stop = true;
      sound.play('trike_impact', this.headPos());
      ctx.shake(0.25);
    } else {
      this.pos.x = nx; this.pos.z = nz;
    }
    this.chargeLeft -= step;
    const head = this.headPos();
    if (!this.chargeHit && !hero.dead && dist2(head.x, head.z, hero.pos.x, hero.pos.z) < 1.4) {
      this.chargeHit = true;
      sound.play('trike_impact', head);
      ctx.damageHero(R.bite, this);
      this._bit(t);
      // The charge ends on her: running on would carry her along on its nose.
      stop = true;
    }
    if (this.chargeLeft <= 0) stop = true;
    // A charge that hit her stops there; it used to run on 6 m and turn, so
    // it waits twice as long before the next bite to keep the old pace.
    if (stop) { this.state = t < (this.restUntil || 0) ? 'wander' : 'chase'; this.goal = this.state === 'wander' ? null : this.goal; this.cooldownUntil = t + R.cooldown * (this.chargeHit ? 2 : 1); }
    this._anim(dt, R.charge, ctx, 'run');
    this._place();
  }

  _move(dt, ctx, vx, vz) {
    const nav = ctx.nav;
    let nx = this.pos.x + vx * dt, nz = this.pos.z + vz * dt;
    // Soft separation from the other dinosaurs: out of their bodies, so a
    // raptor does not stand inside a T. rex's tail or head.
    for (const o of ctx.dinos) {
      if (o === this || o.dead) continue;
      const q = o.bodyPush(o.pos.x, o.pos.z, nx, nz, this.kind.width * 0.5);
      if (q) { nx += q.x * 0.5; nz += q.z * 0.5; }
    }
    // People give way (people.js steps them out of the body), but a crowd
    // pinned against a wall pushes back a little, so nobody ends up inside
    // the animal.
    const give = this.type === 'raptor' ? 0.3 : 0.1;
    for (const b of ctx.people || []) {
      const q = b.bodyPush(b.pos.x, b.pos.z, nx, nz, this.kind.width * 0.5);
      if (q) { nx += q.x * give; nz += q.z * give; }
    }
    // The hero is solid: back the body off her rather than through her.
    const q = this.bodyPush(nx, nz, ctx.hero.pos.x, ctx.hero.pos.z, ctx.hero.radius);
    if (q) { nx -= q.x; nz -= q.z; }
    // What stands in the street is solid for it too (obstacles.js): the nav plans round a thing,
    // and this keeps its middle out of one whatever pushed it (her, another animal, a thing put
    // down where it stood, a thing the nav had to leave open). Its middle, not its whole width:
    // THING_R. A cell that only a thing took is ground it may stand on (as hers, standOk).
    const T = nav.things, R = THING_R[this.type] || 0.3, bit = this.bit;
    const ok = (x, z) => nav.ok(x, z, bit) || (!!T && T.floor(x, z, bit));
    const was = !!T && T.blocked(this.pos.x, this.pos.z, R - OBST.PINCH);
    const clear = (x, z) => !T || was || !T.blocked(x, z, R - OBST.PINCH);
    let tx = nx, tz = nz;
    if (T) { _thing.x = nx; _thing.z = nz; if (T.push(_thing, R)) { tx = _thing.x; tz = _thing.z; } }
    if (ok(tx, tz)) { this.pos.x = tx; this.pos.z = tz; }
    else if (ok(nx, this.pos.z) && clear(nx, this.pos.z)) this.pos.x = nx;
    else if (ok(this.pos.x, nz) && clear(this.pos.x, nz)) this.pos.z = nz;
    if (!ok(this.pos.x, this.pos.z)) {
      const k = nav.nearestOk(this.pos.x, this.pos.z, this.bit, 4);
      if (k >= 0) { this.pos.x = damp(this.pos.x, nav.cx(k), 10, dt); this.pos.z = damp(this.pos.z, nav.cz(k), 10, dt); }
    }
    this._place();
  }

  // If it tries to move but stays put for 1.5 s, snap to the next cell
  // down its distance field so nobody stays stuck.
  _unstick(dt, ctx, wantSpeed) {
    const moved = dist2(this.pos.x, this.pos.z, this.lastPos.x, this.lastPos.z);
    this.lastPos = { x: this.pos.x, z: this.pos.z };
    if (wantSpeed < 0.05 || moved > 0.25 * wantSpeed * dt) { this.stuckT = 0; return; }
    this.stuckT += dt;
    if (this.stuckT > 1.5) {
      this.stuckT = 0;
      this.goal = null;
      // Along the trail when it has lost her, so a snap never leaks where she is.
      const onTrail = this.hiddenChase || this.state === 'search';
      const f = onTrail ? this.trail && this.trail.field : ctx.fields[this.bit];
      const st = !f || (this.state !== 'chase' && this.state !== 'search') ? null
        : onTrail ? steerIn(ctx.nav, f, this.bit, this.pos.x, this.pos.z, 4) : ctx.nav.steer(f, this.bit, this.pos.x, this.pos.z, 4);
      if (st && !(ctx.nav.things && ctx.nav.things.blocked(st.x, st.z, THING_R[this.type] || 0.3))) { this.pos.x = st.x; this.pos.z = st.z; }
      this.heading += Math.PI * (0.5 + this.rng());
      ctx.log({ type: 'game', name: 'dino_unstuck', id: this.id });
    }
  }

  _anim(dt, v, ctx, gait = 'idle') {
    const A = this.actions;
    for (const n of ['idle', 'walk', 'run']) this.w[n] = damp(this.w[n], n === gait ? 1 : 0, 8, dt);
    const atk = this.attackT >= 0 ? 1 : 0;
    this.attackW = damp(this.attackW, atk, 18, dt);
    const k = (1 - this.deathW) * (1 - this.attackW);
    if (A.idle) A.idle.setEffectiveWeight(this.w.idle * k);
    if (A.walk) { A.walk.setEffectiveWeight(this.w.walk * k); A.walk.timeScale = gait === 'walk' ? clamp(v / (this.kind.walkGround || 1), 0.3, 2.5) : A.walk.timeScale; }
    if (A.run) { A.run.setEffectiveWeight(this.w.run * k); if (gait === 'run') A.run.timeScale = clamp(v / (this.kind.runGround || 1), 0.4, 3); }
    if (A.attack) A.attack.setEffectiveWeight(this.attackW * (1 - this.deathW));
    if (A.death) A.death.setEffectiveWeight(this.deathW);
    if (A.jump) A.jump.setEffectiveWeight(0);
    this.mixer.update(dt);
    if (this.dead) return;
    const cur = gait === 'run' || gait === 'walk' ? gait : null;
    if (cur && A[cur] && this.w[cur] > 0.5) {
      const dur = A[cur].getClip().duration;
      const ph = (A[cur].time % dur) / dur;
      if (this.gait === cur && crossed(this.kind.contacts[cur], this.prevPhase, ph)) {
        ctx.sound.play(this.snd.step, { x: this.pos.x, y: 0, z: this.pos.z }, { gain: cur === 'walk' ? 0.6 : 1 });
        if (this.type === 'trex') ctx.shake(clamp(1 - dist2(this.pos.x, this.pos.z, ctx.hero.pos.x, ctx.hero.pos.z) / 25, 0, 1) * 0.12);
      }
      this.prevPhase = ph;
    }
    this.gait = cur;
  }
}
