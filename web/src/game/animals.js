// The dinosaurs in play: the pool of bodies, the island's spawn zones and the
// distance fields toward her that they hunt by.

import { Dino, freshDinoId } from '../dinos.js';
import { DIR, DIR_FEW } from '../director.js';
import { dist2 } from '../util.js';
import { A, G, W, dinoPool, kinds, log, params, rng } from './state.js';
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

// The director's caps (docs/regi.md, "Taket", "Färre", "Hälften fler" and "Som i första versionen"): 24 within
// 120 m of her and 32 alive in all since Kim 2027-01-02 ("ha så många som vi hade i ursprungsversionen av spelet";
// 4 and 5 from 2026-11-22, 6 and 8 from 2026-12-06).
// ?dinos=fa sets the numbers of 2026-12-06 (director.js DIR_FEW), to compare.
// ?tak=n sets the near cap for measuring (the total follows at n + 6).
export function applyDirectorCap() {
  if (params.get('dinos') === 'fa') Object.assign(DIR, DIR_FEW);
  const n = parseInt(params.get('tak') || '', 10);
  if (n > 0) { DIR.CAP_NEAR = n; DIR.CAP_TOTAL = n + 6; }
}

// The island's spawn zones (city.json spawn.dino_zones, 30 over the
// island): a zone within 120 m of her, more than 30 m away and out of sight
// gets its animal once a second while there is room under the director's
// near cap (DIR.ZONE_KEEP places are kept for its arrivals: four, so the zones fill to 20 near her, as in
// the first version and again since 2027-01-02; to two from 2026-11-22 and to three from 2026-12-06; and none wakes while a
// mission's scene has the stage: its groups need the room). An animal that is more
// than 160 m from her and not hunting goes back to the pool, and its zone
// can wake again. A zone whose animal she shot stays empty for the round
// (Försök igen keeps it so, Spela igen wakes them all).
const ZONE = { R: 120, MIN: 30, FAR: 160, EVERY: 1 };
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
    if (!hunting && dist2(d.pos.x, d.pos.z, hx, hz) > ZONE.FAR && !inView(d.pos.x, d.pos.z, 3)) removeDino(d);
  }
  // (the world's quiet parts, area.js regionDrama: no zone wakes while she stands on Skeppsholmen)
  if (A.quiet && A.quiet(hx, hz)) return;
  const zones = A.level.data.spawn.dino_zones || [];
  let near = 0, alive = 0;
  for (const d of W.dinos) { if (d.dead || d.removed) continue; alive++; if (dist2(d.pos.x, d.pos.z, hx, hz) <= DIR.CAP_R) near++; }
  for (let i = 0; i < zones.length; i++) {
    if (siege || near >= DIR.CAP_NEAR - DIR.ZONE_KEEP || alive >= DIR.CAP_TOTAL - DIR.ZONE_KEEP) break;
    if (G.zoneLive.has(i) || G.zoneDead.has(i)) continue;
    const z = zones[i], dd = dist2(z.pos[0], z.pos[1], hx, hz);
    if (dd > ZONE.R || dd < ZONE.MIN || !kinds[z.type]) continue;
    if (A.level.nav.index(z.pos[0], z.pos[1]) < 0 || inView(z.pos[0], z.pos[1], 3)) continue;
    const d = spawnDino(z.type, z.pos[0], z.pos[1]);
    if (!d) continue;
    d.zone = i; G.zoneLive.add(i);
    near++; alive++;
    log({ type: 'game', name: 'zone_woke', zone: i, dino: z.type, id: d.id, d: Math.round(dd) });
  }
}

// Distance fields toward the hero, per walker bit, refreshed when the hero
// changes cell (at most every 0.3 s).
export function updateFields() {
  const nav = A.level.nav;
  // The island's nav window moved (city.js, nav.gen): every field, trail and
  // cached seed from before points at the wrong cells.
  if (nav.gen !== undefined && nav.gen !== G.navGen) {
    G.navGen = nav.gen; G.fieldT = -1e9; G.fieldCell = -1; G.fieldTodo = null; G.fieldJob = null;
    for (const b in G.fields) G.fields[b] = null;
    for (const d of W.dinos.concat(dinoPool)) { d.trail = null; d._seedCache = null; }
  }
  // On the island a field is computed over several frames (CityNav.fieldJob,
  // 200 000 cells a frame, about 2 ms): one in one frame cost 10 to 21 ms.
  // The previous field is used until the new one is done; the walker bits
  // follow one after another.
  if (nav.full && fieldWork(nav)) return;
  const cell = nav.index(W.hero.pos.x, W.hero.pos.z);
  if (cell === G.fieldCell && G.t - G.fieldT < 2) return;
  if (G.t - G.fieldT < 0.3) return;
  G.fieldCell = cell;
  G.fieldT = G.t;
  const bits = [...new Set(W.dinos.filter((d) => !d.dead && d.state !== 'wander').map((d) => d.bit))];
  if (nav.full) { G.fieldTodo = bits; G.fieldTodoCell = cell; fieldWork(nav); return; }
  for (const b of bits) G.fields[b] = nav.field(b, fieldSeed(nav, b, cell));
}
function fieldSeed(nav, b, cell) {
  return nav.okIdx(cell, b) ? cell : nav.nearestOk(W.hero.pos.x, W.hero.pos.z, b, 30);
}
// One step of the island's field work; true while there is work left.
// Two buffers per bit: the one in use and the one being filled.
function fieldWork(nav) {
  G.fieldBuf = G.fieldBuf || {};
  if (!G.fieldJob) {
    if (!G.fieldTodo || !G.fieldTodo.length) return false;
    const b = G.fieldTodo.shift();
    const bufs = G.fieldBuf[b] || (G.fieldBuf[b] = []);
    const spare = bufs.find((x) => x !== G.fields[b]) || null;
    G.fieldJob = nav.fieldJob(b, fieldSeed(nav, b, G.fieldTodoCell), spare, undefined, 'main');
    if (!spare) bufs.push(G.fieldJob.out);
    else if (!bufs.includes(G.fieldJob.out)) bufs.push(G.fieldJob.out);
    if (bufs.length > 2) bufs.splice(0, bufs.length - 2);
  }
  const job = G.fieldJob;
  if (nav.fieldStep(job, 200000)) {
    G.fieldJob = null;
    if (!job.stale) G.fields[job.bit] = job.out;
  }
  return true;
}
