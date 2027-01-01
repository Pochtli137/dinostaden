// The island's hills (Kim 2026-10-31: "backar och kullar som i Gamla stan").
//
// The game stays flat: nav, walls, hiding, the camera's rules and every
// position live on y = 0 as before. Only the picture rises. Every vertex is
// lifted in the vertex shader by the ground under it, read from a small
// two-channel texture built by tools/terrain/build_terrain.py:
//   r  the ground: the street surface, under the houses too;
//   g  the house: in and near a house one height for it (the median street
//      in front of it), away from houses the ground. A house between a high
//      street and a low one holds a tilted level instead, a plane fitted to
//      the ground at the foot of its street facades (tools/terrain/
//      house_levels.py --tilt, Kim 2026-12-14: houses sunk in the street or
//      drawn out); ?lutning=0 gives every house its one level again.
// City meshes (the materials addDitherHole patched) blend from r at street
// level to g by 3.5 m up, so a facade's foot follows the slope of the street
// and its windows stay level. Everything else (people, dinosaurs, effects)
// rides on r. At render the camera and the lights are lifted the same way
// (lift/unlift round renderer.render in main.js), so near her the view is
// what it was on the flat island and the streets climb away from her.
import * as THREE from 'three';
import { versioned } from './versions.js';
import { HouseLevels, untilt } from './houselevels.js';
import { regionAt } from './region.js';

// The pavements' kerbs (Kim 2026-11-21, tools/utseende/build_sidewalks.py):
// a signed distance to the pavement's edge, 0.5 m a texel. What rides on the
// ground (her, the people, the dinosaurs, beacons) steps up uCurbH on it;
// the city's meshes do not (the pavement is its own mesh in dressing.js).
// The step is sharp at the feet and wide at the head (Kim 2026-12-14: "ibland blir ansikten distortade"): every
// vertex is lifted by the kerb under itself, so a figure standing across the edge had the 12 cm step cut
// straight up through the body and the face. The edge's width now grows with the height over the ground, from
// CURB_FOOT (the step itself) to CURB_HEAD by CURB_TOP m up: the feet stand on both levels as before and the
// head glides over the edge. ?kant=skarp gives the old rule (the judge's before).
const CURB_FOOT = 0.05, CURB_HEAD = 1.2, CURB_LOW = 0.1, CURB_TOP = 0.8;
// A figure rides the hills as one piece: everything of it above its knees is lifted by the ground (and the
// kerb, as the head's wide ramp) under its own origin, and only what is below follows the ground under
// itself, so the feet stand on a slope while the body and the face keep their shape (each vertex on its
// own ground sheared a figure by the ground's slope: 36,6 cm across her head on the bank at Slussen,
// docs/skyltar-figurer.md). The rule holds only for what rideAs() below has marked (the heroes, the
// people, the vehicles): a material with userData.terrRide = [from, to, tilt, max], the zone in metres over
// the flat ground where the rule goes from the vertex's own ground to the piece's, the half length a
// wheeled body's slope is read over (0: it stands level) and the steepest slope it tilts with. Everything
// else is lifted by the ground under each vertex as before: an animal many metres long (the guard on the
// bridge, the brontosaurs, the tyrannosaur) follows the ground under all of it, and a level one would
// sink into a slope at one end. A skinned mesh's node must stand at the figure's root (the shader reads
// the piece's place off the model matrix). ?rid=0: the game as it was, nothing is marked.
const RIDE_PERSON = [0.12, 0.45, 0, 0], RIDE_WHOLE = [-2, -1, 0, 0], TILT_MAX = 0.25;
const rideOff = typeof location !== 'undefined' && new URLSearchParams(location.search).get('rid') === '0';
const curbHead = () => (typeof location !== 'undefined' && new URLSearchParams(location.search).get('kant') === 'skarp' ? CURB_FOOT : CURB_HEAD);
const _curb0 = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
_curb0.needsUpdate = true;
export const TERRAIN = {
  uTerr: { value: null },
  uTerrXf: { value: new THREE.Vector4(0, 0, 0, 0) },
  uCurb: { value: _curb0 },
  uCurbXf: { value: new THREE.Vector4(0, 0, 1, 1) },
  uCurbH: { value: 0 },
  uCurbW: { value: new THREE.Vector4(CURB_FOOT, curbHead(), CURB_LOW, CURB_TOP) },
  // One level floor inside a house (setFlatZone below), packed in a matrix so it is one upload per program:
  // column 0 the origin (x, z) and the long axis, 1 the cross axis, the floor's height and 1 / the doorway's
  // ramp (0: no zone), 2 the hall and 3 the doorway as (u0, v0, u1, v1) in that frame.
  uFlat: { value: new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0) },
};
// Flat ground: what the shader samples on an area without a height model
// (TERRAIN.uTerr is global, and a texture left from the last area clamps
// to its edge texels: the same fault put the water through the streets,
// 2026-11-20).
const _flat = new THREE.DataTexture(new Uint16Array([0, 0]), 1, 1, THREE.RGFormat, THREE.HalfFloatType);
_flat.needsUpdate = true;
TERRAIN.uTerr.value = _flat;
let data = null;   // { x0, z0, cell, w, h, base: Float32Array, top: Float32Array, max }
let curb = null;   // { x0, z0, cell, w, h, v: Uint8Array, zero, per, h: kerb height }
let houses = null; // HouseLevels: the footprints and each house's level (terrain_houses.json), or null
let amb = null;    // Uint8Array per cell: 1 where the house channel is not one value round the cell (a blended read), nor one tilted house's plane
let fixOff = false; // ?husniva=0: nothing is moved off the texture's read (the game as it was, for comparing)
let tiltOff = false; // ?lutning=0: every house on its one level, as before house_levels.py --tilt (for comparing)

// ------------------------------------------------------------ the shader side
const LIFT_GLSL = `
#ifdef TERRAIN
uniform sampler2D uTerr;
uniform vec4 uTerrXf;
uniform sampler2D uCurb;
uniform vec4 uCurbXf;
uniform float uCurbH;
uniform vec4 uCurbW;
uniform mat4 uFlat;
#if !defined(TERRAIN_CITY) && defined(TERRAIN_RIDE)
#define TERRAIN_RIDES
uniform vec4 uRide;
#endif
#ifdef TERRAIN_CITY
// what to add to the texture's two reads at this vertex (a geometry without the attribute reads 0):
// y  the house's own level minus the house read, where the read blends two houses' levels (houseFix below)
// x  for a thing that rides as one piece (a street sign), the ground at its middle minus the ground read
attribute vec2 aLiftFix;
#endif
// How much of the level floor holds at (x, z): 1 in the hall, rising from 0 along the doorway, 0 outside.
float flatW(vec2 p) {
  if (uFlat[1].w <= 0.0) return 0.0;
  vec2 d = p - uFlat[0].xy;
  vec2 q = vec2(dot(d, uFlat[0].zw), dot(d, uFlat[1].xy));
  vec4 a = uFlat[2], b = uFlat[3];
  if (q.x > a.x && q.x < a.z && q.y > a.y && q.y < a.w) return 1.0;
  if (q.x > b.x && q.x < b.z && q.y > b.y && q.y < b.w) return clamp((q.x - b.x) * uFlat[1].w, 0.0, 1.0);
  return 0.0;
}
float terrainLift(vec3 w) {
  vec2 bt = textureLod(uTerr, (w.xz - uTerrXf.xy) * uTerrXf.zw, 0.0).rg;
#ifdef TERRAIN_CITY
  float h = mix(bt.r + aLiftFix.x, bt.g + aLiftFix.y, smoothstep(0.15, 3.5, w.y));
#ifdef TERRAIN_FLAT
  h = mix(h, uFlat[1].z, flatW(w.xz));
#endif
  return h;
#else
  float sd = (textureLod(uCurb, (w.xz - uCurbXf.xy) * uCurbXf.zw, 0.0).r * 255.0 - 128.0) / 100.0;
  float cw = mix(uCurbW.x, uCurbW.y, smoothstep(uCurbW.z, uCurbW.w, w.y));
  float own = mix(bt.r + uCurbH * smoothstep(-cw, cw, sd), uFlat[1].z, flatW(w.xz));
#ifdef TERRAIN_RIDES
  // the piece's lift: the ground under its origin (for a long body the plane through the ground a half
  // length to each side of it), the kerb there as the wide ramp, the level floor there
  float k = smoothstep(uRide.x, uRide.y, w.y);
  if (k > 0.0) {
    vec2 o = modelMatrix[3].xz;
    float g;
    if (uRide.z > 0.0) {
      vec2 dx = vec2(uRide.z, 0.0);
      float xa = textureLod(uTerr, (o + dx - uTerrXf.xy) * uTerrXf.zw, 0.0).r, xb = textureLod(uTerr, (o - dx - uTerrXf.xy) * uTerrXf.zw, 0.0).r;
      float za = textureLod(uTerr, (o + dx.yx - uTerrXf.xy) * uTerrXf.zw, 0.0).r, zb = textureLod(uTerr, (o - dx.yx - uTerrXf.xy) * uTerrXf.zw, 0.0).r;
      g = 0.25 * (xa + xb + za + zb) + dot(clamp(vec2(xa - xb, za - zb) / (2.0 * uRide.z), -uRide.w, uRide.w), w.xz - o);
    } else {
      g = textureLod(uTerr, (o - uTerrXf.xy) * uTerrXf.zw, 0.0).r;
    }
    float so = (textureLod(uCurb, (o - uCurbXf.xy) * uCurbXf.zw, 0.0).r * 255.0 - 128.0) / 100.0;
    g = mix(g + uCurbH * smoothstep(-uCurbW.y, uCurbW.y, so), uFlat[1].z, flatW(o));
    own = mix(own, g, k);
  }
#endif
  return own;
#endif
}
#endif
`;
let chunksPatched = false;
function patchChunks() {
  if (chunksPatched) return;
  chunksPatched = true;
  const C = THREE.ShaderChunk;
  C.common = C.common + LIFT_GLSL;
  C.project_vertex = C.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;',
    '#ifdef TERRAIN\n\t{ vec4 tw = modelMatrix * mvPosition; tw.y += terrainLift(tw.xyz); mvPosition = viewMatrix * tw; }\n#else\n\tmvPosition = modelViewMatrix * mvPosition;\n#endif');
  C.worldpos_vertex = C.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;',
    'worldPosition = modelMatrix * worldPosition;\n\t#ifdef TERRAIN\n\tworldPosition.y += terrainLift(worldPosition.xyz);\n\t#endif');
  const S = THREE.ShaderLib.sprite;
  S.vertexShader = S.vertexShader.replace('vec4 mvPosition = modelViewMatrix[ 3 ];',
    '#ifdef TERRAIN\n\tvec4 mvPosition = viewMatrix * vec4(modelMatrix[3].xyz + vec3(0.0, terrainLift(modelMatrix[3].xyz), 0.0), 1.0);\n#else\n\tvec4 mvPosition = modelViewMatrix[ 3 ];\n#endif');
}
patchChunks();

// City materials: the ones addDitherHole patched, and the street signs.
const isCity = (m) => !!(m.userData.dither || m.userData.terrCity);

// A material drawn on the hills: its program gets TERRAIN (and TERRAIN_CITY
// when addDitherHole has marked it, read at compile so the order of the two
// patches does not matter) and the shared uniforms.
// (a WeakSet, not userData: a clone copies userData but not the hook)
const done = new WeakSet();
// One uRide per material, shared by its programs (the skinned and the plain variant of a depth material).
const rideU = new WeakMap();
function rideUniform(mat) {
  let u = rideU.get(mat);
  if (!u) { u = { value: new THREE.Vector4().fromArray(mat.userData.terrRide || RIDE_PERSON) }; rideU.set(mat, u); }
  return u;
}
// Mark a material with a figure's measures (R as RIDE_PERSON above). Its program changes once, the first
// time it is marked (userData.terrRideOn); after that only the uniform does, so a rider's measures change
// without a compile. A mesh that casts a shadow gets the depth material of those measures (depthFor below).
function setRide(mat, mesh, R) {
  if (!mat || isCity(mat)) return;
  const was = mat.userData.terrRide;
  if (!was || was[0] !== R[0] || was[1] !== R[1] || was[2] !== R[2] || was[3] !== R[3]) {
    mat.userData.terrRide = R.slice();
    rideUniform(mat).value.fromArray(R);
    rideDepth.delete(mat);   // (its meshes cast with the old measures' depth material until castWith() sees them)
  }
  if (!mat.userData.terrRideOn) { mat.userData.terrRideOn = true; mat.needsUpdate = true; }
  if (mesh && mesh.customDepthMaterial && ownDepth.has(mesh.customDepthMaterial)) mesh.customDepthMaterial = depthFor(mat);
}
const wholeOf = (R) => (R[2] > 0 ? [RIDE_WHOLE[0], RIDE_WHOLE[1], R[2], R[3]] : RIDE_WHOLE);
// A figure that rides the hills as one piece, marked at its root once it is built (and again when its
// measures change: a rider takes the vehicle's). The default is a person's measures: what is under
// `from` m over the flat ground follows the ground under itself, what is over `to` rides with the piece.
// `tilt`: the half length the slope under a wheeled body is read over, so it leans with the hill (0: it
// stands level). `whole`: all of it rides as the piece (a vehicle, and she on it). Its skinned meshes
// get the measures; plain meshes under it (what it carries, a vehicle's parts, each with its own origin)
// ride whole and are moved to the piece's lift each frame (cullLifted below).
export function rideAs(root, { from = RIDE_PERSON[0], to = RIDE_PERSON[1], tilt = 0, whole = false } = {}) {
  if (rideOff || !root) return;
  const R = whole ? [RIDE_WHOLE[0], RIDE_WHOLE[1], tilt, TILT_MAX] : [from, to, tilt, tilt > 0 ? TILT_MAX : 0];
  root.userData.terrRide = R;
  const W = wholeOf(R);
  root.traverse((o) => {
    const m = o.material;
    if (!m) return;
    for (const q of Array.isArray(m) ? m : [m]) setRide(q, o, o.isSkinnedMesh ? R : W);
  });
}
// A thing that is not under a figure in the scene but is held by it (the apple in her hand, put at her
// palm each frame): it is lifted as the figure's own parts are. rideWith(thing, null) lets it go.
export function rideWith(thing, root) {
  if (rideOff || !thing) return;
  thing.userData.terrRideOf = root || null;
}
export function terrainize(mat) {
  if (!mat || done.has(mat)) return;
  done.add(mat);
  const prev = mat.onBeforeCompile;
  const hook = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    sh.uniforms.uTerr = TERRAIN.uTerr;
    sh.uniforms.uTerrXf = TERRAIN.uTerrXf;
    sh.uniforms.uCurb = TERRAIN.uCurb;
    sh.uniforms.uCurbXf = TERRAIN.uCurbXf;
    sh.uniforms.uCurbH = TERRAIN.uCurbH;
    sh.uniforms.uCurbW = TERRAIN.uCurbW;
    sh.uniforms.uFlat = TERRAIN.uFlat;
    sh.uniforms.uRide = rideUniform(mat);
    let vs = sh.vertexShader;
    if (mat.isShaderMaterial && !mat.isRawShaderMaterial) {
      // a hand-written shader: its model-view product through the lift
      const helper = '#ifdef TERRAIN\nvec4 tLiftMV(vec3 p) { vec4 w = modelMatrix * vec4(p, 1.0); w.y += terrainLift(w.xyz); return viewMatrix * w; }\n#endif\n';
      vs = vs.replace(/modelViewMatrix\s*\*\s*vec4\(\s*position\s*,\s*1\.0\s*\)/g, 'tLiftMV(position)');
      vs = vs.includes('#include <common>') ? vs.replace('#include <common>', '#include <common>\n' + helper) : LIFT_GLSL + helper + vs;
    }
    sh.vertexShader = '#define TERRAIN\n' + (isCity(mat) ? '#define TERRAIN_CITY\n' : '') + (mat.userData.terrFlat ? '#define TERRAIN_FLAT\n' : '')
      + (mat.userData.terrRideOn ? '#define TERRAIN_RIDE\n' : '') + vs;
  };
  if (prev && prev.__dither) hook.__dither = true;
  mat.onBeforeCompile = hook;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => prevKey() + (isCity(mat) ? '|terrC' : '|terr') + (mat.userData.terrFlat ? 'F' : '') + (mat.userData.terrRideOn ? 'R' : '');
  mat.needsUpdate = true;
}

// Shadow casters draw their depth with a lifted depth material (three's own
// is internal and would cast from the flat island).
// A marked material casts with the depth material of its measures: one per set of measures (a person's, a
// vehicle's, a kind of dinosaur's), shared by every figure with them, as the unmarked share one. It was one
// per material (2026-12-21), and three keeps a material's program from the frame it first drew: people who
// came into view at different times held different program objects of the same shader (the lights' count is
// in three's key), each its own Metal pipeline, and the hero's shadow took the frame on Slussen's hill from
// 93 pipelines to 97, past the 96 ANGLE keeps: 84 pipelines made anew every frame, 2.3 to 3.1 ms
// (scripts/pipelines.mjs, docs/skyltar-figurer.md).
const depthMats = new Map(), ownDepth = new WeakSet();
// (the depth material a marked material casts with now, so the frame's walk can tell without building the key)
const rideDepth = new WeakMap();
function depthFor(m) {
  const R = m && m.userData.terrRide;
  if (R) { const had = rideDepth.get(m); if (had) return had; }
  const cut = m && m.alphaTest > 0 && m.map ? m.uuid : '';
  const key = R ? 'r' + R.join(',') + '|' + cut : cut;
  let d = depthMats.get(key);
  if (!d) {
    d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    if (cut) { d.map = m.map; d.alphaTest = m.alphaTest; }
    if (R) { d.userData.terrRide = R.slice(); d.userData.terrRideOn = true; }   // (its own uRide, made from these: rideUniform)
    terrainize(d);
    depthMats.set(key, d);
    ownDepth.add(d);
  }
  if (R) rideDepth.set(m, d);
  return d;
}
// A shadow caster's depth material: given once, and given again when its marked material's measures have
// changed since (a material shared by meshes that rideAs() did not walk).
function castWith(o, m) {
  const d = o.customDepthMaterial;
  if (!d) o.customDepthMaterial = depthFor(m);
  else if (m.userData.terrRide && d !== rideDepth.get(m) && ownDepth.has(d)) o.customDepthMaterial = depthFor(m);
}

// Every material in the scene onto the hills. Subtrees marked
// userData.terrSkip (the city's tiles, patched as they load) are passed by.
// (R: the measures of the marked figure o stands under, rideAs above. A plain mesh put under a figure after
// it was marked, a thing in her hand, is marked here, so the warm-ups compile the program it is drawn with.)
export function sweep(o, R = null) {
  if (!data || o.userData.terrSkip) return;   // flat island (?backar=0, no terrain.json): materials untouched
  if (o.userData.terrRide) R = o.userData.terrRide;
  const m = o.material;
  if (m) {
    if (R && o.isMesh && !o.isSkinnedMesh) { const W = wholeOf(R); if (Array.isArray(m)) { for (const q of m) if (!q.userData.terrRide) setRide(q, o, W); } else if (!m.userData.terrRide) setRide(m, o, W); }
    if (Array.isArray(m)) m.forEach(terrainize); else terrainize(m);
    if (o.castShadow && (o.isMesh || o.isSkinnedMesh)) castWith(o, Array.isArray(m) ? m[0] : m);
  }
  const c = o.children;
  for (let i = 0; i < c.length; i++) sweep(c[i], R);
}

// The same each frame (game/render.js), past what is not shown: a hidden thing's materials are not
// drawn, and the frame it is shown this walk comes before the draw. The whole walk above is kept for
// the warm-ups, which compile hidden things too. (The crowd's people out of sight, the quests' sets
// far off and the hero not chosen were 2 400 of the 5 000 objects walked at Stortorget, 2026-12-12.)
export function sweepShown(o) {
  if (!data || !o.visible || o.userData.terrSkip) return;
  const m = o.material;
  if (m) {
    if (Array.isArray(m)) m.forEach(terrainize); else terrainize(m);
    if (o.castShadow && (o.isMesh || o.isSkinnedMesh)) castWith(o, Array.isArray(m) ? m[0] : m);
  }
  const c = o.children;
  for (let i = 0; i < c.length; i++) sweepShown(c[i]);
}

// ------------------------------------------------------------ the CPU side
// Back to flat, the kerbs too: before another area's height model, and for an
// area without one (city.js CityLevel.dispose and load).
export function resetTerrain() {
  const t = TERRAIN.uTerr.value;
  if (t && t !== _flat) t.dispose();
  TERRAIN.uTerr.value = _flat;
  TERRAIN.uTerrXf.value.set(0, 0, 0, 0);
  const c = TERRAIN.uCurb.value;
  if (c && c !== _curb0) c.dispose();
  TERRAIN.uCurb.value = _curb0;
  TERRAIN.uCurbXf.value.set(0, 0, 1, 1);
  TERRAIN.uCurbH.value = 0;
  setFlatZone(null);
  data = null;
  curb = null;
  houses = null;
  amb = null;
  bitsT = null;
}

// A level floor inside one house (Storkyrkan, docs/storkyrkan.md): the ground model slopes 3 m under the church
// and a church floor does not. What rides on the ground (her, the dinosaurs, the people) and the house's own
// inside (materials marked userData.terrFlat) stand on one height in the hall, z.y, and come down to the street
// along the doorway, z.ramp m from the doorway's outer end. The house's outside and the street are untouched.
//   z = { o: [x, z], ex: [x, z], ey: [x, z], y, ramp, hall: [u0, v0, u1, v1], door: [u0, v0, u1, v1] } or null
let flat = null;
export function setFlatZone(z) {
  flat = z && data ? z : null;
  const e = TERRAIN.uFlat.value.elements;
  e.fill(0);
  if (!flat) return;
  e[0] = z.o[0]; e[1] = z.o[1]; e[2] = z.ex[0]; e[3] = z.ex[1];
  e[4] = z.ey[0]; e[5] = z.ey[1]; e[6] = z.y; e[7] = 1 / z.ramp;
  for (let k = 0; k < 4; k++) { e[8 + k] = z.hall[k]; e[12 + k] = z.door[k]; }
}
function flatW(x, z) {
  const f = flat, dx = x - f.o[0], dz = z - f.o[1];
  const u = dx * f.ex[0] + dz * f.ex[1], v = dx * f.ey[0] + dz * f.ey[1];
  const a = f.hall, b = f.door;
  if (u > a[0] && u < a[2] && v > a[1] && v < a[3]) return 1;
  if (u > b[0] && u < b[2] && v > b[1] && v < b[3]) return Math.max(0, Math.min(1, (u - b[0]) / f.ramp));
  return 0;
}

export async function loadTerrain(base) {
  resetTerrain();
  const meta = await fetch(base + 'terrain.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!meta) return null;
  const buf = await fetch(base + meta.bin).then((r) => r.arrayBuffer());
  const raw = new Uint16Array(buf);
  // ?lutning=0: the house channel as it was before the houses between a high street and a low one were tilted
  // (tools/terrain/house_levels.py --tilt keeps the cells it changed in meta.tilted.undo), and below every house
  // on its one level: the game as it was, on the same files
  tiltOff = new URLSearchParams(location.search).get('lutning') === '0';
  if (tiltOff && meta.tilted && meta.tilted.undo) {
    const undo = await fetch(base + meta.tilted.undo).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    if (undo) untilt(raw, new Uint8Array(undo));
  }
  const n = meta.w * meta.h, s = meta.scale, o = meta.offset;
  const base_ = new Float32Array(n), top = new Float32Array(n);
  const half = new Uint16Array(2 * n);
  let max = 0;
  for (let i = 0; i < n; i++) {
    const b = raw[2 * i] * s + o, t = raw[2 * i + 1] * s + o;
    base_[i] = b; top[i] = t;
    half[2 * i] = THREE.DataUtils.toHalfFloat(b);
    half[2 * i + 1] = THREE.DataUtils.toHalfFloat(t);
    if (b > max) max = b;
    if (t > max) max = t;
  }
  const tex = new THREE.DataTexture(half, meta.w, meta.h, THREE.RGFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  // texel centres: cell i covers [x0 + i*cell, x0 + (i+1)*cell)
  const W = meta.w * meta.cell, H = meta.h * meta.cell;
  TERRAIN.uTerr.value = tex;
  TERRAIN.uTerrXf.value.set(meta.x0, meta.z0, 1 / W, 1 / H);
  data = { x0: meta.x0, z0: meta.z0, cell: meta.cell, w: meta.w, h: meta.h, base: base_, top, max, source: meta.source };
  // the houses' footprints and levels (an area without the file keeps the texture's blended read; ?husniva=0 too).
  // Asked for only where the area says the file is there (region.js houseLevels): asking and getting a 404 is an
  // error in the console on every load of the area.
  fixOff = new URLSearchParams(location.search).get('husniva') === '0';
  const area = regionAt(base);
  const hm = fixOff || !(area && area.houseLevels) ? null
    : await fetch(base + 'terrain_houses.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (hm && hm.houses) {
    houses = new HouseLevels(hm, { tilt: !tiltOff });
    // where a read of the house channel can blend: the 3 x 3 cells round a cell do not hold one value
    const w = meta.w, h = meta.h;
    amb = new Uint8Array(n);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const c = top[j * w + i];
        let on = 0;
        for (let dj = -1; dj <= 1 && !on; dj++) {
          const jj = Math.max(0, Math.min(h - 1, j + dj));
          for (let di = -1; di <= 1; di++) { if (Math.abs(top[jj * w + Math.max(0, Math.min(w - 1, i + di))] - c) > 0.01) { on = 1; break; } }
        }
        amb[j * w + i] = on;
      }
    }
    // ... nor one plane of a tilted house: a read between cells of one plane is exact, so in a tilted house, as in
    // a house on one level, only the cells by its edges blend. (Asked only in the boxes of the tilted houses: the
    // sloping street far from them is one plane in many places too, and is left as it was.)
    const cl = (v, hi) => Math.max(0, Math.min(hi, v));
    for (let q = 0; q < houses.houses.length; q++) {
      const H = houses.houses[q];
      if (!H.tilted) continue;
      const i0 = cl(Math.floor((H.x0 - 3 - meta.x0) / meta.cell), w - 1), i1 = cl(Math.floor((H.x1 + 3 - meta.x0) / meta.cell), w - 1);
      const j0 = cl(Math.floor((H.z0 - 3 - meta.z0) / meta.cell), h - 1), j1 = cl(Math.floor((H.z1 + 3 - meta.z0) / meta.cell), h - 1);
      for (let j = j0; j <= j1; j++) {
        const ja = Math.max(0, j - 1), jb = Math.min(h - 1, j + 1);
        for (let i = i0; i <= i1; i++) {
          if (amb[j * w + i] !== 1) continue;
          const ia = Math.max(0, i - 1), ib = Math.min(w - 1, i + 1);
          const c = top[j * w + i], gx = (top[j * w + ib] - top[j * w + ia]) / 2, gz = (top[jb * w + i] - top[ja * w + i]) / 2;
          let plane = 1;
          for (let dj = -1; dj <= 1 && plane; dj++) {
            const jj = Math.max(0, Math.min(h - 1, j + dj));
            for (let di = -1; di <= 1; di++) { if (Math.abs(top[jj * w + Math.max(0, Math.min(w - 1, i + di))] - (c + gx * di + gz * dj)) > 0.01) { plane = 0; break; } }
          }
          if (!plane) continue;
          // (the plane is this house's: the cell's middle is in it, or within the 2 m round it where its level goes on)
          const x = meta.x0 + (i + 0.5) * meta.cell, z = meta.z0 + (j + 0.5) * meta.cell;
          if (Math.abs(houses.levelAt(q, x, z) - c) < 0.01 && (houses._in(H, x, z) || houses._dist2(H, x, z) < 2.5 * 2.5)) amb[j * w + i] = 0;
        }
      }
    }
  }
  return data;
}

// ------------------------------------------------------------ the ground over bits: a window that follows her
// ?bitar=1 (bitar.js, docs/innerstad-motor.md): the world's ground lies on disk in bits of 64 m and `data` is a
// window of it, nx x nz bits from bit (bx, bz), the same window as the nav's (city.js BitNav, which moves it).
// The arrays, the texture and uTerrXf are the window's; a move slides what stays and reads the bits that come in.
// What is drawn outside the window reads the window's edge (the texture clamps), as it read the island's edge.
let bitsT = null;   // { store, bx, bz, nx, nz, half, tex, cover, curbTex }
const slide = (a, s) => { if (s > 0) a.copyWithin(0, s); else if (s < 0) a.copyWithin(-s, 0, a.length + s); };
function fillMark(sx, sz) {
  const B = bitsT, w = data.w, M = 64, g = B.store.groundOf(B.bx + sx, B.bz + sz);
  const base = data.base, top = data.top, half = B.half;
  for (let r = 0; r < M; r++) {
    const o = (sz * M + r) * w + sx * M, p = r * M;
    if (g) { base.set(g.base.subarray(p, p + M), o); top.set(g.top.subarray(p, p + M), o); B.cover.set(g.cover.subarray(p, p + M), o); half.set(g.half.subarray(2 * p, 2 * p + 2 * M), 2 * o); }
    else { base.fill(0, o, o + M); top.fill(0, o, o + M); B.cover.fill(0, o, o + M); half.fill(0, 2 * o, 2 * o + 2 * M); }
  }
  if (curb && B.curbTex) {
    const c = curb, N = 128, a = g ? g.curb : null;
    for (let r = 0; r < N; r++) {
      const o = (sz * N + r) * c.w + sx * N;
      if (a) c.v.set(a.subarray(r * N, r * N + N), o); else c.v.fill(0, o, o + N);
    }
  }
}
// (the kerb alone: its field is made after the ground's window, loadCurb)
function fillCurb(sx, sz) {
  const B = bitsT, c = curb, M = 128, a = B.store.curbBit(B.bx + sx, B.bz + sz);
  for (let r = 0; r < M; r++) {
    const o = (sz * M + r) * c.w + sx * M;
    if (a) c.v.set(a.subarray(r * M, r * M + M), o); else c.v.fill(0, o, o + M);
  }
}
// The light out of the ground (amb) of the bits a move brought in is made after the move, a bit a frame
// (terrainIdle), or at once where a tile's levels ask for it (_ambAt): the bits come in at the window's edge,
// 270 m and more from her, and a tile is made within 150 m.
function ambBit(key) {
  const B = bitsT;
  if (!B.ambPend.delete(key)) return;
  const sx = (key % 65536) - 32768 - B.bx, sz = Math.floor(key / 65536) - 32768 - B.bz;
  if (sx < 0 || sz < 0 || sx >= B.nx || sz >= B.nz) return;
  ambRect(sx * 64 - 1, sz * 64 - 1, sx * 64 + 65, sz * 64 + 65);
}
export function terrainIdle(n = 1) {
  const B = bitsT;
  if (!B || !B.ambPend.size) return;
  for (const key of B.ambPend) { ambBit(key); if (--n <= 0) break; }
}
function ambEnsure(i, j) {
  const B = bitsT;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const key = (B.bz + Math.floor((j + dj) / 64) + 32768) * 65536 + B.bx + Math.floor((i + di) / 64) + 32768;
    if (B.ambPend.has(key)) ambBit(key);
  }
}
// Where a read of the house channel can blend (as loadTerrain marks the whole island), for the window's cells
// [i0, i1) x [j0, j1): a region's own cells only (cover), the cells round them through the window's.
function ambRect(i0, j0, i1, j1) {
  if (!amb || !houses) return;
  const w = data.w, h = data.h, top = data.top, cov = bitsT.cover, cell = data.cell;
  i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(w, i1); j1 = Math.min(h, j1);
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const k = j * w + i;
      if (!cov[k]) { amb[k] = 0; continue; }
      const c = top[k];
      let on = 0;
      for (let dj = -1; dj <= 1 && !on; dj++) {
        const jj = Math.max(0, Math.min(h - 1, j + dj));
        for (let di = -1; di <= 1; di++) { if (Math.abs(top[jj * w + Math.max(0, Math.min(w - 1, i + di))] - c) > 0.01) { on = 1; break; } }
      }
      amb[k] = on;
    }
  }
  const cl = (v, hi) => Math.max(0, Math.min(hi, v));
  for (let q = 0; q < houses.houses.length; q++) {
    const H = houses.houses[q];
    if (!H.tilted) continue;
    const a0 = Math.max(i0, cl(Math.floor((H.x0 - 3 - data.x0) / cell), w - 1)), a1 = Math.min(i1 - 1, cl(Math.floor((H.x1 + 3 - data.x0) / cell), w - 1));
    const b0 = Math.max(j0, cl(Math.floor((H.z0 - 3 - data.z0) / cell), h - 1)), b1 = Math.min(j1 - 1, cl(Math.floor((H.z1 + 3 - data.z0) / cell), h - 1));
    for (let j = b0; j <= b1; j++) {
      const ja = Math.max(0, j - 1), jb = Math.min(h - 1, j + 1);
      for (let i = a0; i <= a1; i++) {
        if (amb[j * w + i] !== 1) continue;
        const ia = Math.max(0, i - 1), ib = Math.min(w - 1, i + 1);
        const c = top[j * w + i], gx = (top[j * w + ib] - top[j * w + ia]) / 2, gz = (top[jb * w + i] - top[ja * w + i]) / 2;
        let plane = 1;
        for (let dj = -1; dj <= 1 && plane; dj++) {
          const jj = Math.max(0, Math.min(h - 1, j + dj));
          for (let di = -1; di <= 1; di++) { if (Math.abs(top[jj * w + Math.max(0, Math.min(w - 1, i + di))] - (c + gx * di + gz * dj)) > 0.01) { plane = 0; break; } }
        }
        if (!plane) continue;
        const x = data.x0 + (i + 0.5) * cell, z = data.z0 + (j + 0.5) * cell;
        if (Math.abs(houses.levelAt(q, x, z) - c) < 0.01 && (houses._in(H, x, z) || houses._dist2(H, x, z) < 2.5 * 2.5)) amb[j * w + i] = 0;
      }
    }
  }
}
export async function loadTerrainBits(store, bx, bz, nx, nz) {
  resetTerrain();
  const regions = (store.index.regions || []).filter((r) => r.terrain);
  if (!regions.length) return null;
  const w = nx * 64, h = nz * 64, n = w * h;
  const half = new Uint16Array(2 * n);
  data = { x0: bx * 64, z0: bz * 64, cell: 1, w, h, base: new Float32Array(n), top: new Float32Array(n), max: 0, source: regions[0].terrain.source, bits: true };
  const tex = new THREE.DataTexture(half, w, h, THREE.RGFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  bitsT = { store, bx, bz, nx, nz, half, tex, cover: new Uint8Array(n), curbTex: null, ambPend: new Set() };
  for (let sz = 0; sz < nz; sz++) for (let sx = 0; sx < nx; sx++) fillMark(sx, sz);
  tex.needsUpdate = true;
  TERRAIN.uTerr.value = tex;
  TERRAIN.uTerrXf.value.set(data.x0, data.z0, 1 / w, 1 / h);
  // the houses' footprints and levels, of every region that has them (?lutning=0 is not read over bits)
  tiltOff = false;
  fixOff = new URLSearchParams(location.search).get('husniva') === '0';
  const mine = data;
  const metas = fixOff ? [] : await Promise.all((store.index.regions || []).filter((r) => r.houseLevels && r.base)
    .map((r) => fetch(r.base + 'terrain_houses.json').then((q) => (q.ok ? q.json() : null)).catch(() => null)));
  if (data !== mine) return data;   // another area's ground came in meanwhile
  const got = metas.filter((m) => m && m.houses);
  if (got.length) {
    houses = new HouseLevels(got.length === 1 ? got[0] : { ...got[0], houses: got.flatMap((m) => m.houses) }, { tilt: true });
    amb = new Uint8Array(n);
    ambRect(0, 0, w, h);
  }
  return data;
}
// The window moved to bit (bx, bz) (again: a pack came in late, every bit is read anew).
export function shiftTerrain(store, bx, bz, again = false) {
  const B = bitsT;
  if (!B || B.store !== store || !data) return;
  const dx = again ? 0 : bx - B.bx, dz = again ? 0 : bz - B.bz;
  if (!dx && !dz && !again) return;
  const nx = B.nx, nz = B.nz, w = data.w;
  const overlap = !again && Math.abs(dx) < nx && Math.abs(dz) < nz;
  if (overlap) {
    const s = (dz * w + dx) * 64;
    slide(data.base, s); slide(data.top, s); slide(B.cover, s); slide(B.half, 2 * s);
    if (amb) slide(amb, s);
    if (curb && B.curbTex) slide(curb.v, (dz * curb.w + dx) * 128);
  }
  B.bx = bx; B.bz = bz;
  data.x0 = bx * 64; data.z0 = bz * 64;
  if (curb && B.curbTex) { curb.x0 = data.x0; curb.z0 = data.z0; }
  const fresh = [];
  for (let sz = 0; sz < nz; sz++) for (let sx = 0; sx < nx; sx++) {
    const qx = sx + dx, qz = sz + dz;
    if (overlap && qx >= 0 && qz >= 0 && qx < nx && qz < nz) continue;
    fillMark(sx, sz);
    fresh.push(sx, sz);
  }
  // (a cell by a bit that came in has new cells round it: one cell more each way; after a step of the window
  // later, a bit a frame, else now)
  for (let q = 0; q < fresh.length; q += 2) {
    if (!amb) break;
    if (overlap) B.ambPend.add((bz + fresh[q + 1] + 32768) * 65536 + bx + fresh[q] + 32768);
    else ambRect(fresh[q] * 64 - 1, fresh[q + 1] * 64 - 1, fresh[q] * 64 + 65, fresh[q + 1] * 64 + 65);
  }
  B.tex.needsUpdate = true;
  TERRAIN.uTerrXf.value.set(data.x0, data.z0, 1 / w, 1 / data.h);
  if (curb && B.curbTex) { B.curbTex.needsUpdate = true; TERRAIN.uCurbXf.value.set(curb.x0, curb.z0, 1 / (curb.w * curb.cell), 1 / (curb.h * curb.cell)); }
}
// One slot read again (its pack came in late).
export function refillTerrain(store, sx, sz) {
  const B = bitsT;
  if (!B || B.store !== store || !data) return;
  fillMark(sx, sz);
  if (amb) B.ambPend.add((B.bz + sz + 32768) * 65536 + B.bx + sx + 32768);
  B.tex.needsUpdate = true;
  if (curb && B.curbTex) B.curbTex.needsUpdate = true;
}
// The kerbs' field over bits: the window's, out of the packs (meta and kerbH as loadCurb gets them).
function curbBits(meta, kerbH) {
  const B = bitsT, w = B.nx * 128, h = B.nz * 128;
  curb = { x0: data.x0, z0: data.z0, cell: 0.5, w, h, v: new Uint8Array(w * h), zero: meta.zero ?? 128, per: meta.per_m ?? 100, kh: kerbH };
  for (let sz = 0; sz < B.nz; sz++) for (let sx = 0; sx < B.nx; sx++) fillCurb(sx, sz);
  const tex = new THREE.DataTexture(curb.v, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  B.curbTex = tex;
  TERRAIN.uCurb.value = tex;
  TERRAIN.uCurbXf.value.set(curb.x0, curb.z0, 1 / (w * 0.5), 1 / (h * 0.5));
  TERRAIN.uCurbH.value = kerbH;
  return curb;
}

export const terrainData = () => data;

function bilinear(a, x, z) {
  if (!data) return 0;
  const fx = (x - data.x0) / data.cell - 0.5, fz = (z - data.z0) / data.cell - 0.5;
  const i0 = Math.max(0, Math.min(data.w - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(data.h - 1, Math.floor(fz)));
  const i1 = Math.min(data.w - 1, i0 + 1), j1 = Math.min(data.h - 1, j0 + 1);
  const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0));
  const w = data.w;
  const a0 = a[j0 * w + i0] * (1 - tx) + a[j0 * w + i1] * tx;
  const a1 = a[j1 * w + i0] * (1 - tx) + a[j1 * w + i1] * tx;
  return a0 * (1 - tz) + a1 * tz;
}
// The ground under (x, z).
export const groundAt = (x, z) => {
  const g = bilinear(data ? data.base : null, x, z);
  if (!flat) return g;
  const w = flatW(x, z);
  return w > 0 ? g + (flat.y - g) * w : g;
};

// The kerbs: meta is sidewalks.json's sdf with kerb_h. On the flat island
// (?backar=0) nothing is lifted, so the pavements are not either.
export async function loadCurb(base, meta, kerbH) {
  if (!data || !meta) return null;
  if (bitsT) return curbBits(meta, kerbH);   // over bits: the window's field out of the packs (above)
  // crossOrigin: a block's files may come from the world's own storage (versions.js), and a canvas that drew
  // another origin's image without it cannot be read
  const img = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = versioned(base + meta.file); });
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const rgba = g.getImageData(0, 0, img.width, img.height).data;
  const v = new Uint8Array(img.width * img.height);
  for (let i = 0; i < v.length; i++) v[i] = rgba[4 * i];
  const tex = new THREE.DataTexture(v, img.width, img.height, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  curb = { x0: meta.x0, z0: meta.z0, cell: meta.cell, w: img.width, h: img.height, v, zero: meta.zero ?? 128, per: meta.per_m ?? 100, kh: kerbH };
  TERRAIN.uCurb.value = tex;
  TERRAIN.uCurbXf.value.set(meta.x0, meta.z0, 1 / (img.width * meta.cell), 1 / (img.height * meta.cell));
  TERRAIN.uCurbH.value = kerbH;
  return curb;
}
// How far what walks at (x, z) is lifted by a kerb (0 off the pavements); y is the height over the ground of the
// point asked for (0: the feet, the game's own rule; the shader's rule for a vertex y m up).
export function curbAt(x, z, y = 0) {
  const c = curb;
  if (!c) return 0;
  const fx = (x - c.x0) / c.cell - 0.5, fz = (z - c.z0) / c.cell - 0.5;
  const i0 = Math.floor(fx), j0 = Math.floor(fz);
  if (i0 < 0 || j0 < 0 || i0 + 1 >= c.w || j0 + 1 >= c.h) return 0;
  const tx = fx - i0, tz = fz - j0, w = c.w, v = c.v;
  const a = (v[j0 * w + i0] * (1 - tx) + v[j0 * w + i0 + 1] * tx) * (1 - tz) + (v[(j0 + 1) * w + i0] * (1 - tx) + v[(j0 + 1) * w + i0 + 1] * tx) * tz;
  const W = TERRAIN.uCurbW.value, s = Math.max(0, Math.min(1, (y - W.z) / (W.w - W.z)));
  const cw = W.x + (W.y - W.x) * s * s * (3 - 2 * s);
  const sd = (a - c.zero) / c.per, k = Math.max(0, Math.min(1, (sd + cw) / (2 * cw)));
  return c.kh * k * k * (3 - 2 * k);
}
// What a vertex of a figure (anything that is not the city's) at flat height y is lifted by: the shader's rule.
export function figureLift(x, y, z) {
  if (!data) return 0;
  const g = bilinear(data.base, x, z) + curbAt(x, z, y);
  if (!flat) return g;
  const w = flatW(x, z);
  return w > 0 ? g + (flat.y - g) * w : g;
}
// What a piece standing at (ox, oz) is lifted by at (x, z): the shader's rule for what rides (R as RIDE_PERSON).
function rigidAt(ox, oz, x, z, R) {
  let g;
  if (R[2] > 0) {
    const L = R[2], xa = bilinear(data.base, ox + L, oz), xb = bilinear(data.base, ox - L, oz), za = bilinear(data.base, ox, oz + L), zb = bilinear(data.base, ox, oz - L);
    const gx = Math.max(-R[3], Math.min(R[3], (xa - xb) / (2 * L))), gz = Math.max(-R[3], Math.min(R[3], (za - zb) / (2 * L)));
    g = 0.25 * (xa + xb + za + zb) + gx * (x - ox) + gz * (z - oz);
  } else g = bilinear(data.base, ox, oz);
  g += curbAt(ox, oz, CURB_TOP);
  if (!flat) return g;
  const w = flatW(ox, oz);
  return w > 0 ? g + (flat.y - g) * w : g;
}
// What a vertex at (x, y, z) of a figure whose origin stands at (ox, oz) is lifted by (the shader's rule).
export function rideLift(ox, oz, x, y, z, R = RIDE_PERSON) {
  if (!data) return 0;
  const own = figureLift(x, y, z);
  if (rideOff) return own;
  const s = Math.max(0, Math.min(1, (y - R[0]) / (R[1] - R[0]))), k = s * s * (3 - 2 * s);
  return k > 0 ? own + (rigidAt(ox, oz, x, z, R) - own) * k : own;
}
export const ridePerson = () => RIDE_PERSON.slice();
// What a point (x, y, z) of a marked figure, or of a thing it holds, is lifted by: for what is put in a
// figure's hand by hand (the story's phone). A figure that is not marked: each point on its own ground.
export function rideLiftOf(root, x, y, z) {
  const R = !rideOff && root && root.userData.terrRide;
  if (!R) return figureLift(x, y, z);
  const e = root.matrixWorld.elements;
  return rideLift(e[12], e[14], x, y, z, R);
}
// What a city vertex at flat height y is lifted by (the shader's rule).
export function liftAt(x, y, z) {
  if (!data) return 0;
  const b = bilinear(data.base, x, z), t = bilinear(data.top, x, z);
  const k = Math.max(0, Math.min(1, (y - 0.15) / 3.35));
  return b + (t - b) * k * k * (3 - 2 * k);
}

// ------------------------------------------------------------ the houses' own levels
// The texture's house read near a party wall is a blend of two houses' levels (houselevels.js). These give a
// vertex the level of the house it is part of: the attribute aLiftFix, added to the texture's reads in the shader.
const _ambAt = (x, z) => {
  const i = Math.floor((x - data.x0) / data.cell), j = Math.floor((z - data.z0) / data.cell);
  if (bitsT && bitsT.ambPend.size) ambEnsure(i, j);
  return i >= 0 && j >= 0 && i < data.w && j < data.h && amb[j * data.w + i] === 1;
};

// A city mesh (a tile's): every vertex where the read blends gets its house's level. Which house: the one under
// a point a little way from the vertex towards the middle of a triangle it is part of and in behind that
// triangle's face, so a facade's corner vertex on the party wall falls in its own house and not the neighbour's.
// (IN metres in: a gable on the party wall itself lies on the line between the two footprints, and belongs to the
// house behind it.) Returns true when the mesh got the attribute.
//
// whole (the roofs): a roof hangs out over its footprint, over the neighbour's too, so the point under a vertex
// of its edge is in the wrong house. A roof's connected piece (one plane of it) rides as one instead: on the
// house under the piece's middle, when the piece's triangles near the party walls agree that it is theirs.
const IN = 0.25, WHOLE_AGREE = 0.7, WHOLE_REACH = 2.0;
// the tiles' materials whose meshes ride in whole pieces: the roofs, and the level cut through a house's rooms
export const WHOLE_PIECES = /^(roof|int_cut)/;
export function houseFix(mesh, whole = false) {
  const it = houseFixSteps(mesh, whole);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
// The same in steps: a generator that yields after every FIX_STEP units of work (a vertex or a triangle
// passed is one, a house looked up is FIX_PICK) and returns what houseFix returns, so the caller can spread
// one mesh over several frames (city.js _hillsAhead: one mesh in one go was 18 ms on an M3 Max and 72 to 75
// with the CPU slowed four times, scripts/husniva_tid.mjs). Nothing of the mesh is changed before the very
// end, where the attribute is set. Each loop is two: the inner one runs a share of the work with no yield
// in it, the outer one yields between the shares.
const FIX_STEP = 6000, FIX_PICK = 40;
export function* houseFixSteps(mesh, whole = false) {
  if (!data || !houses) return false;
  const g = mesh.geometry, pos = g.attributes.position;
  if (!pos || g.morphAttributes.position) return false;
  const n = pos.count, e = mesh.matrixWorld.elements;
  const W = new Float32Array(n * 3), need = new Uint8Array(n);
  let any = 0;
  for (let i = 0; i < n;) {
    for (const end = Math.min(n, i + FIX_STEP); i < end; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      W[3 * i] = wx; W[3 * i + 1] = wy; W[3 * i + 2] = wz;
      if (wy > 0.15 && _ambAt(wx, wz)) { need[i] = 1; any++; }
    }
    if (i < n) yield;
  }
  if (!any) return false;
  yield;
  const idx = g.index ? g.index.array : null;
  const nt = idx ? idx.length / 3 : n / 3;
  const fix = new Float32Array(2 * n);
  let set = 0;
  if (whole && idx) {
    // the connected pieces (vertices joined by triangles), each one's middle by area and its house
    const par = new Int32Array(n);
    for (let i = 0; i < n; i++) par[i] = i;
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (let t = 0; t < nt;) {
      for (const end = Math.min(nt, t + FIX_STEP); t < end; t++) {
        const a = find(idx[3 * t]), b = find(idx[3 * t + 1]);
        if (b !== a) par[b] = a;
        const c = find(idx[3 * t + 2]);
        if (c !== a) par[c] = a;
      }
      yield;
    }
    const S = new Float64Array(3 * n);              // per root: area, x * area, z * area
    const house = new Int32Array(n).fill(-2);       // per root: its house (-2 not asked yet, -1 none)
    const votes = new Int32Array(2 * n);            // per root: triangles near a party wall, and those in its house
    for (let t = 0; t < nt;) {
      for (const end = Math.min(nt, t + FIX_STEP); t < end; t++) {
        const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2], r = 3 * find(a);
        const ux = W[3 * b] - W[3 * a], uy = W[3 * b + 1] - W[3 * a + 1], uz = W[3 * b + 2] - W[3 * a + 2], vx = W[3 * c] - W[3 * a], vy = W[3 * c + 1] - W[3 * a + 1], vz = W[3 * c + 2] - W[3 * a + 2];
        const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        S[r] += ar; S[r + 1] += ar * (W[3 * a] + W[3 * b] + W[3 * c]) / 3; S[r + 2] += ar * (W[3 * a + 2] + W[3 * b + 2] + W[3 * c + 2]) / 3;
      }
      yield;
    }
    for (let t = 0; t < nt;) {
      for (let work = 0; t < nt && work < FIX_STEP; t++, work++) {
        const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2];
        if (need[a] !== 1 && need[b] !== 1 && need[c] !== 1) continue;
        const r = find(a);
        if (house[r] === -2) { house[r] = S[3 * r] > 0 ? houses.pick(S[3 * r + 1] / S[3 * r], S[3 * r + 2] / S[3 * r], 1) : -1; work += FIX_PICK; }
        votes[2 * r]++;
        if (house[r] >= 0) { work += FIX_PICK; if (houses.pick((W[3 * a] + W[3 * b] + W[3 * c]) / 3, (W[3 * a + 2] + W[3 * b + 2] + W[3 * c + 2]) / 3, 1) === house[r]) votes[2 * r + 1]++; }
      }
      yield;
    }
    for (let i = 0; i < n;) {
      for (let work = 0; i < n && work < FIX_STEP; i++, work++) {
        if (need[i] !== 1) continue;
        const r = find(i), k = house[r];
        if (k < 0 || votes[2 * r + 1] < WHOLE_AGREE * votes[2 * r]) continue;   // not one house's piece: vertex by vertex below
        const x = W[3 * i], z = W[3 * i + 2], h = houses.houses[k];
        work += FIX_PICK;
        if (!houses._in(h, x, z) && houses._dist2(h, x, z) > WHOLE_REACH * WHOLE_REACH) continue;
        need[i] = 2;
        const f = houses.fix(k, bilinear(data.top, x, z), x, z);
        if (f !== 0) { fix[2 * i + 1] = f; set++; }
      }
      yield;
    }
  }
  for (let t = 0; t < nt;) {
    for (let work = 0; t < nt && work < FIX_STEP; t++, work++) {
      const a = idx ? idx[3 * t] : 3 * t, b = idx ? idx[3 * t + 1] : 3 * t + 1, c = idx ? idx[3 * t + 2] : 3 * t + 2;
      if (need[a] !== 1 && need[b] !== 1 && need[c] !== 1) continue;
      const ax = W[3 * a], ay = W[3 * a + 1], az = W[3 * a + 2], bx = W[3 * b], by = W[3 * b + 1], bz = W[3 * b + 2], cx = W[3 * c], cy = W[3 * c + 1], cz = W[3 * c + 2];
      // the face's normal, flat on the ground (a roof's or a floor's has none: the point stays over the vertex)
      let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const nl = Math.hypot(nx, nz), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (nl > 0.3 * Math.abs(ny) && nl > 0) { nx /= nl; nz /= nl; } else { nx = 0; nz = 0; }
      const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3;
      for (const v of [a, b, c]) {
        if (need[v] !== 1) continue;
        need[v] = 2;
        const x = W[3 * v], z = W[3 * v + 2];
        let dx = mx - x, dz = mz - z;
        const dl = Math.hypot(dx, dz);
        if (dl > 0.15) { dx *= 0.15 / dl; dz *= 0.15 / dl; }
        const f = houses.fix(houses.pick(x + dx - nx * IN, z + dz - nz * IN, 1), bilinear(data.top, x, z), x, z);
        work += FIX_PICK;
        if (f !== 0) { fix[2 * v + 1] = f; set++; }
      }
    }
    yield;
  }
  if (!set) return false;
  g.setAttribute('aLiftFix', new THREE.BufferAttribute(fix, 2));
  // (how far a vertex is moved off the texture's read: liftBounds grows the mesh's sphere by it)
  let far = 0;
  for (let i = 1; i < fix.length; i += 2) { const a = Math.abs(fix[i]); if (a > far) far = a; }
  g.userData.liftFix = far;
  return true;
}

// A thing on a wall (a sign, a flower box, a lantern, a drainpipe) rides as one piece: the level it hangs by is
// its house's where it hangs (a tilted house's level there: the thing itself stays level on the sheared wall),
// found behind it along the wall's outward normal (nx, nz), or off the houses the texture's read at its own
// middle. null on the flat island.
export function topRef(x, z, nx = 0, nz = 0) {
  if (!data) return null;
  const tex = bilinear(data.top, x, z);
  if (houses) {
    const k = houses.behind(x, z, nx, nz);
    if (k >= 0 && houses.blended(k, tex)) return houses.levelAt(k, x, z);
  }
  return tex;
}
// aLiftFix.y for a vertex at (x, z) of a thing that hangs by `ref` (topRef).
export const topFix = (ref, x, z) => (ref == null || !data || fixOff ? 0 : ref - bilinear(data.top, x, z));
// aLiftFix.x for a vertex at (x, z) of a thing whose foot is the ground at (ax, az): all of it rides on that.
export const groundFix = (ax, az, x, z) => (data && !fixOff ? bilinear(data.base, ax, az) - bilinear(data.base, x, z) : 0);
// The texture's house read at (x, z): what a thing off the houses (a sign on a pole) hangs by.
export const topAt = (x, z) => (data ? bilinear(data.top, x, z) : null);
export const houseLevels = () => houses;

// ------------------------------------------------------------ one vertex format for aLiftFix
// A geometry without aLiftFix reads the constant 0. To the graphics pipeline a constant and an array are two vertex
// formats, so every program of a city material was drawn in two pipelines, one for the meshes with a fix and one
// for those without, and the ordinary frame stood at 91 to 94 of the 94 it holds (docs/kod.md, Gränsen för
// pipelines). A city geometry without a fix of its own therefore reads its zeros from an array too: one array that
// they all share (ZERO_FIX_N vertices of 8 bytes, 2 MB once; zeros of their own on every one of them would be 4 to
// 10 MB in Gamla stan), and a geometry with more vertices than that gets zeros of its own.
// ?nollor=0 leaves them without the array, as before (the picture is the same either way).
const ZERO_FIX_N = 1 << 18;
const zeroOff = typeof location !== 'undefined' && new URLSearchParams(location.search).get('nollor') === '0';
let zeroFix = null;
// (uploads: how many times the shared zeros went to the graphics card; more than once and something freed them)
export const fixStats = { shared: 0, own: 0, uploads: 0 };
// The shared zeros are not the geometry's own: taken off it when it is disposed, before three.js frees the
// geometry's buffers (this listener is added before the geometry is first drawn, so it runs before three.js's).
function dropZeroFix(e) {
  const g = e.target;
  g.removeEventListener('dispose', dropZeroFix);
  if (g.attributes.aLiftFix === zeroFix) { g.deleteAttribute('aLiftFix'); fixStats.shared--; }
}
// A geometry drawn with a city material: zeros for aLiftFix when it has no fix of its own. Call it before the
// geometry is first drawn. True when it got them.
export function evenFix(g) {
  if (!data || zeroOff || !g || !g.attributes.position || g.attributes.aLiftFix) return false;
  const n = g.attributes.position.count;
  if (n > ZERO_FIX_N) { g.setAttribute('aLiftFix', new THREE.BufferAttribute(new Float32Array(2 * n), 2)); fixStats.own++; return true; }
  if (!zeroFix) { zeroFix = new THREE.BufferAttribute(new Float32Array(2 * ZERO_FIX_N), 2); zeroFix.onUpload(() => { fixStats.uploads++; }); }
  g.setAttribute('aLiftFix', zeroFix);
  g.addEventListener('dispose', dropZeroFix);
  fixStats.shared++;
  return true;
}

// ------------------------------------------------------------ render time
// Lift the camera by `by` (the ground under her, smoothed) and every light by
// the ground under it; unlift() puts them back so the game's logic keeps the
// flat positions. Three culls an object by its flat bounds, which on a hill
// lie under the lifted camera's view (the floodlight by Storkyrkan vanished,
// 2026-10-31): every object outside the city's tiles is tested here with its
// bounds lifted, and one in view is drawn without three's own test.
// A plain mesh under a marked figure (the blaster in her hand, a vehicle's wheel) or held by one (rideWith) has
// its own origin, and the shader lifts it by the ground there: its world matrix is moved here by the difference
// to the figure's lift where it stands, so it stays in the hand, and unlift() puts it back.
const saved = [], unculled = [], moved = [];
const armCtx = new WeakMap();
let frameNo = 0;
function rideCtx(root, R) {
  let c = armCtx.get(root);
  if (!c) { c = { x: 0, z: 0, R, n: -1 }; armCtx.set(root, c); }
  if (c.n !== frameNo) { const e = root.matrixWorld.elements; c.x = e[12]; c.z = e[14]; c.R = R; c.n = frameNo; }
  return c;
}
const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sphere = new THREE.Sphere();
function cullLifted(o, fig) {
  if (!o.visible || o.userData.terrSkip) return;
  if (!rideOff) {
    const u = o.userData;
    if (u.terrRide) fig = rideCtx(o, u.terrRide);
    else if (u.terrRideOf) fig = u.terrRideOf.userData.terrRide ? rideCtx(u.terrRideOf, u.terrRideOf.userData.terrRide) : null;
    if (fig && o.isMesh && !o.isSkinnedMesh && o.material) {
      const W = wholeOf(fig.R);
      const m = o.material;
      if (Array.isArray(m)) for (let i = 0; i < m.length; i++) { if (!m[i].userData.terrRide) setRide(m[i], o, W); } else if (!m.userData.terrRide) setRide(m, o, W);
      // (the figure's lift at the thing's own height: one held under the knees follows the ground as the shins do)
      const e = o.matrixWorld.elements, d = rideLift(fig.x, fig.z, e[12], e[13], e[14], fig.R) - rigidAt(e[12], e[14], e[12], e[14], (Array.isArray(m) ? m[0] : m).userData.terrRide || W);
      if (d !== 0) { e[13] += d; moved.push(o, d); }
    }
  }
  if (o.isLight && !o.isHemisphereLight && !o.isAmbientLight) {
    const d = o.isDirectionalLight ? saved[0][1] : groundAt(o.position.x, o.position.z);
    o.position.y += d;
    saved.push([o, d]);
    if (o.target && o.target.parent == null) { o.target.position.y += d; o.target.updateMatrixWorld(); saved.push([o.target, d]); }
    o.updateMatrixWorld();
  } else if (o.frustumCulled && o.geometry) {
    // the sphere three's Frustum.intersectsObject would use
    if (o.boundingSphere !== undefined) { if (o.boundingSphere === null) o.computeBoundingSphere(); _sphere.copy(o.boundingSphere); }
    else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); _sphere.copy(o.geometry.boundingSphere); }
    _sphere.applyMatrix4(o.matrixWorld);
    _sphere.center.y += groundAt(_sphere.center.x, _sphere.center.z);
    if (_frustum.intersectsSphere(_sphere)) { o.frustumCulled = false; unculled.push(o); }
  }
  const c = o.children;
  for (let i = 0; i < c.length; i++) cullLifted(c[i], fig);
}
// The scene's matrices as scene.updateMatrixWorld() makes them, but past what stands still:
// - a city tile (city.js marks its root matrixWorldAutoUpdate false once its matrices are made, "static").
//   Three 0.172 walks such a subtree all the same and, since the tile's groups compose their matrices
//   every frame, multiplies every mesh's world matrix again: the tiles were 3 800 of the scene's 9 500
//   objects and a third of the walk's time at Stortorget (162 of 527 µs unthrottled, 2026-12-12);
// - a hidden subtree whose owner has marked it userData.restHidden: nothing reads its matrices while it
//   is hidden (the crowd's people beyond their drawing distance, 68 bones each, the quests' sets far
//   off, the hero not chosen: another 120 µs). One passed by while its parent moved is marked, so its
//   matrices are made the frame it is shown again; one that moves itself marks itself (updateMatrix).
// Classes with their own updateMatrixWorld (cameras, skinned meshes) keep it.
const _umw = THREE.Object3D.prototype.updateMatrixWorld;
function worldMatrices(o, force) {
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate === true) {
      if (o.parent === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const c = o.children;
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch.matrixWorldAutoUpdate === false) continue;   // (also under a moved parent: the scene and the level's group compose every frame, which is all "moved" means here)
    if (!ch.visible && ch.userData.restHidden) { if (force) ch.matrixWorldNeedsUpdate = true; continue; }
    if (ch.updateMatrixWorld === _umw) worldMatrices(ch, force); else ch.updateMatrixWorld(force);
  }
}
// (true when it made the scene's matrices: game/render.js then keeps the draws from making them again)
export function lift(scene, camera, by) {
  saved.length = 0;
  unculled.length = 0;
  moved.length = 0;
  frameNo++;
  if (!data) return false;
  camera.position.y += by;
  camera.updateMatrixWorld();
  saved.push([camera, by]);
  worldMatrices(scene, false);
  _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  cullLifted(scene, null);
  return true;
}
export function unlift() {
  for (const [o, d] of saved) { o.position.y -= d; o.updateMatrixWorld(); }
  for (const o of unculled) o.frustumCulled = true;
  for (let i = 0; i < moved.length; i += 2) moved[i].matrixWorld.elements[13] -= moved[i + 1];
  saved.length = 0;
  unculled.length = 0;
  moved.length = 0;
}

// ------------------------------------------------------------ city geometry
// A city mesh's long triangles split until no edge is over `max` metres in
// the world (a 50 m street triangle cannot follow a hill, and a facade needs
// a vertex at the 3.5 m where the blend ends). Edges are cut at their
// midpoints only, so two triangles sharing an edge cut it at the same points.
export function subdivideLong(mesh, max = 2.0) {
  const it = subdivideSteps(mesh, max);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
// The same in steps: a generator that yields every few thousand elements of
// work and returns what subdivideLong returns, so the caller can spread one
// mesh over several frames (a large street mesh took 40 ms in one go:
// city.js _hillsAhead, scripts/ryck.mjs). The mesh's geometry is replaced
// only at the very end.
const SPLIT_STEP = 6000;
export function* subdivideSteps(mesh, max = 2.0) {
  const g = mesh.geometry, pos = g.attributes.position;
  // (the city's meshes carry one material each, one per glTF primitive)
  if (g.groups.length > 1 || g.morphAttributes.position) return false;
  const e = mesh.matrixWorld.elements;
  const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
  const idx = g.index ? g.index.array : null;
  const nt = idx ? idx.length / 3 : pos.count / 3;
  const m2 = max * max;
  // positions in metres, as floats (the tiles are quantised)
  const n0 = pos.count;
  let P = new Float32Array(n0 * 3);
  for (let i = 0; i < n0; i++) { P[3 * i] = pos.getX(i) * sx; P[3 * i + 1] = pos.getY(i) * sy; P[3 * i + 2] = pos.getZ(i) * sz; if ((i & 2047) === 2047) yield; }
  const d2 = (a, b) => { const x = P[3 * a] - P[3 * b], y = P[3 * a + 1] - P[3 * b + 1], z = P[3 * a + 2] - P[3 * b + 2]; return x * x + y * y + z * z; };
  let any = false;
  for (let t = 0; t < nt && !any; t++) {
    const a = idx ? idx[3 * t] : 3 * t, b = idx ? idx[3 * t + 1] : 3 * t + 1, c = idx ? idx[3 * t + 2] : 3 * t + 2;
    if (d2(a, b) > m2 || d2(b, c) > m2 || d2(c, a) > m2) any = true;
    if ((t & 4095) === 4095) yield;
  }
  if (!any) return false;
  // every attribute as plain floats in growable typed arrays
  const names = Object.keys(g.attributes);
  const comps = names.map((n) => g.attributes[n].itemSize);
  let cap = n0 * 2 + 64;
  let cols = [];
  for (let q = 0; q < names.length; q++) {
    const a = g.attributes[names[q]], k = comps[q], out = new Float32Array(cap * k);
    for (let i = 0; i < n0; i++) { for (let j = 0; j < k; j++) out[i * k + j] = a.getComponent(i, j); if ((i & 1023) === 1023) yield; }
    cols.push(out);
  }
  { const np = new Float32Array(cap * 3); np.set(P); P = np; }
  const grow = () => {
    cap *= 2;
    cols = cols.map((c) => { const o = new Float32Array(cap * (c.length / (cap / 2))); o.set(c); return o; });
    const np = new Float32Array(cap * 3); np.set(P); P = np;
  };
  let count = n0;
  const mid = new Map();
  const midpoint = (i, j) => {
    const key = i < j ? i * 67108864 + j : j * 67108864 + i;
    let r = mid.get(key);
    if (r === undefined) {
      if (count >= cap) grow();
      r = count++;
      for (let q = 0; q < cols.length; q++) { const c = cols[q], k = comps[q]; for (let j2 = 0; j2 < k; j2++) c[r * k + j2] = (c[i * k + j2] + c[j * k + j2]) / 2; }
      for (let j2 = 0; j2 < 3; j2++) P[3 * r + j2] = (P[3 * i + j2] + P[3 * j + j2]) / 2;
      mid.set(key, r);
    }
    return r;
  };
  let out = new Uint32Array(Math.max(64, nt * 3 * 2)), on = 0;
  const push = (a, b, c) => { if (on + 3 > out.length) { const o = new Uint32Array(out.length * 2); o.set(out); out = o; } out[on++] = a; out[on++] = b; out[on++] = c; };
  const split = (a, b, c, depth) => {
    const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a);
    const L = Math.max(ab, bc, ca);
    if (L <= m2 || depth > 12) { push(a, b, c); return; }
    if (L === ab) { const d = midpoint(a, b); split(a, d, c, depth + 1); split(d, b, c, depth + 1); }
    else if (L === bc) { const d = midpoint(b, c); split(a, b, d, depth + 1); split(a, d, c, depth + 1); }
    else { const d = midpoint(c, a); split(a, b, d, depth + 1); split(d, b, c, depth + 1); }
  };
  // (a step every 256 triangles passed and every SPLIT_STEP indices made: a wall of a few hundred
  // triangles becomes a hundred thousand vertices, 6 ms between two steps by the triangles alone)
  let made = 0;
  for (let t = 0; t < nt; t++) {
    split(idx ? idx[3 * t] : 3 * t, idx ? idx[3 * t + 1] : 3 * t + 1, idx ? idx[3 * t + 2] : 3 * t + 2, 0);
    if ((t & 255) === 255 || on - made >= SPLIT_STEP) { made = on; yield; }
  }
  yield;
  const ng = new THREE.BufferGeometry();
  for (let q = 0; q < names.length; q++) { ng.setAttribute(names[q], new THREE.BufferAttribute(cols[q].slice(0, count * comps[q]), comps[q])); yield; }
  ng.setIndex(new THREE.BufferAttribute(count > 65535 ? out.slice(0, on) : new Uint16Array(out.subarray(0, on)), 1));
  ng.userData = g.userData;
  // the split adds midpoints only: the box is the same (the sphere is made again in liftBounds)
  if (g.boundingBox) ng.boundingBox = g.boundingBox.clone();
  mesh.geometry = ng;
  g.dispose();
  return true;
}
// The city mesh's bounding sphere moved up by the lift at its centre and
// grown by how much the lift varies over it, so frustum culling holds with
// the lifted picture.
export function liftBounds(mesh) {
  if (!data) return;
  const g = mesh.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const s = g.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
  const r = s.radius, cx = s.center.x, cz = s.center.z;
  let lo = Infinity, hi = -Infinity;
  for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [0.7 * r, 0.7 * r], [-0.7 * r, 0.7 * r], [0.7 * r, -0.7 * r], [-0.7 * r, -0.7 * r]]) {
    for (const v of [groundAt(cx + dx, cz + dz), bilinear(data.top, cx + dx, cz + dz)]) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  // back into the mesh's own frame (the tiles' nodes carry the quantisation scale)
  const inv = mesh.matrixWorld.clone().invert();
  const c = s.center.clone(); c.y += (lo + hi) / 2;
  c.applyMatrix4(inv);
  const e = mesh.matrixWorld.elements;
  const scale = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
  g.boundingSphere.center.copy(c);
  g.boundingSphere.radius = (r + (hi - lo) / 2 + 0.5 + ((g.userData && g.userData.liftFix) || 0)) / scale;
}
