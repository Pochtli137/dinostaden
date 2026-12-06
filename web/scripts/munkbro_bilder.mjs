// Pictures of Munkbroleden and the Gamla stan underground station, before and after a rebuild.
//   URL=http://127.0.0.1:5195 TAG=fore scripts/slot.sh node scripts/munkbro_bilder.mjs
// Writes blender/cache/munkbro/<TAG>_<view>.png. Views with `hero` stand her there (the game's own camera), the
// others pin the camera (__game.pinCam) at a world position and target. VY=a,b picks views.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/munkbro');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const EXTRA = process.env.EXTRA || '';
const ONLY = process.env.VY ? process.env.VY.split(',') : null;

// hero: [x, z, heading]; pin: [[x, y, z], [tx, ty, tz]] with the hero parked at `at`
export const VIEWS = [
  { name: 'malartorget', hero: [-131, 196, 290] },                 // from Mälartorget towards the entrance in the yellow house
  { name: 'entren', hero: [-146.7, 184.7, 319] },                  // where she stands at the Mälartorget entrance
  { name: 'munkbron', hero: [-222, 96, 165] },                     // from Munkbron south along Munkbroleden
  { name: 'slussen', hero: [-120, 240, 300] },                     // from the Slussen side north-west along Munkbroleden
  { name: 'kajen', hero: [-166, 236, 300] },                       // from the quay walk by the southern entrance
  { name: 'entren_syd', hero: [-177.2, 226.4, 331] },              // at the Munkbroleden entrance
  { name: 'leden_mitt', hero: [-196, 150, 170] },                  // in the middle of the stretch, along the road
  { name: 'riddarholmen', hero: [-241.5, 240.8, 67] },             // at the tunnel mouth on Munkbrohamnen
  { name: 'vallen', hero: [-248, 200, 90] },                       // from the quay west of the embankment
  { name: 'uppifran', at: [-190, 170, 0], pin: [[-190, 330, 171], [-190, 0, 170]] },
  { name: 'snett', at: [-190, 170, 0], pin: [[-95, 95, 285], [-195, 0, 170]] },   // a bird's view from the south-east
  { name: 'taken', at: [-170, 200, 0], pin: [[-168, 14, 205], [-200, 7, 185]] },  // over the wall onto the platform roofs
  { name: 'n_mal', at: [-143, 188, 0], pin: [[-143.5, 3.6, 189.5], [-150.0, 3.4, 181.5]] },   // close: the board at Mälartorget
  { name: 'n_syd', at: [-172, 232, 0], pin: [[-174.5, 3.2, 232.5], [-179.2, 3.2, 223.0]] },   // close: the pavilion
  { name: 'n_rid', at: [-246, 244, 0], pin: [[-245, 2.4, 242.5], [-234.3, 2.6, 237.7]] },     // close: the tunnel mouth
];
// The whole stretch, Riddarhustorget to Slussen (docs/munkbroleden-slussen.md): SET=stracka
export const STRETCH = [
  { name: 's01_riddarhustorget', hero: [-250, -10, 170] },
  { name: 's02_munkbron_n', hero: [-228, 35, 170] },
  { name: 's03_munkbron_s', hero: [-216, 88, 170] },
  { name: 's04_leden_mitt', hero: [-196, 150, 165] },
  { name: 's05_station_n', hero: [-183, 196, 150] },
  { name: 's06_entre_syd', hero: [-170, 236, 320] },
  { name: 's07_malartorget', hero: [-131, 196, 290] },
  { name: 's08_malartorget_kaj', hero: [-135, 256, 300] },
  { name: 's09_munkbrohamnen', hero: [-248, 200, 150] },
  { name: 's10_kornhamn_v', hero: [-80, 268, 110] },
  { name: 's11_kornhamn_mitt', hero: [-10, 276, 100] },
  { name: 's12_kornhamn_o', hero: [45, 286, 120] },
  { name: 's13_slussplan_v', hero: [96, 338, 130] },
  { name: 's14_slussplan', hero: [160, 346, 200] },
  { name: 's15_vattentorget', hero: [100, 366, 150] },
  { name: 's16_slussbron_n', hero: [166, 386, 200] },
  { name: 's17_slussen_mitt', hero: [150, 418, 200] },
  { name: 's18_skeppsbron_s', hero: [215, 330, 200] },
  { name: 't1_vast', at: [-200, 150, 0], pin: [[-200, 400, 141], [-200, 0, 140]] },
  { name: 't2_syd', at: [60, 330, 0], pin: [[40, 420, 381], [40, 0, 380]] },
  { name: 't3_slussen', at: [150, 400, 0], pin: [[130, 260, 421], [130, 0, 420]] },
  { name: 't4_snett_slussen', at: [150, 380, 0], pin: [[40, 90, 300], [150, 0, 420]] },
  { name: 't5_snett_leden', at: [-190, 170, 0], pin: [[-95, 95, 285], [-195, 0, 170]] },
];
if (process.env.SET === 'stracka') VIEWS.splice(0, VIEWS.length, ...STRETCH);
if (process.env.VIEWS) VIEWS.push(...JSON.parse(process.env.VIEWS));

if (import.meta.url === `file://${process.argv[1]}`) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&uppdrag=0' + EXTRA);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 120000 });
  const g = (fn, arg) => page.evaluate(fn, arg);
  await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
  async function settle(maxS = 30) {
    for (let i = 0; i < maxS * 4; i++) {
      if (await g(() => window.__game.ready(60))) return true;
      await page.waitForTimeout(250);
      await g(() => window.__game.step(1));
    }
    return false;
  }
  for (const v of VIEWS) {
    if (ONLY && !ONLY.includes(v.name)) continue;
    const [x, z, h] = v.hero || v.at;
    await g(([x, z, h]) => { window.__game.pinCam(null); window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
    const ok = await settle();
    const st = await g(() => { const s = window.__game.state(); return s.hero ? [s.hero.x, s.hero.z] : null; });
    if (v.pin) await g(([p, t]) => window.__game.pinCam(p, t), v.pin);
    await g(() => window.__game.step(90));
    await page.waitForTimeout(1500);
    await g(() => window.__game.step(10));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `${TAG}_${v.name}.png`) });
    console.log(`${v.name}: ${ok ? 'klar' : 'inte klar'}${st ? ` hon står på ${st.map((n) => n.toFixed(1)).join(', ')}` : ''}`);
  }
  console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
  await browser.close();
}
