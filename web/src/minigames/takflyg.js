// The roof flight (docs/takflyg.md): a prototype behind ?takflyg=1. Kim 2026-12-27, of what makes a child
// fly a fourth time: "att hon blir anfallen av dinosar i luften och kan landa på hustak i gamla stan och
// där uppe är det fler uppdrag."
//
// It is the flight from Kastellet's top (flygtur.js) with three things added:
//   * it reaches Gamla stan: the edge runs round both areas with Strömmen open between them
//     (takflyg/falt.js), and over the water the other area is built under her (takflyg/index.js swap);
//   * other pterosaurs come at her over Gamla stan (takflyg/anfall.js). One that reaches her shakes her
//     pterosaur, which loses height and glides down to the nearest roof. Nothing is lost;
//   * it sits down on roofs: by itself near the roof where the gold star lies (as it lands by itself at
//     the tower), on any roof she steers down low over, and when it is struck. On the roof the flight
//     rests (phase 'perch') and she walks (takflyg/index.js onRoof, roofs.js); E by it and it flies again.
// The star lies on a roof at a real place: she lands, walks to it, flies home to the tower.
// With the switch the side quests start this game for the flight (sido/index.js _minigame); without a
// host (the test page) it is the flight as it was.
// Everything one may want to change is in TAKFLYG below.

import * as THREE from 'three';
import Flygtur, { FLYGTUR } from './flygtur.js';
import { gltf, clamp, lerp, damp } from './kit.js';
import { FlygFigure } from '../flygodla.js';
import { TORN, sitOn } from '../tornodla.js';
import { groundAt } from '../terrain.js';
import { Anfall } from '../takflyg/anfall.js';

export const TAKFLYG = {
  // ---- over Strömmen (m east; Gamla stan's quay is at 340, Skeppsholmen's shore at about 540)
  SWAP_W: 430, SWAP_E: 470,   // flying west past the first, Gamla stan is built under her; flying east past the second, Skeppsholmen
  HOLD_W: 385, HOLD_E: 500,   // until the area ahead stands she is turned back here, over the water
  HOLD_K: 3,                  // how sharply: m of edge a metre
  ARRIVE: [300, -40],         // where Gamla stan is streamed in first: Skeppsbron
  // ---- the star: on a roof at a real place (one each flight, in turn)
  STARS: [{ id: 'borshuset', name: 'Börshusets tak, vid Stortorget', x: 10, z: -33 }],
  STAR_SIZE: 1.5, STAR_UP: 0.95,   // m across (the street's is 0.75, the flight's own 4), and m over the roof
  STAR_PAD: [14, 30],         // m from the star the pterosaur sets her down: she walks the rest
  STAR_LAND_R: 75,            // m from the star: here the pterosaur takes over and lands, as at the tower
  HELP_S: 150,                // s without the goal reached before the pterosaur finds the way itself (the flight's own is 70: this way is longer)
  // ---- down on a roof
  LOW_S: 0.6, LOW_M: 1.8,     // the stick held down this long, this near the lowest it flies: it sits down on a roof ahead
  PAD_AHEAD: [8, 36], PAD_SIDE: 8,   // m ahead and to the sides a place to land is looked for
  PAD_DROP: [0.5, 14],        // m the place lies under it
  GATE_FROM: 60,              // m: from farther off it flies to a gate first, as at the tower
  NEAR_R: 160,                // m: how far the nearest roof is looked for when it is struck
  ROOF_LEAP: [15, 58],        // degrees up it keeps for the first second off a roof (off the tower it dives): at least, and at most where a taller house stands by
  OUT_M: 18, OUT_CLEAR: 1.6,  // the way off a roof: m out it looks for what stands in the way, and m it keeps over that
  OUT_TURN: [1.0, 4],         // how fast it turns to that way where it sits (1/s): while she walks, and when she is on its back
  BACK_M: 22, BACK_S: 2.6,    // m from the roof it left, or s: from here home is the tower again
  GRACE_S: 8,                 // s after it left a roof: none comes at her, and it does not sit down again
  // ---- struck
  WOBBLE_S: 1.0,              // s it reels before it glides down
  SHAKE: 0.55,                // how hard the picture shakes (the street's bite is 0.18 on a camera 2.6 m off)
  // ---- where they come at her
  ATTACK_X: 410,              // m east: only west of this (never over Skeppsholmen and Kastellholmen)
  // ---- what it cannot climb over (the church spires stand over the ceiling)
  TALL_S: [1.2, 2.4, 3.6],    // s ahead it looks for it
};

const T = TAKFLYG, F = FLYGTUR, DEG = Math.PI / 180;
const HALF = 3.3 * TORN.SIZE;
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _v = new THREE.Vector3();

export default class Takflyg extends Flygtur {
  static id = 'takflyg';

  async build() {
    const side = this.ctx.side || null;
    const host = this.host = side && side.c.takflyg ? side.c.takflyg() : null;
    this.helpT = 0; this.lowT = 0; this.lookT = 0; this.grace = 0; this.shake = 0;
    this.roofPad = null; this.roofWhy = null; this.roofLeft = null; this.struck = null; this.tallDir = 0; this.tallK = 0;
    this.rstar = null; this.starPads = [];
    this.counts = { lands: 0, low: 0, star: 0, struck: 0, mounts: 0 };
    // the edge round both areas (the heights come as each area stands): without it the flight is the old one
    this.wide = null;
    if (host) { try { this.wide = await host.field(side.level); } catch (e) { console.warn('takflyg: fältet', e); } }
    await super.build();
    if (!host || !this.wide) return;
    // ---- its own pterosaur for the whole flight: the tower's belongs to the island, which is built again while she is away
    if (!this.own && this.fig) {
      const lent = this.fig, mine = await FlygFigure.load({ size: TORN.SIZE });
      this.air.add(mine.root);
      mine.fold = lent.fold; mine.sit = lent.sit; mine.spread = lent.spread; mine.nod = lent.nod; mine.phase = lent.phase;
      lent.root.visible = false;
      this.tower = this.odla; this.odla = null; this.fig = mine; this.own = true;
      sitOn(mine, this.P, this.face, 0.016);
      this.pos.copy(mine.root.position);
    }
    this.home = { P: this.P, face: this.face };       // the tower's crest: home, whatever roof it sits on meanwhile
    // ---- both areas' heights under one edge
    this.wide.set(host.region, this.field);
    this.part = this.field; this.field = this.wide;
    this.wide.gate = (x) => this._gate(x);
    // ---- a flight without the adventure's star (Ebba's "en tur till") has the roof's star too
    if (this.free && !this.star) { await this._star(); if (this.star) this.goal = 'star'; }
    if (this.star && this.star.onRoof && this.goal === 'star') this._line('Stjärnan: ' + this.star.name);
    // ---- the ones that come at her
    this.anfall = new Anfall({ group: this.air, sound: this.snd, rng: this.rng, log: this.ctx.log });
    this._pose(0.016, 0);
    this._camera(0, true);
  }

  // ------------------------------------------------------------ whose line, whose ground
  _line(s) { this.line = s; if (this.host) this.host.line(s); else super._line(s); }
  _terr() { return this.host ? this.host.terr() : super._terr(); }

  // more edge while the area ahead does not stand yet: she is turned back over the water
  _gate(x) {
    const host = this.host, B = F.EDGE_BAND;
    const west = host.region === 'gamla_stan' && !host.swapping && this.wide.has('gamla_stan');
    const east = host.region !== 'gamla_stan' && !host.swapping;
    let e = 1e9;
    if (!west) e = Math.min(e, B + (x - T.HOLD_W) * T.HOLD_K);
    if (!east) e = Math.min(e, B + (T.HOLD_E - x) * T.HOLD_K);
    // (never far under nothing: the flight puts her back by as much as she is outside, flygtur.js, and both lines are shut while an area is built)
    return Math.max(e, -20);
  }
  // the island under her is torn down / the other one stands (takflyg/index.js swap)
  leaving(region) { if (region !== 'gamla_stan') this.tower = null; }
  arrived(to) {
    if (to === 'gamla_stan') return;
    // the tower's own pterosaur of the island built again: unseen while she is out with ours
    const o = this.host.tower();
    if (o && o.ready) o.ready.then(() => { if (this.gone || this.tower === o || o.gone) return; const f = o.lend(); if (f) { f.root.visible = false; this.tower = o; } });
  }

  // ------------------------------------------------------------ the star: on a roof at a real place
  async _star() {
    const host = this.host;
    if (!host || !this.wide) return super._star();
    const R = await host.roofsLoad();
    if (!R) return super._star();
    const want = new URLSearchParams(location.search).get('takstjarna');
    const s0 = T.STARS.find((o) => o.id === want) || T.STARS[(Math.max(1, this.mem.flights) - 1) % T.STARS.length];
    await R.need(s0.x, s0.z, 70);
    const roof = R.surface(s0.x, s0.z);
    if (!roof) return super._star();
    const g = new THREE.Group(); g.name = 'takflyg_stjarna';
    const side = this.ctx.side, env = (side && side.c.env) || this.scene.environment || null;
    try {
      const m = (await gltf('/assets/star.glb')).scene.clone(true);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).length() || 1;
      m.scale.setScalar(T.STAR_SIZE / size);
      const gold = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.62, 0.1), metalness: F.STAR_LOOK[2], roughness: 0.42, envMap: env, envMapIntensity: F.STAR_LOOK[0], emissive: new THREE.Color(0.85, 0.4, 0.0), emissiveIntensity: F.STAR_LOOK[1] });
      m.traverse((o) => { if (o.isMesh) { o.material = gold; o.castShadow = false; o.frustumCulled = false; o.userData.cameraIgnore = true; } });
      g.add(m);
    } catch (e) { g.add(new THREE.Mesh(new THREE.OctahedronGeometry(T.STAR_SIZE * 0.4), new THREE.MeshBasicMaterial({ color: 0xffc74a }))); }
    const y = roof + T.STAR_UP;
    g.position.set(s0.x, y, s0.z);
    this.air.add(g);
    this.star = this.rstar = { id: s0.id, name: s0.name, hint: '', x: s0.x, y, z: s0.z, up: T.STAR_UP, roof, obj: g, taken: false, k: 1, onRoof: true };
    this.mem.star = s0.id; this.spots = [];
    // where the pterosaur can set her down by it: on its roof, a walk away, with a straight way to it
    const pads = [];
    for (let dz = -T.STAR_PAD[1]; dz <= T.STAR_PAD[1]; dz += 2) for (let dx = -T.STAR_PAD[1]; dx <= T.STAR_PAD[1]; dx += 2) {
      const d = Math.hypot(dx, dz);
      if (d < T.STAR_PAD[0] || d > T.STAR_PAD[1]) continue;
      const p = R.pad(s0.x + dx, s0.z + dz, s0);
      if (!p || Math.abs(p.y - roof) > 2.5 || !R.straight(p.her.x, p.her.z, s0.x, s0.z)) continue;
      pads.push(p);
    }
    this.starPads = pads;
  }
  // (in the air she does not take it: it lies on the roof, and she walks to it)
  _take() { if (this.star && this.star.onRoof) return; super._take(); }
  // she has walked to it (takflyg/index.js)
  takeStar() {
    const s = this.star;
    if (!s || s.taken) return;
    s.taken = true; s.tt = 0;
    this.mem.taken = true;
    this.goal = 'home'; this.goalT = 0; this.helpT = 0; this.away = Math.max(this.away, F.AWAY_M + 1);
    this._line('Du har stjärnan! Flyg hem till tornet');
    if (this.ctx.log) this.ctx.log({ type: 'minigame', name: 'flygtur_star', id: s.id, t: +this.t.toFixed(1), roof: true });
  }

  // ------------------------------------------------------------ a frame
  tick(dt, inp) {
    if (this.phase === 'perch') return;                     // (she walks on the roof: the game's own frame, perchFrame)
    if (this.phase === 'home' && this.roofPad) { this._perch(); return; }
    if (this.phase === 'sit' && this.roofLeft && this.exit) this.face = wrap(this.face + wrap(this.exit.face - this.face) * (1 - Math.exp(-T.OUT_TURN[1] * Math.min(dt, 0.05))));
    super.tick(dt, inp);
    if (this.anfall) this._anfallFrame(Math.min(dt, 0.05));
    this.shake = Math.max(0, this.shake - Math.min(dt, 0.05) * 1.2);
  }

  _anfallFrame(dt) {
    const host = this.host, A = this.anfall;
    const can = this.phase === 'fly' && !this.struck && this.grace <= 0 && host.region === 'gamla_stan' && !host.swapping && this.wide.has('gamla_stan') && this.pos.x < T.ATTACK_X;
    const r = A.update(dt, { pos: this.pos, heading: this.heading, pitch: this.pathPitch || 0, speed: this.speed, can, field: this.field });
    if (r === 'hit') this.hit();
  }
  // one of them reached her: it shakes, reels and loses height, then glides down to the nearest roof
  hit() {
    if (this.phase !== 'fly' || this.struck) return;
    this.struck = { t: 0 };
    this.counts.struck++;
    this.shake = T.SHAKE; this.lowT = 0;
    this.host.hurt(this.pos);
    this._call(F.CALL);
    if (this.ctx.log) this.ctx.log({ type: 'takflyg', name: 'struck' });
  }

  _fly(dt, I) {
    const host = this.host;
    if (!host || !this.wide) return super._fly(dt, I);
    const p = this.pos, Fd = this.field;
    // ---- over Strömmen the other area is built under her
    if (!host.swapping) {
      if (host.region !== 'gamla_stan' && p.x < T.SWAP_W) host.swap('gamla_stan', T.ARRIVE);
      else if (host.region === 'gamla_stan' && p.x > T.SWAP_E) host.swap('skeppsholmen', [p.x + 80, p.z]);
    }
    // ---- off a roof: home is the tower again once it is clear of the roof
    if (this.roofLeft && (Math.hypot(p.x - this.roofLeft.x, p.z - this.roofLeft.z) > T.BACK_M || this.pt > T.BACK_S)) { this.P = this.home.P; this.face = this.home.face; this.roofLeft = null; }
    this.grace = Math.max(0, this.grace - dt);
    // ---- the help comes later than in the flight over the two islands: the way is longer
    this.helpT += dt;
    if (this.helpT < T.HELP_S) this.goalT = Math.min(this.goalT, F.HELP_S - 1);
    // ---- a flight with no adventure may land at the tower at any time, the roof's star taken or not
    if (this.free && this.goal === 'star' && !this.roofLeft && this.away > F.AWAY_M && this.pt > 3 && Math.hypot(p.x - this.P.x, p.z - this.P.z) < F.LAND_R) this.goal = 'home';
    let J = I;
    // ---- struck: it reels and sinks, and then it finds a roof
    const S = this.struck;
    if (S) {
      S.t += dt;
      J = { turn: clamp(I.turn * 0.3 + Math.sin(S.t * 10) * 0.7, -1, 1), climb: -0.8 };
      if (S.t > T.WOBBLE_S) {
        const pad = host.region === 'gamla_stan' ? this._padNear() : null;
        this.struck = null;
        if (pad) { this._roofLand(pad, 'struck'); return; }
      }
    }
    // ---- what it cannot climb over: it turns past it
    J = this._tall(J);
    const top0 = this.min.top;
    super._fly(dt, J);
    if (this.phase !== 'fly') return;
    if (S) this.bank += Math.sin(S.t * 13) * 0.9 * dt;
    // (off a roof it climbs: the tower's leap is a dive, and there is no roof to dive from here)
    if (this.roofT && this.pt < 1.6) {
      this.pitch = Math.max(this.pitch, (this.leap || T.ROOF_LEAP[0] * DEG) * (1 - sm((this.pt - 1.0) / 0.6)));
      // (and never into the house beside the roof it leaves: the floor counts all of it only 14 m out, flygtur.js FREE_M)
      const top = Fd.top(p.x, p.z) + T.OUT_CLEAR * 0.6, near = this.roofLeft && Math.hypot(p.x - this.roofLeft.x, p.z - this.roofLeft.z) < 3.5;
      if (!near && p.y < top) { this.lifted = Math.max(this.lifted || 0, top - p.y); p.y = top; }
      // (the flight's own measure against the surface under her, flygtur.js min.top: not while she is still over the place it sat on, as the tower's crest is not counted)
      this.min.top = near ? top0 : Math.min(top0, p.y - Fd.top(p.x, p.z));
    } else if (this.roofT) this.roofT = false;
    // (never left inside what stands over the ceiling: out of it the nearest way)
    if (Fd.floor(p.x, p.z) + F.CLEAR > F.CEIL) {
      const gx = Fd.floor(p.x + 4, p.z) - Fd.floor(p.x - 4, p.z), gz = Fd.floor(p.x, p.z + 4) - Fd.floor(p.x, p.z - 4), l = Math.hypot(gx, gz);
      if (l > 1e-3) { p.x -= gx / l * this.speed * dt * 1.5; p.z -= gz / l * this.speed * dt * 1.5; }
    }
    this._roofLook(dt, I);
  }

  // what stands higher than it flies (a church spire over the ceiling): to the side where it is lower
  _tall(I) {
    const Fd = this.field, p = this.pos, lim = F.CEIL - F.CLEAR - 1.5, h = this.heading, v = Math.max(8, this.speed);
    let k = 0;
    for (const s of T.TALL_S) if (Fd.floor(p.x + Math.sin(h) * v * s, p.z + Math.cos(h) * v * s) > lim) { k = 1 - 0.25 * (s - T.TALL_S[0]) / (T.TALL_S[2] - T.TALL_S[0]); break; }
    this.tallK = k;
    if (!k) { this.tallDir = 0; return I; }
    if (!this.tallDir) {
      const a = 0.6, L = v * 2.4;
      // (heading falls as it turns right)
      const right = Fd.floor(p.x + Math.sin(h - a) * L, p.z + Math.cos(h - a) * L), left = Fd.floor(p.x + Math.sin(h + a) * L, p.z + Math.cos(h + a) * L);
      this.tallDir = right <= left ? 1 : -1;
    }
    return { turn: lerp(I.turn, this.tallDir, k), climb: I.climb };
  }

  // the way off the roof it sits on: where the least stands in the way (rather the way it faces), and how steeply it must climb there
  _wayOut(pad) {
    const R = this.host.roofs, Fd = this.field, y0 = pad.y + 1.45;
    let best = null;
    for (let k = 0; k < 12; k++) {
      const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 30 * DEG, a = this.face + off, sx = Math.sin(a), cz = Math.cos(a);
      let need = 0;
      for (let d = 3; d <= T.OUT_M; d += 1.5) {
        const x = pad.x + sx * d, z = pad.z + cz * d, top = Math.max((R && R.surface(x, z)) || 0, Fd.top(x, z));
        need = Math.max(need, Math.atan2(top + T.OUT_CLEAR - y0, d));
      }
      const score = need + Math.abs(off) * 0.08;
      if (!best || score < best.score) best = { face: wrap(a), need, score };
    }
    return best;
  }

  // ------------------------------------------------------------ down on a roof
  // In the air over Gamla stan: does it sit down now?
  _roofLook(dt, I) {
    const host = this.host, R = host.roofs, p = this.pos;
    if (!R || host.region !== 'gamla_stan' || host.swapping) return;
    R.need(p.x, p.z, T.NEAR_R + 30);
    if (this.pt < 4 || this.grace > 0 || this.struck) return;
    // the roof where the star lies: the pterosaur takes over, as at the tower
    const s = this.star;
    if (this.goal === 'star' && s && s.onRoof && !s.taken && Math.hypot(s.x - p.x, s.z - p.z) < T.STAR_LAND_R) {
      const pad = this._starPad();
      if (pad) { this._roofLand(pad, 'star'); return; }
    }
    // she steers down, as low as it flies, over a roof it can sit on
    const clr = F.CLEAR + Math.abs(Math.sin(this.bank)) * HALF * 0.85;
    if (I.climb < -0.5 && this.clear - clr < T.LOW_M) this.lowT += dt; else this.lowT = Math.max(0, this.lowT - dt * 2);
    this.lookT -= dt;
    if (this.lowT > T.LOW_S && this.lookT <= 0) {
      this.lookT = 0.2;
      const pad = this._padAhead();
      if (pad) this._roofLand(pad, 'low');
    }
  }
  // nothing of the roofs stands in the line from it to where its body is as it stands on the place
  _clearLine(pad) {
    const R = this.host.roofs, p = this.pos, y1 = pad.y + 1.45, d = Math.hypot(pad.x - p.x, pad.z - p.z), n = Math.max(2, Math.ceil(d / 1.5));
    for (let i = 1; i < n; i++) {
      const u = i / n;
      if (d * (1 - u) < 2.5) break;
      const top = R.surface(lerp(p.x, pad.x, u), lerp(p.z, pad.z, u));
      if (top && top > lerp(p.y, y1, u) - 0.8) return false;
    }
    return true;
  }
  _padAhead() {
    const R = this.host.roofs, p = this.pos, sx = Math.sin(this.heading), cz = Math.cos(this.heading);
    let best = null, bs = 1e9;
    for (let d = T.PAD_AHEAD[0]; d <= T.PAD_AHEAD[1]; d += 2) for (let s = -T.PAD_SIDE; s <= T.PAD_SIDE; s += 2) {
      const score = d + Math.abs(s) * 2;
      if (score >= bs) continue;
      const x = p.x + sx * d + cz * s, z = p.z + cz * d - sx * s, y = R.surface(x, z);
      if (!y || p.y - y < T.PAD_DROP[0] || p.y - y > T.PAD_DROP[1]) continue;
      const pad = R.pad(x, z, this.star && !this.star.taken ? this.star : null);
      if (!pad || !this._clearLine(pad)) continue;
      best = pad; bs = score;
    }
    return best;
  }
  // by the star: the place nearest to her that she comes straight in on
  _starPad() {
    const p = this.pos;
    let best = null, bd = 1e9;
    for (const pad of this.starPads) {
      const d = Math.hypot(pad.x - p.x, pad.z - p.z) + (this._clearLine(pad) ? 0 : 40);
      if (d < bd) { bd = d; best = pad; }
    }
    return best;
  }
  // struck: the nearest roof it can sit on, rather ahead than behind, not above it
  _padNear() {
    const R = this.host.roofs, p = this.pos;
    if (!R) return null;
    let best = null, bs = 1e9;
    for (let r = 6; r <= T.NEAR_R && r < bs; r += 6) {
      const n = Math.max(6, Math.round(2 * Math.PI * r / 7));
      for (let i = 0; i < n; i++) {
        const a = this.heading + i / n * 2 * Math.PI, score = r * (1.3 - 0.3 * Math.cos(a - this.heading));
        if (score >= bs) continue;
        const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = R.surface(x, z);
        if (!y || y > p.y + 3) continue;
        const pad = R.pad(x, z);
        if (pad) { best = pad; bs = score; }
      }
    }
    return best;
  }

  // the pterosaur flies it down: the tower's own landing (flygtur.js _land), with the roof for a crest
  _roofLand(pad, why) {
    const p = this.pos, d = Math.hypot(p.x - pad.x, p.z - pad.z);
    this.roofPad = pad; this.roofWhy = why; this.roofLeft = null; this.roofT = false;
    this.P = new THREE.Vector3(pad.x, pad.y, pad.z);
    // (it comes in along the line from where it is: afterwards it sits facing back the way it came, which was clear)
    this.face = d > 1 ? Math.atan2(p.x - pad.x, p.z - pad.z) : wrap(this.heading + Math.PI);
    this.phase = 'land'; this.pt = 0;
    this.land = { stage: d > T.GATE_FROM ? 'gate' : 'line', t: 0 };
    this.lowT = 0;
    this.counts.lands++;
    if (why !== 'struck') this.counts[why]++;        // (a struck one was counted when it was struck)
    this._line(why === 'struck' ? 'Hon landar på ett tak. Håll i dig!' : 'Hon landar själv. Håll i dig!');
    if (this.hintOn !== false) { this.hintOn = false; this.hud.hideHint(); }
    if (this.anfall) this.anfall.leave('broke');
    if (this.ctx.log) this.ctx.log({ type: 'takflyg', name: 'roof_land', why, x: +pad.x.toFixed(1), y: +pad.y.toFixed(1), z: +pad.z.toFixed(1) });
  }
  _finalBegin() {
    super._finalBegin();
    // (onto a roof it comes from above: the tower's crest it reaches level and a little from below, out of the open air)
    if (this.roofPad) { const L = this.land, fx = Math.sin(this.face), fz = Math.cos(this.face), d = L.p0.distanceTo(L.p1); L.m1.set(-fx, -0.12, -fz).multiplyScalar(d * 0.55); }
  }

  // it has sat down and folded its wings: she stands beside it, and the game is hers (takflyg/index.js perch)
  _perch() {
    const host = this.host, pad = this.roofPad, s = this.star;
    this.phase = 'perch'; this.pt = 0; this.land = null; this.struck = null;
    this.exit = this._wayOut(pad);      // (not `out`: that is the runner's word for a game that put her out, minigames/index.js)
    this.seat.visible = false; this.shadow.visible = false;
    if (this._stickEl) this._stickEl.style.display = 'none';
    if (this.stick) { this.stick.id = null; this.stick.x = this.stick.y = 0; }
    if (this._arrow) this._arrow.style.display = 'none';
    this.arrow = null;
    if (this.wind && this.wind.setGain) { this._windG = 0; this.wind.setGain(0); }
    if (this.anfall) this.anfall.leave('broke');
    const here = s && s.onRoof && !s.taken && Math.hypot(s.x - pad.x, s.z - pad.z) < T.STAR_PAD[1] + 12;
    // she faces the star when it lies on this roof, else the way the pterosaur looks
    const to = here ? Math.atan2(s.x - pad.her.x, s.z - pad.her.z) : this.face;
    this._line(here ? 'Gå till stjärnan' : this.goal === 'star' && s ? 'Stjärnan: ' + s.name : this.mem.taken && !this.free ? 'Du har stjärnan! Flyg hem till tornet' : 'Flyg en sväng och landa på tornet');
    if (!host.perch(pad, (((Math.PI - to) / DEG) % 360 + 360) % 360)) { this.mount(); return; }
    if (this.ctx.log) this.ctx.log({ type: 'takflyg', name: 'perched', why: this.roofWhy, star: !!here });
  }
  // every frame she walks on the roof (takflyg/index.js update): it sits and looks at her, the star turns, the gold triangle shows the way
  perchFrame(dt, cam) {
    if (this.phase !== 'perch') return;
    dt = Math.min(dt, 0.05);
    this.t += dt; this.pt += dt;
    const fig = this.fig, P = this.P, h = this.host.hero(), s = this.star;
    let want = 0.5 * Math.sin(this.pt * 0.4), nod = 0.08;
    if (h) { const dx = h.pos.x - P.x, dz = h.pos.z - P.z; if (Math.hypot(dx, dz) < 30) { want = clamp(wrap(Math.atan2(dx, dz) - this.face), -80 * DEG, 80 * DEG); nod = 0.3; } }
    fig.look = damp(fig.look, want, 2.2, dt); fig.nod = damp(fig.nod, nod, 2.5, dt);
    fig.fold = damp(fig.fold, 1, 5, dt); fig.spread = damp(fig.spread, 0, 5, dt); fig.sit = 1; fig.brake = 0; fig.calm = 0;
    fig.squat = damp(fig.squat, 0.07 * Math.sin(this.pt * 1.1), 6, dt);
    this.callT = Math.max(0, (this.callT || 0) - dt);
    fig.mouth = Math.sin(Math.PI * clamp(this.callT / 0.9, 0, 1));
    // (it turns, where it sits, to the way it will leap)
    if (this.exit) this.face = wrap(this.face + wrap(this.exit.face - this.face) * (1 - Math.exp(-T.OUT_TURN[0] * dt)));
    sitOn(fig, P, this.face, dt, 0);
    this.spray.update(dt);
    if (this.anfall) this.anfall.update(dt, { pos: fig.root.position, heading: this.face, pitch: 0, speed: 0, can: false, field: this.field });
    // the star: it turns where it lies; taken, it comes to her and is gone
    if (s && s.onRoof && s.obj.visible) {
      const o = s.obj;
      o.rotation.y += dt * 1.8;
      if (!s.taken) o.position.y = s.y + Math.sin(this.t * 2.2) * 0.12;
      else if (h) {
        s.tt += dt;
        const k = sm(s.tt / 0.45);
        o.position.lerp(_v.set(h.pos.x, (h.alt || s.roof) + 1.2, h.pos.z), clamp(dt * 10 * (0.3 + k), 0, 1));
        o.scale.setScalar(Math.max(0.001, 1 - k));
        if (k >= 1) o.visible = false;
      }
    }
    // the gold triangle: over the star while it lies here, else over the pterosaur that waits
    let gx = P.x, gy = P.y + 4.2, gz = P.z;
    if (this.goal === 'star' && s && s.onRoof && !s.taken && Math.hypot(s.x - P.x, s.z - P.z) < T.STAR_PAD[1] + 12) { gx = s.x; gy = s.y + T.STAR_SIZE * 0.9; gz = s.z; }
    this.mark.update(dt, { t: this.t, camera: cam, on: true, near: false, x: gx, y: gy - groundAt(gx, gz), z: gz });
  }
  // E by it (takflyg/index.js act): she is on its back again, and it leaps off the roof the way it came
  mount() {
    const cam = this.camera, terr = this._terr();
    this.phase = 'sit'; this.pt = 0; this._called = false; this.land = null;
    this.seat.visible = true; this.shadow.visible = true;
    this.roofLeft = { x: this.P.x, z: this.P.z }; this.roofT = true; this.roofPad = null;
    this.grace = T.GRACE_S; this.helpT = 0; this.goalT = 0; this.lowT = 0;
    this.leap = clamp((this.exit ? this.exit.need : 0) + 6 * DEG, T.ROOF_LEAP[0] * DEG, T.ROOF_LEAP[1] * DEG);
    this.counts.mounts++;
    // the camera comes from where the picture is (behind her on the roof)
    const d = cam.getWorldDirection(_v);
    this.camPos.set(cam.position.x, cam.position.y + terr, cam.position.z);
    this.camAt.copy(this.camPos).addScaledVector(d, 8);
    this.camHeading = Math.atan2(d.x, d.z); this.camSet = true;
    const s = this.star;
    this._line(this.goal === 'star' && s ? 'Stjärnan: ' + s.name : this.mem.taken && !this.free ? 'Du har stjärnan! Flyg hem till tornet' : 'Flyg en sväng och landa på tornet');
  }

  // ------------------------------------------------------------ the camera shakes when it is struck; the triangle's home is the tower
  _camera(dt, jump) {
    super._camera(dt, jump);
    if (this.shake > 0 && !jump) {
      const c = this.camera, k = this.shake;
      c.position.x += (Math.random() - 0.5) * k; c.position.y += (Math.random() - 0.5) * k; c.position.z += (Math.random() - 0.5) * k;
    }
  }
  _marker(dt) {
    if (this.home && this.P !== this.home.P) { const P = this.P; this.P = this.home.P; super._marker(dt); this.P = P; } else super._marker(dt);
  }

  // a test's hand (as flygtur.js place): in the air at a place, with home the tower
  place(x, z, y, deg = 0) {
    if (this.home) { this.P = this.home.P; this.face = this.home.face; }
    this.roofPad = null; this.roofLeft = null; this.roofT = false; this.struck = null; this.grace = 0; this.lowT = 0;
    this.seat.visible = true; this.shadow.visible = true;
    super.place(x, z, y, deg);
    this.away = Math.max(this.away, F.AWAY_M + 1);
  }

  state() {
    const s = super.state(), r = (v) => (v == null || !isFinite(v) ? null : +v.toFixed(2)), host = this.host;
    s.tak = host ? {
      wide: !!this.wide, region: host.region, swapping: host.swapping, why: this.roofWhy, pad: this.roofPad ? [r(this.roofPad.x), r(this.roofPad.y), r(this.roofPad.z)] : null,
      her: this.roofPad ? [r(this.roofPad.her.x), r(this.roofPad.her.z)] : null, struck: !!this.struck, grace: r(this.grace), low: r(this.lowT), help: r(this.helpT),
      tall: r(this.tallK), shake: r(this.shake), starPads: this.starPads.length, starRoof: this.rstar ? r(this.rstar.roof) : null, onRoofStar: !!(this.star && this.star.onRoof),
      home: this.home ? [r(this.home.P.x), r(this.home.P.y), r(this.home.P.z)] : null, gate: r(this._gate(this.pos.x)), counts: { ...this.counts },
      lifted: r(this.lifted || 0), out: this.exit ? { face: r((((Math.PI - this.exit.face) / DEG) % 360 + 360) % 360), need: r(this.exit.need / DEG) } : null, leap: r((this.leap || 0) / DEG),
      anfall: this.anfall ? this.anfall.state() : null,
    } : null;
    return s;
  }

  dispose() {
    this.gone = true;
    if (this.anfall) this.anfall.dispose();
    if (this.wide) this.wide.gate = null;
    if (this.home) { this.P = this.home.P; this.face = this.home.face; }
    super.dispose();
    // the tower's own pterosaur sits again
    if (this.tower && !this.tower.gone) this.tower.back();
  }
}
