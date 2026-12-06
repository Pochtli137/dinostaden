// Pictures of the toy blaster (foam.js, blender/heroes.py make_blaster): her holding it aimed, a dart in
// flight, a raptor hit, startled, turning and running off, and T. rex taking three darts. No checks, only
// pictures and a few numbers from the events.
//   npx vite --config src/tests/vite.test.config.mjs --port 5188 --strictPort
//   URL=http://127.0.0.1:5188/ scripts/slot.sh node src/tests/blaster.mjs        (EXTRA='&vapen=pistol' for the old)
// Writes blender/cache/blaster_<what>_<n>.png.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const BASE = process.env.URL || 'http://127.0.0.1:5188/';
const TAG = process.env.TAG || 'blaster';
const PLACE = (process.env.PLACE || '-75,13,155').split(',').map(Number);   // Västerlånggatan, daylight (vyer.mjs)

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const errors = [];
const g = (page, fn, arg) => page.evaluate(fn, arg);

async function open(kind) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(BASE + '?seed=1&debug=1&profil=0&uppdrag=0&hjalte=' + kind + (process.env.EXTRA || ''));
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 120000 });
  await g(page, () => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });
  const [x, z, h] = PLACE;
  await g(page, ([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  for (let i = 0; i < 100; i++) { if (await g(page, () => window.__game.ready(60))) break; await page.waitForTimeout(250); await g(page, () => window.__game.step(1)); }
  return page;
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${TAG}_${name}.png`) });

// 1. her with it, aimed, both of them
for (const kind of ['tjej', 'kille']) {
  const page = await open(kind);
  await g(page, () => { window.__game.setInput({ aim: true }); window.__game.step(40); });
  await page.waitForTimeout(200);
  await shot(page, 'sikte_' + kind);
  await page.close();
}

// 2. a raptor 14 m ahead comes at her; she fires; frames of the dart and of the raptor running off
{
  const page = await open('tjej');
  const id = await g(page, ([x, z, h]) => { const r = h * Math.PI / 180; return window.__game.spawnDino('raptor', x + Math.sin(r) * 16, z - Math.cos(r) * 16); }, PLACE);
  await g(page, () => window.__game.step(30));
  await g(page, () => { window.__game.setInput({ aim: true }); window.__game.step(20); window.__game.setInput({ aim: true, fire: true }); window.__game.step(2); window.__game.setInput({ aim: true }); });
  for (let i = 0; i < 8; i++) { await g(page, () => window.__game.step(4)); await shot(page, 'raptor_' + i); }
  await g(page, () => window.__game.setInput(null));
  for (let i = 8; i < 16; i++) { await g(page, () => window.__game.step(20)); await shot(page, 'raptor_' + i); }
  const ev = await g(page, (id) => window.__game.events().filter((e) => e.id === id || e.target === id || e.name === 'shot').map((e) => e.name + (e.after ? ' efter ' + e.after + ' s, ' + e.d + ' m' : '')), id);
  console.log('raptor:', ev.join(', '));
  await page.close();
}

// 3. T. rex 22 m ahead: three darts, then it turns
{
  const page = await open('tjej');
  const id = await g(page, ([x, z, h]) => { const r = h * Math.PI / 180; return window.__game.spawnDino('trex', x + Math.sin(r) * 22, z - Math.cos(r) * 22); }, PLACE);
  await g(page, () => window.__game.step(20));
  await g(page, () => { window.__game.setInput({ aim: true }); window.__game.step(20); });
  for (let k = 0; k < 4; k++) {
    await g(page, () => { window.__game.setInput({ aim: true, fire: true }); window.__game.step(2); window.__game.setInput({ aim: true }); window.__game.step(30); });
    await shot(page, 'trex_' + k);
  }
  await g(page, () => window.__game.setInput(null));
  for (let i = 4; i < 9; i++) { await g(page, () => window.__game.step(25)); await shot(page, 'trex_' + i); }
  const ev = await g(page, (id) => window.__game.events().filter((e) => e.id === id).map((e) => e.name + (e.left !== undefined ? '(' + e.left + ' kvar)' : '')), id);
  console.log('trex:', ev.join(', '));
  await page.close();
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 4).join(' | ') : 'inga sidfel');
await browser.close();
