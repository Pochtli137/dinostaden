// The camera before 2026-10-29, unchanged, for the pilot pose shared with
// the Cycles renders (__game.pose). (Playing with it, ?kamera=gammal, was
// taken out on 2026-11-22.)

import { A, G, W } from '../state.js';
import { clamp, damp, dampAngle, wrap } from '../../util.js';
import { camera } from '../render.js';
import { updateInside } from './inside.js';
import { CAM_AIM, CAM_BACK, CAM_CLEAR, CAM_MIN, CAM_TIGHT, CAM_UP, boomLimit } from './common.js';

// The camera before 2026-10-29, unchanged: ?kamera=gammal and the pilot pose.
export function updateCameraOld(dt, snap) {
  updateInside(dt, snap);
  if (snap) G.follow.copy(W.hero.pos);
  else {
    G.follow.x = damp(G.follow.x, W.hero.pos.x, 10, dt);
    G.follow.z = damp(G.follow.z, W.hero.pos.z, 10, dt);
    G.follow.y = 0;
  }
  if (snap || G.camYaw == null) G.camYaw = G.camHeading;
  else G.camYaw = dampAngle(G.camYaw, G.camHeading, 14, dt);
  const h = G.camYaw;
  const bx = -Math.sin(h), bz = Math.cos(h);
  const lim = boomLimit(G.follow.x, G.follow.z, bx, bz, CAM_BACK + CAM_CLEAR);
  // Look ahead along the turn still to come (the aim leads the camera), so
  // the boom starts drawing in before it swings across a corner.
  let limAhead = lim;
  const ahead = wrap(G.camHeading - h);
  if (Math.abs(ahead) > 0.02) {
    for (const k of [0.5, 1, 1.5]) {
      const hh = h + ahead * k;
      limAhead = Math.min(limAhead, boomLimit(G.follow.x, G.follow.z, -Math.sin(hh), Math.cos(hh), CAM_BACK + CAM_CLEAR));
    }
  }
  const target = clamp(limAhead - CAM_CLEAR, CAM_MIN, CAM_BACK);
  if (snap || G.boom == null) G.boom = Math.min(target, Math.max(CAM_TIGHT, lim - 0.15));
  else G.boom = damp(G.boom, target, target < G.boom ? 12 : 4, dt);
  // The damping may run up to 5 cm short of the wall (lim is now the wall
  // itself, not the start of the strip in front of it), and at a dead end
  // the boom goes shorter than CAM_MIN rather than out of the street: the
  // view then looks down.
  G.boom = Math.min(G.boom, Math.max(CAM_TIGHT, lim - 0.05));
  const cp = { x: G.follow.x + bx * G.boom, z: G.follow.z + bz * G.boom };
  // keep the camera clear of facades beside it (eaves and signs stick out)
  A.level.nav.collide(cp, CAM_CLEAR);
  camera.position.set(cp.x, CAM_UP, cp.z);
  camera.lookAt(G.follow.x, CAM_AIM, G.follow.z);
  if (G.shake > 0 && !snap) {
    G.shake = Math.max(0, G.shake - dt * 1.2);
    camera.position.x += (Math.random() - 0.5) * G.shake * 0.6;
    camera.position.y += (Math.random() - 0.5) * G.shake * 0.6;
  }
  if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
}
