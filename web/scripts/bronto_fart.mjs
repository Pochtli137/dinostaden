// Frame time with a brontosaur in view on Skeppsholmen and with the pterosaur by the ferry, for a
// before and after (bronto.js, flygodla.js). Not a test: numbers. The same places and the same
// stretch of the crossing are measured on a build without the animals, so the two can be compared.
//   SLOT_EXCLUSIVE=1 scripts/slot.sh node scripts/bronto_fart.mjs      (from web/, a server up)
//   URL=http://127.0.0.1:5195  TAG=nu  SEK=10  VARV=2
// Places (she stands, the view pans 15 degrees a second, real time):
//   lund    20 m outside the first brontosaur's round, facing it (838, -44)
//   kaj     20 m outside the second one's round, by the path to Kastellholmen (990, 60)
// The crossing: from where the areas are swapped to the landing, at the ferry's own speed (the
// pterosaur flies from 0.42 of the way).
// Out: one line per place and blender/cache/bronto/fart_<TAG>.json
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/bronto');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const SEK = +(process.env.SEK || 10), VARV = +(process.env.VARV || 2);
// [name, where she stands, what she faces]
const PLACES = [['lund', [838, -44], 12], ['kaj', [990, 60], 10]];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const g = (fn, a) => page.evaluate(fn, a);
const res = { tag: TAG, url: BASE, sek: SEK, load: [], places: {}, ferry: [] };
const load = () => fs.existsSync('/usr/sbin/sysctl') ? require('child_process').execFileSync('/usr/sbin/sysctl', ['-n', 'vm.loadavg']).toString().trim() : '';

await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&titlar=0&uppdrag=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
await g(() => { window.__game.immortal(true); if (window.__game.quiet) window.__game.quiet(true); });

const out = (r) => ({ frames: r.p.n, gap: r.p.gap, cpu: r.p.cpu, update: r.p.update, over33: r.p.over33, over50: r.p.over50, calls: r.calls, tris: r.tris });
const read = () => g(() => { const s = window.__game.state(); return { p: window.__game.perf(false), calls: window.__dbg.G.sceneDrawn ?? window.__dbg.G.sceneCalls, tris: s.renderer.triangles }; });

// ---- the crossing, in real time
async function cross(to) {
  await g((to) => { window.__game.setInput(null); window.__game.auto(null); window.__game.realtime(); window.__game.ferry(to); }, to);
  let on = false, done = false, flew = false;
  for (let i = 0; i < 1500; i++) {
    await page.waitForTimeout(200);
    const s = await g(() => { const F = window.__dbg.ferry, r = window.__game.region(), f = window.__game.flygodla ? window.__game.flygodla() : null; return { id: r.id, phase: r.phase, s: F ? F.s : 0, L: F ? F.L : 0, fp: F ? F.phase : '', swapped: F ? F.swapped : false, fly: f ? f.state : null }; });
    if (s.fly === 'flying') flew = true;
    if (!on && !done && s.fp === 'sailing' && s.swapped && s.L && s.s >= 0.42 * s.L) { on = true; await g(() => window.__game.perf(true)); }
    if (on && (s.fp !== 'sailing' || s.s >= 0.93 * s.L)) { const r = out(await read()); r.to = to; r.flew = flew; r.load = load(); res.ferry.push(r); console.log(`färjan till ${to}${flew ? ' (flygödlan flög)' : ''}: ${JSON.stringify(r)}`); on = false; done = true; }
    if (s.id === to && s.phase === 'play') break;
  }
  await page.waitForTimeout(1500);
}

await cross('skeppsholmen');

// ---- the places on the island
for (let v = 0; v < VARV; v++) for (const [name, [cx, cz], r] of PLACES) {
  await g(([cx, cz, r]) => {
    const G = window.__game, nav = window.__dbg.level.nav;
    // 20 m outside the round, towards the east (the same place on a build without the animals)
    let x = cx + r + 20, z = cz;
    nav.recentre(x, z, true);
    const k = nav.nearestOk(x, z, 1, 14);
    if (k >= 0) { x = nav.cx(k); z = nav.cz(k); }
    G.setInput(null);
    G.teleport(x, z, Math.atan2(cx - x, -(cz - z)) * 180 / Math.PI);
  }, [cx, cz, r]);
  for (let i = 0; i < 60; i++) { if (await g(() => window.__game.ready ? window.__game.ready(60) : true)) break; await page.waitForTimeout(250); }
  await g(() => { window.__game.realtime(); window.__pan = true; let d = 1, a = 0; const f = () => { if (!window.__pan) return; window.__game.look(0.25 * d, 0); a += 0.25 * d; if (Math.abs(a) > 20) d = -d; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.waitForTimeout(2500);
  await g(() => window.__game.perf(true));
  await page.waitForTimeout(SEK * 1000);
  const o = out(await read());
  o.bronto = await g(() => { const b = window.__game.bronto ? window.__game.bronto() : null; return b ? b.filter((q) => q.visible && !q.far).length : 0; });
  o.load = load();
  await g(() => { window.__pan = false; });
  (res.places[name] = res.places[name] || []).push(o);
  console.log(`${name} ${v + 1}: ${JSON.stringify(o)}`);
}

await cross('gamla_stan');
fs.writeFileSync(path.join(OUT, `fart_${TAG}.json`), JSON.stringify(res));
console.log(errors.length ? 'sidfel: ' + errors.join(' | ') : 'inga sidfel');
await browser.close();
