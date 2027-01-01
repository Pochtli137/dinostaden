// The far layer's frame time (docs/innerstad-fjarr.md), by the method of scripts/fart.mjs ABL: frames drawn by
// hand, each closed with gl.finish and a one-pixel read (CPU and GPU in series), the CPU slowed THROTTLE times.
//   SLOT_EXCLUSIVE=1 scripts/slot.sh node scripts/fjarr_fart.mjs        (from web/, the test server up, mains power)
//   URL=http://127.0.0.1:5241  THROTTLE=4  N=120  W=1280 H=720  DEL=ensam,spel  VY=slussen_hog,kaknas
//   ensam: the layer alone (tests/fjarr.html) at its standpoints, the camera panning 60 degrees over the frames;
//          with the water's mirror image as the game draws it near a shore, and the far level only (niva=fjarr)
//   spel:  the game at Gamla stan's widest views, first as it is, then with the layer attached round the backdrop
//          (Fjarr.attach: hidden within the backdrop's 1 700 m, the backdrop's horizon ring off, the far plane out):
//          what the layer adds to a frame there
// Out: one JSON line per measurement.
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const BASE = process.env.URL || 'http://127.0.0.1:5241';
const THROTTLE = +(process.env.THROTTLE || 4), N = +(process.env.N || 120);
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const DEL = (process.env.DEL || 'ensam,spel').split(',');
const VY = process.env.VY ? process.env.VY.split(',') : ['slussen_hog', 'gotgatan', 'skeppsbron', 'vasterbron_ost', 'sveavagen', 'odenplan', 'kaknas', 'ovan'];
// the game's widest views of Gamla stan (scripts/fart.mjs): [shortcut, x, z, heading]
const SPEL = [['skeppsbron', 295, -60, 80], ['slussen', 160, 378, 200], ['stortorget', -12, -3.2, 251.8]];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function open(url) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const cdp = await page.context().newCDPSession(page);
  await page.goto(BASE + url);
  return { page, cdp };
}
const slow = async (cdp, fn) => {
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  try { return await fn(); } finally { if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
};

if (DEL.includes('ensam')) {
  for (const [tag, extra] of [['lagret ensamt', ''], ['lagret ensamt, utan spegelbild', '&spegel=0'], ['bara fjärrnivån', '&niva=fjarr&spegel=0']]) {
    const { page, cdp } = await open(`/tests/fjarr.html?hud=0&w=${W}&h=${H}${extra}`);
    await page.waitForFunction(() => window.__fjarr, null, { timeout: 60000 });
    for (const name of VY) {
      const info = await page.evaluate((n) => window.__fjarr.goto(n), name);
      if (!info) continue;
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.__fjarr.bench(30, 60));      // warm: programs, the mirror image faded in
      const r = await slow(cdp, () => page.evaluate((n) => window.__fjarr.bench(n, 60), N));
      const s = await page.evaluate(() => window.__fjarr.info().stats);
      console.log(JSON.stringify({ del: tag, plats: name, serieMs: r.ms, p95: r.p95, anrop: r.calls, trianglar: r.triangles, nara: s.near.shown, fjarran: s.far.shown, throttle: THROTTLE }));
    }
    await page.close();
  }
}

if (DEL.includes('spel')) {
  const bench = (n) => {
    const gl = window.__dbg.renderer.getContext(), px = new Uint8Array(4), t = [];
    for (let i = 0; i < n; i++) { const t0 = performance.now(); window.__game.step(1, 0); gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - t0); }
    t.sort((a, b) => a - b);
    const info = window.__dbg.renderer.info.render;
    return { ms: +t[n >> 1].toFixed(2), p95: +t[Math.floor(n * 0.95)].toFixed(2), calls: window.__dbg.G.sceneDrawn ?? window.__dbg.G.sceneCalls, triangles: info.triangles };
  };
  for (const [name] of SPEL) {
    const { page, cdp } = await open(`/?seed=1&debug=1&hjalte=tjej&profil=0&titlar=0&uppdrag=0&sido=0&folk=0&shortcut=${name}`);
    await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
    await page.waitForFunction(() => window.__backdrop, null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(6000);
    await page.evaluate(() => { window.__game.realtime && window.__game.realtime(); });
    await page.evaluate(bench, 30);
    // three rounds each way, interleaved: the order's drift shows
    const rounds = [];
    for (let k = 0; k < 3; k++) {
      const a = await slow(cdp, () => page.evaluate(bench, N));
      const att = await page.evaluate(async () => {
        const { Fjarr } = await import('/src/fjarr.js');
        const D = window.__dbg;
        const f = await Fjarr.attach({ scene: D.scene, camera: D.camera, covered: Fjarr.bitsWithin(-11.3, 50.5, 1700) });
        window.__f = f;
        const hz = D.scene.getObjectByName('horisont'); if (hz) { window.__hz = hz; hz.visible = false; }
        const wa = D.scene.getObjectByName('water'); if (wa) { window.__wa = wa; wa.scale.set(1.8, 1, 1.8); }
        for (let i = 0; i < 2000 && !(f.settled() && i > 5); i++) { window.__game.step(1, 0); await new Promise((r) => setTimeout(r, 15)); }
        return f.stats();
      });
      await page.evaluate(bench, 20);
      const b = await slow(cdp, () => page.evaluate(bench, N));
      if (k === 0 && process.env.BILD) await page.screenshot({ path: `${process.env.BILD}_${name}.png` });
      await page.evaluate(() => { window.__f.detach(); if (window.__hz) window.__hz.visible = true; if (window.__wa) window.__wa.scale.set(1, 1, 1); });
      await page.evaluate(bench, 10);
      rounds.push({ utan: a, med: b, lagret: att });
    }
    const med = (v) => v.slice().sort((x, y) => x - y)[v.length >> 1];
    console.log(JSON.stringify({ del: 'spelet', plats: name, utanMs: med(rounds.map((r) => r.utan.ms)), medMs: med(rounds.map((r) => r.med.ms)),
      skillnadMs: +(med(rounds.map((r) => r.med.ms - r.utan.ms))).toFixed(2), omgangar: rounds.map((r) => [r.utan.ms, r.med.ms]),
      anropUtan: rounds[0].utan.calls, anropMed: rounds[0].med.calls, trianglarUtan: rounds[0].utan.triangles, trianglarMed: rounds[0].med.triangles,
      fjarran: rounds[0].lagret.far.shown, nara: rounds[0].lagret.near.shown, throttle: THROTTLE }));
    await page.close();
  }
}
if (errors.length) console.log(JSON.stringify({ errors: [...new Set(errors)].slice(0, 10) }));
await browser.close();
