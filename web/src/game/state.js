// The game's shared state, at the bottom of game/: the URL's switches, the
// state G, the world W (kept over the areas), the area A (area.js builds and
// drops it), the input IN, the event log and the two lines on the screen.
// It imports nothing from game/.

import * as THREE from 'three';
import { Saves } from '../save.js';
import { mulberry32 } from '../util.js';
import { isSlice } from '../level.js';
import { WEAPON } from '../hero.js';
import { DEFAULT_REGION, regionOf } from '../region.js';

export const params = new URLSearchParams(location.search);
export const seed = parseInt(params.get('seed') || '', 10) || ((Date.now() % 100000) + 1);
// Profiles and saving (save.js, the title's titlemenu.js): off with
// ?profil=0, and off under automation (the tests) unless ?profil=1;
// ?moln=0 keeps the profiles on this device.
const PROFIL_ON = params.get('profil') === '1' || (params.get('profil') !== '0' && !navigator.webdriver);
export const saves = new Saves({ enabled: PROFIL_ON, cloud: params.get('moln') !== '0' });
saves.load();
export const rng = mulberry32(seed);
export const $ = (id) => document.getElementById(id);
export const keysEl = $('keys');
export const healthEl = $('health');
export const goalEl = $('goal');
// The whole island is the default; ?stad=prov loads the slice (level.js).
export const STAD_HELA = !isSlice(params);
// The toy blaster (Kim 2026-11-21: "gör så att man skjuter nerfguns istället"): foam darts, nobody dies.
// ?vapen=pistol: the pistol, the blood and the deaths as before, for comparison (hero.js WEAPON).
export const BLASTER = WEAPON === 'blaster';

// ---------------------------------------------------------------- events

export const events = [];
export const log = (e) => {
  e.t = +W.clock.toFixed(3); events.push(e); if (events.length > 4000) events.shift();
  // autosave: a mission begun or done, the boat, a star
  if (e.type === 'mission' || e.name === 'star_found') saves.note(e, A.missions ? A.missions.list : []);
};

export const canvas = $('game');

// ---------------------------------------------------------------- state
export const G = {
  phase: 'loading',
  t: 0,
  manual: false,
  facade: params.get('fasad') === 'foto' ? 'foto' : 'puts',
  acoustics: params.get('eko') !== '0',
  camHeading: 0,
  follow: new THREE.Vector3(),
  shake: 0,
  target: null,
  nextShot: 0,
  threat: 0,
  fields: {},
  fieldCell: -2,
  fieldT: -1,
  nextWorld: 4,
  lastBell: -999,
  star: null,
  starFound: false,
  // two 15-year-olds to choose from (Kim 2026-11-21: "gör en 15 årig pojke och en 15 årig flicka som val på title screen")
  highlighted: params.get('hjalte') === 'kille' ? 'kille' : 'tjej',
  pickup: false,
  zoneLive: new Set(),
  zoneDead: new Set(),
  goneSpawn: new Set(),   // the level's own animals scared off this round (foam.js): not back on Försök igen
  // ?rita=0 (tests, __game.drawing): the game runs in real time and nothing is drawn. Where the CPU
  // draws (a cloud container), several pages of the game otherwise get a frame a second between them.
  noDraw: params.get('rita') === '0',
};
// keys held (input.js)
export const keys = {};
// ?ad=sidled: A and D step sideways instead of turning her (tried against
// turning in frames on 2026-10-29, docs/re4-kamera.md "Byggt").
export const AD_STRAFE = params.get('ad') === 'sidled';
// The heroes (boot.js loads them) and the dinosaurs' kinds by type
export const heroes = {}, kinds = {};
// what a hero was built from, per kind: { gltf, clips, key } (boot.js). The other children in a
// multiplayer game are copies of these (avatar.js).
export const heroSrc = {};
// animals that ran off for good this frame (foam.js)
export const goneQueue = [];
// the shots the people heard this frame (people.js)
export const heard = [];
// the dinosaurs' bodies not in play (animals.js)
export const dinoPool = [];

// ---------------------------------------------------------------- the screen's lines
// The mission's goal line (index.html #goal), the one line on the screen
// besides the keys: at most 42 characters, in the keys' style.
let goalTimer = 0;
export function setGoalLine(s) {
  // Only a number changed ("Hämta djuren i hagarna: 3 av 22" to "... 4 av 22"): the new text at once.
  // Each animal into the barn blinked the whole line away for 0.4 s, and with several on their way in
  // it was hardly there to read (Kim 2026-12-01: "hjälp spelare").
  const shape = (t) => t.replace(/\s*\(([A-ZÅÄÖ])\)/, '').replace(/\d+/g, '#');
  if (s && goalEl.classList.contains('on') && shape(goalEl.textContent) === shape(s)) {
    clearTimeout(goalTimer);
    goalEl.textContent = IN.touch ? s.replace(/\s*\(([A-ZÅÄÖ])\)/, '') : s;
    return;
  }
  clearTimeout(goalTimer);
  goalEl.classList.remove('on');
  goalEl.dataset.key = '';
  if (!s) return;
  // On touch the key in brackets is a button (touch.js lights it): "stäng
  // porten (R)" reads "stäng porten" and the door's button glows.
  if (IN.touch) { const m = s.match(/\s*\(([A-ZÅÄÖ])\)/); if (m) { goalEl.dataset.key = m[1]; s = s.replace(m[0], ''); } }
  goalTimer = setTimeout(() => { goalEl.textContent = s; goalEl.classList.add('on'); }, goalEl.textContent ? 400 : 0);
}

// ---------------------------------------------------------------- the mouse
// The click that grabs the mouse only grabs it (input.js); where the lock is
// refused the click fires as before.
// unadjustedMovement turns off the OS mouse acceleration (MDN); where the
// browser does not know it (Safari is not proven), lock without it.
export function lockPointer() {
  // fingers look by dragging: no lock (touch.js)
  if (IN.touch) return false;
  if (!canvas.requestPointerLock) { IN.lockRefused = true; return false; }
  const plain = () => {
    try {
      const q = canvas.requestPointerLock();
      if (q && q.catch) q.catch(() => { IN.lockRefused = true; });
    } catch { IN.lockRefused = true; }
  };
  try {
    const p = canvas.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotSupportedError') plain(); else IN.lockRefused = true; });
  } catch { plain(); }
  return true;
}

// A short line in the middle of the screen (Kim's switches F, M, L)
export function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  W.toastTimer = 1.5;
  log({ type: 'game', name: 'toast', text });
}

// scratch vectors
export const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();

// ---------------------------------------------------------------- the world
// W: the game, kept over the areas (the sound engine, the heroine, the
// dinosaurs' bodies and models, the effects, the beacons, the ferry, the
// backdrop, the sky). boot.js fills it.
export const W = {
  clock: 0,
  sky: null,
  sound: undefined,
  hero: null,
  dinos: [],
  fx: undefined,
  starObj: undefined,
  starGhost: undefined,
  speeds: null,
  darts: null,
  ambLoop: null,
  chimeLoop: null,
  heartLoop: null,
  breakFx: null,
  beacons: null,
  announce: null,
  harbour: null,
  rmusic: null,
  ferry: null,
  areaMissions: {},     // per area, where its missions were when she took the ferry: { index, done }
  backdrop: null,
  dinoEnv: null,
  peopleAssets: null,
  gamlaFar: null,
  lastFrame: performance.now(),
  toastTimer: 0,
};
// A: the area she is in (region.js), built and torn down in area.js only:
// the level and everything that belongs to it. Nothing outside area.js
// assigns these.
export const A = {
  region: regionOf(DEFAULT_REGION),
  level: undefined,
  dressing: null,
  crowd: null,
  doors: null,
  hide: null,
  director: null,
  dusk: null,
  missions: null,
  signs: null,
  farm: null,
  side: null,             // the side quests (sido/index.js): Gamla stan's ten, Kastellholmen's adventures on Skeppsholmen
  kastell: null,          // Kastellholmen's things in code (kastellholmen.js), Skeppsholmen only
  bronto: null,           // the brontosaurs that browse the trees (bronto.js), Skeppsholmen only
  missionsOn: false,
  missionBot: false,
};
// IN: input gathered between frames (input.js) and used up by the cameras.
export const IN = {
  lookDX: 0,
  lookDY: 0,
  quickQueued: false,
  inputOverride: null,
  lockRefused: false,
  // touch (touch.js): on for a touch screen; the left thumb's stick
  // ({ x right, y up, m 0..1 } or null) and whether this frame's look came
  // from a finger (past the look's limit she turns with it, re4.js)
  touch: false,
  stick: null,
  lookTouch: false,
};

// Multiplayer (multi.js, docs/multiplayer.md), for the files below it. others: the other children's
// figures on the host (heroes: pos, dead), empty when she plays alone. shot: told of every foam shot
// here (combat.js), so the host can show it to the guests.
export const NET = { others: [], shot: null };

// What the round does (round.js sets these): when the missions end (the boat)
// or fail, and when she comes ashore off the ferry. area.js and ferryflow.js
// are below round.js and call up through it.
export const ROUND = { end: null, fail: null, ashore: null, pause: null };
