// The ploughing (minigames/ploja.js) played from start to done the way a child plays it: real keys
// through Playwright's keyboard, or real fingers through CDP touch events (PEK=1, iPad size). It
// sees what a child sees: where the tractor is on the screen and where the marked square is, and
// steers towards it. It never asks the game's own bot.
//   scripts/slot.sh node scripts/ploja_spel.mjs            (from web/; URL=http://127.0.0.1:5195)
//   PEK=1          fingers instead of keys (1180 x 820)
//   W=.. H=..      another screen
//   TAG=fore       a name for the pictures' folder
//   GARD=0         only the test page (default: the test page, then the farm's mission Åkern in the game)
// Part 1, /tests/minispel.html?spel=ploja: does it start, does the tractor answer to every key
// (the arrows and WASD) or to a finger, do the edges hold it, is the next square marked, do
// ploughed and unploughed ground look different in the picture, and does a child who steers at
// the mark get the field done.
// Part 2, the game: Mormor at the field, the minigame on the farm, played to the stars, the
// mission goes on.
// It counts the checks that pass and the page's errors, and ends with 1 if any failed.
// Pictures: blender/cache/ploja_spel/<tag>_<keys|pek>_<W>x<H>/ (start, mitt, klart per part).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PEK = process.env.PEK === '1';
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const GARD = process.env.GARD !== '0';
const OUT = path.resolve(here, '../../blender/cache/ploja_spel', `${process.env.TAG || 'nu'}_${PEK ? 'pek' : 'keys'}_${W}x${H}`);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
// (a missing file is named: the console's own line does not say which)
page.on('response', (r) => { if (r.status() === 404) errors.push('404 ' + r.url().replace(BASE, '')); });
page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(m.text().slice(0, 200)); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); return !!ok; };
const shot = async (name) => { const f = path.join(OUT, name + '.png'); await page.screenshot({ path: f }); return f; };

// keys held, a finger held
const down = new Set();
async function keys(want) {
  for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); }
  for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
}
let finger = false;
async function hold(x, y) {
  x = Math.max(2, Math.min(W - 2, x)); y = Math.max(2, Math.min(H - 2, y));
  await cdp.send('Input.dispatchTouchEvent', { type: finger ? 'touchMove' : 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }] });
  finger = true;
}
async function lift() { if (finger) { finger = false; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } }
const letGo = async () => { await keys(new Set()); await lift(); };

// What a child sees. `where` tells the page how to find the running game: the test page's
// __mg, or the farm's run in the game. (A game without scr in its state, the one before
// 2026-12-06: the tractor and its flag are projected here instead.)
const see = (where) => g((where) => {
  const run = where === 'test' ? window.__mg.runner : (window.__dbg.farm && window.__dbg.farm.run);
  const cam = where === 'test' ? window.__mg.camera : window.__dbg.camera;
  if (!run) return { run: null };
  const gm = run.game, st = gm && gm.state ? gm.state() : null;
  const out = { run: run.state, result: run.result, st, scr: st && st.scr ? st.scr : null, old: !(st && st.scr) };
  if (gm && !out.scr && gm.pos && gm.W) {
    const px = (v) => { const p = v.clone().project(cam); return { x: Math.round((p.x + 1) / 2 * innerWidth), y: Math.round((1 - p.y) / 2 * innerHeight) }; };
    out.scr = { tractor: px(gm.W(gm.pos.x, 0.8, gm.pos.z)), next: gm.flag ? px(gm.W(gm.flag.position.x, 1, gm.flag.position.z)) : null };
    out.noMark = true;
  }
  return out;
}, where);
const onScreen = (p) => !!p && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H;

// the mean colour of a 14 x 14 px patch of the picture on the screen
async function colourAt(p) {
  const x = Math.max(0, Math.min(W - 14, p.x - 7)), y = Math.max(0, Math.min(H - 14, p.y - 7));
  const b64 = (await page.screenshot({ clip: { x, y, width: 14, height: 14 } })).toString('base64');
  return g(async (b64) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = 14; const k = c.getContext('2d'); k.drawImage(im, 0, 0);
    const d = k.getImageData(0, 0, 14, 14).data; let r = 0, gr = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4; return [Math.round(r / n), Math.round(gr / n), Math.round(b / n)];
  }, b64);
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// One part: `step(n)` runs n frames of the game, `where` as above.
async function playPart(part, where, step) {
  const P = (s) => `${part}: ${s}`;
  let s = await see(where);
  check(P('spelet startar'), s.run === 'play', 'läge ' + s.run);
  if (s.run !== 'play') return null;
  await step(30);
  s = await see(where);
  check(P('traktorn syns på skärmen'), onScreen(s.scr && s.scr.tractor), JSON.stringify(s.scr && s.scr.tractor));
  check(P('nästa ställe att plöja är markerat och syns'), !s.noMark && onScreen(s.scr && s.scr.next), s.noMark ? 'spelet säger inte var (ingen markering i dess läge)' : JSON.stringify(s.scr && s.scr.next));
  await shot(`${part}_1_start`);
  // nothing pressed: nothing goes wrong
  await step(300);
  s = await see(where);
  check(P('fem sekunder utan tryck: spelet är kvar, inget har gått fel'), s.run === 'play' && onScreen(s.scr.tractor), `läge ${s.run}`);

  // every way of steering: the tractor goes that way on the screen
  const dirs = PEK ? [['finger till höger', 1, 0], ['finger nedanför', 0, 1], ['finger till vänster', -1, 0], ['finger ovanför', 0, -1]]
    : [['ArrowRight', 1, 0], ['ArrowDown', 0, 1], ['ArrowLeft', -1, 0], ['ArrowUp', 0, -1], ['KeyD', 1, 0], ['KeyS', 0, 1], ['KeyA', -1, 0], ['KeyW', 0, -1]];
  for (const [name, dx, dy] of dirs) {
    const a = (await see(where)).scr.tractor;
    if (PEK) await hold(a.x + dx * 170, a.y + dy * 170); else await keys(new Set([name]));
    await step(40);
    await letGo(); await step(8);
    const b = (await see(where)).scr.tractor;
    const along = (b.x - a.x) * dx + (b.y - a.y) * dy, across = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx);
    check(P(`${name}: traktorn går dit på skärmen`), along > 25 && across < along, `${a.x},${a.y} till ${b.x},${b.y}`);
  }
  // a finger dragged: the tractor follows it
  if (PEK) {
    const a = (await see(where)).scr.tractor;
    await hold(a.x + 60, a.y + 40); await step(6);
    for (let i = 1; i <= 10; i++) { await hold(a.x + 60 + i * 22, a.y + 40 + i * 12); await step(6); }
    const b = (await see(where)).scr.tractor;
    await lift(); await step(6);
    check(P('finger som dras: traktorn följer efter'), b.x - a.x > 100 && b.y - a.y > 40, `${a.x},${a.y} till ${b.x},${b.y}`);
  }
  // the edge: pushed against it for four seconds she is still on the screen, and comes away again
  {
    const a = (await see(where)).scr.tractor;
    if (PEK) await hold(8, a.y); else await keys(new Set(['ArrowLeft']));
    await step(240);
    const b = (await see(where)), c0 = b.st && b.scr.corners ? b.scr.corners[0] : null;
    await letGo(); await step(6);
    if (PEK) await hold(b.scr.tractor.x + 200, b.scr.tractor.y); else await keys(new Set(['ArrowRight']));
    await step(50);
    await letGo(); await step(6);
    const c = (await see(where));
    check(P('kanten stoppar mjukt: kvar på skärmen och i åkern efter fyra sekunder mot den'), b.run === 'play' && onScreen(b.scr.tractor) && (!c0 || b.scr.tractor.x >= c0.x), `${b.scr.tractor.x},${b.scr.tractor.y}${c0 ? ', åkerns kant ' + c0.x : ''}`);
    check(P('och loss från kanten igen'), c.run === 'play' && c.scr.tractor.x - b.scr.tractor.x > 25, `${b.scr.tractor.x} till ${c.scr.tractor.x}`);
  }
  // ploughed and unploughed ground in the picture
  s = await see(where);
  if (s.scr.ploughed && s.scr.stubble) {
    const a = await colourAt(s.scr.ploughed), b = await colourAt(s.scr.stubble);
    check(P('plöjt och oplöjt har klart olika färg i bilden'), Math.abs(lum(a) - lum(b)) >= 60, `plöjt rgb ${a.join(',')}, oplöjt rgb ${b.join(',')}, ljushet ${lum(a).toFixed(0)} mot ${lum(b).toFixed(0)}`);
    // the mark: the patch round the marked square has many pixels that are neither colour
    if (s.scr.next) {
      const n = s.scr.next, r = 24;
      const b64 = (await page.screenshot({ clip: { x: Math.max(0, n.x - r), y: Math.max(0, n.y - r), width: 2 * r, height: 2 * r } })).toString('base64');
      const odd = await g(async ([b64, a, b]) => {
        const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const k = c.getContext('2d'); k.drawImage(im, 0, 0);
        const d = k.getImageData(0, 0, im.width, im.height).data; let n = 0;
        const far = (i, q) => Math.abs(d[i] - q[0]) + Math.abs(d[i + 1] - q[1]) + Math.abs(d[i + 2] - q[2]) > 90;
        for (let i = 0; i < d.length; i += 4) if (far(i, a) && far(i, b)) n++;
        return n;
      }, [b64, a, b]);
      check(P('markeringen sticker ut mot marken'), odd >= 200, `${odd} bildpunkter av ${4 * r * r} runt den har en annan färg än både plöjt och oplöjt`);
    }
  } else check(P('plöjt och oplöjt har klart olika färg i bilden'), false, 'spelet säger inte var det är plöjt');

  // played to the end: steer at the mark, look again every 0.15 s
  let lastN = null;
  let mid = false, t = 0, left0 = s.st ? s.st.left : null, stuck = 0, lastLeft = left0, rounds = 0;
  for (; t < 240; t += 0.15) {
    s = await see(where);
    if (s.run !== 'play') {
      // (the game before 2026-12-06 on the farm: no star, and it begins again by itself)
      if (s.run === 'loading' || !s.run) { await letGo(); await step(9); continue; }
      break;
    }
    if (s.st && s.st.phase === 'intro') rounds = rounds || 1;
    const a = s.scr.tractor, n = s.scr.next;
    if (!n) { await letGo(); await step(9); continue; }
    // (a finger put down anew at each new mark, as a child points: on the test page, stepped by
    // hand, a finger that only slides is told to the page late)
    if (PEK) { if (!lastN || Math.hypot(n.x - lastN.x, n.y - lastN.y) > 6) await lift(); lastN = n; await hold(n.x, n.y); }
    else {
      const k = new Set();
      if (n.x - a.x > 14) k.add('ArrowRight'); else if (n.x - a.x < -14) k.add('ArrowLeft');
      if (n.y - a.y > 14) k.add('ArrowDown'); else if (n.y - a.y < -14) k.add('ArrowUp');
      await keys(k);
    }
    await step(9);
    if (s.st && s.st.left != null) {
      if (!mid && s.st.left <= s.st.total / 2) { mid = true; await shot(`${part}_2_mitt`); log(`     ${P('halvvägs efter')} ${t.toFixed(0)} s, ${s.st.left} av ${s.st.total} rutor kvar`); }
      stuck = s.st.left === lastLeft ? stuck + 0.15 : 0; lastLeft = s.st.left;
    } else if (!mid && t > 12) { mid = true; await shot(`${part}_2_mitt`); }
  }
  await letGo();
  // the stars (wall clock in kit.js Hud.result)
  for (let i = 0; i < 40; i++) { s = await see(where); if (s.result || s.run === 'done' || !s.run) break; await step(6); }
  await page.waitForTimeout(1500); await step(2);
  await shot(`${part}_3_klart`);
  const r = s.result;
  check(P('åkern blir klar när ett barn styr mot markeringen'), !!r && r.stars >= 1, r ? `${r.stars} stjärnor efter ${t.toFixed(0)} s, ${JSON.stringify(r.detail)}` : `inte klart efter ${t.toFixed(0)} s (läge ${s.run}${s.st ? ', ' + JSON.stringify({ phase: s.st.phase, left: s.st.left, rows: s.st.rows }) : ''})`);
  if (left0 != null) check(P('det som är kvar minskar medan man plöjer'), mid, `${left0} rutor kvar vid början`);
  return r;
}

// ---------------------------------------------------------------- part 1: the test page
log(`Plöjningen spelad med ${PEK ? 'fingrar' : 'tangenter'}, ${W} x ${H}, mot ${BASE}`);
await page.goto(`${BASE}/tests/minispel.html?spel=ploja&manuell=1&w=${W}&h=${H}&seed=1`);
await page.waitForFunction(() => window.__mg && window.__mg.ready, null, { timeout: 120000 });
await page.waitForTimeout(800);
await playPart('testsidan', 'test', (n) => g((n) => { window.__mg.step(n, 1 / 60); }, n));

// ---------------------------------------------------------------- part 2: the farm
if (GARD) {
  await page.goto(`${BASE}/?seed=1&debug=1&profil=0&farja=1&farjetid=12&hjalte=tjej`);
  await page.waitForFunction(() => window.__game && window.__dbg && ['title', 'play', 'story'].includes(window.__game.state().phase), null, { timeout: 180000 });
  const step = (n) => g((n) => { window.__game.step(n); }, n);
  const phase = () => g(() => window.__game.state().phase);
  if (await phase() === 'title') await page.keyboard.press('Enter');
  for (let i = 0; i < 200 && await phase() !== 'play'; i++) { await page.waitForTimeout(100); await step(10); if ((await g(() => (window.__game.story() || {}).active)) && i % 5 === 4) await g(() => window.__game.storySkip()); }
  const settle = async (maxS = 60) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await step(1); } return false; };
  await settle();
  await g(() => window.__game.immortal(true));
  await g(() => window.__game.ferry('skeppsholmen'));
  for (let i = 0; i < 3000; i++) { const r = await g(() => window.__game.region()); if (r.id === 'skeppsholmen' && r.phase === 'play') break; await step(20); await page.waitForTimeout(20); }
  for (let i = 0; i < 400 && await g(() => (window.__game.story() || {}).active); i++) { await g(() => window.__game.storySkip()); await step(10); }
  await settle();
  const m0 = await g(() => { window.__game.mission(3); return window.__game.missions(); });
  check('gården: uppdraget Åkern', m0 && m0.id === 'gard_ploja', m0 ? `${m0.id} steg ${m0.step}` : 'inga uppdrag');
  await step(30); await settle();
  // up to Mormor (a jump, as the tests jump; the walk there is scripts/gard_spel.mjs), then E or a tap on her triangle
  const fovBefore = await g(() => window.__dbg.camera.fov);
  await g(() => { const M = window.__dbg.missions, p = M.party('mormor'), s = M.P.spots.ploja; const q = p ? p.pos : s.meet; const dx = s.exit.x - q.x, dz = s.exit.z - q.z, d = Math.hypot(dx, dz) || 1; const x = q.x + dx / d * 1.8, z = q.z + dz / d * 1.8; window.__game.teleport(x, z, ((Math.atan2(q.x - x, -(q.z - z)) * 180 / Math.PI) + 360) % 360); });
  await settle();
  await step(200);   // the mission's title goes (GARD.TITLE_S)
  for (let i = 0; i < 400; i++) {
    const f = await g(() => { const F = window.__dbg.farm; return { run: F.run ? F.run.state : null, talk: !!(F.talker && F.talker.on), near: !!(F.talker && F.talker.near), mark: F.talker && F.talker.near ? F.talker._screen(F.talker._follower()) : null }; });
    if (f.run === 'play') break;
    if (!f.talk && !f.run && f.near && i % 20 === 5) {
      if (PEK && f.mark) { await hold(f.mark.x, f.mark.y); await step(3); await lift(); } else await page.keyboard.press('KeyE');
    }
    await step(10); await page.waitForTimeout(15);
  }
  await step(5);   // (the camera is the game's own from its first frames on)
  const fill = await g(() => { const r = window.__dbg.farm.run; const st = r && r.game && r.game.state ? r.game.state() : null; return st && st.scr && st.scr.corners ? st.scr.corners : null; });
  const r = await playPart('gården', 'gard', step);
  check('gården: åkern fyller skärmen', !!fill && fill[0].x >= 0 && fill[0].y >= 0 && fill[1].x <= W && fill[1].y <= H && ((fill[1].x - fill[0].x) / W > 0.9 || (fill[1].y - fill[0].y) / H > 0.8), fill ? `åkern ${fill[0].x},${fill[0].y} till ${fill[1].x},${fill[1].y} av ${W} x ${H}` : 'spelet säger inte var åkern är på skärmen');
  for (let i = 0; i < 60; i++) { if (await phase() === 'play') break; await page.waitForTimeout(100); await step(6); }
  await step(30);
  const after = await g(() => { const M = window.__game.missions(), h = window.__dbg.hero; return { phase: window.__game.state().phase, id: M.id, step: M.step, line: M.line, hero: h.model.visible, fov: window.__dbg.camera.fov, best: (window.__dbg.missions.persist.minigames || {}).ploja || 0 }; });
  check('gården: uppdraget går vidare till mormors tack', !!r && after.id === 'gard_ploja' && after.step === 2, `${after.id} steg ${after.step} "${after.line}"`);
  check('gården: spelet är tillbaka i vanligt läge med henne synlig och kameran som förut', after.phase === 'play' && after.hero && Math.abs(after.fov - fovBefore) < 0.01, `fas ${after.phase}, synlig ${after.hero}, synfält ${after.fov.toFixed(1)} (före ${fovBefore.toFixed(1)})`);
  check('gården: stjärnorna sparade för uppdraget', after.best >= 1, `${after.best} stjärnor`);
  await page.screenshot({ path: path.join(OUT, 'gården_4_efter.png') });
}

const ok = res.filter((r) => r.ok).length;
log(`\n${ok} av ${res.length} kontroller godkända (${PEK ? 'fingrar' : 'tangenter'}, ${W} x ${H})`);
log(errors.length ? `sidfel ${errors.length}: ` + errors.slice(0, 6).join(' | ') : 'inga sidfel');
log('bilder: ' + OUT);
await browser.close();
process.exit(ok === res.length && !errors.length ? 0 : 1);
