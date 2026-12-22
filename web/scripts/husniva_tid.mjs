// What the houses' own levels (terrain.js houseFix) cost in the browser: at the load of Gamla stan and as tiles
// stream in during play, with the CPU throttled (default 4x, the iPad's stand-in).
//   scripts/slot.sh node scripts/husniva_tid.mjs --url http://127.0.0.1:5195 [--strypt 4] [--json out.json]
// What tells of a hitch is the longest stretch of the work done in one go, since that is what one frame can
// get on top of its own (fixMax: houseFix alone; splitMax: with the splitting of long triangles and the
// bounds). Before the title a whole mesh is done in one go (city.js _onHills). During play a streamed tile's
// meshes are done in steps before the tile is revealed, HILLS_AHEAD_MS after each drawn frame (city.js
// _hillsAhead, since the branch ryck 2026-12-21), so there the longest stretch is one frame's share and the
// longest mesh (fixMesh) is spread over several frames. On main before that the two were the same number.
// Exit code 1 when houseFix alone holds the main thread more than --max ms (default 30) in one go during play.
import { createRequire } from 'module';
import fs from 'fs';
const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] === undefined || String(args[i + 1]).startsWith('--') ? true : args[i + 1]; };
const URLB = String(arg('url', process.env.URL || 'http://127.0.0.1:5195')).replace(/\/$/, '');
const RATE = +arg('strypt', 4), MAX = +arg('max', 30);
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
const t0 = Date.now();
await page.goto(URLB + '/?seed=1&debug=1&hjalte=kille&uppdrag=0');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
const g = (fn, a) => page.evaluate(fn, a);
const stats = () => g(() => { const s = window.__dbg.level.stats; return { meshes: s.houseFix || 0, split: s.split || 0, fixMs: s.fixMs || 0, fixMax: s.fixMax || 0, fixMesh: s.fixMesh ?? s.fixMax ?? 0, splitMs: s.splitMs || 0, splitMax: s.splitMax || 0, loads: s.loads }; });
const settle = async (maxS = 60) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); } return false; };
await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
await settle();
const load = await stats();
const loadS = (Date.now() - t0) / 1000;
// play: across the island in real time, the tiles streaming in as she comes; the longest frame is read off rAF
await g(() => { const s = window.__dbg.level.stats; s.fixMax = 0; s.fixMesh = 0; s.splitMax = 0; window.__ft = { max: 0, n: 0, over50: 0, last: performance.now() }; const tick = (t) => { const d = t - window.__ft.last; window.__ft.last = t; if (window.__ft.n++ > 2) { if (d > window.__ft.max) window.__ft.max = d; if (d > 50) window.__ft.over50++; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); window.__game.realtime(); });
const PLACES = [[-75, 13], [128, 255], [295, -60], [-196, 150], [160, 378], [-57.8, -71.8], [-103, -216.5], [144, 343], [-12, -3.2]];
for (const [x, z] of PLACES) { await g(([x, z]) => window.__game.teleport(x, z, 0), [x, z]); await settle(); }
const play = await stats();
const ft = await g(() => window.__ft);
await browser.close();
const r1 = (v) => Math.round(v * 10) / 10;
const out = { rate: RATE, load: { ...load, seconds: loadS }, play: { meshes: play.meshes - load.meshes, fixMs: play.fixMs - load.fixMs, fixMax: play.fixMax, fixMesh: play.fixMesh, splitMs: play.splitMs - load.splitMs, splitMax: play.splitMax, loads: play.loads - load.loads }, frames: ft, errors };
console.log(`husens nivåer i webbläsaren, CPU strypt ${RATE}x`);
console.log(`   laddningen av Gamla stan: houseFix ${r1(load.fixMs)} ms över ${load.meshes} nät (längsta nät ${r1(load.fixMax)} ms), av backarnas arbete ${r1(load.splitMs)} ms (längsta nät ${r1(load.splitMax)} ms); till spel på ${r1(loadS)} s`);
console.log(`   under spel (${PLACES.length} platser, ${out.play.loads} delar strömmade in): houseFix ${r1(out.play.fixMs)} ms över ${out.play.meshes} nät, längsta nät ${r1(play.fixMesh)} ms, längsta stycke i ett svep ${r1(play.fixMax)} ms; backarnas arbete ${r1(out.play.splitMs)} ms, längsta stycke i ett svep ${r1(play.splitMax)} ms`);
console.log(`   bildrutor under spel: ${ft.n}, längsta ${r1(ft.max)} ms, över 50 ms: ${ft.over50}`);
if (errors.length) console.log('sidfel: ' + errors.slice(0, 3).join(' | '));
if (arg('json')) fs.writeFileSync(String(arg('json')), JSON.stringify(out, null, 1));
const ok = play.fixMax <= MAX && !errors.length;
console.log(`${ok ? 'ok ' : 'FEL'} husniva_tid: houseFix längsta stycke i ett svep under spel ${r1(play.fixMax)} ms (gräns ${MAX} ms)`);
process.exit(ok ? 0 : 1);
