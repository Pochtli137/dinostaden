// The toy blaster and the pistol (?vapen=pistol): the lock-on, the shot, the
// dart's hit, the muzzle kept out of the walls, and the laser sight.

import * as THREE from 'three';
import { DEG, clamp, dist2, headingOf, wrap } from '../util.js';
import { FOAM } from '../foam.js';
import { A, BLASTER, G, NET, W, log, rng, tmpA, tmpB, tmpC } from './state.js';
import { camera, scene } from './render.js';
import { R } from './camera/re4.js';

// Nearest live dinosaur within +-20 deg ahead (or touching her, then within
// +-90 deg: nothing behind her locks, judge SP-8) in clear sight from her.
// shoot() draws the tracer from the muzzle only when that line is clear too,
// otherwise from her shoulder, so no tracer crosses a facade (SP-7).
// The muzzle, pulled back along hero -> muzzle when the hand is inside a
// facade (standing in a house corner), so sight tests and the tracer start
// where the shot can actually leave from.
function safeMuzzle(v, hero = W.hero) {
  hero.muzzleWorld(v);
  const dx = v.x - hero.pos.x, dz = v.z - hero.pos.z, l = Math.hypot(dx, dz);
  if (l < 1e-3) return v;
  const hit = A.level.nav.ray(hero.pos.x, hero.pos.z, dx / l, dz / l, l);
  if (hit) { const t = Math.max(0, hit.t - 0.05); v.x = hero.pos.x + (dx / l) * t; v.z = hero.pos.z + (dz / l) * t; }
  return v;
}

export function findTarget() {
  if (A.region.weapons === false) return null;
  let best = null, bd = Infinity;
  for (const d of W.dinos) {
    if (d.dead) continue;
    const dd = dist2(W.hero.pos.x, W.hero.pos.z, d.pos.x, d.pos.z);
    if (dd > 40) continue;
    const ang = Math.abs(wrap(headingOf(d.pos.x - W.hero.pos.x, d.pos.z - W.hero.pos.z) - G.camHeading));
    // at biting distance (dinos.js stops the body at front + 0.85 m)
    const touching = dd <= Math.max(d.radius + 0.6, d.kind.front + 1.25) && ang <= 90 * DEG;
    if (ang > 20 * DEG && !touching) continue;
    if (!A.level.nav.los(W.hero.pos.x, W.hero.pos.z, d.pos.x, d.pos.z)) continue;
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

export function shoot() {
  if (BLASTER) return shootFoam();
  const muzzle = safeMuzzle(tmpA).clone();
  const feet = { x: W.hero.pos.x, y: 0, z: W.hero.pos.z };
  W.sound.play('pistol_shot', muzzle);
  W.sound.play('shell_casing', feet, { delay: 0.3 + rng() * 0.3 });
  W.hero.fire(G.t);
  // Heard 40 m away through walls, and it gives a hiding hero away for
  // 1.5 s (dinos.js, hide.js). The people do not hear it as danger (Kim
  // 2026-10-29: "människorna ska inte bli rädda när man skjuter").
  for (const d of W.dinos) d.hear(G.t, W.hero.pos.x, W.hero.pos.z, W.sound, A.hide);
  A.director.note({ type: 'shot' });
  if (A.missions) A.missions.note({ type: 'shot', x: W.hero.pos.x, z: W.hero.pos.z });
  const tgt = G.target;
  if (tgt) {
    const to = tgt.chest(tmpB).clone();
    const from = A.level.nav.los(muzzle.x, muzzle.z, to.x, to.z) ? muzzle : new THREE.Vector3(W.hero.pos.x, 1.35, W.hero.pos.z);
    W.fx.shot(from, to);
    const n = new THREE.Vector3(W.hero.pos.x - to.x, 0, W.hero.pos.z - to.z).normalize();
    W.fx.burst(to, n, 'blood', 8);
    W.sound.play('bullet_hit_dino', to);
    const killed = tgt.hit(G.t, W.sound);
    log({ type: 'game', name: 'shot', target: tgt.id, hp: tgt.hp });
    if (killed) {
      log({ type: 'game', name: 'dino_killed', id: tgt.id, dino: tgt.type });
      if (tgt.zone !== undefined) G.zoneDead.add(tgt.zone);
      A.director.note({ type: 'kill', dino: tgt, d: dist2(tgt.pos.x, tgt.pos.z, W.hero.pos.x, W.hero.pos.z) });
      if (A.missions) A.missions.note({ type: 'kill', dino: tgt });
    }
  } else {
    const dx = Math.sin(G.camHeading), dz = -Math.cos(G.camHeading);
    const hit = A.level.nav.ray(W.hero.pos.x, W.hero.pos.z, dx, dz, 60);
    if (hit) {
      const to = new THREE.Vector3(hit.x + hit.nx * 0.03, muzzle.y, hit.z + hit.nz * 0.03);
      W.fx.shot(muzzle, to);
      W.fx.burst(to, { x: hit.nx, z: hit.nz }, 'spark', 10);
      W.fx.burst(to, { x: hit.nx, z: hit.nz }, 'dust', 6);
      W.sound.play('bullet_hit_wall', to);
      if (rng() < 0.5) W.sound.play('ricochet', to, { delay: 0.02 });
      log({ type: 'game', name: 'shot', target: null, wall: true });
    } else {
      W.fx.shot(muzzle, new THREE.Vector3(muzzle.x + dx * 60, muzzle.y, muzzle.z + dz * 60));
      log({ type: 'game', name: 'shot', target: null });
    }
  }
}

// The toy blaster: a soft pfft, heard only close by (the pistol carried 40 m), and a foam dart in an
// arc to the locked target, or to the wall or the street ahead. The hit counts when the dart gets there.
function shootFoam() {
  const s = foamShot(W.hero, G.target, G.camHeading);
  if (NET.shot) NET.shot(0, s);
}
// A foam shot by a child: the player here, or in multiplayer another child's figure on the host
// (multi.js; o.seat, and o.hide: her shot does not give the host's hiding place away), or on a
// guest's device her own shot as it looks and sounds (o.show: the host decides what it hit).
// Returns what was shot, for the other devices: { a: from, b: to, id: the target's or null, n: the wall's normal }.
export function foamShot(hero, tgt, heading, o = {}) {
  const muzzle = safeMuzzle(tmpA, hero).clone();
  W.sound.play('foam_pfft', muzzle);
  hero.fire(G.t);
  if (!o.show) {
    for (const d of W.dinos) if (dist2(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z) < FOAM.HEAR) d.hear(G.t, hero.pos.x, hero.pos.z, W.sound, o.hide || A.hide);
    A.director.note({ type: 'shot' });
    if (A.missions) A.missions.note({ type: 'shot', x: hero.pos.x, z: hero.pos.z });
  }
  const from = { x: hero.pos.x, z: hero.pos.z };
  const who = o.seat ? { seat: o.seat } : null;
  if (tgt) {
    const to = tgt.chest(tmpB).clone();
    const start = A.level.nav.los(muzzle.x, muzzle.z, to.x, to.z) ? muzzle : new THREE.Vector3(hero.pos.x, 1.35, hero.pos.z);
    W.darts.fire(start, to, { target: tgt, onHit: o.show ? (d, p) => W.sound.play('foam_hit', { x: p.x, y: p.y, z: p.z }) : (d, p) => foamHit(d, p, from, who) });
    if (!o.show) log({ type: 'game', name: 'shot', target: tgt.id, foam: true, ...who });
    return { a: start, b: to, id: tgt.id, n: null };
  }
  const dx = Math.sin(heading), dz = -Math.cos(heading);
  const hit = A.level.nav.ray(hero.pos.x, hero.pos.z, dx, dz, FOAM.REACH);
  const thud = (p) => W.sound.play('foam_wall', { x: p.x, y: p.y, z: p.z });
  let to;
  if (hit) {
    to = new THREE.Vector3(hit.x + hit.nx * 0.05, muzzle.y * 0.9, hit.z + hit.nz * 0.05);
    W.darts.fire(muzzle, to, { normal: { x: hit.nx, z: hit.nz }, onLand: thud });
  } else {
    to = new THREE.Vector3(muzzle.x + dx * FOAM.REACH, 0.02, muzzle.z + dz * FOAM.REACH);
    W.darts.fire(muzzle, to, { onLand: thud });
  }
  if (!o.show) log({ type: 'game', name: 'shot', target: null, wall: !!hit, foam: true, ...who });
  return { a: muzzle, b: to, id: null, n: hit ? [hit.nx, hit.nz] : null };
}

// A dart on an animal: a soft thwack; enough of them and it turns and runs off for good (foam.js).
function foamHit(d, p, from, who = null) {
  if (d.dead || d.removed || G.phase === 'title') return;
  W.sound.play('foam_hit', { x: p.x, y: p.y, z: p.z });
  const off = d.hit(G.t, W.sound, from);
  log({ type: 'game', name: 'foam_hit', id: d.id, dino: d.type, left: d.hp, ...who });
  if (!off) return;
  log({ type: 'game', name: 'dino_scared_off', id: d.id, dino: d.type, ...who });
  if (d.zone !== undefined) G.zoneDead.add(d.zone);
  A.director.note({ type: 'scared_off', dino: d, d: dist2(d.pos.x, d.pos.z, W.hero.pos.x, W.hero.pos.z) });
  if (A.missions) A.missions.note({ type: 'scared_off', dino: d });
}

// Laser sight while aiming: a red dot where the shot goes (the lock-on's
// chest, or where the middle of the view meets a wall or the street) and
// a faint beam from the muzzle. In the scene from the start, so aiming
// never compiles a program.
export const laser = (() => {
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false, fog: false }));
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -50, 0, 0, -50.1, 0], 3));
  const beam = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, fog: false }));
  for (const o of [dot, beam]) { o.frustumCulled = false; o.userData.cameraIgnore = true; o.position.set(0, 0, 0); scene.add(o); }
  dot.position.y = -50;
  return { dot, beam };
})();
export function updateLaser() {
  const on = W.hero && G.phase === 'play' && !W.hero.dead && R.aimK > 0.6;
  const { dot, beam } = laser;
  if (!on) { if (dot.position.y > -40) { dot.position.set(0, -50, 0); beam.geometry.attributes.position.array.fill(-50); beam.geometry.attributes.position.needsUpdate = true; } return; }
  const to = tmpC;
  if (G.target) G.target.chest(to);
  else {
    const p = camera.position, dir = camera.getWorldDirection(tmpB);
    const hl = Math.hypot(dir.x, dir.z) || 1e-4;
    let t = 40;
    const w = A.level.nav.ray(p.x, p.z, dir.x / hl, dir.z / hl, 40);
    if (w) t = Math.max(0.2, w.t - 0.03);
    // the street, when the view meets it first
    if (dir.y < -1e-3) t = Math.min(t, (p.y - 0.02) / (-dir.y / hl));
    to.set(p.x + (dir.x / hl) * t, p.y + (dir.y / hl) * t, p.z + (dir.z / hl) * t);
  }
  dot.position.copy(to);
  // the same size on screen near and far (about 5 px at 720 rows)
  dot.scale.setScalar(clamp(to.distanceTo(camera.position) * 0.12, 0.3, 6));
  const m = safeMuzzle(tmpA);
  const a = beam.geometry.attributes.position.array;
  a[0] = m.x; a[1] = m.y; a[2] = m.z; a[3] = to.x; a[4] = to.y; a[5] = to.z;
  beam.geometry.attributes.position.needsUpdate = true;
}
