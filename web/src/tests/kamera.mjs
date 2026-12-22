// The camera's judge, headless, frame by frame. Needs the dev server:
//   cd web && npm run dev            (http://127.0.0.1:5173)
//   node src/tests/kamera.mjs        (or npm run kamera)
// The camera is Resident Evil 4's over the shoulder (docs/re4-kamera.md).
// Scripted runs on the street: a straight run at a jog and a sprint, A and
// D turning her at a run and on the spot, the arrows looking round and
// letting go, aiming in and out, backing into a facade, Kåkbrinken with a
// quick turn, the rune corner with a full turn on D and looks up and down,
// a T. rex close in front. Then every shop door: in, back out, and a quick
// turn on the doorstep. Pass per run: the boom moves at most 0.3 m a frame
// (0.9 in a quick turn), no camera step relative to her over 0.15 m a frame
// outside a quick turn, the camera never stands in a house cell, no snaps,
// and the camera is at least 0.2 m (0.15 in a doorway) from the nearest
// voxel of the level proxy, and every fifth frame at least 0.12 m from the
// level's real meshes (26 rays). Judges of their own: the camera behind
// her back while she runs (degrees), the look springing back, the aim's
// in and out times, the T. rex's head in the picture. Then indoors: eight
// headings in the middle of every room (she is at most lightly faded, the
// camera is not in a house cell), and a full turn in every doorway with
// furniture or a door leaf between the camera and her in at most 2 of 180
// frames. Logs to
// blender/cache/kamera_result.json.
//
// On the whole island (the default level since 2026-10-29): the slice's runs
// keep their places (the island has the slice's coordinates), and four
// island runs are added (Stortorget, Mårten Trotzigs gränd, Skeppsbron,
// Prästgatan). The missions and the director are held (uppdrag=0, quiet),
// so nothing comes for her mid-run. After every teleport the test waits
// until the tiles within 60 m are shown and the camera proxy covers her
// (__game.ready). Doors and rooms: the slice's 20 shops, Storkyrkoskolan,
// Den Gyldene Freden and every 8th of the island's other interiors; with
// KAMERA_ALLA=1 all 100.

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const BASE = process.env.URL || 'http://127.0.0.1:5173/';

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(BASE + '?seed=1&debug=1&hjalte=tjej&uppdrag=0');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 120000 });
const g = (fn, arg) => page.evaluate(fn, arg);
for (let i = 0; i < 60; i++) {
  const s = await g(() => window.__game.camInfo());
  if (s.proxy === 'ready') break;
  await page.waitForTimeout(500);
}
// No dinosaurs (nothing to bite her mid-run, the director held); the people stay.
// The island's spawn zones are held too: quiet() holds only the director,
// and a zone woke a dinosaur by Klostervalvet whose steps shook the camera
// (2026-10-31: 0.155 m in 'dörr klostervalvet', 0.027 m of it the shake).
await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
// After a teleport: the tiles round her shown and the proxy over her.
async function settle(maxS = 25) {
  for (let i = 0; i < maxS * 4; i++) {
    if (await g(() => window.__game.ready(60))) return true;
    await page.waitForTimeout(250);
    await g(() => window.__game.step(1));
  }
  return false;
}

const results = [];
// minClear is to the nearest voxel centre of the camera proxy (0.25 m
// voxels). Through a 1.4 m doorway the camera passes closer: 0.175 m at
// Kryp In on 2026-10-29 with a clean picture (looked at), so doors get 0.15.
// The boom moves at most 0.3 m a frame (0.9 m in a quick turn), the camera
// at most 0.15 m a frame relative to her (Kim: the picture may not jump;
// her own running is not a jump), except in a quick turn. The mesh rays
// are the outside judge for clipping: the near plane's corners stand 0.11
// m out at 55 deg (0.12 at 60).
// (2026-10-31) Her chest (1.2 m) inside |ndc| 0.9 in every frame, outside a
// quick turn, the aim's zoom and a look up or down over 15 deg: the steps
// above are the follower's own cap plus a margin and could not fail while
// she was out of the picture at 30 fps. The steps are per 1/60 s: a run at
// 30 fps may step 0.3 m a frame. The lag behind the target (dbg.gov) is
// reported, not judged: a target that jumps (a house cut away) is no fault.
const LIMITS = { maxBoomStep: 0.3, maxBoomStepQuick: 0.9, maxRelStep: 0.15, houseFrames: 0, snaps: 0, minClear: 0.2, minClearDoor: 0.15, minMesh: 0.12, maxChestNdc: 0.9 };

// Frames: [n, input, extra] segments stepped in the page, camInfo per frame.
const segs = (list) => g((list) => {
  const G = window.__game, out = [];
  for (const [n, input, extra] of list) {
    if (input !== undefined) G.setInput(input);
    if (extra && extra.turn) G.turnCamera(extra.turn, extra.pitch || 0);
    if (extra && extra.look) G.look(extra.look[0], extra.look[1] || 0);
    if (extra && extra.quick) G.quickTurn();
    if (extra && extra.zoom) G.zoomCamera(extra.zoom);
    const fdt = (extra && extra.dt) || 1 / 60;
    for (let i = 0; i < n; i++) {
      if (extra && extra.turnPerFrame) G.turnCamera(extra.turnPerFrame, extra.pitchPerFrame || 0);
      if (extra && extra.lookPerFrame) G.look(extra.lookPerFrame[0], extra.lookPerFrame[1] || 0);
      if (extra && extra.toward) {
        // steered as with A and D: at most 3 deg a frame (180 deg/s), and
        // walking only once she faces the point within 30 deg
        const s = G.state(), [x, z] = extra.toward, c = G.camInfo();
        const want = Math.atan2(x - s.hero.x, -(z - s.hero.z)) * 180 / Math.PI;
        const d = ((want - c.re4.body) % 360 + 540) % 360 - 180;
        if (Math.hypot(x - s.hero.x, z - s.hero.z) > 0.3) G.turnCamera(Math.max(-3, Math.min(3, d)));
        G.setInput({ forward: Math.abs(d) < 30 && Math.hypot(x - s.hero.x, z - s.hero.z) > 0.3 });
      }
      G.step(1, fdt);
      const c = G.camInfo(), q = c.re4 || {};
      const D0 = window.__dbg, cv = new D0.THREE.Vector3(D0.hero.pos.x, 1.2, D0.hero.pos.z).project(D0.camera);
      // (without the camera's shake, a deliberate effect: main.js reports it)
      const sh = (q.dbg && q.dbg.shake) || [0, 0];
      const row = { x: c.x - sh[0], y: c.y - sh[1], z: c.z, boom: c.boom, clearance: c.clearance, house: c.house, snaps: c.snaps, hx: c.hero.x, hz: c.hero.z,
        yaw: c.yaw, gov: q.dbg && q.dbg.gov, catchup: q.dbg && q.dbg.catchup, dt: fdt, ndc: cv.z < 1 ? Math.max(Math.abs(cv.x), Math.abs(cv.y)) : 99, after: (() => { const L = window.__dbg && window.__dbg.R.lastCam; return L ? +(Math.hypot(L.px - c.hero.x, L.pz - c.hero.z) + Math.hypot(L.x - c.x, L.y - c.y, L.z - c.z)).toFixed(4) : null; })(), looked: q.looked || !!(extra && (extra.lookPerFrame || extra.look)), body: q.body, look: q.lookYaw, lookUp: q.lookPitch, aimK: q.aimK, quick: q.quick, fade: q.fade, fov: q.fov, speed: G.state().hero.speed };
      // every fifth frame: the nearest real level surface from the camera,
      // 26 rays (cut-away parts and hidden nodes left out)
      if (extra && extra.mesh !== false && i % 5 === 0) {
        const D = window.__dbg, T = D.THREE, L = D.level, rc = new T.Raycaster(), p = D.camera.position.clone();
        let near = 9;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) {
          if (!a && !b && !e) continue;
          rc.set(p, new T.Vector3(a, b, e).normalize()); rc.far = 1;
          const hs = rc.intersectObject(L.group, true).filter((h) => { for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return !L.isCutAway(h.point.x, h.point.y, h.point.z) && h.object.name !== 'shadow_catcher'; });
          if (hs.length) near = Math.min(near, hs[0].distance);
        }
        row.mesh = near;
      }
      out.push(row);
    }
  }
  G.setInput(null);
  return out;
}, list);

function judge(name, all, snaps0, clearMin = LIMITS.minClear) {
  let maxStep = 0, maxBoomStep = 0, maxRel = 0, maxRelAt = -1, minClear = 9, minMesh = 9, houseFrames = 0, boomBad = 0;
  let maxNdc = 0, maxNdcAt = -1, outFrames = 0, maxGov = 0, catchups = 0;
  all.forEach((r, i) => {
    maxGov = Math.max(maxGov, r.gov || 0);
    if (r.catchup) catchups++;
    if (r.quick || (r.aimK > 0.001 && r.aimK < 0.999) || Math.abs(r.lookUp || 0) > 15) return;
    if (r.ndc > maxNdc) { maxNdc = r.ndc; maxNdcAt = i; }
    if (r.ndc > LIMITS.maxChestNdc) outFrames++;
  });
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1], b = all[i];
    maxStep = Math.max(maxStep, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
    const bs = Math.abs(b.boom - a.boom) / ((b.dt || 1 / 60) * 60), q = a.quick || b.quick;
    // the aim's zoom (2.6 m to 1.2 m in 0.18 s, easeOutCubic as the spec
    // says) is a camera move of its own, not a jump
    const zoom = [a, b].some((r) => r.aimK > 0.001 && r.aimK < 0.999);
    maxBoomStep = Math.max(maxBoomStep, bs);
    if (bs > (q ? LIMITS.maxBoomStepQuick : LIMITS.maxBoomStep) + 1e-6) boomBad++;
    // relative to her: the camera's own move minus hers. A frame the player
    // looks in (mouse, trackpad, arrows) turns the view about her by the
    // look, as fast as the player turns it: there only what is not that
    // turn counts.
    let rel = Math.hypot((b.x - a.x) - (b.hx - a.hx), b.y - a.y, (b.z - a.z) - (b.hz - a.hz));
    if (b.looked) {
      const d = (b.yaw - a.yaw) * Math.PI / 180, ox = a.x - a.hx, oz = a.z - a.hz;
      const rx = ox * Math.cos(d) - oz * Math.sin(d), rz = oz * Math.cos(d) + ox * Math.sin(d);
      rel = Math.hypot(b.x - b.hx - rx, b.y - a.y, b.z - b.hz - rz);
    }
    // (per 1/60 s: compared at 60 fps)
    const relN = rel / ((b.dt || 1 / 60) * 60);
    if (!q && !zoom && relN > maxRel) { maxRel = relN; maxRelAt = i; }
  }
  let minClearAt = -1;
  all.forEach((r, i) => {
    if (r.clearance != null && r.clearance < minClear) { minClear = r.clearance; minClearAt = i; }
    if (r.mesh != null) minMesh = Math.min(minMesh, r.mesh);
    if (r.house) houseFrames++;
  });
  const snaps = all[all.length - 1].snaps - snaps0;
  const r = { name, frames: all.length, maxStep: +maxStep.toFixed(3), maxRelStep: +maxRel.toFixed(3), maxRelAt, maxBoomStep: +maxBoomStep.toFixed(3), minClear: +minClear.toFixed(3), minClearAt, minMesh: +minMesh.toFixed(3), houseFrames, snaps, maxChestNdc: +maxNdc.toFixed(2), maxChestNdcAt: maxNdcAt, chestOutFrames: outFrames, maxGov: +maxGov.toFixed(2), catchupFrames: catchups };
  // the frames round the largest step, when it is over the camera's own
  // 0.13 m cap (main.js FOLLOW.cap) or the limit; 'after' is how far she
  // or the camera moved after the camera's update in that frame
  if (maxRel > 0.1305) r.around = all.slice(Math.max(0, maxRelAt - 2), maxRelAt + 2).map((q) => ({ x: +q.x.toFixed(3), y: +q.y.toFixed(3), z: +q.z.toFixed(3), hx: +q.hx.toFixed(3), hz: +q.hz.toFixed(3), boom: +q.boom.toFixed(3), quick: q.quick, looked: q.looked, aimK: q.aimK, yaw: +q.yaw.toFixed(2), gov: q.gov, after: q.after }));
  r.ok = boomBad === 0 && maxRel <= LIMITS.maxRelStep + 1e-6 && houseFrames <= LIMITS.houseFrames && snaps <= LIMITS.snaps && minClear >= clearMin && minMesh >= LIMITS.minMesh && outFrames === 0;
  results.push(r);
  console.log((r.ok ? 'ok   ' : 'FAIL ') + JSON.stringify(r));
  return r;
}

// A judge of its own: name, pass, numbers.
function own(name, ok, detail) {
  const r = { name, ok: !!ok, ...detail };
  results.push(r);
  console.log((r.ok ? 'ok   ' : 'FAIL ') + JSON.stringify(r));
}
const wrapDeg = (d) => ((d % 360) + 540) % 360 - 180;

async function scenario(name, start, list) {
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, start);
  await settle();
  await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.step(30); }, start);
  const snaps0 = (await g(() => window.__game.camInfo())).snaps;
  const all = await segs(list);
  judge(name, all, snaps0);
  return all;
}

// Straight along Västerlånggatan through the bend, jog then sprint: the
// camera stays behind her back (the yaw against her heading), at most 5
// deg once she runs straight (the street bends: she is steered by a fixed
// heading here, so she runs along a wall at times).
{
  const all = await scenario('spring', [-80.53, 3.03, 154.3], [[240, { forward: true }], [300, { forward: true, sprint: true }]]);
  const off = all.slice(20).map((r) => Math.abs(wrapDeg(r.yaw - r.body)));
  own('bakom henne när hon springer', Math.max(...off) <= 5, { maxDeg: +Math.max(...off).toFixed(2), meanDeg: +(off.reduce((a, b) => a + b, 0) / off.length).toFixed(2) });
}
// A and D at a run and on the spot: the camera trails her turn by the 0.06
// s half-life (about 16 deg at 180 deg/s), and a little more where the
// swing waits for the boom by a wall; never more than 25.
{
  const all = await scenario('sväng', [-70.5, 23, 150], [[60, { forward: true, left: true }], [60, { forward: true, right: true }], [120, { right: true }], [60, { left: true }]]);
  const off = all.map((r) => Math.abs(wrapDeg(r.yaw - r.body)));
  let turned = 0;
  for (let i = 121; i < 240; i++) turned += wrapDeg(all[i].body - all[i - 1].body);
  // 2 s on D on the spot: 180 deg/s after the 0.1 s ease-in, about 351 deg
  own('A och D vrider henne, kameran bakom', Math.max(...off) <= 25 && Math.abs(turned - 351) < 8, { maxLagDeg: +Math.max(...off).toFixed(1), turnedOnD2s: +turned.toFixed(1) });
}
// Look with the arrows and let go: the look holds while she stands, then
// springs back once she moves, 0.6 s after the last look, and is under 5
// deg within 2.4 s. Holding W with the look aside turns her toward it.
// (2.4 s and 150 frames of backing, not 1.7 s and 120, since 2026-12-14:
// the look has no limit at 75 deg any more, so a second on the arrow takes
// it to about 150 deg, and it comes back from there at 240 deg/s before
// the half-life takes over. The whole turn has its own judge,
// scripts/kamera_varv.mjs.)
{
  const all = await scenario('titt', [-70.5, 23, 150], [[60, { turnLeft: true }], [150, { back: true }], [30, {}], [60, { turnRight: true }], [60, { forward: true }], [40, {}, { lookPerFrame: [0, 1] }], [60, {}, { lookPerFrame: [0, -1.5] }]]);
  const held = all[59].look, start = 60;
  const early = Math.abs(all[start + 30].look);          // 0.5 s after the arrow is let go
  let back = -1;
  for (let i = start; i < start + 150; i++) if (Math.abs(all[i].look) < 5) { back = (i - start) / 60; break; }
  const w = all[359];                                    // look right 60 frames, then W 60 frames
  own('titten fjädrar tillbaka', held < -60 && early > 50 && back > 0.6 && back <= 2.4, { heldDeg: +held.toFixed(1), after05sDeg: +early.toFixed(1), under5degAfterS: back });
  own('W svänger henne mot blicken', all[299].look > 60 && Math.abs(w.look) < 2, { lookBeforeW: +all[299].look.toFixed(1), lookAfterW: +w.look.toFixed(2), bodyTurnedDeg: +wrapDeg(w.body - all[299].body).toFixed(1) });
  const ups = all.slice(360).map((r) => r.lookUp);
  own('titt upp och ner inom gränserna', Math.max(...ups) <= 45.01 && Math.min(...ups) >= -35.01, { maxUp: +Math.max(...ups).toFixed(1), minUp: +Math.min(...ups).toFixed(1) });
}
// Aim in and out: aimK past 0.95 within 0.18 s (one frame of slack), under
// 0.05 within 0.25 s, the fov 45 deg at full aim. Strafing while aiming.
{
  const all = await scenario('sikte', [-75, 13, 155], [[30, { aim: true }], [60, { aim: true, left: true }], [30, {}], [20, { aim: true }], [6, {}], [30, { aim: true, forward: true }], [30, {}]]);
  const inAt = all.findIndex((r) => r.aimK >= 0.95) / 60;
  const outFrom = 90, outAt = all.slice(outFrom).findIndex((r) => r.aimK <= 0.05) / 60;
  own('siktet in och ut', inAt > 0 && inAt <= 0.18 + 1 / 60 && outAt > 0 && outAt <= 0.25 + 1 / 60 && Math.abs(all[29].fov - 45) < 0.5, { inS: +inAt.toFixed(3), outS: +outAt.toFixed(3), fovAim: +all[29].fov.toFixed(1) });
}
await scenario('vägg', [-62.5, 37.5, 150], [[200, { forward: true, right: true }], [120, { back: true }], [120, { right: true }]]);
// Kåkbrinken, then a quick turn in the alley and back out.
{
  const all = await scenario('gränd', [-63.8, 41.5, 110], [[200, { forward: true }], [40, {}, { quick: true }], [200, { forward: true }]]);
  const q = all.filter((r) => r.quick).length / 60;
  own('snabbvändning 180° på 0,3 s', Math.abs(wrapDeg(all[239].body - all[199].body)) > 179 && q >= 0.27 && q <= 0.34, { turnedDeg: +wrapDeg(all[239].body - all[199].body).toFixed(1), quickS: +q.toFixed(3) });
}
// The rune corner: a full turn on D, looks up and down at once.
await scenario('snurr', [-45.5, 31.5, 150], [[130, { right: true }], [20, {}, { lookPerFrame: [0, 2] }], [120, { right: true }], [30, {}, { lookPerFrame: [0, -2] }], [130, { left: true }]]);
// The same at 30 and 20 fps (2026-10-31: the follower's cap was per frame,
// and at 30 fps she was out of the picture in 105 of 165 frames; Kim's
// computer ran the game at 30 fps on battery). Same game seconds.
for (const fps of [30, 20]) {
  const dt = 1 / fps, f = (n) => Math.round(n * fps / 60);
  await scenario(`spring ${fps} bilder/s`, [-80.53, 3.03, 154.3], [[f(240), { forward: true }, { dt }], [f(300), { forward: true, sprint: true }, { dt }]]);
  await scenario(`sväng ${fps} bilder/s`, [-70.5, 23, 150], [[f(60), { forward: true, left: true }, { dt }], [f(60), { forward: true, right: true }, { dt }], [f(120), { right: true }, { dt }], [f(60), { left: true }, { dt }]]);
  await scenario(`snurr ${fps} bilder/s`, [-45.5, 31.5, 150], [[f(130), { right: true }, { dt }], [f(120), { right: true }, { dt }], [f(130), { left: true }, { dt }]]);
  // the judge's lag probe: D on the spot, W+D, A, Shift+W+A
  await scenario(`följaren ${fps} bilder/s`, [-62.5, 37.5, 150], [[f(120), { right: true }, { dt }], [f(90), { forward: true, right: true }, { dt }], [f(60), { left: true }, { dt }], [f(60), { forward: true, sprint: true, left: true }, { dt }]]);
}
// A T. rex 3.5 m in front of her: the view tilts up to show its head (the
// top of the picture reaches 1.2 times its height), and widens.
{
  await g(([x, z, h]) => { const G = window.__game; G.setInput(null); G.teleport(x, z, h); G.step(10); const s = G.state(), hh = s.hero.heading * Math.PI / 180; window.__trex = G.spawnDino('trex', s.hero.x + Math.sin(hh) * 3.5, s.hero.z - Math.cos(hh) * 3.5); for (const d of window.__dbg.dinos) if (d.id === window.__trex) d.model.visible = true; }, [-75, 13, 155]);
  const r = await g(() => {
    const G = window.__game, D = window.__dbg; let best = -1, tall = 0, fov = 0;
    for (let i = 0; i < 50; i++) {
      G.step(1);
      const d = D.dinos.find((x) => x.id === window.__trex);
      if (!d) break;
      const head = new D.THREE.Vector3(d.pos.x, d.kind.height * 1.2, d.pos.z).project(D.camera);
      best = Math.max(best, i); const c = G.camInfo();
      if (i === 49) { tall = c.re4.tall; fov = c.re4.fov; window.__trexHead = head.y; }
    }
    return { tall, fov, headNdcY: window.__trexHead };
  });
  own('T. rex nära: kameran tittar upp', r.headNdcY < 1 && r.tall > 0 && r.fov > 55, { tallDeg: +r.tall.toFixed(1), fov: +r.fov.toFixed(1), headTopNdcY: +r.headNdcY.toFixed(2) });
  await g(() => window.__game.clearDinos());
}

// The island: a run across Stortorget, into Mårten Trotzigs gränd (the
// narrowest alley, 0.9 m) with a quick turn, along the open quay at
// Skeppsbron with turns, and down Prästgatan (places from web/tests/level.html).
await scenario('ö Stortorget', [-12.0, -3.2, 251.8], [[180, { forward: true }], [120, { forward: true, right: true }], [180, { forward: true, sprint: true }]]);
await scenario('ö Mårten Trotzigs gränd', [107.05, 239.14, 17.7], [[240, { forward: true }], [40, {}, { quick: true }], [200, { forward: true }]]);
await scenario('ö Skeppsbron', [287.2, 1.7, 4.7], [[240, { forward: true, sprint: true }], [120, { left: true }], [180, { forward: true }]]);
await scenario('ö Prästgatan', [-14.8, 73.5, 137.8], [[300, { forward: true }], [40, {}, { quick: true }], [120, { forward: true }]]);

// Q with her face 0.5 m from a facade, so that the turn puts her back to it
// (player judge 2026-10-30: at Brunos Bildverkstad the camera ended over her
// head and her back and head were under the picture). 20 street facades
// spread over the island. After 1 s her chest (1.2 m) is inside the picture
// (|ndc| < 0.9), and in the turn she is never faded under 0.85.
if (!process.env.KAMERA_UTAN_Q) {
  const spots = await g(() => {
    const D = window.__dbg, L = D.level, nav = L.nav, walls = L.data.walls, n = (L.data.wall_groups && L.data.wall_groups.street) || walls.length;
    const cand = [];
    for (let i = 0; i < n; i++) {
      const [x1, z1, x2, z2] = walls[i], len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 3) continue;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
      for (const sg of [1, -1]) {
        const px = mx + nx * sg * 0.5, pz = mz + nz * sg * 0.5;
        const okHere = (x, z) => { const c = Math.floor((x - nav.fx0) / nav.cell), r = Math.floor((z - nav.fz0) / nav.cell); return c >= 0 && r >= 0 && c < nav.fw && r < nav.fh && (nav.full[r * nav.fw + c] & 1); };
        if (okHere(px, pz) && okHere(mx + nx * sg * 2.5, mz + nz * sg * 2.5) && !okHere(mx - nx * sg * 0.5, mz - nz * sg * 0.5)) {
          cand.push([+px.toFixed(2), +pz.toFixed(2), +(Math.atan2(-nx * sg, nz * sg) * 180 / Math.PI + 360).toFixed(1) % 360]);
          break;
        }
      }
    }
    const out = [];
    for (let k = 0; k < 20; k++) out.push(cand[Math.floor((k + 0.5) * cand.length / 20)]);
    return out;
  });
  const bad = [];
  let worstFade = 1, worstNdc = 0;
  for (const [x, z, hd] of spots) {
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, hd]);
    await settle();
    const r = await g(([x, z, h]) => {
      const G = window.__game, D = window.__dbg;
      G.teleport(x, z, h); G.step(40); G.quickTurn();
      let minFade = 1;
      for (let i = 0; i < 60; i++) { G.step(1); minFade = Math.min(minFade, G.camInfo().re4.fade); }
      const v = new D.THREE.Vector3(D.hero.pos.x, 1.2, D.hero.pos.z).project(D.camera);
      return { minFade, nx: v.x, ny: v.y, swing: G.camInfo().re4.swing };
    }, [x, z, hd]);
    worstFade = Math.min(worstFade, r.minFade);
    worstNdc = Math.max(worstNdc, Math.abs(r.nx), Math.abs(r.ny));
    if (r.minFade < 0.85 || Math.abs(r.nx) >= 0.9 || Math.abs(r.ny) >= 0.9) bad.push({ at: [x, z, hd], fade: +r.minFade.toFixed(2), ndc: [+r.nx.toFixed(2), +r.ny.toFixed(2)], swing: +r.swing.toFixed(0) });
  }
  own('Q med ryggen mot fasaden: hon syns', bad.length === 0, { spots: spots.length, worstFade: +worstFade.toFixed(2), worstChestNdc: +worstNdc.toFixed(2), bad });
}

// Every shop: from 1.5 m outside the door 1.2 s in, 0.3 s standing, back
// out toward the door point, then a quick turn on the doorstep.
// the slice's 20 shops (germania is not in city.json: 19 of them are on the island)
const SLICE_SHOPS = ['theodore-s-home', 'germania', '7-eleven', 'kryp-in', 'giovanni', 'runsten', 'art-and-craft', 'sara-s-art-and-coffee', 'sol-art', 'epall', 'pane-fresco', 'brunos-bildverkstad', 'vaxlingskontor-1097711820', 'poizen', 'krans', 'kakbrinken', 'ewa-i-walla', 'presentbutik-1097711834', 'money-change', 'le-mirage'];
// KAMERA_SNABB=1: the street runs only, no doors and rooms
const allInts = process.env.KAMERA_SNABB ? [] : await g(() => window.__game.interiors());
// KAMERA_BARA=id,id: only those interiors (for a rerun of a few)
const only = process.env.KAMERA_BARA ? process.env.KAMERA_BARA.split(',') : null;
const ints = only ? allInts.filter((it) => only.includes(it.id)) : process.env.KAMERA_ALLA ? allInts : allInts.filter((it, i) => SLICE_SHOPS.includes(it.id) || /storkyrkoskolan|gyldene/.test(it.id) || i % 8 === 0);
console.log(`     ${ints.length} av ${allInts.length} interiörer`);
for (const it of ints) {
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [it.door[0], it.door[1], it.heading]);
  await settle();
  await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.step(2); }, [it.door[0], it.door[1], it.heading]);
  const snaps0 = (await g(() => window.__game.camInfo())).snaps;
  const all = await segs([[72, { forward: true, yaw: it.heading }], [20, null], [160, null, { toward: it.door }], [1, null], [60, null, { quick: true }]]);
  judge('dörr ' + it.id, all, snaps0, LIMITS.minClearDoor);
}

// Indoors, standing still in the middle of each room: eight headings, 90
// frames each. She is at most lightly faded (85 % or more: the camera about
// 0.85 m or more from her head; it fades from 0.9 m) and the camera is not
// in a house cell. The free orbit also had to keep a 2 m boom; the
// Resident Evil 4 camera is 1.8 m indoors and draws in where the room is
// shorter, rising under the ceiling instead, so the boom is reported, not
// judged.
const IN = { minBoom: 0, minFade: 0.85 };
for (const it of ints) {
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [it.mid[0], it.mid[1], it.heading]);
  await settle();
  const r = await g((id) => {
    const G = window.__game, D = window.__dbg, lv = D.level, n = lv.nav;
    const q = lv.interiors.find((x) => x.id === id);
    const rooms = (q.rooms && q.rooms.length ? q.rooms.map((r) => r.poly) : [q.poly]);
    const out = [];
    for (const poly of rooms) {
      let cx = 0, cz = 0; for (const p of poly) { cx += p[0]; cz += p[1]; } cx /= poly.length; cz /= poly.length;
      let pt = null;
      // (out to 8 m: in the large L-shaped rooms of Formosa and Mäster
      // Olofsgården no walkable point lies within 3 m of the centroid)
      for (let rad = 0; rad < 8 && !pt; rad += 0.25) for (let a = 0; a < 16 && !pt; a++) {
        const x = cx + Math.sin(a * Math.PI / 8) * rad, z = cz - Math.cos(a * Math.PI / 8) * rad;
        if (n.ok(x, z, 1) && n.ok(x + 0.4, z, 1) && n.ok(x - 0.4, z, 1) && n.ok(x, z + 0.4, 1) && n.ok(x, z - 0.4, 1) && G.interiorAt(x, z) === id) pt = [x, z];
      }
      if (!pt) continue;
      G.setInput(null); G.teleport(pt[0], pt[1], 0); G.step(60);
      for (let k = 0; k < 8; k++) {
        G.turnCamera(45); G.step(90);
        const c = G.camInfo();
        out.push({ at: pt.map((v) => +v.toFixed(2)), h: k * 45 + 45, boom: +c.boom.toFixed(2), y: +c.y.toFixed(2), fade: +(D.hero.camFade ?? 1).toFixed(2), house: c.house });
      }
    }
    return out;
  }, it.id);
  if (!r.length) { results.push({ name: 'inne ' + it.id, ok: false, why: 'ingen gångbar punkt i rummet' }); console.log('FAIL inne ' + it.id + ' ingen punkt'); continue; }
  const minB = Math.min(...r.map((x) => x.boom)), minF = Math.min(...r.map((x) => x.fade)), house = r.filter((x) => x.house).length;
  const ok = minB >= IN.minBoom && minF >= IN.minFade && house === 0;
  const row = { name: 'inne ' + it.id, headings: r.length, minBoom: minB, minFade: minF, minY: Math.min(...r.map((x) => x.y)), house, ok };
  if (!ok) row.worst = r.filter((x) => x.boom < IN.minBoom || x.fade < IN.minFade).slice(0, 3);
  results.push(row);
  console.log((ok ? 'ok   ' : 'FAIL ') + JSON.stringify(row));
}

// In each doorway, a full turn at 2 deg per frame: a ray from the camera to
// her chest may not meet a furniture or door mesh that is not cut away (the
// open door leaves stood in the opening and hid her, 2026-10-29).
for (const it of ints) {
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [it.mid[0], it.mid[1], it.heading]);
  await settle();
  const r = await g((it) => {
    const G = window.__game, D = window.__dbg, T = D.THREE, L = D.level;
    G.setInput(null); G.teleport(it.mid[0], it.mid[1], it.heading); G.step(60);
    const rc = new T.Raycaster(); let hit = 0; const names = {};
    for (let i = 0; i < 180; i++) {
      G.turnCamera(2); G.step(1);
      const cam = D.camera.position.clone(), hp = new T.Vector3(D.hero.pos.x, 1.1, D.hero.pos.z);
      rc.set(cam, hp.clone().sub(cam).normalize()); rc.far = Math.max(0, cam.distanceTo(hp) - 0.3);
      const hs = rc.intersectObject(L.group, true).filter((h) => { for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return /^int_props/.test(h.object.name) && !L.isCutAway(h.point.x, h.point.y, h.point.z); });
      if (hs.length) { hit++; names[hs[0].object.name] = (names[hs[0].object.name] || 0) + 1; }
    }
    return { hit, names };
  }, it);
  // At most 2 of 180 frames: the Resident Evil 4 camera stands low in the
  // doorway, and in 3 of 20 doors an open door leaf against the room's wall
  // (outside the cut, level.js) passes 0.36 m beside the lens edge-on for
  // one frame of the turn (2026-10-29, looked at). The free orbit had 0.
  const row = { name: 'dörrblad ' + it.id, blocked: r.hit, names: r.names, ok: r.hit <= 2 };
  results.push(row);
  console.log((row.ok ? 'ok   ' : 'FAIL ') + JSON.stringify(row));
}

fs.writeFileSync(path.join(OUT, 'kamera_result.json'), JSON.stringify({ when: new Date().toISOString(), limits: LIMITS, results, errors }, null, 1));
await browser.close();
const failed = results.filter((r) => !r.ok).length + (errors.length ? 1 : 0);
if (errors.length) console.log('FAIL konsolfel', errors.slice(0, 5).join(' | '));
console.log(failed ? `${failed} av ${results.length} körningar föll` : `alla ${results.length} körningar gick igenom`);
process.exit(failed ? 1 : 0);
