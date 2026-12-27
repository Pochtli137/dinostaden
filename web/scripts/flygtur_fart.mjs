// Frame time in the flight from Kastellet's top (src/minigames/flygtur.js) against standing on
// Kastellholmen. Not a test: numbers. The standing places use only what every build has, so the
// same script measures main (URL=) for the baseline.
//   SLOT_EXCLUSIVE=1 zsh scripts/slot.sh node scripts/flygtur_fart.mjs      (from web/, a server up, on mains power)
//   URL=http://127.0.0.1:5195  TAG=nu  SEK=8  VARV=2  THROTTLE=4 (the CPU slowed, a stand-in for an iPad)
//   DEL=sta,flyg,hel       which parts (default all three)
//   EXTRA='&ockludering=0' more of the address (the occlusion off, ?tornodla=0 without the pterosaur on the tower)
//   LEAD=0                 the island is not streamed in ahead of her (FLYGTUR.LEAD_M off, for the comparison)
// Parts (real time):
//   sta    she stands and the view pans 20 degrees either way: terrassen (under the tower, looking out over
//          Skeppsholmen), backen (Kastellbacken, 101 m from the tower, looking at it and at what sits on it), and
//          two places the flight passes over: garden (the farm) and bron (the bridge's end on Skeppsholmen, looking
//          west along the shore the low pass follows)
//   flyg   the flight set in the air and flown straight for SEK seconds: kastellet (in over Kastellet from
//          Skeppsholmen), garden (north over the farm), vatten (down to the water south of Skeppsholmen, the
//          wing tips in it)
//   hel    one whole flight by the good bot, from the crest to the stars: every frame's gap, the longest, how
//          many over 33 and 50 ms, the draw calls
// Out: one line per place and round, and blender/cache/flygtur/fart_<TAG>.json
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/flygtur');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const SEK = +(process.env.SEK || 8), VARV = +(process.env.VARV || 2), THROTTLE = +(process.env.THROTTLE ?? 4);
const DEL = (process.env.DEL || 'sta,flyg,hel').split(',');
const EXTRA = process.env.EXTRA || '';
const LEAD = process.env.LEAD !== '0';
// [name, x, z, compass degrees]
const STA = [['terrassen', 1088, 272, 300], ['backen', 1010.5, 212, 116], ['garden', 992, -22, 270], ['bron', 949.5, 124.1, 270]];
// [name, x, z, m over the sea, compass degrees, keys held]
const FLYG = [['kastellet', 1005, 195, 50, 122, []], ['garden', 930, 75, 46, 350, []], ['vatten', 940, 160, 16, 270, ['KeyS']]];

const load = () => (fs.existsSync('/usr/sbin/sysctl') ? require('child_process').execFileSync('/usr/sbin/sysctl', ['-n', 'vm.loadavg']).toString().trim() : '');
const res = { tag: TAG, url: BASE, sek: SEK, throttle: THROTTLE, extra: EXTRA, lead: LEAD, sta: {}, flyg: {}, hel: null };
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });

async function open(address) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + address + EXTRA);
  return page;
}
const throttle = async (page) => { if (THROTTLE) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE }); } };
// the draw calls of every frame (render.js G.sceneDrawn: the scene's own, before the post passes)
const sample = (page) => page.evaluate(() => {
  window.__calls = []; window.__sampling = true;
  const f = () => { if (!window.__sampling) return; const G = window.__dbg.G; window.__calls.push(G.sceneDrawn || 0); requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
const read = (page) => page.evaluate(() => {
  window.__sampling = false;
  const p = window.__game.perf(false), c = window.__calls.slice().sort((a, b) => a - b), q = (k) => (c.length ? c[Math.min(c.length - 1, Math.floor(c.length * k))] : null);
  const L = window.__dbg.level, R = window.__game.region ? window.__game.region() : null, people = window.__dbg.crowd && window.__dbg.crowd.stats;
  return { frames: p.n, gap: p.gap, cpu: p.cpu, update: p.update, over33: p.over33, calls: { p50: q(0.5), max: q(1) }, ratio: window.__game.res ? +window.__game.res().ratio.toFixed(2) : null,
    tiles: L.tiles ? L.tiles.filter((t) => t.state === 'shown').length : null,
    // (the crowd is what varies from one reading to the next: how many are posed this frame, and where the ferry is)
    people: people ? { animated: people.animated, cheap: people.cheap } : null, ferry: R && R.ferry ? `${R.ferry.phase} ${Math.round(R.ferry.s || 0)}` : null };
});
// every tile near the camera shown (the island streams on the wall clock)
async function streamed(page, maxS = 25) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxS * 1000) {
    const ok = await page.evaluate(() => { const L = window.__dbg.level, c = window.__dbg.camera.position; return !L.tiles || L.tiles.every((t) => t.state === 'shown' || t.state === 'failed' || L._dist(t, c.x, c.z) > 140); });
    if (ok) return true;
    await page.waitForTimeout(200);
  }
  return false;
}

if (DEL.includes('sta')) {
  const page = await open('/?shortcut=kastellet&hjalte=tjej&seed=1&debug=1');
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
  await page.evaluate(() => window.__game.realtime && window.__game.realtime());
  await throttle(page);
  for (let r = 0; r < VARV; r++) for (const [name, x, z, deg] of STA) {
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
    await page.evaluate(() => window.__game.perf(true));
    await sample(page);
    await page.waitForTimeout(SEK * 1000);
    const o = await read(page);
    await page.evaluate(() => { window.__pan = false; });
    o.streamed = ok; o.load = load();
    o.odla = await page.evaluate(() => { const k = window.__game.kastell && window.__game.kastell(); return k && k.odla ? { visible: k.odla.visible, onTower: k.odla.onTower } : null; });
    (res.sta[name] = res.sta[name] || []).push(o);
    console.log(`sta ${name} ${r + 1}: ${JSON.stringify(o)}`);
  }
  await page.close();
}

const flight = (page) => page.waitForFunction(() => { const S = window.__game && window.__game.sido && window.__game.sido(); return S && S.run && S.run.state === 'play' && S.run.game && S.run.game.fig; }, null, { timeout: 300000 });

if (DEL.includes('flyg')) {
  const page = await open('/?shortcut=flygturen&hjalte=tjej&seed=1&debug=1&profil=0');
  await flight(page);
  await page.evaluate((lead) => { window.__game.realtime && window.__game.realtime(); window.__game.sido().run.game.noLead = !lead; }, LEAD);
  await throttle(page);
  for (let r = 0; r < VARV; r++) for (const [name, x, z, y, deg, keys] of FLYG) {
    // set there and held still until the island round her is in, then flown
    await page.evaluate(([x, z, y, deg]) => { const gm = window.__game.sido().run.game; gm.place(x, z, y, deg); gm.goalT = 0; gm.frozen = true; }, [x, z, y, deg]);
    await page.waitForTimeout(1500);
    const ok = await streamed(page);
    for (const k of keys) await page.keyboard.down(k);
    await page.evaluate(() => { window.__game.sido().run.game.frozen = false; });
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.__game.perf(true));
    await sample(page);
    await page.waitForTimeout(SEK * 1000);
    const o = await read(page);
    for (const k of keys) await page.keyboard.up(k);
    const s = await page.evaluate(() => { const s = window.__game.sido().run.game.state(); return { phase: s.phase, pos: s.pos, clear: s.clear, tip: s.tip, spray: s.spray }; });
    o.streamed = ok; o.load = load(); o.end = s;
    (res.flyg[name] = res.flyg[name] || []).push(o);
    console.log(`flyg ${name} ${r + 1}: ${JSON.stringify(o)}`);
  }
  await page.close();
}

if (DEL.includes('hel')) {
  const page = await open('/?shortcut=flygturen&hjalte=tjej&seed=1&debug=1&profil=0&minibot=bra');
  await flight(page);
  await page.evaluate((lead) => { window.__game.realtime && window.__game.realtime(); window.__game.sido().run.game.noLead = !lead; window.__game.perf(true); }, LEAD);
  await throttle(page);
  await page.evaluate(() => window.__game.perf(true));
  await sample(page);
  const gaps = [], cpus = [], marks = [];
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < 400000) {
    await page.waitForTimeout(3000);
    const o = await page.evaluate(() => {
      const p = window.__game.perf(true, true), S = window.__game.sido(), gm = S.run && S.run.game, s = gm && gm.fig ? gm.state() : null;
      return { gaps: p.gaps, cpus: p.cpus, run: S.run ? S.run.state : null, s: s ? { t: s.t, phase: s.phase, stage: s.stage, pos: s.pos, taken: s.star && s.star.taken } : null };
    });
    // (where the long frames were: the flight's own clock and place at each reading)
    const worst = o.gaps.length ? Math.max(...o.gaps) : 0;
    if (o.s) marks.push({ t: o.s.t, phase: o.s.phase + (o.s.stage ? ':' + o.s.stage : ''), pos: o.s.pos, worst, n: o.gaps.length });
    gaps.push(...o.gaps); cpus.push(...o.cpus); last = o;
    if (!o.run || o.run === 'result' || o.run === 'done') break;
  }
  const calls = await page.evaluate(() => { window.__sampling = false; const c = window.__calls.slice().sort((a, b) => a - b); return { p50: c[Math.floor(c.length * 0.5)], p95: c[Math.floor(c.length * 0.95)], max: c[c.length - 1] }; });
  const q = (a, k) => { const b = a.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * k))].toFixed(2) : null; };
  res.hel = {
    frames: gaps.length, wall: +((Date.now() - t0) / 1000).toFixed(1), end: last && last.s, run: last && last.run,
    gap: { p50: q(gaps, 0.5), p95: q(gaps, 0.95), p99: q(gaps, 0.99), max: q(gaps, 1) }, cpu: { p50: q(cpus, 0.5), p95: q(cpus, 0.95), max: q(cpus, 1) },
    over33: gaps.filter((x) => x > 33.4).length, over50: gaps.filter((x) => x > 50).length, over100: gaps.filter((x) => x > 100).length,
    calls, ratio: await page.evaluate(() => (window.__game.res ? +window.__game.res().ratio.toFixed(2) : null)), load: load(),
    worst: marks.slice().sort((a, b) => b.worst - a.worst).slice(0, 5),
  };
  console.log(`hel: ${JSON.stringify(res.hel)}`);
  await page.close();
}

fs.writeFileSync(path.join(OUT, `fart_${TAG}.json`), JSON.stringify(res, null, 1));
console.log(errors.length ? `SIDFEL: ${[...new Set(errors)].join(' | ')}` : 'inga sidfel');
await browser.close();
