// The toy blaster (Kim 2026-11-21: "gör så att man skjuter nerfguns istället och dinosarna vänder sig om
// och springer bort för evigt när dom blir skjutna"). No one dies and nothing bleeds:
//
// - Darts: a foam dart flies in a soft arc from the blaster's muzzle (Muzzle on hand_r) to the target, or to
//   the wall or the street ahead, bounces off what it hits, falls, lies a few seconds and is gone.
// - extendFlee(Dino, env): a dinosaur hit by enough darts (a raptor one, a triceratops one, T. rex two) is
//   startled, turns and runs away from her, and once it is far enough off or out of the camera's sight it
//   leaves the game for good (env.remove, back to main.js's pool as a body; that animal never comes back).
//   Until then it counts as `dead` for everything that asks (the director's counts, the missions' bosses, the
//   lock-on): out of the fight, but on its feet and running. ?vapen=pistol keeps the old pistol and death.
//
//   const darts = new Darts(scene)
//   darts.fire(from, to, { target, onHit(dino), onLand(pos) })   from, to: Vector3; target: a Dino or null
//   darts.update(dt); darts.clear(); darts.warm(renderer, camera)
//   extendFlee(Dino, { on, remove(d), inView(x, z, r), log })      after breakin.js extendDino

import * as THREE from 'three';
import { clamp, damp, dist2, headingOf, turnToward, wrap } from './util.js';

export const FOAM = {
  HITS: { raptor: 1, trike: 1, trex: 2 },   // darts before it gives up (trike 2 and T. rex 3 until Kim 2026-11-22)
  LEADER: 2,                                // the flock leader (missions' nine)
  SPEED: 24,                                // m/s along the line
  GRAV: 9.8, ARC_MAX: 1.4,                  // the arc's height: g T^2 / 8, at most this
  REACH: 26,                                // m: a miss without a wall nearer falls to the street this far ahead
  LIE: 5, SHRINK: 0.6,                      // s on the ground, s to vanish
  HEAR: 14,                                 // m: the pfft is heard this far (the pistol carried 40 m)
  FLINCH: 0.35,                             // s a hit that is not enough stops it
  STARTLE: 0.55, HOP: { raptor: 0.35, trike: 0.22, trex: 0.12 },
  FLEE_D: 55, FLEE_RUN: 1.15,               // m to the point it runs for, times its run speed
  GONE_FAR: 30, GONE_MIN: 2.5, GONE_MAX: 14, GONE_HARD: 28,   // m and s: when it leaves the game
};

// ---------------------------------------------------------------- the darts
const N = 28;
const UP = new THREE.Vector3(0, 1, 0);

export class Darts {
  constructor(scene) {
    this.scene = scene;
    // foam body, blue; rubber tip, orange; larger than life (16 cm, twice as thick) so it reads at 15 m
    const body = new THREE.CylinderGeometry(0.026, 0.026, 0.13, 10, 1);
    body.translate(0, -0.018, 0);
    const tip = new THREE.CylinderGeometry(0.018, 0.029, 0.036, 10, 1);
    tip.translate(0, 0.065, 0);
    const foam = new THREE.MeshStandardMaterial({ color: 0x2a7cff, roughness: 0.85 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.55 });
    this.list = [];
    for (let i = 0; i < N; i++) {
      const g = new THREE.Group();
      const a = new THREE.Mesh(body, foam), b = new THREE.Mesh(tip, rubber);
      a.castShadow = b.castShadow = true;
      g.add(a, b);
      g.visible = false;
      g.name = 'dart';
      scene.add(g);
      this.list.push({ g, state: 'free', from: new THREE.Vector3(), to: new THREE.Vector3(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), s: 0, T: 0, h: 0, t: 0, target: null, opts: null, spin: 0, bounces: 0 });
    }
    this.next = 0;
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3();
  }

  _take() {
    let best = null;
    for (let i = 0; i < N; i++) {
      const d = this.list[(this.next + i) % N];
      if (d.state === 'free') { best = d; this.next = (this.next + i + 1) % N; break; }
    }
    // all in use: the oldest one lying on the ground
    if (!best) best = this.list.filter((d) => d.state === 'lie').sort((a, b) => b.t - a.t)[0] || this.list[this.next++ % N];
    return best;
  }

  fire(from, to, opts = {}) {
    const d = this._take();
    d.from.copy(from); d.to.copy(to); d.pos.copy(from);
    d.target = opts.target || null; d.opts = opts;
    const L = from.distanceTo(to);
    d.T = Math.max(0.08, L / FOAM.SPEED); d.s = 0;
    d.h = Math.min(FOAM.ARC_MAX, FOAM.GRAV * d.T * d.T / 8);
    d.state = 'fly'; d.t = 0; d.bounces = 0; d.spin = 0;
    d.g.visible = true; d.g.scale.setScalar(1);
    this._orient(d, this._v.subVectors(to, from));
    return d;
  }

  _orient(d, dir) {
    if (dir.lengthSq() < 1e-8) return;
    d.g.quaternion.setFromUnitVectors(UP, dir.normalize());
  }

  _end(d, out) {
    if (d.target && !d.target.removed) return d.target.chest(out);
    return out.copy(d.to);
  }

  update(dt) {
    const v = this._v, w = this._w;
    for (const d of this.list) {
      if (d.state === 'free') continue;
      d.t += dt;
      if (d.state === 'fly') {
        d.s = Math.min(1, d.s + dt / d.T);
        const end = this._end(d, w);
        const prev = v.copy(d.pos);
        d.pos.lerpVectors(d.from, end, d.s);
        d.pos.y += 4 * d.h * d.s * (1 - d.s);
        d.g.position.copy(d.pos);
        this._orient(d, prev.subVectors(d.pos, prev));
        if (d.s >= 1) {
          const back = v.subVectors(d.from, d.pos).setY(0);
          const bl = back.length() || 1;
          back.multiplyScalar(1 / bl);
          const o = d.opts || {};
          if (d.target) {
            if (o.onHit) o.onHit(d.target, d.pos);
            // bounces off the animal: back toward her and up, a little to the side
            d.vel.set(back.x * 2.2 + back.z * (Math.random() - 0.5) * 2, 2.4, back.z * 2.2 - back.x * (Math.random() - 0.5) * 2);
          } else {
            if (o.onLand) o.onLand(d.pos, o.normal || null);
            const n = o.normal;
            if (n) d.vel.set(n.x * 2.0 + back.x * 0.4, 1.4, n.z * 2.0 + back.z * 0.4);
            else d.vel.set(-back.x * 1.5, 1.6, -back.z * 1.5);   // on the street: skips on a little
          }
          d.state = 'bounce'; d.spin = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 8);
        }
      } else if (d.state === 'bounce') {
        d.vel.y -= FOAM.GRAV * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y <= 0.02) {
          d.pos.y = 0.02;
          if (d.vel.y < -1.4 && d.bounces < 2) { d.vel.y *= -0.32; d.vel.x *= 0.5; d.vel.z *= 0.5; d.bounces++; }
          else {
            // lies on its side on the stones
            d.state = 'lie'; d.t = 0;
            const yaw = Math.atan2(d.vel.x, d.vel.z) + (Math.random() - 0.5);
            d.g.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, yaw, 0, 'YXZ'));
            d.pos.y = 0.018;
          }
        } else {
          d.g.rotateX(d.spin * dt);
        }
        d.g.position.copy(d.pos);
      } else if (d.state === 'lie') {
        if (d.t > FOAM.LIE) {
          const k = clamp(1 - (d.t - FOAM.LIE) / FOAM.SHRINK, 0, 1);
          d.g.scale.setScalar(Math.max(0.001, k));
          if (k <= 0) { d.state = 'free'; d.g.visible = false; d.target = null; d.opts = null; }
        }
      }
    }
  }

  clear() { for (const d of this.list) { d.state = 'free'; d.g.visible = false; d.target = null; d.opts = null; } }

  // compile the two materials (and the hills' variant, terrain.js sweep) before play
  warm(renderer, camera) {
    const d = this.list[0], dir = camera.getWorldDirection(this._v);
    d.g.position.copy(camera.position).addScaledVector(dir, 2);
    d.g.visible = true;
    renderer.compile(this.scene, camera);
    d.g.visible = false;
  }

  state() { return this.list.filter((d) => d.state !== 'free').map((d) => ({ s: d.state, x: +d.pos.x.toFixed(2), y: +d.pos.y.toFixed(2), z: +d.pos.z.toFixed(2) })); }
}

// ---------------------------------------------------------------- running away for good
export function extendFlee(Dino, env) {
  const P = Dino.prototype;
  if (P._fleeExtended) return env;
  P._fleeExtended = true;
  const orig = { hit: P.hit, update: P.update, spawn: P.spawn };

  P.spawn = function (x, z, t) {
    this.fled = null; this.gone = false; this.foamHits = 0; this.flinchUntil = 0;
    return orig.spawn.call(this, x, z, t);
  };

  // from: {x, z} where the dart came from (her)
  P.hit = function (t, sound, from) {
    if (!env.on) return orig.hit.call(this, t, sound, from);
    if (this.dead) return false;
    this.foamHits = (this.foamHits || 0) + 1;
    const need = this.leader ? FOAM.LEADER : (FOAM.HITS[this.type] || 1);
    this.hp = Math.max(0, need - this.foamHits);
    this.flash = 0.5;
    if (this.foamHits < need) {
      // not enough yet: it flinches, squawks and comes on
      this.flinchUntil = t + FOAM.FLINCH;
      if (this.state === 'wander' || this.state === 'idle') { this.state = 'chase'; this.lastSeen = t; }
      if (t - (this.lastHurtSnd ?? -1) > 0.3) { sound.play(this.snd.call, this.headPos(), { gain: 0.9 }); this.lastHurtSnd = t; }
      return false;
    }
    // enough: surprised, it turns and runs away out of the game
    const hx = from ? from.x : this.pos.x - Math.sin(this.heading), hz = from ? from.z : this.pos.z + Math.cos(this.heading);
    this.dead = true; this.deadAt = t;
    this.state = 'flee'; this.attackT = -1; this.search = null; this.trail = null; this._seedCache = null; this.goal = null;
    this.br = null; this.scr = null; this.rm = null; this.dv = null; this.breaching = null;
    const ax = this.pos.x - hx, az = this.pos.z - hz, L = Math.hypot(ax, az) || 1;
    this.fled = { since: t, phase: 'startle', ux: ax / L, uz: az / L, tx: null, tz: null, hx, hz, called: false };
    sound.play(this.snd.spot, this.headPos(), { gain: 0.85 });
    return true;
  };

  P.update = function (dt, ctx) {
    if (this.fled && !this.removed) { fleeStep(this, dt, ctx, env); return; }
    if (!this.dead && this.flinchUntil && ctx.t < this.flinchUntil && this.attackT < 0) {
      this.flash = Math.max(0, this.flash - dt * 6);
      for (const m of this.mats) m.emissive.setRGB(this.flash * 0.45, this.flash * 0.3, this.flash * 0.06);
      this._anim(dt, 0, ctx, 'idle');
      return;
    }
    return orig.update.call(this, dt, ctx);
  };
  return env;
}

// A reachable point FLEE_D away from her, within 70 deg of straight away, on this walker's own part of
// the grid; straight away when there is none.
function pickAway(d, nav, F) {
  const comp = nav.comp && nav.comp[d.bit], here = nav.nearestOk(d.pos.x, d.pos.z, d.bit, 3);
  const a0 = Math.atan2(F.ux, -F.uz);
  for (let i = 0; i < 16; i++) {
    const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.16;
    const k = nav.nearestOk(d.pos.x + Math.sin(a) * FOAM.FLEE_D, d.pos.z - Math.cos(a) * FOAM.FLEE_D, d.bit, 6);
    if (k >= 0 && (!comp || here < 0 || comp[k] === comp[here])) { F.tx = nav.cx(k); F.tz = nav.cz(k); return; }
  }
  F.tx = d.pos.x + F.ux * FOAM.FLEE_D; F.tz = d.pos.z + F.uz * FOAM.FLEE_D;
}

function fleeStep(d, dt, ctx, env) {
  const F = d.fled, t = ctx.t, R = d.rules, nav = ctx.nav;
  d.flash = Math.max(0, d.flash - dt * 4);
  for (const m of d.mats) m.emissive.setRGB(d.flash * 0.45, d.flash * 0.3, d.flash * 0.06);
  const away = Math.atan2(F.ux, -F.uz);
  if (F.phase === 'startle') {
    // a jump of surprise on the spot while it swings round
    const k = clamp((t - F.since) / FOAM.STARTLE, 0, 1);
    d.heading = turnToward(d.heading, away, Math.max(R.turn * 1.6, 5) * dt);
    d._anim(dt, 0, ctx, 'idle');
    d._place();
    d.model.position.y = (FOAM.HOP[d.type] || 0.2) * Math.sin(Math.PI * Math.min(1, k * 1.6));
    if (k >= 1) { F.phase = 'run'; d.model.position.y = 0; pickAway(d, nav, F); }
    return;
  }
  if (!F.called && t - F.since > 1.3) { F.called = true; ctx.sound.play(d.snd.call, d.headPos(), { gain: 0.8 }); }
  // keep running away from where she is now, a new point each time it gets there
  let st = d._toward(ctx, F.tx, F.tz);
  if (!st || st.d < 3) {
    const ax = d.pos.x - ctx.hero.pos.x, az = d.pos.z - ctx.hero.pos.z, L = Math.hypot(ax, az) || 1;
    F.ux = ax / L; F.uz = az / L; pickAway(d, nav, F); d.trail = null; d._seedCache = null;
    st = d._toward(ctx, F.tx, F.tz);
  }
  const moveH = st ? headingOf(st.x - d.pos.x, st.z - d.pos.z) : headingOf(F.ux, F.uz);
  d.heading = turnToward(d.heading, moveH, R.turn * 1.3 * dt);
  const align = clamp(Math.cos(wrap(moveH - d.heading)), 0.15, 1);
  const v = R.run * FOAM.FLEE_RUN * align;
  const px = d.pos.x, pz = d.pos.z;
  d._move(dt, ctx, Math.sin(d.heading) * v, -Math.cos(d.heading) * v);
  const real = dist2(px, pz, d.pos.x, d.pos.z) / Math.max(dt, 1e-4);
  d.realV = damp(d.realV || 0, real, 12, dt);
  d._unstick(dt, ctx, v);
  d._anim(dt, d.realV, ctx, d.realV < 0.4 * R.run ? 'walk' : 'run');
  // out of the game: far enough off and out of sight, or seen for too long
  const age = t - F.since, far = dist2(d.pos.x, d.pos.z, ctx.hero.pos.x, ctx.hero.pos.z);
  const seen = env.inView ? env.inView(d.pos.x, d.pos.z, 2.5) : false;
  if (age > FOAM.GONE_HARD || (age > FOAM.GONE_MIN && !seen && (far > FOAM.GONE_FAR || age > FOAM.GONE_MAX))) {
    d.gone = true; d.fled = null;
    if (ctx.log) ctx.log({ type: 'game', name: 'dino_gone', id: d.id, dino: d.type, after: +age.toFixed(1), d: +far.toFixed(0) });
    if (env.remove) env.remove(d);
  }
}
