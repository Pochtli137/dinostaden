// Pictures from inside Storkyrkan, from the places the reference photos were taken (docs/storkyrkan.md).
// She is put at a point in the church's own frame (u along the church to the east, v to the north, metres),
// turned, and the picture is taken after a second of game time.
//   URL=http://127.0.0.1:5195 OUT=../docs/storkyrkan scripts/slot.sh node scripts/storkyrkan_bilder.mjs
//   ONLY=mittgang,goran   only these
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5195';
const OUT = path.resolve(process.env.OUT || '../blender/cache/storkyrkan/bilder');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const TAG = process.env.TAG ? '_' + process.env.TAG : '';
fs.mkdirSync(OUT, { recursive: true });

// name, where she stands (u, v), what she looks towards (u, v), look up in degrees
const VIEWS = [
  ['ute', -4.6, 8.2, -1.75, 12.0, 8],
  ['vapenhus', 2.5, 12.4, 14, 12.4, 4],
  ['mittgang', 18.0, 12.45, 60, 12.45, 8],
  ['mittgang_valv', 24.0, 12.45, 60, 12.45, 30],
  ['predikstol', 33.0, 11.6, 40.5, 14.9, 14],
  ['predikstol_ost', 45.5, 11.2, 40.5, 14.9, 16],
  ['kungastolar', 42.0, 12.45, 60, 12.45, 10],
  ['altare', 54.5, 12.45, 64, 12.45, 12],
  ['goran', 49.0, 19.75, 54.7, 19.75, 16],
  ['goran_sydvast', 50.6, 14.6, 54.7, 19.75, 22],
  ['goran_syd', 53.6, 12.6, 54.7, 19.75, 20],
  ['vadersol', 45.4, -1.0, 45.4, -4.6, 6],
  ['sodra_skeppet', 18.5, 5.05, 60, 5.05, 8],
  ['orgel', 31.0, 12.45, 15, 12.45, 16],
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await klocka(page).take();
await page.evaluate(() => window.__game.immortal(true));
const fl = await page.evaluate(() => { const it = window.__dbg.level.data.interiors.find((q) => q.id === 'storkyrkan'); return it ? it.flat : null; });
if (!fl) { console.log('ingen kyrka i city.json'); await browser.close(); process.exit(1); }
const G = (u, v) => [fl.o[0] + fl.ex[0] * u + fl.ey[0] * v, fl.o[1] + fl.ex[1] * u + fl.ey[1] * v];
for (const [name, u, v, tu, tv, up] of VIEWS) {
  if (ONLY && !ONLY.includes(name)) continue;
  const [x, z] = G(u, v), [tx, tz] = G(tu, tv);
  const h = Math.atan2(tx - x, -(tz - z)) * 180 / Math.PI;
  await page.evaluate(([x, z, hd]) => { window.__game.setInput(null); window.__game.teleport(x, z, hd); }, [x, z, h]);
  await page.evaluate(() => window.__game.run(1.5, { state: false }));
  if (up) {
    // the arrow key turns the look up at 90 degrees a second after a short ramp; standing still it stays
    await page.evaluate(() => window.__game.setInput({ lookUp: true }));
    await page.evaluate((t) => window.__game.run(t, { state: false }), up / 90 + 0.08);
    await page.evaluate(() => window.__game.setInput(null));
  }
  for (let k = 0; k < 40; k++) {         // the tiles round her shown (the silhouette stands in for a tile until then)
    await page.waitForTimeout(400);
    if (await page.evaluate(() => { window.__game.step(2); return window.__game.ready(); })) break;
  }
  await page.evaluate(() => { window.__game.step(3); });
  const s = await page.evaluate(() => { const s = window.__game.state(); return { x: s.hero.x, z: s.hero.z, inside: s.inside }; });
  await page.screenshot({ path: path.join(OUT, `spel_${name}${TAG}.png`) });
  console.log(name, 'står', s.x.toFixed(1), s.z.toFixed(1), 'inne i:', s.inside);
}
for (const e of errors.slice(0, 8)) console.log('  ' + e);
await browser.close();
