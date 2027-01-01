// The whole of Gamla stan (Stadsholmen), streamed in 64 m tiles: ?stad=hela
// (docs/stan-stromning.md). Same API as the slice's Level (level.js), which
// it extends: walls, nav, interiors, interiorAt, setInside, update,
// isCutAway, setFacade, lighting, sunDir, star spots and spawns in data.
//
// Files (web/public/assets/city/, built by tools/slice/build_city.py,
// blender/city_build.py, tools/slice/build_city_tiles.py and
// tools/slice/build_silhouette.py):
//   city.json        the level file: walls, quay edge, walkable, nav, spawns
//                    (dino_zones, people), star spots, 100 interiors, tiles
//   nav.png          the whole island's nav grid (2824 x 3251, 0.25 m)
//   manifest.json    tiles (GLB, lightmaps with their scale), light, fog
//   tiles/<id>.glb   meshopt-compressed; node extras: lm [{lighting,
//                    variant, file}], variant, vc_scale
//   lm/<id>/*.webp   lightmaps, 8-bit sRGB: irradiance / scale
//   silhouette.glb   every house as a block with a roof, one node per tile,
//                    shown until that tile is in
//
// Streaming: tiles within LOAD_R of the focus (the hero, set with
// setFocus(x, z, cx, cz), else the camera seen in the last frame) are
// loaded nearest first, at most two at a time; tiles beyond DROP_R are
// dropped and disposed. The level drives this itself on its own
// requestAnimationFrame loop (the game does not call level.update on the
// title screen); update(dt) only fades the cutaway, as in the slice. A
// loaded tile's meshes are revealed one per frame (their buffers upload on
// first draw), after its lightmaps are decoded off the main thread
// (ImageBitmap) and uploaded one per frame, and its shaders compiled with
// compileAsync.
//
// The nav grid is a 320 m window (CityNav) over the island's grid, moved
// when the focus is 40 m from its centre: nav.gen counts the moves. Walls,
// sight lines and bullets go through a 4 m bucket grid instead of every wall.

import * as THREE from 'three';
import { getWater } from './water.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Nav, BITS, segX } from './nav.js';
import { Level, addDitherHole, glassMaterial, buildCeilings, plasterMap } from './level.js';
import { loadTerrain, loadTerrainBits, shiftTerrain, terrainIdle, refillTerrain, resetTerrain, subdivideLong, subdivideSteps, liftBounds, setFlatZone, houseFix, houseFixSteps, evenFix, WHOLE_PIECES } from './terrain.js';
import { Bitar, BITAR, bitsBase, windowBits, bitKey, BIT as BIT_M, NAV_N } from './bitar.js';
import { regionAt } from './region.js';
import { workJob, inFrame } from './budget.js';
import { RYCK, note } from './ryck.js';

export { THREE };   // for test pages that must share this three.js instance (web/tests/level.html)

export const CITY_BASE = '/assets/city/';   // Gamla stan; another area passes its own (region.js)
export const LOAD_R = 150;
export const DROP_R = 220;
const INITIAL_R = 35;          // tiles this close to the start are in before the title (4 tiles, about 14 MB)
const MAX_LOADING = 2;
const WIN = 1280;              // nav window, cells (320 m)
// m from the window's centre before it moves (40 until the integration: 38
// moves on the 1 400 m walk, each one followed by new connected areas for
// up to four walker bits in one frame; at 60 the edge is still 100 m away)
const RECENTRE = 60;
const BUCKET = 4;              // m, wall grid
const INTERIOR_R = 30;         // a tile's rooms are drawn only when the camera is this close to the tile
const REVEAL_PER_FRAME = 3;
const LEAD_REVEAL = 3;        // times as many meshes and lightmaps a frame while she rides the motorcycle or the car (setLead)
// No fog since Kim 2026-11-22 ("ta bort all dimma"): a tile streamed in or out
// farther than FADE_NEAR from the focus cross-fades with its silhouette block
// over FADE_S (level.js addDitherHole, the same Bayer pattern both ways), so
// nothing pops at 150 or 220 m. Nearer (the start, a teleport) it shows at once.
const FADE_S = 0.6;
const FADE_NEAR = 80;
const HILLS_MS = 4;   // ms of the hills' splitting per frame before the next mesh waits (terrain.js subdivideLong)
// A shown mesh's vertex buffers go to the GPU ahead of its first draw (_aheadStep) for the tiles
// within AHEAD_R of her, AHEAD_BYTES a frame; ?forladda=0 leaves them to their first draw as before.
const AHEAD_R = 110, AHEAD_BYTES = 1.5e6;
// Which meshes: those that can be drawn next, by the baked visibility (pvs.js) from the camera's cell
// and hers (all the bake shows from them, also behind the camera: a turn meets nothing new), the
// cells she reaches in LEAD seconds at her speed, the cells VIEW m ahead of her the way the camera
// looks, and the cells within RING of the camera and of her (0: none; 1 is 6 MB more over the route
// below, and covers a step sideways into any cell next to hers); a room's meshes when its rooms are on and the bake sees them,
// and all of them when the camera is within ROOMS m of the tile (she may step in). Where the bake
// does not decide, what is in view is drawn, so there every shown mesh goes up as before: off the
// baked ground (she and the camera both: the ferry, the water) in the tiles within AHEAD_R, and
// with a house cut open (at its door, in its rooms) in the tiles within OPEN m. Every shown mesh of the tiles within AHEAD_R, as it was until 2026-12-22, gave the
// GPU 133 to 135 MB of vertex buffers more after a route in Gamla stan (scripts/fart.mjs
// mem.gamla_stan): most of them meshes behind the houses, never drawn from where she went.
// ?forladda=alla is that rule; ?forkant=ring,lead,rooms,view tries others. Counted in Node over the same
// route (blender/cache/artefakter/ryck/verktyg/forladda_rakna.sh): docs/kod.md Ryckigheter.
const AHEAD = { RING: 0, LEAD: 1, VIEW: 8, ROOMS: 12, OPEN: 40 };
const AHEAD_WAIT = { key: -1, cells: null }, AHEAD_OFF = { key: -2, cells: null };
const AHEAD_MAPS = ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'];
const LABEL_LIVE_MS = 3;      // ms per frame of the island's area labels when an island is loaded during play (labelIslandLive)
const HILLS_AHEAD_MS = 2.5;   // ms per frame of a streamed tile's splitting, done before the tile is revealed (_hillsAhead)
const FIELD_MAX_STEPS = 520;   // BFS limit in nav.field: 130 m of straight steps (diagonals count one step)

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

// ---------------------------------------------------------------- textures
const bitmapLoader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const WEATHER_KIND = { plaster: 0, rustic: 0, plinth: 2, stone: 2, trim: 2 };
const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const AHEAD_ON = params.get('forladda') !== '0';
const AHEAD_ALL = params.get('forladda') === 'alla';
if (params.get('forkant')) { const [r, l, m, v] = params.get('forkant').split(',').map(Number); if (r >= 0) AHEAD.RING = r; if (l >= 0) AHEAD.LEAD = l; if (m >= 0) AHEAD.ROOMS = m; if (v >= 0) AHEAD.VIEW = v; }
// ?lador=0 leaves a streamed tile's bounding boxes to their first use, as before (_boxesAhead)
const BOXES_ON = params.get('lador') !== '0';
// The tiles' detail, ground and photo textures, uri -> Promise<Texture>: one
// map per level (CityLevel.shared), so an area's dispose() frees its own.
function sharedTexture(shared, url) {
  if (!shared.has(url)) {
    shared.set(url, bitmapLoader.loadAsync(url).then((bmp) => {
      const t = new THREE.Texture(bmp);
      t.flipY = false;
      const photo = /\/phototex\//.test(url);
      t.wrapS = t.wrapT = photo ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
      // a tile's photo atlas belongs to that tile and goes with it
      // (docs/integration-utseende.md 2: up to 41 MB each, never released)
      t.userData.shared = !/\/phototex\/7\d{6}\.webp$/.test(url);
      t.userData.url = url;
      return t;
    }).catch((e) => { console.warn('texture ' + url, e.message || e); return null; }));
  }
  return shared.get(url);
}

// A tile's photo atlas is fetched only while the photo facade is shown
// (docs/integration-utseende.md, rättningen R1): a 1 x 1 stub until then.
const PHOTO_STUB_PX = new Uint8Array([200, 190, 175, 0]);
function lazyPhoto(url) {
  const t = new THREE.DataTexture(PHOTO_STUB_PX, 1, 1);
  t.needsUpdate = true;
  t.userData.lazyUrl = url;
  t.userData.shared = true;   // never disposed by _dispose: the real atlas is handled in _applyFacade
  return t;
}

// GLTFLoader plugin: images by uri come from the shared cache (one GPU copy
// for all tiles). Named like the built-in WebP extension so it replaces it.
class SharedTexturePlugin {
  constructor(parser, base, shared) { this.parser = parser; this.name = 'EXT_texture_webp'; this.base = base; this.shared = shared; }
  loadTexture(index) {
    const json = this.parser.json;
    const td = json.textures[index];
    const src = td.extensions && td.extensions.EXT_texture_webp ? td.extensions.EXT_texture_webp.source : td.source;
    const im = json.images[src];
    if (!im || !im.uri) return null;
    const url = new URL(im.uri, location.origin + this.base).pathname;
    if (/\/phototex\/7\d{6}\.webp$/.test(url)) return Promise.resolve(lazyPhoto(url));
    return sharedTexture(this.shared, url);
  }
}

// ---------------------------------------------------------------- nav: a window over the island, walls in buckets
class CityNav extends Nav {
  constructor(level, full) {
    super({ nav: { cell: 0.25, origin: [0, 0], w: 1, h: 1, radius: level.nav.radius }, walls: [], boundary: [] }, new Uint8Array(1));
    const n = level.nav;
    this.full = full;
    this.fw = n.w; this.fh = n.h;
    this.fx0 = n.origin[0]; this.fz0 = n.origin[1];
    this.cell = n.cell;
    this.radius = n.radius || this.radius;
    this.walls = level.walls || [];
    this.boundary = level.boundary || [];
    this.solid = this.walls.concat(this.boundary);
    this.w = Math.min(WIN, this.fw);
    this.h = Math.min(WIN, this.fh);
    this.mask = new Uint8Array(this.w * this.h);
    this.gen = 0;
    this._buildBuckets();
    this._lab = {};
  }

  // Move the window so (x, z) is near its centre, per axis and only when
  // (x, z) is closer than (half the window - RECENTRE) to an edge that is not
  // the island's. Returns true when it moved.
  recentre(x, z, force = false) {
    const c = this.cell, R = RECENTRE / c;
    const col = (x - this.fx0) / c, row = (z - this.fz0) / c;
    const want = (p, size, full, cur) => Math.max(0, Math.min(full - size, Math.round(p - size / 2)));
    const near = (p, size, full, cur) => (cur > 0 && p - cur < size / 2 - R) || (cur + size < full && cur + size - p < size / 2 - R);
    let j0 = this.j0, i0 = this.i0;
    if (force || j0 === undefined || near(col, this.w, this.fw, j0)) j0 = want(col, this.w, this.fw);
    if (force || i0 === undefined || near(row, this.h, this.fh, i0)) i0 = want(row, this.h, this.fh);
    if (!force && j0 === this.j0 && i0 === this.i0) return false;
    this.j0 = j0; this.i0 = i0;
    this.x0 = this.fx0 + j0 * c;
    this.z0 = this.fz0 + i0 * c;
    for (let i = 0; i < this.h; i++) this.mask.set(this.full.subarray((i0 + i) * this.fw + j0, (i0 + i) * this.fw + j0 + this.w), i * this.w);
    this._cx = this.x0 + this.w * c / 2;
    this._cz = this.z0 + this.h * c / 2;
    this.comp = this._lazyComp();
    this.gen++;
    return true;
  }

  // Connected areas per walker bit, in the window: a copy of the island's
  // labels (labelIsland, once at load) through the window's offset, made
  // when first asked after a move. Counting them per move cost 15 to 27 ms
  // per bit and walker in a frame (performance judge 2026-10-30); the copy
  // is about 2 ms. Labels are only compared for equality and >= 0.
  _lazyComp() {
    const self = this, cache = {};
    const o = {};
    for (const b of Object.values(BITS)) Object.defineProperty(o, b, { get() { return cache[b] || (cache[b] = self._windowLabels(b)); }, enumerable: true });
    return o;
  }

  // The island's labels for every walker bit (Uint16, 0xffff = not
  // walkable; Int32 if a bit had more areas): about 70 MB for the four bits.
  labelIsland() {
    const t0 = performance.now();
    this.flab = {};
    for (const b of Object.values(BITS)) this.flab[b] = this._label(this.full, this.fw, this.fh, b, true);
    this.labelMs = Math.round(performance.now() - t0);
  }
  // The same while a game is running (the next island is built during the
  // ferry's crossing): LABEL_LIVE_MS of work after each drawn frame, less when
  // other stepped work is needed sooner (budget.js). In one
  // go it held the crossing still for 0.2 s on an M3 Max (scripts/ryck.mjs).
  async labelIslandLive() {
    const t0 = performance.now();
    const flab = {};
    let ts = performance.now();
    // (in the line of the work after the frame, budget.js: needed when the island is reached)
    const job = workJob('navets områden', LABEL_LIVE_MS, () => 5);
    try {
      for (const b of Object.values(BITS)) {
        const it = this._labelSteps(this.full, this.fw, this.fh, b, true);
        for (;;) {
          const r = it.next();
          if (r.done) { flab[b] = r.value; break; }
          if (job.due()) { const d = performance.now() - ts; if (RYCK.on && d > 0.2) note('navets områden räknas', d); await job.rest(); ts = performance.now(); }
        }
      }
    } finally { job.end(); }
    this.flab = flab;
    this.labelMs = Math.round(performance.now() - t0);
  }

  // Again for one bit after the island's mask lost cells (Spela igen mends
  // the broken doors: resetBreaks), then the window's copies.
  recountIsland(bit) {
    if (!this.flab) return;
    this.flab[bit] = this._label(this.full, this.fw, this.fh, bit, true);
    this.comp = this._lazyComp();
  }

  // A cell joined to an area (a break-in): the window's copy and the island's.
  setLabel(bit, k, lab) {
    const c = this.comp && this.comp[bit];
    if (c) c[k] = lab;
    const L = this.flab && this.flab[bit];
    if (!L) return;
    const j = k % this.w, i = (k - j) / this.w;
    const none = L instanceof Uint16Array ? 0xffff : -1;
    L[(this.i0 + i) * this.fw + this.j0 + j] = lab < 0 ? none : lab;
  }

  _windowLabels(bit) {
    const W = this.w, H = this.h, N = W * H;
    const L = this.flab && this.flab[bit];
    if (!L) return this._label(this.mask, W, H, bit, false);
    const lab = new Int32Array(N);
    for (let i = 0; i < H; i++) lab.set(L.subarray((this.i0 + i) * this.fw + this.j0, (this.i0 + i) * this.fw + this.j0 + W), i * W);
    if (L instanceof Uint16Array) for (let k = 0; k < N; k++) if (lab[k] === 0xffff) lab[k] = -1;
    return lab;
  }

  // Connected areas (4-neighbours) of one walker bit on a grid: two passes
  // with union-find (19 ms for the hero bit on the 1 280 x 1 280 window).
  _label(m, W, H, bit, compact16) {
    const it = this._labelSteps(m, W, H, bit, compact16);
    for (;;) { const r = it.next(); if (r.done) return r.value; }
  }
  // (in steps: yields every 64 rows and every quarter million cells of the passes after)
  *_labelSteps(m, W, H, bit, compact16) {
    const N = W * H;
    const lab = new Int32Array(N);
    let par = this._par && this._par.length >= 1 << 16 ? this._par : new Int32Array(1 << 16);
    let n = 0;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let i = 0, k = 0; i < H; i++) {
      for (let j = 0; j < W; j++, k++) {
        if (!(m[k] & bit)) { lab[k] = -1; continue; }
        const up = i > 0 ? lab[k - W] : -1, left = j > 0 ? lab[k - 1] : -1;
        if (up < 0 && left < 0) {
          if (n >= par.length) { const np = new Int32Array(par.length * 2); np.set(par); par = np; }
          par[n] = n; lab[k] = n++;
        } else if (up >= 0 && left >= 0) {
          const a = find(up), b = find(left);
          if (a !== b) { if (a < b) par[b] = a; else par[a] = b; }
          lab[k] = a < b ? a : b;
        } else lab[k] = up >= 0 ? up : left;
      }
      if ((i & 63) === 63) yield;
    }
    this._par = par;
    // compact roots to 0..count-1
    const root = new Int32Array(n).fill(-1);
    let c = 0;
    for (let a = 0; a < n; a++) { const r = find(a); if (root[r] < 0) root[r] = c++; root[a] = root[r]; }
    if (compact16 && c < 0xffff) {
      const out = new Uint16Array(N);
      for (let k = 0; k < N; k++) { out[k] = lab[k] >= 0 ? root[lab[k]] : 0xffff; if ((k & 262143) === 262143) yield; }
      return out;
    }
    for (let k = 0; k < N; k++) { if (lab[k] >= 0) lab[k] = root[lab[k]]; if ((k & 262143) === 262143) yield; }
    return lab;
  }

  // Breadth-first distance field like Nav.field (8 neighbours, no corner
  // cutting), limited to FIELD_MAX_STEPS from the seed: the window is 1.6 M
  // cells and the dinosaurs are active within 120 m. out: a buffer of the
  // window's size to fill (Int16Array or Int32Array) instead of a new one.
  field(bit, seed, out, maxSteps = FIELD_MAX_STEPS) {
    const job = this.fieldJob(bit, seed, out, maxSteps, '_sync');
    this.fieldStep(job, Infinity);
    return job.out;
  }

  // The same field in steps over several frames (fieldStep with a budget
  // of cells per call): a whole field cost 10 to 21 ms in one frame. Each
  // owner (a string) has its own queue, one job at a time per owner.
  fieldJob(bit, seed, out, maxSteps = FIELD_MAX_STEPS, owner = 'main') {
    const W = this.w, H = this.h;
    const dist = out && out.length === W * H ? out.fill(-1) : new Int16Array(W * H).fill(-1);
    this._qs = this._qs || {};
    if (!this._qs[owner] || this._qs[owner].length < W * H) this._qs[owner] = new Int32Array(W * H);
    const job = { bit, seed, out: dist, q: this._qs[owner], qh: 0, qt: 0, max: maxSteps, gen: this.gen, done: seed < 0 };
    if (seed >= 0) { job.q[job.qt++] = seed; dist[seed] = 0; }
    return job;
  }

  // Returns true when the field is complete (or stale: the window moved).
  fieldStep(job, budget = 200000) {
    if (job.done) return true;
    if (job.gen !== this.gen) { job.done = job.stale = true; return true; }
    const W = this.w, H = this.h, m = this.mask, bit = job.bit, dist = job.out, q = job.q, MAX = job.max;
    let qh = job.qh, qt = job.qt, left = budget;
    while (qh < qt && left-- > 0) {
      const k = q[qh++];
      const dk = dist[k] + 1;
      if (dk > MAX) { qh = qt; break; }
      const x = k % W;
      const l = x > 0, r = x < W - 1, u = k >= W, d = k < W * (H - 1);
      const ol = l && (m[k - 1] & bit), or_ = r && (m[k + 1] & bit), ou = u && (m[k - W] & bit), od = d && (m[k + W] & bit);
      if (ol && dist[k - 1] < 0) { dist[k - 1] = dk; q[qt++] = k - 1; }
      if (or_ && dist[k + 1] < 0) { dist[k + 1] = dk; q[qt++] = k + 1; }
      if (ou && dist[k - W] < 0) { dist[k - W] = dk; q[qt++] = k - W; }
      if (od && dist[k + W] < 0) { dist[k + W] = dk; q[qt++] = k + W; }
      if (ou && ol && dist[k - W - 1] < 0 && (m[k - W - 1] & bit)) { dist[k - W - 1] = dk; q[qt++] = k - W - 1; }
      if (ou && or_ && dist[k - W + 1] < 0 && (m[k - W + 1] & bit)) { dist[k - W + 1] = dk; q[qt++] = k - W + 1; }
      if (od && ol && dist[k + W - 1] < 0 && (m[k + W - 1] & bit)) { dist[k + W - 1] = dk; q[qt++] = k + W - 1; }
      if (od && or_ && dist[k + W + 1] < 0 && (m[k + W + 1] & bit)) { dist[k + W + 1] = dk; q[qt++] = k + W + 1; }
    }
    job.qh = qh; job.qt = qt;
    if (qh >= qt) job.done = true;
    return job.done;
  }

  _buildBuckets() {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const w of this.solid) { x0 = Math.min(x0, w[0], w[2]); z0 = Math.min(z0, w[1], w[3]); x1 = Math.max(x1, w[0], w[2]); z1 = Math.max(z1, w[1], w[3]); }
    if (!this.solid.length) { x0 = z0 = 0; x1 = z1 = 1; }
    this.bx0 = x0 - 1; this.bz0 = z0 - 1;
    this.bw = Math.ceil((x1 - x0 + 2) / BUCKET); this.bh = Math.ceil((z1 - z0 + 2) / BUCKET);
    const lists = Array.from({ length: this.bw * this.bh }, () => []);
    this.solid.forEach((w, idx) => {
      // every bucket the segment passes (sampled at a quarter bucket)
      const L = Math.hypot(w[2] - w[0], w[3] - w[1]);
      const n = Math.max(1, Math.ceil(L / (BUCKET * 0.25)));
      let last = -1;
      for (let s = 0; s <= n; s++) {
        const t = s / n, x = w[0] + (w[2] - w[0]) * t, z = w[1] + (w[3] - w[1]) * t;
        const bi = Math.floor((z - this.bz0) / BUCKET), bj = Math.floor((x - this.bx0) / BUCKET);
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          // a segment near a bucket edge also goes into the neighbour (collision radii up to 1.6 m)
          const ii = bi + di, jj = bj + dj;
          if (ii < 0 || jj < 0 || ii >= this.bh || jj >= this.bw) continue;
          const cxm = this.bx0 + (jj + 0.5) * BUCKET, czm = this.bz0 + (ii + 0.5) * BUCKET;
          if (Math.abs(x - cxm) > BUCKET / 2 + 1.7 || Math.abs(z - czm) > BUCKET / 2 + 1.7) continue;
          const key = ii * this.bw + jj;
          const l = lists[key];
          if (l[l.length - 1] !== idx) l.push(idx);
        }
        last = bi;
      }
    });
    // flatten
    let tot = 0;
    for (const l of lists) tot += l.length;
    this.bStart = new Int32Array(lists.length + 1);
    this.bIdx = new Int32Array(tot);
    let o = 0;
    lists.forEach((l, k) => { this.bStart[k] = o; for (const v of l) this.bIdx[o++] = v; });
    this.bStart[lists.length] = o;
    this.stamp = new Uint32Array(this.solid.length);
    this.stampN = 1;
    this.nWalls = this.walls.length;
  }

  // Visit the solid indices in the buckets a segment passes (each once).
  _alongSeg(ax, az, bx, bz, fn) {
    const sn = ++this.stampN;
    const dx = bx - ax, dz = bz - az;
    const L = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(L / (BUCKET * 0.5)));
    let lastKey = -1;
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const i = Math.floor((az + dz * t - this.bz0) / BUCKET), j = Math.floor((ax + dx * t - this.bx0) / BUCKET);
      if (i < 0 || j < 0 || i >= this.bh || j >= this.bw) continue;
      const key = i * this.bw + j;
      if (key === lastKey) continue;
      lastKey = key;
      for (let k = this.bStart[key]; k < this.bStart[key + 1]; k++) {
        const idx = this.bIdx[k];
        if (this.stamp[idx] === sn) continue;
        this.stamp[idx] = sn;
        if (fn(idx, t) === false) return;
      }
    }
  }

  los(ax, az, bx, bz) {
    let clear = true;
    this._alongSeg(ax, az, bx, bz, (idx) => {
      if (idx >= this.nWalls) return true;
      const w = this.solid[idx];
      if (segX(ax, az, bx, bz, w[0], w[1], w[2], w[3]) !== null) { clear = false; return false; }
      return true;
    });
    return clear;
  }

  ray(ax, az, dx, dz, maxT, skip) {
    let best = null;
    const bx = ax + dx * maxT, bz = az + dz * maxT;
    // buckets are visited in order along the ray: once a hit is nearer than the bucket being entered, stop
    const stepT = (BUCKET * 0.5) / Math.max(maxT, 1e-6);
    this._alongSeg(ax, az, bx, bz, (idx, tAt) => {
      if (best && best.t < tAt - stepT * 3) return false;
      if (idx >= this.nWalls || (skip && skip[idx])) return true;
      const w = this.solid[idx];
      const t = segX(ax, az, bx, bz, w[0], w[1], w[2], w[3]);
      if (t !== null && (!best || t < best.t)) {
        let nx = -(w[3] - w[1]), nz = w[2] - w[0];
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
        best = { t, nx, nz };
      }
      return true;
    });
    if (best) {
      best.t *= maxT;
      best.x = ax + dx * best.t;
      best.z = az + dz * best.t;
    }
    return best;
  }

  collide(p, r, skip) {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      const i0 = Math.floor((p.z - r - this.bz0) / BUCKET), i1 = Math.floor((p.z + r - this.bz0) / BUCKET);
      const j0 = Math.floor((p.x - r - this.bx0) / BUCKET), j1 = Math.floor((p.x + r - this.bx0) / BUCKET);
      const sn = ++this.stampN;
      for (let i = Math.max(0, i0); i <= Math.min(this.bh - 1, i1); i++) {
        for (let j = Math.max(0, j0); j <= Math.min(this.bw - 1, j1); j++) {
          const key = i * this.bw + j;
          for (let k = this.bStart[key]; k < this.bStart[key + 1]; k++) {
            const idx = this.bIdx[k];
            if (this.stamp[idx] === sn) continue;
            this.stamp[idx] = sn;
            if (skip && skip[idx]) continue;
            const w = this.solid[idx];
            const ex = w[2] - w[0], ez = w[3] - w[1];
            const l2 = ex * ex + ez * ez || 1e-9;
            let t = ((p.x - w[0]) * ex + (p.z - w[1]) * ez) / l2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const cx = w[0] + ex * t, cz = w[1] + ez * t;
            const dx = p.x - cx, dz = p.z - cz;
            const d = Math.hypot(dx, dz);
            if (d < r && d > 1e-6) {
              p.x = cx + (dx / d) * r;
              p.z = cz + (dz / d) * r;
              moved = true;
            }
          }
        }
      }
      if (!moved) break;
    }
  }

  // Wall segments (indices into walls) with any part within r of (x, z).
  wallsNear(x, z, r, onlyBelow = Infinity) {
    const out = [];
    const sn = ++this.stampN;
    const i0 = Math.floor((z - r - this.bz0) / BUCKET), i1 = Math.floor((z + r - this.bz0) / BUCKET);
    const j0 = Math.floor((x - r - this.bx0) / BUCKET), j1 = Math.floor((x + r - this.bx0) / BUCKET);
    for (let i = Math.max(0, i0); i <= Math.min(this.bh - 1, i1); i++) {
      for (let j = Math.max(0, j0); j <= Math.min(this.bw - 1, j1); j++) {
        const key = i * this.bw + j;
        for (let k = this.bStart[key]; k < this.bStart[key + 1]; k++) {
          const idx = this.bIdx[k];
          if (this.stamp[idx] === sn || idx >= Math.min(this.nWalls, onlyBelow)) continue;
          this.stamp[idx] = sn;
          const w = this.solid[idx];
          const ex = w[2] - w[0], ez = w[3] - w[1];
          const l2 = ex * ex + ez * ez || 1e-9;
          let t = ((x - w[0]) * ex + (z - w[1]) * ez) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          if (Math.hypot(x - w[0] - ex * t, z - w[1] - ez * t) <= r) out.push(idx);
        }
      }
    }
    return out;
  }
}

// ---------------------------------------------------------------- nav over bits: the world's window under the nav window
// The world is larger than memory (docs/innerstad-motor.md): its mask lies on disk in bits of 64 m (bitar.js) and
// `full` here is a window of it, nx x nz bits, that follows her. The fields keep the names the island's whole grid
// had (full, fw, fh, fx0, fz0), so what reads the grid near her reads it as before; what asks about a place far
// from her asks cellAt(), and what writes goes through writeAt() or worldSet(), which reach a bit outside the
// window too. A bit something wrote in is kept when it leaves the window (saved) and comes back as it was left.
// The area labels are baked per bit by the cutter, over the whole world and its seams.
const STAGE_AT = 0.4;         // bits from the middle where the strip a move would bring in starts to be unpacked
const STAGE_PER_FRAME = 2;    // bits unpacked ahead in a frame (0.3 ms each when this was measured)
const REFILL_PER_FRAME = 4;   // bits of a late pack read into the window in a frame
const BLOCK_BITS = 16;        // bits along a block (a pack is a block's: bitar.js, tools/innerstad/world.py)
const FORCE_AT = 1.25;        // bits from the middle where the window moves whether its strip is unpacked or not
const SHIFT_AT = 0.75;        // bits from the window's middle before it moves (48 m: she is back in the middle, 16 m the other way)
class BitNav extends CityNav {
  constructor(level, store, N) {
    const e = store.extent;
    const nx = Math.min(N, e.i1 - e.i0), nz = Math.min(N, e.j1 - e.j0);
    super({ nav: { radius: level.nav.radius, cell: 0.25, origin: [0, 0], w: nx * NAV_N, h: nz * NAV_N }, walls: level.walls, boundary: level.boundary }, new Uint8Array(nx * NAV_N * nz * NAV_N));
    this.bits = store;
    this.nx = nx; this.nz = nz;
    // an axis the world fits in does not move: the window is the world there
    this.fitX = e.i1 - e.i0 <= N; this.fitZ = e.j1 - e.j0 <= N;
    this.wbx = undefined; this.wbz = undefined;       // the window's first bit
    // the world's extent in cells: the grid worldGet/worldSet count in (obstacles.js keeps cells by it)
    this.wj0 = e.i0 * NAV_N; this.wi0 = e.j0 * NAV_N;
    this.ww = (e.i1 - e.i0) * NAV_N; this.wh = (e.j1 - e.j0) * NAV_N;
    this.wx0 = e.i0 * BIT_M; this.wz0 = e.j0 * BIT_M;
    // where the nav window may lie: the regions' own nav grids (one region: exactly the island's grid, as before)
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
    for (const r of store.index.regions || []) {
      if (!r.nav) continue;
      const j = Math.round(r.nav.x0 / 0.25), i = Math.round(r.nav.z0 / 0.25);
      a0 = Math.min(a0, j); b0 = Math.min(b0, i); a1 = Math.max(a1, j + r.nav.w); b1 = Math.max(b1, i + r.nav.h);
    }
    if (a0 === Infinity) { a0 = this.wj0; b0 = this.wi0; a1 = a0 + this.ww; b1 = b0 + this.wh; }
    this.nj0 = a0; this.ni0 = b0; this.nj1 = a1; this.ni1 = b1;
    this.w = Math.min(WIN, a1 - a0); this.h = Math.min(WIN, b1 - b0);
    this.mask = new Uint8Array(this.w * this.h);
    this.dirty = new Uint8Array(nx * nz);             // window bits something wrote in
    this.saved = new Map();                           // bit key -> its mask as it was left, for bits out of the window
    this.edits = {};                                  // label bit -> Map(world cell -> label): break-ins and doors
    for (const b of Object.values(BITS)) this.edits[b] = new Map();
    this.shiftGen = 0;                                // counts the window's moves (guide.js)
    this.onShift = [];                                // (nav) => void, after a move (the ground's window: terrain.js)
    this.onIdle = [];                                 // (nav) => void, a frame without a move (work put off by one)
    this.shifts = { n: 0, ms: 0, maxMs: 0, last: 0, steps: 0, jumps: 0, forced: 0, lastIn: 0, lastCold: 0, maxIn: 0, lastStep: false, refilled: 0 };
    this._fk = -1; this._fa = null;
    this._lateQ = [];                                 // blocks whose pack came in after its bits were asked for
    this.onRefill = [];                               // (nav, sx, sz) => void, a slot read again (the ground's: terrain.js)
    store.listeners.push((kx, kz) => { this._lateQ.push({ kx, kz, at: 0 }); });
  }

  // The packs in reach and the window round (x, z): before anything reads the grid.
  async open(x, z) {
    const [bx, bz] = this._origin(x, z);
    await this.bits.reach(bx, bz, this.nx, this.nz);
    this._shift(bx, bz);
    this._lateQ.length = 0;
  }
  // The packs round a place far away (a jump): resolves when the window can be filled there.
  async ensureAt(x, z) {
    const [bx, bz] = this._origin(x, z, true);
    await this.bits.reach(bx, bz, this.nx, this.nz);
  }

  _origin(x, z, fresh = false) {
    const e = this.bits.extent;
    const ax = (p, fit, lo, n, cur) => {
      if (fit) return lo;
      if (!fresh && cur !== undefined && Math.abs(p - (cur + n / 2)) <= SHIFT_AT) return cur;
      return Math.round(p - n / 2);
    };
    return [ax(x / BIT_M, this.fitX, e.i0, this.nx, this.wbx), ax(z / BIT_M, this.fitZ, e.j0, this.nz, this.wbz)];
  }

  // The window after her: moves a whole number of bits when she is SHIFT_AT bits from its middle.
  // A move is bounded by design (docs/innerstad-motor.md "Vad en flytt gör"): a step is one bit in one axis, so
  // it brings in one strip of the window (nx or nz bits); the strip is unpacked ahead of the step, STAGE_PER_FRAME
  // bits a frame from the moment she is STAGE_AT bits off the middle, and the step waits for it (to FORCE_AT).
  // The step itself slides the fields and copies the strip in. A jump (teleport, ferry) fills the window whole.
  follow(x, z) {
    if (!this.full) return false;
    const [bx, bz] = this._origin(x, z);
    const dx = bx - this.wbx, dz = bz - this.wbz;
    if (!dx && !dz) {
      if (this._lateQ.length) this._refillSome();
      this._stage(x, z);
      for (const fn of this.onIdle) fn(this);
      return false;
    }
    if (Math.abs(dx) > 1 || Math.abs(dz) > 1) { this.shifts.jumps++; this._shift(bx, bz); return true; }
    const ox = x / BIT_M - (this.wbx + this.nx / 2), oz = z / BIT_M - (this.wbz + this.nz / 2);
    const alongX = dx && (!dz || Math.abs(ox) >= Math.abs(oz));
    const nbx = alongX ? bx : this.wbx, nbz = alongX ? this.wbz : bz;
    const ready = this._stageStrip(nbx, nbz, 2 * STAGE_PER_FRAME);
    if (!ready) {
      if (Math.abs(alongX ? ox : oz) < FORCE_AT) { this._waited = true; for (const fn of this.onIdle) fn(this); return false; }
      // (past FORCE_AT at first sight she was put there, one bit away: a jump; after waiting, a pack is not in: forced)
      if (this._waited) this.shifts.forced++; else this.shifts.jumps++;
    }
    this._waited = false;
    this.shifts.steps++;
    this._shift(nbx, nbz);
    return true;
  }
  // The bits the window at (nbx, nbz) holds that this one does not, unpacked ahead: true when all of them are.
  _stageStrip(nbx, nbz, max) {
    let all = true;
    for (let sz = 0; sz < this.nz; sz++) for (let sx = 0; sx < this.nx; sx++) {
      const qx = nbx + sx, qz = nbz + sz;
      if (qx >= this.wbx && qz >= this.wbz && qx < this.wbx + this.nx && qz < this.wbz + this.nz) continue;
      if (this.bits.isWarm(qx, qz)) continue;
      if (max <= 0) { all = false; continue; }
      if (this.bits.warmBit(qx, qz)) max--; else all = false;   // (false: its pack is on its way)
    }
    return all;
  }
  // She is off the middle: the strip a step that way would bring in.
  _stage(x, z) {
    const ox = this.fitX ? 0 : x / BIT_M - (this.wbx + this.nx / 2), oz = this.fitZ ? 0 : z / BIT_M - (this.wbz + this.nz / 2);
    let max = STAGE_PER_FRAME;
    if (Math.abs(ox) > STAGE_AT && !this._stageStrip(this.wbx + Math.sign(ox), this.wbz, max)) max = 0;
    if (Math.abs(oz) > STAGE_AT) this._stageStrip(this.wbx, this.wbz + Math.sign(oz), max);
  }

  _shift(bx, bz) {
    const t0 = performance.now();
    const nx = this.nx, nz = this.nz, fw = this.fw, full = this.full;
    const first = this.wbx === undefined;
    const dx = first ? 0 : bx - this.wbx, dz = first ? 0 : bz - this.wbz;
    const ox = this.wbx, oz = this.wbz;
    // what was written in the bits that leave is kept
    if (!first) for (let sz = 0; sz < nz; sz++) for (let sx = 0; sx < nx; sx++) {
      if (!this.dirty[sz * nx + sx]) continue;
      const qx = sx - dx, qz = sz - dz;
      if (qx >= 0 && qz >= 0 && qx < nx && qz < nz) continue;
      const a = new Uint8Array(NAV_N * NAV_N);
      for (let r = 0; r < NAV_N; r++) { const o = (sz * NAV_N + r) * fw + sx * NAV_N; a.set(full.subarray(o, o + NAV_N), r * NAV_N); }
      this.saved.set(bitKey(ox + sx, oz + sz), a);
    }
    const overlap = !first && Math.abs(dx) < nx && Math.abs(dz) < nz;
    const move = (a, s) => { if (s > 0) a.copyWithin(0, s); else if (s < 0) a.copyWithin(-s, 0, a.length + s); };
    if (overlap) {
      move(full, (dz * NAV_N * fw) + dx * NAV_N);
      move(this.dirty, dz * nx + dx);
      if (this._walk2) move(this._walk2, (dz * (NAV_N / 2) * (fw / 2)) + dx * (NAV_N / 2));
    }
    this.wbx = bx; this.wbz = bz;
    this.fx0 = bx * BIT_M; this.fz0 = bz * BIT_M;
    this._fk = -1; this._fa = null;
    let came = 0, cold = 0;
    for (let sz = 0; sz < nz; sz++) for (let sx = 0; sx < nx; sx++) {
      const qx = sx + dx, qz = sz + dz;               // where this bit was in the window before
      if (overlap && qx >= 0 && qz >= 0 && qx < nx && qz < nz) continue;
      if (!this.bits.isWarm(bx + sx, bz + sz)) cold++;   // (unpacked now, in the move: a jump, or a step that was forced)
      this._fillSlot(sx, sz);
      came++;
    }
    // the nav window stays where it is in the world: its place in the window's cells moves
    if (this.aj0 !== undefined) { this.j0 = this.aj0 - bx * NAV_N; this.i0 = this.ai0 - bz * NAV_N; }
    this.shiftGen++;
    for (const q of this._lateQ) q.at = 0;            // (a refill under way looks at the window's slots anew)
    const t1 = performance.now();
    for (const fn of this.onShift) fn(this);
    const p = this.bits.reach(bx, bz, nx, nz);
    if (!p) this.bits.trim(bx, bz, nx, nz);
    // (the move's own time, and its two halves: the nav's cells, and the listeners, the ground's window first of them)
    this.bits.usedWarm(bx, bz, nx, nz);
    if (!first) { const t2 = performance.now(), ms = t2 - t0, S = this.shifts; S.n++; S.ms += ms; S.navMs = (S.navMs || 0) + t1 - t0; S.markMs = (S.markMs || 0) + t2 - t1; S.last = ms; S.lastIn = came; S.lastCold = cold; S.lastStep = Math.abs(dx) + Math.abs(dz) === 1; if (S.lastStep && came > S.maxIn) S.maxIn = came; if (ms > S.maxMs) S.maxMs = ms; }
  }

  _fillSlot(sx, sz) {
    const fw = this.fw, full = this.full, key = bitKey(this.wbx + sx, this.wbz + sz);
    let a = this.saved.get(key);
    if (a) { this.saved.delete(key); this.dirty[sz * this.nx + sx] = 1; }
    else { a = this.bits.navOf(this.wbx + sx, this.wbz + sz); this.dirty[sz * this.nx + sx] = 0; }
    for (let r = 0; r < NAV_N; r++) {
      const o = (sz * NAV_N + r) * fw + sx * NAV_N;
      if (a) full.set(a.subarray(r * NAV_N, r * NAV_N + NAV_N), o); else full.fill(0, o, o + NAV_N);
    }
    if (this._walk2) this._coarseSlot(sx, sz);
  }
  // A pack came in after its bits were asked for (a slow line: the pack is asked for AHEAD bits before the window
  // reaches it): the block's bits in the window that nothing wrote in are read again, REFILL_PER_FRAME a frame,
  // and the readers are told when the block is done. (A bit outside the world reads the world's edge bit.)
  _refillSome() {
    const e = this.bits.extent, n = this.nx * this.nz;
    let left = REFILL_PER_FRAME;
    while (left > 0 && this._lateQ.length) {
      const q = this._lateQ[0];
      for (; q.at < n && left > 0; q.at++) {
        if (this.dirty[q.at]) continue;
        const sx = q.at % this.nx, sz = (q.at - sx) / this.nx;
        const cx = Math.max(e.i0, Math.min(e.i1 - 1, this.wbx + sx)), cz = Math.max(e.j0, Math.min(e.j1 - 1, this.wbz + sz));
        if (Math.floor(cx / BLOCK_BITS) !== q.kx || Math.floor(cz / BLOCK_BITS) !== q.kz) continue;
        this._fillSlot(sx, sz);
        for (const fn of this.onRefill) fn(this, sx, sz);
        this.shifts.refilled++;
        left--;
      }
      if (q.at >= n) { this._lateQ.shift(); this.shiftGen++; this._stale = true; }
    }
  }

  // The hero's cells at half the resolution, for the guide's trail (guide.js): kept with the window once asked for.
  coarse() {
    if (!this._walk2) {
      this._walk2 = new Uint8Array((this.fw / 2) * (this.fh / 2));
      for (let sz = 0; sz < this.nz; sz++) for (let sx = 0; sx < this.nx; sx++) this._coarseSlot(sx, sz);
    }
    return this._walk2;
  }
  _coarseSlot(sx, sz) {
    const fw = this.fw, W = fw / 2, full = this.full, walk = this._walk2, H = NAV_N / 2;
    for (let r = 0; r < H; r++) {
      const a = (sz * NAV_N + 2 * r) * fw + sx * NAV_N, b = a + fw, o = (sz * H + r) * W + sx * H;
      for (let q = 0; q < H; q++) walk[o + q] = (full[a + 2 * q] | full[a + 2 * q + 1] | full[b + 2 * q] | full[b + 2 * q + 1]) & 1;
    }
  }

  // The nav window round (x, z), as CityNav.recentre: per axis and only when she is near an edge that is not the
  // world's. Not forced (every frame, with her place) the world's window follows first; forced the nav window is
  // put exactly there, over any bits (hide.js looks at every room this way), and the world's window stays.
  recentre(x, z, force = false) {
    if (!this.full) return false;
    if (!force) this.follow(x, z);
    if (this._stale) { this._stale = false; force = true; }
    const c = this.cell, R = RECENTRE / c;
    const col = x / c, row = z / c;
    const want = (p, size, lo, hi) => Math.max(lo, Math.min(hi - size, Math.round(p - size / 2)));
    const near = (p, size, lo, hi, cur) => (cur > lo && p - cur < size / 2 - R) || (cur + size < hi && cur + size - p < size / 2 - R);
    let aj = this.aj0, ai = this.ai0;
    if (force || aj === undefined || near(col, this.w, this.nj0, this.nj1, aj)) aj = want(col, this.w, this.nj0, this.nj1);
    if (force || ai === undefined || near(row, this.h, this.ni0, this.ni1, ai)) ai = want(row, this.h, this.ni0, this.ni1);
    if (!force && aj === this.aj0 && ai === this.ai0) return false;
    this.aj0 = aj; this.ai0 = ai;                     // the nav window's first cell, in the world's cells
    this.j0 = aj - this.wbx * NAV_N; this.i0 = ai - this.wbz * NAV_N;
    this.x0 = aj * c; this.z0 = ai * c;
    this.copyRect(this.mask, aj, ai, this.w, this.h);
    this._cx = this.x0 + this.w * c / 2;
    this._cz = this.z0 + this.h * c / 2;
    this.comp = this._lazyComp();
    this.gen++;
    return true;
  }

  // A rectangle of the world's cells (first cell (aj, ai), w x h) into dst, row by row: out of the window where
  // it lies in it, else bit by bit from what was saved or from the packs.
  copyRect(dst, aj, ai, w, h) {
    const j0 = aj - this.wbx * NAV_N, i0 = ai - this.wbz * NAV_N, fw = this.fw, full = this.full;
    if (j0 >= 0 && i0 >= 0 && j0 + w <= fw && i0 + h <= this.fh) {
      for (let i = 0; i < h; i++) dst.set(full.subarray((i0 + i) * fw + j0, (i0 + i) * fw + j0 + w), i * w);
      return dst;
    }
    for (let bz = ai >> 8; bz <= (ai + h - 1) >> 8; bz++) for (let bx = aj >> 8; bx <= (aj + w - 1) >> 8; bx++) {
      const ca = Math.max(aj, bx << 8), cb = Math.min(aj + w, (bx + 1) << 8), ra = Math.max(ai, bz << 8), rb = Math.min(ai + h, (bz + 1) << 8);
      const sx = bx - this.wbx, sz = bz - this.wbz, inWin = sx >= 0 && sz >= 0 && sx < this.nx && sz < this.nz;
      const a = inWin ? full : this._far(bx, bz);
      for (let r = ra; r < rb; r++) {
        const d = (r - ai) * w + ca - aj;
        if (!a) { dst.fill(0, d, d + cb - ca); continue; }
        const s = inWin ? (r - this.wbz * NAV_N) * fw + ca - this.wbx * NAV_N : (r & 255) * NAV_N + (ca & 255);
        dst.set(a.subarray(s, s + cb - ca), d);
      }
    }
    return dst;
  }

  // A bit outside the window: as it was left if something wrote in it, else as it was cut.
  _far(bx, bz) {
    const key = bitKey(bx, bz);
    if (key === this._fk) return this._fa;
    const a = this.saved.get(key) || this.bits.navBit(bx, bz, true) || null;
    this._fk = key; this._fa = a;
    return a;
  }
  _cell(aj, ai) {
    const j = aj - this.wbx * NAV_N, i = ai - this.wbz * NAV_N;
    if (j >= 0 && i >= 0 && j < this.fw && i < this.fh) return this.full[i * this.fw + j];
    const a = this._far(aj >> 8, ai >> 8);
    return a ? a[(ai & 255) * NAV_N + (aj & 255)] : 0;
  }
  _put(aj, ai, v) {
    if (!this.full) return;
    const mj = aj - this.aj0, mi = ai - this.ai0;
    if (mj >= 0 && mi >= 0 && mj < this.w && mi < this.h) this.mask[mi * this.w + mj] = v;
    const j = aj - this.wbx * NAV_N, i = ai - this.wbz * NAV_N;
    if (j >= 0 && i >= 0 && j < this.fw && i < this.fh) { this.full[i * this.fw + j] = v; this.dirty[(i >> 8) * this.nx + (j >> 8)] = 1; return; }
    const bx = aj >> 8, bz = ai >> 8;
    if (!this.bits.has(bx, bz)) return;
    const key = bitKey(bx, bz);
    let a = this.saved.get(key);
    if (!a) {
      const p = this.bits.navBit(bx, bz, true);
      a = p ? p.slice() : new Uint8Array(NAV_N * NAV_N);
      this.saved.set(key, a);
      if (this._fk === key) this._fa = a;
    }
    a[(ai & 255) * NAV_N + (aj & 255)] = v;
  }
  // The cell at (x, z), anywhere in the world (0 outside it).
  cellAt(x, z) { return this.full ? this._cell(Math.floor(x / this.cell), Math.floor(z / this.cell)) : 0; }
  // A bit on or off at (x, z), or on the nav window's cell k: in the nav window, the world's window and beyond.
  writeAt(x, z, bit, on) {
    if (!this.full) return;
    const aj = Math.floor(x / this.cell), ai = Math.floor(z / this.cell), v = this._cell(aj, ai);
    this._put(aj, ai, on ? v | bit : v & ~bit);
  }
  writeK(k, bit, on) {
    if (!this.full) return;
    const j = k % this.w, aj = this.aj0 + j, ai = this.ai0 + (k - j) / this.w, v = this._cell(aj, ai);
    this._put(aj, ai, on ? v | bit : v & ~bit);
  }
  // The world's extent as one grid of ww x wh cells from (wx0, wz0): a cell's number there holds while the window moves.
  worldGet(k) { if (!this.full) return 0; const j = k % this.ww; return this._cell(this.wj0 + j, this.wi0 + (k - j) / this.ww); }
  worldSet(k, v) { const j = k % this.ww; this._put(this.wj0 + j, this.wi0 + (k - j) / this.ww, v); }
  worldKey(x, z) {
    const j = Math.floor(x / this.cell) - this.wj0, i = Math.floor(z / this.cell) - this.wi0;
    return j >= 0 && i >= 0 && j < this.ww && i < this.wh ? i * this.ww + j : -1;
  }

  // ---- the area labels: baked per bit (the cutter labels the whole world once), read for the nav window's bits
  labelIsland() {}
  async labelIslandLive() {}
  // (Spela igen mends the broken doors: the labels are the baked ones again)
  recountIsland(bit) { if (this.edits[bit]) this.edits[bit].clear(); this.comp = this._lazyComp(); }
  setLabel(bit, k, lab) {
    const c = this.comp && this.comp[bit];
    if (c) c[k] = lab;
    const j = k % this.w, i = (k - j) / this.w;
    if (this.edits[bit]) this.edits[bit].set((this.ai0 + i - this.wi0) * this.ww + this.aj0 + j - this.wj0, lab);
  }
  setIslandLabel(bit, x, z, lab) { const k = this.worldKey(x, z); if (k >= 0 && this.edits[bit]) this.edits[bit].set(k, lab); }
  // A label no baked area has (doors.js).
  freshLabel(i) { return 1000000000 + i; }
  _windowLabels(bit) {
    const W = this.w, H = this.h, L = this.bits.labelBits.indexOf(bit);
    if (L < 0 || !this.full) return this._label(this.mask, W, H, bit, false);
    const lab = new Int32Array(W * H).fill(-1), aj = this.aj0, ai = this.ai0;
    for (let bz = ai >> 8; bz <= (ai + H - 1) >> 8; bz++) for (let bx = aj >> 8; bx <= (aj + W - 1) >> 8; bx++) {
      const lb = this.bits.labBit(bx, bz);
      if (!lb) continue;
      const loc = lb.loc[L], pal = lb.pal[L], none = lb.none[L];
      const ca = Math.max(aj, bx << 8), cb = Math.min(aj + W, (bx + 1) << 8), ra = Math.max(ai, bz << 8), rb = Math.min(ai + H, (bz + 1) << 8);
      for (let r = ra; r < rb; r++) {
        let s = (r & 255) * NAV_N + (ca & 255), d = (r - ai) * W + ca - aj;
        for (let q = ca; q < cb; q++, s++, d++) { const l = loc[s]; if (l !== none) lab[d] = pal[l]; }
      }
    }
    for (const [k, v] of this.edits[bit] || []) {
      const j = (k % this.ww) + this.wj0 - aj, i = Math.floor(k / this.ww) + this.wi0 - ai;
      if (j >= 0 && i >= 0 && j < W && i < H) lab[i * W + j] = v;
    }
    return lab;
  }
}

async function loadFullMask(url, w, h) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const px = g.getImageData(0, 0, bmp.width, bmp.height).data;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = px[i * 4];
  return m;
}

// ---------------------------------------------------------------- the level
export class CityLevel extends Level {
  // base: the area's folder, laid out like assets/city/ (region.js)
  constructor(base = CITY_BASE) {
    super();
    this.base = base;
    this.shared = new Map();
    this.source = 'city';
    this.tiles = [];
    this.focus = null;
    this.camFocus = null;
    this.stats = { loads: 0, drops: 0, bytes: 0, loadMs: [], revealMs: [] };
    this._reveal = [];
    this._uploads = [];
    this._t = 0;
  }

  // opts.at: [x, z] where she comes in (another area's ferry stop) instead of the level's start
  async load(renderer, envTex, opts = {}) {
    const t0 = performance.now();
    this.renderer = renderer;
    this.envTex = envTex;
    const BASE = this.base;
    const area = regionAt(BASE);
    // the world of several regions (?varld=1, region.js WORLD_REGION): the folder is a bit set, its level file the
    // regions' merged one (tools/innerstad/skar.py varld.json), and each tile comes out of its own region's folder
    this.world = !!(area && area.world);
    this.data = await getJson(BASE + (this.world ? 'varld.json' : 'city.json'));
    const flatLand = new URLSearchParams(location.search).get('backar') === '0';
    // ?bitar=1: the nav and the ground out of the area's bit set, through a window that follows her (bitar.js);
    // the window first, since the ground's window lies where the nav's does
    if (BITAR.on) {
      this.bits = await Bitar.open(this.world ? BASE : bitsBase((area && area.id) || 'gamla_stan'));
      this.nav = new BitNav(this.data, this.bits, windowBits());
      const at = opts.at || this.data.spawn.hero.pos;
      await this.nav.open(at[0], at[1]);
      this.terrain = flatLand ? (resetTerrain(), null) : await loadTerrainBits(this.bits, this.nav.wbx, this.nav.wbz, this.nav.nx, this.nav.nz);
      const bits = this.bits;
      if (this.terrain) { this.nav.onShift.push((n, again) => shiftTerrain(bits, n.wbx, n.wbz, again)); this.nav.onIdle.push(() => terrainIdle(1)); this.nav.onRefill.push((n, sx, sz) => refillTerrain(bits, sx, sz)); }
    } else
    // the hills, before any tile: their meshes are split and their bounds lifted as they load (?backar=0: flat)
    // (an area without terrain.json is flat: loadTerrain resets the last area's)
    this.terrain = flatLand ? (resetTerrain(), null) : await loadTerrain(BASE);
    if (this.world) {
      if (!this.bits) throw new Error('världen läses bara ur bitar');
      // (index: the region's record in the set's index.json, with what its folder holds: things, signs, dressing, pvs)
      this.parts = await Promise.all((this.bits.index.regions || []).map(async (r) => ({ id: r.id, base: r.base, index: r, manifest: await getJson(r.base + 'manifest.json').catch(() => ({})) })));
      // the world's light is its first part's that states one (every part is baked under the same sun). Without
      // it lighting() is empty and the sun is off: what has no lightmap (the blocks' houses, the figures) stood unlit
      const lit = this.parts.find((p) => p.manifest.lighting);
      this.manifest = lit ? { lighting: lit.manifest.lighting } : {};
    } else this.manifest = await getJson(BASE + 'manifest.json').catch(() => ({}));
    // a room with a level floor of its own (Storkyrkan: the ground model slopes 3 m under it)
    if (this.terrain) { const fl = (this.data.interiors || []).find((it) => it.flat); setFlatZone(fl ? fl.flat : null); }
    this._initInteriors(this.data.interiors || []);
    const nv = this.data.nav;
    if (!this.bits) {
      const full = await loadFullMask(BASE + (nv.png || 'nav.png'), nv.w, nv.h);
      this.nav = new CityNav(this.data, full);
      if (opts.live) await this.nav.labelIslandLive(); else this.nav.labelIsland();
    }
    const sp = opts.at || this.data.spawn.hero.pos;
    this.nav.recentre(sp[0], sp[1], true);
    this.wallGroups = this.data.wall_groups || {};
    // the manifest's tiles, with the bounds from the level file where missing
    const byId = new Map((this.manifest.tiles || []).map((t) => [t.id, t]));
    for (const t of this.world ? [] : this.data.tiles.list) {
      const m = byId.get(t.id);
      if (!m) continue;
      this.tiles.push({ ...t, ...m, state: 'idle', root: null, sil: null, mats: [], lmTex: [], dist: Infinity });
    }
    this.loader = new GLTFLoader();
    MeshoptDecoder.useWorkers && MeshoptDecoder.useWorkers(2);
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.loader.register((parser) => new SharedTexturePlugin(parser, BASE + 'tiles/', this.shared));
    this.lmScale = (this.manifest.lightmaps && this.manifest.lightmaps.albedo_scale) || {};
    this.envNames = new Set(((this.manifest.materials && this.manifest.materials.envmap) || []));
    // (the world: a loader, the lightmaps' scale and the mirror materials per part, and each tile knows its part)
    for (const p of this.parts || []) {
      p.loader = new GLTFLoader();
      p.loader.setMeshoptDecoder(MeshoptDecoder);
      p.loader.register((parser) => new SharedTexturePlugin(parser, p.base + 'tiles/', this.shared));
      p.lmScale = (p.manifest.lightmaps && p.manifest.lightmaps.albedo_scale) || {};
      p.envNames = new Set(((p.manifest.materials && p.manifest.materials.envmap) || []));
      const ids = new Map((p.manifest.tiles || []).map((t) => [t.id, t]));
      for (const t of this.data.tiles.list) {
        const m = t.region === p.id ? ids.get(t.id) : null;
        if (m) this.tiles.push({ ...t, ...m, part: p, state: 'idle', root: null, sil: null, mats: [], lmTex: [], dist: Infinity });
      }
    }
    // (the world with its far layer, game/far.js: the layer is what she sees of a tile that is not shown, and the
    // parts' own silhouettes are not loaded; ?fjarr=0: they are, as in a region)
    if (this.parts) { if (new URLSearchParams(location.search).get('fjarr') === '0') await this._loadSilhouettes(); } else
    await this._loadSilhouette();
    this._buildWater();
    this._buildShadowCatcher();
    this._buildSentinel();
    // the tiles around the start before the title
    const hx = sp[0], hz = sp[1];
    const first = this.tiles.filter((t) => this._dist(t, hx, hz) < INITIAL_R);
    // opts.progress (the loading screen): the first tiles' GLB bytes as they
    // stream in, their lightmaps counted as each tile is done
    const prog = opts.progress;
    if (prog) {
      const total = first.reduce((s, t) => s + (t.glb_bytes || 0) + (t.lm_bytes || 0), 0) || 1;
      const got = new Map();
      const tell = () => { let s = 0; for (const v of got.values()) s += v; prog(s / total); };
      this._firstBytes = (t, n) => { got.set(t.id, Math.min(n, t.glb_bytes || 0)); tell(); };
      await Promise.all(first.map((t) => this._loadTile(t, true).then(() => { got.set(t.id, (t.glb_bytes || 0) + (t.lm_bytes || 0)); tell(); })));
      this._firstBytes = null;
    } else await Promise.all(first.map((t) => this._loadTile(t, true)));
    this.focus = { x: hx, z: hz };
    this.lightingName = 'sol';
    this.stats.initialMs = Math.round(performance.now() - t0);
    this.stats.initialTiles = first.length;
    let last = performance.now();
    const loop = (now) => {
      if (this._stopped) return;
      this._tick(Math.min((now - last) / 1000, 0.1));
      last = now;
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
    return this;
  }

  _dist(t, x, z) {
    const dx = Math.max(t.x0 - x, 0, x - t.x1), dz = Math.max(t.z0 - z, 0, z - t.z1);
    return Math.hypot(dx, dz);
  }

  // ---------------------------------------------------------------- the far view
  async _loadSilhouette() {
    if (!this.manifest.silhouette) return;
    try {
      const g = await this.loader.loadAsync(this.base + this.manifest.silhouette);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
      addDitherHole(mat);
      this.silMat = mat;
      g.scene.traverse((o) => {
        if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.matrixAutoUpdate = false; o.updateMatrix(); evenFix(o.geometry); }
      });
      g.scene.updateMatrixWorld(true);
      const by = new Map();
      g.scene.traverse((o) => { if (/^sil_/.test(o.name || '')) by.set(o.name.slice(4), o); });
      for (const t of this.tiles) t.sil = by.get(t.id) || null;
      g.scene.name = 'silhouette';
      g.scene.userData.terrSkip = true;
      g.scene.userData.cameraIgnore = true;
      this.group.add(g.scene);
      this.silhouette = g.scene;
    } catch (e) { console.warn('silhouette', e); }
  }

  // The world's far view: every part's silhouette, in one group.
  async _loadSilhouettes() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
    addDitherHole(mat);
    this.silMat = mat;
    const all = new THREE.Group();
    all.name = 'silhouette';
    all.userData.terrSkip = true;
    all.userData.cameraIgnore = true;
    for (const p of this.parts) {
      if (!p.manifest.silhouette) continue;
      try {
        const g = await p.loader.loadAsync(p.base + p.manifest.silhouette);
        g.scene.traverse((o) => {
          if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.matrixAutoUpdate = false; o.updateMatrix(); evenFix(o.geometry); }
        });
        g.scene.updateMatrixWorld(true);
        const by = new Map();
        g.scene.traverse((o) => { if (/^sil_/.test(o.name || '')) by.set(o.name.slice(4), o); });
        for (const t of this.tiles) if (t.part === p) t.sil = by.get(t.id) || null;
        all.add(g.scene);
      } catch (e) { console.warn('silhouette', p.id, e); }
    }
    this.group.add(all);
    this.silhouette = all;
  }

  // The packs round a place far from her (a jump in a world over bits): resolves when the window can be read there.
  async ensureAt(x, z) { if (this.bits && this.nav && this.nav.ensureAt) await this.nav.ensureAt(x, z); }

  // The water is one for the whole game (water.js, kept over the area
  // switches and under the ferry): the area only knows it. Its shores are
  // baked for every area at once (tools/water/build_shore.py).
  _buildWater() {
    this.water = getWater();
  }

  // Figures' shadows land on an invisible 300 m square that follows the focus.
  _buildShadowCatcher() {
    // (2 m squares, so it can lie on the hills)
    const g = this.terrain ? new THREE.PlaneGeometry(300, 300, 150, 150) : new THREE.PlaneGeometry(300, 300);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: 0.38, depthWrite: false }));
    m.position.y = 0.012;
    m.receiveShadow = true;
    m.renderOrder = 1;
    m.name = 'shadow_catcher';
    m.userData.cameraIgnore = true;
    // not over the water (she would cast her shadow 1.4 m above it at the quay edge)
    if (this.water) this.water.clipToLand(m.material);
    this.group.add(m);
    this.catcher = m;
  }

  // A one-triangle mesh, never visible, always drawn: it tells the level
  // which camera and scene render it (the focus when none is set).
  _buildSentinel() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -500, 0, 0.001, -500, 0, 0, -500, 0.001], 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    m.frustumCulled = false;
    m.name = 'city_sentinel';
    m.userData.cameraIgnore = true;
    m.onBeforeRender = (r, scene, camera) => { this.camera = camera; this.scene = scene; this.camFocus = { x: camera.position.x, z: camera.position.z }; };
    this.group.add(m);
  }

  // ---------------------------------------------------------------- public extras
  // The hero (x, z) and the camera (cx, cz): tiles are kept within LOAD_R of either.
  setFocus(x, z, cx, cz) {
    this.focus = { x, z };
    if (cx !== undefined) this.camFocus = { x: cx, z: cz };
  }
  // She rides something fast (vehicles.js lead): the place she is at in a few seconds, or null. Tiles
  // within LOAD_R of it are loaded too, and loaded tiles are revealed LEAD_REVEAL times as fast: at
  // 16 m/s with the CPU at a quarter she rode out of the shown tiles in 200 m of Stora Nygatan and on
  // between the backdrop's blocks (docs/fordon.md).
  setLead(p) { this.lead = p || null; }

  // Street facades within r of (x, z), as [x1, z1, x2, z2]: what the audio engine needs near the listener.
  streetWallsNear(x, z, r = 60) {
    const n = this.wallGroups.street ?? this.data.walls.length;
    return this.nav.wallsNear(x, z, r, n).map((i) => this.data.walls[i]);
  }

  // The world: the part whose grid holds (x, z), the first in the index's order (a hand-built island before a
  // block: its grid is the island and the water round it), or null.
  partAt(x, z) {
    for (const p of this.parts || []) {
      const n = p.index && p.index.nav;
      if (n && x >= n.x0 && z >= n.z0 && x < n.x0 + n.w * 0.25 && z < n.z0 + n.h * 0.25) return p;
    }
    return null;
  }

  // Spawn places within r of (x, z): kind 'dinos' ({type, pos}) or 'people' ({pos, face}).
  spawnsNear(kind, x, z, r = 120) {
    const list = kind === 'people' ? (this.data.spawn.people || []) : (this.data.spawn.dino_zones || this.data.spawn.dinos || []);
    return list.filter((s) => Math.hypot(s.pos[0] - x, s.pos[1] - z) <= r);
  }

  hasVariants() { return this.tiles.some((t) => t.photo); }
  bakedCount() { return this.tiles.reduce((n, t) => n + t.mats.filter((e) => e.m.lightMap).length, 0); }
  get lightmapped() { return this.tiles.flatMap((t) => t.mats); }
  set lightmapped(v) { /* Level's constructor assigns it */ }
  tileState() { return this.tiles.map((t) => ({ id: t.id, state: t.state, dist: Math.round(t.dist) })); }

  async setFacade(v) {
    const f = v === 'foto' ? 'foto' : 'puts';
    this.facade = f;
    this.lightingName = 'sol';
    const gen = ++this.gen;
    await Promise.all(this.tiles.filter((t) => t.root).map((t) => this._applyFacade(t)));
    return gen === this.gen;
  }

  // Only the newest call writes: F pressed twice within a decode left the
  // photo walls and their lightmaps on while the game said puts (60 ms
  // apart, measured by the code judge). Returns false when superseded.
  async _applyFacade(t) {
    const f = this.facade;
    const root = t.root;
    const plan = await Promise.all(t.mats.map(async (e) => {
      const ent = e.entries.find((x) => x.lighting === 'sol' && x.variant === f) || e.entries.find((x) => x.lighting === 'sol' && (x.variant === null || x.variant === undefined));
      return [e, ent ? await this._lightmap(t, ent.file) : null];
    }));
    if (f !== this.facade || !t.root || t.root !== root) return false;
    for (const [e, lm] of plan) {
      const tex = lm ? lm.tex : null;
      if (tex !== e.m.lightMap) {
        e.m.lightMap = tex;
        e.m.userData.bakedOnly = !!tex;
        e.m.lightMapIntensity = Math.PI * e.albedo * (lm ? lm.scale : 1);
        e.m.needsUpdate = true;
      }
    }
    for (const o of t.variantNodes || []) o.visible = o.userData.variant === f;
    for (const pm of t.photoMats || []) {
      if (f === 'foto' && pm.m.map === pm.stub) {
        const tex = await sharedTexture(this.shared, pm.url);
        if (tex && this.facade === 'foto' && t.root === root) { pm.m.map = tex; pm.m.needsUpdate = true; }
      } else if (f !== 'foto' && pm.m.map !== pm.stub) {
        const tex = pm.m.map;
        pm.m.map = pm.stub; pm.m.needsUpdate = true;
        if (tex) { tex.dispose(); this.shared.delete(pm.url); if (tex.image && tex.image.close) tex.image.close(); }
      }
    }
    return this.facade === f;
  }

  // ---------------------------------------------------------------- per frame
  stop() { this._stopped = true; cancelAnimationFrame(this._raf); }

  _tick(dt) {
    this._t += dt;
    const f = this.focus || this.camFocus;
    if (!f) return;
    if (this.catcher) this.catcher.position.set(Math.round(f.x / 8) * 8, 0.012, Math.round(f.z / 8) * 8);
    const tn = RYCK.on ? performance.now() : 0;
    if (this.nav.recentre(f.x, f.z) && RYCK.on) note('navfönstret flyttas', performance.now() - tn);
    this._fadeStep(Math.min(dt, 0.1));
    // reveal one mesh and upload one lightmap per frame
    const t0 = performance.now();
    const fast = this.lead ? LEAD_REVEAL : 1;
    let up = null;
    for (let k = 0; k < fast && this._uploads.length; k++) {
      up = this._uploads.shift();
      // (a texture queued by _aheadAdd whose tile was dropped meanwhile may be freed: left to its first draw)
      const of = up.userData && up.userData.aheadOf;
      if (of) { up.userData.aheadOf = null; if (!of.root) { up = null; continue; } }
      if (this.renderer) this.renderer.initTexture(up);
    }
    let rv = null;
    for (let k = 0; k < REVEAL_PER_FRAME * fast && this._reveal.length; k++) {
      // the hills' splitting has a budget per frame: the rest waits for the next
      if (this.terrain && k > 0 && !this._reveal[0].obj.userData.onHills && performance.now() - t0 > HILLS_MS) break;
      rv = this._reveal.shift();
      if (this.terrain) this._onHills(rv.obj);
      rv.obj.visible = rv.vis();
      if (rv.obj.visible) this._aheadAdd(rv.tile, rv.obj);
      if (rv.last) this._shown(rv.tile);
    }
    this._aheadStep(fast, dt);
    inFrame(performance.now() - t0);   // (this frame's own stepped work: off the budget of the work after it, budget.js)
    // rooms are seen only through their doors: drawn when the camera is near the tile
    const cf = this.camFocus || f;
    for (const t of this.tiles) {
      if (!t.intNodes || !t.intNodes.length) continue;
      const near = this._dist(t, cf.x, cf.z) < INTERIOR_R || (this._cut && t.interiorIds && t.interiorIds.has(this._cut.id));
      if (near !== t.intOn) { t.intOn = near; for (const o of t.intNodes) o.visible = near; }
    }
    if (rv || up) this.stats.revealMs.push(performance.now() - t0);
    if (RYCK.on && (rv || up)) { if (up) note('ljuskarta laddas upp'); if (rv) note('nät visas', performance.now() - t0); }
    if (this.stats.revealMs.length > 600) this.stats.revealMs.splice(0, 300);
    if (this._t < 0.25) return;
    this._t = 0;
    this._stream(f);
  }

  // The game holds the streaming at the start's tiles until its title is up
  // (main.js calls release()): streaming on during the boot took 31.8 MB of
  // tiles before the title instead of the 4 tiles' 12 (docs/integration-utseende.md).
  hold() { this._held = true; }
  release() { this._held = false; }

  _stream(f) {
    const c = this.camFocus || f;
    const ld = this.lead;
    for (const t of this.tiles) { t.dist = Math.min(this._dist(t, f.x, f.z), this._dist(t, c.x, c.z)); if (ld) t.dist = Math.min(t.dist, this._dist(t, ld.x, ld.z)); }
    // (over bits: a tile is lifted by the ground in the window, so one that is not wholly in it waits, or goes)
    if (this.bits && this.nav.full) {
      const n = this.nav, x0 = n.fx0, z0 = n.fz0, x1 = x0 + n.nx * BIT_M, z1 = z0 + n.nz * BIT_M;
      for (const t of this.tiles) if ((t.x0 < x0 && !n.fitX) || (t.x1 > x1 && !n.fitX) || (t.z0 < z0 && !n.fitZ) || (t.z1 > z1 && !n.fitZ)) t.dist = Infinity;
    }
    const loading = this.tiles.filter((t) => t.state === 'loading').length;
    const R = this._held ? INITIAL_R : LOAD_R;
    const now = performance.now();
    const want = this.tiles.filter((t) => t.state === 'idle' && t.dist < R && !(t.retryAt > now)).sort((a, b) => a.dist - b.dist);
    for (const t of want.slice(0, Math.max(0, MAX_LOADING - loading))) this._loadTile(t, false);
    for (const t of this.tiles) if ((t.state === 'shown' || t.state === 'ready') && !t.leaving && t.dist > DROP_R) this._drop(t);
  }

  async _loadTile(t, now) {
    t.state = 'loading';
    const t0 = performance.now();
    try {
      const fb = now && this._firstBytes;
      const gltf = await (t.part ? t.part.loader : this.loader).loadAsync((t.part ? t.part.base : this.base) + t.glb, fb ? (e) => fb(t, e.loaded) : undefined);
      const tp = RYCK.on ? performance.now() : 0;
      const root = gltf.scene;
      root.name = 'tile_' + t.id;
      t.variantNodes = [];
      t.photoMats = null;
      t._matCache = null;
      t.mats = [];
      t.intNodes = [];
      t.intOn = true;
      t.interiorIds = new Set(t.interiors || []);
      // drawn at once before the title and near her, else faded in once all its meshes are up
      t.fadeU = { value: !now && t.sil && t.sil.visible && t.dist > FADE_NEAR ? 0 : 1 };
      root.traverse((o) => {
        const v = o.userData && o.userData.variant;
        if (v === 'puts' || v === 'foto') t.variantNodes.push(o);
        if (/int_caps$/.test(o.name || '')) o.userData.cameraIgnore = true;
        if (/(interiors|int_props|int_caps)$/.test(o.name || '')) { o.userData.interior = true; t.intNodes.push(o); }
      });
      root.updateMatrixWorld(true);
      root.userData.terrSkip = true;   // its materials go onto the hills in addDitherHole
      if (this.disposed) { t.root = root; this._dispose(t); return; }
      const meshes = [];
      root.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) this._prepareMesh(t, o);
      // the rooms' ceilings (level.js buildCeilings), shown and hidden with the rooms
      if (t.interiorIds.size && t.intNodes.length) {
        // (a room with vaults of its own in the tile, Storkyrkan, gets no flat ceiling)
        const ceil = buildCeilings((this.interiors || []).filter((it) => t.interiorIds.has(it.id) && !it.vaults), plasterMap(root));
        if (ceil) {
          root.add(ceil);
          ceil.updateMatrixWorld(true);
          t.intNodes.push(ceil);
          ceil.traverse((o) => { if (o.isMesh) meshes.push(o); });
        }
      }
      // the hills: the tiles before the title at once, the rest in steps after the frames, below
      if (this.terrain && now) for (const o of meshes) this._onHills(o);
      t.root = root;
      if (RYCK.on) note('del tolkad och förberedd', performance.now() - tp);
      if (t.state !== 'loading') return;   // dropped meanwhile
      // F during the decode: the newest facade is applied again until it holds
      for (let k = 0; k < 4 && !(await this._applyFacade(t)) && t.root; k++);
      if (this.terrain && !now) {
        await this._hillsAhead(t, root, meshes);
        if (t.root !== root) return;   // dropped meanwhile (and perhaps asked for again: that load has the tile)
      }
      if (BOXES_ON && !now) {
        await this._boxesAhead(t, root);
        if (t.root !== root) return;
      }
      // compile the programs off the frame where the driver allows it
      if (this.renderer && this.camera && this.scene && this.renderer.compileAsync && !now) {
        root.visible = true;
        // (dispose() leaves a tile being compiled to the line below: three checks each of its
        // materials' programs in a timer, and a material freed meanwhile threw "isReady" there)
        t.compiling = true;
        await this.renderer.compileAsync(root, this.camera, this.scene).catch(() => {});
        t.compiling = false;
      }
      if (t.state !== 'loading') { this._dispose(t); return; }
      this.group.add(root);
      // static: the frame's walk of the scene's matrices (terrain.js worldMatrices) passes the tile's
      // thousands of objects by. (Three's own updateMatrixWorld walks them all the same, since 0.172
      // at the latest; nothing moves a tile's nodes after this, and what is added to the root later
      // must make its own matrices, as the ceilings above do.)
      root.updateMatrixWorld(true);
      root.matrixWorldAutoUpdate = false;
      this.stats.loads++;
      this.stats.bytes += (t.glb_bytes || 0) + (t.lm_bytes || 0);
      this.stats.loadMs.push(Math.round(performance.now() - t0));
      if (now) {
        for (const o of meshes) { o.visible = this._visibleFor(o); if (o.visible) this._aheadAdd(t, o); }
        this._shown(t);
      } else {
        // the meshes one per frame (first draw uploads the buffers), the silhouette until the last
        for (const o of meshes) o.visible = false;
        meshes.forEach((o, i) => this._reveal.push({ obj: o, tile: t, last: i === meshes.length - 1, vis: () => this._visibleFor(o) }));
        if (!meshes.length) this._shown(t);
        t.state = 'ready';
      }
    } catch (e) {
      if (this.disposed) return;
      // a dropped connection or a decode error: try again with backoff (2, 4,
      // 8 s), and only after 4 failures give up loudly. A single reset left a
      // tile out for the rest of the session while ready() said done.
      if (t.root) this._dispose(t);
      t.fails = (t.fails || 0) + 1;
      this.stats.failures = (this.stats.failures || 0) + 1;
      if (t.fails >= 4) { t.state = 'failed'; console.error('tile ' + t.id + ' failed ' + t.fails + ' times', e); }
      else { t.state = 'idle'; t.retryAt = performance.now() + Math.min(30000, 1000 * 2 ** t.fails); console.warn('tile ' + t.id + ' retry ' + t.fails, e && e.message || e); }
    }
  }

  // Only o's own variant: a variant group's meshes follow the group, which
  // _applyFacade and _shown switch (docs/integration-utseende.md 1: with the
  // parents' variant here the photo facade showed empty blocks).
  // A mesh's long triangles split and its bounds lifted (terrain.js), once.
  _onHills(o) {
    if (o.userData.onHills) return;
    o.userData.onHills = true;
    const ts = performance.now();
    if (subdivideLong(o)) this.stats.split = (this.stats.split || 0) + 1;
    // near a party wall each vertex stands on its own house's level, not on a blend of two (terrain.js)
    // (a roof hangs out over its footprint and a room's cut lies level in it: they ride in whole pieces)
    const tf = performance.now();
    if (houseFix(o, WHOLE_PIECES.test((o.material && o.material.name) || ''))) this.stats.houseFix = (this.stats.houseFix || 0) + 1;
    else evenFix(o.geometry);   // (zeros from the shared array: one vertex format for every city mesh, terrain.js)
    const fm = performance.now() - tf;   // (its share of the time below, for scripts/husniva_tid.mjs)
    this.stats.fixMs = (this.stats.fixMs || 0) + fm;
    this.stats.fixMax = Math.max(this.stats.fixMax || 0, fm);     // the longest stretch in one go: here a whole mesh
    this.stats.fixMesh = Math.max(this.stats.fixMesh || 0, fm);   // the longest mesh, in one go or in steps (_hillsAhead)
    liftBounds(o);
    const ms = performance.now() - ts;
    this.stats.splitMs = (this.stats.splitMs || 0) + ms;
    this.stats.splitMax = Math.max(this.stats.splitMax || 0, ms);
  }

  // A streamed tile's meshes on the hills before it is revealed, HILLS_AHEAD_MS
  // of work after each drawn frame: the long triangles split, then the houses'
  // own levels, then the bounds, as _onHills does them. (Done at the reveal, as
  // it was, one large mesh took a whole frame and more: 40 ms for a street
  // mesh's split, a 50 ms frame, scripts/ryck.mjs; 18 ms for a facade's house
  // levels, 72 to 75 with the CPU slowed four times, scripts/husniva_tid.mjs.
  // What is left when the tile is revealed, _tick does.)
  async _hillsAhead(t, root, meshes) {
    const st = this.stats;
    let t0 = performance.now(), ms = 0;
    // in the line of the work after the frame (budget.js): the nearer the tile, the sooner it is needed
    const job = workJob('backar och husnivåer', HILLS_AHEAD_MS, () => t.dist / 20);
    // one generator run to its end, a pause after each HILLS_AHEAD_MS of work; null when the tile was dropped meanwhile.
    // own: this generator's share of the time, by mesh (the houses' levels: stats.fixMs and fixMax, the longest stretch in one go)
    const run = async (it, what, own) => {
      let o0 = performance.now();
      for (;;) {
        const r = it.next();
        if (r.done) { if (own) { const d = performance.now() - o0; own.ms += d; own.max = Math.max(own.max, d); } return r; }
        if (job.due()) {
          const now = performance.now();
          ms += now - t0;
          st.splitMax = Math.max(st.splitMax || 0, now - t0);
          if (own) { own.ms += now - o0; own.max = Math.max(own.max, now - o0); }
          if (RYCK.on && now - t0 > 0.2) note(what, now - t0);
          await job.rest();
          if (this.disposed || t.root !== root || t.state !== 'loading') return null;
          t0 = o0 = performance.now();
        }
      }
    };
    try {
      for (const o of meshes) {
        if (o.userData.onHills) continue;
        let r = await run(subdivideSteps(o), 'backarnas delning', null);
        if (!r) return;
        if (r.value) st.split = (st.split || 0) + 1;
        // near a party wall each vertex stands on its own house's level (terrain.js), in steps too
        const own = { ms: 0, max: 0 };
        r = await run(houseFixSteps(o, WHOLE_PIECES.test((o.material && o.material.name) || '')), 'husens nivåer', own);
        if (!r) return;
        if (r.value) st.houseFix = (st.houseFix || 0) + 1;
        else evenFix(o.geometry);   // (zeros from the shared array, as _onHills: one vertex format for every city mesh, terrain.js)
        st.fixMs = (st.fixMs || 0) + own.ms;
        st.fixMax = Math.max(st.fixMax || 0, own.max);
        st.fixMesh = Math.max(st.fixMesh || 0, own.ms);
        liftBounds(o);
        o.userData.onHills = true;
      }
    } finally { job.end(); }
    const rest = performance.now() - t0;
    st.splitMax = Math.max(st.splitMax || 0, rest);
    st.splitMs = (st.splitMs || 0) + ms + rest;
  }

  // The bounding box of each geometry of a streamed tile, in steps after the frames like the hills
  // above. The camera's proxy asks what a tile's meshes cover (game/camera/proxy.js tileBox,
  // Box3.setFromObject) in the frame where it first counts the tile, and three makes a geometry's
  // box on its first use: every vertex of the tile passed in that frame's update() (23 to 25 ms
  // with the CPU slowed four times against 8 to 9, hornkamera 2026-12-21). Made here they are the
  // same boxes by the same code (Box3.expandByObject's choice of box), made earlier: after the
  // hills' splitting, which makes the geometry anew, and before the tile is shown.
  async _boxesAhead(t, root) {
    const st = this.stats, list = [];
    root.traverse((o) => { if (o.geometry) list.push(o); });
    let t0 = performance.now();
    const job = workJob('delens lådor', HILLS_AHEAD_MS, () => t.dist / 20);
    try {
      for (const o of list) {
        if (o.boundingBox !== undefined) { if (o.boundingBox === null) o.computeBoundingBox(); }
        else if (o.geometry.boundingBox === null) { o.geometry.computeBoundingBox(); st.boxes = (st.boxes || 0) + 1; }
        if (job.due()) {
          const now = performance.now();
          st.boxMs = (st.boxMs || 0) + now - t0;
          st.boxMax = Math.max(st.boxMax || 0, now - t0);
          if (RYCK.on && now - t0 > 0.2) note('delens lådor', now - t0);
          await job.rest();
          if (this.disposed || t.root !== root || t.state !== 'loading') return;
          t0 = performance.now();
        }
      }
    } finally { job.end(); }
    st.boxMs = (st.boxMs || 0) + performance.now() - t0;
  }

  // A shown mesh's vertex buffers to the GPU before its first draw. three uploads a geometry
  // the first time its mesh is in view: a tile revealed behind her, or behind the houses, went
  // up whole in the frame she turned or came round the corner (544 geometries and 36 MB in one
  // frame on Västerlånggatan, 106 MB in the frame the game starts: scripts/ryck.mjs). Here the
  // buffers of the tiles near her go up AHEAD_BYTES a frame, nearest tile first, through a scene
  // of stand-ins that share the geometries and draw nothing (their material is not visible:
  // three updates a mesh's buffers before it looks at the material). The index buffers still go
  // up at the first draw, and the other facade's meshes when it is chosen.
  _aheadAdd(t, o) {
    if (!AHEAD_ON) return;
    // its textures too, one a frame with the lightmaps (_tick): the 31 textures of the streets
    // round her went up in the frame the game starts, 45 MB (the title's camera looks elsewhere)
    const seen = this._texAhead || (this._texAhead = new WeakSet());
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      for (const k of AHEAD_MAPS) { const tx = m[k]; if (tx && tx.image && !seen.has(tx)) { seen.add(tx); tx.userData.aheadOf = t; this._uploads.push(tx); } }
    }
    // (a room's mesh: under one of the tile's room groups)
    if (o.userData.aheadRoom === undefined) { let room = false; for (let p = o.parent; p && !room; p = p.parent) room = t.intNodes.includes(p); o.userData.aheadRoom = room; }
    (t.ahead || (t.ahead = [])).push(o);
    t.aheadKey = null;
    (this._aheadTiles || (this._aheadTiles = new Set())).add(t);
  }
  // The baked cells she can be in next (AHEAD above), with a number that changes when they do; null when
  // the bake is not in use here (every shown mesh, as before), AHEAD_OFF off the baked ground,
  // AHEAD_WAIT until the bake is in.
  _aheadCells(dt) {
    const pv = this.aheadPvs, f = this.focus || this.camFocus, c = this.camFocus || f;
    if (AHEAD_ALL || !pv || !pv.aheadCells || !f) return null;
    const a = this._aheadAt || (this._aheadAt = { x: f.x, z: f.z, vx: 0, vz: 0, q: '', see: null });
    if (dt > 0) {
      const k = Math.min(1, dt * 5);
      a.vx += (Math.max(-30, Math.min(30, (f.x - a.x) / dt)) - a.vx) * k; a.vz += (Math.max(-30, Math.min(30, (f.z - a.z) / dt)) - a.vz) * k;
      a.x = f.x; a.z = f.z;
    }
    const sp = Math.hypot(a.vx, a.vz), dir = sp > 1 ? Math.round(Math.atan2(a.vz, a.vx) * 8 / Math.PI) : 99;
    // (the way the camera looks: from it to her)
    const vx = f.x - c.x, vz = f.z - c.z, vd = AHEAD.VIEW > 0 && vx * vx + vz * vz > 0.25 ? Math.round(Math.atan2(vz, vx) * 8 / Math.PI) : 99;
    // (looked up again for every half metre moved: a cell's edge is met at once)
    const q = Math.floor(c.x * 2) + ',' + Math.floor(c.z * 2) + ',' + Math.floor(f.x * 2) + ',' + Math.floor(f.z * 2) + ',' + dir + ',' + Math.ceil(sp * AHEAD.LEAD / 4) + ',' + vd + ',' + this.facade;
    if (q === a.q) return a.see;
    a.q = q;
    const pts = [[c.x, c.z, AHEAD.RING], [f.x, f.z, AHEAD.RING]];
    if (dir !== 99) { const ux = Math.cos(dir * Math.PI / 8), uz = Math.sin(dir * Math.PI / 8), far = Math.ceil(sp * AHEAD.LEAD / 4) * 4; for (let d = 4; d <= far; d += 4) pts.push([f.x + ux * d, f.z + uz * d, 0]); }
    if (vd !== 99) { const ux = Math.cos(vd * Math.PI / 8), uz = Math.sin(vd * Math.PI / 8); for (let d = 4; d <= AHEAD.VIEW; d += 4) pts.push([f.x + ux * d, f.z + uz * d, 0]); }
    const cells = pv.aheadCells(this, pts);
    if (cells === 'wait') { a.q = ''; return AHEAD_WAIT; }   // the bake's index is on its way: nothing goes up yet
    if (!cells) a.see = null;
    else if (!cells.length) a.see = AHEAD_OFF;
    else { const ck = cells.join(','); if (ck !== a.ck || !a.see || !a.see.cells) { a.ck = ck; a.see = { key: (a.n = (a.n || 0) + 1), cells }; } }
    return a.see;
  }
  // The tile's waiting meshes that may go up now, moved to t.aheadGo; again only when what decides changed.
  _aheadPick(t, see, c) {
    const d = c ? this._dist(t, c.x, c.z) : 1e9, rooms = d < AHEAD.ROOMS;
    // every shown mesh, as before: where the bake does not decide
    const all = AHEAD_ALL || !see || (this._cut ? d < AHEAD.OPEN : see === AHEAD_OFF);
    const key = (see ? see.key : 0) * 8 + (all ? 4 : 0) + (t.intOn ? 2 : 0) + (rooms ? 1 : 0);
    const go = t.aheadGo || (t.aheadGo = []);
    if (t.aheadKey === key || !t.ahead.length || see === AHEAD_WAIT) return go;
    let mask = null;
    if (!all) {
      if (see === AHEAD_OFF) { t.aheadKey = key; return go; }   // (in a room: the tiles beyond OPEN wait)
      mask = this.aheadPvs.aheadMask(t, see.cells);
      if (mask === 'wait') return go;
    }
    t.aheadKey = key;
    const keep = [];
    for (const o of t.ahead) {
      const seen = !mask || this.aheadPvs.aheadSees(t, mask, o);
      if (all || (o.userData.aheadRoom ? rooms || (t.intOn && seen) : seen)) go.push(o); else keep.push(o);
    }
    t.ahead = keep;
    return go;
  }
  // Textures of things that are not tiles (the people's and the dinosaurs' atlases, shown first in
  // the frame the game starts: 31 textures, 45 MB, scripts/ryck.mjs), in the same queue: one a frame.
  warmTextures(roots) {
    if (!AHEAD_ON) return;
    const seen = this._texAhead || (this._texAhead = new WeakSet());
    for (const root of roots) root.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        for (const k of AHEAD_MAPS) { const tx = m[k]; if (tx && tx.image && !seen.has(tx)) { seen.add(tx); this._uploads.push(tx); } }
      }
    });
  }
  _aheadStep(fast = 1, dt = 0) {
    const set = this._aheadTiles;
    if (!set || !set.size || !this.renderer) return;
    const see = this._aheadCells(dt), cam = this.camFocus || this.focus;
    let t = null;
    for (const q of set) {
      if (!q.root || !q.ahead || (!q.ahead.length && !(q.aheadGo && q.aheadGo.length))) { set.delete(q); q.ahead = null; q.aheadGo = null; q.aheadKey = null; continue; }
      if (q.dist < AHEAD_R && this._aheadPick(q, see, cam).length && (!t || q.dist < t.dist)) t = q;
    }
    if (!t) return;
    const W = this._warm || (this._warm = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(), mat: new THREE.MeshBasicMaterial({ visible: false }), none: new THREE.BufferGeometry(), sent: new WeakSet(), pool: [] });
    let bytes = 0, n = 0;
    while (t.aheadGo.length && (n === 0 || bytes < AHEAD_BYTES * fast)) {
      const o = t.aheadGo.shift(), g = o.geometry;
      if (!g || !o.visible) continue;
      // (an array is counted the first time it goes up: the zeros every mesh without a level fix shares, terrain.js evenFix, are 2 MB once)
      for (const k in g.attributes) { const a = g.attributes[k], arr = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!W.sent.has(arr)) { W.sent.add(arr); bytes += arr.byteLength; } }
      let m = W.pool[n];
      if (!m) { m = W.pool[n] = new THREE.Mesh(g, W.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; W.scene.add(m); }
      m.geometry = g; m.visible = true;
      n++;
    }
    if (!n) return;
    const r = this.renderer, info = r.info, ar = info.autoReset, ac = r.autoClear;
    // (nothing is drawn or cleared, and the frame's counts in renderer.info stay the game's)
    info.autoReset = false; r.autoClear = false;
    try { r.render(W.scene, W.cam); } finally { info.autoReset = ar; r.autoClear = ac; }
    for (let i = 0; i < n; i++) { W.pool[i].visible = false; W.pool[i].geometry = W.none; }
    this.stats.aheadMB = (this.stats.aheadMB || 0) + bytes / 1048576;
    if (RYCK.on) note('nät laddas upp i förväg', 0, n);
  }

  _visibleFor(o) {
    const v = o.userData && o.userData.variant;
    return !(v === 'puts' || v === 'foto') || v === this.facade;
  }

  _shown(t) {
    t.state = 'shown';
    if (RYCK.on) note('del visas');
    if (t.fadeU && t.fadeU.value < 1 && t.sil && this.silMat) this._fade(t, 1);
    else {
      if (t.fadeU) t.fadeU.value = 1;
      if (t.sil) t.sil.visible = false;
    }
    // a facade switch while the meshes were revealed
    for (const o of t.variantNodes || []) o.visible = o.userData.variant === this.facade;
  }

  _prepareMesh(t, o) {
    o.castShadow = false;
    o.receiveShadow = false;
    o.matrixAutoUpdate = false;
    let lmEntries = null, vcScale = 1, node = null, flat = false;
    for (let p = o; p; p = p.parent) {
      // the church room stands on a level floor of its own (terrain.js setFlatZone) and is drawn as baked, unlit
      if (/kyrka_int_props$/.test(p.name || '')) flat = true;
      if (p.userData && p.userData.lm && !lmEntries) {
        try { lmEntries = typeof p.userData.lm === 'string' ? JSON.parse(p.userData.lm) : p.userData.lm; } catch { lmEntries = null; }
      }
      if (p.userData && p.userData.vc_scale) vcScale = p.userData.vc_scale;
      if (!node && p.name) node = p.name;
    }
    const base = (n) => (n || '').replace(/\.\d+$/, '');
    const props = flat || /int_props$/.test(node || '');
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    // One converted material per glTF material and lightmap set in the tile,
    // not one per mesh: 2 837 materials for 3 357 meshes made three switch
    // material (and upload its uniforms) on nearly every draw (performance
    // judge, 2026-10-30).
    const cache = t._matCache || (t._matCache = new Map());
    const lmKey = lmEntries ? JSON.stringify(lmEntries) : '';
    const out = mats.map((m0) => {
      const key = m0.uuid + '|' + (props ? 'p' + vcScale : '') + (flat ? 'f' : '') + '|' + lmKey;
      let m = cache.get(key);
      if (!m) { m = this._convertMat(t, m0, props, lmEntries, vcScale, base, flat); cache.set(key, m); }
      return m;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
    for (const m of out) m.tileFade = t.fadeU;
  }

  _convertMat(t, m0, props, lmEntries, vcScale, base, flat = false) {
    {
      const bn = base(m0.name);
      let m = m0;
      if (props && bn !== 'glass') {
        // int_window: the church's windows from inside, daylight behind clear glass, drawn as light
        const glow = bn === 'int_lamp' || bn === 'int_window' || bn === 'int_rose';
        m = new THREE.MeshBasicMaterial({ name: m0.name, map: m0.map || null, vertexColors: !glow, side: THREE.DoubleSide });
        if (bn === 'int_lamp') m.color.setRGB(1.7, 1.3, 0.85); else if (bn === 'int_window') m.color.setRGB(1.5, 1.55, 1.6); else if (bn === 'int_rose') m.color.setRGB(0.5, 0.42, 1.5); else m.color.setScalar(vcScale);
        if (flat) m.userData.terrFlat = true;   // before addDitherHole: terrainize reads it at compile
        m.userData.nearFade = !flat;   // the lampshades near the camera (addDitherHole); not the church's pillars
        addDitherHole(m);
        return m;
      }
      if (bn === 'int_cut') {
        m = new THREE.MeshBasicMaterial({ name: m0.name, color: new THREE.Color(0.075, 0.066, 0.058) });
        addDitherHole(m);
        return m;
      }
      if (bn === 'glass' || bn === 'shopglass') {
        m = glassMaterial(m0, bn === 'shopglass', this.envTex);
        addDitherHole(m);
        return m;
      }
      // aged surfaces (look.js WEATHER_GLSL), lightmapped or not (the upper
      // floors' 'hi' nodes have no lightmap); the photo facades have their own
      const wk = params.get('vittring') === '0' ? undefined : WEATHER_KIND[bn] ?? (/^ground/.test(bn) ? 9 : undefined);
      if (lmEntries) {
        m = m0.clone();
        if (wk !== undefined) m.userData.weather = wk;
        m.metalness = 0;
        t.mats.push({ m, entries: lmEntries, albedo: (t.part ? t.part.lmScale : this.lmScale)[bn] ?? 1 });
      }
      else if (wk !== undefined) m.userData.weather = wk;
      // the lampshades and their cords fade near the camera inside the cut
      // house (addDitherHole). They reach here, not the props branch above:
      // the props test reads the nearest named node, and the tile's
      // primitives are named (mesh_4_1)
      if (bn === 'int_lamp' || bn === 'metal') { if (m === m0) m = m0.clone(); m.userData.nearFade = true; }
      if ((t.part ? t.part.envNames : this.envNames).has(bn) && this.envTex) { m.envMap = this.envTex; m.envMapIntensity = 1; }
      if (m.map && m.map.userData && m.map.userData.lazyUrl) (t.photoMats = t.photoMats || []).push({ m, url: m.map.userData.lazyUrl, stub: m.map });
      addDitherHole(m);
      return m;
    }
  }

  // A tile's lightmap: WebP decoded off the main thread, sRGB (8 bits of irradiance / scale).
  _lightmap(t, file) {
    t.lmCache = t.lmCache || {};
    if (!t.lmCache[file]) {
      const meta = (t.lm || {})[file];
      if (!meta) return Promise.resolve(null);
      const cache = t.lmCache;
      t.lmCache[file] = bitmapLoader.loadAsync((t.part ? t.part.base : this.base) + meta.file).then((bmp) => {
        if (t.lmCache !== cache || this.disposed) { if (bmp.close) bmp.close(); return null; }   // the tile was dropped meanwhile
        const tex = new THREE.Texture(bmp);
        tex.flipY = false;
        tex.channel = 1;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
        t.lmTex.push(tex);
        this._uploads.push(tex);
        return { tex, scale: meta.scale };
      }).catch((e) => { console.warn('lightmap ' + file, e.message || e); return null; });
    }
    return t.lmCache[file];
  }

  // Everything the area holds, for the switch to another (region.js, main.js
  // enterRegion): the tiles with their lightmaps, the shared textures, the
  // silhouette, the shadow catcher, the nav window and the loop (the water is the game's).
  // A tile still loading disposes itself when it comes in. The terrain is
  // reset to flat (terrain.js is global).
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    for (const t of this.tiles) { if (!t.compiling) this._dispose(t); t.state = 'disposed'; }
    this._reveal = []; this._uploads = [];
    const seen = new Set();
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
        if (seen.has(m)) continue;
        seen.add(m);
        m.dispose();
      }
    });
    if (this.silMat) this.silMat.dispose();
    for (const p of this.shared.values()) p.then((tx) => { if (tx) { tx.dispose(); if (tx.image && tx.image.close) tx.image.close(); } });
    this.shared.clear();
    if (this.group.parent) this.group.parent.remove(this.group);
    this.group.clear();
    if (this.terrain) resetTerrain();
    this.terrain = null;
    if (this.nav) { this.nav.full = null; this.nav.flab = null; this.nav.saved = null; this.nav._walk2 = null; this.nav.onShift = []; this.nav.mask = new Uint8Array(1); this.nav.comp = null; this.nav._qs = null; this.nav.hide = null; }
    this.silhouette = null; this.catcher = null; this.loader = null; this.renderer = null; this.camera = null; this.scene = null;
    this.data = null; this.manifest = null; this.tiles = [];
    this.setInside(null);
  }

  _drop(t, now = false) {
    // a shown tile far off fades into its silhouette first (_fadeStep drops it at the end)
    if (!now && t.state === 'shown' && t.sil && t.fadeU && !this.disposed && t.dist > FADE_NEAR) { this._fade(t, -1); return; }
    this._unfade(t);
    this._dispose(t);
    t.state = 'idle';
    if (t.sil) t.sil.visible = true;
    this.stats.drops++;
  }

  // ---------------------------------------------------------------- the cross-fade
  // dir 1: the tile in over its silhouette; -1: the silhouette back over the tile.
  // The tile's block gets a clone of the silhouette's material for the time
  // (the same program) with the complementary pattern.
  _fade(t, dir) {
    if (!this._fading) this._fading = [];
    if (!t.silFade) {
      t.silFade = { tileFade: t.fadeU, mat: this.silMat.clone() };
      t.silFade.mat.tileFade = t.fadeU;
      t.silFade.mat.fadeInv = { value: 1 };
      addDitherHole(t.silFade.mat);
      t.sil.traverse((o) => { if (o.isMesh) o.material = t.silFade.mat; });
    }
    t.sil.visible = true;
    t.fadeDir = dir;
    if (dir < 0) t.leaving = true;
    if (!this._fading.includes(t)) this._fading.push(t);
  }

  _fadeStep(dt) {
    if (!this._fading || !this._fading.length) return;
    for (const t of this._fading.slice()) {
      const u = t.fadeU;
      if (!u || !t.root) { this._unfade(t); continue; }
      u.value = Math.min(1, Math.max(0, u.value + t.fadeDir * dt / FADE_S));
      if (t.fadeDir > 0 && u.value >= 1) { this._unfade(t); if (t.sil) t.sil.visible = false; }
      else if (t.fadeDir < 0 && u.value <= 0) this._drop(t, true);
    }
  }

  _unfade(t) {
    if (this._fading) { const i = this._fading.indexOf(t); if (i >= 0) this._fading.splice(i, 1); }
    t.leaving = false;
    if (!t.silFade) return;
    if (t.sil) t.sil.traverse((o) => { if (o.isMesh) o.material = this.silMat; });
    t.silFade.mat.dispose();
    t.silFade = null;
  }

  _dispose(t) {
    this._unfade(t);
    t.ahead = null; t.aheadGo = null; t.aheadKey = null;
    if (t.root) {
      this.group.remove(t.root);
      const seen = new Set();
      t.root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (seen.has(m)) continue;
          seen.add(m);
          // shared textures stay (one copy for every tile); clones of them free their own slot
          for (const k of ['map', 'emissiveMap', 'alphaMap']) {
            const tx = m[k];
            if (tx && tx.userData.lazyUrl) { tx.dispose(); continue; }   // the photo atlas's 1 x 1 stub is the tile's own
            if (!tx || tx.userData.shared) continue;
            tx.dispose();
            if (tx.userData.url) { this.shared.delete(tx.userData.url); if (tx.image && tx.image.close) tx.image.close(); }
          }
          m.dispose();
        }
      });
    }
    for (const tex of t.lmTex || []) { tex.dispose(); if (tex.image && tex.image.close) tex.image.close(); }
    this._reveal = this._reveal.filter((r) => r.tile !== t);
    this._uploads = this._uploads.filter((x) => !(t.lmTex || []).includes(x));
    t.root = null; t.mats = []; t.lmTex = []; t.lmCache = {}; t.variantNodes = []; t.intNodes = []; t._matCache = null; t.photoMats = null;
  }
}
