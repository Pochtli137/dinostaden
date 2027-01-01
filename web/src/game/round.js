// A round: the title with the two heroes, start, Fortsätt in another area,
// the reset, retry and again, the hero's hurt, the star, and how a round
// ends (the boat, a failed mission, ashore off the ferry).

import * as THREE from 'three';
import { TitleMenu } from '../titlemenu.js';
import { DEG, headingOf } from '../util.js';
import { REGIONS } from '../region.js';
import { checkpointIn } from '../save.js';
import { HJALP } from '../hjalp_missions.js';
import { loadScreen } from '../loadscreen.js';
import { Dino, freshDinoId } from '../dinos.js';
import { resetBreaks } from '../breakin.js';
import { $, A, G, ROUND, W, dinoPool, goalEl, heard, heroes, kinds, lockPointer, log, rng, saves, setGoalLine } from './state.js';
import { boardFromBoat, crossTo, pierHere, placeFerry } from './ferryflow.js';
import { shortcut } from './shortcut.js';
import { camera, envTex, scene } from './render.js';
import { enterRegion, freeArea } from './area.js';
import { re4Reset } from './camera/re4.js';

export const titleMenu = new TitleMenu({
  saves, start: (k) => start(k), highlight: (k) => highlight(k), highlighted: () => G.highlighted,
  missions: () => (A.missions ? A.missions.list : []),
});
// She is ashore in the new area: its round begins where she stands.
function arriveAshore(p) {
  if (A.level && A.level.group) { const w = A.level.group.getObjectByName('water'); if (w) w.visible = true; }
  if (A.level && A.level.catcher) A.level.catcher.visible = true;
  G.phase = 'play';
  if (A.crowd && !A.crowd.people.length) {
    const sp = A.level.data.spawn;
    A.crowd.spawn([{ x: p.x, z: p.z }, ...(sp.dinos || []).map((d) => ({ x: d.pos[0], z: d.pos[1] }))], A.level.data.city ? { x: p.x, z: p.z, r: 110 } : null);
  }
  placeStar();
  resetRound();
  A.director.reset('new');
  // the first landing on Skeppsholmen: Mormor on the pier before the farm's day (story.js)
  if (!(W.story && W.story.onAshore(p, resumeMissions))) resumeMissions();
  window.__game.teleport(p.x, p.z, ((p.heading / DEG) % 360 + 360) % 360);
  if (saves.enabled && saves.current && !A.region.world) saves.update((q) => { q.region = A.region.id; q.areas[A.region.id] = true; });
  placeFerry();
  log({ type: 'game', name: 'ashore', region: A.region.id });
}

// The area's missions go on where they were when she took the ferry from it
// (this session's W.areaMissions, else the profile's checkpoint there); an
// area whose missions are all done is hers to walk in, without them.
function resumeMissions() {
  if (!A.missions) return;
  const id = A.region.id, rec = W.areaMissions[id];
  const p = saves.enabled && saves.current;
  // (the help line is never done with: it leads her to the next one until nobody is left, and begins where what is done says; hjalp_missions.js)
  if (A.missions.list.first) { A.missions.reset(); return; }
  const done = rec ? rec.done : !!(p && (id === 'gamla_stan' ? p.won : p.regions && p.regions[id] && p.regions[id].done));
  if (done) { freeArea(); return; }
  const at = rec ? Math.max(0, rec.index) : p ? checkpointIn(p, id).index : 0;
  if (at > 0) A.missions.start(at, 'jump'); else A.missions.reset();
}

export function buildStar(gltf) {
  const g = new THREE.Group();
  g.name = 'star';
  if (gltf) {
    const m = gltf.scene;
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3()).length() || 1;
    m.scale.setScalar(0.75 / size);
    m.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        // Polished gold: full metal, so the colour comes from the reflected
        // room, plus a faint warm glow so it reads in shade (judge m4).
        o.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(1.0, 0.71, 0.29), metalness: 1, roughness: 0.22,
          envMap: envTex, envMapIntensity: 2.4,
          emissive: new THREE.Color(0.45, 0.28, 0.02), emissiveIntensity: 0.35,
        });
      }
    });
    g.add(m);
    // Ghost: same shape drawn through walls within 4 m, pulsing.
    W.starGhost = m.clone();
    W.starGhost.traverse((o) => {
      if (o.isMesh) {
        o.material = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false });
        o.renderOrder = 20;
        o.castShadow = false;
      }
    });
    g.add(W.starGhost);
  } else {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), new THREE.MeshStandardMaterial({ color: 0xffc830, metalness: 1, roughness: 0.2, envMap: envTex }));
    g.add(m);
  }
  // (its glow is render.js starGlow: a light of its own in the scene, lit while the star is shown)
  W.starObj = g;
  W.starObj.visible = false;
  scene.add(W.starObj);
}

// The star on one of the level's hiding places (star_spots: on the island
// all 20 of them, from the rune stone to the cellar of Den Gyldene Freden).
// It never gets a beacon, so with the missions on it is never on a
// mission's place.
const MISSION_SPOTS = new Set(['stortorgsbrunnen', 'obelisken', 'storkyrkan', 'sankt-goran', 'tyska-brunnen',
  'storkyrkoskolan-inne', 'marten-trotzigs-grand', 'den-gyldene-freden-inne']);
function placeStar(avoidId) {
  const spots = (A.level.data.star_spots || []).filter((q) => !A.missions || !MISSION_SPOTS.has(q.id));
  if (!spots.length) return;
  let s = spots[Math.floor(rng() * spots.length)];
  if (avoidId && spots.length > 1) while (s.id === avoidId) s = spots[Math.floor(rng() * spots.length)];
  G.star = s;
  G.starFound = false;
  W.starObj.position.set(s.pos[0], (s.pos[1] || 0) + 0.65, s.pos[2]);
  W.starObj.visible = true;
  W.starObj.scale.setScalar(1);
  if (W.chimeLoop) W.chimeLoop.stop();
  W.chimeLoop = W.sound.loop('star_chime', W.starObj.position, { gain: 0 });
  log({ type: 'game', name: 'star_placed', id: s.id });
}
function endByBoat(r) {
  if (r && r.won === 'baten' && boardFromBoat()) return;
  G.phase = 'won'; G.wonAt = G.t; G.wonByBoat = r; if (document.exitPointerLock) document.exitPointerLock();
}
function missionFailed(r) { G.phase = 'dead'; G.deadAt = G.t; setGoalLine(r.reason); if (document.exitPointerLock) document.exitPointerLock(); }

// ---------------------------------------------------------------- title
const spawn = () => {
  const s = A.level.data.spawn.hero;
  return { x: s.pos[0], z: s.pos[1], heading: s.heading * DEG };
};

function titleLayout() {
  const s = spawn();
  const fx_ = Math.sin(s.heading), fz = -Math.cos(s.heading);
  const camH = s.heading + Math.PI;
  const rx = Math.cos(camH), rz = Math.sin(camH);
  return { s, fx: fx_, fz, rx, rz, camH };
}

export function showTitle() {
  G.phase = 'title';
  $('title').hidden = false;
  goalEl.hidden = true;
  const L = titleLayout();
  const place = (h, side) => {
    // each faces the camera (Kim 2026-12-06: "att dom tittar framåt"; they stood turned 10 degrees apart)
    const hx = L.s.x + L.rx * side * 0.75, hz = L.s.z + L.rz * side * 0.75;
    h.reset(new THREE.Vector3(hx, 0, hz), headingOf(L.s.x + L.fx * 4.3 - hx, L.s.z + L.fz * 4.3 - hz));
    h.model.visible = true;
    if (!h.model.parent) scene.add(h.model);
  };
  place(heroes.tjej, -1);
  place(heroes.kille, 1);
  camera.position.set(L.s.x + L.fx * 4.3, 1.45, L.s.z + L.fz * 4.3);
  camera.lookAt(L.s.x, 1.0, L.s.z);
  highlight(G.highlighted);
  titleMenu.show();
}

export function highlight(k) {
  if (G.highlighted !== k && G.phase === 'title') W.sound.play('ui_select', null);
  G.highlighted = k;
  document.querySelectorAll('.pick').forEach((b) => b.classList.toggle('on', b.dataset.hero === k));
}

export function layoutLabels() {
  const v = new THREE.Vector3();
  for (const b of document.querySelectorAll('.pick')) {
    const h = heroes[b.dataset.hero];
    v.set(h.pos.x, -0.05, h.pos.z).project(camera);
    b.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
    b.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight + 4) + 'px';
  }
}

// The hero not chosen gives its textures back to the GPU (about 60 MB: 20
// maps of 1024 x 1024 with mipmaps). Its images stay, so the title screen
// uploads them again when it shows both.
function releaseTextures(root) {
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const k in m) { const v = m[k]; if (v && v.isTexture && !seen.has(v) && v !== m.envMap) { seen.add(v); v.dispose(); } }
    }
  });
}

export function start(kind) {
  if (G.phase !== 'title') return;
  const from = titleMenu.picked(kind);   // the profile's checkpoint on Fortsätt, else 0
  W.sound.unlock();
  W.sound.event('hero_select'); // the engine plays ui_select
  W.sound.event('start'); // ui_start, ambience and music
  kind = kind === 'kille' ? 'kille' : 'tjej';
  W.hero = heroes[kind];
  const other = heroes[kind === 'tjej' ? 'kille' : 'tjej'];
  other.model.visible = false;
  // (terrain.js worldMatrices: the hero not chosen rests while hidden; the chosen one is never passed by)
  other.model.userData.restHidden = true; W.hero.model.userData.restHidden = false;
  releaseTextures(other.model);
  W.hero.armed(true);
  $('title').hidden = true;
  log({ type: 'game', name: 'start', hero: kind });
  // Fortsätt in another area (the profile's region, save.js): there first, then the round
  // ?shortcut=<name> (shortcut.js): straight to a place, the story's opening skipped
  const sc = shortcut();
  const away = sc ? (sc.region !== A.region.id ? sc.region : null) : awayRegion();
  if (away) { startAway(away, from, sc); return; }
  if (!W.ambLoop) W.ambLoop = W.sound.loop('amb_day', null, { gain: 1 });
  if (!W.heartLoop) W.heartLoop = W.sound.loop('hero_heartbeat_low', null, { gain: 0 });
  placeStar();
  // People once per game, away from the hero and the dinosaurs' starts.
  if (A.crowd && !A.crowd.people.length) {
    const sp = A.level.data.spawn;
    A.crowd.spawn([{ x: sp.hero.pos[0], z: sp.hero.pos[1] }, ...(sp.dinos || []).map((d) => ({ x: d.pos[0], z: d.pos[1] }))],
      A.level.data.city ? { x: sp.hero.pos[0], z: sp.hero.pos[1], r: 110 } : null);
  }
  resetRound();
  A.director.reset('new');
  // a new game: first the afternoon on Stortorget and the message from Mormor (story.js), then Nödblosset
  // (the help line: only when nobody is helped yet and she has not been across; an old profile goes straight on)
  const fresh = !A.missions || !A.missions.list.fresh || A.missions.list.fresh(A.missions);
  if (!sc && A.missions && from === 0 && fresh && W.story && W.story.intro(() => A.missions.reset())) { lockPointer(); return; }
  // a shortcut into the help line (shortcut.js help): so many done, Mormor's message come or not, before the line reads where it stands
  if (sc && sc.help) helpShortcut(sc.help);
  if (A.missions) A.missions.reset();
  if (A.missions && from > 0) A.missions.start(from, 'jump');
  if (sc) takeShortcut(sc);
  lockPointer();
}

// She is put where a shortcut says (shortcut.js), once the round is on.
export function jumpTo(x, z, heading) {
  if (!W.hero) return;
  // on the island the nav window and the streaming go with her
  if (A.level.setFocus) { A.level.setFocus(x, z); A.level.nav.recentre(x, z, true); }
  W.hero.pos.set(x, 0, z);
  if (heading !== undefined && heading !== null) { W.hero.heading = heading * DEG; G.camHeading = G.ctrlHeading = heading * DEG; G.camYaw = G.camHeading; re4Reset(heading * DEG); }
  G.follow.copy(W.hero.pos);
  G.boom = null;
  G.camSnap = true;
  W.hero._place();
}
// ?shortcut=hjalp3 and the like (shortcut.js): the first n of the line's order done this session (the
// profiles are off with a shortcut), and Mormor's "nu kan du komma" counted as come when sms is set.
function helpShortcut(hs) {
  const S = A.side;
  if (!S || !A.missions || A.missions.list.line !== 'hjalpen') return;
  for (const id of HJALP.ORDER.slice(0, hs.done || 0)) S.doneNow.add(id);
  if (hs.sms && W.story) W.story.mark('sms5');
}
// where a help shortcut puts her: in front of the giver of the line's nth quest (at: n), or on Skeppsbron
// a little way in from the gangway (at: 'kaj')
function helpPlace(hs) {
  const S = A.side, M = A.missions;
  if (!S || !M) return;
  if (hs.at === 'kaj') {
    const P = M.P, q = P.quay, l = Math.hypot(q.nx, q.nz) || 1;
    const p = M.snap({ x: P.gangway.x - q.nx / l * 22, z: P.gangway.z - q.nz / l * 22 });
    jumpTo(p.x, p.z, ((Math.atan2(P.gangway.x - p.x, -(P.gangway.z - p.z)) / DEG) + 360) % 360);
    return;
  }
  const q = S.quests.find((x) => x.id === HJALP.ORDER[hs.at]);
  const s = q && q.giver, at = s ? (typeof s.at === 'function' ? s.at(q.P, A.level) : s.at) : null;
  if (!at) return;
  const gx = at[0] ?? at.x, gz = at[1] ?? at.z, hd = (s.heading ?? 0) * DEG;
  const p = M.snap({ x: gx + Math.sin(hd) * 3, z: gz - Math.cos(hd) * 3 });
  jumpTo(p.x, p.z, ((Math.atan2(gx - p.x, -(gz - p.z)) / DEG) + 360) % 360);
}
function takeShortcut(sc) {
  if (sc.help && sc.help.at != null) helpPlace(sc.help);
  if (sc.mission != null && A.missions && A.missions.list[sc.mission]) A.missions.start(sc.mission, 'jump');
  if (sc.x != null) jumpTo(sc.x, sc.z, sc.heading);
  const pierId = sc.ferry && W.ferry ? pierHere() : null;
  if (pierId) {
    // on board at the gangway and off at once
    W.ferry.place(pierId, true);
    const g = W.ferry.gangway();
    jumpTo(g.x - g.p.nx * 1.2, g.z - g.p.nz * 1.2, ((Math.atan2(g.p.nx, -g.p.nz) / DEG) + 360) % 360);
    crossTo(W.ferry.other(pierId));
  }
  // a side quest begun at one of its steps, once its people are there (they load after the area)
  if (sc.side) {
    const [id, step] = sc.side;
    let tries = 150;
    const begin = () => {
      const S = A.side, q = S && S.ready && S.quests.find((q) => q.id === id);
      if (!q) { if (tries-- > 0) setTimeout(begin, 200); return; }
      S.accept(q);
      if (S.active) S.active.M._startStep(step);
    };
    begin();
  }
}

// The area the profile continues in, when it is not this one and is open.
function awayRegion() {
  const p = saves.enabled && saves.current;
  const id = p && p.region;
  return id && id !== A.region.id && REGIONS[id] && p.areas && p.areas[id] ? id : null;
}
function startAway(id, from, sc = null) {
  G.phase = 'loading';
  loadScreen.show('Till ' + REGIONS[id].name + ' …');
  lockPointer();
  enterRegion(id).then(() => {
    loadScreen.hide();
    if (!W.ambLoop) W.ambLoop = W.sound.loop('amb_day', null, { gain: 1 });
    if (!W.heartLoop) W.heartLoop = W.sound.loop('hero_heartbeat_low', null, { gain: 0 });
    G.phase = 'title';   // (resetRound sets play)
    const sp = A.level.data.spawn.hero.pos;
    if (A.crowd && !A.crowd.people.length) A.crowd.spawn([{ x: sp[0], z: sp[1] }], { x: sp[0], z: sp[1], r: 110 });
    placeStar();
    resetRound();
    A.director.reset('new');
    // an area with missions of its own (the farm) continues at its own checkpoint (save.js regions)
    const at = A.missions && A.missions.list.region ? checkpointIn(saves.current, id).index : from;
    if (A.missions) { A.missions.reset(); if (at > 0) A.missions.start(at, 'jump'); }
    placeFerry();
    if (sc) takeShortcut(sc);
  }).catch((e) => { console.error(e); loadScreen.fail(e.message); });
}

// keepDead (Försök igen): a dinosaur she has shot stays dead where it fell
// (Kim 2026-10-29: shot dinosaurs do not come back to life). Spela igen
// and a new game bring them all back.
function resetRound(keepDead = false) {
  const s = A.missions ? A.missions.checkpoint() : spawn();
  if (A.level.setFocus) { A.level.setFocus(s.x, s.z); A.level.nav.recentre(s.x, s.z, true); }
  W.hero.reset(new THREE.Vector3(s.x, 0, s.z), s.heading);
  G.camHeading = s.heading;
  G.ctrlHeading = s.heading;
  G.camSnap = true;
  G.follow.copy(W.hero.pos);
  G.phase = 'play';
  G.target = null;
  G.pickup = false;
  G.threat = 0;
  G.camYaw = s.heading;
  re4Reset(s.heading);
  // Reuse the round's dinosaurs (a new Dino per round leaked one bone
  // texture each, judge SP-6/D8); anything else is disposed.
  const old = W.dinos;
  W.dinos = [];
  (A.level.data.spawn.dinos || []).forEach((sp, i) => {
    const k = kinds[sp.type];
    if (!k) return;
    let d = old.find((o) => o.spawnIndex === i && o.type === sp.type);
    if (d) old.splice(old.indexOf(d), 1);
    else {
      d = dinoPool.find((o) => o.type === sp.type);
      if (d) { dinoPool.splice(dinoPool.indexOf(d), 1); d.id = freshDinoId(); } else { d = new Dino(k, rng); scene.add(d.model); }
      d.spawnIndex = i; d.zone = undefined;
    }
    if (keepDead && G.goneSpawn.has(i)) return;   // ran off for good (foam.js)
    d.removed = false; d.model.visible = true;
    if (keepDead && d.dead) { W.dinos.push(d); return; }
    d.spawn(sp.pos[0], sp.pos[1], G.t);
    d.home = sp.pos;
    W.dinos.push(d);
  });
  // Försök igen: the dead lie where they fell and the living go on (the
  // director thins those near the checkpoint, director.reset('retry')).
  // Spela igen: everything back to the pool, every zone awake again.
  for (const d of old) {
    if (keepDead) { W.dinos.push(d); continue; }
    d.removed = true; d.model.visible = false; d.zone = undefined; dinoPool.push(d);
  }
  if (!keepDead) { G.zoneLive.clear(); G.zoneDead.clear(); G.goneSpawn.clear(); }
  if (W.darts) W.darts.clear();
  G.zoneT = G.t + 2;
  G.fieldT = -99; G.fieldCell = -1;
  if (A.hide) A.hide.reset();
  if (A.side) A.side.reset();   // a side quest begun is left (sido/index.js); done ones stay done
  // Everyone home and calm again.
  if (A.crowd) A.crowd.reset();
  heard.length = 0;
  $('dead').hidden = true;
  $('won').hidden = true;
}

export function damageHero(n, dino) {
  if (G.phase !== 'play' || A.missionBot) return;
  A.director.note({ type: 'hurt', amount: n });
  // __game.immortal (tests): the bites count for the director, she lives; a bite that would
  // have killed her is counted (G.wouldDie) and her health starts over, as after Försök igen
  if (G.immortal) {
    const die = W.hero.health - n <= 0;
    if (die) G.wouldDie = (G.wouldDie || 0) + 1;
    W.hero.health = die ? 100 : W.hero.health - n; W.hero.lastDamage = G.t; G.hurtFlash = 1;
    log({ type: 'game', name: die ? 'hero_would_die' : 'hero_hit', by: dino && dino.type, damage: n, health: Math.round(W.hero.health) });
    return;
  }
  if (A.farm) { A.farm.bite(dino); return; }     // no harm on the farm: the evening is tried again (farm_missions.js)
  const died = W.hero.damage(n, G.t);
  G.hurtFlash = 1;
  G.shake = Math.max(G.shake, 0.18);
  W.sound.play('hero_hurt', { x: W.hero.pos.x, y: 1.4, z: W.hero.pos.z }, { force: true });
  log({ type: 'game', name: 'hero_hit', by: dino && dino.type, damage: n, health: Math.round(W.hero.health) });
  if (died) {
    W.sound.play('hero_death', { x: W.hero.pos.x, y: 1, z: W.hero.pos.z });
    W.sound.event('hero_died');
    log({ type: 'game', name: 'hero_died' });
    if (A.missions) A.missions.note({ type: 'hero_died' });
    G.phase = 'dead';
    G.deadAt = G.t;
    if (document.exitPointerLock) document.exitPointerLock();
  }
}

export function retry() {
  if (G.phase !== 'dead') return;
  if (W.story) W.story.cancel();
  W.sound.play('ui_select', null);
  W.sound.event('retry');
  log({ type: 'game', name: 'retry' });
  if (A.doors) A.doors.reset();
  resetRound(true);
  // resetRound rebuilds the dinos list; the mission's animals come after
  A.director.reset('retry');
  if (A.missions) A.missions.retry();
  lockPointer();
}

export function again() {
  if (G.phase !== 'won') return;
  if (W.story) W.story.cancel();
  W.sound.play('ui_select', null);
  W.sound.event('start');
  log({ type: 'game', name: 'again' });
  // the houses whole again (domarna: broken doors and facades stayed into
  // the next round); not on Försök igen, where they stay broken like the dead
  if (A.doors) A.doors.reset({ mend: true });
  resetBreaks(A.level, { nav: A.level.nav, fx: W.breakFx, dinos: W.dinos, onNavChanged: () => { G.fieldT = -99; G.fieldCell = -1; } });
  placeStar(G.star && G.star.id);
  resetRound();
  A.director.reset('new');
  if (A.missions) A.missions.reset();
  G.wonByBoat = null;
  $('won').querySelector('h2').textContent = 'Stjärnan!';
  lockPointer();
}

// What area.js (the missions' end and failure) and ferryflow.js (ashore off
// the ferry) call up into the round.
ROUND.end = endByBoat;
ROUND.fail = missionFailed;
ROUND.ashore = arriveAshore;
