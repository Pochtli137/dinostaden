// The guardian on Kastellholmsbron as a child plays it (docs/vaktare.md): she is stopped at the
// bridge, opens the program in the control box, changes one slot, sees the guardian step aside,
// walks over, programs it back from the other side and is stopped again.
//   scripts/domare.sh vaktare node scripts/vaktare_spel.mjs          (from web/)
//   URL=http://127.0.0.1:5195  PEK=1 (fingers)  HJALTE=kille  BILDER=0
// Pictures: blender/cache/vaktare/<tangent|pek>/
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const PEK = process.env.PEK === '1', HERO = process.env.HJALTE === 'kille' ? 'kille' : 'tjej', SHOTS = process.env.BILDER !== '0';
const OUT = path.resolve(here, '../../blender/cache/vaktare', PEK ? 'pek' : 'tangent');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const W = PEK ? 1180 : 1280, H = PEK ? 820 : 720;
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'logg.txt'), s + '\n'); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: W, height: H }, ...(PEK ? { hasTouch: true, deviceScaleFactor: 1 } : {}) });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || /väktaren/.test(m.text())) errors.push(m.text().slice(0, 300)); });
const t0 = Date.now();
const g = (fn, arg) => page.evaluate(fn, arg);
const res = [];
const check = (name, ok, detail = '') => { res.push(!!ok); log((ok ? 'ok   ' : 'FEL  ') + name + (detail ? '  ' + detail : '')); };
const step = (n = 1) => g((k) => { window.__game.step(k); }, n);
let shotN = 0;
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(OUT, `${String(shotN++).padStart(2, '0')}_${name}.png`) }); };
const vakt = () => g(() => window.__game.vaktare());
// where she is along the bridge (m from the abutment on Skeppsholmen; the bridge's middle is 15)
const along = () => g(() => { const h = window.__dbg.hero.pos; return (h.x - 954.0) * 0.4472 + (h.z - 133.0) * 0.8944; });
// a view from above and beside the bridge
async function view(name) {
  if (!SHOTS) return;
  await g(() => { const G = window.__game; G.pinCam([985, 15, 128], [958, 2.5, 144]); G.draw(); });
  await page.screenshot({ path: path.join(OUT, `${String(shotN++).padStart(2, '0')}_${name}.png`) });
  await g(() => { window.__game.pinCam(null); window.__game.draw(); });
}
// she walks (runs) along the bridge's line for s seconds from t metres along it; returns the furthest she came
async function walk(fromT, dir, s) {
  await g(([t, dir]) => {
    const x = 954.0 + 0.4472 * t, z = 133.0 + 0.8944 * t, hd = ((Math.atan2(0.4472 * dir, -0.8944 * dir) * 180 / Math.PI) + 360) % 360;
    window.__game.teleport(x, z, hd);
    window.__game.setInput({ forward: true, sprint: true });
  }, [fromT, dir]);
  let far = fromT;
  for (let i = 0; i < s * 4; i++) { await step(15); const a = await along(); far = dir > 0 ? Math.max(far, a) : Math.min(far, a); }
  await g(() => window.__game.setInput(null));
  await step(10);
  return far;
}
const rect = (sel) => g((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, sel);
async function press(sel) {
  const r = await rect(sel);
  if (!r) return false;
  if (PEK) await page.touchscreen.tap(r.x, r.y); else await page.mouse.click(r.x, r.y);
  await step(2);
  return true;
}
// in front of a control box, and its screen up
async function atBox(i) {
  await g((i) => {
    const b = window.__game.vaktare().boxes[i], G = window.__game;
    const dx = i === 0 ? -0.4472 : 0.4472, dz = i === 0 ? -0.8944 : 0.8944;
    G.teleport(b.x + dx * 1.6, b.z + dz * 1.6, ((Math.atan2(-dx, dz) * 180 / Math.PI) + 360) % 360);
  }, i);
  await step(20);
}
async function openScreen() {
  if (PEK) { const r = await rect('.kod-prompt'); if (r) await page.touchscreen.tap(r.x, r.y); } else await page.keyboard.press('KeyE');
  await step(6);
}
// one slot of one line set to a word
async function setSlot(line, slot, to) {
  const a = await press(`.kod li[data-line="${line}"] .slot.${slot}`);
  const b = await press(`.kod li[data-line="${line}"] .pick button[data-to="${to}"]`);
  return a && b;
}

// ---------------------------------------------------------------- start: Skeppsholmen
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&sido=0&bronto=0&hjalte=${HERO}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await g(() => window.__game.enterRegion('skeppsholmen'));
await page.waitForFunction(() => { const r = window.__game.region(); return r.id === 'skeppsholmen' && r.phase === 'play'; }, null, { timeout: 180000 });
await g(() => window.__game.teleport(954.0 - 0.4472 * 30, 133.0 - 0.8944 * 30, 153));
for (let i = 0; i < 200; i++) { await step(5); const v = await vakt(); if (v && v.ready && (await g(() => window.__game.ready(60)))) break; await page.waitForTimeout(150); }

let v = await vakt();
check('väktaren finns och ligger tvärs över bron', v && v.ready && v.where === 'post' && Math.hypot(v.x - v.post.x, v.z - v.post.z) < 0.5, v ? `${v.x}, ${v.z}, visar ${v.shown}` : 'ingen');
check('programmet från början: tre rader', v && v.program.length === 3 && v.program[1].if === 'bron' && v.program[1].do === 'hindra', v ? v.text.replace(/\n/g, ' | ') : '');
check('ingen är här: den sover', v && v.mood === 'sov' && v.line === 2, v ? `rad ${v.line + 1}, ${v.mood}` : '');
await view('sover');

// ---------------------------------------------------------------- she is stopped
const seen = new Set();
await g(() => { const x = 954.0 - 0.4472 * 14, z = 133.0 - 0.8944 * 14; window.__game.teleport(x, z, 153); window.__game.setInput({ forward: true, sprint: true }); });
let far = -14;
for (let i = 0; i < 80; i++) { await step(15); far = Math.max(far, await along()); const q = await vakt(); seen.add(q.mood); if (i === 30) await shot('stoppad'); }
await g(() => window.__game.setInput(null));
v = await vakt();
check('hon kommer inte över bron', far < 14.5 && v.where === 'post', `som längst ${far.toFixed(1)} m av 15 till brons mitt`);
check('den vaknar, ställer sig i vägen och ryter när hon är nära', seen.has('vakta') && seen.has('ryt'), [...seen].join(', '));
check('hon får veta var programmet står', await g(() => { const t = document.getElementById('toast'); return !!t && /styrlådan/.test(t.textContent); }), await g(() => (document.getElementById('toast') || {}).textContent || ''));
await view('i_vagen');

// ---------------------------------------------------------------- the control box
await atBox(0);
v = await vakt();
check('vid styrlådan: programmet går att öppna', v.prompt && !v.editing, JSON.stringify(v.target));
await shot('vid_ladan');
await openScreen();
v = await vakt();
check('skärmen är uppe', v.editing && !!(await rect('.kod')), '');
await shot('programmet');
const before = await g(() => ({ x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z }));
await g(() => window.__game.setInput({ forward: true, sprint: true }));
await step(60);
await g(() => window.__game.setInput(null));
const after = await g(() => ({ x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z }));
check('hon står still medan skärmen är uppe', Math.hypot(after.x - before.x, after.z - before.z) < 0.05, `${Math.hypot(after.x - before.x, after.z - before.z).toFixed(2)} m`);

// a program that still stops her: asleep on the bridge it lies in the way
check('rad 2 ändrad till "lägg dig och sov"', await setSlot(1, 'do', 'sov'), '');
for (let i = 0; i < 20; i++) await step(15);
v = await vakt();
check('sover den på bron ligger den kvar i vägen', !v.passable && v.where === 'post', `${v.where}, visar ${v.shown}`);

// the program that opens the island
check('rad 2 ändrad till "kliv åt sidan"', await setSlot(1, 'do', 'flytta'), '');
v = await vakt();
check('programmet är ändrat', v.program[1].do === 'flytta', v.text.replace(/\n/g, ' | '));
await shot('andrat');
let n = 0;
for (; n < 240; n++) { await step(15); if (n === 12) await shot('gar'); if ((await vakt()).passable) break; }
v = await vakt();
check('väktaren går åt sidan', v.passable, `efter ${(n * 0.25).toFixed(0)} s, står på ${v.x}, ${v.z}`);
await shot('at_sidan');
check('Klar stänger skärmen', (await press('.kod footer .done')) && !(await vakt()).editing, '');
await view('bron_fri');

// ---------------------------------------------------------------- over the bridge, and back
far = await walk(-6, 1, 14);
check('hon går över bron till Kastellholmen', far > 28, `${far.toFixed(1)} m`);
await atBox(1);
await openScreen();
check('lådan på Kastellholmens sida öppnar samma program', (await vakt()).editing && (await g(() => document.querySelectorAll('.kod li').length)) === 3, '');
check('rad 2 tillbaka till "ställ dig i vägen"', await setSlot(1, 'do', 'hindra'), '');
await press('.kod footer .done');
for (n = 0; n < 240; n++) { await step(15); const q = await vakt(); if (q.where === 'post' && !q.moving) break; }
v = await vakt();
check('väktaren går tillbaka och ställer sig i vägen', v.where === 'post' && !v.moving && !v.passable, `efter ${(n * 0.25).toFixed(0)} s`);
far = await walk(32, -1, 10);
check('nu är hon stoppad från andra hållet', far > 15.5, `som närmast ${far.toFixed(1)} m (brons mitt är 15)`);
await view('stoppad_soder');

// "Som från början", a new line, a line moved, a line removed
await atBox(1);
await openScreen();
await setSlot(1, 'do', 'dansa');
check('Som från början ger det första programmet', (await press('.kod footer [data-a="reset"]')) && (await vakt()).text === 'om någon står nära mig gör ryt'.replace(/^/, '1 ') + '\n2 om någon kommer till bron gör ställ dig i vägen\n3 om ingen är här gör lägg dig och sov', (await vakt()).text.replace(/\n/g, ' | '));
await press('.kod footer [data-a="add"]');
check('en ny rad går att lägga till', (await vakt()).program.length === 4, '');
await press('.kod li[data-line="3"] [data-a="up"]');
await press('.kod li[data-line="2"] .slot.if');
check('en rad går att ta bort', (await press('.kod li[data-line="2"] .pick .del')) && (await vakt()).program.length === 3, (await vakt()).text.replace(/\n/g, ' | '));
// and home again: the line that decides first sends it aside
await press('.kod footer [data-a="reset"]');
await setSlot(0, 'if', 'bron');
await setSlot(0, 'do', 'flytta');
await shot('hem_program');
await press('.kod footer .done');
for (n = 0; n < 240; n++) { await step(15); if ((await vakt()).passable) break; }
far = await walk(32, -1, 14);
check('med raden överst går hon hem över bron', far < 2, `${far.toFixed(1)} m`);

check('inga sidfel', errors.length === 0, errors.slice(0, 4).join(' | '));
const ok = res.filter(Boolean).length;
log(`${ok} av ${res.length} kontroller, ${((Date.now() - t0) / 1000).toFixed(0)} s, bilder i ${OUT}`);
await browser.close();
process.exit(ok === res.length ? 0 : 1);
