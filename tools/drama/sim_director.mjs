// The director against a made-up hero for 25 minutes, in node, no three.js
// (docs/uppdrag.md 11, judge 1). The hero walks the nine missions' goals,
// fights what comes (simple model below), dies now and then and tries again.
// The judge is the curve against Booth's shape, not my feeling:
//   - at least 4 whole cycles build -> sustain -> fade -> relax -> build
//   - every relax 30 to 45 s, or cut short by the road (60 m nearer the goal),
//     or the 30 s after Försök igen
//   - the intensity curve as a picture
//
// Run:  node tools/drama/sim_director.mjs [seed] [out-dir]
// Out:  <out>/sim_director.svg, sim_director.png (via headless Chrome when
//       playwright is there), sim_director.json
//
// The fight model (all guesses): a dinosaur sees her within 30 m (the city's
// streets hide the rest); a hunter runs at its speed and bites at 2 m with the
// game's damage and cooldown; she stops and shoots 4 shots/s at the nearest
// hunter within 25 m, 55 % hits; she regains 8/s after 5 s unhurt; dead, she
// starts again at the mission's checkpoint 3 s later.

import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { Director, DIR } = await import(path.resolve(here, '../../web/src/director.js'));

const seed = parseInt(process.argv[2] || '1', 10);
const OUT = process.argv[3] || path.resolve(here, '../../blender/cache/drama');
fs.mkdirSync(OUT, { recursive: true });

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry32(seed);
const dist = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);

// ---------------------------------------------------------------- a flat island
const nav = {
  cell: 1, x0: -1000, z0: -1000, w: 2000, h: 2000,
  index(x, z) { const j = Math.floor(x - this.x0), i = Math.floor(z - this.z0); return i < 0 || j < 0 || i >= this.h || j >= this.w ? -1 : i * this.w + j; },
  cx(k) { return this.x0 + (k % this.w) + 0.5; },
  cz(k) { return this.z0 + Math.floor(k / this.w) + 0.5; },
  ok(x, z) { return this.index(x, z) >= 0; },
  okIdx(k) { return k >= 0; },
  nearestOk(x, z) { return this.index(x, z); },
  los(ax, az, bx, bz) { return dist(ax, az, bx, bz) < 30; },
  gridLos() { return true; },
};

// The nine missions (docs/uppdrag.md 10.1): goal, tension, floor, time at the goal.
const MISSIONS = [
  { goal: [3.5, 4.2], start: [-80.5, 3.0], tension: 2, floor: 0.45, hold: 45 },
  { goal: [80, -125], start: [40.6, -95.4], tension: 3, floor: 0, hold: 25 },
  { goal: [-21.7, -65.2], start: [-8, -117], tension: 2, floor: 0, hold: 30 },
  { goal: [80, -125], start: [5, 10], tension: 3, floor: 0, hold: 20, via: [10, 13] },
  { goal: [166.8, -12.3], start: [130, -10], tension: 3, floor: 0, hold: 20 },
  { goal: [86.9, 158.9], start: [114.9, 130.2], tension: 3, floor: 0, hold: 10 },
  { goal: [167.6, 211.9], start: [100, 200], tension: 4, floor: 0, hold: 10, via: [108.7, 230.9] },
  { goal: [167.6, 211.9], start: [167.6, 211.9], tension: 5, floor: 0.6, hold: 90 },
  { goal: [294, 226], start: [200, 226], tension: 5, floor: 0.7, hold: 20 },
];

// ---------------------------------------------------------------- dinosaurs
const RULES = { raptor: { hp: 2, run: 6.5, bite: 12, cd: 1.1 }, trex: { hp: 6, run: 5.5, bite: 35, cd: 1.9 }, trike: { hp: 3, run: 4.2, bite: 25, cd: 1.2 } };
let nextId = 1;
const dinos = [], pool = [];
function spawn(type, x, z, opts = {}) {
  let d = pool.find((o) => o.type === type);
  if (d) pool.splice(pool.indexOf(d), 1); else d = { id: nextId++, type };
  Object.assign(d, { pos: { x, z }, state: 'wander', dead: false, deadAt: 0, removed: false, hp: RULES[type].hp, attackT: -1, lastSeen: -99, cool: 0, target: null, arrival: !!opts.arrival, spawnedAt: T, roamUntil: 0, sight: 30, sightUntil: 0 });
  d.summon = (t, sx, sz) => { if (d.state !== 'chase') { d.state = 'search'; d.target = { x: sx, z: sz }; d.lookUntil = 0; } };
  d.roam = (t, sx, sz) => { d.state = 'roam'; d.target = { x: sx, z: sz }; };
  d.sightCap = (r, until) => { d.sight = r; d.sightUntil = until; };
  d.scare = (t, sx, sz, s) => { d.state = 'scare'; d.target = { x: d.pos.x + (d.pos.x - sx), z: d.pos.z + (d.pos.z - sz) }; d.scareUntil = t + s; };
  dinos.push(d);
  return d;
}
function remove(d) { d.removed = true; dinos.splice(dinos.indexOf(d), 1); pool.push(d); }

function stepDino(d, dt) {
  if (d.dead) return;
  const R = RULES[d.type];
  const dd = dist(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z);
  if (d.sightUntil && T > d.sightUntil) { d.sight = 30; d.sightUntil = 0; }
  const sees = !hero.dead && dd < d.sight && d.state !== 'scare';
  if (sees) { d.lastSeen = T; if (d.state !== 'chase') d.state = 'chase'; }
  const go = (tx, tz, v) => { const dx = tx - d.pos.x, dz = tz - d.pos.z, L = Math.hypot(dx, dz); if (L < 0.1) return true; const s = Math.min(L, v * dt); d.pos.x += (dx / L) * s; d.pos.z += (dz / L) * s; return L < 1; };
  if (d.attackT >= 0) {
    d.attackT += dt;
    if (d.attackT >= 0.35 && !d.hit) { d.hit = true; if (dd < 3) damage(R.bite); }
    if (d.attackT >= 0.8) { d.attackT = -1; d.cool = T + R.cd; }
    return;
  }
  if (d.state === 'chase') {
    if (hero.dead || (T - d.lastSeen > 10 && dd > 45)) { d.state = 'wander'; return; }
    if (dd < 2.2) { if (T >= d.cool) { d.attackT = 0; d.hit = false; director.note({ type: 'attack' }); } }
    else go(hero.pos.x, hero.pos.z, R.run);
  } else if (d.state === 'search' || d.state === 'roam' || d.state === 'scare') {
    const v = d.state === 'roam' ? 1.2 : d.state === 'scare' ? R.run : R.run * 0.6;
    if (go(d.target.x, d.target.z, v) || (d.state === 'scare' && T > d.scareUntil)) d.state = 'wander';
  }
}

// ---------------------------------------------------------------- hero
const hero = { pos: { x: 0, z: 0 }, heading: 0, health: 100, dead: false, hurtAt: -99, diedAt: 0 };
let T = 0, mi = 0, atGoalSince = null, viaDone = false, nextShot = 0, deaths = 0, shots = 0, kills = 0;
function damage(n) {
  if (hero.dead) return;
  hero.health -= n; hero.hurtAt = T;
  director.note({ type: 'hurt', amount: n });
  if (hero.health <= 0) { hero.dead = true; hero.diedAt = T; deaths++; }
}
function startMission(i, retry) {
  const m = MISSIONS[i];
  hero.pos = { x: m.start[0], z: m.start[1] };
  atGoalSince = null; viaDone = !m.via;
  if (!retry) director.setMission({ index: i, tension: m.tension, goal: { x: m.goal[0], z: m.goal[1] }, floor: m.floor, trexAllowed: i >= 2 });
}

const view = { get x() { return hero.pos.x - Math.sin(hero.heading) * 7; }, get z() { return hero.pos.z + Math.cos(hero.heading) * 7; },
  sees(x, z) { const dx = x - hero.pos.x, dz = z - hero.pos.z, L = Math.hypot(dx, dz); if (L > 60) return false; return (dx * Math.sin(hero.heading) - dz * Math.cos(hero.heading)) / (L || 1) > 0.5; } };

const log = [];
const director = new Director({ nav, zones: [], rng, spawn, remove, sound: { play() {} }, log: (e) => { if (e.type === 'director') log.push({ t: +T.toFixed(1), ...e }); } });
director.reset('new');
startMission(0, false);

const DT = 0.1, END = 25 * 60;
while (T < END) {
  T += DT;
  // hero
  if (hero.dead) {
    if (T - hero.diedAt > 3) {
      hero.dead = false; hero.health = 100;
      director.reset('retry');
      startMission(mi, true);
    }
  } else {
    if (T - hero.hurtAt > 5) hero.health = Math.min(100, hero.health + 8 * DT);
    const hunters = dinos.filter((d) => !d.dead && d.state === 'chase' && dist(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z) < 25);
    if (hunters.length) {
      if (T >= nextShot) {
        nextShot = T + 0.25; shots++;
        director.note({ type: 'shot' });
        hunters.sort((a, b) => dist(a.pos.x, a.pos.z, hero.pos.x, hero.pos.z) - dist(b.pos.x, b.pos.z, hero.pos.x, hero.pos.z));
        const tg = hunters[0];
        if (rng() < 0.55 && --tg.hp <= 0) { tg.dead = true; tg.deadAt = T; tg.state = 'dead'; kills++; director.note({ type: 'kill', dino: tg, d: dist(tg.pos.x, tg.pos.z, hero.pos.x, hero.pos.z) }); }
      }
    } else {
      const m = MISSIONS[mi];
      const g = !viaDone ? m.via : m.goal;
      const dx = g[0] - hero.pos.x, dz = g[1] - hero.pos.z, L = Math.hypot(dx, dz);
      if (L > 3) { const s = Math.min(L, 4.5 * DT); hero.pos.x += (dx / L) * s; hero.pos.z += (dz / L) * s; hero.heading = Math.atan2(dx, -dz); atGoalSince = null; }
      else if (!viaDone) viaDone = true;
      else {
        if (atGoalSince === null) atGoalSince = T;
        if (T - atGoalSince > m.hold && mi < MISSIONS.length - 1) { mi++; startMission(mi, false); }
      }
    }
  }
  for (const d of dinos.slice()) stepDino(d, DT);
  director.update(DT, { t: T, hero, dinos, view, playing: true });
}

// ---------------------------------------------------------------- judge
const phases = log.filter((e) => e.name === 'phase');
const cycles = [];
let cur = [];
for (const e of phases) {
  cur.push(e);
  if (e.phase === 'build' && e.from === 'relax') { cycles.push(cur); cur = [e]; }
}
const whole = cycles.filter((c) => ['sustain', 'fade', 'relax'].every((p) => c.some((e) => e.phase === p)));
// every relax as the director logged it: how long, and why it ended
// (time, road, or a new relax over it after Försök igen)
const relaxes = [];
for (let i = 0; i < phases.length; i++) {
  if (phases[i].phase !== 'relax') continue;
  const next = phases[i + 1];
  if (!next) continue;
  relaxes.push({ at: phases[i].t, len: next.len, end: next.why || next.phase, start: phases[i].why || 'fade' });
}
const st = director.state();
// a relax is good when it lasted 30 to 45 s, ended early by the road (the
// director logs which), or was Försök igen's 30 s (a retry can cut it)
const relaxOk = relaxes.every((r) => (r.end === 'time' && (r.start === 'retry' ? Math.abs(r.len - DIR.RETRY_RELAX) < 0.3 : r.len >= 29.9 && r.len <= 45.2)) || r.end === 'road' || r.end === 'retry');
const arrivals = st.arrivals;
const per3 = arrivals.filter((a) => a.t <= 180).length;
const res = {
  seed, minutes: END / 60, cycles: whole.length, relaxes, relaxOk, arrivals: arrivals.length, arrivals_first_180s: per3,
  arrivals_by_kind: arrivals.reduce((m, a) => ((m[a.kind] = (m[a.kind] || 0) + a.n), m), {}),
  arrivals_by_type: arrivals.reduce((m, a) => ((m[a.type] = (m[a.type] || 0) + a.n), m), {}),
  maxNear: st.maxNear, capWaits: st.capWaits, culled: st.culled, nudged: st.nudged, removedBodies: st.removedBodies, skipped: st.skipped,
  deaths, shots, kills, missionReached: mi + 1, pEnd: st.p, events: st.events,
};
fs.writeFileSync(path.join(OUT, 'sim_director.json'), JSON.stringify({ ...res, trace: st.trace }, null, 1));

// ---------------------------------------------------------------- picture
const W = 1600, H = 520, L0 = 60, R0 = 20, T0 = 30, B0 = 70;
const px = (t) => L0 + (t / END) * (W - L0 - R0), py = (v) => T0 + (1 - v) * (H - T0 - B0);
const col = { b: '#f3d9a4', s: '#e8796b', f: '#f2b48d', r: '#b9d9c4' };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial" font-size="12"><rect width="100%" height="100%" fill="#fff"/>`;
const tr = st.trace;
for (let i = 0; i < tr.length - 1; i++) svg += `<rect x="${px(tr[i][0]).toFixed(1)}" y="${T0}" width="${(px(tr[i + 1][0]) - px(tr[i][0]) + 0.5).toFixed(1)}" height="${H - T0 - B0}" fill="${col[tr[i][2]]}"/>`;
for (const v of [0.35, 0.75]) svg += `<line x1="${L0}" x2="${W - R0}" y1="${py(v)}" y2="${py(v)}" stroke="#555" stroke-dasharray="4 4"/><text x="${W - R0 - 4}" y="${py(v) - 4}" text-anchor="end" fill="#333">${v === 0.75 ? 'topp 0,75' : 'fade ut 0,35'}</text>`;
svg += `<polyline fill="none" stroke="#1d2a44" stroke-width="1.6" points="${tr.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(' ')}"/>`;
const maxN = Math.max(1, ...tr.map((p) => p[3]));
svg += `<polyline fill="none" stroke="#7a3e9d" stroke-width="1" opacity="0.7" points="${tr.map((p) => `${px(p[0]).toFixed(1)},${(H - B0 + 40 - (p[3] / maxN) * 34).toFixed(1)}`).join(' ')}"/>`;
for (const a of arrivals) svg += `<line x1="${px(a.t)}" x2="${px(a.t)}" y1="${H - B0 + 2}" y2="${H - B0 + 10}" stroke="${a.type === 'trex' ? '#a00' : a.type === 'trike' ? '#0a6' : '#333'}" stroke-width="2"/>`;
for (const e of log.filter((e) => e.name === 'reset' && e.kind === 'retry')) svg += `<line x1="${px(e.t)}" x2="${px(e.t)}" y1="${T0}" y2="${H - B0}" stroke="#000" stroke-width="2"/>`;
for (let m = 0; m <= 25; m += 5) svg += `<text x="${px(m * 60)}" y="${H - 6}" text-anchor="middle">${m} min</text>`;
svg += `<text x="${L0}" y="18" font-size="14">Regissören, simulerad 25 min (frö ${seed}): intensitet I (blå), faser (gul build, röd sustain, orange fade, grön relax), ankomster (streck: grå raptor, grön triceratops, röd T. rex), levande inom 120 m (lila), Försök igen (svart). ${whole.length} hela cykler, ${arrivals.length} ankomster.</text>`;
svg += `<text x="12" y="${py(1) + 4}">1</text><text x="12" y="${py(0) + 4}">0</text></svg>`;
fs.writeFileSync(path.join(OUT, 'sim_director.svg'), svg);

try {
  const require = createRequire(import.meta.url);
  const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.setContent(svg);
  await p.screenshot({ path: path.join(OUT, 'sim_director.png') });
  await b.close();
} catch (e) { console.warn('png skipped:', e.message); }

if (process.env.SIM_DEBUG) console.log(JSON.stringify(dinos.filter((d) => !d.dead).map((d) => [d.type, d.state, Math.round(dist(d.pos.x, d.pos.z, hero.pos.x, hero.pos.z))])), director.state().pending, director.phase, director.near, director.alive);
console.log(JSON.stringify({ ...res, relaxes: undefined, events: res.events.map((e) => e.t + ' ' + e.name).join(', ') }, null, 1));
const pass = whole.length >= 4 && relaxOk;
console.log((pass ? 'ok   ' : 'FAIL ') + `cycles ${whole.length} (>= 4), relax ok ${relaxOk}`);
process.exit(pass ? 0 : 1);
