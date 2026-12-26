// Kastellholmen's adventures played headless (docs/kastellholmen.md), as sido_bilder.mjs plays
// Gamla stan's: not a test suite, it plays and reports and takes pictures for an agent to look at.
// Keys through Playwright's keyboard, fingers through CDP touch events (iPad size).
//   scripts/slot.sh node scripts/kastell_spel.mjs                          (from web/)
//   URL=http://127.0.0.1:5195  PEK=1 (fingers)  QUESTS=vraket,flaggkuppen,larmet,flygturen  HJALTE=kille
// The game starts in Gamla stan with every adventure open (?kastell=alla&uppdrag=0), takes the
// ferry over and plays each adventure from its giver to its postcard: every talk line by line,
// every minigame with the game's own good moves pressed as keys or touched with a finger.
// Pictures: blender/cache/kastell/<tangent|pek>_<nn>_<name>.png
// Fast mode by default (src/tests/klocka.mjs); REALTID=1 on the wall clock.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/kastell');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5195';
const PEK = process.env.PEK === '1';
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const QUESTS = (process.env.QUESTS || 'vraket,flaggkuppen,larmet,flygturen').split(',');
const TAG = (PEK ? 'pek' : 'tangent') + (process.env.HJALTE === 'kille' ? '_kille' : '');

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /side|sido|minigame|kastell/i.test(m.text()))) errors.push(m.type() + ': ' + m.text().slice(0, 240)); });
page.on('response', (r) => { if (r.status() === 404) errors.push('404: ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
let shotN = 0;
const K = klocka(page);
const shot = async (name) => K.shot(path.join(OUT, `${TAG}_${String(shotN++).padStart(2, '0')}_${name}.png`));
const wait = (ms) => (K.realtid ? page.waitForTimeout(ms) : K.advance(ms / 1000));
const realWait = (ms) => (K.realtid ? Promise.resolve() : page.waitForTimeout(ms));
const side = () => g(() => window.__game.side());
async function until(fn, arg, s = 30, what = '') { if (await K.until(fn, arg, s)) return true; log('  (väntade förgäves: ' + what + ')'); return false; }
const settle = (maxS = 30) => K.settle(maxS);

// fingers
let nextId = 1, finger = null;
async function tap(x, y, hold = 50) {
  if (finger) await lift();
  const id = nextId++;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] });
  await wait(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(60);
}
async function hold(x, y) {
  if (!finger) { finger = { id: nextId++ }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: finger.id, radiusX: 8, radiusY: 8, force: 1 }] }); }
  else await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: finger.id, radiusX: 8, radiusY: 8, force: 1 }] });
}
async function lift() { if (!finger) return; finger = null; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
const rectOf = (sel, i = 0) => g(([s, i]) => { const e = document.querySelectorAll(s)[i]; if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, [sel, i]);
async function tapEl(sel, i = 0) { const r = await rectOf(sel, i); if (!r) return false; await tap(r.x, r.y); return true; }
// keys held between steps
const down = new Set();
async function keys(want) {
  for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); }
  for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
}

// ---------------------------------------------------------------- start, and across on the ferry
await page.goto(BASE + '/?seed=1&debug=1&profil=0&farja=1&farjetid=12&uppdrag=0&kastell=alla&hjalte=' + (process.env.HJALTE || 'tjej') + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await K.take();
const wall0 = Date.now();
await settle();
log('ferry', await g(() => window.__game.ferry('skeppsholmen')));
for (let i = 0; i < 240; i++) { await wait(500); const r = await g(() => window.__game.region()); if (r.id === 'skeppsholmen' && r.phase === 'play') break; }
await settle();
await until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
const s0 = await side();
check('äventyren laddade på Skeppsholmen', s0 && s0.ready && QUESTS.every((q) => s0.quests.includes(q)), s0 ? `${s0.quests.join(', ')}; ${s0.npcs.length} personer` : 'inget A.side');
check('inga dinosaurier på Skeppsholmen', (await g(() => window.__game.state().dinos.length)) === 0);
const where = await g(() => {
  const S = window.__game.sido(), nav = window.__dbg.level.nav;
  return [...S.npcs.values()].map((n) => ({ name: n.name, x: +n.pos.x.toFixed(1), z: +n.pos.z.toFixed(1), ok: nav.full ? (() => { const c = nav.cell, j = Math.floor((n.pos.x - nav.fx0) / c), i = Math.floor((n.pos.z - nav.fz0) / c); return (nav.full[i * nav.fw + j] & 1) !== 0; })() : null }));
});
for (const w of where) check('plats ' + w.name, w.ok !== false, `${w.x}, ${w.z}`);

// in front of a person: teleport there (the island streams), face them
async function goTo(name, d = 2.2) {
  const p = await g(([name, d]) => {
    const S = window.__game.sido(), n = S.npc(name), nav = window.__dbg.level.nav;
    // in front of them if she can stand there, else the nearest free place round them
    let best = null;
    for (let k = 0; k < 24 && !best; k++) {
      const a = n.heading + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
      const x = n.pos.x + Math.sin(a) * d, z = n.pos.z - Math.cos(a) * d;
      if (nav.ok(x, z, 1)) best = { x, z };
    }
    best = best || { x: n.pos.x + Math.sin(n.heading) * d, z: n.pos.z - Math.cos(n.heading) * d };
    const hd = ((Math.atan2(n.pos.x - best.x, -(n.pos.z - best.z)) * 180 / Math.PI) + 360) % 360;
    window.__game.setInput(null);
    window.__game.teleport(best.x, best.z, hd);
    return best;
  }, [name, d]);
  await settle(30);
  await wait(1200);
  return p;
}
// talk: E (or a tap on the triangle), then every line on with Space (or a tap), the answer `pick` each time
const voiced = new Set();
async function talkThrough(name, pick = 0, label = name, checks = true) {
  const st = await side();
  if (checks) {
    check(`prompt över ${name}`, st.target === name && st.prompt, `target ${st.target}, öppet ${st.open}`);
    const np = st.npcs.find((n) => n.name === name);
    check(`triangel över ${name}`, np && np.marker && st.mark, st.mark ? `${st.mark.x.toFixed(0)}, ${st.mark.y.toFixed(0)}` : 'ingen');
  }
  await shot(label + '_prompt');
  if (PEK) { if (st.mark) await tap(st.mark.x, st.mark.y); else await tap(W / 2, H / 2); } else await page.keyboard.press('KeyE');
  await until(() => window.__game.side().talk.on, null, 5, 'samtalet med ' + name);
  await wait(1600);
  await shot(label + '_samtal');
  let lines = 0, shotChoice = false;
  for (let i = 0; i < 400; i++) {
    const t = (await side()).talk;
    if (!t.on) break;
    if (!t.line) { await wait(150); continue; }
    if (!t.full) { await wait(400); continue; }
    if (t.voice && !voiced.has(t.voice.file)) voiced.add(t.voice.file);
    if (t.choices) {
      if (!shotChoice) { await shot(label + '_val'); shotChoice = true; }
      const p = typeof pick === 'function' ? pick(t.choices) : Math.min(pick, t.choices.length - 1);
      if (PEK) await tapEl('.talk .choice', p); else await page.keyboard.press('Digit' + (p + 1));
    } else if (PEK) await tap(W / 2, H * 0.4); else await page.keyboard.press('Space');
    lines++;
    await wait(500);
  }
  const t = (await side()).talk;
  log(`  ${label}: ${lines} repliker, ${voiced.size} med röst totalt; ` + t.history.map((h) => `${h.who}: ${h.text}${h.choices ? ' [' + h.choices.join(' | ') + ']' : ''}`).join(' / '));
  return t.history;
}

// ---------------------------------------------------------------- the minigames, played as a child would with the game's own good moves
const game = () => g(() => { const run = window.__game.sido().run; return run && run.game ? { name: run.name, runner: run.state, done: run.game.done, state: run.game.state ? run.game.state() : null } : null; });
const toScreen = () => g(() => {
  const gm = window.__game.sido().run.game, p = gm.botPoint && gm.botPoint();
  if (!p) return null;
  const v = p.clone().project(window.__dbg.camera);
  return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
});
const moves = () => g(() => {
  const run = window.__game.sido().run;
  if (!run || run.state !== 'play' || !run.game || run.game.done) return null;
  const b = run.game.botInput('bra', 1 / 60);
  return { x: b.x, y: b.y, act: b.act, pressed: [...b.pressed], buttons: [...b.buttonsPressed], held: Object.keys(b.buttons).filter((k) => b.buttons[k]), card: run.game.botCard ? run.game.botCard() : -1 };
});
const DRIVE = {
  // the light: the arrows held towards the next thing, or a finger dragged there
  async lykta(label) {
    let shots = 0;
    for (let i = 0; i < 1500; i++) {
      const s = await game();
      if (!s || s.runner !== 'play' || s.done) break;
      if (PEK) { const p = await toScreen(); if (p) await hold(clampN(p.x, 20, W - 20), clampN(p.y, 20, H - 20)); }
      else { const m = await moves(); const k = new Set(); if (m) { if (m.x > 0) k.add('ArrowRight'); if (m.x < 0) k.add('ArrowLeft'); if (m.y > 0) k.add('ArrowUp'); if (m.y < 0) k.add('ArrowDown'); } await keys(k); }
      await wait(100);
      if (s.state && shots < 3 && s.state.found >= [1, Math.ceil(s.state.n / 2), s.state.n][shots]) { await shot(`${label}_${shots}`); shots++; }
    }
    await keys(new Set()); await lift();
  },
  // the cards: the first with the arrows and Space (the other way of choosing), the rest by their digit; or a tap on the card
  async ordna(label) {
    let n = 0, wrongTried = false;
    for (let i = 0; i < 400; i++) {
      const s = await game();
      if (!s || s.runner !== 'play' || s.done) break;
      const m = await moves();
      const card = m ? m.card : -1;
      if (card < 0) { await wait(200); continue; }
      // one wrong card first, once: it shakes and nothing is lost
      if (!wrongTried) {
        wrongTried = true;
        const other = await g((c) => { const cs = window.__game.sido().run.game.cards; return cs.findIndex((x, i) => i !== c && !x.gone); }, card);
        if (other >= 0) { if (PEK) await tapEl('.kh-card', other); else await page.keyboard.press('Digit' + (other + 1)); await wait(500); await shot(label + '_fel'); }
      }
      if (PEK) await tapEl('.kh-card', card);
      else if (n === 0) {
        for (let k = 0; k < 8; k++) { const sel = await g(() => window.__game.sido().run.game.sel); if (sel === card) break; await page.keyboard.press('ArrowRight'); await wait(120); }
        await page.keyboard.press('Space');
      } else await page.keyboard.press('Digit' + (card + 1));
      n++;
      await wait(700);
      if (n === 2) await shot(label + '_mitt');
    }
  },
  // the beat: the hand the game wants, when it wants it
  async takt(label) {
    let shots = 0;
    for (let i = 0; i < 3000; i++) {
      const s = await game();
      if (!s || s.runner !== 'play' || s.done) break;
      const m = await moves();
      if (m) for (const p of m.pressed) {
        if (PEK) await tapEl(`.mg-btn[data-id="${p === 'ArrowLeft' ? 'L' : 'R'}"]`); else await page.keyboard.press(p);
      }
      await wait(PEK ? 10 : 30);
      if (s.state && shots < 2 && s.state.beat >= [3, Math.ceil(s.state.beats * 0.7)][shots]) { await shot(`${label}_${shots}`); shots++; }
    }
  },
};
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- the adventures
for (const id of QUESTS) {
  log('\n== ' + id);
  const giver = await g((id) => { const q = window.__game.sido().quests.find((q) => q.id === id); return q && q.giver.name; }, id);
  if (!giver) { check(id + ': finns', false); continue; }
  // a quest's own way of playing a step: scripts/kastell_spel/<id>.mjs (step(h, info) returns true when it played it)
  const own = fs.existsSync(path.join(here, 'kastell_spel', id + '.mjs')) ? await import('./kastell_spel/' + id + '.mjs') : null;
  const h = { g, page, cdp, PEK, W, H, tap, tapEl, rectOf, hold, lift, keys, wait, shot, until, log, check, side, goTo, talkThrough, settle, game, moves, DRIVE };
  // (what a quest wants seen before anyone has talked to its giver: kastell_spel/flygturen.mjs, the pterosaur on the tower)
  if (own && own.before) await own.before(h);
  // from afar: the triangle over the giver seen from down the road
  await g(([name, d]) => {
    const n = window.__game.sido().npc(name), nav = window.__dbg.level.nav;
    let best = null;
    for (let k = 0; k < 72 && !best; k++) {
      const a = n.heading + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 36);
      for (const dd of [d, d * 0.8, d * 0.65]) { const x = n.pos.x + Math.sin(a) * dd, z = n.pos.z - Math.cos(a) * dd; if (nav.ok(x, z, 1) && (!nav.gridLos || nav.gridLos(x, z, n.pos.x, n.pos.z, 1))) { best = { x, z }; break; } }
    }
    best = best || { x: n.pos.x + Math.sin(n.heading) * d, z: n.pos.z - Math.cos(n.heading) * d };
    window.__game.teleport(best.x, best.z, ((Math.atan2(n.pos.x - best.x, -(n.pos.z - best.z)) * 180 / Math.PI) + 360) % 360);
  }, [giver, 20]);
  await settle(30);
  await wait(1200);
  const sf = await side();
  check(id + ': triangel på håll', sf.npcs.find((n) => n.name === giver).marker, '20 m');
  await shot(id + '_pa_hall');
  await goTo(giver);
  const t0 = Date.now();
  await talkThrough(giver, 0, id);
  let st = await side();
  check(id + ': antaget', st.active && st.active.id === id, JSON.stringify(st.active));
  // step by step until the postcard
  let guard = 0, lastStep = -1, sameN = 0;
  while (guard++ < 60) {
    st = await side();
    if (!st.active) break;
    if (await g(() => !!document.querySelector('.vk-card'))) break;
    const info = await g(() => { const S = window.__game.sido(), A = S.active; if (!A) return null; const s = A.M.mission.steps[A.M.step]; return { step: A.M.step, type: s && s.type, who: s && s.talk ? s.talk.who : null, game: s && s.game, line: A.M.line, kind: s && s.kh }; });
    if (!info) break;
    sameN = info.step === lastStep ? sameN + 1 : 0; lastStep = info.step;
    if (sameN > 3) { check(`${id}: steg ${info.step} (${info.line}) går att klara`, false, JSON.stringify(info)); break; }
    log(`  steg ${info.step}: ${info.type}${info.who ? ' ' + info.who : ''}${info.game ? ' ' + info.game : ''}: ${info.line}`);
    if (own && own.step && await own.step(h, info)) continue;
    if (info.type === 'talk' && info.who) {
      await goTo(info.who);
      await talkThrough(info.who, own && own.pick ? own.pick : 0, `${id}_${info.step}_${info.who}`, false);
      await wait(600);
    } else if (info.type === 'minigame') {
      await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 25, 'minispelet ' + info.game);
      await wait(900);
      await shot(`${id}_${info.step}_${info.game}_start`);
      if (DRIVE[info.game]) await DRIVE[info.game](`${id}_${info.step}_${info.game}`);
      await shot(`${id}_${info.step}_${info.game}_slut`);
      await until(() => { const s = window.__game.side(); return !s.run; }, null, 30, 'minispelet klart');
      const r = (await side()).results[id];
      check(`${id}: ${info.game} spelat`, r && r.stars >= 1, JSON.stringify(r));
      await wait(500);
    } else { await wait(1000); }
  }
  await until(() => !!document.querySelector('.vk-card'), null, 10, 'vykortet');
  await wait(1500);
  await realWait(950);
  await shot(id + '_vykort');
  if (PEK) await tap(W / 2, H / 2); else await page.keyboard.press('Space');
  await until(() => !window.__game.side().active, null, 10, 'äventyret klart');
  const st3 = await side();
  check(id + ': klart med vykort', st3.done.includes(id) && st3.cards.includes(id), `kort ${st3.cards.join(',')}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  check(id + ': inga dinosaurier efteråt', (await g(() => window.__game.state().dinos.length)) === 0);
  if (own && own.after) await own.after(h);
}

// the album with the new cards
if (PEK) await g(() => window.__game.sido().album()); else await page.keyboard.press('KeyV');
await wait(700);
await shot('album');
log(errors.length ? 'sidfel:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  ') : 'inga sidfel');
log(`${res.filter((r) => r.ok).length} av ${res.length}`);
log(`väggklocka ${((Date.now() - wall0) / 1000).toFixed(0)} s, ${K.realtid ? 'realtid' : 'snabbläge ' + JSON.stringify(await K.status())}`);
await browser.close();
