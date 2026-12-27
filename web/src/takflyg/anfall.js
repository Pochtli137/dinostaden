// The pterosaurs that come at her in the air over Gamla stan (docs/takflyg.md; a prototype behind
// ?takflyg=1; Kim 2026-12-27: "att hon blir anfallen av dinosar i luften"). They are pterosaurs, the
// figure of the ones over the ferry (flygodla.js), smaller than the one she rides and of another colour.
// No weapons, nobody dies. Few and easy: one at a time, and each is seen and heard long before it is there:
//   show   it comes into the picture far ahead and crosses her bow, with a call;
//   aim    it turns in towards her, and calls again;
//   dive   it comes at where she will be if she flies straight on. It does not follow a turn or a dive of
//          hers (only the little a flight drifts sideways by itself): she turns away, or flies under or over it;
//   leave  past her, or after it reached her, it flies off.
// When it reaches her the game (minigames/takflyg.js hit()) shakes her pterosaur, which loses height and
// glides down to the nearest roof. This file only flies them; it knows nothing of roofs.
// Everything one may want to change is in ANFALL below.

import * as THREE from 'three';
import { FlygFigure } from '../flygodla.js';
import { FALT } from '../flygtur/falt.js';

export const ANFALL = {
  FIRST_S: [5, 9],            // s after she has come in west of the islands: the first one
  EVERY_S: [20, 30],          // s from one has left to the next
  SIZE: 1.1,                  // 1 = 6.6 m from wing tip to wing tip (the one she rides is 1.75)
  TINT: [0.62, 0.2, 0.16],    // its colour, times the figure's own: a dark red
  SHOW_S: 2.6, AIM_S: 1.3, DIVE_S: 2.6, LEAVE_S: 6,
  // where it is, from her and in the way she flew when it came: m ahead, m to its side, m over her
  FROM: [88, 52, 15],         // where it comes into the picture
  CROSS: [66, -16, 10],       // where it has crossed her bow to (the other side)
  TURN: [50, -3, 9],          // where it has turned in from
  HIT_R: 4.5,                 // m: this near at the end of its dive, it has reached her
  FOLLOW: 2.5,                // m/s: how fast its aim follows where she drifts to sideways (a turn of hers is 10 m/s and more); never up or down
  LEAVE_V: 19, LEAVE_UP: 16,  // m/s and degrees up as it flies off
  CALL: [0.85, 1.0],          // the gains of its two calls
  CALL_M: 14,                 // m from her, towards it, the calls are heard from (it is far off: it would not be heard)
  SHADOW: [6.2, 2.8, 0.42],   // its shadow under it: m across the wings and along the body, and how dark
  CLEAR: 3.5,                 // m it keeps over what stands under it
};

const A = ANFALL, DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _e = new THREE.Euler(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

function blob() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Anfall {
  // group: where its figure is drawn (true heights); sound: the game's (sound.js) or null; rng: 0..1
  constructor({ group, sound = null, rng = Math.random, log = null } = {}) {
    this.group = group; this.sound = sound; this.rng = rng; this.log = log;
    this.fig = null; this.mats = [];
    this.phase = 'idle'; this.pt = 0;
    this.next = null;                 // s of flying where they come, until the next one (null: she has not been there yet)
    this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.heading = 0; this.pitch = 0; this.bank = 0; this.callT = 0;
    this.side = 1; this.h0 = 0;
    this.aim = new THREE.Vector3(); this.from = new THREE.Vector3();
    this.force = null;                // a test's hand: 'hit' (it follows her whatever she does) or 'miss'
    this.stats = { came: 0, hit: 0, missed: 0, broke: 0, calls: 0 };
    this.last = null;                 // how the last one ended: 'hit' | 'miss' | 'broke'
    this.dist = null;                 // m from her now
    this.ready = FlygFigure.load({ size: A.SIZE }).then((f) => {
      if (this.gone) return null;
      f.root.name = 'takflyg_anfallare';
      const tint = new THREE.Color(...A.TINT);
      f.model.traverse((m) => {
        if (!m.material) return;
        const c = m.material.clone(); c.color.multiply(tint); c.userData = {};
        m.material = c; this.mats.push(c);
      });
      f.root.visible = false;
      group.add(f.root);
      this.fig = f;
      return f;
    }).catch((e) => { console.warn('anfall', e); return null; });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blob(), color: 0x000000, transparent: true, opacity: A.SHADOW[2], depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.shadow.renderOrder = 2; this.shadow.frustumCulled = false; this.shadow.userData.cameraIgnore = true; this.shadow.visible = false;
    group.add(this.shadow);
  }

  get on() { return this.phase !== 'idle'; }
  // a test's hand: the next one comes now
  now() { this.next = 0; }
  _between(r) { return r[0] + (r[1] - r[0]) * this.rng(); }
  _call(her, gain) {
    this.callT = 0.9; this.stats.calls++;
    if (!this.sound) return;
    // (heard from her side of it: it is far off)
    _v.copy(this.pos).sub(her).setLength(A.CALL_M).add(her);
    this.sound.play('flygodla_call', { x: _v.x, y: _v.y, z: _v.z }, { gain });
  }
  // where it is in her frame: [ahead, to its side, over] from her, in the way she flew when it came
  _rel(her, r, out) {
    const sx = Math.sin(this.h0), cz = Math.cos(this.h0);
    return out.set(her.x + sx * r[0] + cz * this.side * r[1], her.y + r[2], her.z + cz * r[0] - sx * this.side * r[1]);
  }

  // it breaks off (she lands, she is on a roof, she has left for the islands): away at once
  leave(why = 'broke') {
    if (this.phase === 'idle' || this.phase === 'leave') return;
    if (why === 'broke') { this.stats.broke++; this.last = 'broke'; }
    this.phase = 'leave'; this.pt = 0;
    if (this.vel.lengthSq() < 1) this.vel.set(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(A.LEAVE_V);
  }

  // A frame. S: { pos (her pterosaur), heading, pitch (rad, of its path), speed, can (they may come at her
  // here and now), field (takflyg/falt.js) }. Returns 'hit' the frame one reaches her.
  update(dt, S) {
    const f = this.fig, her = S.pos;
    let out = null;
    this.callT = Math.max(0, this.callT - dt);
    if (this.phase === 'idle') {
      if (!S.can || !f) return null;
      if (this.next == null) this.next = this._between(A.FIRST_S);
      this.next -= dt;
      if (this.next > 0) return null;
      // ---- one comes
      this.side = this.rng() < 0.5 ? -1 : 1; this.h0 = S.heading;
      this.phase = 'show'; this.pt = 0;
      this._rel(her, A.FROM, this.pos); this.prev.copy(this.pos);
      this.heading = wrap(S.heading + Math.PI * 0.5 * -this.side); this.pitch = 0; this.bank = 0;
      f.fold = 0; f.sit = 0; f.spread = 0; f.brake = 0; f.squat = 0; f.calm = 0; f.look = 0; f.nod = 0.1;
      f.root.visible = true; this.shadow.visible = true;
      this.stats.came++; this.last = null;
      this._call(her, A.CALL[0]);
      if (this.log) this.log({ type: 'takflyg', name: 'anfall', side: this.side });
    }
    if (!f) return null;
    this.pt += dt;
    this.prev.copy(this.pos);
    let power = 0.6;
    if ((this.phase === 'show' || this.phase === 'aim' || this.phase === 'dive') && !S.can) this.leave('broke');
    if (this.phase === 'show') {
      const u = sm(this.pt / A.SHOW_S);
      this._rel(her, [lerp(A.FROM[0], A.CROSS[0], u), lerp(A.FROM[1], A.CROSS[1], u), lerp(A.FROM[2], A.CROSS[2], u)], this.pos);
      if (this.pt >= A.SHOW_S) { this.phase = 'aim'; this.pt = 0; this._call(her, A.CALL[1]); }
    } else if (this.phase === 'aim') {
      const u = sm(this.pt / A.AIM_S);
      this._rel(her, [lerp(A.CROSS[0], A.TURN[0], u), lerp(A.CROSS[1], A.TURN[1], u), lerp(A.CROSS[2], A.TURN[2], u)], this.pos);
      power = 0.8;
      if (this.pt >= A.AIM_S) {
        // ---- it commits: where she is in DIVE_S if she flies straight on
        this.phase = 'dive'; this.pt = 0;
        this.from.copy(this.pos);
        this._ahead(S, A.DIVE_S, this.aim);
        if (this.force === 'miss') { this.aim.x += Math.cos(S.heading) * 16; this.aim.z -= Math.sin(S.heading) * 16; }
      }
    } else if (this.phase === 'dive') {
      const left = Math.max(0, A.DIVE_S - this.pt);
      // (its aim follows what she drifts by herself, and no more)
      if (this.force !== 'miss') {
        const want = this._ahead(S, left, _w);
        if (this.force !== 'hit') want.y = this.aim.y;      // (never up or down after her: under it or over it she is clear)
        const d = want.distanceTo(this.aim), step = (this.force === 'hit' ? 1e3 : A.FOLLOW) * dt;
        if (d > 1e-4) this.aim.lerp(want, Math.min(1, step / d));
      }
      const u = clamp(this.pt / A.DIVE_S, 0, 1);
      this.pos.lerpVectors(this.from, this.aim, u * (0.75 + 0.25 * u));
      power = 0.15; f.fold = damp(f.fold, 0.3, 4, dt);
      const d = this.pos.distanceTo(her);
      if (u > 0.7 && d < A.HIT_R) {
        this.stats.hit++; this.last = 'hit'; out = 'hit';
        if (this.log) this.log({ type: 'takflyg', name: 'anfall_traff', d: +d.toFixed(1) });
        this.phase = 'leave'; this.pt = 0;
      } else if (u >= 1) {
        this.stats.missed++; this.last = 'miss';
        if (this.log) this.log({ type: 'takflyg', name: 'anfall_miss', d: +d.toFixed(1) });
        this.phase = 'leave'; this.pt = 0;
      }
    } else if (this.phase === 'leave') {
      // on the way it flew, and up
      const v = this.vel, h = Math.atan2(v.x, v.z), sp = damp(Math.hypot(v.x, v.z), A.LEAVE_V * Math.cos(A.LEAVE_UP * DEG), 1.5, dt);
      v.x = Math.sin(h) * sp; v.z = Math.cos(h) * sp; v.y = damp(v.y, A.LEAVE_V * Math.sin(A.LEAVE_UP * DEG), 1.8, dt);
      this.pos.addScaledVector(v, dt);
      power = 0.9; f.fold = damp(f.fold, 0, 4, dt);
      if (this.pt >= A.LEAVE_S) {
        this.phase = 'idle'; f.root.visible = false; this.shadow.visible = false;
        this.next = this._between(A.EVERY_S);
        this.dist = null;
        return out;
      }
    }
    // never into what stands under it (but in its dive: she is over all of it herself)
    const Fd = S.field;
    if (Fd && this.phase !== 'dive') { const fl = Fd.floor(this.pos.x, this.pos.z) + A.CLEAR; if (this.pos.y < fl) this.pos.y = fl; }
    // ---- how it is drawn: its nose along the way it goes, banked into its turn
    if (this.phase !== 'leave' && dt > 1e-5) this.vel.copy(this.pos).sub(this.prev).divideScalar(dt);
    const v = this.vel, vh = Math.hypot(v.x, v.z);
    if (vh > 0.5) {
      const h = Math.atan2(v.x, v.z), turn = wrap(h - this.heading);
      this.heading = wrap(this.heading + turn * (1 - Math.exp(-6 * dt)));
      this.bank = damp(this.bank, clamp(-turn * 2.2, -0.8, 0.8), 4, dt);
      this.pitch = damp(this.pitch, clamp(Math.atan2(v.y, vh), -0.9, 0.7), 6, dt);
    }
    f.root.quaternion.setFromEuler(_e.set(-this.pitch, this.heading, this.bank, 'YXZ'));
    f.root.position.copy(this.pos);
    f.mouth = Math.sin(Math.PI * clamp(this.callT / 0.9, 0, 1));
    f.pose(dt, power);
    this.dist = this.pos.distanceTo(her);
    // its shadow straight under it
    const s = this.shadow;
    if (Fd) {
      const wet = Fd.water(this.pos.x, this.pos.z), y = wet ? FALT.WATER_Y : Fd.top(this.pos.x, this.pos.z), h = Math.max(0, this.pos.y - y);
      s.position.set(this.pos.x, y + 0.25, this.pos.z);
      s.rotation.y = this.heading;
      const k = 1 + 0.5 * sm(h / 60);
      s.scale.set(A.SHADOW[0] * k, 1, A.SHADOW[1] * k);
      s.material.opacity = A.SHADOW[2] * (wet ? 1.5 : 1) * lerp(1, 0.5, sm(h / 70));
    }
    return out;
  }

  // where she is in s seconds if she flies straight on
  _ahead(S, s, out) {
    const vh = S.speed * Math.cos(S.pitch);
    return out.set(S.pos.x + Math.sin(S.heading) * vh * s, S.pos.y + S.speed * Math.sin(S.pitch) * s, S.pos.z + Math.cos(S.heading) * vh * s);
  }

  state() {
    const r = (v) => (v == null || !isFinite(v) ? null : +v.toFixed(2));
    return {
      phase: this.phase, t: r(this.pt), next: r(this.next), dist: r(this.dist), side: this.side, last: this.last, force: this.force,
      pos: this.on ? [r(this.pos.x), r(this.pos.y), r(this.pos.z)] : null, ...this.stats,
      size: A.SIZE, shown: !!(this.fig && this.fig.root.visible),
    };
  }

  dispose() {
    this.gone = true;
    if (this.fig) this.fig.dispose();
    for (const m of this.mats) m.dispose();
    this.group.remove(this.shadow);
    this.shadow.geometry.dispose(); if (this.shadow.material.map) this.shadow.material.map.dispose(); this.shadow.material.dispose();
  }
}
