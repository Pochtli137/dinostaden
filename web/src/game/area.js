// The area she is in (region.js): its level, dressing, hiding spots, people,
// signs, doors, evening, director, missions and farm. The fields of A
// (state.js) are set here and nowhere else: enterRegion() drops the area
// (dropRegion) and builds the next, boot.js builds the first through the same
// functions.

import { note } from '../ryck.js';
import * as THREE from 'three';
import { Dressing } from '../dressing.js';
import { Crowd } from '../people.js';
import { groundAt, liftAt } from '../terrain.js';
import { cutUniforms, loadLevel } from '../level.js';
import { regionOf } from '../region.js';
import { farApply } from './far.js';
import { Hide } from '../hide.js';
import { extendCrowd } from '../follow.js';
import { Doors } from '../doors.js';
import { Dusk } from '../dusk.js';
import { Director } from '../director.js';
import { Farm } from '../farm.js';
import { GARD } from '../farm_missions.js';
import { Missions } from '../missions.js';
import { HJALP_MISSIONS } from '../hjalp_missions.js';
import { Announce } from '../announce.js';
import { Harbour } from '../harbour.js';
import { SideQuests } from '../sido/index.js';
import { Kastellholmen } from '../kastellholmen.js';
import { Brontos } from '../bronto.js';
import { Vaktare } from '../vaktare.js';
import { AIR } from '../look.js';
import { SKY, camera, envTex, hemi, outdoorEnv, pvs, renderer, scene, sun, water } from './render.js';
import { $, A, G, KVALL, ROUND, STAD_HELA, W, canvas, dinoPool, heroes, keysEl, log, params, rng, saves, setGoalLine, toast, lockPointer } from './state.js';
import { applyDirectorCap, removeDino, spawnDino } from './animals.js';
import { PROXY, buildCamProxy } from './camera/proxy.js';
import { loadBaked } from '../obstacles.js';
import { R } from './camera/re4.js';
import { inView } from './camera/common.js';

// ---------------------------------------------------------------- areas (region.js)
// The first area's level (level.js: the island, or the slice with ?stad=prov).
// progress (0..1): the start's tiles by their bytes (the loading screen's bar)
export async function loadFirstLevel(progress) {
  A.level = await loadLevel(renderer, outdoorEnv, undefined, { progress });
}
// Hiding spots (hide.js): on the island found with the nav window moved over each house and back.
export function buildHide() {
  A.hide = new Hide(A.level);
}
// The area's level into the scene: its tiles, facade and light (boot and enterRegion).
export async function attachLevel() {
  A.level.cutCam = camera.position;     // (a facade is cut only with the camera outside it or near it)
  A.level.regionId = A.region.id;
  A.level.aheadPvs = pvs;               // (what the upload ahead takes: city.js _aheadStep)
  scene.add(A.level.group);
  // the level's own things that stand where she walks (obstacles.js, baked: things.json)
  await loadBaked(A.level).catch((e) => console.warn('things', e));
  await A.level.setFacade(G.facade);
  applyVariantLight();
}
// The world (city.js parts): what is made per area is made per part that has it (the set's index says which), each
// over its own tiles and folder, and the game holds them as one.
const partView = (L, p) => ({ tiles: L.tiles.filter((t) => t.part === p), data: L.data, nav: L.nav, base: p.base, group: L.group, manifest: p.manifest });
class Several {
  constructor(list, parts, name) {
    this.list = list; this.parts = parts;
    this.group = new THREE.Group();
    this.group.name = name;
    for (const d of list) this.group.add(d.group);
  }
  of(t) { const i = this.parts.indexOf(t.part); return i >= 0 && this.list[i].byTile ? this.list[i].byTile.get(t.id) : undefined; }
  update(...a) { for (const d of this.list) d.update(...a); }
  setDusk(...a) { for (const d of this.list) if (d.setDusk) d.setDusk(...a); }
  stats() { const out = { parts: this.list.length }; for (const d of this.list) { const s = d.stats ? d.stats() : {}; for (const k in s) if (typeof s[k] === 'number') out[k] = (out[k] || 0) + s[k]; } return out; }
  dispose() { for (const d of this.list) d.dispose(); if (this.group.parent) this.group.parent.remove(this.group); }
}
export async function loadDressing() {
  const L = A.level;
  if (L && L.parts) {
    if (params.get('gatuliv') === '0') { A.dressing = null; return; }
    const parts = L.parts.filter((p) => p.index && p.index.dressing);
    const made = await Promise.all(parts.map((p) => Dressing.load(partView(L, p)).catch((e) => { console.warn('dressing', p.id, e); return null; })));
    const ok = parts.filter((p, i) => made[i]);
    A.dressing = ok.length ? new Several(made.filter(Boolean), ok, 'dressing') : null;
    if (A.dressing) scene.add(A.dressing.group);
    return;
  }
  // (an area without the files is not asked for them: two 404 in the console on every crossing)
  A.dressing = !A.region || !A.region.dressing ? null : await Dressing.load(A.level).catch((e) => { console.warn('dressing', e); return null; });
  if (A.dressing) scene.add(A.dressing.group);
}
// People where the area has them (city.json spawn.people; an empty list: none).
export function buildCrowd() {
  const sp = A.level.data.spawn || {};
  if (W.peopleAssets && !(Array.isArray(sp.people) && !sp.people.length)) A.crowd = new Crowd(scene, W.peopleAssets, A.level, rng, { busy: A.region.id === 'gamla_stan' });   // (twice the people: Gamla stan only)
  else A.crowd = null;
}
// Street signs, house numbers and shop signs (docs/stan-skyltar-bygge.md),
// when the island's manifest lists them (key "signs"; workflow
// wf_ef0072f1-f02 builds them into assets/city/). Without the key nothing
// loads. signs.js streams one mesh per shown tile on its own.
// Not waited for before the title: 4.1 MB the title does not need
// (docs/integration-utseende.md, rättningen R2). writeCredits() adds the
// signs' fonts once they are in.
export function loadSigns() {
  const L = A.level;
  if (L && L.parts) {
    const parts = L.parts.filter((p) => p.index && p.index.signs && p.manifest && p.manifest.signs);
    if (!STAD_HELA || !parts.length || params.get('skyltar') === '0') return;
    G.signsLoad = import('../signs.js').then(({ Signs }) => Promise.all(parts.map((p) => new Signs(renderer).load(p.base, p.manifest.signs))))
      .then((list) => {
        if (L !== A.level) { for (const s of list) s.dispose(); return false; }
        for (let i = 0; i < list.length; i++) list[i].attach(partView(L, parts[i]));
        A.signs = new Several(list, parts, 'signs');
        L.group.add(A.signs.group);
        writeCredits();
        return true;
      }).catch((e) => { console.warn('signs', e); A.signs = null; return false; });
    return;
  }
  if (!(STAD_HELA && A.level.manifest && A.level.manifest.signs && params.get('skyltar') !== '0')) return;
  G.signsLoad = import('../signs.js').then(({ Signs }) => new Signs(renderer).load(L.base || '/assets/city/', L.manifest.signs))
    .then((s) => { if (L !== A.level) { s.dispose(); return false; } A.signs = s; s.attach(A.level); writeCredits(); return true; })
    .catch((e) => { console.warn('signs', e); A.signs = null; return false; });
}
// The backdrop for this area: the island it replaces left out, and Gamla stan far off from elsewhere.
export function applyBackdrop() {
  // the world: the old backdrop is off (it draws its own Södermalm where the blocks stand, and its horizon ring
  // and barricades with it), and the far layer stands in its place (far.js; ?fjarr=0: nothing does)
  const world = !!(A.level && A.level.world);
  farApply({ scene, camera, water });
  if (!W.backdrop) return;
  W.backdrop.group.visible = !world;
  W.backdrop.level = A.level;
  // the evening (dusk.js): the backdrop's light follows its k and its lanterns
  W.backdrop.dusk = A.dusk;
  // the water's far haze is the backdrop's (backdrop.json "haze", ?dis=)
  water.uniforms.uHaze.value.copy(W.backdrop.mat.userData.u.uHaze.value);
  // the island it replaces, wider round the ferry's berth (ferry.js widenHole: the backdrop's shore stood up through her hull)
  let rings = (A.level && A.level.data && A.level.data.outline) || A.region.outline || null;
  // (the world of several regions: the outlines of every part that has one)
  if (A.level && A.level.parts) {
    rings = [];
    for (const p of A.level.parts) { const o = regionOf(p.id).outline; if (o && o.length) rings.push(...(typeof o[0][0] === 'number' ? [o] : o)); }
    if (!rings.length) rings = null;
  }
  W.backdrop.setHole(W.ferry && A.region.pier ? W.ferry.widenHole(A.region.id, rings) : rings);
  if (W.gamlaFar && W.gamlaFar.userData.noMat) { const m = W.backdrop.farMaterial(); W.gamlaFar.traverse((o) => { if (o.isMesh) o.material = m; }); W.gamlaFar.userData.noMat = false; }
  W.backdrop.setFar(A.region.id !== 'gamla_stan' ? W.gamlaFar : null);
}
// Gamla stan's silhouette (city.js silhouette.glb) on the hills, baked while
// the island's height model is still loaded: what she sees of it from another area.
function farSilhouette(L) {
  // (?takflyg=1: a shortcut leaves Gamla stan before the backdrop is in, and the flight would have no island to fly
  // to: the blocks are made all the same, and applyBackdrop() gives them the backdrop's material when it comes)
  if (!L || !L.silhouette || !(W.backdrop || W.takflyg)) return null;
  const g = new THREE.Group();
  g.name = 'gamla_stan_far';
  const mat = W.backdrop ? W.backdrop.farMaterial() : new THREE.MeshBasicMaterial({ visible: false });
  g.userData.noMat = !W.backdrop;
  L.silhouette.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  L.silhouette.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const src = o.geometry, P = src.attributes.position, n = P.count, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
      out[3 * i] = v.x; out[3 * i + 1] = v.y + liftAt(v.x, v.y, v.z); out[3 * i + 2] = v.z;
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(out, 3));
    if (src.attributes.color) ng.setAttribute('color', src.attributes.color.clone());
    if (src.index) ng.setIndex(src.index.clone());
    ng.computeBoundingSphere();
    const m = new THREE.Mesh(ng, mat);
    m.matrixAutoUpdate = false;
    m.userData.cameraIgnore = true;
    g.add(m);
  });
  g.userData.terrSkip = true;
  g.userData.cameraIgnore = true;
  return g;
}

// Everything that belongs to the area she leaves (main.js keeps the
// renderer, the heroine, the dinosaurs' bodies and models, the sound engine,
// the sky, the post-processing, the beacons' and effects' pools).
function dropRegion() {
  if (W.story && W.story.active) W.story.cancel();
  A.missions = null; A.missionsOn = false; A.missionBot = false;
  if (A.farm) { A.farm.dispose(); A.farm = null; }
  if (W.beacons) W.beacons.setTrailBase(null);
  if (A.side) { A.side.dispose(); A.side = null; }
  if (A.kastell) { A.kastell.dispose(); A.kastell = null; }
  if (A.bronto) { A.bronto.dispose(); A.bronto = null; }
  if (A.vaktare) { A.vaktare.dispose(); A.vaktare = null; }
  if (W.beacons) W.beacons.clear();
  for (const d of W.dinos.slice()) removeDino(d);
  W.dinos = [];
  for (const d of dinoPool) { d.trail = null; d._seedCache = null; d._wide = null; d.zone = undefined; d.spawnIndex = undefined; }
  A.director = null;
  // the evening stays as it is over the swap (the sky, the water and the backdrop read it every frame; a reset
  // here gave a few frames of daylight out on the water): regionDrama() hands it over to the next area's
  if (A.dusk) A.dusk.level = null;
  if (A.doors) { A.doors.dispose(); A.doors = null; }
  if (A.crowd) {
    const F = A.crowd._follow;
    if (F) {
      for (const p of F.list) { F.group.remove(p.model); p.model.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); }); }
      F.list.length = 0;
      scene.remove(F.group);
    }
    A.crowd.dispose();
    A.crowd = null;
  }
  A.hide = null;
  if (A.signs) { A.signs.dispose(); A.signs = null; }
  G.signsLoad = null;
  if (A.dressing) { A.dressing.dispose(); A.dressing = null; }
  if (W.breakFx) W.breakFx.reset();
  if (W.chimeLoop) { W.chimeLoop.stop(); W.chimeLoop = null; }
  if (W.starObj) W.starObj.visible = false;
  G.star = null; G.starFound = false;
  Object.assign(PROXY, { occ: null, state: 'none', meshes: -1, sig: null, cx: undefined, cz: undefined });
  PROXY.gen = (PROXY.gen || 0) + 1;
  G.fields = {}; G.fieldBuf = {}; G.fieldJob = null; G.fieldTodo = null; G.navGen = undefined; G.fieldT = -99; G.fieldCell = -1;
  G.zoneLive.clear(); G.zoneDead.clear(); G.insideWas = null;
  cutUniforms.uCutOn.value = 0; cutUniforms.uCutN.value = 0; cutUniforms.uFrontN.value = 0; cutUniforms.uDoorN.value = 0;
  if (W.sound) W.sound.setWalls([]);
  if (A.level) { scene.remove(A.level.group); if (A.level.dispose) A.level.dispose(); else if (A.level.stop) A.level.stop(); }
  A.level = null;
}

// Tear down the area she is in and build `id` (region.js). at: [x, z] where
// she comes in (the ferry's stop). Resolves with the ms it took.
export async function enterRegion(id, { at = null } = {}) {
  note('områdesbyte');
  const next = regionOf(id);
  const t0 = performance.now();
  const kNow = A.dusk ? A.dusk.k : 0, lanNow = A.dusk ? A.dusk.lanOn : 0;
  // nothing of the game runs on a half-built area (the ferry's crossing has its own phase)
  const was = G.phase;
  if (was === 'play') G.phase = 'loading';
  if (A.region.id === 'gamla_stan' && next.id !== 'gamla_stan' && !W.gamlaFar && A.level) W.gamlaFar = farSilhouette(A.level);
  // a frame between the stages, so the ferry goes on moving while the next area is built
  const breathe = () => new Promise((r) => requestAnimationFrame(() => r()));
  dropRegion();
  A.region = next;
  await breathe();
  const { CityLevel } = await import('../city.js');
  const pier = next.pier;
  A.level = await new CityLevel(next.base).load(renderer, outdoorEnv, { live: true, at: at || (pier ? [pier.x - pier.nx * 3, pier.z - pier.nz * 3] : null) });
  await breathe();
  await attachLevel();
  // its tiles darken with the evening from their first frame (the area before's evening until regionDrama())
  if (A.dusk) A.dusk.level = A.level;
  await loadDressing();
  await breathe();
  buildHide();
  await breathe();
  buildCrowd();
  loadSigns();
  await breathe();
  regionDrama();
  // the evening goes on where it was (dusk.js takes the light it finds as its base)
  A.dusk.set(kNow, 0);
  A.dusk.lanOn = lanNow;
  // the ferry's berth from this area's quay edge (also under way to it: the end of her way follows)
  if (W.ferry && next.pier && A.level.data) { W.ferry.fitted = A.level; W.ferry.fit(id, A.level.data); }
  applyBackdrop();
  buildCamProxy().catch((e) => { PROXY.building = false; console.warn('camera proxy', e); });
  const wx = at ? at[0] : pier ? pier.x : 0, wz = at ? at[1] : pier ? pier.z : 0;
  if (A.level.streetWallsNear) { W.sound.setWalls(A.level.streetWallsNear(wx, wz, 70)); G.wallsAt = { x: wx, z: wz }; }
  heroWeapons();
  if (was === 'play' && G.phase === 'loading') G.phase = 'play';
  const ms = Math.round(performance.now() - t0);
  G.regionStats = { id, ms };
  log({ type: 'game', name: 'region', id, ms });
  return ms;
}

// Has she been to Skeppsholmen: this session (the ferry took her), the pier's moment, or the profile
// (its areas, the farm begun, the old ending). The help line asks (hjalp_missions.js).
export function beenAcross() {
  if (G.across || W.areaMissions.skeppsholmen || (W.story && W.story.seen('brygga'))) return true;
  const p = saves.enabled && saves.current;
  return !!(p && (p.won || (p.areas && p.areas.skeppsholmen) || (p.regions && p.regions.skeppsholmen)));
}

// The area's missions are all done (round.js, ashore off the ferry): she
// walks it freely, as with ?uppdrag=0.
export function freeArea() {
  A.missions = null;
  setGoalLine('');
}

// The pistol only where the area has weapons (region.js weapons).
function heroWeapons() {
  const on = A.region.weapons !== false;
  for (const h of Object.values(heroes)) {
    const gun = h && h.muzzle && h.muzzle.parent;
    if (gun && !/hand/i.test(gun.name || '')) gun.visible = on;
    // and it stays away: what arms her again after a scene (hero.js armed) asks here first
    if (h) { h.unarmed = !on; if (!on) h.armed(false); }
  }
  // the keys' line: no aiming or shooting where there is nothing to shoot with
  for (const sp of keysEl.querySelectorAll('span')) if (/skjut|sikta/.test(sp.textContent)) sp.hidden = !on;
}

// The level for the audio engine: on the island only the street facades
// within 70 m of (x, z) (city.js streetWallsNear), not all 2 526.
export function soundLevel(x, z) {
  return A.level.streetWallsNear ? { ...A.level.data, walls: A.level.streetWallsNear(x, z, 70), wall_groups: null } : A.level.data;
}

// The area's own part of the drama: the followers, the doors, the evening,
// the director and the missions (boot and enterRegion). An area without
// spawn zones gets a calm director (director.js), and the missions run only
// where region.js says.
export function regionDrama() {
  if (A.crowd) extendCrowd(A.crowd, { hide: A.hide, log });
  W.dinoEnv.level = A.level;
  // Doors she can shut with R (doors.js): a shut door holds the raptors.
  A.doors = new Doors(scene, A.level, {
    sound: W.sound, log,
    onNavChanged: () => { G.fieldT = -99; G.fieldCell = -1; for (const d of W.dinos) { d.trail = null; d._seedCache = null; d._wide = null; } },
  });
  // the area before's evening gives the lights back to their base first: the new one takes them as it finds them
  if (A.dusk) A.dusk.reset(0);
  A.dusk = new Dusk({ renderer, scene, sun, hemi, sky: SKY, air: AIR, level: A.level, water });
  const still = A.region.quiet && A.level.partAt ? A.region.quiet : null;
  const quiet = still ? (x, z) => { const p = A.level.partAt(x, z); return !!p && still.includes(p.id); } : null;
  A.quiet = quiet;
  A.director = new Director({
    nav: A.level.nav, zones: A.level.data.spawn.dino_zones || A.level.data.spawn.dinos || [], rng,
    // (the world's quiet parts, region.js: nothing is sent to a place on Skeppsholmen, and nothing while she is there)
    spawn: quiet ? (type, x, z, ...rest) => (quiet(x, z) || (W.hero && quiet(W.hero.pos.x, W.hero.pos.z)) ? null : spawnDino(type, x, z, ...rest)) : spawnDino,
    remove: removeDino, sound: W.sound, log, level: A.level, crowd: A.crowd, dusk: A.dusk,
    fx: (n, o) => W.breakFx.fx(n, o),
    ring: A.level.data.city ? undefined : [25, 80],                // the slice is 56 x 82 m
  });
  applyDirectorCap();
  if (A.crowd) { const shout = A.crowd.shout.bind(A.crowd); A.crowd.shout = (p, t, s) => { shout(p, t, s); A.director.note({ type: 'scream', x: p.pos.x, z: p.pos.z }); }; }
  // missions only on the island and only with the followers (without them
  // mission 4 always failed and 7 and 9 hung, domarna 2026-10-29)
  A.missionsOn = STAD_HELA && (A.region.missions || !!A.level.data.farm) && params.get('uppdrag') !== '0' && !!(A.crowd && A.crowd.scripted);
  A.missionBot = A.missionsOn && params.get('uppdrag') === 'test';
  if (STAD_HELA && A.region.missions && params.get('uppdrag') !== '0' && !A.missionsOn) console.warn('uppdragen av: crowd.scripted saknas');
  A.missions = null;
  // the farm (Skeppsholmen): its animals (their models load in the background), and its own
  // missions with the minigames on their places (farm_missions.js)
  if (A.level.data.farm) { A.farm = new Farm({ scene, level: A.level, sound: W.sound, log, rng, remove: removeDino }); A.farm.load(); A.farm.guests = G.boarded || null; W.beacons.setTrailBase(GARD.TRAIL_BASE); }
  if (A.missionsOn) A.missions = new Missions({
    level: A.level, scene, sound: W.sound, beacons: W.beacons, director: A.director, crowd: A.crowd, hide: A.hide, rng, log, dusk: A.dusk,
    spawn: spawnDino,
    teleport: (x, z, hd) => window.__game.teleport(x, z, hd),
    setLine: setGoalLine, onEnd: ROUND.end, onFail: ROUND.fail,
    // Gamla stan: helping its people (hjalp_missions.js, Kim 2026-12-29); the evening's five with ?uppdrag=kvall
    ...(!A.farm && A.region.id === 'gamla_stan' && !KVALL ? { list: HJALP_MISSIONS } : {}),
    ...(A.farm ? A.farm.missionOptions({ camera, canvas, doors: A.doors, log, hero: () => W.hero, teleport: (x, z, hd) => window.__game.teleport(x, z, hd), setPhase: (p) => { G.phase = p; if (p === 'play') G.camSnap = true; },
      phase: () => G.phase, saves, lift: (x, z) => groundAt(x, z) - (G.terrLift || 0) }) : {}),
  });
  if (A.missions) {
    // the mission's name large when it begins (?titlar=0 off), and the quiet
    // by the water at the end of Båten (?hamn=0: the old ending). Made once
    // and kept over the areas; the evening is the area's.
    // the story's moments between two missions (story.js)
    A.missions.interlude = (done, next, go) => {
      const held = !!(W.story && W.story.interlude(done, next, go));
      // Mormor's "nu kan du komma" counts as come also when the story is off (the tests): the line reads it (hjalp_missions.js)
      if (done && done.id === 'hjalpen' && W.story) W.story.mark('sms5');
      return held;
    };
    // what the help line reads its place from (hjalp_missions.js helpState)
    if (A.missions.list.line === 'hjalpen') A.missions.help = {
      side: () => A.side,
      across: () => beenAcross(),
      sms: () => !!(W.story && W.story.seen('sms5')),
      seen: (x, z) => inView(x, z, 2),
    };
    // (a mission with title: false has no name over the screen: the help line is not a row of missions)
    if (params.get('titlar') !== '0') { if (!W.announce) W.announce = new Announce(); A.missions.onTitle = (m, i, n) => { if (m.title !== false) W.announce.mission(m, i, n); }; }
    if (params.get('hamn') !== '0') {
      if (!W.harbour) {
        W.harbour = new Harbour({
          scene, sound: W.sound, dusk: A.dusk, announce: W.announce, hero: () => W.hero, dinos: () => W.dinos, log, setPhase: (p) => { G.phase = p; },
          // her heading in the scene is the steering's too (hero.js takes ctx.body in RE4), so she turns without stepping
          setBody: (hd) => { R.body = hd; R.qt = null; R.pendingTurn = 0; },
        });
      }
      W.harbour.dusk = A.dusk;
      W.harbour.onPhone = () => !!(W.story && W.story.harbourPhone());
      A.missions.harbour = W.harbour;
    }
  }
  // Kastellholmen's flag, wreck, guns and board (kastellholmen.js): before the side quests, which use them
  if (STAD_HELA && A.region.id === 'skeppsholmen' && params.get('kastell') !== '0') A.kastell = new Kastellholmen({ scene, nav: A.level.nav, level: A.level, sound: W.sound, hero: () => W.hero, odla: params.get('tornodla') !== '0' });
  // the brontosaurs that browse the trees (bronto.js): peaceful, not among W.dinos; ?bronto=0 without them
  if (STAD_HELA && A.region.id === 'skeppsholmen' && params.get('bronto') !== '0') A.bronto = new Brontos({ scene, camera, renderer, level: A.level, sound: W.sound, hero: () => W.hero });
  // the guardian on Kastellholmsbron and its program (vaktare.js); ?vaktare=0 without it
  if (STAD_HELA && A.region.id === 'skeppsholmen' && params.get('vaktare') !== '0') {
    A.vaktare = new Vaktare({
      scene, level: A.level, sound: W.sound, hero: () => W.hero, saves, log, toast, phase: () => G.phase, setPhase: (p) => { G.phase = p; }, lock: () => lockPointer(),
      lift: (x, z) => groundAt(x, z) - (G.terrLift || 0),
      turn: (hd) => { R.body = hd; R.qt = null; R.pendingTurn = 0; G.camHeading = G.ctrlHeading = hd; },
      env: envTex,
      scale: +params.get('vaktskala') || 0,   // ?vaktskala=1.5: another size than VAKT.SCALE, for comparing
    });
  }
  sideQuests();
}

// The side quests (sido/index.js, docs/sidouppdrag.md): each area's own (a
// quest's `region`, Gamla stan where it has none; Kastellholmen's adventures
// are Skeppsholmen's, docs/kastellholmen.md), with the area's people, off
// with ?sido=0. Built in every area with people, also one without quests of
// its own (the album of postcards is the manager's). Their people load in
// the background.
function sideQuests() {
  A.side = null;
  if (!(STAD_HELA && params.get('sido') !== '0' && A.crowd && A.crowd.assets)) return;
  A.side = new SideQuests({
    region: A.region.id, kastell: A.kastell, farm: () => A.farm, dusk: () => A.dusk, env: envTex,
    scene, camera, level: A.level, crowd: A.crowd, sound: W.sound, beacons: W.beacons, rng, log, setLine: setGoalLine, saves, heroes, canvas,
    hero: () => W.hero, teleport: (x, z, hd) => window.__game.teleport(x, z, hd),
    setPhase: (p) => { G.phase = p; if (p === 'play') G.camSnap = true; }, phase: () => G.phase,
    main: () => A.missions, dinos: () => W.dinos, removeDino, lift: (x, z) => groundAt(x, z) - (G.terrLift || 0),
    pause: (on) => ROUND.pause && ROUND.pause(on), riding: () => !!(W.rides && W.rides.riding),
    takflyg: () => W.takflyg || null,
  });
  A.side.load().catch((e) => console.warn('side quests', e));
}

// Sun, exposure and tone mapping from the level manifest's lighting for the
// current facade.
export function applyVariantLight() {
  const L = A.level.lighting();
  const s = L.sun;
  const catcher = A.level.group.getObjectByName('shadow_catcher');
  if (s) {
    if (Array.isArray(s.color)) sun.color.setRGB(s.color[0], s.color[1], s.color[2]);
    sun.intensity = s.intensity || 2.4;
    hemi.color.setHex(0xdfe8f2); hemi.groundColor.setHex(0x8a7560); hemi.intensity = 1.25;
    G.sunDir = A.level.sunDir();
    if (catcher) catcher.material.opacity = 0.38;
  } else {
    // Overcast (the photo facade's default): no sun on the figures, the sky
    // from the manifest instead, and a soft contact shadow straight down.
    sun.intensity = 0;
    const f = L.figures || {};
    if (Array.isArray(f.hemisphere_sky)) hemi.color.setRGB(...f.hemisphere_sky);
    if (Array.isArray(f.hemisphere_ground)) hemi.groundColor.setRGB(...f.hemisphere_ground);
    if (f.intensity) hemi.intensity = f.intensity;
    G.sunDir = new THREE.Vector3(0.05, 1, 0.05).normalize();
    if (catcher) catcher.material.opacity = 0.22;
  }
  // Outdoor light on the figures; indoorLight() dims it inside a house.
  G.sunBase = sun.intensity;
  G.hemiBase = hemi.intensity;
  // Sky and air colour (look.js AIR: the horizon and the far haze). three.js draws both after tone mapping, so the
  // manifest's HDR horizon (2.95, 3.68, 4.21) came out as pure white (judge
  // M6). Use the sky as the Cycles pilot renders show it after AgX instead
  // (sRGB, measured: the brightest 0.5 % of the top 300 rows of
  // pilot_vasterlanggatan_blender.png and _photo.png).
  const disp = s ? [223, 215, 203] : [222, 215, 209];
  SKY.setRGB(disp[0] / 255, disp[1] / 255, disp[2] / 255, THREE.SRGBColorSpace);
  AIR.copy(SKY);
  // AgX like the Blender bakes (manifest lighting.toneMapping); measured closer to
  // the Cycles pilot renders than ACES in both facades (docs/slice-ihop.md).
  // ?ton=aces keeps the old look for comparison.
  const tm = params.get('ton') || (L.toneMapping === 'AgX' ? 'agx' : 'aces');
  renderer.toneMapping = tm === 'aces' ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
  const ex = parseFloat(params.get('exponering') || '');
  // The manifest's exposure belongs to the baked lightmaps; an unbaked level
  // is lit by the realtime sun and would burn out at it.
  const baked = A.level.bakedCount() > 0;
  // The manifest's exposure matches the Cycles pilot render; in three.js it
  // gave the puts facade twice the Cycles mean luminance (0.499 against
  // 0.250, the photo 0.447; judge M6). EXPOSURE_TRIM brings puts down to the
  // photo's level, measured with blender/cache/slice_domare_skript/compare.py.
  const trim = A.level.facade === 'puts' ? EXPOSURE_TRIM_PUTS : 1;
  renderer.toneMappingExposure = Number.isFinite(ex) ? ex : ((baked && L.toneMappingExposure) || 1) * trim;
}

const EXPOSURE_TRIM_PUTS = 0.82;

export function writeCredits() {
  const names = (list) => [...new Set(list.map((c) => c.author).filter((a) => a && !/dinostaden|okänd/i.test(a)))];
  const lc = A.level.manifest.credits || [];
  const photographers = names(lc.filter((c) => /mapillary|BY-SA/i.test((c.url || '') + (c.license || ''))));
  const parts = [
    `Fasadfoton: Mapillary-fotograferna${photographers.length ? ' ' + photographers.slice(0, 6).join(', ') : ''} (CC BY-SA 4.0)`,
    'Karta: © OpenStreetMap-bidragsgivarna (ODbL)',
    'Figurer: Quaternius (CC0)',
    'Texturer: Poly Haven (CC0)',
  ];
  const sfx = names(W.sound.sfxCredits);
  if (sfx.length) parts.push('Ljud: ' + sfx.join(', ') + ' (CC0, CC BY, CC BY-SA, public domain)');
  const mus = names(W.sound.musicCredits);
  if (mus.length) parts.push('Musik: ' + mus.join(', '));
  const fonts = A.signs && A.level.manifest.signs ? (A.level.manifest.signs.credits || []).map((c) => c.title).filter(Boolean) : [];
  if (fonts.length) parts.push('Typsnitt på skyltarna: ' + fonts.join(', ') + ' (SIL OFL 1.1)');
  // Per work (title, licence, source, adaptation) on krediter.html.
  const el = $('credits');
  // the title shows the link only (Kim 2026-12-06: the long lines taken away); the names per work are on krediter.html
  el.textContent = '';
  el.title = parts.join(' · ');
  const a = document.createElement('a');
  a.href = '/krediter.html'; a.target = '_blank'; a.rel = 'noopener';
  a.textContent = 'Erkännanden';
  el.appendChild(a);
}
