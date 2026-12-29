// updateCamera(): the Resident Evil 4 camera, then the sun, the hole and the
// dinosaurs too near the lens.

import { G, W, log } from '../state.js';
import { clamp } from '../../util.js';
import { camera } from '../render.js';
import { updateCameraRE4 } from './re4.js';
import { cameraTail } from './common.js';
import { roofCamera } from './roof.js';
import { holeUniforms } from '../../level.js';

export function updateCamera(dt, snap) {
  // on a roof its own camera (camera/roof.js; ?takflyg=1, takflyg/index.js), instead of the street's
  const roof = W.takflyg && W.takflyg.onRoof ? W.takflyg : null;
  if (roof) roofCamera(dt, snap, roof.roofs); else updateCameraRE4(dt, snap || G.camSnap);
  G.camSnap = false;
  cameraTail(dt, snap);
  // (no hole in the houses round her up there: the walls it looks through are under her)
  if (roof) { G.hole = 0; holeUniforms.uHoleOn.value = 0; }
  dinosNearLens();
}

// A dinosaur whose body the camera is in, or within 0.35 m of, is not drawn
// (its meshes hidden, the model and its id untouched) until the camera is
// 0.6 m clear of it. In a room the camera's boom does not see the animals:
// a triceratops breaking into Slottsboden filled the picture with the
// inside of its frill (beige, judge 2026-10-31) or put the lens among its
// horns. The body: a capsule along its heading from 0.8 of its head
// distance behind to its head, its radius, up to 1.2 times its height.
const _lensDist = (d, c) => {
  const k = d.kind, f = k.front || d.radius * 2, sx = Math.sin(d.heading), sz = -Math.cos(d.heading);
  const ax = d.pos.x - sx * f * 0.8, az = d.pos.z - sz * f * 0.8, ex = sx * f * 1.8, ez = sz * f * 1.8;
  const t = clamp(((c.x - ax) * ex + (c.z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
  const dh = Math.hypot(c.x - ax - ex * t, c.z - az - ez * t) - d.radius;
  const dv = c.y - (k.height || 2) * 1.2;
  return dv > 0 ? Math.hypot(Math.max(dh, 0), dv) : dh;
};
function dinosNearLens() {
  const c = camera.position;
  for (const d of W.dinos) {
    const on = !!d.lensHidden;
    let hide = false;
    if (!d.dead && !d.removed && d.model.visible) {
      const dist = _lensDist(d, c);
      hide = on ? dist < 0.6 : dist < 0.35;
    }
    if (hide !== on) {
      d.lensHidden = hide;
      for (const o of d.model.children) o.visible = !hide;
      if (hide) log({ type: 'game', name: 'dino_lens_hidden', id: d.id, dino: d.type });
    }
  }
}
