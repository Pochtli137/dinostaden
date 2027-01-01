// Vehicles to take, wherever she is (docs/innerstad-trafik.md): a few bicycles, and where cars drive a car now
// and then, stand parked near her. They are the hero's own classes (bike.js Bike, vehicles.js Car) with no home:
// E, the tap and the touch button take them exactly as the bicycle at the shop and the car at Slussplan, and
// they stand where she leaves them. A rule puts them out, out of her sight, where the data says vehicles stand
// (bicycle parking and car parking out of OpenStreetMap) and along the kerbs of streets that carry cars; one
// that is far from her and unseen is moved to a new place near her.
//
// Nothing here knows a place: the parking points, the lanes and the nav decide.

import { BIKE, Bike } from '../bike.js';
import { CAR, Car } from '../vehicles.js';
import { BITS } from '../nav.js';
import { DEG, dist2, headingOf } from '../util.js';
import { dirAt, pointAt } from './net.js';

export const PARK = {
  BIKES: 3,             // bicycles standing near her
  CARS: 1,              // cars standing near her, where a street with cars is near
  NEAR: 14, FAR: 70,    // metres from her that a vehicle is put out
  MOVE: 115,            // metres from her at which an unseen one is moved nearer (one she has used: USED_MOVE)
  USED_MOVE: 150,
  APART: 7,             // metres between two of them, at least
  EVERY: 1.0,           // seconds between the rule's looks
  BIKE_KERB: [2.3, 2.9, 3.5, 4.1],   // metres to the right of a car lane that a bicycle is stood, first that fits
  CAR_KERB: [2.4, 2.8, 3.2, 3.6],    // and a car, along the lane
  // what a standing one takes of the street, as circles along its length [metres ahead of its middle, radius]: none of
  // them may reach into what those who drive a lane look at (traffic.js _busy), or the traffic would stop for it
  BIKE_CIRCLES: [[0.6, 0.35], [0, 0.35], [-0.6, 0.35]],
  CAR_CIRCLES: [[1.05, 0.8], [0, 0.8], [-1.05, 0.8]],
  BIKE_TURN: 72,        // degrees from the lane's way that a kerbside bicycle stands, front wheel toward the street
  CAR_COLOURS: [0x2f5f9e, 0x2f7f3c, 0xb3261e, 0xe8e4da],
};

const away = (v) => ({ x: v.pos.x, z: v.pos.z, heading: v.heading, slot: null });
// (on: where the rule has put it; the hero's own look at the area's name, and here the vehicle has no area)
export class TakeBike extends Bike {
  constructor(o, n) { super({ ...o, cfg: { ...BIKE, SHOP_SLOTS: null, OWNER: 'trafik:cykel' + n, LOG: 'bike' } }); this.live = false; this.colour = n; this.taken = true; this.n = n; }
  home() { return away(this); }
  get on() { return this.ready && this.live; }
  _fit(h) { if (h && h.fixedSeat) { this._fitFor = h; this.seat = 0; this.parts.saddle.position.copy(this.saddle0); return; } super._fit(h, arguments[1]); }
}
export class TakeCar extends Car {
  constructor(o, n) { super(o); this.C = { ...CAR, HOME_BACK: 0, OWNER: 'trafik:bil' + n, COLOURS: PARK.CAR_COLOURS }; this.live = false; this.colour = n; this.taken = true; this.n = n; }
  home() { return away(this); }
  get on() { return this.ready && this.live; }
}

// A model's scene for one vehicle: the geometry shared, the materials its own (each has its own paint).
function copyOf(scene) {
  const c = scene.clone(true), own = new Map();
  c.traverse((o) => {
    if (!o.isMesh) return;
    if (!own.has(o.material)) { const m = o.material.clone(); m.userData = {}; own.set(o.material, m); }
    o.material = own.get(o.material);
  });
  return c;
}

export class Park {
  // env: the hero's vehicles' own (game/boot.js rideEnv); models: { car, bike } scenes; garage: W.rides
  constructor({ scene, sound, log, env, models, envTex }) {
    this.o = { scene, sound, log, env }; this.models = models; this.envTex = envTex;
    this.list = [];
    this.t = 0;
    this.stats = { placed: 0, moved: 0, none: 0, bySource: { parking: 0, kerb: 0, wall: 0 } };
  }
  async _make(Cls, n, file) {
    const v = new Cls(this.o, n);
    await v.load({ loadAsync: async () => ({ scene: copyOf(this.models[file]) }) }, this.envTex);
    return v;
  }
  // bikes, cars: how many to take (none without ?trafik=1, traffic.js); poseBike: cyclists are drawn at all
  async load(garage, { bikes = PARK.BIKES, cars = PARK.CARS, poseBike = true } = {}) {
    for (let i = 0; i < bikes; i++) this.list.push(await this._make(TakeBike, i, 'bike'));
    for (let i = 0; i < cars; i++) this.list.push(await this._make(TakeCar, i, 'car'));
    // the figures in the traffic are posed on two more, which never stand in the street (fleet.js)
    this.posers = { bike: poseBike ? await this._make(TakeBike, 90, 'bike') : null, car: await this._make(TakeCar, 90, 'car') };
    if (garage) for (const v of this.list) if (v.ready) garage.list.push(v);
    return this;
  }
  _hide(v) {
    if (v._ownBox != null && v._T) { v._T.remove(v._ownBox); v._ownBox = null; v._ownKey = null; }
    v.live = false;
    if (v.root) v.root.visible = false;
    if (v._hidePrompt) v._hidePrompt();
  }
  reset() { for (const v of this.list) if (!v.riding) this._hide(v); }

  // A place for a bicycle or a car near (hx, hz): { x, z, heading, source } or null.
  _spot(v, ctx, net) {
    const { nav, hero, sees, level } = ctx, car = v instanceof TakeCar, hx = hero.pos.x, hz = hero.pos.z;
    const ok = (x, z) => nav.ok(x, z, BITS.hero);
    const free = (x, z, heading) => {
      const d = dist2(x, z, hx, hz);
      if (d < PARK.NEAR || d > PARK.FAR || (sees && sees(x, z, 2))) return false;
      if (level && level.interiorAt && level.interiorAt(x, z)) return false;
      for (const o of this.list) if (o !== v && o.live && dist2(o.pos.x, o.pos.z, x, z) < PARK.APART) return false;
      // (a lane's own ground, a moving vehicle, someone standing there: its whole length clear of them)
      if (ctx.busy) { const ax = Math.sin(heading), az = -Math.cos(heading); for (const [f, r] of car ? PARK.CAR_CIRCLES : PARK.BIKE_CIRCLES) if (ctx.busy(x + ax * f, z + az * f, r)) return false; }
      if (car) return v._fits(nav, x, z, heading);
      const fx = Math.sin(heading), fz = -Math.cos(heading);
      if (!ok(x, z) || !ok(x + fx * 0.8, z + fz * 0.8) || !ok(x - fx * 0.8, z - fz * 0.8)) return false;
      return !(nav.things && nav.things.blocked(x, z, 0.7));
    };
    // the way the nearest lane runs at a point (a parked vehicle stands along or across its street): heading or null
    const lanes = net.lanes.car.concat(net.lanes.bike), p = { x: 0, z: 0 }, d = { x: 0, z: 0 };
    const wayAt = (x, z) => {
      let best = null, bd = 40;
      for (const L of lanes) {
        if (x < L.x0 - bd || x > L.x1 + bd || z < L.z0 - bd || z > L.z1 + bd) continue;
        for (let s = L.s0; s <= L.s1; s += 3) { pointAt(L, s, p); const q = dist2(p.x, p.z, x, z); if (q < bd) { bd = q; dirAt(L, s, d); best = headingOf(d.x, d.z); } }
      }
      return best;
    };
    const rnd = ctx.rng;
    // 1: where the data says vehicles stand
    const kind = car ? 'parking' : 'bicycle_parking';
    const pts = net.parking().filter((q) => q.kind === kind && Math.abs(q.p[0] - hx) < PARK.FAR && Math.abs(q.p[1] - hz) < PARK.FAR);
    for (let tries = 0; tries < 6 && pts.length; tries++) {
      const q = pts[Math.floor(rnd() * pts.length)];
      let x = q.p[0] + (rnd() - 0.5) * (car ? 0 : 1.6), z = q.p[1] + (rnd() - 0.5) * (car ? 0 : 1.6);
      if (!ok(x, z)) { const k = nav.nearestOk(x, z, BITS.hero, car ? 4 : 3); if (k < 0) continue; x = nav.cx(k); z = nav.cz(k); }
      const way = wayAt(x, z);
      if (way == null && car) continue;
      const heading = car ? way : (way == null ? rnd() * Math.PI * 2 : way + PARK.BIKE_TURN * DEG);
      if (free(x, z, heading)) return { x, z, heading, source: 'parking' };
    }
    // 2: along the kerb of a street that carries cars
    const cl = net.lanes.car;
    for (let tries = 0; tries < 10 && cl.length; tries++) {
      const L = cl[Math.floor(rnd() * cl.length)], s = L.s0 + rnd() * (L.s1 - L.s0);
      pointAt(L, s, p); dirAt(L, s, d);
      if (dist2(p.x, p.z, hx, hz) > PARK.FAR + 4) continue;
      const way = headingOf(d.x, d.z);
      for (const off of car ? PARK.CAR_KERB : PARK.BIKE_KERB) {
        const x = p.x - d.z * off, z = p.z + d.x * off;
        const heading = car ? way : way - PARK.BIKE_TURN * DEG;     // (the front wheel toward the street, which is to its left)
        if (free(x, z, heading)) return { x, z, heading, source: 'kerb' };
      }
    }
    // 3 (a bicycle): against the wall of a street where bicycles may go, as they stand in the alleys
    if (!car) {
      const near = [];
      for (const e of net.edges.values()) if (e.bike && e.lay >= 0 && e.x1 > hx - PARK.FAR && e.x0 < hx + PARK.FAR && e.z1 > hz - PARK.FAR && e.z0 < hz + PARK.FAR) near.push(e);
      for (let tries = 0; tries < 8 && near.length; tries++) {
        const e = near[Math.floor(rnd() * near.length)], i = Math.floor(rnd() * (e.xs.length - 1)), t = rnd();
        const ex = e.xs[i + 1] - e.xs[i], ez = e.zs[i + 1] - e.zs[i], l = Math.hypot(ex, ez);
        if (l < 0.5) continue;
        const sg = rnd() < 0.5 ? 1 : -1, nx = (-ez / l) * sg, nz = (ex / l) * sg, x0 = e.xs[i] + ex * t, z0 = e.zs[i] + ez * t;
        if (!ok(x0, z0)) continue;
        // out from the street's line to where the ground ends, and a little back from there
        let k = 0;
        while (k < 28 && ok(x0 + nx * (k + 1) * 0.25, z0 + nz * (k + 1) * 0.25)) k++;
        if (k >= 28 || k < 4) continue;
        const x = x0 + nx * (k * 0.25 - 0.3), z = z0 + nz * (k * 0.25 - 0.3), heading = headingOf(ex, ez) + (rnd() < 0.5 ? Math.PI : 0);
        if (free(x, z, heading)) return { x, z, heading, source: 'wall' };
      }
    }
    return null;
  }

  // ctx: { nav, hero, sees, level, rng, busy(x, z, r) }
  update(dt, ctx, net) {
    this.t += dt;
    if (this.t < PARK.EVERY) return;
    this.t = 0;
    const h = ctx.hero;
    if (!h) return;
    for (const v of this.list) {
      if (!v.ready || v.riding || v.k > 0) { if (v.riding) v.taken = true; continue; }
      const d = dist2(v.pos.x, v.pos.z, h.pos.x, h.pos.z);
      const gone = !v.live || (d > (v.taken ? PARK.USED_MOVE : PARK.MOVE) && !(ctx.sees && ctx.sees(v.pos.x, v.pos.z, 2)));
      if (!gone) continue;
      // (a car only where cars drive: no street with cars near her, no car)
      const s = this._spot(v, ctx, net);
      if (!s) { this.stats.none++; if (v.live && d > PARK.USED_MOVE + 40) this._hide(v); continue; }
      if (v.live) { this.stats.moved++; v.colour++; }
      this._hide(v);
      v.park({ x: s.x, z: s.z, heading: s.heading, slot: null }, true);
      v.live = true; v.taken = false; v.source = s.source;
      this.stats.placed++; this.stats.bySource[s.source]++;
      return;       // (one a look: the checks are not free)
    }
  }
  state() {
    const r2 = (x) => Math.round(x * 100) / 100;
    return { ...this.stats, list: this.list.map((v) => ({ kind: v.C.KIND || 'bike', live: v.live, x: r2(v.pos.x), z: r2(v.pos.z), heading: r2(v.heading / DEG), riding: v.riding, taken: v.taken, source: v.source || null, offer: v.ready ? v.offer() : null })) };
  }
}
