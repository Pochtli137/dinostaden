// The dive at the wreck off Kastellholmen's west quay (minigames/dyk.js, docs/kastellholmen.md A):
// the water as a scene of its own. Nothing here is in the world's scene.
//
// The dark: Kim's rule for the world is no fog, anywhere (2026-11-22). Under water the light has
// to end with the distance, so this scene, and only this one, has the water's own attenuation and a
// lamp: every material in it is put in the water (makeWater below: what is far takes the colour of the
// water in that direction, lighter up toward the surface, dark down into the deep). It is not
// scene.fog, and the world above the surface is another THREE.Scene with other materials: none of it
// can show there.
//
//   const set = buildSet(rng)   -> { scene, wreck, finds, lamp, surface, ready, wet(object), update(dt, t, camera, from, dir, shade), lit(...) }
//   bottomY(x, z)               the bottom's height (m, negative)
//
// Metres. x runs along the wreck from the bow by the quay (0) to the stern (32), y is up from the
// surface (0), z is across her.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { disposeTree } from '../minigames/kit.js';
import { KASTELL } from '../kastellholmen.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const DYK = {
  // ---- the place
  LEN: 32, WIDTH: 6.5, RIBS: KASTELL.WRECK_RIBS,     // the wreck: 32 m long, 6.5 m wide (docs/kastellholmen.md), as many pairs of ribs as seen from the quay
  QUAY_X: -7,                        // the quay wall's face
  LADDER: { x: -6.55, z: 0 },        // the ladder she goes down and comes up by
  BOW_DEPTH: 3.1, SLOPE: 0.27,       // m of water over the bottom at the bow, and how it falls along her
  EDGE_X: 35, EDGE_Z: 15,            // past these the bottom drops away
  REACH: 46,                         // m from the wreck's middle: no further out
  // ---- the water
  MURK: 0.105,                       // the attenuation: what is d m off keeps exp(-(MURK d)^2) of itself (half at 8 m, a fifth at 12 m, a twelfth at 15 m)
  // the water's colour straight up and straight down, each just under the surface and at the bottom;
  // level with her it is a quarter of the way from down to up: dark things far off stand against it
  WATER: { up: [0x4db3a8, 0x2e7c75], down: [0x0f3c3c, 0x0c2a29], full: 12 },      // (full: m of depth where it is as dark as it gets)
  // the light that comes down from the surface onto what is near her (a hemisphere light): its colour from
  // above and from below, and how strong it is just under the surface and at WATER.full m (less under the big one)
  SKY: { up: 0x58b8a8, down: 0x25695f, top: 13, deep: 9.5 },
  // (lighter since 2026-12-20, Kim: "inte så mörkt tack". It was SKY down 0x031412, top 2.6, deep 1.1, and
  // WATER up [0x3f958c, 0x1d5550], down [0x072727, 0x000203]. Level 1 (branch dyk-ljus) is SKY down 0x16463f,
  // top 5.4, deep 3.6, WATER up[1] 0x2a6e66, down [0x0b3331, 0x061c1b]; this is level 2, about twice as
  // light as before within 8 m of her. The wreck near her is lighter than the water behind it, and what is
  // 15 m off is still darker than what is near.)
  // ---- the lamp
  LAMP: { angle: 0.42, penumbra: 0.75, reach: 20, power: 46, decay: 1.2, colour: 0xfff0cf },
  RIPPLE: 1.7,                       // how bright the surface's net of light lies on what faces up, just under the surface (it is gone some metres down)
  SNOW: 900,                         // the specks drifting in the water
  // ---- the wreck's wood: a Poly Haven scan (CC0) the farm's minigames already load, its grain along each timber
  WOOD: {
    TEX: 'weathered_planks', BASE: '/assets/minigames/tex/',
    TILE: 2.4,                       // m of timber to one repeat of the scan (a plank in it is about 0.27 m wide)
    TINT: [1.6, 1.45, 1.1],          // times the scan (linear): a little lighter than the old flat colour, so the grain is seen in the lamp
    NORMAL: 1.3,                     // how deep the scan's relief is
    SILT: [1.8, 2.0, 1.85, 0.7],     // what faces up has silt on it: this times the wood, this much of it at the most
  },
};

// The bottom: the slope the wreck lies on, the drop past her stern and out toward the channel,
// shallows toward the islet's shore.
export function bottomY(x, z) {
  const D = DYK;
  let d = D.BOW_DEPTH + D.SLOPE * clamp(x, -3, D.LEN + 3);
  d += 30 * sstep(D.EDGE_X, D.EDGE_X + 11, x);
  d += 26 * sstep(D.EDGE_Z, D.EDGE_Z + 12, z);
  d += 0.1 * Math.max(0, Math.abs(z) - 8);
  d -= 2.0 * sstep(10, 26, -z);
  d += 0.2 * Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 0.7 - x * 0.2) + 0.09 * Math.sin(x * 2.3 + 1) * Math.sin(z * 1.9);
  return -Math.max(0.8, d);
}

// The hull's half width at u = 0 (bow) .. 1 (stern): full amidships, drawn in at both ends.
const plan = (u) => DYK.WIDTH / 2 * Math.sin(Math.PI * (0.1 + 0.82 * clamp(u, 0, 1))) ** 0.6;
// The stones she was filled with: how high the heap lies over the keel at x (m along her) and z.
export function heapY(x, z) {
  const u = x / DYK.LEN;
  if (u < 0.1 || u > 0.9) return 0.3;
  const w = plan(u) * 0.8;
  const across = Math.max(0, 1 - (z / w) ** 2);
  return 0.3 + 0.75 * Math.sin(Math.PI * sstep(0.1, 0.9, u)) ** 0.7 * across;
}

function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  return g;
}

// ---------------------------------------------------------------- the wood
// The scan lies on every timber in metres (WOOD.TILE to a repeat) with its grain, the scan's v, along
// the timber: a short plank and the 33 m keelson have the same grain. Where in the scan each timber
// begins comes from its number and not from the scene's rng, so the wreck is laid out as it was.
let woodN = 0;
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// a squared timber: on its long sides the grain runs along it, on its ends the scan lies across the end
function timber(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d), T = DYK.WOOD.TILE, n = woodN++, ou = hash(n), ov = hash(n + 0.37);
  const dims = [w, h, d], long = dims.indexOf(Math.max(w, h, d));
  const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv, c = [0, 0, 0], a = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    c[0] = p.getX(i); c[1] = p.getY(i); c[2] = p.getZ(i);
    a[0] = Math.abs(nr.getX(i)); a[1] = Math.abs(nr.getY(i)); a[2] = Math.abs(nr.getZ(i));
    const face = a.indexOf(Math.max(a[0], a[1], a[2]));
    const along = face === long ? (face + 2) % 3 : long, across = face === long ? (face + 1) % 3 : 3 - face - long;
    uv.setXY(i, ou + c[across] / T, ov + c[along] / T);
  }
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  return g;
}
// a rib bent along a curve, r thick, four-sided: the grain along the curve, the scan once round its sides
function bent(curve, r) {
  const g = new THREE.TubeGeometry(curve, 10, r, 4, false), T = DYK.WOOD.TILE, n = woodN++, ou = hash(n), ov = hash(n + 0.37);
  const len = curve.getLength(), round = 4 * Math.SQRT2 * r, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ou + uv.getY(i) * round / T, ov + uv.getX(i) * len / T);
  return g;
}
// The scan's maps, loaded once for all dives: `ready` when they are in, so the first picture has them.
// (Disposed with the scene after a dive like everything else in it, they are put on the card again next time.)
const woodMaps = {};
function woodMap(kind) {
  if (!woodMaps[kind]) {
    const W = DYK.WOOD;
    let done;
    const ready = new Promise((r) => { done = r; });
    const t = new THREE.TextureLoader().load(`${W.BASE}${W.TEX}_${kind}.webp`, () => done(true), undefined, () => done(false));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
    woodMaps[kind] = { t, ready };
  }
  return woodMaps[kind];
}
function woodMaterial() {
  const W = DYK.WOOD, diff = woodMap('diff'), nor = woodMap('nor');
  const m = new THREE.MeshStandardMaterial({ map: diff.t, normalMap: nor.t, normalScale: new THREE.Vector2(W.NORMAL, W.NORMAL), roughness: 0.95, vertexColors: true });
  m.color.setRGB(W.TINT[0], W.TINT[1], W.TINT[2]);         // (linear: the working colour space)
  // (a map that did not come leaves the wood its old flat colour rather than black)
  const ready = Promise.all([diff.ready, nor.ready]).then(([a, b]) => {
    if (!a) { m.map = null; m.color.set(0x5a4a37); }
    if (!b) m.normalMap = null;
    if (!a || !b) m.needsUpdate = true;
  });
  return { m, ready };
}
// one mesh of many geometries, each tinted a little differently (vertex colours)
//   uv: keep the geometries' texture coordinates (the wood's); silt: [r, g, b, most] on what faces up
function one(list, mat, rng, spread = 0.18, { uv = false, silt = null } = {}) {
  const gs = list.map((g0) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const n = g.attributes.position.count, c = new Float32Array(n * 3), k = 1 - spread + rng() * spread * 2, nr = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      c[i * 3] = k; c[i * 3 + 1] = k * (0.96 + rng() * 0.08); c[i * 3 + 2] = k;
      if (silt) { const s = silt[3] * sstep(0.35, 0.95, nr.getY(i)); for (let j = 0; j < 3; j++) c[i * 3 + j] *= 1 + (silt[j] - 1) * s; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (!uv) g.deleteAttribute('uv');
    return g;
  });
  const m = new THREE.Mesh(mergeGeometries(gs, false), mat);
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- the water in every material
// v is the fragment's place seen from the eye (view space). dykColour: the water's colour in that
// direction; dykWater: a colour seen through that much water; dykRipple: the surface's light as it
// falls on what faces up (n: the normal in view space), a moving net of bright lines, gone a few
// metres down: the shallows by the quay are lit and alive, the deep is not.
const WATER_GLSL = `
  uniform vec3 uDykUp, uDykTop, uDykDeep; uniform float uDykK, uDykT, uDykSun; uniform mat4 uDykInv;
  vec3 dykColour(vec3 v) { float e = 0.5 + 0.5 * dot(normalize(v), uDykUp); return mix(uDykDeep, uDykTop, e * e); }
  vec3 dykWater(vec3 c, vec3 v) { float d = length(v) * uDykK; return mix(dykColour(v), c, exp(-d * d)); }
  float dykRipple(vec3 v, vec3 n) {
    vec3 w = (uDykInv * vec4(v, 1.0)).xyz;
    vec2 q = w.xz * 1.3; float t = uDykT;
    float a = sin(q.x * 1.9 + 1.4 * sin(q.y * 1.3 + t * 0.8) + t * 0.5);
    float b = sin(q.y * 2.3 + 1.4 * sin(q.x * 1.6 - t * 0.6) - t * 0.4);
    float c = sin((q.x + q.y) * 1.5 + 1.2 * sin((q.x - q.y) * 1.1 + t * 0.7));
    float line = pow(1.0 - abs(a + b + c) / 3.0, 5.0);
    return 1.0 + line * uDykSun * max(dot(n, uDykUp), 0.0) * exp(min(w.y, 0.0) * 0.32);
  }
`;
// One set of uniforms for the whole scene: world up as the eye sees it, the two colours at her depth, the murk.
function makeWater() {
  const W = DYK.WATER, c = (h) => new THREE.Color(h);
  const u = { uDykUp: { value: new THREE.Vector3(0, 1, 0) }, uDykTop: { value: c(W.up[0]) }, uDykDeep: { value: c(W.down[0]) }, uDykK: { value: DYK.MURK },
    uDykT: { value: 0 }, uDykSun: { value: DYK.RIPPLE }, uDykInv: { value: new THREE.Matrix4() } };
  const up = [c(W.up[0]), c(W.up[1])], down = [c(W.down[0]), c(W.down[1])];
  return {
    u,
    // a built-in material put in the water (before its tone mapping, so the water is tone mapped as the thing is)
    wet(mat) {
      mat.fog = false;
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = 'varying vec3 vDykV;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvDykV = mvPosition.xyz;');
        sh.fragmentShader = 'varying vec3 vDykV;\n' + WATER_GLSL + sh.fragmentShader.replace('#include <tonemapping_fragment>',
          '#ifdef STANDARD\n\tgl_FragColor.rgb *= dykRipple(vDykV, normal);\n\t#endif\n\tgl_FragColor.rgb = dykWater(gl_FragColor.rgb, vDykV);\n\t#include <tonemapping_fragment>');
      };
      mat.customProgramCacheKey = () => 'dyk_water';
      mat.needsUpdate = true;
      return mat;
    },
    // her depth (m) and what is over her (0..1) set the colours; the camera says where up is
    set(camera, depth, shade, t) {
      const k = sstep(0.5, W.full, depth), dim = 1 - 0.55 * shade;
      u.uDykT.value = t; u.uDykSun.value = DYK.RIPPLE * (1 - 0.8 * shade);
      u.uDykTop.value.copy(up[0]).lerp(up[1], k).multiplyScalar(dim);
      u.uDykDeep.value.copy(down[0]).lerp(down[1], k).multiplyScalar(dim);
      camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      u.uDykUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      u.uDykInv.value.copy(camera.matrixWorld);
      return k;
    },
  };
}

// ---------------------------------------------------------------- the wreck
// Oak ribs in pairs up from the keel, what is left of the planking, the stem and the sternpost, the
// stones she was sunk with, the cannon balls, and the archaeologists' tape along her with a flag at
// each of the five things to find. In her own frame: x along the keel from the bow, y up from it.
function buildWreck(rng) {
  const D = DYK, L = D.LEN, wood = [], stone = [], iron = [];
  woodN = 0;
  wood.push(timber(L + 0.6, 0.34, 0.46, L / 2, 0.12, 0));                    // the keelson
  const ribs = [];
  for (let i = 0; i < D.RIBS; i++) {
    const u = (i + 0.5) / D.RIBS, x = u * L + (rng() - 0.5) * 0.3, w = plan(u);
    for (const s of [1, -1]) {
      // tall by the bow, where they reach for the surface, worn down and broken toward the stern
      let h = (2.7 - 1.5 * u) * (0.55 + 0.6 * rng());
      if (rng() < 0.16) h = 0.5 + 0.3 * rng();                               // a stump
      const lean = (rng() - 0.5) * 0.5, r = 0.13 + 0.05 * rng();
      const pts = [[0.1, 0.05], [0.14, 0.5 * w], [0.4, 0.88 * w], [0.2 + 0.5 * h, w], [0.2 + h, w * 1.02 + lean * 0.3]];
      const curve = new THREE.CatmullRomCurve3(pts.map(([y, z], k) => new THREE.Vector3(x + lean * 0.25 * k / 4, y, s * z)));
      wood.push(bent(curve, r));
      if (s > 0) ribs.push({ x, w, h });
    }
  }
  // the planking: strakes along the lower ribs, most of them gone
  for (const s of [1, -1]) for (let k = 0; k < 3; k++) for (let j = 0; j < 14; j++) {
    if (rng() < 0.45 + 0.12 * k) continue;
    const u0 = 0.08 + j * 0.06, u1 = u0 + 0.06, um = (u0 + u1) / 2;
    const z0 = plan(u0), z1 = plan(u1), len = Math.hypot((u1 - u0) * L, z1 - z0);
    wood.push(timber(len, 0.26, 0.07, um * L, 0.34 + 0.3 * k, s * ((z0 + z1) / 2 * (0.9 + 0.05 * k)), s * 0.25, -s * Math.atan2(z1 - z0, (u1 - u0) * L), 0));
  }
  // the stem, leaning out over the bow, and the sternpost: the two timbers that stand up as high as she
  // swims, so she and the eye go round them (posts: their middle lines, in her frame)
  const posts = [];
  for (const [w, h, x, y, lean] of [[0.42, 3.3, -0.5, 1.5, 0.36], [0.4, 2.4, L + 0.45, 1.1, -0.3]]) {
    wood.push(timber(w, h, w, x, y, 0, 0, 0, lean));
    const dx = -Math.sin(lean) * h / 2, dy = Math.cos(lean) * h / 2;
    posts.push({ a: new THREE.Vector3(x - dx, y - dy, 0), b: new THREE.Vector3(x + dx, y + dy, 0), r: w * 0.71 });
  }
  wood.push(timber(0.14, 1.5, 0.9, L + 1.0, 0.75, 0.1, 0.1, 0.15, -0.3));     // what is left of the rudder
  for (let k = 0; k < 9; k++) {                                              // deck beams fallen across her
    const u = 0.14 + 0.08 * k + rng() * 0.03, w = plan(u);
    if (rng() < 0.4) continue;
    wood.push(timber(0.2, 0.2, w * (1.1 + rng() * 0.6), u * L, heapY(u * L, 0) + 0.1, (rng() - 0.5) * w * 0.5, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.5, 0));
  }
  // the stones
  for (let k = 0; k < 150; k++) {
    const u = 0.1 + 0.8 * rng(), x = u * L, w = plan(u) * 0.8, z = (rng() * 2 - 1) * w;
    const r = 0.16 + 0.26 * rng() * rng() + 0.1;
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6)).scale(new THREE.Vector3(1, 0.6 + rng() * 0.3, 1)).setPosition(x, heapY(x, z) - r * 0.25, z));
    stone.push(g);
  }
  // the cannon balls: a small heap on the stones toward the stern, a few rolled off
  const BALL = { x: 0.69 * L, z: -0.9 };
  const by = heapY(BALL.x, BALL.z) + 0.02;
  for (const [dx, dy, dz] of [[0, 0, 0], [0.2, 0, 0.02], [0.1, 0, 0.18], [-0.1, 0, 0.17], [0.1, 0.15, 0.07], [0.42, -0.05, -0.2], [-0.35, -0.04, 0.3], [0.6, -0.12, 0.35], [-0.2, -0.05, -0.38], [0.85, -0.2, -0.1]]) {
    const g = new THREE.SphereGeometry(0.1, 12, 9);
    g.translate(BALL.x + dx, by + 0.09 + dy, BALL.z + dz);
    iron.push(g);
  }
  const g = new THREE.Group();
  g.name = 'dyk_wreck';
  const woodMat = woodMaterial();
  g.add(
    one(wood, woodMat.m, rng, 0.22, { uv: true, silt: D.WOOD.SILT }),
    one(stone, new THREE.MeshStandardMaterial({ color: 0x6a6c63, roughness: 0.9, vertexColors: true, flatShading: true }), rng, 0.25),
    one(iron, new THREE.MeshStandardMaterial({ color: 0x2a2523, roughness: 0.42, metalness: 0.75, vertexColors: true }), rng, 0.1),
  );

  // the tape along her, laid over the stones from the stem to the sternpost: yellow, a tick a metre
  const c = document.createElement('canvas'); c.width = 4096; c.height = 32;
  const d = c.getContext('2d');
  d.fillStyle = '#f2c81e'; d.fillRect(0, 0, c.width, c.height);
  d.fillStyle = '#17130a';
  for (let m = 0; m <= L; m++) { const px = m / L * c.width; d.fillRect(px - 2, 0, 4, m % 5 ? 14 : 32); for (let k = 1; k < 10; k++) d.fillRect(px + k * c.width / L / 10 - 1, 0, 1, 6); }
  d.font = 'bold 22px Arial'; d.textBaseline = 'middle';
  for (let m = 5; m < L; m += 5) d.fillText(String(m), m / L * c.width + 8, 20);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const N = 96, pos = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), idx = [];
  for (let i = 0; i <= N; i++) {
    const x = i / N * L, y = heapY(x, 0.25) + 0.24 + 0.03 * Math.sin(i * 1.7);
    pos.set([x, y, 0.19, x, y, 0.31], i * 6); uv.set([i / N, 0, i / N, 1], i * 4);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); tg.setIndex(idx); tg.computeVertexNormals();
  const tapeMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide });
  const tape = new THREE.Mesh(tg, tapeMat);
  g.add(tape);
  // and one across her where she is widest, rib to rib: 6.5 m
  const ux = 0.42 * L, wy = heapY(ux, 0) + 0.3;
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(D.WIDTH, 0.12), new THREE.MeshStandardMaterial({ color: 0xf2c81e, roughness: 0.6, side: THREE.DoubleSide }));
  cross.rotation.set(-Math.PI / 2, 0, Math.PI / 2); cross.position.set(ux, wy, 0);
  g.add(cross);
  // the reel the tape came off, by the stem
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16), new THREE.MeshStandardMaterial({ color: 0xd8571f, roughness: 0.5 }));
  reel.rotation.x = Math.PI / 2; reel.position.set(0.25, 0.5, 0.25);
  g.add(reel);

  // The five things to find, bow to stern, each with the archaeologists' yellow flag by it.
  const finds = [
    { id: 'band', x: 0.9, y: 0.55, z: 0.25 },                                  // the tape's beginning at the stem
    { id: 'spant', x: ux, y: wy + 0.1, z: D.WIDTH / 2 - 0.15, say: '6,5 m' },  // the ribs where she is widest, at the end of the tape across her
    { id: 'sten', x: 0.52 * L, y: heapY(0.52 * L, -0.5) + 0.1, z: -0.5 },      // the stones
    { id: 'kulor', x: BALL.x - 0.45, y: by + 0.05, z: BALL.z - 0.1 },          // the cannon balls
    { id: 'akter', x: L - 0.5, y: 0.5, z: 0.3, say: '32 m' },                  // the tape's end at the sternpost
  ];
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xf5cf24, roughness: 0.55, side: THREE.DoubleSide, emissive: 0xf5cf24, emissiveIntensity: 0 });
  const rodMat = new THREE.MeshStandardMaterial({ color: 0xcfd3d0, roughness: 0.4, metalness: 0.6 });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.3, -0.1, 0, 0, -0.2, 0]), 3)); tri.computeVertexNormals();
  for (const f of finds) {
    const fl = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.75, 6), rodMat);
    rod.position.y = 0.375;
    const cloth = new THREE.Mesh(tri, flagMat.clone());
    cloth.position.y = 0.74;
    fl.add(rod, cloth);
    fl.position.set(f.x, f.y - 0.1, f.z);
    g.add(fl);
    f.flag = fl; f.cloth = cloth;
    f.top = new THREE.Vector3(f.x, f.y + 0.55, f.z);       // the flag's cloth, in the wreck's frame
  }
  return { group: g, finds, ribs, posts, ball: BALL, ready: woodMat.ready };
}

// ---------------------------------------------------------------- the quay
function buildQuay(rng) {
  const D = DYK, g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const d = c.getContext('2d');
  d.fillStyle = '#5c5f58'; d.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) {
    const x = k * 104 + (r % 2) * 52 - 26, y = r * 64, v = 70 + Math.floor(rng() * 50);
    d.fillStyle = `rgb(${v},${v + 4},${v - 4})`; d.fillRect(x + 3, y + 3, 98, 58);
    d.fillStyle = 'rgba(40,70,40,0.35)'; d.fillRect(x + 3, y + 3, 98, 10 + rng() * 22);        // the green that grows on it
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(14, 2);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 6, 70), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  wall.position.set(D.QUAY_X - 1.5, -1.6, 0);
  g.add(wall);
  // the iron ladder down the wall
  const iron = [], lx = D.LADDER.x, lz = D.LADDER.z;
  for (const s of [-0.24, 0.24]) iron.push(box(0.05, 4.4, 0.05, lx, -0.9, lz + s));
  for (let k = 0; k < 13; k++) iron.push(box(0.035, 0.035, 0.48, lx, 1.1 - k * 0.33, lz));
  g.add(one(iron, new THREE.MeshStandardMaterial({ color: 0x3a3d3c, roughness: 0.55, metalness: 0.7, vertexColors: true }), rng, 0.05));
  return g;
}

// ---------------------------------------------------------------- the bottom
function buildBottom(rng) {
  const W = 130, H = 100, nx = 86, nz = 66;
  const g = new THREE.PlaneGeometry(W, H, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate(22, 0, 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, bottomY(x, z));
    const v = 0.75 + 0.25 * Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1) + (rng() - 0.5) * 0.2;
    col[i * 3] = 0.42 * v; col[i * 3 + 1] = 0.44 * v; col[i * 3 + 2] = 0.36 * v;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  m.name = 'dyk_bottom'; m.frustumCulled = false;
  // stones and old timber lying about on it, so the lamp has something to find between her and the dark
  const bits = [];
  for (let k = 0; k < 90; k++) {
    const x = -4 + rng() * 44, z = (rng() * 2 - 1) * 16;
    if (x > 0 && x < DYK.LEN && Math.abs(z) < 3.6) continue;
    const r = 0.12 + rng() * rng() * 0.5;
    const s = new THREE.IcosahedronGeometry(r, 0);
    s.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rng() * 6, rng() * 6, 0)).scale(new THREE.Vector3(1, 0.55, 1)).setPosition(x, bottomY(x, z) + r * 0.1, z));
    bits.push(s);
  }
  const grp = new THREE.Group();
  grp.add(m, one(bits, new THREE.MeshStandardMaterial({ color: 0x5e6058, roughness: 0.95, vertexColors: true, flatShading: true }), rng, 0.25));
  return grp;
}

// ---------------------------------------------------------------- the surface from below
// The ceiling: the sky seen through the round window straight overhead (inside 48.6 degrees from the
// vertical: Snell's window), its edge rippling, and outside it the underside mirroring the water below.
// It is brighter than anything else here, so it is still a pale disc from the stern, ten metres down.
function buildSurface(water) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: {
      ...water.u,
      uT: { value: 0 }, uSky: { value: new THREE.Color(2.0, 3.1, 2.7) }, uDim: { value: 1 },
      uHome: { value: new THREE.Vector2(DYK.LADDER.x + 0.5, DYK.LADDER.z) }, uCall: { value: 0 },
    },
    vertexShader: `varying vec3 vW, vV; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: WATER_GLSL + `
      uniform float uT, uDim, uCall; uniform vec3 uSky; uniform vec2 uHome; varying vec3 vW, vV;
      void main() {
        vec3 v = vW - cameraPosition; float far = length(v); v /= far;
        vec2 p = vW.xz;
        float fine = exp(-far * 0.07);                 // the small ripples are seen only near
        float n = 0.25 * (sin(p.x * 1.7 + uT * 1.1) + sin(p.y * 2.3 - uT * 0.9) + sin((p.x + p.y) * 1.1 + uT * 0.7) + sin((p.x * 0.8 - p.y * 1.4) * 2.6 - uT * 1.3));
        float n2 = sin(p.x * 5.1 - uT * 1.7) * sin(p.y * 4.3 + uT * 1.4) * fine;
        float c = abs(v.y) + n * 0.045 + n2 * 0.022;
        float win = smoothstep(0.62, 0.7, c);
        // outside the window the underside mirrors the water below it
        float m = 0.5 - 0.5 * abs(v.y);
        vec3 col = mix(mix(uDykDeep, uDykTop, m * m) * (1.0 + 0.25 * n2), uSky * (0.8 + 0.3 * n + 0.14 * n2), win);
        col += uSky * 0.4 * (1.0 - smoothstep(0.0, 0.035, abs(c - 0.66)));
        col *= uDim;
        // the lantern on the quay over the ladder, lit when she has all five: a warm patch that beats, seen from far
        float home = exp(-0.22 * length(p - uHome));
        col += vec3(5.0, 3.0, 1.0) * home * (1.0 + 0.4 * sin(uT * 3.0)) * uCall;
        gl_FragColor = vec4(dykWater(col, vV), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat);
  m.rotation.x = Math.PI / 2; m.position.set(20, 0, 0);
  m.name = 'dyk_surface'; m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- the water all round
// What is behind everything: the water's own colour in each direction, the same that everything far
// fades into. A dome round the eye and not the scene's clear colour, so it is tone mapped as the rest is.
function buildDome(water) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { ...water.u },
    vertexShader: `varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: WATER_GLSL + `varying vec3 vV;
      void main() { gl_FragColor = vec4(dykColour(vV), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 16), mat);
  m.name = 'dyk_dome'; m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

// ---------------------------------------------------------------- the specks in the water
// Points wrapped round the eye, lit where the lamp's cone passes through them: the beam is seen
// by what drifts in it.
function buildSnow(rng) {
  const n = DYK.SNOW, seed = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) seed[i] = rng();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uCos: { value: Math.cos(DYK.LAMP.angle) }, uPx: { value: 700 }, uAmb: { value: 0.05 }, uMurk: { value: DYK.MURK } },
    vertexShader: `
      uniform float uT, uCos, uPx, uAmb, uMurk; uniform vec3 uEye, uLamp, uDir; varying float vA;
      void main() {
        vec3 bx = vec3(22.0, 13.0, 22.0);
        vec3 p = position * bx;
        p += vec3(sin(uT * 0.21 + position.y * 40.0) * 0.25, -uT * 0.035 + sin(uT * 0.17 + position.x * 31.0) * 0.12, cos(uT * 0.19 + position.z * 37.0) * 0.25);
        p = mod(p - uEye, bx) - 0.5 * bx + uEye;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(0.05, -mv.z);
        gl_PointSize = clamp(uPx * (0.012 + 0.02 * fract(position.x * 91.7)) / d, 1.0, 9.0);
        vec3 l = p - uLamp; float ld = length(l);
        float cone = smoothstep(uCos - 0.05, uCos + 0.05, dot(l / max(ld, 0.001), uDir));
        float lamp = cone * 2.6 * exp(-uMurk * uMurk * ld * ld) / (1.0 + 0.05 * ld * ld);
        vA = (uAmb + lamp) * exp(-uMurk * uMurk * d * d) * smoothstep(0.25, 1.0, d);
        if (p.y > -0.05) vA = 0.0;
      }`,
    fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.2, r) * vA; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.85, 1.0, 0.9) * a, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.name = 'dyk_snow'; pts.renderOrder = 3;
  return pts;
}

// ---------------------------------------------------------------- the lamp
// A spot light, and its beam as a soft cone one sees from the side.
function buildLamp() {
  const P = DYK.LAMP;
  const light = new THREE.SpotLight(P.colour, P.power, P.reach, P.angle, P.penumbra, P.decay);
  const L = 9, R = L * Math.tan(P.angle * 0.9);
  const cg = new THREE.ConeGeometry(R, L, 96, 6, true);
  // the tip at the origin, opening along +z (lookAt turns an object's +z to the target)
  cg.translate(0, -L / 2, 0); cg.rotateX(Math.PI / 2); cg.rotateY(Math.PI);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uL: { value: L }, uPow: { value: 0.14 } },
    vertexShader: `varying vec3 vN, vV; varying float vZ; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vZ = position.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uL, uPow; varying vec3 vN, vV; varying float vZ;
      void main() { float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); float along = 1.0 - vZ / uL; float a = rim * along * along * uPow * smoothstep(0.0, 0.06, vZ / uL);
        gl_FragColor = vec4(vec3(0.95, 1.0, 0.82) * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const beam = new THREE.Mesh(cg, mat);
  beam.frustumCulled = false; beam.renderOrder = 4;
  return { light, beam };
}

// A glint: a small bright dot that answers the lamp (the flags' reflex, an animal's eye). Not dimmed by
// the water as the rest is: a reflex is seen further than what it sits on.
export function makeGlint(colour = 0xfff2a0, size = 0.2) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const d = c.getContext('2d'), gr = d.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  d.fillStyle = gr; d.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }));
  s.scale.setScalar(size); s.renderOrder = 5;
  return s;
}

// ---------------------------------------------------------------- the set
export function buildSet(rng = Math.random) {
  const D = DYK;
  const scene = new THREE.Scene();
  scene.name = 'dyk';
  scene.background = new THREE.Color(0x000000);
  const water = makeWater();
  // what comes down from the surface (DYK.SKY): from above, less the deeper she is
  const sky = new THREE.HemisphereLight(D.SKY.up, D.SKY.down, 1);
  scene.add(sky);

  const wreck = buildWreck(rng);
  // she lies on the slope, the bow up by the quay
  wreck.group.position.set(0, bottomY(0, 0) + 0.05, 0);
  wreck.group.rotation.z = -Math.atan(D.SLOPE);
  wreck.group.updateMatrixWorld(true);
  for (const f of wreck.finds) { f.pos = wreck.group.localToWorld(f.top.clone()); f.glint = makeGlint(0xffe45a, 0.34); f.glint.position.copy(f.pos); scene.add(f.glint); }
  const surface = buildSurface(water), snow = buildSnow(rng), lamp = buildLamp(), dome = buildDome(water);
  scene.add(dome, wreck.group, buildQuay(rng), buildBottom(rng), surface, snow, lamp.light, lamp.light.target, lamp.beam);
  // Everything built in is put in the water. A thing from outside (her, the animals: wet(object)) gets
  // materials of its own first: the files' materials are shared with the rest of the game.
  const wet = (o, own = false) => o.traverse((m) => {
    if (!m.isMesh || !m.material || m.material.isShaderMaterial) return;
    if (Array.isArray(m.material)) m.material = m.material.map((x) => water.wet(own ? x.clone() : x));
    else m.material = water.wet(own ? m.material.clone() : m.material);
  });
  wet(scene);

  // the wreck's keel line in the scene, bow to stern: how far from her something is
  const bow = wreck.group.localToWorld(new THREE.Vector3(0, 0.6, 0)), stern = wreck.group.localToWorld(new THREE.Vector3(D.LEN, 0.6, 0));
  const axis = stern.clone().sub(bow), axisL2 = axis.lengthSq(), _v = new THREE.Vector3();
  // the stem and the sternpost in the scene
  const posts = wreck.posts.map((q) => ({ a: wreck.group.localToWorld(q.a.clone()), b: wreck.group.localToWorld(q.b.clone()), r: q.r }));
  return {
    scene, wreck, finds: wreck.finds, surface, snow, lamp, sky, bow, stern,
    ready: wreck.ready,                // the wood's maps are in (await before the first picture)
    // a figure or a thing from outside put in this water (with materials of its own)
    wet(o) { wet(o, true); return o; },
    // metres from the wreck's keel line, and how far along her (0 bow .. 1 stern)
    fromWreck(p) { const u = clamp(_v.copy(p).sub(bow).dot(axis) / axisL2, 0, 1); return { d: _v.copy(axis).multiplyScalar(u).add(bow).distanceTo(p), u }; },
    // p moved out of the stem and the sternpost, to `pad` m from their sides, across the water at its own
    // height (they stand nearly upright and reach over her ceiling): she and the eye go round them, not
    // through them. Head on at one she is moved `slide` m to the side she is on as well, so she slides round
    // it rather than stopping at it.
    clear(p, pad, slide = 0) {
      for (const q of posts) {
        const t = clamp((p.y - q.a.y) / (q.b.y - q.a.y), 0, 1);
        const cx = q.a.x + (q.b.x - q.a.x) * t, cz = q.a.z + (q.b.z - q.a.z) * t;
        let dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
        const want = q.r + pad;
        if (d >= want || p.y > Math.max(q.a.y, q.b.y) + pad) continue;
        const side = dz >= 0 ? 1 : -1;
        if (Math.abs(dz) < 0.5 * d || d < 1e-3) { dz += side * Math.max(slide, 1e-3); d = Math.hypot(dx, dz); }
        p.x = cx + dx / d * want; p.z = cz + dz / d * want;
      }
      return p;
    },
    // the top of the stones in the wreck under p (the scene's y), or far below where she is not over them
    over(p) {
      const l = wreck.group.worldToLocal(_v.copy(p)), u = l.x / D.LEN;
      if (u < 0.04 || u > 0.96 || Math.abs(l.z) > plan(u) * 0.8) return -1e3;
      return _v.set(l.x, heapY(l.x, l.z), l.z).applyMatrix4(wreck.group.matrixWorld).y;
    },
    // the lantern over the ladder calls her up (all five found)
    call(on) { surface.material.uniforms.uCall.value = on ? 1 : 0; },
    dispose() { disposeTree(scene); },
    // The lamp at `from` shining along `dir` (unit), the camera, and how much of the surface's light something over her takes (0..1).
    update(dt, t, camera, from, dir, shade = 0) {
      const eye = camera.position, k = water.set(camera, clamp(-eye.y, 0, 14), shade, t);
      dome.position.copy(eye);
      surface.material.uniforms.uT.value = t;
      surface.material.uniforms.uDim.value = 1 - 0.85 * shade;
      sky.intensity = (D.SKY.top + (D.SKY.deep - D.SKY.top) * k) * (1 - 0.75 * shade);
      lamp.light.position.copy(from);
      lamp.light.target.position.copy(from).addScaledVector(dir, 6);
      lamp.beam.position.copy(from);
      lamp.beam.lookAt(_v.copy(from).add(dir));
      // (pointed up at the bright surface the beam's own glow would wash the picture out: it is seen against the dark)
      lamp.beam.material.uniforms.uPow.value = 0.14 * (1 - 0.75 * sstep(0.25, 0.8, dir.y));
      const u = snow.material.uniforms;
      u.uT.value = t; u.uEye.value.copy(eye); u.uLamp.value.copy(from); u.uDir.value.copy(dir); u.uPx.value = (typeof innerHeight === 'number' ? innerHeight : 720);
      u.uAmb.value = 0.07 * (1 - 0.8 * k) * (1 - 0.7 * shade);
    },
    // How brightly the lamp answers from a point: 0 outside its cone, falling with the distance.
    // spread > 1: a wider cone (an eye answers the lamp's stray light too).
    lit(p, from, dir, reach = 20, spread = 1) {
      _v.copy(p).sub(from);
      const d = _v.length();
      if (d > reach || d < 0.01) return 0;
      const c = _v.dot(dir) / d, c0 = Math.cos(D.LAMP.angle * spread);
      return sstep(c0 - 0.03, c0 + 0.08, c) * (1 - sstep(reach * 0.55, reach, d));
    },
  };
}
