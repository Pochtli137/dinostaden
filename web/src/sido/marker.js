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
// Cost: two meshes of 8 triangles each and one shared material pair for all
// markers; nothing is drawn while it is off.

import * as THREE from 'three';

export const MARK = {
  W: 0.4, H: 0.36, D: 0.08,      // m: the triangle's width, height and thickness
  EDGE: 0.05,                    // m of dark rim round it
  ABOVE: 0.3,                    // m from the top of the head to its point
  BOB: 0.07, BOB_HZ: 0.8,        // m and Hz of the bob
  FAR: [6, 40], GROW: 3.4,       // m from the camera: from 1x at the first to GROW at the second
  GHOST: 0.33,                   // its strength through walls
  FADE: 4,                       // 1/s in and out
  NEAR_PULSE: 2.2,               // Hz of the glow when she can talk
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
    for (const m of [f, r, gf, gr]) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; this.glow.add(m); }
    this.root.add(this.glow);
    this.root.visible = false;
    this.k = 0; this.ph = Math.random() * 6.28;
    this.pos = new THREE.Vector3();
    this.size = 1;
    group.add(this.root);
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

  dispose() { if (this.root.parent) this.root.parent.remove(this.root); }
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
