// The test hooks: window.__game (state, step, teleport, the cameras, the
// missions, the areas, perf) and, with ?debug=1, window.__dbg.

import * as THREE from 'three';
import { DEG, dist2 } from '../util.js';
import { WEAPON } from '../hero.js';
import { BITS } from '../nav.js';
import { GPU, RES, camera, occlusion, post, pvs, render, renderer, scene } from './render.js';
import { A, G, IN, W, dinoPool, events, params, saves, seed } from './state.js';
import { C, CUT, _vf, _vs, boomLimit, boomLimitWide, cameraTail, heroFade, houseCell, updateView } from './camera/common.js';
import { PROXY, PROXY_CITY, camClearance, proxyNear, proxyTiles } from './camera/proxy.js';
import { FAST, PERF, update } from './update.js';
import { setAcoustics, setMusic, setPaused, toggleFacade } from './input.js';
import { setTouch, touchState } from './touch.js';
import { damageHero, highlight, start } from './round.js';
import { R, RE, re4Reset, startQuickTurn } from './camera/re4.js';
import { laser } from './combat.js';
import { removeDino, spawnDino } from './animals.js';
import { crossTo } from './ferryflow.js';
import { enterRegion } from './area.js';
import { groundAt } from '../terrain.js';
import { updateCameraOld } from './camera/old.js';
import { joinRoom, leave, multiState, openRoom, putGuest } from './multi.js';

// ---------------------------------------------------------------- fast mode
// The bots' fast mode (docs/kod.md Snabbläget): __game.run(s) steps the game's clock as fast as the
// page allows with the frame's own dt, in slices of FAST.sliceMs between which the page's own work
// goes on (the island streams on its rAF loop, city.js), moves the nav window with her every frame
// as that loop does in real time, and waits, measured, whenever the streaming is behind her: a tile
// within FAST.r m not shown yet, the camera's proxy being built, an area swap on the ferry or a
// direct switch not done (the tiles and the proxy only with fast(true, { stream: true })).
// Nothing is drawn (draw() for a picture) and the sound is off.
const yieldTask = (() => { const ch = new MessageChannel(); const q = []; ch.port1.onmessage = () => q.shift()(); return () => new Promise((r) => { q.push(r); ch.port2.postMessage(0); }); })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
Object.assign(FAST, { r: 60, stream: false, sliceMs: 12, maxWaitMs: 30000, frames: 0, waited: {}, runs: 0 });
function behind() {
  if (G.t < (FAST.ignoreUntil || 0)) return null;
  if (G.phase === 'loading') return 'området';
  if (W.ferry && W.ferry.swapped && !W.ferry.ready) return 'färjan';
  // the tiles and the camera's proxy only when asked (fast(true, { stream: true })): they are
  // pictures and the camera's walls, and the bots played the same game without them (docs/kod.md)
  const L = A.level;
  if (!FAST.stream || !L || !W.hero) return null;
  if (L.tiles) for (const t of L.tiles) if (t.state !== 'shown' && t.state !== 'failed' && L._dist(t, W.hero.pos.x, W.hero.pos.z) <= FAST.r) return 'delar';
  if (PROXY.building) return 'kameran';
  return null;
}
function setFast(on) {
  on = !!on;
  if (on === FAST.on) return on;
  FAST.on = on;
  // muted, not suspended: with the engine's AudioContext suspended the genomspel's missions 4 and 5
  // took three times as long on the wall clock (why is not looked into)
  if (W.sound) W.sound.setMuted(on);
  if (!on) { G.manual = false; W.lastFrame = performance.now(); }
  return on;
}

// ---------------------------------------------------------------- test hooks
const r2 = (x) => Math.round(x * 100) / 100;
window.__game = {
  state() {
    const info = renderer.info;
    return {
      phase: G.phase, t: r2(G.t), seed, facade: G.facade, music: W.sound ? W.sound.musicId : null, acoustics: G.acoustics,
      level: A.level ? { source: A.level.source, variants: A.level.hasVariants(), lightmapped: A.level.lightmapped.length, baked: A.level.bakedCount(), toneMapping: renderer.toneMapping === THREE.AgXToneMapping ? 'agx' : 'aces', exposure: renderer.toneMappingExposure } : null,
      renderer: { calls: info.render.calls, triangles: info.render.triangles, textures: info.memory.textures, geometries: info.memory.geometries, programs: info.programs ? info.programs.length : null },
      hero: W.hero ? {
        kind: W.hero.kind, x: r2(W.hero.pos.x), z: r2(W.hero.pos.z), heading: r2(((W.hero.heading / DEG) % 360 + 360) % 360), health: r2(W.hero.health), dead: W.hero.dead,
        speed: r2(W.hero.speed), anim: { lower: W.hero.dominant, aim: r2(W.hero.aimW), shoot: r2(W.hero.shootW) },
      } : null,
      camHeading: r2(((G.camHeading / DEG) % 360 + 360) % 360),
      target: G.target ? G.target.id : null,
      threat: r2(G.threat),
      dinos: W.dinos.map((d) => ({ id: d.id, type: d.type, x: r2(d.pos.x), z: r2(d.pos.z), state: d.state, hp: d.hp, dead: d.dead })),
      star: G.star ? { id: G.star.id, name: G.star.name, pos: G.star.pos, found: G.starFound } : null,
      people: A.crowd ? A.crowd.state() : null,
      inside: A.level && A.level.inside ? A.level.inside.id : null,
      hide: A.hide ? A.hide.state() : null,
      doors: A.doors ? A.doors.state() : null,
      weapon: WEAPON, darts: W.darts ? W.darts.state() : null, goneSpawn: [...G.goneSpawn],
      paused: !!G.paused,
      city: !!(A.level && A.level.data && A.level.data.city),
      missions: !!A.missions,
      camera: { mode: 're4', pos: camera.position.toArray().map(r2), fov: r2(camera.fov), aspect: r2(camera.aspect), boom: r2(C.boom), yaw: r2(((C.yaw / DEG) % 360 + 360) % 360), pitch: r2(C.pitch / DEG), zoom: r2(C.zoom), inside: !!C.inside, proxy: PROXY.state, snaps: C.snaps },
      audioEngine: W.sound ? W.sound.real : false,
      audio: W.sound ? W.sound.state() : null,
    };
  },
  // (draw false: the loop's own frame draws it, one draw an animation frame as in play; scripts/ocklusion.mjs)
  step(n = 1, dt = 1 / 60, draw = true) {
    G.manual = true;
    for (let i = 0; i < n; i++) update(dt);
    if (draw) render();
    return this.state();
  },
  setInput(o) { IN.inputOverride = o ? { ...o } : null; },
  // the touch layer (touch.js): what shows and where, and on or off by hand
  touch(on) { if (on !== undefined) setTouch(on); return touchState(); },
  door() { return A.doors && W.hero ? A.doors.toggle(W.hero, W.dinos) : null; },
  los(ax, az, bx, bz) { return A.level.nav.los(ax, az, bx, bz); },
  doorNear() { const d = A.doors && W.hero ? A.doors.near(W.hero.pos.x, W.hero.pos.z) : null; return d ? { id: d.it.id, mid: [d.mid.x, d.mid.z], inward: [d.inw.x, d.inw.z], closed: d.closed } : null; },
  pause(on = true) { setPaused(on, 'test'); return !!G.paused; },
  dressing() { return A.dressing ? A.dressing.stats() : null; },
  lookInfo() { return { sky: !!W.sky, post: !!(post && post.on), dressing: !!A.dressing }; },
  start(kind = 'tjej') { highlight(kind); start(kind); },
  teleport(x, z, heading) {
    if (!W.hero) return;
    // on the island the nav window and the streaming go with her
    if (A.level.setFocus) { A.level.setFocus(x, z); A.level.nav.recentre(x, z, true); }
    W.hero.pos.set(x, 0, z);
    if (heading !== undefined) { W.hero.heading = heading * DEG; G.camHeading = G.ctrlHeading = heading * DEG; G.camYaw = G.camHeading; re4Reset(heading * DEG); }
    G.follow.copy(W.hero.pos);
    G.boom = null;
    G.camSnap = true;
    W.hero._place();
  },
  // Camera test hooks: a manual turn (counts as the player turning, so the
  // auto-follow waits a second), pitch and zoom; camInfo() unrounded.
  // With the Resident Evil 4 camera a turn turns her (at up to 720 deg/s,
  // the camera follows behind) and the pitch is a look up or down.
  turnCamera(deg = 0, pitchDeg = 0) {
    R.pendingTurn += deg * DEG; if (pitchDeg) { IN.lookDY += pitchDeg * DEG; } return true;
  },
  zoomCamera() { return false; },
  // Resident Evil 4: a look as from the mouse (degrees, up positive), and
  // a quick turn as from Q.
  look(deg = 0, upDeg = 0) { IN.lookDX += deg * DEG; IN.lookDY += upDeg * DEG; return true; },
  // a fixed view for pictures: pinCam([x, y, z], [tx, ty, tz]) in world metres, pinCam(null) lets go (render.js)
  pinCam(p, t) { G.camPin = p ? [p, t] : null; return !!G.camPin; },
  quickTurn() { if (R.aim || R.qt || !W.hero || W.hero.dead) return false; startQuickTurn(); return true; },
  camInfo() {
    const nav = A.level && A.level.nav;
    const p = camera.position;
    return {
      re4: { dbg: C.dbg, looked: !!R.looked, body: R.body / DEG, lookYaw: R.lookYaw / DEG, lookPitch: R.lookPitch / DEG, aimK: R.aimK, aim: R.aim, side: R.side, quick: !!R.qt, quickTurns: R.quickTurns, tall: R.tall / DEG, threatK: R.threatK, threatYaw: R.threatYaw / DEG, swing: (R.swing || 0) / DEG, fade: R.fade, fov: camera.fov, lift: C.lift || 0, laser: laser.dot.position.y > -40 },
      mode: 're4', x: p.x, y: p.y, z: p.z, yaw: C.yaw / DEG, heading: G.camHeading / DEG, ctrl: (G.ctrlHeading ?? 0) / DEG,
      pitch: C.pitch / DEG, boom: C.boom, zoom: C.zoom, lim: C.lim, inW: C.inW, followW: C.followW, snaps: C.snaps, crane: C.crane || 0, lift: C.lift || 0, overCut: CUT.over,
      clearance: PROXY.occ ? camClearance(p) : null, house: nav ? houseCell(p.x, p.z, true) : null, proxy: PROXY.state, proxyMs: PROXY.ms,
      hero: W.hero ? { x: W.hero.pos.x, z: W.hero.pos.z } : null,
    };
  },
  // Interiors for tests: id, house, the street point 1.5 m outside the
  // door's middle and the heading that walks in through it.
  interiors() {
    return (A.level.interiors || []).map((it) => {
      const d = it.door, [ix, iz] = it.inward || [0, 0];
      const mx = (d[0][0] + d[1][0]) / 2, mz = (d[0][1] + d[1][1]) / 2;
      return { id: it.id, name: it.name, house: it.house, door: [+(mx - ix * 1.5).toFixed(3), +(mz - iz * 1.5).toFixed(3)], mid: [mx, mz], heading: +((((Math.atan2(ix, -iz) / DEG) % 360) + 360) % 360).toFixed(2) };
    });
  },
  interiorAt(x, z) { const it = A.level.interiorAt ? A.level.interiorAt(x, z) : null; return it ? it.id : null; },
  // A walkable point for the hero 1 to 2 m from (x, z) in clear sight of it,
  // with the heading that faces it: [x, z, heading]. Null if none.
  approach(x, z) {
    const n = A.level.nav;
    for (const r of [1.5, 1.0, 2.0]) {
      for (let a = 0; a < 16; a++) {
        const t = (a * Math.PI) / 8, px = x + Math.sin(t) * r, pz = z - Math.cos(t) * r;
        if (n.ok(px, pz, BITS.hero) && n.gridLos(px, pz, x, z, BITS.hero)) return [px, pz, ((Math.atan2(x - px, -(z - pz)) / DEG) + 360) % 360];
      }
    }
    return null;
  },
  spawnDino(type, x, z) {
    const d = spawnDino(type, x, z);
    return d ? d.id : null;
  },
  // The director, the break-ins, the missions, the beacons, the evening, the
  // followers and hiding (docs/integration-drama.md, docs/slice-gomma.md).
  director: () => A.director.state(),
  debugFill: (type, n, ring) => A.director.debugFill(type, n, ring).map((d) => d.id),
  breach: (id, itId) => { const d = W.dinos.find((o) => o.id === id), it = (A.level.interiors || []).find((q) => q.id === itId); return !!(d && it && d.breach(it, G.t)); },
  onScreen(id) {
    const d = W.dinos.find((o) => o.id === id);
    if (!d || !d.model.visible || d.dead) return false;
    updateView();
    _vs.center.set(d.pos.x, (d.kind.height || 1.5) * 0.6, d.pos.z); _vs.radius = Math.max(1, (d.kind.height || 1.5) * 0.6);
    if (!_vf.intersectsSphere(_vs)) return false;
    // any of five points on the body in clear sight of the camera
    const c = camera.position, h = d.heading || 0, f = (d.kind.front || 1);
    for (const [ox, oz] of [[0, 0], [Math.sin(h) * f, -Math.cos(h) * f], [-Math.sin(h) * f, Math.cos(h) * f], [Math.cos(h) * 0.5, Math.sin(h) * 0.5], [-Math.cos(h) * 0.5, -Math.sin(h) * 0.5]]) {
      if (A.level.nav.los(c.x, c.z, d.pos.x + ox, d.pos.z + oz)) return true;
    }
    return false;
  },
  missions: () => (A.missions ? A.missions.state() : null),
  // the story (story.js): its state, a skip as from a key, and a moment played by hand for the pictures
  // (storyPlay('sms1' | 'sms2' | 'kaj') where she stands; the intro and the pier come by their own ways)
  story: () => (W.story ? W.story.state() : null),
  storySkip: () => { if (W.story) W.story.skip(); return W.story ? W.story.state() : null; },
  storyPlay: (id) => {
    const S = W.story;
    if (!S || S.active) return false;
    if (S.saves && S.saves.current && S.saves.current.story) delete S.saves.current.story[id]; else S.mem.delete(id);
    if (id === 'kaj') return S.harbourPhone();
    return S.interlude({ id: id === 'sms1' ? 'pharmarium' : 'radion' }, -1, () => {});
  },
  farm: () => (A.farm ? A.farm.state() : null),
  // the side quests (sido/index.js): their state, and the live object for the tests (interact, talk.next/choose, accept)
  side: () => (A.side ? A.side.state() : null),
  sido: () => A.side,
  // the areas and the ferry (region.js, ferry.js): where she is, a crossing,
  // a direct switch (resolves with its ms), and the memory for the leak check
  region: () => ({ id: A.region.id, base: A.level ? A.level.base : null, phase: G.phase, stats: G.regionStats || null, ferry: W.ferry ? W.ferry.state() : null }),
  ferry(to) {
    if (!W.ferry || !W.hero || G.phase !== 'play') return false;
    to = to || W.ferry.other(A.region.id);
    W.ferry.place(A.region.id, true);
    const g = W.ferry.gangway();
    this.teleport(g.x - g.p.nx * 1.2, g.z - g.p.nz * 1.2, ((Math.atan2(g.p.nx, -g.p.nz) / DEG) + 360) % 360);
    return crossTo(to);
  },
  enterRegion: (id) => enterRegion(id),
  // the swan lizard by the ferry (svanodla.js): its state, and the live object for the tests
  svan: () => (W.svan ? W.svan.status() : null),
  svanen: () => W.svan,
  // the bicycle (bike.js): its state, E as from the key, and the live object for the tests
  bike: () => (W.bike ? W.bike.state() : null),
  bikeAct: () => (W.bike ? W.bike.act() : false),
  cykeln: () => W.bike,
  // the three vehicles (vehicles.js): each one's state, E as from the touch button, and a live one ('bike', 'moto', 'car')
  rides: () => (W.rides ? W.rides.state() : null),
  rideAct: () => (W.rides ? W.rides.act() : false),
  fordon: (kind) => (W.rides ? W.rides.get(kind) : null),
  // Kastellholmen's things (kastellholmen.js): where they stand, and the ground's height (the hills) at a point
  kastell: () => (A.kastell ? A.kastell.state() : null),
  // the brontosaurs on Skeppsholmen (bronto.js) and the pterosaur by the ferry (flygodla.js), for the tests
  bronto: () => (A.bronto ? A.bronto.status() : null),
  brontos: () => A.bronto,
  flygodla: () => (W.flyg ? W.flyg.status() : null),
  flygodlan: () => W.flyg,
  ground: (x, z) => groundAt(x, z),
  mem() {
    const m = performance.memory, info = renderer.info;
    return { heap: m ? Math.round(m.usedJSHeapSize / 1048576 * 10) / 10 : null, textures: info.memory.textures, geometries: info.memory.geometries, programs: info.programs ? info.programs.length : null, objects: (() => { let n = 0; scene.traverse(() => n++); return n; })() };
  },
  mission: (i) => { A.missions.start(i, 'jump'); return A.missions.state(); },
  harbour: () => (W.harbour ? W.harbour.state() : null),
  titles: () => (W.announce ? W.announce.shown.slice() : []),
  // the profiles (save.js): state, the writes and the cloud done, a cloud row gone
  saves: { state: () => saves.state(), flush: () => saves.flush(), removeCloud: (id) => saves.removeCloud(id), sideDone: (id, stars) => saves.sideDone(id, stars) },
  beacons: () => W.beacons.state(),
  dusk: () => A.dusk.state(),
  setDusk: (k, s = 0) => A.dusk.set(k, s),
  followers: () => (A.crowd && A.crowd.followers ? A.crowd.followers.map((p) => ({ name: p.name, state: p.state, x: p.pos.x, z: p.pos.z })) : []),
  hide: () => (A.hide ? { ...A.hide.state(), spots: A.hide.spots.length, windowMoves: A.hide.windowMoves } : null),
  hideSpots: (id) => (A.hide ? (id ? A.hide.spots.filter((s) => s.interior === id) : A.hide.spots) : []),
  crouch(on = true) { return A.hide ? A.hide.setCrouch(on) : null; },
  immortal(on = true) { G.immortal = !!on; return G.immortal; },
  // a bite of n through the game's own damage (tests: she hardly dies of the animals since 2026-11-22)
  hurt(n = 10) { damageHero(n, null); return W.hero ? { health: W.hero.health, dead: W.hero.dead } : null; },
  auto(pts, o = {}) { G.auto = pts ? { pts, i: 0, loop: !!o.loop, sprint: !!o.sprint } : null; return !!G.auto; },
  fight(on = true) { G.fight = !!on; return G.fight; },
  // real time again after step() (frame-time measurements)
  realtime() { setFast(false); G.manual = false; W.lastFrame = performance.now(); return true; },
  // fast mode (above): on or off, and what it has done (frames, ms waited per reason)
  fast(on, o = {}) {
    if (o.stream !== undefined) FAST.stream = !!o.stream;
    if (o.r !== undefined) FAST.r = o.r;
    if (on !== undefined) setFast(on);
    return { on: FAST.on, stream: FAST.stream, r: FAST.r, frames: FAST.frames, runs: FAST.runs, waited: Object.fromEntries(Object.entries(FAST.waited).map(([k, v]) => [k, Math.round(v)])) };
  },
  // sec of game time in fast mode, frame by frame at dt; o.until(): stop early when it is true
  // (checked after every frame); o.draw: draw the last frame; o.state === false: return nothing
  async run(sec, o = {}) {
    const dt = o.dt || 1 / 60;
    let n = Math.max(0, Math.round(sec / dt)), i = 0;
    setFast(true);
    G.manual = true;
    FAST.runs++;
    while (i < n) {
      const w0 = performance.now();
      let why = behind();
      while (why && performance.now() - w0 < FAST.maxWaitMs) {
        const s0 = performance.now();
        await sleep(5);
        const ms = performance.now() - s0;
        FAST.waited[why] = (FAST.waited[why] || 0) + ms;
        why = behind();
      }
      // a tile that will not come: on without waiting for 10 s of game time, loudly
      if (why) { FAST.waited.gaveUp = (FAST.waited.gaveUp || 0) + 1; FAST.ignoreUntil = G.t + 10; console.warn('fast mode: still behind after ' + FAST.maxWaitMs + ' ms (' + why + ')'); }
      const t0 = performance.now();
      while (i < n && performance.now() - t0 < FAST.sliceMs) {
        update(dt);
        // the nav window follows her every frame, as the level's own loop moves it in real time
        if (A.level && A.level.focus && A.level.nav && A.level.nav.recentre) A.level.nav.recentre(A.level.focus.x, A.level.focus.z);
        i++; FAST.frames++;
        if (o.until && o.until()) { n = i; break; }
        if (behind()) break;
      }
      await yieldTask();
    }
    if (o.draw) render();
    return o.state === false ? null : this.state();
  },
  // a picture of where the game is now (fast mode draws nothing by itself)
  draw() { render(); return true; },
  // the loop's own drawing on or off, the game still in real time (?rita=0; scripts/flerspelare_spel.mjs)
  drawing(on) { if (on !== undefined) G.noDraw = !on; return !G.noDraw; },
  perf(reset = false, raw = false) {
    const q = (a, p) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2); };
    const out = { n: PERF.gap.length, gap: { p50: q(PERF.gap, 0.5), p95: q(PERF.gap, 0.95), p99: q(PERF.gap, 0.99), max: q(PERF.gap, 1) }, cpu: { p50: q(PERF.cpu, 0.5), p95: q(PERF.cpu, 0.95), max: q(PERF.cpu, 1) }, update: { p50: q(PERF.upd, 0.5), p95: q(PERF.upd, 0.95), max: q(PERF.upd, 1) }, over33: PERF.gap.filter((x) => x > 33.4).length, over50: PERF.gap.filter((x) => x >= 50).length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    if (raw) { out.gaps = PERF.gap.map((x) => +x.toFixed(1)); out.cpus = PERF.cpu.map((x) => +x.toFixed(2)); }
    if (reset) { PERF.gap.length = 0; PERF.cpu.length = 0; PERF.upd.length = 0; }
    return out;
  },
  // the dynamic resolution (render.js RES): the ratio now and the steps taken
  res: () => ({ ratio: RES.ratio, max: RES.max, min: RES.min, fixed: RES.fixed, steps: RES.steps.slice(), buffer: renderer.getDrawingBufferSize(new THREE.Vector2()).toArray() }),
  // what was left out behind nearer houses last frame: the baked visibility (pvs.js) where the
  // camera's cell is baked, else the per-tile queries (occlusion.js); on/off for the queries
  occlusion(on) {
    if (on !== undefined) occlusion.on = !!on;
    const p = pvs.stats;
    return { on: occlusion.on, ...occlusion.stats, pvs: p.active, pvsWhy: p.why, pvsCell: p.cell, pvsBytes: p.bytes, pvsFiles: p.files, tilesHidden: p.active ? p.tilesHidden : occlusion.stats.hidden, meshesHidden: p.active ? p.meshesHidden : 0, backdropHidden: p.active ? p.backdropHidden : 0, drawn: G.sceneDrawn, calls: G.sceneCalls };
  },
  // the GPU time per frame (render.js GPU): on, off, and the samples so far (reset empties them)
  gpu(on, reset = false) {
    if (on !== undefined) GPU.on = !!on;
    const out = GPU.ms.slice();
    if (reset) GPU.ms.length = 0;
    return { on: GPU.on, ext: GPU.ext === undefined ? null : !!GPU.ext, ms: out };
  },
  tiles: () => (A.level.tileState ? A.level.tileState() : null),
  cityStats: () => (A.level.stats ? { loads: A.level.stats.loads, drops: A.level.stats.drops, bytes: A.level.stats.bytes, initialMs: A.level.stats.initialMs, gen: A.level.nav.gen, failures: A.level.stats.failures || 0, failed: A.level.tiles.filter((t) => t.state === 'failed').length } : null),
  pool: () => ({ pool: dinoPool.length, live: W.dinos.filter((d) => !d.dead).length, dead: W.dinos.filter((d) => d.dead).length, zoneLive: [...G.zoneLive], zoneDead: [...G.zoneDead] }),
  // the director holds its arrivals and events (tests; release with false)
  quiet(on = true) { if (on) A.director.override({ arrivals: false }); else A.director.release(); return on; },
  autoState: () => (G.auto ? { i: G.auto.i, n: G.auto.pts.length } : null),
  // the proxy covers her and the tiles round her are shown (tests after a teleport)
  ready(r = 60) {
    const tilesOk = !A.level.tiles || A.level.tiles.every((t) => t.state === 'shown' || A.level._dist(t, W.hero.pos.x, W.hero.pos.z) > r);
    // and the proxy was built from every tile now shown in its square (a
    // proxy built while a tile was still loading lacks it)
    const proxyOk = PROXY.state === 'ready' && !PROXY.building && (!A.level.tiles || (dist2(PROXY.cx, PROXY.cz, W.hero.pos.x, W.hero.pos.z) <= PROXY_CITY.move
      && proxyTiles({ x0: PROXY.x0, z0: PROXY.z0, nx: PROXY.nx, nz: PROXY.nz }).map((t) => t.id).sort().join(',') === PROXY.sig));
    return tilesOk && proxyOk;
  },
  // every dinosaur back to the pool (tests)
  clearDinos() { for (const d of W.dinos.slice()) removeDino(d); G.fieldT = -99; return dinoPool.length; },
  killAll() {
    for (const d of W.dinos) while (!d.dead) d.hit(G.t, W.sound);
  },
  setFacade(v) { toggleFacade(v === 'foto' ? 'foto' : 'puts'); return G.facade; },
  setMusic(id) { setMusic(id); return id; },
  setAcoustics(on) { setAcoustics(on); return G.acoustics; },
  pose(name) {
    if (name !== 'pilot' || !W.hero) return false;
    // Pilot pose shared with the Cycles renders: hero at (-80.53, 0, 3.03), heading 154.3.
    W.hero.reset(new THREE.Vector3(-80.53, 0, 3.03), 154.3 * DEG);
    G.camHeading = G.ctrlHeading = 154.3 * DEG;
    re4Reset(154.3 * DEG);
    G.shake = 0;
    // Always the old camera, so the Cycles comparison stays the same picture;
    // the next step snaps the game camera back.
    heroFade(1);
    updateCameraOld(0, true);
    cameraTail(0, true);
    G.camSnap = true;
    render();
    return { camera: camera.position.toArray().map((v) => +v.toFixed(3)), fov: camera.fov, aspect: camera.aspect };
  },
  // multiplayer (multi.js, docs/multiplayer.md): its state, a room opened (resolves with the code),
  // a room joined with its code as from the title (resolves true when connected), and leaving
  multi: () => multiState(),
  multiOpen: () => openRoom(),
  multiJoin: (code, kind) => { if (kind) highlight(kind); return joinRoom(code); },
  multiLeave: () => leave(),
  multiPut: (seat, x, z, h) => putGuest(seat, x, z, h),
  events() {
    const out = events.splice(0, events.length);
    if (W.sound) for (const a of W.sound.engineEvents()) out.push({ src: 'audio', ...a });
    return out;
  },
};

if (params.get("debug")) window.__dbg = { scene, renderer, camera, post, occlusion, pvs, THREE, get level() { return A.level; }, get hero() { return W.hero; }, get audio() { return W.sound && W.sound.e; }, get dinos() { return W.dinos; }, get crowd() { return A.crowd; }, get hide() { return A.hide; }, get director() { return A.director; }, get missions() { return A.missions; }, get farm() { return A.farm; }, get ferry() { return W.ferry; }, get beacons() { return W.beacons; }, get dusk() { return A.dusk; }, get pool() { return dinoPool; }, get G() { return G; }, boomLimit, boomLimitWide, houseCell, proxyNear, camClearance, R, C, RE };
