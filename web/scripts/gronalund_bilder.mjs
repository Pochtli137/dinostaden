// Gröna Lund and the rest of the backdrop from fixed views, day and evening
// (Kim 2026-12-14: "gör om gröna lund så att det ser ut som gröna lund"). Not a
// test: pictures for an agent to look at, before and after (docs/kulissen.md).
//   scripts/slot.sh node scripts/gronalund_bilder.mjs          (from web/, a test server up)
//   URL=http://127.0.0.1:5231  TAG=fore  W=1280 H=720  K=0.85  VY=farjan,kastell_terrass  EXTRA='&nara=0'
//   T=12.5   the park's clock held at this many seconds (gronalund.js: the rides stand where they are then)
// Out: blender/cache/gronalund/<TAG>_<view>_<dag|kvall>.png and <TAG>_vyer.json (the cameras used)
// The camera is pinned (__game.pinCam). A view with 'stand' puts the camera 2.4 m
// over the ground where she stands there (the height read from the game).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/gronalund');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5231';
const TAG = process.env.TAG || 'nu';
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const K = +(process.env.K || 0.85);
const T = process.env.T != null ? +process.env.T : 12.5;
const ONLY = process.env.VY ? process.env.VY.split(',') : null;
const want = (n) => !ONLY || ONLY.includes(n);
const PARK = [1440, 45, 205];   // the middle of the park's towers, 45 m up

// [name, camera [x, y, z] or {stand: [x, z]}, target [x, y, z]]: metres, x east, z south
const GAMLA = [
  // Kim's picture: from the ferry out on Saltsjön, Kastellholmen to the left, Gröna Lund behind it
  ['farjan', [760, 6, 372], [1500, 12, 520]],
  // the ferry where it passes the park (region.js FERRY_ROUTE turns at 1191, 326)
  ['farjan_nara', [1150, 7, 372], [1430, 42, 205]],
  // Skeppsbron's quay, towards Skeppsholmen with the park's towers behind it
  ['skeppsbron', { stand: [295, -60] }, PARK],
  // the ferry's pier at Slussen, east over Saltsjön
  ['slussen', [300, 5, 236], PARK],
  // the rest of the backdrop, away from the park: Stadsgården, Söder Mälarstrand, Blasieholmen
  ['farjan_soder', [760, 6, 372], [760, 18, 900]],
  ['slussen_vast', [-60, 5, 365], [-600, 14, 520]],
  ['blasieholmen', [330, 5, 150], [470, 8, -460]],
];
const SKEPPS = [
  // Skeppsholmen's ferry pier: Djurgården's west shore at Allmänna gränd and Gröna Lund
  ['brygga', [1058, 5, 8], [1500, 10, 220]],
  // Kastellholmen: the plateau beside Kastellet (the terrace at 1088, 272 has the castle in the way) and the
  // east cliff, straight across the water
  ['kastell_terrass', { stand: [1120, 255] }, PARK],
  ['kastell_ost', { stand: [1143, 286] }, [1420, 40, 205]],
  // the pier, south-east past Kastellholmen to Södermalm's east end and Beckholmen
  ['brygga_soder', [1058, 5, 8], [1600, 15, 700]],
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&titlar=0&uppdrag=0&sido=0&tivolitid=' + T + (process.env.EXTRA || ''));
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
await page.waitForFunction(() => window.__backdrop && window.__backdrop.near !== undefined, null, { timeout: 120000 }).catch(() => console.log('ingen kuliss'));
// the park comes with the backdrop (gronalund.js); a tree without it has none to wait for
await page.waitForFunction(() => window.__backdrop && (window.__backdrop.park !== undefined), null, { timeout: 20000 }).catch(() => {});
await hush();
const used = {};
async function shoot([name, p, t]) {
  if (!want(name)) return;
  if (p.stand) {
    const [x, z] = p.stand;
    await g(() => window.__game.pinCam(null));
    await g(([x, z]) => { window.__game.teleport(x, z, 90); window.__game.step(2); }, [x, z]);
    await settle();
    await hush().catch(() => {});
    const y = await g(([x, z]) => window.__game.ground(x, z), [x, z]);
    p = [x, +(y + 2.4).toFixed(2), z];
  }
  used[name] = [p, t];
  await g(([p, t]) => { window.__game.pinCam(p, t); }, [p, t]);
  for (const [kind, k] of [['dag', 0], ['kvall', K]]) {
    await g((k) => window.__dbg.dusk.reset(k), k);
    await step(2);
    await g(() => window.__game.step(1, 0));
    await page.screenshot({ path: path.join(OUT, `${TAG}_${name}_${kind}.png`) });
  }
  await g(() => window.__dbg.dusk.reset(0));
  console.log(name, 'klar', JSON.stringify(p));
}
try {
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
  const st = await g(() => { const s = window.__game.state(); const b = window.__backdrop; return { calls: window.__dbg.G.sceneDrawn ?? window.__dbg.G.sceneCalls, tris: s.renderer.triangles, park: b && b.park ? b.park.stats() : null }; });
  console.log('sista vyn', JSON.stringify(st));
} catch (e) { console.log('fel i körningen', e.stack || e); }
const vf = path.join(OUT, `${TAG}_vyer.json`);
fs.writeFileSync(vf, JSON.stringify({ ...(fs.existsSync(vf) ? JSON.parse(fs.readFileSync(vf, 'utf8')) : {}), ...used }, null, 1));
console.log('sidfel', JSON.stringify(errors.slice(0, 10)));
await browser.close();
