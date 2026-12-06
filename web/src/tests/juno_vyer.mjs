// Junotäppan och Storkyrkoskolan: bilder från gatuplan (spelkameran bakom
// henne) och snett uppifrån (kameran satt för hand, nivån som den är), före
// och efter en ändring av bygget.
//   npx vite --config src/tests/vite.test.config.mjs --port 5179
//   URL=http://127.0.0.1:5179/ TAG=fore node src/tests/juno_vyer.mjs
// Skriver blender/cache/juno/<TAG>_<plats>.png
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache/juno');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5179/';
const TAG = process.env.TAG || 'nu';
const EXTRA = process.env.EXTRA || '';

// [namn, hjälten x, z, kurs (grader, 0 norr, 90 öster), kamera: null = spelkameran, annars [x, höjd, z, siktx, sikthöjd, siktz]]
const VIEWS = [
  ['g1_prastgatan68_mot_tappan', 61.5, 166.4, 60, null],          // där Mapillarys 360-bild 4724553494240116 står
  ['g2_prastgatan_langs_staketet', 56.5, 160.5, 140, null],       // som 476410070243810, söderut längs täppan
  ['g3_tappan_mot_skolan', 72.0, 160.0, 105, null],
  ['g4_skolans_dorr', 110.0, 172.0, 315, null],
  ['g5_tyska_stallplan_in', 118.5, 191.0, 320, null],
  ['g6_svartmangatan20_in', 113.0, 143.0, 210, null],
  ['u1_over_prastgatan', 80, 185, 60, [96, 34, 206, 70, 11, 162]],
  ['u2_over_stallplan', 110, 185, 315, [114, 36, 212, 86, 11, 168]],
  ['u3_fagel', 85, 165, 0, [86, 75, 205, 86, 0, 162]],
  ['u4_fran_skolan', 100, 150, 240, [104, 48, 128, 66, 10, 170]],
  ['g7_norra_garden', 74.0, 150.0, 330, null],
  ['g8_lekplatsen', 64.0, 146.0, 230, null],
  ['g9_estniska_dorren', 95.5, 147.5, 51, null],
];
const ONLY = process.env.VY ? process.env.VY.split(',') : null;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(BASE + '?seed=1&debug=1&hjalte=tjej&uppdrag=0' + EXTRA);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 120000 });
const g = (fn, arg) => page.evaluate(fn, arg);
await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
async function settle(maxS = 25) {
  for (let i = 0; i < maxS * 4; i++) {
    let r = false;
    try { r = await g(() => window.__game.ready(90)); } catch (e) { console.log('  ready kastade:', e.message.split('\n')[0]); }
    if (r) return true;
    await page.waitForTimeout(250);
    await g(() => window.__game.step(1));
  }
  return false;
}
for (const [name, x, z, h, cam] of VIEWS) {
  if (ONLY && !ONLY.includes(name)) continue;
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  const ok = await settle();
  await g(() => window.__game.step(90));
  if (cam) {
    // the hand-set camera: the level's culling and cut-away stay as the step left them
    await g((c) => {
      const D = window.__dbg, cm = D.camera, lift = D.G.terrLift || 0;
      cm.position.set(c[0], c[1] - lift, c[2]);
      cm.lookAt(c[3], c[4] - lift, c[5]);
      cm.fov = 55; cm.updateProjectionMatrix();
      D.G.manual = true;
    }, cam);
  }
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, `${TAG}_${name}.png`) });
  const st = await g(() => window.__game.state().hero);
  console.log(`${name}: ${ok ? 'klar' : 'inte klar'}, hon på ${st.x}, ${st.z}`);
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
