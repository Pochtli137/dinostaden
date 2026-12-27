// Step 0 of the roof flight (docs/takflyg.md): numbers before anything is built. Not a test.
// Every part uses only what main has (the test hooks' pinCam and enterRegion), so it runs on any build.
//   SLOT_EXCLUSIVE=1 zsh scripts/slot.sh node scripts/takflyg_matt.mjs      (from web/, a server up, on mains power)
//   URL=http://127.0.0.1:5195  TAG=nu  THROTTLE=4 (the CPU slowed, a stand-in for an iPad; 0 = not slowed)
//   DEL=luft,mark,byte     which parts (default all three)
// Parts (real time):
//   luft   Gamla stan from the air: the camera flown at 13 m/s (the flight's cruise) along three ways at 40, 55
//          and 75 m over the sea, looking ahead and a little down as the flight's camera does, and held still
//          east of the island at 75 m with all of it in the picture. The island streams round the camera as it
//          does in the flight; she stands on Stortorget. Every frame's CPU time, gap and draw calls.
//   mark   the baseline with the same method: she stands on Stortorget and on Skeppsbron and the view pans.
//   byte   the swap of areas in the air: from Skeppsholmen (the camera held over Strömmen, looking west at
//          Gamla stan) to Gamla stan and back; the ms it takes, the longest frame meanwhile, and pictures
//          before, during and after (blender/cache/takflyg/byte_*.png).
// Out: one line per reading and blender/cache/takflyg/matt_<TAG>.json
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
const THROTTLE = +(process.env.THROTTLE ?? 4);
const DEL = (process.env.DEL || 'luft,mark,byte').split(',');
const V = 13;
// [name, m over the sea, from [x, z], to [x, z]]
const VAGAR = [
  ['oster_vaster_55', 55, [430, 20], [-240, 20]],
  ['soder_norr_40', 40, [70, 430], [-20, -330]],
  ['norr_soder_75', 75, [-40, -330], [120, 420]],
];
// [name, camera [x, m over the sea, z], looks at [x, y, z]]
const STILLA = [['hela_on_75', [470, 75, 60], [0, 10, 40]], ['over_stortorget_45', [60, 45, 40], [-120, 5, -40]]];
// [name, x, z, compass degrees]
const MARK = [['stortorget', -12.0, -3.2, 252], ['skeppsbron', 295, -60, 80]];

const load = () => (fs.existsSync('/usr/sbin/sysctl') ? require('child_process').execFileSync('/usr/sbin/sysctl', ['-n', 'vm.loadavg']).toString().trim() : '');
const power = () => { try { return require('child_process').execFileSync('/usr/bin/pmset', ['-g', 'batt']).toString().split('\n')[0].trim(); } catch (e) { return ''; } };
const res = { tag: TAG, url: BASE, throttle: THROTTLE, power: power(), luft: {}, mark: {}, byte: {} };
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });

async function open(address) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + address);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
  await page.evaluate(() => { window.__game.realtime && window.__game.realtime(); window.__game.immortal(true); window.__game.quiet(true); });
  return page;
}
const throttle = async (page, rate = THROTTLE) => { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: rate || 1 }); };
const sample = (page) => page.evaluate(() => {
  window.__calls = []; window.__tris = []; window.__sampling = true;
  const f = () => { if (!window.__sampling) return; const G = window.__dbg.G; window.__calls.push(G.sceneDrawn || 0); window.__tris.push(window.__dbg.renderer.info.render.triangles); requestAnimationFrame(f); };
  requestAnimationFrame(f);
  window.__game.perf(true);
});
const read = (page) => page.evaluate(() => {
  window.__sampling = false;
  const p = window.__game.perf(false), c = window.__calls.slice().sort((a, b) => a - b), q = (k) => (c.length ? c[Math.min(c.length - 1, Math.floor(c.length * k))] : null);
  const L = window.__dbg.level;
  return { frames: p.n, gap: p.gap, cpu: p.cpu, update: p.update, over33: p.over33, over50: p.over50, calls: { p50: q(0.5), p95: q(0.95), max: q(1) }, ratio: window.__game.res ? +window.__game.res().ratio.toFixed(2) : null,
    tiles: L && L.tiles ? L.tiles.filter((t) => t.state === 'shown').length : null };
});
async function streamed(page, maxS = 30) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxS * 1000) {
    const ok = await page.evaluate(() => { const L = window.__dbg.level, c = window.__dbg.camera.position; return !L || !L.tiles || L.tiles.every((t) => t.state === 'shown' || t.state === 'failed' || L._dist(t, c.x, c.z) > 140); });
    if (ok) return true;
    await page.waitForTimeout(200);
  }
  return false;
}
// the camera flown from a to b at h m over the sea, as the flight's camera looks: ahead and a little down
const fly = (page, a, b, h, v) => page.evaluate(([a, b, h, v]) => new Promise((done) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t0 = performance.now();
  const f = () => {
    const s = Math.min(L, (performance.now() - t0) / 1000 * v), x = a[0] + ux * s, z = a[1] + uz * s;
    window.__game.pinCam([x, h, z], [x + ux * 18.5, h - 3.8, z + uz * 18.5]);
    if (s >= L) { done(true); return; }
    requestAnimationFrame(f);
  };
  f();
}), [a, b, h, v]);

if (DEL.includes('luft')) {
  const page = await open('/?shortcut=stortorget&hjalte=tjej&seed=1&debug=1&profil=0');
  for (const rate of THROTTLE ? [THROTTLE, 0] : [0]) {
    await throttle(page, rate);
    for (const [name, h, a, b] of VAGAR) {
      const ux = (b[0] - a[0]), uz = (b[1] - a[1]), L = Math.hypot(ux, uz);
      await page.evaluate(([a, h, ux, uz]) => window.__game.pinCam([a[0], h, a[1]], [a[0] + ux * 18.5, h - 3.8, a[1] + uz * 18.5]), [a, h, ux / L, uz / L]);
      await page.waitForTimeout(1500);
      const ok = await streamed(page);
      await sample(page);
      await fly(page, a, b, h, V);
      const o = await read(page);
      o.streamed = ok; o.load = load(); o.m = Math.round(L);
      (res.luft[name + (rate ? '' : '_obromsad')] = o);
      console.log(`luft ${name} broms ${rate || 1}: ${JSON.stringify(o)}`);
      if (rate === (THROTTLE || 0)) await page.screenshot({ path: path.join(OUT, `luft_${name}.png`) });
    }
    for (const [name, p, t] of STILLA) {
      await page.evaluate(([p, t]) => window.__game.pinCam(p, t), [p, t]);
      await page.waitForTimeout(1500);
      const ok = await streamed(page);
      await page.waitForTimeout(2500);
      await sample(page);
      await page.waitForTimeout(8000);
      const o = await read(page);
      o.streamed = ok; o.load = load();
      res.luft[name + (rate ? '' : '_obromsad')] = o;
      console.log(`luft ${name} broms ${rate || 1}: ${JSON.stringify(o)}`);
      if (rate === (THROTTLE || 0)) await page.screenshot({ path: path.join(OUT, `luft_${name}.png`) });
    }
  }
  await page.close();
}

if (DEL.includes('mark')) {
  const page = await open('/?shortcut=stortorget&hjalte=tjej&seed=1&debug=1&profil=0');
  await throttle(page);
  for (let r = 0; r < 2; r++) for (const [name, x, z, deg] of MARK) {
    await page.evaluate(([x, z, deg]) => { const G = window.__game; G.setInput(null); G.teleport(x, z, deg); }, [x, z, deg]);
    await page.waitForTimeout(1500);
    const ok = await streamed(page);
    await page.evaluate(() => {
      window.__pan = true;
      let d = 1, a = 0;
      const f = () => { if (!window.__pan) return; window.__game.look(0.25 * d, 0); a += 0.25 * d; if (Math.abs(a) > 20) d = -d; requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
    await page.waitForTimeout(3000);
    await sample(page);
    await page.waitForTimeout(8000);
    const o = await read(page);
    await page.evaluate(() => { window.__pan = false; });
    o.streamed = ok; o.load = load();
    (res.mark[name] = res.mark[name] || []).push(o);
    console.log(`mark ${name} ${r + 1}: ${JSON.stringify(o)}`);
  }
  await page.close();
}

if (DEL.includes('byte')) {
  for (const rate of THROTTLE ? [THROTTLE, 0] : [0]) {
    const page = await open('/?shortcut=kastellet&hjalte=tjej&seed=1&debug=1&profil=0');
    await throttle(page, rate);
    const tag = rate ? 'broms' + rate : 'obromsad';
    // over Strömmen, 45 m up, looking west at Gamla stan: what stands there before its tiles are in
    const P = [470, 45, 60], T = [200, 12, 40];
    await page.evaluate(([p, t]) => window.__game.pinCam(p, t), [P, T]);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(OUT, `byte_${tag}_0_fore.png`) });
    for (const [to, n] of [['gamla_stan', 1], ['skeppsholmen', 2]]) {
      // looking at the area she flies to
      const p2 = to === 'gamla_stan' ? P : [450, 45, 60], t2 = to === 'gamla_stan' ? T : [760, 12, 60];
      await page.evaluate(([p, t]) => window.__game.pinCam(p, t), [p2, t2]);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(OUT, `byte_${tag}_${n}_${to}_a_fore.png`) });
      await page.evaluate((to) => {
        window.__swap = { done: false, ms: null, gaps: [], t0: performance.now() };
        let last = performance.now();
        const f = () => { const now = performance.now(); window.__swap.gaps.push(now - last); last = now; if (!window.__swap.done || now - window.__swap.t1 < 12000) requestAnimationFrame(f); else window.__swap.over = true; };
        requestAnimationFrame(f);
        window.__game.enterRegion(to).then((ms) => { window.__swap.ms = ms; window.__swap.done = true; window.__swap.t1 = performance.now(); window.__swap.n = window.__swap.gaps.length; });
      }, to);
      // pictures while it goes on: every 250 ms until it is done, then at 0.5, 2, 5 and 10 s after
      let k = 0;
      const t0 = Date.now();
      while (Date.now() - t0 < 60000) {
        const done = await page.evaluate(() => window.__swap.done);
        if (done) break;
        if (k < 8) await page.screenshot({ path: path.join(OUT, `byte_${tag}_${n}_${to}_b_under${k}.png`) });
        k++;
        await page.waitForTimeout(200);
      }
      // (the game goes on where the hooks' switch leaves it: she stands where the area begins)
      await page.evaluate(() => { const L = window.__dbg.level, s = L.data.spawn.hero.pos; window.__game.teleport(s[0], s[1], 0); });
      for (const [s, lab] of [[0.5, 'c_05s'], [1.5, 'd_2s'], [3, 'e_5s'], [5, 'f_10s']]) { await page.waitForTimeout(s * 1000); await page.screenshot({ path: path.join(OUT, `byte_${tag}_${n}_${to}_${lab}.png`) }); }
      await page.waitForFunction(() => window.__swap.over, null, { timeout: 30000 });
      const o = await page.evaluate(() => {
        const S = window.__swap, during = S.gaps.slice(0, S.n), after = S.gaps.slice(S.n);
        const mx = (a) => (a.length ? +Math.max(...a).toFixed(0) : null), cnt = (a, lim) => a.filter((x) => x > lim).length;
        const L = window.__dbg.level;
        return { ms: S.ms, wallMs: Math.round(S.t1 - S.t0), framesDuring: during.length, longestDuring: mx(during), over100During: cnt(during, 100), longestAfter: mx(after), over50After: cnt(after, 50), over100After: cnt(after, 100),
          tilesShown: L.tiles.filter((t) => t.state === 'shown').length, region: window.__game.region().id };
      });
      o.load = load();
      res.byte[`${to}_${tag}`] = o;
      console.log(`byte till ${to} ${tag}: ${JSON.stringify(o)}`);
    }
    await page.close();
  }
}

fs.writeFileSync(path.join(OUT, `matt_${TAG}.json`), JSON.stringify(res, null, 1));
console.log(errors.length ? `SIDFEL: ${[...new Set(errors)].join(' | ')}` : 'inga sidfel');
await browser.close();
