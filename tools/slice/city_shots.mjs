// Screenshots of the whole island (web/tests/level.html?stad=hela) from named places, one page at a time.
//   node tools/slice/city_shots.mjs [plats,plats,...] [out dir]     (server: cd web && npx vite --host 127.0.0.1 --port 5192)
//   env URL=http://127.0.0.1:5192  KAMERA=re4|spel  FACADE=puts|foto
// Prints per place: load time, settle time, tiles shown, draw calls, triangles and the console errors.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');

const BASE = process.env.URL || 'http://127.0.0.1:5192';
const places = (process.argv[2] || 'stortorget,jarntorget,trotzig,osterlanggatan,skeppsbron,slottsbacken,storkyrkoskolan,kopmangatan,prastgatan,kornhamnstorg').split(',');
const out = process.argv[3] || '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/stan/stad';
const extra = (process.env.KAMERA ? '&kamera=' + process.env.KAMERA : '') + (process.env.FACADE ? '&facade=' + process.env.FACADE : '') + (process.env.Q || '');

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
for (const p of places) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  const t0 = Date.now();
  await page.goto(`${BASE}/tests/level.html?stad=hela&plats=${p}${extra}`);
  await page.waitForFunction(() => window.__level && window.__level.ready, null, { timeout: 180000 }).catch(() => errs.push('timeout'));
  const info = await page.evaluate(() => window.__level && window.__level.info);
  const file = `${out}/stad_${p}${process.env.KAMERA ? '_' + process.env.KAMERA : ''}${process.env.FACADE ? '_' + process.env.FACADE : ''}.png`;
  await page.screenshot({ path: file });
  console.log(p, Date.now() - t0, 'ms', JSON.stringify(info && { loadMs: info.loadMs, settleMs: info.settleMs, tiles: info.tiles, renderer: info.renderer, loads: info.stats.loads }), errs.slice(0, 6).join(' | '));
  await page.close();
}
await browser.close();
