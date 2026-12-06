// The backdrop seen from the water, day and evening (Kim 2026-11-22, from the
// ferry at dusk: "varför ser det grått ut där på söder mälarstrand"). Not a
// test: pictures from fixed views for an agent to look at, before and after.
//   scripts/slot.sh node scripts/kuliss_bilder.mjs            (from web/, testserver up)
//   URL=http://127.0.0.1:5231  TAG=fore  W=1280 H=720  K=0.85  VY=farjan,brygga  EXTRA='&nara=0'
// Out: blender/cache/kuliss/<TAG>_<view>_<dag|kvall>.png
// The camera is pinned (__game.pinCam) at a world position and target, so the
// same view comes back whatever the heroine and the ferry do. Gamla stan's
// views first (the backdrop's near layer and far layer round Saltsjön), then
// Skeppsholmen is loaded (enterRegion) and its pier's views taken.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/kuliss');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5231';
const TAG = process.env.TAG || 'nu';
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const K = +(process.env.K || 0.85);
const ONLY = process.env.VY ? process.env.VY.split(',') : null;
const want = (n) => !ONLY || ONLY.includes(n);

// [name, camera [x, y, z], target [x, y, z]]: metres, x east, z south
const GAMLA = [
  // Kim's picture: from the ferry out on Saltsjön, Kastellholmen to the left, Gröna Lund behind it, Stadsgården and the cliff to the right
  ['farjan', [760, 6, 372], [1500, 12, 520]],
  // the same place, straight at Södermalm's shore: Stadsgården, Katarinavägen and the cliff, Fjällgatan on top
  ['farjan_soder', [760, 6, 372], [760, 18, 900]],
  // the ferry's pier at Slussen, along Stadsgården to the east
  ['slussen', [300, 5, 236], [950, 14, 620]],
  // Söder Mälarstrand and Mariaberget from Riddarfjärden, south-west of Stadsholmen
  ['slussen_vast', [-60, 5, 365], [-600, 14, 520]],
  // from the ferry's pier at Slussen north over Strömmen: Skeppsholmen, Blasieholmen and Strömkajen
  ['blasieholmen', [330, 5, 150], [470, 8, -460]],
];
const SKEPPS = [
  // Skeppsholmen's ferry pier: Djurgården's west shore at Allmänna gränd and Gröna Lund
  ['brygga', [1058, 5, 8], [1500, 10, 220]],
  // the pier, south-east past Kastellholmen over Saltsjön to Södermalm's east end and Beckholmen
  ['brygga_soder', [1058, 5, 8], [1600, 15, 700]],
  // the ferry out on the water with Skeppsholmen loaded (the backdrop's hole round it)
  ['farjan_s', [760, 6, 372], [1500, 12, 520]],
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&titlar=0&uppdrag=0&sido=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const g = (fn, arg) => page.evaluate(fn, arg);
const step = async (s, dt = 1 / 60) => { const n = Math.round(s / dt); for (let i = 0; i < n; i += 30) await g(([k, d]) => { window.__game.step(k, d); }, [Math.min(30, n - i), dt]); };
const settle = async (maxS = 40) => {
  for (let i = 0; i < maxS * 4; i++) {
    if (await g(() => window.__game.ready(60))) return true;
    await page.waitForTimeout(250);
    await g(() => window.__game.step(1));
  }
  return false;
};
const hush = () => g(() => { const D = window.__dbg; const zones = (D.level.data.spawn && D.level.data.spawn.dino_zones) || []; zones.forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
// the backdrop comes after the title: wait for it and its near layer's lightmaps
await page.waitForFunction(() => window.__backdrop && window.__backdrop.near !== undefined, null, { timeout: 120000 }).catch(() => console.log('ingen kuliss'));
await hush();
async function shoot([name, p, t]) {
  if (!want(name)) return;
  await g(([p, t]) => { window.__game.pinCam(p, t); }, [p, t]);
  for (const [kind, k] of [['dag', 0], ['kvall', K]]) {
    // at once, the lanterns lit or out with it (dusk.js reset), not lingering from the view before
    await g((k) => window.__dbg.dusk.reset(k), k);
    await step(2);
    await g(() => window.__game.step(1, 0));
    await page.screenshot({ path: path.join(OUT, `${TAG}_${name}_${kind}.png`) });
  }
  await g(() => window.__dbg.dusk.reset(0));
  console.log(name, 'klar');
}
try {
  // stand at Slussen's pier so the island's tiles there are in
  await g(() => { window.__game.teleport(288, 226, 90); window.__game.step(2); });
  await settle();
  await hush();
  for (const v of GAMLA) await shoot(v);
  if (SKEPPS.some((v) => want(v[0]))) {
    await g(() => window.__game.pinCam(null));
    console.log('skeppsholmen', await g(() => window.__game.enterRegion('skeppsholmen')), 'ms');
    await g(() => { window.__game.teleport(1040, 4, 90); window.__game.step(2); });
    await settle();
    await hush().catch(() => {});
    for (const v of SKEPPS) await shoot(v);
  }
} catch (e) { console.log('fel i körningen', e.stack || e); }
console.log('sidfel', JSON.stringify(errors.slice(0, 10)));
await browser.close();
