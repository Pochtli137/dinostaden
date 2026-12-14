// Frame series of the wind in the heroes' hair on the test page (tests/vind.html): movement is judged
// in pictures. Not a test: pictures to look at.
//   scripts/slot.sh node scripts/vind_bilder.mjs                  (from web/)
//   URL=http://127.0.0.1:5195  TAG=nu  VEM=tjej,kille  FALL='0:1:idle:0,180:1:idle:0'  (dir:k:klipp:yaw)  BILDER=12  STEG=0.1
// Per case: the wind comes up for 3 s, then N pictures STEG s apart; last a case where she turns half
// a turn in 1 s (the hair coming round after her).
// Out: blender/cache/vind/<TAG>_<vem>_<fall>_<nn>.png and one sheet per case.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/vind');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const VEM = (process.env.VEM || 'tjej').split(',');
const FALL = (process.env.FALL || '0:0:idle:0,0:1:idle:0,180:1:idle:0,90:1:idle:0,0:1:jog:0,0:0.5:idle:0').split(',').map((s) => { const [dir, k, klipp, yaw] = s.split(':'); return { dir: +dir, k: +k, klipp: klipp || 'idle', yaw: +(yaw || 0), name: s.replace(/[:.]/g, '_') }; });
const N = +(process.env.BILDER || 12), STEG = +(process.env.STEG || 0.1);
const W = +(process.env.W || 1200), H = +(process.env.H || 1000);

function sheet(files, name, cols = 4) {
  if (!files.length) return;
  const out = path.join(OUT, name);
  execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
out, cols = sys.argv[1], int(sys.argv[2]); files = sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size; w2, h2 = w // 2, h // 2
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w2, rows * h2))
for i, im in enumerate(ims): S.paste(im.resize((w2, h2)), ((i % cols) * w2, (i // cols) * h2))
S.save(out)
`, out, String(cols), ...files]);
  console.log('blad ' + out);
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const errors = [];
for (const vem of VEM) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { if (!/Failed to load resource|favicon/.test(m.text())) { errors.push(m.text().slice(0, 300)); console.log('konsol: ' + m.text().slice(0, 600)); } } });
  await page.goto(`${BASE}/tests/vind.html?vem=${vem}${process.env.EXTRA || ''}`);
  await page.waitForFunction(() => window.__klar, null, { timeout: 60000 });
  console.log(vem, JSON.stringify(await page.evaluate(() => window.__matt())));
  if (process.env.SET) await page.evaluate((o) => window.__vind(o), JSON.parse(process.env.SET));
  for (const f of FALL) {
    await page.evaluate((f) => { window.__vind({ dir: f.dir, k: f.k, klipp: f.klipp, yaw: f.yaw }); for (let i = 0; i < 240; i++) window.__steg(1 / 60); }, f);
    const files = [];
    for (let i = 0; i < N; i++) {
      await page.evaluate((n) => { for (let j = 0; j < n; j++) window.__steg(1 / 60); }, Math.round(STEG * 60));
      const file = path.join(OUT, `${TAG}_${vem}_${f.name}_${String(i).padStart(2, '0')}.png`);
      await page.screenshot({ path: file });
      files.push(file);
    }
    sheet(files, `${TAG}_${vem}_${f.name}.png`);
  }
  if (process.env.VANDNING !== '0') {
    // she turns half a turn in 1 s with the wind on: the hair comes round after her
    await page.evaluate(() => { window.__vind({ dir: 0, k: 1, klipp: 'idle', yaw: 0 }); for (let i = 0; i < 240; i++) window.__steg(1 / 60); });
    const files = [];
    for (let i = 0; i < 16; i++) {
      await page.evaluate((i) => { for (let j = 0; j < 6; j++) { const u = Math.min(1, (i * 6 + j + 1) / 60); window.__vind({ yaw: 180 * u }); window.__steg(1 / 60); } }, i);
      const file = path.join(OUT, `${TAG}_${vem}_vandning_${String(i).padStart(2, '0')}.png`);
      await page.screenshot({ path: file });
      files.push(file);
    }
    sheet(files, `${TAG}_${vem}_vandning.png`);
  }
  await page.close();
}
console.log(errors.length ? 'sidfel: ' + errors.join(' | ') : 'inga sidfel');
await browser.close();
