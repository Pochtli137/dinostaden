// Frames of the signs on the island (web/tests/skyltar.html), one page at a time, headless Chrome with Metal.
//   node tools/signs/shots.mjs [out dir] [only,names]      (server: cd web && npx vite --host 127.0.0.1 --port 5213 --strictPort)
//   env URL=http://127.0.0.1:5213  Q='&gamla=0'
// Prints per frame the draw calls, triangles and, for the 10 m frontal frames, the name's cap height in pixels
// computed from the plate's projection; the pixel measurement in the image is done by tools/signs/measure.py.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');

const BASE = process.env.URL || 'http://127.0.0.1:5213';
const out = process.argv[2] || '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/utseende/skyltbyggaren';
const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const EXTRA = process.env.Q || '&gamla=0';
fs.mkdirSync(out, { recursive: true });

// name: query. re4 frames: the hero 4 to 7 m from the sign, the camera 2.6 m behind her.
const FRAMES = {
  rakt_10m_a: 'sign=auto10&nth=0&d=10',
  rakt_10m_b: 'sign=auto10&nth=7&d=10',
  rakt_10m_c: 'sign=auto10&nth=3&d=10',
  rakt_10m_d: 'sign=auto10&nth=12&d=10',
  vlg_kakbrinken_re4: 'sign=s0379&d=10&re4=1&ly=2.2',
  stnygatan_kakbrinken_re4: 'sign=s0267&d=10&re4=1&ly=2.2',
  gasgrand_gron_re4: 'sign=s1008&d=10&re4=1&ly=2.2',
  shop_hang_re4: 'sign=SHOPHANG&d=7&re4=1&ly=2.4',
  svartmangatan_emalj: 'sign=s1023&d=6&vy=2.2',
  skeppsbron_10m: 'sign=SKEPPSBRON&d=10',
  skymning_vlg_re4: 'sign=s0379&d=10&re4=1&ly=2.2&skymning=0.8',
};

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
// resolve the placeholders from signs.json
const signs = JSON.parse(fs.readFileSync(new URL(process.env.SIGNS_JSON || '../../web/public/assets/city/signs/signs.json', import.meta.url)));
const sk = signs.signs.find((s) => s.street === 'Skeppsbron' && s.pos && s.type === 'gatunamn');
const st = signs.signs.find((s) => s.type === 'stolpe' && s.pos && s.street === 'Slottsbacken') || signs.signs.find((s) => s.type === 'stolpe' && s.pos);
const sh = signs.shops.find((s) => s.style === 'hang' && s.pos && s.tile === 't-1_0') || signs.shops.find((s) => s.style === 'hang' && s.pos);
const sf = signs.shops.find((s) => s.style === 'wide' && s.pos && s.tile === 't-1_0') || signs.shops.find((s) => s.style === 'wide' && s.pos);
const sub = { SKEPPSBRON: sk.id, STOLPE: st.id, SHOPHANG: 'shop:' + encodeURIComponent(sh.name), SHOPFLAT: 'shop:' + encodeURIComponent(sf.name) };
const results = {};
for (const [name, q0] of Object.entries(FRAMES)) {
  if (only && !only.has(name)) continue;
  let qs = q0;
  for (const [k, v] of Object.entries(sub)) qs = qs.replace(k, v);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  const t0 = Date.now();
  await page.goto(`${BASE}/tests/skyltar.html?${qs}${EXTRA}`);
  await page.waitForFunction(() => window.__skyltar && window.__skyltar.ready, null, { timeout: 180000 }).catch(() => errs.push('timeout'));
  const info = await page.evaluate(() => window.__skyltar && window.__skyltar.info);
  const file = `${out}/${name}.png`;
  await page.screenshot({ path: file, timeout: 120000 }).catch((e) => errs.push('screenshot: ' + e.message.slice(0, 80)));
  results[name] = { qs, info, errs };
  const m = info && info.measure;
  console.log(name, Date.now() - t0, 'ms', info && JSON.stringify({ calls: info.renderer.calls, tris: info.renderer.triangles, signs: info.signs, capPx: m && +m.capPx.toFixed(1), dist: m && +m.dist.toFixed(1), what: info.rec && (info.rec.street || info.rec.name) }), errs.slice(0, 4).join(' | '));
  await page.close();
}
fs.writeFileSync(`${out}/shots.json`, JSON.stringify(results, null, 1));
await browser.close();
