// The collision judge (docs/kod.md Kollisioner): the game in fast mode at places in Gamla stan,
// on Skeppsholmen, Kastellholmen and the farm, with the probe (kollision_sond.mjs) counting every
// frame how often a figure stands in a thing or in another figure. Per place:
//   1 `löst`:  geometry on cells the nav lets her walk (things with no collision shape), listed;
//   2 `tryck`: she is put 1.6 m from each thing near the place and comes at it from four sides,
//              straight and 35 degrees askew, running, walking and on the bicycle (GANG): does she
//              get through, stop, slide along, stick or shake. The things: the clusters of geometry
//              the probe sees, and the level's baked footprints that no cluster covers (`låda`);
//   `tom`:     ground of hers inside a footprint with no geometry within 0.5 m (a box that takes more than its thing);
//   3 `gata`:  SEK seconds of the street as it is, she standing and then walking a loop.
// Then the reach check (`nå`): every mission goal, door, star spot and side quest person can
// still be reached over the nav from the area's start. `följer`: a tracked thing moved or hidden
// takes its footprint with it. `inne`: put in the middle of every footprint she is out within
// half a second and can walk on, and no place the game puts her (start, checkpoints, outside the
// doors, the ferry's landing) is in a thing.
//   SLOT_LIGHT=1 scripts/slot.sh node scripts/kollision.mjs      (from web/)
//   URL=http://127.0.0.1:5195  SEK=40  TAG=fore  PLATS=stortorget,gard  BILDER=10  TRYCK=0  O=gamla,skepps
//   PLATS=trangsund: a place that is only tried when named (NAMED below)
//   FORSOK=1 (a line per try: from where, where the push ended, how far she got away)
//   GANG=spring,gå,cykel (also motorcykel and bil, not in the default so the sums compare with older runs)  INNE=0 (no shut-in check)  MOT=<tag> (goals that tag could not reach either are not counted)
// Out: the table (passes per minute per sort, the worst first), blender/cache/kollision/<TAG>.json
// and pictures of the first cases of each sort, <TAG>_<nn>_<sort>.png. Exit 1 when she got
// through something or stuck, was shut in, a footprint did not follow its thing, the crowd or a
// dinosaur went through something solid, or a goal cannot be reached.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';
import { installSond, sondReport, sondTable } from './kollision_sond.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/kollision');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const SEK = +(process.env.SEK || 40);
const TAG = process.env.TAG || 'nu';
const ONLY = process.env.PLATS ? process.env.PLATS.split(',') : null;
const AREAS = (process.env.O || 'gamla,skepps').split(',');
const BILDER = +(process.env.BILDER ?? 10);
const TRYCK = process.env.TRYCK !== '0';
const INNE = process.env.INNE !== '0';
const GANG = (process.env.GANG || 'spring,gå,cykel').split(',');   // how she comes at the things: running, walking, on the bicycle
const STUCK_M = 0.6;   // m she must get in a second, some way, after a push: less is stuck

// [name, x, z, heading, loop to walk]
const GAMLA = [
  ['stortorget', -12.0, -3.2, 250, [[-12, 2], [4, -12], [16, 0], [6, 12]]],
  ['vasterlanggatan', -75, 13, 155, [[-61.6, 40.0], [-80.5, 24.5], [-100.6, 74.6]]],
  ['lillanygatan', -124.6, 135.0, 300, [[-141.5, 111.5], [-100.6, 74.6], [-124.0, 134.0]]],
  ['kopmangatan', 60, -20, 90, null],
  ['jarntorget', 150, 240, 0, null],
  ['osterlanggatan', 120, 100, 180, null],
  ['slottsbacken', 80, -125, 90, null],
  ['kornhamnstorg', -60, 250, 0, null],
  ['skolgarden', 84, 183, 320, null],   // Storkyrkoskolan's yard by Tyska kyrkan: the picnic tables
  // Munkbron, Munkbroleden and Slussen as built 2026-12-05 (docs/munkbroleden-slussen.md): the barrier
  // along the island's edge, the station's surroundings, Mälartorget; Slussplan's railings and
  // stairs, the basin and the deck at Vattentorget, the foot of the rock
  ['munkbron', -231, 119, 200, null],
  ['munkbroleden', -203, 177, 200, null],
  ['malartorget', -180, 231, 90, null],
  ['slussplan', 113, 411, 90, null],
  ['slussen', 151, 407, 90, null],
  ['vattentorget', 203, 430, 0, null],
  ['bergkanten', 190, 392, 90, null],
  // in the room at Mogges, in the aisle behind the stools: the sushi counter and the stools (the set is only shown from inside)
  ['mogges', -215.47, 5.6, 240, [[-218.63, 1.22], [-215.47, 5.6]]],
  // in Storkyrkan (docs/storkyrkan.md): up the centre aisle, round Sankt Göran, the north aisle, back by the south aisle: pews, pillars, the royal pews
  ['storkyrkan', -37.1, -81.8, 75, [[-8.1, -89.6], [-7.6, -95.5], [0.1, -99.4], [-14.5, -101.9], [-21.2, -69.1], [-37.1, -81.8]]],
];
// Only when named in PLATS (the default run's sums compare with older runs):
// Trångsund outside Storkyrkan's door: the portal's pilasters and surround stand out of the tower's wall (docs/storkyrkan.md)
const NAMED = [
  ['trangsund', -58.43, -75.59, 75, [[-55.56, -72.22], [-57.64, -79.94]]],
];
if (ONLY) for (const p of NAMED) if (ONLY.includes(p[0])) GAMLA.push(p);
const SKEPPS = [
  ['gard', 992, -22, 270, null],
  ['brygga', 1040, 4, 90, 'stand'],   // (no walk: the loop took her up the gangway and back to Gamla stan)
  ['kastellet', 1088, 272, 50, null],
  ['vraket', 966, 228, 270, null],
];
const want = (n) => !ONLY || ONLY.includes(n);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const all = { tag: TAG, places: {}, reach: {}, inside: {}, follows: {}, errors: [] };
let shotN = 0;

async function open(q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => all.errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) all.errors.push(m.text().slice(0, 200)); });
  await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej${q}`);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const K = klocka(page);
  await K.take();
  // (she is never hurt, and never ends the round by walking into the star: three runs alone on the same code gave
  // 9, 8 and 8, and the one that found the star measured Skeppsholmen in the phase 'won': fast 39, four places not measured)
  await page.evaluate(() => { window.__game.immortal(true); if (window.__game.noStar) window.__game.noStar(true); });
  await installSond(page);
  return { page, K, g: (fn, a) => page.evaluate(fn, a) };
}

// game time with the probe; stops for pictures of the first cases
async function play(h, sec, label) {
  let left = sec;
  while (left > 0.02) {
    const t0 = await h.g(() => window.__kol.seconds);
    await h.g((s) => window.__game.run(s, { state: false }), left);
    const t1 = await h.g(() => window.__kol.seconds);
    left -= Math.max(t1 - t0, 1 / 60);
    const s = await h.g(() => { const s = window.__kol.shot; window.__kol.shot = null; return s; });
    if (s) await picture(h, s, label);
  }
}
async function picture(h, s, label) {
  const name = `${TAG}_${String(++shotN).padStart(2, '0')}_${label}_${s.label.replace(/[^a-zåäö0-9]+/gi, '-')}.png`;
  await h.g(([x, z]) => { const c = window.__dbg.camera.position; let dx = c.x - x, dz = c.z - z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const gy = window.__game.ground(x, z) || 0; window.__game.pinCam([x + dx * 3.2, gy + 2.6, z + dz * 3.2], [x, gy + 0.7, z]); window.__game.draw(); window.__game.draw(); }, [s.x, s.z]);
  await h.page.screenshot({ path: path.join(OUT, name) });
  await h.g(() => window.__game.pinCam(null));
  console.log(`   bild ${name} (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
}

// She runs straight at every thing near the place from four sides. Through: the probe's count.
// Stuck: after the push she turns round and runs away for a second and moves less than 1.5 m.
async function push(h, name, gait) {
  // (the car's nose is 1.76 m from its middle: put 1.6 m from a thing it began in the thing, and a thin railing let
  // its nose out on the far side; it comes from 2.4 m, its nose 0.64 m from the thing)
  const wide = gait === 'bil', REACH = wide ? 2.4 : 1.6;
  const things = await h.g((reach) => {
    const K = window.__kol, O = K.O, N = Math.round((O.HALF * 2) / O.CELL);
    const nav = window.__dbg.level.nav;
    // clusters of geometry cells (any kind but the rooms' walls), within 28 m
    const seen = new Uint8Array(N * N), out = [];
    for (let k0 = 0; k0 < N * N; k0++) {
      const id = K.grid[k0];
      if (!id || seen[k0] || K.kinds[id] === 'rum') continue;
      const st = [k0]; seen[k0] = 1;
      let n = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      while (st.length) {
        const k = st.pop(), j = k % N, i = (k - j) / N;
        const x = K.x0 + (j + 0.5) * O.CELL, z = K.z0 + (i + 0.5) * O.CELL;
        n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const jj = j + dj, ii = i + di; if (jj < 0 || ii < 0 || jj >= N || ii >= N) continue; const q = ii * N + jj; if (!seen[q] && K.grid[q] === id) { seen[q] = 1; st.push(q); } }
      }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      // (the houses themselves are too large to be a thing; what is built with them, a picnic table or a pillar, is not)
      const big = K.kinds[id] === 'hus' ? 5 : 12;
      if (n < 3 || Math.hypot(cx - K.cx, cz - K.cz) > 28 || x1 - x0 > big || z1 - z0 > big) continue;
      out.push({ kind: K.kinds[id], cx, cz, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, n, inside: !!(window.__dbg.level.interiorAt && window.__dbg.level.interiorAt(cx, cz)) });
    }
    // And the level's own baked footprints that no cluster above covers (a railing 12 m long and
    // the foot of a rock are part of something too large to be a thing above): one every 2.5 m,
    // nearest first, as 'låda <kind>'
    const T = nav.things, lone = [];
    if (T) for (const b of [...T.boxes.values()].filter((b) => b.solid && /^(nivå|bronto):/.test(b.owner) && Math.hypot(b.x - K.cx, b.z - K.cz) <= 28).sort((a, b) => Math.hypot(a.x - K.cx, a.z - K.cz) - Math.hypot(b.x - K.cx, b.z - K.cz))) {
      if (out.some((t) => Math.abs(t.cx - b.x) < t.hw + 0.5 && Math.abs(t.cz - b.z) < t.hd + 0.5) || lone.some((t) => Math.hypot(t.cx - b.x, t.cz - b.z) < 2.5)) continue;
      const c = Math.abs(b.c), s = Math.abs(b.s);
      // (a brontosaur is a skinned figure the probe does not draw: its box is what she is tried against, bronto.js)
      lone.push({ kind: /^bronto:/.test(b.owner) ? 'låda brontosaurie' : 'låda ' + b.owner.slice(5), box: /^bronto:/.test(b.owner) ? [b.x, b.z, b.hw, b.hd, b.c, b.s] : null, cx: b.x, cz: b.z, hw: c * b.hw + s * b.hd, hd: s * b.hw + c * b.hd, n: 0, inside: !!(window.__dbg.level.interiorAt && window.__dbg.level.interiorAt(b.x, b.z)) });
    }
    // from where: 1.6 m outside the box on four sides (the car: 2.4 m), where she may stand
    for (const t of [...out, ...lone]) t.from = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [t.cx + dx * (t.hw + reach), t.cz + dz * (t.hd + reach)]).filter(([x, z]) => nav.ok(x, z, 1) && nav.los(x, z, t.cx, t.cz));
    return [...out.filter((t) => t.from.length).sort((a, b) => b.n - a.n).slice(0, 40), ...lone.filter((t) => t.from.length).slice(0, 24)];
  }, REACH);
  const res = { gait, things: things.length, tries: 0, unfit: 0, home: 0, behind: [], stuck: [], shake: [], by: {}, boxThrough: [] };
  const kind = { cykel: 'bike', motorcykel: 'moto', bil: 'car' }[gait], bike = !!kind;
  if (bike && !(await h.g((kind) => { const G = window.__game; window.__kol.ride = () => (G.fordon ? G.fordon(kind) : kind === 'bike' && G.cykeln ? G.cykeln() : null); const b = window.__kol.ride(); return !!(b && b.ready && b.on); }, kind))) return null;
  await h.g(([g, bike]) => { const K = window.__kol; const b0 = bike ? K.ride() : null; if (bike && b0) K.bikeWas = { x: b0.pos.x, z: b0.pos.z, heading: b0.heading, slot: b0.slot }; K.tag = 'tryck ' + g; K.skipOwn = bike; if (bike) K.build(K.cx, K.cz); window.__game.quiet(true); }, [gait, bike]);
  // put her (or her on the bicycle) at a place with a heading, the keys held
  const go = (x, z, hd) => h.g(([x, z, hd, bike, sprint]) => {
    const G = window.__game, b = bike ? window.__kol.ride() : null;
    G.setInput(null);
    if (b && b.riding) b.dismount('key', true);
    G.teleport(x, z, hd);
    if (bike) {
      b.park({ x, z, heading: hd * Math.PI / 180 }, true);
      // (a vehicle that keeps its corners on her side of the walls, the car, is not put where it does not stand free:
      // the game never puts it so, and from there it either stood for good or went out through the wall)
      if (b._fits) { b._things(true); if (!b._fits(window.__dbg.level.nav, x, z, hd * Math.PI / 180)) return false; }
      b.mount();
    }
    window.__kol.trace = [];
    G.setInput({ forward: true, sprint });
    return true;
  }, [x, z, hd, bike, gait !== 'gå']);
  // (the car away from the thing: it backs, as she would; it cannot be turned round on the spot)
  const back = (turn) => h.g((turn) => { window.__kol.trace = []; window.__game.setInput({ back: true, left: turn === 'left', right: turn === 'right' }); }, turn);
  // (an animal or someone at the car, within a car's length of its middle: what it does then is not the thing's doing.
  // The animals come at her while the places are tried, and one that shoves the car against a thing makes it shake
  // and stands in its way when it backs)
  const beside = () => !wide ? null : h.g(() => { const b = window.__kol.ride(), D = window.__dbg, d = (q) => Math.hypot(q.pos.x - b.pos.x, q.pos.z - b.pos.z);
    return (D.dinos || []).some((q) => !q.dead && q.pos && d(q) < 4.5) ? 'en dinosaurie intill' : ((D.crowd && D.crowd.people) || []).some((q) => q.model && q.model.visible && d(q) < 3) ? 'någon intill' : null; });
  const where = () => h.g(() => { const s = window.__game.state().hero, t = window.__kol.trace || []; window.__kol.trace = null; return { x: s.x, z: s.z, t }; });
  for (const t of things) {
    if (bike && t.inside) continue;
    const row = res.by[t.kind] || (res.by[t.kind] = { tries: 0, stop: 0, slide: 0, stuck: 0, shake: 0 });
    for (const [x, z] of t.from) {
      const hd = Math.atan2(t.cx - x, -(t.cz - z)) * 180 / Math.PI;
      // straight at it, then 35 degrees off (she should slide along it)
      for (const off of [0, 35]) {
        if (!(await go(x, z, hd + off))) { res.unfit++; continue; }
        res.tries++; row.tries++;
        await play(h, 1.2, name);
        const p = await where();
        const moved = Math.hypot(p.x - x, p.z - z);
        // a thing that is only a box (a brontosaur): was her middle ever more than 0.15 m inside it
        if (t.box) {
          const [bx, bz, hw, hd2, bc, bs] = t.box;
          let deep = 0;
          for (let k = 0; k < p.t.length / 2; k++) { const dx = p.t[k * 2] - bx, dz = p.t[k * 2 + 1] - bz, lx = dx * bc - dz * bs, lz = dx * bs + dz * bc; deep = Math.max(deep, Math.min(hw - Math.abs(lx), hd2 - Math.abs(lz))); }
          if (deep > 0.15) { row.through = (row.through || 0) + 1; res.boxThrough.push({ kind: t.kind, deep: +deep.toFixed(2), from: [+x.toFixed(2), +z.toFixed(2), Math.round(hd + off)] }); }
        }
        // the last 0.4 s: the way she went against how far she came (a shake goes far and comes nowhere)
        const n = p.t.length / 2, k0 = Math.max(0, n - 24);
        let way = 0;
        for (let k = k0 + 1; k < n; k++) way += Math.hypot(p.t[k * 2] - p.t[k * 2 - 2], p.t[k * 2 + 1] - p.t[k * 2 - 1]);
        const net = n > k0 + 1 ? Math.hypot(p.t[n * 2 - 2] - p.t[k0 * 2], p.t[n * 2 - 1] - p.t[k0 * 2 + 1]) : 0;
        const shook = way > 0.12 && net < way * 0.5, at = shook ? await beside() : null;
        if (shook && at) res.behind.push({ kind: t.kind, x: +p.x.toFixed(1), z: +p.z.toFixed(1), by: at, shake: true });
        else if (shook) { row.shake++; res.shake.push({ kind: t.kind, x: +p.x.toFixed(1), z: +p.z.toFixed(1), way: +way.toFixed(2), net: +net.toFixed(2), off, from: [+x.toFixed(2), +z.toFixed(2), Math.round(hd + off)] }); }
        if (off && net > 0.5) row.slide++; else row.stop++;
        if (off) continue;
        // and away again: turned round, a second
        if (wide) await back(); else await go(p.x, p.z, hd + 180);
        await play(h, wide ? 1.5 : 1.0, name);
        const p1 = await where();
        let best = Math.hypot(p1.x - p.x, p1.z - p.z);
        if (process.env.FORSOK === '1') console.log(`   försök ${name} ${gait} ${t.kind}: från ${x.toFixed(2)}, ${z.toFixed(2)}, ${Math.round(hd)}; efter trycket ${p.x.toFixed(2)}, ${p.z.toFixed(2)}; därifrån ${best.toFixed(2)} m`);
        // not away the way she came (a wall behind her in a small room): any of seven other ways
        // (the car, which is not turned round on the spot: backing with the wheel turned, either way, from where it stands,
        // as she would. Straight back alone called it stuck across Västerlånggatan, where it does not back straight toward
        // the wall's nook 1.5 m behind it (the car's rule for alleys) and backs out in an arc; scripts/bil_fast_prov.mjs)
        for (const turn of best < STUCK_M ? (wide ? ['left', 'right'] : [90, -90, 135, -135, 45, -45, 0]) : []) {
          if (wide) await back(turn); else await go(p.x, p.z, hd + turn);
          await play(h, wide ? 1.5 : 1.0, name);
          const p2 = await where();
          best = Math.max(best, Math.hypot(p2.x - p.x, p2.z - p.z));
          if (best >= STUCK_M) break;
        }
        if (best < STUCK_M) {
          const by = await beside();
          // (and a car that backed all the way to where it was put, less than STUCK_M from the thing with a wall behind it there, is not stuck)
          if (wide && Math.hypot(p1.x - x, p1.z - z) < 0.15) res.home++;
          else if (by) res.behind.push({ kind: t.kind, x: +p.x.toFixed(1), z: +p.z.toFixed(1), moved: +best.toFixed(2), by });
          else { row.stuck++; res.stuck.push({ kind: t.kind, x: +p.x.toFixed(1), z: +p.z.toFixed(1), moved: +best.toFixed(2), from: [+x.toFixed(2), +z.toFixed(2), Math.round(hd)] }); }
        }
      }
    }
  }
  await h.g((bike) => { const G = window.__game, b = bike ? window.__kol.ride() : null; G.setInput(null); if (b && b.riding) b.dismount('key', true); const K = window.__kol; K.tag = ''; K.trace = null; if (K.skipOwn) { if (K.bikeWas) b.park(K.bikeWas, true); K.skipOwn = false; K.build(K.cx, K.cz); } G.quiet(false); }, bike);
  return res;
}

async function place(h, [name, x, z, hd, loop]) {
  // (the place itself, or the nearest cell she may stand on within 8 m of it)
  [x, z] = await h.g(([x, z, hd]) => { const G = window.__game, nav = window.__dbg.level.nav; G.setInput(null); G.auto(null); if (nav.recentre) nav.recentre(x, z, true); if (!nav.ok(x, z, 1)) { const k = nav.nearestOk(x, z, 1, 8); if (k >= 0) { x = nav.cx(k); z = nav.cz(k); } } G.teleport(x, z, hd); return [x, z]; }, [x, z, hd]);
  await h.K.settle();
  await h.g(() => { window.__kol.reset(); window.__kol.maxShots = 0; });
  await play(h, 1, name);
  const res = { name };
  // (a place the game did not let her play at, a talk or a minigame begun: nothing was measured there, and that is said)
  res.phase = await h.g(() => window.__game.state().phase);
  if (res.phase !== 'play') { console.log(`${name}: spelet i fas ${res.phase}, platsen inte mätt`); all.errors.push(name + ': fas ' + res.phase + ', inte mätt'); return; }
  // `tom`: ground of hers inside a solid footprint with no geometry within 0.5 m of it: what a box
  // takes beside its thing (a box round a curved rock's foot), in m² within the probe's window
  res.empty = await h.g(() => {
    const K = window.__kol, O = K.O, N = Math.round((O.HALF * 2) / O.CELL), T = window.__dbg.level.nav.things, R = Math.round(0.5 / O.CELL);
    if (!T) return { m2: 0, at: [] };
    let n = 0; const by = new Map();
    // (a brontosaur's box has its geometry in a skinned figure, which the probe does not draw)
    const fig = [...T.boxes.values()].filter((b) => /^bronto:/.test(b.owner));
    const inFig = (x, z) => fig.some((b) => { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.c - dz * b.s) < b.hw + 0.3 && Math.abs(dx * b.s + dz * b.c) < b.hd + 0.3; });
    for (let i = R; i < N - R; i++) for (let j = R; j < N - R; j++) {
      const x = K.x0 + (j + 0.5) * O.CELL, z = K.z0 + (i + 0.5) * O.CELL;
      if (!T.near(x, z) || !T.floor(x, z) || !T.blocked(x, z, 0.01) || inFig(x, z)) continue;
      let any = false;
      for (let di = -R; di <= R && !any; di++) for (let dj = -R; dj <= R; dj++) if (K.grid[(i + di) * N + j + dj]) { any = true; break; }
      if (any) continue;
      n++;
      const key = Math.round(x / 4) * 4 + ', ' + Math.round(z / 4) * 4; by.set(key, (by.get(key) || 0) + 1);
    }
    return { m2: +(n * O.CELL * O.CELL).toFixed(2), at: [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, c]) => k + ' (' + (c * O.CELL * O.CELL).toFixed(1) + ' m²)') };
  });
  res.loose = (await sondReport(h.page)).loose;
  res.build = await h.g(() => window.__kol.last);
  if (TRYCK) {
    res.push = {}; res.pushReport = {};
    for (const gait of GANG) {
      await h.g((n) => { window.__kol.reset(); window.__kol.maxShots = n; window.__kol.stopForShots = n > 0; }, BILDER ? 3 : 0);
      await play(h, 0.1, name);
      const r = await push(h, name, gait);
      if (!r) continue;
      res.push[gait] = r;
      res.pushReport[gait] = await sondReport(h.page);
    }
    await h.g(([x, z, hd]) => { window.__game.teleport(x, z, hd); }, [x, z, hd]);
    await h.K.settle();
  }
  await h.g((n) => { window.__kol.reset(); window.__kol.maxShots = n; window.__kol.stopForShots = n > 0; window.__kol.tag = 'gata'; }, BILDER ? 6 : 0);
  await play(h, SEK / 2, name);
  if (loop === 'stand') { /* she stands */ }
  else if (loop) await h.g((pts) => window.__game.auto(pts, { loop: true }), loop);
  else await h.g(([x, z]) => window.__game.auto([[x + 9, z], [x, z + 9], [x - 9, z], [x, z - 9]], { loop: true }), [x, z]);
  await play(h, SEK / 2, name);
  await h.g(() => window.__game.auto(null));
  res.street = await sondReport(h.page);
  all.places[name] = res;
  const thr = (r) => Object.entries(r.events).filter(([, a]) => a.through).map(([k, a]) => `${k} ${a.through}`).join(', ') || 'inga';
  const gs = Object.keys(res.push || {});
  console.log(`${name}: löst ${res.loose.length} saker (${res.loose.reduce((s, l) => s + l.m2, 0).toFixed(1)} m²), tom mark i fotavtryck ${res.empty.m2} m²${res.empty.m2 >= 1 ? ' [' + res.empty.at.join('; ') + ']' : ''}` + gs.map((g) => `; ${g} ${res.push[g].tries} försök mot ${res.push[g].things} saker${res.push[g].unfit ? ' (' + res.push[g].unfit + ' ställen där den inte ryms inte prövade)' : ''}: ${thr(res.pushReport[g])}; fast ${res.push[g].stuck.length}${res.push[g].behind && res.push[g].behind.length ? ' (och ' + res.push[g].behind.length + ' gånger fast eller darrande med ' + [...new Set(res.push[g].behind.map((q) => q.by))].join(' eller ') + ', inte räknade)' : ''}, darrar ${res.push[g].shake.length}`).join('') + `; gata ${res.street.seconds} s: ${thr(res.street)}`);
}

// A brontosaur walks on to its next tree with her standing in its way, 5 m ahead of it on its round:
// it must wait (bronto.js WAY) and its box must never come over her; when she steps aside it walks on.
async function brontoWay(h) {
  const at = await h.g(() => {
    const b = window.__game.brontos().list[0], P = b._at(b.s + 5.5, {});
    window.__game.setInput(null); window.__game.auto(null);
    window.__dbg.level.nav.recentre(P.x, P.z, true);
    window.__game.teleport(P.x, P.z, 0);
    b.far = false; b.left = 0.5;
    return { x: P.x, z: P.z, s: b.s };
  });
  await h.K.settle();
  const inBox = () => h.g(() => { const b = window.__game.brontos().list[0], p = window.__game.state().hero, T = window.__dbg.level.nav.things; const q = { x: p.x, z: p.z }; return { in: T.blocked(q.x, q.z, 0.05), d: +Math.hypot(p.x - b.x, p.z - b.z).toFixed(2), s: b.s, state: b.state, waiting: b.waiting, v: b.v }; });
  let inside = 0, waited = false, minD = 1e9;
  for (let i = 0; i < 60; i++) { await h.K.advance(0.5); const r = await inBox(); if (r.in) inside++; if (r.waiting) waited = true; minD = Math.min(minD, r.d); }
  const mid = await inBox();
  // she steps well aside, out from its round
  await h.g(() => { const b = window.__game.brontos().list[0], H = b.home, dx = b.x - H.x, dz = b.z - H.z, d = Math.hypot(dx, dz) || 1; window.__game.teleport(b.x + (dx / d) * 9, b.z + (dz / d) * 9, 0); });
  let moved = 0;
  for (let i = 0; i < 60; i++) { await h.K.advance(0.5); const r = await inBox(); if (r.in) inside++; moved = r.s - mid.s; }
  const end = await inBox();
  await h.g(() => { for (const b of window.__game.brontos().list) b.left = 1e9; });
  all.brontoWay = { inside, waited, minD, stoodS: +(mid.s - at.s).toFixed(2), movedAfter: +moved.toFixed(2), end: end.state };
  console.log(`bronto i vägen: hon stod 5,5 m framför den i 30 s: den gick ${(mid.s - at.s).toFixed(2)} m och ${waited ? 'väntade' : 'VÄNTADE INTE'}, närmast ${minD} m från dess mitt, hon i dess låda ${inside} mätningar av 120; när hon gått undan gick den ${moved.toFixed(2)} m på 30 s (${end.state})`);
  if (inside || !waited || moved < 1) all.errors.push(`bronto i vägen: i lådan ${inside}, väntade ${waited}, gick sedan ${moved.toFixed(2)} m`);
}

// Every goal can still be reached from the area's start: mission steps, doors, star spots, the side
// quests' people and places. Over the island's whole grid (a flood from the start), not the window.
async function reach(h, label) {
  const r = await h.g((REACH_M) => {
    const L = window.__dbg.level, nav = L.nav, d = L.data;
    const full = nav.full || nav.mask, W = nav.fw || nav.w, H = nav.fh || nav.h, x0 = nav.fx0 ?? nav.x0, z0 = nav.fz0 ?? nav.z0, c = nav.cell;
    const idx = (x, z) => { const j = Math.floor((x - x0) / c), i = Math.floor((z - z0) / c); return j < 0 || i < 0 || j >= W || i >= H ? -1 : i * W + j; };
    const near = (x, z, r = 1.5, among = null) => { let b = -1, bd = Infinity; const R = Math.ceil(r / c), j0 = Math.floor((x - x0) / c), i0 = Math.floor((z - z0) / c); for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) { const j = j0 + dj, i = i0 + di; if (j < 0 || i < 0 || j >= W || i >= H) continue; const k = i * W + j; if (!(full[k] & 1) || (among && !among[k])) continue; const dd = di * di + dj * dj; if (dd < bd) { bd = dd; b = k; } } return b; };
    const s = d.spawn.hero.pos, seed = near(s[0], s[1], 3);
    const seen = new Uint8Array(W * H), q = new Int32Array(W * H);
    let qh = 0, qt = 0;
    if (seed >= 0) { q[qt++] = seed; seen[seed] = 1; }
    // (a cell her circle cannot stand on for a solid thing is no way either, whatever the grid says: obstacles.js push)
    const T = nav.things, solid = (n) => T && T.blocked(x0 + ((n % W) + 0.5) * c, z0 + (Math.floor(n / W) + 0.5) * c, 0.33);
    while (qh < qt) { const k = q[qh++], j = k % W; for (const n of [j > 0 ? k - 1 : -1, j < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * H && !seen[n] && (full[n] & 1) && !solid(n)) { seen[n] = 1; q[qt++] = n; } }
    const goals = [];
    for (const it of d.interiors || []) {
      if (!it.door) continue;
      const [[ax, az], [bx, bz]] = it.door, [nx, nz] = it.inward || [0, 0];
      goals.push(['dörr ' + it.id + ' ute', (ax + bx) / 2 - nx * 1.2, (az + bz) / 2 - nz * 1.2]);
      goals.push(['dörr ' + it.id + ' inne', (ax + bx) / 2 + nx * 1.2, (az + bz) / 2 + nz * 1.2]);
    }
    for (const st of d.star_spots || []) goals.push(['stjärna ' + st.id, st.pos[0], st.pos[2]]);
    const walk = (o, path, depth) => {
      if (!o || depth > 6) return;
      if (Array.isArray(o)) { if (o.length >= 2 && o.length <= 3 && o.every((v) => typeof v === 'number') && /pos|at|to|goal|spot|place|door|stand|from/i.test(path)) goals.push([path, o[0], o[o.length - 1]]); else o.forEach((v, i) => walk(v, path + '.' + i, depth + 1)); return; }
      if (typeof o === 'object' && (o.constructor === Object || o.isVector3 || o.isVector2)) { if (typeof o.x === 'number' && typeof o.z === 'number') goals.push([path, o.x, o.z]); if (o.constructor === Object) for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !/^(level|data|farm|nav|it|poly|box|bounds)$/.test(k)) walk(v, path + '.' + k, depth + 1); }
    };
    const M = window.__dbg.missions;
    if (M && M.list) M.list.forEach((m, i) => walk(m.places || m.data || null, 'uppdrag' + (i + 1), 0));
    if (M && M.P) walk(M.P, 'uppdragsplats', 0);
    const sd = window.__game.sido && window.__game.sido();
    if (sd && sd.npcs) { for (const [n, p] of sd.npcs) if (p.model.visible) goals.push(['sidoperson ' + n, p.pos.x, p.pos.z]); for (const qq of sd.quests || []) walk(qq.P || null, 'sido ' + qq.id, 0); }
    const f = window.__dbg.farm; if (f && f.P) walk(f.P, 'gård', 0);
    const bad = [];
    let n = 0;
    for (const [name, x, z] of goals) {
      if (idx(x, z) < 0) continue;
      n++;
      // (REACH_M: a place may be a thing's own middle, the van's, where nobody stands)
      const k = near(x, z, REACH_M, seen);
      if (k < 0) bad.push([name, +x.toFixed(1), +z.toFixed(1), near(x, z, REACH_M) < 0 ? 'ingen gångbar ruta inom ' + REACH_M + ' m' : 'avskuren från starten']);
    }
    return { goals: n, bad, reached: qt, // (a set that would close her way and is left open in the nav. Not one whose own giver stands behind it,
    // a cook behind his counter: nobody is to walk there)
    cuts: nav.things ? nav.things.cuts.filter((c) => c.bit === 1 && !((window.__game.sido() || {}).quests || []).some((q) => c.owner === 'sido:' + q.id && q.giver && q.P && (() => { try { const a = q.giver.at(q.P); return Math.hypot(a[0] - c.x, a[1] - c.z) < Math.max(c.hw, c.hd) + 1; } catch (e) { return false; } })())) : [], left: nav.things ? nav.things.stats.left : 0 };
  }, 3);
  all.reach[label] = r;
  console.log(`nå ${label}: ${r.goals - r.bad.length} av ${r.goals} mål nås från starten (${(r.reached / 16 / 1e4).toFixed(2)} ha gångbart)` + (r.bad.length ? '\n   ' + r.bad.slice(0, 20).map((b) => b.join(' ')).join('\n   ') : ''));
}

// She is never shut in (`inne`): she is put in the middle of every solid footprint (a thing that
// appears where she stands, a restart, a door, the bicycle left behind) and must be out of it
// within half a second without a key touched, and then get 0.6 m some way within a second (some
// way of four: a crevice between the thing and a wall that it pushed her into counts as shut in).
// And the places the game itself puts her (the start, every mission's checkpoint, both sides of
// every door) are free of things.
async function inside(h, label) {
  const r = await h.g(async (STUCK_M) => {
    const G = window.__game, L = window.__dbg.level, nav = L.nav, T = nav.things;
    if (!T) return { boxes: 0, bad: [], places: 0, taken: [], none: true };
    G.quiet(true);
    // (in the box, as near its middle as the ground was hers before the thing came: a box whose
    // middle is in a wall, a pillar built into a house, is tried where she could have stood; one
    // with no such ground is not tried)
    const spot = (b) => { let best = null, bd = Infinity; for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const lx = u / 2 * b.hw * 0.9, lz = v / 2 * b.hd * 0.9, x = b.x + lx * b.c + lz * b.s, z = b.z - lx * b.s + lz * b.c, d = lx * lx + lz * lz; if (d < bd && (T.floor(x, z) || nav.ok(x, z, 1))) { bd = d; best = { x, z, owner: b.owner }; } } return best; };
    // (and only where she can come in play: beside the thing, within 1 m of the spot, there is
    // ground she can stand on with the things solid, joined to 400 cells (25 m²) of the same. A
    // pillar on three cells of its own in the middle of a wall is not a place a thing can catch
    // her, nor is a sliver of the nav under a railing with a pocket behind it that only the
    // sliver leads to: the footprints not tried for this are counted, `oåtkomliga`)
    const free = (x, z) => nav.ok(x, z, 1) && !T.blocked(x, z, 0.33);
    const joined = (b) => { const c = nav.cell;
      // the ground round the spot, through the thing but not through a wall, out to 1 m
      const near = new Set(['0:0']), nq = [[0, 0]], seeds = [];
      while (nq.length) { const [j, i] = nq.pop(), x = b.x + j * c, z = b.z + i * c;
        if (!(nav.ok(x, z, 1) || T.floor(x, z))) continue;
        if (free(x, z)) seeds.push([x, z]);
        for (const [dj, di] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (j + dj) + ':' + (i + di); if (near.has(k) || Math.hypot(j + dj, i + di) * c > 1) continue; near.add(k); nq.push([j + dj, i + di]); } }
      // and from there, ground she can stand on, 400 cells of it
      const seen = new Set();
      const key = (x, z) => Math.round(x / c * 2) + ':' + Math.round(z / c * 2);
      for (const seed of seeds) { if (seen.has(key(seed[0], seed[1]))) continue;
        const q = [seed]; seen.add(key(seed[0], seed[1])); let n = 0;
        while (q.length && n < 400) { const [x, z] = q.pop(); n++; for (const [dx, dz] of [[c, 0], [-c, 0], [0, c], [0, -c]]) { const k = key(x + dx, z + dz); if (seen.has(k) || !free(x + dx, z + dz)) continue; seen.add(k); q.push([x + dx, z + dz]); } }
        if (n >= 400) return true; }
      return false; };
    // (the nav is a window round her: each box is looked at with her beside it, nearest first so the window moves little)
    const raw = [...T.boxes.values()].filter((b) => b.solid).sort((a, b) => (Math.round(a.x / 60) - Math.round(b.x / 60)) || (a.z - b.z));
    let tried = 0, apart = 0;
    const bad = [];
    const at = () => G.state().hero;
    for (const rb of raw) {
      G.setInput(null);
      if (G.state().phase !== 'play') { bad.push(['avbruten', 0, 0, 'spelet i fas ' + G.state().phase + ' efter ' + tried + ' fotavtryck: resten inte prövade']); break; }
      if (!nav.ok(rb.x + 3, rb.z, 1) && !nav.ok(rb.x - 3, rb.z, 1) && !nav.ok(rb.x, rb.z + 3, 1) && !nav.ok(rb.x, rb.z - 3, 1)) { G.teleport(rb.x, rb.z, 0); await G.run(0.2, { state: false }); }
      const b = spot(rb);
      if (!b) continue;
      if (!joined(b)) { apart++; continue; }
      tried++;
      G.teleport(b.x, b.z, 0);
      await G.run(0.5, { state: false });
      const p = at();
      // (still deep in it: shut in. Touching it, pushed out against a wall: she must be able to walk on)
      if (T.blocked(p.x, p.z, 0.175)) { bad.push([b.owner, +b.x.toFixed(1), +b.z.toFixed(1), `kvar i saken (hon ${p.x.toFixed(2)}, ${p.z.toFixed(2)})`]); continue; }
      let best = 0;
      for (const hd of [0, 90, 180, 270]) {
        G.teleport(p.x, p.z, hd); G.setInput({ forward: true, sprint: true });
        await G.run(1, { state: false });
        const q = at();
        best = Math.max(best, Math.hypot(q.x - p.x, q.z - p.z));
        if (best >= STUCK_M) break;
      }
      G.setInput(null);
      if (best < STUCK_M) bad.push([b.owner, +p.x.toFixed(1), +p.z.toFixed(1), 'ute men fast (' + best.toFixed(2) + ' m, fas ' + G.state().phase + (G.cykeln && G.cykeln() && G.cykeln().riding ? ', på cykeln' : '') + ')']);
    }
    // where the game puts her
    const places = [], d = L.data, M = window.__dbg.missions;
    if (d.spawn && d.spawn.hero) places.push(['start', d.spawn.hero.pos[0], d.spawn.hero.pos[1]]);
    if (M && M.list && M.snap) M.list.forEach((m, i) => { try { const c = M.snap(m.checkpoint(M.P)); places.push(['uppdrag ' + (i + 1) + ' start', c.x, c.z]); } catch (e) { /* a mission of another area */ } });
    for (const it of d.interiors || []) {
      if (!it.door) continue;
      const [[ax, az], [bx, bz]] = it.door, [nx, nz] = it.inward || [0, 0];
      for (const k of [-0.9, 0.9]) places.push(['dörr ' + it.id + (k < 0 ? ' ute' : ' inne'), (ax + bx) / 2 + nx * k, (az + bz) / 2 + nz * k]);
    }
    // where she steps ashore from the ferry, and the bicycle shop's place for her own bicycle and beside it
    const F = window.__dbg.ferry, gw = F && F.gangway && F.gangway();
    if (gw && gw.p) for (const k of [1.2, 2.4]) places.push(['landgången ' + k + ' m in', gw.x - gw.p.nx * k, gw.z - gw.p.nz * k]);
    const taken = places.filter(([, x, z]) => T.blocked(x, z, 0.3)).map(([n, x, z]) => [n, +x.toFixed(1), +z.toFixed(1)]);
    G.quiet(false);
    return { boxes: tried, apart, bad, places: places.length, taken };
  }, STUCK_M);
  all.inside[label] = r;
  console.log(`inne ${label}: ställd mitt i ${r.boxes} fotavtryck (${r.apart || 0} oåtkomliga inte prövade), kvar eller fast ${r.bad.length}; ${r.places} platser spelet ställer henne på, i en sak ${r.taken.length}` + (r.bad.length ? '\n   ' + r.bad.slice(0, 20).map((b) => b.join(' ')).join('\n   ') : '') + (r.taken.length ? '\n   ' + r.taken.slice(0, 20).map((b) => b.join(' ')).join('\n   ') : ''));
}

// A thing that moves or goes takes its footprint with it (`följer`): every tracked thing (the side
// quests' sets, a mission's kit) is moved 3 m, hidden and put back, and its boxes must follow each time.
async function follows(h, label) {
  const r = await h.g(async () => {
    const G = window.__game, T = window.__dbg.level.nav.things, out = { tracked: 0, bad: [] };
    if (!T) return out;
    const at = (t) => t.ids.map((id) => T.boxes.get(id)).filter(Boolean).map((b) => [b.x, b.z]);
    const mid = (l) => l.length ? [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length] : null;
    for (const t of [...T.tracked]) {
      const o = t.obj, inner = o.children[0] || o, name = t.opts.owner || o.name;
      const a = mid(at(t));
      if (!a) continue;
      out.tracked++;
      o.position.x += 3; await G.run(1, { state: false });
      const b = mid(at(t));
      inner.visible = false; await G.run(1, { state: false });
      const gone = at(t).length;
      inner.visible = true; o.position.x -= 3; await G.run(1, { state: false });
      const c = mid(at(t));
      if (!b || Math.abs(b[0] - a[0] - 3) > 0.3 || Math.abs(b[1] - a[1]) > 0.3) out.bad.push(name + ': flyttad 3 m, fotavtrycket ' + (b ? (b[0] - a[0]).toFixed(2) + ' m' : 'borta'));
      if (gone) out.bad.push(name + ': gömd, ' + gone + ' lådor kvar');
      if (!c || Math.hypot(c[0] - a[0], c[1] - a[1]) > 0.3) out.bad.push(name + ': tillbaka, fotavtrycket inte');
    }
    return out;
  });
  all.follows[label] = r;
  console.log(`följer ${label}: ${r.tracked} följda saker flyttade, gömda och ställda tillbaka; fotavtrycket följde inte ${r.bad.length}` + (r.bad.length ? '\n   ' + r.bad.join('\n   ') : ''));
}

// the side quests' sets (what they put in the street) as places of their own, she standing beside them
const sets = (h) => h.g(() => {
  const sd = window.__game.sido && window.__game.sido();
  if (!sd) return [];
  const nav = window.__dbg.level.nav, W = nav.fw || nav.w, H = nav.fh || nav.h, x0 = nav.fx0 ?? nav.x0, z0 = nav.fz0 ?? nav.z0, here = (c) => c.x >= x0 && c.z >= z0 && c.x < x0 + W * nav.cell && c.z < z0 + H * nav.cell;
  return (sd.quests || []).filter((q) => q._setAt && here(q._setAt.center)).map((q) => { const c = q._setAt.center, r = q._setAt.radius, p = sd.snap(c.x + r + 1, c.z + 1); return ['sido_' + q.id, +p.x.toFixed(1), +p.z.toFixed(1), 270, null]; });
});

if (AREAS.includes('gamla')) {
  let h = await open('');
  await reach(h, 'gamla stan');
  for (const p of GAMLA) if (want(p[0])) await place(h, p);
  for (const p of await sets(h)) if (want(p[0]) || want('sido')) await place(h, p);
  // (on a page of its own: after the places she may be in a talk or a minigame, and then she stands still)
  if (INNE) { await h.page.close(); h = await open(''); await follows(h, 'gamla stan'); await inside(h, 'gamla stan'); }
  await h.page.close();
}
if (AREAS.includes('skepps') && SKEPPS.some((p) => want(p[0]))) {
  const h = await open('&farja=1&farjetid=12&kastell=alla&vaktare=0')   // (the guardian on Kastellholmsbron has its own judge, vaktare_spel.mjs: with it the island's goals are behind its program);
  // over on the ferry; again whenever a place by the pier has taken her back (the ferry runs by its timetable)
  const over = async () => {
    if ((await h.g(() => window.__game.region().id)) === 'skeppsholmen') return false;
    await h.g(() => { window.__game.setInput(null); window.__game.auto(null); window.__game.ferry('skeppsholmen'); });
    for (let i = 0; i < 400; i++) { await h.K.advance(0.5); const r = await h.g(() => window.__game.region()); if (r.id === 'skeppsholmen' && r.phase === 'play') break; }
    await h.K.settle();
    return true;
  };
  await over();
  // the brontosaurs (bronto.js) stand at their trees while she is pushed at things; a place beside the first one
  const bronto = await h.g(async () => {
    const B = window.__game.brontos && window.__game.brontos();
    if (!B) return null;
    await B.ready;
    for (const b of B.list) b.left = 1e9;
    const b = B.list[0];
    return b ? [b.x + Math.cos(b.heading) * 6, b.z - Math.sin(b.heading) * 6, b.home.x, b.home.z] : null;
  });
  if (bronto) SKEPPS.push(['bronto', bronto[0], bronto[1], Math.atan2(bronto[2] - bronto[0], -(bronto[3] - bronto[1])) * 180 / Math.PI, 'stand']);
  await reach(h, 'skeppsholmen');
  for (const p of SKEPPS) {
    if (!want(p[0])) continue;
    await place(h, p);
    // (a place she left on the ferry was not measured to its end: said, and counted as a fault)
    if (await over()) { console.log(`   ${p[0]}: färjan tog henne tillbaka under mätningen`); all.errors.push(p[0] + ': hon åkte med färjan under mätningen'); }
  }
  for (const p of await sets(h)) if (want(p[0]) || want('sido')) { await place(h, p); await over(); }
  if (bronto && want('bronto')) await brontoWay(h);
  if (INNE) { await follows(h, 'skeppsholmen'); await inside(h, 'skeppsholmen'); }
  await h.page.close();
}
await browser.close();

// ---- the table over all places
const sum = { street: { seconds: 0, frames: 0, events: {}, pairs: {} }, push: { seconds: 0, frames: 0, events: {}, pairs: {} } };
const kinds = {};   // kind -> gait -> { tries, through, stop, slide, stuck, shake }
const add = (to, r, name) => {
  to.seconds += r.seconds; to.frames += r.frames;
  to.present = to.present || {}; for (const [k, v] of Object.entries(r.present || {})) to.present[k] = (to.present[k] || 0) + v;
  for (const key of ['events', 'pairs']) for (const [k, a] of Object.entries(r[key])) {
    const t = to[key][k] || (to[key][k] = { n: 0, through: 0, graze: 0, frames: 0, at: [] });
    t.n += a.n; t.through += a.through; t.graze += a.graze || 0; t.frames += a.frames;
    for (const p of a.at) if (t.at.length < 8) t.at.push([p[0], p[1], p[2], p[3], name]);
  }
};
const looseBy = {};
for (const [name, p] of Object.entries(all.places)) {
  add(sum.street, p.street, name);
  for (const [g, r] of Object.entries(p.pushReport || {})) {
    add(sum.push, r, name);
    for (const [kind, row] of Object.entries(p.push[g].by)) { const t = (kinds[kind] || (kinds[kind] = {}))[g] || (kinds[kind][g] = { tries: 0, through: 0, stop: 0, slide: 0, stuck: 0, shake: 0 }); for (const k of ['tries', 'stop', 'slide', 'stuck', 'shake']) t[k] += row[k]; t.through += row.through || 0; }
    for (const [k, a] of Object.entries(r.events)) { const q = /^hjälten(?: på cykel)? genom (.+)$/.exec(k); if (!q || !a.through) continue; const t = (kinds[q[1]] || (kinds[q[1]] = {}))[g] || (kinds[q[1]][g] = { tries: 0, through: 0, stop: 0, slide: 0, stuck: 0, shake: 0 }); t.through += a.through; }
  }
  for (const l of p.loose) { const a = looseBy[l.kind] || (looseBy[l.kind] = { n: 0, m2: 0, at: [] }); a.n++; a.m2 += l.m2; if (a.at.length < 4) a.at.push(`${name} ${l.x}, ${l.z} (${l.w} x ${l.d} m)`); }
}
sum.street.seconds = +sum.street.seconds.toFixed(1); sum.push.seconds = +sum.push.seconds.toFixed(1);
console.log('\n== Geometri utan kollisionsform (på rutor hon får gå), per slag ==');
for (const [k, a] of Object.entries(looseBy).sort((a, b) => b[1].m2 - a[1].m2)) console.log(`${k} | ${a.n} saker | ${a.m2.toFixed(1)} m² | ${a.at.join('; ')}`);
console.log('\n== Gatan som den är (genomgångar per minut, värst först) ==\n' + sondTable(sum.street));
if (TRYCK) {
  console.log('\n== Hon kommer rakt på sakerna och 35 grader snett (' + GANG.join(', ') + ') ==\n' + sondTable(sum.push));
  console.log('\nSlag | gång | försök | går igenom | stannar | glider längs | fastnar | darrar');
  for (const [kind, by] of Object.entries(kinds).sort((a, b) => a[0].localeCompare(b[0]))) for (const [g, t] of Object.entries(by)) console.log(`${kind} | ${g} | ${t.tries} | ${t.through} | ${t.stop} | ${t.slide} | ${t.stuck} | ${t.shake}`);
  const flat = (key) => Object.entries(all.places).flatMap(([n, p]) => Object.entries(p.push || {}).flatMap(([g, r]) => r[key].map((s) => `${n} ${g} ${s.kind} ${s.x}, ${s.z}` + (s.moved !== undefined ? ` (${s.moved} m${s.from ? ', från ' + s.from.join(', ') : ''})` : ` (väg ${s.way} m, kom ${s.net} m, från ${(s.from || []).join(', ')})`))));
  const stuck = flat('stuck'), shake = flat('shake');
  all.stuck = stuck.length; all.shake = shake.length;
  console.log(`fast efter trycket: ${stuck.length}` + (stuck.length ? '\n   ' + stuck.slice(0, 20).join('\n   ') : ''));
  console.log(`darrar mot saken: ${shake.length}` + (shake.length ? '\n   ' + shake.slice(0, 20).join('\n   ') : ''));
}
all.sum = sum; all.looseBy = looseBy; all.kinds = kinds;
fs.writeFileSync(path.join(OUT, TAG + '.json'), JSON.stringify(all));
if (all.errors.length) console.log('sidfel: ' + all.errors.length + '\n   ' + [...new Set(all.errors)].slice(0, 6).join('\n   '));
const through = (r, re) => Object.entries(r.events).filter(([k]) => re.test(k)).reduce((s, [, a]) => s + a.through, 0);
// (and through a thing that is only a box, a brontosaur: push() counts those itself)
const boxThrough = Object.values(all.places).reduce((s, p) => s + Object.values(p.push || {}).reduce((q, r) => q + (r.boxThrough || []).length, 0), 0);
const heroThrough = through(sum.street, /^hjälten/) + through(sum.push, /^hjälten/) + boxThrough;
const folkThrough = through(sum.street, /^(folk|följe|sidoperson) /);
// the dinosaurs through things, in the street as it is and while she comes at the things. Not through
// houses and rooms: a triceratops that rams a shop's door and a T. rex with its head through a
// front are the game's own break-ins (director.js house_breakin, breakin.js), counted apart
const dinoThrough = through(sum.street, /^dinosaurie genom (?!hus$|rum$)/) + through(sum.push, /^dinosaurie genom (?!hus$|rum$)/);
const dinoHouse = through(sum.street, /^dinosaurie genom (hus|rum)$/) + through(sum.push, /^dinosaurie genom (hus|rum)$/);
const animalThrough = through(sum.street, /^(djur|hunden) /) + through(sum.push, /^(djur|hunden) /);
const emptyM2 = Object.values(all.places).reduce((s, p) => s + (p.empty ? p.empty.m2 : 0), 0);
// MOT=<tag>: the goals that tag's run could not reach either are not this code's (a place that is a thing's own middle)
const mot = process.env.MOT && fs.existsSync(path.join(OUT, process.env.MOT + '.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, process.env.MOT + '.json'))) : null;
const old = new Set(mot ? Object.values(mot.reach || {}).flatMap((r) => r.bad.map((b) => b[0])) : []);
for (const r of Object.values(all.reach)) { r.same = r.bad.filter((b) => old.has(b[0])); r.bad = r.bad.filter((b) => !old.has(b[0])); if (r.same.length) console.log(`nås inte, inte heller i ${process.env.MOT}: ${r.same.map((b) => b[0]).join(', ')}`); }
const unreached = Object.values(all.reach).reduce((s, r) => s + r.bad.length + (r.cuts || []).length, 0);
const shut = Object.values(all.inside).reduce((s, r) => s + r.bad.length + r.taken.length, 0);
const lost = Object.values(all.follows).reduce((s, r) => s + r.bad.length, 0);
for (const [n, r] of Object.entries(all.reach)) for (const c of r.cuts || []) console.log(`stänger vägen (${n}): ${c.owner} ${c.x}, ${c.z}`);
console.log(`\nDomare: hjälten genom saker ${heroThrough}, fast ${all.stuck || 0}, darrar ${all.shake || 0}, instängd ${shut}, fotavtryck som inte följde ${lost}, folk genom saker ${folkThrough}, dinosaurier genom saker ${dinoThrough} (genom hus och rum, inbrotten: ${dinoHouse}), gårdens djur genom saker ${animalThrough}, tom mark i fotavtryck ${emptyM2.toFixed(1)} m², mål som inte nås ${unreached}, sidfel ${all.errors.length}`);
process.exit(heroThrough || all.stuck || shut || lost || folkThrough || dinoThrough || unreached || all.errors.length ? 1 : 0);
