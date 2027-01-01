// What the traffic costs (docs/innerstad-trafik.md Kostnaden). Not a test: numbers.
// The game in real time with the CPU slowed THROTTLE times (4, as docs/kod.md Farten does for an iPad), she standing
// at PLATS, for each of a few caps: the traffic's own time a frame by part (traffic.js stats.parts), the frame's CPU
// time (update and render, __game.perf), the draw calls and the triangles the renderer reports.
//   SLOT_EXCLUSIVE=1 scripts/slot.sh node scripts/trafik_kostnad.mjs     (from web/, the test server up)
//   URL=http://127.0.0.1:5195  PLATS=skeppsbron  SEK=20  THROTTLE=4  TAK=av,0:0,12:0,0:12,6:6  (cars:cyclists; av: the switch off)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PLACE = process.env.PLATS || 'skeppsbron', SEK = +(process.env.SEK || 20), THROTTLE = +(process.env.THROTTLE || 4);
const CAPS = (process.env.TAK || 'av,0:0,12:0,0:12,6:6').split(',');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
for (const cap of CAPS) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const [c, b] = cap === 'av' ? [null, null] : cap.split(':').map(Number);
  await page.goto(`${BASE}/?shortcut=${PLACE}&hjalte=tjej&seed=1` + (cap === 'av' ? '' : `&trafik=1&trafikbilar=${c}&trafikcyklar=${b}`));
  await page.waitForFunction(() => window.__game && window.__game.state && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const cdp = await context.newCDPSession(page);
  // the director quiet, the tiles in, the traffic up to its caps: 25 s unthrottled
  await page.evaluate(() => { window.__game.quiet(true); window.__game.clearDinos(); });
  await page.waitForTimeout(25000);
  await page.evaluate(() => { window.__game.perf(true); const t = window.__game.trafiken(); if (t) { const S = t.stats; S.ms = 0; S.frames = 0; S.msMax = 0; S.vehFrames = 0; for (const k in S.parts) { S.parts[k] = 0; S.partsMax[k] = 0; } } });
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await page.waitForTimeout(SEK * 1000);
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const r = await page.evaluate(() => { const G = window.__game, p = G.perf(), s = G.state(), t = G.trafik(); return { p, calls: s.renderer.calls, tris: s.renderer.triangles, t: t ? { count: t.count, stats: t.stats, draw: t.draw } : null }; });
  const T = r.t;
  console.log(`${cap.padEnd(5)} bildrutans CPU p50 ${r.p.cpu.p50} p95 ${r.p.cpu.p95} ms (update p50 ${r.p.update.p50}), ${r.p.n} bildrutor, över 33 ms: ${r.p.over33}; ritanrop ${r.calls}, trianglar ${r.tris}`
    + (T ? `; trafiken ${T.stats.ms} ms per bildruta (värst ${T.stats.msMax}): fälten ${T.stats.parts.net}, körningen ${T.stats.parts.drive}, fordon att ta ${T.stats.parts.park}, instanserna ${T.stats.parts.draw}; fordon i snitt ${T.stats.vehicles} (nu ${T.count.car} bilar, ${T.count.bike} cyklister); trafikens ritanrop ${T.draw.calls}` : '')
    + (errors.length ? `; SIDFEL ${errors.length}: ${errors[0]}` : ''));
  await context.close();
}
await browser.close();
