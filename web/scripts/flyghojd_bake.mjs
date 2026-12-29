// The height map the flight from Kastellet keeps over (src/flygtur/falt.js, docs/kastellholmen.md D):
// every tile of Skeppsholmen read top-down into 2 m cells, the highest thing in each cell (roofs, tree
// crowns, masts, lamps, the ground itself at 0) as the tiles have it: flat heights, before the hills.
// The game lifts them onto the hills when it reads the file (terrain.js liftAt).
//   scripts/slot.sh node scripts/flyghojd_bake.mjs                        (from web/)
//   URL=http://127.0.0.1:5195  REGION=skeppsholmen   (REGION=gamla_stan: Gamla stan, for the roof flight, docs/takflyg.md)
// Out: public/assets/regions/<region>/flyghojd.bin (one byte a cell, 0.5 m steps, rounded up, row 0 is z0)
//      and flyghojd.json ({ x0, z0, cell, w, h, step }); Gamla stan's in public/assets/city/.
// Bake again after the tiles are rebuilt (as scripts/pvs_bake.mjs). The silhouette blocks are not used:
// they have Kastellet as one 7 m block, and the stair tower is 22.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const REGION = process.env.REGION || 'skeppsholmen';
const GAMLA = REGION === 'gamla_stan';
const OUT = GAMLA ? path.resolve(here, '../public/assets/city') : path.resolve(here, '../public/assets/regions', REGION);
const CELL = 2, STEP = 0.5, MARGIN = 16;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
page.on('pageerror', (e) => console.log('pageerror: ' + e.message));
// (the game on the island, so that the level, its loader and its decoder are the game's own)
await page.goto(`${BASE}/?seed=1&debug=1&shortcut=${GAMLA ? 'stortorget' : 'kastellet'}&hjalte=tjej&sido=0`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const res = await page.evaluate(async ({ CELL, STEP, MARGIN, REGION, GAMLA }) => {
  const level = window.__dbg.level, THREE = window.__dbg.THREE;
  if (!level.base.includes(GAMLA ? '/city/' : REGION)) return { error: 'fel område: ' + level.base };
  const b = level.data.bounds;
  const x0 = Math.floor((b.min[0] - MARGIN) / CELL) * CELL, z0 = Math.floor((b.min[1] - MARGIN) / CELL) * CELL;
  const w = Math.ceil((b.max[0] + MARGIN - x0) / CELL), h = Math.ceil((b.max[1] + MARGIN - z0) / CELL);
  const H = new Float32Array(w * h);
  const put = (x, z, y) => {
    const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL);
    if (i < 0 || j < 0 || i >= w || j >= h) return;
    const k = j * w + i;
    if (y > H[k]) H[k] = y;
  };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4();
  let tris = 0, meshes = 0, top = 0;
  const tri = () => {
    tris++;
    const ymax = Math.max(A.y, B.y, C.y);
    if (ymax > top) top = ymax;
    const minx = Math.min(A.x, B.x, C.x), maxx = Math.max(A.x, B.x, C.x), minz = Math.min(A.z, B.z, C.z), maxz = Math.max(A.z, B.z, C.z);
    // a small one: every cell its box touches, at its highest corner
    if (maxx - minx <= CELL * 2 && maxz - minz <= CELL * 2) {
      for (let x = minx; ; x = Math.min(x + CELL, maxx)) { for (let z = minz; ; z = Math.min(z + CELL, maxz)) { put(x, z, ymax); if (z >= maxz) break; } if (x >= maxx) break; }
      return;
    }
    // a large one: its edges walked, and the cells' middles inside it, at the height it has there
    for (const [P, Q] of [[A, B], [B, C], [C, A]]) {
      const n = Math.max(1, Math.ceil(Math.hypot(Q.x - P.x, Q.z - P.z) / (CELL * 0.4)));
      for (let s = 0; s <= n; s++) { const t = s / n; put(P.x + (Q.x - P.x) * t, P.z + (Q.z - P.z) * t, P.y + (Q.y - P.y) * t); }
    }
    const d = (B.z - C.z) * (A.x - C.x) + (C.x - B.x) * (A.z - C.z);
    if (Math.abs(d) < 1e-9) return;
    const i0 = Math.floor((minx - x0) / CELL), i1 = Math.floor((maxx - x0) / CELL), j0 = Math.floor((minz - z0) / CELL), j1 = Math.floor((maxz - z0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL;
      const u = ((B.z - C.z) * (x - C.x) + (C.x - B.x) * (z - C.z)) / d, v = ((C.z - A.z) * (x - C.x) + (A.x - C.x) * (z - C.z)) / d, q = 1 - u - v;
      if (u < -0.02 || v < -0.02 || q < -0.02) continue;
      put(x, z, u * A.y + v * B.y + q * C.y);
    }
  };
  const mesh = (o, inst) => {
    const g = o.geometry, p = g.attributes.position, ix = g.index;
    const n = ix ? ix.count : p.count;
    for (let k = 0; k < n; k += 3) {
      const a = ix ? ix.getX(k) : k, bb = ix ? ix.getX(k + 1) : k + 1, c = ix ? ix.getX(k + 2) : k + 2;
      A.fromBufferAttribute(p, a).applyMatrix4(inst); B.fromBufferAttribute(p, bb).applyMatrix4(inst); C.fromBufferAttribute(p, c).applyMatrix4(inst);
      tri();
    }
  };
  const skipped = {};
  for (const t of level.tiles) {
    const gltf = await level.loader.loadAsync(level.base + t.glb);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      // the rooms are under their roofs; nothing else is left out
      let p = o, inside = false;
      while (p) { if (/(interiors|int_props|int_caps)$/.test(p.name || '')) inside = true; p = p.parent; }
      if (inside) { skipped.rooms = (skipped.rooms || 0) + 1; return; }
      meshes++;
      if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); mesh(o, M); } }
      else mesh(o, o.matrixWorld);
    });
    gltf.scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
  }
  const out = new Uint8Array(w * h);
  let over = 0;
  for (let k = 0; k < out.length; k++) { const v = Math.ceil(Math.max(0, H[k]) / STEP - 1e-6); if (v > 255) over++; out[k] = Math.min(255, v); }
  let s = '';
  for (let k = 0; k < out.length; k += 0x8000) s += String.fromCharCode.apply(null, out.subarray(k, k + 0x8000));
  // a few known places, to read in the log: the stair tower, the round tower, the terrace, open water
  const at = (x, z) => out[Math.floor((z - z0) / CELL) * w + Math.floor((x - x0) / CELL)] * STEP;
  return { x0, z0, w, h, tris, meshes, top: +top.toFixed(1), over, skipped, tiles: level.tiles.length, b64: btoa(s),
    known: GAMLA ? { stortorget: at(-12, -3), storkyrkan: at(-22, -65), tyska_kyrkan: at(60, 130), slottet: at(60, -200), skeppsbron: at(295, -60) } : { trapptornet: at(1100.2, 255.3), rundtornet: at(1103, 262), terrassen: at(1102, 272), vatten: at(1000, 340), kyrkan: at(700, -100) } };
}, { CELL, STEP, MARGIN, REGION, GAMLA });
await browser.close();
if (res.error) { console.log(res.error); process.exit(1); }
const bin = Buffer.from(res.b64, 'base64');
fs.writeFileSync(path.join(OUT, 'flyghojd.bin'), bin);
fs.writeFileSync(path.join(OUT, 'flyghojd.json'), JSON.stringify({
  file: 'flyghojd.bin', x0: res.x0, z0: res.z0, cell: CELL, w: res.w, h: res.h, step: STEP,
  note: 'The highest thing in each 2 m cell as the tiles have it (flat heights in m over the flat ground, before the hills), one byte a cell in 0.5 m steps rounded up, row 0 is z0. Built by web/scripts/flyghojd_bake.mjs from the tiles; read by web/src/flygtur/falt.js.',
}, null, 1) + '\n');
console.log(`${res.tiles} delar, ${res.meshes} nät, ${res.tris} trianglar, högst ${res.top} m, ${res.w} x ${res.h} celler (${bin.length} byte)${res.over ? ', ' + res.over + ' celler över 127,5 m' : ''}`);
console.log('kända platser (m, platt): ' + JSON.stringify(res.known) + '; utelämnat: ' + JSON.stringify(res.skipped));
