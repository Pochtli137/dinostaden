// Fixed views of the island for before/after comparisons of the look.
//   npx vite --config src/tests/vite.test.config.mjs --port 5173
//   TAG=fore node src/tests/vyer.mjs        (EXTRA='&foo=1' adds URL params)
// Writes blender/cache/vy_<TAG>_<place>.png and a contact sheet vy_<TAG>.png
// is made by tools (montage) if wanted. No dinosaurs, the director held.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { LADD, ladd } from './miljo.mjs';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const BASE = process.env.URL || 'http://127.0.0.1:5173/';
const TAG = process.env.TAG || 'nu';
const EXTRA = process.env.EXTRA || '';

// x, z, heading (deg), places from the camera test and web/tests/level.html
const VIEWS = [
  ['stortorget', -12.0, -3.2, 251.8],
  ['vasterlanggatan', -75, 13, 155],
  ['prastgatan', -14.8, 73.5, 137.8],
  ['trotzig', 107.05, 239.14, 17.7],
  ['skeppsbron', 287.2, 1.7, 4.7],
];
// the island's edges, towards the backdrop and the closed bridges (tools/backdrop/build_backdrop.py): SET=kuliss
const KULISS = [
  ['k_slussen', 190, 405, 205],          // Skeppsbrons södra ände mot Slussbron och Södermalm
  ['k_riddarholmsbron', -272, -38, 232],  // Riddarholmsbrons fäste mot Riddarholmen
  ['k_slottskajen', 140, -325, 18],       // Slottskajen mot Strömbron och Blasieholmen
  ['k_skeppsholmen', 295, -60, 80],       // Skeppsbron mot Skeppsholmen
  ['k_mynttorget', -80, -215, 345],       // Mynttorget mot Stallbron och Riksdagshuset
  // the near shores (tools/backdrop/build_near.py), from the island's walkable edge
  ['n_riddarholmen', -280, -60, 250],     // mot Riddarholmen, Wrangelska palatset och Riddarholmskyrkan
  ['n_helgeandsholmen', 8, -286, 300],    // Norrbro mot Riksdagshuset
  ['n_slussen_v', 133, 419, 205],         // Slussen: slussen, terrasserna och Södermalm
  ['n_blasieholmen', 146, -342, 40],      // Strömbron mot Blasieholmen, Nationalmuseum och Grand Hôtel
  ['n_sodermalm', 190, 446, 149],         // Guldbron mot Stadsgården och Katarinahissen
];
if (process.env.SET === 'kuliss') VIEWS.splice(0, VIEWS.length, ...KULISS);
const ONLY = process.env.VY ? process.env.VY.split(',') : null;
// extra views as JSON [[name, x, z, heading], ...]
if (process.env.VIEWS) VIEWS.push(...JSON.parse(process.env.VIEWS));

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(BASE + '?seed=1&debug=1&hjalte=tjej&uppdrag=0' + EXTRA);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: ladd(120000) });
const g = (fn, arg) => page.evaluate(fn, arg);
await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
async function settle(maxS = 25) {
  for (let i = 0; i < maxS * 4 * LADD; i++) {   // (LADD: where the CPU draws, a frame is a second and the tiles take longer)
    if (await g(() => window.__game.ready(60))) return true;
    await page.waitForTimeout(250);
    await g(() => window.__game.step(1));
  }
  return false;
}
const times = [];
for (const [name, x, z, h] of VIEWS) {
  if (ONLY && !ONLY.includes(name)) continue;
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  const ok = await settle();
  await g(() => window.__game.step(90));
  await page.waitForTimeout(400);
  const ms = await g(() => new Promise((res) => { const t0 = performance.now(); let n = 0; const f = () => { if (++n < 30) requestAnimationFrame(f); else res((performance.now() - t0) / 30); }; requestAnimationFrame(f); }));
  times.push([name, +ms.toFixed(1)]);
  await page.screenshot({ path: path.join(OUT, `vy_${TAG}_${name}.png`) });
  console.log(`${name}: ${ok ? 'klar' : 'inte klar'}, ${ms.toFixed(1)} ms per bildruta`);
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
