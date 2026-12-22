// Headless smoke test of the game on the whole island (the default level
// since 2026-10-29; ?stad=prov in URL runs it on the slice), no video.
// Needs the dev server:
//   cd web && npm run dev        (http://127.0.0.1:5173)
//   node src/tests/smoke.mjs     (or npm run smoke)
// The missions are switched off here (uppdrag=0 is added to URL): this test
// ends the round on the star, which with the missions on is a find and not
// the end. ihop.mjs tests the missions.
// Start, pick a hero, check the crowd, turn the camera with the arrows and
// the hook, run 10 s, walk into a shop through its door and out again,
// shoot a raptor dead, let the hero die and press "Försök igen" (the dead
// dinosaurs stay dead), teleport beside the star (indoors or out) and pick
// it up. Fails on any console error. Screenshots go to blender/cache/spel_*.png (gitignored).

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { REGIONS, OPTIONAL_FILES } from '../region.js';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const URL = (() => { const u = new globalThis.URL(process.env.URL || 'http://127.0.0.1:5173/?seed=1'); if (!u.searchParams.has('uppdrag')) u.searchParams.set('uppdrag', '0'); return u.toString(); })();

const errors = [];
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text() + (m.location() && m.location().url ? ' [' + m.location().url.replace(/^https?:\/\/[^/]+/, '') + ']' : '')); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
// Files other parts deliver later are optional; their 404s are listed, not failed.
const OPTIONAL = [/\/assets\/level\/manifest\.json$/, /\/assets\/level\/vasterlanggatan\.glb$/];
const missing = [];
page.on('response', (r) => { if (r.status() === 404) missing.push(r.url().replace(/^https?:\/\/[^/]+/, '')); });
const t0 = Date.now();
await page.goto(URL);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 60000 });
check('titel visas', true, `${((Date.now() - t0) / 1000).toFixed(1)} s till titeln`);
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, 'spel_titel.png') });

const g = (fn, arg) => page.evaluate(fn, arg);

// Walk in through an interior's door (from 1.5 m outside), 0.5 s further
// in, then back out toward the door point until she and the camera are out.
async function walkInOut(it) {
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [it.door[0], it.door[1], it.heading]);
  await g(() => window.__game.step(2));
  await g((h) => window.__game.setInput({ forward: true, yaw: h }), it.heading);
  let inAt = -1, cutIn = null, shot = null;
  for (let f = 0; f < 180; f++) {
    const r = await g(() => { window.__game.step(1); const st = window.__game.state(); return { id: window.__game.interiorAt(st.hero.x, st.hero.z), inside: st.inside, x: st.hero.x, z: st.hero.z }; });
    if (r.id === it.id && inAt < 0) inAt = f;
    if (inAt >= 0 && f - inAt >= 30) { cutIn = r.inside; break; }
  }
  await g(() => window.__game.setInput(null));
  await g(() => window.__game.step(20));
  let outAt = -1, cutOut = 'kvar';
  for (let f = 0; f < 300; f += 3) {
    const st = await g(() => window.__game.state());
    const hd = (Math.atan2(it.door[0] - st.hero.x, -(it.door[1] - st.hero.z)) * 180 / Math.PI + 360) % 360;
    await g((h) => window.__game.setInput({ forward: true, yaw: h }), hd);
    const r = await g(() => { window.__game.step(3); const q = window.__game.state(); return { id: window.__game.interiorAt(q.hero.x, q.hero.z), x: q.hero.x, z: q.hero.z }; });
    if (!r.id && Math.hypot(r.x - it.door[0], r.z - it.door[1]) < 0.8) { outAt = f; break; }
  }
  await g(() => window.__game.setInput(null));
  // She faces the street with the camera behind her in the shop, so the
  // house stays cut away; turned around, the camera is out over the street
  // and the cutaway closes.
  await g(() => window.__game.turnCamera(180));
  for (let i = 0; i < 12 && cutOut !== null; i++) { const q = await g(() => window.__game.step(10)); cutOut = q.inside; }
  return { inAt, cutIn, outAt, cutOut };
}
await page.keyboard.press('Enter');
let s = await g(() => window.__game.step(1));
check('hjälte vald med Enter', s.phase === 'play' && s.hero.kind === 'tjej', `fas ${s.phase}, ${s.hero && s.hero.kind}`);
await g(() => window.__game.events());

// People in the street.
s = await g(() => window.__game.step(30));
const folk = s.people ? s.people.n : 0;
check('folk på gatan', folk >= 12 && s.people.people.every((q) => Number.isFinite(q.x) && Number.isFinite(q.z)), `${folk} personer`);

// Camera (Resident Evil 4): arrow right held 1 s looks right, 150 deg/s after
// the 0.15 s ease-in, about 139 deg (since 2026-12-14 the look goes the whole
// turn round her, docs/re4-kamera.md 5.2; before, it stopped at 75 deg), the
// hook turns her by exactly what it is given; with W she turns toward where
// the camera looks.
const wrapDeg = (d) => ((d % 360) + 540) % 360 - 180;
const c0 = s.camHeading, h0 = s.hero;
await g(() => window.__game.setInput({ turnRight: true }));
s = await g(() => window.__game.step(60));
await g(() => window.__game.setInput(null));
const dArrow = wrapDeg(s.camHeading - c0);
s = await g(() => window.__game.step(30));   // the arrow eases out
await g(() => window.__game.turnCamera(-90));
const c1 = s.camHeading;
s = await g(() => window.__game.step(20));
const dHook = wrapDeg(s.camHeading - c1);
await g(() => window.__game.setInput({ forward: true }));
s = await g(() => window.__game.step(60));
await g(() => window.__game.setInput(null));
const dRun = Math.abs(wrapDeg(s.hero.heading - s.camHeading));
await g(([x, z, h]) => window.__game.teleport(x, z, h), [h0.x, h0.z, h0.heading]);
s = await g(() => window.__game.step(2));
check('kameran vrids', dArrow > 130 && dArrow <= 150.5 && Math.abs(dHook + 90) < 1 && dRun < 20, `pil höger 1 s ${dArrow.toFixed(1)}°, krok ${dHook.toFixed(1)}°, hon springer ${dRun.toFixed(1)}° från kameran`);

// Run 10 s forward (sprint for half of it).
const p0 = { x: s.hero.x, z: s.hero.z };
await g(() => window.__game.setInput({ forward: true }));
for (let i = 0; i < 5; i++) s = await g(() => window.__game.step(60));
await g(() => window.__game.setInput({ forward: true, sprint: true }));
for (let i = 0; i < 5; i++) s = await g(() => window.__game.step(60));
await g(() => window.__game.setInput(null));
const moved = Math.hypot(s.hero.x - p0.x, s.hero.z - p0.z);
if (s.phase === 'won') {
  console.log('     (gick rakt på stjärnan, spelar igen)');
  s = await g(() => window.__game.step(90));
  await page.click('#again');
  s = await g(() => window.__game.step(1));
}
if (s.phase === 'dead') {
  console.log('     (dog under promenaden, försöker igen)');
  s = await g(() => window.__game.step(120));
  await page.click('#retry');
  s = await g(() => window.__game.step(1));
}
let ev = await g(() => window.__game.events());
const steps = ev.filter((e) => e.name && e.name.startsWith('step_hero')).length;
check('gick 10 s', moved > 8, `${moved.toFixed(1)} m, ${steps} steg hörda, hälsa ${s.hero.health}`);
await page.screenshot({ path: path.join(OUT, 'spel_spring.png') });

// Into a shop through its door and out again: interiorAt turns to the
// shop, the house is cut away (state().inside), and both clear outside.
{
  await g(() => window.__game.killAll());
  const it = (await g(() => window.__game.interiors())).find((q) => q.id === 'sol-art');
  const r = await walkInOut(it);
  await page.screenshot({ path: path.join(OUT, 'spel_inne.png') });
  check('in i butiken och ut', r.inAt >= 0 && r.cutIn === it.id && r.outAt >= 0 && r.cutOut === null, JSON.stringify(r));
}

// Shoot a raptor dead: kill the spawned dinos first so only this one is near.
s = await g(() => { window.__game.killAll(); return window.__game.state(); });
const h = s.hero.heading * Math.PI / 180;
const rid = await g(([x, z]) => window.__game.spawnDino('raptor', x, z), [s.hero.x + Math.sin(h) * 9, s.hero.z - Math.cos(h) * 9]);
await g((hd) => window.__game.setInput({ fire: true, yaw: hd }), s.hero.heading);
let killed = false, shots = 0, frames = 0;
for (let i = 0; i < 40 && !killed; i++) {
  s = await g(() => window.__game.step(15));
  frames += 15;
  ev = await g(() => window.__game.events());
  shots += ev.filter((e) => e.name === 'shot').length;
  killed = ev.some((e) => e.name === 'dino_killed' && e.id === rid) || s.dinos.find((d) => d.id === rid)?.dead;
  if (i === 2) await page.screenshot({ path: path.join(OUT, 'spel_skott.png') });
}
await g(() => window.__game.setInput(null));
check('raptor skjuten till döds', killed, `${shots} skott på ${(frames / 60).toFixed(2)} s`);
// the ones out of the fight now (shot, or scared off and running): she takes long to die since
// 2026-11-22 (Kim: "det ska inte vara svårt"), and a scared one has left the game by then
const deadShot = s.dinos.filter((d) => d.dead).map((d) => d.id);

// Let the hero die: three raptors next to her, and since 2026-11-22 (Kim: "det ska inte vara svårt";
// they tire after three bites and her health comes back) a last bite through __game.hurt after 10 s
s = await g(() => window.__game.state());
for (let k = 0; k < 3; k++) await g(([x, z]) => window.__game.spawnDino('raptor', x, z), [s.hero.x + 2 + k * 0.6, s.hero.z + 1.5]);
let dead = false;
for (let i = 0; i < 80 && !dead; i++) { if (i === 20) await g(() => window.__game.hurt(200)); s = await g(() => window.__game.step(30)); dead = s.hero.dead; }
check('hjälten dör', dead, `fas ${s.phase} efter ${s.t} s speltid`);
s = await g(() => window.__game.step(120));
const starBefore = s.star && s.star.id;
const deadBefore = [...new Set(deadShot.concat(s.dinos.filter((d) => d.dead).map((d) => d.id)))];
await page.screenshot({ path: path.join(OUT, 'spel_dod.png') });
const retryVisible = await page.isVisible('#retry');
if (retryVisible) await page.click('#retry');
s = await g(() => window.__game.step(2));
check('Försök igen', retryVisible && s.phase === 'play' && !s.hero.dead && s.hero.health === 100, `fas ${s.phase}`);
// Every dinosaur dead before Försök igen lies where it fell after it (the
// director's arrivals since are alive, and that is fine).
// (a body the director has cleared away is gone, not alive: the oldest are
// tidied when far and out of sight; a pooled body comes back with a new id)
const revived = deadBefore.filter((id) => { const d = s.dinos.find((x) => x.id === id); return d && !d.dead; });
check('döda dinosaurier förblir döda', deadBefore.length > 0 && revived.length === 0, `${deadBefore.length} döda före, ${revived.length} levande efter, ${deadBefore.filter((id) => !s.dinos.some((x) => x.id === id)).length} städade`);
check('stjärnan ligger kvar', s.star && s.star.id === starBefore, `${starBefore} -> ${s.star && s.star.id}`);

// Teleport next to the star (a walkable spot in clear sight of it, which for
// the indoor spots is in the same room) and walk onto it.
const sp = s.star.pos;
// beside it first: on the island the nav window (320 m) moves with her
const near = (await g(([x, z]) => { window.__game.teleport(x, z); return window.__game.approach(x, z); }, [sp[0], sp[2]])) || [sp[0], sp[2] + 1.5, 0];
await g(([x, z, h]) => window.__game.teleport(x, z, h), near);
await g((h) => window.__game.setInput({ forward: true, yaw: h }), near[2]);
ev = await g(() => window.__game.events());
let won = false;
for (let i = 0; i < 20 && !won; i++) { s = await g(() => window.__game.step(6)); won = s.phase === 'won'; }
await g(() => window.__game.setInput(null));
s = await g(() => window.__game.step(90));
const wonText = (await page.textContent('#won-where')) || '';
check('stjärnan upplockad', won && wonText.includes(s.star.name), wonText);
await page.screenshot({ path: path.join(OUT, 'spel_vinst.png') });
await page.click('#again');
s = await g(() => window.__game.step(2));
check('Spela igen', s.phase === 'play' && s.dinos.length > 0 && s.dinos.every((d) => !d.dead) && deadBefore.every((id) => !s.dinos.some((d) => d.id === id && d.dead)), `ny stjärna ${s.star.id}, ${s.dinos.filter((d) => !d.dead).length} av ${s.dinos.length} dinosaurier tillbaka`);

// Kim's switches and the pilot pose.
const f = await g(() => { window.__game.setFacade('foto'); return window.__game.state().facade; });
const a = await g(() => { window.__game.setAcoustics(false); return window.__game.state().acoustics; });
await page.keyboard.press('KeyM');
s = await g(() => window.__game.step(2));
check('F, L, M', f === 'foto' && a === false, `fasad ${f}, eko ${a}, musik ${s.music}`);
const pose = await g(() => { window.__game.killAll(); return window.__game.pose('pilot'); });
s = await g(() => window.__game.step(1, 0));
s = await g(() => { window.__game.pose('pilot'); return window.__game.state(); });
await g(() => window.__game.setFacade('puts'));
await g(() => window.__game.pose('pilot'));
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'spel_pilot_puts.png') });
await g(() => { window.__game.setFacade('foto'); window.__game.pose('pilot'); });
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'spel_pilot_foto.png') });
check('pilotpose', !!pose, JSON.stringify(pose));

ev = await g(() => window.__game.events());
s = await g(() => window.__game.state());
console.log('renderer', JSON.stringify(s.renderer), 'nivå', JSON.stringify(s.level), 'ljudmotor', s.audioEngine);
console.log('ljudmotorns state', JSON.stringify(s.audio));
// What each area is marked to hold (region.js) against what lies in its folder on disk, both ways: a mark without
// its file is a 404 on every load of the area (the test server answers 404 as the host does, but only a test that
// goes to the area sees it), and a file without its mark is never read.
{
  const pub = path.resolve(here, '../../public');
  const off = [], seen = [];
  for (const r of Object.values(REGIONS)) {
    for (const [mark, files] of Object.entries(OPTIONAL_FILES)) {
      for (const f of files) {
        const there = fs.existsSync(path.join(pub, r.base, f));
        if (there) seen.push(r.id + ' ' + f);
        if (there !== !!r[mark]) off.push(`${r.id}: ${f} ${there ? 'finns, men området saknar märket' : 'saknas, men området har märket'} ${mark}`);
      }
    }
  }
  check('områdenas valfria filer stämmer med region.js', off.length === 0, off.length ? off.join(' | ') : `${seen.length} filer frågas efter: ${seen.join(', ')}`);
}
const optional404 = missing.filter((u) => OPTIONAL.some((re) => re.test(u)));
const other404 = missing.filter((u) => !OPTIONAL.some((re) => re.test(u)));
let budget = optional404.length;
const real = errors.filter((e) => !(/Failed to load resource.*404/.test(e) && budget-- > 0));
if (optional404.length) console.log('saknas än (valfria):', [...new Set(optional404)].join(', '));
console.log('404:', JSON.stringify(missing));
check('inga konsolfel', real.length === 0 && other404.length === 0, real.slice(0, 5).concat(other404).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `${failed} av ${results.length} kontroller föll` : `alla ${results.length} kontroller gick igenom`);
process.exit(failed ? 1 : 0);
