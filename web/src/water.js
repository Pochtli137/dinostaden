// The water round every area and under the ferry (Kim 2026-11-22: "gör så att
// vattnet ser ut som vatten"). One surface for the whole game, kept over the
// area switches: city.js, ferry.js and harbour.js use it, main.js draws it.
//
//   const water = getWater()                       the one water
//   scene.add(water.mesh)                          once (main.js)
//   water.setSky(sky.uniforms)                     the dome's uniforms (look.js makeSky): its sun, cloud, fog and day
//   water.update(dt, camera, { sun, dusk })        every frame: follows the camera, the sun's colour, the evening
//   water.reflect(renderer, scene, camera)         before the scene's draw: the mirror image (mode 'plan')
//   water.boat(id, { x, z, heading, halfL, halfB }) a hull on the water this frame; its speed is taken from
//                                                  the last pose (wake and bow wave); water.boat(id, null) clears
//   water.glow(dir, colour, strength)              the low evening sun's path (harbour.js); strength 0: off
//   water.setDusk(k)                               dusk.js: 0 day .. 1 night
//
// What it draws, in display space like the sky (look.js skyDisp), so the water
// and the sky it mirrors are the same colours:
//   small waves     waves.png (tools/water/build_waves.py, a spectrum made here)
//                   at three scales and directions, scrolling; calmer in the
//                   narrow water near the shores
//   Fresnel         Schlick with water's 0.02 head on: dark water looking down,
//                   the sky and the shores in it towards the horizon
//   the mirror      'plan': the scene drawn again from under the water at a
//                   third of the size, every other frame, read through the
//                   waves; only near the water and where the scene is light
//                   (PLAN_CALLS), faded in and out over the other: 'himmel',
//                   the sky and the shores found by a short march over the
//                   shore field (land as a wall about 16 m high), no second
//                   draw. ?vatten=himmel: never the plan mirror
//   the sun         the waves' highlights from the sun (GGX), the glitter path
//                   along the water towards it; the lanterns and lit windows
//                   come with the mirror image in 'plan'
//   colour          Saltsjön's dark green-blue, a little lighter and greener
//                   where it is shallow by a natural shore
//   the shore       shore.png (tools/water/build_shore.py): a signed distance
//                   field to every shore, OSM's and the areas' quay edges:
//                   foam and lapping waves along the quays
//   boats           foam round the hull, the bow wave, the Kelvin wake's two
//                   arms and the churned strip behind, by the speed
//   haze            the backdrop's far haze (backdrop.js) towards the air's colour (look.js AIR)

import * as THREE from 'three';
import { AIR, NOISE_GLSL, SKY_DISP_GLSL } from './look.js';

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();

export const WATER = {
  Y: -1.35,
  SIZE: 9000,                 // m, the plane (follows the camera in 50 m steps)
  REFL_SCALE: 0.35,           // the mirror image's size against the drawing buffer (the waves blur it anyway)
  REFL_FADE: 0.6,             // s to fade between the mirror image and the sky
  REFL_EVERY: +(params.get('vattenvar') || 2),   // draw the mirror image every n-th frame (?vattenvar=1 every frame)
  REFL_NEAR: 40,              // m: the camera this far in from the shore or nearer draws the mirror image
  PLAN_CALLS: +(params.get('vattenanrop') || 250),   // and only with the scene under this many draw calls (reflect())
  // The mirror image's target has the samples of the scene's target (look.js: 4, or 2 at double density), so
  // the two share their pipelines: a pipeline is a program in a target's formats AND sample count, and with
  // its own count every program of the mirror image was one more pipeline, which took a frame with it past
  // what the browser keeps (docs/kod.md, the limit of pipelines). ?vattenprov=0 is the target as before,
  // without samples; ?vattenprov=<n> any count.
  REFL_SAMPLES: params.get('vattenprov') != null && params.get('vattenprov') !== '' ? Math.max(0, +params.get('vattenprov') || 0) : null,
  WAVE_TILE: [1.7, 4.6, 14.0],   // m per repeat of waves.png at the three scales
  WAVE_AMP: [0.4, 0.35, 0.3],
  // colours, display sRGB in 0..1
  DEEP: [0.075, 0.125, 0.125],      // Saltsjön looked into: dark green-blue
  SHALLOW: [0.13, 0.19, 0.155],     // over a shallow bottom
  FOAM: [0.86, 0.89, 0.88],
  SHORE_DAY: [0.42, 0.40, 0.35],    // 'himmel': the shores in the mirror by day (sunlit plaster and trees, in haze)
  SHORE_NIGHT: [0.035, 0.035, 0.045],
  SHORE_H: 16,                // m, the shores' houses and trees as a wall
  HAZE: [1000, 6000, 0],         // start, length, max: the backdrop's (backdrop.json haze, copied in when it loads)
  BOATS: 4,
  DUSK_GLOW: 0.35,            // the evening's warm path on the water at the dusk's middle (harbour.js has its own, stronger)
};


const VS = `
varying vec3 vW;
varying vec4 vRefl;
uniform mat4 uReflMatrix;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vRefl = uReflMatrix * w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FS = `
#include <common>
varying vec3 vW;
varying vec4 vRefl;
uniform float uTime, uDay, uDusk, uCloud, uReflOn, uDbg;
uniform vec3 uSun, uFog, uSunCol, uGlowDir, uGlowCol;
uniform float uGlowI;
uniform vec3 uDeep, uShallow, uFoam, uShoreDay, uShoreNight, uHaze, uAir;
uniform float uShoreH;
uniform sampler2D tWaves, tShore, tRefl;
uniform vec4 uShoreBox;          // x0, z0, x1, z1
uniform vec2 uShoreR;            // lo, hi
uniform vec3 uTile, uAmp;
uniform vec4 uBoatA[${WATER.BOATS}];   // x, z, dir x, dir z (her bow)
uniform vec4 uBoatB[${WATER.BOATS}];   // half length, half beam, speed m/s, 1 on
${NOISE_GLSL}
${SKY_DISP_GLSL}

// the shore field: x signed distance (m, negative on land), y distance (m, coarse)
vec2 shoreAt(vec2 p) {
  vec2 uv = (p - uShoreBox.xy) / (uShoreBox.zw - uShoreBox.xy);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(uShoreR.y, 255.0);
  vec3 s = texture2D(tShore, uv).rgb;
  return vec2(mix(uShoreR.x, uShoreR.y, s.r), s.g * 255.0);
}

vec2 waveSlope(vec2 uv, float tile, vec2 drift, float rot) {
  float c = cos(rot), s = sin(rot);
  vec2 q = mat2(c, -s, s, c) * uv / tile + drift * uTime / tile;
  vec2 g = (texture2D(tWaves, q).rg - 0.5) * (2.0 / 1.6);
  return mat2(c, s, -s, c) * g;
}

float ggx(float nh, float a) {
  float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159 * d * d);
}

void main() {
  vec3 P = vW;
  vec3 toCam = cameraPosition - P;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 Pl = mod(P.xz, 256.0);      // the noise's own coordinates: lkHash loses its precision hundreds of metres out
  vec2 sh = shoreAt(P.xz);
  float sd = sh.x;
  float open = smoothstep(4.0, 70.0, sh.y);              // narrow water near the shores is calmer
  // ---- the small waves
  vec2 slope = uAmp.x * waveSlope(P.xz, uTile.x, vec2(0.31, 0.12), 0.0)
             + uAmp.y * waveSlope(P.xz, uTile.y, vec2(0.52, 0.30), 2.1)
             + uAmp.z * (0.45 + 0.55 * open) * waveSlope(P.xz, uTile.z, vec2(0.85, 0.40), 4.0);
  // the finest waves are lost to the mip maps far off: what is lost goes into the roughness
  float far = smoothstep(15.0, 160.0, dist);
  float rough = mix(0.045, 0.16, far);
  // ---- lapping along the quays: waves parallel to the shore, back off the wall
  vec2 gS = vec2(0.0);
  if (sd < 9.0 && far < 0.9) gS = vec2(shoreAt(P.xz + vec2(1.0, 0.0)).x - shoreAt(P.xz - vec2(1.0, 0.0)).x,
                                       shoreAt(P.xz + vec2(0.0, 1.0)).x - shoreAt(P.xz - vec2(0.0, 1.0)).x) * 0.5;
  float gl = length(gS);
  vec2 gN = gl > 1e-3 ? gS / gl : vec2(0.0);
  float near = exp(-max(sd - 0.6, 0.0) / 5.0) * step(0.2, gl);
  float ph = sd * 2.6 - uTime * 1.9 + lkNoise(Pl * 0.15) * 3.0;
  slope += gN * near * 0.08 * cos(ph) * (1.0 - far);
  // ---- boats: the bow wave and the wake
  float foam = 0.0;
  for (int i = 0; i < ${WATER.BOATS}; i++) {
    vec4 A = uBoatA[i], B = uBoatB[i];
    if (B.w < 0.5) continue;
    vec2 d = P.xz - A.xy, f = A.zw, sd2 = vec2(-f.y, f.x);
    float along = dot(d, f), across = dot(d, sd2);
    float hl = B.x, hb = B.y, sp = B.z, spk = clamp(sp / 6.0, 0.0, 1.0);
    // the hull as a rounded slot
    vec2 q = vec2(abs(across), abs(along)) - vec2(0.0, hl - hb);
    float hull = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - hb;
    if (hull > -0.2) {
      // the water against the hull: a ring always, the bow wave under way
      float ring = exp(-max(hull, 0.0) / (0.35 + 1.1 * spk)) * (0.35 + 0.65 * spk * smoothstep(-hl, hl, along));
      foam += ring * step(-0.2, hull);
      slope += normalize(vec2(across, 0.0) * sd2 + vec2(0.0, along) * f + 1e-4) * 0.12 * exp(-max(hull, 0.0) / 1.5) * cos(hull * 4.0 - uTime * 5.0);
    }
    // behind her: the Kelvin wake (19.5 degrees each side) and the churned strip
    float b = -(along + hl);
    if (b > 0.0 && spk > 0.01) {
      float arm = abs(abs(across) - (hb * 0.8 + 0.354 * b));
      float fade = exp(-b / (25.0 + 70.0 * spk));
      foam += spk * fade * exp(-arm / (0.35 + 0.012 * b)) * 0.55;
      float w = hb * (0.75 + 0.012 * b);
      foam += spk * exp(-b / (10.0 + 22.0 * spk)) * exp(-across * across / (w * w)) * 0.85;
      // the transverse waves inside the V
      float lam = max(3.0, 6.2832 * sp * sp / 9.81);
      float inV = smoothstep(0.0, 2.0, hb * 0.8 + 0.354 * b - abs(across));
      slope += f * inV * fade * spk * 0.09 * cos(b * 6.2832 / lam);
      slope += sd2 * sign(across) * spk * fade * 0.12 * exp(-arm / 1.2) * cos(arm * 3.0);
    }
  }
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  // ---- what the water mirrors
  vec3 R = reflect(-V, N);
  R.y = max(R.y, 0.015);
  R = normalize(R);
  vec3 refl = vec3(0.0), plan = vec3(0.0);
  if (uReflOn > 0.001) {
    vec2 uv = vRefl.xy / vRefl.w + N.xz * vec2(0.045, 0.03) * (1.0 - 0.6 * far);
    plan = texture2D(tRefl, uv).rgb;
  }
  if (uReflOn < 0.999) {
    refl = skyDisp(R) * uDay;
    // the shores: a wall of houses and trees, found by marching the mirrored ray over the shore field
    vec2 rd = R.xz / max(length(R.xz), 1e-4);
    float tanE = R.y / max(length(R.xz), 1e-4);
    float t = 6.0;
    for (int k = 0; k < 9; k++) {
      vec2 Q = P.xz + rd * t;
      // (the roofline rises and falls: houses, trees, gaps)
      if (shoreAt(Q).x < 0.0 && tanE * t < uShoreH * (0.55 + 0.9 * lkNoise(mod(Q, 256.0) * 0.035))) {
        float hz = uHaze.z * (1.0 - exp(-max(t - uHaze.x, 0.0) / uHaze.y));
        vec3 sc = mix(uShoreDay * (0.55 + 0.45 * lkNoise(mod(Q, 256.0) * 0.08 + tanE * 40.0)), uShoreNight, uDusk);
        // lit windows in the evening
        vec2 cell = floor(vec2(dot(Q, vec2(-rd.y, rd.x)) / 3.0, tanE * t / 3.1));
        float lit = step(0.82, lkHash(cell + floor(Q * 0.01))) * smoothstep(0.35, 0.7, uDusk) * step(2.5, tanE * t);
        sc += vec3(1.0, 0.72, 0.42) * lit * 0.55;
        refl = mix(sc, uAir, hz);
        break;
      }
      t *= 1.75;
    }
  }
  refl = mix(refl, plan, uReflOn);
  float NV = max(dot(N, V), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - NV, 5.0);
  // ---- the water itself
  float shallow = exp(-max(sd, 0.0) / 3.5) * smoothstep(-0.5, 0.5, sd) * 0.7;
  vec3 body = mix(uDeep, uShallow, shallow) * mix(0.12, 1.0, uDay);
  // a little light under the sun side of the waves (scatter through the crests)
  body *= 1.0 + 0.35 * max(dot(N.xz, uSun.xz), 0.0) * (1.0 - uDusk);
  vec3 col = mix(body, refl * mix(vec3(1.0), vec3(1.06, 0.97, 0.88), uDusk), F);
  // ---- foam: along the quays, and the boats'
  float lap = 0.5 + 0.5 * sin(uTime * 0.9 + lkNoise(Pl * 0.2) * 6.0);
  // (the quays' stone overhangs the field's line by about a metre: the band starts out there)
  foam += exp(-max(sd - 1.0, 0.0) / (0.45 + 0.6 * lap)) * smoothstep(-0.3, 0.3, sd) * 0.6;
  vec2 Pr = mat2(0.8, -0.6, 0.6, 0.8) * Pl;
  float brk = texture2D(tWaves, P.xz / 2.3 + uTime * vec2(0.01, 0.006)).b * 0.5 + lkNoise(Pr * 2.3 + uTime * 0.2) * 0.3 + lkNoise(Pl * 6.1 - uTime * 0.3) * 0.2;
  float fm = smoothstep(1.0 - foam, 1.0 - foam + 0.3, brk) * (1.0 - 0.7 * far);
  col = mix(col, uFoam * mix(0.08, 1.0, uDay) * (0.9 + 0.1 * NV), clamp(fm, 0.0, 1.0) * 0.72);
  // ---- the sun on the waves, and the evening's low glow (harbour.js)
  vec3 Ls = normalize(uSun);
  vec3 H = normalize(V + Ls);
  float spec = ggx(max(dot(N, H), 0.0), rough) * (0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * 0.25;
  col += uSunCol * min(spec, 60.0) * (1.0 - fm) * step(0.0, Ls.y);
  if (uGlowI > 0.0) {
    vec3 Hg = normalize(V + normalize(uGlowDir));
    float sg = ggx(max(dot(N, Hg), 0.0), rough * 1.8 + 0.04) * 0.06;
    col += uGlowCol * uGlowI * min(sg, 30.0) * (1.0 - fm);
  }
  // ---- haze, as the backdrop's
  float hz = uHaze.z * (1.0 - exp(-max(dist - uHaze.x, 0.0) / uHaze.y));
  col = mix(col, uAir, hz);
  if (uDbg > 0.5) col = uDbg < 1.5 ? vec3(clamp(sd / 4.0, 0.0, 1.0), clamp(-sd / 4.0, 0.0, 1.0), fract(sd)) : vec3(foam, fm, 0.0);   // tests: the shore field, the foam
  gl_FragColor = vec4(col, 1.0);
}`;

let shared = null;
export function getWater() {
  if (!shared) shared = new Water();
  return shared;
}

export class Water {
  constructor() {
    const mode = params.get('vatten');
    this.mode = mode === 'himmel' ? 'himmel' : 'plan';
    this.enabled = true;
    const loader = new THREE.TextureLoader();
    const waves = loader.load('/assets/water/waves.png');
    waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
    waves.colorSpace = THREE.NoColorSpace;
    waves.anisotropy = 16;           // the ripples stay out to the far shore at a grazing angle
    const shore = loader.load('/assets/water/shore.png');
    shore.colorSpace = THREE.NoColorSpace;
    shore.flipY = false;               // row 0 is z0 (shore.json)
    shore.generateMipmaps = false;
    shore.minFilter = THREE.LinearFilter;
    const col = (a) => new THREE.Vector3(...a);
    this.uniforms = {
      uTime: { value: 0 }, uDay: { value: 1 }, uDusk: { value: 0 }, uCloud: { value: 0.42 }, uReflOn: { value: 0 }, uDbg: { value: 0 },
      uSun: { value: new THREE.Vector3(-0.74, 0.48, -0.46).normalize() }, uFog: { value: new THREE.Color(0.87, 0.84, 0.8) },
      uSunCol: { value: new THREE.Vector3(1, 0.9, 0.75) },
      uGlowDir: { value: new THREE.Vector3(1, 0.05, 0) }, uGlowCol: { value: new THREE.Vector3(1, 0.62, 0.34) }, uGlowI: { value: 0 },
      uDeep: { value: col(WATER.DEEP) }, uShallow: { value: col(WATER.SHALLOW) }, uFoam: { value: col(WATER.FOAM) },
      uShoreDay: { value: col(WATER.SHORE_DAY) }, uShoreNight: { value: col(WATER.SHORE_NIGHT) }, uShoreH: { value: WATER.SHORE_H },
      uHaze: { value: col(WATER.HAZE) }, uAir: { value: AIR },
      tWaves: { value: waves }, tShore: { value: shore }, tRefl: { value: null },
      uShoreBox: { value: new THREE.Vector4(-1e5, -1e5, -1e5 + 1, -1e5 + 1) }, uShoreR: { value: new THREE.Vector2(-8, 56) },
      uTile: { value: col(WATER.WAVE_TILE) }, uAmp: { value: col(WATER.WAVE_AMP) },
      uBoatA: { value: Array.from({ length: WATER.BOATS }, () => new THREE.Vector4()) },
      uBoatB: { value: Array.from({ length: WATER.BOATS }, () => new THREE.Vector4()) },
      uReflMatrix: { value: new THREE.Matrix4() },
    };
    // the shore field on the CPU too: how far the camera is from the water (reflect())
    this.shore = null;
    fetch('/assets/water/shore.json').then((r) => r.json()).then(async (m) => {
      this.uniforms.uShoreBox.value.set(m.x0, m.z0, m.x1, m.z1);
      this.uniforms.uShoreR.value.set(m.r.lo, m.r.hi);
      const bmp = await createImageBitmap(await (await fetch('/assets/water/' + m.file)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = new OffscreenCanvas(bmp.width, bmp.height), cx = c.getContext('2d');
      cx.drawImage(bmp, 0, 0);
      const d = cx.getImageData(0, 0, bmp.width, bmp.height).data;
      const r = new Uint8Array(bmp.width * bmp.height), b = new Uint8Array(bmp.width * bmp.height);
      for (let i = 0; i < r.length; i++) { r[i] = d[4 * i]; b[i] = d[4 * i + 2]; }
      this.shore = { m, w: bmp.width, h: bmp.height, r, b };
      if (bmp.close) bmp.close();
    }).catch((e) => console.warn('vatten: shore', e));
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VS, fragmentShader: FS, fog: false });
    this.material.toneMapped = false;      // display space, as the sky
    this.material.name = 'water';
    const g = new THREE.PlaneGeometry(WATER.SIZE, WATER.SIZE, 8, 8);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'water';
    this.mesh.position.y = WATER.Y;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50;            // after the opaque scene: the houses hide it early (depth), and the query below counts only what shows
    this.mesh.userData.terrSkip = true;       // its own height: the hills' lift must not tilt it (city.js, 2026-11-20)
    this.mesh.userData.cameraIgnore = true;
    this.boats = new Map();
    this._k = 0;
    this._glow = { dir: new THREE.Vector3(1, 0.06, 0).normalize(), col: new THREE.Vector3(1, 0.62, 0.34), i: 0 };
    // the mirror
    this.rt = null;
    this.vcam = new THREE.PerspectiveCamera();
    this.stats = { reflectMs: 0, reflections: 0, skipped: 0 };
    // Is any of it on the screen? An occlusion query round its draw: in the
    // streets the houses hide it, and then the mirror image is not drawn
    // (the answer comes a frame or two late).
    this.seen = true;
    this._q = null; this._qOn = false; this._qWait = false;
    this.mesh.onBeforeRender = (r) => {
      const gl = r.getContext();
      if (this._qWait || !gl.beginQuery) return;
      if (!this._q) this._q = gl.createQuery();
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, this._q);
      this._qOn = true;
    };
    this.mesh.onAfterRender = (r) => {
      if (!this._qOn) return;
      const gl = r.getContext();
      gl.endQuery(gl.ANY_SAMPLES_PASSED);
      this._qOn = false; this._qWait = true;
    };
  }

  // A material on land only (city.js: the figures' shadow catcher, 1.4 m over
  // the water, put her shadow on it): its fragments over the water are dropped.
  clipToLand(mat) {
    if (!mat || mat.userData.waterClip) return;
    mat.userData.waterClip = true;
    const U = this.uniforms, prev = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
    const hook = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.tShore = U.tShore; sh.uniforms.uShoreBox = U.uShoreBox; sh.uniforms.uShoreR = U.uShoreR;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWaterXZ;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWaterXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWaterXZ;\nuniform sampler2D tShore;\nuniform vec4 uShoreBox;\nuniform vec2 uShoreR;')
        .replace('void main() {', `void main() {
  {
    vec2 uv = (vWaterXZ - uShoreBox.xy) / (uShoreBox.zw - uShoreBox.xy);
    float sd = (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) ? uShoreR.y : mix(uShoreR.x, uShoreR.y, texture2D(tShore, uv).r);
    if (sd > 0.25) discard;
  }`);
    };
    if (prev && prev.__dither) hook.__dither = true;
    mat.onBeforeCompile = hook;
    mat.customProgramCacheKey = () => prevKey() + '|wclip';
    mat.needsUpdate = true;
  }

  // signed distance to the shore at (x, z), m (positive out on the water); 99 outside the field
  shoreAt(x, z) {
    const S = this.shore;
    if (!S) return 0;
    const i = Math.floor((x - S.m.x0) / S.m.cell), j = Math.floor((z - S.m.z0) / S.m.cell);
    if (i < 0 || j < 0 || i >= S.w || j >= S.h) return 99;
    const k = j * S.w + i, sd = S.m.r.lo + (S.r[k] / 255) * (S.m.r.hi - S.m.r.lo);
    return sd < 0 && S.b[k] > -sd ? -S.b[k] : sd;     // far in on land: the coarse land distance
  }

  // GPU time of the mirror image (tests: water.timing = true; EXT_disjoint_timer_query_webgl2),
  // averaged in stats.gpuMs over the last 60 results
  _gpuBegin(renderer) {
    if (!this.timing) return null;
    const gl = renderer.getContext();
    const ext = this._tx !== undefined ? this._tx : (this._tx = gl.getExtension('EXT_disjoint_timer_query_webgl2'));
    if (!ext) return null;
    this._tqs = this._tqs || [];
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    return q;
  }
  _gpuEnd(renderer, q) {
    const gl = renderer.getContext();
    if (q) { gl.endQuery(this._tx.TIME_ELAPSED_EXT); this._tqs.push(q); }
    if (!this._tqs || !this._tqs.length) return;
    const ext = this._tx;
    this._gpu = this._gpu || [];
    while (this._tqs.length && gl.getQueryParameter(this._tqs[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q0 = this._tqs.shift();
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this._gpu.push(gl.getQueryParameter(q0, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q0);
    }
    if (this._gpu.length > 60) this._gpu.splice(0, this._gpu.length - 60);
    if (this._gpu.length) this.stats.gpuMs = this._gpu.reduce((a, b) => a + b, 0) / this._gpu.length;
  }

  _poll(renderer) {
    if (!this._qWait || !renderer) return;
    const gl = renderer.getContext();
    if (!gl.getQueryParameter(this._q, gl.QUERY_RESULT_AVAILABLE)) return;
    this.seen = !!gl.getQueryParameter(this._q, gl.QUERY_RESULT);
    this._qWait = false;
  }

  setSky(u) {
    if (!u) return;
    for (const k of ['uSun', 'uFog', 'uCloud', 'uTime', 'uDay']) if (u[k]) this.uniforms[k] = u[k];
    this._skyShared = true;
    this.material.uniforms = this.uniforms;
    this.material.uniformsNeedUpdate = true;
  }

  setDusk(k) { this._k = k; }

  // the low sun's path in the evening (harbour.js): dir towards it, colour, strength (0 off)
  glow(dir, colour, strength = 1) {
    const G = this._glow;
    if (dir) G.dir.set(dir.x, dir.y ?? 0.06, dir.z).normalize();
    if (colour) G.col.set(colour.r, colour.g, colour.b);
    G.i = strength;
  }

  // A hull on the water: pose this frame; null takes it off.
  boat(id, o) {
    if (!o) { this.boats.delete(id); return; }
    let b = this.boats.get(id);
    if (!b) { b = { x: o.x, z: o.z, v: 0, seen: 0 }; this.boats.set(id, b); }
    b.nx = o.x; b.nz = o.z; b.heading = o.heading; b.halfL = o.halfL || 9; b.halfB = o.halfB || 2.5; b.fresh = true;
    if (o.speed != null) b.vSet = o.speed;
  }

  update(dt, camera, o = {}) {
    const U = this.uniforms;
    if (camera) this.mesh.position.set(Math.round(camera.position.x / 50) * 50, WATER.Y, Math.round(camera.position.z / 50) * 50);
    const k = o.dusk != null ? o.dusk : this._k;
    U.uDusk.value = k;
    // the evening's warmth: a low sun's path towards where the sun goes down,
    // strongest in the dusk's middle; the harbour's own glow (glow()) over it
    const G = this._glow, warm = WATER.DUSK_GLOW * Math.max(0, Math.sin(Math.PI * Math.min(1, k / 0.95)));
    if (G.i > 0.001 || warm > 0.001) {
      const own = G.i >= warm;
      if (own) { U.uGlowDir.value.copy(G.dir); U.uGlowCol.value.copy(G.col); U.uGlowI.value = G.i; }
      else {
        const sd = U.uSun.value;
        U.uGlowDir.value.set(sd.x, 0, sd.z).normalize().setY(0.05).normalize();
        U.uGlowCol.value.set(1.0, 0.55, 0.3);
        U.uGlowI.value = warm;
      }
    } else U.uGlowI.value = 0;
    // (with the dome's uniforms its time, day and sun are the dome's: main.js render)
    if (!this._skyShared) {
      U.uTime.value += dt;
      U.uDay.value = 1 - 0.93 * k;
      if (o.sunDir) U.uSun.value.copy(o.sunDir).normalize();
    }
    // the sun's colour and strength from the light (dusk.js warms and dims it)
    if (o.sun) {
      const s = o.sun, base = o.sunBase || 4.2;
      const I = Math.min(1.2, s.intensity / base);
      U.uSunCol.value.set(s.color.r, s.color.g, s.color.b).multiplyScalar(I);
    }
    // the hulls: speed from the last pose, smoothed; gone when not posed for half a second
    let i = 0;
    for (const [id, b] of this.boats) {
      if (!b.fresh) { b.age = (b.age || 0) + dt; if (b.age > 0.5) { this.boats.delete(id); continue; } } else b.age = 0;
      const moved = b.fresh;
      b.fresh = false;
      const v = b.vSet != null ? b.vSet : (dt > 0 && moved ? Math.hypot(b.nx - b.x, b.nz - b.z) / dt : b.v);
      b.v += (Math.min(v, 12) - b.v) * Math.min(1, dt * 2);
      b.x = b.nx; b.z = b.nz;
      if (i >= WATER.BOATS) continue;
      U.uBoatA.value[i].set(b.x, b.z, Math.sin(b.heading), -Math.cos(b.heading));
      U.uBoatB.value[i].set(b.halfL, b.halfB, b.v, 1);
      i++;
    }
    for (; i < WATER.BOATS; i++) U.uBoatB.value[i].w = 0;
    this._dt = dt;
  }

  // The mirror image: the scene from under the water (three's Reflector, with
  // the oblique near plane at the water), into a target at half the drawing
  // buffer that holds the display picture as the screen would (look.js Post).
  // skip: groups left out of it (small things, for the time); zero: number
  // uniforms ({ value }) set to 0 while it is drawn (the backdrop's hole test)
  reflect(renderer, scene, camera, skip = [], zero = []) {
    this._poll(renderer);
    const U = this.uniforms, fade = (on) => { U.uReflOn.value = on ? Math.min(1, U.uReflOn.value + (this._dt || 0.016) / WATER.REFL_FADE) : Math.max(0, U.uReflOn.value - (this._dt || 0.016) / WATER.REFL_FADE); return U.uReflOn.value > 0; };
    if (this.mode !== 'plan' || !this.enabled || !this.mesh.visible || !this.mesh.parent) { U.uReflOn.value = 0; return; }
    // only near the water: in the streets it shows at most down an alley, far
    // off, where the sky and the shore march are enough (the query alone says
    // yes there: the tiles' seams let samples through)
    const camSd = this.shoreAt(camera.position.x, camera.position.z);
    // (faded over REFL_FADE s each way; drawn while any of it shows)
    // and only where the scene is light enough to draw twice: the last frame's
    // draw calls (main.js) stand in for the mirror image's, which were as many
    // (Skeppsholmen 520 against 366, the quays of Gamla stan 80 to 250); over
    // PLAN_CALLS the sky and the shore march carry it alone
    // (calls() counts what the baked visibility left out, pvs.js skipped(): asked only where the answer decides)
    const near = this.seen && camSd >= -WATER.REFL_NEAR;
    const calls = near ? (this.calls ? this.calls() : this.sceneCalls) : 0;
    const light = !calls || calls <= WATER.PLAN_CALLS;
    if (!fade(near && light)) { this.stats.skipped++; return; }
    // every REFL_EVERY-th frame: in between the last image stays, read through
    // its own matrix, so it still lies right on the world (the parallax lags a frame)
    this._n = (this._n || 0) + 1;
    if (this.rt && this._n % WATER.REFL_EVERY !== 0) return;
    const t0 = performance.now();
    const size = renderer.getDrawingBufferSize(_v2);
    const w = Math.max(64, Math.round(size.x * WATER.REFL_SCALE)), h = Math.max(64, Math.round(size.y * WATER.REFL_SCALE));
    // (samples(): the scene's target's, from game/render.js; a count that changes makes the target anew)
    const samples = WATER.REFL_SAMPLES != null ? WATER.REFL_SAMPLES : (this.samples ? this.samples() : 0);
    if (this.rt && this.rt.samples !== samples) { this.rt.samples = samples; this.rt.dispose(); }
    if (!this.rt) {
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
      this.rt.isXRRenderTarget = true;
      this.rt.texture.colorSpace = THREE.SRGBColorSpace;
      this.rt.texture.generateMipmaps = false;
      this.uniforms.tRefl.value = this.rt.texture;
    } else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    camera.updateMatrixWorld();
    const Y = WATER.Y;
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    if (_camPos.y < Y + 0.05) { U.uReflOn.value = 0; return; }
    _rot.extractRotation(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_camPos);
    const vc = this.vcam;
    vc.position.set(_camPos.x, 2 * Y - _camPos.y, _camPos.z);
    _target.set(_look.x, 2 * Y - _look.y, _look.z);
    vc.up.set(0, 1, 0).applyMatrix4(_rot);
    vc.up.y = -vc.up.y;
    vc.lookAt(_target);
    vc.far = camera.far; vc.near = camera.near;
    vc.updateMatrixWorld();
    vc.projectionMatrix.copy(camera.projectionMatrix);
    vc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    vc.matrixWorldInverse.copy(vc.matrixWorld).invert();
    // texture matrix: world to the mirror image's uv
    this.uniforms.uReflMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // the oblique near plane: nothing under the water is drawn
    _plane.setFromNormalAndCoplanarPoint(_up, _p0.set(0, Y + 0.02, 0)).applyMatrix4(vc.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pm = vc.projectionMatrix.elements;
    _q.x = (Math.sign(_clip.x) + pm[8]) / pm[0];
    _q.y = (Math.sign(_clip.y) + pm[9]) / pm[5];
    _q.z = -1.0;
    _q.w = (1.0 + pm[10]) / pm[14];
    _clip.multiplyScalar(2.0 / _clip.dot(_q));
    pm[2] = _clip.x; pm[6] = _clip.y; pm[10] = _clip.z + 1.0; pm[14] = _clip.w;
    // draw: without the water, without a new shadow map
    const was = renderer.getRenderTarget(), shadow = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled;
    this.mesh.visible = false;
    const shown = skip.map((o) => { const v = o ? o.visible : false; if (o) o.visible = false; return v; });
    const zeroed = zero.map((u) => { const v = u ? u.value : 0; if (u) u.value = 0; return v; });
    renderer.shadowMap.autoUpdate = false;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    const tq = this._gpuBegin(renderer);
    renderer.render(scene, vc);
    this._gpuEnd(renderer, tq);
    this.stats.reflectCalls = renderer.info.render.calls;
    renderer.setRenderTarget(was);
    renderer.shadowMap.autoUpdate = shadow;
    renderer.xr.enabled = xr;
    this.mesh.visible = true;
    skip.forEach((o, i) => { if (o) o.visible = shown[i]; });
    zero.forEach((u, i) => { if (u) u.value = zeroed[i]; });
    this.stats.reflectMs = performance.now() - t0;
    this.stats.reflections++;
  }

  state() {
    return { mode: this.mode, enabled: this.enabled, boats: [...this.boats.keys()], glow: +this.uniforms.uGlowI.value.toFixed(2), dusk: +this.uniforms.uDusk.value.toFixed(2), reflectMs: +this.stats.reflectMs.toFixed(2), seen: this.seen, reflections: this.stats.reflections, skipped: this.stats.skipped };
  }
}

const _v2 = new THREE.Vector2();
const _camPos = new THREE.Vector3(), _look = new THREE.Vector3(), _target = new THREE.Vector3(), _p0 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _rot = new THREE.Matrix4();
const _plane = new THREE.Plane();
const _clip = new THREE.Vector4(), _q = new THREE.Vector4();
