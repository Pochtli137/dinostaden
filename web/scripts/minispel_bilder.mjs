// Plays a minigame headless on /tests/minispel.html and saves pictures, so an
// agent can look at it (not a test: nothing passes or fails here).
//   scripts/slot.sh node scripts/minispel_bilder.mjs baka bra        (spel, bot: bra|dalig|ingen)
//   EVERY=2 MAX=120 SER=1 ...   a picture every 2 s of game time, at most 120 s; SER=1 also a
//                               contact sheet of the pictures (blender/cache/minispel/<spel>_<bot>_ark.png)
//   URL=http://127.0.0.1:5185   the test server (npx vite --config src/tests/vite.test.config.mjs --port 5185)
// Pictures: blender/cache/minispel/<spel>_<bot>_<t>.png; the result is printed as JSON.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/minispel');
fs.mkdirSync(OUT, { recursive: true });

const [spel = 'baka', bot = 'bra'] = process.argv.slice(2);
const BASE = process.env.URL || 'http://127.0.0.1:5185';
const EVERY = +(process.env.EVERY || 3), MAX = +(process.env.MAX || 150);
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const extra = process.env.EXTRA || '';

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') console.log('warn:', m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const botq = bot === 'ingen' ? '' : `&bot=${bot}`;
await page.goto(`${BASE}/tests/minispel.html?spel=${spel}${botq}&manuell=1&w=${W}&h=${H}${extra}`);
await page.waitForFunction(() => window.__mg && window.__mg.ready, null, { timeout: 60000 }).catch(async (e) => { console.log('not ready', errors); await browser.close(); process.exit(1); });
await page.waitForTimeout(800);   // textures
const shots = [];
let t = 0, st = null;
const fps = 60;
while (t <= MAX) {
  st = await page.evaluate(([n]) => window.__mg.step(n, 1 / 60), [Math.round(EVERY * fps)]);
  t += EVERY;
  await page.waitForTimeout(60);
  const f = path.join(OUT, `${spel}_${bot}_${String(Math.round(t)).padStart(3, '0')}.png`);
  await page.screenshot({ path: f });
  shots.push(f);
  if (st && st.runner === 'done') break;
}
console.log(JSON.stringify({ spel, bot, t, state: st, errors }, null, 0));
if (process.env.SER) {
  // contact sheet: the pictures in a grid, scaled down
  const imgs = shots.map((f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  const cols = 4, w = 400, h = Math.round(w * H / W);
  await page.setViewportSize({ width: cols * w, height: Math.ceil(imgs.length / cols) * (h + 22) });
  await page.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${w}px);font:13px sans-serif;color:#eee">${imgs.map((s, i) => `<div><img src="${s}" width="${w}" height="${h}" style="display:block"><div style="height:22px;padding-left:6px">${spel} ${bot} t=${Math.round((i + 1) * EVERY)} s</div></div>`).join('')}</body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, `${spel}_${bot}_ark.png`), fullPage: true });
}
await browser.close();
