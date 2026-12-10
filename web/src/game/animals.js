// The dinosaurs in play: the pool of bodies, the island's spawn zones and the
// distance fields toward her that they hunt by.

import { Dino, freshDinoId } from '../dinos.js';
import { DIR } from '../director.js';
import { dist2 } from '../util.js';
import { A, G, NET, W, dinoPool, kinds, log, params, rng } from './state.js';
import { scene } from './render.js';
import { inView } from './camera/common.js';

// ---------------------------------------------------------------- dinosaurs: the pool
// Every dinosaur after the first round's comes from a pool of bodies per
// type (a new Dino per arrival leaked a bone texture each, judge SP-6/D8).
// The director (arrivals), the missions and the spawn zones near her on
// the island (activateZones) all take from it; removeDino gives one back.
export function spawnDino(type, x, z, opts = {}) {
  const k = kinds[type]; if (!k) return null;
  let d = dinoPool.find((o) => o.type === type);
  if (d) { dinoPool.splice(dinoPool.indexOf(d), 1); d.id = freshDinoId(); } else { d = new Dino(k, rng); scene.add(d.model); }
  d.spawnIndex = undefined;          // a reused body is no longer the level's animal
  d.zone = undefined; d.mission = false;
  d.removed = false; d.model.visible = true;
  d.spawn(x, z, G.t); d.home = [x, z]; d.arrival = !!opts.arrival; d.spawnedAt = G.t;
  if (opts.leader) d.makeLeader(G.t);
  if (opts.boss) d.boss = true;      // after spawn: extendDino clears boss in spawn()
  W.dinos.push(d);
  return d;
}
export function removeDino(d) {
  d.removed = true; d.model.visible = false;
  const i = W.dinos.indexOf(d); if (i >= 0) W.dinos.splice(i, 1);
  if (d.zone !== undefined) { G.zoneLive.delete(d.zone); d.zone = undefined; }
  dinoPool.push(d);
}

// The director's caps (docs/regi.md, "Taket", "Färre" and "Hälften fler"): 6 within 120 m of her and
// 8 alive in all since Kim 2026-12-06 ("50% fler dinosar"; 4 and 5 from 2026-11-22).
// ?tak=n sets the near cap for measuring (the total follows at n + 6).
export function applyDirectorCap() {
  const n = parseInt(params.get('tak') || '', 10);
  if (n > 0) { DIR.CAP_NEAR = n; DIR.CAP_TOTAL = n + 6; }
}

// The island's spawn zones (city.json spawn.dino_zones, 30 over the
// island): a zone within 120 m of her, more than 30 m away and out of sight
// gets its animal once a second while there is room under the director's
// near cap (three places are kept for its arrivals, so the zones fill to three near her: two until
// 2026-12-06, when the caps went up by half; and none wakes while a
// mission's scene has the stage: its groups need the room). An animal that is more
// than 160 m from her and not hunting goes back to the pool, and its zone
// can wake again. A zone whose animal she shot stays empty for the round
// (Försök igen keeps it so, Spela igen wakes them all).
const ZONE = { R: 120, MIN: 30, FAR: 160, EVERY: 1, KEEP: 3 };
export function activateZones() {
  if (!A.level.data.city || !A.level.spawnsNear || G.phase !== 'play') return;
  const siege = !!(A.director && A.director.overrideO && A.director.overrideO.siege);
  if (G.t < (G.zoneT || 0)) return;
  G.zoneT = G.t + ZONE.EVERY;
  const hx = W.hero.pos.x, hz = W.hero.pos.z;
  // far and calm: back to the pool
  for (const d of W.dinos.slice()) {
    if (d.zone === undefined || d.dead || d.boss || d.leader) continue;
    const hunting = d.state === 'chase' || d.state === 'windup' || d.state === 'charge' || d.state === 'search' || d.state === 'breach';
    if (!hunting && dist2(d.pos.x, d.pos.z, hx, hz) > ZONE.FAR && !inView(d.pos.x, d.pos.z, 3) && !othersSee(d.pos.x, d.pos.z)) removeDino(d);
  }
  const zones = A.level.data.spawn.dino_zones || [];
  let near = 0, alive = 0;
  for (const d of W.dinos) { if (d.dead || d.removed) continue; alive++; if (dist2(d.pos.x, d.pos.z, hx, hz) <= DIR.CAP_R) near++; }
  for (let i = 0; i < zones.length; i++) {
    if (siege || near >= DIR.CAP_NEAR - ZONE.KEEP || alive >= DIR.CAP_TOTAL - ZONE.KEEP) break;
    if (G.zoneLive.has(i) || G.zoneDead.has(i)) continue;
    const z = zones[i], dd = dist2(z.pos[0], z.pos[1], hx, hz);
    if (dd > ZONE.R || dd < ZONE.MIN || !kinds[z.type]) continue;
    if (A.level.nav.index(z.pos[0], z.pos[1]) < 0 || inView(z.pos[0], z.pos[1], 3)) continue;
    // (multiplayer: nor near another child or in her sight; the caps are the same however many play)
    if (othersSee(z.pos[0], z.pos[1], ZONE.MIN)) continue;
    const d = spawnDino(z.type, z.pos[0], z.pos[1]);
    if (!d) continue;
    d.zone = i; G.zoneLive.add(i);
    near++; alive++;
    log({ type: 'game', name: 'zone_woke', zone: i, dino: z.type, id: d.id, d: Math.round(dd) });
  }
}

// Another child (multiplayer, NET.others) within r m of (x, z), or with clear sight of it within 60 m:
// nothing comes or goes there either. False when she plays alone.
export function othersSee(x, z, r = 0) {
  for (const o of NET.others) {
    const d = dist2(o.pos.x, o.pos.z, x, z);
    if (d < r || (d < 60 && A.level.nav.los(o.pos.x, o.pos.z, x, z))) return true;
  }
  return false;
}

// Distance fields toward the hero, per walker bit, refreshed when the hero
// changes cell (at most every 0.3 s).
export function updateFields() { fieldsFor(G, W.hero, 'main', null); }
// The same toward any child (multiplayer: multi.js keeps an F per guest on the host): F holds what G
// holds for her (fields, fieldCell, fieldT, fieldTodo, fieldJob, fieldBuf, navGen), owner names the
// nav's queue, and mine(d) says which animals are after this child (null: all, as alone).
export function fieldsFor(F, hero, owner, mine) {
  const nav = A.level.nav;
  // The island's nav window moved (city.js, nav.gen): every field, trail and
  // cached seed from before points at the wrong cells.
  if (nav.gen !== undefined && nav.gen !== F.navGen) {
    F.navGen = nav.gen; F.fieldT = -1e9; F.fieldCell = -1; F.fieldTodo = null; F.fieldJob = null;
    for (const b in F.fields) F.fields[b] = null;
    if (F === G) for (const d of W.dinos.concat(dinoPool)) { d.trail = null; d._seedCache = null; }
  }
  // On the island a field is computed over several frames (CityNav.fieldJob,
  // 200 000 cells a frame, about 2 ms): one in one frame cost 10 to 21 ms.
  // The previous field is used until the new one is done; the walker bits
  // follow one after another.
  if (nav.full && fieldWork(nav, F, hero, owner)) return;
  const cell = nav.index(hero.pos.x, hero.pos.z);
  if (cell === F.fieldCell && G.t - F.fieldT < 2) return;
  if (G.t - F.fieldT < 0.3) return;
  F.fieldCell = cell;
  F.fieldT = G.t;
  const bits = [...new Set(W.dinos.filter((d) => !d.dead && d.state !== 'wander' && (!mine || mine(d))).map((d) => d.bit))];
  if (nav.full) { F.fieldTodo = bits; F.fieldTodoCell = cell; fieldWork(nav, F, hero, owner); return; }
  for (const b of bits) F.fields[b] = nav.field(b, fieldSeed(nav, b, cell, hero));
}
function fieldSeed(nav, b, cell, hero) {
  return nav.okIdx(cell, b) ? cell : nav.nearestOk(hero.pos.x, hero.pos.z, b, 30);
}
// One step of the island's field work; true while there is work left.
// Two buffers per bit: the one in use and the one being filled.
function fieldWork(nav, F, hero, owner) {
  F.fieldBuf = F.fieldBuf || {};
  if (!F.fieldJob) {
    if (!F.fieldTodo || !F.fieldTodo.length) return false;
    const b = F.fieldTodo.shift();
    const bufs = F.fieldBuf[b] || (F.fieldBuf[b] = []);
    const spare = bufs.find((x) => x !== F.fields[b]) || null;
    F.fieldJob = nav.fieldJob(b, fieldSeed(nav, b, F.fieldTodoCell, hero), spare, undefined, owner);
    if (!spare) bufs.push(F.fieldJob.out);
    else if (!bufs.includes(F.fieldJob.out)) bufs.push(F.fieldJob.out);
    if (bufs.length > 2) bufs.splice(0, bufs.length - 2);
  }
  const job = F.fieldJob;
  if (nav.fieldStep(job, 200000)) {
    F.fieldJob = null;
    if (!job.stale) F.fields[job.bit] = job.out;
  }
  return true;
}
