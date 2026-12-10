// A guest's frame in another child's game (docs/multiplayer.md): her own steps, drawn at once and
// held against this device's walls, her camera, the tiles streaming round her, the light and the
// sound; and through multi.js her place sent to the host and the other children drawn where the
// host said. Nothing of the game itself runs here: no director, no dinosaurs' minds, no missions,
// no story, no people of this device's own, no save. update.js calls this instead of its own frame
// once round.js startGuest has set G.guest.

import { DEG, damp, dist2 } from '../util.js';
import { groundAt } from '../terrain.js';
import { $, A, AD_STRAFE, G, IN, W, goalEl, healthEl, keysEl, log } from './state.js';
import { headingOf } from '../util.js';
import { R, re4Controls } from './camera/re4.js';
import { camera } from './render.js';
import { currentInput } from './input.js';
import { findTarget, updateLaser } from './combat.js';
import { updateCamera } from './camera/index.js';
import { checkCamProxy } from './camera/proxy.js';
import { indoorLight, updateView } from './camera/common.js';
import { guestNet, guestShoot } from './multi.js';

export function guestUpdate(dt) {
  const playing = G.phase === 'play';
  if (goalEl.hidden === false && !goalEl.textContent) goalEl.hidden = true;
  if (keysEl.hidden === playing) keysEl.hidden = !playing;
  if (healthEl.hidden === playing) healthEl.hidden = !playing;

  const input = currentInput();
  if (IN.inputOverride && IN.inputOverride.yaw !== undefined) {
    G.camHeading = G.ctrlHeading = IN.inputOverride.yaw * DEG;
    R.body = G.camHeading; R.lookYaw = 0; R.qt = null; R.pendingTurn = 0;
    delete IN.inputOverride.yaw;
  }
  re4Controls(dt, input, playing);
  if (R.backBlock) input.back = false;
  if (A.hide) A.hide.update(G.t, W.hero, playing ? input : {});
  G.rideCam = null;
  // the lock-on, on the host's animals as this device shows them (the host decides the hit)
  const prevTarget = G.target;
  G.target = playing ? findTarget() : null;
  if (G.target && G.target !== prevTarget) { W.sound.play('lockon', null); log({ type: 'game', name: 'lockon', id: G.target.id }); }
  const aimHeading = G.target ? headingOf(G.target.pos.x - W.hero.pos.x, G.target.pos.z - W.hero.pos.z) : G.camHeading;

  // her own steps: this device's walls and things, and the animals' bodies where it shows them
  const steps = W.hero.update(dt, G.t, playing ? input : {}, {
    nav: A.level.nav, camHeading: G.ctrlHeading, aimHeading, target: G.target, frozen: !playing,
    pickup: false, bodies: W.dinos, tank: true, body: R.body, aimMode: R.aim, strafe: AD_STRAFE, crouch: !!(A.hide && A.hide.crouch),
  });
  for (const s of steps) W.sound.play(s.name, { x: W.hero.pos.x, y: 0, z: W.hero.pos.z }, { gain: s.gain });
  if (playing && input.fire && G.t >= G.nextShot && A.region.weapons !== false) { guestShoot(); G.nextShot = G.t + 0.25; }

  W.fx.setTarget(G.target, dt);
  W.fx.update(dt);
  if (W.darts) W.darts.update(dt);

  // the health bar and the vignette, as in the host's frame
  G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt * 2.5);
  $('vignette').style.opacity = Math.min(1, Math.pow(1 - W.hero.health / 100, 1.2) * 0.95 + G.hurtFlash * 0.45).toFixed(3);
  G.hpLag = Math.max(W.hero.health, (G.hpLag ?? 100) - 40 * dt);
  healthEl.style.setProperty('--hp', W.hero.health.toFixed(1) + '%');
  healthEl.style.setProperty('--lag', G.hpLag.toFixed(1) + '%');
  healthEl.classList.toggle('low', W.hero.health < 40);

  updateCamera(dt);
  // the vehicles where they stand (hers to take in a later step)
  if (W.rides) W.rides.update(dt, { t: G.t, camera, playing: false });
  updateLaser();
  checkCamProxy();
  const g = groundAt(W.hero.pos.x, W.hero.pos.z);
  G.terrLift = G.terrLift == null || Math.abs(g - G.terrLift) > 2.5 ? g : damp(G.terrLift, g, 9, dt);
  // the island streams round her and her camera on this device (she is kept near the host)
  if (A.level.setLead) A.level.setLead(null);
  if (A.level.setFocus) A.level.setFocus(W.hero.pos.x, W.hero.pos.z, camera.position.x, camera.position.z);
  if (typeof A.level.update === 'function') A.level.update(dt);
  indoorLight();
  updateView();

  // the other children, and her own place to the host
  guestNet(dt);

  if (W.breakFx) W.breakFx.update(dt, A.level);
  if (W.beacons) W.beacons.update(dt, { t: G.t, camera, hero: W.hero });
  if (A.dusk) A.dusk.update(dt);
  if (A.signs && A.dusk) A.signs.setDusk(A.dusk.k);
  W.sound.setThreat(G.threat || 0);
  if (A.level.streetWallsNear && dist2(W.hero.pos.x, W.hero.pos.z, G.wallsAt.x, G.wallsAt.z) > 40) {
    G.wallsAt = { x: W.hero.pos.x, z: W.hero.pos.z };
    W.sound.setWalls(A.level.streetWallsNear(W.hero.pos.x, W.hero.pos.z, 70));
  }
  W.sound.setListener({ x: W.hero.pos.x, y: 1.6, z: W.hero.pos.z }, { x: Math.sin(G.camHeading), y: 0, z: -Math.cos(G.camHeading) });
  W.sound.update(dt);
}
