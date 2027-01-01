// The judge of the world as bits on disk and a window in memory (docs/innerstad-motor.md):
//
//   cd web && SLOT_EXCLUSIVE=1 zsh scripts/domare.sh varld node scripts/varld_spel.mjs
//   DEL=lika,vandring,varld     only these parts (default: all three)
//   FONSTER=640                 the window's side in metres while it is forced small
//   VARV=2                      laps of the walk (one lap is about 1.2 km)
//   BILDER=1                    pictures in blender/cache/varld/
//
//   lika      Gamla stan loaded as before and loaded from its bits (?bitar=1, and with the window forced small),
//             side by side: the nav window's cells and place, the areas of every walker bit, the island's cells
//             at a grid of places, the ground, the house level and the kerb at the same places, the people's
//             waypoints, the hiding spots and the things' cells must be the same.
//   vandring  ?bitar=1 with the window forced small, in real time and drawn: she runs a loop of streets,
//             2 km or more, and the window must move 10 times or more. The frames are timed: the worst frame
//             round each move against the walk's median, and the moves' own work. The heap after a forced
//             collection before and after. After the last move the director must still bring dinosaurs and
//             the people still walk, a trail asked for before the walk's last lap must lead her to its goal
//             across the moves, and the page must have thrown nothing.
//   varld     ?varld=1: every region that has bits as one world with one window. Both islands are in it, she
//             is put from Gamla stan to Skeppsholmen and back, walks at both, dinosaurs and people are on.
//
// One line per check, "ok" or "FEL", and a sum. Frame times count only with SLOT_EXCLUSIVE=1 on mains power.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { klocka } from '../src/tests/klocka.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/varld');
const BILDER = process.env.BILDER === '1';
if (BILDER) fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const DEL = (process.env.DEL || 'lika,vandring,varld').split(',');
const FONSTER = +(process.env.FONSTER || 640);
const VARV = +(process.env.VARV || 2);
const Q = '/?seed=1&debug=1&profil=0';
// a frame this long is one a player sees (three frames at 60 a second)
const RYCK_MS = 50;
// the window's own work in a move: under half a frame at 60 a second
const MOVE_MS = 8;

const log = (...a) => console.log(a.join(' '));
const res = [];
let del = '';
const check = (name, ok, detail = '') => { res.push(!!ok); log((ok ? 'ok   ' : 'FEL  ') + del + ': ' + name + (detail ? '  ' + detail : '')); return !!ok; };
const errors = [];
const t0 = Date.now();
let power = '';
try { power = execSync('pmset -g batt').toString().split('\n')[0].trim(); } catch (e) { power = 'okänd'; }
log(`varld_spel: ${BASE}, delar ${DEL.join(',')}, fönster ${FONSTER} m, ${power}, ${process.env.SLOT_EXCLUSIVE === '1' ? 'ensam om maskinens platser' : 'INTE ensam (bildtiderna räknas inte)'}`);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
let context = null, page = null, K = null;
const g = (fn, arg) => page.evaluate(fn, arg);

async function open(query, { fast = true, hero = 'tjej' } = {}) {
  if (context) await context.close();
  context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  page = await context.newPage();
  K = klocka(page);
  page.on('pageerror', (e) => errors.push(del + ' pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_INTERNET_DISCONNECTED|supabase|favicon/.test(t)) errors.push(del + ' error: ' + t.slice(0, 240));
    else if (m.type() === 'warning' && /bitar|fast mode: still behind/.test(t)) errors.push(del + ' warning: ' + t.slice(0, 240));
  });
  await page.route(/supabase\.co/, (r) => r.abort('internetdisconnected'));
  await page.goto(BASE + Q + query);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 240000 });
  await g((h) => window.__game.start(h), hero);
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 120000 });
  if (fast) { await K.take(); await K.settle(); }
}
const shot = async (name) => { if (!BILDER) return; await g(() => window.__game.draw()); await page.screenshot({ path: path.join(OUT, name + '.png') }); };

// ---------------------------------------------------------------- what the page knows
// The nav, the ground and what was built on them, as numbers to compare between two loads of the same island.
const facts = (places) => g(async (places) => {
  const T = await import('/src/terrain.js');
  const L = window.__dbg.level, nav = L.nav;
  const fnv = (a) => { let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  // the areas as a partition: each label named by the order it is first met
  const part = (lab) => { const m = new Map(); let h = 2166136261; for (let i = 0; i < lab.length; i++) { let v = lab[i]; if (v >= 0) { let q = m.get(v); if (q === undefined) { q = m.size; m.set(v, q); } v = q; } h ^= v & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + m.size; };
  const cell = nav.cellAt ? (x, z) => nav.cellAt(x, z) : (x, z) => { const j = Math.floor((x - nav.fx0) / nav.cell), i = Math.floor((z - nav.fz0) / nav.cell); return j >= 0 && i >= 0 && j < nav.fw && i < nav.fh ? nav.full[i * nav.fw + j] : 0; };
  const out = { places: [] };
  const b = L.data.nav, x0 = b.origin[0], z0 = b.origin[1], x1 = x0 + b.w * b.cell, z1 = z0 + b.h * b.cell;
  for (const [px, pz] of places) {
    window.__game.teleport(px, pz);
    await window.__game.run(0.2, { state: false });
    const o = { at: [px, pz], x0: nav.x0, z0: nav.z0, w: nav.w, h: nav.h, mask: fnv(nav.mask), comp: {} };
    for (const bit of [1, 2, 4, 8]) o.comp[bit] = part(nav.comp[bit]);
    // the ground, the house level and the kerb within 150 m of her (what a small window must hold)
    const f = new Float32Array(3), b8 = new Uint8Array(f.buffer);
    let hq = 2166136261;
    for (let z = pz - 150; z <= pz + 150; z += 2.3) for (let x = px - 150; x <= px + 150; x += 2.3) {
      f[0] = T.groundAt(x, z); f[1] = T.liftAt(x, 6, z); f[2] = T.curbAt(x, z);
      for (let q = 0; q < 12; q++) { hq ^= b8[q]; hq = Math.imul(hq, 16777619); }
    }
    o.ground = (hq >>> 0).toString(16);
    out.places.push(o);
  }
  // the island's cells, the ground, the house level, the kerb: every 3.1 m over the island's grid and 12 m past it
  let hc = 2166136261, n = 0;
  const f32 = new Float32Array(3), u8 = new Uint8Array(f32.buffer);
  let hg = 2166136261;
  for (let z = z0 - 12; z < z1 + 12; z += 3.1) for (let x = x0 - 12; x < x1 + 12; x += 3.1) {
    hc ^= cell(x, z); hc = Math.imul(hc, 16777619);
    f32[0] = T.groundAt(x, z); f32[1] = T.liftAt(x, 6, z); f32[2] = T.curbAt(x, z);
    for (let q = 0; q < 12; q++) { hg ^= u8[q]; hg = Math.imul(hg, 16777619); }
    n++;
  }
  out.cells = (hc >>> 0).toString(16); out.ground = (hg >>> 0).toString(16); out.samples = n;
  const th = nav.things;
  out.things = th ? { boxes: th.stats.boxes, cells: th.stats.cells, left: th.stats.left, cuts: th.cuts.length } : null;
  out.waypoints = window.__dbg.crowd ? window.__dbg.crowd.waypoints.length : null;
  out.fronts = window.__dbg.crowd && window.__dbg.crowd.fronts ? window.__dbg.crowd.fronts.length : null;
  out.hide = window.__dbg.hide ? window.__dbg.hide.spots.length : null;
  out.people = window.__dbg.crowd ? window.__dbg.crowd.people.length : null;
  out.bits = nav.bits ? { nx: nav.nx, nz: nav.nz, fitX: nav.fitX, fitZ: nav.fitZ, shifts: nav.shifts.n, saved: nav.saved.size, packs: nav.bits.stats.packs, packBytes: nav.bits.stats.bytes, inflated: nav.bits.stats.inflated } : null;
  return out;
}, places);

const nav = () => g(() => { const n = window.__dbg.level.nav; return n.bits ? { bits: true, shifts: n.shifts.n, ms: +n.shifts.ms.toFixed(2), maxMs: +n.shifts.maxMs.toFixed(2), wbx: n.wbx, wbz: n.wbz, nx: n.nx, nz: n.nz, saved: n.saved.size, gen: n.gen, shiftGen: n.shiftGen } : { bits: false }; });
const hero = () => g(() => { const h = window.__dbg.hero; return { x: h.pos.x, z: h.pos.z, dead: !!h.dead }; });
const heap = async () => { await g(() => { for (let i = 0; i < 6; i++) window.gc && window.gc(); }); await page.waitForTimeout(400); await g(() => { window.gc && window.gc(); }); return g(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1)); };

// ---------------------------------------------------------------- lika: the same island out of the bits
async function lika() {
  del = 'lika';
  const PLACES = [[-80.5, 3.0], [150, 250], [-250, -60], [230, -160], [160, 378], [60, -300]];
  await open('&uppdrag=0');
  const off = await facts(PLACES);
  await open('&uppdrag=0&bitar=1');
  const on = await facts(PLACES);
  await open('&uppdrag=0&bitar=1&fonster=' + FONSTER);
  const small = await facts(PLACES);
  check('växeln av läser inga bitar, på läser bitar', !off.bits && !!on.bits && !!small.bits, on.bits ? `fönstret ${on.bits.nx} x ${on.bits.nz} bitar (hela ön: ${on.bits.fitX && on.bits.fitZ}), tvingat ${small.bits.nx} x ${small.bits.nz}, ${on.bits.packs} packar ${(on.bits.packBytes / 1e6).toFixed(2)} MB` : '');
  for (const [name, b] of [['bitar', on], ['bitar i litet fönster', small]]) {
    const same = (f) => off.places.every((p, i) => f(p) === f(b.places[i]));
    check(`${name}: navfönstret ligger på samma ställe på ${PLACES.length} platser`, same((p) => [p.x0, p.z0, p.w, p.h].join(',')), off.places.map((p, i) => `${p.x0},${p.z0}` + (p.x0 === b.places[i].x0 && p.z0 === b.places[i].z0 ? '' : ` mot ${b.places[i].x0},${b.places[i].z0}`)).join(' '));
    check(`${name}: navfönstrets celler är desamma`, same((p) => p.mask), off.places.map((p, i) => p.mask + (p.mask === b.places[i].mask ? '' : '≠' + b.places[i].mask)).join(' '));
    for (const bit of [1, 2, 4, 8]) check(`${name}: ytorna för bit ${bit} är samma uppdelning`, same((p) => p.comp[bit]), off.places.map((p, i) => p.comp[bit] + (p.comp[bit] === b.places[i].comp[bit] ? '' : '≠' + b.places[i].comp[bit])).join(' '));
    check(`${name}: öns celler på ${off.samples} ställen är desamma`, off.cells === b.cells && off.samples === b.samples, `${off.cells} mot ${b.cells}`);
    check(`${name}: marken, husnivån och trottoarkanten inom 150 m från henne är desamma på ${PLACES.length} platser`, same((p) => p.ground), off.places.map((p, i) => p.ground + (p.ground === b.places[i].ground ? '' : '≠' + b.places[i].ground)).join(' '));
    // (the whole island's ground at once: only where the window holds the whole island)
    if (b.bits.fitX && b.bits.fitZ) check(`${name}: marken, husnivån och trottoarkanten över hela ön är desamma`, off.ground === b.ground, `${off.ground} mot ${b.ground}`);
    check(`${name}: sakerna tog samma celler`, JSON.stringify(off.things) === JSON.stringify(b.things), JSON.stringify(off.things) + ' mot ' + JSON.stringify(b.things));
    check(`${name}: folkets vägpunkter, dörrplatser och antal är desamma`, off.waypoints === b.waypoints && off.fronts === b.fronts && off.people === b.people, `${off.waypoints}/${off.fronts}/${off.people} mot ${b.waypoints}/${b.fronts}/${b.people}`);
    check(`${name}: gömställena är lika många`, off.hide === b.hide, `${off.hide} mot ${b.hide}`);
  }
  check('det lilla fönstret flyttade sig mellan platserna', small.bits && small.bits.shifts >= 3, small.bits ? `${small.bits.shifts} flyttar, ${small.bits.saved} skrivna bitar sparade utanför fönstret` : '');
}

// ---------------------------------------------------------------- vandring: a loop of streets in real time
// The loop: Västerlånggatan south, Österlånggatan north, Slottsbacken and Storkyrkobrinken west, a point every 35 m.
const route = () => g(() => {
  const S = window.__dbg.level.data.streets;
  const len = (pl) => { let s = 0; for (let i = 1; i < pl.length; i++) s += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]); return s; };
  const pick = (name, near) => S.filter((s) => s.name === name).sort((a, b) => (near ? Math.hypot(a.polyline[a.polyline.length - 1][0] - near[0], a.polyline[a.polyline.length - 1][1] - near[1]) - Math.hypot(b.polyline[b.polyline.length - 1][0] - near[0], b.polyline[b.polyline.length - 1][1] - near[1]) : len(b.polyline) - len(a.polyline)))[0].polyline;
  const every = (pl, d, from = null) => {
    const out = []; let acc = d, on = !from;
    for (let i = 1; i < pl.length; i++) {
      if (!on && Math.hypot(pl[i][0] - from[0], pl[i][1] - from[1]) < 12) on = true;
      if (!on) continue;
      acc += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]);
      if (acc >= d) { out.push([pl[i][0], pl[i][1]]); acc = 0; }
    }
    return out;
  };
  const vl = pick('Västerlånggatan'), ol = pick('Österlånggatan').slice().reverse(), sb = pick('Slottsbacken', [14, -75]), sk = pick('Storkyrkobrinken').slice().reverse();
  // Storkyrkobrinken runs west from Slottsbacken's end and crosses Västerlånggatan: the lap turns south there
  let cross = null, bd = 1e9;
  for (const p of sk) for (const q of vl) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; cross = q; } }
  const a = every(vl, 35, cross), b = every(ol, 35), c = every(sb, 35), d = every(sk, 35).filter((p) => p[0] > cross[0] + 10);
  const pts = [...a, ...b, ...c, ...d, cross];
  let L = 0;
  for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; L += Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); }
  return { pts, L };
});

async function vandring() {
  del = 'vandring';
  await open('&bitar=1&fonster=' + FONSTER, { fast: false });
  const n0 = await nav();
  check('ön går på bitar i ett fönster mindre än ön', n0.bits && n0.nx * 64 < 768 + 1 && n0.nz * 64 < 896, `${n0.nx} x ${n0.nz} bitar`);
  await g(() => { window.__game.immortal(true); });
  const R = await route();
  await g(([x, z]) => window.__game.teleport(x, z), R.pts[0]);
  await page.waitForTimeout(6000);
  const heap0 = await heap();
  await shot('vandring_00_start');
  // the frames, and the frame each move of the window fell in
  await g(() => {
    const F = window.__vf = { dt: [], at: [], moves: [], moveMs: [], navMoves: [], on: true, dist: 0 };
    const n = window.__dbg.level.nav, h = window.__dbg.hero;
    let last = performance.now(), sg = n.shifts.n, gen = n.gen, px = h.pos.x, pz = h.pos.z;
    const tick = (now) => {
      if (!F.on) return;
      F.dt.push(now - last); F.at.push(now); last = now;
      if (n.shifts.n !== sg) { sg = n.shifts.n; F.moves.push(F.dt.length - 1); F.moveMs.push(n.shifts.last); }
      if (n.gen !== gen) { gen = n.gen; F.navMoves.push(F.dt.length - 1); }
      const d = Math.hypot(h.pos.x - px, h.pos.z - pz);
      if (d < 20) F.dist += d;
      px = h.pos.x; pz = h.pos.z;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await g((pts) => window.__game.auto(pts, { loop: true, sprint: true }), R.pts);
  const want = Math.max(2000, R.L * VARV), tStart = Date.now();
  let lastShot = -1, trail = null, stuckAt = null, stuckT = 0;
  for (;;) {
    await page.waitForTimeout(1000);
    const s = await g(() => ({ dist: window.__vf.dist, moves: window.__vf.moves.length, x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z, phase: window.__game.state().phase }));
    // a picture just before and just after a move of the window (the first three)
    if (BILDER && s.moves !== lastShot && s.moves <= 3) { lastShot = s.moves; await page.screenshot({ path: path.join(OUT, `vandring_flytt_${s.moves}.png`) }); }
    // the last 450 m: a trail to the loop's far corner, asked for now and followed across the moves after
    if (!trail && s.dist > want - 450) {
      trail = await g(async (pts) => {
        const { Guide } = await import('/src/guide.js');
        const h = window.__dbg.hero, n = window.__dbg.level.nav;
        // the goal: the point of the loop farthest from her
        let goal = pts[0], bd = -1;
        for (const p of pts) { const d = Math.hypot(p[0] - h.pos.x, p[1] - h.pos.z); if (d > bd) { bd = d; goal = p; } }
        const G = window.__vt = { guide: new Guide(n), goal, from: [h.pos.x, h.pos.z], moves0: n.shifts.n, lost: 0, asked: 0, left0: null, leftMin: 1e9, done: false };
        G.guide.setGoal(goal[0], goal[1]);
        const step = () => {
          if (G.done) return;
          G.guide.update();
          if (G.guide.ready) {
            const a = G.guide.ahead(h.pos.x, h.pos.z, 14);
            G.asked++;
            if (!a) G.lost++;
            else { if (G.left0 == null) G.left0 = a.left; if (a.left < G.leftMin) G.leftMin = a.left; window.__game.auto([[a.x, a.z]], { sprint: true }); }
            if (Math.hypot(goal[0] - h.pos.x, goal[1] - h.pos.z) < 8) { G.done = true; G.moves1 = n.shifts.n; window.__game.auto(null); }
          }
          setTimeout(step, 250);
        };
        step();
        return { goal, far: bd };
      }, R.pts);
    }
    if (trail && await g(() => window.__vt.done)) break;
    if (stuckAt && Math.hypot(s.x - stuckAt[0], s.z - stuckAt[1]) < 2) stuckT++; else { stuckAt = [s.x, s.z]; stuckT = 0; }
    if (stuckT > 25 || Date.now() - tStart > 900000 || s.phase !== 'play') { log(`  (avbröt: står still ${stuckT} s vid ${s.x.toFixed(0)}, ${s.z.toFixed(0)}, fas ${s.phase})`); break; }
  }
  await shot('vandring_90_slut');
  const F = await g(() => { const F = window.__vf; F.on = false; return { dt: F.dt, moves: F.moves, moveMs: F.moveMs, navMoves: F.navMoves, dist: F.dist }; });
  const T = await g(() => { const G = window.__vt; return G ? { done: G.done, lost: G.lost, asked: G.asked, left0: G.left0, leftMin: G.leftMin, moves: (G.moves1 ?? window.__dbg.level.nav.shifts.n) - G.moves0, goal: G.goal, from: G.from } : null; });
  const n1 = await nav();
  check('hon gick 2 km eller mer i slingan', F.dist >= 2000, `${Math.round(F.dist)} m, slingan ${Math.round(R.L)} m, ${Math.round((Date.now() - tStart) / 1000)} s`);
  check('fönstret flyttade sig 10 gånger eller fler', n1.shifts >= 10, `${n1.shifts} flyttar, fönstret nu från bit ${n1.wbx}, ${n1.wbz}`);
  // the frames
  const sorted = F.dt.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1], p99 = sorted[Math.floor(sorted.length * 0.99)];
  const near = new Uint8Array(F.dt.length);
  const worst = F.moves.map((i) => { let w = 0; for (let q = Math.max(0, i - 2); q <= Math.min(F.dt.length - 1, i + 2); q++) { near[q] = 1; if (F.dt[q] > w) w = F.dt[q]; } return w; });
  const away = F.dt.filter((d, i) => !near[i]), awayLong = away.filter((d) => d > RYCK_MS).length, awayWorst = away.reduce((a, b) => Math.max(a, b), 0);
  const ws = worst.slice().sort((a, b) => a - b);
  const alone = process.env.SLOT_EXCLUSIVE === '1' && /AC Power/.test(power);
  log(`  bildtid: median ${med.toFixed(1)} ms, 99:e percentilen ${p99.toFixed(1)} ms över ${F.dt.length} bildrutor; utanför flyttarna ${awayLong} rutor över ${RYCK_MS} ms, längsta ${awayWorst.toFixed(0)} ms`);
  log(`  runt flyttarna (två rutor före till två efter): median ${ws.length ? ws[ws.length >> 1].toFixed(1) : '-'} ms, längsta ${ws.length ? ws[ws.length - 1].toFixed(1) : '-'} ms; alla: ${worst.map((w) => w.toFixed(0)).join(' ')}`);
  log(`  flyttens eget arbete: ${F.moveMs.map((m) => m.toFixed(1)).join(' ')} ms`);
  check('flyttens eget arbete ryms i en halv bildruta', F.moveMs.length > 0 && Math.max(...F.moveMs) <= MOVE_MS, `längst ${F.moveMs.length ? Math.max(...F.moveMs).toFixed(1) : '-'} ms av ${F.moveMs.length}, gränsen ${MOVE_MS} ms`);
  check(`ingen flytt ger en bildruta över ${RYCK_MS} ms` + (alone ? '' : ' (INTE ensam på nätström: räknas inte)'), ws.length > 0 && ws[ws.length - 1] <= RYCK_MS, `längsta ${ws.length ? ws[ws.length - 1].toFixed(1) : '-'} ms mot vandringens median ${med.toFixed(1)} ms`);
  check('den typiska flytten syns inte: medianen runt flyttarna är under två medianrutor', ws.length > 0 && ws[ws.length >> 1] <= 2 * med + 1, `${ws.length ? ws[ws.length >> 1].toFixed(1) : '-'} ms mot ${med.toFixed(1)} ms`);
  // the trail
  check('spåret som begärdes före flyttarna ledde henne fram över dem', !!T && T.done && T.moves >= 1, T ? `mål ${T.goal.map((v) => v.toFixed(0))}, ${Math.round(T.left0)} m väg, ${T.moves} flyttar på vägen, utan spår ${T.lost} av ${T.asked} frågor` : 'inget spår begärt');
  // after the last move: the director and the people
  await g(() => { window.__game.auto(null); });
  const d0 = await g(() => ({ dir: window.__game.director(), t: window.__dbg.G.t, people: window.__dbg.crowd.people.map((p) => [p.pos.x, p.pos.z]), dinos: window.__dbg.dinos.filter((d) => !d.dead).length }));
  await page.waitForTimeout(25000);
  const d1 = await g(() => ({ dir: window.__game.director(), t: window.__dbg.G.t, people: window.__dbg.crowd.people.map((p) => [p.pos.x, p.pos.z]), dinos: window.__dbg.dinos.filter((d) => !d.dead).length, near: window.__dbg.dinos.filter((d) => !d.dead && Math.hypot(d.pos.x - window.__dbg.hero.pos.x, d.pos.z - window.__dbg.hero.pos.z) < 120).length }));
  const walked = d1.people.filter((p, i) => d0.people[i] && Math.hypot(p[0] - d0.people[i][0], p[1] - d0.people[i][1]) > 3).length;
  const arr = (d) => (d && (d.arrivals ?? d.spawned ?? d.spawns ?? (d.stats && d.stats.arrivals))) ?? null;
  log(`  regissören: ${JSON.stringify(d1.dir).slice(0, 300)}`);
  check('efter sista flytten finns dinosaurier kring henne', d1.dinos > 0 && d1.near > 0, `${d1.dinos} levande, ${d1.near} inom 120 m (${arr(d0.dir)} → ${arr(d1.dir)} ankomster)`);
  check('efter sista flytten går folket', walked >= 5, `${walked} av ${d1.people.length} har gått mer än 3 m på 25 s`);
  const heap1 = await heap();
  check('heapen växer inte över vandringen', heap1 - heap0 < 40, `${heap0} MB före, ${heap1} MB efter tvingad skräpsamling, ${n1.saved} sparade bitar`);
  check('sidan kastade inga fel', errors.length === 0, errors.slice(0, 4).join(' | '));
}

// ---------------------------------------------------------------- varld: both islands as one world
async function varld() {
  del = 'varld';
  const before = errors.length;
  await open('&varld=1&fonster=' + FONSTER);
  const w = await g(() => {
    const L = window.__dbg.level, n = L.nav, r = window.__game.region();
    return { region: r.id, bits: !!n.bits, regions: n.bits ? n.bits.index.regions.map((q) => q.id) : [], extent: n.bits ? n.bits.extent : null, tiles: L.tiles.length, tileRegions: [...new Set(L.tiles.map((t) => t.region))], missions: !!window.__dbg.missions, farm: !!window.__dbg.farm, at: [window.__dbg.hero.pos.x, window.__dbg.hero.pos.z] };
  });
  check('världen är indexets: alla områden med bitar i en värld', w.bits && w.regions.length >= 2 && w.tileRegions.length >= 2, `område ${w.region}: ${w.regions.join(' + ')}, ${w.tiles} delar, bitar ${w.extent ? `${w.extent.i0}..${w.extent.i1 - 1} x ${w.extent.j0}..${w.extent.j1 - 1}` : ''}`);
  check('inga uppdrag och ingen gård i världen', !w.missions && !w.farm);
  await g(() => { window.__game.immortal(true); });
  await shot('varld_00_gamla_stan');
  const shown = () => g(() => { const L = window.__dbg.level, h = window.__dbg.hero; return L.tiles.filter((t) => t.state === 'shown' && L._dist(t, h.pos.x, h.pos.z) < 60).map((t) => t.region + ':' + t.id); });
  const walkAt = async (name, pts) => {
    const a = await hero();
    await g((pts) => window.__game.auto(pts, { loop: true, sprint: true }), pts);
    await K.advance(25);
    await g(() => window.__game.auto(null));
    const b = await hero();
    return { d: Math.hypot(b.x - a.x, b.z - a.z), a, b };
  };
  const s0 = await shown();
  check('Gamla stans delar visas kring henne', s0.length > 0 && s0.every((t) => t.startsWith('gamla_stan:')), `${s0.length} delar inom 60 m`);
  const w0 = await walkAt('gamla stan', [[-12, -3], [20, 40], [60, 90]]);
  check('hon går i Gamla stan', w0.d > 20, `${w0.d.toFixed(0)} m på 25 s`);
  const c0 = await g(() => ({ dinos: window.__dbg.dinos.filter((d) => !d.dead).length, people: window.__dbg.crowd ? window.__dbg.crowd.people.length : 0 }));
  check('dinosaurier och folk finns i världen', c0.dinos > 0 && c0.people > 0, `${c0.dinos} dinosaurier, ${c0.people} människor`);
  // the jump to Skeppsholmen: the packs there first, then she is put there
  const n0 = await nav();
  await g(async () => { const L = window.__dbg.level; if (L.ensureAt) await L.ensureAt(1040, 4); window.__game.teleport(1040, 4); });
  await K.advance(1);
  await K.settle(60);
  const n1 = await nav();
  const s1 = await shown();
  const at1 = await hero();
  check('hoppet till Skeppsholmen: fönstret följde med', n1.shifts > n0.shifts && Math.abs(at1.x - 1040) < 30, `hon står på ${at1.x.toFixed(0)}, ${at1.z.toFixed(0)}, fönstret från bit ${n1.wbx}, ${n1.wbz}`);
  check('Skeppsholmens delar visas kring henne', s1.length > 0 && s1.every((t) => t.startsWith('skeppsholmen:')), `${s1.length} delar inom 60 m: ${s1.slice(0, 4).join(' ')}`);
  await shot('varld_10_skeppsholmen');
  const w1 = await walkAt('skeppsholmen', [[1030, 10], [1000, 20], [960, 40], [1000, 20]]);
  check('hon går på Skeppsholmen', w1.d > 15 || Math.hypot(w1.b.x - 1040, w1.b.z - 4) > 15, `${w1.d.toFixed(0)} m från där hon sattes`);
  const g1 = await g(async () => { const T = await import('/src/terrain.js'); const h = window.__dbg.hero; return { ground: T.groundAt(h.pos.x, h.pos.z), people: window.__dbg.crowd ? window.__dbg.crowd.people.filter((p) => p.pos.x > 500).length : 0 }; });
  check('marken under henne är Skeppsholmens', g1.ground > 0.2, `${g1.ground.toFixed(2)} m över vattnet, ${g1.people} människor på ön`);
  await shot('varld_11_skeppsholmen_gatt');
  // and back
  await g(async () => { const L = window.__dbg.level; if (L.ensureAt) await L.ensureAt(-12, -3); window.__game.teleport(-12, -3); });
  await K.advance(1);
  await K.settle(60);
  const s2 = await shown();
  const n2 = await nav();
  check('hoppet tillbaka till Gamla stan', n2.shifts > n1.shifts && s2.length > 0 && s2.every((t) => t.startsWith('gamla_stan:')), `${s2.length} delar inom 60 m, ${n2.shifts} flyttar i allt, ${n2.saved} sparade bitar`);
  const w2 = await walkAt('gamla stan igen', [[-12, -3], [20, 40], [60, 90]]);
  check('hon går i Gamla stan igen', w2.d > 20, `${w2.d.toFixed(0)} m på 25 s`);
  await shot('varld_20_gamla_stan_igen');
  check('sidan kastade inga fel', errors.length === before, errors.slice(before, before + 4).join(' | '));
}

try {
  if (DEL.includes('lika')) await lika();
  if (DEL.includes('vandring')) await vandring();
  if (DEL.includes('varld')) await varld();
} catch (e) {
  del = del || 'start';
  check('domaren gick till slutet', false, (e.stack || String(e)).split('\n').slice(0, 3).join(' | '));
}
await browser.close();
for (const e of errors.slice(0, 12)) log('  fel: ' + e);
log(`varld_spel: ${res.filter(Boolean).length} av ${res.length} ok, ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(res.length && res.every(Boolean) ? 0 : 1);
