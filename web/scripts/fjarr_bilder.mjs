// The far layer alone, seen from its standpoints (docs/innerstad-fjarr.md). Not a test: pictures for an agent
// to look at, before and after.
//   scripts/slot.sh node scripts/fjarr_bilder.mjs            (from web/, the test server up)
//   URL=http://127.0.0.1:5241  TAG=nu  W=1280 H=720  VY=slussen_norr,gotgatan  EXTRA='&tackt=gamla'
// Out: blender/cache/fjarr/<TAG>_<standpoint>.png and one JSON line per standpoint (pieces, draw calls, triangles).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/fjarr');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5241';
const TAG = process.env.TAG || 'nu';
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const ONLY = process.env.VY ? process.env.VY.split(',') : null;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
await page.goto(`${BASE}/tests/fjarr.html?hud=0&w=${W}&h=${H}` + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__fjarr, null, { timeout: 60000 });
const names = ONLY || await page.evaluate(() => window.__fjarr.names);
for (const name of names) {
  const info = await page.evaluate((n) => window.__fjarr.goto(n), name);
  if (!info) { console.log(JSON.stringify({ name, error: 'no such standpoint' })); continue; }
  await page.waitForTimeout(700);        // the water's shore field and a few frames
  const now = await page.evaluate(() => window.__fjarr.info());
  const file = path.join(OUT, `${TAG}_${name}.png`);
  await page.screenshot({ path: file });
  console.log(JSON.stringify({ name, y: +now.pose.y.toFixed(1), near: now.stats.near.shown, far: now.stats.far.shown, calls: now.calls, triangles: now.triangles, textures: now.textures, mb: +(now.stats.bytes / 1048576).toFixed(1), failed: now.stats.failed, file }));
}
if (errors.length) console.log(JSON.stringify({ errors: [...new Set(errors)].slice(0, 12) }));
await browser.close();
