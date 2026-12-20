// The missions' people who follow her (docs/uppdrag.md 8, docs/uppdrag-bygge.md):
// the five in Pharmarium, the child in Mårten Trotzigs gränd, the six up
// the cellar stairs of Den Gyldene Freden. people.js's Crowd has the people
// on the street; this adds what missions.js calls on the crowd, without
// changing people.js:
//
//   extendCrowd(crowd, { hide, log })   // once, after new Crowd(...)
//   crowd.scripted(variants, at, { pose, name }) -> [Follower]
//   p.place(x, z, headingRad)  p.stay(pose)  p.escort(hero)  p.board(x, z, done)
//   crowd.releaseScripted(list)         // Spela igen: their models go
//
// Moved here from web/tests/uppdrag-rig.js (ScriptedCrowd, Follower), where
// it was only a stand-in for the tests; the rig now imports it from here.
//
// A follower walks her own path (a point every 0.5 m), 2 m behind her and
// 1.1 m behind the one before, alternately 0.8 m to each side. When its
// place is round a corner it walks her path itself, from the nearest point
// of it it can see to the furthest one ahead (a follower that steered
// straight at its place stuck on a corner for good, Kim 2026-11-21: "gör den
// lite enklare"). 30 m behind her and out of the camera's view, or stuck for
// 3 s: it is put on her path behind her, out of view. A hunting
// dinosaur within 4 m, or a bite within 6 m: it runs through the nearest
// door (2.5 m in) and crouches ('lost') until she is within 8 m with no
// hunter within 10 m of her, or until nothing has hunted within 15 m of
// her or them for 4 s and she is within 35 m. Boarding: it walks to the plank or the
// helicopter's door and fades out in 0.5 s.
//
// They are not in crowd.people (that list is people.js's Person, with its
// own think and steer), so the director's pack_run and alley_scream never
// pick them. Their clips are people.js's, timeScale from the ground speeds
// in people/clips.json, as Person.animate.

import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BITS } from './nav.js';
import { solid, standOk } from './obstacles.js';
import { rideAs } from './terrain.js';
import { clamp, damp, dist2, headingOf, wrap, yawOfHeading } from './util.js';

const P2 = (x, z) => ({ x, z });
export const FOLLOW = {
  BACK: 2.0, SIDE: 0.8, GAP: 1.1,
  BOARD_WALK: 1.5,            // m/s down the gangway and over the pontoon onto the boat
  CATCH_FAR: 30, STUCK_T: 3,  // m behind her out of view, s without getting nearer: put on her path behind her
  FLEE_HUNT: 4, FLEE_ATTACK: 6, BACK_NEAR: 8, BACK_CLEAR: 10,
  QUIET_T: 4, QUIET_NEAR: 35,  // s without a hunter near her or them, m from her: they come out by themselves
  JOG_FROM: 2.4,            // m/s: jog above this (the walk clip tops out near 2.2 x its ground speed)
  REFUGE_R: 40,
  RADIUS: 0.28, APART: 0.06,   // m: a follower's circle, and the gap two of them keep
};

export function extendCrowd(crowd, { hide = null, log = null } = {}) {
  if (!crowd || crowd.scripted) return crowd;
  const F = {
    list: [],
    trail: [],
    hide,
    log: log || (() => {}),
    group: new THREE.Group(),
    clips: {},
  };
  F.group.name = 'followers';
  crowd.scene.add(F.group);
  for (const sex of ['f', 'm']) { const c = {}; for (const a of crowd.assets.clips[sex]) c[a.name] = a; F.clips[sex] = c; }
  crowd._follow = F;
  crowd.followers = F.list;

  crowd.scripted = function (variants, at, opts = {}) {
    return variants.map((v, i) => {
      const V = crowd.assets.variants[v] || Object.values(crowd.assets.variants)[0];
      const p = new Follower(crowd, F, V, opts.name || v);
      p.place(at.x + (i % 3) * 0.7, at.z + Math.floor(i / 3) * 0.7, crowd.rng() * Math.PI * 2);
      p.stay(opts.pose);
      F.list.push(p);
      return p;
    });
  };
  crowd.releaseScripted = function (list) {
    for (const p of list || F.list.slice()) {
      if (!p || !p.model) continue;
      const i = F.list.indexOf(p);
      if (i >= 0) F.list.splice(i, 1);
      F.group.remove(p.model);
    }
  };
  // the point `back` metres behind her along her path
  crowd.along = function (back) {
    const T = F.trail;
    let acc = 0;
    for (let i = T.length - 1; i > 0; i--) {
      const a = T[i], b = T[i - 1];
      const l = dist2(a.x, a.z, b.x, b.z);
      if (acc + l >= back) { const f = (back - acc) / l; return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, hx: a.x - b.x, hz: a.z - b.z }; }
      acc += l;
    }
    const a = T[0];
    return a ? { x: a.x, z: a.z, hx: 0, hz: -1 } : null;
  };
  // her path from the nearest point of it a follower at (x, z) can see to
  // the furthest one ahead of that it can also see (null: none in sight)
  crowd.crumb = function (x, z, nav) {
    const T = F.trail;
    let i0 = -1, bd = 36;
    for (let i = T.length - 1; i >= 0; i--) { const d = (T[i].x - x) ** 2 + (T[i].z - z) ** 2; if (d < bd) { bd = d; i0 = i; } }
    if (i0 < 0 || !nav.gridLos(x, z, T[i0].x, T[i0].z, BITS.hero)) return null;
    let j = i0;
    for (let k = i0 + 1; k < Math.min(T.length, i0 + 40); k++) { if (nav.gridLos(x, z, T[k].x, T[k].z, BITS.hero)) j = k; else break; }
    return T[j];
  };
  // a point on her path at least `back` m behind her that the camera cannot
  // see (null: none in the last 100 m)
  crowd.hiddenBehind = function (back) {
    for (let b = back; b < 90; b += 3) {
      const q = crowd.along(b);
      if (!q) return null;
      if (!F.inView(q.x, q.z)) return q;
    }
    return null;
  };
  const _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sp = new THREE.Sphere(new THREE.Vector3(), 1.0);
  F.inView = (x, z) => { if (!F.cam) return false; _sp.center.set(x, 0.9, z); return _fr.intersectsSphere(_sp); };
  const update = crowd.update.bind(crowd);
  crowd.update = function (dt, ctx) {
    update(dt, ctx);
    const h = ctx.hero;
    if (!h || !F.list.length) return;
    F.cam = ctx.camera || null;
    if (F.cam) { F.cam.updateMatrixWorld(); _fr.setFromProjectionMatrix(_pv.multiplyMatrices(F.cam.projectionMatrix, F.cam.matrixWorldInverse)); }
    const T = F.trail, last = T[T.length - 1];
    if (!last || dist2(last.x, last.z, h.pos.x, h.pos.z) > 0.5) { T.push(P2(h.pos.x, h.pos.z)); if (T.length > 200) T.shift(); }
    if (last && dist2(last.x, last.z, h.pos.x, h.pos.z) > 6) { F.trail.length = 0; F.trail.push(P2(h.pos.x, h.pos.z)); }   // teleported
    const c2 = { ...ctx, nav: ctx.nav || crowd.nav, dinos: ctx.dinos || [] };
    let k = 0;
    for (const p of F.list) { p.update(dt, c2, p.state === 'escort' ? k : 0); if (p.state === 'escort') k++; }
    separate(F.list, crowd, c2);
  };
  const state = crowd.state.bind(crowd);
  crowd.state = function () {
    const s = state();
    s.followers = F.list.map((p) => ({ id: p.id, name: p.name, state: p.state, x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), clip: p.clip, ts: +p.ts.toFixed(2) }));
    return s;
  };
  return crowd;
}

// The followers that walk (not the ones a scene has put somewhere) keep out of each other, of her,
// of the people in the street and of the dinosaurs' bodies, as the crowd does (people.js
// _separate): two followers share the step, everyone else stands and the follower goes round.
// A step that would leave the hero's cells is not taken.
const _sp = { x: 0, z: 0 };
function separate(list, crowd, ctx) {
  const nav = ctx.nav, R = FOLLOW.RADIUS;
  const walks = (p) => (p.state === 'escort' || p.state === 'lost' || p.state === 'walkto') && p.model.visible;
  const move = (p, dx, dz) => {
    _sp.x = p.pos.x + dx; _sp.z = p.pos.z + dz;
    if (nav) { nav.collide(_sp, R); solid(nav, _sp, R, p.pos.x, p.pos.z); if (standOk(nav, p.pos.x, p.pos.z) && !standOk(nav, _sp.x, _sp.z)) return; }
    p.pos.x = _sp.x; p.pos.z = _sp.z; p._apply();
  };
  let others = null;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!walks(a)) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b.model.visible || b.state === 'aboard' || b.state === 'boarding') continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, min = R * 2 + FOLLOW.APART, d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2), ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0, push = min - d;
      if (walks(b)) { move(a, -ux * push * 0.5, -uz * push * 0.5); move(b, ux * push * 0.5, uz * push * 0.5); }
      else move(a, -ux * push, -uz * push);
    }
    if (!others) { others = (crowd.bodies ? crowd.bodies() : []).slice(); if (ctx.hero && !ctx.hero.dead) others.push(ctx.hero); for (const d of ctx.dinos || []) if (!d.dead && !d.removed) others.push(d); }
    for (const o of others) {
      if (Math.abs(o.pos.x - a.pos.x) > 4 || Math.abs(o.pos.z - a.pos.z) > 4) continue;
      let q = null;
      if (o.bodyPush) q = o.bodyPush(o.pos.x, o.pos.z, a.pos.x, a.pos.z, R);
      else { const dx = a.pos.x - o.pos.x, dz = a.pos.z - o.pos.z, min = R + (o.radius || 0.35), d = Math.hypot(dx, dz); if (d < min) q = d > 1e-4 ? { x: dx / d * (min - d), z: dz / d * (min - d) } : { x: min, z: 0 }; }
      if (q) move(a, q.x, q.z);
    }
  }
}

const STEER_PAD = 14;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function smallField(nav, bit, seed, ax, az, pad) {
  const sj = seed % nav.w, si = (seed - sj) / nav.w;
  const aj = clamp(nav.col(ax), 0, nav.w - 1), ai = clamp(nav.row(az), 0, nav.h - 1);
  const p = Math.ceil(pad / nav.cell);
  const j0 = Math.max(0, Math.min(sj, aj) - p), j1 = Math.min(nav.w - 1, Math.max(sj, aj) + p);
  const i0 = Math.max(0, Math.min(si, ai) - p), i1 = Math.min(nav.h - 1, Math.max(si, ai) + p);
  const W = j1 - j0 + 1, H = i1 - i0 + 1, m = nav.mask, NW = nav.w;
  const dist = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  const s0 = (si - i0) * W + (sj - j0);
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
function stepDown(nav, f, bit, x, z, look = 16) {
  let k = nav.index(x, z);
  if (k < 0 || f.at(k) < 0) { k = nav.nearestOk(x, z, bit, 1.5); if (k < 0 || f.at(k) < 0) return null; return { x: nav.cx(k), z: nav.cz(k) }; }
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
  return { x: nav.cx(best), z: nav.cz(best) };
}

let fid = 1;
export class Follower {
  constructor(crowd, F, V, name) {
    this.id = 1000 + fid++;
    this.name = name;
    this.crowd = crowd;
    this.F = F;
    this.child = V.role === 'child';
    this.kind = this.child ? 'child' : V.role === 'elderly' ? 'elderly' : 'follower';
    this.sex = V.sex;
    this.kit = crowd.kits ? crowd.kits[V.sex] : null;
    this.scale = V.scale || 1;
    this.fleeSpeed = this.child ? 4.0 : 4.8;
    this.model = skClone(V.gltf.scene);
    this.model.scale.setScalar(this.scale);
    this.model.name = 'follower_' + name;
    rideAs(this.model);   // on the hills a person rides as one piece above the knees (terrain.js)
    this.model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    F.group.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.act = {};
    for (const n of ['idle', 'walk', 'jog', 'crouch']) {
      const c = F.clips[V.sex][n];
      if (!c) continue;
      const a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); this.act[n] = a;
    }
    this.w = { idle: 1, walk: 0, jog: 0, crouch: 0 };
    this.pos = new THREE.Vector3();
    this.heading = 0; this.speed = 0; this.ts = 1; this.clip = 'idle';
    this.state = 'stay'; this.pose = 'stand';
    this.farT = 0; this.waiting = false; this.fade = 1;
  }
  place(x, z, h = 0) { this.pos.set(x, 0, z); this.heading = h; this.model.visible = true; this.fade = 1; this.boardTo = null; this.speed = 0; this._apply(); }
  stay(pose) { this.state = 'stay'; if (pose) this.pose = pose; this.boardTo = null; }
  escort(hero) { this.hero = hero; this.state = 'escort'; this.pose = 'stand'; this.waiting = false; this.farT = 0; this.stuckT = 0; }
  // aboard: to (x, z) over the nav, then along `way` if given ({x, z, y} each,
  // off the nav: the gangway, the pontoon, the deck) and gone at its end
  board(x, z, done, way = null) { this.state = 'boarding'; this.boardTo = { x, z, done, way, i: -1 }; }
  // walk to (x, z) at a walk and stand there (story.js: Mormor on the pier); done() when there
  walkTo(x, z, done = null, speed = 1.0) { this.state = 'walkto'; this.walkGoal = { x, z, done, speed }; this.boardTo = null; }

  update(dt, ctx, slot) {
    const { hero, dinos, nav } = ctx;
    const F = this.F;
    let tx = null, tz = null, want = 0, crouch = this.pose === 'crouch', free = false;
    if (this.state === 'aboard') { this.model.visible = false; return; }
    if (this.state === 'boarding') {
      const b = this.boardTo, d = dist2(this.pos.x, this.pos.z, b.x, b.z);
      if (b.i < 0 && d > 0.6) { tx = b.x; tz = b.z; want = 2.2; }
      else if (b.way && b.i < b.way.length) {
        if (b.i < 0) b.i = 0;
        free = true;
        let w = b.way[b.i], dw = dist2(this.pos.x, this.pos.z, w.x, w.z);
        if (dw < 0.3 && b.i < b.way.length) { b.i++; w = b.way[b.i]; if (w) dw = dist2(this.pos.x, this.pos.z, w.x, w.z); }
        if (w) {
          // the height from the last point's to this one's over the leg (down the gangway)
          const pv = b.i > 0 ? b.way[b.i - 1] : { x: b.x, z: b.z, y: 0 };
          const leg = dist2(pv.x, pv.z, w.x, w.z) || 1;
          this.pos.y = (pv.y || 0) + ((w.y || 0) - (pv.y || 0)) * clamp(1 - dw / leg, 0, 1);
          tx = w.x; tz = w.z; want = FOLLOW.BOARD_WALK;
        }
      } else { this.fade -= dt / 0.5; if (this.fade <= 0) { this.state = 'aboard'; this.model.visible = false; if (b.done) b.done(); return; } }
      crouch = false;
    } else if (this.state === 'walkto') {
      const g = this.walkGoal;
      if (dist2(this.pos.x, this.pos.z, g.x, g.z) > 0.3) { tx = g.x; tz = g.z; want = g.speed; }
      else { this.state = 'stay'; this.pose = 'stand'; const f = g.done; g.done = null; if (f) f(this); }
      crouch = false;
    } else if (this.state === 'escort' || this.state === 'lost') {
      let hunt = false, clear = true, quiet = true;
      for (const d of dinos) {
        if (d.dead || d.removed) continue;
        const dd = dist2(d.pos.x, d.pos.z, this.pos.x, this.pos.z);
        const hunting = d.state === 'chase' || d.state === 'charge' || d.state === 'windup' || d.state === 'breach';
        if ((hunting && dd < FOLLOW.FLEE_HUNT) || (d.attackT >= 0 && dd < FOLLOW.FLEE_ATTACK)) hunt = true;
        const dh = dist2(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z);
        if (hunting && dh < FOLLOW.BACK_CLEAR) clear = false;
        if (hunting && (dh < 15 || dd < 15)) quiet = false;
      }
      this.quietT = quiet ? (this.quietT || 0) + dt : 0;
      if (this.state === 'escort' && hunt) { this.state = 'lost'; this.refuge = this._refuge(); F.log({ type: 'people', name: 'lost', who: this.name }); }
      if (this.state === 'lost') {
        const hd = dist2(hero.pos.x, hero.pos.z, this.pos.x, this.pos.z);
        // back to her when she comes for them and nothing hunts round her, or
        // by themselves when it has been quiet for a while and she is not far
        // (rättaren 2026-10-29: under a siege they stayed crouched for good)
        if ((hd < FOLLOW.BACK_NEAR && clear) || (this.quietT > FOLLOW.QUIET_T && hd < FOLLOW.QUIET_NEAR)) { this.state = 'escort'; this.waiting = false; this.farT = 0; F.log({ type: 'people', name: 'found', who: this.name }); }
        else if (this.refuge) { const d = dist2(this.pos.x, this.pos.z, this.refuge.x, this.refuge.z); if (d > 0.5) { tx = this.refuge.x; tz = this.refuge.z; want = this.fleeSpeed; } else crouch = true; }
        else crouch = true;
      }
      if (this.state === 'escort') {
        const hd = dist2(hero.pos.x, hero.pos.z, this.pos.x, this.pos.z);
        const back = FOLLOW.BACK + slot * FOLLOW.GAP;
        // stuck: far from its place and hardly moving for STUCK_T s
        if (hd > back + 4 && this.speed < 0.35) this.stuckT = (this.stuckT || 0) + dt; else this.stuckT = 0;
        if ((hd > FOLLOW.CATCH_FAR && !F.inView(this.pos.x, this.pos.z)) || this.stuckT > FOLLOW.STUCK_T) {
          const q = this.crowd.hiddenBehind(back + 2);
          // only nearer her, never further back down the street
          if (q && dist2(q.x, q.z, hero.pos.x, hero.pos.z) < hd - 2 && (!nav || nav.ok(q.x, q.z, BITS.hero))) { this.pos.set(q.x, 0, q.z); this._f = null; F.log({ type: 'people', name: 'caught_up', who: this.name, d: +hd.toFixed(1) }); }
          this.stuckT = 0;
        }
        const q = this.crowd.along(back);
        if (q) {
          const l = Math.hypot(q.hx, q.hz) || 1, side = (slot % 2 ? 1 : -1) * FOLLOW.SIDE;
          tx = q.x + (-q.hz / l) * side; tz = q.z + (q.hx / l) * side;
          // its place beside her path must be on her side of the walls: through a doorway or along
          // a house the place 0.8 m to the side lay across the wall, and the follower walked there
          // and stood outside (the genomspel's mission 2 at Storkyrkoskolan's door); then the
          // other side, else her path itself
          if (nav && !nav.gridLos(q.x, q.z, tx, tz, BITS.hero)) {
            const ox = q.x - (-q.hz / l) * side, oz = q.z - (q.hx / l) * side;
            if (nav.gridLos(q.x, q.z, ox, oz, BITS.hero)) { tx = ox; tz = oz; } else { tx = q.x; tz = q.z; }
          }
          const d = dist2(this.pos.x, this.pos.z, tx, tz);
          want = d < 0.4 ? 0 : Math.min(this.fleeSpeed, 1.2 + d * 1.6);
          // its place round a corner: her own path instead of a straight line
          if (want > 0 && nav && d > 3 && !nav.gridLos(this.pos.x, this.pos.z, tx, tz, BITS.hero)) {
            const c = this.crowd.crumb(this.pos.x, this.pos.z, nav);
            if (c) { tx = c.x; tz = c.z; this._crumb = true; } else this._crumb = false;
          } else this._crumb = false;
        }
        crouch = !!(F.hide && F.hide.crouch);
      }
    }
    let vx = 0, vz = 0;
    if (tx != null && want > 0 && nav && !this._crumb && !free) {
      // round walls and through doors: a small field when the way is not straight
      const st = this._steer(nav, tx, tz, ctx.t ?? 0);
      if (st) { tx = st.x; tz = st.z; }
    }
    if (tx != null && want > 0) {
      const dx = tx - this.pos.x, dz = tz - this.pos.z, l = Math.hypot(dx, dz) || 1;
      vx = dx / l * want; vz = dz / l * want;
      this.heading = this.heading + wrap(headingOf(dx, dz) - this.heading) * Math.min(1, dt * 10);
    }
    const ox = this.pos.x, oz = this.pos.z;
    const p = { x: ox + vx * dt, z: oz + vz * dt };
    if (nav && (vx || vz) && !free) {
      nav.collide(p, 0.28);
      solid(nav, p, 0.28, ox, oz);   // the things in the street (obstacles.js)
      // off the hero's cells: slide along one axis (as people.js Person.move), else stay
      if (!standOk(nav, p.x, p.z) && standOk(nav, ox, oz)) {
        if (standOk(nav, p.x, oz)) p.z = oz;
        else if (standOk(nav, ox, p.z)) p.x = ox;
        else { p.x = ox; p.z = oz; }
      }
    }
    this.pos.x = p.x; this.pos.z = p.z;
    this.speed = damp(this.speed, Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-4), 10, dt);
    // clips by speed; the jog only from JOG_FROM, so it is never a slow hop (docs/studs.md)
    const tgt = crouch && this.speed < 0.5 ? 'crouch' : this.speed > (this.clip === 'jog' ? FOLLOW.JOG_FROM - 0.5 : FOLLOW.JOG_FROM) ? 'jog' : this.speed > 0.25 ? 'walk' : 'idle';
    this.clip = tgt;
    for (const n in this.w) { this.w[n] = damp(this.w[n], n === tgt ? 1 : 0, 8, dt); if (this.act[n]) this.act[n].setEffectiveWeight(this.w[n]); }
    const g = this.kit && this.kit.ground ? this.kit.ground : { walk: 1.14, jog: 3.9 };
    if (this.act.walk) this.act.walk.timeScale = clamp(this.speed / ((g.walk || 1.14) * this.scale), 0.3, 2.2);
    if (this.act.jog) this.act.jog.timeScale = clamp(this.speed / ((g.jog || 3.9) * this.scale), 0.5, 1.8);
    this.ts = tgt === 'walk' ? this.act.walk.timeScale : tgt === 'jog' ? this.act.jog.timeScale : 1;
    this.mixer.update(dt);
    this._apply();
  }
  // The point to walk at towards (tx, tz): the target itself in straight
  // grid sight, else down a breadth-first field over the hero's cells in a
  // window STEER_PAD round both (kept while the target stays within 1.5 m
  // of where it was, renewed at most every 0.4 s). Null: walk straight.
  _steer(nav, tx, tz, t) {
    const bit = BITS.hero;
    if (nav.gridLos(this.pos.x, this.pos.z, tx, tz, bit)) { this._f = null; return null; }
    let F = this._f;
    if (!F || dist2(F.tx, F.tz, tx, tz) > 1.5 || (F.gen !== (nav.gen ?? 0)) || (!F.f && t - F.t > 0.4)) {
      if (F && t - F.t < 0.4 && F.gen === (nav.gen ?? 0)) { /* keep the old one a little longer */ }
      else {
        const seed = nav.okIdx && nav.okIdx(nav.index(tx, tz), bit) ? nav.index(tx, tz) : nav.nearestOk(tx, tz, bit, 2);
        F = this._f = { tx, tz, t, gen: nav.gen ?? 0, f: seed >= 0 ? smallField(nav, bit, seed, this.pos.x, this.pos.z, STEER_PAD) : null };
      }
    }
    if (!F || !F.f) return null;
    return stepDown(nav, F.f, bit, this.pos.x, this.pos.z);
  }
  _refuge() {
    const L = this.crowd.level;
    let best = null, bd = FOLLOW.REFUGE_R;
    for (const it of L.interiors || []) {
      const [a, b] = it.door, n = it.inward;
      const x = (a[0] + b[0]) / 2 + n[0] * 2.5, z = (a[1] + b[1]) / 2 + n[1] * 2.5;
      const d = dist2(x, z, this.pos.x, this.pos.z);
      if (d < bd) { bd = d; best = P2(x, z); }
    }
    return best;
  }
  _apply() {
    this.model.position.copy(this.pos);
    this.model.rotation.set(0, yawOfHeading(this.heading), 0);
    this.model.scale.setScalar(this.scale * (this.state === 'boarding' ? Math.max(0.01, this.fade) : 1));
  }
}
