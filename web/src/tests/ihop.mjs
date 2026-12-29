// End-to-end run of the game on the whole island (the default level since
// 2026-10-29), headless, no video. First the island's own parts (the bounce,
// every street reachable, the walk from Västerlånggatan to Stortorget and
// round with the streaming and the frame time, hiding in a shop and a
// break-in, the director's arrivals and cap, shots among the people, a
// triceratops and a T. rex into Sol Art, the missions and the control row),
// then the slice's checks on the island with the missions off.
// ISLAND_ONLY=1 runs only the island's parts, SKIP=walk,regi leaves parts out.
// Needs the dev server:
//   cd web && npm run dev            (http://127.0.0.1:5173)
//   node src/tests/ihop.mjs          (or npm run ihop)
// Title, pick the girl, look with the arrow key (and A keeps turning her
// through an arrow tap), the Resident Evil 4 keys (E aims, Q turns her
// round, S + Shift too, Space fires), scare the crowd
// with a raptor (someone flees in through a shop door, and the crowd's
// sounds take no voice from the dinosaurs), people get out past a raptor
// lying dead in a doorway, run, shoot a raptor
// dead (it stays dead for 60 s), fight a T. rex and a triceratops, shoot a
// wall, get killed, "Försök igen" (the dead stay dead), every music
// candidate (M), both facades (F), echo off and on (L), world sounds, walk
// into all 20 shops and out again (the camera never snaps or stands in a
// house), then reload, pick the boy, find the star, win and "Spela igen"
// (every dinosaur back). Checks that every sound name in the contract
// was voiced by the engine at least once, that state().missing stays empty,
// that nothing turns NaN and that the console has no errors. Writes the pilot
// pose in both facades to blender/cache/slice_pilot_{puts,foto}.png and a
// JSON report to blender/cache/ihop_result.json.

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const BASE = process.env.URL || 'http://127.0.0.1:5173/';

const CONTRACT = [
  'step_hero_jog', 'step_hero_sprint', 'hero_hurt', 'hero_death', 'hero_heartbeat_low',
  'pistol_shot', 'shell_casing', 'bullet_hit_dino', 'bullet_hit_wall', 'ricochet', 'lockon',
  'raptor_step', 'raptor_call', 'raptor_shriek', 'raptor_attack', 'raptor_hurt', 'raptor_death', 'raptor_breath',
  'trex_step', 'trex_roar', 'trex_growl', 'trex_attack', 'trex_hurt', 'trex_death',
  'trike_step', 'trike_bellow', 'trike_snort', 'trike_charge', 'trike_impact', 'trike_hurt', 'trike_death',
  'star_chime', 'star_pickup',
  // the church bells are the director's signal since 2026-10-29 (drama_bell, director.js _bells);
  // church_bell on its own clock is gone (docs/integration-drama.md)
  'amb_day', 'gull_call', 'pigeon_flutter', 'drama_bell', 'sign_creak', 'wind_gust',
  'ui_select', 'ui_start', 'ui_toggle',
];

const errors = [];
const missing404 = [];
let report_doors = null;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const voiced = new Map();     // sound name -> times the engine started a voice (play/loop)
const requested = new Map();  // sound name -> times the game asked for it
const audioEvents = new Set();
const missingSeen = new Set();
const nanSeen = [];
const music = {};
const threatSeen = { maxThreat: 0, layers: {} }; // highest game threat and music layer gains seen

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('response', (r) => { if (r.status() >= 400) missing404.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });

const g = (fn, arg) => page.evaluate(fn, arg);
const drain = async () => {
  const ev = await g(() => window.__game.events());
  for (const e of ev) {
    if (e.src === 'audio') {
      if (e.type === 'play' || e.type === 'loop') voiced.set(e.name, (voiced.get(e.name) || 0) + 1);
      if (e.type === 'event') audioEvents.add(e.name);
    } else if (e.type === 'sound') requested.set(e.name, (requested.get(e.name) || 0) + 1);
  }
  return ev;
};
// Step the game in chunks, draining events (the engine keeps only 200) and
// checking for NaN in figures, camera and the shadow camera.
const NANCHECK = () => {
  const d = window.__dbg; const bad = [];
  const fin = (a, what) => { for (const v of a) if (!Number.isFinite(v)) { bad.push(what); return; } };
  fin(d.camera.matrixWorld.elements, 'camera');
  d.scene.traverse((o) => {
    if (o.isDirectionalLight && o.shadow) { fin(o.shadow.camera.projectionMatrix.elements, 'shadow.proj'); fin(o.shadow.matrix.elements, 'shadow.matrix'); fin(o.position.toArray(), 'sun.pos'); }
  });
  const s = window.__game.state();
  if (s.hero) fin([s.hero.x, s.hero.z, s.hero.health], 'hero');
  for (const x of s.dinos) fin([x.x, x.z], 'dino ' + x.id);
  return bad;
};
// paced: wait the chunk's game time in real time too, so the audio clock keeps
// up (voices end, min intervals pass) as in real play.
async function run(frames, chunk = 30, until, paced = false) {
  let s;
  for (let i = 0; i < frames; i += chunk) {
    const n = Math.min(chunk, frames - i);
    const w0 = Date.now();
    s = await g((k) => window.__game.step(k), n);
    if (paced) { const left = n / 60 * 1000 - (Date.now() - w0); if (left > 0) await page.waitForTimeout(left); }
    await drain();
    if (s.audio && s.audio.missing) for (const m of s.audio.missing) missingSeen.add(m);
    if (s.audio && s.audio.music) {
      threatSeen.maxThreat = Math.max(threatSeen.maxThreat, s.threat || 0);
      for (const [k, v] of Object.entries(s.audio.music.layers || {})) threatSeen.layers[k] = Math.max(threatSeen.layers[k] || 0, v);
    }
    if (until && until(s)) break;
  }
  const bad = await g(NANCHECK);
  if (bad.length) nanSeen.push(...bad);
  return s;
}
// Black pixel share of the current frame (NaN in lighting shows up as black).
const blackShare = () => g(() => {
  window.__game.step(1, 0);
  const gl = window.__dbg.renderer.getContext();
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let black = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] === 0 && px[i + 1] === 0 && px[i + 2] === 0) black++;
  return +(black / (w * h)).toFixed(5);
});
const fireAt = async (id, maxFrames = 600) => {
  let s = await g(() => window.__game.state());
  let killed = false, shots = 0, frames = 0;
  while (!killed && frames < maxFrames) {
    const d = s.dinos.find((x) => x.id === id);
    if (!d || d.dead) { killed = true; break; }
    const yaw = (Math.atan2(d.x - s.hero.x, -(d.z - s.hero.z)) * 180 / Math.PI + 360) % 360;
    await g((y) => window.__game.setInput({ fire: true, yaw: y }), yaw);
    const w0 = Date.now();
    s = await g(() => window.__game.step(10));
    const left = 167 - (Date.now() - w0);
    if (left > 0) await page.waitForTimeout(left);
    frames += 10;
    const ev = await drain();
    shots += ev.filter((e) => e.name === 'shot').length;
    if (ev.some((e) => e.name === 'dino_killed' && e.id === id)) killed = true;
    if (s.phase !== 'play') break;
  }
  await g(() => window.__game.setInput(null));
  return { killed, shots, secs: +(frames / 60).toFixed(2), phase: s.phase, health: s.hero.health };
};
// Walk in through an interior's door (from 1.5 m outside), 0.5 s further
// in, then back out toward the door point; turned around, the camera is
// out over the street and the cutaway closes. Camera snaps and frames with
// the camera in a house cell are counted on the way.
const walkInOut = async (it) => {
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [it.door[0], it.door[1], it.heading]);
  await run(2, 2);
  const snaps0 = (await g(() => window.__game.camInfo())).snaps;
  let inAt = -1, cutIn = null, house = 0, minClear = 9;
  const probe = () => g(() => { const st = window.__game.step(1); const c = window.__game.camInfo(); return { id: window.__game.interiorAt(st.hero.x, st.hero.z), inside: st.inside, x: st.hero.x, z: st.hero.z, house: c.house, clear: c.clearance }; });
  await g((h) => window.__game.setInput({ forward: true, yaw: h }), it.heading);
  for (let f = 0; f < 180; f++) {
    const r = await probe();
    if (r.house) house++;
    if (r.clear != null) minClear = Math.min(minClear, r.clear);
    if (r.id === it.id && inAt < 0) inAt = f;
    if (inAt >= 0 && f - inAt >= 30) { cutIn = r.inside; break; }
  }
  await g(() => window.__game.setInput(null));
  await run(20, 20);
  let outAt = -1, cutOut = 'kvar';
  for (let f = 0; f < 300; f += 3) {
    const st = await g(() => window.__game.state());
    const hd = (Math.atan2(it.door[0] - st.hero.x, -(it.door[1] - st.hero.z)) * 180 / Math.PI + 360) % 360;
    await g((h) => window.__game.setInput({ forward: true, yaw: h }), hd);
    let r;
    for (let k = 0; k < 3; k++) { r = await probe(); if (r.house) house++; if (r.clear != null) minClear = Math.min(minClear, r.clear); }
    if (!r.id && Math.hypot(r.x - it.door[0], r.z - it.door[1]) < 0.8) { outAt = f; break; }
  }
  await g(() => window.__game.setInput(null));
  await g(() => window.__game.turnCamera(180));
  for (let i = 0; i < 12 && cutOut !== null; i++) { const q = await run(10, 10); cutOut = q.inside; }
  await drain();
  const snaps = (await g(() => window.__game.camInfo())).snaps - snaps0;
  return { id: it.id, inAt, cutIn, outAt, cutOut, house, snaps, minClear: +minClear.toFixed(2) };
};
const retryIfDead = async () => {
  let s = await g(() => window.__game.state());
  if (s.phase === 'dead') {
    s = await run(120);
    await page.click('#retry');
    s = await run(2, 2);
  }
  return s;
};

// ================================================================ the island (2026-10-29)
// Everything below runs on the whole island (the default level). Each part
// opens its own page. ISLAND_ONLY=1 runs only these parts (the rest of the
// file above is skipped); SKIP=walk,missions leaves parts out.
// Frames and contact sheets go to SHOTS (the integrator's scratchpad by default).
const SHOTS = process.env.SHOTS || '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/stan/ihop/ihop';
fs.mkdirSync(SHOTS, { recursive: true });
const SKIP = new Set((process.env.SKIP || '').split(',').filter(Boolean));
const island = {};
async function openPage(q, vp = { width: 1280, height: 720 }) {
  const p = await browser.newPage({ viewport: vp });
  p.errs = [];
  p.on('console', (m) => { if (m.type() === 'error') { p.errs.push(m.text()); errors.push(m.text()); } });
  p.on('pageerror', (e) => { p.errs.push('pageerror: ' + e.message); errors.push('pageerror: ' + e.message); });
  p.on('response', (r) => { if (r.status() >= 400) missing404.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await p.goto(BASE + q);
  await p.waitForFunction(() => window.__game && window.__game.state().phase !== 'loading' && (window.__game.state().phase === 'play' || window.__game.state().phase === 'title'), null, { timeout: 120000 });
  return p;
}
const ev = (p, fn, a) => p.evaluate(fn, a);
// step until the tiles round her are shown and the camera proxy covers her
async function settle(p, maxS = 20) {
  for (let i = 0; i < maxS * 4; i++) {
    const ok = await ev(p, () => { window.__game.step(2); return window.__game.ready(60); });
    if (ok) return true;
    await p.waitForTimeout(250);
  }
  return false;
}
function sheet(files, out, labels = []) {
  const py = `
import sys, json
from PIL import Image, ImageDraw
fs = json.loads(sys.argv[1]); labels = json.loads(sys.argv[2]); out = sys.argv[3]
ims = [Image.open(f).convert('RGB') for f in fs]
w, h = 480, 270; cols = 4; rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w, rows * (h + 18)), (20, 20, 20)); D = ImageDraw.Draw(S)
for i, im in enumerate(ims):
  x, y = (i % cols) * w, (i // cols) * (h + 18)
  S.paste(im.resize((w, h)), (x, y + 18))
  D.text((x + 4, y + 3), (labels[i] if i < len(labels) else str(i))[:90], fill=(235, 235, 235))
S.save(out)
`;
  try { execFileSync('python3', ['-I', '-c', py, JSON.stringify(files), JSON.stringify(labels), out]); } catch (e) { console.log('kontaktark', e.message); }
}

// ---------------------------------------------------------------- the bounce (docs/studs.md)
// She runs straight for 3 s at 5 m/s: the hips' bounce under 12 cm (25 cm before the fix).
if (!SKIP.has('studs')) {
  const p = await openPage('?seed=1&debug=1&uppdrag=0&hjalte=tjej');
  const r = await ev(p, () => {
    const G = window.__game, D = window.__dbg;
    G.quiet(true); G.clearDinos(); G.teleport(-80.53, 3.03, 154.3); G.step(10);
    if (D.crowd) D.crowd.group.visible = false;
    G.setInput({ forward: true });
    const v = new D.THREE.Vector3(), ys = [], sp = [];
    for (let f = 0; f < 210; f++) { const s = G.step(1); if (f >= 30) { D.hero.pelvis.getWorldPosition(v); ys.push(v.y); sp.push(s.hero.speed); } }
    G.setInput(null);
    return { bounce: +((Math.max(...ys) - Math.min(...ys)) * 100).toFixed(1), speed: +(sp.reduce((a, b) => a + b, 0) / sp.length).toFixed(2) };
  });
  check('studsen: höftens gupp under 12 cm i 5 m/s', r.bounce < 12 && Math.abs(r.speed - 5) < 0.3, `${r.bounce} cm, ${r.speed} m/s (25 cm före rättningen)`);
  island.studs = r;
  await p.close();
}

// ---------------------------------------------------------------- every street reachable
// The city agent's street check (docs/stan-karta.md) as a judge in the game:
// every named street in city.json sampled every metre has a hero cell within
// 1 m that is reached from the start over the island's grid (nav.full).
if (!SKIP.has('gator')) {
  const p = await openPage('?seed=1&debug=1&uppdrag=0');
  const r = await ev(p, () => {
    const L = window.__dbg.level, n = L.nav, W = n.fw, H = n.fh, full = n.full, c = n.cell;
    const seen = new Uint8Array(W * H), q = new Int32Array(W * H);
    const sp = L.data.spawn.hero.pos;
    const s0 = Math.floor((sp[1] - n.fz0) / c) * W + Math.floor((sp[0] - n.fx0) / c);
    let qh = 0, qt = 0; q[qt++] = s0; seen[s0] = 1;
    while (qh < qt) {
      const k = q[qh++], x = k % W;
      for (const nk of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) {
        if (nk < 0 || nk >= W * H || seen[nk] || !(full[nk] & 1)) continue;
        seen[nk] = 1; q[qt++] = nk;
      }
    }
    const R = Math.ceil(1.0 / c);
    const near = (x, z) => {
      const j = Math.floor((x - n.fx0) / c), i = Math.floor((z - n.fz0) / c);
      for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= H || jj >= W || di * di + dj * dj > R * R) continue;
        if (seen[ii * W + jj]) return true;
      }
      return false;
    };
    let pts = 0, ok = 0; const bad = [];
    for (const st of L.data.streets || []) {
      let sp2 = 0, so = 0;
      const pl = st.polyline;
      for (let i = 1; i < pl.length; i++) {
        const [ax, az] = pl[i - 1], [bx, bz] = pl[i], len = Math.hypot(bx - ax, bz - az);
        for (let d = 0; d < len; d += 1) { const t = d / len; sp2++; if (near(ax + (bx - ax) * t, az + (bz - az) * t)) so++; }
      }
      pts += sp2; ok += so;
      if (sp2 && so / sp2 < 0.95) bad.push(`${st.name} ${so}/${sp2}`);
    }
    return { streets: (L.data.streets || []).length, pts, ok, share: +(ok / pts * 100).toFixed(2), bad, reached: qt };
  });
  check('varje gata nåbar från starten', r.share >= 99 && r.bad.length <= 3, `${r.ok} av ${r.pts} punkter (${r.share} %) på ${r.streets} gator; under 95 %: ${r.bad.join(', ') || 'inga'}`);
  island.gator = r;
  await p.close();
}

// ---------------------------------------------------------------- the built meshes against the nav
// (player judge 2026-10-30: on Slottsbacken she walked into Storkyrkan's
// east front, which reaches beyond its OSM footprint.) Every tile's
// exterior meshes sliced at 0.4, 1.0 and 1.7 m (web/tests/meshcut.html):
// no hero cell may lie inside a mesh or nearer one than her radius, except
// within 0.9 m of a door, star spot or spawn (tools/slice/apply_mesh_nav.py
// keeps those and checks them).
if (!SKIP.has('mesh')) {
  const p = await browser.newPage();
  await p.goto(BASE + 'tests/meshcut.html');
  await p.waitForFunction(() => typeof window.meshcut === 'function', null, { timeout: 60000 });
  const r = await p.evaluate(() => window.meshcut('/assets/city/'));
  check('ön: meshen går inte in i navet', r.heroCells === 0, `${r.tiles} delar, ${r.protrusions} snitt utanför fotavtrycken, hjälteceller i eller intill mesh ${r.heroCells}${r.heroAt.length ? ' vid ' + JSON.stringify(r.heroAt.slice(0, 5)) : ''}`);
  island.mesh = { tiles: r.tiles, protrusions: r.protrusions, heroCells: r.heroCells, heroAt: r.heroAt };
  await p.close();
}

// ---------------------------------------------------------------- the walk: Västerlånggatan, Stortorget and on
// In real time along the city agent's route (tools/slice/city_route.json,
// 1 500 m: Stortorget, Köpmangatan, Slottsbacken, Skeppsbron, Österlånggatan,
// Järntorget, Kornhamnstorg, Prästgatan), sprinting, immortal, shooting
// what hunts her within 22 m (a hunter in her way held her up for good): the
// streaming loads and drops tiles without console errors, the frame time
// holds, and she gets to Stortorget and round. Frames every ~120 m.
if (!SKIP.has('walk')) {
  const route = JSON.parse(fs.readFileSync(path.resolve(here, '../../../tools/slice/city_route.json'), 'utf8'));
  const pts = route.points.filter((_, i) => i % 8 === 0).concat([route.points[route.points.length - 1]]);
  const p = await openPage('?seed=4&debug=1&uppdrag=0&hjalte=tjej');
  const e0 = p.errs.length;
  await ev(p, (pp) => { const G = window.__game; G.immortal(true); G.fight(true); G.teleport(pp[0][0], pp[0][1], 154.3); G.auto(pp, { sprint: true }); G.realtime(); }, pts);
  const frames = [], labels = [], segs = [];
  let lastShot = null, minStortorget = 1e9, done = false, dist = 0, prev = null;
  const t0 = Date.now();
  await ev(p, () => window.__game.perf(true));
  while (Date.now() - t0 < 420000) {
    await p.waitForTimeout(1000);
    const st = await ev(p, () => ({ s: window.__game.state(), a: window.__game.autoState(), c: window.__game.cityStats() }));
    const h = st.s.hero;
    if (prev) dist += Math.hypot(h.x - prev.x, h.z - prev.z);
    prev = h;
    minStortorget = Math.min(minStortorget, Math.hypot(h.x - 0, h.z - 0));
    if (!lastShot || dist - lastShot >= 120) {
      segs.push(await ev(p, () => window.__game.perf(false, true)));
      const f = path.join(SHOTS, `walk_${String(frames.length).padStart(2, '0')}.png`);
      await p.screenshot({ path: f });
      frames.push(f); labels.push(`${Math.round(dist)} m  (${h.x.toFixed(0)}, ${h.z.toFixed(0)})  delar ${st.c.loads}/${st.c.drops}`);
      await ev(p, () => window.__game.perf(true));
      lastShot = dist;
    }
    if (!st.a) { done = true; break; }
  }
  segs.push(await ev(p, () => window.__game.perf(false, true)));
  if (!done) { await p.screenshot({ path: path.join(SHOTS, 'walk_slut.png') }); console.log('     promenaden stannade vid', JSON.stringify(prev), JSON.stringify(await ev(p, () => window.__game.state().dinos.filter((d) => !d.dead).map((d) => [d.type, d.state, Math.round(d.x), Math.round(d.z)])))); }
  const c = await ev(p, () => ({ ...window.__game.cityStats(), tiles: window.__game.tiles().filter((t) => t.state === 'shown').length, pool: window.__game.pool() }));
  const evs = await ev(p, () => window.__game.events());
  const woke = evs.filter((e) => e.name === 'zone_woke').length;
  sheet(frames, path.join(SHOTS, 'kontakt_promenad.png'), labels);
  const n = segs.reduce((a, x) => a + x.n, 0), over33 = segs.reduce((a, x) => a + x.over33, 0), over50 = segs.reduce((a, x) => a + x.over50, 0);
  // p99 over the whole walk, not the worst segment's p99 (a 59-frame
  // segment made its max the "p99"); over 50 counts 50.0 too
  const qq = (a, q) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * q))] : null; };
  const allGap = segs.flatMap((x) => x.gaps || []), allCpu = segs.flatMap((x) => x.cpus || []);
  const p99 = qq(allGap, 0.99), cpu95 = qq(allCpu, 0.95), gapMax = qq(allGap, 1);
  for (const x of segs) { delete x.gaps; delete x.cpus; }
  const walkErrs = p.errs.slice(e0);
  check('ön: Västerlånggatan till Stortorget och runt', done && minStortorget < 15, `${Math.round(dist)} m på ${((Date.now() - t0) / 1000).toFixed(0)} s, närmast Stortorgets mitt ${minStortorget.toFixed(1)} m, framme ${done}`);
  check('ön: strömningen laddar och släpper delar utan konsolfel', c.loads > 20 && c.drops > 5 && walkErrs.length === 0 && !c.failed, `${c.loads} laddade, ${c.drops} släppta, ${c.failed || 0} misslyckade (${c.failures || 0} omförsök), ${c.tiles} visade nu, navfönstret flyttat ${c.gen} gånger, ${woke} zoner väckta, fel ${walkErrs.length}`);
  check('ön: bildtiden håller under promenaden', over50 <= 3 && over33 <= Math.max(5, n * 0.005), `${n} rutor (skärmbilderna undantagna): p99 ${p99} ms och max ${gapMax} ms över hela promenaden, över 33 ms ${over33}, minst 50 ms ${over50}, CPU p95 ${cpu95} ms`);
  island.walk = { dist, done, minStortorget, segs, city: c, woke, frames: labels };
  await p.close();
}

// ---------------------------------------------------------------- hiding in a shop
// A raptor sees her at Sol Art's door from 14 m and chases her in; she
// sprints to a hiding spot and crouches (C on the real keyboard): it loses
// her, searches and leaves, no bite. Then a triceratops chases her into the
// shop, rams the door and comes in: crouched on her spot she is still not
// found (the break-in must not make the spots pointless).
if (!SKIP.has('gom')) {
  const p = await openPage('?seed=1&debug=1&uppdrag=0&hjalte=tjej');
  const setup = await ev(p, () => {
    const G = window.__game, D = window.__dbg;
    G.quiet(true); G.clearDinos();
    const it = G.interiors().find((q) => q.id === 'sol-art');
    const spots = G.hideSpots('sol-art');
    // the deepest spot from the door
    spots.sort((a, b) => Math.hypot(b.x - it.mid[0], b.z - it.mid[1]) - Math.hypot(a.x - it.mid[0], a.z - it.mid[1]));
    // keep the star away
    return { it, spot: spots[0], n: spots.length };
  });
  const { it, spot } = setup;
  const [ix, iz] = (await ev(p, (id) => window.__dbg.level.interiors.find((q) => q.id === id).inward, 'sol-art'));
  // the street 14 m out along the street side of the door
  const out = await ev(p, ([x, z, ix, iz]) => {
    const n = window.__dbg.level.nav;
    for (const d of [14, 13, 12, 15, 11]) for (const s of [1, -1]) for (const o of [3, 2, 4]) {
      const px = x - ix * o + -iz * s * d, pz = z - iz * o + ix * s * d;
      if (n.ok(px, pz, 2) && n.los(px, pz, x - ix * 1.5, z - iz * 1.5)) return [px, pz];
    }
    return null;
  }, [it.mid[0], it.mid[1], ix, iz]);
  await ev(p, ([x, z, h]) => window.__game.teleport(x, z, h), [it.door[0], it.door[1], it.heading]);
  await settle(p);
  await ev(p, () => window.__game.events());
  const rid = await ev(p, ([x, z]) => window.__game.spawnDino('raptor', x, z), out);
  // it sees her (the hunt starts), then she runs in
  let seen = false;
  for (let i = 0; i < 40 && !seen; i++) seen = await ev(p, (id) => { window.__game.step(3); const d = window.__dbg.dinos.find((q) => q.id === id); return d.state === 'chase'; }, rid);
  const inner = [it.mid[0] + ix * 1.2, it.mid[1] + iz * 1.2];
  await ev(p, (pp) => window.__game.auto(pp, { sprint: true }), [inner, [spot.x, spot.z]]);
  for (let i = 0; i < 80; i++) { const a = await ev(p, () => { window.__game.step(3); return window.__game.autoState(); }); if (!a) break; }
  await ev(p, ([x, z]) => { window.__game.auto(null); window.__game.teleport(x, z); }, [spot.x, spot.z]);
  await p.keyboard.press('KeyC');
  let st = await ev(p, () => window.__game.step(1));
  const crouched = st.hide && st.hide.crouch && !!st.hide.spot;
  let bites = 0, lost = false, gaveUp = false, minD = 99;
  for (let i = 0; i < 25 * 4; i++) {
    const r = await ev(p, (id) => { const s = window.__game.step(15); const d = window.__dbg.dinos.find((q) => q.id === id); return { ev: window.__game.events(), d: Math.hypot(d.pos.x - s.hero.x, d.pos.z - s.hero.z), state: d.state }; }, rid);
    minD = Math.min(minD, r.d);
    for (const e of r.ev) { if (e.name === 'hero_hit') bites++; if (e.name === 'dino_lost' && e.id === rid) lost = true; if (e.name === 'dino_gave_up' && e.id === rid) gaveUp = true; }
    if (gaveUp && i > 40) break;
  }
  await p.screenshot({ path: path.join(SHOTS, 'gom_solart.png') });
  check('gömma sig i en butik: raptorn tappar henne', seen && crouched && lost && gaveUp && bites === 0, `såg henne ${seen}, hukad på gömstället ${crouched} (C), tappade ${lost}, gav upp ${gaveUp}, bett ${bites}, närmast ${minD.toFixed(1)} m`);
  // the triceratops: from the street 9 m out, it saw her go in (as regi.mjs)
  await ev(p, () => window.__game.clearDinos());
  const tid = await ev(p, ([x, z]) => window.__game.spawnDino('trike', x, z), [it.mid[0] - ix * 3.2 + -iz * 9, it.mid[1] - iz * 3.2 + ix * 9]);
  await ev(p, ([id, x, z]) => { const G = window.__game, d = window.__dbg.dinos.find((q) => q.id === id), t = G.state().t; d.state = 'chase'; d.lastSeen = t; d.lastKnown = { x, z }; d.heading = Math.atan2(x - d.pos.x, -(z - d.pos.z)); }, [tid, spot.x, spot.z]);
  let tIn = false, tBites = 0, tMin = 99, rammed = false;
  for (let i = 0; i < 30 * 4; i++) {
    const r = await ev(p, (id) => { const s = window.__game.step(15); const d = window.__dbg.dinos.find((q) => q.id === id); return { ev: window.__game.events(), d: Math.hypot(d.pos.x - s.hero.x, d.pos.z - s.hero.z), inside: window.__game.interiorAt(d.pos.x, d.pos.z), crouch: s.hide.crouch }; }, tid);
    tMin = Math.min(tMin, r.d);
    if (r.inside === 'sol-art') tIn = true;
    for (const e of r.ev) { if (e.name === 'hero_hit' && e.by === 'trike') tBites++; if (e.name === 'dino_breach' && e.phase === 'rammed') rammed = true; if (e.name === 'nav_patched') rammed = true; }
  }
  await p.screenshot({ path: path.join(SHOTS, 'gom_trike.png') });
  check('gömstället håller när triceratopsen bryter sig in', rammed && tBites === 0, `rammade ${rammed}, inne i butiken ${tIn}, bett ${tBites}, närmast ${tMin.toFixed(1)} m (hittas bara inom 1,5 m eller 3 m framifrån)`);
  island.gom = { seen, crouched, lost, gaveUp, bites, minD, trike: { rammed, tIn, tBites, tMin } };
  await p.close();
}

// ---------------------------------------------------------------- the director: more dinosaurs all the time
// seed 2, immortal (the bites count), a bot that walks round Stortorget and
// Köpmangatan and shoots hunters within 22 m (as web/tests/regi.mjs):
// at least 6 arrivals in 180 s, none in the picture in its first second,
// the near cap held, at least 10 alive at once (twice the slice's 5), and
// the dead stay dead over Försök igen.
if (!SKIP.has('regi')) {
  const p = await openPage('?seed=2&debug=1&uppdrag=0&hjalte=tjej');
  await ev(p, () => { const G = window.__game; G.immortal(true); G.fight(true); G.auto([[-80.5, 3], [3.5, 4.2], [60, -5], [130, -10], [80, -60], [3.5, 4.2], [-60, 40], [-80.5, 3]], { loop: true }); });
  const pops = []; let maxNear = 0, maxAlive = 0, maxLiveNear = 0;
  for (let f = 0; f < 180 * 60; f += 10) {
    const r = await ev(p, () => {
      const st = window.__game.step(10), D = window.__game.director();
      const fresh = window.__dbg.dinos.filter((d) => d.arrival && st.t - d.spawnedAt < 1 && !d.dead && window.__game.onScreen(d.id)).map((d) => d.id);
      const liveNear = window.__dbg.dinos.filter((d) => !d.dead && Math.hypot(d.pos.x - st.hero.x, d.pos.z - st.hero.z) <= 120).length;
      return { near: D.near, alive: D.alive, fresh, liveNear };
    });
    maxNear = Math.max(maxNear, r.near); maxAlive = Math.max(maxAlive, r.alive); maxLiveNear = Math.max(maxLiveNear, r.liveNear);
    for (const id of r.fresh) if (!pops.includes(id)) pops.push(id);
  }
  const D = await ev(p, () => window.__game.director());
  const arr = D.arrivals.filter((a) => a.t <= 180);
  const animals = arr.reduce((n, a) => n + a.n, 0);
  check('regissören: minst 6 ankomster på 180 s', arr.length >= 6, `${arr.length} ankomster, ${animals} djur: ${arr.map((a) => `${Math.round(a.t)} s ${a.type}×${a.n} på ${Math.round(a.d)} m`).join(', ')}`);
  check('regissören: ingen ankomst i bild under sin första sekund', pops.length === 0, `${pops.length} av ${animals}`);
  check('regissören: taket hålls och är minst dubbelt provsträckans 5', D.maxNear <= D.cap.near && D.cap.near >= 10 && maxLiveNear >= 10, `som mest ${D.maxNear} inom 120 m (tak ${D.cap.near}, totalt ${D.cap.total}), levande inom 120 m som mest ${maxLiveNear}, totalt som mest ${maxAlive}`);
  // the dead stay dead over Försök igen: let her die
  const dead = await ev(p, () => { const G = window.__game; G.fight(false); G.auto(null); G.immortal(false); return G.state().dinos.filter((d) => d.dead).map((d) => d.id); });
  const s0 = await ev(p, () => window.__game.state());
  for (let k = 0; k < 3; k++) await ev(p, ([x, z]) => window.__game.spawnDino('raptor', x, z), [s0.hero.x + 2 + k * 0.6, s0.hero.z + 1.5]);
  for (let i = 0; i < 80; i++) { const ph = await ev(p, () => window.__game.step(30).phase); if (ph === 'dead') break; }
  await ev(p, () => window.__game.step(120));
  if (await p.isVisible('#retry')) await p.click('#retry');
  const after = await ev(p, () => { window.__game.step(30); return window.__game.state().dinos; });
  const back = dead.filter((id) => { const x = after.find((y) => y.id === id); return x && !x.dead; });
  check('regissören: döda förblir döda efter Försök igen', dead.length > 0 && back.length === 0, `${dead.length} döda före, ${back.length} levande efter`);
  island.regi = { arrivals: D.arrivals, maxNear: D.maxNear, maxLiveNear, maxAlive, pops, cap: D.cap, events: D.events };
  await p.close();
}

// ---------------------------------------------------------------- shots do not frighten the people
// 20 shots into the air in the middle of the crowd, no dinosaur within 40 m:
// no one more frightened (startle, flee, cower, hide) than before.
if (!SKIP.has('folk')) {
  const p = await openPage('?seed=1&debug=1&uppdrag=0&hjalte=tjej');
  const r = await ev(p, () => {
    const G = window.__game, D = window.__dbg;
    G.quiet(true); G.clearDinos(); G.step(600);
    const ppl = D.crowd.people;
    // the point with the most people within 15 m
    let best = null, bn = -1;
    for (const a of ppl) { const n = ppl.filter((b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 15).length; if (n > bn) { bn = n; best = a; } }
    G.teleport(best.pos.x + 0.8, best.pos.z + 0.8, 0);
    G.step(30);
    const scared = () => D.crowd.people.filter((q) => q.state === 'startle' || q.state === 'flee' || q.state === 'cower' || q.state === 'hide').length;
    const before = scared();
    const near = D.crowd.people.filter((q) => Math.hypot(q.pos.x - best.pos.x, q.pos.z - best.pos.z) < 15).length;
    let shots = 0, most = before;
    G.setInput({ fire: true, aim: true });
    for (let i = 0; i < 40 && shots < 20; i++) { G.step(15); shots += G.events().filter((e) => e.name === 'shot').length; most = Math.max(most, scared()); }
    G.setInput(null);
    G.step(60); most = Math.max(most, scared());
    const dinoNear = D.dinos.filter((d) => !d.dead && Math.hypot(d.pos.x - best.pos.x, d.pos.z - best.pos.z) < 40).length;
    return { before, most, shots, near, dinoNear };
  });
  check('20 skott mitt bland folket skrämmer ingen', r.shots >= 20 && r.most <= r.before && r.dinoNear === 0, `${r.shots} skott, ${r.near} personer inom 15 m, rädda före ${r.before}, som mest ${r.most}, dinosaurier inom 40 m ${r.dinoNear}`);
  island.folk = r;
  await p.close();
}

// ---------------------------------------------------------------- into the houses
// Sol Art: a triceratops 9 m out that hunts her (4 m into the shop) is
// inside within 15 s; a T. rex with her 2.6 m in reaches in with its head
// more than 1.5 m and its body stays out (at most 0.65 m past the door line,
// never in a room). Spela igen afterwards: no broken door left.
if (!SKIP.has('hus')) {
  const p = await openPage('?seed=3&debug=1&uppdrag=0&hjalte=tjej');
  const sol = await ev(p, () => window.__game.interiors().find((q) => q.id === 'sol-art'));
  const [mx, mz] = sol.mid;
  const [ix, iz] = await ev(p, () => window.__dbg.level.interiors.find((q) => q.id === 'sol-art').inward);
  const along = [-iz, ix];
  const hunt = async (id) => ev(p, (id) => { const G = window.__game, d = window.__dbg.dinos.find((q) => q.id === id), h = window.__dbg.hero.pos; d.state = 'chase'; d.lastSeen = G.state().t; d.lastKnown = { x: h.x, z: h.z }; d.heading = Math.atan2(h.x - d.pos.x, -(h.z - d.pos.z)); }, id);
  await ev(p, () => { window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });
  await ev(p, ([x, z, h]) => window.__game.teleport(x, z, h), [mx + ix * 4, mz + iz * 4, (sol.heading + 180) % 360]);
  await settle(p);
  const tid = await ev(p, ([x, z]) => window.__game.spawnDino('trike', x, z), [mx - ix * 3.2 - along[0] * 9, mz - iz * 3.2 - along[1] * 9]);
  await hunt(tid);
  const tStart = await ev(p, () => window.__game.state().t);
  let inT = null;
  for (let i = 0; i < 15 * 4; i++) {
    const r = await ev(p, (id) => { const s = window.__game.step(15); const d = window.__dbg.dinos.find((q) => q.id === id); return { t: s.t, in: window.__game.interiorAt(d.pos.x, d.pos.z) }; }, tid);
    if (r.in === 'sol-art') { inT = r.t; break; }
  }
  await p.screenshot({ path: path.join(SHOTS, 'hus_trike.png') });
  check('triceratopsen jagar in i Sol Art och kommer in', inT !== null, inT !== null ? `inne efter ${(inT - tStart).toFixed(1)} s (högst 15)` : 'kom inte in på 15 s');
  // T. rex
  await ev(p, () => window.__game.clearDinos());
  await ev(p, ([x, z, h]) => window.__game.teleport(x, z, h), [mx + ix * 2.6, mz + iz * 2.6, (sol.heading + 180) % 360]);
  await ev(p, () => window.__game.step(30));
  const xid = await ev(p, ([x, z]) => window.__game.spawnDino('trex', x, z), [mx - ix * 3.2 - along[0] * 12, mz - iz * 3.2 - along[1] * 12]);
  await hunt(xid);
  let maxHead = -9, maxBody = -9, everIn = false;
  for (let i = 0; i < 25 * 4; i++) {
    const r = await ev(p, (id) => { window.__game.step(15); const d = window.__dbg.dinos.find((q) => q.id === id); return { br: d.br ? { headIn: d.br.headIn, bodyIn: d.br.bodyIn, phase: d.br.phase } : null, in: window.__game.interiorAt(d.pos.x, d.pos.z) }; }, xid);
    if (r.br && r.br.headIn !== undefined) { maxHead = Math.max(maxHead, r.br.headIn); maxBody = Math.max(maxBody, r.br.bodyIn); }
    if (r.in) everIn = true;
  }
  await p.screenshot({ path: path.join(SHOTS, 'hus_trex.png') });
  check('T. rex vid en dörr når in med huvudet men går inte in', maxHead > 1.5 && maxBody <= 0.65 && !everIn, `huvudet ${maxHead.toFixed(2)} m in, kroppen ${maxBody.toFixed(2)} m, i ett rum ${everIn}`);
  // Spela igen: the houses whole again
  const broken = await ev(p, () => window.__dbg.level.interiors.filter((q) => q._broken || q._navPatched).map((q) => q.id));
  await ev(p, () => { const G = window.__dbg.G; G.phase = 'won'; G.wonAt = G.t; });
  await ev(p, () => window.__game.step(90));
  await p.keyboard.press('Enter');
  const left = await ev(p, () => { window.__game.step(5); return window.__dbg.level.interiors.filter((q) => q._broken || q._navPatched).map((q) => q.id); });
  check('Spela igen lagar husen', broken.length > 0 && left.length === 0, `brutna före ${broken.join(', ')}, kvar efter ${left.join(', ') || 'inga'}`);
  island.hus = { inT, maxHead, maxBody, everIn, broken, left };
  await p.close();
}

// ---------------------------------------------------------------- the missions
// The bot (?uppdrag=test) plays missions 1 to 9 to the boat: "Ni kom undan",
// all nine in times, no console error. The goal line is in the control row
// while playing and hidden on the title. The beacons build no new programs.
// Försök igen in a mission puts her on its checkpoint. The star does not end
// the round with the missions on. The control row says what the keys do.
if (!SKIP.has('uppdrag')) {
  const p = await openPage('?seed=1&debug=1&uppdrag=kvall');   // (the evening's five: behind the switch since 2026-12-29)
  const goalTitle = await ev(p, () => ({ hidden: document.getElementById('goal').hidden || document.getElementById('keys').hidden, inKeys: document.getElementById('goal').parentElement.id }));
  await p.keyboard.press('Enter');
  await ev(p, () => window.__game.step(30));
  const goalPlay = await ev(p, () => { const e = document.getElementById('goal'); return { hidden: e.hidden || document.getElementById('keys').hidden, text: e.textContent }; });
  check('målraden syns i spel och inte på titeln, i kontrollraden', goalTitle.hidden && !goalPlay.hidden && goalPlay.text.length > 0 && goalPlay.text.length <= 45 && goalTitle.inKeys === 'keys', `titel dold ${goalTitle.hidden}, i spel "${goalPlay.text}"`);
  // keys: what the row says against what the game does
  const keysText = await ev(p, () => document.getElementById('keys').textContent.replace(/\s+/g, ' '));
  await p.keyboard.press('KeyC');
  const c1 = await ev(p, () => { window.__game.step(2); return window.__game.state().hide.crouch; });
  await p.keyboard.press('KeyC');
  const c2 = await ev(p, () => { window.__game.step(2); return window.__game.state().hide.crouch; });
  const want = ['W', 'S', 'A', 'D', 'Shift', 'Q', 'E', 'Klick', 'Mellanslag', 'C huka', 'F fasad', 'M musik', 'L eko'];
  const missingKeys = want.filter((k) => !keysText.includes(k));
  check('kontrollraden stämmer med tangenterna (C hukar)', c1 === true && c2 === false && missingKeys.length === 0, `C ${c1}/${c2}, saknas ${missingKeys.join(', ') || 'inget'}: "${keysText.slice(goalPlay.text.length).trim()}"`);
  // the star: a find, not the end
  const st0 = await ev(p, () => window.__game.state());
  const sp = st0.star.pos;
  // first beside it, so the nav window is over it (on the island it is a
  // 320 m window that moves with her)
  const near = await ev(p, ([x, z]) => { window.__game.teleport(x, z); return window.__game.approach(x, z); }, [sp[0], sp[2]]);
  if (near) {
    await ev(p, (n) => { window.__game.teleport(n[0], n[1], n[2]); window.__game.setInput({ forward: true, yaw: n[2] }); }, near);
    let found = false;
    for (let i = 0; i < 30 && !found; i++) found = await ev(p, () => window.__game.step(6).star.found);
    await ev(p, () => window.__game.setInput(null));
    const ph = await ev(p, () => window.__game.step(120).phase);
    check('stjärnan avslutar inte rundan med uppdragen på', found && ph === 'play', `hittad ${found}, fas ${ph}, stjärnan ${st0.star.id} (inte på ett uppdrags plats)`);
  } else check('stjärnan avslutar inte rundan med uppdragen på', false, 'ingen plats nära stjärnan');
  // programs: every mission's beacons, no new program
  const prog = await ev(p, () => { const out = []; for (let i = 0; i < 9; i++) { window.__game.mission(i); window.__game.step(20); out.push(window.__game.state().renderer.programs); } return out; });
  // Two programs for the helicopter's rotor when it first shows are known
  // and not solved (beacons.js warmKinds); nothing else may be built.
  check('fyrarna bygger inga nya program (utom helikopterns två)', Math.max(...prog) - prog[0] <= 2 && prog[prog.length - 1] <= prog[0] + 2, `program per uppdrag ${prog.join(', ')}`);
  // Försök igen in mission 3: on its checkpoint
  const r = await ev(p, () => {
    const G = window.__game, D = window.__dbg;
    G.mission(2); G.step(30);
    const cp = D.missions.checkpoint();
    D.G.phase = 'play'; D.hero.health = 1; D.hero.lastDamage = D.G.t;
    const near = D.dinos.find((d) => !d.dead) || null;
    return { cp };
  });
  const s1 = await ev(p, () => window.__game.state());
  for (let k = 0; k < 3; k++) await ev(p, ([x, z]) => window.__game.spawnDino('raptor', x, z), [s1.hero.x + 2 + k * 0.6, s1.hero.z + 1.5]);
  for (let i = 0; i < 80; i++) { const ph = await ev(p, () => window.__game.step(30).phase); if (ph === 'dead') break; }
  await ev(p, () => window.__game.step(120));
  if (await p.isVisible('#retry')) await p.click('#retry');
  const s2 = await ev(p, () => window.__game.step(3));
  check('Försök igen i ett uppdrag: på kontrollpunkten', s2.phase === 'play' && Math.hypot(s2.hero.x - r.cp.x, s2.hero.z - r.cp.z) < 1.5, `kontrollpunkt (${r.cp.x.toFixed(1)}, ${r.cp.z.toFixed(1)}), hon står på (${s2.hero.x}, ${s2.hero.z})`);
  await p.close();

  // the bot to the boat
  const b = await openPage('?seed=1&debug=1&uppdrag=test&hjalte=tjej');
  const wall = Date.now();
  let m = null, ended = false;
  for (let k = 0; k < 400; k++) {
    m = await ev(b, () => { const s = window.__game.step(120, 1 / 30); return { phase: s.phase, m: window.__game.missions() }; });
    if (m.phase === 'won' || (m.m && m.m.result === 'failed')) { ended = m.phase === 'won'; break; }
  }
  await ev(b, () => window.__game.step(60, 1 / 30));
  const h2 = await ev(b, () => document.querySelector('#won h2').textContent);
  await b.screenshot({ path: path.join(SHOTS, 'uppdrag_slut.png') });
  const ids = new Set((m.m.times || []).map((x) => x.id));
  check('uppdragen: boten når båten, "Ni kom undan"', ended && h2 === 'Ni kom undan' && ids.size === 9 && b.errs.length === 0, `${h2}, uppdrag ${[...ids].join(', ')}, ${((Date.now() - wall) / 1000).toFixed(0)} s vägg, fel ${b.errs.length}`);
  island.uppdrag = { goalPlay, keysText, prog, bot: { ended, h2, times: m.m.times } };
  await b.close();
}
fs.writeFileSync(path.join(SHOTS, 'ihop_island.json'), JSON.stringify(island, null, 1));


if (process.env.ISLAND_ONLY) {
  check('inga konsolfel och inga 404 (ön)', errors.length === 0 && missing404.filter((u) => !/favicon/.test(u)).length === 0, errors.slice(0, 5).concat(missing404).join(' | '));
  await browser.close();
  const failed = results.filter((x) => !x.ok).length;
  console.log(failed ? `${failed} av ${results.length} kontroller föll` : `alla ${results.length} kontroller gick igenom`);
  process.exit(failed ? 1 : 0);
}

// ================================================================ the game as on the slice, on the island
// The checks from the slice, run on the island with the missions off
// (uppdrag=0): they end the round on the star and count on the slice's five
// dinosaurs at the start. The places are the slice's (the island keeps its
// coordinates, Västerlånggatan, Kåkbrinken and the 20 shops).
// ---------------------------------------------------------------- girl
const t0 = Date.now();
await page.goto(BASE + '?seed=3&debug=1&uppdrag=0');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 90000 });
check('titel', true, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowLeft');
await page.keyboard.press('Enter');
let s = await run(2, 2);
check('välj tjej', s.phase === 'play' && s.hero.kind === 'tjej', `${s.phase} ${s.hero && s.hero.kind}, motor upplåst ${s.audio && s.audio.unlocked}`);

const start0 = s.hero;
// The real arrow key looks right (150 deg/s, eased in: about 139 deg in 1 s;
// the look goes the whole turn round her since 2026-12-14, before it stopped
// at 75 deg).
{
  const c0 = s.camHeading;
  await page.keyboard.down('ArrowRight');
  s = await run(60, 60);
  await page.keyboard.up('ArrowRight');
  const d = ((s.camHeading - c0) % 360 + 540) % 360 - 180;
  s = await run(30, 30);
  check('pil höger tittar åt höger', d > 130 && d <= 150.5, `${d.toFixed(1)}° på 1 s`);
}
const turnedBy = (a, b) => ((b - a) % 360 + 540) % 360 - 180;
// A held keeps turning her through a tap on the arrow beside it (the
// arrow's keyup cleared A's flag until 2026-10-29).
{
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [start0.x, start0.z, start0.heading]);
  s = await run(10, 10);
  await page.keyboard.down('KeyA');
  s = await run(30, 30);
  await page.keyboard.down('ArrowLeft');
  s = await run(6, 6);
  await page.keyboard.up('ArrowLeft');
  const h0 = s.hero.heading;
  s = await run(30, 30);
  const turned = turnedBy(h0, s.hero.heading);
  await page.keyboard.up('KeyA');
  s = await run(30, 30);
  check('A vrider henne, också efter en pil', turned < -80 && turned > -100, `${turned.toFixed(1)}° på 0,5 s med A nere efter pilen (180°/s)`);
}
// The Resident Evil 4 keys, on the real keyboard: E held aims (the camera
// comes in to 1.2 m and 45 deg), Q turns her 180 deg in 0.3 s, S + Shift
// too, and Space fires.
{
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [start0.x, start0.z, start0.heading]);
  s = await run(10, 10);
  await page.keyboard.down('KeyE');
  s = await run(20, 20);
  const ci = await g(() => window.__game.camInfo());
  await page.keyboard.up('KeyE');
  s = await run(30, 30);
  const co = await g(() => window.__game.camInfo());
  check('E siktar', ci.re4.aimK > 0.99 && Math.abs(ci.boom - 1.2) < 0.15 && Math.abs(ci.re4.fov - 45) < 0.5 && co.re4.aimK < 0.01 && s.acoustics === true,
    `bom ${ci.boom.toFixed(2)} m, fov ${ci.re4.fov.toFixed(1)}, ut igen ${co.re4.aimK.toFixed(2)}, ekot orört ${s.acoustics}`);
  const h0 = s.hero.heading;
  await page.keyboard.press('KeyQ');
  s = await run(24, 24);
  const q1 = turnedBy(h0, s.hero.heading);
  await page.keyboard.down('KeyS');
  s = await run(4, 4);
  const h1 = s.hero.heading;
  await page.keyboard.down('ShiftLeft');
  s = await run(24, 24);
  const q2 = turnedBy(h1, s.hero.heading);
  const backAfter = s.hero.speed;
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyS');
  s = await run(20, 20);
  check('Q och S + Shift vänder henne', Math.abs(Math.abs(q1) - 180) < 2 && Math.abs(Math.abs(q2) - 180) < 4 && backAfter < 0.5,
    `Q ${q1.toFixed(1)}°, S + Shift ${q2.toFixed(1)}°, fart efteråt med S kvar ${backAfter} m/s`);
  await drain();
  await page.keyboard.down('Space');
  // stepped here, not with run(): run() drains the events it would count
  s = await g(() => window.__game.step(30));
  await page.keyboard.up('Space');
  const ev = await drain();
  const shots = ev.filter((e) => e.name === 'shot').length;
  check('mellanslag skjuter', shots >= 1, `${shots} skott på 0,5 s`);
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [start0.x, start0.z, start0.heading]);
  s = await run(10, 10);
}

// The crowd: a raptor 6 m from a calm walker. Someone startles and flees,
// and someone runs in through a shop door.
{
  await g(() => window.__game.killAll());
  s = await run(300, 60);
  const calm = s.people.people.filter((q) => q.state === 'walk' || q.state === 'pause' || q.state === 'chat' || q.state === 'shop');
  const p = calm[0] || s.people.people[0];
  const spot = await g(([x, z]) => { const n = window.__dbg.level.nav; for (const r of [6, 5, 7, 4]) for (let a = 0; a < 16; a++) { const t = a * Math.PI / 8, px = x + Math.sin(t) * r, pz = z - Math.cos(t) * r; if (n.ok(px, pz, 2) && n.los(px, pz, x, z)) return [px, pz]; } return null; }, [p.x, p.z]);
  await g(([x, z]) => window.__game.teleport(x, z, 0), [spot[0] + 1, spot[1] + 1]);
  await g(([x, z]) => window.__game.spawnDino('raptor', x, z), spot);
  let fled = 0, inside = 0, screams = 0;
  for (let i = 0; i < 12; i++) {
    s = await run(30, 30);
    fled = Math.max(fled, s.people.people.filter((q) => q.state === 'startle' || q.state === 'flee' || q.state === 'cower' || q.state === 'hide').length);
    inside = Math.max(inside, s.people.people.filter((q) => q.inside).length);
    if (i === 3) await page.screenshot({ path: path.join(OUT, 'ihop_folk.png') });
  }
  screams = (voiced.get('people_scream_woman') || 0) + (voiced.get('people_scream_man') || 0) + (voiced.get('people_scream_child') || 0) + (voiced.get('people_gasp') || 0);
  check('folket flyr in i husen', fled >= 1 && inside >= 1, `${s.people.n} personer, ${fled} rädda, ${inside} inne, ${screams} skrik eller flämtningar`);
  // The raptor goes on hunting her for 8 s, paced, so its call is heard
  // (the first comes 4 to 12 s after it appears).
  // Meanwhile the crowd's screams and steps may not take voices from the
  // dinosaurs: no dinosaur sound dropped for the voice budget, and none
  // stolen by a people_ sound (engine state().drops and .stolen). Their
  // steps and breath are the engine's first to give way (priority 0.5,
  // engine.js prioOf) and do not count; calls, roars and attacks do.
  const DINO = /^(raptor|trex|trike)_(?!step$|breath$)/;
  const budget0 = { ...((s.audio && s.audio.drops && s.audio.drops.budget) || {}) };
  const stolenByPeople = new Set();
  s = await run(480, 30, (st) => {
    for (const e of (st.audio && st.audio.stolen) || []) { const [v, by] = e.split('<-'); if (DINO.test(v) && /^people_/.test(by)) stolenByPeople.add(e); }
    return st.hero.dead || (voiced.get('raptor_call') || 0) > 0;
  }, true);
  const budget1 = (s.audio && s.audio.drops && s.audio.drops.budget) || {};
  const dinoBudget = Object.keys(budget1).filter((k) => DINO.test(k) && (budget1[k] - (budget0[k] || 0)) > 0);
  check('folkets ljud tar inga röster från dinosaurierna', dinoBudget.length === 0 && stolenByPeople.size === 0,
    `budget ${dinoBudget.join(', ') || 0}, stulna ${[...stolenByPeople].join(', ') || 0}, raptor_call ${voiced.get('raptor_call') || 0}`);
  await g(() => window.__game.killAll());
  s = await retryIfDead();
  // back to the start for the run
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [start0.x, start0.z, start0.heading]);
  s = await run(2, 2);
}

// A raptor shot dead across a shop's doorway: two people hiding in that
// shop still get out when the calm sends them home (a corpse was solid to
// people only, and kept them in for good).
{
  const r = await g(() => {
    const G = window.__game, cr = window.__dbg.crowd, lv = window.__dbg.level;
    G.killAll();
    if (!cr) return { skip: true };
    cr.reset();
    const it = lv.interiors.find((q) => q.id === '7-eleven') || lv.interiors[0];
    const ip = cr._interiors().find((q) => q.it === it);
    const d = it.door, mx = (d[0][0] + d[1][0]) / 2, mz = (d[0][1] + d[1][1]) / 2;
    G.teleport(-80.53, 3.03, 154.3);
    const did = G.spawnDino('raptor', mx, mz);
    const rd = window.__dbg.dinos.find((q) => q.id === did);
    rd.heading = Math.atan2(it.inward[0], -it.inward[1]) + Math.PI / 2; rd._place();
    G.killAll();
    const ps = cr.people.filter((p) => p.kind === 'walker' && !p.leader && !p.mates).slice(0, 2);
    for (const p of ps) { p.place(ip.inside.x, ip.inside.z, 0); p.state = 'return'; p.inside = null; p._goHome(); }
    const outF = ps.map(() => -1);
    for (let f = 0; f < 60 * 25; f++) {
      G.step(1);
      ps.forEach((p, i) => { if (outF[i] < 0 && !lv.interiorAt(p.pos.x, p.pos.z)) outF[i] = f; });
      if (outF.every((v) => v >= 0)) break;
    }
    return { id: it.id, out: outF };
  });
  check('folk kommer ut förbi en död raptor i dörren', r.skip || (r.out.length === 2 && r.out.every((f) => f >= 0)), JSON.stringify(r));
  s = await run(2, 2);
}

// Run: 4 s jog, 4 s sprint along the spawn heading.
const p0 = { x: s.hero.x, z: s.hero.z };
await g(() => window.__game.setInput({ forward: true }));
s = await run(240);
await g(() => window.__game.setInput({ forward: true, sprint: true }));
s = await run(240);
await g(() => window.__game.setInput(null));
check('springa', Math.hypot(s.hero.x - p0.x, s.hero.z - p0.z) > 8, `${Math.hypot(s.hero.x - p0.x, s.hero.z - p0.z).toFixed(1)} m, fas ${s.phase}`);
if (s.phase === 'won') { s = await run(90); await page.click('#again'); s = await run(2, 2); }
s = await retryIfDead();

// Back to the spawn so the fights happen on Västerlånggatan.
await g(() => { window.__game.killAll(); window.__game.teleport(-80.53, 3.03, 154.3); });
s = await run(2, 2);
const h = s.hero.heading * Math.PI / 180;
const ahead = (d) => [s.hero.x + Math.sin(h) * d, s.hero.z - Math.cos(h) * d];

// Raptor 9 m ahead.
let rid = await g(([x, z]) => window.__game.spawnDino('raptor', x, z), ahead(9));
let r = await fireAt(rid);
check('skjut raptor till döds', r.killed, `${r.shots} skott på ${r.secs} s`);
// Shot dead stays dead: 60 s later it lies where it fell.
{
  const d0 = (await g(() => window.__game.state())).dinos.find((d) => d.id === rid);
  s = await run(3600, 120);
  const d1 = s.dinos.find((d) => d.id === rid);
  check('död raptor förblir död i 60 s', d0 && d1 && d1.dead && d1.hp <= 0 && Math.hypot(d1.x - d0.x, d1.z - d0.z) < 0.01, `${JSON.stringify(d0)} -> ${JSON.stringify(d1)}`);
  s = await retryIfDead();
}

// Shoot the facade with nothing to lock on: bullet_hit_wall and ricochet.
await g(() => window.__game.killAll());
s = await run(2, 2);
const wallYaw = (s.hero.heading + 90) % 360;
for (let i = 0; i < 8; i++) {
  await g((y) => window.__game.setInput({ fire: true, yaw: y }), wallYaw);
  await run(15, 15);
  await page.waitForTimeout(130); // ricochet has a 120 ms real-time interval
}
await g(() => window.__game.setInput(null));

// Triceratops 15 m ahead: bellow, snort, charge, impact, then shoot it dead.
s = await run(2, 2);
let tid = await g(([x, z]) => window.__game.spawnDino('trike', x, z), ahead(15));
s = await run(240, 20, null, true);
r = await fireAt(tid);
check('triceratops', r.killed, `${r.shots} skott på ${r.secs} s, hälsa ${r.health}`);
s = await retryIfDead();
await g(() => window.__game.teleport(-80.53, 3.03, 154.3));
// Full health before the T. rex (regen 8/s after 5 s): it bites for 35 and
// takes 20 shots, so a hero coming in from the triceratops at ~40 died first.
s = await run(1200, 60, (st) => st.hero.health >= 100);

// T. rex 14 m ahead: roar, steps, growl, attack, shoot it dead.
let xid = await g(([x, z]) => window.__game.spawnDino('trex', x, z), ahead(14));
s = await run(150, 15, null, true);
r = await fireAt(xid, 900);
check('T. rex', r.killed, `${r.shots} skott på ${r.secs} s, hälsa ${r.health}`);
s = await retryIfDead();

// Get killed by three raptors.
// Full health first (regen 8/s after 5 s), so the raptors get to breathe and bite.
await g(() => window.__game.killAll());
s = await run(1200, 60, (st) => st.hero.health >= 100);
for (let k = 0; k < 3; k++) await g(([x, z]) => window.__game.spawnDino('raptor', x, z), [s.hero.x + 2 + k * 0.6, s.hero.z + 1.5]);
s = await run(2400, 30, (st) => st.hero.dead, true);
check('bli dödad', s.hero.dead, `efter ${s.t} s speltid`);
check('musiken följer hotet', threatSeen.maxThreat > 0.9 && Math.max(threatSeen.layers.jakt || 0, threatSeen.layers.sequence || 0) > 0.5, JSON.stringify(threatSeen));
s = await run(120);
await page.screenshot({ path: path.join(OUT, 'ihop_dod.png') });
const starBefore = s.star && s.star.id;
const deadBefore = s.dinos.filter((d) => d.dead).map((d) => d.id);
const retryVisible = await page.isVisible('#retry');
if (retryVisible) await page.click('#retry');
s = await run(2, 2);
check('Försök igen', retryVisible && s.phase === 'play' && s.hero.health === 100 && s.star.id === starBefore, `fas ${s.phase}, hälsa ${s.hero.health}, stjärna ${starBefore} -> ${s.star.id}`);
// every one dead before lies dead after (the director's new arrivals live)
// (a body the director has cleared away is gone, not alive: the oldest are
// tidied when far and out of sight; a pooled body comes back with a new id)
const revived = deadBefore.filter((id) => { const d = s.dinos.find((x) => x.id === id); return d && !d.dead; });
check('Försök igen: de döda förblir döda', deadBefore.length > 0 && revived.length === 0, `${deadBefore.length} döda före, ${revived.length} levande efter, ${deadBefore.filter((id) => !s.dinos.some((x) => x.id === id)).length} städade`);

// Kim's switches with the real keys.
await g(() => window.__game.killAll());
const seen = [];
for (let i = 0; i < 5; i++) {
  await page.keyboard.press('KeyM');
  s = await run(2, 2);
  const id = s.music;
  // Give the candidate time to load and start (stems decode, sequencer samples).
  let st = null;
  for (let k = 0; k < 40; k++) {
    await page.waitForTimeout(250);
    st = await g(() => { window.__game.step(1); return window.__game.state().audio; });
    if (st && st.music && st.music.id === id && st.music.playing) break;
  }
  await drain();
  for (const m of st.missing || []) missingSeen.add(m);
  // Threat 1 for a moment: layers should follow.
  music[id] = { playing: !!(st.music && st.music.playing), kind: st.music.kind, layers: st.music.layers, missing: st.missing.length };
  seen.push(id);
}
check('M: alla musikkandidater', Object.keys(music).length >= 4 && Object.values(music).every((m) => m.playing), JSON.stringify(music));

const facades = [];
for (let i = 0; i < 2; i++) {
  await page.keyboard.press('KeyF');
  s = await run(2, 2);
  facades.push(s.facade + '/' + s.level.exposure);
}
check('F: båda fasaderna', facades.length === 2 && facades[0].split('/')[0] !== facades[1].split('/')[0], facades.join(' -> '));

// Echo per place, measured by the engine, with E off and on.
const lvl = { streets: await g(() => window.__dbg.level.data.streets.map((x) => ({ name: x.name, polyline: x.polyline }))) };
const kak = lvl.streets.filter((x) => x.name === 'Kåkbrinken').sort((a, b) => b.polyline.length - a.polyline.length)[0];
const kmid = kak.polyline[Math.floor(kak.polyline.length / 2)];
const echo = {};
for (const [name, x, z] of [['vasterlanggatan', -80.53, 3.03], ['kakbrinken', kmid[0], kmid[1]]]) {
  await g(([x, z]) => window.__game.teleport(x, z), [x, z]);
  s = await run(30, 30);
  await page.waitForTimeout(200);
  s = await run(2, 2);
  echo[name] = { zone: s.audio.zone, widthM: s.audio.widthM, flutterMs: s.audio.flutterMs, rt60: s.audio.rt60 };
}
// The echo is on L since 2026-10-29 (E aims).
await page.keyboard.press('KeyL');
s = await run(2, 2);
const eOff = s.acoustics === false && s.audio.acoustics === false;
await page.keyboard.press('KeyL');
s = await run(2, 2);
const eOn = s.acoustics === true && s.audio.acoustics === true;
check('L: eko av och på', eOff && eOn, JSON.stringify(echo));

// World sounds: 150 s of play with no dinos around; the director rings the
// bells once (they mean "they are coming").
await g(() => { window.__game.teleport(-80.53, 3.03, 154.3); window.__dbg.director.request('bells'); });
for (let i = 0; i < 15; i++) {
  await g(() => window.__game.killAll());
  s = await run(600, 60);
  await page.waitForTimeout(300); // world sounds have real-time min intervals
  s = await retryIfDead();
}
const black1 = await blackShare();

// Every shop: in through the door and out again.
{
  await g(() => window.__game.killAll());
  const ints = await g(() => window.__game.interiors());
  const res = [];
  for (const it of ints) { res.push(await walkInOut(it)); s = await retryIfDead(); await g(() => window.__game.killAll()); }
  const bad = res.filter((r) => r.inAt < 0 || r.cutIn !== r.id || r.outAt < 0 || r.cutOut !== null || r.house > 0 || r.snaps > 0);
  report_doors = res;
  check('in och ut genom alla butiksdörrar', ints.length >= 20 && bad.length === 0, `${ints.length - bad.length} av ${ints.length}` + (bad.length ? ', fel: ' + JSON.stringify(bad) : `, minsta frigång ${Math.min(...res.map((r) => r.minClear))} m`));
}

// ---------------------------------------------------------------- boy
await page.goto(BASE + '?seed=5&debug=1&uppdrag=0');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 90000 });
await page.keyboard.press('KeyK');
s = await run(2, 2);
check('välj kille', s.phase === 'play' && s.hero.kind === 'kille', `${s.phase} ${s.hero && s.hero.kind}`);
await g(() => window.__game.killAll());
const sp = s.star.pos;
let won = false;
// Walk onto the star from 2 m away, trying the four sides (some are inside a house).
// First a walkable spot in clear sight of it (indoor stars are in a room).
const near = await g(([x, z]) => { window.__game.teleport(x, z); return window.__game.approach(x, z); }, [sp[0], sp[2]]);
const tries = [[0, 2], [0, -2], [2, 0], [-2, 0]].map(([dx, dz]) => [sp[0] + dx, sp[2] + dz, (Math.atan2(-dx, dz) * 180 / Math.PI + 360) % 360]);
if (near) tries.unshift(near);
for (const [tx, tz, hd] of tries) {
  if (won) break;
  await g(([x, z, hh]) => window.__game.teleport(x, z, hh), [tx, tz, hd]);
  await g((hh) => window.__game.setInput({ forward: true, yaw: hh }), hd);
  for (let i = 0; i < 25 && !won; i++) { s = await run(6, 6); won = s.phase === 'won'; }
  await g(() => window.__game.setInput(null));
}
s = await run(90);
const wonText = (await page.textContent('#won-where')) || '';
await page.screenshot({ path: path.join(OUT, 'ihop_vinst.png') });
check('hitta stjärnan, vinst', won && wonText.includes(s.star.name), wonText);
if (won) { await page.click('#again'); s = await run(2, 2); }
check('Spela igen: alla dinosaurier tillbaka', won && s.phase === 'play' && s.dinos.length > 0 && s.dinos.every((d) => !d.dead), `${s.dinos.filter((d) => !d.dead).length} av ${s.dinos.length} lever`);

// Pilot pose in both facades (girl, like the Cycles renders).
await page.goto(BASE + '?seed=1&debug=1&hjalte=tjej&uppdrag=0');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 90000 });
// The Cycles renders have no dinosaurs: kill them and hide the bodies.
await g(() => window.__game.killAll());
await run(2, 2);
await g(() => { for (const d of window.__dbg.dinos) d.model.visible = false; });
// nor people: the crowd is hidden for the comparison pictures
await g(() => { const c = window.__dbg.crowd; if (c) { c.group.visible = false; } });
const pilot = {};
for (const f of ['puts', 'foto']) {
  await g((v) => { window.__game.setFacade(v); window.__game.pose('pilot'); }, f);
  await page.waitForTimeout(600);
  // The corner toast from the switch is not part of the comparison picture.
  await g(() => { document.getElementById('toast').classList.remove('show'); window.__game.pose('pilot'); });
  await page.waitForTimeout(700); // the toast fades out with a CSS transition
  await g(() => window.__game.pose('pilot'));
  await page.screenshot({ path: path.join(OUT, `slice_pilot_${f}.png`) });
  const st = await g(() => window.__game.state());
  pilot[f] = { renderer: st.renderer, level: st.level, camera: st.camera, black: await blackShare() };
  await g(() => window.__game.pose('pilot'));
}
await drain();
s = await g(() => window.__game.state());
for (const m of (s.audio && s.audio.missing) || []) missingSeen.add(m);

// ---------------------------------------------------------------- verdicts
const notVoiced = CONTRACT.filter((n) => !voiced.has(n));
const notRequested = CONTRACT.filter((n) => !requested.has(n) && !voiced.has(n));
check('alla 42 ljudnamn spelade av motorn', notVoiced.length === 0, notVoiced.length ? 'saknas: ' + notVoiced.join(', ') : `${CONTRACT.length} av ${CONTRACT.length}`);
check('state().missing tom', missingSeen.size === 0, [...missingSeen].join(', '));
// Pure black pixels stand in for NaN in the lighting, which blackens whole
// surfaces. The pilot pose shows about 0.6 % pure black (Cycles 0.3 %).
// 4.9 % in the first build with interiors came from the material patch
// (level.js litToo), not the level; the limit is back at 5 %.
const BLACK_MAX = 0.05;
check('ingen NaN', nanSeen.length === 0 && black1 < BLACK_MAX && pilot.puts.black < BLACK_MAX && pilot.foto.black < BLACK_MAX, `NaN ${nanSeen.length}, svart andel ${black1}, pilot ${pilot.puts.black}/${pilot.foto.black}`);
check('inga konsolfel och inga 404', errors.length === 0 && missing404.filter((u) => !/favicon/.test(u)).length === 0, errors.slice(0, 5).concat(missing404).join(' | '));

const report = {
  when: new Date().toISOString(), results, voiced: Object.fromEntries([...voiced].sort()), requested: Object.fromEntries([...requested].sort()),
  notVoiced, notRequested, threatSeen, doors: report_doors, audioEvents: [...audioEvents], missing: [...missingSeen], music, facades, echo, pilot, errors, http: missing404,
};
fs.writeFileSync(path.join(OUT, 'ihop_result.json'), JSON.stringify(report, null, 1));
await browser.close();
const failed = results.filter((x) => !x.ok).length;
console.log(failed ? `${failed} av ${results.length} kontroller föll` : `alla ${results.length} kontroller gick igenom`);
process.exit(failed ? 1 : 0);
