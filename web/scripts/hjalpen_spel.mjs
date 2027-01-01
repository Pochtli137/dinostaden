// The help line played headless (docs/hjalpen.md; Kim 2026-12-29: the side quests of Gamla stan are the main
// quest): from a new game on Stortorget through the first five in the line's order, Mormor's message, the quay
// with the ones she helped, the ferry, the pier and the farm's first morning. She walks between the five by the
// paper on the wind (the mission's own guide), shoots foam at what hunts her, and every talk and minigame is
// played with keys or fingers as sido_bilder.mjs plays them. A check per point of the brief (the number first in
// each check's name), and the side ways: the ferry before five, an old profile with five done, Försök igen after
// one done, the shortcuts, and that ?uppdrag=kvall gives the evening's five.
//   scripts/slot.sh node scripts/hjalpen_spel.mjs                      (from web/)
//   scripts/domare.sh hjalpen node scripts/hjalpen_spel.mjs           (as a judge: URL is given)
//   URL=http://127.0.0.1:5201  PEK=1 (fingers, 1180 x 820)  REALTID=1 (the wall clock: the measure of the ways)
//   DEL=linje,forsok,farja,profil,genvag,kvall (default all; forsok rides on linje)  BILDER=0  SEED=1
//   OUT=<dir> (default ../../blender/cache/hjalpen): pictures in <OUT>/<tangent|pek>/<nn>_<name>.png, the sheet blad.png
// Fast mode by default (src/tests/klocka.mjs): wait(ms) is game time. Nothing is written to the cloud (moln=0).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { DRIVE } from './sido_spel47.mjs';
import { klocka } from '../src/tests/klocka.mjs';
import { HJALP_TEXT as TEXT } from '../src/hjalp_text.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const PEK = process.env.PEK === '1';
const W = +(process.env.W || (PEK ? 1180 : 1440)), H = +(process.env.H || (PEK ? 820 : 900));
const TAG = PEK ? 'pek' : 'tangent';
const OUT = path.resolve(process.env.OUT || path.join(here, '../../blender/cache/hjalpen'), TAG);
const BASE = (process.env.URL || 'http://127.0.0.1:5201').replace(/\/$/, '');
const DEL = (process.env.DEL || 'linje,forsok,farja,profil,genvag,kvall').split(',');
const SHOTS = process.env.BILDER !== '0';
const SEED = process.env.SEED || 1;
const NAME = 'Alva';
const ORDER = Object.keys(TEXT.quests);          // the line's order (hjalp_missions.js HJALP.ORDER, checked against the page below)
const FIVE = ORDER.slice(0, 5);
const DUSK = [0, 0.15, 0.3, 0.45, 0.6, 0.75];    // HJALP.DUSK
const HUNT = ['chase', 'windup', 'charge', 'search', 'breach'];
if (SHOTS) fs.mkdirSync(OUT, { recursive: true });

const res = [];
const log = (...a) => console.log(...a);
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); return !!ok; };
const allErrors = [];
const legs = [];                                 // what she met on each way
let shotN = 0;
const sheet = [];                                // the pictures of the sheet, in order

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });

// ---------------------------------------------------------------- a page and its hands
async function session(label) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /side|sido|minigame|story|mission/i.test(m.text()))) errors.push(`${label} ${m.type()}: ${m.text().slice(0, 240)}`); });
  const g = (fn, a) => page.evaluate(fn, a);
  const K = klocka(page);
  const wait = (ms) => (K.realtid ? page.waitForTimeout(ms) : K.advance(ms / 1000));
  const realWait = (ms) => (K.realtid ? Promise.resolve() : page.waitForTimeout(ms));
  const until = async (fn, arg, s = 30, what = '') => { if (await K.until(fn, arg, s)) return true; log('  (väntade förgäves: ' + what + ')'); return false; };
  const settle = (maxS = 30) => K.settle(maxS);
  // a picture: sheet true puts it on the sheet
  const shot = async (name, onSheet = false) => {
    if (!SHOTS) return null;
    const file = path.join(OUT, `${String(shotN++).padStart(2, '0')}_${name}.png`);
    await K.shot(file);
    if (onSheet) sheet.push({ file, name });
    return file;
  };
  const noShot = async () => null;               // the minigames' own pictures are sido_bilder.mjs's
  let nextId = 1;
  const tap = async (x, y, hold = 50) => {
    const id = nextId++;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] });
    await wait(hold);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(60);
  };
  const press = async (x, y) => { const id = nextId++; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] }); return id; };
  const lift = async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const move = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: nextId - 1, radiusX: 8, radiusY: 8, force: 1 }] }); await wait(30); };
  const rectOf = (sel, i = 0) => g(([s, i]) => { const e = document.querySelectorAll(s)[i]; if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, [sel, i]);
  const tapEl = async (sel, i = 0) => { const r = await rectOf(sel, i); if (!r) return false; await tap(r.x, r.y); return true; };
  // a button of the page: a finger or the mouse
  const clickEl = (sel) => (PEK ? page.tap(sel) : page.click(sel));
  const side = () => g(() => window.__game.side());
  const story = () => g(() => window.__game.story());
  const main = () => g(() => { const m = window.__game.missions(); return m ? { id: m.id, index: m.index, step: m.step, line: m.line, result: m.result || null } : null; });
  const goalText = () => g(() => { const e = document.getElementById('goal'); return e && e.classList.contains('on') ? e.textContent : ''; });
  // every event since the last call (hooks.js events() empties the log), kept here
  const events = [];
  const drain = async () => { const e = await g(() => window.__game.events().filter((x) => x.src !== 'audio')); events.push(...e); return e; };

  // in front of a person: teleport there (the island streams), face them
  const goTo = async (name, d = 2.2) => {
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
  };
  // talk: E (or a tap on the triangle), every line on with Space (or a tap), the answer `pick` each time
  const talkThrough = async (name, pick = 0, label = name) => {
    const st = await side();
    check(`${label}: prompt över ${name}`, st.target === name && st.prompt, `target ${st.target}, öppet ${st.open}, dinosaurier ${(await g(() => window.__game.state().dinos.length))}`);
    if (PEK) { if (st.mark) await tap(st.mark.x, st.mark.y); else await tap(W / 2, H / 2); } else await page.keyboard.press('KeyE');
    await until(() => window.__game.side().talk.on, null, 5, 'samtalet med ' + name);
    await wait(1200);
    let lines = 0;
    for (let i = 0; i < 240; i++) {
      const t = (await side()).talk;
      if (!t.on) break;
      if (!t.line) { await wait(150); continue; }
      if (!t.full) { await wait(400); continue; }
      if (t.choices) { if (PEK) await tapEl('.talk .choice', pick); else await page.keyboard.press('Digit' + (pick + 1)); }
      else if (PEK) await tap(W / 2, H * 0.4); else await page.keyboard.press('Space');
      lines++;
      await wait(500);
    }
    return lines;
  };
  // a moment of the story skipped as a player can: any key or a tap, after 0.35 s on the wall clock
  const skipStory = async () => {
    await page.waitForTimeout(450);
    if (PEK) await tap(W * 0.5, H * 0.4); else await page.keyboard.press('Space');
    for (let i = 0; i < 80; i++) { if (!(await story()).active) return true; await wait(170); }
    return false;
  };
  const load = async (query) => {
    await page.goto(BASE + '/' + query);
    await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase !== 'loading', null, { timeout: 240000 });
  };
  // the title with the profiles on: a new profile (name and hero), or Nytt spel / Fortsätt on one that is there
  const title = () => page.waitForFunction(() => window.__game.state().phase === 'title' && window.__game.saves.state().enabled && !document.getElementById('menu').hidden, null, { timeout: 240000 });
  const close = async () => { allErrors.push(...errors); await ctx.close(); };
  return { label, ctx, page, cdp, errors, g, K, wait, realWait, until, settle, shot, noShot, tap, press, lift, move, rectOf, tapEl, clickEl, side, story, main, goalText, events, drain, goTo, talkThrough, skipStory, load, title, close };
}

// the bot's hands in the page: one decision along the paper's way, and what was seen since the way began
const install = (S) => S.g(() => {
  const fresh = () => ({ seen: new Set(), chased: new Set(), minD: 1e9, maxNear: 0, maxAlive: 0, n: 0 });
  window.__hj = fresh();
  window.__hjNew = () => { window.__hj = fresh(); window.__hjTo = null; };
  window.__hjTick = (stopR, to) => {
    const G = window.__game, M = window.__dbg.missions, h = window.__dbg.hero, D = window.__dbg.dinos, o = window.__hj, dir = window.__dbg.director;
    let hunters = 0, alive = 0, onScreen = null;
    for (const d of D) {
      if (d.dead) continue;
      alive++; o.seen.add(d.id);
      const dd = Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z);
      if (dd < o.minD) o.minD = dd;
      if (d.state === 'chase' || d.state === 'windup' || d.state === 'charge') o.chased.add(d.id);
      if (['chase', 'windup', 'charge', 'search', 'breach'].includes(d.state)) hunters++;
      if (!onScreen && dd < 28 && G.onScreen(d.id)) onScreen = { id: d.id, type: d.type, d: +dd.toFixed(1), state: d.state };
    }
    o.maxNear = Math.max(o.maxNear, dir.near || 0); o.maxAlive = Math.max(o.maxAlive, dir.alive || 0); o.n++;
    // down the paper's way; `to` (a point) when the way is not the mission's (never used for the five)
    const gd = M.guide, a = gd && gd.ready ? gd.ahead(h.pos.x, h.pos.z, 9) : null;
    const left = a ? a.left : (to ? Math.hypot(to[0] - h.pos.x, to[1] - h.pos.z) : null);
    // (a new point for the bot when she is nearly at the last one, not every look: each one is a new field)
    const cur = window.__hjTo, dCur = cur ? Math.hypot(cur[0] - h.pos.x, cur[1] - h.pos.z) : 0;
    const want = a && a.left > stopR ? [a.x, a.z] : (!a && to && left > stopR ? to : null);
    if (!want) { window.__hjTo = null; G.auto(null); }
    else if (!cur || dCur < 4.5 || dCur > 16 || !G.autoState()) { window.__hjTo = want; G.auto([want], { sprint: false }); }
    return { left, x: h.pos.x, z: h.pos.z, hunters, alive, onScreen, phase: window.__dbg.G.phase, t: window.__dbg.G.t, ready: !!(gd && gd.ready) };
  };
  window.__hjSum = () => { const o = window.__hj; return { seen: o.seen.size, chased: o.chased.size, minD: o.minD > 1e8 ? null : +o.minD.toFixed(1), maxNear: o.maxNear, maxAlive: o.maxAlive, samples: o.n }; };
});

// One way on foot, by the paper: until `stopR` m are left of it (or the phase leaves play). What she met is
// written down in `legs`. each(r, i): a look every half second (pictures on the way); true from it ends the way.
async function walk(S, name, { stopR = 5, maxS = 300, each = null } = {}) {
  const { g, wait } = S;
  await g(() => { window.__hjNew(); window.__game.fight(true); });
  const a0 = await g(() => window.__dbg.director.state().arrivals.length);
  await S.drain();
  let last = null, len = 0, still = 0, t0 = null, t1 = null, why = 'tiden ute', stuck = false;
  for (let i = 0; i < maxS * 2; i++) {
    const r = await g((stopR) => window.__hjTick(stopR), stopR);
    if (t0 == null) t0 = r.t;
    t1 = r.t;
    if (last) { const d = Math.hypot(r.x - last.x, r.z - last.z); if (d < 30) len += d; still = d < 0.05 && !r.hunters && r.ready ? still + 1 : 0; }
    last = r;
    if (r.phase !== 'play') { why = 'fasen ' + r.phase; break; }
    if (r.ready && r.left != null && r.left <= stopR) { why = 'framme'; break; }
    if (each && await each(r, i)) { why = 'avbruten'; break; }
    if (still > 24) { why = 'fastnade'; stuck = true; break; }      // 12 s on the spot with nothing hunting her
    await wait(500);
  }
  await g(() => window.__game.auto(null));
  const ev = await S.drain();
  const sum = await g(() => window.__hjSum());
  const a1 = await g(() => window.__dbg.director.state().arrivals);
  const arrivals = a1.length >= a0 ? a1.slice(a0) : a1;
  const leg = { name, s: +(t1 - t0).toFixed(0), m: +len.toFixed(0), arrivals: arrivals.length, came: arrivals.reduce((n, a) => n + (a.n || 1), 0), kinds: [...new Set(arrivals.map((a) => a.type))].join('+') || '-',
    seen: sum.seen, chased: sum.chased, minD: sum.minD, maxNear: sum.maxNear, maxAlive: sum.maxAlive, bites: ev.filter((e) => e.name === 'hero_hit').length, wait: 0, why, stuck };
  legs.push(leg);
  log(`  vägen ${name}: ${leg.s} s, ${leg.m} m, ${leg.arrivals} ankomster (${leg.came} djur: ${leg.kinds}), ${leg.seen} sedda, ${leg.chased} jagade, närmast ${leg.minD ?? '-'} m, ${leg.bites} bett, ${why}`);
  return leg;
}
// At the giver: the quests are closed while something hunts within 40 m (sido/index.js). She shoots; how long until it opens.
async function waitOpen(S, leg, maxS = 60) {
  const { g, wait } = S;
  let w = 0;
  while (w < maxS) {
    const st = await S.side();
    if (st.open) break;
    await g(() => window.__hjTick(1e9));
    await wait(500); w += 0.5;
  }
  if (leg) leg.wait = w;
  await g(() => { window.__game.fight(false); window.__game.auto(null); });
  const open = (await S.side()).open;
  if (!open) { log(`  sidouppdragen stängda efter ${maxS} s (jakt inom 40 m): djuren tas bort så att spelet kan gå vidare`); await g(() => window.__game.clearDinos()); await wait(300); }
  return open;
}

// One side quest from its giver to its postcard, and what the giver says about who is next. n: its place in the five.
async function playQuest(S, id, n, { handover = true, pic = false } = {}) {
  const { g, page, wait, realWait, until, shot } = S;
  const giver = await g((id) => { const q = window.__game.sido().quests.find((q) => q.id === id); return q && q.giver.name; }, id);
  log(`\n== ${id} (${giver})`);
  const spel = fs.existsSync(path.join(here, 'sido_spel', id + '.mjs')) ? await import('./sido_spel/' + id + '.mjs') : null;
  const far = await S.side();
  check(`3 ${id}: triangeln över ${giver} när hon kommer`, (far.npcs.find((x) => x.name === giver) || {}).marker, `öppet ${far.open}`);
  await S.goTo(giver);
  // a hunt that came within 40 m while she took the last steps closes the quests again (sido/index.js): she shoots
  // until they open, as on the way; the seconds are added to the way's wait at the giver
  const lg = legs[legs.length - 1];
  for (let k = 0; k < 3; k++) {
    const s0 = await S.side();
    if (s0.open && s0.target === giver && s0.prompt) break;
    const w = { wait: 0 };
    await g(() => window.__game.fight(true));
    const open = await waitOpen(S, w, 60);
    if (lg) { lg.wait += w.wait; lg.closedAgain = (lg.closedAgain || 0) + 1; }
    log(`  ${id}: stängt framför ${giver} (jakt inom 40 m), hon sköt i ${w.wait} s${open ? '' : ' och djuren togs bort'}`);
    await S.goTo(giver);
  }
  if (pic) await shot(id + '_framme');
  await S.talkThrough(giver, 0, id);
  const st = await S.side();
  check(`${id}: antaget`, st.active && st.active.id === id, JSON.stringify(st.active));
  check(`2 ${id}: inga dinosaurier inne i sidouppdraget`, (await g(() => window.__game.state().dinos.length)) === 0);
  const h = { g, page, cdp: S.cdp, PEK, W, H, tap: S.tap, tapEl: S.tapEl, rectOf: S.rectOf, press: S.press, lift: S.lift, move: S.move, wait, shot: S.noShot, until, log, check, side: S.side, goTo: S.goTo, talkThrough: S.talkThrough, settle: S.settle };
  try {
    if (spel && spel.play) await spel.play(h);
    else if (DRIVE[id]) await DRIVE[id](h);
  } catch (e) {
    // what the game stood in when the player's hands failed
    const dump = await g(() => { const S = window.__game.sido(), r = S.run, G = r && r.game; return { phase: window.__dbg.G.phase, active: window.__game.side().active, run: r ? { state: r.state, group: !!(G && G.group), done: G && G.done, k: G && G.k } : null, main: window.__game.missions().id, story: window.__game.story().id, dinos: window.__game.state().dinos.length, events: window.__game.events().filter((x) => x.src !== 'audio').slice(-14).map((x) => `${x.type}:${x.name}${x.id ? ':' + x.id : ''}`) }; }).catch((x) => String(x));
    // (the shared players read the game once more after its last frame: a game played to its end is not a fall)
    const played = dump && typeof dump === 'object' && (!dump.run || dump.run.state === 'done');
    if (!played) { log(`  ${id}: spelarens händer föll: ${String(e.message).split('\n')[0]}\n  läget: ${JSON.stringify(dump)}`); throw e; }
  }
  await until(() => { const s = window.__game.side(); return !s.run && !s.talk.on; }, null, 40, 'spelet klart');
  await S.goTo(giver);
  await S.talkThrough(giver, 0, id + '_slut');
  await until(() => !!document.querySelector('.vk-card'), null, 12, 'vykortet');
  await wait(1500);
  await realWait(950);
  if (PEK) await S.tap(W / 2, H / 2); else await page.keyboard.press('Space');
  // (the postcard fades for 0.4 s on the wall clock before the giver speaks: that long here too, also in fast mode)
  await page.waitForTimeout(650);
  // the handover: the one she helped says who needs help next, in the talk (no new thing on the screen)
  const next = FIVE[n + 1] || null;
  let said = null, heard = null;
  for (let i = 0; i < 60; i++) {
    const s = await S.side();
    if (!s.active) break;
    const t = s.talk;
    if (t.on && t.voice) heard = t.voice;
    if (t.on && t.line && t.full) {
      said = { who: t.who, text: t.line, voice: t.voice };
      if (pic) await shot('overlamning_efter_' + id, true);
      if (PEK) await S.tap(W / 2, H * 0.4); else await page.keyboard.press('Space');
      await wait(400);
      continue;
    }
    await wait(250);
  }
  await until(() => !window.__game.side().active, null, 15, 'uppdraget klart');
  const ev = await S.drain();
  const ho = ev.find((e) => e.type === 'side' && e.name === 'handover' && e.id === id) || null;
  const st3 = await S.side();
  check(`${id}: klart med vykort`, st3.done.includes(id) && st3.cards.includes(id), `klara ${st3.done.join(',')}`);
  if (handover) {
    const want = next ? TEXT.quests[next].say : null;
    check(`3 ${id}: ${giver} säger vem som behöver hjälp härnäst`, said && said.who === giver && said.text === want, said ? `${said.who}: "${said.text}"` : 'ingen rad');
    check(`3 ${id}: överlämningen nämner nästa vid namn`, ho && ho.named && ho.next === next, JSON.stringify(ho));
    // a child who does not read: the line is spoken from a file. The game finds it by speaker and line in the voices'
    // manifest (voices.js); in fast mode the sound itself seldom has time to start, so the file is asked for here.
    const vf = said ? await g(async ([who, text]) => {
      const m = await (await fetch('/assets/audio/voices/manifest.json')).json(), e = m.lines[who + '|' + text];
      if (!e) return { entry: false };
      const r = await fetch('/assets/audio/voices/' + e.file, { method: 'HEAD' });
      return { entry: true, file: e.file, dur: e.dur, status: r.status };
    }, [said.who, said.text]) : null;
    check(`3 ${id}: överlämningen har en röstfil`, vf && vf.entry && vf.status === 200, `${JSON.stringify(vf)}; spelad av ljudmotorn i den här körningen: ${heard ? heard.file + (heard.web ? ' (webbläsarens röst)' : '') : 'nej'}`);
  } else {
    check(`5 ${id}: ingen överlämning när mormor ska skriva`, !said && !ho, said ? `${said.who}: "${said.text}"` : '');
  }
  return { giver, said, ho };
}

// where the line points: the goal line, the paper's goal against a person (or a point), the paper itself
// (the goal line fades to a new text over 0.4 s on the wall clock, state.js setGoalLine: that long first, also in fast mode)
const lead = async (S, who) => { await S.page.waitForTimeout(520); return S.g((who) => {
  const M = window.__dbg.missions, S = window.__game.sido(), h = window.__dbg.hero;
  const n = typeof who === 'string' ? S.npc(who) : null, at = n ? n.pos : who ? { x: who[0], z: who[1] } : null;
  const gl = M.guide && M.guide.goal;
  const a = M.guide && M.guide.ready ? M.guide.ahead(h.pos.x, h.pos.z, 8) : null;
  const tr = window.__game.beacons().find((b) => b.kind === 'trail') || null;
  const e = document.getElementById('goal');
  // how far off her heading the paper's first ten metres lie (degrees)
  const a10 = M.guide && M.guide.ready ? M.guide.ahead(h.pos.x, h.pos.z, 10) : null;
  const hd = ((h.heading * 180 / Math.PI) % 360 + 360) % 360, to = a10 ? ((Math.atan2(a10.x - h.pos.x, -(a10.z - h.pos.z)) * 180 / Math.PI) + 360) % 360 : null;
  const off = to == null ? null : Math.round(Math.abs(((to - hd + 540) % 360) - 180));
  return { id: M.mission && M.mission.id, line: M.line, shown: e && e.classList.contains('on') ? e.textContent || '' : '', goalD: gl && at ? +Math.hypot(gl.x - at.x, gl.z - at.z).toFixed(1) : null, left: a ? +a.left.toFixed(0) : null, off,
    trail: tr ? { on: tr.on, live: tr.live } : null, kinds: window.__game.beacons().map((b) => b.kind), dusk: window.__game.dusk().goal, list: M.list.map((m) => m.id), sideOpen: !!(M.mission && M.mission.sideOpen) };
}, who); };
const guideReady = (S) => S.until(() => { const M = window.__dbg.missions; return !!(M.guide && M.guide.ready); }, null, 15, 'spåret räknat');

// ================================================================ 1: the line, from a new game to the farm's first morning
async function linje() {
  log('\n######## Linjen: nytt spel, de fem första, mormors sms, kajen, färjan, bryggan, gårdens morgon');
  const S = await session('linje');
  const { g, page, K, wait, until, shot } = S;
  await S.load(`?seed=${SEED}&debug=1&profil=1&moln=0&berattelse=1&farjetid=12`);
  await S.title();
  await page.fill('#name-in', NAME);
  await S.clickEl('.pick[data-hero=tjej]');
  await page.waitForFunction(() => { const s = window.__game.story(); return (s && s.active) || window.__game.state().phase === 'play'; }, null, { timeout: 120000 });
  await K.take();
  const wall0 = Date.now();

  // ---- 1: the beginning
  let st = await S.story();
  check('1 introt spelas på Stortorget vid nytt spel', st.active && st.id === 'intro' && st.line === 'hjalpen', `berättelsen ${st.id}, tråden ${st.line}`);
  await until(() => { const s = window.__game.story(); return !s.active || (s.popAt != null && s.t > s.popAt + 0.7); }, null, 15, 'sms:et på telefonen');
  st = await S.story();
  check('1 mormors sms nämner prästen', st.text === TEXT.sms.intro(NAME), `"${st.text}"`);
  await shot('intro_sms', true);
  await until(() => !window.__game.story().active, null, 40, 'introt slut');
  st = await S.story();
  const evs = st.events.map((e) => e.name);
  check('1 vrålet och glassen som förut', evs.includes('roar') && evs.includes('ice_drop'), evs.join(','));
  await until(() => window.__game.state().phase === 'play', null, 15, 'spelet');
  await until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
  await install(S);
  await g(() => window.__game.immortal(true));
  await guideReady(S);
  await wait(3500);
  let L = await lead(S, 'Prästen');
  check('1 listan är hjälpen och färjan', L.list.join(',') === 'hjalpen,farjan' && L.id === 'hjalpen', L.list.join(','));
  check('1 inget nödbloss', !L.kinds.some((k) => /flare|bloss/.test(k)), L.kinds.join(','));
  check('1 målraden pekar på prästen', L.line === TEXT.quests.stolar.goal && L.shown.includes(TEXT.quests.stolar.goal), `"${L.line}" / visad "${L.shown}"`);
  check('1 pappersspåret blåser till prästen', L.goalD != null && L.goalD < 3 && L.trail && L.trail.on, `spårets mål ${L.goalD} m från prästen, ${L.left} m kvar, spåret ${JSON.stringify(L.trail)}; spårets första tio meter ligger ${L.off} grader från hennes riktning efter introt`);
  check('4 huvudordningen i spelet är den i texterna', (await g(async () => { try { return (await import('/src/hjalp_missions.js')).HJALP.ORDER.join(','); } catch { return null; } })) === ORDER.join(','), ORDER.join(','));
  check('8 dagen vid noll klara', L.dusk === DUSK[0], `kvällen ${L.dusk}`);
  await shot('malrad_spar_mot_prasten', true);

  // ---- the five, on foot between them
  let dinoShot = false;
  let trailShot = false;
  const lookForDino = async (r, i) => {
    if (!trailShot && i === 5) { trailShot = true; await shot('sparet_mot_prasten', true); }
    if (!dinoShot && r.onScreen) { dinoShot = true; await shot('dinosaurie_pa_vagen', true); log(`  i bild på vägen: ${JSON.stringify(r.onScreen)}`); }
    return false;
  };
  let from = 'Stortorget';
  for (let n = 0; n < FIVE.length; n++) {
    const id = FIVE[n];
    const giver = await g((id) => window.__game.sido().quests.find((q) => q.id === id).giver.name, id);
    await guideReady(S);
    const leg = await walk(S, `${from} -> ${giver}`, { each: lookForDino });
    check(`2 vägen till ${giver}: hon kom fram längs spåret`, leg.why === 'framme', leg.why);
    const open = await waitOpen(S, leg);
    check(`2 ${id}: sidouppdraget öppnar inom en minut efter att hon kommit fram`, open, `väntade ${leg.wait} s`);
    if (leg.stuck) await S.goTo(giver);
    await playQuest(S, id, n, { handover: n < FIVE.length - 1, pic: n === 0 });
    from = giver;
    if (n < FIVE.length - 1) {
      // ---- 3: the next one is named: the goal line, the paper, and the evening comes on
      const nx = FIVE[n + 1];
      const nxGiver = await g((id) => window.__game.sido().quests.find((q) => q.id === id).giver.name, nx);
      await guideReady(S);
      L = await lead(S, nxGiver);
      check(`3 efter ${id}: målraden säger ${nxGiver}`, L.line === TEXT.quests[nx].goal && L.shown.includes(TEXT.quests[nx].goal), `"${L.line}" / visad "${L.shown}"`);
      check(`3 efter ${id}: spåret blåser till ${nxGiver}`, L.goalD != null && L.goalD < 3, `spårets mål ${L.goalD} m från ${nxGiver}, ${L.left} m kvar`);
      check(`8 efter ${n + 1} klara: kvällen ${DUSK[n + 1]}`, L.dusk === DUSK[n + 1], `kvällen ${L.dusk}`);
      // ---- 9: Försök igen after the first one: she begins in front of the one she helped, and it stays done
      if (n === 0 && DEL.includes('forsok')) await forsok(S, giver, nx);
    }
  }
  const five = legs.filter((l) => l.name.includes('->'));
  const tot = (k) => five.reduce((s, l) => s + (l[k] || 0), 0);
  check('2 dinosaurier kommer på vägarna mellan de fem första (noll är fel)', tot('arrivals') > 0 && tot('seen') > 0, `${tot('arrivals')} ankomster, ${tot('came')} djur, ${tot('seen')} sedda, ${tot('chased')} jagade, ${tot('bites')} bett på ${tot('s')} s och ${tot('m')} m`);
  check('2 hon blir jagad på vägarna (noll är fel)', tot('chased') > 0, `${tot('chased')} jagade`);
  // (the cap is the game's own, director.js DIR.CAP_NEAR: 24 since Kim 2027-01-02, 6 before; ?dinos=fa gives the 6)
  const cap = await g(() => window.__dbg.director.state().cap);
  check(`2 taket nära henne håller: högst ${cap.near} inom 120 m`, Math.max(...five.map((l) => l.maxNear)) <= cap.near, `mest ${Math.max(...five.map((l) => l.maxNear))} nära`);
  // A measure, not a check: the director's own count of the island is every animal not dead or removed, also one that
  // runs away after a dart and one a spawn zone woke. Its cap (DIR.CAP_TOTAL) holds back its own arrivals; the zones go by the near
  // cap (game/animals.js), and on the way after Försök igen the count has been 9. None of that is this line's code.
  log(`mätt 2 på ön i regissörens räkning: mest ${Math.max(...five.map((l) => l.maxAlive))} (${five.map((l) => l.maxAlive).join(', ')} per väg); taket för regissörens ankomster är ${cap.total}`);

  // ---- 5: Mormor writes after five
  check('5 mormors sms kommer efter fem klara', await until(() => { const s = window.__game.story(); return s.active && s.id === 'sms5'; }, null, 20, 'sms5'), JSON.stringify(await S.main()));
  await until(() => { const s = window.__game.story(); return !s.active || (s.popAt != null && s.t > s.popAt + 0.7); }, null, 15, 'sms:et på telefonen');
  st = await S.story();
  check('5 sms:et säger att hon kan komma', st.text === TEXT.sms.kom(NAME), `"${st.text}"`);
  await shot('sms_efter_fem', true);
  await until(() => !window.__game.story().active, null, 40, 'sms:et slut');
  await until(() => window.__game.state().phase === 'play', null, 10, 'spelet');
  await guideReady(S);
  await wait(1500);
  const gang = await g(() => { const P = window.__dbg.missions.P; return [P.gangway.x, P.gangway.z]; });
  L = await lead(S, gang);
  check('5 målraden: ta färjan från Slussen till mormor', L.id === 'farjan' && L.line === TEXT.ferry && L.shown.includes(TEXT.ferry), `${L.id}: "${L.line}" / visad "${L.shown}"`);
  check('5 spåret blåser till landgången', L.goalD != null && L.goalD < 3, `spårets mål ${L.goalD} m från landgången, ${L.left} m kvar`);
  check('8 kvällen efter fem klara', L.dusk === DUSK[5], `kvällen ${L.dusk}`);
  check('7 färjan har uppdragets båt vid Slussen efter sms:et', L.kinds.includes('boat'), L.kinds.join(','));

  // the other side quests can still be taken: in front of the next one in the order, the prompt is there
  {
    const nx = ORDER[5], who = await g((id) => window.__game.sido().quests.find((q) => q.id === id).giver.name, nx);
    await S.goTo(who);
    await waitOpen(S, null, 30);
    const s5 = await S.side();
    check('5 övriga sidouppdrag går fortfarande att ta efter sms:et', L.sideOpen && s5.target === who && s5.prompt, `hos ${who}: target ${s5.target}, prompt ${s5.prompt}, öppet ${s5.open}`);
    from = who;
    await guideReady(S);
  }
  // ---- 6: the quay
  let farShot = false;
  // (to: how squarely each one faces her, 1 straight at her and -1 the back to her; waves: the gestures so far)
  const quay = () => g(() => { const S = window.__game.sido(), P = window.__dbg.missions.P, h = window.__dbg.hero; return (S.quay || []).map((n) => { const dx = h.pos.x - n.pos.x, dz = h.pos.z - n.pos.z, l = Math.hypot(dx, dz) || 1; return { name: n.name, clip: n.cur, visible: n.model.visible, d: +Math.hypot(n.pos.x - P.gangway.x, n.pos.z - P.gangway.z).toFixed(1), walk: !!n.walk, to: +((Math.sin(n.heading) * dx - Math.cos(n.heading) * dz) / l).toFixed(2), waves: n.byeN || 0, bye: S.bye }; }); });
  const toQuay = await walk(S, `${from} -> kajen`, { stopR: 2, maxS: 400, each: async (r) => { await lookForDino(r, -1); if (!farShot && r.left != null && r.left < 45) { farShot = true; await shot('kajen_pa_hall', true); } return false; } });
  check('6 hon kom ner till kajen längs spåret', /fasen|framme/.test(toQuay.why), toQuay.why);
  check('6 kajscenen börjar när hon kommer ner till landgången', await until(() => { const h = window.__game.harbour(); return !!(h && h.active); }, null, 20, 'kajscenen'), JSON.stringify(await S.main()));
  let q = await quay();
  check('6 de fem hon hjälpt står på kajen, vända mot henne', q.length === 5 && q.every((x) => x.visible && !x.walk && x.d < 40 && x.to > 0.7), q.map((x) => `${x.name} ${x.clip} ${x.d} m mot ${x.to}`).join(', '));
  const phases = new Set();
  let kaj = null, shots = 0, wonShown = false;
  const at = [1.5, 6.5, 12, 18, 24, 30];
  for (let i = 0; i < 400; i++) {
    const r = await g(() => ({ hb: window.__game.harbour(), phase: window.__dbg.G.phase, region: window.__game.region().id, story: window.__game.story(), won: !document.getElementById('won').hidden }));
    phases.add(r.phase); wonShown = wonShown || r.won;
    if (r.story.active && r.story.id === 'kaj' && r.story.text) kaj = r.story.text;
    if (r.hb && r.hb.active && shots < at.length && r.hb.t >= at[shots]) { await shot(`kajen_${shots + 1}_${Math.round(r.hb.t)}s`, true); shots++; }
    if (r.phase === 'ferry' || r.region !== 'gamla_stan') break;
    await wait(500);
    if (!K.realtid) await page.waitForTimeout(10);
  }
  check('6 telefonen på kajen: mormor står på bryggan och väntar', kaj === TEXT.sms.kaj(NAME), `"${kaj}"`);
  q = await quay();
  const hb = await g(() => window.__game.harbour());
  check('6 hon går ombord, de hjälpta står kvar på kajen', [...phases].includes('ferry') || (await g(() => window.__game.region().id)) !== 'gamla_stan', `faser ${[...phases].join(',')}; kajen ${q.map((x) => x.name).join(',')}; kajscenens händelser ${hb ? hb.events.map((e) => e.name || e).join(',') : ''}`);
  await shot('ombord_kajen_bakom', true);
  // aboard: they turn after her and wave, each in turn, while the ferry lies alongside and leaves
  let deck = [], waved = new Set(), turned = 0;
  for (let i = 0; i < 16; i++) {
    await wait(500);
    if (!K.realtid) await page.waitForTimeout(10);
    if ((await g(() => window.__game.region().id)) !== 'gamla_stan') break;
    deck = await quay();
    for (const x of deck) if (x.clip === 'wave') waved.add(x.name);
    turned = Math.max(turned, deck.filter((x) => x.to > 0.5).length);
    if (i === 5) await shot('fran_dack_kajen', true);
  }
  check('6 från däck: de hjälpta vänder sig efter henne och vinkar, var och en', deck.length === 5 && waved.size === 5 && turned === 5 && deck.every((x) => x.bye === 'go' && x.waves > 0), deck.map((x) => `${x.name} mot ${x.to} vinkat ${x.waves}`).join(', ') + `; sedda vinka ${waved.size}, vända mot henne som mest ${turned}`);
  // across, the pier, the farm's first morning
  const lines = [];
  let pierOn = false;
  for (let i = 0; i < 600; i++) {
    await wait(pierOn ? 250 : 500);
    if (!K.realtid) await page.waitForTimeout(pierOn ? 450 : 20);
    const r = await g(() => ({ phase: window.__dbg.G.phase, region: window.__game.region(), story: window.__game.story(), goal: (() => { const e = document.getElementById('goal'); return e && e.classList.contains('on') ? e.textContent : ''; })(), won: !document.getElementById('won').hidden }));
    phases.add(r.phase); wonShown = wonShown || r.won;
    pierOn = r.story.active && r.story.id === 'brygga';
    if (pierOn && /^Mormor:/.test(r.goal) && lines[lines.length - 1] !== r.goal) { lines.push(r.goal); if (lines.length === 2) await shot('bryggan', true); }
    if (r.region.id === 'skeppsholmen' && r.region.phase === 'play' && !r.story.active) break;
  }
  check('6 ingen slutskärm', !wonShown && !phases.has('won') && !phases.has('dead'), `faser ${[...phases].join(',')}`);
  check('6 bryggan: mormors tre repliker', lines.join(' | ') === [TEXT.brygga[0](NAME), TEXT.brygga[1](NAME, 5), TEXT.brygga[2](NAME)].join(' | '), lines.join(' | '));
  await S.settle(40);
  await wait(1000);
  const farm = await g(() => ({ m: window.__game.missions(), region: window.__game.region().id, dusk: window.__game.dusk().goal, story: window.__game.story().seen }));
  check('6 gårdens första morgon', farm.region === 'skeppsholmen' && farm.m && farm.m.id === 'gard_agg' && farm.m.step === 0, `${farm.region}: ${farm.m && farm.m.id} steg ${farm.m && farm.m.step}, kvällen ${farm.dusk}`);
  await shot('gardens_morgon', true);
  // ---- 11: what the profile holds
  const p = (await g(() => window.__game.saves.flush())).current;
  check('11 profilen: fem sidouppdrag klara, berättelsens stunder sedda, Skeppsholmen öppen', FIVE.every((id) => p.side.done[id]) && ['intro', 'sms5', 'kaj', 'brygga'].every((id) => p.story && p.story[id]) && !!(p.areas && p.areas.skeppsholmen), `side ${Object.keys(p.side.done).join(',')}; story ${Object.keys(p.story || {}).join(',')}; areas ${JSON.stringify(p.areas)}`);
  // ---- 7: back in Gamla stan the prompts go on
  log('\n== tillbaka i Gamla stan');
  log('  färjan tillbaka: ' + JSON.stringify(await g(() => window.__game.ferry('gamla_stan'))));
  for (let i = 0; i < 400; i++) { await wait(500); if (!K.realtid) await page.waitForTimeout(20); const r = await g(() => window.__game.region()); if (r.id === 'gamla_stan' && r.phase === 'play') break; }
  await until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
  await S.settle(40);
  await guideReady(S);
  await wait(2000);
  const nx = ORDER[5], nxGiver = await g((id) => window.__game.sido().quests.find((q) => q.id === id).giver.name, nx);
  L = await lead(S, nxGiver);
  check('7 tillbaka i Gamla stan: uppmaningarna fortsätter med nästa i ordningen', L.id === 'hjalpen' && L.line === TEXT.quests[nx].goal && L.goalD != null && L.goalD < 3, `${L.id}: "${L.line}", spårets mål ${L.goalD} m från ${nxGiver}`);
  st = await S.story();
  check('7 inget sms och ingen kajscen en gång till', !st.active && !(await g(() => window.__game.harbour().active)), `berättelsen ${st.id}`);
  log(`\nlinjen: ${((Date.now() - wall0) / 1000).toFixed(0)} s på väggklockan, ${JSON.stringify(await K.status())}`);
  await S.close();
}

// ---- 9 and 10 (inside the line, after the first one is done)
async function forsok(S, giver, nx) {
  const { g, page, wait, until } = S;
  log('\n== Försök igen efter ett klart');
  // away from the priest first, then she dies (the game's own damage)
  await walk(S, `bort från ${giver} (före Försök igen)`, { stopR: 5, maxS: 12 });
  await g(() => { window.__game.fight(false); window.__game.auto(null); window.__game.immortal(false); window.__game.hurt(1000); });
  check('9 hon dör (spelets egen skada)', await until(() => window.__game.state().phase === 'dead', null, 10, 'död'), '');
  await wait(2500);
  await page.waitForTimeout(200);
  await S.clickEl('#retry');
  await until(() => window.__game.state().phase === 'play', null, 10, 'Försök igen');
  await g(() => window.__game.immortal(true));
  await S.settle(30);
  await wait(800);
  const r = await g((giver) => { const S = window.__game.sido(), n = S.npc(giver), h = window.__dbg.hero, m = window.__game.missions(); return { d: +Math.hypot(h.pos.x - n.pos.x, h.pos.z - n.pos.z).toFixed(2), done: S.state().done, id: m.id, line: m.line, health: h.health }; }, giver);
  check('9 Försök igen börjar framför den hon senast hjälpte', r.d < 4, `${r.d} m från ${giver}`);
  check('9 ett klart sidouppdrag förblir klart', r.done.includes(FIVE[0]) && r.id === 'hjalpen' && r.line === TEXT.quests[nx].goal, `klara ${r.done.join(',')}; "${r.line}"`);
  await S.drain();
}

// ================================================================ 2: the ferry before five
async function farja() {
  log('\n######## Färjan före fem klara');
  const S = await session('farja');
  const { g, page, K, wait, until } = S;
  await S.load(`?seed=${SEED}&debug=1&hjalte=tjej&berattelse=1&farjetid=12&namn=${NAME}&shortcut=hjalp2`);
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 120000 });
  await K.take();
  await until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
  await g(() => window.__game.immortal(true));
  let st = await S.side();
  check('13 genvägen hjalp2: ett klart, hon står framför nästa', st.done.join(',') === FIVE[0] && (await S.main()).line === TEXT.quests[FIVE[1]].goal, `klara ${st.done.join(',')}; "${(await S.main()).line}"`);
  log('  färjan: ' + JSON.stringify(await g(() => window.__game.ferry('skeppsholmen'))));
  const lines = [];
  let seenStory = new Set(), pierOn = false;
  for (let i = 0; i < 600; i++) {
    await wait(pierOn ? 250 : 500);
    if (!K.realtid) await page.waitForTimeout(pierOn ? 450 : 20);
    const r = await g(() => ({ region: window.__game.region(), story: window.__game.story(), goal: (() => { const e = document.getElementById('goal'); return e && e.classList.contains('on') ? e.textContent : ''; })(), hb: window.__game.harbour() }));
    if (r.story.active) seenStory.add(r.story.id);
    pierOn = r.story.active && r.story.id === 'brygga';
    if (pierOn && /^Mormor:/.test(r.goal) && lines[lines.length - 1] !== r.goal) lines.push(r.goal);
    if (r.region.id === 'skeppsholmen' && r.region.phase === 'play' && !r.story.active) break;
  }
  check('7 färjan före fem: bryggan som förut, med de justerade replikerna', lines.join(' | ') === [TEXT.brygga[0](NAME), TEXT.brygga[1](NAME, 1), TEXT.brygga[2](NAME)].join(' | '), lines.join(' | '));
  check('7 färjan före fem: inget sms och ingen kajscen', !seenStory.has('sms5') && !seenStory.has('kaj'), [...seenStory].join(','));
  const farm = await g(() => ({ m: window.__game.missions(), region: window.__game.region().id }));
  check('7 färjan före fem: gårdens dag börjar', farm.region === 'skeppsholmen' && farm.m && farm.m.id === 'gard_agg', `${farm.region}: ${farm.m && farm.m.id}`);
  log('  färjan tillbaka: ' + JSON.stringify(await g(() => window.__game.ferry('gamla_stan'))));
  for (let i = 0; i < 400; i++) { await wait(500); if (!K.realtid) await page.waitForTimeout(20); const r = await g(() => window.__game.region()); if (r.id === 'gamla_stan' && r.phase === 'play') break; }
  await until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
  await wait(1500);
  st = await S.side();
  let m = await S.main();
  check('7 tillbaka: det klara är kvar och uppmaningen pekar på nästa', st.done.includes(FIVE[0]) && m.id === 'hjalpen' && m.line === TEXT.quests[FIVE[1]].goal, `klara ${st.done.join(',')}; ${m.id}: "${m.line}"`);
  // four more done now (as if she had played them): five done, but she has been across
  await g((ids) => { const S = window.__game.sido(); for (const id of ids) S.doneNow.add(id); }, FIVE.slice(1));
  await wait(4000);
  const sy = await S.story();
  m = await S.main();
  check('7 fem klara efter överfarten: inget sms i efterhand, uppmaningarna fortsätter', !sy.active && !sy.seen.includes('sms5') && m.id === 'hjalpen' && m.line === TEXT.quests[ORDER[5]].goal, `berättelsen ${sy.active ? sy.id : 'tyst'}, sedda ${sy.seen.join(',')}; ${m.id}: "${m.line}"`);
  // all twelve done: the line points at the ferry
  await g((ids) => { const S = window.__game.sido(); for (const id of ids) S.doneNow.add(id); }, ORDER);
  await wait(2000);
  m = await S.main();
  check('7 alla tolv klara: målraden pekar på färjan', m.id === 'hjalpen' && m.line === TEXT.ferry, `${m.id}: "${m.line}"`);
  await S.close();
}

// ================================================================ 3: an old profile with five done
async function profil() {
  log('\n######## En sparad profil med fem klara (spelad före den nya berättelsen)');
  const S = await session('profil');
  const { g, page, K, wait, until } = S;
  // made in the evening's five, as an old profile was: a jump to its third mission, five side quests done
  await S.load(`?seed=${SEED}&debug=1&profil=1&moln=0&uppdrag=kvall`);
  await S.title();
  await page.fill('#name-in', NAME);
  await S.clickEl('.pick[data-hero=tjej]');
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 120000 });
  const before = await g(async (ids) => {
    window.__game.mission(2); window.__game.step(10);
    for (const id of ids) window.__game.saves.sideDone(id, 3);
    return (await window.__game.saves.flush()).current;
  }, FIVE);
  check('11 den gamla profilen: tredje uppdraget, fem sidouppdrag, aldrig över, inget sms', before.checkpoint.index === 2 && FIVE.every((id) => before.side.done[id]) && !(before.story && before.story.sms5) && !(before.areas && before.areas.skeppsholmen), JSON.stringify({ cp: before.checkpoint, side: Object.keys(before.side.done), story: before.story, areas: before.areas }));
  // the same profile in the new game
  await S.load(`?seed=${SEED}&debug=1&profil=1&moln=0&berattelse=1`);
  await S.title();
  const who = await page.textContent('#who');
  check('11 titeln: har hjälpt fem av tolv', who.includes(TEXT.title(5, ORDER.length)), who);
  await S.clickEl('[data-act=continue]');
  await page.waitForFunction(() => { const s = window.__game.story(); return (s && s.active) || window.__game.state().phase === 'play'; }, null, { timeout: 120000 });
  await K.take();
  check('11 mormors sms kommer när spelet startar (inget intro)', await until(() => { const s = window.__game.story(); return s.active && s.id === 'sms5'; }, null, 30, 'sms5'), JSON.stringify(await S.story()));
  await until(() => !window.__game.story().active, null, 40, 'sms:et slut');
  await until(() => window.__game.state().phase === 'play', null, 10, 'spelet');
  await wait(1500);
  const m = await S.main();
  check('11 sedan: ta färjan från Slussen till mormor', m.id === 'farjan' && m.line === TEXT.ferry, `${m.id}: "${m.line}"`);
  const after = (await g(() => window.__game.saves.flush())).current;
  // save.js progressOf: the areas, won, the number completed, best, the stars
  check('11 profilens framsteg har inte sjunkit', after.completed.length >= before.completed.length && (after.best || 0) >= (before.best || 0) && after.stars.length >= before.stars.length && Object.keys(after.side.done).length === 5, JSON.stringify({ completed: [before.completed, after.completed], best: [before.best, after.best], cp: after.checkpoint }));
  // Försök igen there: by the one she helped last (the profile's latest), not on Stortorget's start
  await g(() => { window.__game.immortal(false); window.__game.hurt(1000); });
  await until(() => window.__game.state().phase === 'dead', null, 10, 'död');
  await wait(2500);
  await S.clickEl('#retry');
  await until(() => window.__game.state().phase === 'play', null, 10, 'Försök igen');
  await S.settle(30);
  await wait(800);
  const r = await g((ids) => { const S = window.__game.sido(), h = window.__dbg.hero, m = window.__game.missions(); const d = ids.map((id) => { const n = S.npc(S.quests.find((q) => q.id === id).giver.name); return n.onQuay ? null : Math.hypot(h.pos.x - n.pos.x, h.pos.z - n.pos.z); }); return { id: m.id, d, onQuay: (S.quay || []).length }; }, FIVE);
  check('9 Försök igen i färjans uppdrag: uppdraget står kvar', r.id === 'farjan', JSON.stringify(r));
  await S.close();
}

// ================================================================ 4: the shortcuts
async function genvag() {
  log('\n######## Genvägarna');
  for (const [name, test] of [
    ['hjalp3', async (S) => {
      const st = await S.side(), m = await S.main();
      const d = await S.g((id) => { const S = window.__game.sido(), n = S.npc(S.quests.find((q) => q.id === id).giver.name), h = window.__dbg.hero; return Math.hypot(h.pos.x - n.pos.x, h.pos.z - n.pos.z); }, FIVE[2]);
      check('13 hjalp3: två klara, målraden på den tredje, hon står framför den', st.done.join(',') === FIVE.slice(0, 2).join(',') && m.line === TEXT.quests[FIVE[2]].goal && d < 5, `klara ${st.done.join(',')}; "${m.line}"; ${d.toFixed(1)} m`);
    }],
    ['hjalpsms', async (S) => {
      check('13 hjalpsms: fem klara, mormors sms kommer direkt', await S.until(() => { const s = window.__game.story(); return s.active && s.id === 'sms5'; }, null, 30, 'sms5'), `klara ${(await S.side()).done.join(',')}`);
    }],
    ['hjalpkaj', async (S) => {
      await S.wait(2500);
      const m = await S.main();
      const q = await S.g(() => (window.__game.sido().quay || []).map((n) => `${n.name} ${n.cur}`));
      check('13 hjalpkaj: färjans uppdrag, de fem redan på kajen', m.id === 'farjan' && q.length === 5, `${m.id}; ${q.join(', ')}`);
      await S.shot('genvag_hjalpkaj');
    }],
  ]) {
    const S = await session(name);
    await S.load(`?seed=${SEED}&debug=1&hjalte=tjej&berattelse=1&namn=${NAME}&shortcut=${name}`);
    await S.page.waitForFunction(() => { const s = window.__game.story(); return (s && s.active) || window.__game.state().phase === 'play'; }, null, { timeout: 120000 });
    await S.K.take();
    await S.until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
    await S.wait(500);
    await test(S);
    await S.close();
  }
}

// ================================================================ 5: the evening's five behind the switch
async function kvall() {
  log('\n######## ?uppdrag=kvall, ?uppdrag=0 och genvägen uppdrag3');
  for (const [q, test] of [
    ['', async (S) => {
      const at = () => S.g(() => { const M = window.__dbg.missions, h = window.__dbg.hero, b = M.P.brunnen; const a = M.guide && M.guide.ready ? M.guide.ahead(h.pos.x, h.pos.z, 10) : null;
        const hd = ((h.heading * 180 / Math.PI) % 360 + 360) % 360, to = a ? ((Math.atan2(a.x - h.pos.x, -(a.z - h.pos.z)) * 180 / Math.PI) + 360) % 360 : null;
        return { id: M.mission.id, d: +Math.hypot(h.pos.x - b.x, h.pos.z - b.z).toFixed(1), off: to == null ? null : Math.round(Math.abs(((to - hd + 540) % 360) - 180)), left: a ? Math.round(a.left) : null }; });
      await guideReady(S);
      let r = await at();
      check('1 utan introt börjar hon också på Stortorget, vänd längs spåret', r.id === 'hjalpen' && r.d < 9 && r.off != null && r.off < 50, JSON.stringify(r));
      await S.g(() => { window.__game.hurt(1000); });
      await S.until(() => window.__game.state().phase === 'dead', null, 10, 'död');
      await S.wait(2500);
      await S.page.waitForTimeout(200);
      await S.clickEl('#retry');
      await S.until(() => window.__game.state().phase === 'play', null, 10, 'Försök igen');
      await S.settle(30);
      await guideReady(S);
      r = await at();
      check('9 Försök igen innan någon är hjälpt börjar på Stortorget', r.id === 'hjalpen' && r.d < 9, JSON.stringify(r));
    }],
    ['&uppdrag=kvall', async (S) => {
      const r = await S.g(() => ({ list: window.__dbg.missions.list.map((m) => m.id), m: window.__game.missions(), line: window.__game.story().line }));
      check('12 ?uppdrag=kvall: kvällens fem, Nödblosset först, den gamla berättelsens tråd', r.list.join(',') === 'nodblosset,pharmarium,radion,kallaren,baten' && r.m.id === 'nodblosset' && r.line === 'kvall', `${r.list.join(',')}; ${r.m.id}; tråden ${r.line}`);
    }],
    ['&shortcut=uppdrag3', async (S) => {
      const r = await S.g(() => ({ list: window.__dbg.missions.list.map((m) => m.id), m: window.__game.missions() }));
      check('12 genvägen uppdrag3: kvällens tredje uppdrag', r.list.length === 5 && r.m.id === 'radion', `${r.list.join(',')}; ${r.m.id}`);
    }],
    ['&uppdrag=0', async (S) => {
      const r = await S.g(() => ({ missions: window.__game.state().missions, side: !!window.__game.side() }));
      check('12 ?uppdrag=0: inga uppdrag, som förut', r.missions === false, JSON.stringify(r));
    }],
  ]) {
    const S = await session('kvall' + q);
    await S.load(`?seed=${SEED}&debug=1&hjalte=tjej${q}`);
    await S.page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 120000 });
    await S.K.take();
    await S.wait(500);
    await test(S);
    await S.close();
  }
}

// ---------------------------------------------------------------- the sheet: the pictures on one page
async function blad() {
  if (!SHOTS || !sheet.length) return;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const cols = 4, cw = Math.floor(W / cols), ch = Math.round(cw * H / W);
  const cells = sheet.map((s) => `<figure><img src="data:image/png;base64,${fs.readFileSync(s.file).toString('base64')}"><figcaption>${s.name}</figcaption></figure>`).join('');
  // (the caption under the picture: the goal line is in the picture's lower left corner)
  await page.setContent(`<style>body{margin:0;background:#111;color:#eee;font:12px/1.2 sans-serif;display:grid;grid-template-columns:repeat(${cols},${cw}px)}figure{margin:0}img{width:${cw}px;height:${ch}px;display:block}figcaption{padding:3px 4px 6px}</style>${cells}`);
  const file = path.join(OUT, 'blad.png');
  await page.screenshot({ path: file, fullPage: true });
  await ctx.close();
  log(`bladet: ${file} (${sheet.length} bilder)`);
}

// ================================================================
const PARTS = { linje, farja, profil, genvag, kvall };
for (const name of ['linje', 'farja', 'profil', 'genvag', 'kvall']) {
  if (!DEL.includes(name)) continue;
  try { await PARTS[name](); } catch (e) { check(`${name}: delen gick till slut`, false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
}
await blad().catch((e) => log('bladet: ' + e.message));
await browser.close();

if (legs.length) {
  log('\nVägarna (speltid, ' + (process.env.REALTID === '1' ? 'realtid' : 'snabbläge') + '):');
  log('  väg | s | m | ankomster | djur | sedda | jagade | närmast m | bett | väntan vid givaren s | stängt igen framför givaren | mest nära | mest på ön | slut');
  for (const l of legs) log(`  ${l.name} | ${l.s} | ${l.m} | ${l.arrivals} | ${l.came} (${l.kinds}) | ${l.seen} | ${l.chased} | ${l.minD ?? '-'} | ${l.bites} | ${l.wait} | ${l.closedAgain || 0} | ${l.maxNear} | ${l.maxAlive} | ${l.why}`);
}
log(allErrors.length ? '\nsidfel: ' + allErrors.slice(0, 12).join('\n  ') : '\ninga sidfel');
const bad = res.filter((r) => !r.ok);
log(`\n${res.length - bad.length} av ${res.length}`);
if (bad.length) log('föll: ' + bad.map((r) => r.name).join('; '));
process.exit(bad.length || allErrors.length ? 1 : 0);
