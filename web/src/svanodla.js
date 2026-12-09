// Svanödlan (Kim 2026-12-01: "det ska komma en enorm svanödla som man ska mata
// med tårta (som ett minigame) när man åker båt"): a huge and kind plesiosaur
// that comes up beside Djurgårdsfärjan out on the water. The ferry all but
// stops, she lays her long neck in over the aft deck, and the heroine feeds
// her cake from the rail (minigames/svanodla.js). No danger, no weapons.
//
//   W.svan = new Svan({ scene, camera, canvas, ferry: () => W.ferry, hero: () => W.hero, sound, saves, log, params, setLine })
//   W.svan.begin()                // a crossing begins (ferryflow.js crossTo): does she come this time?
//   W.svan.update(dt, t)          // every frame of the crossing, before the ferry's own (ferryflow.js updateFerry)
//   W.svan.owns                   // the minigame has the frame: the ferry leaves the camera alone
//   W.svan.cancel()               // the crossing was cut short
//
// When she comes is in SVANODLA below, to change: the first
// crossing always, after that now and then. ?svanodla=1 every crossing,
// ?svanodla=0 never; under automation (the tests) only with ?svanodla=1, as
// the story (story.js), so that the tests' crossings are what they were.
//
// The model is built in Blender (blender/svanodla.py: no CC0 plesiosaur was to
// be found): straight along her body, and posed here every frame: the neck's
// swan curve reaching for a point, the jaw, the flippers, the tail.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MinigameRunner } from './minigames/index.js';
import { QuestMarker } from './sido/marker.js';
import { FERRY } from './ferry.js';

// Everything one may want to change.
export const SVANODLA = {
  FORSTA: true,          // the first crossing: she always comes
  CHANS: 0.35,           // after that: the chance each crossing (0 = never again, 1 = every time)
  VAR: 0.16,             // where on the way she comes up, as a share of the crossing (the areas are swapped at 0.40: keep it under 0.25)
  VANTA: 12,             // s she waits for the heroine to come to the rail before the feeding begins by itself
  STIGER: 3.2,           // s to come up, and to dive again
  TARTBITAR: 8,          // pieces of cake (the minigame)
  LANGD: 1.6,            // her size (1 = 16,5 m from snout to tail)
  PLATS: [2.0, -15.5, -0.3],   // where she lies off the rail: m along it, m out (minus is out over the water), and how she is turned (rad)
  RAD: 'En svanödla! Gå till relingen i aktern och ge henne tårta',   // the goal line while she waits
  TACK: 'Svanödlan dyker. Hej då!',                                    // and when she leaves
};

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const NECK_N = 8;

// ---------------------------------------------------------------- the figure
// The model with its bones, posed in code. Her own frame: +z forward, y up,
// the waterline at y = 0 when `rise` is 1.
let _gltf = null;
export class SvanFigure {
  static async load() {
    if (!_gltf) _gltf = new GLTFLoader().loadAsync('/assets/svanodla.glb');
    const g = await _gltf;
    return new SvanFigure(g.scene);
  }

  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = 'svanodla';
    this.model = scene;
    this.root.add(scene);
    this.root.scale.setScalar(SVANODLA.LANGD);
    this.bones = {};
    scene.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh || o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.userData.cameraIgnore = true; if (o.material) { o.material.roughness = 0.34; o.material.envMapIntensity = 0.6; } }
    });
    // the rest pose in her own frame: each bone's orientation and the way it points
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Quaternion().copy(this.root.getWorldQuaternion(new THREE.Quaternion())).invert();
    this.rest = {};
    for (const [n, b] of Object.entries(this.bones)) {
      const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
      this.rest[n] = { q, local: b.quaternion.clone(), pos: this.root.worldToLocal(b.getWorldPosition(new THREE.Vector3())) };
    }
    const dir = (a, b) => this.rest[b].pos.clone().sub(this.rest[a].pos).normalize();
    this.chain = [];
    for (let i = 0; i < NECK_N; i++) this.chain.push('neck_' + i);
    this.chain.push('head');
    this.len = [];
    for (let i = 0; i < this.chain.length; i++) {
      const a = this.chain[i], b = this.chain[i + 1];
      this.rest[a].dir = b ? dir(a, b) : new THREE.Vector3(0, 0, 1);
      this.len.push(b ? this.rest[b].pos.distanceTo(this.rest[a].pos) : 0.95);   // the head: to the middle of the mouth
    }
    this.base = this.rest.neck_0.pos.clone();
    this.reach = this.len.reduce((a, b) => a + b, 0);
    this.rise = 0;                 // 0 under the water, 1 afloat
    this.mouth = 0;                // 0 shut .. 1 wide open
    this.alpha = 1.25; this.beta = 0.17; this.yaw = 0;
    this.goal = null;              // a point in the world her mouth reaches for; null: she holds her neck like a swan
    this.t = 0;
    this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._m = new THREE.Vector3();
    this.pose(0, 0);
  }

  // where the chain's end is for a base angle a and a bend b per joint, in the neck's own plane: [along, up]
  _end(a, b) {
    let x = 0, y = 0;
    for (let i = 0; i < this.len.length; i++) { const t = a - i * b; x += this.len[i] * Math.cos(t); y += this.len[i] * Math.sin(t); }
    return [x, y];
  }

  // Pose her for this frame. The neck: a base angle up from the water and an even bend forward along
  // it (a swan's neck), found so that the mouth comes to the goal; without a goal, a calm S.
  pose(dt, t) {
    this.t = t;
    let a = 1.3 + 0.05 * Math.sin(t * 0.7), b = 0.2 + 0.02 * Math.sin(t * 0.9 + 1), yaw = 0.25 * Math.sin(t * 0.35);
    if (this.goal) {
      const g = this.root.worldToLocal(this._v.copy(this.goal)).sub(this.base);
      yaw = clamp(Math.atan2(g.x, g.z), -115 * DEG, 115 * DEG);
      let d = Math.hypot(g.x, g.z), h = g.y;
      const far = Math.hypot(d, h), max = this.reach * 0.97;
      if (far > max) { d *= max / far; h *= max / far; }
      // two unknowns, two equations: a few Newton steps from where the neck is now
      a = this.alpha; b = this.beta;
      for (let k = 0; k < 8; k++) {
        const [x0, y0] = this._end(a, b), ex = d - x0, ey = h - y0;
        if (ex * ex + ey * ey < 1e-4) break;
        const e = 1e-3, [xa, ya] = this._end(a + e, b), [xb, yb] = this._end(a, b + e);
        const j11 = (xa - x0) / e, j21 = (ya - y0) / e, j12 = (xb - x0) / e, j22 = (yb - y0) / e, det = j11 * j22 - j12 * j21;
        if (Math.abs(det) < 1e-6) break;
        a = clamp(a + clamp((ex * j22 - ey * j12) / det, -0.3, 0.3), 0.05, 1.9);
        b = clamp(b + clamp((ey * j11 - ex * j21) / det, -0.08, 0.08), -0.1, 0.42);
      }
    }
    const k = dt > 0 ? 1 - Math.exp(-9 * dt) : 1;
    this.alpha += (a - this.alpha) * k; this.beta += (b - this.beta) * k; this.yaw += (yaw - this.yaw) * k;
    // each bone of the neck to its direction (its parent's orientation taken off again)
    const parentQ = this._pq || (this._pq = new THREE.Quaternion());
    parentQ.copy(this.rest.body.q);
    const q = this._q, dirV = this._v;
    const at = (this._mouth || (this._mouth = new THREE.Vector3())).copy(this.base);
    for (let i = 0; i < this.chain.length; i++) {
      const name = this.chain[i], R = this.rest[name];
      const ang = this.alpha - i * this.beta, yw = this.yaw * Math.min(1, (i + 1) / 3);
      // the head a little more level than the last bone of the neck, so that she looks at the heroine
      const el = i === this.chain.length - 1 ? ang * 0.85 : ang;
      dirV.set(Math.sin(yw) * Math.cos(el), Math.sin(el), Math.cos(yw) * Math.cos(el));
      q.setFromUnitVectors(R.dir, dirV).multiply(R.q);
      this.bones[name].quaternion.copy(parentQ).invert().multiply(q);
      parentQ.copy(q);
      at.addScaledVector(dirV, this.len[i]);
    }
    // the jaw drops round her own sideways axis
    const J = this.rest.jaw;
    this._jawAxis = this._jawAxis || new THREE.Vector3(1, 0, 0).applyQuaternion(J.q.clone().invert());
    this.bones.jaw.quaternion.copy(J.local).multiply(q.setFromAxisAngle(this._jawAxis, 0.62 * clamp(this.mouth, 0, 1)));
    // the flippers paddle, the tail sways
    for (const [name, ph, sx] of [['flip_fl', 0, 1], ['flip_fr', Math.PI, -1], ['flip_bl', 1.6, 1], ['flip_br', 1.6 + Math.PI, -1]]) {
      const F = this.rest[name];
      if (!F || !this.bones[name]) continue;
      F.ax = F.ax || new THREE.Vector3(0, 0, 1).applyQuaternion(F.q.clone().invert());
      this.bones[name].quaternion.copy(F.local).multiply(q.setFromAxisAngle(F.ax, sx * (0.16 * Math.sin(t * 1.3 + ph) - 0.05)));
    }
    for (let i = 0; i < 3; i++) {
      const T = this.rest['tail_' + i];
      if (!T) continue;
      T.ax = T.ax || new THREE.Vector3(0, 1, 0).applyQuaternion(T.q.clone().invert());
      this.bones['tail_' + i].quaternion.copy(T.local).multiply(q.setFromAxisAngle(T.ax, 0.14 * Math.sin(t * 0.9 - i * 0.8)));
    }
    // up out of the water, and a slow bob
    // (afloat she rides high: her back well over the water)
    this.model.position.y = 0.2 - 6.2 * (1 - clamp(this.rise, 0, 1)) ** 1.5 + 0.08 * Math.sin(t * 0.8);
    this.model.rotation.x = -0.05 * Math.sin(t * 0.6);
  }

  // her mouth in the world (the end of the neck's chain as it is posed now)
  mouthAt(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.model.localToWorld(out.copy(this._mouth));
  }

  dispose() { if (this.root.parent) this.root.parent.remove(this.root); }
}

// ---------------------------------------------------------------- the crossing's moment
export class Svan {
  constructor(c) {
    this.c = c;
    this.state = 'none';
    this.coming = false;
    this.fig = null;
    this.seenSession = 0;
    this.result = null;
    const p = c.params;
    const want = p ? p.get('svanodla') : null;
    this.forced = want === '1';
    this.off = want === '0' || (want !== '1' && typeof navigator !== 'undefined' && navigator.webdriver);
    this.group = new THREE.Group();
    this.group.name = 'svan';
    this.group.visible = false;
    c.scene.add(this.group);
  }

  get owns() { return this.state === 'playing'; }
  get showLine() { return this.state === 'rising' || this.state === 'waiting' || this.state === 'leaving'; }

  // how many times this profile has seen her (the session's count without a profile)
  _seen() { const s = this.c.saves; return s && s.enabled && s.current ? ((s.current.svanodla && s.current.svanodla.seen) || 0) : this.seenSession; }

  // a crossing begins: does she come?
  begin() {
    this.cancel();
    if (this.off) { this.coming = false; return false; }
    const first = this._seen() === 0;
    this.coming = this.forced || (first ? SVANODLA.FORSTA : Math.random() < SVANODLA.CHANS);
    if (this.coming && !this.fig && !this._loading) this._loading = SvanFigure.load().then((f) => { this.fig = f; this.group.add(f.root); }).catch((e) => { console.warn('svanödlan', e); this.coming = false; });
    this.c.log({ type: 'game', name: 'svan', coming: this.coming, first });
    return this.coming;
  }

  // The feeding place's frame on the ferry: at the aft deck's rail on her side; local -z is out over
  // the water, +z in over the deck (where the minigame's camera stands).
  _frame() {
    const F = this.c.ferry(), s = this.side, h = F.heading;
    const p = F._local(s * this.spot.x, this.spot.z, new THREE.Vector3());
    return { x: p.x, y: F.root.position.y, z: p.z, heading: Math.atan2(-s * Math.cos(h), -s * Math.sin(h)) };
  }

  update(dt, t) {
    const F = this.c.ferry(), hero = this.c.hero();
    if (!F || !hero) return;
    if (this.state === 'none') {
      // she comes up once the ferry is under way and out on the water, before the areas are swapped
      if (!this.coming || !this.fig || F.phase !== 'sailing' || F.swapped || !F.L || F.s < SVANODLA.VAR * F.L || F.s > 0.3 * F.L) return;
      this.side = F.deck && F.deck.x < 0 ? -1 : 1;
      this.spot = { x: 2.25, z: 10.0 };
      this.state = 'rising'; this.st = 0; this.again = false;
      F.hold = true;
      this.group.visible = true;
      this.fig.rise = 0; this.fig.goal = null; this.fig.mouth = 0;
      this.c.setLine(SVANODLA.RAD);
      // the view turns to where she comes up (ferry.js camLook), unless the player is turning it herself
      { const fr0 = this._frame(); F.camLook = { x: fr0.x - Math.sin(fr0.heading) * 9, z: fr0.z - Math.cos(fr0.heading) * 9, until: t + 4.5 }; }
      if (this.c.sound) this.c.sound.play('boat_horn', { x: F.pos.x, y: 4, z: F.pos.z }, { gain: 0.35 });
      this.c.log({ type: 'game', name: 'svan_rising', side: this.side, s: Math.round(F.s) });
    }
    this.st += dt;
    // she lies off the aft quarter, turned a little towards the deck
    const fr = this._frame();
    this.group.position.set(fr.x, FERRY.WATER, fr.z);
    this.group.rotation.y = fr.heading;
    const fig = this.fig;
    fig.root.position.set(SVANODLA.PLATS[0], 0, SVANODLA.PLATS[1]);
    fig.root.rotation.y = SVANODLA.PLATS[2];
    if (this.state === 'rising') {
      fig.rise = Math.min(1, this.st / SVANODLA.STIGER);
      if (fig.rise >= 1) { this.state = 'waiting'; this.st = 0; }
    } else if (this.state === 'waiting') {
      // her head in over the rail, looking for the heroine; the triangle over it, as over anyone with a task
      this.group.updateMatrixWorld(true);
      const look = this._tmp || (this._tmp = new THREE.Vector3());
      look.set(hero.pos.x, F.root.position.y + 1.9, hero.pos.z);
      const here = this.group.localToWorld(new THREE.Vector3(0.2, 3.3, -1.5));
      fig.goal = here.lerp(look, 0.25);
      fig.mouth = 0.15 + 0.15 * Math.sin(t * 2.2);
      if (!this.marker) this.marker = new QuestMarker(this.c.scene);
      const m = fig.mouthAt(new THREE.Vector3());
      this.marker.update(dt, { t, camera: this.c.camera, on: true, near: false, x: m.x, y: m.y + 1.0, z: m.z });
      const D = F.deck;
      const near = D && Math.sign(D.x) === this.side && Math.hypot(D.x - this.side * this.spot.x, D.z - this.spot.z) < 2.6;
      // (after she left the feeding, Escape or the cross: it begins again only when she has stepped
      // away from the rail and come back, and if she does not within VANTA s the swan lizard dives)
      if (this.again) {
        if (!near) this.away = true;
        if (near && this.away) this._play();
        else if (this.st > SVANODLA.VANTA) this._dive();
      } else if (near || this.st > SVANODLA.VANTA) this._play();
    } else if (this.state === 'playing') {
      const run = this.run;
      run.update(dt);
      if (run.finished) { if (run.left) this._left(); else this._played(); }
    } else if (this.state === 'leaving') {
      fig.goal = null; fig.mouth = 0;
      fig.rise = Math.max(0, 1 - this.st / SVANODLA.STIGER);
      if (this.st > SVANODLA.STIGER + 0.4) { this.state = 'none'; this.group.visible = false; this.coming = false; this.c.setLine(''); F.camLook = null; }
    }
    if (this.state !== 'playing' && fig) fig.pose(dt, t);
  }

  _play() {
    const F = this.c.ferry(), hero = this.c.hero(), c = this.c;
    if (this.marker) this.marker.update(0, { t: 0, camera: c.camera, on: false, near: false, x: 0, y: -50, z: 0 });
    // where she stood on the deck: back there if she leaves the feeding
    this._from = F.deck ? { x: F.deck.x, z: F.deck.z } : null;
    // she stands at the rail, facing out
    F.freeze = { x: this.side * this.spot.x, z: this.spot.z, heading: this.side * Math.PI / 2 };
    c.setLine('');
    const fr = this._frame();
    const bot = c.params ? c.params.get('minibot') : null;
    this.run = new MinigameRunner({
      scene: c.scene, camera: c.camera, origin: new THREE.Vector3(fr.x, fr.y, fr.z), heading: fr.heading, full: false,
      sound: c.sound, parent: document.body, inputEl: c.canvas || window, log: c.log, bot: bot || null,
      hero, creature: this.fig, follow: () => this._frame(), pieces: SVANODLA.TARTBITAR, waterY: FERRY.WATER,
    });
    this.state = 'playing'; this.st = 0;
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    this.run.start('svanodla').catch((e) => { console.warn('svanödlans minispel', e); this.run.state = 'done'; this.run.result = { game: 'svanodla', stars: 0, score: 0, passed: false, detail: { error: String(e) } }; });
    c.log({ type: 'game', name: 'svan_play' });
  }

  _played() {
    const F = this.c.ferry(), r = this.run.result;
    this.result = r ? { stars: r.stars, score: r.score, detail: r.detail } : null;
    this.run = null;
    // back with the crossing: her model is ours again, the ferry goes on, she dives
    if (this.fig.root.parent !== this.group) this.group.add(this.fig.root);
    F.freeze = null; F.hold = false;
    this.seenSession++;
    const s = this.c.saves;
    if (s && s.svanSeen) s.svanSeen(r ? r.stars : 0, r && r.detail ? r.detail.caught || 0 : 0);
    this.state = 'leaving'; this.st = 0;
    { const fr0 = this._frame(); F.camLook = { x: fr0.x - Math.sin(fr0.heading) * 9, z: fr0.z - Math.cos(fr0.heading) * 9, until: 1e12 }; this._lookOff = true; }
    this.c.setLine(SVANODLA.TACK);
    this.c.log({ type: 'game', name: 'svan_fed', stars: r ? r.stars : 0, caught: r && r.detail ? r.detail.caught : 0 });
  }

  // She left the feeding (minigames/index.js leave()): nothing is counted or saved. She stands where
  // she stood, and the swan lizard waits at the rail with the triangle as before.
  _left() {
    const F = this.c.ferry();
    this.run = null; this.result = null;
    if (this.fig.root.parent !== this.group) this.group.add(this.fig.root);
    F.freeze = null;
    if (this._from && F.deck) { F.deck.x = this._from.x; F.deck.z = this._from.z; }
    this.state = 'waiting'; this.st = 0; this.again = true; this.away = false;
    this.c.setLine(SVANODLA.RAD);
    this.c.log({ type: 'game', name: 'svan_left' });
  }
  // she dives without having been fed (the feeding was left and not taken up again)
  _dive() {
    const F = this.c.ferry();
    F.freeze = null; F.hold = false;
    if (this.marker) this.marker.update(0, { t: 0, camera: this.c.camera, on: false, near: false, x: 0, y: -50, z: 0 });
    this.state = 'leaving'; this.st = 0; this.again = false;
    this.c.setLine('');
    this.c.log({ type: 'game', name: 'svan_unfed' });
  }

  // the crossing was cut short, or a new one begins
  cancel() {
    const F = this.c.ferry && this.c.ferry();
    if (this.run) { const r = this.run; this.run = null; r.cancel(); }
    if (this.fig && this.fig.root.parent !== this.group) this.group.add(this.fig.root);
    if (F) { F.hold = false; F.freeze = null; }
    if (this.marker) { this.marker.dispose(); this.marker = null; }
    if (this.showLine) this.c.setLine('');
    this.state = 'none';
    this.group.visible = false;
  }

  status() {
    return { state: this.state, coming: this.coming, off: this.off, forced: this.forced, seen: this._seen(), side: this.side || 0, loaded: !!this.fig, result: this.result,
      rise: this.fig ? +this.fig.rise.toFixed(2) : 0, run: this.run ? { state: this.run.state, game: this.run.game && this.run.game.state ? this.run.game.state() : null } : null };
  }
}
