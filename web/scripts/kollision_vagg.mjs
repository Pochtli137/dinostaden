// The front of a landmark's wall as footprints (docs/kod.md Kollisioner): where a built wall's face stands
// outside the line that stops her (the nav's wall segment) by less than her radius, she has no cell there, the
// bake (kollision_baka.mjs) never sees it and she walks with her side in the wall. The station's arcade on
// Munkbroleden: the grille 0.17 m and the tile panels 0.23 m outside the outline (blender/landmarks/arkad.py).
// This reads the landmark's real geometry in the band a body walks into, along every wall segment it stands
// at, and writes one box per run of wall with the same depth, from the line out to the face, into city.json
// `solids` (obstacles.js loadBaked makes them solid). What stands further out than her radius (the columns) is
// the bake's. Run again after the landmark or the walls are built again, as kollision_baka.mjs.
//   scripts/slot.sh node scripts/kollision_vagg.mjs            (from web/)   URL=http://127.0.0.1:5195
//   LM=tunnelbanan (the landmark's node, t-?_?_lm_<LM>)  VID=-203,177 (where she stands while it is read)
//   TORR=1 (nothing written)  MIN=0.1 (m: a face nearer the line than this is left)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const LM = process.env.LM || 'tunnelbanan';
const AT = (process.env.VID || '-203,177').split(',').map(Number);
const MIN = +(process.env.MIN || 0.1);
const CITY = path.resolve(here, '../public/assets/city/city.json');

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('pageerror: ' + e.message));
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const K = klocka(page);
await K.take();
await page.evaluate(([x, z]) => { const G = window.__game, nav = window.__dbg.level.nav; G.immortal(true); G.quiet(true); if (nav.recentre) nav.recentre(x, z, true); G.teleport(x, z, 0); }, AT);
await K.settle();
await page.evaluate(() => window.__game.run(1, { state: false }));

const res = await page.evaluate(([LM, MIN]) => {
  const D = window.__dbg, nav = D.level.nav, THREE = D.THREE;
  const BAND = [0.25, 1.2], R = 0.35, STEP = 0.125, SAME = 0.02, REACH = 0.05;
  // the landmark's triangles in the band, in plan
  const tris = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], re = new RegExp('_lm_' + LM + '$');
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  D.scene.updateMatrixWorld(true);
  D.scene.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    let lm = false;
    for (let p = o; p; p = p.parent) if (re.test(p.name || '')) lm = true;
    if (!lm) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, nt = idx ? idx.count / 3 : pos.count / 3;
    for (let f = 0; f < nt; f++) {
      for (let q = 0; q < 3; q++) v[q].fromBufferAttribute(pos, idx ? idx.getX(f * 3 + q) : f * 3 + q).applyMatrix4(o.matrixWorld);
      if (Math.max(v[0].y, v[1].y, v[2].y) < BAND[0] || Math.min(v[0].y, v[1].y, v[2].y) > BAND[1]) continue;
      tris.push([v[0].x, v[0].z, v[1].x, v[1].z, v[2].x, v[2].z]);
      for (const p of v) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z; }
    }
  });
  if (!tris.length) return { tris: 0 };
  const boxes = [], walls = [];
  for (let i = 0; i < nav.nWalls; i++) {
    const w = nav.solid[i], L = Math.hypot(w[2] - w[0], w[3] - w[1]);
    if (L < 1 || Math.max(w[0], w[2]) < x0 - 1 || Math.min(w[0], w[2]) > x1 + 1 || Math.max(w[1], w[3]) < z0 - 1 || Math.min(w[1], w[3]) > z1 + 1) continue;
    const ux = (w[2] - w[0]) / L, uz = (w[3] - w[1]) / L, nx = -uz, nz = ux;
    // the landmark's spans along this wall: [from, to, how far out] on either side of it, within her radius
    const spans = [[], []];
    for (const t of tris) {
      let a0 = Infinity, a1 = -Infinity, d0 = Infinity, d1 = -Infinity;
      for (let q = 0; q < 3; q++) { const dx = t[q * 2] - w[0], dz = t[q * 2 + 1] - w[1], a = dx * ux + dz * uz, d = dx * nx + dz * nz; if (a < a0) a0 = a; if (a > a1) a1 = a; if (d < d0) d0 = d; if (d > d1) d1 = d; }
      if (a1 < 0 || a0 > L || d1 > R + REACH || d0 < -R - REACH) continue;   // (further out than her radius: the bake's)
      if (d1 > 0.02) spans[0].push([a0, a1, d1]);
      if (d0 < -0.02) spans[1].push([a0, a1, -d0]);
    }
    // the side the landmark's front stands on is the side she walks on: ground of hers within 1 m of the line
    for (const side of [0, 1]) {
      const sg = side ? -1 : 1, sp = spans[side];
      if (sp.length < 4) continue;
      let run = null, n = 0;
      const done = () => {
        if (run && run.a1 - run.a0 >= 0.25 && run.hers) {
          const am = (run.a0 + run.a1) / 2, dm = run.d / 2;
          // box: half width along the wall, half depth out of it; rot as things.json (degrees, local x = (cos, -sin))
          boxes.push([+(w[0] + ux * am + sg * nx * dm).toFixed(3), +(w[1] + uz * am + sg * nz * dm).toFixed(3), +((run.a1 - run.a0) / 2).toFixed(3), +dm.toFixed(3), +(Math.atan2(-uz, ux) * 180 / Math.PI).toFixed(1), LM]);
          n++;
        }
        run = null;
      };
      for (let a = 0; a <= L + 1e-6; a += STEP) {
        let d = 0;
        for (const s of sp) if (a >= s[0] - 1e-3 && a <= s[1] + 1e-3 && s[2] > d) d = s[2];
        if (d < MIN) { done(); continue; }
        // (a wall nobody can come to, the landmark's own inside or a face against another house, gets no box)
        let hers = false;
        for (const out of [0.4, 0.6, 0.85]) if (nav.ok(w[0] + ux * a + sg * nx * out, w[1] + uz * a + sg * nz * out, 1)) hers = true;
        if (run && Math.abs(d - run.d0) <= SAME) { run.a1 = a; run.d = Math.max(run.d, d); run.hers = run.hers || hers; }
        else { done(); run = { a0: a, a1: a, d0: d, d, hers }; }
      }
      done();
      if (n) walls.push({ i, side, from: [+w[0].toFixed(2), +w[1].toFixed(2)], to: [+w[2].toFixed(2), +w[3].toFixed(2)], boxes: n });
    }
  }
  return { tris: tris.length, bounds: [x0, z0, x1, z1].map((q) => +q.toFixed(1)), boxes, walls };
}, [LM, MIN]);
await browser.close();

if (!res.tris) { console.log(`kollision_vagg: ingen geometri i ${LM} vid ${AT.join(', ')}`); process.exit(1); }
const by = {};
for (const b of res.boxes) { const k = (b[3] * 2).toFixed(2); by[k] = (by[k] || 0) + b[2] * 2; }
console.log(`kollision_vagg ${LM}: ${res.tris} trianglar i bandet (${res.bounds.join(', ')}), ${res.walls.length} väggar, ${res.boxes.length} lådor, ${res.boxes.reduce((s, b) => s + b[2] * 2, 0).toFixed(1)} m vägg`);
console.log('   djup m: längd m | ' + Object.entries(by).sort().map(([k, m]) => `${k}: ${m.toFixed(1)}`).join(', '));
for (const w of res.walls) console.log(`   vägg ${w.i} ${w.from.join(', ')} till ${w.to.join(', ')}: ${w.boxes} lådor`);
if (process.env.TORR === '1') process.exit(0);
// city.json is one line written by the chain's Python: the list is put in as text, last in the file, so nothing else in it changes
let s = fs.readFileSync(CITY, 'utf8').trimEnd();
const lv = JSON.parse(s);
const keep = (lv.solids || []).filter((b) => b[5] !== LM), all = [...keep, ...res.boxes];
if (lv.solids) { const k = s.lastIndexOf(',"solids":['); if (k < 0 || JSON.stringify(JSON.parse('{' + s.slice(k + 1))) !== JSON.stringify({ solids: lv.solids })) { console.log('kollision_vagg: city.json har solids som inte står sist; inget skrivet'); process.exit(1); } s = s.slice(0, k) + '}'; }
s = s.slice(0, -1) + ',"solids":' + JSON.stringify(all) + '}';
JSON.parse(s);
fs.writeFileSync(CITY, s);
console.log(`skrev ${all.length} lådor i ${path.relative(process.cwd(), CITY)} (solids)`);
