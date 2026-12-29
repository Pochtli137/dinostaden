// The camera on the roofs (docs/takflyg.md; a prototype behind ?takflyg=1). The Resident Evil 4 camera
// (re4.js) is built for the street: its boom, its swing and its place are all measured along the nav's
// walkable cells, and over a house there are none. While she walks on a roof (takflyg/index.js onRoof)
// this one has the frame instead: behind her and a little above, the same keys, mouse and touch (R.body,
// R.lookYaw and R.lookPitch are re4Controls'), the boom drawn in where a chimney, a dormer or a taller
// house stands in its line (the roofs' own heights, roofs.js). It cuts in (RC.blend 0): brought in from where
// the picture was (the flight's camera) over 0.9 s it went through the pterosaur's head, which stands beside her.
//
// Heights here are the picture's (metres over the sea); the camera is set that much lower than the
// hills lift it (game/render.js lifts it by G.terrLift, the street under her).

import * as THREE from 'three';
import { DEG, clamp, damp, dampAngle, wrap } from '../../util.js';
import { G, W } from '../state.js';
import { camera } from '../render.js';
import { R, RE } from './re4.js';
import { C } from './common.js';

export const RC = {
  boom: 5.2,          // m behind her (the street's is 2.6: up here the view is the point)
  pivotY: 1.5,        // m over her feet
  side: 0.35,         // m to her right
  down: 17 * DEG,     // the view's tilt down
  fov: 60,
  minBoom: 0.9,
  clear: 0.5,         // m the camera keeps over what is under it
  blend: 0,           // s in from the flight's camera; 0 = a cut
};
const S = { k: 0, yaw: 0, boom: RC.boom, on: false };
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _p0 = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _t = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const smooth = (x) => x * x * (3 - 2 * x);

// She has left the roof: the next time it starts from the picture again.
export function roofCamOff() { S.on = false; S.k = 0; }

// The frame's camera while she is on a roof. snap: at once, no way in.
export function roofCamera(dt, snap, roofs) {
  const h = W.hero, terr = G.terrLift || 0;
  if (!S.on) {
    S.on = true; S.k = snap || RC.blend <= 0 ? 1 : 0; S.boom = RC.boom;
    S.yaw = wrap(R.bodyCam + R.lookYaw);
    // where the picture was: the camera as it stands, in the picture's heights
    _p0.copy(camera.position); _p0.y += terr; _q0.copy(camera.quaternion);
  }
  S.k = snap || RC.blend <= 0 ? 1 : clamp(S.k + dt / RC.blend, 0, 1);
  const goal = wrap(R.bodyCam + R.lookYaw);
  S.yaw = snap ? goal : dampAngle(S.yaw, goal, 16, dt);
  const fx = Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = Math.sin(S.yaw);
  const vd = clamp(RC.down - R.lookPitch, -50 * DEG, 60 * DEG), cv = Math.cos(vd), sv = Math.sin(vd);
  const px = h.pos.x + rx * RC.side, py = h.alt + RC.pivotY, pz = h.pos.z + rz * RC.side;
  // the boom: as far as nothing stands in its line
  let lim = RC.boom;
  if (roofs) {
    for (let s = 0.4; s <= RC.boom + 0.01; s += 0.2) {
      const x = px - fx * cv * s, z = pz - fz * cv * s, y = py + sv * s;
      if (roofs.surface(x, z) > y - RC.clear) { lim = Math.max(RC.minBoom, s - 0.3); break; }
    }
  }
  S.boom = snap || lim < S.boom ? lim : damp(S.boom, lim, 3, dt);
  let x = px - fx * cv * S.boom, y = py + sv * S.boom + 0.25, z = pz - fz * cv * S.boom;
  // never under the roof it stands over
  if (roofs) { const top = roofs.surface(x, z); if (top && top < y + 6 && y < top + RC.clear) y = top + RC.clear; }
  _p.set(x, y, z);
  _t.set(x + fx * cv, y - sv, z + fz * cv);
  _q.setFromRotationMatrix(_m.lookAt(_p, _t, _up));
  const k = smooth(S.k);
  if (k >= 1) { camera.position.copy(_p); camera.quaternion.copy(_q); }
  else { camera.position.copy(_p0).lerp(_p, k); camera.quaternion.copy(_q0).slerp(_q, k); }
  camera.position.y -= terr;
  const fov = camera.fov + (RC.fov - camera.fov) * (k >= 1 ? 1 : clamp(dt * 4, 0, 1));
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  // (what the street's camera keeps for the others while it is skipped)
  G.follow.set(h.pos.x, 0, h.pos.z); C.yaw = S.yaw; R.fade = 1;
}
export const roofCamState = () => ({ on: S.on, k: +S.k.toFixed(2), boom: +S.boom.toFixed(2) });
