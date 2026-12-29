// Frame time in the roof flight over Gamla stan (src/minigames/takflyg.js, ?takflyg=1; docs/takflyg.md), with the
// method of flygtur_fart.mjs: real time, the CPU slowed 4 times as a stand-in for an iPad. Not a test: numbers.
//   SLOT_EXCLUSIVE=1 zsh scripts/slot.sh node scripts/takflyg_fart.mjs      (from web/, a server up, on mains power)
//   URL=http://127.0.0.1:5195  TAG=nu  SEK=8  THROTTLE=4 (0 = not slowed)
// Parts:
//   byte    the flight itself from over Strömmen west past the swap line: the ms the swap takes with the CPU slowed,
//           the longest frame meanwhile, how far west she came before the island stood (minX) and how many times the
//           pterosaur was turned back at the gate (TAKFLYG.HOLD_W)
//   flyg    the flight set in the air over Gamla stan and flown straight for SEK seconds, nobody coming at her:
//           in from Skeppsbron at 55 m, north along Västerlånggatan at 50 m, low over the roofs by Österlånggatan
//   anfall  the same way in from Skeppsbron with one coming at her (its figure, its shadow and its calls)
//   tak     she stands on Börshuset's roof by the pterosaur and the view pans 20 degrees either way
// Out: one line per reading and blender/cache/takflyg/fart_<TAG>.json
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/takflyg');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const SEK = +(process.env.SEK || 8), THROTTLE = +(process.env.THROTTLE ?? 4);
// [name, x, z, m over the sea, compass degrees, keys held]
const FLYG = [['skeppsbron_in_55', 335, 20, 55, 270, []], ['vasterlanggatan_50', -85, 170, 50, 0, []], ['osterlanggatan_lagt_32', 150, 120, 32, 350, []]];

const load = () => (fs.existsSync('/usr/sbin/sysctl') ? require('child_process').execFileSync('/usr/sbin/sysctl', ['-n', 'vm.loadavg']).toString().trim() : '');
const power = () => { try { return require('child_process').execFileSync('/usr/bin/pmset', ['-g', 'batt']).toString().split('\n')[0].trim(); } catch (e) { return ''; } };
const res = { tag: TAG, url: BASE, sek: SEK, throttle: THROTTLE, power: power(), byte: null, flyg: {}, anfall: null, tak: null };
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);
const cdp = await page.context().newCDPSession(page);
const throttle = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate: rate || 1 });

const sample = () => page.evaluate(() => {
  window.__calls = []; window.__gaps = []; window.__sampling = true;
  let last = performance.now();
  const f = () => { if (!window.__sampling) return; const now = performance.now(); window.__gaps.push(now - last); last = now; window.__calls.push(window.__dbg.G.sceneDrawn || 0); requestAnimationFrame(f); };
  requestAnimationFrame(f);
  window.__game.perf(true);
});
const read = () => page.evaluate(() => {
  window.__sampling = false;
  const p = window.__game.perf(false), q = (a, k) => { const c = a.slice().sort((x, y) => x - y); return c.length ? +c[Math.min(c.length - 1, Math.floor(c.length * k))].toFixed(1) : null; };
  const L = window.__dbg.level, g = window.__gaps.slice(1);
  return { frames: p.n, gap: p.gap, cpu: p.cpu, update: p.update, over33: p.over33, over50: p.over50, raf: { n: g.length, p50: q(g, 0.5), p95: q(g, 0.95), max: q(g, 1) },
    calls: { p50: q(window.__calls, 0.5), max: q(window.__calls, 1) }, ratio: window.__game.res ? +window.__game.res().ratio.toFixed(2) : null,
    tiles: L && L.tiles ? L.tiles.filter((t) => t.state === 'shown').length : null };
});
// (she is held where she was set meanwhile, hold = [x, z, y, degrees]: left to fly she would be somewhere else when it is in)
async function streamed(hold = null, maxS = 60) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxS * 1000) {
    if (hold) await page.evaluate((h) => window.__takflyg.game.place(...h), hold);
    const ok = await page.evaluate(() => { const L = window.__dbg.level, c = window.__dbg.camera.position; return !L || !L.tiles || L.tiles.every((t) => t.state === 'shown' || t.state === 'failed' || L._dist(t, c.x, c.z) > 140); });
    if (ok) return true;
    await wait(200);
  }
  return false;
}
const st = () => page.evaluate(() => { const T = window.__takflyg, s = T.state(); return { region: s.region, swapping: s.swapping, onRoof: s.onRoof, swaps: s.swaps, game: s.game ? { phase: s.game.phase, pos: s.game.pos, stage: s.game.stage, tak: s.game.tak } : null }; });
const quiet = () => page.evaluate(() => { const a = window.__takflyg.game && window.__takflyg.game.anfall; if (a) a.next = 1e6; });

await page.goto(BASE + '/?seed=1&debug=1&takflyg=1&shortcut=flygturen&hjalte=tjej');
await page.waitForFunction(() => window.__takflyg && window.__takflyg.game && window.__takflyg.game.phase === 'fly', null, { timeout: 180000 });
await page.evaluate(() => { window.__game.realtime && window.__game.realtime(); });

// ---- byte: the real flight across the swap line, the CPU slowed
await page.evaluate(() => window.__takflyg.game.place(560, -20, 55, 270));
await wait(1500);
await throttle(THROTTLE);
await wait(500);
await page.screenshot({ path: path.join(OUT, `fart_${TAG}_byte_0_fore.png`) });
await sample();
const t0 = Date.now();
let turned = 0, lastX = 560, minX = 560, shots = 0;
for (let i = 0; i < 600; i++) {
  const s = await st();
  if (s.game) { const x = s.game.pos[0]; if (x > lastX + 0.5 && lastX < 440) turned++; lastX = x; minX = Math.min(minX, x); }
  if (s.swapping && shots < 6 && i % 4 === 0) await page.screenshot({ path: path.join(OUT, `fart_${TAG}_byte_1_under${shots++}.png`) });
  if (s.region === 'gamla_stan' && !s.swapping && s.game && s.game.pos[0] < 380) break;
  await wait(250);
}
{
  const o = await read(), s = await st();
  o.swap = s.swaps && s.swaps.length ? s.swaps[s.swaps.length - 1] : null; o.wallS = +((Date.now() - t0) / 1000).toFixed(1); o.minX = minX; o.turnedBack = turned; o.load = load();
  res.byte = o;
  console.log(`byte broms ${THROTTLE || 1}: ${JSON.stringify(o)}`);
  await page.screenshot({ path: path.join(OUT, `fart_${TAG}_byte_2_efter.png`) });
}
await quiet();

// ---- flyg: set in the air and flown straight, slowed and not
for (const rate of THROTTLE ? [THROTTLE, 0] : [0]) {
  await throttle(rate);
  for (const [name, x, z, y, hdg, keys] of FLYG) {
    await page.evaluate(([x, z, y, hdg]) => window.__takflyg.game.place(x, z, y, hdg), [x, z, y, hdg]);
    await quiet();
    await wait(300);
    // (the island streams round her on the wall clock: wait for it where she is, then set her there again)
    const ok = await streamed([x, z, y, hdg]);
    await page.evaluate(([x, z, y, hdg]) => window.__takflyg.game.place(x, z, y, hdg), [x, z, y, hdg]);
    for (const k of keys) await page.keyboard.down(k);
    await wait(400);
    await sample();
    await wait(SEK * 1000);
    const o = await read(), s = await st();
    for (const k of keys) await page.keyboard.up(k);
    o.streamed = ok; o.load = load(); o.end = s.game ? { phase: s.game.phase, pos: s.game.pos } : null; o.onRoof = s.onRoof;
    res.flyg[name + (rate ? '' : '_obromsad')] = o;
    console.log(`flyg ${name} broms ${rate || 1}: ${JSON.stringify(o)}`);
    if (rate === (THROTTLE || 0)) await page.screenshot({ path: path.join(OUT, `fart_${TAG}_flyg_${name}.png`) });
  }
}

// ---- anfall: the same way in with one coming at her
await throttle(THROTTLE);
{
  const [, x, z, y, hdg] = FLYG[0];
  await page.evaluate(([x, z, y, hdg]) => window.__takflyg.game.place(x, z, y, hdg), [x, z, y, hdg]);
  await wait(300);
  await streamed([x, z, y, hdg]);
  await page.evaluate(([x, z, y, hdg]) => { const gm = window.__takflyg.game; gm.place(x, z, y, hdg); gm.anfall.force = 'miss'; gm.anfall.now(); }, [x, z, y, hdg]);
  await wait(300);
  await sample();
  await wait(6500);
  const o = await read(), s = await st();
  o.load = load(); o.an = s.game && s.game.tak ? s.game.tak.anfall : null;
  res.anfall = o;
  console.log(`anfall broms ${THROTTLE || 1}: ${JSON.stringify(o)}`);
  await page.screenshot({ path: path.join(OUT, `fart_${TAG}_anfall.png`) });
  await quiet();
}

// ---- tak: on Börshuset's roof by the pterosaur
{
  await throttle(0);
  await page.evaluate(() => window.__takflyg.game.place(95, -40, 50, 270));
  for (let i = 0; i < 240; i++) { const s = await st(); if (s.onRoof) break; await wait(250); }
  await wait(1500);
  await streamed();
  await throttle(THROTTLE);
  await wait(500);
  await sample();
  for (let i = 0; i < 2; i++) { await page.keyboard.down('ArrowLeft'); await wait(1000); await page.keyboard.up('ArrowLeft'); await page.keyboard.down('ArrowRight'); await wait(2000); await page.keyboard.up('ArrowRight'); await page.keyboard.down('ArrowLeft'); await wait(1000); await page.keyboard.up('ArrowLeft'); }
  const o = await read(), s = await st();
  o.load = load(); o.onRoof = s.onRoof;
  res.tak = o;
  console.log(`tak broms ${THROTTLE || 1}: ${JSON.stringify(o)}`);
  await page.screenshot({ path: path.join(OUT, `fart_${TAG}_tak.png`) });
}

res.errors = errors;
fs.writeFileSync(path.join(OUT, `fart_${TAG}.json`), JSON.stringify(res, null, 1));
console.log(errors.length ? `sidfel: ${errors.slice(0, 5).join(' | ')}` : 'inga sidfel');
await browser.close();
process.exit(0);
