// The roof flight (the prototype behind ?takflyg=1, docs/takflyg.md) played headless, the whole chain:
// off Kastellet's tower, west over Strömmen while Gamla stan is built under her, one that comes at her
// and is avoided by turning and one by diving, down by the star on Börshuset's roof, on foot to the star
// and back, up on the pterosaur, one that reaches her, down on the nearest roof, up again, east over the
// water while Skeppsholmen is built, and down on the tower as before. Not a test suite: it plays, reports
// and takes pictures for an agent to look at.
// Keys through Playwright's keyboard, fingers through CDP touch events (iPad size).
//   scripts/slot.sh node scripts/takflyg_spel.mjs                    (from web/)
//   URL=http://127.0.0.1:5195  PEK=1 (fingers)  HJALTE=kille  REALTID=1 (the wall clock)
// The game's own bot says where to in the air (flygtur.js botInput); the keys and the finger are the
// script's. The first one that comes at her comes when the game says (ANFALL.FIRST_S); the second and the
// third are called by the script's hand (anfall.js now()) so that the flight is not minutes long.
// Pictures: blender/cache/takflyg/spel/<tangent|pek>_<nn>_<name>.png
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/takflyg/spel');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5195';
const PEK = process.env.PEK === '1';
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const TAG = (PEK ? 'pek' : 'tangent') + (process.env.HJALTE === 'kille' ? '_kille' : '');
const STAR = { id: 'borshuset', x: 10, z: -33 };      // minigames/takflyg.js TAKFLYG.STARS
const CLEAR = 2.8;                                    // flygtur.js FLYGTUR.CLEAR

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
process.on('uncaughtException', (e) => { console.log('FEL  skriptet stannade: ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); console.log(errors.length ? 'sidfel:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  ') : 'inga sidfel'); process.exit(1); });
process.on('unhandledRejection', (e) => { throw e; });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /takflyg|side|sido|minigame|fast mode/i.test(m.text()))) errors.push(m.type() + ': ' + m.text().slice(0, 240)); });
page.on('response', (r) => { if (r.status() === 404) errors.push('404: ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
let shotN = 0;
const K = klocka(page);
const shot = async (name) => K.shot(path.join(OUT, `${TAG}_${String(shotN++).padStart(2, '0')}_${name}.png`));
const wait = (ms) => (K.realtid ? page.waitForTimeout(ms) : K.advance(ms / 1000));
const f1 = (v) => (v == null ? '?' : (+v).toFixed(1));

// ---------------------------------------------------------------- hands
const down = new Set();
async function keys(want) {
  for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); }
  for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
}
const SX = 170, SY = H - 200;                // where the thumb lands
let thumb = false;
const touch = (type, x, y, id = 7) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] });
async function lift() { if (thumb) { thumb = false; await touch('touchEnd'); } }
async function hands() { await keys(new Set()); await lift(); }
// in the air: m = { x: -1..1 (right is plus), y: -1..1 (up is plus) } or null
async function airHand(m) {
  if (!PEK) {
    const k = new Set();
    if (m) { if (m.x > 0) k.add('KeyD'); if (m.x < 0) k.add('KeyA'); if (m.y > 0) k.add('KeyW'); if (m.y < 0) k.add('KeyS'); }
    await keys(k); return;
  }
  if (m && (m.x || m.y)) { if (!thumb) { thumb = true; await touch('touchStart', SX, SY); } await touch('touchMove', SX + m.x * 62, SY - m.y * 62); }
  else await lift();
}
// on foot: towards a compass direction, with A, D and W or with the stick off the camera
const turn = (want, have) => ((want - have + 540) % 360) - 180;
const hdgTo = (a, x, z) => ((Math.atan2(x - a.x, -(z - a.z)) * 180 / Math.PI) + 360) % 360;
async function footHand(want, s) {
  if (want == null) { await hands(); return; }
  if (!PEK) {
    const diff = turn(want, s.hero.heading), k = new Set();
    if (Math.abs(diff) > 6) k.add(diff > 0 ? 'KeyD' : 'KeyA');
    if (Math.abs(diff) < 60) k.add('KeyW');
    await keys(k); return;
  }
  let rel = turn(want, s.camYaw);
  if (Math.abs(rel) > 110) {
    // the way behind her is the stick pulled back and the thumb up again (re4.js: the quick turn)
    await lift();
    await touch('touchStart', SX, SY); await wait(30);
    await touch('touchMove', SX, SY + 64); await wait(400);
    await touch('touchEnd'); await wait(100);
    return;
  }
  rel = Math.max(-70, Math.min(70, rel));
  const a = rel * Math.PI / 180, k = 0.6;
  if (!thumb) { thumb = true; await touch('touchStart', SX, SY); }
  await touch('touchMove', SX + Math.sin(a) * 64 * k, SY - Math.cos(a) * 64 * k);
}
async function tap(x, y, hold = 60) {
  await lift();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 9, radiusX: 8, radiusY: 8, force: 1 }] });
  await wait(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(60);
}
const rectOf = (sel) => g((s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, text: e.textContent.trim() } : null; }, sel);

// ---------------------------------------------------------------- the page's side
const snap = () => g(() => {
  const T = window.__takflyg, D = window.__dbg;
  if (!T) return null;
  const s = T.state(), h = D.hero, d = D.camera.getWorldDirection(new D.THREE.Vector3());
  s.camYaw = ((Math.atan2(d.x, -d.z) * 180 / Math.PI) + 360) % 360;
  s.roof = T.roofs && h ? T.roofs.surface(h.pos.x, h.pos.z) : 0;      // the roof under her (m over the sea), 0 where there is none
  s.an = s.game && s.game.tak ? s.game.tak.anfall : null;
  const G = window.__game.state();
  s.dinos = G.dinos.length; s.goalLine = (document.querySelector('#goal') || {}).textContent || null;
  const S = window.__game.side ? window.__game.side() : null;      // (null while Gamla stan stands: the adventures are Skeppsholmen's)
  s.side = S ? { run: !!S.run, runState: S.run ? S.run.state : null, active: S.active ? S.active.id : null, done: S.done, results: S.results } : null;
  return s;
});
const bot = () => g(() => { const gm = window.__takflyg.game; if (!gm || gm.phase !== 'fly') return null; const b = gm.botInput('bra', 1 / 60); return { x: b.x, y: b.y }; });
// over Gamla stan: the bot's way, and high (the stick held down as low as it flies is a landing on a roof: TAKFLYG.LOW_S)
const cruise = async (s) => { const b = await bot(); if (!b) return null; const y = s.game.pos[1]; return { x: b.x, y: y < 50 ? 1 : y > 58 && s.game.clear > 8 ? -1 : 0 }; };
const tower = () => g(() => { const k = window.__game.kastell ? window.__game.kastell() : null; return k ? k.odla : null; });

// what the whole flight is measured by, ten times a second
const seen = { phases: new Set(), stages: new Set(), overHome: 0, attacks: [], cur: null, minEdge: 1e9, stick: false, mark: false, lines: new Set(), n: 0 };
function track(s) {
  const gm = s.game;
  if (!gm) return;
  seen.n++;
  seen.phases.add(gm.phase + (gm.stage ? ':' + gm.stage : ''));
  if (gm.line) seen.lines.add(gm.line);
  if (gm.stick) seen.stick = true; if (gm.mark) seen.mark = true;
  if (gm.phase === 'fly' && gm.edge != null) seen.minEdge = Math.min(seen.minEdge, gm.edge);
  if (gm.min && gm.min.top < (seen.top ?? 0.5)) { seen.top = gm.min.top; seen.topAt = `${gm.pos.map((v) => Math.round(v)).join(' ')} (${gm.phase}, ${f1(gm.t)} s)`; }
  const A = s.an;
  if (!A) return;
  // one of them in the air over Skeppsholmen or Kastellholmen: never
  if (A.phase !== 'idle' && A.shown && A.pos && A.pos[0] > 520) seen.overHome++;
  if (A.phase === 'idle') seen.calls = A.calls;
  if (A.phase !== 'idle' && !seen.cur) { seen.cur = { t0: gm.t, d0: A.dist, calls0: seen.calls || 0, x: gm.pos[0], y: gm.pos[1], phases: [] }; seen.attacks.push(seen.cur); }
  if (seen.cur) {
    const c = seen.cur;
    if (A.phase !== 'idle' && c.phases[c.phases.length - 1] !== A.phase) { c.phases.push(A.phase); c['t_' + A.phase] = gm.t; }
    if (A.dist != null) c.near = Math.min(c.near ?? 1e9, A.dist);
    if (A.phase === 'dive') c.low = Math.min(c.low ?? 1e9, gm.pos[1]);
    if (A.phase === 'idle' || A.phase === 'leave') { c.last = A.last; c.calls = A.calls - c.calls0; if (A.phase === 'idle') seen.cur = null; }
  }
}
// in the air until stop(s): steer(s) gives the hand ({ x, y } or null)
async function fly({ steer, stop, maxS = 240, label = '', each = null }) {
  let s = null;
  for (let i = 0; i < maxS * 10; i++) {
    s = await snap();
    if (!s || !s.game) break;
    track(s);
    if (each) await each(s);
    if (stop && stop(s)) break;
    await airHand(s.game.phase === 'fly' && !s.swapping && steer ? await steer(s) : null);
    await wait(100);
  }
  if (label && (!s || !s.game || !(stop && stop(s)))) log(`  (väntade förgäves: ${label}; ${s && s.game ? `fas ${s.game.phase}, plats ${s.game.pos.map((v) => Math.round(v)).join(' ')}, område ${s.region}` : 'inget spel'})`);
  await hands();
  return s;
}
// on the roof until she is stopAt m from the place, or stop(s)
async function walk(x, z, { stopAt = 0.8, stop = null, maxS = 60, pic = '' } = {}) {
  const w = { n: 0, off: 0, low: 1e9, high: -1e9, top: 0, last: null, s: null };
  for (let i = 0; i < maxS * 10; i++) {
    const s = await snap(), h = s.hero;
    w.s = s; w.n++;
    if (!(s.roof > 0)) w.off++;
    w.low = Math.min(w.low, h.alt); w.high = Math.max(w.high, h.alt);
    // (by the game's own clock: in real time a sample takes longer than the 0.1 s between them)
    if (w.last && s.t - w.last.t > 0.05) w.top = Math.max(w.top, Math.hypot(h.x - w.last.x, h.z - w.last.z) / (s.t - w.last.t));
    w.last = { x: h.x, z: h.z, t: s.t };
    if ((stop && stop(s)) || Math.hypot(x - h.x, z - h.z) < stopAt || !s.onRoof) break;
    await footHand(hdgTo(h, x, z), s);
    await wait(100);
    if (pic && i === 9) await shot(pic);
  }
  await hands();
  await wait(200);
  w.s = await snap();
  return w;
}

// ---------------------------------------------------------------- the tower
await page.goto(BASE + '/?seed=1&debug=1&takflyg=1&shortcut=flygturen&hjalte=' + (process.env.HJALTE || 'tjej') + (process.env.EXTRA || ''));
await page.waitForFunction(() => { try { const T = window.__takflyg, gm = T && T.game; return !!(gm && gm.fig && gm.min && T.state().game); } catch (e) { return false; } }, null, { timeout: 180000 });
await K.take();
const wall0 = Date.now();
let s = await snap();
const o0 = await tower();
check('börjar på Kastellets torn, som Flygturen', s.game && (s.game.phase === 'sit' || s.game.t < 4) && Math.hypot(s.game.perch[0] - 1098.35, s.game.perch[2] - 255.3) < 1 && s.region === 'skeppsholmen' && s.hosted,
  s.game ? `fas ${s.game.phase} efter ${s.game.t} s; krönet ${s.game.perch.join(', ')}; äventyret ${s.side && s.side.active}` : 'inget spel');
check('hon rider en egen flygödla, tornets är utlånad', s.game && s.game.rider && s.game.own && o0 && o0.lent, o0 ? `tornets ödla utlånad ${o0.lent}` : '');
check('stjärnan ligger på Börshusets tak', s.game && s.game.star && s.game.star.id === STAR.id && !s.game.star.taken && s.game.tak.onRoofStar && s.game.tak.starRoof > 30 && s.game.tak.starPads > 0,
  s.game && s.game.star ? `${s.game.star.name}: ${s.game.star.pos.join(', ')}; taket ${s.game.tak.starRoof} m över havet; ${s.game.tak.starPads} platser att landa på vid den; rad "${s.game.line}"` : 'ingen stjärna');
check('den vida höjdkartan är laddad', s.game && s.game.tak.wide, '');
await wait(500);
await shot('tornet');
// (the island's own mission may have said its name when the game began, as without the switch: what is counted is what comes after)
const titles0 = (await g(() => window.__game.titles())).length;

// ---------------------------------------------------------------- west over Strömmen: Gamla stan is built under her
s = await fly({ steer: bot, stop: (s) => s.region === 'gamla_stan' && !s.swapping, maxS: 200, label: 'Gamla stan under flygningen' });
const sw1 = s.swaps.find((w) => w.to === 'gamla_stan');
check('hon flyger västerut över Strömmen', s.game && s.game.pos[0] < 470 && seen.minEdge > 0, s.game ? `vid x ${f1(s.game.pos[0])}, ${f1(s.game.pos[1])} m över havet; minst ${f1(seen.minEdge)} m innanför gränsen på vägen` : '');
check('Gamla stan byggs under henne i luften', s.region === 'gamla_stan' && !!sw1 && s.own && s.game && s.game.phase === 'fly' && s.running, sw1 ? `bytet tog ${sw1.ms} ms (${sw1.wall} ms väggklocka)` : 'inget byte');
check('inga anfall över Skeppsholmen, Kastellholmen eller vattnet öster om Gamla stan', seen.attacks.length === 0 && seen.overHome === 0, `${seen.attacks.length} anfall före bytet`);
check('gatans spel väntar: inga dinosaurier på gatorna, hon syns inte på marken', s.hold && s.dinos === 0 && s.hero && !s.hero.visible, `${s.dinos} dinosaurier; uppdragen hålls ${s.hold}`);
await shot('strommen');

// ---------------------------------------------------------------- one comes at her: she turns away
const firstX = { x: null, t: null };
s = await fly({
  steer: async (s) => {
    if (firstX.x == null && s.game.pos[0] < 410) { firstX.x = s.game.pos[0]; firstX.t = s.game.t; }
    return s.an && s.an.phase === 'dive' ? { x: 1, y: 0 } : s.an && (s.an.phase === 'show' || s.an.phase === 'aim') ? null : cruise(s);
  },
  stop: (s) => seen.attacks.length >= 1 && !seen.cur && s.an.phase === 'idle' || s.game.phase !== 'fly',
  maxS: 60, label: 'det första anfallet',
});
const a1 = seen.attacks[0];
check('den första kommer av sig själv, över Gamla stan', a1 && a1.x < 410 && a1.t0 - firstX.t >= 4.5 && a1.t0 - firstX.t <= 10, a1 ? `${f1(a1.t0 - firstX.t)} s efter att hon kom in över ön, vid x ${f1(a1.x)}` : 'inget anfall');
check('den syns och hörs långt i förväg', a1 && a1.d0 > 60 && a1.t_dive - a1.t0 >= 3.5 && a1.calls >= 2, a1 ? `först sedd ${f1(a1.d0)} m bort; ${f1(a1.t_dive - a1.t0)} s från den syns till den dyker; ${a1.calls} skrin` : '');
check('hon svänger undan och den missar', a1 && a1.last === 'miss' && s.game.tak.counts.struck === 0 && s.hurts === 0, a1 ? `som närmast ${f1(a1.near)} m; ${PEK ? 'tummen på spaken' : 'D'} medan den dök` : '');
await shot('anfall_1_undan');

// ---------------------------------------------------------------- one more: she dives under it
await g(() => window.__takflyg.game.anfall.now());
let pic2 = false;
s = await fly({
  steer: async (s) => {
    if (s.an && s.an.phase === 'aim' && !pic2) { pic2 = true; await shot('anfall_2_kommer'); }
    return s.an && s.an.phase === 'dive' ? { x: 0, y: -1 } : s.an && (s.an.phase === 'show' || s.an.phase === 'aim') ? null : cruise(s);
  },
  stop: (s) => seen.attacks.length >= 2 && !seen.cur && s.an.phase === 'idle' || s.game.phase !== 'fly',
  maxS: 60, label: 'det andra anfallet',
});
const a2 = seen.attacks[1];
check('hon dyker under nästa och den missar', a2 && a2.last === 'miss' && s.game.tak.counts.struck === 0 && s.hurts === 0 && s.game.tak.counts.low === 0, a2 ? `som närmast ${f1(a2.near)} m; ${PEK ? 'tummen neråt' : 'S'} medan den dök, från ${f1(a2.y)} ner till ${f1(a2.low)} m över havet` : 'inget andra anfall');
check('en i taget', seen.attacks.every((a) => a.phases.join(' ') === 'show aim dive leave'), seen.attacks.map((a) => a.phases.join(' ')).join('; '));

// ---------------------------------------------------------------- to the star: the pterosaur sits down by itself on Börshuset's roof
await g(() => { window.__takflyg.game.anfall.next = 1e6; });      // (no more of them until the script calls one: the walk on the roof is what is played next)
s = await fly({ steer: cruise, stop: (s) => s.game.phase === 'land', maxS: 120, label: 'landningen vid stjärnan' });
const land1 = s.game.tak;
check('nära stjärnan landar flygödlan själv', s.game.phase === 'land' && land1.why === 'star' && Math.hypot(s.game.pos[0] - STAR.x, s.game.pos[2] - STAR.z) < 80,
  `${f1(Math.hypot(s.game.pos[0] - STAR.x, s.game.pos[2] - STAR.z))} m från stjärnan; rad "${s.game.line}"`);
let picIn = false;
s = await fly({ steer: null, each: async (s) => { if (!picIn && s.game.stage === 'final' && s.game.pos[1] < 37) { picIn = true; await shot('mot_borshuset'); } }, stop: (s) => s.onRoof, maxS: 60, label: 'nere på Börshusets tak' });
await wait(1200);
await page.waitForTimeout(700);      // (the goal line changes on the wall clock)
s = await snap();
await shot('borshuset_landad');
const pad1 = land1.pad, her1 = land1.her;
check('hon står på Börshusets tak bredvid flygödlan', s.onRoof && s.phase === 'play' && s.hero.visible && s.roof > 30 && Math.abs(s.hero.alt - s.roof) < 0.3 && Math.hypot(s.hero.x - her1[0], s.hero.z - her1[1]) < 0.6 && s.game.phase === 'perch' && s.game.fold > 0.9,
  `hon på ${f1(s.hero.alt)} m, taket ${f1(s.roof)} m; flygödlan hopfälld ${s.game.fold}, ${f1(Math.hypot(pad1[0] - STAR.x, pad1[2] - STAR.z))} m från stjärnan`);
check('landningen gick i flygödlans egna steg', ['land:gate', 'land:final', 'land:settle'].every((p) => seen.phases.has(p)), [...seen.phases].filter((p) => p.startsWith('land')).join(' '));
check('raden säger vart: Gå till stjärnan', s.game.line === 'Gå till stjärnan' && s.goalLine === 'Gå till stjärnan', `spelet "${s.game.line}", bilden "${s.goalLine}"`);
check('på taket är gatans spel stilla', s.hold && s.dinos === 0 && s.an.phase === 'idle', `${s.dinos} dinosaurier på gatorna; anfall ${s.an.phase}`);

// ---------------------------------------------------------------- on foot along the roof to the star
let w = await walk(STAR.x, STAR.z, { stopAt: 0.3, stop: (s) => s.game && s.game.star && s.game.star.taken, maxS: 60, pic: 'gar_pa_taket' });
s = w.s;
check('hon går på taket till stjärnan och tar den', s.game.star && s.game.star.taken && s.game.mem.taken && s.game.goal === 'home', `efter ${f1(w.n / 10)} s; ${PEK ? 'spaken' : 'A, D och W'}; rad "${s.game.line}"`);
check('hon lämnar aldrig taket, och går som på gatan', w.off === 0 && w.low > 30 && w.top < 6.5, `${w.off} av ${w.n} prov utan tak under; mellan ${f1(w.low)} och ${f1(w.high)} m över havet; högst ${f1(w.top)} m/s`);
await wait(900);
await shot('stjarnan');

// ---------------------------------------------------------------- back to the pterosaur, and up
w = await walk(her1[0], her1[1], { stopAt: 0.9, stop: (s) => s.near, maxS: 60 });
s = w.s;
const btn = PEK ? await rectOf('#t-take') : null;
check('vid flygödlan: ' + (PEK ? 'knappen Flyg' : 'E'), s.near && s.onRoof && (PEK ? btn && /Flyg/.test(btn.text) : s.prompt) && w.off === 0, PEK ? (btn ? `knappen "${btn.text}"` : 'ingen knapp') : `E visas ${s.prompt}`);
await shot('vid_flygodlan');
const health0 = s.health;
if (PEK && btn) await tap(btn.x, btn.y); else await page.keyboard.press('KeyE');
await wait(300);
s = await snap();
check('hon sitter på ryggen igen och den lyfter från taket', !s.onRoof && s.phase === 'minigame' && !s.hero.visible && s.game.rider && (s.game.phase === 'sit' || s.game.phase === 'fly') && s.game.tak.counts.mounts === 1, `fas ${s.game.phase}; rad "${s.game.line}"; vägen ut ${JSON.stringify(s.game.tak.out)}, språnget ${s.game.tak.leap} grader upp`);

// ---------------------------------------------------------------- one more comes, and she flies straight on: it reaches her
s = await fly({ steer: cruise, stop: (s) => s.game.phase === 'fly' && s.game.tak.grace <= 0, maxS: 30, label: 'uppe från taket' });
check('uppe från taket utan att röra det', s.game.phase === 'fly' && s.game.clear > 0, `${f1(s.game.clear)} m över golvet efter ${f1(s.game.t)} s`);
await g(() => window.__takflyg.game.anfall.now());
let pic3 = false;
s = await fly({
  steer: async (s) => { if (s.an && s.an.phase === 'dive' && !pic3) { pic3 = true; await shot('anfall_3_dyker'); } return s.an && s.an.phase !== 'idle' ? null : cruise(s); },
  stop: (s) => s.game.tak.struck || s.game.phase !== 'fly', maxS: 40, label: 'det tredje anfallet',
});
const a3 = seen.attacks[2], hitAt = s.game.pos.slice();
await wait(150);
s = await snap();
await shot('traffad');
check('flyger hon rakt fram når den henne', a3 && s.an.last === 'hit' && s.game.tak.counts.struck === 1, a3 ? `som närmast ${f1(a3.near)} m` : 'inget tredje anfall');
check('bilden blinkar rött och skakar, som när hon blir biten på gatan', s.hurts === 1 && s.hurt > 0.3 && s.game.tak.shake > 0.1, `skadeblinket ${s.hurt}, skakningen ${s.game.tak.shake}`);
s = await fly({ steer: null, stop: (s) => s.game.phase === 'land' || s.onRoof, maxS: 20, label: 'glider mot ett tak' });
const land2 = s.game.tak;
check('flygödlan tappar höjd och glider till närmaste tak', s.game.phase === 'land' && land2.why === 'struck' && land2.pad && Math.hypot(land2.pad[0] - hitAt[0], land2.pad[2] - hitAt[2]) < 165,
  land2.pad ? `taket ${f1(Math.hypot(land2.pad[0] - hitAt[0], land2.pad[2] - hitAt[2]))} m bort, ${f1(land2.pad[1])} m över havet; rad "${s.game.line}"` : 'inget tak');
await wait(1500);
await shot('glider');
s = await fly({ steer: null, stop: (s) => s.onRoof, maxS: 60, label: 'nere på närmaste tak' });
await wait(1200);
s = await snap();
await shot('tak_efter_traff');
check('hon står på taket, och ingenting är förlorat', s.onRoof && s.phase === 'play' && s.hero.visible && s.roof > 3 && Math.abs(s.hero.alt - s.roof) < 0.3 && s.game.mem.taken && s.health === health0,
  `hon på ${f1(s.hero.alt)} m, taket ${f1(s.roof)} m; stjärnan kvar ${s.game.mem.taken}; hälsan ${s.health} (före ${health0})`);
const came = s.an.came;
await wait(6000);
s = await snap();
check('på taket är hon trygg: ingen kommer', s.an.phase === 'idle' && s.an.came === came && s.dinos === 0 && s.hurts === 1, `efter 6 s: anfall ${s.an.phase}, ${s.dinos} dinosaurier`);
const btn2 = PEK ? await rectOf('#t-take') : null;
check('flygödlan väntar bredvid henne: ' + (PEK ? 'knappen Flyg' : 'E'), s.near && (PEK ? btn2 && /Flyg/.test(btn2.text) : s.prompt), PEK ? (btn2 ? `knappen "${btn2.text}"` : 'ingen knapp') : `E visas ${s.prompt}`);
if (PEK && btn2) await tap(btn2.x, btn2.y); else await page.keyboard.press('KeyE');
await wait(300);
s = await snap();
log(`     från taket efter träffen: vägen ut ${JSON.stringify(s.game.tak.out)}, språnget ${s.game.tak.leap} grader upp, från ${s.game.pos.join(' ')}`);

// ---------------------------------------------------------------- home: east over the water, Skeppsholmen is built, the tower
await g(() => { window.__takflyg.game.anfall.next = 1e6; });
s = await fly({ steer: (s) => (s.game.pos[0] < 340 ? cruise(s) : bot()), stop: (s) => s.region === 'skeppsholmen' && !s.swapping, maxS: 200, label: 'Skeppsholmen under flygningen' });
const sw2 = s.swaps.find((w) => w.to === 'skeppsholmen');
check('Skeppsholmen byggs under henne på vägen hem', s.region === 'skeppsholmen' && !!sw2 && s.game && s.game.phase === 'fly' && s.game.tak.counts.mounts === 2, sw2 ? `bytet tog ${sw2.ms} ms (${sw2.wall} ms väggklocka), vid x ${f1(s.game.pos[0])}` : 'inget byte');
await shot('hem_over_vattnet');
s = await fly({ steer: bot, stop: (s) => s.hosted, maxS: 60, label: 'äventyret har flygningen igen' });
check('äventyret Flygturen har flygningen igen', s.hosted && !s.own && s.side && s.side.run && s.side.active === 'flygturen', s.side ? `äventyr ${s.side.active}, minispel ${s.side.runState}` : '');
let last = s;
s = await fly({ steer: bot, stop: (s) => { if (s.game) last = s; return !s.game || s.game.phase === 'home' || !s.running; }, maxS: 240, label: 'landningen på tornet' });
const end = s && s.game ? s.game : last.game;
check('flygödlan tar över och landar på tornet som förut', end && end.phase === 'home' && end.feetOff < 0.15 && end.fold > 0.9, end ? `${end.feetOff} m från krönet, vingarna hopfällda ${end.fold}; efter ${f1(end.t)} s i luften och på taken` : 'inget spel');
const m = end.min;
check('aldrig utanför gränsen, hela vägen', m.edge > 0, `minst ${m.edge} m innanför`);
check('aldrig under golvet över öarna och vattnet, aldrig inne i ett hus', m.clear >= CLEAR - 0.06 && m.top > 0.5, `minst ${m.clear} m över golvet (ratten ${CLEAR}), ${m.top} m över ytan under henne${seen.topAt ? ' vid ' + seen.topAt : ''}; lyft över ett hus bredvid taket hon lämnade: högst ${end.tak.lifted} m`);
check('kameran aldrig inne i något, vingspetsarna aldrig i vattnet', m.cam > 0.5 && m.tip > 0.2, `kameran minst ${m.cam} m över det som står under den; lägsta punkten minst ${m.tip} m över vattnet`);
check('inga anfall över Skeppsholmen på vägen hem', seen.overHome === 0 && seen.attacks.length === 3, `${seen.attacks.length} anfall i allt, alla över Gamla stan`);
await wait(1500);
await shot('tornet_landad');
await K.until(() => !window.__game.side().run, null, 40);
await wait(800);
s = await snap();
const o1 = await tower();
const ebba = await g(() => { const st = window.__game.state(), n = window.__game.sido().npc('Ebba'); return { d: Math.hypot(st.hero.x - n.pos.x, st.hero.z - n.pos.z), phase: st.phase, seen: window.__dbg.hero.model.visible }; });
const r = s.side && s.side.results ? s.side.results.flygturen : null;
check('spelet är hennes igen, hos Ebba, med spelets stjärnor', s.side && !s.side.run && ebba.phase === 'play' && ebba.seen && ebba.d < 4 && r && r.stars >= 1, `${f1(ebba.d)} m från Ebba; ${JSON.stringify(r)}`);
check('tornets flygödla sitter på tornet igen', o1 && !o1.lent && o1.fold > 0.95, o1 ? `fötter ${o1.feet.join(', ')}` : '');
check('inga dinosaurier på Skeppsholmen efteråt', s.dinos === 0, `${s.dinos}`);
const titles = (await g(() => window.__game.titles().map((t) => t.over + ': ' + t.name))).slice(titles0);
check('inga uppdragsnamn över bilden under flygningen eller efter den', titles.length === 0, (titles.join('; ') || 'inga') + `; ${titles0} när spelet började`);
await shot('efter');

log(errors.length ? 'sidfel:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  ') : 'inga sidfel');
check('inga sidfel', errors.length === 0, `${errors.length}`);
log(`anfallen: ${seen.attacks.map((a, i) => `${i + 1}: ${a.last}, sedd ${f1(a.d0)} m bort, närmast ${f1(a.near)} m, ${a.calls} skrin`).join('; ')}`);
log(`byten: ${s.swaps.map((x) => `${x.to} ${x.ms} ms`).join('; ')}`);
log(`${res.filter((r) => r.ok).length} av ${res.length}`);
log(`väggklocka ${((Date.now() - wall0) / 1000).toFixed(0)} s, ${K.realtid ? 'realtid' : 'snabbläge ' + JSON.stringify(await K.status())}`);
await browser.close();
process.exit(res.every((r) => r.ok) ? 0 : 1);
