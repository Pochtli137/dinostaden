// Gröna Lund in the backdrop (tools/backdrop/build_gronalund.py): the rides
// that carry the park's silhouette from the water, as they stood in the
// season of 2026 (docs/kulissen.md, Gröna Lund).
//
//   const park = await loadPark(kit, params)     null without assets/backdrop/gronalund.json
//   backdrop.js adds park.mesh to its group (?tivoli=0 leaves it out)
//
// One mesh, one draw: the sun and sky are baked into COLOR_0 as in the far
// layer (alpha the sky's share, for the evening), and TEXCOORD_0 says which
// part a vertex moves with and which light it has at night. The parts (the
// swing tower's carriage, the drop towers' gondolas, the trains, the chair
// swing) are turned and lifted in the vertex shader from one matrix each,
// set here once a frame: no skeletons, no nodes. The bulbs (the towers'
// outlines, the tracks, the light strings along the quay) are points in one
// more draw, lit with the backdrop's street lamps and not drawn by day.
//
// Not drawn when it cannot be seen: the mesh is one of the backdrop's meshes
// in the baked visibility (pvs.js; baked from userData.pvsGeometry, boxes
// round the rides, since a lattice 3 m wide falls between the bake's pixels
// a kilometre off), and the bulbs are its child, so they go with it.
// ?tivolitid=<s> holds the rides' clock (for pictures).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = '/assets/backdrop/';

export const TIVOLI = {
  SPEED: 1,          // the rides' clock against the real one
  GLOW: 1,           // the lit surfaces at night (gronalund.json glow, linear radiance)
  BULB: 1,           // the bulbs' strength (gronalund.json bulb_colours)
  BULB_M: 1.5,       // m across a bulb's glow
  BULB_PX: 1.7,      // and at least this many pixels
  TWINKLE: 0.25,     // how much a bulb's light wavers
};

const f4 = (v) => v.toFixed(4);
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
const _px = new THREE.Vector2();
const UP = new THREE.Vector3(0, 1, 0);

// y at time t from keyframes [[s, m], ...] over a period
function keyed(keys, t) {
  let a = keys[0];
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (t <= b[0]) { const f = (t - a[0]) / Math.max(b[0] - a[0], 1e-6); return a[1] + (b[1] - a[1]) * f; }
    a = b;
  }
  return a[1];
}

// A train's way: points, the time the first car is at each and the length run
class Path {
  constructor(d) {
    const n = d.t.length;
    this.p = d.p; this.t = d.t; this.T = d.T; this.closed = d.closed; this.n = n;
    this.s = new Float32Array(n);
    for (let i = 1; i < n; i++) this.s[i] = this.s[i - 1] + Math.hypot(d.p[3 * i] - d.p[3 * i - 3], d.p[3 * i + 1] - d.p[3 * i - 2], d.p[3 * i + 2] - d.p[3 * i - 1]);
    this.len = this.s[n - 1];
  }

  // the length run at time t
  runAt(t) {
    const T = this.t, n = this.n;
    if (t >= T[n - 1]) return this.len;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    return this.s[lo] + (this.s[hi] - this.s[lo]) * (t - T[lo]) / Math.max(T[hi] - T[lo], 1e-6);
  }

  // the point and the heading at a length run
  at(s, pos, dir) {
    const S = this.s, n = this.n, P = this.p;
    if (this.closed) s = ((s % this.len) + this.len) % this.len; else s = Math.min(Math.max(s, 0), this.len);
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const f = (s - S[lo]) / Math.max(S[hi] - S[lo], 1e-6);
    pos.set(P[3 * lo] + (P[3 * hi] - P[3 * lo]) * f, P[3 * lo + 1] + (P[3 * hi + 1] - P[3 * lo + 1]) * f, P[3 * lo + 2] + (P[3 * hi + 2] - P[3 * lo + 2]) * f);
    dir.set(P[3 * hi] - P[3 * lo], P[3 * hi + 1] - P[3 * lo + 1], P[3 * hi + 2] - P[3 * lo + 2]).normalize();
  }
}

class Park {
  constructor(meta, mesh, kit, params) {
    this.meta = meta;
    this.kit = kit;
    const hold = params.get('tivolitid');
    this.hold = hold != null && hold !== '' ? +hold : null;
    this.t0 = 37.0;                      // the rides are under way when she first looks
    this.time = 0;
    this._last = -1e9;
    const NP = meta.parts.length;
    this.paths = {};
    for (const [k, d] of Object.entries(meta.paths || {})) this.paths[k] = new Path(d);
    // the mesh's own matrix undoes gltfpack's quantisation: a part's move comes after it, in metres
    mesh.updateMatrix();
    this.deq = mesh.matrix.clone();
    for (let o = mesh.parent; o; o = o.parent) { o.updateMatrix(); this.deq.premultiply(o.matrix); }
    this.P = Array.from({ length: NP }, () => new THREE.Matrix4());       // the parts' moves
    this.PD = Array.from({ length: NP }, () => this.deq.clone());         // ... after the quantisation's
    this.mesh = mesh;
    mesh.removeFromParent();
    mesh.name = 'gronalund';
    mesh.position.set(meta.origin[0], meta.origin[1], meta.origin[2]);
    mesh.quaternion.identity(); mesh.scale.set(1, 1, 1);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.userData.cameraIgnore = true;
    mesh.userData.terrSkip = true;
    const [lo, hi] = meta.box;
    const c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    mesh.geometry.boundingSphere = new THREE.Sphere(c, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 15);
    mesh.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(lo[0] - 15, lo[1] - 5, lo[2] - 15), new THREE.Vector3(hi[0] + 15, hi[1] + 5, hi[2] + 15));
    mesh.material = this._material(NP);
    mesh.userData.pvsGeometry = this._proxy();
    this.bulbs = this._bulbs(NP);
    if (this.bulbs) mesh.add(this.bulbs);
    this.drawn = 0;
    mesh.onBeforeRender = () => { if (this.sync) this.sync(); this.update(performance.now() / 1000); };
    this.update(0);
  }

  _material(NP) {
    const { U0, duskU, DUSK_GLSL, HAZE_FRAG } = this.kit, meta = this.meta;
    const NG = meta.glow.length;
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    mat.name = 'gronalund';
    const U = {
      uScale: { value: meta.color_scale || 1 },
      uPart: { value: this.PD },
      uGlow: { value: meta.glow.map((g) => new THREE.Vector3(g[1][0], g[1][1], g[1][2])) },
      uGlowK: { value: TIVOLI.GLOW },
      ...duskU,
      uHaze: U0.uHaze, uAir: U0.uAir,
    };
    this.U = U;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
varying vec3 vBdW;
varying vec3 vGlow;
uniform mat4 uPart[${NP}];
uniform vec3 uGlow[${NG}];`)
        .replace('#include <begin_vertex>', `vec3 transformed = (uPart[int(uv.x * ${f4(NP - 1)} + 0.5)] * vec4(position, 1.0)).xyz;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
vBdW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vGlow = uGlow[int(uv.y * ${f4(NG - 1)} + 0.5)];`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vBdW;
varying vec3 vGlow;
uniform float uScale, uGlowK;
uniform vec3 uHaze, uAir;
${DUSK_GLSL}`)
        .replace('#include <color_fragment>', `
  // COLOR_0: the day's light on the surface (build_gronalund.py), alpha the sky's share of it;
  // at night the ride's own light, lit with the lamps
  diffuseColor.a = 1.0;
  diffuseColor.rgb = vColor.rgb * uScale * bdDusk(vColor.a) + vGlow * (uGlowK * uLit);`)
        .replace('#include <fog_fragment>', `${HAZE_FRAG('')}`);
    };
    mat.customProgramCacheKey = () => 'gronalund1_' + NP + '_' + NG;
    return mat;
  }

  // Boxes round the rides for the visibility bake (tests/pvs_bake.js): seen wherever a ride's box is
  _proxy() {
    const boxes = this.meta.proxy || [this.meta.box.flat()];
    const pos = [], idx = [];
    for (const b of boxes) {
      const o = pos.length / 3;
      for (let k = 0; k < 8; k++) pos.push(b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]);
      for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) idx.push(o + f[0], o + f[1], o + f[2], o + f[0], o + f[2], o + f[3]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    return g;
  }

  _bulbs(NP) {
    const B = this.meta.bulbs, n = B ? B.length / 5 : 0;
    if (!n) return null;
    const { U0, duskU } = this.kit, meta = this.meta;
    const pos = new Float32Array(n * 3), info = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([B[5 * i], B[5 * i + 1], B[5 * i + 2]], 3 * i);
      info[3 * i] = B[5 * i + 3]; info[3 * i + 1] = B[5 * i + 4];
      info[3 * i + 2] = Math.abs(Math.sin(B[5 * i] * 12.9898 + B[5 * i + 1] * 4.1414 + B[5 * i + 2] * 78.233) * 43758.5453) % 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
    geo.boundingSphere = this.mesh.geometry.boundingSphere;
    const NB = meta.bulb_colours.length;
    const U = {
      uLit: duskU.uLit, uPx: { value: 360 }, uTime: { value: 0 }, uK: { value: TIVOLI.BULB },
      uPart: { value: this.P },
      uBulb: { value: meta.bulb_colours.map((c) => new THREE.Vector3(c[1][0], c[1][1], c[1][2])) },
      uHaze: U0.uHaze, uAir: U0.uAir,
    };
    this.UB = U;
    const mat = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: `
uniform float uLit, uPx, uTime, uK;
uniform mat4 uPart[${NP}];
uniform vec3 uBulb[${NB}];
attribute vec3 aInfo;      // colour, part, random
varying vec3 vCol;
varying vec3 vBdW;
void main() {
  vec4 w = modelMatrix * (uPart[int(aInfo.y + 0.5)] * vec4(position, 1.0));
  vBdW = w.xyz;
  // lit one by one with the lamps, and wavering a little
  float on = step(aInfo.z * 0.6, uLit) * step(0.001, uLit);
  vCol = uBulb[int(aInfo.x + 0.5)] * (uK * on * (1.0 - ${f4(TIVOLI.TWINKLE)} * (0.5 + 0.5 * sin(uTime * (3.0 + 4.0 * aInfo.z) + aInfo.z * 40.0))));
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = on > 0.0 ? max(${f4(TIVOLI.BULB_M)} * uPx / -mv.z, ${f4(TIVOLI.BULB_PX)}) : 0.0;
}`,
      fragmentShader: `
varying vec3 vCol;
varying vec3 vBdW;
uniform vec3 uHaze, uAir;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float g = exp(-r2 * 9.0) + 0.25 * exp(-r2 * 2.5);
  float bdD = length(vBdW - cameraPosition);
  float bdF = uHaze.z * (1.0 - exp(-max(bdD - uHaze.x, 0.0) / uHaze.y));
  gl_FragColor = vec4(vCol * g * (1.0 - bdF), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'gronalund_lampor';
    pts.renderOrder = 5;
    pts.visible = false;
    pts.matrixAutoUpdate = false;
    pts.userData.cameraIgnore = true;
    pts.userData.terrSkip = true;
    pts.onBeforeRender = (r, s, cam) => { U.uPx.value = r.getDrawingBufferSize(_px).y / 2 / Math.tan((cam && cam.fov || 50) * Math.PI / 360); };
    return pts;
  }

  // The parts' matrices at a time (s): once a frame, from the mesh's onBeforeRender
  update(now) {
    if (now - this._last < 0.004 && now >= this._last) return;
    this._last = now;
    this.drawn++;
    const t = this.hold != null ? this.hold : now * TIVOLI.SPEED + this.t0;
    this.time = t;
    const parts = this.meta.parts;
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i], M = this.P[i];
      if (p.kind === 'spin') {
        const y = p.y ? keyed(p.y, ((t + (p.phase || 0)) % p.period + p.period) % p.period) : 0;
        M.makeRotationY(-p.omega * t);
        M.setPosition(p.at[0], p.at[1] + y, p.at[2]);
      } else if (p.kind === 'lift') {
        const y = keyed(p.y, ((t + (p.phase || 0)) % p.period + p.period) % p.period);
        M.makeTranslation(p.at[0], p.at[1] + y, p.at[2]);
      } else if (p.kind === 'train') {
        const path = this.paths[p.path];
        const tt = (((t - (p.delay || 0)) % path.T) + path.T) % path.T;
        path.at(path.runAt(tt) - (p.offset || 0), _p, _x);
        if (p.yaw != null) {
          // upright whatever the rail does (Insane's cars hang free)
          M.makeRotationY(p.yaw);
        } else {
          _z.crossVectors(_x, UP);
          if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1);
          _z.normalize();
          _y.crossVectors(_z, _x);
          M.makeBasis(_x, _y, _z);
        }
        M.setPosition(_p);
      }
      this.PD[i].multiplyMatrices(M, this.deq);
    }
    if (this.bulbs) {
      this.bulbs.visible = this.kit.duskU.uLit.value > 0.001;    // by day no draw at all (from the next frame)
      this.UB.uTime.value = t;
    }
  }

  stats() {
    const g = this.mesh.geometry;
    return {
      triangles: Math.round((g.index ? g.index.count : g.attributes.position.count) / 3),
      bulbs: this.bulbs ? this.bulbs.geometry.attributes.position.count : 0,
      parts: this.meta.parts.length - 1,
      frames: this.drawn,
      time: +this.time.toFixed(2),
      visible: this.mesh.visible,
      bytes: this.meta.glb_bytes,
    };
  }
}

// kit: what the park shares with the rest of the backdrop (backdrop.js):
// U0 the far layer's uniforms (the haze), duskU the evening's, and the GLSL for both.
export async function loadPark(kit, params = new URLSearchParams(location.search)) {
  const meta = await fetch(BASE + 'gronalund.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!meta) return null;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const g = await loader.loadAsync(BASE + meta.glb);
  let mesh = null;
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return null;
  return new Park(meta, mesh, kit, params);
}
