// Djurgårdsfärjan by the timetable, headless: she waits at the gate at
// Slussen, boards when the ferry lies there, crosses, steps ashore on
// Skeppsholmen, walks off, comes back to the gate and goes home again;
// TURER times there and back. The JS heap after a forced GC and the GPU's
// counts at the same place (the quay at Slussen) after each round trip, and
// pictures of the pier in blender/cache/farja/. Not a test: it prints.
//   URL=http://127.0.0.1:5203 TURER=3 scripts/slot.sh node scripts/farja_tur.mjs
//   No ?farja= and the missions on: the ferry runs from the first mission (Kim 2026-12-06).
//   LAST=1 with EXTRA='&farja=0': the shut pier (no ferry, gate or sign at Slussen)
//   SNABB=1: without the empty ferry's round first
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/farja');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5203';
const TURER = +(process.env.TURER || 3);
const LAST = !!process.env.LAST;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
// (uppdrag=kvall since 2026-12-29: the trips are made in Gamla stan's third mission of the evening's five)
const q = '?seed=1&debug=1&hjalte=tjej&profil=0&titlar=0' + (/uppdrag=/.test(process.env.EXTRA || '') ? '' : '&uppdrag=kvall') + (process.env.EXTRA || '');
await page.goto(BASE + '/' + q);
const ok = await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 }).then(() => true).catch(() => false);
if (!ok) { console.log('not playing', JSON.stringify(errors.slice(0, 10))); await browser.close(); process.exit(1); }
const cdp = await page.context().newCDPSession(page);
const g = (fn, arg) => page.evaluate(fn, arg);
const step = async (s, dt = 1 / 30) => { const n = Math.round(s / dt); for (let i = 0; i < n; i += 30) await g(([k, d]) => window.__game.step(k, d), [Math.min(30, n - i), dt]); };
const shot = async (name) => { await g(() => window.__game.step(1)); await page.screenshot({ path: path.join(OUT, name + '.png'), timeout: 180000 }).catch((e) => console.log('shot', name, e.message.split('\n')[0])); };
const settle = async (maxS = 30) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } return false; };
const F = () => g(() => window.__game.region());
// she stands `inland` m in from the gangway's top, facing the water
const toGate = (inland) => g((k) => {
  const D = window.__dbg, f = D.ferry, b = f.berths[f.here];
  const x = b.ex - b.nx * k, z = b.ez - b.nz * k;
  window.__game.teleport(x, z, ((Math.atan2(b.nx, -b.nz) * 180 / Math.PI) + 360) % 360);
  return { x: +x.toFixed(1), z: +z.toFixed(1) };
}, inland);
const heroAt = () => g(() => { const h = window.__dbg.hero, f = window.__dbg.ferry, b = f.berths[f.here]; return { c: +((h.pos.x - b.ex) * b.nx + (h.pos.z - b.ez) * b.nz).toFixed(2) }; });
const mem = async () => {
  // the game's event log (capped at 4 000) and the missions' trace fill up over the first trips: emptied first
  const logged = await g(() => window.__game.events().length);
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  await page.waitForTimeout(300);
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  const hu = await cdp.send('Runtime.getHeapUsage');
  const m = await g(() => window.__game.mem());
  return { heapMB: +(hu.usedSize / 1048576).toFixed(1), logged, textures: m.textures, geometries: m.geometries, programs: m.programs, objects: m.objects };
};
// steps until fn(region) or maxS game seconds; the seconds it took
const until = async (fn, maxS, dt = 0.5) => { for (let t = 0; t < maxS; t += dt) { const r = await F(); if (fn(r)) return t; await step(dt); } return null; };
const log = (...a) => console.log(...a);
try {
  await settle();
  await g(() => window.__game.immortal(true));     // the dinosaurs go on while she waits
  log('start', JSON.stringify((await F()).ferry));
  const mis = () => g(() => { const m = window.__game.missions(); return m ? { id: m.id, index: m.index, step: m.step } : null; });
  log('uppdrag vid start', JSON.stringify(await mis()));
  // the pier from a little way in, as she comes to it
  await toGate(9); await step(0.5); await settle(10); await shot('brygga_' + (LAST ? 'last' : 'oppen'));
  log('uppdrag vid bryggan', JSON.stringify(await mis()));
  if (LAST) {
    // before Båten: no ferry, gate or sign at the pier; at the gangway's top nothing happens
    const seen = () => g(() => { const f = window.__dbg.ferry, id = f.here; return { ferry: f.root.visible, gate: !!(f.gates[id] && f.gates[id].group.visible), sign: !!(f.signs[id] && f.signs[id].group.visible) }; });
    await g(() => window.__game.immortal(true));
    await toGate(0.7); await step(0.2);
    log('vid landgången', JSON.stringify(await heroAt()), JSON.stringify(await seen()), JSON.stringify((await F()).ferry));
    await step(40);
    log('efter 40 s', (await F()).id, (await F()).phase, JSON.stringify(await heroAt()), JSON.stringify(await seen()));
    await toGate(4); await step(0.3); await shot('brygga_fore_baten');
  } else {
    const rows = [];
    rows.push({ tur: 0, ...(await mem()) });
    // the empty ferry's round: she stands 9 m in and lets it go and come back
    if (!process.env.SNABB) {
      const t = await until((r) => r.ferry.phase !== 'docked', 60);
      log('går tom efter', t, 's');
      await step(3); await shot('lagger_ut');
      const back = await until((r) => r.ferry.phase === 'docked' && r.ferry.at === 'gamla_stan', 300);
      log('tillbaka vid Slussen efter', back, 's', JSON.stringify((await F()).ferry.sign));
    }
    // Gamla stan's third mission and, once there, the farm's third: they should go on there after each trip
    await g(() => { window.__game.immortal(true); window.__game.mission(2); });
    await settle(20);
    for (let i = 1; i <= TURER; i++) {
      for (const [from, to] of [['gamla_stan', 'skeppsholmen'], ['skeppsholmen', 'gamla_stan']]) {
        // wait at the gate until the ferry lies at her pier, then walk to the gangway
        await toGate(5); await step(0.3);
        const w = await until((r) => r.ferry.phase === 'docked' && r.ferry.at === from && r.phase === 'play', 300);
        if (w == null) log('väntade förgäves', JSON.stringify(await F()), JSON.stringify(await heroAt()));
        if (i === 1) await shot('vantar_' + from);
        await toGate(1.4);
        const b = await until((r) => r.phase === 'ferry', 10, 0.25);
        const a = await until((r) => r.id === to && r.phase === 'play', 400);
        const r = await F();
        log(`tur ${i} ${from} -> ${to}: väntade ${w} s, ombord ${b} s, i land efter ${a} s, swap ${r.ferry.swapMs} ms, väntade på ön ${r.ferry.waitedS} s, uppdrag`, JSON.stringify(await g(() => { const m = window.__game.missions(); return m ? { id: m.id, index: m.index, step: m.step } : null; })));
        await settle(20);
        if (i === 1) await shot('i_land_' + to);
        if (i === 1 && to === 'skeppsholmen') await g(() => window.__game.mission(2));
        // off the gangway's top and back (or the gangway would not board her)
        await toGate(12); await step(1);
      }
      await step(2);
      rows.push({ tur: i, ...(await mem()) });
    }
    console.table(rows);
  }
} catch (e) { log('error', e.stack || e); }
log('errors', JSON.stringify(errors.slice(0, 20)));
await browser.close();
