// The far layer: the whole inner city as simple, true shapes (docs/innerstad-fjarr.md,
// tools/innerstad/build_fjarr.py). Every house as a box with a roof and a colour at its real
// place and height, the ground with its heights, streets, green and rock, bridge decks and trees.
// It is what she sees beyond the detailed tiles, and of a block that has no detailed tiles yet.
//
//   const fjarr = await Fjarr.create()             reads /assets/world/fjarr/index.json; null if there is none
//   scene.add(fjarr.group)
//   camera.far = Math.max(camera.far, fjarr.far)   the layer reaches to its sight limit (and the ring stands there)
//   fjarr.update(camera, covered)                  every frame: streams pieces round the camera and hides what
//                                                  the detailed tiles cover
//   fjarr.setEvening(k, lit)                       dusk.js: 0 day .. 1 night, and the lanterns lit (0..1)
//   fjarr.dispose()
//
// `covered` says where detailed tiles are shown. A bit is a square of 64 m on the world's grid
// (tools/innerstad/world.py: bit (i, j) covers x 64 i .. 64 (i + 1), z 64 j .. 64 (j + 1)). Any iterable of
//   [i, j]                       a bit
//   { x0, z0, x1, z1 }           a box in metres: every bit whose middle lies in it
// or { houses: iterable, ground: iterable } to hide the two apart (the houses of a bit but not its ground, while
// an engine draws its own houses on the layer's ground). A house is hidden with the bit its point lies in
// (buildings.json `bit`, hus.json), whole, also where its walls reach into the next bit. null hides nothing.
//
// Two levels. Far: pieces of 1 280 m, every house as its simplified footprint with a lid, loaded within
// FJARR.SIGHT of the camera and kept. Near: pieces of 320 m with roofs, window rows, trees and a ground
// picture at 1 m, loaded within FJARR.NEAR_IN and dropped beyond FJARR.NEAR_OUT; a near piece that is shown
// hides its part of the far piece. Both hide by the same mask: one texel per bit, read in the vertex shader.
//
// The light is baked (the island's sun and sky, as the backdrop's far layer): the colours are radiance, tone
// mapped like the tiles. No fog (Kim 2026-11-22): the backdrop's faint far haze towards the air's colour
// (look.js AIR), and where the data ends a low ring of ridges at the sight limit, following the camera.
// Nothing here knows about Gamla stan.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { AIR } from './look.js';

export { THREE };      // the page's one copy of three.js, for test pages

export const FJARR = {
  BASE: '/assets/world/fjarr/',
  NEAR_IN: 640,                  // m from the camera to a near piece's square: load
  NEAR_OUT: 800,                 // ... and drop
  SIGHT: 7000,                   // m: far pieces within this are loaded (from the middle: the whole inner city)
  LOADS: 4,                      // fetches at a time
  HAZE: [1000, 6000, 0.5],       // start, length, max: the backdrop's far haze (backdrop.json "haze")
  SKY: 0.07,                     // the evening, as backdrop.js BD_DUSK
  TINT: [0.72, 0.84, 1.15],
  WINDOWS: 0.42,
  WINDOW_E: [0.55, 0.385, 0.22],
  RING_DEG: 1.1,                 // the ring's height seen from the camera
  RING_NEAR: [0.17, 0.215, 0.19], RING_FAR: [0.30, 0.34, 0.33],   // its two ridges, display space, before the haze
};

const f4 = (v) => v.toFixed(4);

const MASK_GLSL = `
uniform vec2 uOrigin;      // the piece's corner, m
uniform float uBits;       // bits a side of the piece
uniform vec4 uGrid;        // the mask: first bit (i0, j0) and size (w, h)
uniform sampler2D uMask;   // r: houses covered, g: ground covered, b: a near piece shown
uniform vec3 uHide;        // which of them hide this mesh
uniform float uUv;         // the stored uv back to 0..1
bool fjHidden(vec2 an, out float style) {
  vec2 cell = an * uBits;
  vec2 lb = min(floor(cell), vec2(uBits - 1.0));
  style = fract(cell.x) * 0.5 + fract(cell.y) * 0.31;
  vec2 bit = floor(uOrigin / 64.0 + 0.5) + lb - uGrid.xy;
  vec3 m = texelFetch(uMask, ivec2(clamp(bit, vec2(0.0), uGrid.zw - 1.0)), 0).rgb;
  return dot(m, uHide) > 0.5;
}`;

const LIGHT_GLSL = `
uniform float uScale, uSunK, uLit;
uniform vec3 uSkyK, uHaze, uAir;
varying vec3 vW;
// the light of a surface whose sky share is s, in the evening (backdrop.js bdDusk)
vec3 fjDusk(float s) { return s * uSkyK + (1.0 - s) * uSunK; }
// tone map and encode as the tiles, then the far haze in display space (where three's fog went)
#define FJ_OUT(c) gl_FragColor = vec4(c, 1.0);
`;
const OUT_GLSL = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  {
    float d = length(vW - cameraPosition);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uAir, uHaze.z * (1.0 - exp(-max(d - uHaze.x, 0.0) / uHaze.y)));
  }`;

const HOUSE_VS = `
${MASK_GLSL}
uniform vec3 uWin;         // the wall uv: bays = u * uWin.x, storeys = v * uWin.z + uWin.y
attribute vec4 color;
#ifdef FJ_NEAR
attribute vec2 uv1;
#endif
varying vec4 vCol;
varying vec3 vW;
varying vec2 vWin;
varying float vStyle;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
#ifdef FJ_NEAR
  vec2 an = uv1 * uUv;
  vWin = vec2(uv.x * uUv * uWin.x, uv.y * uUv * uWin.z + uWin.y);
#else
  vec2 an = uv * uUv;
  vWin = vec2(0.0);
#endif
  bool hide = fjHidden(an, vStyle);
  vCol = color;
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  // hidden, or the builder's hidden triangle (alpha 0): outside the clip volume
  if (hide || color.a < 0.006) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
}`;

const HOUSE_FS = `
${LIGHT_GLSL}
varying vec4 vCol;
varying vec2 vWin;
varying float vStyle;
const vec3 WINDOW_E = vec3(${FJARR.WINDOW_E.map(f4).join(', ')});
void main() {
  // alpha: 0.5 on a wall with windows, plus 0.49 * the sky's share of its light; rgb: sqrt(radiance / scale)
  float win = step(0.4975, vCol.a);
  float skyS = clamp((vCol.a - 0.5 * win) / 0.49, 0.0, 1.0);
  vec3 c = vCol.rgb * vCol.rgb * uScale * fjDusk(skyS);
  if (win > 0.5) {
#ifdef FJ_NEAR
    // a pane per bay and storey; the ground floor has wider and taller ones (shops, doors); nothing under the
    // house's own ground level; averaged out where a window is under two pixels
    vec2 g = vWin;
    vec2 f = fract(g);
    float up = step(0.0, g.y);
    float gf = up * step(g.y, 1.0);
    float pane = up * mix(step(0.30, f.x) * step(f.x, 0.70) * step(0.24, f.y) * step(f.y, 0.78),
                          step(0.14, f.x) * step(f.x, 0.86) * step(0.08, f.y) * step(f.y, 0.80), gf);
    vec2 fw = fwidth(g);
    float aa = clamp(1.6 - 3.0 * max(fw.x, fw.y), 0.0, 1.0);
    float w = mix(0.2 * up, pane, aa);
    vec2 cid = floor(g) + floor(vec2(vStyle * 64.0, vStyle * 149.0));
    float h = fract(sin(dot(cid, vec2(12.9898, 78.233))) * 43758.5453);
    // each pane its own: some reflect the sky, some have the curtains drawn; in the evening some are lit
    vec3 glass = c * mix(0.14, 0.42, h * h) + vec3(0.03, 0.04, 0.055) * (0.6 + 0.8 * h) * uSkyK;
    float on = step(fract(h * 7.13 + 0.37), ${f4(FJARR.WINDOWS)} * uLit) * step(0.001, uLit);
    glass += WINDOW_E * on * (0.6 + 0.8 * fract(h * 31.7));
    c = mix(c, glass, w) + (1.0 - aa) * 0.2 * up * WINDOW_E * ${f4(FJARR.WINDOWS)} * uLit;
    // the foot of the wall is darker (stone, splash), under the ground floor's panes
    c *= 1.0 - 0.22 * aa * up * step(g.y, 0.07);
#else
    // far: the windows' average
    c = c * 0.856 + vec3(0.006, 0.008, 0.011) * uSkyK + 0.2 * WINDOW_E * ${f4(FJARR.WINDOWS)} * uLit;
#endif
  }
  FJ_OUT(c)
  ${OUT_GLSL}
}`;

const GROUND_VS = `
${MASK_GLSL}
uniform float uSize;
attribute vec4 color;
varying vec4 vCol;
varying vec3 vW;
varying vec2 vUvG;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float style;
  bool hide = fjHidden(uv * uUv, style);
  vCol = color;
  vW = wp.xyz;
  vUvG = (wp.xz - uOrigin) / uSize;
  gl_Position = projectionMatrix * viewMatrix * wp;
  if (hide || color.a < 0.006) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
}`;

const GROUND_FS = `
${LIGHT_GLSL}
uniform sampler2D uMap;    // the ground's picture: sqrt(radiance / scale), the sun and the shadows in it
varying vec4 vCol;
varying vec2 vUvG;
float fjH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 t = texture2D(uMap, vUvG).rgb;
  vec3 c = t * t * uScale * vCol.rgb * fjDusk(vCol.a);
  // close by the picture's metre is a blur: a grain of setts and gravel, gone by 90 m
  float d = length(vW - cameraPosition);
  float k = clamp(1.0 - d / 90.0, 0.0, 1.0);
  if (k > 0.0) {
    vec2 p = vW.xz;
    float n = fjH(floor(p * 3.0)) * 0.6 + fjH(floor(p * 0.7) + 17.0) * 0.4;
    c *= 1.0 + (n - 0.5) * 0.16 * k;
  }
  FJ_OUT(c)
  ${OUT_GLSL}
}`;

// The ring: two ridges of far hills and roofs at the sight limit, all round, following the camera. It is what
// the world ends in where the data ends (no fog). Display space, like the sky.
const RING_VS = `
uniform float uR, uH, uY0;
varying float vA, vV;
void main() {
  vA = uv.x; vV = uv.y;
  float a = uv.x * 6.28318530718;
  vec3 p = vec3(cameraPosition.x + uR * sin(a), uY0 + uv.y * uH, cameraPosition.z - uR * cos(a));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RING_FS = `
uniform vec3 uNear, uFarC, uAir, uSkyK;
uniform float uSunK, uHazeK;
varying float vA, vV;
float h1(float i, float per) { return fract(sin(mod(i, per) * 91.345 + 17.13) * 43758.5453); }
float n1(float x, float per) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i, per), h1(i + 1.0, per), f); }
float ridge(float a, float s) {
  return 0.5 * n1(a * 96.0 + s, 96.0) + 0.3 * n1(a * 320.0 + s * 3.1, 320.0) + 0.2 * n1(a * 1120.0 + s * 7.7, 1120.0);
}
void main() {
  float r1 = 0.14 + 0.34 * ridge(vA, 3.0);
  float r2 = 0.36 + 0.5 * ridge(vA, 40.0);
  if (vV > max(r1, r2)) discard;
  vec3 c = (vV < r1 ? mix(uNear, uAir, uHazeK) : mix(uFarC, uAir, min(1.0, uHazeK * 1.7))) * (0.8 * uSkyK + 0.2 * uSunK);
  gl_FragColor = vec4(c, 1.0);
}`;

const dist2box = (x, z, x0, z0, s) => Math.hypot(Math.max(x0 - x, 0, x - x0 - s), Math.max(z0 - z, 0, z - z0 - s));

export class Fjarr {
  static async create({ base = FJARR.BASE, params = new URLSearchParams(location.search), ring = true } = {}) {
    if (params.get('fjarr') === '0') return null;
    const index = await fetch(base + 'index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!index) return null;
    return new Fjarr(base, index, params, ring);
  }

  constructor(base, index, params, ring) {
    this.base = base;
    this.index = index;
    this.group = new THREE.Group();
    this.group.name = 'fjarr';
    this.group.userData.terrSkip = true;       // its heights are already the ground's
    this.group.userData.cameraIgnore = true;   // outside the camera's collision
    const q = (k, d) => (params.get(k) != null && Number.isFinite(+params.get(k)) ? +params.get(k) : d);
    this.nearIn = q('fjarrnara', FJARR.NEAR_IN);
    this.nearOut = Math.max(this.nearIn * 1.25, FJARR.NEAR_OUT);
    this.sight = q('fjarrsikt', FJARR.SIGHT);
    this.far = this.sight * 1.08;              // what the camera's far plane has to reach
    const G = index.grid;
    this.grid = G;
    this.maskData = new Uint8Array(G.w * G.h * 4);
    this.mask = new THREE.DataTexture(this.maskData, G.w, G.h, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.mask.minFilter = this.mask.magFilter = THREE.NearestFilter;
    this.mask.generateMipmaps = false;
    this.mask.needsUpdate = true;
    this._covN = -1; this._covSum = 0;
    const W = index.uv || { u: 64, v0: -8, v: 72 };
    // shared by every material of the layer
    this.U = {
      uGrid: { value: new THREE.Vector4(G.i0, G.j0, G.w, G.h) }, uMask: { value: this.mask },
      uScale: { value: index.color_scale || 2 }, uSunK: { value: 1 }, uSkyK: { value: new THREE.Vector3(1, 1, 1) }, uLit: { value: 0 },
      uHaze: { value: new THREE.Vector3(...FJARR.HAZE) }, uAir: { value: AIR },
      uWin: { value: new THREE.Vector3(W.u, W.v0, W.v) },
    };
    const dis = params.get('dis');
    if (dis) { const [a, b, c] = dis.split(',').map(Number); if (a >= 0 && b > 0 && c >= 0) this.U.uHaze.value.set(a, b, c); }
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.images = new THREE.ImageBitmapLoader();
    this.images.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const mk = (lvl, L) => L.pieces.map((p) => ({
      level: lvl, i: p[0], j: p[1], x0: p[0] * L.size, z0: p[1] * L.size, size: L.size, bits: L.bits,
      name: L.prefix + p[0] + '_' + p[1], tris: p[2] + p[3], bytes: p[4] + p[5], hasTex: p[5] > 0, houses: p[6],
      state: 0, node: null, d: 0,
    }));
    this.near = mk(0, index.near);
    this.farPieces = mk(1, index.far);
    this.loading = 0;
    this.bytes = 0;
    this._frame = -1;
    this.ring = ring && params.get('horisont') !== '0' ? this._makeRing() : null;
    if (this.ring) this.group.add(this.ring);
    this.setEvening(0, 0);
  }

  _material(kind, p, uvScale, map) {
    const ground = kind === 'mark';
    const uniforms = {
      ...this.U,
      uOrigin: { value: new THREE.Vector2(p.x0, p.z0) }, uBits: { value: p.bits }, uUv: { value: uvScale },
      // far pieces hide where a near piece is shown (b); houses where detailed tiles cover them (r), the ground by g
      uHide: { value: new THREE.Vector3(ground ? 0 : 1, ground ? 1 : 0, p.level === 1 ? 1 : 0) },
    };
    if (ground) { uniforms.uMap = { value: map }; uniforms.uSize = { value: p.size }; }
    const m = new THREE.ShaderMaterial({
      uniforms, vertexShader: ground ? GROUND_VS : HOUSE_VS, fragmentShader: ground ? GROUND_FS : HOUSE_FS,
      defines: !ground && p.level === 0 ? { FJ_NEAR: 1 } : {},
    });
    m.name = 'fjarr_' + kind + p.level;
    return m;
  }

  _makeRing() {
    const N = 256, pos = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), idx = [];
    for (let i = 0; i <= N; i++) {
      uv.set([i / N, 1, i / N, 0], i * 4);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const R = this.sight * 1.02, H = R * Math.tan(FJARR.RING_DEG * Math.PI / 180);
    const hz = FJARR.HAZE[2] * (1 - Math.exp(-Math.max(R - FJARR.HAZE[0], 0) / FJARR.HAZE[1]));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uR: { value: R }, uH: { value: H }, uY0: { value: (this.index.water_y ?? -1.35) - 2 },
        uNear: { value: new THREE.Vector3(...FJARR.RING_NEAR) }, uFarC: { value: new THREE.Vector3(...FJARR.RING_FAR) },
        uAir: this.U.uAir, uSkyK: this.U.uSkyK, uSunK: this.U.uSunK, uHazeK: { value: hz },
      },
      vertexShader: RING_VS, fragmentShader: RING_FS, side: THREE.DoubleSide,
    });
    mat.toneMapped = false;
    mat.name = 'fjarr_ring';
    const m = new THREE.Mesh(g, mat);
    m.name = 'fjarr_horisont';
    m.frustumCulled = false;
    m.userData.cameraIgnore = true;
    return m;
  }

  // The evening, as backdrop.js _sync: the sun's share goes with the sun, the sky's dims and turns blue.
  setEvening(k = 0, lit = 0) {
    const T = FJARR.TINT, sk = 1 + (FJARR.SKY - 1) * k;
    this.U.uSunK.value = Math.pow(1 - k, 1.5);
    this.U.uSkyK.value.set(sk * (1 + (T[0] - 1) * k), sk * (1 + (T[1] - 1) * k), sk * (1 + (T[2] - 1) * k));
    this.U.uLit.value = lit;
  }

  // ---- the mask
  _bitIndex(i, j) {
    const G = this.grid, a = i - G.i0, b = j - G.j0;
    return a < 0 || b < 0 || a >= G.w || b >= G.h ? -1 : (b * G.w + a) * 4;
  }

  _each(list, fn) {
    if (!list) return;
    for (const e of list) {
      if (Array.isArray(e)) fn(e[0], e[1]);
      else if (e && e.x0 !== undefined) {
        const i0 = Math.ceil(e.x0 / 64 - 0.5), i1 = Math.floor(e.x1 / 64 - 0.5), j0 = Math.ceil(e.z0 / 64 - 0.5), j1 = Math.floor(e.z1 / 64 - 0.5);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(i, j);
      }
    }
  }

  _cover(covered) {
    const houses = covered && !covered[Symbol.iterator] ? covered.houses : covered;
    const ground = covered && !covered[Symbol.iterator] ? covered.ground : covered;
    // changed since the last frame? the count and a sum of the bits tell (no allocation while she stands still)
    let n = 0, sum = 0;
    const tally = (w) => (i, j) => { n++; sum = (sum + ((i * 73856093) ^ (j * 19349663)) * w) | 0; };
    this._each(houses, tally(1));
    if (ground !== houses) this._each(ground, tally(3));
    if (n === this._covN && sum === this._covSum) return;
    this._covN = n; this._covSum = sum;
    const d = this.maskData;
    for (let k = 0; k < d.length; k += 4) { d[k] = 0; d[k + 1] = 0; }
    this._each(houses, (i, j) => { const k = this._bitIndex(i, j); if (k >= 0) d[k] = 255; });
    this._each(ground, (i, j) => { const k = this._bitIndex(i, j); if (k >= 0) d[k + 1] = 255; });
    this.mask.needsUpdate = true;
  }

  _markNear(p, on) {
    const d = this.maskData;
    for (let b = 0; b < p.bits; b++) for (let a = 0; a < p.bits; a++) {
      const k = this._bitIndex(p.i * p.bits + a, p.j * p.bits + b);
      if (k >= 0) d[k + 2] = on ? 255 : 0;
    }
    this.mask.needsUpdate = true;
  }

  // ---- streaming
  async _load(p) {
    p.state = 1;
    this.loading++;
    try {
      const [gltf, bmp] = await Promise.all([
        this.loader.loadAsync(this.base + p.name + '.glb'),
        p.hasTex ? this.images.loadAsync(this.base + p.name + '.webp') : null,
      ]);
      if (this.disposed) return;
      let map = null;
      if (bmp) {
        map = new THREE.Texture(bmp);
        map.colorSpace = THREE.NoColorSpace;
        map.flipY = false;
        map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
        map.anisotropy = 8;
        map.needsUpdate = true;
      }
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const kind = (o.parent && o.parent.name) || o.name;       // gltfpack hangs the mesh under its named node
        const uv = o.geometry.attributes.uv;
        // the builder's hidden triangle makes the largest stored uv exactly 1 (tools/innerstad/build_fjarr.py)
        let mx = 0;
        for (let i = 0; i < uv.count; i++) mx = Math.max(mx, uv.getX(i), uv.getY(i));
        o.material = this._material(kind === 'mark' ? 'mark' : 'hus', p, mx > 0 ? 1 / mx : 1, map);
        o.castShadow = o.receiveShadow = false;
        o.userData.cameraIgnore = true;
        o.userData.fjarr = kind;
      });
      root.userData.terrSkip = true;
      root.userData.cameraIgnore = true;
      root.updateMatrixWorld(true);
      root.traverse((o) => { o.matrixAutoUpdate = false; });
      p.node = root;
      p.map = map;
      p.state = 2;
      this.bytes += p.bytes;
      this.group.add(root);
      if (p.level === 0) this._markNear(p, true);
    } catch (e) {
      console.warn('fjarr', p.name, e);
      p.state = 3;      // failed: not asked again
    } finally {
      this.loading--;
    }
  }

  _drop(p) {
    if (p.level === 0) this._markNear(p, false);
    this.group.remove(p.node);
    p.node.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    if (p.map) { p.map.dispose(); if (p.map.image && p.map.image.close) p.map.image.close(); }
    p.node = null; p.map = null; p.state = 0;
  }

  // Every frame. camera: where she looks from. covered: see the top of the file.
  update(camera, covered = null) {
    const x = camera.position.x, z = camera.position.z;
    this._cover(covered);
    let best = null;
    for (const p of this.farPieces) {
      p.d = dist2box(x, z, p.x0, p.z0, p.size);
      if (p.state === 0 && p.d < this.sight && (!best || p.d < best.d)) best = p;
    }
    // near pieces go first where both are wanted: they are what she stands in
    let bestNear = null;
    for (const p of this.near) {
      p.d = dist2box(x, z, p.x0, p.z0, p.size);
      if (p.state === 0 && p.d < this.nearIn && (!bestNear || p.d < bestNear.d)) bestNear = p;
      else if (p.state === 2 && p.d > this.nearOut) this._drop(p);
    }
    // the far piece she stands in before anything near: the city is whole at once, then sharper
    const next = best && best.d === 0 ? best : (bestNear || best);
    if (next && this.loading < FJARR.LOADS) this._load(next);
  }

  // true when everything wanted round the camera is shown (for pictures and tests)
  settled() {
    if (this.loading) return false;
    for (const p of this.farPieces) if (p.state === 0 && p.d < this.sight) return false;
    for (const p of this.near) if (p.state === 0 && p.d < this.nearIn) return false;
    return true;
  }

  stats() {
    const n = (a, s) => a.filter((p) => p.state === s).length;
    const t = (a) => a.filter((p) => p.state === 2).reduce((v, p) => v + p.tris, 0);
    return {
      near: { shown: n(this.near, 2), of: this.near.length, triangles: t(this.near) },
      far: { shown: n(this.farPieces, 2), of: this.farPieces.length, triangles: t(this.farPieces) },
      loading: this.loading, failed: n(this.near, 3) + n(this.farPieces, 3), bytes: this.bytes,
    };
  }

  // The bits whose middle lies within r m of (x, z): a round `covered` (the reach of a backdrop, a loaded area).
  static bitsWithin(x, z, r) {
    const out = [];
    for (let j = Math.floor((z - r) / 64); j <= Math.floor((z + r) / 64); j++) {
      for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) {
        if (Math.hypot((i + 0.5) * 64 - x, (j + 0.5) * 64 - z) < r) out.push([i, j]);
      }
    }
    return out;
  }

  // The layer put into a scene that is already running, with nothing changed in the engine: it updates itself
  // before each drawing of the scene with `camera` (the mirror image's camera does not move it). For trying it in
  // the game from a test or the console (with ?debug=1):
  //   const { Fjarr } = await import('/src/fjarr.js');
  //   const fjarr = await Fjarr.attach({ scene: __dbg.scene, camera: __dbg.camera, covered: Fjarr.bitsWithin(-11, 50, 1700) });
  // covered: as update()'s, or a function returning it. detach() takes it out again. The engine proper should call
  // update() itself instead (docs/innerstad-fjarr.md).
  static async attach({ scene, camera, covered = null, ...opts }) {
    const f = await Fjarr.create(opts);
    if (!f) return null;
    scene.add(f.group);
    const far0 = camera.far;
    if (camera.far < f.far) { camera.far = f.far; camera.updateProjectionMatrix(); }
    const prev = scene.onBeforeRender;
    let frame = -1;
    scene.onBeforeRender = function (renderer, sc, cam, target) {
      if (cam === camera && renderer.info.render.frame !== frame) {
        frame = renderer.info.render.frame;
        f.update(cam, typeof covered === 'function' ? covered() : covered);
      }
      return prev.call(this, renderer, sc, cam, target);
    };
    f.detach = () => { scene.onBeforeRender = prev; camera.far = far0; camera.updateProjectionMatrix(); f.dispose(); };
    return f;
  }

  dispose() {
    this.disposed = true;
    for (const p of [...this.near, ...this.farPieces]) if (p.state === 2) this._drop(p);
    if (this.ring) { this.ring.geometry.dispose(); this.ring.material.dispose(); }
    this.mask.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
