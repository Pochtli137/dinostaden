// The guardian on Kastellholmsbron as a child plays it (docs/vaktare.md): she is stopped at the
// bridge by an animal that lies in the way with its head towards her, opens the program in the
// control box, changes one slot, sees the guardian step aside, walks over, programs it back from
// the other side and is stopped again. And what she cannot do: get past it along an edge or in a
// zigzag, awake or asleep, from either end; be stepped on; meet a wall that is not its body.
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
// The bridge: t is metres along it from the abutment on Skeppsholmen, n across it (to her right as she walks to
// Kastellholmen is n > 0). Its middle, where the guardian lies, is at 14.5; she can walk on 6.9 m from 9.5 to 19.5.
const A0 = [954.0, 133.0], U = [0.4472, 0.8944], N = [-0.8944, 0.4472];
const AT = (t, n = 0) => [A0[0] + U[0] * t + N[0] * n, A0[1] + U[1] * t + N[1] * n];
const TN = (p) => [(p.x - A0[0]) * U[0] + (p.z - A0[1]) * U[1], (p.x - A0[0]) * N[0] + (p.z - A0[1]) * N[1]];
const DEG_U = 153.435;   // the heading of the bridge's line towards Kastellholmen
const tn = async () => TN(await g(() => ({ x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z })));
const along = async () => (await tn())[0];
// the tree on Kastellholmen's quay behind the place aside (t, n) and its crown's radius
const TREE = [37.0, -5.6, 4.4];
// a view from over the water beside the bridge
async function view(name) {
  if (!SHOTS) return;
  const p = AT(15, -40), q = AT(17, -2);
  await g(([p, q]) => { const G = window.__game; G.pinCam([p[0], 18, p[1]], [q[0], 3, q[1]]); G.draw(); }, [p, q]);
  await page.screenshot({ path: path.join(OUT, `${String(shotN++).padStart(2, '0')}_${name}.png`) });
  await g(() => { window.__game.pinCam(null); window.__game.step(3); window.__game.draw(); });
}
// She runs for s seconds from t metres along the bridge and n across it, towards dir (1 Kastellholmen, -1 home).
// how: 'mid' straight, 'edge' along the line n0 (3.1 m out she is against the bridge's edge all the way, so she finds
// a gap between its body and the edge if there is one), 'zig' from side to side.
// Returns the furthest she came along the bridge.
async function walk(fromT, dir, s, n0 = 0, how = 'mid') {
  const hd = dir > 0 ? DEG_U : DEG_U + 180, [x, z] = AT(fromT, n0);
  // (a heading across the bridge towards n > 0 is the bridge's own plus 90)
  await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.setInput({ forward: true, sprint: true, yaw: h }); }, [x, z, hd]);
  let far = fromT;
  for (let i = 0; i < s * 4; i++) {
    if (how === 'zig') await g((h) => window.__game.setInput({ forward: true, sprint: true, yaw: h }), hd + (Math.floor(i / 3) % 2 ? 50 : -50));
    if (how === 'edge') { const q = (await tn())[1]; await g((h) => window.__game.setInput({ forward: true, sprint: true, yaw: h }), DEG_U + Math.atan2(n0 - q, dir * 1.5) * 180 / Math.PI); }
    await step(15);
    const a = await along();
    far = dir > 0 ? Math.max(far, a) : Math.min(far, a);
  }
  await g(() => window.__game.setInput(null));
  await step(10);
  return far;
}
// how far she is from the nearest part of its footprint (0: she touches it or is in it)
const gap = () => g(() => {
  const v = window.__game.vaktare(), h = window.__dbg.hero.pos;
  let best = 1e9;
  for (const b of v.parts) {
    const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = h.x - b.x, dz = h.z - b.z;
    best = Math.min(best, Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.hw), Math.max(0, Math.abs(dx * s + dz * c) - b.hd)));
  }
  return best;
});
// the corners of its footprint, each as [t, n]
const corners = (v) => v.parts.flatMap((b) => {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => TN({ x: b.x + i * b.hw * c + j * b.hd * s, z: b.z - i * b.hw * s + j * b.hd * c }));
});
// the line of its back from snout to tail: the angle it makes with the bridge's line, and which end its snout is at
function lie(v) {
  const a = TN(v.chain[0]), b = TN(v.chain[v.chain.length - 1]);
  return { deg: Math.atan2(Math.abs(b[1] - a[1]), Math.abs(b[0] - a[0])) * 180 / Math.PI, head: a[0] < b[0] ? -1 : 1, nose: a, tail: b, len: v.chain.slice(1).reduce((q, p, i) => q + Math.hypot(p.x - v.chain[i].x, p.z - v.chain[i].z), 0) };
}
// the angle between where its head points (head bone to snout) and where she is, in plan
async function looksAt(v) {
  const h = await g(() => ({ x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z }));
  const a = v.chain[1], b = v.chain[0];
  const d = Math.atan2(b.x - a.x, b.z - a.z) - Math.atan2(h.x - a.x, h.z - a.z);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
}
const rect = (sel) => g((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, sel);
async function press(sel) {
  const r = await rect(sel);
  if (!r) return false;
  if (PEK) await page.touchscreen.tap(r.x, r.y); else await page.mouse.click(r.x, r.y);
  await step(2);
  return true;
}
// in front of a control box's screen, where its program can be opened
async function atBox(i) {
  await g((i) => { const b = window.__game.vaktare().boxes[i].her; window.__game.teleport(b.x, b.z, ((b.h * 180 / Math.PI) + 360) % 360); }, i);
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
const program = (rules) => g((r) => window.__game.vaktaren().setProgram({ rules: r }, false), rules);
// until it has come to rest where it shall be (s seconds at most)
async function settle(done, s = 60) {
  let n = 0;
  for (; n < s * 4; n++) { await step(15); if (done(await vakt())) break; }
  return n * 0.25;
}
// she tries both edges and a zigzag; the furthest she came by each
async function tryPast(fromT, dir, s = 12) {
  const far = [];
  for (const [n0, how] of [[3.1, 'edge'], [-3.1, 'edge'], [0, 'zig']]) far.push(await walk(fromT, dir, s, n0, how));
  return far;
}

// ---------------------------------------------------------------- start: Skeppsholmen
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&sido=0&bronto=0&hjalte=${HERO}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await g(() => window.__game.enterRegion('skeppsholmen'));
await page.waitForFunction(() => { const r = window.__game.region(); return r.id === 'skeppsholmen' && r.phase === 'play'; }, null, { timeout: 180000 });
// (far enough off that "någon kommer till bron" is not true: it sleeps)
await g(([x, z]) => window.__game.teleport(x, z, 153), AT(-45));
for (let i = 0; i < 200; i++) { await step(5); const v = await vakt(); if (v && v.ready && (await g(() => window.__game.ready(60)))) break; await page.waitForTimeout(150); }

let v = await vakt();
const MID = v.postT, PAST = v.postT + v.narrow, HOME = v.postT - v.narrow;   // she is past it beyond PAST (HOME, coming from Kastellholmen)
let l = lie(v);
check('väktaren finns på bron i sin storlek', v && v.ready && v.where === 'post' && Math.hypot(v.x - v.post.x, v.z - v.post.z) < 0.5 && Math.abs(l.len / v.scale - 9.4) < 0.5, v ? `skala ${v.scale}, ${l.len.toFixed(1)} m från nos till svansspets, visar ${v.shown}` : 'ingen');
check('den ligger längs bron med huvudet mot Skeppsholmen, inte tvärs över', v.lying && l.head === -1 && l.deg < 40, `${l.deg.toFixed(0)}° från brons linje, nosen vid ${l.nose[0].toFixed(1)} m och svansspetsen vid ${l.tail[0].toFixed(1)} m`);
check('programmet från början: tre rader', v && v.program.length === 3 && v.program[1].if === 'bron' && v.program[1].do === 'hindra', v ? v.text.replace(/\n/g, ' | ') : '');
check('ingen är här: den sover', v && v.mood === 'sov' && v.line === 2, v ? `rad ${v.line + 1}, ${v.mood}` : '');
await view('sover');
await shot('langt_bort');

// ---------------------------------------------------------------- she is stopped
const seen = new Set();
await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.setInput({ forward: true, sprint: true, yaw: h }); }, [...AT(-24), DEG_U]);
let far = -24;
for (let i = 0; i < 80; i++) { await step(15); far = Math.max(far, await along()); const q = await vakt(); seen.add(q.mood); if (i === 2) await shot('pa_vag'); if (i === 30) await shot('stoppad'); }
await g(() => window.__game.setInput(null));
await step(10);
v = await vakt();
check('hon kommer inte över bron', far < PAST && v.where === 'post', `som längst ${far.toFixed(1)} m; den ligger över mitten vid ${MID} m och stänger vägen fram till ${PAST.toFixed(1)} m`);
check('den vaknar, vaktar och ryter när hon är nära', seen.has('vakta') && seen.has('ryt'), [...seen].join(', '));
let d = await gap();
check('det som stoppar henne är dess kropp, ingen vägg en bit ifrån', d < 0.7, `${d.toFixed(2)} m från henne till kroppen (hon är 0,35 m i radie)`);
check('hon får veta var programmet står', await g(() => { const t = document.getElementById('toast'); return !!t && /styrlådan/.test(t.textContent); }), await g(() => (document.getElementById('toast') || {}).textContent || ''));
await view('i_vagen');
let tries = await tryPast(0, 1);
check('inte förbi längs kanterna eller i sicksack', tries.every((f) => f < PAST), `kant, kant, sicksack: som längst ${tries.map((f) => f.toFixed(1)).join(', ')} m`);

// ---------------------------------------------------------------- the control box
await atBox(0);
await step(120);
v = await vakt();
check('vid styrlådan: programmet går att öppna', v.prompt && !v.editing, JSON.stringify(v.target));
check('där är hon inte "nära": raden om bron bestämmer', !v.sense.near && v.sense.bridge && v.line === 1, `${v.heroDist} m till kroppen, nära inom ${v.near} m`);
let ang = await looksAt(v);
check('den ser på henne', v.lying && v.lift > 0.8 && ang < 30, `huvudet lyft, ${ang.toFixed(0)}° mellan nosens riktning och henne`);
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
check('sover den på bron ligger den kvar i vägen', !v.passable && v.where === 'post' && v.lying, `${v.where}, visar ${v.shown}`);

// the program that opens the island
check('rad 2 ändrad till "kliv åt sidan"', await setSlot(1, 'do', 'flytta'), '');
v = await vakt();
check('programmet är ändrat', v.program[1].do === 'flytta', v.text.replace(/\n/g, ' | '));
await shot('andrat');
let n = 0, backed = false;
for (; n < 240; n++) { await step(15); if (n === 14) await shot('gar'); const q = await vakt(); backed = backed || (q.reverse && q.shown === 'walk'); if (q.passable) break; }
v = await vakt();
check('väktaren reser sig och backar åt sidan', v.passable && backed && !v.lying, `efter ${(n * 0.25).toFixed(0)} s, står på ${v.x}, ${v.z}`);
await step(120);
v = await vakt();
// its feet are what is on the ground; the line of its back is where its body, head and tail are over
const feet = corners(v), back = v.chain.map(TN);
const overWay = back.filter(([t, q]) => q > -(v.road + 0.3)).length + feet.filter(([t, q]) => (t < v.quayT ? Math.abs(q) < v.half : q > -v.road)).length;
check('bron och vägen är fria: ingen del av den över dem', overWay === 0, `ryggens linje ${Math.max(...back.map((p) => p[1])).toFixed(1)} m från brons mitt som närmast, bron är ${v.half} m bred åt varje håll och vägen ${v.road} m`);
const wet = feet.filter(([t, q]) => t < v.quayT || q < -v.quayN).length, inTree = back.slice(-4).map(([t, q]) => Math.hypot(t - TREE[0], q - TREE[1]));
check('den står på kajen: inte i vattnet och inte med svansen i trädet', wet === 0 && Math.min(...inTree) > TREE[2], `fötterna innanför kajkanten, svansen ${Math.min(...inTree).toFixed(1)} m från trädets stam (kronan ${TREE[2]} m)`);
await shot('at_sidan');
check('Klar stänger skärmen', (await press('.kod footer .done')) && !(await vakt()).editing, '');
await view('bron_fri');

// ---------------------------------------------------------------- over the bridge, and back
far = await walk(-6, 1, 14);
check('hon går över bron till Kastellholmen', far > 28, `${far.toFixed(1)} m`);
await atBox(1);
await shot('lada_kastellholmen');
await openScreen();
check('lådan på Kastellholmens sida öppnar samma program', (await vakt()).editing && (await g(() => document.querySelectorAll('.kod li').length)) === 3, '');
check('rad 2 tillbaka till "ställ dig i vägen"', await setSlot(1, 'do', 'hindra'), '');
await press('.kod footer .done');
let took = await settle((q) => q.where === 'post' && !q.moving && q.lying && q.down >= 1);
v = await vakt();
l = lie(v);
check('väktaren går tillbaka och lägger sig i vägen', v.where === 'post' && !v.moving && !v.passable && v.lying, `efter ${took.toFixed(0)} s`);
check('nu ligger den med huvudet mot Kastellholmen, mot henne', v.face === 1 && l.head === 1 && l.deg < 40, `${l.deg.toFixed(0)}° från brons linje, nosen vid ${l.nose[0].toFixed(1)} m`);
await view('vand_mot_kastellholmen');
far = await walk(36, -1, 10);
check('nu är hon stoppad från andra hållet', far > HOME, `som närmast ${far.toFixed(1)} m; vägen är stängd fram till ${HOME.toFixed(1)} m`);
d = await gap();
check('även där är det kroppen som stoppar', d < 0.7, `${d.toFixed(2)} m från henne till kroppen`);
tries = await tryPast(29, -1);
check('inte förbi längs kanterna eller i sicksack från Kastellholmen', tries.every((f) => f > HOME), `kant, kant, sicksack: som närmast ${tries.map((f) => f.toFixed(1)).join(', ')} m`);
await view('stoppad_soder');

// ---------------------------------------------------------------- it does not move while she is by its body
// (she walks up to where she is stopped, beside its head; the program now says step aside)
await walk(30, -1, 6);
v = await vakt();
const by = v.heroDist, was = { x: v.x, z: v.z, h: v.heading };
await program([{ if: 'alltid', do: 'flytta' }]);
await step(240);
v = await vakt();
check('den reser sig inte och går inte medan hon står intill', by < v.wait && v.waiting && v.lying && Math.hypot(v.x - was.x, v.z - was.z) < 0.01 && Math.abs(v.heading - was.h) < 0.01, `hon står ${by} m från ryggens linje, den väntar inom ${v.wait} m`);
// she stands in its way to the place aside: it stops before her
await g(([x, z, h]) => window.__game.teleport(x, z, h), [...AT(v.quayT + 9, -5.5), DEG_U + 180]);
await step(30);
const stood = await g(() => ({ x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z }));
let least = 1e9;
for (n = 0; n < 100; n++) { await step(15); least = Math.min(least, await gap()); }
v = await vakt();
const now = await g(() => ({ x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z }));
check('den kliver inte på henne: står hon i dess väg väntar den', v.waiting && !v.passable && least > 0.5 && Math.hypot(now.x - stood.x, now.z - stood.z) < 0.05, `som närmast ${least.toFixed(1)} m mellan henne och dess fötter, hon flyttades ${Math.hypot(now.x - stood.x, now.z - stood.z).toFixed(2)} m`);
await view('vantar');
await atBox(1);
took = await settle((q) => q.passable);
check('när hon gått undan går den vidare åt sidan', (await vakt()).passable, `efter ${took.toFixed(0)} s`);

// ---------------------------------------------------------------- asleep on the bridge, and asleep aside
await program([{ if: 'alltid', do: 'sov' }]);
await step(360);
v = await vakt();
const lying = corners(v);
check('sover den vid sidan är bron och vägen fria', v.passable && v.lying && lying.every(([t, q]) => t > v.quayT && q < -v.road && q > -v.quayN - 0.6), `kroppen mellan ${Math.max(...lying.map((p) => p[1])).toFixed(1)} och ${Math.min(...lying.map((p) => p[1])).toFixed(1)} m från brons mitt (vägen slutar vid ${-v.road}, kajen vid ${-v.quayN})`);
await view('sover_vid_sidan');
await program([{ if: 'alltid', do: 'hindra' }]);
await settle((q) => q.where === 'post' && !q.moving && q.lying && q.down >= 1);
await program([{ if: 'alltid', do: 'sov' }]);
await step(240);
v = await vakt();
tries = [...(await tryPast(29, -1)), ...(await tryPast(0, 1))];
check('sover den på bron kommer hon inte förbi från något håll', v.where === 'post' && v.mood === 'sov' && tries.slice(0, 3).every((f) => f > HOME) && tries.slice(3).every((f) => f < PAST), `från Kastellholmen som närmast ${tries.slice(0, 3).map((f) => f.toFixed(1)).join(', ')} m, från Skeppsholmen som längst ${tries.slice(3).map((f) => f.toFixed(1)).join(', ')} m`);
// (and back to where the child's own play was: on Kastellholmen, stopped)
await program([{ if: 'nara', do: 'ryt' }, { if: 'bron', do: 'hindra' }, { if: 'ingen', do: 'sov' }]);

// "Som från början", a new line, a line moved, a line removed
await atBox(1);
await step(60);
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
await settle((q) => q.passable);
far = await walk(36, -1, 14);
check('med raden överst går hon hem över bron', far < 2, `${far.toFixed(1)} m`);

check('inga sidfel', errors.length === 0, errors.slice(0, 4).join(' | '));
const ok = res.filter(Boolean).length;
log(`${ok} av ${res.length} kontroller, ${((Date.now() - t0) / 1000).toFixed(0)} s, bilder i ${OUT}`);
await browser.close();
process.exit(ok === res.length ? 0 : 1);
