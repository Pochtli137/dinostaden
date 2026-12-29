// Bakes the roofs as a surface she can stand on (docs/takflyg.md): the top of the built houses
// (roof slopes, ridges, dormers, chimneys) as a height per nav cell (0.25 m), read from the tiles'
// own meshes as the game has loaded them and lifted onto the hills as the picture lifts them (each
// vertex by the shader's rule, terrain.js: the ground, the house's level and its own aLiftFix), so
// the height in the files is where the roof is drawn, in metres over the sea. One file per 64 m tile
// that holds any roof, and an index. roofs.js loads the tiles round her. Run again after the tiles
// or the hills are built again.
//   scripts/slot.sh node scripts/tak_baka.mjs            (from web/)   URL=http://127.0.0.1:5195
//   RUTA=x0,z0,x1,z1  the part of the island to bake (default: the sample block east of Stortorget)
//   ALLT=1            the whole island (default: into the game, public/assets/city/roofs)
//   MAT=1             with ALLT=1: written to blender/cache/takflyg/allt to measure, not into the game
//   UT=<folder>       default public/assets/city/roofs
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const ALL = process.env.ALLT === '1';
const UT = process.env.UT || (ALL && process.env.MAT === '1' ? path.resolve(here, '../../blender/cache/takflyg/allt') : path.resolve(here, '../public/assets/city/roofs'));
const RECT = (process.env.RUTA || '-20,-90,110,30').split(',').map(Number);
const CELL = 0.25, SUB = 2;          // the nav's cell, and samples per cell side
const MIN_H = 2.5;                   // m: lower than this is not a roof (steps, plinths, market stalls)
const Q = 0.02;                      // m per step in the files (Uint16)

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&sido=0&gatuliv=0&kastell=0&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const K = klocka(page);
await K.take();
await g(() => { window.__game.immortal(true); window.__game.quiet(true); });

const meta = await g(() => { const L = window.__dbg.level, n = L.data.nav; return { nav: { x0: n.origin[0], z0: n.origin[1], w: n.w, h: n.h, cell: n.cell }, tiles: L.tiles.map((t) => ({ id: t.id, x0: t.x0, z0: t.z0, x1: t.x1, z1: t.z1 })) }; });
const nav = meta.nav;
// the houses of a tile may reach into the next one: every tile within 16 m of the part is read
const want = meta.tiles.filter((t) => ALL || (t.x1 > RECT[0] - 16 && t.x0 < RECT[2] + 16 && t.z1 > RECT[1] - 16 && t.z0 < RECT[3] + 16));
const grid = new Uint16Array(nav.w * nav.h);
const t0 = Date.now();
let read = 0, tris = 0, fixedTris = 0;
const failed = [];
for (const t of want) {
  const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2;
  const ok = await g(async ([id, cx, cz]) => {
    const L = window.__dbg.level, nv = L.nav;
    if (nv.recentre) nv.recentre(cx, cz, true);
    const k = nv.nearestOk(cx, cz, 1, 60);
    if (k < 0) return 'no ground';
    window.__game.teleport(nv.cx(k), nv.cz(k), 0);
    const tile = L.tiles.find((q) => q.id === id);
    for (let i = 0; i < 600; i++) {
      if (tile.state === 'shown' && tile.root) return 'ok';
      if (tile.state === 'failed') return 'failed';
      await new Promise((r) => setTimeout(r, 50));
      window.__game.run(1 / 60, { state: false });
    }
    return 'timeout ' + tile.state;
  }, [t.id, cx, cz]);
  if (ok !== 'ok') { failed.push(t.id + ': ' + ok); continue; }
  // the top of the tile's house meshes, sampled SUB x SUB per cell, as [j0, i0, w, h, base64 Uint16]
  const part = await g(async ([id, navm, SUB, Q, MIN_H]) => {
    const T = window.__dbg.THREE, L = window.__dbg.level, tile = L.tiles.find((q) => q.id === id);
    // the picture's lift of a city vertex (terrain.js LIFT_GLSL, TERRAIN_CITY): the ground and the house's level
    // read as the texture is, each with the vertex's own fix, blended from the street to 3.5 m up
    const TR = await import('/src/terrain.js'), D = TR.terrainData();
    if (!D || !D.base) return { error: 'no height model' };
    const bil = (a, x, z) => {
      const fx = (x - D.x0) / D.cell - 0.5, fz = (z - D.z0) / D.cell - 0.5;
      const i0 = Math.max(0, Math.min(D.w - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(D.h - 1, Math.floor(fz)));
      const i1 = Math.min(D.w - 1, i0 + 1), j1 = Math.min(D.h - 1, j0 + 1);
      const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0)), w = D.w;
      return (a[j0 * w + i0] * (1 - tx) + a[j0 * w + i1] * tx) * (1 - tz) + (a[j1 * w + i0] * (1 - tx) + a[j1 * w + i1] * tx) * tz;
    };
    const lifted = (v, fix, i) => {
      const k0 = Math.max(0, Math.min(1, (v.y - 0.15) / 3.35)), k = k0 * k0 * (3 - 2 * k0);
      const b = bil(D.base, v.x, v.z) + (fix ? fix.getX(i) : 0), t = bil(D.top, v.x, v.z) + (fix ? fix.getY(i) : 0);
      v.y += b + (t - b) * k;
    };
    const skip = /ground|_int|interiors|lanterns/;
    const meshes = [];
    tile.root.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      for (let p = o; p; p = p.parent) { if (skip.test(p.name || '') || (p.userData && p.userData.variant === 'foto')) return; }
      meshes.push(o);
    });
    tile.root.updateMatrixWorld(true);
    const s = navm.cell / SUB;
    const box = new T.Box3();
    for (const o of meshes) box.expandByObject(o);
    if (box.isEmpty()) return null;
    const j0 = Math.floor((box.min.x - navm.x0) / navm.cell) - 1, i0 = Math.floor((box.min.z - navm.z0) / navm.cell) - 1;
    const w = Math.ceil((box.max.x - navm.x0) / navm.cell) + 1 - j0, h = Math.ceil((box.max.z - navm.z0) / navm.cell) + 1 - i0;
    const ox = navm.x0 + j0 * navm.cell, oz = navm.z0 + i0 * navm.cell;
    const top = new Float32Array(w * h);   // (0 is no roof: every roof is MIN_H over a street, and the streets are over the sea)
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    let n = 0, fixed = 0;
    for (const o of meshes) {
      const pos = o.geometry.attributes.position, idx = o.geometry.index, m = o.matrixWorld, fix = o.geometry.attributes.aLiftFix || null;
      const cnt = idx ? idx.count : pos.count;
      for (let k = 0; k < cnt; k += 3) {
        const ia = idx ? idx.getX(k) : k, ib = idx ? idx.getX(k + 1) : k + 1, ic = idx ? idx.getX(k + 2) : k + 2;
        a.fromBufferAttribute(pos, ia).applyMatrix4(m);
        b.fromBufferAttribute(pos, ib).applyMatrix4(m);
        c.fromBufferAttribute(pos, ic).applyMatrix4(m);
        // lower than MIN_H over the flat street is not a roof (steps, plinths, market stalls)
        if (Math.max(a.y, b.y, c.y) < MIN_H) continue;
        lifted(a, fix, ia); lifted(b, fix, ib); lifted(c, fix, ic);
        fixed += fix ? 1 : 0;
        n++;
        const den = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
        const u0 = Math.floor((Math.min(a.x, b.x, c.x) - ox) / s), u1 = Math.floor((Math.max(a.x, b.x, c.x) - ox) / s);
        const v0 = Math.floor((Math.min(a.z, b.z, c.z) - oz) / s), v1 = Math.floor((Math.max(a.z, b.z, c.z) - oz) / s);
        if (Math.abs(den) < 1e-9) {
          // a wall seen from above (no area): its top edge, at the samples its line passes
          const E = [[a, b], [b, c], [c, a]];
          for (const [p, q] of E) {
            const len = Math.hypot(q.x - p.x, q.z - p.z), st = Math.max(1, Math.ceil(len / (s * 0.5)));
            for (let e = 0; e <= st; e++) {
              const f = e / st, x = p.x + (q.x - p.x) * f, z = p.z + (q.z - p.z) * f, y = p.y + (q.y - p.y) * f;
              const jj = Math.floor((x - ox) / navm.cell), ii = Math.floor((z - oz) / navm.cell);
              if (jj >= 0 && ii >= 0 && jj < w && ii < h && y > top[ii * w + jj]) top[ii * w + jj] = y;
            }
          }
          continue;
        }
        for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
          const x = ox + (u + 0.5) * s, z = oz + (v + 0.5) * s;
          const l1 = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / den, l2 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den, l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const y = l1 * a.y + l2 * b.y + l3 * c.y;
          const jj = Math.floor(u / SUB), ii = Math.floor(v / SUB);
          if (jj >= 0 && ii >= 0 && jj < w && ii < h && y > top[ii * w + jj]) top[ii * w + jj] = y;
        }
      }
    }
    const q = new Uint16Array(w * h);
    for (let k = 0; k < q.length; k++) q[k] = top[k] > 0 ? Math.max(1, Math.min(65535, Math.round(top[k] / Q))) : 0;
    let bin = '';
    const u8 = new Uint8Array(q.buffer);
    for (let k = 0; k < u8.length; k += 32768) bin += String.fromCharCode.apply(null, u8.subarray(k, k + 32768));
    return { j0, i0, w, h, tris: n, fixed, meshes: meshes.length, b64: btoa(bin) };
  }, [t.id, nav, SUB, Q, MIN_H]);
  if (!part) continue;
  if (part.error) throw new Error(part.error);
  const buf = Buffer.from(part.b64, 'base64');
  const q = new Uint16Array(buf.buffer, buf.byteOffset, buf.length / 2);
  for (let i = 0; i < part.h; i++) for (let j = 0; j < part.w; j++) {
    const J = part.j0 + j, I = part.i0 + i;
    if (J < 0 || I < 0 || J >= nav.w || I >= nav.h) continue;
    const v = q[i * part.w + j];
    if (v > grid[I * nav.w + J]) grid[I * nav.w + J] = v;
  }
  read++; tris += part.tris; fixedTris += part.fixed;
  process.stdout.write(`\r${read}/${want.length} tiles, ${(tris / 1e6).toFixed(2)} M triangles, ${((Date.now() - t0) / 1000).toFixed(0)} s   `);
}
console.log('');
// where she may walk on the ground nothing is a roof (an arch over a street, a sign)
const mask = await g(() => { const n = window.__dbg.level.nav; let s = ''; const m = n.full || n.mask; for (let k = 0; k < m.length; k += 32768) s += String.fromCharCode.apply(null, m.subarray(k, k + 32768)); return btoa(s); });
await browser.close();
const walk = Buffer.from(mask, 'base64');
if (walk.length !== nav.w * nav.h) throw new Error('the nav mask is not the island\'s: ' + walk.length);
let cells = 0, cleared = 0;
for (let k = 0; k < grid.length; k++) {
  if (!grid[k]) continue;
  if (walk[k] & 1) { grid[k] = 0; cleared++; } else cells++;
}
// how steep the roofs are: the slope of every roof cell from its neighbours 0.5 m away (a neighbour more than
// STEP_M off is another roof or the street, not this slope), in the classes the game's rules use
const STEP_M = 0.75, D = 2;
const hAt = (I, J) => (I < 0 || J < 0 || I >= nav.h || J >= nav.w ? 0 : grid[I * nav.w + J] * Q);
const cls = { flat12: 0, to25: 0, to40: 0, to56: 0, over56: 0, lone: 0 };
for (let I = 0; I < nav.h; I++) for (let J = 0; J < nav.w; J++) {
  const h0 = hAt(I, J);
  if (!h0) continue;
  const side = (a, b) => { const ha = hAt(I + a[0], J + a[1]), hb = hAt(I + b[0], J + b[1]); const oa = ha && Math.abs(ha - h0) < STEP_M * D, ob = hb && Math.abs(hb - h0) < STEP_M * D; return oa && ob ? (ha - hb) / (2 * D * CELL) : oa ? (ha - h0) / (D * CELL) : ob ? (h0 - hb) / (D * CELL) : null; };
  const gx = side([0, D], [0, -D]), gz = side([D, 0], [-D, 0]);
  if (gx === null && gz === null) { cls.lone++; continue; }
  const deg = Math.atan(Math.hypot(gx || 0, gz || 0)) * 180 / Math.PI;
  if (deg <= 12) cls.flat12++; else if (deg <= 25) cls.to25++; else if (deg <= 40) cls.to40++; else if (deg <= 56) cls.to56++; else cls.over56++;
}
const pct = (n) => (100 * n / Math.max(1, cells)).toFixed(1) + ' %';
console.log(`slope of the roof cells: 0-12 deg ${pct(cls.flat12)}, 12-25 ${pct(cls.to25)}, 25-40 ${pct(cls.to40)}, 40-56 ${pct(cls.to56)}, over 56 (she slides) ${pct(cls.over56)}, alone (a chimney, an edge) ${pct(cls.lone)}`);
// the files: a tile that holds a roof cell inside the part, 256 x 256 cells from the tile's corner
fs.mkdirSync(UT, { recursive: true });
for (const f of fs.readdirSync(UT)) if (/\.bin$|^index\.json$/.test(f)) fs.unlinkSync(path.join(UT, f));
const TS = Math.round(64 / CELL);
const out = [];
let bytes = 0, gz = 0, br = 0;
for (const t of meta.tiles) {
  if (!ALL && !(t.x1 > RECT[0] && t.x0 < RECT[2] && t.z1 > RECT[1] && t.z0 < RECT[3])) continue;
  const J0 = Math.round((t.x0 - nav.x0) / CELL), I0 = Math.round((t.z0 - nav.z0) / CELL);
  const a = new Uint16Array(TS * TS);
  let n = 0;
  for (let i = 0; i < TS; i++) for (let j = 0; j < TS; j++) {
    const J = J0 + j, I = I0 + i;
    if (J < 0 || I < 0 || J >= nav.w || I >= nav.h) continue;
    const x = nav.x0 + (J + 0.5) * CELL, z = nav.z0 + (I + 0.5) * CELL;
    if (!ALL && (x < RECT[0] || x > RECT[2] || z < RECT[1] || z > RECT[3])) continue;
    const v = grid[I * nav.w + J];
    if (v) { a[i * TS + j] = v; n++; }
  }
  if (!n) continue;
  const b = Buffer.from(a.buffer);
  fs.writeFileSync(path.join(UT, t.id + '.bin'), b);
  bytes += b.length; gz += zlib.gzipSync(b, { level: 9 }).length; br += zlib.brotliCompressSync(b).length;
  out.push({ id: t.id, x0: t.x0, z0: t.z0, cells: n });
}
const index = { slope: Object.fromEntries(Object.entries(cls).map(([k, v]) => [k, +(v / Math.max(1, cells)).toFixed(4)])), note: 'web/scripts/tak_baka.mjs: the top of the houses per nav cell as the picture draws it (on the hills), Uint16 little endian, value * q = metres over the sea, 0 = no roof', built: new Date().toISOString().slice(0, 16).replace('T', ' '), cell: CELL, n: TS, q: Q, min_h: MIN_H, rect: ALL ? null : RECT, tiles: out };
fs.writeFileSync(path.join(UT, 'index.json'), JSON.stringify(index));
console.log(`${fixedTris} of ${tris} triangles had a level fix of their own (aLiftFix)`);
console.log(`roofs: ${out.length} tile files, ${cells} roof cells (${(cells * CELL * CELL / 1e4).toFixed(2)} ha), ${cleared} cells cleared (low or walkable), ${(bytes / 1e6).toFixed(2)} MB raw, ${(gz / 1e6).toFixed(2)} MB gzip, ${(br / 1e6).toFixed(2)} MB brotli, ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${UT}`);
if (failed.length) console.log('not read: ' + failed.join('; '));
