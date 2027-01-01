// The story's five moments (story.js, docs/berattelse.md) played headless and
// photographed for an agent to look at: the intro on Stortorget, Mormor's
// message after Pharmarium (in the school), her answer after Radion, the
// last look at the phone at the quay and Mormor on the pier on Skeppsholmen.
// Not a test suite: it plays, takes pictures and prints what happened.
//   scripts/slot.sh node scripts/berattelse_bilder.mjs            (from web/)
//   URL=http://127.0.0.1:5205  W=1180 H=820 DPR=2  DEL=intro,sms,kaj,brygga  NAMN=Alva
// Pictures: blender/cache/berattelse/<W>x<H>/<nn>_<name>.png
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.URL || 'http://127.0.0.1:5205';
const W = +(process.env.W || 1440), H = +(process.env.H || 900), DPR = +(process.env.DPR || 1);
const DEL = (process.env.DEL || 'intro,sms,kaj,brygga').split(',');
const NAMN = process.env.NAMN || 'Alva';
const OUT = path.resolve(here, '../../blender/cache/berattelse', `${W}x${H}`);
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: DPR > 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
let n = 0;
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `${String(n++).padStart(2, '0')}_${name}.png`) }); };
const step = (k = 1) => g((k) => { window.__game.step(k); }, k);
const settle = async (maxS = 30) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await step(0); } return false; };
const st = () => g(() => window.__game.story());
// step the game to story time t (s) of the moment playing
const toT = async (t) => { for (let i = 0; i < 2000; i++) { const s = await st(); if (!s.active || s.t >= t) return s; await step(Math.max(1, Math.min(30, Math.round((t - s.t) * 60)))); } return st(); };

// (the evening's story, behind ?uppdrag=kvall since 2026-12-29; the help line's moments: scripts/hjalpen_spel.mjs)
await page.goto(BASE + '/?seed=1&debug=1&uppdrag=kvall&berattelse=1&profil=1&moln=0&farjetid=12');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 120000 });
await page.waitForTimeout(1500);

// a new profile by name, the girl; Enter starts the game, and with it the intro
await page.fill('#name-in', NAMN);
await page.press('#name-in', 'Enter');
await page.waitForFunction(() => window.__game.story() && window.__game.story().active, null, { timeout: 20000 });
await step(1);
await settle(40);
log('berättelsen', JSON.stringify(await st()).slice(0, 200));

if (DEL.includes('intro')) {
  for (const [t, name] of [[0.3, 'intro_vid'], [1.3, 'intro_surr'], [2.9, 'intro_upp'], [4.2, 'intro_las'], [7.0, 'intro_las2'], [8.6, 'intro_vral'], [9.3, 'intro_glassen'], [10.2, 'intro_ut']]) {
    const s = await toT(t);
    if (!s.active) break;
    await settle(5);
    await shot(name);
  }
  await toT(99);
  await step(60);
  await shot('nodblosset');
  const s = await g(() => ({ phase: window.__game.state().phase, m: window.__game.missions(), story: window.__game.story() }));
  log('efter introt', s.phase, s.m.id, s.m.line, JSON.stringify(s.story.events.map((e) => e.name)));
}

if (!DEL.includes('intro')) { await g(() => window.__game.storySkip()); await toT(99); await step(10); }

if (DEL.includes('sms')) {
  // in the school's front room, as after Pharmarium
  await g(() => { window.__game.immortal(true); window.__game.mission(2); });
  await step(30); await settle(20);
  await g(() => window.__game.storyPlay('sms1'));
  for (const [t, name] of [[0.4, 'sms1_surr'], [1.6, 'sms1_upp'], [3.0, 'sms1_las'], [7.4, 'sms1_ner']]) { const s = await toT(t); if (!s.active) break; await shot(name); }
  await toT(99); await step(10);
  // by the radio, as after Radion
  await g(() => { const P = window.__dbg.missions.P; window.__game.teleport(P.radio.x - 1.2, P.radio.z, 90); });
  await step(20); await settle(20);
  await g(() => window.__game.storyPlay('sms2'));
  for (const [t, name] of [[1.2, 'sms2_upp'], [2.4, 'sms2_skriver'], [4.3, 'sms2_skriver2'], [5.8, 'sms2_skickat'], [6.6, 'sms2_levererat']]) { const s = await toT(t); if (!s.active) break; await shot(name); }
  await toT(99); await step(10);
}

if (DEL.includes('kaj') || DEL.includes('brygga')) {
  // Båten: on the quay with the people, straight to the quiet (the escort's end)
  await g(() => { window.__game.immortal(true); window.__game.mission(4); });
  await step(20);
  await g(() => {
    const M = window.__dbg.missions, P = M.P;
    window.__game.teleport(P.gangway.x - P.berth.nx * 2.5, P.gangway.z - P.berth.nz * 2.5, 0);
    (M.flags.party || []).forEach((p, i) => p.place(P.gangway.x - P.berth.nx * (4 + (i % 3)), P.gangway.z - P.berth.nz * (4 + (i % 3)) + (Math.floor(i / 3) - 1) * 1.2, 0));
  });
  await step(10); await settle(20);
  await g(() => { const M = window.__dbg.missions; M._startStep(1); });
  // the harbour's own clock until the phone, then the story's
  for (let i = 0; i < 40 && !(await st()).active; i++) await step(15);
  if (DEL.includes('kaj')) {
    for (const [t, name] of [[0.6, 'kaj_surr'], [1.8, 'kaj_upp'], [3.5, 'kaj_las'], [7.0, 'kaj_ner']]) { const s = await toT(t); if (!s.active) break; await shot(name); }
  }
  await toT(99);
  await step(60 * 4); await shot('kaj_efter');
}

if (DEL.includes('brygga')) {
  // the quiet goes on: alongside, aboard, the ferry across (farjetid=12) and Mormor on the pier
  let phase = '';
  for (let i = 0; i < 200 && phase !== 'ferry'; i++) { await step(30); phase = (await g(() => window.__game.state().phase)); }
  log('färjan', phase);
  let shotFerry = false;
  for (let i = 0; i < 400; i++) {
    await step(15);
    const s = await g(() => ({ phase: window.__game.state().phase, f: window.__game.region().ferry }));
    if (!shotFerry && s.f && s.f.L && s.f.s / s.f.L > 0.86) { await settle(10); await shot('brygga_farjan'); shotFerry = true; }
    if ((await st()).active) break;
  }
  await settle(20);
  for (const [t, name] of [[0.6, 'brygga_mormor'], [2.4, 'brygga_gar']]) { const s = await toT(t); if (!s.active) break; await shot(name); }
  // the rest from when she is there (her walk takes as long as it takes)
  let here = null;
  for (let i = 0; i < 400 && here == null; i++) { await step(6); const s = await st(); const e = s.events.find((q) => q.name === 'mormor_here' || q.name === 'mormor_placed'); if (e) here = s.t; if (!s.active) break; }   // (story time: the log stamps its events with the game's clock)
  log('mormor framme', here);
  if (here != null) for (const [dt, name] of [[1.2, 'brygga_hand'], [3.0, 'brygga_hand2'], [4.6, 'brygga_kom'], [6.6, 'brygga_svart']]) { const s = await toT(here + dt); if (!s.active) break; await shot(name); }
  await toT(99); await step(90); await settle(10);
  await shot('brygga_morgon');
  const s = await g(() => ({ phase: window.__game.state().phase, m: window.__game.missions(), story: window.__game.story() }));
  log('efter bryggan', s.phase, s.m && s.m.id, s.m && s.m.line, JSON.stringify(s.story.events.map((e) => e.name)));
}

if (DEL.includes('tryck')) {
  // a tap skips (iPad: DPR > 1 has touch), and a key does: one moment each, played by hand where she stands
  for (const how of ['tryck', 'tangent']) {
    await g(() => window.__game.storyPlay('sms1'));
    await step(30); await page.waitForTimeout(500);
    if (how === 'tryck' && DPR > 1) await page.touchscreen.tap(W / 2, H / 2); else await page.keyboard.press('KeyX');
    await step(5);
    const s = await st();
    const ev = s.events.slice(s.events.map((e) => e.name).lastIndexOf('begin'));
    log(how, 'hoppade:', ev.some((e) => e.name === 'skip'), 'vid', s.t, 's');
    await toT(99); await step(10);
  }
}

const prof = await g(() => window.__game.saves.state().current);
log('profilens story', JSON.stringify(prof && prof.story));
log(errors.length ? 'sidfel: ' + errors.slice(0, 5).join(' | ') : 'inga sidfel');
log('bilder i', OUT);
await browser.close();
