// Doors she can shut (Kim 2026-11-20: "gör så att man kan stänga dörrar så
// att man kan skydda sig från saurier").
//
// Every interior has one street door, 1.4 m wide in a 0.5 m wall. R near a
// door (within OPEN_R of it, inside or out) closes it or opens it again.
// A shut door:
// - is a wall for everything that collides (her, the people, the follower,
//   the camera) and for sight and shots: a segment in the middle of the wall
//   that nav.collide, nav.los and nav.ray see beside the house walls;
// - is shut to raptors: their bit comes off the doorway's cells, and the
//   room's raptor cells get a label of their own, so a raptor hunting her
//   seeks the nearest street cell to her (dinos.js _seedNear) and ends at
//   the door, where it scratches and bangs;
// - does not hold the big ones: a triceratops still rams it and a T. rex
//   still breaks the facade (breakin.js). A broken door falls in and cannot
//   be shut again until the houses are mended (Spela igen).
// A door does not shut on a dinosaur standing in it.
//
// The nav changes are written to the window and the island's grid as
// breakin.js does it, kept in world coordinates (the window moves).
//   const doors = new Doors(scene, level, { sound, log, onNavChanged })
//   doors.toggle(hero, dinos) -> 'closed' | 'opened' | 'blocked' | 'broken' | null
//   doors.update(dt, { dinos, t })
//   doors.reset()             // all open (Spela igen, Försök igen)
//   doors.state()             // for the tests

import * as THREE from 'three';
import { BITS, segX } from './nav.js';
import { dist2 } from './util.js';

export const DOOR = {
  OPEN_R: 1.8,       // m from the doorway's middle at most to reach a door from the street
  INSIDE_R: 4.5,     // m: inside a room, its own door is reached from this far (Kim 20/11: "kan inte stänga dörrar inifrån", the reach was 2 m)
  SEG_V: 0.25,       // m in from the facade line: the shut door's wall (middle of the 0.5 m wall)
  LEAF_V: 0.43,      // m in: the leaf's outer face (the leaf stands at the wall's inner face)
  LEAF_T: 0.06,      // m thick
  SWING: 6,          // 1/s: how fast the leaf swings
  BAND_U: 0.3,       // m past the jambs: raptor cells cleared along the door
  BANG_R: 2.4,       // m: a hunting raptor this close to a shut door bangs on it
  BANG_GAP: [0.9, 1.8],
  FILL_MAX: 30000,   // cells: more than this behind the door is not one room
};

const RAPTOR = BITS.raptor;

export class Doors {
  constructor(scene, level, { sound = null, log = () => {}, onNavChanged = null } = {}) {
    this.scene = scene;
    this.level = level;
    this.sound = sound;
    this.log = log;
    this.onNavChanged = onNavChanged;
    this.list = (level.interiors || []).filter((it) => it.door && it.inward).map((it, i) => this._make(it, i));
    this.byId = new Map(this.list.map((d) => [d.it.id, d]));
    this.shut = [];                 // the shut doors' segments, [x0, z0, x1, z1]
    this._mats = null;
    this._wrap(level.nav);
  }

  _make(it, i) {
    const [a, b] = it.door;
    const ex = b[0] - a[0], ez = b[1] - a[1], w = Math.hypot(ex, ez) || 1;
    const along = { x: ex / w, z: ez / w }, inw = { x: it.inward[0], z: it.inward[1] };
    const mid = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 };
    const wallT = it.wall_t ?? 0.5;
    const sv = Math.min(DOOR.SEG_V, wallT / 2);
    const seg = [a[0] + inw.x * sv, a[1] + inw.z * sv, b[0] + inw.x * sv, b[1] + inw.z * sv];
    return { it, i, a, b, w, along, inw, mid, wallT, h: it.door_h ?? 2.4, seg, closed: false, angle: Math.PI / 2, leaf: null, cleared: null, relabelled: null, bangT: 0 };
  }

  // nav.collide, nav.los and nav.ray see the shut doors as well (on this
  // instance only; the walls and their buckets are untouched).
  _wrap(nav) {
    if (!nav || nav._doors) return;
    nav._doors = this;
    const shut = this.shut;
    const los = nav.los.bind(nav), ray = nav.ray.bind(nav), collide = nav.collide.bind(nav);
    nav.los = (ax, az, bx, bz) => {
      if (!los(ax, az, bx, bz)) return false;
      for (const s of shut) if (segX(ax, az, bx, bz, s[0], s[1], s[2], s[3]) !== null) return false;
      return true;
    };
    nav.ray = (ax, az, dx, dz, maxT, skip) => {
      let best = ray(ax, az, dx, dz, maxT, skip);
      if (!shut.length) return best;
      const bx = ax + dx * maxT, bz = az + dz * maxT;
      for (const s of shut) {
        const t = segX(ax, az, bx, bz, s[0], s[1], s[2], s[3]);
        if (t === null || (best && t * maxT >= best.t)) continue;
        let nx = -(s[3] - s[1]), nz = s[2] - s[0];
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
        best = { t: t * maxT, nx, nz, x: ax + dx * t * maxT, z: az + dz * t * maxT };
      }
      return best;
    };
    nav.collide = (p, r, skip) => {
      collide(p, r, skip);
      for (const s of shut) pushOut(p, r, s);
    };
  }

  // The door she can reach from where she stands, or null: inside a room
  // its own door within INSIDE_R, else the nearest within OPEN_R.
  near(x, z) {
    const here = this.level.interiorAt ? this.level.interiorAt(x, z) : null;
    const own = here && this.byId.get(here.id);
    if (own && dist2(x, z, own.mid.x, own.mid.z) <= DOOR.INSIDE_R) return own;
    let best = null, bd = DOOR.OPEN_R;
    for (const d of this.list) {
      const dd = dist2(x, z, d.mid.x + d.inw.x * d.wallT * 0.5, d.mid.z + d.inw.z * d.wallT * 0.5);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }

  toggle(hero, dinos = []) {
    const d = this.near(hero.pos.x, hero.pos.z);
    if (!d) return null;
    if (d.it._broken) { this.log({ type: 'game', name: 'door_broken', id: d.it.id }); return 'broken'; }
    if (d.closed) { this._open(d); this._play('sign_creak', d, 0.8); this.log({ type: 'game', name: 'door_open', id: d.it.id }); return 'opened'; }
    // not on a dinosaur in the doorway
    for (const o of dinos) {
      if (o.dead) continue;
      const { u, v } = this._uv(d, o.pos.x, o.pos.z);
      const r = (o.kind && o.kind.width ? o.kind.width * 0.5 : 0.5);
      if (Math.abs(u) < d.w / 2 + r && v > -r && v < d.wallT + r) { this._play('door_bang', d, 0.6); this.log({ type: 'game', name: 'door_blocked', id: d.it.id }); return 'blocked'; }
    }
    this._close(d, hero);
    this._play('door_bang', d, 0.9);
    this.log({ type: 'game', name: 'door_close', id: d.it.id });
    return 'closed';
  }

  _uv(d, x, z) {
    const dx = x - d.mid.x, dz = z - d.mid.z;
    return { u: dx * d.along.x + dz * d.along.z, v: dx * d.inw.x + dz * d.inw.z };
  }

  _close(d, hero) {
    d.closed = true;
    this.shut.push(d.seg);
    this._leaf(d);
    // her out of the leaf, to the side she stands on
    if (hero) {
      const { v } = this._uv(d, hero.pos.x, hero.pos.z);
      const want = v < DOOR.SEG_V ? -0.15 - hero.radius : d.wallT + 0.1 + hero.radius;
      const { u } = this._uv(d, hero.pos.x, hero.pos.z);
      if (Math.abs(u) < d.w / 2 + hero.radius && v > -0.15 - hero.radius && v < d.wallT + 0.1 + hero.radius) {
        hero.pos.x += d.inw.x * (want - v); hero.pos.z += d.inw.z * (want - v);
      }
    }
    this._navShut(d);
  }

  _open(d) {
    d.closed = false;
    const k = this.shut.indexOf(d.seg);
    if (k >= 0) this.shut.splice(k, 1);
    this._navOpen(d);
  }

  // ------------------------------------------------------------ nav
  _navShut(d) {
    const nav = this.level.nav;
    if (!nav) return;
    const c = nav.cell, m = nav.mask;
    const cleared = [];
    const r = d.w / 2 + DOOR.BAND_U + 1;
    for (let jj = nav.col(d.mid.x - r); jj <= nav.col(d.mid.x + r); jj++) for (let ii = nav.row(d.mid.z - r); ii <= nav.row(d.mid.z + r); ii++) {
      if (jj < 0 || ii < 0 || jj >= nav.w || ii >= nav.h) continue;
      const k = ii * nav.w + jj;
      if (!(m[k] & RAPTOR)) continue;
      const { u, v } = this._uv(d, nav.x0 + (jj + 0.5) * c, nav.z0 + (ii + 0.5) * c);
      if (Math.abs(u) > d.w / 2 + DOOR.BAND_U || v < -0.05 || v > d.wallT + 0.05) continue;
      cleared.push([nav.cx(k), nav.cz(k)]);
      writeBit(nav, nav.cx(k), nav.cz(k), RAPTOR, false);
    }
    d.cleared = cleared;
    // the room behind the door: its own label, when it is closed off
    d.relabelled = null;
    const inX = d.mid.x + d.inw.x * (d.wallT + 0.4), inZ = d.mid.z + d.inw.z * (d.wallT + 0.4);
    const seed = nav.nearestOk(inX, inZ, RAPTOR, 1.5);
    const [bx0, bz0, bx1, bz1] = d.it._bb || bboxOf(d.it.poly);
    if (seed >= 0 && this._uv(d, nav.cx(seed), nav.cz(seed)).v > d.wallT) {
      const seen = new Set([seed]), q = [seed];
      let leak = false;
      for (let h = 0; h < q.length && !leak; h++) {
        const k = q[h], j = k % nav.w, i = (k - j) / nav.w;
        for (const [oj, oi] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const jj = j + oj, ii = i + oi;
          if (jj < 0 || ii < 0 || jj >= nav.w || ii >= nav.h) continue;
          const nk = ii * nav.w + jj;
          if (seen.has(nk) || !(m[nk] & RAPTOR)) continue;
          const x = nav.cx(nk), z = nav.cz(nk);
          if (x < bx0 - 1 || x > bx1 + 1 || z < bz0 - 1 || z > bz1 + 1 || seen.size > DOOR.FILL_MAX) { leak = true; break; }
          seen.add(nk); q.push(nk);
        }
      }
      if (!leak) {
        const lab = freshLabel(nav, d.i);
        d.relabelled = q.map((k) => [nav.cx(k), nav.cz(k)]);
        for (const k of q) writeLabel(nav, k, lab);
      } else this.log({ type: 'game', name: 'door_room_open', id: d.it.id });
    }
    this._navChanged();
  }

  _navOpen(d) {
    const nav = this.level.nav;
    if (!nav) return;
    for (const [x, z] of d.cleared || []) writeBit(nav, x, z, RAPTOR, true);
    d.cleared = null;
    if (d.relabelled) {
      // the street's label again, from the cell outside the door
      const out = nav.nearestOk(d.mid.x - d.inw.x * 0.8, d.mid.z - d.inw.z * 0.8, RAPTOR, 1.5);
      const comp = nav.comp && nav.comp[RAPTOR];
      const lab = out >= 0 && comp ? comp[out] : -1;
      for (const [x, z] of d.relabelled) {
        const k = nav.index(x, z);
        if (k >= 0) writeLabel(nav, k, lab);
        else writeIslandLabel(nav, x, z, lab);
      }
    }
    // the doorway cells take the street's label too
    const comp = nav.comp && nav.comp[RAPTOR];
    if (comp) {
      const out = nav.nearestOk(d.mid.x - d.inw.x * 0.8, d.mid.z - d.inw.z * 0.8, RAPTOR, 1.5);
      const lab = out >= 0 ? comp[out] : -1;
      if (lab >= 0) {
        const r = d.w / 2 + DOOR.BAND_U + 1;
        for (let jj = nav.col(d.mid.x - r); jj <= nav.col(d.mid.x + r); jj++) for (let ii = nav.row(d.mid.z - r); ii <= nav.row(d.mid.z + r); ii++) {
          if (jj < 0 || ii < 0 || jj >= nav.w || ii >= nav.h) continue;
          const k = ii * nav.w + jj;
          if (!(nav.mask[k] & RAPTOR)) continue;
          const { v } = this._uv(d, nav.cx(k), nav.cz(k));
          if (v > -0.1 && v < d.wallT + 0.1) writeLabel(nav, k, lab);
        }
      }
    }
    d.relabelled = null;
    this._navChanged();
  }

  _navChanged() {
    if (this.onNavChanged) this.onNavChanged();
  }

  _forget(dinos) {
    for (const o of dinos || []) { o.trail = null; o._seedCache = null; o._wide = null; o.goal = null; }
  }

  // ------------------------------------------------------------ the leaf
  _materials() {
    if (this._mats) return this._mats;
    const tl = new THREE.TextureLoader();
    const tex = (n) => { const t = tl.load(`${import.meta.env.BASE_URL}assets/tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const map = tex('kitchen_wood_diff'); map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = tex('kitchen_wood_nor'), roughnessMap = tex('kitchen_wood_rough');
    for (const t of [map, normalMap, roughnessMap]) { t.repeat.set(1, 2); t.rotation = Math.PI / 2; }
    // painted wood: the old town's doors are dark green, oxblood or brown
    this._mats = {
      leaf: [0x2f3b2c, 0x4a231c, 0x3d2a1c].map((c) => new THREE.MeshStandardMaterial({ color: c, map, normalMap, roughnessMap, roughness: 0.75 })),
      brass: new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.9, roughness: 0.35 }),
    };
    // lifted on the hills as the house walls are (terrain.js TERRAIN_CITY),
    // so the leaf fills the doorway on a slope
    for (const m of [...this._mats.leaf, this._mats.brass]) m.userData.terrCity = true;
    return this._mats;
  }

  _leaf(d) {
    if (d.leaf) return d.leaf;
    const M = this._materials();
    const mat = M.leaf[d.i % M.leaf.length];
    const w = d.w - 0.04, h = d.h - 0.02, t = DOOR.LEAF_T;
    // the hinge at the origin, the leaf along +x, its outer face on z = 0
    // and the room on +z (the group's z axis is the door's inward)
    const g = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), mat);
    leaf.position.set(w / 2 + 0.02, h / 2, t / 2);
    g.add(leaf);
    // raised panels on both faces, two high and one low per face
    const panel = (pw, ph, px, py, z) => { const p = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.02), mat); p.position.set(px, py, z); g.add(p); };
    const pw = w * 0.36;
    for (const z of [-0.01, t + 0.01]) {
      panel(pw, h * 0.42, 0.02 + w * 0.27, h * 0.66, z);
      panel(pw, h * 0.42, 0.02 + w * 0.73, h * 0.66, z);
      panel(w * 0.82, h * 0.26, 0.02 + w / 2, h * 0.22, z);
    }
    const knob = (z) => { const k = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), M.brass); k.position.set(w - 0.08, 1.0, z); g.add(k); };
    knob(-0.04); knob(t + 0.04);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // the group: its x along the door, its z inward, the hinge at the jamb a
    const hinge = { x: d.a[0] + d.inw.x * DOOR.LEAF_V, z: d.a[1] + d.inw.z * DOOR.LEAF_V };
    const pivot = new THREE.Group();
    pivot.position.set(hinge.x, 0, hinge.z);
    // basis: x = along, z = inward (y up): yaw so local x maps to along
    pivot.rotation.y = Math.atan2(-d.along.z, d.along.x);
    // inward must be local +z after the yaw; if the door's frame is mirrored, flip z
    const zx = Math.sin(pivot.rotation.y), zz = Math.cos(pivot.rotation.y);
    d.mirror = zx * d.inw.x + zz * d.inw.z < 0;
    if (d.mirror) g.scale.z = -1;
    pivot.add(g);
    pivot.name = 'door_' + d.it.id;
    this.scene.add(pivot);
    d.leaf = g; d.pivot = pivot;
    d.angle = Math.PI / 2;             // it swings shut from open
    this._pose(d);
    return g;
  }

  // The leaves, their geometry and the shared materials (the switch to another area, main.js enterRegion).
  dispose() {
    for (const d of this.list) {
      if (!d.pivot) continue;
      this.scene.remove(d.pivot);
      d.pivot.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      d.pivot = null; d.leaf = null;
    }
    if (this._mats) {
      const M = this._mats;
      const tex = new Set();
      for (const m of [...M.leaf, M.brass]) { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) tex.add(m[k]); m.dispose(); }
      for (const t of tex) t.dispose();
      this._mats = null;
    }
    this.list = []; this.byId.clear(); this.shut = [];
  }

  // The leaf swings into the room round the hinge: angle 0 is shut.
  _pose(d) {
    if (!d.leaf) return;
    d.leaf.rotation.y = d.mirror ? d.angle : -d.angle;
  }

  _play(name, d, gain = 1) {
    if (this.sound) this.sound.play(name, { x: d.mid.x, y: 1.2, z: d.mid.z }, { gain });
  }

  // ------------------------------------------------------------ per frame
  update(dt, { dinos = [], t = 0 } = {}) {
    for (const d of this.list) {
      // broken in by a triceratops or a T. rex: the door falls in
      if (d.closed && d.it._broken) {
        this._open(d);
        d.fallen = true;
        this.log({ type: 'game', name: 'door_smashed', id: d.it.id, by: d.it._broken });
        this._forget(dinos);
      }
      if (!d.leaf) continue;
      const want = d.fallen ? Math.PI * 0.62 : d.closed ? 0 : Math.PI / 2;
      const k = d.fallen ? 14 : DOOR.SWING;
      d.angle += (want - d.angle) * Math.min(1, k * dt);
      this._pose(d);
      if (d.fallen && !d._tilted) { d._tilted = true; d.leaf.rotation.z = (d.mirror ? -1 : 1) * 0.12; }
      // a raptor at a shut door bangs on it
      if (d.closed && t > d.bangT) {
        for (const o of dinos) {
          if (o.dead || o.type !== 'raptor' || !(o.state === 'chase' || o.state === 'search')) continue;
          const { u, v } = this._uv(d, o.pos.x, o.pos.z);
          if (Math.abs(u) < d.w / 2 + 1 && v < 0 && v > -DOOR.BANG_R) {
            this._play('door_bang', d, 0.8);
            d.bangT = t + DOOR.BANG_GAP[0] + Math.random() * (DOOR.BANG_GAP[1] - DOOR.BANG_GAP[0]);
            d.leaf.position.z = (d.mirror ? -1 : 1) * 0.015;
            this.log({ type: 'game', name: 'door_scratch', id: d.it.id, dino: o.id });
            break;
          }
        }
      }
      if (d.leaf.position.z !== 0) d.leaf.position.z *= Math.max(0, 1 - 12 * dt);
    }
  }

  // All doors open, the fallen ones hung again (the houses are mended on
  // Spela igen; on Försök igen she starts over outside).
  reset({ mend = false } = {}) {
    for (const d of this.list) {
      if (d.closed) this._open(d);
      if (mend) d.fallen = false;
      if (d.leaf && mend) { d._tilted = false; d.leaf.rotation.z = 0; }
      d.angle = d.fallen ? Math.PI * 0.62 : Math.PI / 2;
      this._pose(d);
    }
  }

  state() {
    return this.list.filter((d) => d.closed || d.fallen || d.leaf).map((d) => ({ id: d.it.id, closed: d.closed, fallen: !!d.fallen, cleared: d.cleared ? d.cleared.length : 0, room: d.relabelled ? d.relabelled.length : 0, angle: +d.angle.toFixed(3) }));
  }
}

// ---------------------------------------------------------------- helpers
function pushOut(p, r, s) {
  const ex = s[2] - s[0], ez = s[3] - s[1];
  const l2 = ex * ex + ez * ez || 1e-9;
  let t = ((p.x - s[0]) * ex + (p.z - s[1]) * ez) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = s[0] + ex * t, cz = s[1] + ez * t;
  const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
  if (d < r && d > 1e-6) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; }
}

function bboxOf(poly) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return [x0, z0, x1, z1];
}

// A bit on or off at (x, z): in the window and, behind a CityNav window,
// in the island's grid (so it survives a move of the window).
function writeBit(nav, x, z, bit, on) {
  if (nav.writeAt) { nav.writeAt(x, z, bit, on); return; }   // over bits (city.js BitNav): the window and beyond
  const k = nav.index(x, z);
  if (k >= 0) { if (on) nav.mask[k] |= bit; else nav.mask[k] &= ~bit; }
  if (nav.full && nav.fx0 !== undefined) {
    const j = Math.floor((x - nav.fx0) / nav.cell), i = Math.floor((z - nav.fz0) / nav.cell);
    if (j >= 0 && i >= 0 && j < nav.fw && i < nav.fh) { const q = i * nav.fw + j; if (on) nav.full[q] |= bit; else nav.full[q] &= ~bit; }
  }
}

// A label no area has: near the top of the island's 16-bit labels (0xffff
// is "none"), or past a million in an Int32 grid.
function freshLabel(nav, i) {
  if (nav.freshLabel) return nav.freshLabel(i);   // over bits: the labels are baked, no island grid of them
  const L = nav.flab && nav.flab[RAPTOR];
  return L instanceof Uint16Array ? 0xfff0 - i : 1000000 + i;
}

function writeLabel(nav, k, lab) {
  if (nav.setLabel) { nav.setLabel(RAPTOR, k, lab); return; }
  const c = nav.comp && nav.comp[RAPTOR];
  if (c) c[k] = lab;
}

function writeIslandLabel(nav, x, z, lab) {
  if (nav.setIslandLabel) { nav.setIslandLabel(RAPTOR, x, z, lab); return; }
  const L = nav.flab && nav.flab[RAPTOR];
  if (!L || nav.fx0 === undefined) return;
  const j = Math.floor((x - nav.fx0) / nav.cell), i = Math.floor((z - nav.fz0) / nav.cell);
  if (j < 0 || i < 0 || j >= nav.fw || i >= nav.fh) return;
  L[i * nav.fw + j] = lab < 0 ? (L instanceof Uint16Array ? 0xffff : -1) : lab;
}
