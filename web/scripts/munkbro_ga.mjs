// The hero walked by the bot along routes on the rebuilt stretch (docs/munkbroleden-slussen.md): does she arrive, and at what heights.
//   cd web && ROUTES='{"name":[[x,z],[x,z]]}' URL=http://127.0.0.1:5263 scripts/slot.sh node scripts/munkbro_ga.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(process.env.URL + '/?seed=1&debug=1&hjalte=tjej&uppdrag=0');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 120000 });
const g = (fn, arg) => page.evaluate(fn, arg);
await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });
const ROUTES = JSON.parse(process.env.ROUTES);
for (const [name, pts] of Object.entries(ROUTES)) {
  await g(([x, z]) => { window.__game.teleport(x, z, 0); window.__game.step(5); }, pts[0]);
  await g((p) => window.__game.auto(p.slice(1), { sprint: true }), pts);
  let last = null, ys = [];
  for (let i = 0; i < 80; i++) {
    const s = await g(() => { window.__game.step(30); const s = window.__game.state(); return { x: s.hero.x, z: s.hero.z, y: window.__game.ground(s.hero.x, s.hero.z), a: window.__game.autoState() }; });
    last = s; ys.push(+(+s.y).toFixed(2));
    if (!s.a) break;
  }
  const end = pts[pts.length - 1];
  const dist = Math.hypot(last.x - end[0], last.z - end[1]);
  console.log(name, dist < 2.5 ? 'FRAMME' : 'FASTNADE', 'slut', last.x.toFixed(1), last.z.toFixed(1), 'rest', dist.toFixed(1), 'höjder', ys.filter((v, i) => i % 3 === 0).join(' '));
}
await browser.close();
