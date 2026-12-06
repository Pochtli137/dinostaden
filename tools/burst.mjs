// Burst capture: consecutive frames while running, turning and with a raptor near.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const OUT = process.argv[2];
const URLX = process.env.URL || 'http://127.0.0.1:5173/?seed=1';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); });
await page.goto(URLX);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 90000 });
await page.keyboard.press('Enter');
const g = (fn, a) => page.evaluate(fn, a);
await g(() => window.__game.step(1));
await g(() => window.__game.killAll());
let s = await g(() => window.__game.state());
const h = s.hero.heading * Math.PI / 180;
await g(([x, z]) => window.__game.spawnDino('raptor', x, z), [s.hero.x + Math.sin(h) * 6, s.hero.z - Math.cos(h) * 6]);
let n = 0;
const shot = async (tag) => { await page.screenshot({ path: `${OUT}/${String(n++).padStart(3, '0')}_${tag}.png` }); };
// idle with raptor approaching
for (let i = 0; i < 12; i++) { await g(() => window.__game.step(2)); await shot('idle'); }
await g(() => window.__game.killAll());
await g(() => window.__game.setInput({ forward: true }));
for (let i = 0; i < 24; i++) { await g(() => window.__game.step(2)); await shot('run'); }
await g(() => window.__game.setInput({ forward: true, right: true }));
for (let i = 0; i < 16; i++) { await g(() => window.__game.step(2)); await shot('turn'); }
await g(() => window.__game.setInput({ fire: true }));
for (let i = 0; i < 10; i++) { await g(() => window.__game.step(2)); await shot('aim'); }
await browser.close();
