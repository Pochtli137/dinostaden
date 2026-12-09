// In or out of a house: the cutaway and the camera's weight indoors.

import { camera } from '../render.js';
import { damp } from '../../util.js';
import { A, W, log } from '../state.js';
import { C, PROXY_R } from './common.js';
import { proxyNear } from './proxy.js';

// Interiors (level.interiorAt / level.setInside, when the level has them):
// indoors the boom comes in to 3 m and the pitch goes to 40 deg, starting
// 0.35 s before she reaches the door. The house is cut away while she or
// the camera is inside it, so the camera has left before it closes again.
export function updateInside(dt, snap) {
  let here = null, soon = null, camIn = null;
  if (typeof A.level.interiorAt === 'function') {
    here = A.level.interiorAt(W.hero.pos.x, W.hero.pos.z) || null;
    soon = here || A.level.interiorAt(W.hero.pos.x + W.hero.vel.x * 0.35, W.hero.pos.z + W.hero.vel.y * 0.35) || null;
    // the camera, or the end of its boom (before the props push held it
    // back at the facade over the door, and it then crossed the wall
    // there before the cut began)
    camIn = A.level.interiorAt(camera.position.x, camera.position.z) || (C.wantXZ && A.level.interiorAt(C.wantXZ.x, C.wantXZ.z)) || null;
  }
  C.inside = here;
  // (a room with vaults, Storkyrkan, is as high as a street is wide: the street's boom and view hold there)
  const low = soon && !soon.vaults ? 1 : 0;
  C.inW = snap ? low : damp(C.inW, low, 4, dt);
  // The house stays cut away while the camera is within its push radius of
  // the cut part (the doorway, the facade band above it): closing it there
  // brought back walls inside that radius in one frame, more than the push
  // may move per frame, and the camera stood 0.06 m from them.
  let camNear = null;
  if (!here && !camIn && C.cutaway && typeof A.level.isCutAway === 'function') {
    const p = camera.position;
    let near = false;
    proxyNear(p, (x, y, z) => { if (!near && Math.hypot(p.x - x, p.y - y, p.z - z) < PROXY_R && A.level.isCutAway(x, y, z)) near = true; }, true);
    if (near) camNear = C.cutaway;
  }
  const cut = here || camIn || camNear;
  if (cut !== C.cutaway) {
    C.cutaway = cut;
    // cut at once when the camera, not she, is what entered
    if (typeof A.level.setInside === 'function') A.level.setInside(cut, !!cut && !here && !!camIn);
    log({ type: 'game', name: cut ? 'cam_inside' : 'cam_outside', id: cut ? (cut.id ?? cut.name ?? true) : null });
  }
}
