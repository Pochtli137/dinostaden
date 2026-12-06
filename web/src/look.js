// The look (Kim 2026-11-20: "gör spelet mer fotorealistiskt").
//
//   const sky = makeSky(manifestLighting)    a dome with the bake's own sky:
//                                            Blender's zenith and horizon
//                                            radiance, the sun and light
//                                            cloud, faded into the air's colour
//                                            (AIR) at the horizon
//   skyEnv(renderer, lighting)               the same sky with a ground and a
//                                            ring of facades, as a PMREM map
//                                            for glass and water
//   const post = new Post(renderer)          bloom, grade, vignette and grain
//   post.render(scene, camera, draw)         draw() renders the scene; with
//                                            post on, into a target that
//                                            holds the same display-referred
//                                            picture the screen would get
//   WINDOW_GLSL                              rooms behind the window panes
//   WEATHER_GLSL                             plaster and stone that have aged
//
// The tiles are lit only by the Cycles lightmaps, so the facades' new detail
// is all in the albedo (stains, damp at the foot, soot under the eaves).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const ROOM_GAIN = { value: 1 };

// The air at the horizon (no fog since Kim 2026-11-22, "ta bort all dimma"):
// the colour the sky dome fades into below the horizon line, and the one the
// backdrop's and the water's far haze (backdrop.js, water.js) goes towards.
// Linear numbers, as three.js's fog colour was (they are mixed in after the
// tone mapping, in display space). The area sets it to the sky (area.js
// applyVariantLight) and the evening darkens it (dusk.js).
export const AIR = new THREE.Color(0xc4cdd4);

export const LOOK = {
  // bloom on the display picture: only near-white (lamps, sun on glass)
  BLOOM: { strength: 0.22, radius: 0.5, threshold: 0.9 },
  VIGNETTE: 0.28, GRAIN: 0.022, CONTRAST: 0.06, SATURATION: 1.06,
  CLOUD: 0.42,
};

const NOISE_GLSL = `
float lkHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lkHash3(vec3 p) { return lkHash(p.xz + p.y * 17.13); }
float lkNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(lkHash(i), lkHash(i + vec2(1, 0)), u.x), mix(lkHash(i + vec2(0, 1)), lkHash(i + vec2(1, 1)), u.x), u.y);
}
float lkFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * lkNoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;
export { NOISE_GLSL };

// ------------------------------------------------------------------ sky
// (also the water's reflection of the sky, water.js: needs NOISE_GLSL and the
// uniforms uFog, uSun, uCloud, uTime)
export const SKY_DISP_GLSL = `
// The sky on screen, authored in display sRGB: a Stockholm summer blue at
// the zenith, paler down to the fog colour at the horizon, fair-weather
// cloud and the sun's glow. (Blender's own sky after AgX is near white above
// the roofs; a street seen from below shows more of the upper sky's blue.)
vec3 skyDisp(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 zen = vec3(0.30, 0.50, 0.80), mid = vec3(0.58, 0.71, 0.88);
  vec3 c = mix(mix(uFog, mid, smoothstep(0.0, 0.35, h)), zen, smoothstep(0.3, 1.0, h));
  float s = max(dot(d, uSun), 0.0);
  c = mix(c, vec3(1.0, 0.96, 0.88), 0.55 * pow(s, 24.0) + 0.18 * pow(s, 4.0));
  if (d.y > 0.02 && uCloud > 0.0) {
    vec2 p = d.xz / (d.y + 0.08) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = lkFbm(p * 0.9);
    float k = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.3, n) * smoothstep(0.02, 0.3, d.y);
    float sh = smoothstep(0.45, 0.95, lkFbm(p * 1.9 + 3.1));
    vec3 cc = mix(vec3(0.97, 0.96, 0.94) + 0.05 * pow(s, 3.0), vec3(0.70, 0.74, 0.80), sh * 0.8);
    c = mix(c, cc, k * 0.92);
  }
  return c;
}
`;
const SKY_VS = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w * 0.99999;   // on the far plane, behind everything
}`;
const SKY_FS = `
uniform vec3 uZenith, uHorizon, uSun, uSunCol, uFog;
uniform float uDay, uCloud, uHdrOut, uTime;
varying vec3 vDir;
${NOISE_GLSL}
vec3 skyHdr(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.42));
  float s = max(dot(d, uSun), 0.0);
  c += uSunCol * (0.55 * pow(s, 12.0) + 0.35 * pow(s, 3.0)) * uHorizon.b * 0.25;
  c += uSunCol * smoothstep(0.99955, 0.99975, s) * 60.0;
  // cloud on a plane 1 km up, drifting slowly
  if (d.y > 0.02 && uCloud > 0.0) {
    vec2 p = d.xz / (d.y + 0.08) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = lkFbm(p * 0.9);
    float k = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.28, n) * smoothstep(0.02, 0.25, d.y);
    vec3 lit = uHorizon * (1.05 + 0.5 * pow(s, 4.0)) ;
    vec3 shade = mix(uHorizon, uZenith, 0.35) * 0.62;
    vec3 cc = mix(lit, shade, smoothstep(0.55, 1.0, lkFbm(p * 1.7 + 3.1)));
    c = mix(c, cc, k * 0.9);
  }
  return c * uDay;
}
${SKY_DISP_GLSL}
void main() {
  vec3 d = normalize(vDir);
  if (uHdrOut > 0.5) { gl_FragColor = vec4(skyHdr(d), 1.0); return; }
  vec3 c = skyDisp(d) * uDay;
  // into the air's colour at the horizon (display space, as the haze)
  c = mix(uFog, c, smoothstep(-0.02, 0.12, d.y));
  gl_FragColor = vec4(c, 1.0);
}`;

function skyUniforms(L) {
  const sky = (L && L.sky) || {};
  const sun = (L && L.sun) || {};
  const z = sky.zenith || [0.3156, 0.6076, 1.2241], h = sky.horizon || [2.9541, 3.6754, 4.2066];
  const ds = sun.direction_to_sun || [-0.7417, 0.4848, 0.4635];
  const sc = sun.color || [1, 0.86, 0.7];
  return {
    uZenith: { value: new THREE.Vector3(...z) },
    uHorizon: { value: new THREE.Vector3(...h) },
    // the lighting frame is x east, z north; the game's z is south
    uSun: { value: new THREE.Vector3(ds[0], ds[1], -ds[2]).normalize() },
    uSunCol: { value: new THREE.Vector3(...sc) },
    uFog: { value: new THREE.Color() },
    uDay: { value: 1 },
    uCloud: { value: LOOK.CLOUD },
    uHdrOut: { value: 0 },
    uTime: { value: 0 },
  };
}

export function makeSky(lighting, sunDir) {
  const u = skyUniforms(lighting);
  if (sunDir) u.uSun.value.copy(sunDir).normalize();
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
  m.toneMapped = false;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), m);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.userData.terrSkip = true;
  mesh.userData.cameraIgnore = true;
  mesh.onBeforeRender = (r, s, cam) => {
    mesh.position.copy(cam.position);
    mesh.updateMatrixWorld();
    // (test pages that still give their scene a fog use its colour)
    u.uFog.value.copy(s.fog ? s.fog.color : AIR).convertLinearToSRGB();
  };
  mesh.uniforms = u;
  return mesh;
}

// The sky for reflections: HDR, a ground of setts and a ring of sunlit and
// shaded facades up to 25 degrees (what a window in a street mirrors).
export function skyEnv(renderer, lighting, sunDir) {
  const scene = new THREE.Scene();
  const u = skyUniforms(lighting);
  if (sunDir) u.uSun.value.copy(sunDir).normalize();
  u.uHdrOut.value = 1;
  u.uCloud.value = LOOK.CLOUD * 0.8;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VS.replace('gl_Position.z = gl_Position.w * 0.99999;', ''), fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false }));
  scene.add(sky);
  const h = u.uHorizon.value;
  // facades: plaster albedo about 0.55 under the horizon's sky light, a third in sun
  const ringGeo = new THREE.CylinderGeometry(30, 30, 30 * Math.tan(52 * Math.PI / 180) * 2, 64, 1, true);
  const ringCols = [];
  const pos = ringGeo.attributes.position;
  const sd = u.uSun.value;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    // a facade facing the sun (opposite side of the street) is lit
    const facing = Math.max(0, -(x * sd.x + z * sd.z) / 30);
    const tone = 0.42 * (0.35 + 1.4 * facing);
    ringCols.push(h.x * tone * 0.36, h.y * tone * 0.33, h.z * tone * 0.29);
  }
  ringGeo.setAttribute('color', new THREE.Float32BufferAttribute(ringCols, 3));
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  ring.position.y = 0;
  scene.add(ring);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(29.9, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(h.x * 0.16, h.y * 0.15, h.z * 0.13) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.5;
  scene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, 0, 0.1, 200).texture;
  pmrem.dispose();
  return tex;
}

// ------------------------------------------------------------------ windows
// A room behind every pane (interior mapping): the pane's plane gives a
// grid of rooms 3.2 m wide, one storey high and 4.5 m deep, and the view ray
// is followed into the room and coloured by the face it meets. Each room
// draws its colours, its depth and whether a blind is down from a hash of its
// cell. Ground-floor rooms (under 3.3 m) are lit shops; upper rooms are
// daylit from the window and darker towards the back. Needs vDWorld (the
// flat world position) and vViewPosition. Result: vec3 lkRoom (linear).
export const WINDOW_GLSL = `
${NOISE_GLSL}
uniform float uRoomGain;
vec3 lkRoom(vec3 P, vec3 rdW) {
  vec3 N = normalize(cross(dFdx(P), dFdy(P)));
  N.y = 0.0; N = normalize(N);
  if (dot(N, rdW) > 0.0) N = -N;               // N towards the viewer
  vec3 T = normalize(vec3(-N.z, 0.0, N.x));
  float W = 3.2, H = 3.05, D = 4.5;
  vec2 uv = vec2(dot(P, T), P.y - 0.1);
  vec3 d = vec3(dot(rdW, T), rdW.y, -dot(rdW, N));
  d.z = max(d.z, 1e-3);
  vec2 cell = floor(uv / vec2(W, H));
  float hsh = lkHash(cell * vec2(1.37, 2.11) + floor(dot(P, N) * 2.0) * 0.17 + 7.0);
  float depth = D * (0.7 + 0.6 * lkHash(cell + 3.1));
  vec2 lo = cell * vec2(W, H), hi = lo + vec2(W, H);
  float tx = ((d.x > 0.0 ? hi.x : lo.x) - uv.x) / d.x;
  float ty = ((d.y > 0.0 ? hi.y : lo.y) - uv.y) / d.y;
  float tz = depth / d.z;
  float t = min(min(tx, ty), tz);
  vec3 hit = vec3(uv + d.xy * t, d.z * t);
  bool shop = P.y < 2.7;              // shop windows on the ground floor; the floor above starts near 3 m
  vec3 wall = mix(vec3(0.62, 0.58, 0.50), vec3(0.45, 0.50, 0.52), step(0.6, hsh));
  wall = mix(wall, vec3(0.70, 0.60, 0.42), step(0.85, hsh));
  vec3 c;
  if (t == tz) {
    c = wall;
    // a picture or a shelf on the back wall
    vec2 q = (hit.xy - lo) / vec2(W, H);
    float pic = step(0.3, q.x) * step(q.x, 0.62) * step(0.45, q.y) * step(q.y, 0.72);
    c = mix(c, vec3(0.18, 0.14, 0.10) + 0.25 * vec3(lkHash(cell + 9.0), lkHash(cell + 4.0), 0.2), pic * step(0.4, hsh));
  } else if (t == ty) {
    c = d.y > 0.0 ? vec3(0.80, 0.78, 0.74) : vec3(0.20, 0.12, 0.07) * (0.8 + 0.4 * lkNoise(hit.xz * vec2(1.0, 6.0)));
  } else {
    c = wall * 0.8;
  }
  // light: from the window, falling off into the room; shops lit from above
  float fall = exp(-hit.z * (shop ? 0.12 : 0.42));
  float lum = shop ? 0.55 : 0.2 * fall;
  if (!shop && t == ty && d.y > 0.0) lum *= 0.6;
  vec3 col = c * lum * (shop ? vec3(1.0, 0.86, 0.66) : vec3(1.0));
  // blinds or curtains down in a fifth of the rooms, half down in a fifth
  float blind = hsh < 0.1 ? 1.0 : (hsh < 0.25 ? step(H * 0.6, uv.y - lo.y) : 0.0);
  vec3 fabric = mix(vec3(0.80, 0.77, 0.70), vec3(0.62, 0.60, 0.55), step(0.05, hsh)) * (shop ? 1.2 : 0.2);
  if (!shop) col = mix(col, fabric * (0.85 + 0.15 * lkNoise(uv * vec2(14.0, 0.5))), blind * 0.92);
  return col * uRoomGain;
}
`;

// ------------------------------------------------------------------ facades
// Weathering in the albedo, by the flat world position (vDWorld, y = 0 at the
// street): blotches of older and newer paint over a few metres, finer
// mottling, damp and splash at the foot (darker up to 0.9 m), and soot that
// has run down from under the eaves and sills in long faint streaks. Stone
// and the ground get their own amounts. lkWeather(kind, rgb) -> rgb.
export const WEATHER_GLSL = `
${NOISE_GLSL}
vec3 lkWeather(int kind, vec3 c, vec3 P) {
  vec2 hp = vec2(P.x + P.z * 0.71, P.y);
  if (kind == 9) {
    // the ground: patches of darker, damp-looking setts and dust
    float n = lkFbm(P.xz * 0.35);
    float m = lkFbm(P.xz * 2.1 + 5.0);
    c *= 0.86 + 0.26 * n;
    c *= 0.93 + 0.12 * m;
    return c;
  }
  float big = lkFbm(hp * vec2(0.22, 0.35));
  float mid = lkFbm(hp * vec2(1.1, 1.4) + 3.0);
  float fine = lkNoise(hp * vec2(9.0, 11.0));
  float amt = kind == 2 ? 0.55 : 1.0;          // stone and trim: less
  // older and newer coats of paint, a few metres across
  vec3 tint = mix(vec3(1.06, 1.01, 0.93), vec3(0.93, 0.97, 1.03), smoothstep(0.3, 0.7, big));
  c *= mix(vec3(1.0), tint, amt);
  c *= 1.0 - amt * (0.16 * smoothstep(0.5, 0.78, mid) - 0.07 * smoothstep(0.45, 0.2, mid));
  // repaired patches, a little lighter, with a sharp edge
  float patchN = lkFbm(hp * vec2(0.6, 0.8) + 17.0);
  c *= 1.0 + amt * 0.07 * smoothstep(0.66, 0.68, patchN);
  // rough plaster lit from above: the fine noise embossed
  float e0 = lkNoise(hp * 6.0), e1 = lkNoise(hp * 6.0 + vec2(0.0, 0.12));
  c *= 1.0 + amt * 1.4 * (e1 - e0) * 0.5 + amt * 0.05 * (fine - 0.5);
  // damp and splash at the foot, up to about a metre, ragged
  float foot = 1.0 - smoothstep(0.1, 0.8 + 0.6 * mid, P.y);
  c *= 1.0 - 0.38 * foot * (0.75 + 0.25 * fine);
  c = mix(c, c * vec3(0.92, 0.95, 0.90), foot * 0.6);
  // soot run down in long streaks, from the sills and the cornices
  float st = lkNoise(vec2(hp.x * 2.2, hp.y * 0.09));
  float st2 = lkNoise(vec2(hp.x * 6.5, hp.y * 0.22));
  c *= 1.0 - amt * 0.20 * smoothstep(0.5, 0.92, st) * (0.45 + 0.55 * st2) * smoothstep(1.2, 3.5, P.y);
  return c;
}
`;

// ------------------------------------------------------------------ post
const FINAL_FS = `
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uVig, uGrain, uTime, uContrast, uSat;
varying vec2 vUv;
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  // grade in display space: a gentle S-curve, a touch of saturation,
  // shadows a little cool and highlights a little warm
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = c + uContrast * (c - 0.5) * (1.0 - abs(2.0 * c - 1.0));
  c += vec3(-0.008, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.012, 0.004, -0.010) * smoothstep(0.55, 1.0, l);
  // vignette, as a lens falls off
  vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
  float v = 1.0 - uVig * smoothstep(0.35, 1.05, length(q));
  c *= v;
  // grain, finer than a pixel at 2x, strongest in the mid-tones
  float g = h12(gl_FragCoord.xy + fract(uTime * 7.31) * 913.0) - 0.5;
  c += g * uGrain * (0.4 + 0.6 * (1.0 - abs(2.0 * l - 1.0)));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // The scene's target holds the display picture: tone mapped and sRGB
    // encoded by the materials as for the screen (three does that for an XR
    // target with the target's colour space), so the fog, the sky and the
    // dusk keep the values the game was tuned with.
    // Half float: an 8-bit target with an sRGB texture resolves to black
    // (the multisampled buffer is linear RGBA8, the texture SRGB8_ALPHA8;
    // seen 2026-11-20). 4x MSAA as the canvas had, 2x at double density.
    this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: renderer.getPixelRatio() >= 1.5 ? 2 : 4 });
    this.rt.isXRRenderTarget = true;
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), LOOK.BLOOM.strength, LOOK.BLOOM.radius, LOOK.BLOOM.threshold);
    this.final = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.rt.texture }, uRes: { value: size.clone() },
        uVig: { value: LOOK.VIGNETTE }, uGrain: { value: LOOK.GRAIN }, uTime: { value: 0 },
        uContrast: { value: LOOK.CONTRAST }, uSat: { value: LOOK.SATURATION },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FINAL_FS,
      depthTest: false, depthWrite: false,
    }));
    this.on = true;
  }
  setSize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt.setSize(size.x, size.y);
    this.bloom.setSize(size.x, size.y);
    this.final.material.uniforms.uRes.value.copy(size);
  }
  render(draw, t) {
    const r = this.renderer;
    if (!this.on) { draw(); return; }
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    if (size.x !== this.rt.width || size.y !== this.rt.height) this.setSize();
    r.setRenderTarget(this.rt);
    draw();
    const auto = r.autoClear;
    r.autoClear = false;
    this.bloom.render(r, null, this.rt, 0, false);
    r.autoClear = auto;
    r.setRenderTarget(null);
    this.final.material.uniforms.uTime.value = t || 0;
    this.final.render(r);
  }
}
