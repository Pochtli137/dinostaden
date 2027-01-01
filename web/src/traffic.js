// Traffic in the streets (docs/innerstad-trafik.md): cars and cyclists that follow the real road network near
// her, and vehicles to take parked wherever she is (traffic/park.js).
// Kim 2027-01-02: "och vi behöver bilar på de bilgatorna i gamla stan.": the cars are on without a switch, where
// she is in Gamla stan (game/boot.js gives `where`). The cyclists and the vehicles to take, and any other place,
// are still behind ?trafik=1 (`all`), until Kim has seen them. ?trafik=0: none of it.
//
// The road graph is read per block round her (tools/innerstad/trafik_baka.py, assets/world/trafik/); the lanes
// are made from it and from the ground as the nav has it (traffic/net.js); the vehicles are drawn as instances
// (traffic/fleet.js). Nothing here knows a place: no coordinate, no street name, no area.
//
// NOBODY IS HURT. A vehicle runs on its lane like on a rail and brakes for whatever is in its way ahead: her,
// people, dinosaurs, other vehicles, what stands in the street (obstacles.js). And whatever the braking thought,
// a step that would put the vehicle into anybody is not taken: it stands still instead (the hard rule, _drive).
// She and her own vehicle are pushed out of a vehicle as out of any body (bodies()), a dinosaur keeps out of one
// as out of the car she sits in (shell()), and people who walk into one are set beside it (_people).
//
// What the rest of the game gives it, each frame (game/update.js): the nav, her, the crowd, the dinosaurs, her
// vehicles and whether a point is in view. What it needs of the nav is written in the document (for the engine).

import { standOk } from './obstacles.js';
import { CAR } from './vehicles.js';
import { DEG, clamp, damp, headingOf, mulberry32, wrap } from './util.js';
import { Net, dirAt, pointAt } from './traffic/net.js';
import { FLEET, Fleet } from './traffic/fleet.js';
import { Park } from './traffic/park.js';

export const TRAFFIC = {
  CARS: 6, BIKES: 6,            // the most at a time (the cost: docs/innerstad-trafik.md Kostnaden)
  URL: '/assets/world/trafik/',
  BLOCK: 1024,                  // metres: a block of the road graph
  BLOCK_NEAR: 150,              // the blocks within this of her are read
  BLOCK_FAR: 420,               // and one further off than this is let go
  REBUILD_M: 20,                // she has gone this far since the lanes were read: read again (which ends are open)
  SPAWN_MIN: 42, SPAWN_MAX: 94, // metres from her that one comes, out of her sight
  FAR_IN: 88,                   // and from here on also in her sight (further off than the people are drawn: 75 m)
  FAR_ENTRY: true,
  DROP: 102,                    // metres from her at which one is gone
  SPAWN_EVERY: 0.35,            // seconds between tries
  SPAWN_GAP: 14,                // metres to the nearest other vehicle where one comes
  STUCK_S: 12,                  // seconds standing, out of her sight: gone
  STUCK_FAR_S: 25, STUCK_FAR_M: 75,   // and in her sight, further off than the people are drawn
  THING_PASS: 2.5,              // seconds at a thing in the lane before the vehicle tries to go round it (a thing does not move: no long wait)
  THING_S: 8,                   // seconds at a thing it cannot go round: the lane ends before it from now on (net.js block); under STUCK_S,
                                // or one that is taken away unseen would never tell and the next would stand there too
  JOIN_BACK: 2.0,               // metres back along a lane that a way on may have begun and still be taken (lanes shorter than their turns)
  LOOK_MIN: 9,                  // metres ahead it looks, at least
  DINO_AHEAD: 18,               // and with a dinosaur about
  EMERGENCY: 9,                 // m/s2: the braking when something is suddenly there
  PAD: 0.06,                    // metres kept between a vehicle's circles and anybody's, whatever happens
  ENGINE_GAIN: 0.22, ENGINE_R: 30,   // the nearest car's engine (the car's own loop, vehicles.js); 0: silent
  car: {
    half: 0.8, nose: 1.78, tail: 1.78, wb: 2.16, wheelR: 0.30, circles: [[1.05, 0.8], [0, 0.8], [-1.05, 0.8]],
    accel: 1.6, brake: 2.8, ease: 1.4, side: 0.3, turnV: [6.5, 2.4],
    // metres between its nose and the first point of its way that reaches the other (that point is its own half
    // width and `side` short of their body: she is left 2.4 m, people 1.9, a vehicle ahead 2.2, a thing 1.6)
    gap: { hero: 1.3, person: 0.8, veh: 1.2, dino: 6, thing: 0.7 },
    asideR: 9, aside: 1.6,      // people this far ahead in its way step aside, this fast (as for her own car)
    honk: 6,                    // seconds she has stood in its way when it sounds its horn, once
    pass: 14, passMax: 2.6, passV: 1.2, latV: 0.5,   // after this long it slides past, where the street has room
  },
  bike: {
    half: 0.3, nose: 0.9, tail: 0.85, wb: 1.10, wheelR: 0.335, circles: [[0.45, 0.38], [-0.4, 0.38]],
    accel: 1.1, brake: 2.6, ease: 1.2, side: 0.25, turnV: [4.6, 2.2],
    gap: { hero: 0.95, person: 0.65, veh: 0.9, dino: 5.5, thing: 0.6 },      // (she is left 1.5 m, people 1.2, a vehicle 1.4, a thing 1.0)
    asideR: 6, aside: 1.5,
    honk: 2.5,                  // the bell
    pass: 5, passMax: 1.7, passV: 1.5, latV: 0.6,
  },
};
// ?trafikbilar=<n>&trafikcyklar=<n>: other caps than these, to measure what one more costs and to try another amount
// (docs/innerstad-trafik.md Kostnaden)
if (typeof location !== 'undefined') {
  const q = new URLSearchParams(location.search);
  for (const [k, f] of [['trafikbilar', 'CARS'], ['trafikcyklar', 'BIKES']]) { const n = parseInt(q.get(k), 10); if (n >= 0 && n <= 40) TRAFFIC[f] = n; }
}
const STEP = 0.75;              // metres between the points it looks at ahead
// when the nav's window was last made or moved: the island's nav counts in gen, the world's window in shiftGen (city.js)
const stamp = (nav) => (nav.gen || 0) + ':' + (nav.shiftGen || 0);
const STOP_LEAN = -4.5 * DEG;   // a cyclist who has stopped: the left foot down, the bicycle leaning to it (bike.js)
const _a = { x: 0, z: 0 }, _b = { x: 0, z: 0 }, _c = { x: 0, z: 0 }, _pose = { x: 0, z: 0, h: 0 };

// A vehicle's circle as a body she is pushed out of (hero.js, bike.js ride: bodies).
function body(c) {
  return {
    pos: c, dead: false,
    bodyPush(px, pz, hx, hz, r) {
      const dx = hx - px, dz = hz - pz, min = c.r + r, d2 = dx * dx + dz * dz;
      if (d2 >= min * min) return null;
      const d = Math.sqrt(d2);
      if (d < 1e-4) return { x: min, z: 0 };
      return { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
    },
  };
}
// A point of the vehicle's way, ds metres from where it is (ahead through what is planned, behind through what it left).
function pathAt(veh, ds, out) {
  const P = veh.plan;
  let s = veh.s + ds;
  if (ds >= 0) {
    let i = 0;
    while (i + 1 < P.length && s > P[i].b) { s = P[i + 1].a + (s - P[i].b); i++; }
    return pointAt(P[i].line, s, out);
  }
  let seg = P[0], k = 0;
  while (s < seg.a && k < veh.hist.length) { const q = veh.hist[k++]; s = q.b - (seg.a - s); seg = q; }
  return pointAt(seg.line, s, out);
}
// Where it would stand ds metres on and lat metres to the right of its way: the axles on the way, the body between them.
function poseAt(veh, ds, lat, out) {
  const K = veh.K;
  pathAt(veh, ds + K.wb / 2, _a); pathAt(veh, ds - K.wb / 2, _b);
  const dx = _a.x - _b.x, dz = _a.z - _b.z;
  out.h = Math.hypot(dx, dz) > 1e-3 ? headingOf(dx, dz) : veh.h;
  out.x = (_a.x + _b.x) / 2 + Math.cos(out.h) * lat; out.z = (_a.z + _b.z) / 2 + Math.sin(out.h) * lat;
  return out;
}

export class Traffic {
  // env: the hero's vehicles' own (game/boot.js rideEnv); loader: the GLTF loader; garage: W.rides; people(): W.peopleAssets
  // all: cyclists and vehicles to take too, wherever she is (?trafik=1); without it only cars, and only where
  // where(x, z) says she is on ground that has them (Gamla stan)
  constructor({ scene, sound, log, env, envTex, loader, garage, people, all = true, where = null }) {
    this.o = { scene, sound, log, env, envTex, loader, garage, people };
    this.sound = sound;
    this.all = !!all; this.where = where;
    // (no cyclists without the switch, unless a number of them is asked for: ?trafikcyklar=<n>)
    if (!this.all && !(typeof location !== 'undefined' && new URLSearchParams(location.search).has('trafikcyklar'))) TRAFFIC.BIKES = 0;
    this.net = new Net();
    this.fleet = new Fleet({ scene, envTex, caps: { car: Math.max(1, TRAFFIC.CARS), bike: Math.max(1, TRAFFIC.BIKES) } });
    this.park = null;
    this.list = [];
    this.rng = mulberry32(20270101);
    this.ready = false;
    this.index = null; this.loading = new Set(); this.missing = new Set();
    this.nav = null; this.navGen = -1; this.rx = Infinity; this.rz = Infinity;
    this.t = 0; this.spawnT = 0; this.nextId = 1;
    this.obs = []; this._bodies = null; this._shell = [];
    this.cum = { car: null, bike: null };
    this.onFrame = null;          // (a test's own look at every frame: scripts/trafik_spel.mjs)
    this.stats = { spawned: 0, far: 0, dropped: 0, stuck: 0, exits: 0, hardStops: 0, honks: 0, bells: 0, passes: 0, pushes: 0, asides: 0, rebuilds: 0, rebuildMs: 0, rebuildMax: 0, blocks: 0, ms: 0, msMax: 0, frames: 0,
      stuckBy: {}, vehFrames: 0, parts: { net: 0, bake: 0, drive: 0, park: 0, draw: 0 }, partsMax: { net: 0, bake: 0, drive: 0, park: 0, draw: 0 } };
  }
  async load() {
    const { loader, scene, sound, log, env, envTex, garage } = this.o;
    this.index = await fetch(TRAFFIC.URL + 'index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [car, bike] = await Promise.all([loader.loadAsync(CAR.FILE), loader.loadAsync('/assets/cykel.glb')]);
    this.fleet.build(car.scene, bike.scene);
    // (without the switch nothing is parked for her to take: only the car that the drivers are posed on, fleet.js)
    this.park = await new Park({ scene, sound, log, env, models: { car: car.scene, bike: bike.scene }, envTex }).load(garage, this.all ? {} : { bikes: 0, cars: 0, poseBike: TRAFFIC.BIKES > 0 });
    // (her vehicles' states by kind, game/hooks.js rides(): the first of a kind is hers, as before)
    if (garage && this.all) garage.state = function () { const o = {}; for (const v of this.list) { const k = v.C.KIND || 'bike'; if (!(k in o)) o[k] = v.state(); } return o; };
    this.ready = true;
    return this;
  }

  // ---------------------------------------------------------------- the road graph round her
  _blocks(hx, hz) {
    if (!this.index || !this.index.blocks) return;
    const B = TRAFFIC.BLOCK, N = TRAFFIC.BLOCK_NEAR, want = new Set();
    for (let bx = Math.floor((hx - N) / B); bx <= Math.floor((hx + N) / B); bx++) for (let bz = Math.floor((hz - N) / B); bz <= Math.floor((hz + N) / B); bz++) want.add(bx + '_' + bz);
    for (const k of want) {
      if (!this.index.blocks[k] || this.net.blocks.has(k) || this.loading.has(k) || this.missing.has(k)) continue;
      this.loading.add(k);
      fetch(TRAFFIC.URL + 'block_' + k + '.json').then((r) => (r.ok ? r.json() : null)).then((d) => {
        this.loading.delete(k);
        if (d) { this.net.addBlock(k, d); this.stats.blocks++; } else this.missing.add(k);
      }).catch(() => { this.loading.delete(k); this.missing.add(k); });
    }
    for (const k of [...this.net.blocks.keys()]) {
      if (want.has(k)) continue;
      const [bx, bz] = k.split('_').map(Number), dx = Math.max(bx * B - hx, 0, hx - (bx + 1) * B), dz = Math.max(bz * B - hz, 0, hz - (bz + 1) * B);
      if (Math.hypot(dx, dz) > TRAFFIC.BLOCK_FAR) this.net.dropBlock(k);
    }
  }
  _rebuild(nav, hx, hz) {
    const T = nav.things || null;
    const st = this.net.rebuild({
      ok: (x, z) => standOk(nav, x, z),
      win: { x0: nav.x0, z0: nav.z0, x1: nav.x0 + nav.w * nav.cell, z1: nav.z0 + nav.h * nav.cell },
      hx, hz, thing: T ? (x, z, r) => T.blocked(x, z, r) : null,
    });
    this.navGen = stamp(nav); this.rx = hx; this.rz = hz;
    for (const kind of ['car', 'bike']) {
      let sum = 0;
      this.cum[kind] = this.net.lanes[kind].map((L) => (sum += L.s1 - L.s0));
    }
    this.stats.rebuilds++; this.stats.rebuildMs += st.ms; this.stats.rebuildMax = Math.max(this.stats.rebuildMax, st.ms);
  }

  // ---------------------------------------------------------------- a vehicle's way
  _turnV(K, j, v) { return Math.min(v, j.round ? K.turnV[1] * 0.85 : K.turnV[0] + (K.turnV[1] - K.turnV[0]) * clamp(j.turn / (Math.PI / 2), 0, 1)); }
  // the way on from a lane, for one that is at `from` on it: mostly straight on, round only when there is nothing else
  _pick(L, from) {
    // First the ways on that begin ahead. On a lane shorter than its two turns the way in ends past where the way on
    // begins: then one that began up to JOIN_BACK m back is taken, and the vehicle joins it that far along.
    for (const back of [-0.3, TRAFFIC.JOIN_BACK]) {
      let sum = 0;
      const c = [];
      for (const j of L.succ) {
        if (j.sL <= from - back || !j.to.live) continue;
        const w = j.round ? 0.2 : j.turn < 0.5 ? 3 : 1.2;
        c.push(j, w); sum += w;
      }
      if (!c.length) continue;
      let r = this.rng() * sum;
      for (let i = 0; i < c.length; i += 2) { r -= c[i + 1]; if (r <= 0) return c[i]; }
      return c[c.length - 2];
    }
    return null;
  }
  _laneSeg(L, from) { const j = L.live ? this._pick(L, from) : null; return { line: L.g, lane: L, join: null, next: j, a: from, b: j ? j.sL : L.s1, v: L.v }; }
  _extend(veh) {
    const P = veh.plan;
    for (let guard = 0; P.length < 3 && guard < 3; guard++) {
      const last = P[P.length - 1];
      if (last.lane) {
        if (!last.next) {
          // (no way on was known when this was planned: there may be one now)
          const j = last.lane.live ? this._pick(last.lane, P.length === 1 ? Math.max(last.a, veh.s) : last.a) : null;
          if (!j) break;
          last.next = j; last.b = j.sL;
        }
        P.push({ line: last.next, lane: null, join: last.next, next: null, a: 0, b: last.next.len, v: this._turnV(veh.K, last.next, last.v) });
      } else P.push(this._laneSeg(last.join.to, last.join.sM));
    }
  }
  // may it drive into a join now: nobody on a join that is in its way; round: nobody coming on the lane it turns into
  _mayEnter(veh, j) {
    for (const c of j.conf) if (c.held > 0) return false;
    if (j.round) for (const o of this.list) {
      if (o === veh || o.kind !== veh.kind) continue;
      const q = o.plan[0];
      if (q.lane === j.to && o.s > j.sM - 30 && o.s < j.sM + 8) return false;
    }
    return true;
  }
  _release(veh, all = false) {
    const P = veh.plan;
    veh.holds = veh.holds.filter((h) => {
      if (!all) {
        if (P[0].join === h) return true;
        if (veh.hist[0] && veh.hist[0].join === h && veh.s - P[0].a < veh.K.tail + 0.5) return true;      // (its tail is still in the crossing)
        if (P[1] && P[1].join === h && !(veh.wait > 3 && veh.by && veh.by !== 'line')) return true;         // (about to drive in; one that stands for somebody gives it up)
      }
      h.held = Math.max(0, h.held - 1);
      return false;
    });
  }

  // ---------------------------------------------------------------- who is about
  _gather(ctx) {
    const obs = this.obs, h = ctx.hero;
    let n = 0;
    const add = (x, z, r, kind, ref, c) => { const o = obs[n] || (obs[n] = {}); n++; o.x = x; o.z = z; o.r = r; o.kind = kind; o.ref = ref; o.c = c || null; o.seenBy = null; };
    if (h && !h.dead && !h.aloft) {
      add(h.pos.x, h.pos.z, h.radius || 0.35, 'hero', h);
      const sh = ctx.rides && ctx.rides.shell ? ctx.rides.shell() : null;      // (the vehicle she sits in: its circles)
      if (sh) for (const c of sh) add(c.x, c.z, c.r, 'hero', h);
    }
    if (ctx.crowd && ctx.crowd.people) for (const p of ctx.crowd.people) add(p.pos.x, p.pos.z, p.radius || 0.3, 'person', p);
    let nd = 0;
    for (const d of ctx.dinos || []) if (!d.dead && d.pos) {
      // its middle, and the whole body as the game has it (dinos.js bodyPush: a capsule from the hips back to the head,
      // half as wide as the animal) in circles along it: one circle at the middle let a cyclist ride through a tail
      add(d.pos.x, d.pos.z, (d.radius || 0.6) + 0.3, 'dino', d);
      const k = d.kind;
      if (k && k.length && k.width) {
        const fx = Math.sin(d.heading), fz = -Math.cos(d.heading), back = k.length * 0.3, fwd = (k.front || 0) * 0.8, r = k.width * 0.5 + 0.3, step = Math.max(0.6, r);
        for (let a = -back; a < fwd; a += step) add(d.pos.x + fx * a, d.pos.z + fz * a, r, 'dino', d);
        add(d.pos.x + fx * fwd, d.pos.z + fz * fwd, r, 'dino', d);
      }
      nd++;
    }
    this.nDino = nd;
    for (const v of this.list) for (const c of v.circles) add(c.x, c.z, c.r, 'veh', v, c);
    obs.length = n;
  }
  _put(veh) {
    const fx = Math.sin(veh.h), fz = -Math.cos(veh.h);
    for (const c of veh.circles) { c.x = veh.x + fx * c.f; c.z = veh.z + fz * c.f; }
  }
  // how far into anybody a vehicle's circles would be at a pose (metres, 0: clear of everyone by PAD), and into a thing or off the ground: 9
  _pen(veh, P, near, T, nav, lat, who) {
    const fx = Math.sin(P.h), fz = -Math.cos(P.h);
    let pen = 0;
    for (const c of veh.circles) {
      const cx = P.x + fx * c.f, cz = P.z + fz * c.f;
      for (const o of near) {
        const dx = o.x - cx, dz = o.z - cz, min = c.r + o.r + TRAFFIC.PAD, d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const q = min - Math.sqrt(d2);
        if (q > pen) { pen = q; if (who) who.kind = o.kind; }
      }
      if (T && T.blocked(cx, cz, c.r - 0.12)) { if (pen < 9) { pen = 9; if (who) who.kind = 'thing'; } }
      else if (lat && !standOk(nav, cx, cz)) pen = 9;
    }
    return pen;
  }

  // ---------------------------------------------------------------- one vehicle, one frame
  _drive(veh, dt, ctx, T, nav) {
    const K = veh.K, P = veh.plan;
    this._extend(veh);
    const seg = P[0];
    // ---- who is near it
    const dino = this.nDino > 0;
    const look = Math.max(TRAFFIC.LOOK_MIN, (veh.v * veh.v) / (2 * K.brake) + 4, dino ? TRAFFIC.DINO_AHEAD : 0), R = look + K.nose + 4;
    const near = veh.near; near.length = 0;
    for (const o of this.obs) { if (o.ref === veh) continue; const dx = o.x - veh.x, dz = o.z - veh.z; if (dx * dx + dz * dz < (R + o.r) * (R + o.r)) near.push(o); }
    // ---- what is in its way ahead: the first of each along the way it will drive, its own width and a little
    let allowed = Infinity, by = null, hit = null, hitA = 0;
    const rx = Math.cos(veh.h), rz = Math.sin(veh.h);
    let px = veh.x, pz = veh.z;
    for (let a = K.nose + 0.3; a <= look + K.nose; a += STEP) {
      if (a - K.nose - 7 > allowed) break;
      pathAt(veh, a, _a);
      const x = _a.x + rx * veh.lat, z = _a.z + rz * veh.lat;
      for (const o of near) {
        if (o.seenBy === veh) continue;
        const dx = o.x - x, dz = o.z - z, reach = K.half + o.r + (o.kind === 'veh' ? 0.2 : K.side);
        if (dx * dx + dz * dz >= reach * reach) continue;
        o.seenBy = veh;
        if (o.kind === 'dino' && a - K.nose > TRAFFIC.DINO_AHEAD) continue;
        const free = a - K.nose - K.gap[o.kind];
        if (free < allowed) { allowed = free; by = o.kind; hit = o; hitA = a; }
        // someone on foot in its way steps aside, as for her own vehicles (bike.js _people): away from its line, to the side with room
        if (o.kind === 'person' && a - K.nose < K.asideR) {
          const l = Math.hypot(x - px, z - pz) || 1, nx = -(z - pz) / l, nz = (x - px) / l;
          let sg = (o.x - x) * nx + (o.z - z) * nz >= 0 ? 1 : -1;
          if (!standOk(nav, o.x + nx * sg * 0.7, o.z + nz * sg * 0.7) && standOk(nav, o.x - nx * sg * 0.7, o.z - nz * sg * 0.7)) sg = -sg;
          o.ref.aside = { x: nx * sg * K.aside, z: nz * sg * K.aside };
          this.stats.asides++;
        }
      }
      if (T && T.blocked(x, z, K.half + 0.1)) {
        const free = a - K.nose - K.gap.thing;
        if (free < allowed) { allowed = free; by = 'thing'; hit = { x, z, r: 0.6, kind: 'thing' }; hitA = a; }
      }
      px = x; pz = z;
    }
    for (const o of near) if (o.seenBy === veh) o.seenBy = null;
    // ---- the crossing ahead, and the end of the way
    const toEnd = seg.b - veh.s;
    const nxt = P[1];
    if (nxt && nxt.join && !veh.holds.includes(nxt.join) && toEnd < (veh.v * veh.v) / (2 * K.ease) + 3) {
      // (one that stands for something else, her or a person, does not take the crossing meanwhile)
      const free = veh.wait < 3 || veh.by === 'line' || veh.by === 'end';
      if (toEnd < veh.v * 1.0 + 1.5 && free && this._mayEnter(veh, nxt.join)) { nxt.join.held++; veh.holds.push(nxt.join); }
      else if (toEnd - 0.2 < allowed) { allowed = toEnd - 0.2; by = 'line'; hit = null; }
    }
    if (!nxt) {
      // nothing planned beyond this lane: it goes on out of the world she is in (gone there), or it ends
      if (seg.lane && (seg.lane.openEnd || seg.lane.gone) && toEnd < 1) { veh.gone = 'exit'; return; }
      if (!(seg.lane && (seg.lane.openEnd || seg.lane.gone)) && toEnd - K.nose - 0.3 < allowed) { allowed = toEnd - K.nose - 0.3; by = 'end'; hit = null; }
    }
    // ---- the speed
    let target = seg.v * veh.pace;
    if (nxt) target = Math.min(target, Math.sqrt((nxt.v * veh.pace) ** 2 + 2 * K.ease * Math.max(0, toEnd)));
    if (veh.lat !== 0 || veh.passLeft > 0) target = Math.min(target, K.passV);
    const vmax = allowed <= 0.02 ? 0 : Math.sqrt(2 * K.brake * allowed);
    const was = veh.v;
    veh.v = veh.v < target ? Math.min(target, veh.v + K.accel * dt) : Math.max(target, veh.v - K.ease * dt);
    if (veh.v > vmax) veh.v = Math.max(vmax, was - TRAFFIC.EMERGENCY * dt);
    // ---- the step: not taken when it would put the vehicle into anybody (or, beside its lane, off the ground)
    let ds = veh.v * dt, dl = clamp(veh.latTo - veh.lat, -K.latV * dt, K.latV * dt);
    if (ds > 0 || dl !== 0) {
      const who = this._who; who.kind = null;
      poseAt(veh, 0, veh.lat, _pose);
      const pen0 = this._pen(veh, _pose, near, T, nav, veh.lat, null);
      const ok = (s, l) => { poseAt(veh, s, l, _pose); const p = this._pen(veh, _pose, near, T, nav, l, who); return p <= 0 || p < pen0 - 1e-4; };
      if (!ok(ds, veh.lat + dl)) {
        if (dl !== 0 && ok(0, veh.lat + dl)) ds = 0;
        else if (dl !== 0 && ok(ds, veh.lat)) dl = 0;
        else { if (ds > 1e-4) this.stats.hardStops++; ds = 0; dl = 0; if (who.kind) { by = who.kind; hit = null; } allowed = 0; }
        if (ds === 0) veh.v = 0;
      }
    }
    veh.s += ds; veh.lat += dl;
    if (Math.abs(veh.lat) < 1e-4 && veh.latTo === 0) veh.lat = 0;
    if (veh.passLeft > 0) { veh.passLeft -= ds; if (veh.passLeft <= 0) veh.latTo = 0; }
    while (P.length > 1 && veh.s > P[0].b) { const q = P.shift(); veh.s = P[0].a + (veh.s - q.b); veh.hist.unshift(q); if (veh.hist.length > 2) veh.hist.length = 2; }
    this._release(veh);
    const h0 = veh.h;
    poseAt(veh, 0, veh.lat, _pose);
    veh.x = _pose.x; veh.z = _pose.z; veh.h = _pose.h;
    this._put(veh);
    // ---- how it looks: the wheels, the crank, the lean
    veh.yawRate = dt > 0 ? wrap(veh.h - h0) / dt : 0;
    veh.wheel += ds / K.wheelR;
    veh.still = veh.v < 0.25 ? veh.still + dt : 0;
    if (veh.kind === 'bike') {
      veh.stopped = veh.still > 0.35;
      if (veh.stopped) veh.crank = 1.1;
      else if (veh.v > 0.6 && veh.v >= was - 1e-3) veh.crank += ds / (K.wheelR * FLEET.GEAR);
      veh.lean = damp(veh.lean, veh.stopped ? STOP_LEAN : clamp(Math.atan2(veh.v * veh.yawRate, 9.81) * 0.85, -0.3, 0.3), 9, dt);
    }
    // ---- waiting: the horn or the bell for her, past her after a long wait, gone when it stands for good unseen
    const waits = veh.v < 0.15 && allowed < 0.4;
    if (waits) veh.wait += dt; else if (veh.v > 0.8) { veh.wait = 0; veh.honked = false; }
    veh.by = waits ? by : null;
    if (!waits) return;
    if (by === 'hero' && veh.wait > K.honk && !veh.honked) {
      veh.honked = true;
      if (this.sound) this.sound.play(veh.kind === 'car' ? CAR.HORN : 'bike_bell', { x: veh.x, y: 0.8, z: veh.z }, {});
      this.stats[veh.kind === 'car' ? 'honks' : 'bells']++;
    }
    if ((by === 'hero' || by === 'person' || by === 'thing') && hit && veh.wait > (by === 'thing' ? TRAFFIC.THING_PASS : K.pass) && this.t - veh.passT > 3) {
      veh.passT = this.t;
      if (this._tryPass(veh, hit, nav, T)) this.stats.passes++;
    }
    if (by === 'thing' && veh.wait > TRAFFIC.THING_S && seg.lane && !veh.told) { veh.told = true; this.net.block(seg.lane, veh.s + hitA); }
  }
  // Past what stands in its way: to the side away from it where the ground and the street's things leave room all the way.
  _tryPass(veh, o, nav, T) {
    const K = veh.K, fx = Math.sin(veh.h), fz = -Math.cos(veh.h), rx = Math.cos(veh.h), rz = Math.sin(veh.h);
    const ahead = (o.x - veh.x) * fx + (o.z - veh.z) * fz, side = (o.x - veh.x) * rx + (o.z - veh.z) * rz;
    for (const sg of side >= 0 ? [-1, 1] : [1, -1]) {
      const to = veh.lat + side + sg * (K.half + o.r + 0.45);
      if (Math.abs(to) > K.passMax) continue;
      let ok = true;
      for (let a = 0.8; ok && a <= ahead + o.r + K.nose + K.tail + 1; a += 0.7) {
        pathAt(veh, a, _c);
        const x = _c.x + rx * to, z = _c.z + rz * to;
        ok = standOk(nav, x, z) && standOk(nav, x + rx * K.half, z + rz * K.half) && standOk(nav, x - rx * K.half, z - rz * K.half) && !(T && T.blocked(x, z, K.half));
      }
      if (ok) { veh.latTo = to; veh.passLeft = ahead + o.r + K.tail + 1.5; return true; }
    }
    return false;
  }

  // People who walked into a vehicle are set beside it (they make way for her and for the animals by themselves,
  // people.js _separate; a vehicle is neither).
  _people(ctx, nav) {
    const people = ctx.crowd && ctx.crowd.people;
    if (!people || !this.list.length) return;
    for (const v of this.list) {
      for (const p of people) {
        const dx = p.pos.x - v.x, dz = p.pos.z - v.z;
        if (dx * dx + dz * dz > 12) continue;
        for (const c of v.circles) {
          const ex = p.pos.x - c.x, ez = p.pos.z - c.z, min = c.r + (p.radius || 0.3) + TRAFFIC.PAD + 0.03, d = Math.hypot(ex, ez);
          if (d >= min) continue;
          const ux = d > 1e-4 ? ex / d : Math.cos(v.h), uz = d > 1e-4 ? ez / d : Math.sin(v.h);
          const x = c.x + ux * min, z = c.z + uz * min;
          if (!standOk(nav, x, z)) continue;
          p.pos.x = x; p.pos.z = z;
          if (p.next) { p.next.x = x; p.next.z = z; }
          this.stats.pushes++;
        }
      }
    }
  }

  // ---------------------------------------------------------------- they come and they go
  _spawn(kind, ctx, T) {
    const list = this.net.lanes[kind], cum = this.cum[kind], K = TRAFFIC[kind];
    if (!list.length || !cum || cum.length !== list.length) return false;
    const hx = ctx.hero.pos.x, hz = ctx.hero.pos.z, rnd = this.rng, total = cum[cum.length - 1];
    for (let tries = 0; tries < 6; tries++) {
      // a lane by its length, a place along it
      const r = rnd() * total;
      let i = 0;
      while (i < cum.length - 1 && cum[i] < r) i++;
      // (before where the ways on leave the lane: one put down past them would have no way on)
      const L = list[i];
      let hi = L.succ.length ? 0 : L.s1 - 1;
      for (const j of L.succ) if (j.to.live && j.sL - 1 > hi) hi = j.sL - 1;
      if (hi < L.s0 + 1) continue;
      const s = L.s0 + 1 + rnd() * (hi - L.s0 - 1);
      pointAt(L, s, _a);
      const x = _a.x, z = _a.z, d = Math.hypot(x - hx, z - hz);
      const far = TRAFFIC.FAR_ENTRY && d >= TRAFFIC.FAR_IN && d <= TRAFFIC.DROP - 4;
      if (!far && (d < TRAFFIC.SPAWN_MIN || d > TRAFFIC.SPAWN_MAX || (ctx.sees && ctx.sees(x, z, 3)))) continue;
      // toward her rather than away (one that drives away is gone at once)
      dirAt(L, s, _b);
      const toward = (_b.x * (hx - x) + _b.z * (hz - z)) / (d || 1);
      if (toward < (far ? 0.2 : -0.3) && rnd() < 0.9) continue;
      // free: no vehicle near, nobody there, nothing in the street
      let free = true;
      for (const o of this.obs) { const q = Math.hypot(o.x - x, o.z - z); if (q < (o.kind === 'veh' ? TRAFFIC.SPAWN_GAP : 4)) { free = false; break; } }
      if (!free || (T && T.blocked(x, z, K.half + 0.5))) continue;
      const veh = {
        id: this.nextId++, kind, K, plan: [this._laneSeg(L, s)], hist: [], s, v: L.v * 0.9, x, z, h: headingOf(_b.x, _b.z), lat: 0, latTo: 0, passLeft: 0, passT: -9,
        wheel: rnd() * 6, crank: rnd() * 6, lean: 0, yawRate: 0, colour: Math.floor(rnd() * 64), who: Math.floor(rnd() * 64), pace: 0.88 + rnd() * 0.2,
        wait: 0, by: null, honked: false, told: false, still: 0, stopped: false, holds: [], near: [], gone: null, born: this.t, far,
        circles: K.circles.map(([f, r0]) => ({ f, r: r0, x: 0, z: 0 })),
      };
      veh.bodies = veh.circles.map(body);
      poseAt(veh, 0, 0, _pose); veh.x = _pose.x; veh.z = _pose.z; veh.h = _pose.h;
      this._put(veh);
      this.list.push(veh); this._bodies = null;
      for (const c of veh.circles) this.obs.push({ x: c.x, z: c.z, r: c.r, kind: 'veh', ref: veh, c, seenBy: null });
      this.stats.spawned++; if (far) this.stats.far++;
      return true;
    }
    return false;
  }
  _remove(veh, why) {
    this._release(veh, true);
    const i = this.list.indexOf(veh);
    if (i >= 0) this.list.splice(i, 1);
    this._bodies = null;
    this.stats[why === 'exit' ? 'exits' : why === 'stuck' ? 'stuck' : 'dropped']++;
  }
  _clear() { for (const v of this.list.slice()) this._remove(v, 'drop'); }

  // The nearest car's engine, through the car's own loop (vehicles.js): no new sound.
  _engine(dt, hx, hz) {
    if (!this.sound || !TRAFFIC.ENGINE_GAIN) return;
    let best = null, bd = TRAFFIC.ENGINE_R;
    for (const v of this.list) { if (v.kind !== 'car') continue; const d = Math.hypot(v.x - hx, v.z - hz); if (d < bd) { bd = d; best = v; } }
    if (best && (!this._eng || this._eng.dead)) this._eng = this.sound.loop(CAR.ENGINE, { x: best.x, y: 0.5, z: best.z }, { gain: 0, rate: CAR.RATE[0] });
    this._engG = damp(this._engG || 0, best ? TRAFFIC.ENGINE_GAIN * (0.6 + 0.4 * clamp(best.v / 7, 0, 1)) : 0, 4, dt);
    if (this._eng) {
      if (best) { this._eng.setPos({ x: best.x, y: 0.5, z: best.z }); if (this._eng.setRate) this._eng.setRate(CAR.RATE[0] + (CAR.RATE[1] - CAR.RATE[0]) * clamp(best.v / 16, 0, 1)); }
      this._eng.setGain(this._engG);
      if (!best && this._engG < 0.01) { this._eng.stop(0.2); this._eng = null; }
    }
  }

  // ---------------------------------------------------------------- the frame (game/update.js, after the crowd)
  // ctx: { nav, level, hero, crowd, dinos, rides, sees(x, z, r), playing }
  update(dt, ctx) {
    if (!this.ready || !ctx.nav || !ctx.hero) return;
    const t0 = performance.now();
    const nav = ctx.nav, hx = ctx.hero.pos.x, hz = ctx.hero.pos.z, T = nav.things || null;
    this.ctx = ctx; this.t += dt;
    if (nav !== this.nav) { this._clear(); this.net.reset(); this.park.reset(); this.nav = nav; this.navGen = -1; }
    // (only where she is in Gamla stan, without the switch: nothing is read or made elsewhere; the ones that are
    // out drive on until they are far from her)
    const here = this.all || !this.where || this.where(hx, hz);
    if (!here && !this.list.length) { this._engine(dt, hx, hz); this.fleet.draw(this.list); return; }   // (the engine's sound fades out)
    this._blocks(hx, hz);
    if (this.net.dirty || stamp(nav) !== this.navGen || Math.hypot(hx - this.rx, hz - this.rz) > TRAFFIC.REBUILD_M) this._rebuild(nav, hx, hz);
    const t1 = performance.now();
    // the people in the vehicles: posed and baked one a frame, once the crowd's figures are loaded (fleet.js)
    if (this.baking) { if (this.baking.next().done) this.baking = null; }
    else if (!this.baked) { const A = this.o.people && this.o.people(); if (A) { this.baked = true; this.baking = this.fleet.bakeSteps(A, this.park.posers); } }
    const t2 = performance.now();
    this._gather(ctx);
    // gone: too far, out of the world she is in, or standing for good where she does not see it
    for (const v of this.list.slice()) {
      const d = Math.hypot(v.x - hx, v.z - hz);
      if (d > TRAFFIC.DROP) this._remove(v, 'drop');
      else if (v.gone) this._remove(v, v.gone);
      else if (v.wait > TRAFFIC.STUCK_S && ((v.wait > TRAFFIC.STUCK_FAR_S && d > TRAFFIC.STUCK_FAR_M) || !(ctx.sees && ctx.sees(v.x, v.z, 3)))) { this.stats.stuckBy[v.by || 'none'] = (this.stats.stuckBy[v.by || 'none'] || 0) + 1; this._remove(v, 'stuck'); }
    }
    // new ones
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = TRAFFIC.SPAWN_EVERY;
      let cars = 0, bikes = 0;
      for (const v of this.list) if (v.kind === 'car') cars++; else bikes++;
      if (here && cars < TRAFFIC.CARS) this._spawn('car', ctx, T);
      if (here && bikes < TRAFFIC.BIKES) this._spawn('bike', ctx, T);
    }
    if (!this._who) this._who = { kind: null };
    for (const v of this.list) {
      this._drive(v, dt, ctx, T, nav);
      // (the others see it where it is now)
      for (const o of this.obs) if (o.ref === v && o.c) { o.x = o.c.x; o.z = o.c.z; }
    }
    this._people(ctx, nav);
    this._engine(dt, hx, hz);
    const t3 = performance.now();
    this.park.update(dt, { nav, hero: ctx.hero, sees: ctx.sees, level: ctx.level, rng: this.rng, busy: (x, z, r) => this._busy(x, z, r) }, this.net);
    const t4 = performance.now();
    this.fleet.draw(this.list);
    // what it cost, by part (docs/innerstad-trafik.md Kostnaden)
    const t5 = performance.now(), ms = t5 - t0, S = this.stats, P = S.parts, M = S.partsMax;
    S.ms += ms; S.frames++; S.vehFrames += this.list.length; if (ms > S.msMax) S.msMax = ms;
    P.net += t1 - t0; P.bake += t2 - t1; P.drive += t3 - t2; P.park += t4 - t3; P.draw += t5 - t4;
    if (t1 - t0 > M.net) M.net = t1 - t0; if (t2 - t1 > M.bake) M.bake = t2 - t1; if (t3 - t2 > M.drive) M.drive = t3 - t2; if (t4 - t3 > M.park) M.park = t4 - t3; if (t5 - t4 > M.draw) M.draw = t5 - t4;
    if (this.onFrame) this.onFrame(this, ctx);
  }
  // Is a place taken: a lane's own ground, a vehicle, somebody standing there (for the parked vehicles, park.js)?
  _busy(x, z, r) {
    for (const o of this.obs) if (Math.hypot(o.x - x, o.z - z) < o.r + r + 0.6) return true;
    for (const kind of ['car', 'bike']) for (const L of this.net.lanes[kind]) {
      const m = r + TRAFFIC[kind].half + 0.25;
      if (x < L.x0 - m || x > L.x1 + m || z < L.z0 - m || z > L.z1 + m) continue;
      for (let i = Math.floor(L.s0 / L.h); i <= Math.ceil(L.s1 / L.h) && i < L.n; i++) { const dx = L.px[i] - x, dz = L.pz[i] - z; if (dx * dx + dz * dz < m * m) return true; }
      for (const j of L.succ) for (let i = 0; i < j.n; i++) { const dx = j.px[i] - x, dz = j.pz[i] - z; if (dx * dx + dz * dz < m * m) return true; }
    }
    return false;
  }

  // What she, and the vehicle she rides, is pushed out of (game/update.js: with the animals' and the people's bodies).
  bodies() {
    if (!this._bodies) { this._bodies = []; for (const v of this.list) for (const b of v.bodies) this._bodies.push(b); }
    return this._bodies;
  }
  // What a dinosaur does not walk into (dinos.js _move, ctx.ride): every vehicle's circles, and her own vehicle's (extra).
  shell(extra) {
    const out = this._shell;
    out.length = 0;
    for (const v of this.list) for (const c of v.circles) out.push(c);
    if (extra) for (const c of extra) out.push(c);
    return out.length ? out : null;
  }

  // ---------------------------------------------------------------- for the tests (game/hooks.js __game.trafik())
  state() {
    const r2 = (x) => Math.round(x * 100) / 100, S = this.stats;
    let cars = 0, bikes = 0;
    for (const v of this.list) if (v.kind === 'car') cars++; else bikes++;
    return {
      ready: this.ready, all: this.all, caps: { car: TRAFFIC.CARS, bike: TRAFFIC.BIKES }, count: { car: cars, bike: bikes },
      net: { ...this.net.stats, ms: r2(this.net.stats.ms), gen: this.net.gen, blocks: [...this.net.blocks.keys()], loading: this.loading.size, index: !!this.index },
      vehicles: this.list.map((v) => {
        const q = v.plan[0], j = q.join;
        return {
          id: v.id, kind: v.kind, x: r2(v.x), z: r2(v.z), h: r2(((v.h / DEG) % 360 + 360) % 360), v: r2(v.v), lat: r2(v.lat), wait: r2(v.wait), by: v.by, stopped: !!v.stopped,
          edge: q.lane ? q.lane.e.id : null, dir: q.lane ? q.lane.dir : 0, name: q.lane ? q.lane.e.name || null : null,
          join: j ? { from: j.from.e.id, fromDir: j.from.dir, to: j.to.e.id, toDir: j.to.dir, round: j.round } : null, far: !!v.far, age: r2(this.t - v.born),
        };
      }),
      park: this.park ? this.park.state() : null,
      baked: this.fleet.stats.baked, bakeMs: r2(this.fleet.stats.bakeMs), riders: { car: this.fleet.riders.car.length, bike: this.fleet.riders.bike.length },
      draw: { calls: this.fleet.calls(), tris: this.fleet.tris },
      stats: {
        ...S, ms: S.frames ? +(S.ms / S.frames).toFixed(4) : 0, msMax: r2(S.msMax), rebuildMs: r2(S.rebuildMs), rebuildMax: r2(S.rebuildMax),
        // (a frame's mean by part, ms, and the worst frame of each; vehicles: their mean number)
        parts: Object.fromEntries(Object.entries(S.parts).map(([k, v]) => [k, S.frames ? +(v / S.frames).toFixed(4) : 0])),
        partsMax: Object.fromEntries(Object.entries(S.partsMax).map(([k, v]) => [k, r2(v)])), vehicles: S.frames ? r2(S.vehFrames / S.frames) : 0,
      },
    };
  }
}
