// The flight from Kastellet's top (Kim 2026-12-26: "det ska finnas ett uppdrag som är att man flyger
// med en flygödla från kastellholmens fästnings topp"; sido/quests/flygturen.js, docs/kastellholmen.md D).
//
// She sits astride the large pterosaur of the stair tower (tornodla.js), at the root of its neck. It
// spreads its wings, crouches and throws itself off the crest; from then on the player steers. It
// always flies forward: left and right turn it, up and down climb and dive, and with no steering it
// levels out. A gold star hovers over one of the area's real star places; she takes it by sweeping
// past, flies home, and near the tower the pterosaur takes over, brakes, sets its feet on the crest
// and folds its wings. Nobody can fail: nothing is hit, there is no clock, and after HELP_S without
// the star the pterosaur finds the way by itself.
//
//   keys    A and D or the arrows turn; W, ArrowUp or Space climb; S, ArrowDown or C dive
//   touch   one stick where the thumb lands: sideways turns, up climbs, down dives
//
// It is never let into the ground, the water, a house or a tree: a floor of true heights is built
// for the area (flygtur/falt.js) and she and the camera are kept over it. Round the two islands and
// the nearest water runs an edge: near it the pterosaur turns back by itself, with no wall and no text.
//
// It plays in the world's own scene with the game's camera (docs/minispel.md): everything of its own
// is in one group with true heights (userData.terrSkip), and the camera is set that much lower than
// the hills lift it (game/render.js lifts it by the ground under her, who stands hidden by Ebba).
// On the test page (tests/minispel.html?spel=flygtur) there is no island: a round one with a tower stands in.
//
// What it remembers between flights is in the adventure's flags (as the dive, dyk.js memory()).
// Everything one may want to change is in FLYGTUR below.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, loadHeroine, gltf, Puffs, blankInput, clamp, lerp, damp } from './kit.js';
import { FlygFigure } from '../flygodla.js';
import { TORN, sitOn, headingOf } from '../tornodla.js';
import { loadField, standInField, FALT } from '../flygtur/falt.js';
import { Rig } from '../dyk/figurer.js';
import { HairWind } from '../hairwind.js';
import { QuestMarker } from '../sido/marker.js';
import { groundAt } from '../terrain.js';
import { loadMissionSfx } from '../beacons.js';

export const FLYGTUR = {
  // ---- how it flies (m/s, degrees, degrees a second)
  CRUISE: 13, DIVE_V: 20, CLIMB_V: 9,     // level, in a full dive, in a full climb
  TURN: 55, BANK: 40,                     // the turn at full stick, and how far it banks into it
  CLIMB: 25,                              // up and down at full stick
  PITCH_K: 2.2, BANK_K: 3.0, SPEED_K: 0.9,   // how fast it answers (1/s): the nose, the bank, the speed
  GLIDE: 0.05,                            // how hard the wings beat level and down (0 still .. 1 hard): it soars, and beats as it climbs or is slow
  CEIL: 75,                               // m over the sea: it climbs no higher
  // ---- the floor and the edge
  CLEAR: 2.8,                             // m its body is kept over the floor (flygtur/falt.js), more as it banks
  AHEAD_S: [0.55, 1.3],                   // s ahead it looks at the floor: a dive flattens out over it, and it climbs before what stands in the way
  WATER_TIP: 0.4,                         // m the lowest wing tip is kept over the water
  EDGE_BAND: 75, EDGE_HARD: 32,           // m inside the edge: where it begins to turn back, and where it turns whatever she steers
  // ---- the start
  SIT_S: 1.9,                             // s on the crest before it leaps: the wings out, the crouch
  LEAP: [5, 12],                          // m/s and degrees up: the leap itself
  LAUNCH_DIVE: 30, LAUNCH_S: 1.5,         // degrees down it throws itself, and for how long before her steering is all of it
  FREE_M: [3, 14],                        // m from the crest: the floor counts nothing nearer than the first, all of it from the second
  OFF_S: [3, 6], OFF_M: [45, 60],         // s after the leap, or m from the tower: from the first to the second the tower she left and its flagpole come into the floor
  // ---- the star
  STAR_MIN_M: 250,                        // m from the tower, at the least (and never the star place at Kastellet itself)
  STAR_UP: 7,                             // m over the ground it hovers (higher where trees or houses stand: the floor)
  STAR_MAX_UP: 30,                        // m over the ground: a place whose star would hang higher than this is left out
  STAR_SIZE: 4.0,                         // m across (the game's star is 0.75: this one is seen from the air)
  STAR_LOOK: [0.7, 0.38, 0.5],            // how much of the sky it mirrors, how much it glows itself, and how much of it is metal (the game's star: 2.4, 0.35 and 1)
  PICK_R: 11, PICK_H: 10,                 // m: she has it when she passes this near (sideways, and in height)
  PULL_R: 90,                             // m: this near, and with no stick up or down, it comes to the star's height by itself
  MARK_K: 1.7,                            // the gold triangle's size on the screen, times what it has at 40 m
  PIL: true,                              // the small gold triangle at the picture's edge when the goal is out of the picture
  HELP_S: 70,                             // s without the goal reached: then the pterosaur finds the way itself, more and more (0: never)
  // ---- home
  AWAY_M: 110,                            // m she must have been from the tower before it lands (a flight, not a hop)
  LAND_R: 80,                             // m from the tower: here the pterosaur takes over
  GATE_M: 44, FINAL_M: 27,                // m out along the way it faces: where it lines up, and where the last glide begins
  LAND_V: 10.5,                           // m/s on the way in
  LAND_RISE: 70,                          // degrees its body is raised as its feet reach the crest
  SETTLE_S: 3.0,                          // s on the crest afterwards: it turns round and folds its wings
  // ---- the camera
  CAM_BACK: 11.5, CAM_UP: 5.0, CAM_AHEAD: 7,   // m behind and over it, and how far ahead of it the camera looks
  CAM_K: 2.6,                             // 1/s: how fast the camera comes round behind it
  CAM_SIT: [9.5, 3.2, 38],                // on the crest: m behind and over it, and degrees round to its left side (the flagpole stands straight behind it)
  FOV: [52, 64],                          // degrees at cruise and in a full dive
  CAM_CLEAR: 2.2,                         // m the camera is kept over what stands under it
  // ---- she who rides
  SEAT: [0, 0.155, 0.36],                 // where she sits, in the pterosaur's own frame (1 = its size): up from its back, ahead of its middle
  LEAN: [36, 60],                         // degrees she leans forward: as it flies, and as it sits raised on the crest
  LEAD_M: 130,                            // m ahead of it the island is streamed in as well (city.js setLead; 0: only round the camera)
  // ---- the shadow straight under it, and the spray
  SHADOW: [9.5, 4.2, 0.5, 0.78],          // m across the wings and along the body, and how dark: on the ground, and on the water (which is dark itself)
  SPRAY_M: 5.5,                           // m over the water: nearer than this the wing tips draw spray
  // ---- the sounds (gains)
  WIND: [0.25, 0.9], FLAP: 0.55, CALL: 0.7, SPRAY_GAIN: 0.8,
  // ---- the test page's stand-in star places
  PROV: [[-150, 60], [100, -130], [40, 165]],
};

const F = FLYGTUR, DEG = Math.PI / 180;
const HALF = 3.3 * TORN.SIZE;                       // m from its body to a wing tip
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const X = new THREE.Vector3(1, 0, 0);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

// what is kept between flights of one adventure: in its flags; on the test page in the spot
function memory(ctx) {
  const M = ctx.side && ctx.side.active && ctx.side.active.M;
  const home = M ? M.flags : (ctx.spot || (ctx.memory = ctx.memory || {}));
  if (!home.flygtur) home.flygtur = { flights: 0, star: null, taken: false, landed: false };
  return home.flygtur;
}

// a soft round shadow
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export default class Flygtur extends MiniGame {
  static id = 'flygtur';

  async build() {
    const ctx = this.ctx, side = ctx.side || null;
    this.thresholds = [0.2, 0.4, 0.6];
    this.mem = memory(ctx);
    this.mem.flights++;
    this.free = !!(ctx.spot && ctx.spot.free);        // a flight without a star (the adventure is done: Ebba's "en tur till")
    this.world = true;                                // the island's life goes on under her (game/update.js: the farm's animals, the ferry)
    this._lead = new THREE.Vector3();
    this.real = !!(side && side.level && side.level.base);
    // ---- the world's own things in one group with true heights
    this.air = new THREE.Group(); this.air.name = 'flygtur'; this.air.userData.terrSkip = true; this.air.userData.cameraIgnore = true;
    this.scene.add(this.air);
    // ---- the floor and the edge, the tower's crest
    const kastell = side && side.c.kastell;
    this.odla = kastell && kastell.odla ? kastell.odla : null;
    this.P = new THREE.Vector3();                      // the crest under its feet
    if (this.real) {
      this.field = await loadField(side.level);
      if (this.odla) { await this.odla.ready; this.odla.perch(this.P); } else this.P.set(TORN.PERCH[0], TORN.CREST_M + groundAt(...TORN.PERCH), TORN.PERCH[1]);
    } else {
      this._standIn();
    }
    this.face = headingOf(TORN.FACE);                  // the way it faces on the crest (the figure's heading, rad)
    this.out = null;
    // ---- the pterosaur: the tower's own, or one of our own where there is none
    this.fig = this.odla ? this.odla.lend() : null;
    this.own = !this.fig;
    if (!this.fig) { this.fig = await FlygFigure.load({ size: TORN.SIZE }); this.air.add(this.fig.root); }
    const fig = this.fig;
    fig.fold = 1; fig.sit = 1; fig.spread = 0; fig.brake = 0; fig.squat = 0; fig.look = 0; fig.nod = 0.1;
    sitOn(fig, this.P, this.face, 0.016);
    // ---- she who rides
    const kind = ctx.heroKind === 'kille' ? 'boy' : 'girl';
    const rider = this.rider = await loadHeroine(kind);
    rider.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false; o.receiveShadow = false; o.userData.cameraIgnore = true;
      // her own materials: nothing here is lifted onto the hills by a material shared with a figure on the ground
      const own = (m) => { const c = m.clone(); c.userData = {}; return c; };
      o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
    });
    this.seat = new THREE.Group(); this.seat.name = 'flygtur_ryttare';
    this.lean = new THREE.Group();
    rider.root.position.y = -0.88;                     // her hips at the seat
    this.lean.add(rider.root); this.seat.add(this.lean); this.air.add(this.seat);
    this.seat.updateMatrixWorld(true);
    this.rig = new Rig(rider.model, { spine_03: 'neck_01', hand_l: 'middle_01_l', hand_r: 'middle_01_r', pelvis: 'spine_01' });
    try { this.hair = new HairWind(rider.model, kind === 'boy' ? 'kille' : 'tjej'); } catch (e) { this.hair = null; }
    // ---- the star, the gold triangle over the goal, the shadow, the spray
    this.star = null;
    this.goal = this.free || this.mem.taken ? 'home' : 'star';
    if (this.goal === 'star') await this._star();
    if (!this.star) this.goal = 'home';
    this.markGroup = new THREE.Group(); this.markGroup.name = 'flygtur_mark';
    this.scene.add(this.markGroup);
    this.mark = new QuestMarker(this.markGroup);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity: F.SHADOW[2], depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.shadow.renderOrder = 2; this.shadow.frustumCulled = false; this.shadow.userData.cameraIgnore = true;
    this.air.add(this.shadow);
    this.spray = new Puffs(this.air, { n: 140, size: 1.05, color: 0xf2f8ff, opacity: 0.6, rise: 0.4, drag: 1.6, life: 1.0, gravity: -1.5 });
    this.spray.points.userData.cameraIgnore = true;
    // ---- the state of the flight
    this.phase = 'sit'; this.pt = 0;
    this.pos = new THREE.Vector3().copy(fig.root.position);
    this.heading = this.face; this.pitch = 0; this.drawPitch = 0; this.bank = 0; this.speed = 0; this.turnRate = 0;
    this.away = 0;                                      // the farthest she has been from the tower
    this.off = 0; this.cleared = false;                 // how much of the tower she left is in the floor (0..1), and that it is all there for good
    this.goalT = 0;                                     // s since the goal was set
    this.helped = 0;
    this.camHeading = this.face; this.camPos = new THREE.Vector3(); this.camAt = new THREE.Vector3(); this.camSet = false;
    this.sideCam = null;                                // a test hook: { dist, yaw (degrees round it), up } instead of the game's camera
    this.min = { clear: 1e9, edge: 1e9, cam: 1e9, tip: 1e9, top: 1e9 };   // the least margins of the whole flight (the judge reads them)
    this.land = null;
    this._intentNow = { turn: 0, climb: 0 };
    this._hook();
    this._sound();
    this.hud.hint([ICON.key('A'), ICON.key('D'), ICON.key('W'), ICON.key('S')], 'drag');
    this._line(this.goal === 'star' ? 'Stjärnan: ' + this.star.name : this.mem.taken && !this.free ? 'Du har stjärnan! Flyg hem till tornet' : 'Flyg en sväng och landa på tornet');
    this.camera.far = Math.max(this.camera.far, 4000); this.camera.updateProjectionMatrix();
    this._pose(0.016, 0);
    this._camera(0, true);
    if (ctx.log) ctx.log({ type: 'minigame', name: 'flygtur', star: this.star ? this.star.id : null, free: this.free });
  }

  // ------------------------------------------------------------ the test page's island
  _standIn() {
    const trees = [[-30, 14, 9], [-44, -8, 11], [26, 30, 10], [38, -24, 12], [-12, -40, 9], [10, 48, 11]];
    this.field = standInField({ tower: [0, 0, 22.6], trees });
    this.P.set(-3.6, 22.6, 0);
    const g = this.group, mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    const sea = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), mat(0x3f6f96)); sea.position.y = FALT.WATER_Y; g.add(sea);
    const isle = new THREE.Mesh(new THREE.CylinderGeometry(70, 74, 2 - FALT.WATER_Y, 40), mat(0x7f9c58)); isle.position.y = (2 + FALT.WATER_Y) / 2; g.add(isle);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 22.6, 8), mat(0xb5553f)); tower.position.y = 11.3; g.add(tower);
    for (const [x, z, h] of trees) { const t = new THREE.Mesh(new THREE.ConeGeometry(3.4, h, 7), mat(0x4f7d3c)); t.position.set(x, 2 + h / 2, z); g.add(t); }
    g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true);
  }

  // ------------------------------------------------------------ the star: one of the area's real star places
  async _star() {
    const side = this.ctx.side, Fd = this.field;
    let spots;
    if (this.real) {
      spots = (side.level.data.star_spots || []).map((s) => ({ id: s.id, name: s.name || s.id, hint: s.hint || '', x: s.pos[0], z: s.pos[2] }));
    } else spots = F.PROV.map(([x, z], i) => ({ id: 'prov' + (i + 1), name: 'Provplats ' + (i + 1), hint: '', x, z }));
    const ok = [];
    for (const s of spots) {
      const ground = Math.max(FALT.WATER_Y, Fd.top(s.x, s.z)), base = this.real ? groundAt(s.x, s.z) : ground;
      const y = Math.max(base + F.STAR_UP, Fd.floor(s.x, s.z) + F.CLEAR + 1.2);
      const d = Math.hypot(s.x - this.P.x, s.z - this.P.z), edge = Fd.edge(s.x, s.z);
      s.y = y; s.up = y - base; s.d = d; s.edge = edge;
      s.ok = d >= (this.real ? F.STAR_MIN_M : 60) && s.up <= F.STAR_MAX_UP && edge > F.EDGE_HARD + 4 && y < F.CEIL - 6;
      if (s.ok) ok.push(s);
    }
    this.spots = spots;
    if (!ok.length) return;
    // which: a new one each flight; with ?seed= the same ones in the same order whenever it is played (the judges),
    // and ?flygstjarna=<id> asks for one place (the pictures)
    const url = new URLSearchParams(location.search), seed = url.get('seed'), want = url.get('flygstjarna') || (this.ctx.spot && this.ctx.spot.star);
    let pick = this.rng();
    if (seed != null) { let h = (Math.imul((+seed | 0) + 0x9e3779b9, 2654435761) ^ Math.imul(this.mem.flights, 40503)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; pick = (h >>> 0) / 4294967296; }
    const s = ok.find((o) => o.id === want) || ok[Math.min(ok.length - 1, Math.floor(pick * ok.length))];
    this.mem.star = s.id;
    this._starMake = async (s) => {
    const g = new THREE.Group(); g.name = 'flygtur_stjarna';
    const env = (side && side.c.env) || this.scene.environment || null;
    try {
      const m = (await gltf('/assets/star.glb')).scene.clone(true);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).length() || 1;
      m.scale.setScalar(F.STAR_SIZE / size);
      // the game's own star (game/round.js buildStar): polished gold with a faint warm glow
      // (seen from above against the ground it mirrors the bright sky and went white: less of the mirror, more of its own glow)
      const gold = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.62, 0.1), metalness: F.STAR_LOOK[2], roughness: 0.42, envMap: env, envMapIntensity: F.STAR_LOOK[0], emissive: new THREE.Color(0.85, 0.4, 0.0), emissiveIntensity: F.STAR_LOOK[1] });
      m.traverse((o) => { if (o.isMesh) { o.material = gold; o.castShadow = false; o.frustumCulled = false; o.userData.cameraIgnore = true; } });
      g.add(m);
    } catch (e) { g.add(new THREE.Mesh(new THREE.OctahedronGeometry(F.STAR_SIZE * 0.4), new THREE.MeshBasicMaterial({ color: 0xffc74a }))); }
    g.position.set(s.x, s.y, s.z);
    this.air.add(g);
    this.star = { ...s, obj: g, taken: false, k: 1 };
    };
    await this._starMake(s);
  }
  // a test's hand: the star over another of the places (scripts/flygtur_bilder.mjs)
  async starAt(id) {
    const s = this.spots && this.spots.find((o) => o.id === id);
    if (!s || !this._starMake) return null;
    if (this.star) { this.air.remove(this.star.obj); this.star = null; }
    await this._starMake(s);
    this.goal = 'star'; this.goalT = 0;
    this._line('Stjärnan: ' + s.name);
    return { id: s.id, ok: s.ok, x: s.x, y: s.y, z: s.z, up: s.up };
  }

  _line(s) {
    const side = this.ctx.side, M = side && side.active && side.active.M;
    this.line = s;
    if (M && M.setLine) M.setLine(s);
  }

  // ------------------------------------------------------------ her hands: the keys (the kit's), and one stick for a thumb
  _hook() {
    const S = this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, R = 62;
    const base = document.createElement('div'), knob = document.createElement('div');
    base.className = 'flyg-spak';
    base.style.cssText = `position:absolute;width:${R * 2}px;height:${R * 2}px;margin:-${R}px 0 0 -${R}px;border-radius:50%;border:3px solid rgba(255,248,234,.4);background:rgba(20,30,30,.25);display:none;pointer-events:none`;
    knob.style.cssText = 'position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(255,248,234,.6)';
    base.appendChild(knob); this.hud.el.appendChild(base);
    this._stickEl = base;
    const place = (x, y) => {
      let dx = x - S.ox, dy = y - S.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      S.x = dx / R; S.y = -dy / R;
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    };
    const lift = (e) => { if (e.pointerId === S.id) { S.id = null; S.x = S.y = 0; base.style.display = 'none'; } };
    this._on = [
      ['pointerdown', (e) => {
        if (e.pointerType === 'mouse' || S.id != null) return;
        if (e.target && e.target.closest && e.target.closest('.mg-btn, .mg-close')) return;
        S.id = e.pointerId; S.ox = e.clientX; S.oy = e.clientY; S.x = S.y = 0;
        base.style.left = S.ox + 'px'; base.style.top = S.oy + 'px'; base.style.display = 'block'; knob.style.transform = '';
      }],
      ['pointermove', (e) => { if (e.pointerId === S.id) place(e.clientX, e.clientY); }],
      ['pointerup', lift], ['pointercancel', lift],
    ];
    for (const [n, fn] of this._on) window.addEventListener(n, fn);
    // the small triangle at the picture's edge
    const a = this._arrow = document.createElement('div');
    a.className = 'flyg-pil';
    a.style.cssText = 'position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;display:none;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(40,26,14,.5))';
    a.innerHTML = '<svg viewBox="0 0 44 44" width="44" height="44"><path d="M22 4 L39 36 L5 36 Z" fill="#ffd36a" stroke="#fff8ea" stroke-width="3" stroke-linejoin="round"/></svg>';
    this.hud.el.appendChild(a);
  }

  // what she asks for this frame: turn (right is +1) and climb (up is +1)
  _intent(inp) {
    const h = inp.held;
    let turn = inp.x, climb = inp.y + (h.has('Space') ? 1 : 0) - (h.has('KeyC') ? 1 : 0);
    if (!this.ctx.bot) { turn += this.stick.x; climb += this.stick.y; }
    const I = this._intentNow;
    I.turn = clamp(turn, -1, 1); I.climb = clamp(climb, -1, 1);
    return I;
  }

  // ------------------------------------------------------------ the sounds
  _sound() {
    const s = this.snd = this.ctx.sound || null;       // the game's sound (sound.js); none on the test page
    if (!s) return;
    loadMissionSfx(s, undefined, 'manifest_flygtur.json').then(() => { this._sfxIn = true; }).catch(() => {});
    loadMissionSfx(s, undefined, 'manifest_bronto.json').catch(() => {});
  }
  _play(name, gain = 1) { if (this.snd && this._sfxIn) this.snd.play(name, null, { gain }); }
  _call(gain = F.CALL) {
    this.callT = 0.9;
    if (this.snd) this.snd.play('flygodla_call', { x: this.pos.x, y: this.pos.y, z: this.pos.z }, { gain });
  }
  _loops(dt) {
    const s = this.snd;
    if (!s || !this._sfxIn || !s.loop) return;
    if (!this.wind || this.wind.dead) this.wind = s.loop('flyg_vind', null, { gain: 0 });
    const flying = this.phase === 'fly' || this.phase === 'land';
    const g = flying ? lerp(F.WIND[0], F.WIND[1], sm((this.speed - 6) / 14)) : 0;
    this._windG = damp(this._windG || 0, g, 3, dt);
    this.wind.setGain(this._windG);
    if (this.wind.setRate) this.wind.setRate(0.85 + 0.4 * sm((this.speed - 8) / 12));
  }

  // ------------------------------------------------------------ a frame
  tick(dt, inp) {
    dt = Math.min(dt, 0.05);
    // (a test holds the flight still while the island streams in round the camera: scripts/flygtur_bilder.mjs)
    if (this.frozen) { this.t -= dt; this._camera(0, false); this._marker(0); return; }
    const I = this._intent(inp);
    this.pt += dt;
    if (this.hintOn !== false && (Math.abs(I.turn) > 0.2 || Math.abs(I.climb) > 0.2 || this.t > 9)) { this.hintOn = false; this.hud.hideHint(); }
    if (this.phase === 'sit') this._sit(dt);
    else if (this.phase === 'fly') this._fly(dt, I);
    else if (this.phase === 'land') this._land(dt);
    this._pose(dt, this._power || 0);
    this._starFrame(dt);
    this._shadowFrame(dt);
    this._camera(dt, false);
    this._marker(dt);
    this._loops(dt);
    if (this.phase === 'home' && this.pt > 0.6) {
      this.mem.landed = true;
      this.finish(1, { star: this.star ? this.star.id : null, taken: !!(this.star && this.star.taken) || this.mem.taken, free: this.free, time: +this.t.toFixed(1), helped: +this.helped.toFixed(1) });
    }
  }
  // the set lives on under the stars: it sits and looks about
  after(dt) {
    dt = Math.min(dt, 0.05);
    this.t += dt; this.pt += dt;
    this._pose(dt, 0);
    this._camera(dt, false);
    this._marker(dt);
    this._loops(dt);
  }

  // ---- on the crest: the wings out, the crouch, the leap
  _sit(dt) {
    const u = this.pt / F.SIT_S, fig = this.fig;
    fig.fold = 1 - sm(u / 0.5);
    fig.spread = sm(u / 0.55);
    fig.sit = 1; fig.brake = 0;
    fig.squat = damp(fig.squat, 0.95 * sm((u - 0.62) / 0.3), 12, dt);
    fig.look = damp(fig.look, 0, 3, dt); fig.nod = damp(fig.nod, 0.25, 3, dt);
    if (this.pt > 0.25 && !this._called) { this._called = true; this._call(); }
    this._power = 0.1;
    if (u >= 1) {
      this.phase = 'fly'; this.pt = 0;
      this.pos.copy(fig.root.position);
      this.launchY = this.pos.y;
      this.heading = this.face; this.pitch = F.LEAP[1] * DEG; this.drawPitch = TORN.RISE * DEG; this.speed = F.LEAP[0]; this.bank = 0;
      this._qSit = fig.root.quaternion.clone();
      this._play('flyg_vinge', F.FLAP);
    }
  }

  // ---- in the air: she steers
  _fly(dt, I) {
    const Fd = this.field, p = this.pos, t = this.pt;
    let turn = I.turn, climb = I.climb;
    const dTower = Math.hypot(p.x - this.P.x, p.z - this.P.z);
    this.away = Math.max(this.away, dTower);
    this.goalT += dt;
    // ---- the pterosaur finds the way itself when she has not (nobody can fail)
    const G = this._goalPoint(_v3);
    if (F.HELP_S > 0 && this.goalT > F.HELP_S) {
      const k = sm((this.goalT - F.HELP_S) / 25) * 0.85;
      const want = Math.atan2(G.x - p.x, G.z - p.z), err = wrap(want - this.heading);
      turn = lerp(turn, clamp(-err / 0.5, -1, 1), k);
      const dh = Math.hypot(G.x - p.x, G.z - p.z);
      climb = lerp(climb, clamp((G.y - p.y) / Math.max(20, dh * 0.4), -1, 1), k);
      this.helped += dt;
    }
    // ---- the edge: it turns back by itself
    const e = Fd.edge(p.x, p.z);
    if (e < F.EDGE_BAND) {
      const n = Fd.inward(p.x, p.z, _v), err = wrap(Math.atan2(n.x, n.z) - this.heading);
      const k = sm((F.EDGE_BAND - e) / (F.EDGE_BAND - F.EDGE_HARD)) * sm((0.75 - Math.cos(err)) / 0.6);
      turn = lerp(turn, clamp(-err / 0.5, -1, 1) || 1, k);
      this.edgeK = k;
    } else this.edgeK = 0;
    // ---- the nose: her stick, the star's height when she is near it, the leap's dive at the start, the ceiling
    let want = climb * F.CLIMB * DEG;
    if (this.goal === 'star' && this.star && !this.star.taken && Math.abs(climb) < 0.15) {
      const dh = Math.hypot(this.star.x - p.x, this.star.z - p.z);
      if (dh < F.PULL_R) want = clamp(Math.atan2(this.star.y - p.y, Math.max(dh, 12)), -F.CLIMB * DEG, F.CLIMB * DEG) * sm((F.PULL_R - dh) / 30);
    }
    const launch = 1 - sm(t / F.LAUNCH_S);
    if (launch > 0) want = lerp(want, -F.LAUNCH_DIVE * DEG, launch);
    if (p.y > F.CEIL - 15) want = Math.min(want, F.CLIMB * DEG * (F.CEIL - p.y) / 15);
    // ---- the floor: a dive flattens out over it
    const free = sm((dTower - F.FREE_M[0]) / (F.FREE_M[1] - F.FREE_M[0]));       // (the crest she stands on is not in her way as she leaves it)
    // (and the tower itself with its flagpole comes into the floor when she is off it: after a while, or far enough out)
    if (!this.cleared) { this.off = Math.max(sm((t - F.OFF_S[0]) / (F.OFF_S[1] - F.OFF_S[0])), sm((dTower - F.OFF_M[0]) / (F.OFF_M[1] - F.OFF_M[0]))); if (this.off >= 1) this.cleared = true; }
    const clr = F.CLEAR + Math.abs(Math.sin(this.bank)) * HALF * 0.85;
    const fl = this._floor(p.x, p.z, this.off) + clr;
    if (free > 0) for (const sec of F.AHEAD_S) {
      const Ld = Math.max(4, this.speed) * sec;
      const lim = Math.atan2(this._floor(p.x + Math.sin(this.heading) * Ld, p.z + Math.cos(this.heading) * Ld, this.off) + clr + 0.4 - p.y, Ld);
      if (lim > want) want = lerp(want, Math.min(lim, 0.6), free);
    }
    this.pitch = damp(this.pitch, want, launch > 0 ? 3.2 : F.PITCH_K, dt);
    // ---- the turn: it banks, and turns as it banks
    this.bank = damp(this.bank, turn * F.BANK * DEG, F.BANK_K, dt);
    this.turnRate = -(this.bank / (F.BANK * DEG)) * F.TURN * DEG;       // (to the right is clockwise: the figure's heading falls)
    this.heading = wrap(this.heading + this.turnRate * dt);
    // ---- the speed: faster down, slower up
    const pa = this.pathPitch ?? this.pitch;
    const vWant = pa < 0 ? lerp(F.CRUISE, F.DIVE_V, clamp(-pa / (F.CLIMB * DEG), 0, 1.2)) : lerp(F.CRUISE, F.CLIMB_V, clamp(pa / (F.CLIMB * DEG), 0, 1.2));
    this.speed = damp(this.speed, vWant, t < 1.2 ? 2.4 : F.SPEED_K, dt);
    // ---- on
    const y0 = p.y, vh = this.speed * Math.cos(this.pitch);
    p.x += Math.sin(this.heading) * vh * dt; p.z += Math.cos(this.heading) * vh * dt; p.y += this.speed * Math.sin(this.pitch) * dt;
    // never under the floor, never over the ceiling
    const fl2 = this._floor(p.x, p.z, this.off) + clr;
    if (free > 0) { const need = lerp(p.y, fl2, free); if (p.y < need) p.y = need; }
    if (p.y > F.CEIL) p.y = F.CEIL;
    // never outside the edge (it has turned long before; this is the last word)
    const e2 = Fd.edge(p.x, p.z);
    if (e2 < 2) { const n = Fd.inward(p.x, p.z, _v); p.x += n.x * (2 - e2); p.z += n.z * (2 - e2); }
    // the way it really went: the nose follows that, and the nose asked for is not left far under it
    this.pathPitch = Math.atan2((p.y - y0) / dt, Math.max(1, vh));
    if (this.pathPitch > this.pitch + 0.02) this.pitch = damp(this.pitch, this.pathPitch, 8, dt);
    this.drawPitch = damp(this.drawPitch, clamp(this.pathPitch, -0.6, 0.65), t < 0.8 ? 5 : 7, dt);
    // ---- the wings: they beat on the way up and when it is slow, and glide level and down
    const up = sm(this.pathPitch / 0.22);
    this._power = clamp(F.GLIDE + 0.85 * up + (this.speed < 10.5 ? 0.3 : 0) + (t < 0.7 ? 0.9 : 0), 0.02, 1);
    const fig = this.fig;
    // (level and down it soars: the wings held still but for a breath of a beat; the beat comes back as it climbs)
    fig.calm = damp(fig.calm, this._power < 0.18 ? 1 : 0, this._power < 0.18 ? 2 : 6, dt);
    fig.sit = damp(fig.sit, 0, 9, dt); fig.squat = damp(fig.squat, t < 0.25 ? -1 : 0, 14, dt);
    fig.spread = damp(fig.spread, 0, 9, dt); fig.brake = damp(fig.brake, 0, 6, dt);
    fig.fold = damp(fig.fold, 0.16 * sm(-this.pathPitch / 0.35), 4, dt);       // tucked a little in a dive
    fig.look = damp(fig.look, clamp(this.turnRate * 0.5, -0.6, 0.6), 3, dt);
    fig.nod = damp(fig.nod, 0.05, 3, dt);
    // the margins of the whole flight (once it is clear of the tower)
    if (free >= 1) { this.min.clear = Math.min(this.min.clear, p.y - (fl2 - clr)); }
    this.min.top = Math.min(this.min.top, p.y - Fd.top(p.x, p.z));
    this.min.edge = Math.min(this.min.edge, e2);
    this.clear = p.y - (fl2 - clr); this.edge = e2;
    // ---- the star: she sweeps past
    if (this.goal === 'star' && this.star && !this.star.taken) {
      const dh = Math.hypot(this.star.x - p.x, this.star.z - p.z);
      if (dh < F.PICK_R && Math.abs(this.star.y - p.y) < F.PICK_H) this._take();
    }
    // ---- home: near the tower it takes over
    if (this.goal === 'home' && this.away > F.AWAY_M && dTower < F.LAND_R && t > 3) this._landBegin();
  }

  // the floor: all of it (w 1), or without the tower she leaves from and lands on (w 0)
  _floor(x, z, w) {
    const Fd = this.field;
    return w >= 1 ? Fd.floor(x, z) : w <= 0 ? Fd.floor0(x, z) : lerp(Fd.floor0(x, z), Fd.floor(x, z), w);
  }

  _goalPoint(out) {
    if (this.goal === 'star' && this.star) return out.set(this.star.x, this.star.y, this.star.z);
    // home: first a turn out over the island (a flight, not a hop), then the place out from the crest where it lines up
    if (this.away < F.AWAY_M) return out.set(this.P.x + Math.sin(this.face) * (F.AWAY_M + 40), this.P.y, this.P.z + Math.cos(this.face) * (F.AWAY_M + 40));
    return out.set(this.P.x + Math.sin(this.face) * F.GATE_M, this.P.y + 2.5, this.P.z + Math.cos(this.face) * F.GATE_M);
  }

  _take() {
    const s = this.star;
    s.taken = true; s.tt = 0;
    this.mem.taken = true;
    this.goal = 'home'; this.goalT = 0; this.away = Math.max(this.away, F.AWAY_M + 1);
    if (this.snd) this.snd.play('star_pickup', null, { gain: 1 }); else if (this.sfx) this.sfx.great();
    this._line('Du har stjärnan! Flyg hem till tornet');
    if (this.ctx.log) this.ctx.log({ type: 'minigame', name: 'flygtur_star', id: s.id, t: +this.t.toFixed(1) });
  }

  _starFrame(dt) {
    const s = this.star;
    if (!s) return;
    const o = s.obj;
    o.rotation.y += dt * 1.8;
    if (!s.taken) { o.position.y = s.y + Math.sin(this.t * 2.2) * 0.25; return; }
    // taken: it flies to her and is gone
    s.tt += dt;
    const k = sm(s.tt / 0.45);
    o.position.lerp(this.seat.position, clamp(dt * 10 * (0.3 + k), 0, 1));
    o.scale.setScalar(Math.max(0.001, 1 - k));
    if (k >= 1) o.visible = false;
  }

  // ---- home: the pterosaur flies it
  _landBegin() {
    this.phase = 'land'; this.pt = 0;
    this.land = { stage: 'gate', t: 0 };
    this._line('Hon landar själv. Håll i dig!');
    if (this.hintOn !== false) { this.hintOn = false; this.hud.hideHint(); }
  }
  _land(dt) {
    const L = this.land, p = this.pos, Fd = this.field, fig = this.fig;
    L.t += dt;
    const fx = Math.sin(this.face), fz = Math.cos(this.face);            // the way it faces on the crest: out from the tower
    const back = wrap(this.face + Math.PI);                              // the way it comes in
    if (L.stage === 'gate' || L.stage === 'line') {
      // to the gate out from the crest, then in along the line; the floor and the flight are as in the air
      const d = L.stage === 'gate' ? F.GATE_M : F.FINAL_M * 0.5;
      const gx = this.P.x + fx * d, gz = this.P.z + fz * d, gy = this.P.y + (L.stage === 'gate' ? 3.5 : 2.2);
      const err = wrap(Math.atan2(gx - p.x, gz - p.z) - this.heading), dh = Math.hypot(gx - p.x, gz - p.z);
      this.bank = damp(this.bank, clamp(-err / 0.45, -1, 1) * F.BANK * DEG, F.BANK_K, dt);
      this.turnRate = -(this.bank / (F.BANK * DEG)) * F.TURN * DEG * 1.25;
      this.heading = wrap(this.heading + this.turnRate * dt);
      const want = clamp(Math.atan2(gy - p.y, Math.max(dh, 10)), -F.CLIMB * DEG, F.CLIMB * DEG);
      this.pitch = damp(this.pitch, want, 3, dt);
      this.speed = damp(this.speed, F.LAND_V, 1.2, dt);
      const y0 = p.y, vh = this.speed * Math.cos(this.pitch);
      p.x += Math.sin(this.heading) * vh * dt; p.z += Math.cos(this.heading) * vh * dt; p.y += this.speed * Math.sin(this.pitch) * dt;
      const dT = Math.hypot(p.x - this.P.x, p.z - this.P.z);
      // (on the way in along the line the tower she lands on goes out of the floor again: what is left is what stands round it)
      const free = sm((dT - F.FREE_M[0]) / (F.FREE_M[1] - F.FREE_M[0]));
      if (L.stage === 'line') L.w = Math.min(L.w ?? 1, sm((dT - F.FINAL_M) / 14));
      const clr = F.CLEAR + Math.abs(Math.sin(this.bank)) * HALF * 0.85, fl = this._floor(p.x, p.z, L.stage === 'line' ? L.w : 1) + clr;
      if (free > 0) { const need = lerp(p.y, fl, free); if (p.y < need) p.y = need; }
      this.pathPitch = Math.atan2((p.y - y0) / dt, Math.max(1, vh));
      this.drawPitch = damp(this.drawPitch, clamp(this.pathPitch, -0.6, 0.65), 6, dt);
      this._power = clamp(0.25 + 0.7 * sm(this.pathPitch / 0.2), 0.1, 1);
      fig.fold = damp(fig.fold, 0, 4, dt); fig.look = damp(fig.look, clamp(this.turnRate * 0.5, -0.6, 0.6), 3, dt);
      if (free >= 1) this.min.clear = Math.min(this.min.clear, p.y - (fl - clr));
      this.min.top = Math.min(this.min.top, p.y - Fd.top(p.x, p.z));
      this.clear = p.y - (fl - clr); this.edge = Fd.edge(p.x, p.z); this.min.edge = Math.min(this.min.edge, this.edge);
      if (L.stage === 'gate' && (dh < 13 || L.t > 30)) { L.stage = 'line'; L.t = 0; }
      else if (L.stage === 'line') {
        const al = Math.abs(wrap(back - this.heading));
        if ((dT < F.FINAL_M + 6 && al < 0.6) || dT < F.FINAL_M * 0.75 || L.t > 12) this._finalBegin();
      }
      return;
    }
    if (L.stage === 'final') {
      // the last glide: a curve from where it is to the crest, slower and slower; the wings brake, the feet reach
      const u = clamp(L.t / L.T, 0, 1), s = 1 - Math.pow(1 - u, 1.7);
      const h00 = 2 * s * s * s - 3 * s * s + 1, h10 = s * s * s - 2 * s * s + s, h01 = -2 * s * s * s + 3 * s * s, h11 = s * s * s - s * s;
      const y0 = p.y, x0 = p.x, z0 = p.z;
      p.set(h00 * L.p0.x + h10 * L.m0.x + h01 * L.p1.x + h11 * L.m1.x, h00 * L.p0.y + h10 * L.m0.y + h01 * L.p1.y + h11 * L.m1.y, h00 * L.p0.z + h10 * L.m0.z + h01 * L.p1.z + h11 * L.m1.z);
      const vx = (p.x - x0) / dt, vz = (p.z - z0) / dt, vh = Math.hypot(vx, vz);
      this.speed = Math.hypot(vh, (p.y - y0) / dt);
      if (vh > 0.8) this.heading = wrap(this.heading + wrap(Math.atan2(vx, vz) - this.heading) * (1 - Math.exp(-6 * dt)));
      else this.heading = wrap(this.heading + wrap(back - this.heading) * (1 - Math.exp(-5 * dt)));
      this.bank = damp(this.bank, 0, 3, dt);
      const br = sm((u - 0.3) / 0.45);
      fig.brake = br; fig.sit = sm((u - 0.72) / 0.28); fig.fold = damp(fig.fold, 0, 6, dt);
      this.drawPitch = damp(this.drawPitch, lerp(clamp(Math.atan2((p.y - y0) / dt, Math.max(1, vh)), -0.4, 0.5), F.LAND_RISE * DEG, sm((u - 0.35) / 0.55)), 7, dt);
      this._power = lerp(0.3, 1, br);
      L.k = sm((u - 0.6) / 0.4);                       // how much its feet are on the crest
      fig.look = damp(fig.look, 0, 3, dt); fig.nod = damp(fig.nod, 0.3 * br, 3, dt);
      if (u >= 1) { L.stage = 'settle'; L.t = 0; L.h0 = this.heading; this._play('flyg_vinge', F.FLAP * 0.8); this.speed = 0; }
      return;
    }
    // settled on the crest: a breath, then it turns round to face out again and folds its wings
    const t = L.t, T = F.SETTLE_S;
    const turn = sm((t - 0.55) / 1.15);
    this.heading = wrap(L.h0 + wrap(this.face - L.h0 + 1e-4) * turn);
    L.k = 1; L.hop = Math.sin(Math.PI * clamp((t - 0.55) / 1.15, 0, 1)) * 0.28 * Math.abs(Math.sin((t - 0.55) * 7.5));
    L.rise = lerp(F.LAND_RISE, TORN.RISE, sm((t - 1.6) / 0.9));
    fig.sit = 1; fig.brake = damp(fig.brake, 0, 5, dt);
    fig.spread = t < 1.5 ? damp(fig.spread, 0.55, 5, dt) : damp(fig.spread, 0, 4, dt);
    fig.fold = sm((t - 1.55) / 1.1);
    fig.squat = damp(fig.squat, 0.8 * Math.exp(-t * 2.4) * Math.cos(t * 7) + 0.05, 14, dt);
    fig.nod = damp(fig.nod, 0.12, 3, dt); fig.look = damp(fig.look, 0, 3, dt);
    this._power = 0.1 * (1 - turn);
    this.speed = 0; this.bank = 0;
    if (t > 0.9 && !L.called) { L.called = true; this._call(F.CALL * 0.8); }
    if (t >= T) { this.phase = 'home'; this.pt = 0; fig.fold = 1; fig.spread = 0; }
  }
  _finalBegin() {
    const L = this.land, p = this.pos, fx = Math.sin(this.face), fz = Math.cos(this.face);
    L.stage = 'final'; L.t = 0;
    L.p0 = p.clone();
    // where its body is as it stands on the crest facing in: a little out from its feet, and over them
    L.p1 = new THREE.Vector3(this.P.x + fx * 0.5, this.P.y + 1.45, this.P.z + fz * 0.5);
    const d = L.p0.distanceTo(L.p1);
    L.T = clamp(d / 6.2, 2.2, 5.5);
    const v = Math.max(6, this.speed), vh = v * Math.cos(this.pitch);
    L.m0 = new THREE.Vector3(Math.sin(this.heading) * vh, v * Math.sin(this.pitch), Math.cos(this.heading) * vh).multiplyScalar(d / v * 1.1);
    // it comes in level and a little from below, straight at the crest
    L.m1 = new THREE.Vector3(-fx, 0.25, -fz).multiplyScalar(d * 0.55);
    L.k = 0;
  }

  // ------------------------------------------------------------ the figures posed and placed
  _pose(dt, power) {
    const fig = this.fig, L = this.land;
    this.callT = Math.max(0, (this.callT || 0) - dt);
    fig.mouth = Math.sin(Math.PI * clamp(this.callT / 0.9, 0, 1));
    const ph0 = fig.phase;
    if (this.phase === 'sit' || this.phase === 'home') {
      sitOn(fig, this.P, this.face, dt, power);
    } else if (this.phase === 'land' && L && L.stage === 'settle') {
      sitOn(fig, _v.set(this.P.x, this.P.y + (L.hop || 0), this.P.z), this.heading, dt, power, L.rise ?? F.LAND_RISE);
      this.pos.copy(fig.root.position);
    } else {
      // (bank is to the right when positive: its left wing, on its +x, lifts)
      const q = _q.setFromEuler(_e.set(-this.drawPitch, this.heading, this.bank * (this.phase === 'land' && L.stage === 'final' ? 1 - (L.k || 0) : 1), 'YXZ'));
      // out of the sit: from how it sat to how it flies
      if (this.phase === 'fly' && this.pt < 0.6 && this._qSit) q.copy(_q2.copy(this._qSit).slerp(q, sm(this.pt / 0.6)));
      fig.root.quaternion.copy(q);
      fig.root.position.copy(this.pos);
      if (this.phase !== 'fly') fig.calm = damp(fig.calm, 0, 6, dt);
      fig.pose(dt, power);
      // never a wing tip in the water
      if (this.phase === 'fly' || (L && L.stage !== 'final')) {
        fig.root.updateMatrixWorld(true);
        const low = fig.lowest(), w = this.field.water(this.pos.x, this.pos.z) ? FALT.WATER_Y : this.field.top(this.pos.x, this.pos.z);
        const tip = low - w;
        if (this.pt > 2.5 || this.phase === 'land') this.min.tip = Math.min(this.min.tip, Math.max(tip, 0));
        if (tip < F.WATER_TIP && (this.phase === 'land' || this.pt > 2.5)) { const up = F.WATER_TIP - tip; this.pos.y += up; fig.root.position.y += up; this.min.tip = Math.min(this.min.tip, F.WATER_TIP); }
        this.tip = tip;
      }
      // its feet on the crest as it lands
      if (L && L.stage === 'final' && L.k > 0) {
        const f = fig.feet(_v);
        fig.root.position.x -= L.k * (f.x - this.P.x); fig.root.position.y -= L.k * (f.y - 0.035 * fig.size - this.P.y); fig.root.position.z -= L.k * (f.z - this.P.z);
        if (L.k >= 1) this.pos.copy(fig.root.position);
      }
    }
    // a wing beat heard: each downstroke while it beats hard
    const beat = Math.floor((fig.phase + 1.2) / (2 * Math.PI)) !== Math.floor((ph0 + 1.2) / (2 * Math.PI));
    if (beat && fig.power > 0.42 && this.phase !== 'sit' && this.phase !== 'home') this._play('flyg_vinge', F.FLAP * clamp(fig.power, 0.4, 1));
    // ---- she who rides: on its back at the root of the neck, leaning forward, her hands round the neck
    fig.root.updateMatrixWorld(true);
    fig.model.updateWorldMatrix(false, false);
    this.seat.position.set(F.SEAT[0], F.SEAT[1], F.SEAT[2]).applyMatrix4(fig.model.matrixWorld);
    this.seat.quaternion.copy(fig.root.quaternion);
    // (how much its body is raised: she leans in to the neck by as much as it rears)
    const raise = clamp(Math.asin(clamp(_v.set(0, 0, 1).applyQuaternion(fig.root.quaternion).y, -1, 1)) / (TORN.RISE * DEG), 0, 1.3);
    const lean = lerp(F.LEAN[0], F.LEAN[1], clamp(raise, 0, 1)) * DEG;
    this.lean.rotation.x = lean;
    this._rider(dt, raise);
    if (this.hair) {
      const v = Math.max(this.speed, 0), k = this.phase === 'fly' || this.phase === 'land' ? clamp(v / 16, 0.25, 1) : 0.15;
      this.hair.blow(-Math.sin(this.heading), -Math.cos(this.heading), k);
      this.hair.update(dt);
    }
    // ---- spray where it flies low over the water
    this.spray.update(dt);
    if ((this.phase === 'fly' || this.phase === 'land') && this.field.water(this.pos.x, this.pos.z)) {
      const h = this.pos.y - FALT.WATER_Y;
      if (h < F.SPRAY_M && this.speed > 6) {
        const k = 1 - h / F.SPRAY_M, n = this.rng() < 0.35 + 0.65 * k ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const s = (this.rng() - 0.5) * 2 * HALF * 0.9;
          _v.set(this.pos.x + Math.cos(this.heading) * s - Math.sin(this.heading) * 1.5, FALT.WATER_Y + 0.15, this.pos.z - Math.sin(this.heading) * s - Math.cos(this.heading) * 1.5);
          _v2.set(Math.sin(this.heading) * this.speed * 0.25 + (this.rng() - 0.5) * 1.5, 1.2 + 2.2 * k * this.rng(), Math.cos(this.heading) * this.speed * 0.25 + (this.rng() - 0.5) * 1.5);
          this.spray.spawn(_v, _v2.clone(), { s: 0.7 + 1.2 * k });
        }
        this.sprayOn = true;
        this._sprayT = (this._sprayT || 0) - dt;
        if (this._sprayT <= 0) { this._sprayT = 0.45 + 0.3 * this.rng(); this._play('flyg_stank', F.SPRAY_GAIN * (0.5 + 0.5 * k)); }
      } else this.sprayOn = false;
    } else this.sprayOn = false;
  }

  // her pose, in her own frame (+y to her head, +z her front, +x her left)
  _rider(dt, raise) {
    const r = this.rig, d = _v, k = clamp(raise, 0, 1);
    const bob = Math.sin(this.fig.phase) * 0.03 * this.fig.power;
    for (const s of [1, -1]) {
      const n = s > 0 ? 'l' : 'r';
      // astride: the thighs forward and out round its shoulders, the lower legs down along its sides, the feet back
      r.aim('thigh_' + n, d.set(s * 0.62, 0.05 - 0.25 * k, 0.78));
      r.aim('calf_' + n, d.set(s * 0.22, -0.92, -0.32 + 0.3 * k));
      r.aim('foot_' + n, d.set(s * 0.12, -0.55, 0.6));
      // the arms forward and down, the hands together round the neck
      r.aim('upperarm_' + n, d.set(s * 0.42, 0.1 + 0.1 * k, 0.9));
      r.aim('lowerarm_' + n, d.set(-s * 0.36, 0.22 + 0.15 * k, 0.9));
      r.aim('hand_' + n, d.set(-s * 0.3, 0.1, 0.95));
    }
    // the back a little rounded, the head up to see ahead (and into the turn)
    r.turn('spine_02', X, 0.1 + bob);
    r.turn('spine_03', X, 0.12 + bob);
    r.turn('neck_01', X, -0.3 - 0.1 * (1 - k));
    r.turn('Head', X, -0.62 + 0.35 * k - bob);
    r.apply();
  }

  // ------------------------------------------------------------ the shadow straight under it
  _shadowFrame() {
    const s = this.shadow, p = this.fig.root.position, Fd = this.field;
    const y = Fd.water(p.x, p.z) ? FALT.WATER_Y : Fd.top(p.x, p.z);
    const h = Math.max(0, p.y - y);
    const k = 1 + 0.5 * sm(h / 60);                      // softer and a little wider from high up
    s.position.set(p.x, y + 0.2, p.z);
    s.rotation.y = this.heading;
    const fold = this.fig.fold;
    s.scale.set(F.SHADOW[0] * k * lerp(1, 0.35, fold), 1, F.SHADOW[1] * k);
    s.material.opacity = (Fd.water(p.x, p.z) ? F.SHADOW[3] : F.SHADOW[2]) * lerp(1, 0.45, sm(h / 70));
    this.height = h;
  }

  // ------------------------------------------------------------ the camera: behind and over it, never inside anything
  _terr() {
    const side = this.ctx.side;
    // what the picture lifts the camera by (game/render.js: the ground under her, eased)
    return side && side.c.lift ? groundAt(this.P.x, this.P.z) - side.c.lift(this.P.x, this.P.z) : 0;
  }
  _camera(dt, jump) {
    const p = this.fig.root.position, cam = this.camera, Fd = this.field, L = this.land;
    // the camera comes round behind it; as it lands and afterwards it stays where it came from, so it turns to face the picture
    let hWant = this.heading, back = F.CAM_BACK, up = F.CAM_UP, ahead = F.CAM_AHEAD, kh = F.CAM_K;
    const [sb, su, sa] = F.CAM_SIT;
    if (this.phase === 'sit') { hWant = this.face - sa * DEG; back = sb; up = su; ahead = 3; }
    // (off the crest the camera comes round behind it slowly at first: past the flagpole, not through it)
    if (this.phase === 'fly' && this.pt < 2.3) { const u = sm(this.pt / 1.5); back = lerp(sb, F.CAM_BACK, u); up = lerp(su, F.CAM_UP, u); ahead = lerp(3, F.CAM_AHEAD, u); kh = lerp(0.6, F.CAM_K, sm((this.pt - 0.8) / 1.5)); }
    if (this.phase === 'land' && L && (L.stage === 'final' || L.stage === 'settle')) { hWant = wrap(this.face + Math.PI); back = 14; up = 4.2; ahead = 1.5; kh = 1.6; }
    if (this.phase === 'home') { hWant = wrap(this.face + Math.PI + 0.25 * Math.sin(this.t * 0.4)); back = 13; up = 3.6; ahead = 0.5; kh = 1.2; }
    if (jump || !this.camSet) this.camHeading = hWant;
    else this.camHeading = wrap(this.camHeading + wrap(hWant - this.camHeading) * (1 - Math.exp(-kh * dt)));
    const ch = this.camHeading, sx = Math.sin(ch), cz = Math.cos(ch);
    const want = _v.set(p.x - sx * back, p.y + up - Math.sin(this.drawPitch) * 2.5 * (this.phase === 'fly' ? 1 : 0), p.z - cz * back);
    const at = _v2.set(p.x + sx * ahead, p.y + 1.2 + Math.sin(this.drawPitch) * 2 * (this.phase === 'fly' ? 1 : 0), p.z + cz * ahead);
    if (jump || !this.camSet) { this.camPos.copy(want); this.camAt.copy(at); }
    else { const a = 1 - Math.exp(-5.5 * dt); this.camPos.lerp(want, a); this.camAt.lerp(at, 1 - Math.exp(-8 * dt)); }
    this.camSet = true;
    // never inside anything: over what stands under it, and under the line from it to the pterosaur
    const c = this.camPos;
    let need = Fd.roof(c.x, c.z) + F.CAM_CLEAR;
    for (const u of [0.33, 0.66]) {
      const mx = lerp(c.x, p.x, u), mz = lerp(c.z, p.z, u), top = Fd.roof(mx, mz) + 1.2;
      // (the line's height there, were the camera at `need`)
      const lineY = lerp(need, p.y, u);
      if (lineY < top) need += (top - lineY) / (1 - u);
    }
    // (on the tower itself the pterosaur stands on what the field holds: nothing to keep over within the crest's own reach)
    const nearTower = Math.hypot(c.x - this.P.x, c.z - this.P.z) < 9;
    if (!this.sideCam && c.y < need && !nearTower) c.y = need;
    const margin = c.y - Fd.roof(c.x, c.z);
    this.camMargin = margin;
    if (this.phase === 'fly' && this.pt > 1.5 && !this.sideCam) this.min.cam = Math.min(this.min.cam, margin);
    const terr = this._terr();
    cam.up.set(0, 1, 0);
    if (this.sideCam) {
      // (a test's view from beside it: { dist, yaw: degrees round it from its nose, up }, or from a fixed
      // place { at: [x, m over the sea, z] }, with its own { fov }; the game's own camera goes on unseen)
      const S = this.sideCam, a = this.heading + (S.yaw ?? 90) * DEG, d = S.dist ?? 14;
      if (S.at) cam.position.set(S.at[0], S.at[1] - terr, S.at[2]);
      else cam.position.set(p.x + Math.sin(a) * d, p.y + (S.up ?? 1.5) - terr, p.z + Math.cos(a) * d);
      cam.lookAt(p.x, p.y + 0.6 - terr, p.z);
    } else {
      cam.position.set(c.x, c.y - terr, c.z);
      cam.lookAt(this.camAt.x, this.camAt.y - terr, this.camAt.z);
    }
    const fov = lerp(F.FOV[0], F.FOV[1], sm((this.speed - F.CRUISE) / (F.DIVE_V - F.CRUISE)));
    this.fov = damp(this.fov || F.FOV[0], this.phase === 'fly' || this.phase === 'land' ? fov : F.FOV[0], 2, dt || 0.016);
    const show = this.sideCam && this.sideCam.fov ? this.sideCam.fov : this.fov;
    if (Math.abs(cam.fov - show) > 0.01) { cam.fov = show; cam.updateProjectionMatrix(); }
  }

  // ------------------------------------------------------------ the gold triangle over the goal, and at the picture's edge
  _marker(dt) {
    const cam = this.camera, terr = this._terr();
    let gx, gy, gz, on = this.phase === 'fly';
    if (this.goal === 'star' && this.star && !this.star.taken) { gx = this.star.x; gy = this.star.y + F.STAR_SIZE * 0.55; gz = this.star.z; }
    else { gx = this.P.x; gy = this.P.y + 5.5; gz = this.P.z; if (this.away < F.AWAY_M) on = false; }
    // the marker's own height is over the flat ground (the hills lift it in the picture)
    const flat = gy - (this.real ? groundAt(gx, gz) : 0);
    this.mark.update(dt, { t: this.t, camera: cam, on, near: false, x: gx, y: flat, z: gz });
    if (this.mark.root.visible) {
      // seen from the air: beyond 40 m it keeps its size on the screen (the marker's own law stops growing there)
      const d = Math.hypot(cam.position.x - gx, cam.position.z - gz, cam.position.y + terr - gy);
      const k = Math.max(1, d / 40) * F.MARK_K, m = this.mark;
      m.root.position.y = flat + (m.pos.y - flat) * k;
      m.pos.y = m.root.position.y;
      m.size *= k;
      m.root.scale.setScalar(m.size);
      const Lg = this.real ? groundAt(gx, gz) : 0;
      m.bound.center.y = m._cy + 0.5 * Lg / m.size;
      m.bound.radius = m._r * 1.6 + (0.5 * Math.abs(Lg) + 2) / m.size;
    }
    // the small triangle at the edge when the goal is out of the picture
    const a = this._arrow;
    if (!a) return;
    let show = false;
    if (F.PIL && on && !this.sideCam) {
      const v = _v.set(gx, gy - terr, gz).project(cam);
      const behind = _v2.set(gx, gy - terr, gz).applyMatrix4(cam.matrixWorldInverse).z > 0;
      if (behind || Math.abs(v.x) > 0.94 || Math.abs(v.y) > 0.9) {
        let dx = v.x, dy = v.y;
        if (behind) { dx = -dx; dy = -dy; if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) dx = 1; }
        const w = innerWidth, h = innerHeight, m = 54;
        const ang = Math.atan2(dy * h, dx * w);
        // out from the middle to the edge of the picture, a margin in
        const ex = (w / 2 - m) / Math.max(1e-3, Math.abs(Math.cos(ang))), ey = (h / 2 - m) / Math.max(1e-3, Math.abs(Math.sin(ang))), rr = Math.min(ex, ey);
        const px = w / 2 + Math.cos(ang) * rr, py = h / 2 - Math.sin(ang) * rr;
        a.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) rotate(${(90 - ang / DEG).toFixed(1)}deg)`;
        show = true;
        this.arrow = { x: Math.round(px), y: Math.round(py), deg: Math.round(90 - ang / DEG) };
      }
    }
    if (!show) this.arrow = null;
    a.style.display = show ? 'block' : 'none';
  }

  // ------------------------------------------------------------ the bots: a good one flies to the star and home, a bad one steers wrong
  botInput(kind) {
    const b = blankInput();
    if (this.phase !== 'fly') return b;
    const p = this.pos;
    if (kind === 'dalig') {
      // long turns one way and the other, up to the ceiling and down to the water: never towards the goal
      const t = this.pt;
      b.x = Math.sin(t * 0.21) > 0.2 ? 1 : Math.sin(t * 0.21) < -0.6 ? -1 : 0;
      b.y = Math.sin(t * 0.13 + 1) > 0 ? 1 : -1;
    } else {
      const G = this._goalPoint(_v3), err = wrap(Math.atan2(G.x - p.x, G.z - p.z) - this.heading);
      b.x = err < -0.12 ? 1 : err > 0.12 ? -1 : 0;
      const dh = Math.hypot(G.x - p.x, G.z - p.z), want = Math.atan2(G.y - p.y, Math.max(dh, 15));
      b.y = want > this.pitch + 0.1 ? 1 : want < this.pitch - 0.1 ? -1 : 0;
    }
    b.left = b.x < 0; b.right = b.x > 0; b.up = b.y > 0; b.down = b.y < 0;
    if (b.x < 0) b.held.add('KeyA'); if (b.x > 0) b.held.add('KeyD'); if (b.y > 0) b.held.add('KeyW'); if (b.y < 0) b.held.add('KeyS');
    return b;
  }

  // where it is in a few seconds: the island's tiles round that place are streamed in too (game/update.js, city.js setLead)
  lead() {
    if (!F.LEAD_M || this.noLead || !this.real || (this.phase !== 'fly' && this.phase !== 'land')) return null;
    return this._lead.set(this.pos.x + Math.sin(this.heading) * F.LEAD_M, 0, this.pos.z + Math.cos(this.heading) * F.LEAD_M);
  }

  // a test's hand: in the air at a place (x, z, m over the sea, compass degrees), clear of the tower
  place(x, z, y, deg = 0) {
    this.phase = 'fly'; this.pt = Math.max(this.pt, 10); this.land = null;
    this.pos.set(x, y, z); this.heading = Math.PI - deg * DEG; this.pitch = 0; this.pathPitch = 0; this.drawPitch = 0; this.bank = 0; this.speed = F.CRUISE;
    this.off = 1; this.cleared = true; this._qSit = null; this.camSet = false;
    const f = this.fig; f.sit = 0; f.fold = 0; f.spread = 0; f.squat = 0; f.brake = 0;
  }

  state() {
    const r = (v) => (v == null || !isFinite(v) ? null : +v.toFixed(2)), p = this.fig ? this.fig.root.position : this.pos, L = this.land;
    const feet = this.fig ? this.fig.feet(new THREE.Vector3()) : null;
    const cam = this.camPos;
    return {
      phase: this.phase, stage: L ? L.stage : null, goal: this.goal, free: this.free, t: r(this.t),
      pos: [r(p.x), r(p.y), r(p.z)], heading: r((((Math.PI - this.heading) / DEG) % 360 + 360) % 360), speed: r(this.speed), pitch: r((this.pathPitch || 0) / DEG), bank: r(this.bank / DEG),
      height: r(this.height), clear: r(this.clear), edge: r(this.edge), tip: r(this.tip), camMargin: r(this.camMargin), edgeK: r(this.edgeK || 0),
      min: { clear: r(this.min.clear), edge: r(this.min.edge), cam: r(this.min.cam), tip: r(this.min.tip), top: r(this.min.top) }, off: r(this.off),
      launchY: r(this.launchY), perch: [r(this.P.x), r(this.P.y), r(this.P.z)],
      feet: feet ? [r(feet.x), r(feet.y), r(feet.z)] : null, feetOff: feet ? r(Math.hypot(feet.x - this.P.x, feet.y - 0.035 * this.fig.size - this.P.y, feet.z - this.P.z)) : null,
      fold: this.fig ? r(this.fig.fold) : null, sit: this.fig ? r(this.fig.sit) : null, power: this.fig ? r(this.fig.power) : null,
      star: this.star ? { id: this.star.id, name: this.star.name, pos: [r(this.star.x), r(this.star.y), r(this.star.z)], up: r(this.star.up), taken: this.star.taken } : null,
      spots: this.spots ? this.spots.map((s) => ({ id: s.id, ok: s.ok, d: Math.round(s.d), up: r(s.up), edge: Math.round(s.edge) })) : null,
      away: r(this.away), helped: r(this.helped), line: this.line, mark: this.mark ? this.mark.root.visible : false, arrow: this.arrow || null,
      cam: [r(cam.x), r(cam.y), r(cam.z)], rider: !!(this.seat && this.seat.visible), hair: this.hair && this.hair.state ? this.hair.state().k : null,
      spray: !!this.sprayOn, stick: this.stick && this.stick.id != null ? [r(this.stick.x), r(this.stick.y)] : null, mem: { ...this.mem }, own: this.own,
    };
  }

  dispose() {
    if (this._on) for (const [n, fn] of this._on) window.removeEventListener(n, fn);
    if (this._stickEl) this._stickEl.remove();
    if (this._arrow) this._arrow.remove();
    if (this.wind && this.wind.stop) this.wind.stop(0.3);
    if (this.mark) this.mark.dispose();
    if (this.markGroup) this.scene.remove(this.markGroup);
    // the tower's own pterosaur sits again; our own goes
    if (this.fig) { const f = this.fig; f.look = 0; f.nod = 0; f.mouth = 0; }
    if (this.own && this.fig) this.fig.dispose();
    else if (this.odla) this.odla.back();
    if (this.air) {
      this.scene.remove(this.air);
      // (her model's geometry is the kit's cached one: only what was made here is freed)
      if (this.shadow) { this.shadow.geometry.dispose(); if (this.shadow.material.map) this.shadow.material.map.dispose(); this.shadow.material.dispose(); }
      if (this.spray) { this.spray.points.geometry.dispose(); this.spray.mat.dispose(); }
      if (this.rider) this.rider.model.traverse((o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); });
      if (this.star) this.star.obj.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });
    }
  }
}
