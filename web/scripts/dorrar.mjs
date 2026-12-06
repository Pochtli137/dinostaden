// Can she walk in through every street door? (Kim 2026-12-06: "man kommer inte in i storkyrkan".)
// For every interior of the area: she is put OUT m out from the door's middle, facing in, and walks
// forward for 4 s of game time (1.5 m: at 2.5 m two terraces at Järntorget, 6 by 3 m boxes 2.1 m from
// the doors of Nova and Jerntorgith, stand between her and the door; she walks round them). In: the level says she is inside that interior. Else the row says
// where she stopped and how far from the door's line.
//   URL=http://127.0.0.1:5195 scripts/slot.sh node scripts/dorrar.mjs
//   ONLY=storkyrkoskolan,kryp-in   only these
import { createRequire } from 'module';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5195';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const OUT = +(process.env.OUT ?? 1.5);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await klocka(page).take();
await page.evaluate(() => window.__game.immortal(true));

const doors = await page.evaluate(() => (window.__dbg.level.data.interiors || []).filter((it) => it.door && it.inward).map((it) => ({ id: it.id, name: it.name, door: it.door, inward: it.inward })));
const bad = [];
let n = 0;
for (const it of doors) {
  if (ONLY && !ONLY.includes(it.id)) continue;
  n++;
  const [[ax, az], [bx, bz]] = it.door, [nx, nz] = it.inward;
  const mx = (ax + bx) / 2, mz = (az + bz) / 2;
  const h = Math.atan2(nx, -nz) * 180 / Math.PI;
  await page.evaluate(([x, z, hd]) => { window.__game.setInput(null); window.__game.teleport(x, z, hd); }, [mx - nx * OUT, mz - nz * OUT, h]);
  await page.evaluate(() => window.__game.run(0.5, { state: false }));
  await page.evaluate((hd) => window.__game.setInput({ forward: true, yaw: hd }), h);
  await page.evaluate(() => window.__game.run(4, { state: false }));
  const s = await page.evaluate(() => { window.__game.setInput(null); const s = window.__game.state(); return { x: s.hero.x, z: s.hero.z, inside: s.inside, doors: s.doors }; });
  const depth = (s.x - mx) * nx + (s.z - mz) * nz;   // m past the door's line, inward
  if (s.inside === it.id) continue;
  bad.push({ id: it.id, name: it.name, door: [+mx.toFixed(1), +mz.toFixed(1)], stopped: [s.x, s.z], depth: +depth.toFixed(2), inside: s.inside });
  console.log(`inte in: ${it.id} (${it.name}), dörr ${mx.toFixed(1)}, ${mz.toFixed(1)}, stannade ${depth.toFixed(2)} m innanför dörrens linje, inne i: ${s.inside}`);
}
console.log(`\n${n - bad.length} av ${n} dörrar går att gå in genom` + (errors.length ? `, sidfel: ${errors.length}` : ''));
for (const e of errors.slice(0, 5)) console.log('  ' + e);
await browser.close();
process.exit(bad.length || errors.length ? 1 : 0);
