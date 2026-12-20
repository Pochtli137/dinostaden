// Frame time at Kastellholmsbron with the guardian in view, for a before and after (vaktare.js).
// Not a test: numbers. The places are fixed points on the way to the bridge, so the same script
// measures any build (another figure, another size: EXTRA='&vaktskala=1.5').
//   SLOT_EXCLUSIVE=1 zsh scripts/slot.sh node scripts/vaktare_fart.mjs      (from web/, a server up)
//   URL=http://127.0.0.1:5195  TAG=nu  SEK=8  VARV=2  THROTTLE=4 (the CPU slowed, a stand-in for an iPad)
// Places (she stands, the view pans 20 degrees either way, real time), in metres along the bridge
// from the abutment on Skeppsholmen:
//   langt   30 m before the bridge: the guardian asleep, far off
//   vaken   7.5 m before it: the guardian awake and looking at her, the control box beside her
//   nara    2 m onto it: by its head, it roars
// Out: one line per place and round, and blender/cache/vaktare/fart_<TAG>.json
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/vaktare');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const SEK = +(process.env.SEK || 8), VARV = +(process.env.VARV || 2), THROTTLE = +(process.env.THROTTLE || 0);
const AT = (t, n = 0) => [954.0 + 0.4472 * t - 0.8944 * n, 133.0 + 0.8944 * t + 0.4472 * n];
const PLACES = [['langt', -30], ['vaken', -7.5], ['nara', 2]];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const g = (fn, a) => page.evaluate(fn, a);
const load = () => (fs.existsSync('/usr/sbin/sysctl') ? require('child_process').execFileSync('/usr/sbin/sysctl', ['-n', 'vm.loadavg']).toString().trim() : '');
const res = { tag: TAG, url: BASE, sek: SEK, throttle: THROTTLE, places: {} };

await page.goto(BASE + '/?shortcut=bron&hjalte=tjej&debug=1&bronto=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
for (let i = 0; i < 240; i++) { const v = await g(() => { window.__game.step(5); return window.__game.vaktare && window.__game.vaktare(); }); if (v && v.ready && (await g(() => window.__game.ready(60)))) break; await page.waitForTimeout(250); }
const v0 = await g(() => window.__game.vaktare());
res.scale = v0 && v0.scale;
if (THROTTLE) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE }); }

for (let r = 0; r < VARV; r++) for (const [name, t] of PLACES) {
  await g(([x, z]) => { const G = window.__game; G.setInput(null); G.teleport(x, z, 153.4); }, AT(t));
  for (let i = 0; i < 60; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); }
  await g(() => {
    window.__game.realtime(); window.__pan = true;
    let d = 1, a = 0;
    const f = () => { if (!window.__pan) return; window.__game.look(0.25 * d, 0); a += 0.25 * d; if (Math.abs(a) > 20) d = -d; requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  await page.waitForTimeout(3000);
  await g(() => window.__game.perf(true));
  await page.waitForTimeout(SEK * 1000);
  const o = await g(() => { const s = window.__game.state(), p = window.__game.perf(false), v = window.__game.vaktare(); return { frames: p.n, gap: p.gap, cpu: p.cpu, update: p.update, over33: p.over33, calls: window.__dbg.G.sceneDrawn ?? window.__dbg.G.sceneCalls, tris: s.renderer.triangles, shown: v && v.shown }; });
  o.load = load();
  await g(() => { window.__pan = false; });
  (res.places[name] = res.places[name] || []).push(o);
  console.log(`${name} ${r + 1}: ${JSON.stringify(o)}`);
}
fs.writeFileSync(path.join(OUT, `fart_${TAG}.json`), JSON.stringify(res));
console.log(`skala ${res.scale ?? 'okänd'}, ${errors.length ? 'sidfel: ' + errors.join(' | ') : 'inga sidfel'}`);
await browser.close();
