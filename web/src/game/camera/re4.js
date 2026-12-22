// The default camera: Resident Evil 4's over the shoulder (docs/re4-kamera.md).

import * as THREE from 'three';
import { DEG, clamp, damp, dampAngle, headingOf, wrap } from '../../util.js';
import { A, AD_STRAFE, G, IN, W, log, tmpA, tmpB, tmpC } from '../state.js';
import { camera } from '../render.js';
import { cutUniforms } from '../../level.js';
import { C, CAM, CUT, LENS_ON, PROXY_R, boomLimit, boomLimitWide, cutSkip, heroFade, houseCell, inCutRoom, lensNear, overCutCell, smooth01, standGap, wallWithin } from './common.js';
import { PROXY, boxReaches, camClearance, camPush, proxyInside, proxyNear } from './proxy.js';
import { updateInside } from './inside.js';

// ---------------------------------------------------------------- camera: Resident Evil 4 (2026-10-29)
// Kim: "resident evil 4 över kamera vinkel så att man alltid är bakom".
// The original's model (docs/re4-kamera.md): the keys turn her and the
// camera sits behind her right shoulder; the mouse, the trackpad, the
// arrows and a finger look round, and the look springs back behind her
// once she moves. Since 2026-12-14 the look goes the whole turn round her
// (Kim: "jag vill att man ska kunna göra en 360 kring karaktären, just nu
// är det bara 180"): standing still she stays as she is and the camera
// goes round to her face. Holding W while looking aside turns her toward
// the look (the remake's feel for the mouse): she walks where the camera
// points. Aiming (E or the right button)
// brings the camera in to the shoulder. Q, or S + Shift, turns her round.
// The rig: a pivot at her neck (1.40 m), a shoulder point to her right,
// and the boom back from it along the view; the walls shorten the shoulder
// first and the boom after, and the props proxy pushes the camera clear.
export const RE = {
  pivotY: 1.40, side: 0.55, up: 0.30, boom: 2.6, fov: 55, down: 6 * DEG,
  aimSide: 0.45, aimUp: 0.20, aimBoom: 1.2, aimFov: 45, aimDown: 0,
  inBoom: 1.8, inFov: 60, inDown: 10 * DEG,
  aimIn: 0.18, aimOut: 0.25,
  turn: 180 * DEG, turnRamp: 0.1, bodyHalf: 0.06, hookTurn: 720 * DEG,
  // (lookYaw: no longer the look's limit, 2026-12-14. It is how far off the camera the stick
  // turns her, and how far aside she can shoot without turning: past it a shot turns her.
  // lookBack: the fastest the look springs back behind her, the rate it had from 75 deg.)
  lookYaw: 75 * DEG, lookUp: 45 * DEG, lookDown: 35 * DEG, lookDelay: 0.6, lookHalf: 0.25, lookBack: 240 * DEG, steer: 360 * DEG, aimFold: 0.03,
  arrowYaw: 150 * DEG, arrowYawAim: 90 * DEG, arrowPitch: 90 * DEG, arrowRamp: 0.15,
  quick: 0.30,
  // the touch stick (touch.js): she turns toward the stick's direction off
  // the camera (at most the look's 75 deg) at 480 deg/s, and the camera
  // comes round behind her with a 0.9 s half-life (a stick held to the side
  // walks a circle of about 5 m); pulled back past 125 deg she turns round
  // (the quick turn), and the stick's back is then her front until it comes
  // within 55 deg of up again or is let go
  stickTurn: 480 * DEG, stickHalf: 0.9, stickBack: 125 * DEG, stickUnflip: 55 * DEG,
  sphere: 0.25, clear: 0.3, minBoom: 0.6, outHalf: 0.35, pivotHalf: 0.05, camMinY: 0.6,
  fadeFar: 0.9, fadeNear: 0.65, crane: 0.9, craneBelow: 1.5, lensMax: 45 * DEG,
  tallDist: 6, tallMax: 30 * DEG, tallIn: 0.4, tallFov: 5,
  runBoom: 0.3, threatDist: 8, threatBoom: 0.5, threatDown: 4 * DEG, threatYaw: 12 * DEG,
};
export const R = {
  body: 0, bodyCam: 0, lookYaw: 0, lookPitch: 0, lastLook: -99, turnV: 0, arrowX: 0, arrowY: 0,
  aim: false, aimK: 0, qt: null, quickWas: false, comboWas: false, backBlock: false, pendingTurn: 0, quickTurns: 0, stickFlip: false,
  tall: 0, threatK: 0, threatYaw: 0, threatId: null, side: RE.side, fade: 1, stepExempt: false,
};
const LN2 = Math.LN2;
const rampTo = (v, goal, step) => v + clamp(goal - v, -step, step);
const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;

export function re4Reset(heading) {
  R.body = R.bodyCam = heading;
  R.lookYaw = R.lookPitch = R.turnV = R.arrowX = R.arrowY = R.pendingTurn = 0;
  R.qt = null; R.aim = false; R.aimK = 0; R.backBlock = false; R.lastCam = null; R.prevGoal = null; R.fwd = 0; R.stickFlip = false; R.round = 0;
  R.tall = 0; R.threatK = 0; R.threatYaw = 0; R.side = RE.side; R.swing = 0; R.swingT = 0;
  IN.lookDX = IN.lookDY = 0;
}

// Steering and looking, before the hero moves. Sets R.body (her heading),
// G.ctrlHeading (= R.body) and G.camHeading (where the camera looks, which
// is also where she aims without a lock-on).
export function re4Controls(dt, input, playing) {
  const alive = playing && !W.hero.dead;
  let lx = alive ? IN.lookDX : 0, ly = alive ? IN.lookDY : 0;
  IN.lookDX = IN.lookDY = 0; IN.lookTouch = false;
  // The arrows ease in over 0.15 s: a tap nudges, a hold sweeps.
  const ax = alive ? (input.lookRight ? 1 : 0) - (input.lookLeft ? 1 : 0) : 0;
  const ay = alive ? (input.lookUp ? 1 : 0) - (input.lookDown ? 1 : 0) : 0;
  R.arrowX = rampTo(R.arrowX, ax, dt / RE.arrowRamp);
  R.arrowY = rampTo(R.arrowY, ay, dt / RE.arrowRamp);
  lx += R.arrowX * (R.aim ? RE.arrowYawAim : RE.arrowYaw) * dt;
  ly += R.arrowY * RE.arrowPitch * dt;
  R.looked = Math.abs(lx) > 1e-6 || Math.abs(ly) > 1e-6;
  if (R.looked) R.lastLook = G.t;

  R.aim = alive && !!input.aim && !R.qt;
  // The touch stick's direction, 0 up and plus to the right (touch.js).
  const st = alive ? input.stick : null;
  const stTh = st ? Math.atan2(st.x, st.y) : 0;
  if (!st || (R.stickFlip && Math.abs(stTh) < RE.stickUnflip)) R.stickFlip = false;
  const stickTurn = !!st && !!input.forward && !R.stickFlip && Math.abs(stTh) > RE.stickBack;
  // Quick turn: Q, or S and Shift together (on the press, not while held),
  // or the stick pulled back.
  const combo = !!input.back && !!input.sprint;
  const fire = alive && !R.aim && !R.qt && ((!!input.quick && !R.quickWas) || IN.quickQueued || (combo && !R.comboWas) || stickTurn);
  if (fire && stickTurn) R.stickFlip = true;
  IN.quickQueued = false;
  if (fire && combo && !R.comboWas) R.backBlock = true;
  R.quickWas = !!input.quick; R.comboWas = combo;
  if (!input.back) R.backBlock = false;
  if (fire) startQuickTurn();

  if (R.qt) {
    const q = R.qt;
    q.t += dt;
    const k = easeInOutSine(Math.min(1, q.t / RE.quick));
    R.body = wrap(q.from + q.dir * Math.PI * k);
    R.lookYaw = wrap(q.look0 * (1 - k));
    R.lookPitch = q.pitch0 * (1 - k);
    R.turnV = 0;
    if (q.t >= RE.quick) { R.qt = null; R.qtEndT = G.t; }
  } else {
    // A and D turn her at 180 deg/s, eased in over 0.1 s (not while aiming:
    // then they step sideways, hero.js).
    const tw = alive && !R.aim && !AD_STRAFE ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;
    R.turnV = rampTo(R.turnV, tw, dt / RE.turnRamp);
    R.body = wrap(R.body + R.turnV * RE.turn * dt);
    // The test hook's turns (turnCamera) turn her, at up to 720 deg/s.
    if (R.pendingTurn) {
      const st = clamp(R.pendingTurn, -RE.hookTurn * dt, RE.hookTurn * dt);
      R.body = wrap(R.body + st); R.pendingTurn -= st;
      if (Math.abs(R.pendingTurn) < 1e-6) R.pendingTurn = 0;
    }
    if (R.aim) {
      // Aiming: the mouse turns her, and a look still held turns into her
      // heading in about 0.12 s (the camera keeps looking where it did).
      const f = R.lookYaw * (1 - Math.exp(-dt * LN2 / RE.aimFold));
      R.body = wrap(R.body + lx + f); R.lookYaw -= f;
      R.bodyCam = wrap(R.bodyCam + lx + f);
    } else {
      // The look goes the whole turn round her, for the mouse, the arrows
      // and a finger alike, and she stays as she is.
      // (Before 2026-12-14 it stopped 75 deg to each side, and a finger
      // dragged past that turned her with it: the camera went all the way
      // round, but never to her face.)
      R.lookYaw = wrap(R.lookYaw + lx);
      // A shot without aiming flies where the camera looks: past what her
      // upper body can twist she turns toward it, as when she aims.
      if (alive && input.fire && Math.abs(R.lookYaw) > RE.lookYaw) {
        const over = R.lookYaw - clamp(R.lookYaw, -RE.lookYaw, RE.lookYaw);
        const f = over * (1 - Math.exp(-dt * LN2 / RE.aimFold));
        R.body = wrap(R.body + f); R.lookYaw -= f; R.bodyCam = wrap(R.bodyCam + f);
      }
      // W held: she turns toward where the camera looks, at 360 deg/s.
      if (alive && input.forward && !input.back && st) {
        // the stick: toward its direction off the camera, the camera stays
        const rel = clamp(R.stickFlip ? wrap(stTh - Math.PI) : stTh, -RE.lookYaw, RE.lookYaw);
        const d = clamp(wrap(R.lookYaw + rel), -RE.stickTurn * dt, RE.stickTurn * dt);
        R.body = wrap(R.body + d); R.lookYaw -= d;
        R.bodyCam = wrap(R.bodyCam + d);
      } else if (alive && input.forward && !input.back) {
        const d = clamp(R.lookYaw, -RE.steer * dt, RE.steer * dt);
        R.body = wrap(R.body + d); R.lookYaw -= d;
        // the camera stays where it looks: what she turns, the look gives up
        R.bodyCam = wrap(R.bodyCam + d);
      }
    }
    R.lookPitch = clamp(R.lookPitch + ly, -RE.lookDown, RE.lookUp);
    // The look springs back behind her 0.6 s after the last look, while she
    // moves or turns (standing still it stays, like the remake).
    const moving = W.hero.speed > 0.5 || Math.abs(R.turnV) > 0.1;
    if (moving && !R.aim && G.t - R.lastLook > RE.lookDelay) {
      const k = 1 - Math.exp(-dt * LN2 / (st ? RE.stickHalf : RE.lookHalf));
      // (from in front of her the camera comes round at lookBack, 180 deg
      // in under a second, not in a whip)
      R.lookYaw -= clamp(R.lookYaw * k, -RE.lookBack * dt, RE.lookBack * dt); R.lookPitch -= R.lookPitch * k;
    }
  }
  // The camera follows her heading with a 0.06 s half-life (nearly fixed,
  // as in 2005), and exactly through a quick turn.
  R.bodyCam = R.qt ? R.body : dampAngle(R.bodyCam, R.body, LN2 / RE.bodyHalf, dt);
  G.ctrlHeading = R.body;
  G.camHeading = wrap(R.body + R.lookYaw);
}

// 180 deg in 0.3 s, round the side with more room behind the camera.
export function startQuickTurn() {
  const px = W.hero.pos.x, pz = W.hero.pos.z;
  const room = (dir) => {
    let s = 0;
    for (let a = 30; a <= 150; a += 30) {
      const hh = R.body + dir * a * DEG;
      s += boomLimit(px, pz, -Math.sin(hh), Math.cos(hh), RE.boom + 0.5);
    }
    return s;
  };
  // Where the boom will swing out at the end (her back to a facade: to the
  // side with room), the turn goes the other way, so the boom sweeps the
  // short way round along the facade and never points into it (it went the
  // long way at Brunos Bildverkstad, folded to 0.15 m, and one frame was
  // all wall).
  // (the same end yaw as qtEndYaw, the look included, and a fresh search:
  // the held R.swingT belongs to the yaw now, not the end; judge 2026-10-31)
  // (the look as far as it reached before 2026-12-14: with the camera in front of her the turn
  // ends with the camera where it is, behind her new back)
  const swEnd = R.aim ? 0 : swingTarget(px, pz, wrap(R.body + Math.PI + clamp(R.lookYaw, -RE.lookYaw, RE.lookYaw) + R.threatYaw), Math.cos(C.pitch || 0), true);
  const dir = swEnd ? -Math.sign(swEnd) : room(1) > room(-1) + 0.05 ? 1 : -1;
  // The look folds away through the turn. From more than a quarter turn aside it folds the way
  // that moves the camera least: with the camera in front of her she turns her back to it and
  // the camera stays (folded the other way it went a whole turn round her in 0.3 s).
  let look0 = R.lookYaw;
  if (Math.abs(look0) > Math.PI / 2) {
    const alt = look0 - Math.sign(look0) * 2 * Math.PI;
    if (Math.abs(dir * Math.PI - alt) < Math.abs(dir * Math.PI - look0)) look0 = alt;
  }
  R.qt = { t: 0, from: R.body, dir, look0, pitch0: R.lookPitch };
  R.quickTurns++;
  log({ type: 'game', name: 'quick_turn', dir });
}

// The dinosaurs the camera reacts to: a tall one close in front (the view
// tilts up to its head, up to 30 deg, eased in over 0.4 s, and widens 5
// deg), and one chasing her from behind within 8 m (the boom goes 0.5 m
// further back and 4 deg steeper, and the view leans up to 12 deg toward
// its side). Neither while the player has looked in the last second.
function watchDinos(dt) {
  let tallWant = 0, threat = null, td = Infinity, tside = 0;
  const free = G.t - R.lastLook > 1 && !R.qt;
  const cy = camera.position.y;
  const top = RE.fov / 2 * DEG - 5 * DEG - (RE.down - R.lookPitch);
  for (const d of W.dinos) {
    if (d.dead || !d.model.visible) continue;
    const dx = d.pos.x - W.hero.pos.x, dz = d.pos.z - W.hero.pos.z, dd = Math.hypot(dx, dz);
    const ang = wrap(headingOf(dx, dz) - C.yaw);
    const hunting = d.state === 'chase' || d.state === 'windup' || d.state === 'charge' || d.attackT >= 0;
    if (hunting && dd < RE.threatDist && Math.abs(ang) > 100 * DEG && dd < td) { td = dd; threat = d; tside = Math.sign(ang); }
    // (the head top: kind.height is the hips' height scale, a T. rex's head
    // reached 1.2 times it in the frames)
    if (free && d.kind.height > 2 && dd < RE.tallDist && Math.abs(ang) < 70 * DEG) {
      const hx = d.pos.x - camera.position.x, hz = d.pos.z - camera.position.z;
      const need = Math.atan2(d.kind.height * 1.2 - cy, Math.max(0.5, Math.hypot(hx, hz)));
      tallWant = Math.max(tallWant, clamp(need - top, 0, RE.tallMax));
    }
  }
  R.tall = rampTo(R.tall, tallWant, (RE.tallMax / RE.tallIn) * dt);
  R.threatK = rampTo(R.threatK, threat ? 1 : 0, dt / (threat ? 0.5 : 1.0));
  R.threatId = threat ? threat.id : null;
  const yawWant = threat && free && !R.aim ? tside * RE.threatYaw : 0;
  R.threatYaw = rampTo(R.threatYaw, yawWant, RE.threatYaw * dt / 0.6);
}

const SWING = { max: 70 * DEG, step: 10 * DEG, short: 0.8, room: 1.2, rate: 240 * DEG };
// The boom's room straight back from the shoulder at yaw hh (m of boom).
function backRoom(px, pz, hh, cp0) {
  const sx = px + Math.cos(hh) * R.side, sz = pz + Math.sin(hh) * R.side;
  return (boomLimitWide(sx, sz, -Math.sin(hh), Math.cos(hh), SWING.room * cp0 + RE.clear + 0.2) - RE.clear) / cp0;
}
// The swing wanted at yaw: 0 with 1.2 m straight back, the same as now
// between 0.8 and 1.2 m (no flicker), else the smallest angle either side
// (this side first) with 1.2 m, else 0 (the lift then).
function swingTarget(px, pz, yaw, cp0, fresh = false) {
  const b0 = backRoom(px, pz, yaw, cp0);
  if (b0 >= SWING.room) return 0;
  if (b0 >= SWING.short && !fresh) return R.swingT || 0;
  // (in a quick turn the side against the turn: the boom then sweeps the
  // short way round, along the facade, 180 deg less the swing; with the
  // turn it swept through the facade and the picture was all wall)
  const pref = R.qt ? -R.qt.dir : (Math.sign(R.swing || R.swingT || 0) || 1);
  for (let o = SWING.step; o <= SWING.max + 1e-6; o += SWING.step) {
    for (const sg of [pref, -pref]) if (backRoom(px, pz, yaw + sg * o, cp0) >= SWING.room) return sg * o;
  }
  return 0;
}
// Where a quick turn ends (the camera behind her new heading).
function qtEndYaw() { return R.qt ? wrap(R.qt.from + R.qt.dir * Math.PI + clamp(R.lookYaw, -RE.lookYaw, RE.lookYaw) + R.threatYaw) : C.yaw; }

// The camera's follower (2026-10-30). The target is where the rig, the
// props push and the walls put the camera this frame; it can jump (a push
// that ends, a house cut away). The camera follows it at most 0.13 m a
// frame relative to her (Kim: the picture may not jump; the judge's 0.15),
// and every step it takes is safe: 0.22 m from the props' voxels (the
// judge's 0.2), not in a house, no wall between it and her. Where the step
// toward the target is not safe it takes the safe step nearest the target
// (shorter, out along the push, up, toward her head); with none safe, the
// clearest. A look turns the last place round her first (the mouse turns
// the view at once); a quick turn and the aim's zoom go to the target.
// (Before: the push eased out and the governor held the camera when the
// capped step was not clear, then let go: 0.27 m steps in 'vägg', 'snurr'
// and 'dörr runsten'.)
// (0.13, not 0.14: once in about 300 door runs the judge measured 0.1504
// with a 0.14 cap; most likely the shake of a dinosaur woken by a spawn
// zone, measured so at Klostervalvet, now left out by the judge)
const FOLLOW = { cap: 0.13, need: 0.22, round: 1.0 };
// The lens stands only where she could stand herself (2026-12-14, Kim: "man clippar genom
// väggar om man står i ett hörn"). A place is good for it when
//   it is not in a house and no wall of the nav is between her and it (as before);
//   no wall's line is within LENS.wall of it in plan: her own 0.35 m, less a hair (LENS.wallIn
//   in the cut house, where the rooms are small and the camera is over the furniture);
//   a cell she could stand on is within LENS.cell of it (LENS.cellIn in the cut house's rooms;
//   not over the cut house's street facade, where the camera looks in from the street);
//   it is not within LENS.thing of a thing in the street that reaches its height (obstacles.js:
//   a pillar, a post, a tree; the nav has no wall for them, and a baked box is only the cells
//   of hers the thing stands on, so the thing itself can reach a cell further);
//   it is not inside something solid of the proxy (proxy.js proxyInside: a cornice, a pilaster,
//   2026-12-20).
// lensSafe gives -1 for a place that is not good, else its clearance from the proxy's voxels.
// The rig's place is made a good one (lensPlace). The follower on its way there takes only good
// steps; where none gets on toward the target it goes round by the way in (followCam), and only
// where it stands on no good step at all it takes the nearest that is not. (2026-12-14 to 12-20 a
// step that broke the rules only counted as half a step further, ddec7a3: the camera stood in the
// station's cornice for 16 frames after a catch-up. Before that, held to good steps without a
// way round, it stood still in a passage between a pillar and a wall at Slussen until the
// catch-up moved it 1.2 m in a frame.)
// (Before: the house and the wall between only, and 0.25 m from a wall's line. What stands
// against a wall stands in the 0.35 m she cannot enter: pilasters, posts, the proud face of
// the station's wall, a portal's jambs. The lens at 0.25 m stood inside them; with her back in
// a corner the rig's last 0.15 m, its shoulder and the steps after the walls' push put it 0.0
// to 0.2 m from a wall's line; and the proxy's push, which knows surfaces and not which side of
// them is the inside, pushed it into pillars as often as out of them.)
const LENS = { wall: 0.33, wallIn: 0.2, cell: 0.3, cellIn: 0.45, thing: 0.27, step: 0.05, head: 1.55, clear: 0.22 };
const _fc = new THREE.Vector3();
const _lp = new THREE.Vector3(), _lq = new THREE.Vector3();
function inThing(x, y, z) {
  const T = A.level.nav.things, l = T && T.near(x, z);
  if (!l) return false;
  for (let q = 0; q < l.length; q++) {
    const b = l[q], dx = x - b.x, dz = z - b.z, m = LENS.thing;
    if (dx * dx + dz * dz > (b.R + m) * (b.R + m)) continue;
    const lx = Math.abs(dx * b.c - dz * b.s) - b.hw, lz = Math.abs(dx * b.s + dz * b.c) - b.hd;
    if (lx > m || lz > m || (lx > 0 && lz > 0 && lx * lx + lz * lz > m * m)) continue;
    if (boxReaches(b, y)) return true;
  }
  return false;
}
function camSafe(px, pz, x, y, z, skip) {
  if (houseCell(x, z, true)) return -1;
  const l = Math.hypot(x - px, z - pz);
  if (l > 0.05 && A.level.nav.ray(px, pz, (x - px) / l, (z - pz) / l, l - 0.02, skip)) return -1;
  return camClearance(_fc.set(x, y, z));
}
// the lens's own rules (above): true where the place breaks one
function lensBad(x, y, z, skip) {
  if (!LENS_ON) return false;
  if (wallWithin(x, z, (CUT.over ? LENS.wallIn : LENS.wall) - 0.01, skip)) return true;
  const room = CUT.over && inCutRoom(x, z);
  const band = !room && A.level._cut && cutUniforms.uCutOn.value >= 0.5 && typeof A.level.isCutAway === 'function' && A.level.isCutAway(x, 99, z);
  if (!band && standGap(x, z) > (room ? LENS.cellIn : LENS.cell)) return true;
  return lensHard(x, y, z);
}
// the two that put the lens inside something (a thing, the solid of a cornice or a pilaster), not beside it
function lensHard(x, y, z) { return inThing(x, y, z) || proxyInside(x, y, z); }
function lensSafe(px, pz, x, y, z, skip) {
  const s = camSafe(px, pz, x, y, z, skip);
  return s >= 0 && lensBad(x, y, z, skip) ? -1 : s;
}
// (for the scripts: the follower's rule and the lens's rules at a place, from where she stands)
C.lensCheck = (x, y, z) => ({ safe: camSafe(W.hero.pos.x, W.hero.pos.z, x, y, z, CUT.over ? cutSkip() : null), bad: lensBad(x, y, z, CUT.over ? cutSkip() : null) });
// Where the rig puts the lens in or against a wall or in a thing (her back to a facade: the
// boom's last 0.15 m ends 0.2 m from the wall's line; the shoulder's step into a corner; a
// partition; a pillar beside her), it comes in toward her instead: level first, to over her
// head, then down to her head, where she fades. Which place on the way: below. Returns null where
// the place is good as it is: nothing changes where no wall or thing is that near.
function lensPlace(px, pz, x, y, z, skip) {
  const s0 = lensSafe(px, pz, x, y, z, skip);
  if (s0 >= 0) return null;
  let best = { x, y, z, s: s0 }, ok = null, clear = null;
  const hx = W.hero.pos.x, hz = W.hero.pos.z;
  const at = (ax, ay, az, bx, by, bz, k) => { const q = { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, z: az + (bz - az) * k }; q.s = lensSafe(px, pz, q.x, q.y, q.z, skip); return q; };
  // the first place on the way over a limit, to 3 mm and not to the 5 cm step: the place moves
  // evenly as she does
  const first = (ax, ay, az, bx, by, bz, k0, k, lim) => {
    let lo = k0, hi = k, q = at(ax, ay, az, bx, by, bz, k);
    for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2, qm = at(ax, ay, az, bx, by, bz, m); if (qm.s >= lim) { hi = m; q = qm; } else lo = m; }
    return q;
  };
  const along = (ax, ay, az, bx, by, bz) => {
    const L = Math.hypot(bx - ax, by - ay, bz - az);
    if (L < 1e-4) return;
    let k0 = 0;
    for (let d = LENS.step; d < L + LENS.step; d += LENS.step) {
      const k = Math.min(1, d / L), q = at(ax, ay, az, bx, by, bz, k);
      if (q.s > best.s) best = q;
      if (!ok && q.s >= 0) ok = first(ax, ay, az, bx, by, bz, k0, k, 0);
      if (q.s >= LENS.clear) { clear = first(ax, ay, az, bx, by, bz, k0, k, LENS.clear); return; }
      k0 = k;
    }
  };
  along(x, y, z, hx, y, hz);
  if (!clear && y > LENS.head + 0.05) along(hx, y, hz, hx, LENS.head, hz);
  // The first good place that also keeps the follower's clearance (LENS.clear, 2026-12-20: with her
  // back to a wall the first place by the rules was 0.167 m from the eaves, kamera.mjs 'vägg'),
  // unless it lies where she fades and a place by the rules lies farther out (in Pane Fresco the
  // clear one was by her head, faded to 0.8); then that one; with neither the clearest.
  const head = (q) => Math.hypot(q.x - hx, q.y - 1.5, q.z - hz);
  let pick = clear && (!ok || head(clear) >= RE.fadeFar || head(ok) < RE.fadeFar) ? clear : ok || best;
  // A place nearer the surfaces than the clearance (the proxy's voxels are 0.25 m: at 0.15 m from
  // a voxel's centre the surface may be 0.04 m off, and the near plane in it) is pushed out of the
  // proxy as the rig's place is, where that is a good place with the clearance: by a pillar in
  // Storkyrkan the first good place was by her head, the brick 0.04 m from the lens (2026-12-20).
  if (pick.s < LENS.clear) {
    const q = _lp.set(pick.x, pick.y, pick.z);
    camPush(q);
    const s = lensSafe(px, pz, q.x, q.y, q.z, skip);
    if (s >= LENS.clear && q.distanceTo(_lq.set(pick.x, pick.y, pick.z)) < 0.5) pick = { x: q.x, y: q.y, z: q.z, s };
  }
  // In a cut room a place over a counter or a shelf (no cell to stand on near: the only rule it
  // breaks, with the clearance kept) stays where the rig put it, rather than come in to where she
  // fades (Pane Fresco: 1.2 m in, faded to 0.79, kamera.mjs 'inne pane-fresco').
  if (head(pick) < RE.fadeFar && head({ x, y, z }) >= RE.fadeFar && CUT.over && inCutRoom(x, z)
    && camSafe(px, pz, x, y, z, skip) >= LENS.clear && !wallWithin(x, z, LENS.wallIn - 0.01, skip) && !lensHard(x, y, z)) return null;
  return pick;
}
// The highest the lens may rise from y toward top at (x, z): the proxy's voxels over it stop it.
function riseTo(x, y, z, top) {
  if (!PROXY.occ || top <= y) return top;
  const q = _fc.set(x, y, z);
  let ok = y;
  for (let yy = y + 0.1; yy < top + 0.1 - 1e-6; yy += 0.1) {
    q.y = Math.min(yy, top);
    let blocked = false;
    proxyNear(q, (vx, vy, vz) => { if (!blocked && vy > q.y - 0.05 && vy - q.y < 0.3 && Math.hypot(vx - q.x, vz - q.z) < 0.2) blocked = true; });
    if (blocked) break;
    ok = q.y;
  }
  return ok;
}
function followCam(px, pz, tx, ty, tz, o) {
  const L = R.lastCam;
  if (o.snap || !L || o.free) { R.round = 0; return { x: tx, y: ty, z: tz }; }
  let ox = L.x - L.px, oz = L.z - L.pz;
  if (R.looked) {
    const d = wrap(C.yaw - (L.yaw ?? C.yaw)), c = Math.cos(d), s = Math.sin(d);
    const rx = ox * c - oz * s, rz = oz * c + ox * s;
    ox = rx; oz = rz;
  }
  const x0 = W.hero.pos.x + ox, y0 = L.y, z0 = W.hero.pos.z + oz;
  // (the cap is per 1/60 s: o.fs is dt * 60, up to 3. Per frame it left the
  // camera half her turn at 30 fps and she was out of the picture in 105 of
  // 165 frames, judge 2026-10-31)
  let cap = FOLLOW.cap * o.fs;
  const dx = tx - x0, dy = ty - y0, dz = tz - z0, dl = Math.hypot(dx, dy, dz);
  o.dbg.gov = +dl.toFixed(3);
  o.dbg.catchup = 0;
  // The catch-up: where the capped step leaves her chest outside 0.8 of the
  // picture's half width (a turn faster than the cap, a slow frame), the
  // cap grows until she is inside it again or the step reaches the target.
  // Showing her wins over the smooth step.
  if (o.view && dl > cap) {
    const v = o.view, tf = Math.tan(camera.fov / 2 * DEG) * camera.aspect;
    const ndcX = (m) => {
      const kk = Math.min(1, cap * m / dl);
      const hx = W.hero.pos.x - (x0 + dx * kk), hz = W.hero.pos.z - (z0 + dz * kk);
      const along = hx * v.fx + hz * v.fz;
      // (as a share of what the lens can still show her at: 0.8 of the half
      // width plus its turn, RE.lensMax, in the look below)
      // (right over her the look tips down to her instead: not a catch-up)
      if (along < 0.3) return o.lens && Math.hypot(hx, hz) < 0.8 ? 0 : 9;
      return Math.atan2(Math.abs(hx * v.rx + hz * v.rz), along) / (Math.atan(0.8 * tf) + (o.lens ? RE.lensMax : 0));
    };
    if (ndcX(1) > 1) {
      let m = 1;
      for (const t of [1.5, 2, 3, 4, 6, 9, 14]) { m = t; if (cap * t >= dl || ndcX(t) <= 1) break; }
      if (ndcX(m) > 1) m = dl / cap;
      cap *= m;
      o.dbg.catchup = +m.toFixed(2);
    }
  }
  const k = dl > cap ? cap / dl : 1;
  const sT = camSafe(px, pz, tx, ty, tz, o.skip);
  const need = Math.min(FOLLOW.need, Math.max(0, sT));
  const first = { x: x0 + dx * k, y: y0 + dy * k, z: z0 + dz * k };
  first.s = k === 1 ? sT : camSafe(px, pz, first.x, first.y, first.z, o.skip);
  // The way round: where the straight way to the target passes a place that is not good (a
  // pilaster, a jamb, a cornice over her), the follower goes the lens's way in (lensPlace): level
  // to over her, then down toward her head, and from there out to the target, until the straight
  // way is good again (or for at most FOLLOW.round s).
  if (R.round && (G.t - R.round > FOLLOW.round || dl <= cap || lineGood(px, pz, x0, y0, z0, tx, ty, tz, o.skip))) R.round = 0;
  if (!R.round && first.s >= need - 1e-4 && first.s >= 0 && !lensBad(first.x, first.y, first.z, o.skip)) { o.dbg.follow = 'first'; return first; }
  // the search: steps of at most the cap from where it stands
  const cands = [first];
  const add = (vx, vy, vz, len, way) => {
    const l = Math.hypot(vx, vy, vz);
    if (l < 1e-5) { cands.push({ x: x0, y: y0, z: z0, way }); return; }
    const m = Math.min(cap, len ?? l) / l;
    cands.push({ x: x0 + vx * m, y: y0 + vy * m, z: z0 + vz * m, way });
  };
  for (const f of [0.66, 0.33, 0]) add(dx * k * f, dy * k * f, dz * k * f);
  const p0 = _fc.set(x0, y0, z0); camPush(p0);
  const ux = p0.x - x0, uy = p0.y - y0, uz = p0.z - z0, ul = Math.hypot(ux, uy, uz);
  if (ul > 1e-4) {
    add(ux, uy, uz);
    // out along the push and on toward the target, in a few blends
    for (const w of [0.3, 0.6, 1]) add(ux / ul + w * dx / (dl || 1), uy / ul + w * dy / (dl || 1), uz / ul + w * dz / (dl || 1), cap);
  }
  const p1 = _fc.set(first.x, first.y, first.z); camPush(p1);
  add(p1.x - x0, p1.y - y0, p1.z - z0);
  add(0, 1, 0, cap);
  // the way in: level to over her, and toward her head
  add(px - x0, 0, pz - z0, cap, 1);
  add(px - x0, 1.5 - y0, pz - z0, cap, 2);
  // Only good steps (the lens's rules hold all the way, 2026-12-20; since ddec7a3 a step against a
  // wall only counted as half a step further, and after a catch-up the camera stood in the
  // station's cornice on Munkbroleden for 16 frames, the whole picture concrete).
  let best = null, bestD = Infinity, soft = null, softD = Infinity, clear = null, inGood = null, inSafe = null;
  for (const c of cands) {
    if (c.s === undefined) c.s = camSafe(px, pz, c.x, c.y, c.z, o.skip);
    if (c.s < 0) continue;
    const bad = c.s < need - 1e-4 || lensBad(c.x, c.y, c.z, o.skip);
    const d = Math.hypot(tx - c.x, ty - c.y, tz - c.z);
    if (c.way && (!inSafe || c.way < inSafe.way)) inSafe = c;
    if (!bad) {
      if (c.way && (!inGood || c.way < inGood.way)) inGood = c;
      if (d < bestD) { bestD = d; best = c; }
    } else if (c.s >= need - 1e-4 && !lensHard(c.x, c.y, c.z)) { if (d < softD) { softD = d; soft = c; } }
    else if (!clear || c.s > clear.s) clear = c;
  }
  // Stuck (no good step gets on toward the target). Where the way on only passes beside a wall
  // line or over a cell she cannot stand on (a low wall on the quay, a shop's counter) and keeps the
  // clearance, the follower goes on past it: it may not rest there (lensPlace), but it may pass.
  // Without it the camera stood still while the target went round her, until she left the picture
  // and the catch-up jumped 0.52 m (kamera.mjs 2026-12-20: Skeppsbron, the doors of Sol Art and
  // Le Mirage), and in a shop the way round took it in to her head and kept it there (7-Eleven,
  // Poizen, Storkyrkoskolan: faded to 0.25). Where the way on is inside something (a pilaster, a
  // cornice, a thing) or too near a surface, the way round begins, and on it the good step in.
  const stall = !best || (dl > cap && bestD > dl - 0.25 * cap);
  if (stall && soft && softD < Math.min(bestD, dl) - 0.25 * cap) { R.round = 0; o.dbg.follow = 'past'; return soft; }
  if (!R.round && best && stall && inGood && inGood !== best) R.round = G.t;
  if (R.round && inGood) best = inGood;
  // No good step at all (it stands where it should not): out of it the way in, toward her, where she
  // stands; only then the nearest step to the target that breaks a rule, else the clearest.
  // Nowhere to step at all (it stands behind a wall from her or in a house cell, and so does every
  // step the cap allows) while the target is safe: it goes to the target at once. Walking out
  // through the wall at the cap put the lens in the plaster: a look of 75 deg in one frame turned
  // it round her into the next room, and it came back through the wall in 8 frames, the whole
  // picture plaster (hornkamera 2026-12-21, the shop Hilda Hilda at 192.9, 25.6). Behind the wall the
  // picture shows the wall, not her, so the cut only ends what was already lost.
  if (!best && !inSafe && !soft && !clear && sT >= 0) { R.round = 0; o.dbg.follow = 'cut'; return { x: tx, y: ty, z: tz }; }
  o.dbg.follow = best ? (R.round ? 'round' : 'good') : inSafe ? 'in' : soft ? 'soft' : clear ? 'clearest' : 'none';
  return best || inSafe || soft || clear || first;
}
// Good all along from (x0, y0, z0) to the target? Three places on the way.
function lineGood(px, pz, x0, y0, z0, tx, ty, tz, skip) {
  for (const f of [0.3, 0.6, 0.85]) if (lensSafe(px, pz, x0 + (tx - x0) * f, y0 + (ty - y0) * f, z0 + (tz - z0) * f, skip) < 0) return false;
  return true;
}

export function updateCameraRE4(dt, snap) {
  const nav = A.level.nav;
  // (the rates below are per 1/60 s, so up to 3 times a frame at 20 fps;
  // clamped at 1 they halved at 30 fps and the camera lost her)
  const fs = clamp(dt * 60, 0, 3);
  const frameStep = CAM.maxStep * fs;
  if (snap) G.follow.copy(W.hero.pos);
  else {
    const l = LN2 / RE.pivotHalf;
    G.follow.x = damp(G.follow.x, W.hero.pos.x, l, dt);
    G.follow.z = damp(G.follow.z, W.hero.pos.z, l, dt);
  }
  G.follow.y = 0;
  const px = G.follow.x, pz = G.follow.z, py = RE.pivotY;
  updateInside(dt, snap);
  const cutOn = !!(C.cutaway && A.level._cut && cutUniforms.uCutOn.value >= 0.5 && typeof A.level.isCutAway === 'function');
  CUT.over = cutOn && (!!C.inside || A.level.isCutAway(camera.position.x, 99, camera.position.z));
  const skip = CUT.over ? cutSkip() : null;

  // Aim blend: in over 0.18 s and out over 0.25 s, easeOutCubic both ways,
  // continuous when the button changes halfway.
  if (snap) R.aimK = R.aim ? 1 : 0;
  else if (R.aim) { let p = 1 - Math.cbrt(1 - R.aimK); p = Math.min(1, p + dt / RE.aimIn); R.aimK = 1 - (1 - p) ** 3; }
  else { let q = 1 - Math.cbrt(R.aimK); q = Math.min(1, q + dt / RE.aimOut); R.aimK = (1 - q) ** 3; }
  const ak = R.aimK, inW = C.inW;
  watchDinos(dt);

  // Yaw: behind her (the eased heading) plus the look and the threat lean.
  // A look turns the camera at once (no smoothing on the mouse); a swing
  // whose line meets a wall closer than the boom can draw in to this frame
  // is halved, up to four times, as with the free orbit (not in a quick
  // turn: there the boom draws in at once).
  const yawGoal = wrap(R.bodyCam + R.lookYaw + R.threatYaw);
  const lerp = (a, b, k) => a + (b - a) * k;
  // The camera follows the goal as it moves (a look at once, a turn on A
  // or D at its own 180 deg/s), and makes up a lag (a swing that waited
  // for the boom) at 240 deg/s more: catching up at once after a wait
  // swung it 9 deg in a frame, 0.7 m.
  const goalMove = Math.abs(wrap(yawGoal - (R.prevGoal ?? yawGoal)));
  R.prevGoal = yawGoal;
  if (snap) C.yaw = yawGoal;
  else {
    const maxYaw = Math.min(1200 * DEG * dt, goalMove + (R.qt ? 1200 : 240) * DEG * dt);
    let step = clamp(wrap(yawGoal - C.yaw), -maxYaw, maxYaw);
    const cp0 = Math.cos(C.pitch || 0), reach = C.boom * cp0;
    C.yawBlock = Infinity;
    for (let i = 0; !R.qt && i < 5 && Math.abs(step) > 1e-4 && reach > 0.5; i++) {
      const hh = C.yaw + step + (R.swing || 0);   // the boom's line as drawn (with the side swing)
      const l = boomLimitWide(px + Math.cos(hh) * R.side, pz + Math.sin(hh) * R.side, -Math.sin(hh), Math.cos(hh), reach + 0.1);
      // (0.1 m, not the boom's 0.3: a swing that needs the boom to come
      // in faster than the governor below lets the camera move made it
      // jump 0.2 m by a wall)
      if ((C.boom - 0.1 * fs) * cp0 <= l - 0.05) break;
      C.yawBlock = Math.min(C.yawBlock, l);
      step = i < 4 ? step * 0.5 : 0;
    }
    C.yaw = wrap(C.yaw + step);
  }
  // Her back to a wall (Q away from a facade, a dead end): the boom swings
  // out to the side, up to 70 deg, where it has 1.2 m, and looks across her
  // shoulder, instead of rising straight over her and looking down on her
  // crown (player judge 2026-10-30: after Q at Brunos Bildverkstad her back
  // and head were below the picture). It lifts only where no side has room.
  // Not while aiming (the view is the aim). At up to 240 deg/s.
  {
    const want = ak > 0.001 ? 0 : swingTarget(px, pz, R.qt ? qtEndYaw() : C.yaw, Math.cos(C.pitch || 0));
    R.swingT = want;
    R.swing = snap ? want : rampTo(R.swing || 0, want, SWING.rate * dt);
  }
  G.camYaw = C.yaw;
  const h = wrap(C.yaw + (R.swing || 0)), fx = Math.sin(h), fz = -Math.cos(h), bx = -fx, bz = -fz, rx = Math.cos(h), rz = Math.sin(h);

  // The rig wanted: exploring, indoors, aiming; a little further back at a
  // run and with a dinosaur on her heels.
  const run = clamp(W.hero.speed / 7.5, 0, 1) * (1 - ak) * (1 - inW);
  const threat = R.threatK * (1 - ak) * (1 - inW);
  // (rc: on the motorcycle and in the car the rig stands further back and higher, so the whole
  // vehicle and the street ahead are in the picture: vehicles.js CAM, set in update.js)
  const rc = G.rideCam;
  const sideW = rc && rc.side != null ? rc.side : lerp(RE.side, RE.aimSide, ak);
  const upW = lerp(RE.up, RE.aimUp, ak) + (rc ? rc.up : 0);
  const wantBoom = lerp(lerp(RE.boom, RE.inBoom, inW), RE.aimBoom, ak) + RE.runBoom * run + RE.threatBoom * threat + (rc ? rc.boom : 0);
  // view pitch, positive looks down
  const viewDown = clamp(lerp(lerp(RE.down, RE.inDown, inW), RE.aimDown, ak) + RE.threatDown * threat - R.lookPitch - R.tall, -60 * DEG, 60 * DEG);
  // The rig turns with the view about the shoulder, so looking up lowers
  // the camera; it stays 0.6 m above the street, and past that (or past 25
  // deg up) the lens tilts in place instead.
  const minOrbit = Math.asin(clamp((RE.camMinY - py - upW) / Math.max(C.boom, 0.3), -1, 1));
  const orbit = Math.max(viewDown, minOrbit, -25 * DEG);
  C.pitch = orbit;
  const cp = Math.cos(orbit), sp = Math.sin(orbit);

  // Shoulder first: a sphere of 0.25 m cast to her right, now and 0.25 s
  // ahead. It comes in at up to 0.3 m a frame and goes out with a 0.35 s
  // half-life.
  // Where she will be in 0.25 s: from how she actually moves (running into
  // a wall her wanted velocity stays, and the point ended inside the wall,
  // which pulled the boom in to nothing), and short of the walls ahead.
  if (snap || R.vx == null) { R.vx = 0; R.vz = 0; }
  else if (dt > 0) {
    R.vx = damp(R.vx, (W.hero.pos.x - R.lastX) / dt, 12, dt);
    R.vz = damp(R.vz, (W.hero.pos.z - R.lastZ) / dt, 12, dt);
  }
  R.lastX = W.hero.pos.x; R.lastZ = W.hero.pos.z;
  let qx = px + R.vx * 0.25, qz = pz + R.vz * 0.25;
  {
    const ql = Math.hypot(qx - px, qz - pz);
    if (ql > 0.05) {
      const hit = nav.ray(px, pz, (qx - px) / ql, (qz - pz) / ql, ql + 0.35, skip);
      if (hit) { const t = Math.max(0, hit.t - 0.35) / ql; qx = px + (qx - px) * t; qz = pz + (qz - pz) * t; }
    }
  }
  const sideRay = (x, z) => {
    let l = nav.ray(x, z, rx, rz, sideW + RE.sphere, skip);
    l = l ? l.t : sideW + RE.sphere;
    for (let t = 0.1; t < l; t += 0.1) if (!overCutCell(x + rx * t, z + rz * t) && houseCell(x + rx * t, z + rz * t)) { l = t; break; }
    return l;
  };
  // (as the boom below: in at 0.3 m a frame to what is there now, at 0.1
  // m a frame to what comes in 0.25 s)
  const slNow = sideRay(px, pz);
  const sl = houseCell(qx, qz) ? slNow : Math.min(slNow, sideRay(qx, qz));
  const sideHard = clamp(slNow - RE.sphere, 0, sideW), sideWant = clamp(sl - RE.sphere, 0, sideW);
  if (snap) R.side = sideWant;
  else if (sideHard < R.side) R.side = Math.max(sideHard, R.side - frameStep);
  else if (sideWant < R.side) R.side = Math.max(sideWant, R.side - 0.1 * fs);
  else R.side = damp(R.side, sideWant, LN2 / RE.outHalf, dt);
  const sx = px + rx * R.side, sz = pz + rz * R.side, sy = py + upW;

  // Then the boom back from the shoulder: the house walls in plan, three
  // lines 0.4 m wide.
  const reachMax = wantBoom * cp + RE.clear;
  // Two limits. The hard one is the boom's own line now: the boom comes in to
  // it at up to 0.3 m a frame (0.9 in a quick turn). The soft one adds her
  // place in 0.25 and 0.5 s (from how she actually moves) and the yaw
  // still to come: the boom eases in to it at 0.1 m a frame, so a corner
  // seen coming does not pull the picture in at once. (A house corner
  // swept onto the line as she slid along a facade at a sprint pulled the
  // boom from 2.9 to 0.5 m at 0.3 m a frame: 0.45 m camera steps.)
  // The two lines 0.2 m to either side of the boom (they keep it off a
  // doorway's jamb) are soft too: running past a facade's jog the right
  // one grazed the corner she had just passed, and pulled the boom in.
  let lim = boomLimit(sx, sz, bx, bz, reachMax);
  const dbg = (C.dbg = { now: lim, q: null, ahead: null, block: C.yawBlock, sl, push: C.push.length(), lift: C.lift || 0, wantBoom, target: 0, soft: 0 });
  lim = Math.min(lim, C.yawBlock ?? Infinity);
  let soft = Math.min(lim, boomLimitWide(sx, sz, bx, bz, reachMax));
  for (const k of [1, 2]) {
    let ax = px + R.vx * 0.25 * k, az = pz + R.vz * 0.25 * k;
    const ql = Math.hypot(ax - px, az - pz);
    if (ql < 0.05) break;
    const hit = nav.ray(px, pz, (ax - px) / ql, (az - pz) / ql, ql + 0.35, skip);
    if (hit) { const t = Math.max(0, hit.t - 0.35) / ql; ax = px + (ax - px) * t; az = pz + (az - pz) * t; }
    const qsx = ax + rx * R.side, qsz = az + rz * R.side;
    if (houseCell(qsx, qsz)) continue;
    const l = boomLimitWide(qsx, qsz, bx, bz, reachMax);
    dbg.q = Math.min(dbg.q ?? Infinity, l);
    soft = Math.min(soft, l);
  }
  // In a quick turn only the next 0.1 s of the sweep (the boom comes in at
  // 0.9 m a frame there): the whole half turn folded the boom to its
  // minimum at once, for the narrowest direction of the sweep.
  const yawEnd = wrap((R.qt ? wrap(R.qt.from + R.qt.dir * Math.PI * easeInOutSine(Math.min(1, (R.qt.t + 0.1) / RE.quick)) + R.threatYaw) : yawGoal) + (R.swingT || 0));
  const ahead = wrap(yawEnd - h);
  if (Math.abs(ahead) > 0.02) {
    const n = clamp(Math.ceil(Math.abs(ahead) / (10 * DEG)), 2, 18);
    let la = Infinity;
    for (let i = 1; i <= n + 1; i++) {
      const hh = h + ahead * (i <= n ? i / n : 1.5);
      la = Math.min(la, boomLimitWide(px + Math.cos(hh) * R.side, pz + Math.sin(hh) * R.side, -Math.sin(hh), Math.cos(hh), reachMax));
    }
    dbg.ahead = la;
    if (R.qt) lim = Math.min(lim, la); else soft = Math.min(soft, la);
  }
  soft = Math.min(soft, lim);
  C.lim = lim;
  // At least 0.6 m where there is room; with a wall closer behind her the
  // boom stops short of it (0.15 m at least) and the camera rises over her
  // instead (the lift below): a 0.6 m boom ended in the wall there, and the
  // props push threw the camera about inside it.
  const minB = (l) => Math.min(RE.minBoom, Math.max(0.15, (l - RE.clear) / cp));
  const target = clamp((lim - RE.clear) / cp, minB(lim), wantBoom);
  const softT = clamp((soft - RE.clear) / cp, minB(soft), wantBoom);
  dbg.target = target; dbg.soft = softT;
  if (snap) C.boom = softT;
  else if (target < C.boom) C.boom = Math.max(target, C.boom - frameStep * (R.qt ? 3 : 1));
  else if (softT < C.boom) C.boom = Math.max(softT, C.boom - 0.1 * fs);
  else C.boom = damp(C.boom, softT, LN2 / RE.outHalf, dt);
  // Safety: the boom may not end past a house wall on its own line. This
  // is the only jump larger than a frame's step, and it is counted.
  const limNow = boomLimit(sx, sz, bx, bz, C.boom * cp + 0.1);
  if (C.boom * cp > limNow - 0.05 && limNow < C.boom * cp + 0.1 && !snap) {
    const nb = Math.max(0.15, limNow - 0.05) / cp;
    if (C.boom - nb > frameStep * (R.qt ? 3 : 1) + 1e-6) { C.snaps++; log({ type: 'game', name: 'cam_snap', from: +C.boom.toFixed(2), to: +nb.toFixed(2) }); }
    C.boom = Math.min(C.boom, nb);
  }

  // A boom held under 1.5 m (her back to a wall, a dead end) rises up to
  // 0.9 m and tilts down over her shoulder, into free air only (signs,
  // lanterns and ceilings cap it), at most 8 cm a frame.
  const craneK = R.qt ? 0 : smooth01((RE.craneBelow - C.boom) / 0.9) * (1 - ak);
  let liftWant = craneK * RE.crane;
  if (liftWant > 0.01 && PROXY.occ) {
    // Only what is over the camera stops it (a test against the clearance
    // where it starts flipped the lift from frame to frame with her back
    // to a wall, and a wall beside it is as near at any height). Tested
    // over where the camera stood last frame: the boom's end itself is in
    // the wall when the room behind her is shorter than the boom's 0.6 m.
    const q = tmpB.set(camera.position.x, sy + C.boom * sp, camera.position.z);
    const base = q.y;
    let ok = 0;
    for (let l = 0.1; l <= liftWant + 1e-6; l += 0.1) {
      q.y = base + l;
      let blocked = false;
      proxyNear(q, (x, y, z) => { if (!blocked && y > q.y - 0.05 && y - q.y < 0.3 && Math.hypot(x - q.x, z - q.z) < 0.2) blocked = true; });
      if (blocked) break;
      ok = l;
    }
    liftWant = Math.min(liftWant, ok);
  }
  const liftStep = 0.08 * fs;
  C.lift = snap ? liftWant : (C.lift || 0) + clamp(liftWant - (C.lift || 0), -liftStep, liftStep);
  const lift = C.lift;

  const want = tmpA.set(sx + bx * C.boom * cp, sy + C.boom * sp + lift, sz + bz * C.boom * cp);
  if (!C.wantXZ) C.wantXZ = { x: 0, z: 0 };
  C.wantXZ.x = want.x; C.wantXZ.z = want.z;
  // Props: the push out of the voxel proxy (radius 0.35 m), in full every
  // frame. The target below is where the camera should be now; the
  // follower after it moves the camera there. (The push used to be eased
  // here, and a 0.71 m push that ended let go in one frame: 'vägg'.)
  const pushed = tmpB.copy(want);
  camPush(pushed);
  // (kept on the side it pushed to last frame, if that is as clear: a thin
  // prop between the boom's end and the last push flipped it across)
  if (!snap && C.push.lengthSq() > 1e-4 && camClearance(want) < PROXY_R
    && (pushed.x - want.x) * C.push.x + (pushed.y - want.y) * C.push.y + (pushed.z - want.z) * C.push.z < 0) {
    const same = tmpC.copy(want).add(C.push);
    camPush(same);
    if (camClearance(same) >= camClearance(pushed) - 0.05) pushed.copy(same);
  }
  C.push.copy(pushed).sub(want);
  const cam = { x: pushed.x, z: pushed.z };
  let cy = Math.max(0.35, pushed.y);
  nav.collide(cam, CUT.over ? CAM.clearIn : LENS_ON ? LENS.wall : RE.sphere, skip);
  // (C.trace, for scripts/hornkamera.mjs: where each stage put the lens this frame)
  const tr = C.trace ? (dbg.st = { rig: [want.x, want.y, want.z], push: [pushed.x, pushed.y, pushed.z], wall: [cam.x, cy, cam.z] }) : null;
  // Inside the cut house the camera stays under its ceiling (0.3 m below
  // the cut): above it, it looked down on the cut wall tops.
  if (CUT.over && inCutRoom(cam.x, cam.z)) cy = Math.min(cy, cutUniforms.uCutY.value - 0.35);
  // Never past her: with her back to a wall the push off the facade sent
  // the camera forward through her, and it looked back at the street she
  // faced away from. It stays at least 0.15 m behind her neck along the
  // view (then over her head: the lift above is at its full 0.9 m there).
  const along = (cam.x - px) * fx + (cam.z - pz) * fz;
  if (along > -0.15) {
    cam.x -= fx * (along + 0.15); cam.z -= fz * (along + 0.15);
  }
  // Squeezed (her back in a door recess, an arch over her): where nothing
  // behind her is clear, the camera moves forward into her head and she
  // fades.
  let fwdWant = 0;
  if (PROXY.occ && camClearance(tmpC.set(cam.x, cy, cam.z)) < 0.22) {
    fwdWant = 0.45;
    for (let s0 = 0.05; s0 <= 0.45; s0 += 0.05) if (camClearance(tmpC.set(cam.x + fx * s0, cy, cam.z + fz * s0)) >= 0.22) { fwdWant = s0; break; }
  }
  R.fwd = snap ? fwdWant : (R.fwd || 0) + clamp(fwdWant - (R.fwd || 0), -0.05 * fs, 0.05 * fs);
  if (R.fwd > 1e-3) { cam.x += fx * R.fwd; cam.z += fz * R.fwd; }
  if (houseCell(cam.x, cam.z, true)) {
    let t = 1;
    while (t > 0 && houseCell(px + (cam.x - px) * t, pz + (cam.z - pz) * t, true)) t -= 0.05;
    cam.x = px + (cam.x - px) * Math.max(t, 0); cam.z = pz + (cam.z - pz) * Math.max(t, 0);
  }
  // In a quick turn the camera keeps 0.95 m from her head: where the swept
  // boom comes in, it goes over her instead of through her (player judge:
  // fade 0.63 at 0.1 s into Q on the street, the picture full of her jacket).
  // (and for 0.8 s after it, while the boom draws out again)
  if (R.qt || G.t - (R.qtEndT ?? -9) < 0.8) {
    const dh = Math.hypot(cam.x - W.hero.pos.x, cam.z - W.hero.pos.z);
    let need = 1.5 + Math.sqrt(Math.max(0, 0.95 * 0.95 - dh * dh));
    if (CUT.over && inCutRoom(cam.x, cam.z)) need = Math.min(need, cutUniforms.uCutY.value - 0.35);
    // (only into free air, as the lift above: under a ledge, a tree's crown or a ceiling it rose
    // into them, 2026-12-14)
    if (cy < need) cy = LENS_ON ? riseTo(cam.x, cy, cam.z, need) : need;
  }
  if (tr) tr.rules = [cam.x, cy, cam.z];
  // (the place the follower goes to is a good one: lensPlace above)
  const place = LENS_ON ? lensPlace(px, pz, cam.x, cy, cam.z, skip) : null;
  dbg.place = place ? +Math.hypot(place.x - cam.x, place.y - cy, place.z - cam.z).toFixed(3) : 0;
  if (place) { cam.x = place.x; cy = place.y; cam.z = place.z; }
  const tgt = followCam(px, pz, cam.x, cy, cam.z, { snap, free: R.qt || (ak > 0.001 && ak < 0.999), fs, skip, dbg, view: { fx, fz, rx, rz }, lens: !R.looked && ak < 0.01 && !R.qt });
  if (tr) { tr.place = place ? [place.x, place.y, place.z] : null; tr.follow = [tgt.x, tgt.y, tgt.z]; }
  cam.x = tgt.x; cy = tgt.y; cam.z = tgt.z;
  C.house = houseCell(cam.x, cam.z, true);
  if (C.house) {
    // the last resort: never in a house; counted (the judge wants none)
    let t = 1;
    while (t > 0 && houseCell(px + (cam.x - px) * t, pz + (cam.z - pz) * t, true)) t -= 0.05;
    cam.x = px + (cam.x - px) * Math.max(t, 0); cam.z = pz + (cam.z - pz) * Math.max(t, 0);
    C.snaps++;
    log({ type: 'game', name: 'cam_snap', house: true });
  }
  camera.position.set(cam.x, cy, cam.z);
  R.lastCam = { x: cam.x, y: cy, z: cam.z, px: W.hero.pos.x, pz: W.hero.pos.z, yaw: C.yaw };
  C.clearance = camClearance(camera.position);
  // the near plane comes in where the lens is close to a wall, a ceiling or a thing (common.js)
  lensNear(CUT.over || C.clearance < PROXY_R - 1e-3 || wallWithin(cam.x, cam.z, 0.5, skip));

  // The lens looks along the view; lifted, it tilts down so her shoulder
  // stays in the picture.
  const tilt = lift > 1e-3 ? Math.atan2(lift, C.boom * cp + 1.2) * 0.9 : 0;
  let vd = viewDown + tilt;
  // Pulled in close (her back to a wall, a dead end), the lens tips down
  // until her upper back (1.2 m) is at least 8 deg inside the bottom edge;
  // otherwise the view went out over her head and she was not in it.
  // (also right over her, less than 0.8 m off: the camera cranes up there
  // and the shoulder offset no longer puts her ahead of it, 'sväng')
  const hdC = Math.hypot(cam.x - px, cam.z - pz);
  if (R.lookPitch <= 0 && ((cam.x - px) * fx + (cam.z - pz) * fz < -0.1 || hdC < 0.8)) {
    const hd0 = Math.max(0.05, hdC);
    const need = Math.atan2(cy - 1.2, hd0) - (camera.fov / 2 - 8) * DEG;
    if (need > vd) vd = Math.min(need, 75 * DEG);
  }
  // Close beside her (the boom held short by a wall, the shoulder offset
  // then puts her chest far to the side) the lens turns toward her until
  // her chest is inside 0.75 of the half width, up to 45 deg, so the
  // follower does not have to jump the camera to show her (kamera.mjs:
  // chest in the picture and no step over 0.15 m, 2026-11-02).
  let lfx = fx, lfz = fz;
  R.lens = 0;
  if (!R.looked && ak < 0.01 && !R.qt) {
    const hx = W.hero.pos.x - cam.x, hz = W.hero.pos.z - cam.z;
    const a = Math.atan2(hx * rx + hz * rz, hx * fx + hz * fz);
    const hA = Math.atan(0.75 * Math.tan(camera.fov / 2 * DEG) * camera.aspect);
    if (Math.abs(a) > hA) {
      const d = Math.sign(a) * Math.min(Math.abs(a) - hA, RE.lensMax);
      lfx = fx * Math.cos(d) + rx * Math.sin(d); lfz = fz * Math.cos(d) + rz * Math.sin(d);
      R.lens = d;
    }
  }
  const fov = lerp(lerp(RE.fov, RE.inFov, inW), RE.aimFov, ak) + RE.tallFov * clamp(R.tall / (10 * DEG), 0, 1);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.lookAt(cam.x + lfx * Math.cos(vd), cy - Math.sin(vd), cam.z + lfz * Math.cos(vd));
  // Her chest at most 0.78 down the picture: the rule above is for her
  // straight ahead, and with the lens turned she is nearer and lower
  // ('vägg', backing into the wall: y -0.99). Tipped on in 1.5 deg steps.
  if (!R.looked && ak < 0.01 && !R.qt) {
    for (let it = 0; it < 30 && R.lookPitch <= 0 && vd < 80 * DEG; it++) {
      camera.updateMatrixWorld();
      if (tmpC.set(W.hero.pos.x, 1.2, W.hero.pos.z).project(camera).y >= -0.78) break;
      vd += 1.5 * DEG;
      camera.lookAt(cam.x + lfx * Math.cos(vd), cy - Math.sin(vd), cam.z + lfz * Math.cos(vd));
    }
  }
  dbg.shake = null;
  if (G.shake > 0 && !snap) {
    G.shake = Math.max(0, G.shake - dt * 1.2);
    // (reported, so the camera judge can tell the shake from a jump)
    const sx0 = (Math.random() - 0.5) * G.shake * 0.4, sy0 = (Math.random() - 0.5) * G.shake * 0.4;
    camera.position.x += sx0; camera.position.y += sy0;
    dbg.shake = [sx0, sy0];
  }
  // Closer than 0.9 m to her head she fades, down to 25 % at 0.65 m.
  const hd = Math.hypot(camera.position.x - W.hero.pos.x, camera.position.y - 1.5, camera.position.z - W.hero.pos.z);
  // (eased, fast down and slower up, so a camera shaking at the limit does
  // not flicker her)
  const fadeWant = clamp(0.25 + 0.75 * (hd - RE.fadeNear) / (RE.fadeFar - RE.fadeNear), 0.25, 1);
  R.fade = snap ? fadeWant : damp(R.fade, fadeWant, fadeWant < R.fade ? 25 : 6, dt);
  if (R.fade > 0.995) R.fade = 1;
  // the story's own camera over her shoulder (story.js) sees her whole: no fade from where the game's camera stands
  if (W.story && W.story.cam.w > 0.05) R.fade = 1;
  heroFade(R.fade);
}
