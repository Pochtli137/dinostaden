// The farm on Skeppsholmen played headless: the game starts in Gamla stan, takes the ferry
// (__game.ferry, ?farja=1&farjetid=12) and plays on the farm; pictures for an agent to look at.
// Not a test: nothing passes or fails here. FARJA=0: stay in Gamla stan (the plan crosses itself).
//   scripts/slot.sh node scripts/gard_bilder.mjs [plan.mjs]     (from web/)
//   URL=http://127.0.0.1:5186  EXTRA='&foo=1'  W=1280 H=720  LOGS=1 (the page's console.log)
// Fast mode by default (src/tests/klocka.mjs, docs/kod.md Snabbläget); REALTID=1 in real time.
// The plan is a module whose default export is async ({ page, g, step, shot, settle, log }) => {...}:
//   g(fn, arg)       page.evaluate
//   step(seconds)    seconds of game time at 60 fps (fast mode: __game.run; REALTID=1: the wall clock)
//   shot(name)       blender/cache/gard/<name>.png
//   settle()         until the tiles round her are shown
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/gard');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5186';
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const planFile = process.argv[2];
const plan = planFile ? (await import(pathToFileURL(path.resolve(planFile)).href)).default : null;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
// PEK=1: a touch screen (CDP touch events through h.cdp in the plan)
const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: process.env.PEK === '1' });
const cdp = process.env.PEK === '1' ? await page.context().newCDPSession(page) : null;
const errors = [];
page.on('console', (m) => {
  const t = m.text();
  if (m.type() === 'error') errors.push(t);
  if (m.type() === 'warning' && !/GPU stall|WebGL/.test(t)) console.log('warn:', t.slice(0, 300));
  if (m.type() === 'log' && process.env.LOGS) console.log('log:', t.slice(0, 300));
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const q = '?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&farjetid=12' + (process.env.EXTRA || '');
await page.goto(BASE + '/' + q);
const ok = await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 }).then(() => true).catch(() => false);
if (!ok) { console.log('not playing', JSON.stringify(errors.slice(0, 10))); await browser.close(); process.exit(1); }
const g = (fn, arg) => page.evaluate(fn, arg);
const K = klocka(page);
await K.take();
const wall0 = Date.now();
const step = async (s, dt = 1 / 60) => {
  if (K.realtid) return page.waitForTimeout(s * 1000);
  await g(([s, dt]) => window.__game.run(s, { dt, state: false }), [s, dt]);
};
const shot = async (name) => K.shot(path.join(OUT, name + '.png'));
const settle = (maxS = 30) => K.settle(maxS);
const log = (...a) => console.log(...a);
try {
  await settle();
  if (process.env.FARJA !== '0') {
    log('ferry', await g(() => window.__game.ferry('skeppsholmen')));
    for (let i = 0; i < 240; i++) {
      await step(0.5);
      const r = await g(() => window.__game.region());
      if (r.id === 'skeppsholmen' && r.phase === 'play') { log('ashore', JSON.stringify(r.stats)); break; }
    }
    await settle();
  }
  if (plan) await plan({ page, g, step, shot, settle, log, OUT, cdp });
  else { await shot('start'); log(JSON.stringify(await g(() => window.__game.state()))); }
} catch (e) { console.log('plan error', e.stack || e); }
console.log('errors', JSON.stringify(errors.slice(0, 20)));
console.log(`väggklocka ${((Date.now() - wall0) / 1000).toFixed(0)} s, ${K.realtid ? 'realtid' : 'snabbläge ' + JSON.stringify(await K.status())}`);
await browser.close();
