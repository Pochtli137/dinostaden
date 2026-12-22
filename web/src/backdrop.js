// The view from Gamla stan's edges (tools/backdrop/build_backdrop.py).
//
//   const bd = await Backdrop.load({ scene, camera, level })   null with ?kuliss=0 or no assets/backdrop/
//
// What it adds, as one group outside the camera's collision (userData.cameraIgnore)
// and off the hills (userData.terrSkip, its heights are already the ground's):
//   the islands around Stadsholmen    backdrop.glb (tools/backdrop/build_backdrop.py):
//                                     OSM houses as blocks with roofs, the height
//                                     model's ground, bridges and trees, the sun and
//                                     sky baked into the vertex colours
//   the near shores                   near.glb (tools/backdrop/build_near.py): Riddarholmen,
//                                     Helgeandsholmen, Slussen, Blasieholmen and the rest
//                                     within 320 m, and the shores seen from the ferry
//                                     (Stadsgården and the cliff, Söder Mälarstrand,
//                                     Strömkajen, Kastellholmen, Djurgården's west end),
//                                     with Poly Haven materials, trees and Cycles
//                                     lightmaps like the island's tiles (near/lm_*.webp)
//   the street lamps                  backdrop.json near.lamps, lit in the evening
//   Gröna Lund's rides                gronalund.glb (tools/backdrop/build_gronalund.py, gronalund.js):
//                                     the towers, the coasters and the chair swing in one mesh
//                                     that moves in its shader, and their bulbs at night
//   the horizon                       horizon.webp (tools/backdrop/build_horizon.py) on a
//                                     ring 2.2 km out: what lies beyond 1.6 km
//   the closed bridges                kravallstaket, concrete blocks, a police van and
//                                     on the big bridges an army truck, built here
//                                     from backdrop.json's barricades
//
// The haze: there is no fog (Kim 2026-11-22, "ta bort all dimma"). The backdrop
// keeps a faint lightening of what lies kilometres out, towards the air's colour
// (look.js AIR): max * (1 - exp(-(d - start) / length)), backdrop.json "haze".
// The camera's far plane goes from 400 m to 4 km while it is shown.
//
// The evening (dusk.js, the area's Dusk in .dusk): every surface keeps the
// sky's share of its light (the lightmaps' alpha, the far layer's COLOR_0
// alpha, baked with and without the sun). The sun's share goes with the sun,
// (1 - k)^1.5 as dusk.js dims it, the sky's dims to BD_DUSK.SKY and turns
// blue; windows light up one by one with the island's lanterns (lanOn), and
// so do the street lamps.
// ?kuliss=0 leaves it all out, ?avspärrning=0 only the barricades, ?horisont=0
// only the ring, ?nara=0 the near shores (the far layer then has holes there),
// ?tivoli=0 Gröna Lund's rides.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AIR } from './look.js';
import { workJob } from './budget.js';
import { loadPark } from './gronalund.js';

const BASE = '/assets/backdrop/';

export const BD_DUSK = {
  SKY: 0.07,                        // the sky's light at night against the day's (the tiles' walls go to 0.2, dusk.js LIGHTMAP; their
                                   // shade is darker than the backdrop's open shores, which looked lit beside them at 0.2)
  TINT: [0.72, 0.84, 1.15],         // ... and its colour then (blue, the luminance about kept)
  WINDOWS: 0.42,                   // share of the windows lit at night
  WINDOW_E: [1.0, 0.7, 0.4],       // their light (linear radiance, before the exposure)
  WINDOW_I: 0.55,
  LAMP_E: [1.0, 0.66, 0.34],       // the street lamps' heads (warmer than dusk.js LANTERN_E: the city's sodium and LED)
  LAMP_I: 1.4,
  LAMP_M: 2.2,                     // m across a lamp's glow
  LAMP_PX: 1.5,                    // and at least this many pixels
};

export const BACKDROP = {
  FAR: 4000,
  // overridable from the URL for looking: ?dis=start,length,max
  HAZE: null,
};

function hazeUniforms(meta, params) {
  const h = { start: 30, length: 1100, max: 0.85, ...(meta.haze || {}) };
  const q = params.get('dis');
  if (q) { const [a, b, c] = q.split(',').map(Number); if (a >= 0) h.start = a; if (b > 0) h.length = b; if (c >= 0) h.max = c; }
  // the horizon ring's own haze (baked into horizon.webp's alpha for what lies
  // beyond the ring, tools/backdrop/build_horizon.py) scales with the haze's max
  // against the one it was baked with (0.88 before backdrop.json said)
  const ring = Math.min(1, h.max / (h.baked_max || 0.88));
  return { uHaze: { value: new THREE.Vector3(h.start, h.length, h.max) }, uHazeRing: { value: ring }, uAir: { value: AIR } };
}

// The evening's light, shared by every backdrop material (Backdrop._sync):
// uSunK the sun's share's factor, uSkyK the sky's (a colour), uLit the
// windows and lamps lit (0..1).
const duskU = { uSunK: { value: 1 }, uSkyK: { value: new THREE.Vector3(1, 1, 1) }, uLit: { value: 0 } };
const f4 = (v) => v.toFixed(4);
const DUSK_GLSL = `
uniform float uSunK, uLit;
uniform vec3 uSkyK;
// the light of a surface whose sky share is s, in the evening
vec3 bdDusk(float s) { return s * uSkyK + (1.0 - s) * uSunK; }
// a window's own light at night (r its random): one by one with the lanterns
vec3 bdWindow(float r) {
  float h = fract(r * 7.13 + 0.37);
  float on = step(h, ${f4(BD_DUSK.WINDOWS)} * uLit) * step(0.001, uLit);
  return vec3(${BD_DUSK.WINDOW_E.map((v) => f4(v * BD_DUSK.WINDOW_I)).join(', ')}) * on * (0.6 + 0.8 * fract(r * 31.7));
}`;

// The far haze, mixed in after the tone mapping (where three.js's fog went):
// max * (1 - exp(-(d - start) / length)) of the air's colour (look.js AIR).
const HAZE_FRAG = (extra) => `
  {
    float bdD = length(vBdW - cameraPosition);
    float bdF = uHaze.z * (1.0 - exp(-max(bdD - uHaze.x, 0.0) / uHaze.y));
    ${extra}
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uAir, bdF);
  }`;

// The island an area replaces (region.js outline, or its city.json
// "outline"): the backdrop's houses, ground and trees inside the ring are
// not drawn while that area is loaded.
const HOLE_PTS = 128, HOLE_RINGS = 4;   // points over all rings (two to a vec4), rings (ferry.js widenHole adds some round the berth)
const HOLE_GLSL = `
uniform vec4 uHole[${HOLE_PTS / 2}];
uniform vec2 uHoleR[${HOLE_RINGS}];   // (first point, count) per ring
uniform int uHoleN;                   // rings
uniform vec4 uHoleBox;                // all rings' bounds: x0, z0, x1, z1
vec2 bdHoleP(int i) { vec4 q = uHole[i / 2]; return (i % 2 == 0) ? q.xy : q.zw; }
bool bdInHole(vec2 p) {
  for (int r = 0; r < ${HOLE_RINGS}; r++) {
    if (r >= uHoleN) break;
    int s0 = int(uHoleR[r].x), n = int(uHoleR[r].y);
    bool c = false;
    for (int k = 0; k < ${HOLE_PTS}; k++) {
      if (k >= n) break;
      vec2 a = bdHoleP(s0 + k), b = bdHoleP(s0 + (k == 0 ? n - 1 : k - 1));
      if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    if (c) return true;
  }
  return false;
}
// in the hole: the bounds first (the backdrop's pixels are mostly far from it)
bool bdHole(vec2 p) {
  return uHoleN > 0 && p.x > uHoleBox.x && p.y > uHoleBox.y && p.x < uHoleBox.z && p.y < uHoleBox.w && bdInHole(p);
}`;
const holeU = { uHole: { value: Array.from({ length: HOLE_PTS / 2 }, () => new THREE.Vector4()) }, uHoleR: { value: Array.from({ length: HOLE_RINGS }, () => new THREE.Vector2()) }, uHoleN: { value: 0 }, uHoleBox: { value: new THREE.Vector4() } };

function backdropMaterial(meta, params) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  mat.name = 'backdrop';
  const U = {
    uScale: { value: meta.color_scale || 1 },
    uDim: { value: 1 },
    ...duskU,
    ...hazeUniforms(meta, params),
    ...holeU,
  };
  mat.userData.u = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBdW;\nvarying vec2 vBdUv;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvBdW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBdUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBdW;
varying vec2 vBdUv;
uniform float uScale, uDim;
uniform vec3 uHaze, uAir;
${DUSK_GLSL}
${HOLE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (bdHole(vBdW.xz)) discard;
  {
    // alpha: 0.5 on a wall with windows, plus 0.49 * the sky's share of its light (build_backdrop.py)
    float win = step(0.4975, vColor.a);
    float bdSkyS = clamp((vColor.a - 0.5 * win) / 0.49, 0.0, 1.0);
    diffuseColor.a = 1.0;
    diffuseColor.rgb = vColor.rgb * uScale * bdDusk(bdSkyS);
    if (win > 0.5) {
      // windows: 1.2 by 1.6 m, one per 3 m along the wall and per storey,
      // none below 3 m; averaged out where a window is under two pixels
      vec2 g = vBdUv / vec2(3.0, 3.1);
      vec2 f = fract(g);
      float isw = step(0.3, f.x) * step(f.x, 0.7) * step(0.28, f.y) * step(f.y, 0.8) * step(0.97, g.y);
      vec2 fw = fwidth(g);
      float aa = clamp(1.6 - 3.0 * max(fw.x, fw.y), 0.0, 1.0);
      float w = mix(0.2 * step(0.97, g.y), isw, aa);
      // each pane its own: some reflect the sky, some have the curtains drawn
      vec2 cid = floor(g) + floor(vBdW.xz * 0.013) * 17.0;
      float hsh = fract(sin(dot(cid, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 glass = diffuseColor.rgb * mix(0.14, 0.42, hsh * hsh) + vec3(0.03, 0.04, 0.055) * (0.6 + 0.8 * hsh) * uSkyK;
      // in the evening some are lit (under a pixel the share lit, as the average)
      glass += bdWindow(hsh) * isw;
      diffuseColor.rgb = mix(diffuseColor.rgb, glass, w) + (1.0 - aa) * 0.2 * step(0.97, g.y) * vec3(${BD_DUSK.WINDOW_E.map((v) => f4(v * BD_DUSK.WINDOW_I * BD_DUSK.WINDOWS)).join(', ')}) * uLit;
    }
  }`)
      .replace('#include <fog_fragment>', `${HAZE_FRAG('')}`);
  };
  mat.customProgramCacheKey = () => 'backdrop5';
  return mat;
}

// ------------------------------------------------------------------ the near shores
// One material per chunk (its lightmap), every surface in one draw: COLOR_0's
// alpha holds the material's number (build_near.py MAT_IDS) and its own
// fraction (the glass's random, the leaves' share of sky light); the textures
// are one atlas (backdrop.json near.atlas), each cell sampled with its own
// mip level and, far off, its mean. Per number (near.table): the cell, its
// tile in metres, the albedo scale (as city.js's lightMapIntensity), the
// sheen and the kind (0 a surface, 1 glass, 2 leaves). A surface: the
// detail or colour texture times COLOR_0 (albedo) times the lightmap
// (TEXCOORD_1, intensity PI * scale), the evening from the lightmap's alpha.
// Sheet metal, copper and gold add the sky's reflection (Fresnel, rough); the
// panes are drawn here: a frame of the house's colour, a mullion and a
// transom, glass that reflects the sky and shows a dim room behind it, lit at
// night. The leaves carry their light in COLOR_0 (times near.leaf_k).
const NEAR_GLSL_COMMON = `
varying vec3 vBdW;
varying vec2 vBdUv;
varying float vBdId, vBdF;
uniform float uScale, uDim, uLeafK;
uniform vec3 uHaze, uAir, uSkyH, uSkyZ;
uniform vec4 uMat[16];
uniform vec3 uKind[16];
uniform sampler2D tAtlas;
uniform vec4 uAtlas;   // width, height, cell px, pad px
vec3 bdSky(vec3 r) {
  float t = clamp(r.y, 0.0, 1.0);
  vec3 s = mix(uSkyH, uSkyZ, pow(t, 0.6));
  return r.y < 0.0 ? uSkyH * 0.22 : s;
}
// the atlas's cell c at uv (in tiles): its own mip level, its mean beyond the
// level its wrapped border covers
vec3 bdTex(float c, vec2 t) {
  float cols = floor(uAtlas.x / uAtlas.z + 0.5);
  vec2 cell = vec2(mod(c, cols), floor(c / cols));
  float inner = uAtlas.z - 2.0 * uAtlas.w;
  vec2 o = cell * uAtlas.z + uAtlas.w;
  vec2 px = o + fract(t) * inner;
  vec2 dx = dFdx(t) * inner, dy = dFdy(t) * inner;
  float lod = log2(max(max(length(dx), length(dy)), 1e-4));
  float lim = log2(uAtlas.w) - 1.5;
  float k = exp2(min(lim - lod, 0.0));
  vec3 a = textureGrad(tAtlas, px / uAtlas.xy, dx * k / uAtlas.xy, dy * k / uAtlas.xy).rgb;
  vec3 m = textureLod(tAtlas, (cell + 0.5) * uAtlas.z / uAtlas.xy, log2(uAtlas.z) - 1.0).rgb;
  return mix(a, m, smoothstep(lim - 0.5, lim + 1.0, lod));
}`;

function nearMaterial(lm, near, atlas, U0) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  mat.name = 'near';
  if (lm) { mat.lightMap = lm.tex; mat.lightMapIntensity = Math.PI * lm.scale; }
  const sky = near.sky || {};
  const T = near.table || [];
  const U = {
    uScale: U0.uScale, uDim: U0.uDim, uHaze: U0.uHaze, uAir: U0.uAir,
    uSunK: U0.uSunK, uSkyK: U0.uSkyK, uLit: U0.uLit,
    uSkyH: { value: new THREE.Vector3(...(sky.horizon || [3, 3.6, 4.2])) },
    uSkyZ: { value: new THREE.Vector3(...(sky.zenith || [0.3, 0.6, 1.2])) },
    uLeafK: { value: near.leaf_k || 1 },
    uMat: { value: Array.from({ length: 16 }, (_, i) => new THREE.Vector4(...(T[i] ? [atlas ? T[i][0] : -1, T[i][1], T[i][2], T[i][3]] : [-1, 1, 1, 0]))) },
    uKind: { value: Array.from({ length: 16 }, (_, i) => new THREE.Vector3(T[i] && T[i][4] === 1 ? 1 : 0, T[i] && T[i][4] === 2 ? 1 : 0, 0)) },
    tAtlas: { value: atlas ? atlas.tex : null },
    uUv0: { value: new THREE.Vector4(...(near.uv ? near.uv.slice(0, 4) : [0, 0, 1, 1])) },
    uAtlas: { value: new THREE.Vector4(...(atlas ? [atlas.w, atlas.h, near.atlas.cell, near.atlas.cell * near.atlas.pad] : [1, 1, 1, 0])) },
    ...holeU,
  };
  mat.userData.u = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBdW;\nvarying vec2 vBdUv;\nvarying float vBdId, vBdF;\nuniform vec4 uUv0;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vBdW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vBdUv = uv * uUv0.zw + uUv0.xy;   // (build_near.py made it 0..1 for gltfpack: near.uv)
{ float a16 = color.a * 16.0; vBdId = floor(a16); vBdF = clamp((a16 - vBdId - 0.05) / 0.9, 0.0, 1.0); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>' + NEAR_GLSL_COMMON + DUSK_GLSL + HOLE_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (bdHole(vBdW.xz)) discard;
  int bdI = int(vBdId + 0.5);
  vec4 bdM = uMat[bdI];
  vec3 bdK = uKind[bdI];
  float bdRand = vBdF;
  diffuseColor.a = 1.0;
  if (bdK.x < 0.5 && bdM.x >= 0.0) diffuseColor.rgb *= bdTex(bdM.x, vBdUv * vec2(1.0, -1.0) / bdM.y);
  diffuseColor.rgb *= bdM.z;`)
      .replace('reflectedLight.indirectDiffuse *= diffuseColor.rgb;', `
  #ifdef USE_LIGHTMAP
  // the evening: the sun's share with the sun, the sky's dimmer and bluer
  reflectedLight.indirectDiffuse *= bdDusk(lightMapTexel.a);
  #endif
  reflectedLight.indirectDiffuse *= diffuseColor.rgb;
  // the leaves carry their own light (baked per vertex)
  if (bdK.y > 0.5) reflectedLight.indirectDiffuse = diffuseColor.rgb * uLeafK * bdDusk(bdRand);`)
      .replace('#include <opaque_fragment>', `
  {
    vec3 nrm = normalize(cross(dFdx(vBdW), dFdy(vBdW)));
    vec3 V = normalize(cameraPosition - vBdW);
    if (dot(nrm, V) < 0.0) nrm = -nrm;
    float ndv = clamp(dot(nrm, V), 0.0, 1.0);
    vec3 R = reflect(-V, nrm);
    float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
    if (bdK.x > 0.5) {
      // the pane: frame 7 %, a mullion in the middle, a transom at 0.68
      vec2 q = vBdUv;
      vec2 fw = max(fwidth(q), vec2(1e-4));
      float fx = min(min(q.x, 1.0 - q.x), abs(q.x - 0.5) * 1.4);
      float fy = min(min(q.y, 1.0 - q.y), abs(q.y - 0.68) * 1.6);
      float frame = 1.0 - smoothstep(0.055, 0.055 + fw.x * 1.5, fx) * smoothstep(0.045, 0.045 + fw.y * 1.5, fy);
      // where a pane is under two pixels the frame is averaged in
      float far_ = clamp((max(fw.x, fw.y) - 0.25) * 2.0, 0.0, 1.0);
      frame = mix(frame, 0.32, far_);
      #ifdef USE_LIGHTMAP
      vec3 irr = lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI * bdDusk(lightMapTexel.a);
      #else
      vec3 irr = vec3(1.0);
      #endif
      vec3 room = irr * (0.015 + 0.05 * bdRand * bdRand) * vec3(1.0, 0.92, 0.82);
      // old glass: the reflection a little stronger and ripples a little (per window)
      float Fg = clamp(F * 1.4 + 0.05 + 0.06 * bdRand, 0.0, 1.0);
      vec3 glass = mix(room + bdWindow(bdRand), bdSky(normalize(R + vec3(0.0, 0.08 * (bdRand - 0.5), 0.0))) * 0.55 * uSkyK, Fg);
      outgoingLight = mix(glass, outgoingLight, frame);
    } else if (bdM.w > 0.0) {
      // rough metal: the sky's reflection, softened toward the horizon
      vec3 sk = bdSky(normalize(mix(R, nrm, 0.35))) * uSkyK;
      outgoingLight += sk * F * bdM.w * 0.6 + sk * 0.012 * bdM.w;
    }
  }
  #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `${HAZE_FRAG('')}`);
  };
  mat.customProgramCacheKey = () => 'backdrop-near6';
  return mat;
}

async function loadNear(meta, params, U0) {
  const near = meta.near;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const lmLoad = (name) => {
    const e = near.lightmaps[name];
    if (!e) return Promise.resolve(null);
    return tl.loadAsync(BASE + e.file).then((t) => {
      t.flipY = false;
      t.channel = 1;
      t.colorSpace = THREE.SRGBColorSpace;
      t.premultiplyAlpha = false;
      // TEXCOORD_1 back from 0..1 over all chunks (near.uv)
      if (near.uv) { t.offset.set(near.uv[4], near.uv[5]); t.repeat.set(near.uv[6], near.uv[7]); }
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      return { tex: t, scale: e.scale };
    }).catch((err) => { console.warn('kulissen: ljuskartan', name, err); return null; });
  };
  const atlasLoad = near.atlas ? tl.loadAsync(BASE + near.atlas.file).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 8;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return { tex: t, w: t.image.width, h: t.image.height };
  }).catch(() => null) : Promise.resolve(null);
  const [g, lms, atlas] = await Promise.all([
    loader.loadAsync(BASE + near.glb),
    Promise.all(Object.keys(near.lightmaps).map(async (k) => [k, await lmLoad(k)])).then((a) => new Map(a)),
    atlasLoad,
  ]);
  const mats = new Map();
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    let node = o;
    while (node && !(node.userData && node.userData.lm)) node = node.parent;
    const lmName = node ? node.userData.lm : null;
    if (!mats.has(lmName)) mats.set(lmName, nearMaterial(lms.get(lmName), near, atlas, U0));
    o.material = mats.get(lmName);
    o.castShadow = o.receiveShadow = false;
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    o.userData.cameraIgnore = true;
  });
  g.scene.name = 'nära';
  g.scene.userData.terrSkip = true;
  g.scene.userData.cameraIgnore = true;
  return g.scene;
}

// ------------------------------------------------------------------ the street lamps
// backdrop.json near.lamps ([x, y, z], build_near.py: OSM's lamps and one per
// 30 m along the streets and paths): a warm glow each, lit one by one with
// the island's lanterns (dusk.js lanOn), in one draw. Not in the hole of the
// area she is on, nor drawn by day.
function streetLamps(list, U0) {
  if (!list || !list.length) return null;
  const pos = new Float32Array(list.length * 3), rnd = new Float32Array(list.length);
  list.forEach((p, i) => { pos.set(p, i * 3); rnd[i] = Math.abs(Math.sin(p[0] * 12.9898 + p[2] * 78.233) * 43758.5453) % 1; });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uLit: duskU.uLit, uPx: { value: 360 }, uHaze: U0.uHaze, uAir: U0.uAir, ...holeU },
    vertexShader: `
uniform float uLit, uPx;
attribute float aRnd;
varying float vOn;
varying vec3 vBdW;
${HOLE_GLSL}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vBdW = w.xyz;
  vOn = step(aRnd, uLit) * step(0.001, uLit);
  if (bdHole(w.xz)) vOn = 0.0;
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vOn > 0.0 ? max(${f4(BD_DUSK.LAMP_M)} * uPx / -mv.z, ${f4(BD_DUSK.LAMP_PX)}) : 0.0;
}`,
    fragmentShader: `
varying float vOn;
varying vec3 vBdW;
uniform vec3 uHaze, uAir;
void main() {
  if (vOn < 0.5) discard;
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float g = exp(-r2 * 9.0) + 0.25 * exp(-r2 * 2.5);
  float bdD = length(vBdW - cameraPosition);
  float bdF = uHaze.z * (1.0 - exp(-max(bdD - uHaze.x, 0.0) / uHaze.y));
  gl_FragColor = vec4(vec3(${BD_DUSK.LAMP_E.map((v) => f4(v * BD_DUSK.LAMP_I)).join(', ')}) * g * (1.0 - bdF), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = 'gatlyktor';
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  pts.userData.cameraIgnore = true;
  pts.onBeforeRender = (r) => { mat.uniforms.uPx.value = r.getDrawingBufferSize(_px).y / 2 / Math.tan((_cam && _cam.fov || 50) * Math.PI / 360); };
  return pts;
}
const _px = new THREE.Vector2();
let _cam = null;

// ------------------------------------------------------------------ the horizon
// A ring 2.2 km out with the panorama build_horizon.py painted from the
// island's middle: column 0 north, clockwise; alpha 0 is sky, otherwise the
// haze between the ring and what it shows (1 - 0.9 * h).
function horizonRing(meta, tex, mat0) {
  const H = meta.horizon, [cx, cz] = meta.centre, N = 512;
  const toY = (el) => H.eye_y + H.ring * Math.tan(el * Math.PI / 180);
  const yT = toY(H.el_top), yB = toY(H.el_bot);
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, x = cx + H.ring * Math.sin(a), z = cz - H.ring * Math.cos(a);
    pos.push(x, yT, z, x, yB, z);
    uv.push(i / N, 1, i / N, 0);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: false });
  const U0 = mat0.userData.u;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uScale = U0.uScale; sh.uniforms.uDim = U0.uDim; sh.uniforms.uHaze = U0.uHaze; sh.uniforms.uAir = U0.uAir; sh.uniforms.uHazeRing = U0.uHazeRing;
    sh.uniforms.uSkyK = U0.uSkyK; sh.uniforms.uSunK = U0.uSunK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBdW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvBdW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBdW;\nuniform float uScale, uDim, uHazeRing;\nuniform vec3 uHaze, uAir;\nuniform vec3 uSkyK;\nuniform float uSunK;\nfloat bdExtra;')
      .replace('#include <map_fragment>', `
  vec4 hz = texture2D(map, vMapUv);
  if (hz.a < 0.03) discard;
  // the evening: an average surface, four fifths of its light the sky's (the lightmaps' median)
  diffuseColor = vec4(hz.rgb * uScale * (0.8 * uSkyK + 0.2 * uSunK), 1.0);
  bdExtra = clamp((1.0 - hz.a) / 0.9, 0.0, 1.0);`)
      .replace('#include <fog_fragment>', `${HAZE_FRAG('bdF = 1.0 - (1.0 - bdF) * (1.0 - bdExtra * uHazeRing);')}`);
  };
  mat.customProgramCacheKey = () => 'backdrop-ring3';
  const m = new THREE.Mesh(g, mat);
  m.name = 'horisont';
  m.frustumCulled = false;
  m.userData.cameraIgnore = true;
  return m;
}

// ------------------------------------------------------------------ barricades
// Everything at real size: a kravallstaket panel is 2.5 m by 1.1 m on two feet,
// a concrete block 2 m by 0.6 by 0.8, the police van a Sprinter (5.9 by 2.0 by
// 2.5 m), the army truck about 8 by 2.5 by 3.2.
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeKit() {
  const metal = new THREE.MeshStandardMaterial({ color: 0x9a9d9f, metalness: 0.55, roughness: 0.45 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.95 });
  // the fence panel: frame, 18 bars and two flat feet, one geometry
  const parts = [];
  const tube = (x, y, z, sx, sy, sz) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); parts.push(g); };
  tube(0, 1.08, 0, 2.5, 0.042, 0.042);
  tube(0, 0.16, 0, 2.5, 0.042, 0.042);
  tube(-1.23, 0.6, 0, 0.042, 0.95, 0.042);
  tube(1.23, 0.6, 0, 0.042, 0.95, 0.042);
  for (let i = 0; i < 18; i++) tube(-1.1 + i * (2.2 / 17), 0.62, 0, 0.018, 0.9, 0.018);
  tube(-1.0, 0.02, 0, 0.07, 0.04, 0.7);
  tube(1.0, 0.02, 0, 0.07, 0.04, 0.7);
  tube(-1.0, 0.1, 0, 0.04, 0.16, 0.04);
  tube(1.0, 0.1, 0, 0.04, 0.16, 0.04);
  const fence = mergeGeometries(parts);
  // the concrete block: a trapezoid along x
  const shape = new THREE.Shape();
  shape.moveTo(-0.3, 0); shape.lineTo(0.3, 0); shape.lineTo(0.3, 0.12); shape.lineTo(0.14, 0.3); shape.lineTo(0.1, 0.8); shape.lineTo(-0.1, 0.8); shape.lineTo(-0.14, 0.3); shape.lineTo(-0.3, 0.12); shape.closePath();
  const block = new THREE.ExtrudeGeometry(shape, { depth: 2.0, bevelEnabled: false });
  block.translate(0, 0, -1.0);
  block.rotateY(Math.PI / 2);
  // the police van's sides: white with the blue and yellow checks low down and POLIS
  const livery = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#eef0f0'; g.fillRect(0, 0, w, h);
    const cs = 32;
    for (let r = 0; r < 2; r++) for (let i = 0; i < w / cs; i++) { g.fillStyle = (i + r) % 2 ? '#1f4ea8' : '#f2c81a'; g.fillRect(i * cs, h * 0.56 + r * cs, cs, cs); }
    g.fillStyle = '#1f4ea8'; g.font = 'bold 54px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('POLIS', w * 0.42, h * 0.45);
    g.fillStyle = '#1c232b'; g.fillRect(w * 0.70, h * 0.06, w * 0.28, h * 0.32);   // the cab's side window
  });
  const vanMats = {
    side: new THREE.MeshStandardMaterial({ map: livery, roughness: 0.35, metalness: 0.1 }),
    white: new THREE.MeshStandardMaterial({ color: 0xeef0f0, roughness: 0.35, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x151b22, roughness: 0.08, metalness: 0.6 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x1a3cff, emissive: 0x2a5cff, emissiveIntensity: 2.2 }),
    olive: new THREE.MeshStandardMaterial({ color: 0x4a5038, roughness: 0.85 }),
    canvasTop: new THREE.MeshStandardMaterial({ color: 0x575c45, roughness: 0.95 }),
  };
  return { metal, concrete, fence, block, vanMats };
}

function policeVan(K) {
  const g = new THREE.Group();
  const M = K.vanMats;
  // body: x along the van (front +x), 5.9 long
  const body = new THREE.Mesh(new RoundedBoxGeometry(5.9, 2.15, 2.0, 3, 0.16), M.side);
  body.position.y = 0.42 + 1.075;
  g.add(body);
  const hood = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.9, 1.96, 2, 0.12), M.white);
  hood.position.set(3.2, 0.42 + 0.55, 0);
  g.add(hood);
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.85), M.glass);
  ws.position.set(2.92, 1.95, 0); ws.rotation.set(0, Math.PI / 2, 0); ws.rotateX(-0.35);
  g.add(ws);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 1.3), M.blue);
  bar.position.set(2.4, 2.65, 0);
  g.add(bar);
  const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18);
  wheel.rotateX(Math.PI / 2);
  for (const [x, z] of [[2.3, 0.88], [2.3, -0.88], [-1.6, 0.88], [-1.6, -0.88]]) { const w = new THREE.Mesh(wheel, M.tyre); w.position.set(x, 0.36, z); g.add(w); }
  return g;
}

function armyTruck(K) {
  const g = new THREE.Group();
  const M = K.vanMats;
  const cab = new THREE.Mesh(new RoundedBoxGeometry(2.0, 2.3, 2.5, 2, 0.12), M.olive);
  cab.position.set(3.0, 0.9 + 1.15, 0);
  g.add(cab);
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.8), M.glass);
  ws.position.set(4.01, 2.5, 0); ws.rotation.y = Math.PI / 2;
  g.add(ws);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 2.5), M.olive);
  bed.position.set(-0.9, 1.25, 0);
  g.add(bed);
  const tarp = new THREE.Mesh(new RoundedBoxGeometry(5.5, 2.0, 2.5, 2, 0.25), M.canvasTop);
  tarp.position.set(-0.9, 2.5, 0);
  g.add(tarp);
  const wheel = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 18);
  wheel.rotateX(Math.PI / 2);
  for (const [x, z] of [[3.0, 1.1], [3.0, -1.1], [-0.6, 1.1], [-0.6, -1.1], [-2.2, 1.1], [-2.2, -1.1]]) { const w = new THREE.Mesh(wheel, M.tyre); w.position.set(x, 0.55, z); g.add(w); }
  return g;
}

// The backdrop's triangles near each barricade, as meshes of their own for the rays below: the
// same vertices (as doubles), matrix and material as the mesh they are taken from, so a ray hits
// what it hit before. Each ray tried every triangle of every backdrop mesh under it, 0.7 s on
// the main thread with the title up (scripts/ryck.mjs); this is one pass over the meshes, in
// steps (pause) so the title's frames go on. Anything that is not a plain mesh stands as it is.
async function barricadeGround(list, roots, pause) {
  const regs = list.map((b) => { const r = Math.hypot(18, b.width / 2 + 2.5); return { x0: b.foot[0] - r, x1: b.foot[0] + r, z0: b.foot[1] - r, z1: b.foot[1] + r, cand: [] }; });
  const meshes = [];
  for (const root of roots) root.traverse((o) => { if (o.isMesh || o.isLine || o.isPoints || o.isSprite) meshes.push(o); });
  const v = new THREE.Vector3(), box = new THREE.Box3();
  for (const o of meshes) {
    const g = o.geometry, pos = g && g.attributes && g.attributes.position;
    const plain = o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && pos && !Array.isArray(o.material) && !g.groups.length
      && g.drawRange.start === 0 && g.drawRange.count === Infinity && !g.morphAttributes.position;
    if (!plain) { for (const r of regs) r.cand.push(o); continue; }
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    const near = regs.filter((r) => box.max.x >= r.x0 && box.min.x <= r.x1 && box.max.z >= r.z0 && box.min.z <= r.z1);
    if (!near.length) continue;
    const e = o.matrixWorld.elements, n = pos.count;
    const loc = new Float64Array(n * 3), wx = new Float64Array(n), wz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      loc[3 * i] = v.x; loc[3 * i + 1] = v.y; loc[3 * i + 2] = v.z;
      wx[i] = e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12];
      wz[i] = e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14];
      if (pause && (i & 4095) === 4095) await pause();
    }
    const idx = g.index, nt = (idx ? idx.count : n) / 3 | 0;
    const out = near.map(() => []);
    for (let t = 0; t < nt; t++) {
      const a = idx ? idx.getX(3 * t) : 3 * t, b = idx ? idx.getX(3 * t + 1) : 3 * t + 1, c = idx ? idx.getX(3 * t + 2) : 3 * t + 2;
      const xa = Math.min(wx[a], wx[b], wx[c]), xb = Math.max(wx[a], wx[b], wx[c]), za = Math.min(wz[a], wz[b], wz[c]), zb = Math.max(wz[a], wz[b], wz[c]);
      for (let q = 0; q < near.length; q++) {
        const r = near[q];
        if (xb < r.x0 || xa > r.x1 || zb < r.z0 || za > r.z1) continue;
        out[q].push(loc[3 * a], loc[3 * a + 1], loc[3 * a + 2], loc[3 * b], loc[3 * b + 1], loc[3 * b + 2], loc[3 * c], loc[3 * c + 1], loc[3 * c + 2]);
      }
      if (pause && (t & 4095) === 4095) await pause();
    }
    for (let q = 0; q < near.length; q++) {
      if (!out[q].length) continue;
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(new Float64Array(out[q]), 3));
      const m = new THREE.Mesh(tg, o.material);
      m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
      m.matrixWorld.copy(o.matrixWorld);
      m.layers.mask = o.layers.mask;
      near[q].cand.push(m);
    }
  }
  return regs;
}

async function buildBarricades(list, K, islands, pause = null) {
  // stand on the bridge deck as built (the deck runs between its ends' heights,
  // not the ground's): a ray down onto the backdrop, the highest hit near the
  // foot's own height
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const roots = (Array.isArray(islands) ? islands : [islands]).filter(Boolean);
  roots.forEach((r) => r.updateMatrixWorld(true));
  const ground = await barricadeGround(list, roots, pause);
  let cand = roots;
  // the deck nearest the foot's own height (backdrop.json: the deck as built,
  // shore.py), not the highest: Centralbron runs under Riddarholmsbron
  const deckY = (x, z, y0) => {
    if (!roots.length) return y0;
    ray.set(new THREE.Vector3(x, y0 + 12, z), down);
    ray.far = 24;
    const hits = ray.intersectObjects(cand, false).filter((h) => h.face && Math.abs(h.face.normal.y) > 0.5 && Math.abs(h.point.y - y0) < 2.5);
    if (!hits.length) return y0;
    hits.sort((a, b) => Math.abs(a.point.y - y0) - Math.abs(b.point.y - y0));
    return hits[0].point.y;
  };
  const root = new THREE.Group();
  root.name = 'barricades';
  const fences = [], blocks = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let bi = 0; bi < list.length; bi++) {
    const b = list[bi];
    cand = ground[bi].cand;
    if (pause) await pause();
    const [fx, fz] = b.foot, [dx, dz] = b.dir;
    const sx = -dz, sz = dx;               // across the bridge
    const yaw = Math.atan2(-sz, sx);       // a panel's x along (sx, sz)
    const at = (along, across) => { const x = fx + dx * along + sx * across, z = fz + dz * along + sz * across; return new THREE.Vector3(x, deckY(x, z, b.y), z); };
    // the fence: 2.55 m per panel across the whole deck, 3 m out on the bridge
    const n = Math.max(2, Math.ceil(b.width / 2.55));
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 2.55;
      const m = new THREE.Matrix4().makeRotationY(yaw + (rnd() - 0.5) * 0.05);
      m.setPosition(at(3 + (rnd() - 0.5) * 0.25, s));
      fences.push(m);
    }
    if (b.road) {
      // concrete blocks across the roadway behind it, with gaps of a metre
      const nb = Math.max(1, Math.floor((b.width - 4) / 3));
      for (let i = 0; i < nb; i++) {
        const s = (i - (nb - 1) / 2) * 3.0;
        const m = new THREE.Matrix4().makeRotationY(yaw + (rnd() - 0.5) * 0.12);
        m.setPosition(at(7.5, s));
        blocks.push(m);
      }
      // a police van parked at an angle behind the blocks
      const van = policeVan(K);
      van.position.copy(at(12.5, -b.width * 0.18));
      van.rotation.y = Math.atan2(-(sz * 0.8 + dz * 0.6), (sx * 0.8 + dx * 0.6));
      root.add(van);
      if (b.military) {
        const tr = armyTruck(K);
        tr.position.copy(at(17, b.width * 0.2));
        tr.rotation.y = Math.atan2(-(-sz * 0.4 + dz * 0.9), (-sx * 0.4 + dx * 0.9));
        root.add(tr);
      }
    }
  }
  const fi = new THREE.InstancedMesh(K.fence, K.metal, fences.length);
  fences.forEach((m, i) => fi.setMatrixAt(i, m));
  fi.name = 'kravallstaket';
  root.add(fi);
  if (blocks.length) {
    const bi = new THREE.InstancedMesh(K.block, K.concrete, blocks.length);
    blocks.forEach((m, i) => bi.setMatrixAt(i, m));
    bi.name = 'betongblock';
    root.add(bi);
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.cameraIgnore = true; } });
  for (const r of ground) for (const m of r.cand) if (!m.parent && m.geometry) m.geometry.dispose();
  return root;
}

// The backdrop's textures to the GPU one a frame and its programs built off the frame, before it
// is put in the scene: all at once at its first draw they were 52 MB of textures (135 ms) and
// eight programs (50 ms) in one of the title's frames (scripts/ryck.mjs).
async function warmUp(renderer, group, camera, scene) {
  try {
    if (renderer.compileAsync) await renderer.compileAsync(group, camera, scene);
    const texs = new Set();
    const take = (x) => { if (x && x.isTexture && x.image) texs.add(x); else if (Array.isArray(x)) for (const y of x) if (y && y.isTexture && y.image) texs.add(y); };
    group.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        for (const k in m) take(m[k]);
        // (the uniforms as compiled, onBeforeCompile's own among them)
        const U = renderer.properties.get(m).uniforms || m.uniforms;
        if (U) for (const k in U) take(U[k] && U[k].value);
      }
    });
    // (one a frame, last in the line of the work after the frame: budget.js)
    const job = workJob('kulissens texturer', 0, () => 20);
    try { for (const t of texs) { await job.rest(); renderer.initTexture(t); } } finally { job.end(); }
  } catch (e) { console.warn('kulissen: uppvärmningen', e); }
}

// ------------------------------------------------------------------ load
export class Backdrop {
  static async load({ scene, camera, level = null, renderer = null, params = new URLSearchParams(location.search) }) {
    if (params.get('kuliss') === '0') return null;
    if (level && level.data && !level.data.city) return null;   // the island only (not ?stad=prov)
    const meta = await fetch(BASE + 'backdrop.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!meta) return null;
    const bd = new Backdrop(meta, params);
    // Gröna Lund's rides (gronalund.js) load beside the rest and are added after the near shores
    const park = params.get('tivoli') === '0' ? null
      : loadPark({ U0: bd.mat.userData.u, duskU, DUSK_GLSL, HAZE_FRAG }, params).catch((e) => { console.warn('kulissen tivoli', e); return null; });
    await bd._loadGlb();
    if (meta.near && params.get('nara') !== '0' && params.get('nära') !== '0') {
      bd.near = await loadNear(meta, params, bd.mat.userData.u).catch((e) => { console.warn('kulissen nära', e); return null; });
      if (bd.near) {
        bd.near.traverse((o) => { if (o.isMesh) o.onBeforeRender = () => bd._sync(); });
        bd.group.add(bd.near);
      }
      bd.lamps = params.get('lyktor') === '0' ? null : streetLamps(meta.near.lamps, bd.mat.userData.u);
      if (bd.lamps) bd.group.add(bd.lamps);
    }
    bd.park = await park;
    if (bd.park) { bd.park.sync = () => bd._sync(); bd.group.add(bd.park.mesh); }
    if (meta.horizon && params.get('horisont') !== '0') {
      const tex = await new THREE.TextureLoader().loadAsync(BASE + meta.horizon.file).catch(() => null);
      if (tex) { bd.ring = horizonRing(meta, tex, bd.mat); bd.group.add(bd.ring); }
    }
    if (params.get('avspärrning') !== '0' && params.get('avsparrning') !== '0' && meta.barricades) {
      // (4 ms of it after each drawn frame)
      const job = workJob('kulissens avspärrningar', 4, () => 20);
      const pause = async () => { if (job.due()) await job.rest(); };
      try { bd.barricades = await buildBarricades(meta.barricades, makeKit(), bd.near ? [bd.islands, bd.near] : [bd.islands], pause); } finally { job.end(); }
      bd.group.add(bd.barricades);
    }
    if (renderer) await warmUp(renderer, bd.group, camera, scene);
    bd.attach(scene, camera, level);
    return bd;
  }

  constructor(meta, params) {
    this.meta = meta;
    this.params = params;
    this.group = new THREE.Group();
    this.group.name = 'backdrop';
    this.group.userData.terrSkip = true;
    this.group.userData.cameraIgnore = true;
    this.mat = backdropMaterial(meta, params);
  }

  async _loadGlb() {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const g = await loader.loadAsync(BASE + this.meta.glb);
    const mat = this.mat;
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material = mat;
      o.castShadow = o.receiveShadow = false;
      o.matrixAutoUpdate = false;
      o.updateMatrix();
      o.userData.cameraIgnore = true;
      // the evening (dusk.js): the backdrop's uniforms from the area's Dusk, once a frame
      o.onBeforeRender = () => this._sync();
    });
    g.scene.userData.terrSkip = true;
    g.scene.userData.cameraIgnore = true;
    this.islands = g.scene;
    this.group.add(g.scene);
  }

  attach(scene, camera, level) {
    scene.add(this.group);
    if (camera && camera.far < BACKDROP.FAR) { camera.far = BACKDROP.FAR; camera.updateProjectionMatrix(); }
    this.level = level;
    _cam = camera;
  }

  // The evening from the area's Dusk (area.js applyBackdrop sets .dusk): k
  // and the lanterns lit, into the uniforms every backdrop material shares
  // (each mesh's onBeforeRender calls it; nothing is written while they
  // stand still). ?kvall=0.8 holds k for looking.
  _sync() {
    const D = this.dusk;
    const fixed = this.params.get('kvall');
    const k = fixed != null ? +fixed : D ? D.k : 0;
    const lit = fixed != null ? (+fixed >= 0.45 ? 1 : 0) : D ? D.lanOn : 0;
    if (k === this._k && lit === this._lit) return;
    this._k = k; this._lit = lit;
    const U = duskU, T = BD_DUSK.TINT;
    U.uSunK.value = Math.pow(1 - k, 1.5);
    const sk = 1 + (BD_DUSK.SKY - 1) * k;
    U.uSkyK.value.set(sk * (1 + (T[0] - 1) * k), sk * (1 + (T[1] - 1) * k), sk * (1 + (T[2] - 1) * k));
    U.uLit.value = lit;
    this.mat.userData.u.uDim.value = 0.8 * sk + 0.2 * U.uSunK.value;
  }

  // ring: [[x, z], ...] (an area's outline) or null for none.
  // rings: [[x, z], ...] or a list of them (an area's outline, region.js), or null for none.
  setHole(rings) {
    if (rings && rings.length && typeof rings[0][0] === 'number') rings = [rings];
    let at = 0, nr = 0;
    const pts = [];
    for (const ring of rings || []) {
      if (nr >= HOLE_RINGS) { console.warn('backdrop hole: more than ' + HOLE_RINGS + ' rings'); break; }
      const closed = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
      const n = Math.min(ring.length - (closed ? 1 : 0), HOLE_PTS - at);
      if (n < 3) break;
      for (let i = 0; i < n; i++) pts.push(ring[i]);
      holeU.uHoleR.value[nr].set(at, n);
      at += n; nr++;
    }
    for (let i = 0; i < pts.length; i += 2) holeU.uHole.value[i / 2].set(pts[i][0], pts[i][1], pts[i + 1] ? pts[i + 1][0] : 0, pts[i + 1] ? pts[i + 1][1] : 0);
    holeU.uHoleN.value = nr;
    const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    if (pts.length) holeU.uHoleBox.value.set(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
  }


  // Gamla stan seen from another area: the island's own silhouette (city.js
  // silhouette.glb, the blocks with roofs), lifted onto its hills on the CPU
  // while the island's height model is still loaded (main.js enterRegion),
  // in the backdrop's haze and lit by the sun. One group, kept for later.
  setFar(group) {
    if (this.far === group) return;
    if (this.far) this.group.remove(this.far);
    this.far = group || null;
    if (group) this.group.add(group);
  }

  farMaterial() {
    if (this._farMat) return this._farMat;
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
    const U = hazeUniforms(this.meta, this.params);
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBdW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvBdW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBdW;\nuniform vec3 uHaze, uAir;')
        .replace('#include <fog_fragment>', `${HAZE_FRAG('')}`);
    };
    m.customProgramCacheKey = () => 'backdropFar2';
    this._farMat = m;
    return m;
  }

  stats() {
    let tris = 0;
    this.group.traverse((o) => { if (o.isMesh && o.geometry) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.count || 1); });
    return { triangles: Math.round(tris), barricades: this.meta.barricades ? this.meta.barricades.length : 0, near: !!this.near, park: this.park ? this.park.stats() : null };
  }
}
