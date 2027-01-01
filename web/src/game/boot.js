// Loading: the first area's level, the figures, the dinosaurs, the people's
// models, the sounds, the drama's pieces and every warm-up before the title.

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makeSky } from '../look.js';
import { Backdrop } from '../backdrop.js';
import { Sound } from '../sound.js';
import { withTimeout } from '../audio/timeout.js';
import { loadPeople } from '../people.js';
import { Hero } from '../hero.js';
import { Dino, DinoKind } from '../dinos.js';
import { Fx } from '../fx.js';
import { Darts, extendFlee } from '../foam.js';
import { RegionMusic } from '../regionmusic.js';
import { FERRY, Ferry } from '../ferry.js';
import { BreakFx, extendDino } from '../breakin.js';
import { Beacons, loadMissionSfx } from '../beacons.js';
import { LOOK_SKY, beaconLight, beaconSpot, camera, envTex, outdoorEnv, renderer, scene, water } from './render.js';
import { HairWind } from '../hairwind.js';
import { $, A, BLASTER, G, KVALL, W, canvas, goneQueue, heroes, kinds, log, params, saves, setGoalLine } from './state.js';
import { applyBackdrop, attachLevel, buildCrowd, buildHide, loadDressing, loadFirstLevel, loadSigns, regionDrama, soundLevel, writeCredits } from './area.js';
import { buildStar, showTitle, start } from './round.js';
import { placeFerry } from './ferryflow.js';
import { PROXY, buildCamProxy } from './camera/proxy.js';
import { R } from './camera/re4.js';
import { Story } from '../story.js';
import { Svan } from '../svanodla.js';
import { Flyg } from '../flygodla.js';
import { Bike } from '../bike.js';
import { Car, Garage, Motorcycle } from '../vehicles.js';
import { Spark } from '../spark.js';
import { groundAt, liftAt, rideLiftOf } from '../terrain.js';
import { berthAt, berthGangway } from '../ferry.js';
import { REGIONS } from '../region.js';
import { inView } from './camera/common.js';
import { loadScreen } from '../loadscreen.js';

// ---------------------------------------------------------------- loading
// the figures are meshopt-compressed (tools/figures/pack_figures.py)
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const loadGltf = (url) => gltfLoader.loadAsync(url).catch((e) => { console.warn('missing ' + url, e.message || e); return null; });

function envOnFigures(root, eyesOnly) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const eyes = /eye/i.test(m.name) || /eye/i.test(o.name);
      if (eyesOnly && !eyes) continue;
      m.envMap = envTex;
      m.envMapIntensity = eyes ? 1.2 : 0.35;
      m.needsUpdate = true;
    }
  });
}

export async function boot() {
  // the loading screen's bar: the steps below, the first tiles by their bytes (city.js)
  loadScreen.step('level');
  await loadFirstLevel((f) => loadScreen.sub(f));
  // the island streams only the start's tiles until the title is up
  if (A.level.hold && params.get("hold") !== "0") A.level.hold();
  await attachLevel();
  if (LOOK_SKY) { W.sky = makeSky(A.level.lighting(), G.sunDir); scene.add(W.sky); water.setSky(W.sky.uniforms); }
  // window boxes, pots, hollyhocks, downpipes, shop signs and lanterns (dressing.js)
  loadScreen.step('dressing');
  await loadDressing();
  loadScreen.step('hide');
  // Hiding spots (hide.js) before the people: on the island they are found
  // with the nav window moved over each house and back (about 9 moves).
  buildHide();

  W.sound = await Sound.create(log);
  const sp0 = A.level.data.spawn.hero.pos;
  // the one-shots before the title (AAC, about 2.5 MB), the loops (12 MB of
  // WAV: ambience, murmur, chime, heartbeat) after it (sound.loadRest)
  const soundLoad = W.sound.load(soundLevel(sp0[0], sp0[1]), 'oneshots');
  G.wallsAt = { x: sp0[0], z: sp0[1] };

  const peopleLoad = loadPeople('/assets/', gltfLoader).catch((e) => { console.warn('people', e); return null; });
  loadScreen.step('figures');
  let figs = 0;
  const fig = (url) => loadGltf(url).then((g) => { loadScreen.sub(++figs / 9); return g; });
  W.speeds = await fetch('/assets/anims/speeds.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  loadScreen.sub(++figs / 9);
  const [girl, boy, girlClips, boyClips, raptor, trex, trike, star] = await Promise.all([
    fig('/assets/hero_girl15.glb'), fig('/assets/hero_boy15.glb'),
    fig('/assets/anims/hero_girl15_clips.glb'), fig('/assets/anims/hero_boy15_clips.glb'),
    fig('/assets/raptor.glb'), fig('/assets/trex.glb'), fig('/assets/trike.glb'),
    fig('/assets/star.glb'),
  ]);
  heroes.tjej = new Hero('tjej', girl, girlClips, W.speeds, 'girl15');
  heroes.kille = new Hero('kille', boy, boyClips, W.speeds, 'boy15');
  for (const h of Object.values(heroes)) { envOnFigures(h.model, false); scene.add(h.model); }
  // the teens' eyes: a softer sky in them, else the reflection covers the iris and they look pale and staring
  for (const h of Object.values(heroes)) h.model.traverse((o) => { if (o.isMesh && /eye/i.test(o.name) && !/brow/i.test(o.name)) o.material.envMapIntensity = 0.4; });
  // the wind in their hair (hairwind.js): on the ferry's deck under way, and at the quay in Båten
  for (const h of Object.values(heroes)) h.wind = new HairWind(h.model, h.kind);
  for (const [n, g] of Object.entries({ raptor, trex, trike })) {
    if (!g) continue;
    kinds[n] = new DinoKind(n, g, W.speeds);
    envOnFigures(g.scene, false);
  }
  W.fx = new Fx(scene);
  if (BLASTER) W.darts = new Darts(scene);
  buildStar(star);
  loadScreen.step('people');
  const people = await peopleLoad;
  if (people) {
    for (const v of Object.values(people.variants)) envOnFigures(v.gltf.scene, false);
    W.peopleAssets = people;
  }
  buildCrowd();
  loadScreen.step('sounds');
  // every sound has its own limit (engine.js fetchSfx); this one is for the whole step
  await withTimeout(soundLoad, 45000, 'the sounds before the title');
  const m = params.get('musik') || W.sound.musicDefault;
  if (m) W.sound.setMusic(m);
  W.rmusic = new RegionMusic(W.sound, params);
  W.sound.setAcoustics(G.acoustics);
  loadScreen.step('drama');
  await bootDrama();
  loadScreen.step('last');
  loadSigns();
  // the story's moments and its two props (story.js, 118 kB)
  W.story = new Story({
    scene, sound: W.sound, saves, log, params, kvall: KVALL, env: {
      hero: () => W.hero, area: () => A,
      // how many she has helped in Gamla stan, for Mormor's words on the pier (the profile's, else this session's: round.js keeps it over the crossing)
      helped: () => G.helped || 0,
      phase: (p) => { if (p !== undefined) G.phase = p; return G.phase; },
      teleport: (x, z, hd) => window.__game.teleport(x, z, hd),
      setBody: (hd) => { R.body = hd; R.qt = null; R.pendingTurn = 0; },
      setLine: setGoalLine, groundAt, liftAt, terrLift: () => G.terrLift || 0,
      // what a thing in her hand is lifted by: as her own parts where she rides the hills as one piece (terrain.js rideAs)
      heroLift: (x, y, z) => (W.hero && W.hero.model.userData.terrRide ? rideLiftOf(W.hero.model, x, y, z) : liftAt(x, y, z)),
      areaMissions: (id) => W.areaMissions[id],
      gangway: (id) => { if (!A.level || !REGIONS[id] || !REGIONS[id].pier) return null; const b = berthAt(A.level.data, REGIONS[id].pier), g = berthGangway(b); return { x: g.x, z: g.z, nx: b.nx, nz: b.nz }; },
    },
  });
  await W.story.load(loadGltf);
  // Djurgårdsfärjan at the pier (ferry.js), open once Skeppsholmen is
  if (+params.get('farjetid') > 0) FERRY.CROSS_S = +params.get('farjetid');   // s for a crossing (measuring)
  W.ferry = new Ferry({ scene, sound: W.sound, envTex: outdoorEnv, log });
  placeFerry();
  // the swan lizard that comes up beside her out on the water (svanodla.js)
  W.svan = new Svan({ scene, camera, canvas, ferry: () => W.ferry, hero: () => W.hero, sound: W.sound, saves, log, params, setLine: setGoalLine });
  // the pterosaur that flies past the ferry (flygodla.js): after the swan lizard's stretch of the way
  W.flyg = new Flyg({ scene, camera, renderer, ferry: () => W.ferry, hero: () => W.hero, svan: () => W.svan, sound: W.sound, log, params });
  // the roof flight (docs/takflyg.md): a prototype behind ?takflyg=1; without the switch nothing of it is loaded
  if (params.get('takflyg') === '1') { const { TakflygHost } = await import('../takflyg/index.js'); W.takflyg = new TakflygHost(); }

  // the bicycle outside Gamla Stans Cykel (bike.js); the game goes on without it if the model fails
  // (other: she rides one at a time)
  const rideEnv = { area: () => A, hero: () => W.hero, phase: () => G.phase, lift: (x, z) => groundAt(x, z) - (G.terrLift || 0), other: (v) => !!(W.rides && W.rides.list.some((o) => o !== v && o.riding)) };
  W.bike = new Bike({ scene, sound: W.sound, log, env: rideEnv });
  await W.bike.load(gltfLoader, envTex).catch((e) => { console.warn('cykel', e); });
  // the motorcycle at Mynttorget and the car at Slussen (vehicles.js), and the three as one for the frame
  const moto = new Motorcycle({ scene, sound: W.sound, log, env: rideEnv }), car = new Car({ scene, sound: W.sound, log, env: rideEnv });
  // the kick scooter by Mormor's house on Skeppsholmen (spark.js): the same class, its own area
  const spark = new Spark({ scene, sound: W.sound, log, env: rideEnv });
  await Promise.all([moto.load(gltfLoader, envTex).catch((e) => { console.warn('motorcykel', e); }), car.load(gltfLoader, envTex).catch((e) => { console.warn('bil', e); }), spark.load(gltfLoader, envTex).catch((e) => { console.warn('spark', e); })]);
  W.rides = new Garage([W.bike, moto, car, spark]);
  // Cars on the car streets of Gamla stan (Kim 2027-01-02: "och vi behöver bilar på de bilgatorna i gamla stan."):
  // the traffic's cars (traffic.js), where she is in Gamla stan: the area, or that part of the world (?varld=1).
  // ?trafik=1: all of it wherever she is, cyclists and vehicles to take too (until Kim has seen them). ?trafik=0: none.
  const trafik = params.get('trafik');
  const inGamlaStan = (x, z) => (A.region.world ? !!(A.level && A.level.partAt && (A.level.partAt(x, z) || {}).id === 'gamla_stan') : A.region.id === 'gamla_stan');
  if (trafik !== '0') W.traffic = await import('../traffic.js').then(({ Traffic }) => new Traffic({ scene, sound: W.sound, log, env: rideEnv, envTex, loader: gltfLoader, garage: W.rides, people: () => W.peopleAssets, all: trafik === '1', where: inGamlaStan }).load()).catch((e) => { console.warn('trafik', e); return null; });

  writeCredits();
  buildCamProxy().catch((e) => { PROXY.building = false; console.warn('camera proxy', e); });
  // after every light is in the scene (Fx adds the muzzle flash, main.js
  // the beacons' two lights): the light count is part of the program
  warmHeroFade();
  showTitle();
  loadScreen.done();
  if (A.level.release) A.level.release();
  // the people's and the dinosaurs' textures to the GPU one a frame while the title is up
  // (city.js warmTextures): nobody stands in the title's picture, so they all went up in the
  // frame the game starts
  if (A.level.warmTextures) A.level.warmTextures([...(W.peopleAssets ? Object.values(W.peopleAssets.variants).map((v) => v.gltf.scene) : []), ...[raptor, trex, trike].filter(Boolean).map((g) => g.scene)]);
  // After the title, not beside the boot: the islands around Stadsholmen and
  // the closed bridges (backdrop.js, ?kuliss=0 leaves it out) were 7.8 of the
  // 43 MB before the title, and the missions' looping sounds 2.5 MB
  // (src/tests/ladda.mjs, 2026-11-22); seen from the streets the backdrop is
  // behind the houses, and the loops are for later missions.
  Backdrop.load({ scene, camera, level: A.level, renderer, params }).then((b) => { window.__backdrop = W.backdrop = b; applyBackdrop(); }).catch((e) => console.warn('kuliss', e));
  G.soundRest = Promise.all([W.sound.loadRest(), ...MISSION_SFX.map((f) => (f ? loadMissionSfx(W.sound, undefined, f) : null))]);
  if (params.get('hjalte')) start(params.get('hjalte') === 'kille' ? 'kille' : 'tjej');
}

// the missions' 12 sounds, the director's 3, the quay in Båten (gulls and
// water, harbour.js), the toy blaster's pfft and thwacks (foam.js)
const MISSION_SFX = ['manifest_uppdrag.json', 'manifest_drama.json', 'manifest_hamn.json', 'manifest_cykel.json', 'manifest_fordon.json', 'manifest_sido.json', BLASTER ? 'manifest_blaster.json' : null];

// The director, the break-ins, the missions with their beacons and the
// evening (docs/integration-drama.md). Dusk before the director: otherwise
// it said the power was out while the lanterns still burned.
async function bootDrama() {
  W.breakFx = new BreakFx(scene, { shake: (s) => { G.shake = Math.max(G.shake, s); } });
  W.dinoEnv = {
    level: A.level,
    fx: W.breakFx,
    onNavChanged: () => { G.fieldT = -99; G.fieldCell = -1; },        // a door widened or mended: new distance fields
    has: (n) => !!(W.sound.e && W.sound.e.buffers && W.sound.e.buffers[n] && W.sound.e.buffers[n].length),
    onAttack: () => A.director && A.director.note({ type: 'attack' }),
  };
  extendDino(Dino, W.dinoEnv);
  // after extendDino: a dinosaur hit by enough darts runs off and leaves the game (foam.js)
  extendFlee(Dino, {
    on: BLASTER, log, inView: (x, z, r) => inView(x, z, r),
    // after the animals' loop (removeDino splices the list it walks)
    remove: (d) => { if (d.spawnIndex !== undefined) G.goneSpawn.add(d.spawnIndex); goneQueue.push(d); },
  });
  // compiled as in play: the star's glow light counts (it is hidden on the
  // title), and a program built with one point light less was built again
  // at the first beacon (measured: numPointLights 3 against 4)
  const starWas = W.starObj ? W.starObj.visible : false;
  if (W.starObj) W.starObj.visible = true;
  W.breakFx.warm(renderer, camera);
  if (W.darts) W.darts.warm(renderer, camera);
  if (W.starObj) W.starObj.visible = starWas;
  // the four manifests side by side (no name is in two of them): one after the
  // other they were four round trips and their files before the title
  // (the loops after the title: boot)
  await Promise.all(MISSION_SFX.map((f) => (f ? loadMissionSfx(W.sound, undefined, f, { loops: false }) : null)));
  W.beacons = new Beacons(scene, W.sound, { pointLight: beaconLight, spotLight: beaconSpot, envTex: outdoorEnv });
  W.beacons.navOf = () => (A.level ? A.level.nav : null);
  regionDrama();
  if (W.starObj) W.starObj.visible = true;
  W.beacons.warm(renderer, camera);   // six programs for every beacon, the paper trail included
  W.beacons.warmKinds(renderer, camera, A.level.data.spawn.hero.pos[0], A.level.data.spawn.hero.pos[1]);
  if (W.starObj) W.starObj.visible = starWas;
}

// The faded (transparent) variant of the heroes' materials is compiled once
// the scene is lit: the first fade near a wall otherwise compiled four
// programs in one frame (45 ms on an M3 Max). A hidden copy of each hero
// with transparent material clones keeps those programs in three's cache
// (a program no material uses is released at once).
const fadeKeep = [];
function warmHeroFade() {
  // as in play: the star's glow light counts (it is hidden on the title)
  const starWas = W.starObj ? W.starObj.visible : false;
  if (W.starObj) W.starObj.visible = true;
  for (const h of Object.values(heroes)) {
    try {
      const c = skClone(h.model);
      c.traverse((o) => {
        if (!o.isMesh) return;
        const ms = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => {
          const k = m.clone();
          k.transparent = true; k.depthWrite = false; k.opacity = m.opacity * 0.5;
          // (the hair's and the jacket's wind is in their programs, hairwind.js)
          k.onBeforeCompile = m.onBeforeCompile; k.customProgramCacheKey = m.customProgramCacheKey;
          return k;
        });
        o.material = Array.isArray(o.material) ? ms : ms[0];
      });
      c.visible = true;
      scene.add(c);
      renderer.compile(c, camera, scene);
      scene.remove(c);
      fadeKeep.push(c);
    } catch (e) { console.warn('hero fade warm-up', e); }
  }
  if (W.starObj) W.starObj.visible = starWas;
}
