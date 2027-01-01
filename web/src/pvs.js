// Precomputed visibility (PVS) for the island's tiles: which meshes can be
// seen from where the camera is, baked offline (scripts/pvs_bake.mjs with
// tests/pvs_bake.js) and looked up in the same frame, without GPU queries.
// The occlusion queries (occlusion.js) answered a frame late in 14 to 34 % of
// frames with the CPU slowed as on an iPad, and every such frame drew
// everything (gren ocklusion-per-mesh, docs/kod.md).
//
// The bake: the ground the camera can be over (within 4.8 m of where she can
// walk, rooms left out, not through house walls) in square cells, each
// sampled on a lattice with its edges at several heights over the hills; from
// every sample the six faces of a cube drawn with one colour per mesh (the
// game's own meshes, lifted by the game's own shader). A cell's set is every
// mesh seen from any of its samples, and its neighbours' (one cell all
// round, for what shows between the samples). Hellre en mesh för mycket.
//
// The files, in the area's folder (assets/city/pvs/, regions/<id>/pvs/):
//   index.json   the cells (origin, size, which are baked, the heights), and
//                per tile its mesh count and GLB size (checked against the
//                loaded tile: a tile rebuilt since the bake is drawn whole)
//   <tile>.bin   per tile, fetched when the tile starts loading: the masks of
//                its meshes that occur and, for every baked cell that sees any
//                of them, which mask (format in parseTile)
//   backdrop.bin the same for the backdrop's meshes (backdrop.js; baked as
//                seen but hiding nothing, its shadow casters always drawn)
//
// In play (game/render.js): the camera's cell decides, the frame it is in.
// A tile no baked cell sees from here is left out with its dressing; of the
// rest, the meshes not in the cell's mask. Not used (the per-tile occlusion
// takes over): off the baked ground (in a room, on the water, under the
// ferry), above or below the baked heights, with the photo facade, with a
// house cut away round her, before the files are in, and for a tile whose
// mesh count is not the bake's (drawn whole). ?pvs=0 off.
import * as THREE from 'three';
import { groundAt } from './terrain.js';

// A tile's meshes in a fixed order, the bake's and the game's (the GLB's
// graph, the ceilings city.js adds last). For the backdrop: its own meshes,
// not Gamla stan's far silhouette that area.js hangs in it on another area.
const _lists = new WeakMap();
export function tileMeshes(root) {
  let a = _lists.get(root);
  if (a) return a;
  a = [];
  const walk = (o) => { if (o.name === 'gamla_stan_far') return; if (o.isMesh) a.push(o); for (const c of o.children) walk(c); };
  walk(root);
  _lists.set(root, a);
  return a;
}
// a mesh's number in that order
const _numbers = new WeakMap();
function meshNumbers(root) {
  let m = _numbers.get(root);
  if (!m) { m = new Map(); tileMeshes(root).forEach((o, i) => m.set(o, i)); _numbers.set(root, m); }
  return m;
}
// What the bake does not decide: shadow casters (the backdrop's barricades:
// a hidden one would take its shadow along) and instanced meshes
export const keepAlways = (o) => o.castShadow || o.isInstancedMesh;

// What a mesh is to the bake: 'occ' hides what is behind it (opaque, both
// sides), 'thin' is seen but hides nothing, 'skip' is never drawn with the
// plaster facade (the photo facade's meshes)
export function meshRole(o) {
  for (let p = o; p; p = p.parent) if (p.userData && p.userData.variant === 'foto') return 'skip';
  const ms = Array.isArray(o.material) ? o.material : [o.material];
  for (const m of ms) {
    if (!m || m.transparent || m.alphaTest > 0 || m.side !== THREE.DoubleSide || m.colorWrite === false || m.opacity < 1 || m.alphaHash) return 'thin';
  }
  return 'occ';
}

// <tile>.bin (little-endian):
//   'PVS1', u16 meshes, u16 masks, u32 cells,
//   masks x ceil(meshes / 8) bytes (bit i: mesh i; mask k is number k + 1),
//   cells as varint gaps (ascending cell numbers, the first from 0),
//   cells x mask number (u8 when masks < 256, else u16)
export function parseTile(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  if (dv.getUint32(0, true) !== 0x31535650) throw new Error('not a PVS1 file');
  const n = dv.getUint16(4, true), nm = dv.getUint16(6, true), nc = dv.getUint32(8, true);
  const MB = (n + 7) >> 3;
  let o = 12;
  const masks = [null];
  for (let k = 0; k < nm; k++) { masks.push(u8.subarray(o, o + MB)); o += MB; }
  const cells = new Int32Array(nc);
  let c = 0;
  for (let k = 0; k < nc; k++) {
    let v = 0, sh = 0, b;
    do { b = u8[o++]; v += (b & 127) * 2 ** sh; sh += 7; } while (b & 128);
    c += v; cells[k] = c;
  }
  const idx = nm < 256 ? u8.slice(o, o + nc) : new Uint16Array(buf.slice(o, o + 2 * nc));
  return { n, masks, cells, idx };
}

function lookup(d, cell) {
  const a = d.cells;
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1, v = a[m];
    if (v === cell) return d.idx[m];
    if (v < cell) lo = m + 1; else hi = m - 1;
  }
  return 0;
}

function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sphere = new THREE.Sphere(), _v = new THREE.Vector3();

// A shown tile's box for the view test in hide(): round the very spheres three tests its meshes by
// (the geometry's sphere, lifted onto the hills by city.js when the mesh was revealed), so a box out
// of view means every mesh of it would have failed three's own test. null where that does not hold:
// something in the tile is drawn without the test or is no plain mesh.
const _boxes = new WeakMap(), _bb = new THREE.Box3();
function viewBox(root) {
  let b = _boxes.get(root);
  if (b !== undefined) return b;
  b = new THREE.Box3();
  let plain = true;
  root.traverse((o) => {
    if (!plain || o.name === 'gamla_stan_far') return;
    if (o.isLight || o.isPoints || o.isLine || o.isSprite || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh) { plain = false; return; }
    if (!o.isMesh) return;
    if (!o.frustumCulled || !o.geometry) { plain = false; return; }
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    b.union(_sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld).getBoundingBox(_bb));
  });
  if (!plain || b.isEmpty()) b = null;
  _boxes.set(root, b);
  return b;
}

export class PVS {
  constructor({ on = true, backdrop = true } = {}) {
    this.on = on;
    this.backdropOn = backdrop;
    this.level = null;
    this.index = null;
    this.data = new Map();      // tile id -> parsed file, or 'wait', or null (none)
    this.cache = new Map();     // tile id -> { root, cell, hide: [meshes], whole }
    this.hiddenNow = [];
    this.outNow = [];           // tiles out of the camera's view, left out whole this frame
    this._planes = new THREE.Frustum();   // the view hide() saw, for skipped()
    this._skipped = 0;
    this._uncounted = new Set();
    this.stats = { active: false, why: 'ingen nivå', cell: -1, tiles: 0, tilesHidden: 0, tilesOut: 0, meshesHidden: 0, backdropHidden: 0, bytes: 0, files: 0 };
    // (the draws left out, counted when asked for: skipped() below)
    Object.defineProperty(this.stats, 'skipped', { enumerable: true, get: () => this.skipped() });
  }

  _attach(level) {
    if (level === this.level) return;
    this.level = level;
    this.index = null;
    this.data.clear();
    this.cache.clear();
    this.stats.bytes = 0; this.stats.files = 0;
    // (the world of several regions, city.js: nothing baked for it yet, the occlusion queries see for it)
    if (!level || !level.base || !level.tiles || level.world) return;
    this.index = 'wait';
    fetch(level.base + 'pvs/index.json').then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (this.level !== level) return;
      if (!j) { this.index = null; return; }
      const bits = unb64(j.baked);
      this.index = { ...j, bits, tiles: new Map(Object.entries(j.tiles)) };
    }).catch(() => { if (this.level === level) this.index = null; });
  }

  _fetch(level, t) {
    this.data.set(t.id, 'wait');
    fetch(level.base + 'pvs/' + t.id + '.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
      if (this.level !== level) return;
      if (!b) { this.data.set(t.id, null); return; }
      this.stats.bytes += b.byteLength; this.stats.files++;
      this.data.set(t.id, parseTile(b));
    }).catch(() => { if (this.level === level) this.data.delete(t.id); });
  }

  // The camera's baked cell, or -1 with the reason
  _cell(camera) {
    const I = this.index;
    // (the camera's matrix is made by lift(), or not yet this frame on flat ground)
    const p = camera.parent ? camera.getWorldPosition(_v) : camera.position;
    const ci = Math.floor((p.x - I.x0) / I.cell), cj = Math.floor((p.z - I.z0) / I.cell);
    if (ci < 0 || cj < 0 || ci >= I.nx || cj >= I.nz) return [-1, 'utanför'];
    const c = cj * I.nx + ci;
    if (!((I.bits[c >> 3] >> (c & 7)) & 1)) return [-1, 'obakad cell'];
    const h = p.y - groundAt(p.x, p.z);
    if (h < I.hmin || h > I.hmax) return [-1, 'höjd ' + h.toFixed(1)];
    return [c, ''];
  }

  // Before the scene's draw (after lift: the camera where it is drawn from).
  // True when the bake decided this frame; false: nothing hidden, the
  // per-tile occlusion decides.
  hide(level, camera, dressing = null, backdrop = null) {
    this.hiddenNow.length = 0;
    this.outNow.length = 0;
    this._uncounted.clear();
    this._skipped = 0;
    const st = this.stats;
    st.active = false; st.tilesHidden = 0; st.tilesOut = 0; st.meshesHidden = 0; st.backdropHidden = 0; st.cell = -1;
    if (!this.on) { st.why = 'av'; return false; }
    this._attach(level);
    const I = this.index;
    // the files load with the tiles, also while the bake is not in use
    if (I && I !== 'wait') {
      for (const t of level.tiles) if (t.state !== 'idle' && t.state !== 'disposed' && t.state !== 'failed' && !this.data.has(t.id) && I.tiles.has(t.id)) this._fetch(level, t);
      if (backdrop && !this.data.has('backdrop') && I.tiles.has('backdrop')) this._fetch(level, { id: 'backdrop' });
    }
    if (!I || I === 'wait') { st.why = I ? 'väntar' : 'ingen bakning'; return false; }
    if (level.facade !== I.facade) { st.why = 'fasad'; return false; }
    if (level._cut || level.inside) { st.why = 'inne'; return false; }
    const [cell, why] = this._cell(camera);
    if (cell < 0) { st.why = why; return false; }
    st.active = true; st.why = ''; st.cell = cell;
    _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this._planes.copy(_frustum);
    this._skipped = -1;
    let n = 0;
    for (const t of level.tiles) {
      // (a dropped tile's entry goes with it: the entry holds the tile's root and its hidden meshes, and kept
      // every dropped tile's whole tree, with the arrays of each geometry, until the tile came back: with the
      // camera's memo (game/camera/proxy.js tileBox) that was 800 MB over a walk round Gamla stan, 2027-01-01)
      if (!t.root) { if (this.cache.has(t.id)) this.cache.delete(t.id); continue; }
      if (!t.root.parent || (t.state !== 'shown' && t.state !== 'ready')) continue;
      n++;
      const d = this.data.get(t.id);
      if (!d || d === 'wait') continue;   // not in yet, or not baked: drawn whole
      const meshes = tileMeshes(t.root);
      const bk = this.index.tiles.get(t.id);
      if (meshes.length !== d.n || (bk[1] && t.glb_bytes && bk[1] !== t.glb_bytes)) continue;   // rebuilt since the bake
      let e = this.cache.get(t.id);
      if (!e || e.root !== t.root || e.cell !== cell) {
        const k = lookup(d, cell);
        const mask = d.masks[k];
        const hide = [];
        if (mask) { for (let i = 0; i < meshes.length; i++) if (!((mask[i >> 3] >> (i & 7)) & 1)) hide.push(meshes[i]); }
        e = { root: t.root, cell, hide, whole: !mask };
        this.cache.set(t.id, e);
      }
      if (e.whole) {
        if (t.root.visible) { t.root.visible = false; this.hiddenNow.push(t.root); }
        const dg = dressing && (dressing.of ? dressing.of(t) : dressing.byTile && dressing.byTile.get(t.id));
        if (dg && dg.visible) { dg.visible = false; this.hiddenNow.push(dg); this._uncounted.add(dg); }   // (hidden with its tile, never counted among the draws left out)
        st.tilesHidden++;
        continue;
      }
      // A shown tile wholly out of the camera's view is left out as one: three would have tested and
      // dropped each of its meshes, in the scene's draw and again in the shadow's walk (a tile's meshes
      // cast no shadows, city.js), and the masks below would have been walked for nothing. At
      // Stortorget about half the tiles in the scene stand behind or beside the camera (2026-12-12).
      if (t.state === 'shown' && t.root.visible) {
        const box = viewBox(t.root);
        if (box && !_frustum.intersectsBox(box)) { t.root.visible = false; this.outNow.push(t.root); st.tilesOut++; continue; }
      }
      for (const o of e.hide) {
        if (!o.visible) continue;
        let shown = true;
        for (let p = o.parent; p && p !== t.root; p = p.parent) if (!p.visible) { shown = false; break; }
        if (!shown) continue;   // (a far tile's rooms, off with their group)
        o.visible = false;
        this.hiddenNow.push(o);
        st.meshesHidden++;
      }
    }
    st.tiles = n;
    // the backdrop (backdrop.js), baked as one more part: hides nothing, is hidden by the island
    const d = backdrop && this.backdropOn && this.data.get('backdrop');
    if (d && d !== 'wait' && backdrop.parent && backdrop.visible) {
      const meshes = tileMeshes(backdrop);
      if (meshes.length === d.n) {
        let e = this.cache.get('backdrop');
        if (!e || e.root !== backdrop || e.cell !== cell) {
          const mask = d.masks[lookup(d, cell)];
          const hide = [];
          for (let i = 0; i < meshes.length; i++) if (!keepAlways(meshes[i]) && !(mask && ((mask[i >> 3] >> (i & 7)) & 1))) hide.push(meshes[i]);
          e = { root: backdrop, cell, hide };
          this.cache.set('backdrop', e);
        }
        for (const o of e.hide) {
          if (!o.visible) continue;
          let shown = true;
          for (let p = o.parent; p && p !== backdrop; p = p.parent) if (!p.visible) { shown = false; break; }
          if (!shown) continue;
          o.visible = false;
          this.hiddenNow.push(o);
          st.backdropHidden++;
        }
      }
    }
    return true;
  }

  // The draws the bake left out in the view hide() saw (the water weighs its mirror image by the
  // scene's draws, all in: water.js reflect). Counted when asked for, once per frame, from what was
  // hidden: counted at every hide() it was 4 to 6 % of a frame at Stortorget throttled 4x, for a
  // number only the water reads, and only by the quays (2026-12-12). What hide() hid is kept until
  // the next hide() for this; the tiles out of view would have drawn nothing and are not walked.
  skipped() {
    if (this._skipped >= 0) return this._skipped;
    const f = this._planes;
    let k = 0;
    for (const root of this.hiddenNow) {
      if (this._uncounted.has(root)) continue;
      const was = root.visible;
      root.visible = true;
      root.traverseVisible((o) => {
        if (!o.isMesh) return;
        if (o.frustumCulled) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); _sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (!f.intersectsSphere(_sphere)) return; }
        k += Array.isArray(o.material) ? o.material.length : 1;
      });
      root.visible = was;
    }
    this._skipped = k;
    return k;
  }

  // ---- For the upload ahead (city.js _aheadStep): what can be drawn from where she is about to be.
  // The baked cells within r cells of each point of pts ([x, z, r]), at any height; [] when none of the
  // first `own` points stands in a baked cell (off the baked ground: hide() does not decide there);
  // null when the bake is not in use on this level (off, none baked, the other facade); 'wait' until
  // hide() has met the level and the index is in.
  aheadCells(level, pts, own = 2) {
    if (!this.on) return null;
    if (this.level !== level) return 'wait';
    const I = this.index;
    if (I === 'wait') return 'wait';
    if (!I || level.facade !== I.facade) return null;
    const baked = (x, z) => {
      const i = Math.floor((x - I.x0) / I.cell), j = Math.floor((z - I.z0) / I.cell);
      if (i < 0 || j < 0 || i >= I.nx || j >= I.nz) return false;
      const c = j * I.nx + i;
      return !!((I.bits[c >> 3] >> (c & 7)) & 1);
    };
    let on = false;
    for (let k = 0; k < own && k < pts.length && !on; k++) on = baked(pts[k][0], pts[k][1]);
    if (!on) return [];
    const out = [];
    for (const [x, z, r] of pts) {
      const ci = Math.floor((x - I.x0) / I.cell), cj = Math.floor((z - I.z0) / I.cell);
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= I.nx || j >= I.nz) continue;
        const c = j * I.nx + i;
        if (((I.bits[c >> 3] >> (c & 7)) & 1) && !out.includes(c)) out.push(c);
      }
    }
    return out.sort((a, b) => a - b);
  }
  // Of tile t, the meshes that can be drawn from those cells: a bit per mesh in tileMeshes' order;
  // 'wait' while the tile's file is on its way; null when the bake does not decide for the tile (not
  // baked, or built again since: drawn whole, as in hide()).
  aheadMask(t, cells) {
    const I = this.index, d = this.data.get(t.id);
    if (!I || I === 'wait') return null;
    if (d === 'wait' || (d === undefined && I.tiles.has(t.id))) return 'wait';
    if (!d) return null;
    const bk = I.tiles.get(t.id);
    if (tileMeshes(t.root).length !== d.n || (bk[1] && t.glb_bytes && bk[1] !== t.glb_bytes)) return null;
    const out = new Uint8Array((d.n + 7) >> 3);
    let last = 0;
    for (const c of cells) {
      const k = lookup(d, c);
      if (!k || k === last) continue;
      last = k;
      const m = d.masks[k];
      for (let i = 0; i < out.length; i++) out[i] |= m[i];
    }
    return out;
  }
  aheadSees(t, mask, o) { const i = meshNumbers(t.root).get(o); return i === undefined || !!((mask[i >> 3] >> (i & 7)) & 1); }

  restore() {
    for (const o of this.hiddenNow) o.visible = true;
    for (const o of this.outNow) o.visible = true;
    this.outNow.length = 0;
  }
}
