// The farm on Skeppsholmen comes alive (backlog 14 to 16, docs/gard.md): the
// animals on their start places in city.json `farm`, calm in their pens, the
// day's minigames on the farm's own places, and the evening when the animals
// go into the barn before the raptors come.
//
//   const farm = new Farm({ scene, level, sound, log, rng, remove, spawn });
//   await farm.load()                       // the six animals' models and their sounds (manifest_gard.json)
//   farm.update(dt, { t, hero, camera })    // every frame in play
//   farm.owns                               // a minigame has the frame (main.js: farm.frame instead of play)
//   farm.frame(dt, ctx)                     // the minigame's frame, the animals go on
//   farm.missionOptions(hooks)              // { list, places, minigame } for new Missions(...)
//   farm.bite(dino)                         // a raptor reached her: no harm, the mission fails gently
//   farm.dispose()                          // the area switch (main.js dropRegion)
//
// The animals walk on the island's grid with their own bits (city.json nav:
// small 16 for sheep, pigs, hens and the dog, large 32 for cows and horses),
// copied once over the farm's rectangle from the island's grid (CityNav.full),
// so they move wherever she is and the nav window is. The fences are in the
// grid (their cells lack the bits), so a pen holds its animals by itself.
//
// Cost per frame: a few dozen multiplications per animal; the mixers only for
// animals within MIX_NEAR of the camera (MIX_FAR: every fourth frame, beyond
// that none); the breadth-first fields only while the animals are led in
// (two bits, every FOLLOW_FIELD s, and the barn's once per evening).

import * as THREE from 'three';
import { loadAnimal } from './minigames/kit.js';
import { MinigameRunner } from './minigames/index.js';
import { loadMissionSfx } from './beacons.js';
import { MISSIONS_GARD, gardPlaces } from './farm_missions.js';
import { FarmTalk } from './farm_talk.js';
import { clamp, dist2, headingOf, pointInRing, wrap, yawOfHeading } from './util.js';

const DEG = Math.PI / 180;
export const FARM = {
  RIDE_GAP: 0.12, RIDE_STEP: 3.0,  // the kick scooter: m outside its wheels that an animal steps out to, and how fast (m/s)
  MIX_NEAR: 70, MIX_FAR: 140,      // m from the camera: mixers every frame, every fourth, none
  TALK_R: 45,                      // m from her: an animal makes its sound now and then
  // m: an animal waiting to be led in follows her from this near, its whole pen with it. Was 6 until
  // 2026-12-01 (Kim: "djuren följer inte efter"): she had to go in through the gate and right up to
  // one; from the fence nothing happened. 18 reaches the middle of the cow pen from its fence.
  CALL_R: 18,
  WATCH_R: 45,                     // m: a waiting animal turns to her and looks at her from this near
  FOLLOW_SNAP: 8,                  // m: she stands where no animal can (a room): they come to the nearest cell this near her
  LOST_R: 80,                      // m: a follower further than this from her stops and waits
  HOME_R: 16,                      // m from the barn door: a follower goes in by itself
  FOLLOW_FIELD: 0.5,               // s between the fields towards her while the animals are led
  DOG_NEAR: 8, DOG_FOR: 25, DOG_FAR: 45, DOG_REST: 20,
};

// The six kinds: their file (assets/animals), nav bit and radius, speeds
// (walk and run, m/s) and the clip speeds they match at timeScale 1 (walkRef,
// runRef, guessed and looked at in frames), their idle clips and sound.
export const ANIMAL = {
  ko: { file: 'ko', bit: 32, r: 0.9, walk: 0.9, run: 3.2, walkRef: 1.0, runRef: 4.2, turn: 1.6, graze: 'eating', idles: ['idle', 'idle_2', 'idle_headlow'], snd: 'farm_cow', talk: [25, 60], look: 5 },
  'häst': { file: 'hast', bit: 32, r: 0.9, walk: 1.1, run: 4.0, walkRef: 1.25, runRef: 5.2, turn: 1.8, graze: 'eating', idles: ['idle', 'idle_2', 'idle_headlow'], snd: 'farm_horse', talk: [30, 70], look: 5 },
  'får': { file: 'far', bit: 16, r: 0.42, walk: 0.6, run: 2.6, walkRef: 0.75, runRef: 2.6, turn: 3.2, graze: 'eating', idles: ['idle'], snd: 'farm_sheep', talk: [18, 45], shy: 2.8, flock: true },
  gris: { file: 'gris', bit: 16, r: 0.42, walk: 0.7, run: 2.8, walkRef: 0.8, runRef: 2.8, turn: 2.8, graze: 'eating', idles: ['idle'], snd: 'farm_pig', talk: [15, 40], look: 3.5 },
  'höna': { file: 'hona', bit: 16, r: 0.3, walk: 0.45, run: 2.4, walkClip: 'gallop', walkRef: 1.4, runRef: 1.6, turn: 5, graze: 'peck', idles: ['idle'], snd: 'farm_hen', talk: [10, 30], shy: 3.0, flock: true },
  hund: { file: 'hund', bit: 16, r: 0.4, walk: 1.2, run: 4.4, walkRef: 1.15, runRef: 4.6, turn: 4, graze: 'eating', idles: ['idle', 'idle_2'], snd: 'farm_dog', talk: [40, 90] },
};

const P2 = (x, z) => ({ x, z });
function bbox(poly) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1 };
}

// ---------------------------------------------------------------- the farm's grid
// The island's grid (CityNav.full) copied over a rectangle, with fields.
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export class FarmGrid {
  constructor(nav, x0, z0, x1, z1) {
    if (nav.copyRect) {
      // over bits (city.js BitNav): the rectangle out of the world's cells, wherever the window lies
      const c = nav.cell, j0 = clamp(Math.floor(x0 / c), nav.nj0, nav.nj1 - 1), j1 = clamp(Math.ceil(x1 / c), nav.nj0, nav.nj1);
      const i0 = clamp(Math.floor(z0 / c), nav.ni0, nav.ni1 - 1), i1 = clamp(Math.ceil(z1 / c), nav.ni0, nav.ni1);
      this.cell = c; this.w = j1 - j0; this.h = i1 - i0;
      this.x0 = j0 * c; this.z0 = i0 * c;
      this.m = nav.copyRect(new Uint8Array(this.w * this.h), j0, i0, this.w, this.h);
      this.q = new Int32Array(this.w * this.h);
      return;
    }
    const full = nav.full || nav.mask, fw = nav.fw || nav.w, fh = nav.fh || nav.h;
    const fx0 = nav.fx0 ?? nav.x0, fz0 = nav.fz0 ?? nav.z0, c = nav.cell;
    const j0 = clamp(Math.floor((x0 - fx0) / c), 0, fw - 1), j1 = clamp(Math.ceil((x1 - fx0) / c), 0, fw);
    const i0 = clamp(Math.floor((z0 - fz0) / c), 0, fh - 1), i1 = clamp(Math.ceil((z1 - fz0) / c), 0, fh);
    this.cell = c; this.w = j1 - j0; this.h = i1 - i0;
    this.x0 = fx0 + j0 * c; this.z0 = fz0 + i0 * c;
    this.m = new Uint8Array(this.w * this.h);
    for (let i = 0; i < this.h; i++) this.m.set(full.subarray((i0 + i) * fw + j0, (i0 + i) * fw + j0 + this.w), i * this.w);
    this.q = new Int32Array(this.w * this.h);
  }
  index(x, z) {
    const j = Math.floor((x - this.x0) / this.cell), i = Math.floor((z - this.z0) / this.cell);
    return j < 0 || i < 0 || j >= this.w || i >= this.h ? -1 : i * this.w + j;
  }
  ok(x, z, bit) { const k = this.index(x, z); return k >= 0 && (this.m[k] & bit) !== 0; }
  cx(k) { return this.x0 + ((k % this.w) + 0.5) * this.cell; }
  cz(k) { return this.z0 + (Math.floor(k / this.w) + 0.5) * this.cell; }
  nearest(x, z, bit, maxR = 4) {
    const c = this.cell, R = Math.ceil(maxR / c), j0 = Math.floor((x - this.x0) / c), i0 = Math.floor((z - this.z0) / c);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= R; r++) {
      for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = i0 + di, j = j0 + dj;
        if (i < 0 || j < 0 || i >= this.h || j >= this.w || !(this.m[i * this.w + j] & bit)) continue;
        const d = di * di + dj * dj; if (d < bd) { bd = d; best = i * this.w + j; }
      }
      if (best >= 0 && r * r > bd) break;
    }
    return best;
  }
  // Breadth-first steps from the seed cells over the bit (8 neighbours, no
  // corner cutting), at most maxSteps; -1 unreached. need: cells that have
  // to be reached; the search ends when the last of them is (the cells
  // nearer than it are all done by then, which is what down() walks).
  field(bit, seeds, maxSteps = 1e9, out = null, need = null) {
    const W = this.w, H = this.h, m = this.m, q = this.q;
    const dist = out && out.length === W * H ? out.fill(-1) : new Int32Array(W * H).fill(-1);
    let qh = 0, qt = 0, left = 0;
    for (const s of seeds) if (s >= 0 && dist[s] < 0 && (m[s] & bit)) { dist[s] = 0; q[qt++] = s; }
    const mark = need ? this._mark || (this._mark = new Uint8Array(W * H)) : null;
    if (need) for (const k of need) if (k >= 0 && !mark[k] && dist[k] < 0) { mark[k] = 1; left++; }
    let done = !!need && !left;
    while (qh < qt && !done) {
      const k = q[qh++], x = k % W, y = (k - x) / W, dk = dist[k] + 1;
      if (dk > maxSteps) continue;
      for (let d = 0; d < 8; d++) {
        const nx = x + N8[d][0], ny = y + N8[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nk = ny * W + nx;
        if (dist[nk] >= 0 || !(m[nk] & bit)) continue;
        if (d >= 4 && (!(m[y * W + nx] & bit) || !(m[ny * W + x] & bit))) continue;
        dist[nk] = dk; q[qt++] = nk;
        if (mark && mark[nk] && --left === 0) done = true;
      }
    }
    if (need) for (const k of need) if (k >= 0) mark[k] = 0;
    return dist;
  }
  // Down the field from (x, z): the farthest of the next `look` cells still in straight sight.
  down(f, bit, x, z, look = 16) {
    let k = this.index(x, z);
    if (k < 0 || f[k] < 0) { k = this.nearest(x, z, bit, 2); if (k < 0 || f[k] < 0) return null; return { x: this.cx(k), z: this.cz(k), d: f[k] }; }
    const d0 = f[k];
    let best = k, first = -1, cur = k;
    const W = this.w, m = this.m;
    for (let s = 0; s < look; s++) {
      const x0 = cur % W, y0 = (cur - x0) / W;
      let nb = -1, nd = f[cur];
      for (let d = 0; d < 8; d++) {
        const nx = x0 + N8[d][0], ny = y0 + N8[d][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= this.h) continue;
        const nk = ny * W + nx;
        if (d >= 4 && (!(m[y0 * W + nx] & bit) || !(m[ny * W + x0] & bit))) continue;
        if (f[nk] >= 0 && f[nk] < nd) { nd = f[nk]; nb = nk; }
      }
      if (nb < 0) break;
      cur = nb;
      if (first < 0) first = cur;
      if (this.los(x, z, this.cx(cur), this.cz(cur), bit)) best = cur;
      if (f[cur] === 0) break;
    }
    if (best === k && first >= 0) best = first;
    return { x: this.cx(best), z: this.cz(best), d: d0 };
  }
  los(ax, az, bx, bz, bit) {
    const dx = bx - ax, dz = bz - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (this.cell * 0.5)));
    for (let s = 1; s <= n; s++) if (!this.ok(ax + dx * s / n, az + dz * s / n, bit)) return false;
    return true;
  }
}

// ---------------------------------------------------------------- one animal
class Animal {
  constructor(farm, kind, fig, home, i) {
    this.farm = farm; this.kind = kind; this.S = ANIMAL[kind]; this.fig = fig; this.i = i;
    this.home = home;               // { pos, face, pen } from city.json farm.animals
    this.pos = P2(home.pos[0], home.pos[1]);
    this.heading = (home.face || 0) * DEG;
    this.speed = 0;
    this.state = 'idle'; this.st = 0; this.dur = 1 + farm.rng() * 4;
    this.target = null;
    this.clip = null;
    this.mixAcc = 0;
    this.nextTalk = farm.t + this.S.talk[0] * farm.rng() + 3;
    this.herd = null;               // null | 'wait' | 'follow' | 'home' | 'in'
    this.hidden = false;
    fig.root.name = 'farm_' + fig.id + '_' + i;
    this._apply();
  }
  get bit() { return this.S.bit; }
  place(x, z, h) { this.pos.x = x; this.pos.z = z; if (h != null) this.heading = h; this.speed = 0; this.target = null; this._apply(); }
  set(state, dur = null) { this.state = state; this.st = 0; this.dur = dur ?? 2 + this.farm.rng() * 5; this.target = null; }

  // a walkable point in its pen (or the yard for the dog), else near home
  _penPoint(maxTry = 20) {
    const F = this.farm, pen = this.home.penPoly;
    const g = F.grid, rng = F.rng;
    if (pen) {
      const b = this.home.penBox;
      for (let k = 0; k < maxTry; k++) {
        const x = b.x0 + rng() * (b.x1 - b.x0), z = b.z0 + rng() * (b.z1 - b.z0);
        if (pointInRing(pen, x, z) && g.ok(x, z, this.bit) && Math.hypot(x - this.pos.x, z - this.pos.z) < 14) return P2(x, z);
      }
    }
    for (let k = 0; k < maxTry; k++) {
      const a = rng() * Math.PI * 2, r = 1 + rng() * 5;
      const x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r;
      if (g.ok(x, z, this.bit) && (!pen || pointInRing(pen, x, z))) return P2(x, z);
    }
    return null;
  }

  // Walk towards (tx, tz) at `want` m/s; false when there (within `stop`) or blocked.
  _go(tx, tz, want, dt, stop = 0.25) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d <= stop) { this.speed = Math.max(0, this.speed - dt * 4); return false; }
    const h = headingOf(dx, dz), err = wrap(h - this.heading);
    const tr = this.S.turn * (want > this.S.walk * 1.5 ? 1.6 : 1) * dt;
    this.heading += clamp(err, -tr, tr);
    const align = Math.max(0, Math.cos(err));
    const v = Math.min(want * align, d / Math.max(dt, 1e-3));
    this.speed += clamp(v - this.speed, -dt * 5, dt * 3);
    const nx = this.pos.x + Math.sin(this.heading) * this.speed * dt, nz = this.pos.z - Math.cos(this.heading) * this.speed * dt;
    const g = this.farm.grid;
    if (g.ok(nx, nz, this.bit)) { this.pos.x = nx; this.pos.z = nz; }
    else if (g.ok(nx, this.pos.z, this.bit)) this.pos.x = nx;
    else if (g.ok(this.pos.x, nz, this.bit)) this.pos.z = nz;
    else { this.speed = 0; return this.st > 0.5 ? false : true; }
    return true;
  }

  _face(h, dt) { const err = wrap(h - this.heading); const tr = this.S.turn * 0.8 * dt; this.heading += clamp(err, -tr, tr); this.speed = Math.max(0, this.speed - dt * 4); }

  update(dt, ctx) {
    const F = this.farm, hero = ctx.hero, S = this.S;
    this.st += dt;
    const hd = hero ? dist2(hero.pos.x, hero.pos.z, this.pos.x, this.pos.z) : 999;
    this.hd = hd;
    if (this.hidden) return;
    if (this.herd) { this._herd(dt, ctx, hd); return; }
    if (this.kind === 'hund') { this._dog(dt, ctx, hd); return; }
    // reactions to her
    const moving = hero && hero.speed > 0.6;
    if (S.shy && hd < (moving ? S.shy : S.shy * 0.6) && this.state !== 'flee') {
      // hens flap off, sheep step away: a point away from her in the pen
      const ax = this.pos.x - hero.pos.x, az = this.pos.z - hero.pos.z, l = Math.hypot(ax, az) || 1;
      let t = null;
      for (let k = 0; k < 8 && !t; k++) {
        const a = Math.atan2(az, ax) + (k ? (F.rng() - 0.5) * 1.6 : 0), r = (this.kind === 'höna' ? 3 : 4) + F.rng() * 2;
        const x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r;
        if (F.grid.ok(x, z, this.bit) && (!this.home.penPoly || pointInRing(this.home.penPoly, x, z))) t = P2(x, z);
      }
      this.set('flee', 2.5); this.target = t || P2(this.pos.x + ax / l * 2, this.pos.z + az / l * 2);
      if (this.kind === 'höna') F.sfx('farm_hen_flap', this.pos, 1.2);
      else if (F.rng() < 0.35) F.sfx(S.snd, this.pos, 2);
    }
    if (S.look && hd < S.look && this.state !== 'look' && this.state !== 'flee' && moving !== null) {
      this.set('look', 3 + F.rng() * 3);
      if (F.rng() < 0.3) F.sfx(S.snd, this.pos, 3);
    }
    switch (this.state) {
      case 'flee': {
        if (!this.target || !this._go(this.target.x, this.target.z, S.run, dt, 0.4) || this.st > this.dur) this.set(F.rng() < 0.5 ? 'graze' : 'idle');
        break;
      }
      case 'look': {
        if (hero) this._face(headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z), dt);
        if (this.st > this.dur || hd > (S.look || 4) + 2) this.set('idle', 1);
        break;
      }
      case 'walk': {
        if (!this.target) this.target = this._penPoint();
        if (!this.target || !this._go(this.target.x, this.target.z, S.walk, dt) || this.st > 20) this.set(F.rng() < 0.6 ? 'graze' : 'idle');
        break;
      }
      default: {   // graze, idle
        this.speed = Math.max(0, this.speed - dt * 4);
        if (this.st > this.dur) {
          const r = F.rng();
          this.set(r < 0.45 ? 'walk' : r < 0.8 ? 'graze' : 'idle', this.kind === 'höna' ? 1 + F.rng() * 3 : 3 + F.rng() * 7);
        }
      }
    }
    this._talk(ctx, hd);
  }

  // The dog: about the yard; when she comes near it follows her a while, then goes home.
  _dog(dt, ctx, hd) {
    const F = this.farm, S = this.S, hero = ctx.hero;
    const homeD = dist2(this.pos.x, this.pos.z, this.home.pos[0], this.home.pos[1]);
    if (this.state !== 'follow' && this.state !== 'back' && hd < FARM.DOG_NEAR && F.t > (this.restUntil || 0) && hero) {
      this.set('follow', FARM.DOG_FOR);
      F.sfx('farm_dog', this.pos, 0);
    }
    // a minigame has the frame (frame(): no hero): a dog that followed her goes home. Before
    // 2026-11-22 it read hero.heading of null, update() threw and the game's loop stopped: the
    // minigame she walked into with the dog at her heels froze on its first frame.
    if (this.state === 'follow' && !hero) this.set('back', 30);
    if (this.state === 'follow') {
      const hh = hero.heading || 0, side = (this.i % 2 ? 1 : -1) * 0.9;
      const tx = hero.pos.x - Math.sin(hh) * 2.0 + Math.cos(hh) * side, tz = hero.pos.z + Math.cos(hh) * 2.0 + Math.sin(hh) * side;
      const d = dist2(this.pos.x, this.pos.z, tx, tz);
      const want = d < 0.6 ? 0 : clamp(0.8 + d * 0.9, 0, d > 6 ? S.run : S.walk * 1.8);
      if (want > 0) { const st = this._steerTo(tx, tz); this._go(st.x, st.z, want, dt, 0.3); }
      else this._face(headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z), dt);
      if (this.st > this.dur || homeD > FARM.DOG_FAR || hd > 25) { this.set('back', 30); this.restUntil = F.t + FARM.DOG_REST; }
      if (F.rng() < dt * 0.05) F.sfx('farm_dog', this.pos, 3);
    } else if (this.state === 'back') {
      const st = this._steerTo(this.home.pos[0], this.home.pos[1]);
      if (!this._go(st.x, st.z, S.walk * 1.5, dt, 1.0) || this.st > this.dur) this.set('idle', 3);
    } else if (this.state === 'walk') {
      if (!this.target) this.target = this._penPoint();
      if (!this.target || !this._go(this.target.x, this.target.z, S.walk, dt) || this.st > 15) this.set('idle');
    } else {
      this.speed = Math.max(0, this.speed - dt * 4);
      if (this.st > this.dur) this.set(F.rng() < 0.5 ? 'walk' : F.rng() < 0.5 ? 'graze' : 'idle', 3 + F.rng() * 6);
    }
    this._talk(ctx, hd);
  }

  // A point to walk at towards (tx, tz): itself in straight grid sight, else
  // down a small field (kept while the target stays near where it was).
  _steerTo(tx, tz) {
    const g = this.farm.grid;
    if (g.los(this.pos.x, this.pos.z, tx, tz, this.bit)) return P2(tx, tz);
    const f = this._sf;
    if (!f || dist2(f.tx, f.tz, tx, tz) > 2 || this.farm.t - f.t > 2) {
      const k = g.nearest(tx, tz, this.bit, 3);
      this._sf = { tx, tz, t: this.farm.t, f: k >= 0 ? g.field(this.bit, [k], 400) : null };
    }
    const s = this._sf.f ? g.down(this._sf.f, this.bit, this.pos.x, this.pos.z) : null;
    return s || P2(tx, tz);
  }

  // The evening: waiting in the pen until she comes, following her, going
  // into the barn by itself near it, and standing in it.
  _herd(dt, ctx, hd) {
    const F = this.farm, S = this.S, hero = ctx.hero, H = F.herdState;
    const inBarn = F.inBarn(this.pos.x, this.pos.z);
    if (this.herd !== 'in' && inBarn && this.herd !== 'follow') { this.herd = 'in'; this.st = 0; this.target = F.barnSlot(this); F.log({ type: 'farm', name: 'in_barn', kind: this.kind, i: this.i, n: F.herdCount().in }); }
    switch (this.herd) {
      case 'wait': {
        if (hd < FARM.CALL_R || H.panic) { F.call(this, H.panic); break; }
        // it has seen her and waits for her: turned to her, its head up
        if (hero && hd < FARM.WATCH_R) { this._face(headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z), dt); this.state = 'look'; break; }
        this.speed = Math.max(0, this.speed - dt * 4);
        if (this.st > this.dur) { this.st = 0; this.dur = 3 + F.rng() * 5; this.state = this.state === 'graze' ? 'idle' : 'graze'; }
        break;
      }
      case 'follow': {
        if (inBarn) { this.herd = 'home'; break; }
        const doorD = dist2(this.pos.x, this.pos.z, F.P.barn.door.x, F.P.barn.door.z);
        const heroNear = hd < 12;
        if (doorD < FARM.HOME_R || (hero && F.inBarn(hero.pos.x, hero.pos.z) && hd < 25) || H.panic) { this.herd = 'home'; this.st = 0; break; }
        // (not while Mormor talks or a minigame has the frame: there is no heroine then, and every
        // follower was lost the moment a talk began; they come on to where she stood, down the last field)
        if (hero && hd > FARM.LOST_R) { this.herd = 'wait'; this.st = 0; this.dur = 2; F.log({ type: 'farm', name: 'lost', kind: this.kind, i: this.i }); break; }
        const f = F.followField(this.bit);
        const stop = 2.2 + (this.rank || 0) * 0.35 + S.r;
        if (hd > stop && f) {
          const s = F.grid.down(f, this.bit, this.pos.x, this.pos.z, 12);
          // they keep up with her: a gallop behind her when she runs (a child runs, Kim's daughter does)
          const hs = hero && hero.speed ? hero.speed : 0;
          const want = hd > 7 ? Math.max(S.run, Math.min(5.5, hs + 0.6)) : clamp(S.walk + (hd - stop) * 0.6, S.walk * 0.6, Math.max(S.walk * 1.8, hs));
          if (s) this._go(s.x, s.z, want, dt, 0.1);
        } else if (hero) this._face(headingOf(hero.pos.x - this.pos.x, hero.pos.z - this.pos.z), dt);
        this.state = heroNear ? 'look' : 'idle';
        break;
      }
      case 'home': {
        if (inBarn) { this.herd = 'in'; this.st = 0; this.target = F.barnSlot(this); F.log({ type: 'farm', name: 'in_barn', kind: this.kind, i: this.i, n: F.herdCount().in }); break; }
        const f = F.barnField(this.bit);
        const s = f ? F.grid.down(f, this.bit, this.pos.x, this.pos.z, 14) : null;
        if (s) this._go(s.x, s.z, H.panic ? S.run : Math.max(S.walk * 1.5, S.run * 0.7), dt, 0.05);
        else this.herd = 'wait';
        break;
      }
      case 'in': {
        const t = this.target;
        if (t && this._go(t.x, t.z, S.walk, dt, 0.3)) break;
        this.speed = Math.max(0, this.speed - dt * 4);
        if (this.st > this.dur) { this.st = 0; this.dur = 4 + F.rng() * 6; this.state = F.rng() < 0.5 ? 'graze' : 'idle'; }
        if (!F.inBarn(this.pos.x, this.pos.z) && !F.doorShut()) this.herd = 'home';
        break;
      }
    }
    this._talk(ctx, hd);
  }

  _talk(ctx, hd) {
    const F = this.farm;
    if (F.t < this.nextTalk) return;
    this.nextTalk = F.t + this.S.talk[0] + F.rng() * (this.S.talk[1] - this.S.talk[0]);
    if (hd < FARM.TALK_R && !(F.herdState && F.herdState.quiet)) F.sfx(this.S.snd, this.pos, 0);
  }

  // clip by what it does and how fast it goes; the model on its place
  anim(dt, camD) {
    const S = this.S, f = this.fig;
    let clip, ts = 1;
    if (this.speed > S.walk * 1.6) { clip = 'gallop'; ts = clamp(this.speed / S.runRef, 0.5, 1.6); }
    else if (this.speed > 0.12) { clip = S.walkClip || 'walk'; ts = clamp(this.speed / S.walkRef, 0.3, 1.8); }
    else if (this.state === 'graze') clip = S.graze;
    else clip = S.idles[this.i % S.idles.length];
    if (!f.has(clip)) clip = 'idle';
    if (clip !== this.clip) { f.play(clip, { fade: 0.3 }); this.clip = clip; }
    f.speed(ts);
    this._apply();
    if (camD > FARM.MIX_FAR) return;
    this.mixAcc += dt;
    if (camD > FARM.MIX_NEAR && ((this.farm.frameN + this.i) & 3)) return;
    f.update(this.mixAcc);
    this.mixAcc = 0;
  }

  _apply() {
    const r = this.fig.root;
    r.position.set(this.pos.x, 0, this.pos.z);
    r.rotation.y = yawOfHeading(this.heading);
    r.visible = !this.hidden;
  }
}

// ---------------------------------------------------------------- the farm
export class Farm {
  constructor({ scene, level, sound = null, log = () => {}, rng = Math.random, remove = null } = {}) {
    this.scene = scene; this.level = level; this.sound = sound; this.log = log; this.rng = rng;
    this.removeFn = remove;
    this.data = level.data.farm;
    this.group = new THREE.Group(); this.group.name = 'farm';
    scene.add(this.group);
    this.animals = [];
    this.t = 0; this.frameN = 0;
    this.herdState = null;
    this.run = null;            // the minigame running
    this.P = gardPlaces(level);
    this.P.farm = this;           // the missions reach the farm through their places (M.P.farm)
    this.raptors = [];
    // the farm's rectangle: everything in city.json farm, and the barn, with 20 m round
    const pts = [];
    for (const k of ['yard', 'lane']) if (this.data[k]) pts.push(...this.data[k]);
    for (const p of this.data.pens || []) pts.push(...p.poly);
    if (this.data.field) pts.push(...this.data.field.poly);
    for (const h of this.data.houses || []) pts.push(...h.poly);
    const b = bbox(pts);
    this.grid = new FarmGrid(level.nav, b.x0 - 20, b.z0 - 20, b.x1 + 20, b.z1 + 20);
    this.barnPoly = this.P.barn.it.poly;
    this.pens = new Map((this.data.pens || []).map((p) => [p.id, { ...p, box: bbox(p.poly) }]));
    this.yard = this.data.yard;
    this._fields = {}; this._barnF = {};
  }

  async load() {
    if (this.sound) loadMissionSfx(this.sound, undefined, 'manifest_gard.json').then((r) => { this.sfxLoaded = r; }).catch(() => {});
    const list = this.data.animals || [];
    const figs = await Promise.all(list.map((a) => (ANIMAL[a.type] ? loadAnimal(ANIMAL[a.type].file).catch((e) => { console.warn('farm animal', a.type, e); return null; }) : null)));
    list.forEach((a, i) => {
      const fig = figs[i];
      if (!fig) return;
      const pen = a.pen ? this.pens.get(a.pen) : null;
      const home = { pos: a.pos, face: a.face, pen: a.pen, penPoly: pen ? pen.poly : (a.type === 'hund' ? this.yard : null), penBox: pen ? pen.box : (a.type === 'hund' ? bbox(this.yard) : null) };
      this.group.add(fig.root);
      this.animals.push(new Animal(this, a.type, fig, home, i));
    });
    this.log({ type: 'farm', name: 'loaded', animals: this.animals.length });
    return this;
  }

  sfx(name, pos, minGap = 0) {
    if (!this.sound) return;
    this._sfxT = this._sfxT || {};
    if (minGap && this.t - (this._sfxT[name] ?? -99) < minGap) return;
    this._sfxT[name] = this.t;
    this.sound.play(name, { x: pos.x, y: 0.8, z: pos.z });
  }

  update(dt, ctx) {
    this.t = ctx.t ?? this.t + dt;
    this.frameN++;
    if (this.talker) this.talker.update(dt, ctx);
    this.hero = ctx.hero;
    this.ride = ctx.ride || null;      // what she rides (the kick scooter): { circles: bike.js shell, fx, fz: its way }
    const cam = ctx.camera ? ctx.camera.position : null;
    if (this.herdState) this._herdTick(dt, ctx);
    for (const a of this.animals) {
      a.update(dt, ctx);
      const camD = cam ? dist2(cam.x, cam.z, a.pos.x, a.pos.z) : 0;
      if (!a.hidden) a.anim(dt, camD);
    }
    this._separate(dt);
  }

  // animals of a kind keep a little apart, and away from her
  _separate(dt = 0) {
    const A = this.animals, h = this.hero;
    for (let i = 0; i < A.length; i++) {
      const a = A[i];
      if (a.hidden) continue;
      for (let j = i + 1; j < A.length; j++) {
        const b = A[j];
        if (b.hidden) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, R = (a.S.r + b.S.r) * 0.9, d2 = dx * dx + dz * dz;
        if (d2 >= R * R || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), push = (R - d) * 0.5;
        const ux = dx / d, uz = dz / d;
        if (this.grid.ok(a.pos.x - ux * push, a.pos.z - uz * push, a.bit)) { a.pos.x -= ux * push; a.pos.z -= uz * push; }
        if (this.grid.ok(b.pos.x + ux * push, b.pos.z + uz * push, b.bit)) { b.pos.x += ux * push; b.pos.z += uz * push; }
      }
      if (h) {
        const dx = a.pos.x - h.pos.x, dz = a.pos.z - h.pos.z, R = a.S.r + 0.35, d2 = dx * dx + dz * dz;
        if (d2 < R * R && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = R - d;
          if (this.grid.ok(a.pos.x + dx / d * push, a.pos.z + dz / d * push, a.bit)) { a.pos.x += dx / d * push; a.pos.z += dz / d * push; }
        }
      }
      // (the kick scooter she rides: an animal it has rung its bell at steps aside, spark.js _people; and one at its
      // wheels steps sideways out of their line, to the side it stands on. A little wider than where the scooter is
      // held against the animal, bodies() below: with the same circle the two stood against each other for good)
      if (a.aside && this.t < a.aside.until) {
        const sx = a.aside.x * dt, sz = a.aside.z * dt;
        if (this.grid.ok(a.pos.x + sx, a.pos.z + sz, a.bit)) { a.pos.x += sx; a.pos.z += sz; }
      }
      if (this.ride) {
        const { circles, fx, fz } = this.ride, rx = -fz, rz = fx;
        for (const c of circles) {
          const cx = a.pos.x - c.x, cz = a.pos.z - c.z, Rc = a.S.r + c.r + FARM.RIDE_GAP;
          if (cx * cx + cz * cz >= Rc * Rc) continue;
          const al = cx * fx + cz * fz, lat = cx * rx + cz * rz, sg = lat >= 0 ? 1 : -1;
          const step = Math.min(Math.sqrt(Math.max(0, Rc * Rc - al * al)) - Math.abs(lat), FARM.RIDE_STEP * dt);
          if (step <= 0) continue;
          if (this.grid.ok(a.pos.x + rx * sg * step, a.pos.z + rz * sg * step, a.bit)) { a.pos.x += rx * sg * step; a.pos.z += rz * sg * step; }
          else if (this.grid.ok(a.pos.x - rx * sg * step, a.pos.z - rz * sg * step, a.bit)) { a.pos.x -= rx * sg * step; a.pos.z -= rz * sg * step; }
        }
      }
    }
  }

  // The animals as bodies for what she rides (the kick scooter, bike.js ride): on foot an animal steps away from her
  // and she is never held; riding, the scooter does not go through one that could not step away in time (a cow by
  // its fence). type and radius: the wheels' circles count too, as for a dinosaur.
  bodies() {
    if (!this._bodies || this._bodies.length !== this.animals.length) this._bodies = this.animals.map((a) => ({
      a, pos: a.pos, type: 'farm', radius: a.S.r, get dead() { return a.hidden; },
      bodyPush(px, pz, hx, hz, r) {
        const dx = hx - px, dz = hz - pz, min = a.S.r + r, d2 = dx * dx + dz * dz;
        if (d2 >= min * min) return null;
        const d = Math.sqrt(d2);
        if (d < 1e-4) return { x: min, z: 0 };
        return { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
      },
    }));
    return this._bodies;
  }

  // ------------------------------------------------------------ the places
  inBarn(x, z) { return pointInRing(this.barnPoly, x, z); }
  doorShut() { return !!(this.doors && this.doors.byId && this.doors.byId.get('ladan') && this.doors.byId.get('ladan').closed); }
  spot(game) { return this.P.spots[game] || null; }

  // ------------------------------------------------------------ the evening
  // The animals wait in their pens until she comes; near her they follow,
  // near the barn they go in by themselves (backlog 16).
  herdStart({ keepIn = false } = {}) {
    this.herdState = { t0: this.t, panic: false, quiet: false };
    let n = 0;
    for (const a of this.animals) {
      a.hidden = false;
      if (keepIn && a.herd === 'in') continue;
      if (!keepIn) { a.place(a.home.pos[0], a.home.pos[1], (a.home.face || 0) * DEG); }
      a.herd = 'wait'; a.st = 0; a.dur = 1 + this.rng() * 3; a.rank = n++;
    }
    this._slots = null;
    this.log({ type: 'farm', name: 'herd_start', keepIn });
  }
  herdStop() { this.herdState = null; for (const a of this.animals) a.herd = null; }
  herdPanic() { if (this.herdState && !this.herdState.panic) { this.herdState.panic = true; this.log({ type: 'farm', name: 'herd_panic', in: this.herdCount().in }); } }
  herdCount() {
    let n = 0;
    for (const a of this.animals) if (a.herd === 'in' || (this.herdState && this.inBarn(a.pos.x, a.pos.z))) n++;
    return { in: n, total: this.animals.length };
  }
  // she called it: it and the others of its pen follow her (a whole pen at a time, kinder to a child)
  call(a, quiet = false) {
    const group = this.animals.filter((b) => b.herd === 'wait' && (b === a || (b.home.pen && b.home.pen === a.home.pen)));
    let r = this.animals.filter((b) => b.herd === 'follow').length;
    for (const b of group) { b.herd = 'follow'; b.st = 0; b.rank = r++; }
    if (!quiet) this.sfx(a.S.snd, a.pos, 0);
    this.log({ type: 'farm', name: 'follow', kind: a.kind, n: group.length });
  }
  _herdTick() {
    // the dog is always with her in the evening
    const dog = this.animals.find((a) => a.kind === 'hund');
    if (dog && dog.herd === 'wait' && this.hero) this.call(dog, true);
  }
  // A field towards her per bit, renewed every FOLLOW_FIELD s: as far out as
  // the furthest of her followers. Until 2026-12-01 it stopped at 60 m of
  // walking: animals called over a fence whose gate was further round than
  // that (the horse by the cow pen's south fence: 130 m) turned to follow
  // and then stood for good (Kim: "djuren följer inte efter").
  // Where she stands no animal of the bit can (deep in a room): the cell
  // nearest her within FOLLOW_SNAP, else the field from where she last was.
  followField(bit) {
    const F = this._fields[bit] || (this._fields[bit] = { t: -99, f: null, buf: null });
    if (this.t - F.t >= FARM.FOLLOW_FIELD && this.hero) {
      const g = this.grid, k = g.nearest(this.hero.pos.x, this.hero.pos.z, bit, FARM.FOLLOW_SNAP);
      if (k >= 0) {
        const need = [];
        for (const a of this.animals) if (a.herd === 'follow' && a.bit === bit) { const c = g.index(a.pos.x, a.pos.z); need.push(c >= 0 && (g.m[c] & bit) ? c : g.nearest(a.pos.x, a.pos.z, bit, 2)); }
        F.f = g.field(bit, [k], 1e9, F.buf, need);
        F.buf = F.f;
      }
      F.t = this.t;
    }
    return F.f;
  }
  // The evening: the animal still waiting that is nearest (x, z), the dog
  // aside, and how many wait; { n, at: { x, z } | null } (farm_missions.js:
  // the goal line and where the papers blow).
  herdWaiting(x, z) {
    let n = 0, at = null, bd = Infinity;
    for (const a of this.animals) {
      if (a.herd !== 'wait' || a.kind === 'hund') continue;
      n++;
      const d = dist2(a.pos.x, a.pos.z, x, z);
      if (d < bd) { bd = d; at = a.pos; }
    }
    return { n, at: at ? { x: at.x, z: at.z } : null, d: bd };
  }
  // The barn's field per bit: from every cell inside it (once per evening).
  barnField(bit) {
    if (this._barnF[bit]) return this._barnF[bit];
    const g = this.grid, b = bbox(this.barnPoly), seeds = [];
    for (let z = b.z0; z <= b.z1; z += g.cell) for (let x = b.x0; x <= b.x1; x += g.cell) {
      if (pointInRing(this.barnPoly, x, z) && g.ok(x, z, bit)) seeds.push(g.index(x, z));
    }
    // the cells just in from the door first (so they do not stop on the threshold): seeds 3 m in
    const D = this.P.barn;
    const inner = seeds.filter((k) => { const x = g.cx(k), z = g.cz(k); return (x - D.door.x) * D.n.x + (z - D.door.z) * D.n.z > 2.5; });
    const t0 = performance.now();
    this._barnF[bit] = g.field(bit, inner.length ? inner : seeds);
    this.log({ type: 'farm', name: 'barn_field', bit, seeds: inner.length, ms: Math.round(performance.now() - t0) });
    return this._barnF[bit];
  }
  // A place in the barn for an animal: the big ones in the front room, the
  // small ones further in, spread out.
  barnSlot(a) {
    const g = this.grid, D = this.P.barn, rng = this.rng;
    const taken = this.animals.filter((b) => b !== a && b.herd === 'in' && b.target).map((b) => b.target);
    const room = a.bit === 32 ? D.front : D.back;
    for (let k = 0; k < 40; k++) {
      const poly = (room && room.poly) || this.barnPoly, bb = bbox(poly);
      const x = bb.x0 + rng() * (bb.x1 - bb.x0), z = bb.z0 + rng() * (bb.z1 - bb.z0);
      if (!pointInRing(poly, x, z) || !g.ok(x, z, a.bit)) continue;
      if ((x - D.door.x) * D.n.x + (z - D.door.z) * D.n.z < 2.5) continue;    // not in the doorway
      if (taken.some((p) => dist2(p.x, p.z, x, z) < (a.bit === 32 ? 2.2 : 1.0))) continue;
      return P2(x, z);
    }
    return null;
  }

  // ------------------------------------------------------------ minigames
  // until the game has handed the frame back (its stars shown, the camera given back, she visible again)
  // (or Mormor's talk: farm_talk.js)
  get owns() { return !!this.run || !!(this.talker && this.talker.on); }

  // A minigame on its place (missions.js step 'minigame', main.js via missionOptions).
  // hooks: { camera, canvas, hero(), teleport(x, z, deg), setPhase(p), log, bot }
  startMinigame(game, hooks) {
    const sp = this.spot(game);
    if (!sp) { this.log({ type: 'farm', name: 'minigame_no_spot', game }); return null; }
    const hero = hooks.hero ? hooks.hero() : null;
    // where she stood: back there if she leaves the game (Escape or the cross)
    const from = hero ? { x: hero.pos.x, z: hero.pos.z, h: hero.heading * 180 / Math.PI } : null;
    // she stands by the set (the streaming, the cutaway and the sound follow her), unseen while it plays
    if (hero && hooks.teleport) hooks.teleport(sp.stand.x, sp.stand.z, sp.stand.h);
    if (hero) hero.model.visible = false;
    // the farm's own animals that the game brings itself step aside
    const hide = this._hideFor(game);
    for (const a of hide) { a.hidden = true; a._apply(); }
    const run = new MinigameRunner({
      scene: this.scene, camera: hooks.camera, origin: new THREE.Vector3(sp.x, 0, sp.z), heading: sp.rot, full: false,
      sound: this.sound, parent: document.body, inputEl: hooks.canvas || window, log: hooks.log || this.log, rng: this.rng,
      bot: hooks.bot || null,
    });
    this.run = run;
    if (hooks.setPhase) hooks.setPhase('minigame');
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    run.start(game).catch((e) => { console.warn('minigame', game, e); run.state = 'done'; run.result = { game, stars: 3, score: 1, passed: true, detail: { error: String(e) } }; });
    const done = () => {
      for (const a of hide) { a.hidden = false; a._apply(); }
      if (hero) hero.model.visible = true;
      const to = run.left && from ? from : sp.exit;
      if (hero && hooks.teleport) hooks.teleport(to.x, to.z, to.h);
      if (hooks.setPhase) hooks.setPhase('play');
      this.run = null;
    };
    run._farmDone = done; run._from = from;
    const cancel = run.cancel.bind(run), skip = run.skip.bind(run);
    run.cancel = () => { cancel(); if (this.run === run) done(); };
    run.skip = (s) => { skip(s); if (this.run === run) done(); };
    this.log({ type: 'farm', name: 'minigame', game });
    return run;
  }
  _hideFor(game) {
    const of = (k, n = 99) => this.animals.filter((a) => a.kind === k).slice(0, n);
    if (game === 'valla') return [...of('får'), ...of('hund')];
    if (game === 'mjolka') return of('ko', 1);
    if (game === 'gris') return of('gris', 1);
    if (game === 'agg') return [];
    return [];
  }
  // the minigame's frame (main.js while farm.owns): the game, and the farm round it
  frame(dt, ctx) {
    if (this.talker && this.talker.on) this.talker.frame(dt);
    const run = this.run;
    if (run) {
      run.update(dt);
      if (run.finished && run._farmDone) run._farmDone();
    }
    this.update(dt, { ...ctx, hero: null });
  }

  // ------------------------------------------------------------ the missions
  // What new Missions(...) takes on the farm: the list, its places and the minigames.
  missionOptions(hooks) {
    this.hooks = hooks;
    this.doors = hooks.doors || null;
    // Mormor's talks: the triangle over her, her voice and the dialogue box (farm_talk.js)
    if (!this.talker) this.talker = new FarmTalk({ scene: this.scene, camera: hooks.camera, level: this.level, sound: this.sound, log: hooks.log || this.log, hero: hooks.hero, setPhase: hooks.setPhase, phase: hooks.phase, saves: hooks.saves, lift: hooks.lift });
    const bot = new URLSearchParams(location.search).get('minibot');
    return {
      list: MISSIONS_GARD,
      places: () => this.P,
      minigame: (game) => this.startMinigame(game, { ...hooks, bot: bot || null }),
      farm: this,
    };
  }

  // A raptor reached her (main.js damageHero): no bite, the evening is tried again.
  bite(dino) {
    if (this.caught) return true;
    this.caught = { t: this.t, id: dino && dino.id };
    this.log({ type: 'farm', name: 'caught', id: dino && dino.id });
    return true;
  }

  // the evening's raptors back to main.js's pool (a retry, the morning)
  clearRaptors() {
    for (const d of this.raptors || []) if (!d.removed && this.removeFn) this.removeFn(d);
    this.raptors = [];
  }

  reset() {
    this.clearRaptors();
    this.herdStop();
    this.caught = null;
    for (const a of this.animals) { a.hidden = false; a.place(a.home.pos[0], a.home.pos[1], (a.home.face || 0) * DEG); a.set('idle', 1 + this.rng() * 3); }
  }

  state() {
    return {
      animals: this.animals.map((a) => ({ kind: a.kind, x: +a.pos.x.toFixed(1), z: +a.pos.z.toFixed(1), state: a.state, herd: a.herd, hidden: a.hidden })),
      herd: this.herdState ? { ...this.herdState, ...this.herdCount() } : null,
      minigame: this.run ? { state: this.run.state, name: this.run.name } : null,
      caught: this.caught,
    };
  }

  dispose() {
    if (this.run && !this.run.finished) this.run.cancel();
    if (this.talker) { this.talker.dispose(); this.talker = null; }
    this.scene.remove(this.group);
    for (const a of this.animals) {
      a.fig.mixer.stopAllAction();
      a.fig.root.traverse((o) => {
        if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose();
        if (o.isMesh) { const m = Array.isArray(o.material) ? o.material : [o.material]; for (const x of m) if (x) x.dispose(); }
      });
    }
    this.animals = [];
  }
}
