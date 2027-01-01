// One frame of the game (update) and the loop (frame): the hero, the
// animals, the star, the threat, the camera, the people, the director, the
// missions, the ferry and the sound, in that order. The test bots steer here.

import { DEG, clamp, damp, dampAngle, dist2, headingOf, wrap } from '../util.js';
import { BITS } from '../nav.js';
import { groundAt } from '../terrain.js';
import { holeUniforms } from '../level.js';
import { $, A, AD_STRAFE, G, IN, W, goalEl, goneQueue, healthEl, heard, heroes, keysEl, log, rng, tmpA } from './state.js';
import { R, re4Controls } from './camera/re4.js';
import { damageHero, layoutLabels } from './round.js';
import { adaptResolution, camera, render, renderer } from './render.js';
import { RYCK, frameTick, note } from '../ryck.js';
import { WORK } from '../budget.js';
import { crossTo, pierHere, placeFerry, updateFerry } from './ferryflow.js';
import { currentInput } from './input.js';
import { findTarget, shoot, updateLaser } from './combat.js';
import { activateZones, removeDino, updateFields } from './animals.js';
import { updateCamera } from './camera/index.js';
import { checkCamProxy } from './camera/proxy.js';
import { inView, indoorLight, updateView, view } from './camera/common.js';

// The work after the frame shares a budget only when frames are drawn in their own time (budget.js).
WORK.stepped = () => G.manual;

// ---------------------------------------------------------------- world sounds
const WORLD = [['gull_call', 44], ['pigeon_flutter', 24], ['sign_creak', 14], ['wind_gust', 18]];
function worldSounds() {
  // The church bells are the director's signal now (director.js _bells):
  // when they ring, dinosaurs come.
  if (G.t < G.nextWorld) return;
  G.nextWorld = G.t + 3 + rng() * 6;
  let r = rng() * 100, name = 'gull_call';
  for (const [n, w] of WORLD) { if (r < w) { name = n; break; } r -= w; }
  // Gulls and wind over the roofs (eaves at 14 m, audio/reverb.js H_EAVE);
  // pigeons on a ledge and the sign on its bracket on a facade in sight.
  let p = null;
  if (name === 'pigeon_flutter') p = facadePoint(4, 18, 5 + rng() * 6);
  else if (name === 'sign_creak') p = facadePoint(3, 14, 3.2);
  if (!p) {
    const a = rng() * Math.PI * 2, d = 6 + rng() * 16;
    const y = name === 'wind_gust' ? 17 + rng() * 4 : 16 + rng() * 8;
    p = { x: W.hero.pos.x + Math.sin(a) * d, y, z: W.hero.pos.z - Math.cos(a) * d };
  }
  W.sound.play(name, p);
}

// A point 0.3 m out from a house wall, between minD and maxD from the hero,
// at height y, in clear sight from her; null when none is found in 24 tries.
function facadePoint(minD, maxD, y) {
  const walls = A.level.streetWallsNear ? A.level.streetWallsNear(W.hero.pos.x, W.hero.pos.z, maxD) : (A.level.data.walls || []);
  for (let i = 0; i < 24 && walls.length; i++) {
    const w = walls[Math.floor(rng() * walls.length)];
    const t = rng();
    const x = w[0] + (w[2] - w[0]) * t, z = w[1] + (w[3] - w[1]) * t;
    const len = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1;
    let nx = -(w[3] - w[1]) / len, nz = (w[2] - w[0]) / len;
    if (nx * (W.hero.pos.x - x) + nz * (W.hero.pos.z - z) < 0) { nx = -nx; nz = -nz; }
    const px = x + nx * 0.3, pz = z + nz * 0.3;
    const d = dist2(px, pz, W.hero.pos.x, W.hero.pos.z);
    if (d < minD || d > maxD || !A.level.nav.los(W.hero.pos.x, W.hero.pos.z, px, pz)) continue;
    return { x: px, y, z: pz };
  }
  return null;
}

// ?uppdrag=test: the missions' bot (missions.js bot).
const botHooks = {
  teleport: (x, z, hd) => window.__game.teleport(x, z, hd),
  kill: (d) => { while (!d.dead) d.hit(G.t, W.sound); A.missions.note({ type: 'kill', dino: d }); },
  calm: (d) => { d.state = 'wander'; d.search = null; d.lastSeen = -99; if (d.summon && d.home) d.summon(G.t, d.home[0], d.home[1]); },
  placePerson: (p, x, z) => { if (Math.hypot(p.pos.x - x, p.pos.z - z) > 1.5 && p.place) p.place(x, z, 0); },
};

// Test bots (__game.auto, __game.fight), as web/tests/regi.html: walk
// through points along the nav grid, and turn to the nearest hunter within
// 22 m in sight and shoot it, standing.
function botSteer(dt, input) {
  let want = null;
  const au = G.auto;
  if (au && au.pts.length) {
    let p = au.pts[au.i % au.pts.length];
    while (au && dist2(W.hero.pos.x, W.hero.pos.z, p[0], p[1]) < 2.5) {
      au.i++; au.field = null;
      if (!au.loop && au.i >= au.pts.length) { G.auto = null; break; }
      p = au.pts[au.i % au.pts.length];
    }
    if (G.auto) {
      const nav = A.level.nav;
      if (!au.field || au.gen !== nav.gen || G.t - au.fieldT > 3) { const k = nav.nearestOk(p[0], p[1], BITS.hero, 4); au.field = k >= 0 ? nav.field(BITS.hero, k) : null; au.gen = nav.gen; au.fieldT = G.t; }
      const st = au.field ? nav.steer(au.field, BITS.hero, W.hero.pos.x, W.hero.pos.z) : null;
      want = st ? headingOf(st.x - W.hero.pos.x, st.z - W.hero.pos.z) : headingOf(p[0] - W.hero.pos.x, p[1] - W.hero.pos.z);
      input.forward = true; input.back = false; input.left = input.right = false; input.sprint = !!au.sprint;
    }
  }
  if (G.fight) {
    let tg = null, bd = 22;
    for (const d of W.dinos) {
      if (d.dead || !(d.state === 'chase' || d.state === 'windup' || d.state === 'charge' || d.attackT >= 0 || d.state === 'breach')) continue;
      const dd = dist2(W.hero.pos.x, W.hero.pos.z, d.pos.x, d.pos.z);
      if (dd < bd && A.level.nav.los(W.hero.pos.x, W.hero.pos.z, d.pos.x, d.pos.z)) { bd = dd; tg = d; }
    }
    if (tg) {
      want = headingOf(tg.pos.x - W.hero.pos.x, tg.pos.z - W.hero.pos.z);
      input.forward = false;
      input.fire = Math.abs(wrap(want - R.body)) < 20 * DEG;
    }
  }
  if (want === null) return;
  const cur = R.body;
  const nh = wrap(cur + clamp(wrap(want - cur), -8 * dt, 8 * dt));
  R.body = nh; R.bodyCam = dampAngle(R.bodyCam, nh, 20, dt); R.lookYaw = 0; G.ctrlHeading = nh; G.camHeading = nh;
}

// Where a bicycle does not go (bike.js): into a house, and onto the ferry's gangway.
function noRide(x, z) {
  if (A.level.interiorAt && A.level.interiorAt(x, z)) return 'door';
  if (W.ferry && W.ferry.at === A.region.id) { const g = W.ferry.gangway(); if (g && dist2(x, z, g.x, g.z) < 5) return 'ferry'; }
  return null;
}

// ---------------------------------------------------------------- update
export function update(dt) {
  W.clock += dt;
  G.t += dt;
  if (W.toastTimer > 0) { W.toastTimer -= dt; if (W.toastTimer <= 0) $('toast').classList.remove('show'); }
  if (G.phase === 'loading') return;
  // the bones the story laid over the clips last frame go back before the mixers run (story.js)
  if (W.story) W.story.restore();
  if (A.side) A.side.restore();   // bones a quest's extra posed last frame (sido/apple.js)
  // a scene that takes the frame (a talk, a minigame, the story, the ferry) takes her off the bicycle (bike.js)
  if (W.rides) W.rides.guard();
  if (W.rmusic) W.rmusic.tick(G.phase === 'ferry' ? W.ferry : null, A.region.id, A.missions);
  // what stands in the street and may have moved (obstacles.js: the tracked sets)
  if (A.level && A.level.nav && A.level.nav.things) A.level.nav.things.update(dt);
  if (A.kastell) A.kastell.update(dt, G.t, camera);
  if (A.bronto) A.bronto.update(dt, G.t, camera);
  if (A.vaktare) A.vaktare.update(dt, G.t, camera);
  const keysOn = G.phase === 'play';
  // The goal line shows in play, and after a mission failed for another
  // reason than her death (the reason, with the retry screen).
  const goalOn = !!A.missions && !!goalEl.textContent && (keysOn || (G.phase === 'dead' && A.missions.failed && A.missions.failReason !== 'hero_died') || (G.phase === 'story' && !!(W.story && W.story.speaking)));
  // (and the swan lizard's line out on the water, svanodla.js)
  const lineOn = goalOn || (G.phase === 'ferry' && !!goalEl.textContent && !!(W.svan && W.svan.showLine));
  if (goalEl.hidden === lineOn) goalEl.hidden = !lineOn;
  if (keysEl.hidden === (keysOn || lineOn)) keysEl.hidden = !(keysOn || lineOn);
  keysEl.classList.toggle('goal-only', !keysOn);
  const hpOn = G.phase === 'play' || G.phase === 'dead';
  if (healthEl.hidden === hpOn) healthEl.hidden = !hpOn;
  if (G.phase === 'title') {
    heroes.tjej.title(dt, G.highlighted === 'tjej', camera.position);
    heroes.kille.title(dt, G.highlighted === 'kille', camera.position);
    G.terrLift = groundAt((heroes.tjej.pos.x + heroes.kille.pos.x) / 2, (heroes.tjej.pos.z + heroes.kille.pos.z) / 2);
    layoutLabels();
    holeUniforms.uHoleOn.value = 0;
    W.sound.setListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, camera.getWorldDirection(tmpA));
    W.sound.update(dt);
    return;
  }
  if (G.phase === 'ferry') { updateFerry(dt, currentInput()); return; }
  // the roof flight between the islands and over Gamla stan (takflyg/index.js, ?takflyg=1) has the frame as the ferry has
  if (W.takflyg && W.takflyg.owns) { W.takflyg.frame(dt); return; }

  // a minigame on the farm has the frame (farm.js): the game, the animals, the mission, the light and the sound
  if (A.farm && A.farm.owns) {
    A.farm.frame(dt, { t: G.t, camera });
    if (A.missions) { const mctx = { t: G.t, hero: W.hero, dinos: W.dinos, input: {} }; if (A.missionBot) A.missions.bot(dt, mctx, botHooks); else A.missions.update(dt, mctx); }
    if (A.level.setFocus) A.level.setFocus(W.hero.pos.x, W.hero.pos.z, camera.position.x, camera.position.z);
    if (typeof A.level.update === 'function') A.level.update(dt);
    A.dusk.update(dt);
    W.sound.setListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, camera.getWorldDirection(tmpA));
    W.sound.update(dt);
    return;
  }

  // a side quest's talk or minigame has the frame (sido/index.js): the person, the camera, the people round them
  if (A.side && A.side.owns) {
    A.side.frame(dt, { t: G.t, hero: W.hero, camera });
    if (W.hero) { const g = groundAt(W.hero.pos.x, W.hero.pos.z); G.terrLift = G.terrLift == null || Math.abs(g - G.terrLift) > 2.5 ? g : damp(G.terrLift, g, 9, dt); }
    if (A.level.setFocus) A.level.setFocus(W.hero.pos.x, W.hero.pos.z, camera.position.x, camera.position.z);
    // (a game that flies over the island: the tiles ahead of it are loaded too, as for the vehicles)
    if (A.level.setLead) A.level.setLead(A.side.lead());
    if (typeof A.level.update === 'function') A.level.update(dt);
    indoorLight();
    updateView();
    if (A.crowd) A.crowd.update(dt, { t: G.t, hero: W.hero, dinos: W.dinos, sound: W.sound, nav: A.level.nav, heard: heard.splice(0), camera, listener: { x: W.hero.pos.x, z: W.hero.pos.z } });
    // a game that shows the whole island from the air (the flight from Kastellet, minigames/flygtur.js): the farm's
    // animals and the ferry go on under her, as they do when she walks
    if (A.side.world) {
      if (A.farm) A.farm.update(dt, { t: G.t, hero: W.hero, camera, held: true, ride: null });
      if (W.ferry) W.ferry.update(dt, { t: G.t, hero: W.hero, camera, level: A.level });
    }
    W.beacons.update(dt, { t: G.t, camera, hero: W.hero });
    A.dusk.update(dt);
    W.sound.setThreat(0);
    W.sound.setListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, camera.getWorldDirection(tmpA));
    W.sound.update(dt);
    return;
  }

  const input = currentInput();
  const playing = G.phase === 'play';
  if (IN.inputOverride && IN.inputOverride.yaw !== undefined) {
    G.camHeading = G.ctrlHeading = IN.inputOverride.yaw * DEG;
    R.body = G.camHeading; R.lookYaw = 0; R.qt = null; R.pendingTurn = 0;
    delete IN.inputOverride.yaw;
  }
  // On the bicycle (bike.js) the keys and the stick steer it in an arc: the camera's controls get
  // only the look, and what a bot turns her is the bicycle's wish. The blaster is away.
  // (bike: whichever she rides or may take, the bicycle, the motorcycle or the car: vehicles.js Garage)
  const bike = W.rides && W.rides.on ? W.rides : null;
  const riding = !!(bike && bike.riding);
  // she walks on a roof (takflyg/index.js): nothing is locked on, the blaster is away, the roof's rules move her (hero.js)
  const roof = W.takflyg && W.takflyg.onRoof ? W.takflyg : null;
  if (bike) bike.restore();
  if (riding) { IN.quickQueued = false; bike.before(R); }
  re4Controls(dt, riding ? { ...input, forward: false, back: false, left: false, right: false, sprint: false, aim: false, quick: false } : roof ? { ...input, aim: false, quick: false } : input, playing);
  // After a quick turn on S + Shift, S does nothing until it is let go,
  // so she does not back into what she turned to face.
  if (R.backBlock && !riding) input.back = false;
  if (playing && (G.auto || G.fight)) botSteer(dt, input);
  if (riding) { bike.controls(dt, playing ? input : {}, R); G.ctrlHeading = R.body; G.camHeading = wrap(R.body + R.lookYaw); }
  G.rideCam = riding ? bike.cam() : null;      // (the camera's rig for the motorcycle and the car: camera/re4.js)
  if (bike && bike.snapCam) { bike.snapCam = false; G.camSnap = true; }
  // Crouch and the hiding spot she is on (hide.js), before she moves.
  if (A.hide) A.hide.update(G.t, W.hero, playing ? input : {});

  // Lock-on target, then the hero.
  const prevTarget = G.target;
  G.target = playing && !riding && !roof ? findTarget() : null;
  if (G.target && G.target !== prevTarget) { W.sound.play('lockon', null); log({ type: 'game', name: 'lockon', id: G.target.id }); }
  const aimHeading = G.target ? headingOf(G.target.pos.x - W.hero.pos.x, G.target.pos.z - W.hero.pos.z) : G.camHeading;
  const bodies0 = A.crowd ? W.dinos.concat(A.crowd.bodies()) : W.dinos;
  const bodies = W.traffic ? bodies0.concat(W.traffic.bodies()) : bodies0;      // (the traffic's vehicles are solid for her: traffic.js)
  // (on foot she walks round the bicycles; riding, the bicycle moves her)
  // (riding on the farm: its animals are bodies too, the kick scooter does not go through them; farm.js bodies)
  const steps = riding ? bike.ride(dt, G.t, playing ? input : {}, { nav: A.level.nav, bodies: A.farm ? bodies.concat(A.farm.bodies()) : bodies, noRide, touch: IN.touch }) : W.hero.update(dt, G.t, playing ? input : {}, {
    nav: A.level.nav, camHeading: G.ctrlHeading, aimHeading, target: G.target, frozen: !playing,
    pickup: G.pickup || (A.missions && A.missions.heroPose === 'pickup'), bodies: bike ? bodies.concat(bike.bodies()) : bodies,
    tank: true, body: R.body, aimMode: R.aim, strafe: AD_STRAFE, crouch: !!(A.hide && A.hide.crouch), roofs: roof ? roof.roofs : null,
  });
  for (const s of steps) W.sound.play(s.name, { x: W.hero.pos.x, y: 0, z: W.hero.pos.z }, { gain: s.gain });
  if (playing && input.fire && !riding && !roof && G.t >= G.nextShot && A.region.weapons !== false) { shoot(); G.nextShot = G.t + 0.25; }

  // Dinosaurs (they stand still while the story has a moment: story.js).
  const story = G.phase === 'story';
  if (G.phase !== 'won' && !story) {
    updateFields();
    const ctx = { nav: A.level.nav, hero: W.hero, sound: W.sound, t: G.t, fields: G.fields, dinos: W.dinos, hide: A.hide, people: A.crowd ? A.crowd.bodies() : null, ride: W.traffic ? W.traffic.shell(riding && bike.shell ? bike.shell() : null) : riding && bike.shell ? bike.shell() : null, log, damageHero, shake: (s) => { G.shake = Math.max(G.shake, s); } };
    for (const d of W.dinos) {
      d.update(dt, ctx);
    }
    while (goneQueue.length) { const d = goneQueue.pop(); if (!d.removed) removeDino(d); }
  }
  W.fx.setTarget(G.target, dt);
  W.fx.update(dt);
  if (W.darts) W.darts.update(dt);

  // Star.
  if (W.starObj && W.starObj.visible && G.star) {
    W.starObj.rotation.y += dt * 1.8;
    W.starObj.position.y = (G.star.pos[1] || 0) + 0.65 + Math.sin(G.t * 2.2) * 0.06;
    const sd = dist2(W.hero.pos.x, W.hero.pos.z, W.starObj.position.x, W.starObj.position.z);
    if (W.starGhost) {
      W.starGhost.visible = sd < 4 && !G.starFound;
      const op = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(G.t * 6));
      W.starGhost.traverse((o) => { if (o.isMesh) o.material.opacity = op; });
    }
    if (W.chimeLoop) { W.chimeLoop.setPos(W.starObj.position); W.chimeLoop.setGain(G.starFound ? 0 : sd < 12 ? 1 : 0); }
    if (!G.starFound && !G.noStar && playing && sd < 1.0 && !roof) {
      G.starFound = true;
      G.pickup = true;
      W.hero.pickup();
      W.sound.event('star_found'); // star_pickup and the stinger
      if (W.chimeLoop) { W.chimeLoop.stop(); W.chimeLoop = null; }
      log({ type: 'game', name: 'star_found', id: G.star.id, place: G.star.name });
      // With the missions on the star is a find, not the end: the round
      // ends at the boat, and the end screen tells her where it was.
      if (A.missions) { A.missions.note({ type: 'star', id: G.star.id }); G.pickupUntil = G.t + 1; }
      else { G.phase = 'won'; G.wonAt = G.t; if (document.exitPointerLock) document.exitPointerLock(); }
    }
    if (A.missions && G.pickup && G.t > (G.pickupUntil || 0)) G.pickup = false;
    if (G.starFound) W.starObj.scale.setScalar(Math.max(0.001, W.starObj.scale.x - dt * 1.5));
  }
  if (G.phase === 'won' && G.t - G.wonAt > 1.2 && $('won').hidden) {
    if (G.wonByBoat) {
      $('won').querySelector('h2').textContent = 'Ni kom undan';
      $('won-where').textContent = G.starFound ? 'Och stjärnan hittade du, vid ' + G.star.name + '.' : 'Stjärnan ligger kvar någonstans ' + (A.farm ? 'på Skeppsholmen.' : 'i Gamla stan.');
      if (A.farm) $('won').querySelector('h2').textContent = 'Djuren är trygga';
      $('won-hint').textContent = G.starFound && G.star.hint ? G.star.hint + '. Platsen finns på riktigt i Gamla stan.' : '';
      // after the farm's day: Mormor's word about the ship by Kastellholmen, until that adventure is done (sido/quests/vraket.js;
      // the adventure is there from the start since 2026-12-14, so this is a reminder, no longer the news that it has opened)
      const vr = A.farm && A.side ? A.side.quests.find((q) => q.id === 'vraket') : null;
      if (vr && !A.side.isDone(vr)) $('won-hint').textContent = 'Mormor: Det ligger ett gammalt skepp under vattnet vid Kastellholmen. Gå över bron och fråga Sixten!';
    } else {
      $('won-where').textContent = 'Den låg vid ' + G.star.name + '.';
      $('won-hint').textContent = G.star.hint ? G.star.hint + '. Platsen finns på riktigt i Gamla stan.' : 'Platsen finns på riktigt i Gamla stan.';
    }
    $('won').hidden = false;
  }
  if (G.phase === 'dead' && G.t - G.deadAt > 1.6 && $('dead').hidden) $('dead').hidden = false;

  // Threat for the music: rises fast, falls slowly.
  let raw = 0;
  if (playing) {
    for (const d of W.dinos) {
      if (d.dead) continue;
      const dd = dist2(d.pos.x, d.pos.z, W.hero.pos.x, W.hero.pos.z);
      let v = 0;
      if (d.state === 'chase' || d.state === 'windup' || d.state === 'charge' || d.state === 'breach') v = 0.45 + 0.4 * clamp((18 - dd) / 14, 0, 1);
      else if (d.state === 'search') v = 0.3;
      if (d.attackT >= 0 || d.state === 'charge' || dd < 4) v = 1;
      raw = Math.max(raw, v);
    }
    if (W.hero.health < 40) raw = Math.max(raw, 0.8);
  }
  G.threat = raw > G.threat ? damp(G.threat, raw, 5, dt) : Math.max(raw, G.threat - 0.1 * dt);

  if (playing) worldSounds();
  // Loops asked for before the audio was unlocked come back as dead dummies.
  if (G.t - (G.loopCheck || 0) > 1) {
    G.loopCheck = G.t;
    if (W.heartLoop && W.heartLoop.dead) W.heartLoop = W.sound.loop('hero_heartbeat_low', null, { gain: 0 });
    if (W.chimeLoop && W.chimeLoop.dead && !G.starFound) W.chimeLoop = W.sound.loop('star_chime', W.starObj.position, { gain: 0 });
  }
  const lowHealth = W.hero.health < 40 && !W.hero.dead ? 0.25 + 0.75 * (1 - W.hero.health / 40) : 0;
  G.heartGain = damp(G.heartGain || 0, lowHealth, 4, dt);
  if (W.heartLoop) W.heartLoop.setGain(G.heartGain);

  // Health vignette.
  G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt * 2.5);
  const vig = clamp(Math.pow(1 - W.hero.health / 100, 1.2) * 0.95 + G.hurtFlash * 0.45, 0, 1);
  $('vignette').style.opacity = vig.toFixed(3);
  // The health bar: the white lag behind the fill drains after the hit.
  G.hpLag = Math.max(W.hero.health, (G.hpLag ?? 100) - (G.t - (W.hero.lastDamage || -99) > 0.5 ? 40 * dt : 0));
  healthEl.style.setProperty('--hp', W.hero.health.toFixed(1) + '%');
  healthEl.style.setProperty('--lag', G.hpLag.toFixed(1) + '%');
  healthEl.classList.toggle('low', W.hero.health < 40);

  updateCamera(dt);
  // the bicycle where it stands, her pose letting go after she stepped off, the E by it (bike.js)
  if (W.rides) W.rides.update(dt, { t: G.t, camera, playing });
  // the pterosaur that waits on the roof, the star up there and the E by it (takflyg/index.js)
  if (W.takflyg) W.takflyg.update(dt, { t: G.t, camera, playing });
  // the laser sight from the muzzle (combat.js), with the camera where it is this frame
  updateLaser();
  checkCamProxy();
  // the ground under her, smoothed (a step through a door is not a jolt), and
  // at once after a teleport
  if (W.hero) {
    const g = groundAt(W.hero.pos.x, W.hero.pos.z);
    G.terrLift = G.terrLift == null || Math.abs(g - G.terrLift) > 2.5 ? g : damp(G.terrLift, g, 9, dt);
  }
  // The island streams round her and the camera (city.js).
  // (on the motorcycle or in the car: and round the place she is at in five seconds, vehicles.js lead)
  if (A.level.setLead) A.level.setLead(W.rides && W.rides.lead ? W.rides.lead() : null);
  if (A.level.setFocus) A.level.setFocus(W.hero.pos.x, W.hero.pos.z, camera.position.x, camera.position.z);
  // The cutaway's fade, then the figures' light from it.
  if (typeof A.level.update === 'function') A.level.update(dt);
  indoorLight();
  // In or out of a house, for the director (it sends something to the door
  // when she stays in one).
  const insideNow = A.hide ? A.hide.inside : (A.level.inside || null);
  if (insideNow !== G.insideWas) { G.insideWas = insideNow; A.director.note(insideNow ? { type: 'inside', id: insideNow.id } : { type: 'outside' }); }
  // People, after the camera (their level of detail needs this frame's
  // frustum) and before the listener.
  updateView();
  // (held: a side quest runs, and Mormor waits with her task as the farm's mission does: farm_talk.js)
  // (ride: the kick scooter's circles, so the farm's animals step aside from it: farm.js)
  if (A.farm) A.farm.update(dt, { t: G.t, hero: W.hero, camera, held: !!(A.side && A.side.hold), ride: riding && bike.shell && bike.shell() ? { circles: bike.shell(), fx: Math.sin(bike.heading), fz: -Math.cos(bike.heading) } : null });
  if (A.crowd) {
    A.crowd.update(dt, { t: G.t, hero: W.hero, dinos: W.dinos, sound: W.sound, nav: A.level.nav, heard: heard.splice(0), camera, listener: { x: W.hero.pos.x, z: W.hero.pos.z } });
    if (playing && G.t >= (G.recycleT || 0)) { G.recycleT = G.t + 1; A.crowd.recycle(W.hero.pos.x, W.hero.pos.z, (x, z) => inView(x, z, 1.2)); }
  }
  // the traffic (traffic.js: the cars in Gamla stan; all of it with ?trafik=1), after the people: it stops for them where they are this frame
  if (W.traffic) W.traffic.update(dt, { nav: A.level.nav, level: A.level, hero: W.hero, crowd: A.crowd, dinos: W.dinos, rides: W.rides, sees: inView, playing });
  // Dinosaurs come: the director's arrivals and, on the island, the spawn
  // zones near her; then the missions, the beacons and the evening.
  // while a side quest runs no dinosaurs come (sido/index.js hold) and the evening's mission waits;
  // while the story has a moment (story.js) nothing comes and nothing runs either
  // (and while she is up on the roofs: takflyg/index.js hold)
  const side = !!(A.side && A.side.hold) || !!(W.takflyg && W.takflyg.hold);
  if (!side && !story) activateZones();
  if (!story) A.director.update(dt, { t: G.t, hero: W.hero, dinos: W.dinos, view, playing: playing && !side });
  if (A.side) A.side.update(dt, { t: G.t, hero: W.hero });
  if (A.missions && !side && !story) {
    const mctx = { t: G.t, hero: W.hero, dinos: W.dinos, input };
    if (A.missionBot) A.missions.bot(dt, mctx, botHooks); else A.missions.update(dt, mctx);
  }
  if (W.harbour) { W.harbour.update(dt, G.t); W.harbour.camera(camera); }
  // the wind in her hair (hairwind.js): the quay in Båten blows it, and ashore it dies down
  if (W.hero && W.hero.wind) W.hero.wind.update(dt);
  // the story's moments (story.js): her hands, the phone, Mormor, and the camera over all the others
  if (W.story) { W.story.update(dt); W.story.camera(camera); }
  W.breakFx.update(dt, A.level);
  if (A.doors) A.doors.update(dt, { dinos: W.dinos, t: G.t });
  W.beacons.update(dt, { t: G.t, camera, hero: W.hero });
  // Djurgårdsfärjan at the pier: she boards by walking to the gangway
  if (W.ferry) {
    if (G.t >= (G.ferryT || 0)) { G.ferryT = G.t + 1; placeFerry(); }
    W.ferry.update(dt, { t: G.t, hero: W.hero, camera, level: A.level });
    if (playing && W.ferry.atGangway(W.hero)) { const here = pierHere(); if (here) crossTo(W.ferry.other(here)); }
  }
  A.dusk.update(dt);
  if (A.signs) A.signs.setDusk(A.dusk.k);
  G.threat = Math.max(G.threat, A.director.musicFloor());
  W.sound.setThreat(G.threat);
  // The audio engine's facades near her, anew every 40 m (island).
  if (A.level.streetWallsNear && dist2(W.hero.pos.x, W.hero.pos.z, G.wallsAt.x, G.wallsAt.z) > 40) {
    G.wallsAt = { x: W.hero.pos.x, z: W.hero.pos.z };
    W.sound.setWalls(A.level.streetWallsNear(W.hero.pos.x, W.hero.pos.z, 70));
  }
  W.sound.setListener({ x: W.hero.pos.x, y: 1.6, z: W.hero.pos.z }, { x: Math.sin(G.camHeading), y: 0, z: -Math.cos(G.camHeading) });
  W.sound.update(dt);
}
// Frame times for the tests (__game.perf): the gap between frames and the
// CPU time of update and the render call, the last 1 200 frames.
// 4 000 frames (a minute at 60 fps): the walk's segments between screenshots
// are up to 1 100 frames and must not lose their early frames
export const PERF = { gap: [], cpu: [], upd: [], max: 4000 };
// the bots' fast mode (hooks.js run): while they hold the clock nothing is drawn here
export const FAST = { on: false };
// ?ryck=1 (ryck.js): what the renderer made new since the frame before, and where she is
const RY = { prog: 0, tex: 0, geo: 0, upd: 0, draw: 0 };
function ryckTick(gap) {
  const I = renderer.info, pn = I.programs ? I.programs.length : 0, tn = I.memory.textures, gn = I.memory.geometries;
  if (pn > RY.prog) note('nya shaderprogram', 0, pn - RY.prog);
  if (tn > RY.tex) note('nya texturer', 0, tn - RY.tex);
  if (gn > RY.geo) note('nya nät', 0, gn - RY.geo);
  RY.prog = pn; RY.tex = tn; RY.geo = gn;
  frameTick(gap, RY.upd, RY.draw, () => [A.region ? A.region.id : '', G.phase || '', W.hero ? Math.round(W.hero.pos.x) : '', W.hero ? Math.round(W.hero.pos.z) : '']);
}
export function frame(now) {
  const dt = Math.min(0.05, (now - W.lastFrame) / 1000);
  const gap = now - W.lastFrame;
  W.lastFrame = now;
  if (RYCK.on && !G.manual) ryckTick(gap);
  const c0 = performance.now();
  // an error in a frame is logged and the loop goes on: before 2026-11-22 one TypeError on the
  // farm (farm.js, the dog during a minigame) stopped the loop and the game stood still for good
  // (the tests' step() in hooks.js still throws, so they see it)
  if (!G.manual && !G.paused) { try { update(dt); } catch (e) { if (now - (W.frameErrT || -1e9) > 1000) { W.frameErrT = now; console.error('update', e); } } }
  const c1 = performance.now();
  if (!(G.manual && FAST.on)) render();
  if (!G.manual) {
    const cpu = performance.now() - c0;
    if (!G.paused) adaptResolution(gap, cpu, now);
    PERF.gap.push(gap); PERF.cpu.push(cpu); PERF.upd.push(c1 - c0);
    RY.upd = c1 - c0; RY.draw = cpu - (c1 - c0);
    if (PERF.gap.length > PERF.max) { PERF.gap.shift(); PERF.cpu.shift(); PERF.upd.shift(); }
  }
  requestAnimationFrame(frame);
}
