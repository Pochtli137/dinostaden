// The game played with fingers only, headless in iPad size: real touch events
// through CDP (Input.dispatchTouchEvent, several fingers at once), pictures for
// an agent to look at, and what happened printed. Not a test suite: it plays
// and reports (game/touch.js, docs/pek.md).
//   scripts/slot.sh node scripts/pek_bilder.mjs                  (from web/)
//   URL=http://127.0.0.1:5198  W=1180 H=820  DEL=titel,uppdrag,knappar,dod,gard
// Pictures: blender/cache/pek/<W>x<H>_<name>.png
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/pek');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5198';
const W = +(process.env.W || 1180), H = +(process.env.H || 820);
const DEL = (process.env.DEL || 'titel,uppdrag,knappar,dod,gard').split(',');
const MAXT = +(process.env.MAX || 420);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
let shotN = 0;
const shot = async (name) => { const f = path.join(OUT, `${W}x${H}_${String(shotN++).padStart(2, '0')}_${name}.png`); await page.screenshot({ path: f }); return f; };
const step = (n = 1) => g((n) => { window.__game.step(n); }, n);
const settle = async (maxS = 40) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await step(1); } return false; };

// ---------------------------------------------------------------- fingers
const fingers = new Map();   // id -> { x, y }
let nextId = 1;
const pts = () => [...fingers.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 }));
async function down(x, y) { const id = nextId++; fingers.set(id, { x, y }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); return id; }
async function move(id, x, y) { fingers.set(id, { x, y }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); }
async function up(id) { fingers.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts() }); }
async function tap(x, y) { const id = await down(x, y); await page.waitForTimeout(40); await up(id); await page.waitForTimeout(60); }
const rectOf = (sel) => g((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, sel);
async function tapEl(sel) { const r = await rectOf(sel); if (!r) return false; await tap(r.x, r.y); return true; }
const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };

// (uppdrag=kvall since 2026-12-29: the part 'uppdrag' walks the evening's first mission with the fingers)
await page.goto(BASE + '/?seed=1&debug=1&uppdrag=kvall&profil=1&moln=0&farja=1&farjetid=12');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 120000 });
await page.waitForTimeout(800);
const env = await g(() => ({ coarse: matchMedia('(pointer: coarse)').matches, touchPoints: navigator.maxTouchPoints, touch: window.__game.touch() }));
log('miljö', JSON.stringify(env));

// ---------------------------------------------------------------- the title, the name, a hero
{
  await shot('titel');
  const how = await g(() => document.querySelector('#title .how').textContent);
  check('titelns rad talar om fingrar', /Tryck|Skriv/.test(how), how);
  const nameShown = await g(() => !document.getElementById('name-in').hidden);
  if (nameShown) {
    await tapEl('#name-in');
    const focused = await g(() => document.activeElement && document.activeElement.id);
    check('namnfältet tar fingret', focused === 'name-in', String(focused));
    await page.keyboard.insertText('Ella');
    await shot('titel_namn');
  }
  await tapEl('.pick[data-hero="tjej"]');
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 30000 }).catch(() => {});
  const st = await g(() => ({ phase: window.__game.state().phase, kind: window.__game.state().hero.kind, profile: window.__game.saves.state() }));
  check('tryck på Tjej startar', st.phase === 'play', JSON.stringify({ phase: st.phase, kind: st.kind, profil: st.profile && st.profile.current ? st.profile.current.name : null }));
  await settle();
  await step(2);
  const ts = await g(() => window.__game.touch());
  check('pekkontrollerna syns i spelet', ts.on && ts.shown && ts.fire && ts.crouch && ts.pause && !ts.door, JSON.stringify(ts));
  const keysRow = await g(() => [...document.querySelectorAll('#keys span:not(#goal)')].filter((e) => e.offsetParent).length);
  check('tangentraden dold', keysRow === 0, keysRow + ' synliga');
  await shot('spel_start');
}

// ---------------------------------------------------------------- the stick, the look, the turn
const stickHome = async () => ({ x: 20 + 96 + 30, y: H - 18 - 96 - 20 });
async function holdStick(id, base, relDeg, m) {
  const r = relDeg * Math.PI / 180, R = 64 * m;
  await move(id, base.x + Math.sin(r) * R, base.y - Math.cos(r) * R);
}
if (DEL.includes('knappar')) {
  await g(() => { window.__game.immortal(true); window.__game.quiet(true); window.__game.clearDinos(); });
  const s0 = await g(() => window.__game.state());
  // forward, a little out: she goes (jog); far out: she runs
  const base = await stickHome();
  const f = await down(base.x, base.y);
  await holdStick(f, base, 0, 0.5); await step(40);
  const sp1 = await g(() => window.__game.state().hero.speed);
  await holdStick(f, base, 0, 1); await step(40);
  const sp2 = await g(() => window.__game.state().hero.speed);
  await shot('spring');
  check('spaken: lite ut går, långt ut springer', sp1 > 3 && sp2 > sp1 + 1, `fart ${sp1} och ${sp2} m/s`);
  // held to the right: she turns right off the camera
  const h0 = await g(() => window.__game.state().hero.heading);
  await holdStick(f, base, 90, 0.7); await step(30);
  const h1 = await g(() => window.__game.state().hero.heading);
  check('spaken åt höger svänger åt höger', wrap(h1 - h0) > 40 && wrap(h1 - h0) < 140, `kursen ${wrap(h1 - h0).toFixed(0)} grader på 0,5 s`);
  // pulled back: she turns round
  await holdStick(f, base, 0, 0.7); await step(60);
  const h2 = await g(() => window.__game.state().hero.heading);
  await holdStick(f, base, 180, 0.7); await step(30);
  const h3 = await g(() => window.__game.state().hero.heading);
  await step(30);
  const h4 = await g(() => window.__game.state().hero.heading);
  check('spaken bakåt vänder henne', Math.abs(wrap(h3 - h2)) > 150 && Math.abs(wrap(h4 - h3)) < 30, `${wrap(h3 - h2).toFixed(0)} grader, sedan ${wrap(h4 - h3).toFixed(0)} medan spaken hålls kvar`);
  await up(f); await step(30);
  // the look: a drag on the right half turns the camera; standing still,
  // past 75 deg she turns with it
  const c0 = await g(() => window.__game.state().camHeading);
  const l = await down(W * 0.72, H * 0.45);
  for (let i = 1; i <= 10; i++) { await move(l, W * 0.72 - 4 + i * 30, H * 0.45); await step(1); }
  const c1 = await g(() => window.__game.state().camHeading);
  for (let i = 1; i <= 10; i++) { await move(l, W * 0.72 + 296 - i * 50, H * 0.45); await step(1); }
  const c2 = await g(() => window.__game.state().camHeading);
  await up(l); await step(10);
  check('dra till höger tittar åt höger', wrap(c1 - c0) > 50, `${wrap(c1 - c0).toFixed(0)} grader för 300 px`);
  check('dra förbi gränsen vrider runt', wrap(c1 - c2) > 120, `${wrap(c1 - c2).toFixed(0)} grader för 500 px tillbaka`);
  await shot('titta');
  // crouch
  await tapEl('#t-crouch'); await step(10);
  const cr = await g(() => window.__game.hide().crouch);
  await shot('huka');
  await tapEl('#t-crouch'); await step(10);
  const cr2 = await g(() => window.__game.hide().crouch);
  check('Huka hukar och reser', cr === true && cr2 === false);
  // the door: only at a door
  // the street 1 m outside the nearest doorway, facing it (dorr.mjs's geometry: mid is the doorway, door 1.5 m out)
  const door = await g(() => { const h = window.__dbg.hero; let best = null, bd = 1e9; for (const it of window.__game.interiors()) { if (!it.door || !it.mid) continue; const d = Math.hypot(it.door[0] - h.pos.x, it.door[1] - h.pos.z); if (d < bd) { bd = d; best = it; } } return best ? { x: best.mid[0] - (best.mid[0] - best.door[0]) / 1.5 * 1.0, z: best.mid[1] - (best.mid[1] - best.door[1]) / 1.5 * 1.0, h: best.heading, id: best.id } : null; });
  if (door) {
    await g((d) => window.__game.teleport(d.x, d.z, d.h), door);
    await settle(); await step(5);
    const t1 = await g(() => window.__game.touch());
    await shot('dorr_knapp');
    await tapEl('#t-door'); await step(10);
    const shut = await g(() => (window.__game.state().doors || {}).closed);
    const t2 = await g(() => window.__game.touch());
    await shot('dorr_stangd');
    await tapEl('#t-door'); await step(10);
    check('Dörr syns vid dörren och stänger den', !!t1.door && t1.doorLabel === 'Stäng' && t2.doorLabel === 'Öppna', JSON.stringify({ label: t1.doorLabel, after: t2.doorLabel, closed: shut }));
    await g(() => window.__game.teleport(window.__dbg.hero.pos.x + 30, window.__dbg.hero.pos.z, 0));
  }
  // a key in the goal line: left out of the text, its button glows
  const was = await g(() => document.getElementById('goal').textContent);
  await g(async () => { const st = await import('/src/game/state.js'); st.setGoalLine('Göm dig i höet och var tyst (C)'); });
  await page.waitForTimeout(700); await step(2);
  const cue = await g(() => ({ text: document.getElementById('goal').textContent, cue: document.getElementById('t-crouch').classList.contains('cue') }));
  await shot('rad_med_tangent');
  check('(C) i raden blir en glödande Huka', cue.cue && !/\(C\)/.test(cue.text), JSON.stringify(cue));
  await g(async (w) => { const st = await import('/src/game/state.js'); st.setGoalLine(w); }, was);
  // pause
  await tapEl('#t-pause'); await step(2);
  const p1 = await g(() => window.__game.state().paused);
  await shot('paus');
  await tapEl('#resume'); await step(2);
  const p2 = await g(() => window.__game.state().paused);
  check('paus och Fortsätt med fingret', p1 && !p2);
  // standing up
  await page.setViewportSize({ width: H, height: W }); await page.waitForTimeout(300); await step(2);
  const rot = await g(() => ({ t: window.__game.touch(), paused: window.__game.state().paused }));
  await shot('staende');
  await page.setViewportSize({ width: W, height: H }); await page.waitForTimeout(300);
  const rot2 = await g(() => window.__game.touch());
  check('stående: vrid-rutan och paus', rot.t.rotate && rot.paused && !rot2.rotate);
  await tapEl('#resume'); await step(2);
  await g(() => window.__game.quiet(false));
}

// ---------------------------------------------------------------- mission 1 with the fingers only
if (DEL.includes('uppdrag')) {
  await g(() => { window.__game.immortal(true); window.__game.mission(0); window.__game.step(10); });
  await settle();
  // the page's helpers: the next point toward the goal along the nav grid
  await g(async () => {
    const { BITS } = await import('/src/nav.js');
    const M = window.__dbg.missions, nav = () => window.__dbg.level.nav;
    let fk = null, fld = null, fT = -9;
    window.__pek = {
      goal() { const s = M.mission && M.mission.steps[M.si]; if (!s) return null; if (s.type === 'reach' || s.type === 'pickup') { const a = s.at(M.P); return [a.x, a.z]; } return null; },
      want() {
        const gl = this.goal(), h = window.__dbg.hero;
        if (!gl) return null;
        const d = Math.hypot(gl[0] - h.pos.x, gl[1] - h.pos.z);
        const key = gl.map(Math.round).join(',');
        const n = nav();
        if (key !== fk || window.__game.state().t - fT > 3) { const k = n.nearestOk(gl[0], gl[1], BITS.hero, 4); fld = k >= 0 ? n.field(BITS.hero, k) : null; fk = key; fT = window.__game.state().t; }
        const st = fld ? n.steer(fld, BITS.hero, h.pos.x, h.pos.z) : null;
        const p = st || { x: gl[0], z: gl[1] };
        return { deg: Math.atan2(p.x - h.pos.x, -(p.z - h.pos.z)) * 180 / Math.PI, d };
      },
      // the nearest dinosaur hunting her within 16 m, as a heading
      threat() {
        const h = window.__dbg.hero; let best = null, bd = 16;
        for (const d of window.__dbg.dinos) { if (d.dead || !d.model.visible) continue; const hunting = d.state === 'chase' || d.state === 'windup' || d.state === 'charge' || d.attackT >= 0; const dd = Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z); if (hunting && dd < bd) { bd = dd; best = d; } }
        return best ? { deg: Math.atan2(best.pos.x - h.pos.x, -(best.pos.z - h.pos.z)) * 180 / Math.PI, d: bd, id: best.id } : null;
      },
    };
  });
  const base = await stickHome();
  const fire = await rectOf('#t-fire');
  let stick = null, fireF = null, fx = 0, t = 0, lastShot = -99, lastLine = '';
  const cnt = { shots: 0, scared: 0, turns: 0 };
  const m0 = await g(() => window.__game.missions());
  log('uppdrag 1:', m0.id, '|', m0.line);
  while (t < MAXT) {
    const s = await g(() => ({ st: window.__game.state(), m: window.__game.missions(), w: window.__pek.want(), th: window.__pek.threat() }));
    if (s.m.index !== 0 || s.m.result) { log('uppdrag 1 slut', JSON.stringify({ index: s.m.index, result: s.m.result, t })); break; }
    if (s.m.line !== lastLine) { lastLine = s.m.line; log(`  ${t.toFixed(0)} s  steg ${s.m.step}: ${s.m.line}`); await shot(`u1_steg${s.m.step}`); }
    const cam = s.st.camHeading;
    if (s.th) {
      // a hunter: let go of the stick, the fire button's finger drags the view onto it and fires
      if (stick) { await up(stick); stick = null; }
      if (!fireF) { fireF = await down(fire.x, fire.y); fx = fire.x; }
      const err = wrap(s.th.deg - cam);
      const dx = Math.max(-60, Math.min(60, err * Math.PI / 180 / 0.0045));
      fx += dx; await move(fireF, fx, fire.y);
      if (t - lastShot > 6) { lastShot = t; await shot('u1_skjut'); }
    } else {
      if (fireF) { await up(fireF); fireF = null; }
      if (s.w && s.w.d > 1.5) {
        if (!stick) stick = await down(base.x, base.y);
        const rel = wrap(s.w.deg - cam);
        await holdStick(stick, base, rel, s.w.d > 12 ? 1 : 0.6);
      } else if (stick) { await up(stick); stick = null; }
    }
    await step(6); t += 0.1;
  }
  if (stick) await up(stick);
  if (fireF) await up(fireF);
  const ev = await g(() => { const e = window.__game.events(); const c = {}; for (const x of e) if (['shot', 'foam_hit', 'dino_scared_off', 'quick_turn', 'touch_crouch', 'touch_door'].includes(x.name)) c[x.name] = (c[x.name] || 0) + 1; return c; });
  const m1 = await g(() => window.__game.missions());
  check('uppdrag 1 klarat med bara fingrar', m1.index > 0 || m1.result === 'won', `${t.toFixed(0)} s, ${JSON.stringify(ev)}, nu: ${m1.id} ${m1.line}`);
  await shot('u1_klart');
}

// ---------------------------------------------------------------- dead: Försök igen by finger
if (DEL.includes('dod')) {
  await g(async () => { window.__game.immortal(false); const r = await import('/src/game/round.js'); r.damageHero(9999, null); });
  await step(200);
  const ph = await g(() => window.__game.state().phase);
  await shot('dod');
  const shown = await g(() => window.__game.touch().shown);
  await tapEl('#retry');
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 20000 }).catch(() => {});
  await step(5);
  const ph2 = await g(() => ({ phase: window.__game.state().phase, touch: window.__game.touch().shown }));
  check('död: Försök igen med fingret', ph === 'dead' && !shown && ph2.phase === 'play' && ph2.touch, JSON.stringify({ ph, shown, ...ph2 }));
  await g(() => window.__game.immortal(true));
}

// ---------------------------------------------------------------- the farm: across, a minigame by finger
if (DEL.includes('gard')) {
  await settle();
  log('färjan', await g(() => window.__game.ferry('skeppsholmen')));
  let onFerry = null;
  for (let i = 0; i < 400; i++) {
    await step(30);
    const r = await g(() => ({ r: window.__game.region(), t: window.__game.touch() }));
    if (r.r.phase === 'ferry' && !onFerry) { onFerry = r.t; await step(120); await shot('farjan'); }
    if (r.r.id === 'skeppsholmen' && r.r.phase === 'play') break;
  }
  check('på färjan: bara titta', onFerry && onFerry.shown && !onFerry.fire, JSON.stringify(onFerry));
  await settle();
  await step(10);
  const tf = await g(() => window.__game.touch());
  check('på gården: ingen skjutknapp', tf.shown && !tf.fire, JSON.stringify(tf));
  await shot('gard');
  // mission 2 on the farm: milking. Walk to Mormor with the stick, the game starts, press by finger.
  await g(() => window.__game.mission(1)); await settle(); await step(10);
  const meet = await g(() => { const s = window.__dbg.missions.mission.steps[0]; const p = s.at(window.__dbg.missions.P); return [p.x, p.z]; });
  await g(([x, z]) => { const h = window.__dbg.hero; const hd = Math.atan2(x - h.pos.x, -(z - h.pos.z)) * 180 / Math.PI; window.__game.teleport(x - Math.sin(hd * Math.PI / 180) * 7, z + Math.cos(hd * Math.PI / 180) * 7, (hd + 360) % 360); }, meet);
  await settle();
  await g(async () => { const { BITS } = await import('/src/nav.js'); window.__BITS = BITS; });
  const base = await stickHome();
  let stick = await down(base.x, base.y), phase = 'play';
  for (let i = 0; i < 400; i++) {
    const s = await g(([x, z]) => { const h = window.__dbg.hero; return { ph: window.__game.state().phase, cam: window.__game.state().camHeading, deg: Math.atan2(x - h.pos.x, -(z - h.pos.z)) * 180 / Math.PI, d: Math.hypot(x - h.pos.x, z - h.pos.z) }; }, meet);
    phase = s.ph;
    if (s.ph === 'minigame') break;
    await holdStick(stick, base, wrap(s.deg - s.cam), s.d > 2 ? 0.6 : 0.3);
    await step(6);
  }
  await up(stick);
  check('gick fram till Mormor med spaken, minispelet börjar', phase === 'minigame', phase);
  for (let i = 0; i < 120; i++) { const ok = await g(() => !!(window.__dbg.farm.run && window.__dbg.farm.run.game && window.__dbg.farm.run.state === 'play')); if (ok) break; await page.waitForTimeout(250); await step(1); }
  await step(30);
  const tm = await g(() => window.__game.touch());
  check('pekkontrollerna kliver undan för minispelet', !tm.shown, JSON.stringify(tm));
  await shot('mjolka_start');
  // the beats: press the side whose ring closes, by finger on its round button
  const btns = await g(() => [...document.querySelectorAll('.mg-btn')].map((b) => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  let pressed = 0, pics = 0;
  for (let i = 0; i < 60 * 60; i++) {
    const s = await g(() => { const r = window.__dbg.farm.run; if (!r || !r.game) return null; const gm = r.game; const b = gm.beats ? gm.beats.find((x) => x.q == null && !x._pek) : null; return { st: r.state, ph: gm.phase, mt: gm.mt, next: b ? { t: b.t, side: b.side } : null }; });
    if (!s || s.st !== 'play') break;
    if (s.next && s.mt >= s.next.t - 0.02 && btns.length >= 2) {
      await g(() => { const gm = window.__dbg.farm.run.game; const b = gm.beats.find((x) => x.q == null && !x._pek); if (b) b._pek = true; });
      const b = btns[s.next.side ? 1 : 0];
      const id = await down(b.x, b.y); await step(1); await up(id);
      pressed++;
      if (pressed === 6 && pics++ === 0) await shot('mjolka_mitt');
    } else await step(1);
  }
  const mg = await g(() => { const r = window.__dbg.farm.run; return r ? { state: r.state, result: r.result, game: r.game && r.game.state ? r.game.state() : null } : null; });
  await shot('mjolka_slut');
  // the stars stay 3.1 s of real time (kit.js Hud.result, setTimeout), whatever step() does: wait for them too
  for (let i = 0; i < 400; i++) { await step(6); await page.waitForTimeout(20); if (await g(() => window.__game.state().phase === 'play')) break; }
  await step(10);
  const after = await g(() => ({ m: window.__game.missions(), t: window.__game.touch(), farm: window.__game.farm() }));
  check('mjölkning med fingret', mg && mg.game && mg.game.hits >= 8, JSON.stringify({ pressed, ...mg && mg.game, result: mg && mg.result && mg.result.stars }));
  check('pekkontrollerna tillbaka efter minispelet', after.t.shown, JSON.stringify({ step: after.m.step, line: after.m.line }));
  await shot('efter_mjolka');
}

log(res.filter((r) => r.ok).length + ' av ' + res.length + ' ok');
log(errors.length ? 'sidfel: ' + errors.slice(0, 5).join(' | ') : 'inga sidfel');
await browser.close();
