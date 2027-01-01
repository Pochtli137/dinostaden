// The side quests played headless (docs/sidouppdrag.md): not a test suite, it
// plays and reports, and takes pictures for an agent to look at. Keys through
// Playwright's keyboard, fingers through CDP touch events (as pek_bilder.mjs).
//   scripts/slot.sh node scripts/sido_bilder.mjs                       (from web/)
//   URL=http://127.0.0.1:5201  PEK=1 (fingers, iPad size)  QUESTS=bashqim,kungen,lena,fiskaffaren,mogges (the default)  PLATS=1 (only the places)
// Pictures: blender/cache/sido/<tangent|pek>_<nn>_<name>.png
// A quest whose minigame is not played below has its own player in scripts/sido_spel/<id>.mjs
// (QUESTS=trotzig,borshuset,freden,mogges): arrive(h) instead of being put in front of the giver,
// play(h) during the game, after(h) when the postcard is given.
// Fast mode by default (src/tests/klocka.mjs, docs/kod.md Snabbläget): wait(ms) is game time,
// the keys and fingers land between the frames as they do in real time; REALTID=1 on the wall clock.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { DRIVE } from './sido_spel47.mjs';   // how quests 4 to 7 are played
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/sido');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5201';
const PEK = process.env.PEK === '1';
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const QUESTS = (process.env.QUESTS || 'bashqim,kungen,lena,fiskaffaren,mogges').split(',');
const TAG = (PEK ? 'pek' : 'tangent') + (process.env.HJALTE === 'kille' ? '_kille' : '');

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /side|sido|minigame/i.test(m.text()))) errors.push(m.type() + ': ' + m.text().slice(0, 240)); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
let shotN = 0;
const shot = async (name) => K.shot(path.join(OUT, `${TAG}_${String(shotN++).padStart(2, '0')}_${name}.png`));
const K = klocka(page);
const wait = (ms) => (K.realtid ? page.waitForTimeout(ms) : K.advance(ms / 1000));
// what waits on the wall clock in the game itself (the postcard takes keys after 0.9 s, vykort.js)
const realWait = (ms) => (K.realtid ? Promise.resolve() : page.waitForTimeout(ms));
const side = () => g(() => window.__game.side());
async function until(fn, arg, s = 30, what = '') {
  if (await K.until(fn, arg, s)) return true;
  log('  (väntade förgäves: ' + what + ')');
  return false;
}
const settle = (maxS = 30) => K.settle(maxS);

// fingers
let nextId = 1;
async function tap(x, y, hold = 50) {
  const id = nextId++;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] });
  await wait(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(60);
}
async function press(x, y) { const id = nextId++; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] }); return id; }
async function lift() { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
async function move(x, y) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: nextId - 1, radiusX: 8, radiusY: 8, force: 1 }] }); await wait(30); }
const rectOf = (sel, i = 0) => g(([s, i]) => { const e = document.querySelectorAll(s)[i]; if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, [sel, i]);
async function tapEl(sel, i = 0) { const r = await rectOf(sel, i); if (!r) return false; await tap(r.x, r.y); return true; }

// ---------------------------------------------------------------- start: the evening's first mission, before the flare
// (the evening's five behind ?uppdrag=kvall since 2026-12-29, docs/hjalpen.md: this checks the quests against
// Nödblosset and Källaren; the quests as the main line are played by scripts/hjalpen_spel.mjs)
await page.goto(BASE + '/?seed=1&debug=1&uppdrag=kvall&hjalte=' + (process.env.HJALTE || 'tjej') + (process.env.EXTRA || ''));   // EXTRA='&foo=1' adds URL params
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await K.take();
const wall0 = Date.now();
await until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
const s0 = await side();
check('sidouppdragen laddade', s0 && s0.ready, s0 ? `${s0.quests.join(', ')}; ${s0.npcs.length} personer` : 'inget A.side');
log('uppdraget', JSON.stringify(await g(() => { const m = window.__game.missions(); return m && { id: m.id, step: m.step, line: m.line }; })));
check('öppet före nödblosset', s0 && s0.open);

// where everybody stands: on walkable ground?
const where = await g(() => {
  const S = window.__game.sido(), nav = window.__dbg.level.nav;
  return [...S.npcs.values()].map((n) => ({ name: n.name, x: +n.pos.x.toFixed(1), z: +n.pos.z.toFixed(1), ok: nav.full ? (() => { const c = nav.cell, j = Math.floor((n.pos.x - nav.fx0) / c), i = Math.floor((n.pos.z - nav.fz0) / c); return (nav.full[i * nav.fw + j] & 1) !== 0 || !!(nav.things && nav.things.floor(n.pos.x, n.pos.z)); })() : null }));   // (ground that only a thing took is theirs too: obstacles.js floor)
});
for (const w of where) check('plats ' + w.name, w.ok !== false, `${w.x}, ${w.z}`);

// in front of a person: teleport there (the island streams), face them
async function goTo(name, d = 2.2) {
  const p = await g(([name, d]) => {
    const S = window.__game.sido(), n = S.npc(name);
    const h = n.heading, x = n.pos.x + Math.sin(h) * d, z = n.pos.z - Math.cos(h) * d;
    const hd = ((Math.atan2(n.pos.x - x, -(n.pos.z - z)) * 180 / Math.PI) + 360) % 360;
    window.__game.teleport(x, z, hd);
    return { x, z, hd };
  }, [name, d]);
  await settle(30);
  await wait(1200);
  return p;
}
// talk: E (or a tap on the triangle), then every line on with Space (or a tap), the first answer each time
const voiced = new Set();
async function talkThrough(name, pick = 0, label = name) {
  const st = await side();
  check(`prompt över ${name}`, st.target === name && st.prompt, `target ${st.target}, öppet ${st.open}, dinosaurier ${(await g(() => window.__game.state().dinos.length))}`);
  const np = st.npcs.find((n) => n.name === name);
  check(`triangel över ${name}`, np && np.marker && st.mark, st.mark ? `${st.mark.x.toFixed(0)}, ${st.mark.y.toFixed(0)}, r ${st.mark.r.toFixed(0)}` : 'ingen');
  await shot(label + '_prompt');
  // a finger on the triangle (the sign is the triangle since 2026-11-22), the keyboard's E
  if (PEK) { if (st.mark) await tap(st.mark.x, st.mark.y); else await tap(W / 2, H / 2); } else await page.keyboard.press('KeyE');
  await until(() => window.__game.side().talk.on, null, 5, 'samtalet');
  await wait(1600);
  await shot(label + '_samtal');
  let lines = 0, shotChoice = false;
  // (the words come at the voice's pace since 2026-11-22: a line of 90 characters takes some 6 s)
  for (let i = 0; i < 240; i++) {
    const t = (await side()).talk;
    if (!t.on) break;
    if (!t.line) { await wait(150); continue; }
    if (!t.full) { await wait(400); continue; }
    if (t.voice && !voiced.has(t.voice.file)) voiced.add(t.voice.file);
    if (t.choices) {
      if (!shotChoice) { await shot(label + '_val'); shotChoice = true; }
      if (PEK) await tapEl('.talk .choice', pick); else await page.keyboard.press('Digit' + (pick + 1));
    } else if (PEK) await tap(W / 2, H * 0.4); else await page.keyboard.press('Space');
    lines++;
    await wait(500);
  }
  const t = (await side()).talk;
  log(`  ${label}: ${lines} repliker, ${voiced.size} med röst totalt; ` + t.history.map((h) => `${h.who}: ${h.text}${h.choices ? ' [' + h.choices.join(' | ') + ']' : ''}`).join(' / '));
  return t.history;
}

// ---------------------------------------------------------------- the quests
for (const id of QUESTS) {
  log('\n== ' + id);
  const giver = { bashqim: 'Bashqim', kungen: 'Kungen', lena: 'Lena' }[id] || await g((id) => { const q = window.__game.sido().quests.find((q) => q.id === id); return q && q.giver.name; }, id);
  // a quest's own way of playing its minigame: scripts/sido_spel/<id>.mjs (play(h), and after(h) when it is done)
  const spel = fs.existsSync(path.join(here, 'sido_spel', id + '.mjs')) ? await import('./sido_spel/' + id + '.mjs') : null;
  const h = { g, page, cdp, PEK, W, H, tap, tapEl, rectOf, press, lift, wait, shot, until, log, check, side, goTo, talkThrough, settle };
  // between quests the evening goes on and the dinosaurs come back; she has got away from them here
  // (a hunter within 40 m closes the quests, which is how it should be, but not what this run is about)
  const hunt = await g(() => window.__game.state().dinos.filter((d) => ['chase', 'search', 'windup', 'charge'].includes(d.state)).length);
  if (hunt) log(`  ${hunt} dinosaurier jagade: tas bort före ${id}`);
  await g(() => window.__game.clearDinos());
  // from afar first: the triangle over them seen from down the street (FARD=0 skips)
  // (a quest with its own way in, sido_spel/<id>.mjs arrive(h), starts in the street itself: Mogge is indoors)
  if (process.env.FARD !== '0' && !(spel && spel.arrive)) {
    // a walkable place that far off with a clear line to them (the street they stand in), facing them
    await g(([name, d]) => {
      const n = window.__game.sido().npc(name), L = window.__dbg.level, nav = L.nav;
      let best = null;
      for (let k = 0; k < 72 && !best; k++) {
        const a = n.heading + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 36);
        for (const dd of [d, d * 0.8, d * 0.65]) {
          const x = n.pos.x + Math.sin(a) * dd, z = n.pos.z - Math.cos(a) * dd;
          if (nav.ok(x, z, 1) && !(L.interiorAt && L.interiorAt(x, z)) && (!nav.gridLos || nav.gridLos(x, z, n.pos.x, n.pos.z, 1))) { best = { x, z }; break; }
        }
      }
      best = best || { x: n.pos.x + Math.sin(n.heading) * d, z: n.pos.z - Math.cos(n.heading) * d };
      window.__game.teleport(best.x, best.z, ((Math.atan2(n.pos.x - best.x, -(n.pos.z - best.z)) * 180 / Math.PI) + 360) % 360);
    }, [giver, +(process.env.FARD || 22)]);
    await settle(30);
    await wait(1200);
    const sf = await side();
    check(id + ': triangel på håll', sf.npcs.find((n) => n.name === giver).marker, `${process.env.FARD || 22} m`);
    await shot(id + '_pa_hall');
  }
  if (spel && spel.arrive) {
    await spel.arrive(h);
    // The walk in takes game time and the evening goes on: a hunter that has come within 40 m meanwhile closes the
    // quests (as above), there is no prompt, nothing is accepted and play() has no quest to read. Away with them again.
    const late = await g(() => window.__game.state().dinos.filter((d) => ['chase', 'search', 'windup', 'charge', 'breach'].includes(d.state)).length);
    if (late) log(`  ${late} dinosaurier jagade efter vägen in: tas bort före samtalet med ${giver}`);
    await g(() => window.__game.clearDinos());
    await wait(200);
  } else await goTo(giver);
  await shot(id + '_framme');
  const t0 = Date.now();
  await talkThrough(giver, 0, id);
  const st = await side();
  check(id + ': antaget', st.active && st.active.id === id, JSON.stringify(st.active));
  check(id + ': inga dinosaurier', (await g(() => window.__game.state().dinos.length)) === 0);
  if (id === 'bashqim') {
    await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 20, 'lådspelet');
    await wait(800);
    await shot('lador_start');
    let pics = 0, takes = 0;
    // play: at the van choose with ← → and take with Space (or tap the buttons); carrying, lean against the tip
    for (let i = 0; i < 1200; i++) {
      const r = await g(() => { const S = window.__game.sido(); const run = S.run; if (!run || !run.game) return null; const G = run.game; return { phase: G.phase, sel: G.sel, want: G.wanted, tilt: G.tilt, k: G.k, done: G.done, state: run.state, left: left(G) }; function left(G) { return G.row.filter((c) => c.visible && c.parent).length; } });
      if (!r || r.state === 'done') break;
      if (r.done) { await wait(200); continue; }
      if (r.phase === 'pick') {
        if (r.sel !== r.want) { if (PEK) await tapEl('.mg-btn', 1); else await page.keyboard.press('ArrowRight'); await wait(260); }
        else {
          // a picture before and after every crate she takes: it must be gone from the row at once
          // (Kim 2026-12-01: "när man tar lådor hos bashkim behöver dom försvinna från hämtningsplatsen")
          await shot(`lador_tag_${takes}_fore`);
          if (PEK) await tap(W / 2, H * 0.35); else await page.keyboard.press('Space');
          await wait(260);
          const a = await g(() => { const G = window.__game.sido().run.game; return { phase: G.phase, left: G.row.filter((c) => c.visible && c.parent).length }; });
          await shot(`lador_tag_${takes}_efter`);
          if (a.phase !== 'pick') { check(`lador: låda ${takes + 1} borta från hämtplatsen`, a.left === r.left - 1, `${r.left} före, ${a.left} efter`); takes++; }
        }
      } else if (r.phase === 'carry') {
        if (pics < 2 && r.k === pics) { await shot('lador_bar_' + pics); pics++; }
        const key = r.tilt > 0.05 ? 'ArrowLeft' : r.tilt < -0.05 ? 'ArrowRight' : null;
        if (PEK) { if (key) { const b = await rectOf('.mg-btn', key === 'ArrowLeft' ? 0 : 1); await press(b.x, b.y); await wait(120); await lift(); } else await wait(80); }
        else if (key) { await page.keyboard.down(key); await wait(110); await page.keyboard.up(key); } else await wait(80);
      } else await wait(150);
    }
    await shot('lador_slut');
  } else if (id === 'kungen') {
    await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 20, 'bugningen');
    await wait(900);
    await shot('bugning_start');
    for (let b = 0; b < 6; b++) {
      const r = await g(() => { const run = window.__game.sido().run; return run && run.game ? { state: run.game.state, n: run.game.qs.length, done: run.game.done } : null; });
      if (!r || r.done) break;
      // hold about 1.1 s (the band is 0.58 to 0.9 of 1.5 s)
      const holdMs = b === 0 ? 300 : 1100;
      if (PEK) { const bt = await rectOf('.mg-btn'); await press(bt.x, bt.y); await wait(holdMs - 250); await shot('bugning_ner_' + b); await wait(250); await lift(); }
      else { await page.keyboard.down('Space'); await wait(holdMs - 250); await shot('bugning_ner_' + b); await wait(250); await page.keyboard.up('Space'); }
      await wait(2300);
    }
    await shot('bugning_slut');
  } else if (spel && spel.play) {
    await spel.play(h);
  } else if (id === 'lena') {
    for (const kid of ['Leo', 'Saga', 'Ella', 'Omar']) {
      const line = await g(() => window.__game.side().active && window.__game.side().active.line);
      log('  mål: ' + line);
      await goTo(kid, 1.6);
      await shot('lena_' + kid);
      await talkThrough(kid, 0, 'lena_' + kid);
      await wait(800);
    }
  }
  else if (DRIVE[id]) await DRIVE[id]({ page, g, wait, shot, PEK, W, H, tap, press, lift, move, rectOf, tapEl, log });
  // the minigame's stars, then back to the giver and the end
  await until(() => { const s = window.__game.side(); return !s.run && !s.talk.on; }, null, 30, 'spelet klart');
  const st2 = await side();
  log('  steg: ' + JSON.stringify(st2.active) + '; minispel: ' + JSON.stringify(st2.results[id] || null));
  await goTo(giver);
  await talkThrough(giver, 0, id + '_slut');
  await until(() => !!document.querySelector('.vk-card'), null, 10, 'vykortet');
  await wait(1500);
  await realWait(950);
  await shot(id + '_vykort');
  if (PEK) await tap(W / 2, H / 2); else await page.keyboard.press('Space');
  await until(() => !window.__game.side().active, null, 10, 'uppdraget klart');
  const st3 = await side();
  check(id + ': klart med vykort', st3.done.includes(id) && st3.cards.includes(id), `kort ${st3.cards.join(',')}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  check(id + ': huvuduppdraget kvar', JSON.stringify(await g(() => { const m = window.__game.missions(); return m && [m.id, m.step]; })) === '["nodblosset",0]');
  if (spel && spel.after) await spel.after(h);
}

// the album
if (PEK) { await g(() => window.__game.sido().album()); } else await page.keyboard.press('KeyV');
await wait(700);
await shot('album');
const fin = await side();
check('tre vykort', fin.cards.length >= QUESTS.length, fin.cards.join(','));

// closed while the evening's mission is not at a calm step: the flare is lit (Nödblosset step 1, the siege)
await g(() => { const b = document.querySelector('.vk-album button'); if (b) b.click(); window.__game.setPaused && window.__game.setPaused(false); });
await page.keyboard.press('KeyP').catch(() => {});
await wait(400);
await g(() => { if (window.__game.state().paused) document.getElementById('resume').click(); });
await g(() => window.__dbg.missions._startStep(1));
await goTo('Bashqim');
const cl = await side();
check('stängt under belägringen', !cl.open && !cl.prompt && !cl.npcs.find((n) => n.name === 'Bashqim').calling, `open ${cl.open}, prompt ${cl.prompt}, target ${cl.target}`);
if (!PEK) { await page.keyboard.press('KeyE'); await wait(300); }
check('E gör inget då', !(await side()).talk.on);
await shot('stangt');
log(errors.length ? 'sidfel:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  ') : 'inga sidfel');
log(`${res.filter((r) => r.ok).length} av ${res.length}`);
log(`väggklocka ${((Date.now() - wall0) / 1000).toFixed(0)} s, ${K.realtid ? 'realtid' : 'snabbläge ' + JSON.stringify(await K.status())}`);
await browser.close();
