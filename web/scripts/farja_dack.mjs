// The crossing as she now makes it (docs/skargarden.md, Gången på däck och Svanödlan): she walks
// round the ferry's deck while it crosses, the swan lizard comes up beside it and is fed cake, the
// areas are swapped out on the water and she walks ashore from wherever she stands. Played headless
// with keys (Playwright) or fingers (CDP touch, iPad size); it reports, and takes pictures for an
// agent to look at: a picture every 0.5 s of the walk and of the feeding, in order, so that the
// movement can be judged frame by frame.
//   scripts/slot.sh node scripts/farja_dack.mjs                 (from web/)
//   URL=http://127.0.0.1:5195  PEK=1  SVAN=0 (no swan lizard: the walk and the crossing only)  FARJETID=70
// Pictures: blender/cache/farja/dack_<tangent|pek>_<nn>_<name>.png
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/farja');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5195';
const PEK = process.env.PEK === '1', SVAN = process.env.SVAN !== '0';
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const TAG = 'dack_' + (PEK ? 'pek' : 'tangent');
for (const f of fs.readdirSync(OUT)) if (f.startsWith(TAG + '_')) fs.unlinkSync(path.join(OUT, f));   // the last run's pictures away

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /svan|ferry|minigame/i.test(m.text()))) errors.push(m.type() + ': ' + m.text().slice(0, 240)); });
page.on('response', (r) => { if (r.status() === 404) errors.push('404: ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const K = klocka(page);
let shotN = 0;
const shot = async (name) => K.shot(path.join(OUT, `${TAG}_${String(shotN++).padStart(3, '0')}_${name}.png`));
const wait = (ms) => (K.realtid ? page.waitForTimeout(ms) : K.advance(ms / 1000));
const st = () => g(() => ({ r: window.__game.region(), svan: window.__game.svan(), hero: window.__game.state().hero }));

// keys held, and the stick's thumb
const down = new Set();
async function keys(want) {
  for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); }
  for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
}
let thumb = null;
const STICK = { x: 150, y: H - 170 };
async function stick(dx, dy) {       // dx right, dy up, each -1..1; (0, 0) lifts the thumb
  if (!dx && !dy) { if (thumb) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); thumb = null; } return; }
  const p = { x: STICK.x + dx * 60, y: STICK.y - dy * 60, id: 7, radiusX: 8, radiusY: 8, force: 1 };
  if (!thumb) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, x: STICK.x, y: STICK.y }] }); thumb = true; }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
}
async function tap(x, y, hold = 50) {
  await stick(0, 0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 9, radiusX: 8, radiusY: 8, force: 1 }] });
  await wait(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(50);
}
// walk towards a place on the deck (the ferry's own frame: x across, z along, the bow at -z), as a
// player would: the direction as the camera sees it, by the nearest of the eight key directions or the stick
const dirTo = (x, z) => g(([x, z]) => {
  const F = window.__game.svanen().c.ferry(), D = F.deck; if (!D) return null;
  const p = F._local(x, z, new window.__dbg.THREE.Vector3()), q = F._local(D.x, D.z, new window.__dbg.THREE.Vector3());
  const want = Math.atan2(p.x - q.x, -(p.z - q.z)), camH = F.heading + F.cam.yaw;
  let a = want - camH; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
  return { a, d: Math.hypot(x - D.x, z - D.z), x: D.x, z: D.z };
}, [x, z]);
const trail = [];
async function walkTo(x, z, name, maxS = 14) {
  let last = null;
  for (let i = 0; i < maxS * 5; i++) {
    const d = await dirTo(x, z);
    if (!d) break;
    last = d; trail.push([+d.x.toFixed(2), +d.z.toFixed(2)]);
    if (d.d < 0.9) break;
    if (PEK) await stick(Math.sin(d.a), Math.cos(d.a));
    else {
      const k = new Set(), o = Math.round(d.a / (Math.PI / 4));      // 0 forward, 2 right, -2 left, +-4 back
      if (Math.abs(o) <= 1) k.add('KeyW'); if (Math.abs(o) >= 3) k.add('KeyS');
      if (o >= 1 && o <= 3) k.add('KeyD'); if (o <= -1 && o >= -3) k.add('KeyA');
      await keys(k);
    }
    await wait(200);
    if (i % 3 === 0) await shot('ga_' + name);
  }
  await keys(new Set()); await stick(0, 0);
  await wait(300);
  return last;
}

// ---------------------------------------------------------------- start and aboard
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&farja=1&farjetid=${process.env.FARJETID || 70}&uppdrag=0&hjalte=tjej${SVAN ? '&svanodla=1' : ''}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await K.take();
const wall0 = Date.now();
await K.settle();
check('färjan går', await g(() => window.__game.ferry('skeppsholmen')));
for (let i = 0; i < 120; i++) { await wait(250); if ((await st()).r.ferry.phase === 'sailing') break; }
let s = await st();
check('ombord och under gång', s.r.phase === 'ferry' && s.r.ferry.phase === 'sailing' && s.r.ferry.deck, JSON.stringify(s.r.ferry.deck));
check('svanödlan är på väg', SVAN ? s.svan.coming : !s.svan.coming, JSON.stringify({ coming: s.svan.coming, off: s.svan.off }));
await shot('ombord');
const side = Math.sign(s.r.ferry.deck.x) || 1;

// ---------------------------------------------------------------- round the deck: along the side deck to the bow, across it, and back aft on the other side
const SX = 2.5;   // the side deck's middle
await walkTo(side * SX, 6.9, 'akter');
await walkTo(side * SX, -6.9, 'sidodack');
const fore = await walkTo(0, -9.0, 'for');
await shot('fordack');
check('framme på fördäck', fore && fore.z < -7.5, JSON.stringify(fore));
if (!SVAN) { await walkTo(-side * SX, -6.9, 'for_over'); await walkTo(-side * SX, 6.9, 'andra_sidan'); }
s = await st();
// every place she was: on the deck, never in the saloon, never over the rail
const bad = trail.filter(([x, z]) => (Math.abs(x) < 1.9 + 0.3 && Math.abs(z) < 6.25 + 0.3) || Math.abs(x) > 2.75 || Math.abs(z) > 11.3);
check('hela vägen på däck, aldrig i salongen eller över relingen', bad.length === 0, `${trail.length} lägen, ${bad.length} fel${bad.length ? ': ' + JSON.stringify(bad.slice(0, 4)) : ''}`);
check('hon har gått på däck', s.r.ferry.deck.walked > 15, `${s.r.ferry.deck.walked} m`);
check('färjan gick under tiden', s.r.ferry.s > 20, `${s.r.ferry.s} av ${s.r.ferry.L} m`);

// ---------------------------------------------------------------- the swan lizard
if (SVAN) {
  let line = '';
  for (let i = 0; i < 200; i++) { s = await st(); if (s.svan.state !== 'none') break; await wait(250); }
  check('svanödlan kommer upp före områdesbytet', s.svan.state !== 'none' && !s.r.ferry.swapped, `${s.svan.state}, färjan ${s.r.ferry.s} av ${s.r.ferry.L} m, bytt ${s.r.ferry.swapped}`);
  for (let i = 0; i < 12; i++) {
    await wait(500); await shot('stiger');
    line = line || await g(() => { const e = document.getElementById('goal'); return e && !e.hidden ? e.textContent : ''; });
    if ((await st()).svan.state !== 'rising') break;
  }
  s = await st();
  check('målraden säger vad hon ska göra', /svanödla/i.test(line), line);
  // to the rail aft on her side, round the saloon
  const sv = s.svan.side;
  { const at = await dirTo(0, 0); if (at.z < -6.5 || Math.sign(at.x) !== sv) await walkTo(sv * SX, -6.9, 'till_svan_for'); }
  await walkTo(sv * SX, 6.9, 'till_svan_sida', 16);
  await walkTo(sv * 2.25, 10.0, 'till_svan_reling');
  for (let i = 0; i < 80; i++) { s = await st(); if (s.svan.state === 'playing' && s.svan.run && s.svan.run.state === 'play') break; await wait(250); }
  const atRail = await dirTo(sv * 2.25, 10.0);
  check('hon gick själv till relingen', atRail && atRail.d < 3, JSON.stringify(atRail));
  check('matningen börjar vid relingen', s.svan.state === 'playing', JSON.stringify(s.svan.run));
  check('färjan har saktat in', s.r.ferry.hold && s.r.ferry.v <= 2.5, `v ${s.r.ferry.v} m/s`);
  await wait(700);
  await shot('mata_start');
  // feed her: the game's own good moves as keys, or a finger where the piece should go
  let n = 0;
  for (let i = 0; i < 4000; i++) {
    s = await st();
    if (s.svan.state !== 'playing' || !s.svan.run || s.svan.run.state !== 'play') break;
    if (PEK) {
      const p = await g(() => { const gm = window.__game.svanen().run.game, q = gm.botPoint && gm.botPoint(); if (!q) return null; const m = gm._mouth(); if (Math.abs(m.x - gm.group.worldToLocal(q.clone()).x) > 0.35) return null; const v = q.project(window.__dbg.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; });
      if (p) { await tap(p.x, p.y); n++; if (n % 3 === 1) await shot('mata_' + n); } else await wait(120);
    } else {
      const m = await g(() => { const run = window.__game.svanen().run; if (!run || run.state !== 'play' || run.game.done) return null; const b = run.game.botInput('bra', 1 / 60); return { left: b.left, right: b.right, pressed: [...b.pressed] }; });
      if (m && m.pressed.includes('Space')) { await keys(new Set()); await page.keyboard.press('Space'); n++; if (n % 3 === 1) { await wait(450); await shot('mata_' + n); } }
      else { const k = new Set(); if (m && m.left) k.add('ArrowLeft'); if (m && m.right) k.add('ArrowRight'); await keys(k); }
      await wait(34);
    }
  }
  await keys(new Set());
  await shot('mata_slut');
  // (the stars come on the wall clock)
  await K.until(() => window.__game.svan().state !== 'playing', null, 40);
  s = await st();
  check('matningen klar med stjärnor', s.svan.result && s.svan.result.stars >= 1, JSON.stringify(s.svan.result));
  for (let i = 0; i < 12; i++) { await wait(500); await shot('dyker'); if ((await st()).svan.state === 'none') break; }
  s = await st();
  check('hon dyker och färjan går vidare', s.svan.state === 'none' && !s.r.ferry.hold, `${s.svan.state}, hold ${s.r.ferry.hold}`);
  // she walks again: to the bow, and stays there for the landing
  await walkTo(sv * SX, 6.9, 'efter_sida');
  await walkTo(sv * SX, -6.9, 'efter_for', 16);
  await walkTo(0, -9.0, 'efter_fordack');
}

// ---------------------------------------------------------------- the swap out on the water, the landing, ashore from where she stands
let swapped = false, alight = [];
for (let i = 0; i < 1200; i++) {
  s = await st();
  if (!swapped && s.r.ferry.swapped && s.r.ferry.ready) { swapped = true; await shot('bytt'); log(`  området bytt ute på vattnet: ${s.r.id}, ${s.r.ferry.s} av ${s.r.ferry.L} m`); }
  if (s.r.ferry.phase === 'alighting') alight.push(await g(() => { const F = window.__game.svanen().c.ferry(), h = window.__game.state().hero; const dx = h.x - F.pos.x, dz = h.z - F.pos.z, hd = F.heading; return [+(dx * Math.cos(hd) + dz * Math.sin(hd)).toFixed(2), +(-(dx * Math.sin(hd) - dz * Math.cos(hd))).toFixed(2)]; }));
  if (s.r.phase === 'play') break;
  await wait(s.r.ferry.phase === 'alighting' ? 200 : 500);
  if (s.r.ferry.phase === 'alighting' && alight.length % 5 === 1) await shot('iland');
}
check('områdena byttes ute på vattnet', swapped && s.r.id === 'skeppsholmen', `${s.r.id}, ${JSON.stringify(s.r.stats)}`);
check('i land på Skeppsholmen', s.r.phase === 'play' && s.r.id === 'skeppsholmen', `fas ${s.r.phase}, överfarten ${s.r.ferry.crossS} s`);
const through = alight.filter(([x, z]) => Math.abs(x) < 1.9 - 0.15 && Math.abs(z) < 6.25 - 0.15);
check('i land runt salongen, inte genom den', through.length === 0, `${alight.length} lägen på väg i land, ${through.length} inne i salongen${through.length ? ': ' + JSON.stringify(through.slice(0, 4)) : ''}`);
await K.settle();
await shot('i_land');
log(errors.length ? 'sidfel:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  ') : 'inga sidfel');
log(`${res.filter((r) => r.ok).length} av ${res.length}`);
log(`väggklocka ${((Date.now() - wall0) / 1000).toFixed(0)} s, ${K.realtid ? 'realtid' : 'snabbläge ' + JSON.stringify(await K.status())}`);
await browser.close();
