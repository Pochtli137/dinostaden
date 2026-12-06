// What the beacons are made of (beacons.js, beacon_kinds.js): the colours and
// the tuning (BEACON), the five shared materials, the vertex-coloured
// geometry helpers and the particle emitters.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BEACON = {
  GOAL: new THREE.Color(0xddebff),       // cold white: go here
  SMOKE: new THREE.Color(0xe8792a),      // orange smoke by day
  FLARE: new THREE.Color(0xff3020),      // red: distress flare
  WARM: new THREE.Color(0xffb35a),       // warm yellow: a door you can go in
  WIND: { x: 1.1, z: -0.55 },            // m/s at roof height (not tied to wind_gust, which is a sound only)
  LAMP_H: 110, LAMP_R0: 0.35, LAMP_R1: 2.2, LAMP_POOL: 3.5, HUM_R: 25,   // the pool is where a step counts as reached (missions.js LAMP_TAKE)
  // the trail: paper and leaves that blow down the street ahead of her towards the goal (guide.js)
  // more of them, larger, further ahead and all the way to the goal (Kim 2026-11-22: a clearer way for a
  // nine-year-old); were N 32, RATE 4.2, LIFE [2.4, 3.6], AHEAD [2, 9], NEAR 18, and SCALE [0.7, 1.3]
  TRAIL_N: 56, TRAIL_RATE: 7, TRAIL_SPEED: [2.0, 3.2], TRAIL_LIFE: [3.0, 4.5], TRAIL_AHEAD: [2, 14], TRAIL_NEAR: 6, TRAIL_SCALE: [1.1, 1.7], TRAIL_HIDE_R: 26,
  // the design said 1 m/s and 25 s: from 200 m the column stayed under the roofs (frames);
  // 40 s (about 70 m of column) after domarna 2026-10-29 found the beacons seen late
  SMOKE_N: 56, SMOKE_RISE: 1.8, SMOKE_LIFE: 40,
  FLARE_R: 22, FLARE_BURN: 50, FLARE_CRACKLE: 10,
  DUSK_BEAM: 0.3,                        // k where the lamp's smoke gives way to its shaft
};

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const yawOf = (h) => Math.PI - h;                // compass heading (rad) -> rotation.y for a model facing +Z
export const DEG = Math.PI / 180;

// ---------------------------------------------------------------- shared materials (five programs)

export function particleMaterial(blending, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
varying float vA;
varying vec3 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(-mv.z, 0.1);
  float px = aSize * uScale / d;
  // lights and halos keep a few pixels far away (a lamp is seen as a point, not lost)
  if (aSize >= 0.5) px = max(px, 3.0);
  gl_PointSize = clamp(px, 0.0, 480.0);
  vA = aAlpha * smoothstep(0.6, 3.5, d);
  vC = aColor;
}`,
    fragmentShader: `
uniform float uLight;
varying float vA;
varying vec3 vC;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float a = 1.0 - r;
  gl_FragColor = vec4(vC * uLight, vA * a * a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, blending, fog: false,
  });
}

export function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: BEACON.GOAL.clone() }, uOpacity: { value: 0 } },
    vertexShader: `
varying float vV;
varying vec3 vN;
varying vec3 vP;
void main() {
  vV = position.y;                       // 0 at the source, 1 at the far end (unit geometry)
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vP = mv.xyz;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform vec3 uColor;
uniform float uOpacity;
varying float vV;
varying vec3 vN;
varying vec3 vP;
void main() {
  float f = pow(abs(dot(normalize(vN), normalize(-vP))), 1.6);
  float along = pow(1.0 - clamp(vV, 0.0, 1.0), 1.25) * smoothstep(0.0, 0.025, vV);
  float near = smoothstep(1.5, 12.0, length(vP));
  gl_FragColor = vec4(uColor, uOpacity * f * along * near);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
}

export function poolMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: BEACON.GOAL.clone() }, uOpacity: { value: 0 } },
    vertexShader: `
varying vec2 vUv;
void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float a = (1.0 - r) * (1.0 - r) * (0.6 + 0.4 * (1.0 - r));
  gl_FragColor = vec4(uColor, uOpacity * a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

// ---------------------------------------------------------------- geometry helpers (vertex coloured, merged)

export function colored(g, c) {
  const col = new THREE.Color(c);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[3 * i] = col.r; a[3 * i + 1] = col.g; a[3 * i + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
export function box(w, h, d, c, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z);
  return colored(g, c);
}
export function cyl(r0, r1, h, c, x = 0, y = 0, z = 0, rx = 0, rz = 0, seg = 10) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg);
  g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z);
  return colored(g, c);
}
export function sphere(r, c, x, y, z, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, 10, 7);
  g.scale(sx, sy, sz); g.translate(x, y, z);
  return colored(g, c);
}
export const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);

// A unit shaft: source at the origin, pointing +Y, length 1; radius r0 at the
// source and r1 at the end (metres, kept when the length is scaled).
export function shaftGeometry(r0, r1) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, 24, 6, true);
  g.translate(0, 0.5, 0);
  return g;
}
export const _up = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
export function aimShaft(mesh, from, to) {
  _v.subVectors(to, from);
  const len = _v.length();
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(_up, _v.multiplyScalar(1 / Math.max(len, 1e-4)));
  mesh.scale.set(1, Math.max(len, 0.01), 1);
}

// ---------------------------------------------------------------- particles

export class Emitter {
  // A fixed pool of n particles on one Points object; CPU-integrated.
  constructor(B, n, additive) {
    this.n = n;
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.age = new Float32Array(n).fill(1e9);
    this.life = new Float32Array(n).fill(1);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, additive ? B.mats.add : B.mats.smoke);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    this.points.onBeforeRender = B._pointScale;
    this.next = 0;
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, a0, c) {
    const i = this.next; this.next = (i + 1) % this.n;
    this.p[3 * i] = x; this.p[3 * i + 1] = y; this.p[3 * i + 2] = z;
    this.v[3 * i] = vx; this.v[3 * i + 1] = vy; this.v[3 * i + 2] = vz;
    this.age[i] = 0; this.life[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0;
    this.col[3 * i] = c.r; this.col[3 * i + 1] = c.g; this.col[3 * i + 2] = c.b;
  }
  // gravity g (m/s2, down), drag (1/s), wind {x, z} scaled by height (full above 15 m)
  step(dt, { g = 0, drag = 0, wind = null, fadeIn = 0.15, mul = 1, fadePow = 2 } = {}) {
    const k = Math.exp(-drag * dt);
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      const a = this.age[i];
      if (a >= this.life[i]) { this.alpha[i] = 0; this.size[i] = 0; continue; }
      live++;
      this.age[i] = a + dt;
      const j = 3 * i;
      this.v[j + 1] -= g * dt;
      this.v[j] *= k; this.v[j + 1] *= k; this.v[j + 2] *= k;
      let wx = 0, wz = 0;
      if (wind) { const h = clamp01(this.p[j + 1] / 15); wx = wind.x * h; wz = wind.z * h; }
      this.p[j] += (this.v[j] + wx) * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += (this.v[j + 2] + wz) * dt;
      const u = a / this.life[i];
      this.size[i] = lerp(this.s0[i], this.s1[i], Math.sqrt(u));
      this.alpha[i] = this.a0[i] * mul * Math.min(1, u / Math.max(fadeIn, 1e-3)) * Math.pow(1 - u, fadePow);
    }
    const at = this.points.geometry.attributes;
    at.position.needsUpdate = at.aSize.needsUpdate = at.aAlpha.needsUpdate = at.aColor.needsUpdate = true;
    this.live = live;
    return live;
  }
  kill() { this.age.fill(1e9); this.alpha.fill(0); this.size.fill(0); }
}

// One static glow sprite (a halo), drawn with the additive particle program.
export class Halo extends Emitter {
  constructor(B, color, size) {
    super(B, 1, true);
    this.age[0] = 0; this.life[0] = 1e9; this.s0[0] = this.s1[0] = size; this.a0[0] = 1;
    this.col[0] = color.r; this.col[1] = color.g; this.col[2] = color.b;
  }
  set(x, y, z, size, alpha, color) {
    this.p[0] = x; this.p[1] = y; this.p[2] = z;
    this.size[0] = size; this.alpha[0] = alpha;
    if (color) { this.col[0] = color.r; this.col[1] = color.g; this.col[2] = color.b; }
    const at = this.points.geometry.attributes;
    at.position.needsUpdate = at.aSize.needsUpdate = at.aAlpha.needsUpdate = at.aColor.needsUpdate = true;
  }
}
