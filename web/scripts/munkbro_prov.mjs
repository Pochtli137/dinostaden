// Munkbroleden, the station's wall at (-200, 185): what stands there and what stops her.
//   scripts/slot.sh node scripts/munkbro_prov.mjs      (from web/; URL=http://127.0.0.1:5195)
//   KARTA=1  the map: per 0.125 m cell the probe's geometry, the nav and the things' boxes
//   BILD=1   a picture from above (blender/cache/kollision/munkbro_<TAG>_ovan.png)
//   ANTAL=24 tries (default; ANTAL=0 none): she runs at the wall from ANTAL/2 places 1 m apart along it, straight and
//            35 degrees askew, 1.5 s. Per frame: how far her middle is from the wall's collision line (the nav's
//            wall segment) and from the outermost face of the station's own geometry there, in the band a body
//            walks into. Her radius is 0.35 m: nearer the face than that, she stands in it. And the collision
//            probe's own count (kollision_sond.mjs) over the same frames.
//   SAKER=0  without the level's baked footprints and solids (?saker=0): the wall as it was before 2026-12-13 (and the columns without their boxes)
//   MITT=-200,185  HALV=4 (the map's half side)  TAG=fore
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';
import { installSond } from './kollision_sond.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/kollision');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const [CX, CZ] = (process.env.MITT || '-200,185').split(',').map(Number);
const HALF = +(process.env.HALV || 4);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej${process.env.SAKER === '0' ? '&saker=0' : ''}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const K = klocka(page);
await K.take();
await page.evaluate(() => { window.__game.immortal(true); if (window.__game.noStar) window.__game.noStar(true); window.__game.quiet(true); });
await installSond(page);
const g = (fn, a) => page.evaluate(fn, a);
await g(([x, z]) => { const G = window.__game, nav = window.__dbg.level.nav; G.setInput(null); G.auto(null); if (nav.recentre) nav.recentre(x, z, true); G.teleport(x + 3, z - 3, 0); }, [CX, CZ]);
await K.settle();
await g(() => window.__game.run(1, { state: false }));
await g(([x, z]) => window.__kol.build(x, z), [CX, CZ]);

if (process.env.KARTA === '1') {
  const map = await g(([cx, cz, half]) => {
    const Kk = window.__kol, O = Kk.O, N = Math.round((O.HALF * 2) / O.CELL), nav = window.__dbg.level.nav, T = nav.things;
    const rows = [], kinds = new Set();
    for (let z = cz - half; z < cz + half; z += O.CELL) {
      let r = '';
      for (let x = cx - half; x < cx + half; x += O.CELL) {
        const j = Math.floor((x - Kk.x0) / O.CELL), i = Math.floor((z - Kk.z0) / O.CELL), id = Kk.grid[i * N + j];
        const ok = nav.ok(x + O.CELL / 2, z + O.CELL / 2, 1), box = T && T.blocked(x + O.CELL / 2, z + O.CELL / 2, 0.01);
        if (id) kinds.add(Kk.kinds[id]);
        // geometry on her ground: X (no box) or B (box); geometry in a wall: #; box only: b; her ground: .; wall: space
        r += id ? (ok ? (box ? 'B' : 'X') : '#') : box ? 'b' : ok ? '.' : ' ';
      }
      rows.push(z.toFixed(2).padStart(8) + ' ' + r);
    }
    const boxes = T ? [...T.boxes.values()].filter((b) => Math.abs(b.x - cx) < half + 2 && Math.abs(b.z - cz) < half + 2).map((b) => `${b.owner} ${b.x.toFixed(2)}, ${b.z.toFixed(2)} ${(b.hw * 2).toFixed(2)} x ${(b.hd * 2).toFixed(2)}${b.solid ? '' : ' (inte fast)'}`) : [];
    return { rows, kinds: [...kinds], boxes, cell: nav.cell };
  }, [CX, CZ, HALF]);
  console.log(`karta ${CX - HALF}..${CX + HALF} (x, vänster till höger), z nedåt; ruta 0,125 m; navets ruta ${map.cell} m`);
  console.log('X geometri på hennes mark utan låda, B geometri med låda, # geometri i vägg, b bara låda, . hennes mark, tomt vägg');
  console.log(map.rows.join('\n'));
  console.log('slag: ' + map.kinds.join(', '));
  console.log('lådor:\n   ' + map.boxes.join('\n   '));
}
if (process.env.BILD === '1') {
  const h = +(process.env.HOJD || 14);
  await g(([x, z, h]) => { const G = window.__game, gy = G.ground(x, z) || 0; G.teleport(x + 2.2, z - 2.2, 0); G.pinCam([x + 0.01, gy + h, z + 0.01], [x, gy, z]); G.draw(); G.draw(); }, [CX, CZ, h]);
  await page.screenshot({ path: path.join(OUT, `munkbro_${TAG}_ovan.png`) });
  await g(([x, z]) => { const G = window.__game, gy = G.ground(x, z) || 0; G.pinCam([x + 7, gy + 5, z - 7], [x, gy + 1, z]); G.draw(); G.draw(); }, [CX, CZ]);
  await page.screenshot({ path: path.join(OUT, `munkbro_${TAG}_sned.png`) });
  // and she run straight at the wall for 1.2 s, from above the street and along the wall
  const dir = await g(async ([x, z]) => {
    const D = window.__dbg, G = window.__game, nav = D.level.nav;
    let w = null, wd = 1e9;
    for (let i = 0; i < nav.nWalls; i++) { const q = nav.solid[i], ex = q[2] - q[0], ez = q[3] - q[1], l2 = ex * ex + ez * ez || 1e-9; if (l2 < 25) continue; const t = Math.max(0, Math.min(1, ((x - q[0]) * ex + (z - q[1]) * ez) / l2)), d = Math.hypot(x - q[0] - ex * t, z - q[1] - ez * t); if (d < wd) { wd = d; w = q; } }
    const L = Math.hypot(w[2] - w[0], w[3] - w[1]), ux = (w[2] - w[0]) / L, uz = (w[3] - w[1]) / L;
    let nx = -uz, nz = ux; if ((x - w[0]) * nx + (z - w[1]) * nz < 0) { nx = -nx; nz = -nz; }
    G.pinCam(null); G.setInput(null); G.teleport(x + nx * 1.4, z + nz * 1.4, Math.atan2(-nx, nz) * 180 / Math.PI);
    G.setInput({ forward: true, sprint: true });
    await G.run(1.2, { state: false });
    G.setInput(null);
    const h = G.state().hero;
    return { ux, uz, nx, nz, x: h.x, z: h.z, line: (h.x - w[0]) * nx + (h.z - w[1]) * nz };
  }, [CX, CZ]);
  await g((d) => { const G = window.__game, gy = G.ground(d.x, d.z) || 0; G.pinCam([d.x + d.nx * 2.2 + d.ux * 1.2, gy + 3.0, d.z + d.nz * 2.2 + d.uz * 1.2], [d.x, gy + 0.6, d.z]); G.draw(); G.draw(); }, dir);   // (not straight above: the deck's slab juts out over her)
  await page.screenshot({ path: path.join(OUT, `munkbro_${TAG}_tryck_ovan.png`) });
  await g((d) => { const G = window.__game, gy = G.ground(d.x, d.z) || 0; G.pinCam([d.x + d.ux * 3 + d.nx * 0.25, gy + 1.1, d.z + d.uz * 3 + d.nz * 0.25], [d.x - d.ux * 3 + d.nx * 0.25, gy + 0.8, d.z - d.uz * 3 + d.nz * 0.25]); G.draw(); G.draw(); }, dir);
  await page.screenshot({ path: path.join(OUT, `munkbro_${TAG}_tryck_langs.png`) });
  await g(() => window.__game.pinCam(null));
  console.log(`bilder munkbro_${TAG}_ovan.png, munkbro_${TAG}_sned.png, munkbro_${TAG}_tryck_ovan.png, munkbro_${TAG}_tryck_langs.png (hon mot väggen: mitten ${dir.line.toFixed(3)} m från väggens linje)`);
}
const N = +(process.env.ANTAL ?? 24);   // (not N: slot.sh has its own)
if (N > 0) {
  await g(() => { window.__game.pinCam(null); window.__kol.reset(); window.__kol.maxShots = 0; window.__kol.tag = 'prov'; });
  const r = await g(async ([cx, cz, n]) => {
    const D = window.__dbg, G = window.__game, nav = D.level.nav, THREE = D.THREE, R = 0.35;
    // the nav's wall nearest the place: the line that stops her
    let w = null, wd = 1e9;
    for (let i = 0; i < nav.nWalls; i++) { const q = nav.solid[i], ex = q[2] - q[0], ez = q[3] - q[1], l2 = ex * ex + ez * ez || 1e-9; if (l2 < 25) continue; const t = Math.max(0, Math.min(1, ((cx - q[0]) * ex + (cz - q[1]) * ez) / l2)), d = Math.hypot(cx - q[0] - ex * t, cz - q[1] - ez * t); if (d < wd) { wd = d; w = q; } }
    const L = Math.hypot(w[2] - w[0], w[3] - w[1]), ux = (w[2] - w[0]) / L, uz = (w[3] - w[1]) / L;
    let nx = -uz, nz = ux; if ((cx - w[0]) * nx + (cz - w[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const sd = (x, z) => (x - w[0]) * nx + (z - w[1]) * nz, al = (x, z) => (x - w[0]) * ux + (z - w[1]) * uz, a0 = al(cx, cz);
    // the station's geometry in the band, as spans along the wall with how far out they reach
    const spans = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    D.scene.updateMatrixWorld(true);
    D.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      let vis = true, lm = false;
      for (let p = o; p; p = p.parent) { if (!p.visible) vis = false; if (/_lm_tunnelbanan$/.test(p.name || '')) lm = true; }
      if (!vis || !lm) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index, nt = idx ? idx.count / 3 : pos.count / 3;
      for (let f = 0; f < nt; f++) {
        for (let q = 0; q < 3; q++) v[q].fromBufferAttribute(pos, idx ? idx.getX(f * 3 + q) : f * 3 + q).applyMatrix4(o.matrixWorld);
        if (Math.max(v[0].y, v[1].y, v[2].y) < 0.25 || Math.min(v[0].y, v[1].y, v[2].y) > 1.2) continue;
        const a = v.map((p) => al(p.x, p.z)), d = v.map((p) => sd(p.x, p.z)), dm = Math.max(...d);
        if (Math.max(...a) < a0 - n || Math.min(...a) > a0 + n || dm > 1.2 || dm < -0.5) continue;
        spans.push([Math.min(...a), Math.max(...a), dm]);
      }
    });
    const face = (a) => { let m = -9; for (const s of spans) if (a >= s[0] - 0.05 && a <= s[1] + 0.05 && s[2] > m) m = s[2]; return m; };
    const rows = [];
    for (let k = 0; k < n / 2; k++) for (const off of [0, 35]) {
      const da = (k - (n / 2 - 1) / 2) * 1.0, x = w[0] + ux * (a0 + da) + nx * 1.6, z = w[1] + uz * (a0 + da) + nz * 1.6;
      G.setInput(null); G.teleport(x, z, Math.atan2(-nx, nz) * 180 / Math.PI + off);
      G.setInput({ forward: true, sprint: true });
      let line = 9, gap = 9, at = null, way = 0, lx = x, lz = z;
      await G.run(1.5, { state: false, until: () => { const h = D.hero.pos, s = sd(h.x, h.z), fc = face(al(h.x, h.z)); way += Math.hypot(h.x - lx, h.z - lz); lx = h.x; lz = h.z; if (s < line) line = s; if (fc > -9 && s - fc < gap) { gap = s - fc; at = [+h.x.toFixed(2), +h.z.toFixed(2), +fc.toFixed(2)]; } return false; } });
      rows.push({ da, off, from: [+x.toFixed(2), +z.toFixed(2)], line: +line.toFixed(3), gap: +gap.toFixed(3), at, way: +way.toFixed(2) });
    }
    G.setInput(null);
    return { wall: w.slice(0, 4).map((q) => +q.toFixed(2)), spans: spans.length, rows, R };
  }, [CX, CZ, N]);
  const sond = await g(() => window.__kol.report());
  console.log(`\nprov ${TAG}: väggens linje i navet ${r.wall.join(', ')}; ${r.spans} trianglar av stationens geometri i bandet 0,25 till 1,2 m`);
  console.log('längs väggen m | vinkel | från | mitten närmast linjen m | mitten närmast väggens yta m | var (x, z, ytan står ut m) | väg m');
  for (const q of r.rows) console.log(`${q.da.toFixed(1).padStart(5)} | ${String(q.off).padStart(2)} | ${q.from.join(', ')} | ${q.line.toFixed(3)} | ${q.gap.toFixed(3)} | ${q.at ? q.at.join(', ') : '-'} | ${q.way}`);
  const inIt = r.rows.filter((q) => q.gap < r.R - 0.05), gaps = r.rows.map((q) => q.gap).sort((a, b) => a - b);
  const thr = Object.entries(sond.events).filter(([, a]) => a.through).map(([k, a]) => `${k} ${a.through}`).join(', ') || 'inga';
  console.log(`\nProv ${TAG}: ${r.rows.length} försök; mitten närmare väggens yta än 0,30 m (mer än 0,05 m av hennes radie i väggen) i ${inIt.length}; närmast ${gaps[0].toFixed(3)} m, median ${gaps[Math.floor(gaps.length / 2)].toFixed(3)} m; sondens genomgångar: ${thr}; sidfel ${errors.length}`);
}
if (errors.length) console.log('sidfel: ' + errors.join('; '));
await browser.close();
