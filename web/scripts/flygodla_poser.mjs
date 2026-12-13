// The pterosaur's poses on the test page (tests/flygodla.html), a picture per pose: for looking at
// while POSE in src/flygodla.js is tuned. Not a test.
//   scripts/slot.sh node scripts/flygodla_poser.mjs            (from web/; URL=http://127.0.0.1:5195)
//   POSER='[{"name":"sitt","sit":1,"fold":1,"pitch":52,"feet":true}]'  TAG=nu
// Out: blender/cache/flygodla/pose_<TAG>_<name>.png (four views in each: deck, side, front quarter, behind)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/flygodla');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const R = +(process.env.RESNING || 52);
const POSER = process.env.POSER ? JSON.parse(process.env.POSER) : [
  { name: 'flyg_upp', phase: 1.57, power: 0.6 },
  { name: 'flyg_ner', phase: 4.71, power: 0.6 },
  { name: 'bromsar', brake: 1, power: 1, phase: 1.2, pitch: 45, sit: 0.3, y: 3 },
  { name: 'landar', brake: 1, power: 1, phase: 4.2, pitch: R, sit: 0.6, feet: true },
  { name: 'faller_ihop', brake: 0.3, fold: 0.5, power: 0.1, pitch: R, sit: 1, feet: true },
  { name: 'sitter', fold: 1, sit: 1, power: 0, pitch: R, feet: true, look: 0 },
  { name: 'sitter_ser', fold: 1, sit: 1, power: 0, pitch: R, feet: true, look: 1.1, nod: 0.2 },
  { name: 'stracker', fold: 1, spread: 1, sit: 1, power: 0, pitch: R, feet: true, look: -0.4 },
];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', (e) => console.log('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('fel: ' + m.text().slice(0, 200)); });
await page.goto(BASE + '/tests/flygodla.html');
await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const extra = process.env.POSE ? { POSE: JSON.parse(process.env.POSE) } : {};
for (const p of POSER) {
  const base = { spread: 0, fold: 0, brake: 0, sit: 0, squat: 0, look: 0, nod: 0, mouth: 0, power: 0.3, phase: 0, pitch: 0, feet: false, y: 3 };
  const r = await page.evaluate((o) => window.__pose(o), { ...base, ...p, ...extra });
  const f = path.join(OUT, `pose_${TAG}_${p.name}.png`);
  await page.screenshot({ path: f });
  console.log(p.name, JSON.stringify(r), f);
}
await browser.close();
