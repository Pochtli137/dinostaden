// Bakes the level's own loose geometry into things.json (docs/kod.md Kollisioner): what the
// tiles' meshes have standing on cells the nav lets her walk (the picnic tables in
// Storkyrkoskolan's yard, the edges of the rooms' furniture, a pillar), as boxes that
// obstacles.js loads with the area (loadBaked) and makes solid. The nav files are not touched.
// The probe (kollision_sond.mjs) reads the geometry: the game walks the area in a grid, STEP m
// apart, and at each stop every joined part of level geometry on walkable cells becomes a box,
// turned to fit. Run again after the tiles or the nav are built again (as pvs_bake.mjs).
//   scripts/slot.sh node scripts/kollision_baka.mjs            (from web/)   URL=http://127.0.0.1:5195
//   O=gamla|skepps   UT=<file> (default: public/assets/<area>/things.json)   STEP=40   GLES=0 | GLES_M2=4 GLES_FYLL=0.5 GLES_BLOCK=4
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';
import { installSond } from './kollision_sond.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const AREA = process.env.O || 'gamla';
const STEP = +(process.env.STEP || 40);
const HALF = STEP / 2 + 12;
const WAIT_R = Math.max(HALF * 1.5, 110);   // m from the stop: the tiles waited for (she stands within STEP * 0.75 of it, and the game loads to 150 m from her)
const FOLDER = AREA === 'skepps' ? 'regions/skeppsholmen' : 'city';
// GRANSKA=1: nothing is baked. The area as the game has it (the side quests, the dressing, the things
// already baked) is walked the same way and every kind of geometry still standing on cells she may
// walk is listed: what has geometry and no footprint, over the whole area.
const AUDIT = process.env.GRANSKA === '1';
const UT = process.env.UT || (AUDIT ? path.resolve(here, '../../blender/cache/kollision', `granskning_${process.env.TAG || 'nu'}_${AREA}.json`) : path.resolve(here, '../public/assets', FOLDER, 'things.json'));
// the level's own kinds (the probe's names): the houses and what is built with them, the rooms and their furniture
const KINDS = AUDIT ? '.' : '^(hus|husdetalj|lykta|möbel inne|rum|del/|nivå/)';
// a part whose fitted box is at least m2 large and holds less than `fill` of cells is cut in blocks of `block` cells (0.125 m) a side
// GLES=0: not cut (one box a part, as before 2026-12-05)
const SPARSE = { m2: process.env.GLES === '0' ? 1e9 : +(process.env.GLES_M2 || 4), fill: +(process.env.GLES_FYLL || 0.5), block: +(process.env.GLES_BLOCK || 4) };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
// saker=0: without the file this run writes; nothing else put out (no side quests, no dressing, no missions)
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0${AUDIT ? '&kastell=alla' : '&sido=0&gatuliv=0&kastell=0&saker=0'}&hjalte=tjej${AREA === 'skepps' ? '&farja=1&farjetid=12' : ''}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const K = klocka(page);
await K.take();
await g(() => { window.__game.immortal(true); window.__game.quiet(true); });
if (AREA === 'skepps') {
  await g(() => window.__game.ferry('skeppsholmen'));
  for (let i = 0; i < 400; i++) { await K.advance(0.5); const r = await g(() => window.__game.region()); if (r.id === 'skeppsholmen' && r.phase === 'play') break; }
}
await installSond(page, { HALF, rooms: true, REBUILD_M: 1e9, REBUILD_S: 1e9 });
await g(() => { window.__kol.on = false; });
const bounds = await g(() => { const d = window.__dbg.level.data; return d.bounds; });
const stops = [];
// (to the bounds' far edges: a stop's parts are those within STEP / 2 of it, and the last 9.5 m of
// Gamla stan's south, the quay at Vattentorget, lay beyond the last row until 2026-12-05)
for (let z = bounds.min[1] + STEP / 2; z - STEP / 2 < bounds.max[1]; z += STEP) for (let x = bounds.min[0] + STEP / 2; x - STEP / 2 < bounds.max[0]; x += STEP) stops.push([x, z]);
const boxes = [], kinds = [], t0 = Date.now();
let done = 0, skipped = 0, cut = 0;
for (const [x, z] of stops) {
  // she stands on the nearest cell she may; no ground within the stop: nothing to find there
  const at = await g(([x, z, R]) => {
    const L = window.__dbg.level, nav = L.nav;
    if (nav.recentre) nav.recentre(x, z, true);
    const k = nav.nearestOk(x, z, 1, R);
    if (k < 0) return null;
    const p = [nav.cx(k), nav.cz(k)];
    window.__game.teleport(p[0], p[1], 0);
    return p;
  }, [x, z, STEP * 0.75]);
  if (!at) { skipped++; continue; }
  // every tile that reaches the stop's window shown (the streaming goes on the wall clock). WAIT_R, not the
  // window: a landmark is one tile's and may stand far outside it (the station, 150 m long, is t-4_2's: its column
  // at Mälartorget, 54 m beyond the tile, was not there yet at the stop that owns it and got no box until 2026-12-13)
  for (let i = 0; i < 300; i++) {
    const ok = await g(([x, z, r]) => { const L = window.__dbg.level; return !L.tiles || L.tiles.every((t) => t.state === 'shown' || t.state === 'failed' || L._dist(t, x, z) > r); }, [x, z, WAIT_R]);
    if (ok) break;
    await page.waitForTimeout(100);
    await g(() => window.__game.run(1 / 60, { state: false }));
  }
  const found = await g(([x, z, step, kindsRe, sparse]) => {
    const K = window.__kol, O = K.O, N = Math.round((O.HALF * 2) / O.CELL), nav = window.__dbg.level.nav;
    K.build(x, z);
    const re = new RegExp(kindsRe), seen = new Uint8Array(N * N), out = [], st = [];
    const open = (k) => { const j = k % N, i = (k - j) / N; return nav.ok(K.x0 + (j + 0.5) * O.CELL, K.z0 + (i + 0.5) * O.CELL, 1); };
    for (let k0 = 0; k0 < N * N; k0++) {
      const id = K.grid[k0];
      if (!id || seen[k0]) continue;
      seen[k0] = 1;
      if (!re.test(K.kinds[id]) || !open(k0)) continue;
      const cells = [];
      st.push(k0);
      while (st.length) {
        const k = st.pop(), j = k % N, i = (k - j) / N;
        cells.push(k);
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj, ii = i + di;
          if (jj < 0 || ii < 0 || jj >= N || ii >= N) continue;
          const q = ii * N + jj;
          if (seen[q] || K.grid[q] !== id) continue;
          seen[q] = 1;
          if (open(q)) st.push(q);
        }
      }
      if (cells.length < 2) continue;
      // the tightest box round the cells over the turns 0, 5 .. 85 degrees
      let best = null;
      for (let deg = 0; deg < 90; deg += 5) {
        const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (const k of cells) { const j = k % N, i = (k - j) / N, u = j * ca + i * sa, v = -j * sa + i * ca; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
        const area = (u1 - u0 + 1) * (v1 - v0 + 1);
        if (!best || area < best.area * 0.97) best = { a, ca, sa, u0, u1, v0, v1, area };
      }
      const um = (best.u0 + best.u1) / 2, vm = (best.v0 + best.v1) / 2;
      const bx = K.x0 + (um * best.ca - vm * best.sa + 0.5) * O.CELL, bz = K.z0 + (um * best.sa + vm * best.ca + 0.5) * O.CELL;
      // each part belongs to the stop its middle lies in
      if (Math.abs(bx - x) > step / 2 || Math.abs(bz - z) > step / 2) continue;
      // A large part that fills little of its box (the foot of a rock along a quay, a curved
      // kerb: one box would take the ground beside it): cut in blocks of BLOCK cells a side in
      // the fitted frame, each as tight as its own cells.
      if (best.area * O.CELL * O.CELL >= sparse.m2 && cells.length / best.area < sparse.fill) {
        const blocks = new Map(), B = sparse.block;
        for (const k of cells) {
          const j = k % N, i = (k - j) / N, u = j * best.ca + i * best.sa, v = -j * best.sa + i * best.ca;
          const key = Math.floor((u - best.u0) / B) * 65536 + Math.floor((v - best.v0) / B);
          const b = blocks.get(key);
          if (!b) blocks.set(key, [u, u, v, v, 1]);
          else { if (u < b[0]) b[0] = u; if (u > b[1]) b[1] = u; if (v < b[2]) b[2] = v; if (v > b[3]) b[3] = v; b[4]++; }
        }
        for (const b of blocks.values()) {
          const um = (b[0] + b[1]) / 2, vm = (b[2] + b[3]) / 2;
          out.push([K.x0 + (um * best.ca - vm * best.sa + 0.5) * O.CELL, K.z0 + (um * best.sa + vm * best.ca + 0.5) * O.CELL, (b[1] - b[0] + 1) * O.CELL / 2, (b[3] - b[2] + 1) * O.CELL / 2, -best.a * 180 / Math.PI, K.kinds[id], b[4], 1]);
        }
        continue;
      }
      out.push([bx, bz, (best.u1 - best.u0 + 1) * O.CELL / 2, (best.v1 - best.v0 + 1) * O.CELL / 2, -best.a * 180 / Math.PI, K.kinds[id], cells.length]);
    }
    return out;
  }, [x, z, STEP, KINDS, SPARSE]);
  for (const b of found) {
    let ki = kinds.indexOf(b[5]);
    if (ki < 0) { ki = kinds.length; kinds.push(b[5]); }
    boxes.push([+b[0].toFixed(2), +b[1].toFixed(2), +b[2].toFixed(3), +b[3].toFixed(3), Math.round(b[4]), ki]);
    if (b[7]) cut++;
  }
  done++;
  if (done % 20 === 0) console.log(`${done} stopp av ${stops.length - skipped} kvar att räkna, ${boxes.length} lådor, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
await browser.close();
const per = {};
for (const b of boxes) per[kinds[b[5]]] = (per[kinds[b[5]]] || 0) + 1;
fs.writeFileSync(UT, JSON.stringify({
  note: 'web/scripts/kollision_baka.mjs: the level\'s own geometry standing on walkable cells, as boxes [x, z, half width, half depth, turn about y in degrees, kind]; loaded by obstacles.js loadBaked. Bake again after the tiles or the nav are built again.',
  band: [0.25, 1.2], step: STEP, kinds, boxes,
}));
if (AUDIT) {
  const m2 = {};
  for (const b of boxes) m2[kinds[b[5]]] = (m2[kinds[b[5]]] || 0) + b[2] * b[3] * 4;
  console.log('Slag | saker utan fotavtryck | m² (lådans)');
  for (const [k, n] of Object.entries(per).sort((a, b) => m2[b[0]] - m2[a[0]])) console.log(`${k} | ${n} | ${m2[k].toFixed(1)}`);
}
console.log(`${UT}: ${boxes.length} lådor (${cut} av dem bitar av glesa former) från ${done} stopp (${skipped} utan mark), ${((Date.now() - t0) / 1000).toFixed(0)} s; ${Object.entries(per).map(([k, n]) => k + ' ' + n).join(', ')}`);
