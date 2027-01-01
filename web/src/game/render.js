// The renderer, the scene, the camera and the lights, the sky's and the
// post-processing's switches, and render(): the hills lifted, the water's
// frame (its mirror image first), the post passes.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { lift, sweep, sweepShown, unlift } from '../terrain.js';
import { markerFrame } from '../sido/marker.js';
import { Post, skyEnv } from '../look.js';
import { getWater } from '../water.js';
import { TileOcclusion } from '../occlusion.js';
import { PVS } from '../pvs.js';
import { DEG } from '../util.js';
import { A, G, W, canvas, params } from './state.js';
import { farUpdate } from './far.js';

// With the post passes on, the scene is drawn into the post's own multisampled
// target and the canvas only gets the final full-screen quad: a multisampled
// canvas was 32 MB at 1280 x 720 and 133 MB on an iPad at 2x, for nothing
// (scripts/fart.mjs, 2026-11-22). Without them (?post=0) the canvas smooths the edges.
const POST_ON = params.get('post') !== '0';
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: !POST_ON, powerPreference: 'high-performance' });
// Every warm-up compiles the hills' variants (terrain.js sweep first), so no
// program is built at a material's first showing in play.
for (const k of ['compile', 'compileAsync']) {
  const f = renderer[k].bind(renderer);
  renderer[k] = (s, c, t) => { sweep(s); if (t && t !== s) sweep(t); return f(s, c, t); };
}
// The resolution (RES below): the screen's pixel density up to 2, lowered in
// steps when the frames are slow because of the GPU (an iPad, a small Mac at 2x).
const RES_MAX = Math.min(window.devicePixelRatio || 1, 2);
const RES_FIXED = +params.get('upplosning') > 0 ? Math.min(+params.get('upplosning'), RES_MAX) : null;
renderer.setPixelRatio(RES_FIXED || RES_MAX);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

export const scene = new THREE.Scene();
export const SKY = new THREE.Color(0xc4cdd4);
scene.background = SKY;
// No fog (Kim 2026-11-22: "ta bort all dimma"). The tiles are kept within
// city.js LOAD_R, and the silhouette, the backdrop and the horizon ring stand
// beyond them in the open; only the backdrop and the water have a faint haze
// kilometres out (backdrop.js, look.js AIR).
// 4 km from the start (the backdrop's BACKDROP.FAR): without fog a 400 m far
// plane cut the island's silhouette off in plain sight until the backdrop came
export const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 4000);

export const hemi = new THREE.HemisphereLight(0xdfe8f2, 0x8a7560, 1.25);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xfff0dc, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
export const sc = sun.shadow.camera;
sc.left = -10; sc.right = 10; sc.top = 10; sc.bottom = -10; sc.near = 1; sc.far = 80;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const pmrem = new THREE.PMREMGenerator(renderer);
export const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
// The look (look.js, Kim 2026-11-20 "mer fotorealistiskt"): the bake's sky as
// a dome and as the reflections in glass and water, and bloom, grade,
// vignette and grain over the picture. ?himmel=0 and ?post=0 turn them off.
export const LOOK_SKY = params.get('himmel') !== '0';
export const outdoorEnv = LOOK_SKY ? skyEnv(renderer) : envTex;
export const post = POST_ON ? new Post(renderer) : null;
// the one water (water.js), in the scene from the start and kept over the area switches
export const water = getWater();
scene.add(water.mesh);
if (params.get('debug')) window.__water = water;

export function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  if (post) post.setSize();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Indoors the sun and the sky stop reaching the figures: they dim with the
// cutaway's fade, and a warm lamp over the hero stands in for the room's
// baked lights. The lamp is in the scene from the start (intensity 0), so
// entering a house never recompiles the figures' shaders. Lightmapped level
// materials ignore it (their direct lights are cut out in level.js).
export const roomLamp = new THREE.PointLight(0xffbe7a, 0, 6, 2);
roomLamp.castShadow = false;
scene.add(roomLamp);
// The beacons' two lights (beacons.js), in the scene from the start with
// intensity 0 for the same reason: the light count is part of every program.
export const beaconLight = new THREE.PointLight(0xff3020, 0, 22, 2);
export const beaconSpot = new THREE.SpotLight(0xe8f0ff, 0, 90, 0.35, 0.5, 1.5);
scene.add(beaconLight, beaconSpot, beaconSpot.target);
// The star's glow, in the scene from the start with intensity 0 for the same reason. It hung
// under the star (round.js makeStar), which is hidden on the title and on Skeppsholmen: the
// point lights went 3, 4, 3, and every lit program was built once more in the frame the game
// starts (12 programs, 100 ms on an M3 Max) and again on the other island (scripts/ryck.mjs).
// 0.1 m over the star's middle, as it hung; followed in renderFrame().
export const starGlow = new THREE.PointLight(0xffd070, 0, 3.5, 2);
scene.add(starGlow);

// Tiles behind nearer houses left out of the scene's draw (occlusion.js, ?ockludering=0: all drawn)
export const occlusion = new TileOcclusion(renderer, { on: params.get('ockludering') !== '0' });
// The baked visibility first (pvs.js): where the camera's cell is baked it
// decides in the same frame, and the queries above rest; elsewhere they
// decide. ?pvs=0: only the queries (?ockludering=0: neither), ?pvskuliss=0: the backdrop all drawn
export const pvs = new PVS({ on: params.get('pvs') !== '0' && params.get('ockludering') !== '0', backdrop: params.get('pvskuliss') !== '0' });
// (the scene's draw calls, before the post passes reset the count: water.js weighs
// its mirror image by them, with the tiles occlusion.js left out counted in, as
// the mirror image draws them; G.sceneDrawn is what was drawn)
const drawScene = () => {
  renderer.render(scene, camera);
  G.sceneDrawn = renderer.info.render.calls;
  G.markersLeft = markerFrame(camera);
  occlusion.test(camera);
};
// (asked for by the water where it may draw its mirror image, and by the tests: pvs.js skipped() counts then;
// the quest markers the frustum test left out are counted in too, sido/marker.js markerFrame(), so the
// weight is what it was when they were drawn wherever she looked)
Object.defineProperty(G, 'sceneCalls', { enumerable: true, configurable: true, get: () => (G.sceneDrawn || 0) + occlusion.stats.skipped + pvs.stats.skipped + (G.markersLeft || 0) });
// The GPU time of a whole frame for the measurements (__game.gpu, scripts/fart.mjs):
// one timer query round render() (EXT_disjoint_timer_query_webgl2), read back
// when the GPU has answered, a few frames later. Off in play.
export const GPU = { on: false, ms: [], q: [], ext: undefined };
function gpuPoll(gl) {
  while (GPU.q.length && gl.getQueryParameter(GPU.q[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = GPU.q.shift();
    if (!gl.getParameter(GPU.ext.GPU_DISJOINT_EXT)) GPU.ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
    gl.deleteQuery(q);
  }
  if (GPU.ms.length > 4000) GPU.ms.splice(0, GPU.ms.length - 4000);
}
export function render() {
  const gl = GPU.on ? renderer.getContext() : null;
  if (gl && GPU.ext === undefined) GPU.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const gq = gl && GPU.ext ? gl.createQuery() : null;
  if (gq) { gpuPoll(gl); gl.beginQuery(GPU.ext.TIME_ELAPSED_EXT, gq); }
  renderFrame();
  if (gq) { gl.endQuery(GPU.ext.TIME_ELAPSED_EXT); GPU.q.push(gq); }
}
function renderFrame() {
  // A minigame with a scene of its own (minigames/base.js stage(): the dive at the wreck) is the picture
  // while it is set: the world is not drawn, nor its mirror image, and nothing of that scene is in the world's.
  const stage = scene.userData.stage;
  if (stage) {
    const draw = () => renderer.render(stage.scene, stage.camera);
    if (post) post.render(draw, G.t); else draw();
    return;
  }
  const so = W.starObj;
  if (so && so.visible) { starGlow.intensity = 1.2; starGlow.position.set(so.position.x, so.position.y + 0.1 * so.scale.y, so.position.z); }
  else starGlow.intensity = 0;
  // a fixed view for pictures (hooks.js pinCam): world position and target,
  // the hills' lift taken off again so the camera stands where it was asked
  if (G.camPin) {
    const [p, t] = G.camPin;
    camera.position.set(p[0], p[1] - (G.terrLift || 0), p[2]);
    camera.lookAt(t[0], t[1] - (G.terrLift || 0), t[2]);
    camera.updateMatrixWorld();
  }
  // the near plane the game's camera brought in by a wall (camera/common.js lensNear) is not kept by
  // a camera that is not the game's: the ferry's, a minigame's (the story's own sets its own)
  if (camera.near < 0.1 && G.nearT !== G.t && !(W.story && W.story.cam && W.story.cam.w > 0.0005)) { camera.near = 0.1; camera.updateProjectionMatrix(); }
  // what moves or appears before the matrices are made: the dressing's tiles,
  // the sky, the water (it follows the camera)
  if (A.dressing) A.dressing.update(A.dusk);
  if (W.sky) { W.sky.uniforms.uDay.value = 1 - 0.93 * (A.dusk ? A.dusk.k : 0); W.sky.uniforms.uTime.value = G.t; }
  waterUpdate();
  farUpdate(camera);
  // the hills (terrain.js): new materials onto them, the camera and the
  // lights lifted by the ground under her for the draw only
  sweepShown(scene);
  // lift() makes the scene's matrices; the draws (the mirror image and the
  // scene) then leave them as they are instead of walking the scene again
  // each (two or three walks a frame, 6 % of the frame in the profile)
  const lifted = lift(scene, camera, G.terrLift || 0);
  if (lifted) scene.matrixWorldAutoUpdate = false;
  waterReflect();
  if (pvs.hide(A.level, camera, A.dressing, W.backdrop ? W.backdrop.group : null)) occlusion.pause(); else occlusion.hide(A.level, camera, A.dressing);
  if (post) post.render(drawScene, G.t); else drawScene();
  occlusion.restore();
  pvs.restore();
  scene.matrixWorldAutoUpdate = true;
  unlift();
}

// ---------------------------------------------------------------- resolution
// Dynamic resolution: every 90 frames the median gap between frames is looked
// at. Slower than 21 ms (under about 48 frames a second) while the CPU's part
// of the frame is well under it (the GPU is what waits) lowers the pixel ratio
// a step of 0.25, down to half the screen's density (1 on a 2x screen) or
// 0.75. A step that did not make the frames quicker is taken back and the
// lowering rests for 30 s (the CPU was what waited after all). Quick frames
// for 9 s in a row try a step up again; a step up that makes them slow is
// taken back and the next try waits a minute. ?upplosning=1.5 holds a fixed
// ratio. A Mac or iPad that keeps up never leaves the full density.
export const RES = { max: RES_MAX, min: Math.max(0.75, RES_MAX * 0.5), ratio: RES_FIXED || RES_MAX, fixed: !!RES_FIXED, steps: [], gaps: [], cpus: [], quick: 0, rest: 0, upRest: 0, trial: null };
const RES_N = 90, RES_SLOW = 21, RES_QUICK = 17.5;
function setRatio(r, why, t) {
  RES.ratio = r;
  renderer.setPixelRatio(r);
  resize();
  RES.steps.push({ t: Math.round(t), ratio: r, why });
  if (RES.steps.length > 50) RES.steps.shift();
}
const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
export function adaptResolution(gap, cpu, now) {
  if (RES.fixed || !(gap > 0) || gap > 250) return;   // (a hidden tab, a pause in the frames)
  RES.gaps.push(gap); RES.cpus.push(cpu);
  if (RES.gaps.length < RES_N) return;
  const m = median(RES.gaps), c = median(RES.cpus);
  RES.gaps.length = 0; RES.cpus.length = 0;
  const tr = RES.trial;
  if (tr) {
    RES.trial = null;
    // a step down that did not help: back up, and rest
    if (tr.dir < 0 && m > tr.before * 0.92) { setRatio(tr.from, 'tillbaka: inte snabbare (' + m.toFixed(1) + ' ms)', now); RES.rest = now + 30000; return; }
    // a step up that made the frames slow: back down, and no new try for a minute
    if (tr.dir > 0 && m > RES_SLOW) { setRatio(tr.from, 'tillbaka: för långsamt (' + m.toFixed(1) + ' ms)', now); RES.upRest = now + 60000; return; }
  }
  if (m > RES_SLOW && c < 0.7 * m && RES.ratio > RES.min + 1e-6 && now > RES.rest) {
    RES.quick = 0;
    const from = RES.ratio;
    RES.trial = { dir: -1, from, before: m };
    setRatio(Math.max(RES.min, from - 0.25), 'ner: ' + m.toFixed(1) + ' ms, CPU ' + c.toFixed(1), now);
    return;
  }
  RES.quick = m < RES_QUICK ? RES.quick + 1 : 0;
  if (RES.quick >= 6 && RES.ratio < RES.max - 1e-6 && now > RES.upRest) {
    RES.quick = 0;
    const from = RES.ratio;
    RES.trial = { dir: 1, from, before: m };
    setRatio(Math.min(RES.max, from + 0.25), 'upp: ' + m.toFixed(1) + ' ms', now);
  }
}

// The water (water.js): the camera, the sun, the evening, the boats on it,
// and its mirror image drawn before the scene.
let waterT = 0;
function waterUpdate() {
  const dt = Math.max(0, Math.min(0.1, G.t - waterT));
  waterT = G.t;
  // the last mission's boat (beacons.js); the ferry poses itself (ferry.js)
  if (W.beacons && W.beacons.list) {
    for (const [id, b] of W.beacons.list) {
      const h = b.handle;
      if (!h || h.kind !== 'boat' || !h.pos) continue;
      const inf = b.info ? b.info() : null;
      water.boat('beacon' + id, { x: h.pos.x, z: h.pos.z, heading: (inf ? inf.heading : 0) * DEG, halfL: 9, halfB: 2.5 });
    }
  }
  water.update(dt, camera, { dusk: A.dusk ? A.dusk.k : 0, sun, sunBase: G.sunBase, sunDir: G.sunDir });
}
function waterReflect() {
  // Left out of the mirror image, for the time: the window boxes, pots and
  // signs by day (the lanterns among them are wanted at night), the closed
  // bridges' barricades far off and the farm's animals and fences (on land;
  // 170 of Skeppsholmen's 520 draw calls). And the backdrop's hole for the
  // area she is on is not cut there: its point-in-polygon test per pixel
  // doubled the mirror image's GPU time (9 against 4 ms on Skeppsholmen, M3
  // Max at 2x), and the area's own tiles stand where its blocks would.
  const bdU = W.backdrop && W.backdrop.mat && W.backdrop.mat.userData.u;
  water.calls = () => G.sceneCalls;
  water.samples = () => (post ? post.rt.samples : 0);   // (the mirror image shares the scene's pipelines: water.js REFL_SAMPLES)
  water.reflect(renderer, scene, camera, [A.dusk && A.dusk.k > 0.4 ? null : A.dressing && A.dressing.group, A.signs && A.signs.group, W.backdrop && W.backdrop.barricades, A.farm && A.farm.group], [bdU && bdU.uHoleN]);
}
