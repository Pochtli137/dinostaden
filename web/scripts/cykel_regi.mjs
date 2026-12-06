// The director (director.js, docs/regi.md) with her on a bicycle: three minutes of free play round the
// loop of scripts/cykel_spel.mjs, once on foot (sprinting) and once riding, the bot steering
// (__game.auto), in fast mode. Not a test: numbers to compare. Per run: how many dinosaurs came, the
// most alive at once and near her, how many hunted her, how often she was bitten on the bicycle and
// how often she came off it (the bot gets on again), and what the page threw.
//   SLOT_LIGHT=1 scripts/slot.sh node scripts/cykel_regi.mjs      (from web/)   URL=http://127.0.0.1:5195  SEK=180
import { createRequire } from 'module';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const SEK = +(process.env.SEK || 180);
const LOOP = [[-141.5, 111.5], [-100.6, 74.6], [-61.6, 40.0], [-25.5, 17.8], [-12, 2], [4, -12], [16, 0], [6, 12], [-25.5, 17.8], [-61.6, 40.0], [-80.5, 24.5], [-119.9, 51.0], [-161.5, 86.5], [-124.0, 134.0]];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
for (const bike of [false, true]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  const g = (fn, a) => page.evaluate(fn, a);
  await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&sido=0&hjalte=tjej`);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const K = klocka(page);
  await K.take();
  await g(() => { window.__game.immortal(true); window.__game.teleport(-124.6, 135.0, 300); });
  await K.settle();
  await g(() => window.__game.events());
  const r = { seen: new Set(), maxAlive: 0, maxNear: 0, maxHunting: 0, bites: 0, off: 0, ev: {}, d: 0, last: null, ridingS: 0 };
  await g((pts) => window.__game.auto(pts, { sprint: true, loop: true }), LOOP);
  for (let t = 0; t < SEK; t += 0.5) {
    if (bike) await g(() => { const b = window.__game.bike(); if (!b.riding) { if (b.offer !== 'own') { const h = window.__game.state().hero; window.__game.cykeln().park({ x: h.x, z: h.z, heading: h.heading * Math.PI / 180 }); } window.__game.bikeAct(); } });
    await K.advance(0.5);
    const s = await g(() => { const st = window.__game.state(), b = window.__game.bike ? window.__game.bike() : null; return { hero: st.hero, dinos: st.dinos, riding: b ? b.riding : false, ev: window.__game.events() }; });
    const alive = s.dinos.filter((d) => !d.dead);
    for (const d of alive) r.seen.add(d.id);
    r.maxAlive = Math.max(r.maxAlive, alive.length);
    r.maxNear = Math.max(r.maxNear, alive.filter((d) => Math.hypot(d.x - s.hero.x, d.z - s.hero.z) < 120).length);
    r.maxHunting = Math.max(r.maxHunting, alive.filter((d) => ['chase', 'windup', 'charge', 'breach'].includes(d.state)).length);
    if (s.riding) r.ridingS += 0.5;
    if (r.last) r.d += Math.hypot(s.hero.x - r.last.x, s.hero.z - r.last.z);
    r.last = s.hero;
    for (const e of s.ev) {
      const k = e.type + ':' + (e.name || '');
      if (e.type === 'director' || e.type === 'bike' || /bite|damage|hurt/.test(e.name || '')) r.ev[k] = (r.ev[k] || 0) + 1;
      if (e.type === 'bike' && e.name === 'dismount') r.off++;
      if (e.type === 'bike' && e.name === 'bitten') r.bites++;
    }
  }
  console.log(`${bike ? 'på cykel' : 'till fots'}: ${SEK} s, ${r.d.toFixed(0)} m (${(r.d / SEK).toFixed(1)} m/s i snitt)${bike ? ', på cykeln ' + r.ridingS.toFixed(0) + ' s' : ''}; dinosaurier som kom ${r.seen.size}, flest levande ${r.maxAlive}, flest inom 120 m ${r.maxNear}, flest jagande samtidigt ${r.maxHunting}; bett på cykeln ${r.bites}, av cykeln ${r.off} gånger; sidfel ${errors.length}`);
  console.log('   händelser: ' + JSON.stringify(r.ev));
  if (errors.length) { bad++; console.log('   ' + errors.slice(0, 4).join(' | ')); }
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
