// Stills of the houses between a high street and a low one, the same views with every house on its one level
// (?lutning=0) and with the tilted levels (tools/terrain/house_levels.py --tilt), for the sheets Kim judges by.
//
//   zsh scripts/slot.sh node scripts/hus_bilder.mjs --url http://127.0.0.1:5195 [--ut dir] [--vyer a,b]
//   RUNS=fore:lutning=0,efter:,pvs0:pvs=0   the runs, tag:query (default: fore and efter)
//
// A view is a camera pinned in the world (hooks.js pinCam) at a height over the ground under it, looking at a point
// a height over the ground under that; she stands at the camera, hidden with the people. A room is seen by the
// game's own camera with her inside it. Views by house id are placed from the footprints: `low` and `high` look at
// the street facade on the lowest and the highest ground, `lean` at the one whose level leans most along its length.
// The picture is read from the canvas in the task that drew it, the game's clock standing still.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { HouseLevels } from '../src/houselevels.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const URLB = String(arg('url', process.env.URL || 'http://127.0.0.1:5195')).replace(/\/$/, '');
const OUT = path.resolve(arg('ut', path.resolve(here, '../../blender/cache/artefakter/hus/bilder')));
const RUNS = (process.env.RUNS || 'fore:lutning=0,efter:').split(',').map((r) => [r.slice(0, r.indexOf(':')), r.slice(r.indexOf(':') + 1)]);
const AREA = path.resolve(here, '../public/assets/city');
const tm = JSON.parse(fs.readFileSync(path.join(AREA, 'terrain.json'), 'utf8'));
const raw = new Uint16Array(fs.readFileSync(path.join(AREA, tm.bin)).buffer.slice(0));
const base = new Float32Array(tm.w * tm.h);
for (let i = 0; i < base.length; i++) base[i] = raw[2 * i] * tm.scale + tm.offset;
function ground(x, z) {
  const fx = (x - tm.x0) / tm.cell - 0.5, fz = (z - tm.z0) / tm.cell - 0.5;
  const i0 = Math.max(0, Math.min(tm.w - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(tm.h - 1, Math.floor(fz)));
  const i1 = Math.min(tm.w - 1, i0 + 1), j1 = Math.min(tm.h - 1, j0 + 1);
  const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0));
  return (base[j0 * tm.w + i0] * (1 - tx) + base[j0 * tm.w + i1] * tx) * (1 - tz) + (base[j1 * tm.w + i0] * (1 - tx) + base[j1 * tm.w + i1] * tx) * tz;
}
const H = new HouseLevels(JSON.parse(fs.readFileSync(path.join(AREA, 'terrain_houses.json'), 'utf8')));
const free = (x, z) => H.inside(x, z) < 0 && H.near(x, z, 0.5) < 0;

// a house's street facades (as hus_sok.mjs), and a camera in the street looking along one of them
function facades(k) {
  const p = H.houses[k].p, F = [];
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    for (const sgn of [1, -1]) {
      const nx = (sgn * dz) / L, nz = (-sgn * dx) / L, pts = [];
      for (let t = 0.5; t < L; t += 1) {
        const x = p[j] + (dx * t) / L, z = p[j + 1] + (dz * t) / L;
        if (!free(x + nx * 1.2, z + nz * 1.2) && (H.inside(x + nx * 1.2, z + nz * 1.2) >= 0 || H.near(x + nx * 1.2, z + nz * 1.2, 0.9) >= 0)) continue;
        pts.push([x, z]);
      }
      if (pts.length >= 3) F.push({ nx, nz, tx: dx / L, tz: dz / L, pts, g: pts.reduce((a, q) => a + ground(q[0], q[1]), 0) / pts.length, s: Math.abs(H.houses[k].gx * dx / L + H.houses[k].gz * dz / L) });
    }
  }
  return F;
}
function houseView(id, side) {
  const k = H.houses.findIndex((h) => String(h.id) === String(id));
  if (k < 0) return null;
  const F = facades(k);
  if (!F.length) return null;
  const f = side === 'low' ? F.slice().sort((a, b) => a.g - b.g)[0] : side === 'high' ? F.slice().sort((a, b) => b.g - a.g)[0] : F.filter((q) => q.pts.length >= 6).sort((a, b) => b.s - a.s)[0] || F[0];
  const [mx, mz] = f.pts[f.pts.length >> 1];
  let d = 1.0;
  for (let s = 1.0; s <= 6; s += 0.25) { if (!free(mx + f.nx * s, mz + f.nz * s)) break; d = s; }
  d = Math.max(1.5, Math.min(5, d - 0.5));
  // along the street, the way that is free the longest
  let best = [0, 1];
  for (const sg of [1, -1]) { let a = 0; for (let s = 0.5; s <= 9; s += 0.5) { if (!free(mx + f.nx * d + f.tx * sg * s, mz + f.nz * d + f.tz * sg * s)) break; a = s; } if (a > best[0]) best = [a, sg]; }
  const a = Math.max(0, best[0] - 0.5) * best[1];
  return { cam: [mx + f.nx * d + f.tx * a, 1.7, mz + f.nz * d + f.tz * a], to: [mx - f.tx * Math.sign(a || 1) * 3, 4.0, mz - f.tz * Math.sign(a || 1) * 3] };
}

// [name, what it shows, { cam: [x, m over the ground, z], to: [x, m over the ground, z] } | { house, side } | { room, deep }]
const VIEWS = [
  ['01_original_nara', 'Butiksbrädan Original på Österlånggatan, från platsen i uppgiften', { cam: [173.15, 1.6, 94.04], to: [169.8, 2.6, 93.05] }],
  ['02_osterlanggatan_norrut', 'Österlånggatan norrut längs kvarteren mot Baggensgatan (vänster)', { cam: [166.2, 1.7, 138], to: [169.5, 6, 100] }],
  ['03_lodge_nara', 'Old Town Lodge på Baggensgatan, från platsen i uppgiften', { cam: [141.63, 1.6, 135.78], to: [145.13, 1.6, 135.76] }],
  ['04_baggensgatan_norrut', 'Baggensgatan norrut, samma kvarter från den höga sidan (höger)', { cam: [143.3, 1.7, 150], to: [144.3, 5, 112] }],
  ['05_brandvagg_norr', 'Där det lutade kvarteret möter grannen på en nivå, från Österlånggatan', { cam: [175.5, 1.7, 80], to: [164, 7, 87] }],
  ['06_hus_64', 'Det brantaste huset (64 %) från Österlånggatan', { house: -233884944, side: 'low' }],
  ['07_hus_64_gard', 'Samma hus från gården på den höga sidan', { house: -233884944, side: 'high' }],
  ['08_prastgatan_lag', 'Raden mellan Västerlånggatan och Prästgatan (42 %), låga sidan', { house: 1097581356, side: 'low' }],
  ['09_prastgatan_hog', 'Samma hus från den höga sidan', { house: 1097581356, side: 'high' }],
  ['10_vasterlang_35_lag', 'Västerlånggatans rad (35 %), låga sidan', { house: 1097711801, side: 'low' }],
  ['11_vasterlang_35_hog', 'Samma hus från den höga sidan', { house: 1097711801, side: 'high' }],
  // four facades along a slope, where the first rule (a free plane) made the window rows lean. The cameras are
  // fixed (as `lean` placed them on that rule's files), so the same place is seen whatever rule built the files.
  ['12_slottsbacken_21', 'Hus 1097790160 vid Slottsbacken (fri lutning: 21 % längs fasaden, taket faller 9,4 m)', { cam: [139.52, 1.7, -101.59], to: [151.14, 4, -101.38] }],
  ['13_mynttorget_22', 'Hus 1097711846 vid Mynttorget (fri lutning: 22 % längs 33 m fasad)', { cam: [-86.97, 1.7, -173.73], to: [-86.36, 4, -161.21] }],
  ['14_fasad_27', 'Hus 1097711847, Storkyrkobrinken och Prästgatan (fri lutning: 27 % längs 10 m fasad)', { cam: [-92.41, 1.7, -83.42], to: [-104.77, 4, -85.5] }],
  ['15_jarntorget_23', 'Hus 1097581360 vid Mårten Trotzigs gränd (fri lutning: 23 % längs 16 m fasad)', { cam: [112.08, 1.7, 223.8], to: [106.54, 4, 234.07] }],
  ['16_hus_45', 'Hus -233966880 (45 %), låga sidan', { house: -233966880, side: 'low' }],
  ['17_tak_skeppsbron_hogt', 'Taken över Österlånggatans kvarter, 45 m över Skeppsbron', { cam: [262, 45, 105], to: [160, 14, 105], at: [268, 105], r: 150 }],
  ['18_tak_skeppsbron_grand', 'Från Skeppsbron upp genom en gränd mot Österlånggatan', { cam: [252, 1.7, 122.5], to: [172, 6, 109.5], r: 150 }],
  ['19_tak_fran_farjan', 'Från färjan strax efter kajen, mot Österlånggatans kvarter', { cam: [335, 3.2, 234], to: [165, 12, 100], at: [318, 230], r: 150 }],
  ['20_tak_vasterlang_hogt', 'Taken över raden mellan Västerlånggatan och Prästgatan, 40 m upp', { cam: [10, 40, 215], to: [60, 8, 175], at: [20, 205], r: 150 }],
  ['21_stortorget', 'Stortorget (inget hus lutar här: ska vara lika)', { cam: [-12, 2.2, -12], to: [-12, 1.5, 6] }],
  ['22_rum_olbaronerna', 'Rummet Ölbaronerna i ett lutat hus, strax innanför dörren', { room: 'Ölbaronerna', deep: 2.2 }],
  ['23_rum_olbaronerna_djupt', 'Samma rum längre in', { room: 'Ölbaronerna', deep: 7 }],
  ['24_rum_original', 'Rummet Original, strax innanför dörren', { room: 'Original', deep: 2.2 }],
  ['25_rum_original_djupt', 'Samma rum längre in', { room: 'Original', deep: 8 }],
  ['26_rum_cronan', 'Rummet Cronan, strax innanför dörren', { room: 'Cronan', deep: 2.5 }],
  ['27_rum_lykta_dorr', 'Dörren till Gamla Stans Lykta från gatan', { room: 'Gamla Stans Lykta', deep: -2.5 }],
];
const pick = arg('vyer') ? String(arg('vyer')).split(',') : null;
const views = VIEWS.filter((v) => !pick || pick.some((p) => v[0].includes(p)));
fs.mkdirSync(OUT, { recursive: true });
const plan = views.map(([name, what, v]) => {
  if (v.house != null) { const hv = houseView(v.house, v.side); return hv ? [name, what, hv] : null; }
  return [name, what, v];
}).filter(Boolean);
fs.writeFileSync(path.join(OUT, 'vyer.json'), JSON.stringify(plan, null, 1));

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const [TAG, q] of RUNS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(TAG + ' pageerror: ' + e.message));
  await page.goto(URLB + '/?seed=1&debug=1&hjalte=tjej&profil=0&titlar=0&uppdrag=0' + (q ? '&' + q : ''));
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
  const g = (fn, a) => page.evaluate(fn, a);
  await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); window.__game.storySkip && window.__game.storySkip(); window.__game.step(1); });
  const rooms = await g(() => window.__game.interiors());
  // (the proxy round her is built in the game's own steps: one step between the looks)
  const settle = async (r) => { for (let i = 0; i < 240; i++) { if (await g((r) => window.__game.ready(r), r)) return true; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } return false; };
  const shot = async (name, hide) => {
    for (let i = 0; i < 6; i++) { await g(() => window.__game.step(4, 0)); await page.waitForTimeout(60); }
    const r = await g((hide) => {
      const D = window.__dbg, cr = D.scene.getObjectByName('crowd');
      if (cr) cr.visible = !hide;
      if (D.hero && D.hero.model) D.hero.model.visible = !hide;
      window.__game.step(2, 0);
      const data = D.renderer.domElement.toDataURL('image/png');
      if (cr) cr.visible = true;
      if (D.hero && D.hero.model) D.hero.model.visible = true;
      return { data, lift: D.G.terrLift || 0, calls: D.G.sceneDrawn || 0, inside: window.__game.state().inside };
    }, hide);
    fs.writeFileSync(path.join(OUT, `${TAG}_${name}.png`), Buffer.from(r.data.split(',')[1], 'base64'));
    return r;
  };
  for (const [name, , v] of plan) {
    if (v.room) {
      const it = rooms.find((r) => r.name === v.room);
      if (!it) { console.log(TAG, name, 'rummet finns inte'); continue; }
      const h = it.heading * Math.PI / 180, ix = Math.sin(h), iz = -Math.cos(h);
      await g(([x, z, hd]) => { window.__game.pinCam(null); window.__game.teleport(x, z, hd); window.__game.step(2); }, [it.mid[0] + ix * v.deep, it.mid[1] + iz * v.deep, it.heading]);
      const ok = await settle(60);
      await g(() => window.__game.step(90));
      const r = await shot(name, false);
      console.log(TAG, name, ok ? 'ok' : 'INTE KLAR', 'inne i', r.inside, 'marken', r.lift.toFixed(2), 'm, ritade anrop', r.calls);
      continue;
    }
    const at = v.at || [v.cam[0], v.cam[2]];
    await g(([x, z]) => { window.__game.pinCam(null); window.__game.teleport(x, z, 0); window.__game.step(2); }, at);
    const p = [v.cam[0], ground(v.cam[0], v.cam[2]) + v.cam[1], v.cam[2]], t = [v.to[0], ground(v.to[0], v.to[2]) + v.to[1], v.to[2]];
    await g(([p, t]) => window.__game.pinCam(p, t), [p, t]);
    const ok = await settle(v.r || 120);
    await g(() => window.__game.step(30));
    const r = await shot(name, true);
    console.log(TAG, name, ok ? 'ok' : 'INTE KLAR', 'marken', r.lift.toFixed(2), 'm, ritade anrop', r.calls);
  }
  await page.close();
}
console.log(errors.length ? errors.join('\n') : 'inga sidfel');
await browser.close();
