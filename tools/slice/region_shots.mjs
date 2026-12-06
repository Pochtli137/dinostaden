// Pictures of a region (web/tests/region.html), one page at a time (docs/skeppsholmen.md).
//   node tools/slice/region_shots.mjs <shots.json> <out dir>       server: web/ on URL (default http://127.0.0.1:5182)
// shots.json: [{ "name": "farjelaget", "pose": [x, z, heading], "kamera": "oga|re4|spel|topp", "extra": "&inside=koket" }]
// Run through web/scripts/slot.sh (a shared slot for headless browsers). Prints per shot: load, settle, tiles, errors.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');

const BASE = process.env.URL || 'http://127.0.0.1:5182';
const shots = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
for (const s of shots) {
  const page = await browser.newPage({ viewport: { width: s.w || 1280, height: s.h || 720 } });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  const t0 = Date.now();
  const url = `${BASE}/tests/region.html?region=${s.region || 'skeppsholmen'}&pose=${s.pose.join(',')}&kamera=${s.kamera || 're4'}${s.extra || ''}`;
  await page.goto(url);
  await page.waitForFunction(() => window.__level && window.__level.ready, null, { timeout: 240000 }).catch(() => errs.push('timeout'));
  const info = await page.evaluate(() => window.__level && window.__level.info);
  const file = `${out}/${s.name}.png`;
  await page.screenshot({ path: file });
  console.log(s.name, Date.now() - t0, 'ms', JSON.stringify(info && { settle: info.settleMs, tiles: info.tiles, r: info.renderer }), errs.slice(0, 4).join(' | '));
  await page.close();
}
await browser.close();
