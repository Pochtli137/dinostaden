// Which draw calls a frame has, and whose (docs/kod.md Granskning 2026-11-22). Not a test: it prints.
// At each place one frame drawn by hand with renderer.renderBufferDirect wrapped: every call counted by
// pass (the scene, the sun's shadow, the water's mirror, the occlusion's own boxes are raw WebGL and not
// counted) and by owner (the nearest ancestor with a name that says what it is: a tile, a side quest's
// person, the people, the backdrop, the dressing, the hero, the dinosaurs ...).
//   URL=http://127.0.0.1:5210 scripts/slot.sh node scripts/anrop.mjs           (from web/)
//   VY=stortorget,vasterlanggatan,munkbron,kaj  EXTRA='&sido=0'  N=20 (frames, the counts are their mean)  TAG=nu (kaj's picture:
//   blender/cache/fart/anrop_kaj_<TAG>.png)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5210';
const N = +(process.env.N || 20);
const PLACES = [
  ['stortorget', -12.0, -3.2, 251.8],
  ['vasterlanggatan', -75, 13, 155],
  ['skeppsbron', 295, -60, 80],
  ['munkbron', null, null, null],      // in front of Bashqim (the side quest's set and person)
  ['farja', 'farja', null, null],     // mid-crossing to Skeppsholmen (the area is changed after, so only with VY=farja alone)
  ['kaj', 'kaj', null, null],         // the quiet at the quay in Båten (harbour.js), its camera; last (it starts the mission)
];
const ONLY = process.env.VY ? process.env.VY.split(',') : null;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
// the missions on (the side quests live only with them), the director quiet
// (uppdrag=kvall since 2026-12-29: 'kaj' counts Båten's quay scene, and the other places keep the evening's first mission as before)
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&titlar=0&farja=1&farjetid=40' + (/uppdrag=/.test(process.env.EXTRA || '') ? '' : '&uppdrag=kvall') + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
const settle = async () => { for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) return; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } };
await g(() => { window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });
for (let i = 0; i < 120 && !(await g(() => !window.__game.side || !window.__game.side() || window.__game.side().ready)); i++) await page.waitForTimeout(250);

await g(() => {
  const D = window.__dbg, R = D.renderer, orig = R.renderBufferDirect;
  const owner = (o) => {
    for (let p = o; p; p = p.parent) {
      const n = p.name || '';
      if (/^npc_/.test(n)) return 'sidouppdrag: personer';
      if (/^sidequests$|^crate_|^fruit_stand|^van$/.test(n)) return 'sidouppdrag: stånd, bil, lådor';
      if (/^tile_/.test(n)) return /int_|interior|room/i.test(o.name || '') ? 'delar: rum' : 'delar';
      if (n === 'silhouette') return 'silhuettblock';
      if (n === 'gamla_stan_far') return 'Gamla stan på avstånd';
      if (n === 'backdrop' || n === 'nära' || n === 'horisont' || n === 'barricades') return 'kulissen';
      if (/^pavement_/.test(n)) return 'trottoarerna';
      if (n === 'dressing') return 'gatulivet';
      if (n === 'crowd' || /^person_/.test(n)) return 'folket';
      if (n === 'followers') return 'följet';
      if (/^hero_/.test(n)) return 'hjälten';
      if (n === 'water') return 'vattnet';
      if (n === 'beacons') return 'fyrarna';
      if (/^ferry|^pier$/.test(n)) return 'färjan och bryggan';
      if (n === 'signs') return 'skyltarna';
      if (/^door_/.test(n)) return 'dörrarna';
      if (n === 'sky') return 'himlen';
      if (n === 'level') return 'nivån (övrigt)';
      if (n === 'farm' || /^minigame_/.test(n)) return 'gården';
      if (n === 'breakfx' || n === 'dart' || n === 'star' || /^harbour/.test(n)) return n;
    }
    // the first named ancestor below the scene
    let top = o; while (top.parent && top.parent.type !== 'Scene') top = top.parent;
    return '? ' + (top.name || top.type).slice(0, 24);
  };
  window.__calls = null;
  R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const C = window.__calls;
    if (C) {
      const pass = material.isMeshDepthMaterial || material.isMeshDistanceMaterial || (material.name || '').includes('depth') || camera.isOrthographicCamera ? 'skugga' : camera === D.camera ? 'scen' : 'annan kamera';
      const k = pass + ' | ' + owner(object);
      C[k] = (C[k] || 0) + 1;
    }
    return orig.apply(this, arguments);
  };
});

const out = {};
for (const [name, x, z, h] of PLACES) {
  if (ONLY && !ONLY.includes(name)) continue;
  if (name === 'farja' && !ONLY) continue;   // it leaves Gamla stan: only asked for by name
  if (x === 'farja') {
    await g(() => window.__game.ferry('skeppsholmen'));
    await g(() => window.__game.realtime());
    for (let i = 0; i < 160 && (await g(() => window.__game.region().phase)) !== 'ferry'; i++) await page.waitForTimeout(250);
    await page.waitForTimeout(8000);
    const r = await g((N) => { window.__game.step(1); window.__calls = {}; for (let i = 0; i < N; i++) window.__game.step(1); const c = window.__calls; window.__calls = null; return c; }, N);
    const rows = Object.entries(r).map(([k, v]) => [k, +(v / N).toFixed(1)]).sort((a, b) => b[1] - a[1]);
    console.log(`\nfarja: ${rows.reduce((s, [, v]) => s + v, 0).toFixed(0)} anrop per bildruta i medel mitt i överfarten (${N} bildrutor)`);
    for (const [k, v] of rows.slice(0, 22)) console.log(`  ${String(v).padStart(7)}  ${k}`);
    continue;
  }
  if (x === 'kaj') {
    await g(() => { window.__game.mission(4); window.__game.step(20); });
    await g(() => { const M = window.__dbg.missions, P = M.P; window.__game.teleport(P.gangway.x - P.berth.nx * 2.5, P.gangway.z - P.berth.nz * 2.5, 0);
      (M.flags.party || []).forEach((p, i) => p.place(P.gangway.x - P.berth.nx * (4 + (i % 3)), P.gangway.z - P.berth.nz * (4 + (i % 3)) + (Math.floor(i / 3) - 1) * 1.2, 0)); });
    await g(() => window.__game.step(10)); await settle();
    await g(() => { window.__dbg.missions._startStep(1); window.__game.step(240); });
    const r = await g((N) => { window.__calls = {}; for (let i = 0; i < N; i++) window.__game.step(1); const c = window.__calls; window.__calls = null; return c; }, N);
    const rows = Object.entries(r).map(([k, v]) => [k, +(v / N).toFixed(1)]).sort((a, b) => b[1] - a[1]);
    await page.screenshot({ path: new URL('../../blender/cache/fart/anrop_kaj_' + (process.env.TAG || 'nu') + '.png', import.meta.url).pathname });
    const cam = await g(() => { const c = window.__dbg.camera; return { far: c.far, pos: c.position.toArray().map((v) => +v.toFixed(1)) }; });
    console.log(`\nkaj: ${rows.reduce((s, [, v]) => s + v, 0).toFixed(0)} anrop per bildruta i medel (${N} bildrutor 4 s in i scenen), kameran ${JSON.stringify(cam)}`);
    for (const [k, v] of rows.slice(0, 22)) console.log(`  ${String(v).padStart(7)}  ${k}`);
    continue;
  }
  if (x === null) {
    const ok = await g(() => { const S = window.__game.sido && window.__game.sido(); if (!S) return false; const n = S.npc('Bashqim'); if (!n) return false; const hd = n.heading, x = n.pos.x + Math.sin(hd) * 6, z = n.pos.z - Math.cos(hd) * 6; window.__game.teleport(x, z, ((Math.atan2(n.pos.x - x, -(n.pos.z - z)) * 180 / Math.PI) + 360) % 360); return true; });
    if (!ok) { console.log(name + ': inga sidouppdrag'); continue; }
  } else await g(([x, z, h]) => window.__game.teleport(x, z, h), [x, z, h]);
  await g(() => window.__game.step(2));
  await settle();
  await g(() => window.__game.step(60));
  const r = await g((N) => { window.__calls = {}; for (let i = 0; i < N; i++) { window.__game.look(360 / N, 0); window.__game.step(1); } const c = window.__calls; window.__calls = null; return { c, info: window.__dbg.G.sceneDrawn }; }, N);
  const rows = Object.entries(r.c).map(([k, v]) => [k, +(v / N).toFixed(1)]).sort((a, b) => b[1] - a[1]);
  const tot = rows.reduce((s, [, v]) => s + v, 0);
  out[name] = rows;
  console.log(`\n${name}: ${tot.toFixed(0)} anrop per bildruta i medel över ett varv (${N} bildrutor)`);
  for (const [k, v] of rows.slice(0, 22)) console.log(`  ${String(v).padStart(7)}  ${k}`);
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
