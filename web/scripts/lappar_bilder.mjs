// The papers on the wind that show the way (beacon_kinds.js trail), seen from
// the game's camera while she walks a stretch with turns: from Prästgatan by
// Mårten Trotzigs gränd to the fountain on Stortorget (Nödblosset, step 0),
// along the way the guide gives (guide.js), as a player would follow it.
// Not a test: pictures and counts, before (?lappar=gamla) and after.
//   scripts/slot.sh node scripts/lappar_bilder.mjs                   (from web/; URL=http://127.0.0.1:5213)
//   LAPPAR=gamla for the old flurry; FROM=x,z another start; EVERY=1.5 s of game time between pictures
// Pictures: blender/cache/lappar/<ny|gamla>_<nn>.png; per picture how many scraps live and how near the camera.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/lappar');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5213';
const OLD = process.env.LAPPAR === 'gamla';
const TAG = OLD ? 'gamla' : 'ny';
const FROM = (process.env.FROM || '113.0,204.0').split(',').map(Number);
const EVERY = +(process.env.EVERY || 1.5);
const N = +(process.env.N || 14);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&sido=0' + (OLD ? '&lappar=gamla' : ''));
await page.waitForFunction(() => window.__game && window.__dbg && window.__dbg.missions && window.__game.state().phase === 'play', null, { timeout: 180000 });
await g(() => { window.__game.immortal(true); });
await g(([x, z]) => window.__game.teleport(x, z, 200), FROM);
for (let i = 0; i < 120; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); }
// the guide's field towards the step's place
for (let i = 0; i < 60; i++) { await g(() => window.__game.step(5)); if (await g(() => window.__dbg.missions.guide.ready)) break; }
const info = [];
for (let k = 0; k < N; k++) {
  // walk along the way for EVERY s, steering at a point 1.5 m ahead, as a player following the papers
  const frames = Math.round(EVERY * 60);
  for (let f = 0; f < frames; f += 6) {
    await g(() => {
      window.__game.clearDinos();
      const M = window.__dbg.missions, h = window.__dbg.hero, a = M.guide.ahead(h.pos.x, h.pos.z, 1.5);
      if (a) window.__game.setInput({ forward: true, yaw: Math.atan2(a.x - h.pos.x, -(a.z - h.pos.z)) * 180 / Math.PI });
      else window.__game.setInput(null);
      window.__game.step(6);
    });
  }
  await g(() => window.__game.setInput(null));
  for (let i = 0; i < 20; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(150); }
  const s = await g(() => {
    const B = window.__dbg.missions.beacons, id = window.__dbg.missions._trailId, b = B.list.get(id), h = window.__dbg.hero, cam = window.__dbg.camera || null;
    const M = window.__dbg.missions, a = M.guide.ahead(h.pos.x, h.pos.z, 2);
    let near = Infinity;
    if (b && cam) {
      const mesh = b.root.children[0], m = new mesh.matrix.constructor(), p = cam.position.clone();
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); const e = m.elements; const sc = Math.hypot(e[0], e[1], e[2]); if (sc < 1e-4) continue; near = Math.min(near, Math.hypot(e[12] - p.x, e[13] - p.y, e[14] - p.z)); }
    }
    return { x: +h.pos.x.toFixed(1), z: +h.pos.z.toFixed(1), left: a ? +a.left.toFixed(0) : null, trail: b ? b.info() : null, nearCam: isFinite(near) ? +near.toFixed(1) : null };
  });
  const f = path.join(OUT, `${TAG}_${String(k).padStart(2, '0')}.png`);
  await page.screenshot({ path: f });
  info.push(s);
  console.log(k, JSON.stringify(s));
  if (s.left != null && s.left < 8) break;
}
const lives = info.map((s) => (s.trail ? s.trail.live : 0));
console.log(TAG, 'lappar i bild: medel', (lives.reduce((a, b) => a + b, 0) / lives.length).toFixed(1), 'max', Math.max(...lives), '; närmast kameran', Math.min(...info.map((s) => s.nearCam ?? 99)), 'm');
console.log(errors.length ? 'sidfel: ' + errors.slice(0, 5).join(' | ') : 'inga sidfel');
await browser.close();
