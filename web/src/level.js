// The level: Blender GLB when the level part has delivered it, otherwise
// house walls extruded from the level file as plain slabs.
//
// web/public/assets/level/manifest.json (written by blender/level_slice.py)
// is read as it is written there, every key optional:
//   glb                          file name of the level GLB
//   variants.<v>.default_lighting   lighting per facade ('sol')
//   lighting.<l>.sun             direction_to_sun (three.js frame), color, intensity
//   lighting.<l>.toneMappingExposure
//   lightmaps.maps[]             {mesh, lighting, variant|null, file} EXR, TEXCOORD_1,
//                                rows bottom-up (flipped through the uv transform)
//   lightmaps.albedo_scale       intensity = PI * albedo_scale[material base name]
//   materials.envmap             material base names that get the envMap
//   fog                          color_sol, near, far
//   credits[]
// Facade variants: a node with userData.variant 'puts' | 'foto' (glTF
// extras) is shown only in that facade. Lightmapped surfaces get no
// realtime light (direct lights and hemisphere are cut in their shader).
//
// Interiors (docs/slice-interiorer.md): vasterlanggatan.json `interiors`
// lists the enterable ground floors; their rooms are the GLB node
// 'interiors' and the cut wall tops 'int_caps'. level.interiorAt(x, z)
// gives the interior at a point (null outside), level.setInside(it|null)
// cuts that house away so the camera above and behind sees in: everything
// inside its footprint above the ceiling (upper storeys, roof) and the
// street-side wall band (facade, its signs and the room's own front wall)
// is discarded in the shader, with a dither fade when level.update(dt) is
// called every frame (otherwise at once).

import { WORLD_REGION } from './region.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Nav } from './nav.js';
import { mulberry32, pointInFlat } from './util.js';
import { terrainize } from './terrain.js';
import { WINDOW_GLSL, WEATHER_GLSL, ROOM_GAIN } from './look.js';

const BASE = '/assets/level/';

// Shared uniforms for the screen-space dither hole around the hero.
export const holeUniforms = {
  uHoleCenter: { value: new THREE.Vector2(-9999, -9999) },
  uHoleRadius: { value: new THREE.Vector2(1, 1) },
  uHeroDepth: { value: 0 },
  uHoleOn: { value: 1 },
};

// Shared uniforms for the cutaway of the house the hero is in (setInside).
const CUT_MAX = 32, FRONT_MAX = 8;
// A street facade of the cut house is cut only while the camera is outside
// it or at most this far inside its band (m). The shader uses the camera
// it draws with; isCutAway uses level.cutCam (main.js sets it to the
// camera's position) unless asked for every facade (cutSkip, at the cut's
// start).
const CUT_CAM_IN = 0.6;
// The open door leaves (their column below) are cut only while the camera
// is less than this far into the room past the wall: they reach 1.2 m in,
// and the camera's push keeps 0.35 m off them, so they come back behind it
// (at the band's 0.75 one stood 0.11 m from the camera as she turned back
// to the door, kamera.mjs 'dörr kryp-in').
const DOOR_CAM_IN = 1.6;
export const cutUniforms = {
  uCutOn: { value: 0 },
  uCutN: { value: 0 },
  uCutPoly: { value: Array.from({ length: CUT_MAX }, () => new THREE.Vector2()) },
  uCutY: { value: 3.05 },
  uFrontN: { value: 0 },
  uFront: { value: Array.from({ length: FRONT_MAX }, () => new THREE.Vector4()) },
  uWallT: { value: 0.5 },
  uDoorN: { value: 0 },
  uDoor: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uDoorIn: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) },
};

// The cut's polygon, fronts and doors reach the shader as one 48 x 1 float
// texture, not as uniform arrays: three uploads a material's uniform arrays
// (flattened and compared) on every material switch, and the island draws
// hundreds of materials per frame (about 6 % of the frame's wall time in the
// performance judge's profile, 2026-10-30). Texels: 0..31 the polygon (xy),
// 32..39 the fronts (xyzw), 40..43 the doors (xyzw), 44..47 their inward (xy).
// Writers of the arrays above call syncCutTex() after changing them.
const CUT_TEXELS = 48;
const cutData = new Float32Array(CUT_TEXELS * 4);
const cutTex = new THREE.DataTexture(cutData, CUT_TEXELS, 1, THREE.RGBAFormat, THREE.FloatType);
cutTex.minFilter = cutTex.magFilter = THREE.NearestFilter;
cutTex.generateMipmaps = false;
cutTex.needsUpdate = true;
export function syncCutTex() {
  const U = cutUniforms;
  for (let i = 0; i < CUT_MAX; i++) { const v = U.uCutPoly.value[i]; cutData[i * 4] = v.x; cutData[i * 4 + 1] = v.y; }
  for (let k = 0; k < FRONT_MAX; k++) U.uFront.value[k].toArray(cutData, (32 + k) * 4);
  for (let k = 0; k < 4; k++) { U.uDoor.value[k].toArray(cutData, (40 + k) * 4); const d = U.uDoorIn.value[k]; cutData[(44 + k) * 4] = d.x; cutData[(44 + k) * 4 + 1] = d.y; }
  cutTex.needsUpdate = true;
}
const shaderCut = {
  uCutOn: cutUniforms.uCutOn, uCutN: cutUniforms.uCutN, uCutY: cutUniforms.uCutY, uFrontN: cutUniforms.uFrontN,
  uWallT: cutUniforms.uWallT, uDoorN: cutUniforms.uDoorN, uCutTex: { value: cutTex },
};

// Fragments of house geometry above 0.25 m that are nearer the camera than
// the hero and inside an ellipse around the hero on screen are discarded
// with a 4x4 Bayer pattern, so walls between camera and hero open up.
// A streamed tile and its silhouette block cross-fade with the same Bayer
// pattern (city.js, no fog since 2026-11-22): a tile's materials keep the
// fragments under uTileFade, the silhouette's (uFadeInv 1) the rest.
// Defaults: everything drawn. Per material: mat.tileFade / mat.fadeInv
// ({ value }), set before the first compile; plain properties, not userData,
// which material.clone() copies as a JSON snapshot (a clone then held a
// frozen 0 and the tile's walls never came in).
const FADE_ONE = { value: 1 }, FADE_OFF = { value: 0 };
export function addDitherHole(mat) {
  // The mark sits on the hook itself: a clone of a patched material copies
  // userData but not onBeforeCompile, and must be patched again (a lightmap
  // clone of a glTF material shared with an unlit mesh was left without the
  // hole, and the cutaway, before 2026-10-29).
  if (mat.onBeforeCompile && mat.onBeforeCompile.__dither) return;
  mat.userData.dither = true;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey().slice(0, 40) : '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, holeUniforms, shaderCut);
    sh.uniforms.uTileFade = mat.tileFade || FADE_ONE;
    sh.uniforms.uFadeInv = mat.fadeInv || FADE_OFF;
    // aged plaster, stone and setts (look.js), in the albedo after the
    // house colour
    const wk = mat.userData.weather;
    if (wk !== undefined) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + WEATHER_GLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = lkWeather(${wk | 0}, diffuseColor.rgb, vDWorld);`);
    }
    if (mat.userData.bakedOnly) {
      // All light comes from the lightmap: skip direct lights, ambient and
      // hemisphere; lights_fragment_maps then adds the lightmap irradiance.
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>',
        '#undef RE_Direct\n#include <lights_fragment_begin>\n#if defined( RE_IndirectDiffuse )\nirradiance = vec3( 0.0 );\n#endif');
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDWorld;\nvarying float vDView;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvDWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDView = -mvPosition.z;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vDWorld;
varying float vDView;
uniform vec2 uHoleCenter;
uniform vec2 uHoleRadius;
uniform float uHeroDepth;
uniform float uHoleOn;
uniform float uTileFade;
uniform float uFadeInv;
uniform float uCutOn;
uniform int uCutN;
uniform float uCutY;
uniform int uFrontN;
uniform float uWallT;
uniform int uDoorN;
uniform highp sampler2D uCutTex;
vec4 dCutT(int i) { return texelFetch(uCutTex, ivec2(i, 0), 0); }
// The house being cut away: above the ceiling inside its footprint, or in
// the band along its street facades (inward through the wall and the
// room's front wall, outward to the facade's signs above head height).
bool dInCut(vec2 p) {
  bool inside = false;
  for (int i = 0; i < ${CUT_MAX}; i++) {
    if (i >= uCutN) break;
    vec2 a = dCutT(i).xy, b = dCutT(i == 0 ? uCutN - 1 : i - 1).xy;
    if (((a.y > p.y) != (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) inside = !inside;
  }
  return inside;
}
bool dCut(vec3 w) {
  if (w.y > uCutY && dInCut(w.xz)) return true;
  if (w.y < 0.035) return false;
  for (int k = 0; k < ${FRONT_MAX}; k++) {
    if (k >= uFrontN) break;
    vec4 fk = dCutT(32 + k);
    vec2 a = fk.xy, e = fk.zw - a;
    float L = length(e);
    vec2 t = e / max(L, 1e-4);
    vec2 q = w.xz - a;
    float u = dot(q, t), d = dot(q, vec2(t.y, -t.x));
    if (u < 0.0 || u > L) continue;
    // (only a facade the camera is outside of or near: with the camera
    // deep in the house a back facade stays, else a room with streets on
    // every side, Krans, was an open floor in the alley; judge 2026-10-31)
    if (dot(cameraPosition.xz - a, vec2(t.y, -t.x)) > uWallT + 0.15 + ${CUT_CAM_IN.toFixed(2)}) continue;
    if (d > -0.25 && d < uWallT + 0.15) return true;
    if (d > -1.4 && d <= -0.25 && w.y > 2.0) return true;
  }
  // the open door leaves: a column through each doorway, from the reveal
  // 1.2 m into the room and up to the lintel (they stood free in the
  // opening, with the wall above them cut, and hid her), only while the
  // camera is outside the door or less than DOOR_CAM_IN into the room:
  // from deep in the room it took the reveals and the lintel. 0.16 m past
  // the jambs: at 0.1 the far edge of each leaf, swung to 100 degrees, stood
  // as a thin line from floor to lintel (Kim 2026-11-21)
  for (int k = 0; k < 4; k++) {
    if (k >= uDoorN) break;
    vec4 dk = dCutT(40 + k);
    vec2 a = dk.xy, e = dk.zw - a;
    float L = length(e);
    vec2 q = w.xz - a;
    vec2 dIn = dCutT(44 + k).xy;
    if (dot(cameraPosition.xz - a, dIn) > uWallT + ${DOOR_CAM_IN.toFixed(2)}) continue;
    float u = dot(q, e / max(L, 1e-4)), d = dot(q, dIn);
    if (u > -0.16 && u < L + 0.16 && d > -0.3 && d < uWallT + 1.2 && w.y < 2.5) return true;
  }
  return false;
}
float dBayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0;
}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uTileFade < 0.999 || uFadeInv > 0.5) { if ((dBayer4(gl_FragCoord.xy + 3.0) < uTileFade) == (uFadeInv > 0.5)) discard; }
if (uHoleOn > 0.5 && vDWorld.y > 0.25 && vDView < uHeroDepth - 0.6) {
  vec2 hd = (gl_FragCoord.xy - uHoleCenter) / uHoleRadius;
  float hr = length(hd);
  float keep = smoothstep(0.65, 1.0, hr);
  if (keep < dBayer4(gl_FragCoord.xy)) discard;
}
if (uCutOn > 0.004 && dBayer4(gl_FragCoord.xy + 2.0) < uCutOn && dCut(vDWorld)) discard;`
    + (mat.userData.nearFade ? `
// in the house being cut away, the lampshades and their cords (nothing else
// of the rooms is above the 2.33 m picture tops) between the camera and her,
// or just past her, fade: under the ceiling the camera is at their height
// and one filled the picture over her head (Kim 2026-11-21)
if (uCutOn > 0.5 && vDWorld.y > 2.36 && vDWorld.y < uCutY && dInCut(vDWorld.xz)) {
  float fEnd = max(1.2, uHeroDepth + 0.6);
  if (smoothstep(fEnd - 0.6, fEnd, vDView) < dBayer4(gl_FragCoord.xy + 1.0)) discard;
}` : ''));
  };
  mat.onBeforeCompile.__dither = true;
  mat.customProgramCacheKey = () => 'dither-' + prevKey + (mat.userData.bakedOnly ? 'b' : '') + (mat.userData.nearFade ? 'n' : '') + (mat.userData.weather !== undefined ? 'w' + mat.userData.weather : '') + mat.type;
  mat.needsUpdate = true;
  terrainize(mat);   // the hills (terrain.js)
}


// The rooms' ceilings (Kim 2026-11-21, "fixa sånt här seethru"). The Blender
// bake has them (int_ceiling) but leaves them out of the GLB: it was made
// for a camera above the cut house. The camera now stays under the ceiling
// inside it (main.js), and without one the room stood open to the sky, with
// the houses across the street over its walls and the lampshades hanging
// from nothing. One mesh for the given interiors, at their ceiling height,
// facing down only (from above, as with ?kamera=gammal, it is not drawn),
// darker towards the walls, unlit like the rest of the room. Not part of
// the cutaway (it sits under uCutY) and not in the camera's proxy (the
// camera keeps 0.35 m under it there already).
const CEIL_COL = new THREE.Color(0.16, 0.125, 0.088);
export function buildCeilings(interiors, map = null) {
  const pos = [], col = [], uv = [];
  for (const it of interiors) {
    const H = it.ceiling ?? 3.0;
    const rings = it.rooms && it.rooms.length ? it.rooms.map((r) => r.poly) : [it.poly];
    for (const ring0 of rings) {
      const ring = ring0.slice();
      if (ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
      if (ring.length < 3) continue;
      const tris = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
      // a regular split of every triangle (the same for the whole room, so
      // neighbours share their edge points) for the shading towards the walls
      let maxE = 0;
      for (const t of tris) for (let k = 0; k < 3; k++) { const a = ring[t[k]], b = ring[t[(k + 1) % 3]]; maxE = Math.max(maxE, Math.hypot(b[0] - a[0], b[1] - a[1])); }
      const n = 2 ** Math.max(0, Math.min(4, Math.ceil(Math.log2(maxE / 0.7))));
      const shade = (x, z) => {
        let d = Infinity;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [ax, az] = ring[j], [bx, bz] = ring[i], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9;
          const s = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
          d = Math.min(d, Math.hypot(x - ax - ex * s, z - az - ez * s));
        }
        return 1 - 0.42 * Math.exp(-d / 0.45);
      };
      for (const t of tris) {
        let [a, b, c] = t.map((i) => ring[i]);
        // facing down: the normal's y, (b - a) x (c - a), negative
        if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0) [b, c] = [c, b];
        const P = (i, j) => [a[0] + ((b[0] - a[0]) * i + (c[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * i + (c[1] - a[1]) * j) / n];
        const put = (p) => { pos.push(p[0], H, p[1]); const s = shade(p[0], p[1]); col.push(s, s, s); uv.push(p[0] / 2, p[1] / 2); };
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n - i; j++) {
            put(P(i, j)); put(P(i + 1, j)); put(P(i, j + 1));
            if (j < n - i - 1) { put(P(i + 1, j)); put(P(i + 1, j + 1)); put(P(i, j + 1)); }
          }
        }
      }
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({ name: 'int_ceiling', color: CEIL_COL, map, vertexColors: true });
  mat.userData.terrCity = true;   // on the hills with the house walls (terrain.js TERRAIN_CITY)
  terrainize(mat);
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'int_ceiling_mesh';
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  const grp = new THREE.Group();
  grp.name = 'int_ceiling';
  grp.userData.interior = true;
  grp.userData.cameraIgnore = true;
  grp.add(mesh);
  return grp;
}

// The rooms' plaster texture (the walls' 'plaster' in the interiors node), for the ceilings.
export function plasterMap(root) {
  let map = null;
  root.traverse((o) => {
    if (map || !o.isMesh) return;
    let n = '';
    for (let p = o; p && !n; p = p.parent) if (/interiors$/.test(p.name || '')) n = p.name;
    if (!n) return;
    for (const m of [].concat(o.material)) if (!map && /^plaster(\.\d+)?$/.test(m.name || '') && m.map) map = m.map;
  });
  return map;
}

async function json(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const ct = r.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    return await r.json();
  } catch { return null; }
}

async function exists(url) {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    const ct = r.headers.get('content-type') || '';
    return r.ok && !ct.includes('text/html');
  } catch { return false; }
}

function loadTex(loader, file, repeat, srgb) {
  const t = loader.load('/assets/tex/' + file, undefined, undefined, () => {});
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The level GLB's images carry both a uri (the real webp next to the GLB)
// and a bufferView (a 1x1 placeholder). three.js picks the bufferView, so
// drop it where a uri exists and re-pack the GLB before parsing.
async function loadGlbPreferUri(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  let changed = 0;
  for (const im of json.images || []) {
    if (im.uri && im.bufferView !== undefined) { delete im.bufferView; delete im.mimeType; changed++; }
  }
  let data = buf;
  if (changed) {
    let text = JSON.stringify(json);
    while (new TextEncoder().encode(text).length % 4) text += ' ';
    const jb = new TextEncoder().encode(text);
    const rest = new Uint8Array(buf, 20 + jsonLen);
    const out = new Uint8Array(20 + jb.length + rest.length);
    const ov = new DataView(out.buffer);
    ov.setUint32(0, 0x46546c67, true);
    ov.setUint32(4, 2, true);
    ov.setUint32(8, out.length, true);
    ov.setUint32(12, jb.length, true);
    ov.setUint32(16, 0x4e4f534a, true);
    out.set(jb, 20);
    out.set(rest, 20 + jb.length);
    data = out.buffer;
  }
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  return new GLTFLoader().parseAsync(data, base);
}

export function glassMaterial(m0, shop, envTex) {
  const m = new THREE.MeshStandardMaterial({
    name: m0.name,
    // level_slice.py SPEC shopglass colour 0.8 x lin(0.10, 0.08, 0.06); window glass near black
    color: shop ? new THREE.Color(0.008, 0.0058, 0.0039) : new THREE.Color(0.012, 0.014, 0.016),
    roughness: shop ? 0.05 : 0.08,
    metalness: 0,
    envMap: envTex || null,
    envMapIntensity: 0.2, // the RoomEnvironment is a white room: at full strength it greys the panes
    side: THREE.DoubleSide, // some panes face inward in the GLB
    // the GLB has no normals: without flat shading the normal is NaN and the pane renders black
    flatShading: true,
  });
  // level_slice.py SPEC shopglass emit = 0.2025 x lin(1.0, 0.80, 0.55)
  if (shop) m.emissive.setRGB(0.2025, 0.2025 * 0.604, 0.2025 * 0.262);
  // The shop windows the camera sees are 'glass' panes in front of the lit
  // shopglass card. Behind every other pane is a room (look.js WINDOW_GLSL,
  // interior mapping): lit shops under 3.3 m, daylit rooms above, seen
  // through the glass as much as the glass does not mirror the sky
  // (Schlick, F0 0.04). vDWorld comes from addDitherHole.
  if (!shop) {
    m.envMapIntensity = 0.3;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRoomGain = ROOM_GAIN;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + WINDOW_GLSL)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
// old glass: every pane tilted a little its own way, so the reflections differ
{ vec2 pc = floor(vec2(vDWorld.x + vDWorld.z, vDWorld.y) / vec2(0.7, 0.9));
  normal = normalize(normal + 0.035 * vec3(lkHash(pc) - 0.5, lkHash(pc + 5.3) - 0.5, lkHash(pc + 9.1) - 0.5)); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 lkV = normalize(vViewPosition);
  float lkCos = clamp(abs(dot(normal, lkV)), 0.0, 1.0);
  float lkF = 0.04 + 0.96 * pow(1.0 - lkCos, 5.0);
  vec3 lkRd = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
  totalEmissiveRadiance += lkRoom(vDWorld, lkRd) * (1.0 - lkF);
}`);
    };
    m.customProgramCacheKey = () => 'room';
  }
  m.userData.glass = true;
  return m;
}

export class Level {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'level';
    this.facade = 'puts';
    this.variantNodes = { puts: [], foto: [] };
    this.lightmapped = [];
    this.lmCache = {};
    this.source = 'fallback';
    this.gen = 0;
    this.interiors = [];
    this.inside = null;      // interior being cut away (setInside)
    this._cut = null;        // the one whose shape is in the uniforms (stays while fading out)
    this._cutWant = 0;
    this._fadeDriven = false;
  }

  async load(renderer, envTex) {
    this.envTex = envTex;
    this.data = await json(BASE + 'vasterlanggatan.json');
    if (!this.data) throw new Error('level file missing: ' + BASE + 'vasterlanggatan.json');
    this._initInteriors(this.data.interiors || []);
    this.nav = await Nav.load(this.data, BASE + (this.data.nav.png || 'nav.png'));
    this.manifest = (await json(BASE + 'manifest.json')) || {};
    const glbName = this.manifest.glb || 'vasterlanggatan.glb';
    let ok = false;
    if (await exists(BASE + glbName)) {
      try {
        await this._loadGlb(BASE + glbName, renderer);
        ok = true;
        this.source = 'glb';
      } catch (e) {
        console.warn('level glb failed, using extruded walls', e);
      }
    }
    if (!ok) this._buildFallback();
    this._buildShadowCatcher();
    return this;
  }

  async _loadGlb(url) {
    const gltf = await loadGlbPreferUri(url);
    const root = gltf.scene;
    const san = (n) => THREE.PropertyBinding.sanitizeNodeName(n || '');
    const base = (n) => (n || '').replace(/\.\d+$/, '');
    const lmCfg = this.manifest.lightmaps || {};
    const maps = Array.isArray(lmCfg.maps) ? lmCfg.maps : [];
    const scale = lmCfg.albedo_scale || {};
    const envNames = new Set(((this.manifest.materials && this.manifest.materials.envmap) || []).map(base));
    const byMesh = {};
    for (const e of maps) (byMesh[san(e.mesh)] = byMesh[san(e.mesh)] || []).push(e);
    root.traverse((o) => {
      const v = o.userData && o.userData.variant;
      if (v === 'puts' || v === 'foto') this.variantNodes[v].push(o);
      if (o.name === 'interiors' || o.name === 'int_props' || o.name === 'int_caps') o.userData.interior = true;
      // the cut wall tops are only seen from above while the house is cut away: not a surface the camera must avoid
      if (o.name === 'int_caps') o.userData.cameraIgnore = true;
    });
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      o.matrixAutoUpdate = false;
      // A multi-material node is a group of meshes; the lightmap belongs to the node.
      const entries = byMesh[san(o.name)] || (o.parent && byMesh[san(o.parent.name)]) || null;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const props = /^int_props/.test(o.name) || (o.parent && /^int_props/.test(o.parent.name));
      const out = mats.map((m0) => {
        let m = m0;
        const bn = base(m0.name);
        if (props && bn !== 'glass') {
          // Furniture: the Cycles light is in its vertex colours (colour x
          // irradiance x albedo scale, blender/level_slice.py bake_vertex),
          // shown unlit; the lampshades glow.
          m = new THREE.MeshBasicMaterial({ name: m0.name, map: m0.map || null, vertexColors: bn !== 'int_lamp', side: THREE.DoubleSide });
          if (bn === 'int_lamp') m.color.setRGB(1.7, 1.3, 0.85);
          m.userData.nearFade = true;   // the lampshades near the camera (addDitherHole)
          addDitherHole(m);
          return m;
        }
        if (bn === 'int_cut') {
          // The cut tops of the walls, seen only while the house is cut away.
          m = new THREE.MeshBasicMaterial({ name: m0.name, color: new THREE.Color(0.075, 0.066, 0.058) });
          addDitherHole(m);
          return m;
        }
        if (bn === 'glass' || bn === 'shopglass') {
          // Glass keeps no lightmap: a baked diffuse irradiance on a white
          // base turned the panes into beige slabs (judge M7). Dark glass with
          // the room reflection, and the shop windows lit from inside by their
          // own emission (the Cycles value from blender/level_slice.py SPEC).
          m = glassMaterial(m0, bn === 'shopglass', this.envTex);
          addDitherHole(m);
          return m;
        }
        if (entries) {
          // A glTF material already patched here (an earlier mesh without a
          // lightmap uses it) keeps the realtime lights on top of its
          // lightmap. That is the look the game has had since the first
          // slice: the old guard (userData.dither, copied by clone) left
          // such clones unpatched and so fully lit, and 242 of 278
          // lightmapped materials are such clones. Their lightmaps alone
          // (metal, shopframe, signboard) are near black. bakedOnly is set
          // only where it applied before; the hole and the cutaway now
          // apply to all of them.
          const litToo = !!(m0.onBeforeCompile && m0.onBeforeCompile.__dither);
          m = m0.clone();
          m.userData.litToo = litToo;
          m.metalness = 0;
          this.lightmapped.push({ m, entries, intensity: Math.PI * (scale[base(m0.name)] ?? 1) });
        }
        if (envNames.has(base(m.name)) && this.envTex) { m.envMap = this.envTex; m.envMapIntensity = 1; }
        addDitherHole(m);
        return m;
      });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
    if (this.interiors.length) {
      const ceil = buildCeilings(this.interiors, plasterMap(root));
      if (ceil) { root.add(ceil); ceil.updateMatrixWorld(true); }
    }
    this.group.add(root);
    this.root = root;
    this.lightingName = this._lightingFor(this.facade);
    await this._applyLightmaps(++this.gen);
    // Decode every lightmap in the background, so the first F press does not
    // wait for 11 MB of EXR (judge D4); the GPU upload still happens on use.
    this.preload = Promise.all(maps.map((e) => this._lightmap(e.file)));
  }

  _lightingFor(v) {
    const vv = (this.manifest.variants && this.manifest.variants[v]) || {};
    return vv.default_lighting || 'sol';
  }

  async _lightmap(file) {
    if (!this.lmCache[file]) {
      this.lmCache[file] = new EXRLoader().setDataType(THREE.HalfFloatType).loadAsync(BASE + file).then((t) => {
        t.channel = 1;
        t.flipY = false;
        t.repeat.set(1, -1);
        t.offset.set(0, 1);
        t.minFilter = THREE.LinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        t.colorSpace = THREE.LinearSRGBColorSpace;
        t.needsUpdate = true;
        return t;
      }).catch((e) => { console.warn('lightmap ' + file, e.message || e); return null; });
    }
    return this.lmCache[file];
  }

  // Lightmap per mesh for the current facade: same lighting and variant,
  // else same lighting and variant null (manifest rule). All maps are loaded
  // first and assigned together, and only if no later setFacade has started
  // (generation `gen`), so two quick F presses cannot leave the puts facade
  // with the overcast photo maps (judge D4). Returns false when superseded.
  async _applyLightmaps(gen) {
    const L = this.lightingName, v = this.facade;
    const plan = await Promise.all(this.lightmapped.map(async (e) => {
      const ent = e.entries.find((x) => x.lighting === L && x.variant === v) || e.entries.find((x) => x.lighting === L && (x.variant === null || x.variant === undefined));
      return [e, ent ? await this._lightmap(ent.file) : null];
    }));
    if (gen !== this.gen) return false;
    for (const [e, tex] of plan) {
      if (tex !== e.m.lightMap) {
        e.m.lightMap = tex;
        e.m.userData.bakedOnly = !!tex && !e.m.userData.litToo;
        e.m.lightMapIntensity = e.intensity;
        e.m.needsUpdate = true;
      }
    }
    return true;
  }

  // Plain slabs along every house wall, pushed to the building side (the side
  // farther from the nearest street centre line). Heights 9-15 m, Gamla stan
  // plaster colours. Only used when the level GLB is missing.
  _buildFallback() {
    const rng = mulberry32(53);
    const streets = this.data.streets || [];
    const nearestStreet = (x, z) => {
      let best = Infinity;
      for (const s of streets) {
        const p = s.polyline;
        for (let i = 0; i + 1 < p.length; i++) {
          const ax = p[i][0], az = p[i][1], ex = p[i + 1][0] - ax, ez = p[i + 1][1] - az;
          const l2 = ex * ex + ez * ez || 1e-9;
          let t = ((x - ax) * ex + (z - az) * ez) / l2;
          t = Math.max(0, Math.min(1, t));
          best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
        }
      }
      return best;
    };
    const palette = [0xd9a35b, 0xc9744a, 0xe2c48a, 0xb5543c, 0xd8b26e, 0xe6d6b0, 0xc98d5a, 0xa86a4a];
    const geos = [];
    const col = new THREE.Color();
    for (const w of this.data.walls) {
      const [x1, z1, x2, z2] = w;
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) continue;
      let nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      if (nearestStreet(mx + nx * 0.8, mz + nz * 0.8) < nearestStreet(mx - nx * 0.8, mz - nz * 0.8)) { nx = -nx; nz = -nz; }
      const th = 0.5, h = 9 + rng() * 6;
      const g = new THREE.BoxGeometry(len + 0.3, h, th);
      // UVs in metres / 3 so plaster tiles at a believable scale.
      const uv = g.attributes.uv, pos = g.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        uv.setXY(i, (Math.abs(pz) > th / 2 - 1e-3 ? px : pz) / 3, (py + h / 2) / 3);
      }
      g.translate(0, h / 2, th / 2);
      const ang = Math.atan2(nx, nz);
      g.rotateY(ang);
      g.translate(mx, 0, mz);
      col.setHex(palette[Math.floor(rng() * palette.length)]);
      const c = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const shade = pos.getY(i) < 0.5 ? 0.78 : 1;
        c[i * 3] = col.r * shade; c[i * 3 + 1] = col.g * shade; c[i * 3 + 2] = col.b * shade;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      geos.push(g.toNonIndexed());
    }
    const tl = new THREE.TextureLoader();
    const wallMat = new THREE.MeshStandardMaterial({
      map: loadTex(tl, 'plastered_wall_diff.webp', 1, true),
      normalMap: loadTex(tl, 'plastered_wall_nor.webp', 1, false),
      roughness: 0.92, vertexColors: true,
    });
    addDitherHole(wallMat);
    const walls = new THREE.Mesh(mergeGeometries(geos), wallMat);
    walls.name = 'fallback_walls';
    this.group.add(walls);

    const b = this.data.bounds;
    const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[1] + b.max[1]) / 2;
    const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]) + 120;
    const gg = new THREE.PlaneGeometry(size, size);
    gg.rotateX(-Math.PI / 2);
    const rep = size / 2.5;
    const groundMat = new THREE.MeshStandardMaterial({
      map: loadTex(tl, 'grey_tiles_diff.webp', rep, true),
      normalMap: loadTex(tl, 'grey_tiles_nor.webp', rep, false),
      roughnessMap: loadTex(tl, 'grey_tiles_rough.webp', rep, false),
      color: 0xb8ab98,
    });
    const ground = new THREE.Mesh(gg, groundMat);
    ground.position.set(cx, 0, cz);
    ground.name = 'fallback_ground';
    this.group.add(ground);
  }

  // Figures cast shadows only onto this invisible catcher over the walkable
  // area, so the static level never enters the shadow pass.
  _buildShadowCatcher() {
    const rings = this.data.walkable || [];
    if (!rings.length || !rings[0].length) return;
    const shape = new THREE.Shape(rings[0].map((p) => new THREE.Vector2(p[0], -p[1])));
    for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p[0], -p[1]))));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: 0.38, depthWrite: false }));
    m.position.y = 0.012;
    m.receiveShadow = true;
    m.renderOrder = 1;
    m.name = 'shadow_catcher';
    this.group.add(m);
  }

  lighting() {
    const l = (this.manifest.lighting && this.manifest.lighting[this.lightingName || this._lightingFor(this.facade)]) || {};
    return l;
  }

  sunDir() {
    const s = this.lighting().sun || {};
    const d = s.direction_to_sun;
    if (Array.isArray(d) && d.length === 3) return new THREE.Vector3(d[0], d[1], d[2]).normalize();
    // Default: autumn afternoon sun in the south-west, 29 degrees up (guess).
    const az = 238 * Math.PI / 180, el = 29 * Math.PI / 180;
    return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  }

  // Switch facade. Resolves true once nodes and lightmaps show the new
  // facade together, false when a later call took over meanwhile.
  async setFacade(v) {
    const f = v === 'foto' ? 'foto' : 'puts';
    const gen = ++this.gen;
    this.facade = f;
    this.lightingName = this._lightingFor(f);
    if (this.lightmapped.length && !(await this._applyLightmaps(gen))) return false;
    if (gen !== this.gen) return false;
    for (const o of this.variantNodes.puts) o.visible = f === 'puts';
    for (const o of this.variantNodes.foto) o.visible = f === 'foto';
    return true;
  }

  bakedCount() { return this.lightmapped.filter((e) => e.m.lightMap).length; }

  // ---------------------------------------------------------------- interiors
  _initInteriors(list) {
    this.interiors = list;
    for (const it of list) {
      const p = it.poly;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of p) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
      it._bb = [x0, z0, x1, z1];
      it._xz = Float64Array.from(p.flat());
    }
  }

  // The interior whose floor (rooms and the doorway inside the facade line)
  // contains (x, z), or null. A bounding box test first, then a crossing test.
  interiorAt(x, z) {
    // (on the roof over a room she is not in it: takflyg/index.js sets above while she is up there)
    if (this.above && this.above(x, z)) return null;
    for (const it of this.interiors) {
      const b = it._bb;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (pointInFlat(it._xz, x, z)) return it;
    }
    return null;
  }

  // Cut away the house of `it` (an entry of level.interiors, or its id), or
  // close it again with null. Houses with two shops share one cutaway.
  // instant: no fade in (the camera itself has entered the house: a fade
  // showed the inside of the wall it crossed for a few frames).
  setInside(it, instant = false) {
    if (typeof it === 'string') it = this.interiors.find((q) => q.id === it) || null;
    this.inside = it || null;
    if (it) {
      if (!this._cut || this._cut.house !== it.house) this._loadCut(it);
      this._cutWant = 1;
    } else {
      this._cutWant = 0;
    }
    if (!this._fadeDriven || (it && instant)) this._stepCut(1e9);
  }

  // Call once per frame for the fade (about 0.25 s in and out).
  update(dt) {
    this._fadeDriven = true;
    this._stepCut(dt);
  }

  _stepCut(dt) {
    const u = cutUniforms.uCutOn;
    const k = 1 - Math.exp(-dt * 14);
    u.value += (this._cutWant - u.value) * k;
    if (Math.abs(u.value - this._cutWant) < 0.004) u.value = this._cutWant;
    if (u.value === 0 && !this._cutWant) { this._cut = null; cutUniforms.uCutN.value = 0; cutUniforms.uFrontN.value = 0; cutUniforms.uDoorN.value = 0; }
  }

  _loadCut(it) {
    this._cut = it;
    const poly = it.hide_poly || it.poly;
    const n = Math.min(poly.length, CUT_MAX);
    if (poly.length > CUT_MAX) console.warn('interior cut polygon has', poly.length, 'corners, cut to', CUT_MAX);
    for (let i = 0; i < n; i++) cutUniforms.uCutPoly.value[i].set(poly[i][0], poly[i][1]);
    cutUniforms.uCutN.value = n;
    const fr = (it.front || []).slice(0, FRONT_MAX);
    fr.forEach((f, i) => cutUniforms.uFront.value[i].set(f[0], f[1], f[2], f[3]));
    cutUniforms.uFrontN.value = fr.length;
    cutUniforms.uCutY.value = (it.ceiling ?? 3.0) + 0.05;
    cutUniforms.uWallT.value = it.wall_t ?? 0.5;
    const doors = this.interiors.filter((q) => q.house === it.house && q.door && q.inward).slice(0, 4);
    doors.forEach((q, i) => {
      cutUniforms.uDoor.value[i].set(q.door[0][0], q.door[0][1], q.door[1][0], q.door[1][1]);
      cutUniforms.uDoorIn.value[i].set(q.inward[0], q.inward[1]);
    });
    cutUniforms.uDoorN.value = doors.length;
    syncCutTex();
    it._doors = doors;
  }

  // Is (x, y, z) in the part of the level that is cut away right now? Same
  // test as the shader, for the camera's collision proxy.
  isCutAway(x, y, z, every = false) {
    const it = this._cut;
    if (!it || cutUniforms.uCutOn.value < 0.5) return false;
    if (!it._hxz) it._hxz = Float64Array.from((it.hide_poly || it.poly).flat());
    if (y > cutUniforms.uCutY.value && pointInFlat(it._hxz, x, z)) return true;
    if (y < 0.035) return false;
    const cam = every ? null : this.cutCam;
    for (const f of (it.front || []).slice(0, FRONT_MAX)) {
      const ex = f[2] - f[0], ez = f[3] - f[1], L = Math.hypot(ex, ez) || 1e-4;
      const tx = ex / L, tz = ez / L, qx = x - f[0], qz = z - f[1];
      const u = qx * tx + qz * tz, d = qx * tz - qz * tx;
      if (u < 0 || u > L) continue;
      if (cam && (cam.x - f[0]) * tz - (cam.z - f[1]) * tx > cutUniforms.uWallT.value + 0.15 + CUT_CAM_IN) continue;
      if (d > -0.25 && d < cutUniforms.uWallT.value + 0.15) return true;
      if (d > -1.4 && d <= -0.25 && y > 2) return true;
    }
    if (y < 2.5) for (const q of it._doors || []) {
      const [a, b] = q.door, ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1e-4;
      const qx = x - a[0], qz = z - a[1];
      const u = (qx * ex + qz * ez) / L, d = qx * q.inward[0] + qz * q.inward[1];
      if (cam && (cam.x - a[0]) * q.inward[0] + (cam.z - a[1]) * q.inward[1] > cutUniforms.uWallT.value + DOOR_CAM_IN) continue;
      if (u > -0.16 && u < L + 0.16 && d > -0.3 && d < cutUniforms.uWallT.value + 1.2) return true;
    }
    return false;
  }

  hasVariants() { return this.variantNodes.puts.length + this.variantNodes.foto.length > 0; }
}

// ?stad=hela: the whole island, streamed in tiles (city.js). Without the
// parameter the slice above, as before. Same API either way.
// The whole island is the default (Kim 2026-10-29: "bygg hela gamla stan");
// ?stad=prov (or provstracka) loads the Västerlånggatan slice, which the
// tests still use where a check needs its fixed 56 x 82 m layout.
export function isSlice(params = new URLSearchParams(location.search)) {
  const s = params.get('stad');
  return s === 'prov' || s === 'provstracka';
}
export async function loadLevel(renderer, envTex, params = new URLSearchParams(location.search), opts = {}) {
  if (!isSlice(params)) {
    const { CityLevel } = await import('./city.js');
    // (?varld=1: the world's bit set instead of Gamla stan's folder, region.js WORLD_REGION)
    return new CityLevel(params.get('varld') === '1' ? WORLD_REGION.base : undefined).load(renderer, envTex, opts);
  }
  return new Level().load(renderer, envTex);
}
