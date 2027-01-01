// Pedestrians: tourists, locals, shopkeepers, elderly people and families
// stroll along the streets on the nav grid (hero bit), stop to window-shop,
// stand and chat, and keep shop doors. A live dinosaur in sight within
// 8 m (18 m when it hunts, 12 m when it walks toward them), a chasing (roaring) one
// within 25 m or a neighbour running from one makes them scream or gasp and
// run (a shot does not, Kim 2026-10-29): in through the
// nearest door when the level has enterable houses (level.interiors),
// otherwise away down the street, where they crouch until 15 s have passed
// without a threat (6 s after a quiet sighting of a wandering animal). Dinosaurs do not hurt them and bullets do not hit them.
//
// Assets (blender/people.py, tools/anims/build_people_clips.py): one skinned
// mesh and one material per variant, clips shared per sex, ground speeds in
// people/clips.json so timeScale = speed / (ground speed * scale).
//
// Cost: AI, steering and collision run for everyone (cheap, steering is
// re-planned every 0.25 s per person); mixers run at full rate only within
// 45 m of the camera and inside its frustum, every fourth frame beyond that,
// and not at all out of view. Only clips with weight run in a mixer.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { footContacts, crossed } from './anim.js';
import { BITS } from './nav.js';
import { solid, standOk } from './obstacles.js';
import { rideAs } from './terrain.js';
import { clamp, damp, dampAngle, dist2, headingOf, wrap, yawOfHeading } from './util.js';

const BIT = BITS.hero;
// Room for the things in the street (obstacles.js avoid): m beyond the body's own radius where a calm
// walker starts to bend away, how hard, and at most how far off its way (the tangent of the angle)
const ROOM = 0.7, ROOM_GAIN = 1.2, ROOM_MAX = 0.9, ROOM_GOAL = 1.2, ROOM_AHEAD = 0.9;   // (ROOM_GOAL: m from its goal where the bend fades out)
const _room = { x: 0, z: 0 };
const R_BODY = 0.28;            // body radius at scale 1 (m)
const SEE = 18, SEE_NEAR = 8, SEE_TOWARD = 12, HEAR_ROAR = 25, CONTAGION = 7, CALM_AFTER = 15, CALM_QUIET = 6;
const ANIM_NEAR = 45, VISIBLE_FAR = 75, STEP_NEAR = 14;
const ASK_TRIES = 30;   // tries (0.1 s apart) a walker asks for the field of the goal it drew before it draws another
const CLIP_NAMES = ['idle', 'talk', 'walk', 'walk_formal', 'jog', 'sprint', 'crouch', 'startle'];

// Who walks the slice: variant, behaviour, group. Children follow a grown-up;
// shopkeepers keep a door; chatters stand in a ring.
const PLAN = [
  { v: 'p05', kind: 'shopkeeper' },
  { v: 'p06', kind: 'shopkeeper' },
  { v: 'p04', kind: 'chat', group: 'c1' }, { v: 'p03', kind: 'chat', group: 'c1' }, { v: 'p12', kind: 'chat', group: 'c1' },
  { v: 'p07', kind: 'walker', group: 'g1', lead: true }, { v: 'p08', kind: 'walker', group: 'g1' },
  { v: 'p01', kind: 'walker', group: 'g2', lead: true }, { v: 'p09', kind: 'walker', group: 'g2' },
  { v: 'p02', kind: 'walker', group: 'g3', lead: true }, { v: 'p10', kind: 'walker', group: 'g3' },
  { v: 'p12', kind: 'walker' }, { v: 'p04', kind: 'walker' }, { v: 'p03', kind: 'walker' },
  { v: 'p08', kind: 'walker' }, { v: 'p02', kind: 'walker' },
  { v: 'p11', kind: 'chat', group: 'c2' }, { v: 'p01', kind: 'chat', group: 'c2' },
];
// Gamla stan (the Crowd's `busy`, Kim 2026-12-06: "ungefär dubbelt så mycket folk på gator och torg"): the
// same eighteen once more, the clothes dealt differently (a chat ring is never an elderly person or a
// child: their kind is their role)
const PLAN_BUSY = [
  { v: 'p06', kind: 'shopkeeper' },
  { v: 'p05', kind: 'shopkeeper' },
  { v: 'p01', kind: 'chat', group: 'c3' }, { v: 'p04', kind: 'chat', group: 'c3' }, { v: 'p11', kind: 'chat', group: 'c3' },
  { v: 'p08', kind: 'walker', group: 'g4', lead: true }, { v: 'p07', kind: 'walker', group: 'g4' },
  { v: 'p11', kind: 'walker', group: 'g5', lead: true }, { v: 'p10', kind: 'walker', group: 'g5' },
  { v: 'p04', kind: 'walker', group: 'g6', lead: true }, { v: 'p09', kind: 'walker', group: 'g6' },
  { v: 'p01', kind: 'walker' }, { v: 'p11', kind: 'walker' }, { v: 'p07', kind: 'walker' },
  { v: 'p02', kind: 'walker' }, { v: 'p12', kind: 'walker' },
  { v: 'p12', kind: 'chat', group: 'c4' }, { v: 'p03', kind: 'chat', group: 'c4' },
];

// ---------------------------------------------------------------- loading

export async function loadPeople(base = '/assets/', loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)) {
  const json = (u) => fetch(base + u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [man, info] = await Promise.all([json('people/people.json'), json('people/clips.json')]);
  if (!man || !info) return null;
  const ids = Object.keys(man.variants);
  const load = (u) => loader.loadAsync(base + u).catch((e) => { console.warn('missing ' + u, e.message || e); return null; });
  const [fem, mal, ...models] = await Promise.all([
    load('anims/people_female_clips.glb'), load('anims/people_male_clips.glb'),
    ...ids.map((id) => load('people/' + man.variants[id].file)),
  ]);
  if (!fem || !mal) return null;
  const variants = {};
  ids.forEach((id, i) => { if (models[i]) { shrinkTextures(models[i].scene, TEX_MAX); variants[id] = { ...man.variants[id], gltf: models[i] }; } });
  return { variants, info, clips: { f: fem.animations, m: mal.animations } };
}

// The atlases are 1024 px (blender/people.py ATLAS): 12 variants x 3 maps
// took about 200 MB of GPU memory for figures of 7k triangles seen from
// 3 m and further. They are drawn down to 512 px before the upload
// (about 50 MB). Where no canvas is available they stay as they are.
const TEX_MAX = 512;
function shrinkTextures(root, max) {
  const done = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
        const t = m[k];
        if (!t || done.has(t) || !t.image) continue;
        done.add(t);
        const w = t.image.width, h = t.image.height;
        if (!(w > max || h > max)) continue;
        try {
          const f = max / Math.max(w, h), cw = Math.round(w * f), ch = Math.round(h * f);
          const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : Object.assign(document.createElement('canvas'), { width: cw, height: ch });
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(t.image, 0, 0, cw, ch);
          if (t.image.close) t.image.close();
          t.image = c;
          t.needsUpdate = true;
        } catch (e) { /* keep the full size */ }
      }
    }
  });
}

// ---------------------------------------------------------------- helpers

const P2 = (x, z) => ({ x, z });
const nav0 = (nav, p) => nav.index(p.x, p.z);
const xz = (p) => (Array.isArray(p) ? P2(p[0], p[p.length === 3 ? 2 : 1]) : p && typeof p.x === 'number' ? P2(p.x, p.z ?? p.y ?? 0) : null);

// Door and hiding point of an interior. The level's interiors (level.js,
// blender/interiors.py) give the doorway as a segment on the facade line,
// `inward` into the house, and the rooms as polygons: the door point is on
// the street 0.9 m out from the doorway's middle, and the hiding point the
// walkable spot nearest the middle of the room farthest from the door
// (the back room when there is one). Both must be hero cells, and the
// hiding point must be in this interior. Older field names are still read.
function interiorPoints(it, nav, level) {
  let door = null, inside = null;
  const seg = it.door;
  if (Array.isArray(seg) && Array.isArray(seg[0]) && it.inward) {
    const mx = (seg[0][0] + seg[1][0]) / 2, mz = (seg[0][1] + seg[1][1]) / 2;
    const [ix, iz] = it.inward;
    for (const out of [0.9, 1.2, 0.6]) {
      const x = mx - ix * out, z = mz - iz * out;
      if (nav.ok(x, z, BIT) && level.interiorAt(x, z) !== it) { door = P2(x, z); break; }
    }
    const rooms = (it.rooms || []).map((r) => {
      let cx = 0, cz = 0;
      for (const [x, z] of r.poly) { cx += x; cz += z; }
      cx /= r.poly.length; cz /= r.poly.length;
      return { cx, cz, far: dist2(cx, cz, mx, mz) };
    }).sort((a, b) => b.far - a.far);
    for (const r of rooms) {
      for (const rad of [0.5, 1.5, 3]) {
        const k = nav.ok(r.cx, r.cz, BIT) ? nav.index(r.cx, r.cz) : nav.nearestOk(r.cx, r.cz, BIT, rad);
        if (k < 0) continue;
        const x = nav.cx(k), z = nav.cz(k);
        if (level.interiorAt(x, z) === it) { inside = P2(x, z); break; }
      }
      if (inside) break;
    }
  } else {
    door = xz(seg || it.entrance || it.doorPos || (it.doors && it.doors[0]) || null);
    inside = xz(it.hide || it.inside || it.center || it.centre || it.spawn || (it.spots && it.spots[0]) || null);
  }
  return door && inside ? { door, inside, it } : null;
}

// ---------------------------------------------------------------- crowd

export class Crowd {
  // opts.busy: Gamla stan's streets, twice the people (PLAN and PLAN_BUSY); elsewhere the eighteen
  constructor(scene, assets, level, rng, opts = {}) {
    this.busy = !!opts.busy;
    this.scene = scene;
    this.assets = assets;
    this.level = level;
    this.nav = level.nav;
    this.rng = rng;
    this.group = new THREE.Group();
    this.group.name = 'crowd';
    scene.add(this.group);
    this.people = [];
    this.fields = new Map();         // goal cell -> distance field, shared by everyone
    this.fieldBudget = 1;
    this.frame = 0;
    this.shouts = [];
    this.loops = new Map();          // chat group -> murmur loop
    this._frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
    this._sphere = new THREE.Sphere(new THREE.Vector3(), 2.0);
    this.stats = { animated: 0, cheap: 0, frozen: 0, ms: 0 };
    this._prepare();
  }

  // Clip set, foot contacts and ground speeds per sex; waypoints, shop
  // fronts and door spots from the level.
  _prepare() {
    const A = this.assets;
    this.kits = {};
    for (const sex of ['f', 'm']) {
      const clips = {};
      for (const c of A.clips[sex]) clips[c.name] = c;
      const info = A.info[sex === 'f' ? 'female' : 'male'];
      const ground = {};
      for (const n of ['walk', 'walk_formal', 'jog', 'sprint']) ground[n] = (info[n] && info[n].ground_speed_mps) || 1.1;
      // foot contacts on any variant of this sex (scale does not move phases)
      const v = Object.values(A.variants).find((x) => x.sex === sex);
      const probe = skClone(v.gltf.scene);
      const feet = ['foot_l', 'foot_r'].map((n) => probe.getObjectByName(n)).filter(Boolean);
      const contacts = {};
      for (const n of ['walk', 'walk_formal', 'jog', 'sprint']) contacts[n] = footContacts(probe, clips[n], feet);
      this.kits[sex] = { clips, ground, contacts };
    }
    for (const v of Object.values(A.variants)) {
      v.gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    }
    const nav = this.nav, data = this.level.data;
    // The whole island (city.js CityNav): the nav grid is a 320 m window
    // over the island's grid (nav.full), moved as she walks (nav.gen). The
    // waypoints and shop fronts are kept in world metres for the whole
    // island, tested against the island grid; a component test needs the
    // window, so in the city it is left out (the city's own check reaches
    // 99.3 % of the streets from the start, docs/stan-karta.md).
    this.city = !!nav.full;
    this._navGen = nav.gen;
    const okAt = (x, z) => this._okFull(x, z);
    const snap = (x, z, r = 1.5) => {
      if (okAt(x, z)) return P2(x, z);
      if (this.city) {
        for (const rr of [0.5, 1.0, r]) for (let a = 0; a < 8; a++) {
          const qx = x + Math.sin(a * Math.PI / 4) * rr, qz = z - Math.cos(a * Math.PI / 4) * rr;
          if (okAt(qx, qz)) return P2(qx, qz);
        }
        return null;
      }
      const k = nav.nearestOk(x, z, BIT, r);
      return k >= 0 ? P2(nav.cx(k), nav.cz(k)) : null;
    };
    const mainOk = (p) => this.city || nav.comp[BIT][nav.index(p.x, p.z)] === this._mainComp();
    // waypoints every ~7 m along each street's centre line
    this.waypoints = [];
    for (const s of data.streets || []) {
      const pl = s.polyline;
      let acc = 7;
      for (let i = 1; i < pl.length; i++) {
        const [ax, az] = pl[i - 1], [bx, bz] = pl[i];
        const L = Math.hypot(bx - ax, bz - az);
        for (let d = 0; d < L; d += 0.5) {
          acc += 0.5;
          if (acc < 7) continue;
          const t = d / L;
          const p = snap(ax + (bx - ax) * t, az + (bz - az) * t);
          if (p && mainOk(p)) { this.waypoints.push({ ...p, street: s.name, w: s.width_median }); acc = 0; }
        }
      }
    }
    this.wpCells = new Set(this.waypoints.map((w) => nav.index(w.x, w.z)).filter((k) => k >= 0));
    // shop fronts: 0.75 m in front of the photographed ground-floor walls,
    // facing the wall; doors: the same spots facing out
    this.fronts = [];
    const photo = new Set(data.photo_walls || []);
    // (in the city only the street facades, the first wall_groups.street walls)
    const nStreet = this.city && data.wall_groups && data.wall_groups.street != null ? data.wall_groups.street : Infinity;
    (data.walls || []).forEach((w, i) => {
      if (i >= nStreet) return;
      const L = Math.hypot(w[2] - w[0], w[3] - w[1]);
      if (L < 2.5) return;
      let nx = -(w[3] - w[1]) / L, nz = (w[2] - w[0]) / L;
      for (const f of photo.has(i) ? [0.3, 0.7] : [0.5]) {
        const mx = w[0] + (w[2] - w[0]) * f, mz = w[1] + (w[3] - w[1]) * f;
        for (const s of [1, -1]) {
          const x = mx + nx * s * 0.75, z = mz + nz * s * 0.75;
          if (okAt(x, z) && mainOk({ x, z })) {
            this.fronts.push({ x, z, face: headingOf(-nx * s, -nz * s), shop: photo.has(i), wall: i });
            break;
          }
        }
      }
    });
  }

  // Walkable for people anywhere on the level: the island grid behind the
  // city's window, or the slice's own grid.
  _okFull(x, z) {
    const nav = this.nav;
    if (!nav.full) return nav.ok(x, z, BIT);
    if (nav.cellAt) return (nav.cellAt(x, z) & BIT) !== 0;   // over bits (city.js BitNav): any place in the world
    const c = Math.floor((x - nav.fx0) / nav.cell), r = Math.floor((z - nav.fz0) / nav.cell);
    if (c < 0 || r < 0 || c >= nav.fw || r >= nav.fh) return false;
    return (nav.full[r * nav.fw + c] & BIT) !== 0;
  }

  // The city's nav window moved (nav.gen): every cell index from before is
  // wrong now, so the fields, the people's steering and the door points go.
  _checkGen() {
    const g = this.nav.gen;
    if (g === undefined || g === this._navGen) return;
    this._navGen = g;
    this.fields.clear();
    this._comp = null;
    this._intList = null;
    for (const p of this.people) { p.field = null; p.steerPt = null; }
    this.wpCells = new Set(this.waypoints.map((w) => this.nav.index(w.x, w.z)).filter((k) => k >= 0));
  }

  _mainComp() {
    if (this._comp != null) return this._comp;
    const nav = this.nav, lab = nav.comp[BIT];
    const count = new Map();
    for (let i = 0; i < lab.length; i++) if (lab[i] >= 0) count.set(lab[i], (count.get(lab[i]) || 0) + 1);
    let best = -1, bn = 0;
    for (const [k, n] of count) if (n > bn) { bn = n; best = k; }
    this._comp = best;
    return best;
  }

  // Distance field toward a goal cell, shared and cached as Int16 (a BFS over
  // the 76 000-cell grid costs a few ms, so at most one new field per frame,
  // two when someone must flee; null means "try again next frame"). Idle
  // frames fill in the street waypoints' fields, so flight targets are ready.
  _field(x, z, force = false) {
    const nav = this.nav;
    let k = nav.index(x, z);
    if (k < 0 || !nav.okIdx(k, BIT)) k = nav.nearestOk(x, z, BIT, 2);
    if (k < 0) return null;
    let f = this.fields.get(k);
    if (f) return f;
    if (nav.fieldJob) {
      // The island: one field at a time over several frames (CityNav.fieldJob,
      // 150 000 cells a frame): a whole one cost about 14 ms in one frame
      // (performance judge 2026-10-30). Others wait (null) until it is done.
      // The job is stepped every frame by update() (_stepJob), whoever asked:
      // stepped only on a request for its own cell, a job was left half done
      // for good when the asker changed its mind (a teleport moved the idle
      // waypoint, a frightened person drew another street point), and every
      // later field waited behind it: in ihop 2026-10-30 five frightened
      // people stood in 'startle' for the whole 6 s and no one got in.
      // A flight may push aside a waypoint field fetched on an idle frame.
      if (this._fj && this._fj.k !== k) {
        if (this._fj.job.gen === nav.gen && (this._fj.force || !force)) return null;
        this._fj = null;
      }
      if (!this._fj) {
        if (this.fieldBudget <= 0 && !(force && this.forceBudget > 0)) return null;
        if (this.fieldBudget > 0) this.fieldBudget--; else this.forceBudget--;
        if (!(this._scratch && this._scratch.length === nav.w * nav.h)) this._scratch = new Int16Array(nav.w * nav.h);
        this._fj = { k, force, job: nav.fieldJob(BIT, k, this._scratch, undefined, 'people'), stepped: -1 };
      }
      this._stepJob();
      return this.fields.get(k) || null;
    } else {
      if (this.fieldBudget <= 0 && !(force && this.forceBudget > 0)) return null;
      if (this.fieldBudget > 0) this.fieldBudget--; else this.forceBudget--;
      f = new Int16Array(nav.field(BIT, k));
    }
    this._store(k, f);
    return f;
  }

  // One step (150 000 cells) of the pending island field, at most once a
  // frame; a finished field goes into the cache under its goal cell.
  _stepJob() {
    const fj = this._fj;
    if (!fj || fj.stepped === this.frame) return;
    fj.stepped = this.frame;
    if (!this.nav.fieldStep(fj.job, 150000)) return;
    this._fj = null;
    if (!fj.job.stale) this._store(fj.k, fj.job.out.slice());
  }

  _store(k, f) {
    // In the city a field is 3.3 MB (the 320 m window): at most 16 there.
    // The oldest field that is not a waypoint's goes first, else the oldest.
    const cap = this.city ? 16 : 72;
    while (this.fields.size >= cap) {
      let gone = false;
      for (const key of this.fields.keys()) { if (!this.wpCells.has(key)) { this.fields.delete(key); gone = true; break; } }
      if (!gone) this.fields.delete(this.fields.keys().next().value);
    }
    this.fields.set(k, f);
    return f;
  }

  _cached(x, z) {
    const nav = this.nav;
    let k = nav.index(x, z);
    if (k < 0 || !nav.okIdx(k, BIT)) k = nav.nearestOk(x, z, BIT, 2);
    return k >= 0 && this.fields.has(k);
  }

  _interiors() {
    const L = this.level;
    if (!L.interiors || typeof L.interiorAt !== 'function') return [];
    if (this._intList && this._intSrc === L.interiors) return this._intList;
    // Door and room points are world metres: once found they are kept (in
    // the city an interior outside the nav window is found after a move).
    this._intPts = this._intPts || new Map();
    const list = (Array.isArray(L.interiors) ? L.interiors : Object.values(L.interiors)).map((it) => {
      if (!this._intPts.has(it)) { const q = interiorPoints(it, this.nav, L); if (q) this._intPts.set(it, q); }
      return this._intPts.get(it) || null;
    }).filter(Boolean);
    this._intSrc = L.interiors;
    this._intList = list;
    return list;
  }

  // ---------------------------------------------------------------- spawn

  // near (the city): { x, z, r } keeps everyone within r of (x, z) and on
  // the nav window; recycle() brings them along as she walks.
  spawn(avoid = [], near = null) {
    this.dispose(true);
    const rng = this.rng, A = this.assets;
    const far = (p, d) => avoid.every((a) => dist2(a.x, a.z, p.x, p.z) >= d);
    const inR = (p) => !near || (dist2(p.x, p.z, near.x, near.z) <= near.r && this.nav.index(p.x, p.z) >= 0);
    const pickFrom = (arr0, d) => {
      const arr1 = arr0.filter(inR), arr = arr1.length ? arr1 : arr0;
      const ok = arr.filter((p) => far(p, d));
      const src = ok.length ? ok : arr;
      return src[Math.floor(rng() * src.length)];
    };
    const used = new Set();
    const groups = {};
    for (const pl of this.busy ? PLAN.concat(PLAN_BUSY) : PLAN) {
      const v = A.variants[pl.v];
      if (!v) continue;
      const p = new Person(this, v, pl, rng);
      this.people.push(p);
      this.group.add(p.model);
      if (pl.group) (groups[pl.group] = groups[pl.group] || []).push(p);
    }
    // homes: shopkeepers at shop fronts, chat rings at waypoints, walkers spread out
    const shops = this.fronts.filter((f) => f.shop);
    for (const p of this.people) {
      if (p.kind === 'shopkeeper') {
        let f = pickFrom(shops.filter((s) => !used.has(s)), 22);
        if (!f) f = pickFrom(this.fronts, 22);
        used.add(f);
        p.home = { x: f.x, z: f.z, face: wrap(f.face + Math.PI) };
      }
    }
    for (const [g, members] of Object.entries(groups)) {
      const lead = members.find((m) => m.lead) || members[0];
      const c = pickFrom(this.waypoints, 22);
      members.forEach((m, i) => {
        m.groupId = g;
        m.leader = m === lead ? null : lead;
        m.mates = members.filter((o) => o !== m);
        if (m.kind === 'chat') {
          const a = (i / members.length) * Math.PI * 2 + rng();
          const r = members.length > 2 ? 0.75 : 0.55;
          const s = this._free(c.x + Math.sin(a) * r, c.z - Math.cos(a) * r) || c;
          m.home = { x: s.x, z: s.z, face: headingOf(c.x - s.x, c.z - s.z) };
          m.ring = c;
        } else {
          m.home = { x: c.x + (i ? 0.7 : 0), z: c.z, face: rng() * Math.PI * 2 };
        }
      });
    }
    for (const p of this.people) {
      if (!p.home) {
        const w = pickFrom(this.waypoints, 22);
        p.home = { x: w.x + (rng() - 0.5), z: w.z + (rng() - 0.5), face: rng() * Math.PI * 2 };
      }
      const s = this._free(p.home.x, p.home.z) || this.waypoints[0];
      p.home.x = s.x; p.home.z = s.z;
      p.place(p.home.x, p.home.z, p.home.face);
    }
    return this.people.length;
  }

  _free(x, z) {
    const nav = this.nav;
    if (nav.ok(x, z, BIT)) return P2(x, z);
    const k = nav.nearestOk(x, z, BIT, 2);
    return k >= 0 ? P2(nav.cx(k), nav.cz(k)) : null;
  }

  // Everyone back home and calm (a new round).
  reset() {
    for (const p of this.people) p.place(p.home.x, p.home.z, p.home.face);
    this.shouts = [];
  }

  // The city: people farther than `far` from her, calm and out of sight
  // (sees(x, z) from main.js: in the camera's frustum with clear sight) go
  // to a street point 60 to 110 m from her, out of sight, as a group
  // (a chat ring or walkers with their leader). At most one group per call.
  recycle(hx, hz, sees, far = 160) {
    if (!this.city || !this.people.length) return 0;
    const units = new Map();
    for (const p of this.people) {
      const key = p.groupId || ('p' + p.id);
      (units.get(key) || units.set(key, []).get(key)).push(p);
    }
    const nav = this.nav, rng = this.rng;
    for (const members of units.values()) {
      const gone = members.every((p) => p.calm && !p.inside && dist2(p.pos.x, p.pos.z, hx, hz) > far && !(sees && sees(p.pos.x, p.pos.z)));
      if (!gone) continue;
      const cands = this.waypoints.filter((w) => { const d = dist2(w.x, w.z, hx, hz); return d > 60 && d < 110 && nav.index(w.x, w.z) >= 0; });
      for (let tries = 0; tries < 12 && cands.length; tries++) {
        const c = cands[Math.floor(rng() * cands.length)];
        if (sees && sees(c.x, c.z)) continue;
        members.forEach((m, i) => {
          let x = c.x, z = c.z, face = rng() * Math.PI * 2;
          if (m.kind === 'chat') {
            const a = (i / members.length) * Math.PI * 2 + rng(), r = members.length > 2 ? 0.75 : 0.55;
            const s = this._free(c.x + Math.sin(a) * r, c.z - Math.cos(a) * r) || c;
            x = s.x; z = s.z; face = headingOf(c.x - x, c.z - z);
            m.ring = c;
          } else if (i) { const s = this._free(c.x + 0.7 * i, c.z) || c; x = s.x; z = s.z; }
          m.home = { x, z, face };
          m.place(x, z, face);
        });
        return members.length;
      }
    }
    return 0;
  }

  // Collision bodies for the hero and the dinosaurs: circles that push.
  bodies() { return this.people.map((p) => p.body); }

  // ---------------------------------------------------------------- update

  update(dt, ctx) {
    const t0 = performance.now();
    this.frame++;
    this._checkGen();
    this.fieldBudget = 1;
    this.forceBudget = 1;
    const cam = ctx.camera;
    if (cam) {
      cam.updateMatrixWorld();
      this._m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._m);
    }
    const ear = ctx.listener || (ctx.hero ? ctx.hero.pos : cam ? cam.position : { x: 0, z: 0 });
    // threats visible to everyone this frame
    const dinos = (ctx.dinos || []).filter((d) => !d.dead);
    this.threats = dinos;
    this.heard = ctx.heard || [];
    let steppers = [];
    const st = this.stats;
    st.animated = st.cheap = st.frozen = 0;
    for (const p of this.people) p.think(dt, ctx);
    for (const p of this.people) p.steer(dt);
    this._separate(dt, ctx);
    for (const p of this.people) {
      p.move(dt, ctx);
      // level of detail for the skeleton
      const dx = p.pos.x - (cam ? cam.position.x : ear.x), dz = p.pos.z - (cam ? cam.position.z : ear.z);
      const d = Math.hypot(dx, dz);
      let inView = true;
      if (cam) { this._sphere.center.set(p.pos.x, 0.9 * p.scale, p.pos.z); this._sphere.radius = 2.0; inView = this._frustum.intersectsSphere(this._sphere); }   // margin: a turning camera finds them posed
      p.model.visible = d < VISIBLE_FAR;
      // Someone right at the lens filled half the picture (the Resident
      // Evil 4 camera is 2.6 m behind her, docs/re4-kamera.md): a person
      // whose body is within 0.6 m of the camera is not drawn.
      if (cam && Math.hypot(p.pos.x - cam.position.x, p.pos.z - cam.position.z) < 0.6 + p.radius) p.model.visible = false;
      let mode = 0;
      if (p.model.visible && inView) mode = d < ANIM_NEAR ? 1 : 2;
      if (mode === 1) { p.animate(p.pendingDt + dt); p.pendingDt = 0; st.animated++; }
      else if (mode === 2) {
        p.pendingDt += dt;
        if ((this.frame + p.slot) % 4 === 0) { p.animate(p.pendingDt); p.pendingDt = 0; }
        st.cheap++;
      } else { p.pendingDt = Math.min(p.pendingDt + dt, 0.5); p.animSkip(dt); st.frozen++; }
      if (mode === 1 && p.stepNow) {
        const de = dist2(p.pos.x, p.pos.z, ear.x, ear.z);
        if (de < STEP_NEAR) steppers.push({ p, de });
      }
      p.stepNow = false;
    }
    // footsteps: the three nearest, quietly (the hero's steps at low gain)
    if (ctx.sound) {
      steppers.sort((a, b) => a.de - b.de);
      for (const s of steppers.slice(0, 3)) {
        const run = s.p.gait === 'jog' || s.p.gait === 'sprint';
        ctx.sound.play(run ? 'step_hero_sprint' : 'step_hero_jog', { x: s.p.pos.x, y: 0, z: s.p.pos.z },
          { gain: (run ? 0.45 : 0.22) * (0.7 + 0.3 * s.p.scale), rate: s.p.kind === 'child' ? 1.12 : 0.92 });
      }
      this._murmur(ctx, ear);
    }
    // an idle frame computes one missing waypoint field
    // (in the city only the waypoints within 40 m of the listener, and only
    // while the cache has room: a field there is 3.3 MB and 5 ms)
    if (this.fieldBudget > 0 && this.frame % 3 === 0 && (!this.city || this.fields.size < 8)) {
      const w = this.waypoints.find((o) => (!this.city || dist2(o.x, o.z, ear.x, ear.z) < 40) && nav0(this.nav, o) >= 0 && !this.fields.has(nav0(this.nav, o)));
      if (w) this._field(w.x, w.z);
    }
    // the pending island field goes on whether anyone asked this frame or not
    if (this._fj) this._stepJob();
    st.ms = performance.now() - t0;
  }

  // People keep out of each other, of the hero and of dinosaur bodies. The
  // hero and the dinosaurs win: people step aside, never the other way.
  _separate(dt, ctx) {
    const P = this.people;
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      for (let j = i + 1; j < P.length; j++) {
        const b = P[j];
        const dx = b.next.x - a.next.x, dz = b.next.z - a.next.z;
        const min = a.radius + b.radius + 0.06;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 1e-3;
        const push = (min - d) * 0.5;
        const ux = d2 > 1e-8 ? dx / d : 1, uz = d2 > 1e-8 ? dz / d : 0;
        a.next.x -= ux * push; a.next.z -= uz * push;
        b.next.x += ux * push; b.next.z += uz * push;
      }
      const h = ctx.hero;
      if (h && !h.dead) {
        const dx = a.next.x - h.pos.x, dz = a.next.z - h.pos.z;
        const min = a.radius + (h.radius || 0.35) + 0.05;
        const d = Math.hypot(dx, dz);
        if (d < min) {
          const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0;
          a.next.x = h.pos.x + ux * min; a.next.z = h.pos.z + uz * min;
        }
      }
      // A dead body is not solid, as for the hero and the other dinosaurs:
      // a corpse never goes away now, and one across a shop's doorway kept
      // the people inside for the rest of the game.
      for (const dn of ctx.dinos || []) {
        if (!dn.bodyPush || dn.dead) continue;
        const q = dn.bodyPush(dn.pos.x, dn.pos.z, a.next.x, a.next.z, a.radius);
        if (q) { a.next.x += q.x; a.next.z += q.z; }
      }
    }
  }

  // A murmur loop at each chat ring while its people stand and talk and the
  // listener is near; stopped when they run or the listener walks away.
  _murmur(ctx, ear) {
    const rings = new Map();
    for (const p of this.people) if (p.ring) {
      const r = rings.get(p.groupId) || { x: p.ring.x, z: p.ring.z, n: 0 };
      if (p.state === 'chat') r.n++;
      rings.set(p.groupId, r);
    }
    for (const [g, r] of rings) {
      const d = dist2(r.x, r.z, ear.x, ear.z);
      let h = this.loops.get(g);
      const want = r.n >= 2 && d < 28;
      if (want && (!h || h.dead)) { h = ctx.sound.loop('people_murmur', { x: r.x, y: 1.5, z: r.z }, { gain: 0 }); this.loops.set(g, h); h.g = 0; }
      if (!h) continue;
      h.g = damp(h.g || 0, want ? Math.min(1, r.n / 3) : 0, 2.5, 1 / 60);
      h.setGain(h.g);
      if (!want && h.g < 0.02) { h.stop(); this.loops.delete(g); }
    }
  }

  // A scream or gasp: at most three starts per second for the whole crowd,
  // staggered so a group that sees the same animal does not shout in unison.
  shout(p, t, sound) {
    if (!sound) return;
    this.shouts = (this.shouts || []).filter((s) => t - s < 1.0);
    if (this.shouts.length >= 3) return;
    const delay = 0.05 + 0.18 * this.shouts.length + this.rng() * 0.12;
    this.shouts.push(t);
    const scream = p.kind === 'child' || this.rng() < 0.6;
    const name = !scream ? 'people_gasp' : p.kind === 'child' ? 'people_scream_child' : p.sex === 'f' ? 'people_scream_woman' : 'people_scream_man';
    sound.play(name, { x: p.pos.x, y: 1.6 * p.scale, z: p.pos.z }, { gain: p.kind === 'elderly' ? 0.8 : 1, delay });
    p.lastShout = { t, name };
  }

  state() {
    const r2 = (x) => Math.round(x * 100) / 100;
    return {
      n: this.people.length, fields: this.fields.size, ms: r2(this.stats.ms), animated: this.stats.animated, cheap: this.stats.cheap, frozen: this.stats.frozen,
      people: this.people.map((p) => ({ id: p.id, v: p.variant.id, kind: p.kind, state: p.state, x: r2(p.pos.x), z: r2(p.pos.z), speed: r2(p.speed), gait: p.gait, clip: p.dominant, ts: r2(p.ts), scale: r2(p.scale), inside: !!p.inside })),
    };
  }

  dispose(keepGroup = false) {
    for (const p of this.people) { this.group.remove(p.model); p.dispose(); }
    this.people = [];
    for (const h of this.loops.values()) h.stop();
    this.loops.clear();
    if (!keepGroup) { this.scene.remove(this.group); this.fields.clear(); }
  }
}

// ---------------------------------------------------------------- person

let nextId = 1;

class Person {
  constructor(crowd, variant, plan, rng) {
    this.id = nextId++;
    this.crowd = crowd;
    this.variant = variant;
    this.rng = rng;
    this.slot = this.id % 4;
    this.kind = variant.role === 'child' ? 'child' : variant.role === 'elderly' ? 'elderly' : plan.kind;
    this.role = variant.role;
    this.lead = !!plan.lead;
    this.sex = variant.sex;
    this.kit = crowd.kits[this.sex];
    const base = variant.scale || 1;
    this.scale = base * (this.kind === 'child' ? 0.95 + rng() * 0.1 : this.sex === 'f' ? 0.9 + rng() * 0.07 : 0.92 + rng() * 0.08);
    this.radius = R_BODY * Math.max(0.75, this.scale);
    this.walkSpeed = this.kind === 'elderly' ? 0.85 + rng() * 0.15 : this.kind === 'child' ? 1.0 + rng() * 0.15 : 1.1 + rng() * 0.3;
    this.fleeSpeed = this.kind === 'elderly' ? 1.7 + rng() * 0.25 : this.kind === 'child' ? 3.9 + rng() * 0.4 : 4.4 + rng() * 0.8;
    this.walkClip = variant.walk === 'walk_formal' ? 'walk_formal' : 'walk';
    this.model = skClone(variant.gltf.scene);
    this.model.scale.setScalar(this.scale);
    this.model.name = 'person_' + variant.id + '_' + this.id;
    this.model.userData.restHidden = true;   // (terrain.js worldMatrices: hidden beyond VISIBLE_FAR, its bones then rest)
    rideAs(this.model);                      // on the hills a person rides as one piece above the knees (terrain.js)
    this.spine = this.model.getObjectByName('spine_02');
    this.hunch = variant.hunch ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), variant.hunch) : null;
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    this.w = {};
    for (const n of CLIP_NAMES) {
      const c = this.kit.clips[n];
      if (!c) continue;
      const a = this.mixer.clipAction(c);
      if (n === 'startle') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      a.setEffectiveWeight(0);
      this.actions[n] = a;
      this.w[n] = 0;
    }
    // bind every clip once, so that the first run or crouch in a panic does not
    // build property bindings for a dozen people in the same frame
    for (const a of Object.values(this.actions)) a.play();
    this.mixer.update(0);
    for (const a of Object.values(this.actions)) a.stop();
    this.pos = new THREE.Vector3();
    this.next = { x: 0, z: 0 };
    this.vel = { x: 0, z: 0 };
    const self = this;
    this.body = {
      pos: this.pos, dead: false, get radius() { return self.radius; },
      // Push a circle of radius r at (x, z) out of this person at (px, pz).
      bodyPush(px, pz, x, z, r) {
        const dx = x - px, dz = z - pz, min = self.radius + r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) return null;
        const d = Math.sqrt(d2);
        if (d < 1e-4) return { x: min, z: 0 };
        return { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
      },
    };
  }

  place(x, z, heading) {
    this.pos.set(x, 0, z);
    this.next.x = x; this.next.z = z;
    this.vel.x = this.vel.z = 0;
    this.heading = heading;
    this.speed = 0;
    this.goal = null;
    this._asked = null;
    this.field = null;
    this.steerAt = 0;
    this.steerPt = null;
    this.state = this.kind === 'shopkeeper' ? 'keep' : this.kind === 'chat' ? 'chat' : 'pause';
    this.until = (this.crowd.rng() * 4);
    this.clock = 0;
    this.alarmT = -99;
    this.threat = null;
    this.calmAt = 0;
    this.inside = null;
    this._fleePick = null;     // (a pick from before Try again / Play again)
    this.gait = 'idle';
    this.dominant = 'idle';
    this.ts = 1;
    this.pendingDt = 0;
    this.prevPhase = 0;
    this.stepNow = false;
    this.talkSwap = 2 + this.crowd.rng() * 3;
    this.lastShout = null;
    this.stuckT = 0;
    for (const n in this.w) { this.w[n] = 0; this.actions[n].stop(); this.actions[n].setEffectiveWeight(0); }
    this.want = this.state === 'chat' ? (this.crowd.rng() < 0.5 ? 'talk' : 'idle') : 'idle';
    this._setClip(this.want, true);
    this.model.position.copy(this.pos);
    this.model.rotation.set(0, yawOfHeading(this.heading), 0);
    this.animate(1e-3);          // posed from the start, never in the bind pose
  }

  get calm() { return this.state !== 'startle' && this.state !== 'flee' && this.state !== 'cower' && this.state !== 'hide'; }

  // ---------------------------------------------------------------- AI

  think(dt, ctx) {
    const t = ctx.t, C = this.crowd, rng = this.rng;
    this.clock += dt;
    // threats, checked every 0.15 s (staggered)
    if (((C.frame + this.slot) & 3) === 0 || !this.calm) this._sense(t, ctx);
    switch (this.state) {
      case 'startle':
        this.desired = 0;
        if (t >= this.until) this._startFlee(t, ctx);
        break;
      case 'flee': {
        this.desired = this.fleeSpeed;
        const g = this.goal;
        if (!g) { this._startFlee(t, ctx); break; }
        if (dist2(this.pos.x, this.pos.z, g.x, g.z) < 0.9) {
          if (g.door && !this.inside) { this.inside = g.it; this.goal = { x: g.inside.x, z: g.inside.z }; this.field = C._field(g.inside.x, g.inside.z, true); this.steerPt = null; break; }
          this.state = this.inside ? 'hide' : 'cower';
          this.goal = null;
          this.desired = 0;
        }
        break;
      }
      case 'cower':
      case 'hide':
        this.desired = 0;
        if (this.threat) this.faceTo = headingOf(this.threat.x - this.pos.x, this.threat.z - this.pos.z) + Math.PI;   // back to it
        if (t - this.alarmT > (this.loud ? CALM_AFTER : CALM_QUIET)) { this.state = 'return'; this.inside = null; this._goHome(); }
        break;
      case 'return':
        this.desired = this.walkSpeed;
        if (!this.goal || dist2(this.pos.x, this.pos.z, this.goal.x, this.goal.z) < 0.6) {
          this.state = this.kind === 'shopkeeper' ? 'keep' : this.kind === 'chat' ? 'chat' : 'pause';
          this.until = t + 1 + rng() * 2;
          this.goal = null;
          this.faceTo = this.home.face;
        }
        break;
      case 'keep':
      case 'chat': {
        this.desired = 0;
        const h = this.home;
        if (dist2(this.pos.x, this.pos.z, h.x, h.z) > 1.2) { this.state = 'return'; this._goHome(); break; }
        this.faceTo = this.ring ? headingOf(this.ring.x - this.pos.x, this.ring.z - this.pos.z) : h.face;
        if (this.state === 'keep' && t > this.until) { this.faceTo = h.face + (rng() - 0.5) * 1.2; this.until = t + 3 + rng() * 6; }
        this.talkSwap -= dt;
        if (this.talkSwap < 0) { this.talkSwap = 2.5 + rng() * 4; this.want = this.state === 'chat' && rng() < 0.6 ? 'talk' : 'idle'; }
        break;
      }
      case 'pause':
        this.desired = 0;
        if (this.leader) { this._follow(t); break; }
        if (t >= this.until) this._newGoal(t);
        break;
      case 'shop':
        this.desired = 0;
        this.faceTo = this.goal ? this.goal.face : this.faceTo;
        if (t >= this.until) { this.state = 'pause'; this.until = t; }
        break;
      case 'walk': {
        this.desired = this.walkSpeed;
        if (this.leader) { this._follow(t); break; }
        const g = this.goal;
        if (!g || dist2(this.pos.x, this.pos.z, g.x, g.z) < 0.7) {
          if (g && g.face != null) { this.state = 'shop'; this.until = t + 4 + rng() * 8; this.goal = g; }
          else { this.state = 'pause'; this.until = t + (this.mates ? 3 + rng() * 5 : 0.5 + rng() * 3); }
          if (this.mates) for (const m of this.mates) if (m.leader === this) m.talkSwap = 0;
        }
        break;
      }
    }
    if (this.want == null) this.want = 'idle';
  }

  // Line of sight to a live dinosaur within 8 or 18 m, a roar (a chasing
  // dinosaur) within 25 m, a shot within 25 m, or a running neighbour.
  _sense(t, ctx) {
    const C = this.crowd, nav = C.nav;
    let best = null, bd = Infinity, loud = false;
    for (const d of C.threats) {
      const dd = dist2(this.pos.x, this.pos.z, d.pos.x, d.pos.z);
      const hunting = d.state === 'chase' || d.state === 'windup' || d.state === 'charge';
      const roaring = hunting && dd < HEAR_ROAR;
      // A wandering animal is only noticed close by (8 m), or within 12 m
      // when it walks toward them (within 50 deg), and they come out again
      // 6 s after (15 s after a hunt, a roar or a shot): with five
      // dinosaurs on a short stretch one was nearly always within 18 m,
      // and the street showed people running or no one instead of strolling.
      let see = SEE_NEAR;
      if (hunting) see = SEE;
      else if (d.heading != null && dd < SEE_TOWARD) {
        const fx = Math.sin(d.heading), fz = -Math.cos(d.heading);
        if (((this.pos.x - d.pos.x) * fx + (this.pos.z - d.pos.z) * fz) > dd * Math.cos(50 * Math.PI / 180)) see = SEE_TOWARD;
      }
      if ((dd < see && nav.los(this.pos.x, this.pos.z, d.pos.x, d.pos.z)) || roaring) {
        if (dd < bd) { bd = dd; best = { x: d.pos.x, z: d.pos.z }; loud = hunting; }
      }
    }
    // Shots do not frighten them (Kim 2026-10-29: "människorna ska inte bli
    // rädda när man skjuter"): only a dinosaur seen or heard roaring does.
    // A runner sets the others off only when a hunt or a roar sent
    // them running: a quiet sighting of a wandering animal stays with the
    // one who saw it (it spread in chains along the street).
    if (!best && this.calm) for (const o of C.people) {
      if (o === this || o.state !== 'flee' || !o.threat || !o.loud || t - o.alarmT > 4) continue;
      if (dist2(this.pos.x, this.pos.z, o.pos.x, o.pos.z) < CONTAGION && nav.los(this.pos.x, this.pos.z, o.pos.x, o.pos.z)) { best = o.threat; loud = true; break; }
    }
    if (!best) return;
    const wasCalm = this.calm;
    this.threat = best;
    this.alarmT = t;
    this.loud = wasCalm ? loud : this.loud || loud;
    if (wasCalm) {
      this.state = 'startle';
      this.until = t + 0.35 + this.rng() * 0.35;
      this.goal = null;
      this.faceTo = headingOf(best.x - this.pos.x, best.z - this.pos.z);
      this.startleT = t;
      if (this.actions.startle) this.actions.startle.reset();
      C.shout(this, t, ctx.sound);
    } else if ((this.state === 'cower' || this.state === 'hide') && !this.inside && bd < 8) {
      this._startFlee(t, ctx);    // it came close: run on
    } else if (this.state === 'flee' && this.goal && dist2(this.goal.x, this.goal.z, best.x, best.z) < 10 && !this.goal.door && !this.inside) {
      // The refuge is near the threat now: pick another. Not once through a
      // door: the room is behind the wall, and a raptor within 10 m of it
      // sent them back to the same door, in and out, every few frames
      // (bildrutor 2026-10-30, a raptor hunting her 8 m from the door).
      this._startFlee(t, ctx);
    }
  }

  // Run to the nearest door away from the threat, or to the street point
  // farthest from it (and not past it).
  _startFlee(t, ctx) {
    const C = this.crowd, th = this.threat || { x: this.pos.x + 1, z: this.pos.z };
    const ax = th.x - this.pos.x, az = th.z - this.pos.z, al = Math.hypot(ax, az) || 1;
    let best = null, bs = -Infinity;
    // While the field toward the chosen refuge is still being made, keep
    // the choice (the street points are drawn with a random term, and a new
    // draw every retry asked for a new field every time).
    let held = this._fleePick && t - this._fleePick.t < 2 ? this._fleePick : null;
    // (and only while it still passes the tests a new pick must pass,
    // against where the threat is now: it moves in those 2 s)
    if (held) {
      const b = held.best, dx = b.x - this.pos.x, dz = b.z - this.pos.z, dl = Math.hypot(dx, dz);
      const through = dl > 2 && (dx * ax + dz * az) / (dl * al + 1e-6) > (b.door ? 0.3 : 0.2);
      if (through || dist2(b.x, b.z, th.x, th.z) < (b.door ? 4 : 16)) held = null;
    }
    if (held) best = held.best;
    if (!best) for (const it of C._interiors()) {
      const dx = it.door.x - this.pos.x, dz = it.door.z - this.pos.z, dl = Math.hypot(dx, dz);
      if (dl > 25) continue;
      if ((dx * ax + dz * az) / (dl * al + 1e-6) > 0.3 && dl > 2) continue;     // through the dinosaur
      if (dist2(it.door.x, it.door.z, th.x, th.z) < 4) continue;
      // a house holds a few people; the rest run on
      const full = C.people.filter((o) => o !== this && (o.inside === it.it || (o.goal && o.goal.it === it.it))).length >= 5;
      if (full) continue;
      const s = 40 - dl;
      if (s > bs) { bs = s; best = { x: it.door.x, z: it.door.z, door: true, inside: it.inside, it: it.it }; }
    }
    if (!best) {
      for (const w of C.waypoints) {
        const dx = w.x - this.pos.x, dz = w.z - this.pos.z, dl = Math.hypot(dx, dz);
        if (dl < 6 || dl > 45) continue;
        const away = dist2(w.x, w.z, th.x, th.z);
        if (away < 16) continue;
        if ((dx * ax + dz * az) / (dl * al + 1e-6) > 0.2) continue;
        const s = away - 0.35 * dl + this.rng() * 4 + (C._cached(w.x, w.z) ? 6 : 0);
        if (s > bs) { bs = s; best = { x: w.x, z: w.z }; }
      }
    }
    if (!best) {
      // nothing sensible: run straight away, as far as the grid allows
      const ux = -ax / al, uz = -az / al;
      let x = this.pos.x, z = this.pos.z;
      for (let s = 0; s < 40; s++) { const nx = x + ux * 0.5, nz = z + uz * 0.5; if (!C.nav.ok(nx, nz, BIT)) break; x = nx; z = nz; }
      best = { x, z };
    }
    const f = C._field(best.x, best.z, true);
    if (!f) { this._fleePick = held || { t, best }; this.state = 'startle'; this.until = t + 0.05; return; }     // no field this frame: next frame
    this._fleePick = null;
    this.state = 'flee';
    this.goal = best;
    this.inside = null;
    this.field = f;
    this.steerAt = 0;
  }

  _goHome() {
    // On the island a home can be far off (recycle() moves people along
    // with her): the window's distance field reaches some 130 m of path, so
    // beyond 60 m the nearest street point 8 to 40 m away becomes home.
    const C = this.crowd;
    if (C.city && dist2(this.home.x, this.home.z, this.pos.x, this.pos.z) > 60) {
      const near = C.waypoints.filter((w) => { const d = dist2(w.x, w.z, this.pos.x, this.pos.z); return d > 8 && d < 40 && C.nav.index(w.x, w.z) >= 0; });
      if (near.length) {
        near.sort((a, b) => dist2(a.x, a.z, this.home.x, this.home.z) - dist2(b.x, b.z, this.home.x, this.home.z));
        const w = near[0];
        this.home = { x: w.x, z: w.z, face: this.home.face };
      }
    }
    const h = this.home;
    this.goal = { x: h.x, z: h.z };
    this.field = this.crowd._field(h.x, h.z);
    this.steerAt = 0;
  }

  _newGoal(t) {
    const C = this.crowd, rng = this.rng;
    // The goal whose field was not there yet is asked for again, not drawn anew. On the island a field
    // takes a few frames (CityNav.fieldJob, one at a time): with a new draw at every try the field that
    // came was for a goal nobody wanted any more, and the next one was started for the next draw. Measured
    // 2026-12-12 at Stortorget with 36 people: 83 fields in 10 s, nearly all of them thrown away, 8 % of
    // the frame throttled 4x (fieldStep). After ASK_TRIES tries (a goal outside the nav window never
    // gets a field) a new goal is drawn as before.
    let g = this._asked || null;
    this._asked = null;
    if (g && dist2(g.x, g.z, this.pos.x, this.pos.z) > 40) g = null;   // (it fled or was moved since it asked)
    if (!g && rng() < 0.35 && !this.mates) {
      // window-shopping at a shop front within 25 m
      const near = C.fronts.filter((f) => f.shop && dist2(f.x, f.z, this.pos.x, this.pos.z) < 25 && dist2(f.x, f.z, this.pos.x, this.pos.z) > 2);
      if (near.length) { const f = near[Math.floor(rng() * near.length)]; g = { x: f.x, z: f.z, face: f.face }; }
    }
    if (!g) {
      const near = C.waypoints.filter((w) => { const d = dist2(w.x, w.z, this.pos.x, this.pos.z); return d > 8 && d < 40; });
      const src = near.length ? near : C.waypoints;
      const w = src[Math.floor(rng() * src.length)];
      g = { x: w.x, z: w.z };
    }
    const f = C._field(g.x, g.z);
    if (!f) {      // no field yet (one is made at a time): the same goal again next try
      g.tries = (g.tries || 0) + 1;
      if (g.tries < ASK_TRIES) this._asked = g;
      this.until = t + 0.1;
      return;
    }
    this.goal = g;
    this.field = f;
    this.state = 'walk';
    this.steerAt = 0;
  }

  // Followers walk beside their leader and stop with it, facing it.
  _follow(t) {
    const L = this.leader;
    if (!L.calm) { this.state = 'pause'; return; }
    const side = (this.id % 2 ? 1 : -1) * 0.75;
    const rx = Math.cos(L.heading), rz = Math.sin(L.heading);
    const tx = L.pos.x + rx * side - Math.sin(L.heading) * 0.15, tz = L.pos.z + rz * side + Math.cos(L.heading) * 0.15;
    const d = dist2(this.pos.x, this.pos.z, tx, tz);
    if (L.state === 'walk' || d > 1.6) {
      this.state = 'walk';
      this.followPt = this.crowd.nav.gridLos(this.pos.x, this.pos.z, tx, tz, BIT) ? P2(tx, tz) : P2(L.pos.x, L.pos.z);
      this.desired = clamp(L.speed + (d - 0.3) * 0.8, 0, this.kind === 'child' ? 2.0 : 1.8);
    } else {
      this.state = 'pause';
      this.followPt = null;
      this.desired = 0;
      this.faceTo = headingOf(L.pos.x - this.pos.x, L.pos.z - this.pos.z);
      this.talkSwap -= 1 / 60;
      if (this.talkSwap < 0) { this.talkSwap = 2.5 + this.rng() * 4; this.want = this.rng() < 0.55 ? 'talk' : 'idle'; L.want = this.want === 'talk' ? 'idle' : 'talk'; }
    }
  }

  // ---------------------------------------------------------------- motion

  // Desired velocity toward the steering point; the intended position goes
  // to `next`, which the crowd separates from others before move() resolves
  // the walls.
  steer(dt) {
    const C = this.crowd, nav = C.nav;
    // steering point
    let tx = null, tz = null;
    if (this.followPt && this.state === 'walk') { tx = this.followPt.x; tz = this.followPt.z; }
    else if (this.goal && (this.state === 'walk' || this.state === 'flee' || this.state === 'return')) {
      this.steerAt -= dt;
      if (!this.field) this.field = C._field(this.goal.x, this.goal.z);
      if (this.field && (this.steerAt <= 0 || !this.steerPt)) {
        this.steerAt = 0.25;
        const s = nav.steer(this.field, BIT, this.pos.x, this.pos.z, 16);
        this.steerPt = s;
        if (s && s.d <= 2) this.steerPt = { x: this.goal.x, z: this.goal.z };
      }
      if (this.steerPt) { tx = this.steerPt.x; tz = this.steerPt.z; }
    }
    let vx = 0, vz = 0;
    const want = this.desired || 0;
    if (tx != null) {
      let dx = tx - this.pos.x, dz = tz - this.pos.z;
      const l = Math.hypot(dx, dz);
      if (l > 0.05) {
        dx /= l; dz /= l;
        // slow down behind someone walking the same way, sidestep to the right
        for (const o of C.people) {
          if (o === this) continue;
          const ox = o.pos.x - this.pos.x, oz = o.pos.z - this.pos.z;
          const ahead = ox * dx + oz * dz;
          if (ahead <= 0 || ahead > 1.6) continue;
          const lat = -ox * dz + oz * dx;
          if (Math.abs(lat) > this.radius + o.radius + 0.15) continue;
          const sgn = lat >= 0 ? -1 : 1;
          dx += -dz * sgn * 0.6; dz += dx * sgn * 0.6;
          const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
          break;
        }
        // room for the things in the street in good time (obstacles.js): a calm walker bends
        // away from a box nearer than ROOM, the more the nearer, and keeps its pace
        const T = nav.things;
        if (T && this.state !== 'flee' && T.avoid(this.pos.x, this.pos.z, this.radius + ROOM, _room)) {
          // only the part across its way: it should go round, not slow down or back off
          // (not by its goal: a shop front or a place by a stand is where it is going)
          const gd = this.goal ? dist2(this.pos.x, this.pos.z, this.goal.x, this.goal.z) : l;
          const px = -dz, pz = dx, side = clamp((_room.x * px + _room.z * pz) * ROOM_GAIN, -ROOM_MAX, ROOM_MAX) * clamp((gd - ROOM_GOAL) / ROOM_GOAL, 0, 1);
          // (only where there is room that way: between a stand and a wall it keeps its line)
          let bx = dx + px * side, bz = dz + pz * side;
          const n = Math.hypot(bx, bz) || 1; bx /= n; bz /= n;
          if (nav.ok(this.pos.x + bx * ROOM_AHEAD, this.pos.z + bz * ROOM_AHEAD, BIT) && nav.ok(this.pos.x + bx * ROOM_AHEAD * 0.5 + px * Math.sign(side) * 0.3, this.pos.z + bz * ROOM_AHEAD * 0.5 + pz * Math.sign(side) * 0.3, BIT)) { dx = bx; dz = bz; }
        }
        const sp = this.state === 'flee' ? want : Math.min(want, l * 1.5 + 0.2);
        vx = dx * sp; vz = dz * sp;
      }
    }
    // a step aside for her bicycle (bike.js sets it each frame she comes at this one)
    if (this.aside) { vx += this.aside.x; vz += this.aside.z; this.aside = null; }
    const acc = this.state === 'flee' ? 6 : 4;
    this.vel.x = damp(this.vel.x, vx, acc, dt);
    this.vel.z = damp(this.vel.z, vz, acc, dt);
    this.next.x = this.pos.x + this.vel.x * dt;
    this.next.z = this.pos.z + this.vel.z * dt;
  }

  move(dt, ctx) {
    const nav = this.crowd.nav;
    const want = this.desired || 0;
    const ox = this.pos.x, oz = this.pos.z;
    const p = { x: this.next.x, z: this.next.z };
    nav.collide(p, this.radius);
    solid(nav, p, this.radius, ox, oz);   // the things in the street (obstacles.js)
    if (!standOk(nav, p.x, p.z)) {
      if (standOk(nav, p.x, oz)) p.z = oz;
      else if (standOk(nav, ox, p.z)) p.x = ox;
      // (off the cells already, a thing put down where it stood: it walks out, as she does in hero.js)
      else if (standOk(nav, ox, oz)) { p.x = ox; p.z = oz; }
    }
    this.pos.x = p.x; this.pos.z = p.z;
    this.next.x = p.x; this.next.z = p.z;
    const moved = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-4);
    this.speed = damp(this.speed, moved, 12, dt);
    // stuck while trying to move: re-plan
    if (want > 0.3 && moved < 0.15 * want) { this.stuckT += dt; if (this.stuckT > 1.2) { this.stuckT = 0; this.steerAt = 0; if (this.state === 'walk' && !this.leader) { this.state = 'pause'; this.until = 0; } } }
    else this.stuckT = 0;
    // heading follows the motion, or turns to what it faces
    // the body faces where it actually goes (sliding along a wall included), so the legs match the motion
    const mx = p.x - ox, mz = p.z - oz;
    if (this.speed > 0.25 && mx * mx + mz * mz > 1e-8) this.heading = dampAngle(this.heading, headingOf(mx, mz), this.state === 'flee' ? 10 : 6, dt);
    else if (this.faceTo != null) this.heading = dampAngle(this.heading, this.faceTo, 3, dt);
    this.model.position.copy(this.pos);
    this.model.rotation.set(0, yawOfHeading(this.heading), 0);
    // which clip
    let clip;
    if (this.state === 'startle') clip = 'startle';
    else if (this.state === 'cower' || this.state === 'hide') clip = 'crouch';
    else if (this.speed > 0.3 || want > 0.3) {
      // A flight starts walking and runs once the speed is past what the walk
      // clip can show (timeScale 1.9 at this person's size: about 1.4 m/s for
      // a child, 2.0 to 2.6 m/s for a grown-up); the jog clip at timeScale
      // 0.15 to 0.6 was a slow hop on the spot. Once running, the flight
      // decides, not the speed: a dodge that slows it under `top` does not
      // flick back to the walk (only a near stop does, under 1.2 m/s or half
      // of `top`). docs/studs.md
      if (this.state === 'flee' && this.kind !== 'elderly') {
        const top = Math.min(2.6, 1.9 * (this.kit.ground[this.walkClip] || 1.1) * this.scale);
        if (!this.running) this.running = this.speed > top;
        else if (this.speed < Math.min(1.2, 0.5 * top)) this.running = false;
        clip = this.speed > 6.5 ? 'sprint' : this.running ? 'jog' : this.walkClip;
      } else { this.running = false; clip = this.walkClip; }
    } else clip = this.state === 'chat' || this.state === 'pause' || this.state === 'keep' || this.state === 'lineup' ? this.want || 'idle' : 'idle';
    this._setClip(clip);
  }

  _setClip(name, snap = false) {
    if (!this.actions[name]) name = 'idle';
    if (this.target === name && !snap) return;
    this.target = name;
    const a = this.actions[name];
    if (!a.isRunning() || this.w[name] < 0.01) {
      a.reset();
      if (name !== 'startle') a.time = this.rng() * a.getClip().duration;
      a.play();
    }
    if (snap) for (const n in this.w) this.w[n] = n === name ? 1 : 0;
  }

  // Blend weights and timeScale from the actual ground speed, then the mixer.
  animate(dt) {
    if (dt <= 0) return;
    const K = this.kit;
    const rate = this.target === 'startle' ? 18 : this.target === 'crouch' ? 6 : 8;
    let top = 0;
    for (const n in this.w) {
      const a = this.actions[n];
      this.w[n] = damp(this.w[n], n === this.target ? 1 : 0, rate, dt);
      if (this.w[n] < 0.005 && n !== this.target) { this.w[n] = 0; if (a.isRunning()) a.stop(); continue; }
      a.setEffectiveWeight(this.w[n]);
      if (K.ground[n]) {
        a.timeScale = clamp(this.speed / (K.ground[n] * this.scale), 0.15, 2.2);
        if (n === this.target) this.ts = a.timeScale;
      } else a.timeScale = n === 'startle' ? 1 : 1;
      if (this.w[n] > top) { top = this.w[n]; this.dominant = n; }
    }
    this.mixer.update(dt);
    if (this.hunch && this.spine && this.target !== 'crouch') this.spine.quaternion.multiply(this.hunch);
    // foot contacts for step sounds
    const g = this.target;
    if (K.contacts[g] && this.w[g] > 0.5) {
      const a = this.actions[g], dur = a.getClip().duration;
      const ph = (a.time % dur) / dur;
      if (this.gait === g && crossed(K.contacts[g], this.prevPhase, ph)) this.stepNow = true;
      this.prevPhase = ph;
      this.gait = g;
    } else this.gait = g;
  }

  // Out of view: keep the clip phase and weights moving without posing.
  animSkip(dt) {
    for (const n in this.w) {
      this.w[n] = n === this.target ? 1 : 0;
      const a = this.actions[n];
      if (this.w[n] === 0 && a.isRunning()) a.stop();
      a.setEffectiveWeight(this.w[n]);
    }
    this.dominant = this.target;
    this.gait = this.target;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
  }
}
