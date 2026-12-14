// A gold triangle over the head of someone with a task for her (Kim
// 2026-11-22: "karaktärer som man kan få ett uppdrag från ... behöver ha nån
// sorts triangel ovanför dom så att man kan aktivera dom"). It points down at
// the person, bobs gently, turns to the camera so it always reads as a
// triangle, grows with the distance so it is seen across a square, and shows
// faintly through the houses (a second copy drawn over everything at a third
// of its strength), so a nine-year-old finds the person from down the street.
// Near enough to talk (target) it pulses; it goes when the task is
// done or cannot be taken now.
//
//   const m = new QuestMarker(group)        // its meshes go into group
//   m.update(dt, { t, camera, on, near, x, y, z })   // y: the top of the head (world, flat)
//   m.screen(camera) -> { x, y, r } | null  // where it is on the screen (px), for a tap
//   m.dispose()
//
// Cost: four meshes of 8 triangles each (the triangle and its rim, and their
// ghosts) and two shared material pairs for all markers; nothing is drawn
// while it is off, and one outside a camera's view is left out by three's own
// test (2026-12-14: they were drawn wherever she looked, 48 draw calls a
// frame with twelve people marked). The hills lift it in the vertex shader
// (terrain.js), so its bounds are a sphere of its own per marker that holds
// it both flat and lifted: no camera (the scene's, the mirror image's) can
// lose one that shows. ?markorgallring=0: drawn always, as before.
// What the test leaves out of the scene's pass is counted (markerFrame()):
// the water weighs its mirror image by the scene's draw calls (water.js
// PLAN_CALLS, game/render.js sceneCalls) and is to light and go out where it did.

import * as THREE from 'three';
import { groundAt } from '../terrain.js';

const CULL = typeof location === 'undefined' || new URLSearchParams(location.search).get('markorgallring') !== '0';
// the scene's pass of one frame: the markers' draw calls made in it, of 4 per marker shown
const FRAME = { drawn: 0, camera: null };
const LIVE = new Set();
function counted(renderer, scene, camera) { if (camera === FRAME.camera) FRAME.drawn++; }
// After the scene's draw (game/render.js): how many of the markers' draw calls the frustum test left
// out of it, and the count started again for the next frame.
export function markerFrame(camera) {
  let want = 0;
  if (CULL) for (const m of LIVE) {
    // (it would be drawn at all: itself and what it hangs in shown)
    let p = m.root;
    while (p && p.visible) p = p.parent;
    if (!p) want += 4;
  }
  const left = Math.max(0, want - FRAME.drawn);
  FRAME.drawn = 0; FRAME.camera = camera;
  return left;
}

export const MARK = {
  W: 0.4, H: 0.36, D: 0.08,      // m: the triangle's width, height and thickness
  EDGE: 0.05,                    // m of dark rim round it
  ABOVE: 0.3,                    // m from the top of the head to its point
  BOB: 0.07, BOB_HZ: 0.8,        // m and Hz of the bob
  FAR: [6, 40], GROW: 3.4,       // m from the camera: from 1x at the first to GROW at the second
  GHOST: 0.33,                   // its strength through walls
  FADE: 4,                       // 1/s in and out
  NEAR_PULSE: 2.2,               // Hz of the glow when she can talk
  BOUND_K: 1.3, BOUND_M: 0.5,    // its bounds: the geometry's sphere times this, and metres of room below and above (the kerb, the slope across it)
};

// the key to press, small beside the triangle when she is near (the triangle
// is the sign; none on a touch screen, where the triangle itself is tapped)
let capCss = false;
export function keyCapCss() {
  if (capCss || typeof document === 'undefined') return;
  capCss = true;
  const st = document.createElement('style');
  st.textContent = `.side-prompt[hidden] { display: none; } .side-prompt { position: fixed; z-index: 12; transform: translate(0, -50%); pointer-events: auto; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
    .side-prompt b { width: 30px; height: 30px; border-radius: 8px; background: #2b1d10; color: #ffd36a; display: grid; place-items: center; font: 900 16px 'DinoTitle', 'Arial Black', Arial, sans-serif;
      box-shadow: 0 0 0 2px #ffd36a, 0 3px 0 rgba(36,25,14,.9), 0 6px 12px rgba(0,0,0,.4); }
    html.touch .side-prompt b { display: none; }`;
  document.head.appendChild(st);
}

let shared = null;
function parts() {
  if (shared) return shared;
  const tri = (w, h, d) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, h / 2); s.lineTo(w / 2, h / 2); s.lineTo(0, -h / 2); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, h / 2, -d / 2);          // the point at y = 0
    return g;
  };
  const face = tri(MARK.W, MARK.H, MARK.D);
  // lighter towards the top edge, warmer at the point
  const pos = face.attributes.position, col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0xfff0a6), low = new THREE.Color(0xf3a61a), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { c.copy(low).lerp(top, pos.getY(i) / MARK.H); col.set([c.r, c.g, c.b], i * 3); }
  face.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const k = 1 + MARK.EDGE * 2 / MARK.W;
  const rim = tri(MARK.W * k, MARK.H * k, MARK.D * 0.6);
  rim.translate(0, -MARK.EDGE * 0.9, -MARK.D * 0.45);
  const mk = (o) => new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, ...o });
  // The gradient's blue is near 0 at the point, and under MSAA a small triangle far off gets its
  // colour extrapolated at samples outside it, a little below 0; the sRGB encoding of the scene's
  // target (look.js Post) makes pow() of that NaN, and the bloom spread the NaN pixels into black
  // blocks over most of the screen (vyer.mjs 2026-11-23). The colour is held at 0 or more.
  const vc = (m) => {
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb = max(diffuseColor.rgb, vec3(0.0));'); };
    m.customProgramCacheKey = () => 'quest_marker_vc';
    return m;
  };
  shared = {
    face, rim,
    faceMat: vc(mk({ vertexColors: true })),
    rimMat: mk({ color: 0x3a2410 }),
    ghostFace: vc(mk({ vertexColors: true, transparent: true, opacity: MARK.GHOST, depthTest: false, depthWrite: false })),
    ghostRim: mk({ color: 0x3a2410, transparent: true, opacity: MARK.GHOST * 0.8, depthTest: false, depthWrite: false }),
  };
  for (const n of ['faceMat', 'rimMat', 'ghostFace', 'ghostRim']) shared[n].name = 'quest_marker_' + n;
  // the sphere round both geometries (unscaled), for the markers' own bounds
  face.computeBoundingSphere(); rim.computeBoundingSphere();
  shared.cy = rim.boundingSphere.center.y;
  shared.r = Math.max(rim.boundingSphere.radius, face.boundingSphere.radius + face.boundingSphere.center.distanceTo(rim.boundingSphere.center));
  return shared;
}

export class QuestMarker {
  constructor(group) {
    const S = parts();
    this.root = new THREE.Group();
    this.root.name = 'quest_marker';
    this.root.userData.cameraIgnore = true;
    this.glow = new THREE.Group();
    const f = new THREE.Mesh(S.face, S.faceMat), r = new THREE.Mesh(S.rim, S.rimMat);
    // the ghost through the houses, drawn after everything
    const gf = new THREE.Mesh(S.face, S.ghostFace), gr = new THREE.Mesh(S.rim, S.ghostRim);
    gf.renderOrder = 1001; gr.renderOrder = 1000;
    // one sphere for the four, set every frame (update): three's test and terrain.js cullLifted read it
    this.bound = new THREE.Sphere(new THREE.Vector3(0, S.cy, 0), S.r);
    this._cy = S.cy; this._r = S.r;
    for (const m of [f, r, gf, gr]) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = CULL; if (CULL) { m.boundingSphere = this.bound; m.onBeforeRender = counted; } this.glow.add(m); }
    this.root.add(this.glow);
    this.root.visible = false;
    this.k = 0; this.ph = Math.random() * 6.28;
    this.pos = new THREE.Vector3();
    this.size = 1;
    group.add(this.root);
    LIVE.add(this);
  }

  update(dt, { t = 0, camera, on, near = false, x, y, z }) {
    this.k = Math.max(0, Math.min(1, this.k + (on ? 1 : -1) * MARK.FADE * dt));
    this.on = on;
    if (this.k <= 0.001 || !camera) { this.root.visible = false; return; }
    this.root.visible = true;
    this.ph += dt * MARK.BOB_HZ * Math.PI * 2;
    const d = Math.hypot(camera.position.x - x, camera.position.z - z);
    const g = 1 + (MARK.GROW - 1) * Math.max(0, Math.min(1, (d - MARK.FAR[0]) / (MARK.FAR[1] - MARK.FAR[0])));
    const pulse = near ? 1 + 0.12 * Math.sin(t * MARK.NEAR_PULSE * Math.PI * 2) : 1;
    // in with a little pop, out by shrinking
    const pop = this.k < 1 ? 0.6 + 0.4 * this.k + 0.15 * Math.sin(this.k * Math.PI) : 1;
    this.size = g * pulse * pop;
    this.pos.set(x, y + MARK.ABOVE * g + Math.sin(this.ph) * MARK.BOB * g, z);
    this.root.position.copy(this.pos);
    this.root.scale.setScalar(this.size);
    // facing the camera about the up axis, a slow sway on top
    this.root.rotation.set(0, Math.atan2(camera.position.x - x, camera.position.z - z) + Math.sin(this.ph * 0.5) * 0.25, 0);
    if (!CULL) return;
    // its bounds in its own (scaled) frame: from where it stands on the flat island up to where the
    // ground under it lifts it in the picture, with room for the kerb and the slope across it
    const L = groundAt(x, z), s = this.size || 1;
    this.bound.center.y = this._cy + 0.5 * L / s;
    this.bound.radius = this._r * MARK.BOUND_K + (0.5 * Math.abs(L) + MARK.BOUND_M) / s;
  }

  // its centre and radius on the screen (px), or null when off or behind the camera
  screen(camera) {
    if (!this.root.visible) return null;
    const c = _v.copy(this.pos); c.y += MARK.H * 0.5 * this.size;
    const e = _v2.copy(c); e.y += MARK.H * 0.5 * this.size;
    c.project(camera); e.project(camera);
    if (c.z > 1) return null;
    const x = (c.x * 0.5 + 0.5) * innerWidth, y = (-c.y * 0.5 + 0.5) * innerHeight;
    const r = Math.abs((-e.y * 0.5 + 0.5) * innerHeight - y) * 1.3;
    return { x, y, r };
  }

  dispose() { LIVE.delete(this); if (this.root.parent) this.root.parent.remove(this.root); }
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
