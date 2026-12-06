// The island with the signs (web/tests/skyltar.html), for the sign builder's frames (tools/signs/shots.mjs).
//   ?sign=<id>        stand in front of that sign (signs.json id: s0300, k012) or a shop (shop:<name>)
//   &d=10             metres out along its normal; &side=0 sideways along the wall (m)
//   &vy=1.75          camera height; &re4=1: the hero stands d m out, the camera 2.6 m behind and 0.6 m right of
//                     her, 1.75 m up, looking past her at the sign (a dark stand-in figure is drawn)
//   &cam=x,y,z&look=x,y,z   any camera
//   &gamla=0          hide the tiles' old shop boards and gold text (materials 'gold' and 'signboard'), as the
//                     tiles will look once Blender builds them without (blender/city_signs.py)
//   &skymning=k       dusk 0..1 on the signs, the tiles' lightmaps and the sky (a rough stand-in for dusk.js)
//   &signs=0          without the signs
// window.__skyltar = { ready, info, measure(id) }
import { CityLevel, THREE } from '/src/city.js';
import { Signs } from './signs.js';

const q = new URLSearchParams(location.search);
const W = +(q.get('w') || 1280), H = +(q.get('h') || 720);
// the live island since the swap (city_next/ is only there while a build runs); &base=/assets/city_next/ for a build
const SIGNS_BASE = q.get('base') || '/assets/city/';
let KEY = { json: 'signs/signs.json', atlas: 'signs/glyphs.png', metrics: 'signs/glyphs.json', scale: 1.8 };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(+(q.get('dpr') || 1));
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const SKY = new THREE.Color().setRGB(223 / 255, 215 / 255, 203 / 255, THREE.SRGBColorSpace);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 60, 210);
const camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 2500);
const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const level = await new CityLevel().load(renderer, env);
scene.add(level.group);
const L = level.lighting();
const EXPO = (L.toneMappingExposure || 1) * 0.82;   // EXPOSURE_TRIM_PUTS in main.js
renderer.toneMappingExposure = EXPO;
if (level.manifest.fog) { scene.fog.near = level.manifest.fog.near; scene.fog.far = level.manifest.fog.far; }
const sun = new THREE.DirectionalLight(0xffffff, 0);
if (L.sun) { sun.color.fromArray(L.sun.color); sun.intensity = L.sun.intensity; }
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xdfe8f2, 0x8a7560, 1.25);
scene.add(hemi);
await level.setFacade(q.get('facade') === 'foto' ? 'foto' : 'puts');

if (level.manifest.signs && SIGNS_BASE === '/assets/city/') KEY = level.manifest.signs;   // the scale the game uses
let signs = null;
if (q.get('signs') !== '0') {
  signs = await new Signs(renderer).load(SIGNS_BASE, KEY);
  signs.attach(level);
}
const data = signs ? signs.data : await (await fetch(SIGNS_BASE + KEY.json)).json();

// ---- where to stand
function find(id) {
  if (id.startsWith('shop:')) {
    const r = data.shops.find((s) => s.name === id.slice(5) && s.pos);
    return r && { pos: r.pos, n: r.double_sided ? r.normal : r.normal, rec: r };
  }
  const r = data.signs.find((s) => s.id === id && s.pos) || data.numbers.find((s) => 'n' + s.number === id && s.pos);
  return r && { pos: r.pos, n: r.normal, rec: r };
}
const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.2, 4, 12), new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.7 }));
fig.visible = false;
scene.add(fig);
let target = null;
// free walking distance from a point along a direction (the level's walls), so the camera never ends in a house
function free(x, z, dx, dz, max) {
  // every wall of the level, brute force (a few thousand, once per page)
  let best = max;
  const bx = x + dx * max, bz = z + dz * max;
  for (const w of level.data.walls.concat(level.data.boundary || [])) {
    const [x1, z1, x2, z2] = w.length === 4 ? w : [w[0][0], w[0][1], w[1][0], w[1][1]];
    const ex = x2 - x1, ez = z2 - z1, rx = bx - x, rz = bz - z;
    const den = rx * ez - rz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - x) * ez - (z1 - z) * ex) / den, u = ((x1 - x) * rz - (z1 - z) * rx) / den;
    if (t > 1e-4 && t <= 1 && u >= 0 && u <= 1) best = Math.min(best, t * max);
  }
  return best;
}
let sid = q.get('sign');
if (sid === 'auto10') {
  // the nth plate with a name, numbers and a block, 10 m of street straight in front (a square or a long street)
  const nth = +(q.get('nth') || 0);
  const ok = data.signs.filter((r) => r.pos && r.type === 'gatunamn' && r.numbers && r.kvarter && !/[åäöÅÄÖ]/.test(r.street[0]))
    .filter((r) => free(r.pos[0] + r.normal[0] * 0.1, r.pos[2] + r.normal[2] * 0.1, r.normal[0], r.normal[2], 14) >= 11.5);
  sid = ok[nth % ok.length].id;
}
if (sid) {
  const f = find(sid);
  if (f) {
    target = f;
    const n = new THREE.Vector3(f.n[0], 0, f.n[2]).normalize();
    const t = new THREE.Vector3(0, 1, 0).cross(n);
    const p = new THREE.Vector3(...f.pos);
    // clamp to the street: out along the normal, then sideways along the wall
    // in the re4 frames the camera stands 2.6 m behind her: keep that inside the street too
    const d = Math.min(+(q.get('d') || 10), free(p.x + n.x * 0.1, p.z + n.z * 0.1, n.x, n.z, 40) - (q.get('re4') === '1' ? 3.4 : 0.6));
    const sw = +(q.get('side') || 0);
    const ox = p.x + n.x * d, oz = p.z + n.z * d;
    const side = Math.sign(sw) * Math.min(Math.abs(sw), Math.max(0, free(ox, oz, t.x * Math.sign(sw || 1), t.z * Math.sign(sw || 1), 20) - 0.8));
    if (q.get('re4') === '1') {
      // the hero d m out, facing the sign; the camera 2.6 m behind her, 0.6 m to her right, 1.75 m up
      const hero = p.clone().setY(0).addScaledVector(n, d).addScaledVector(t, side);
      const fwd = p.clone().setY(0).sub(hero).normalize();
      const right = fwd.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
      camera.position.copy(hero).addScaledVector(fwd, -2.6).addScaledVector(right, 0.6).setY(1.75);
      const look = hero.clone().addScaledVector(fwd, 10).addScaledVector(right, 0.3).setY(1.3);
      // tilt up to keep the sign in frame when it is close (as the game's free look would)
      look.y = +(q.get('ly') || 1.3);
      camera.lookAt(look);
      fig.position.copy(hero).setY(0.82);
      fig.visible = true;
    } else {
      camera.position.copy(p).addScaledVector(n, d).addScaledVector(t, side).setY(+(q.get('vy') || 1.75));
      camera.lookAt(p);
    }
  }
} else if (q.get('cam')) {
  camera.position.fromArray(q.get('cam').split(',').map(Number));
  camera.lookAt(new THREE.Vector3().fromArray((q.get('look') || '0,0,0').split(',').map(Number)));
} else {
  const sp = level.data.spawn.hero.pos;
  camera.position.set(sp[0], 1.75, sp[1] + 3);
  camera.lookAt(sp[0], 1.5, sp[1] - 10);
}
level.setFocus(camera.position.x, camera.position.z, camera.position.x, camera.position.z);
sun.position.copy(camera.position).addScaledVector(level.sunDir(), 60);
sun.target.position.copy(camera.position);

// ---- the tiles' old boards and gold text, hidden on request
function hideOld() {
  if (q.get('gamla') !== '0') return;
  level.group.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (/^(gold|signboard)/.test(m.name || '')) m.visible = false;
  });
}

// ---- dusk, roughly as dusk.js does it (sun, sky, exposure, lightmaps) so the signs can be seen against it
const k = +(q.get('skymning') || 0);
function applyDusk() {
  if (!k) return;
  sun.intensity = (L.sun ? L.sun.intensity : 2.4) * Math.pow(1 - k, 1.5);
  hemi.intensity = 1.25 + (0.35 - 1.25) * k;
  renderer.toneMappingExposure = EXPO * (1 + (0.5 - 1) * k);
  const night = new THREE.Color(0x1b2333);
  scene.background = SKY.clone().lerp(night, k);
  scene.fog.color.copy(scene.background);
  for (const e of level.lightmapped) if (e.m && e.m.lightMap && !e.m.userData.duskDone) { e.m.lightMapIntensity *= 1 + (0.2 - 1) * k; e.m.userData.duskDone = true; }
  if (signs) signs.setDusk(k);
}

async function settle(maxMs = 90000) {
  const s = performance.now();
  while (performance.now() - s < maxMs) {
    renderer.render(scene, camera);
    await new Promise((r) => requestAnimationFrame(r));
    const near = level.tiles.filter((t) => t.dist < 150);
    if (near.length && near.every((t) => t.state === 'shown' || t.state === 'failed') && !level._reveal.length && !level._uploads.length) break;
  }
  if (signs) signs.update();
  hideOld();
  applyDusk();
  for (let i = 0; i < 4; i++) { renderer.render(scene, camera); await new Promise((r) => requestAnimationFrame(r)); }
}
await settle();

// Screen box of a sign's plate, for the legibility measurement: the corners of its first glyph and its plate.
function measure() {
  if (!target) return null;
  const r = target.rec;
  const n = new THREE.Vector3(r.normal[0], 0, r.normal[2]).normalize();
  const u = new THREE.Vector3(0, 1, 0).cross(n);
  const c = new THREE.Vector3(...r.pos);
  const [w, h] = r.size;
  const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => c.clone().addScaledVector(u, a).add(new THREE.Vector3(0, b, 0)).project(camera)).map((v) => [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]);
  // the name's cap height on screen: 0.28 H of the plate, at the plate's left margin
  const capW = 0.28 * h;
  const base = c.clone().addScaledVector(u, -w / 2 + 0.16 * h).add(new THREE.Vector3(0, h / 2 - 0.42 * h, 0));
  const top = base.clone().add(new THREE.Vector3(0, capW, 0));
  const pb = base.clone().project(camera), pt = top.clone().project(camera);
  return { plate: pts, capPx: Math.abs(pb.y - pt.y) / 2 * H, capBase: [(pb.x + 1) / 2 * W, (1 - pb.y) / 2 * H], capTop: [(pt.x + 1) / 2 * W, (1 - pt.y) / 2 * H], dist: camera.position.distanceTo(c) };
}

renderer.info.reset();
renderer.render(scene, camera);
const info = {
  sign: sid, rec: target && target.rec, cam: camera.position.toArray().map((v) => +v.toFixed(2)),
  renderer: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
  signs: signs && { ...signs.stats, meshes: signs.meshes.size },
  measure: measure(),
};
window.__skyltar = { ready: true, info, measure, camera, scene, renderer, level, signs, render: () => renderer.render(scene, camera) };
