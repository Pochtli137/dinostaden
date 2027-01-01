// Tiles hidden behind nearer houses are not drawn (Kim 2026-11-22 "jobba med
// speed och performance"). From a street in Gamla stan most of the island's
// tiles in view give no pixel at all: at Stortorget 9 of the 14 tiles in the
// frustum, 561 of the level's 986 draw calls (scripts/fart.mjs and an
// occlusion-query probe, 2026-11-22). The draw calls were most of the CPU's
// frame, and an iPad's CPU is the slower part.
//
// How: after the scene is drawn, each tile's box (its meshes' bounds, lifted
// by the hills, a metre wider every way) is drawn into the same depth buffer
// with colour and depth writes off, inside an occlusion query
// (ANY_SAMPLES_PASSED_CONSERVATIVE). A tile whose last answered query passed
// no sample is left out of the next frames' draws until a query says it shows
// again; the answer comes a frame or two late, so a tile coming out from
// behind a corner can show that much late (the box is wider than the tile,
// which takes most of it). Always drawn: a tile whose box holds the camera or
// touches its near plane, a tile just come into the frustum (no answer for
// this view yet), and everything in the water's mirror image (drawn before
// the hiding). Off with ?ockludering=0.
//
//   const occ = new TileOcclusion(renderer)
//   occ.hide(level, camera)    before the scene's draw: the hidden tiles' roots (and dressing) invisible
//   occ.test(camera)           right after the scene's draw, the scene's target still bound
//   occ.restore()              after the frame: everything visible again for the rest of the game

import * as THREE from 'three';
import { liftAt } from './terrain.js';

const MARGIN = 1.0;         // m the box is widened by every way
const NEAR_PAD = 0.5;       // m: a box this near the camera counts as holding it

const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _box = new THREE.Box3(), _v = new THREE.Vector3(), _sphere = new THREE.Sphere();

export class TileOcclusion {
  constructor(renderer, { on = true } = {}) {
    this.renderer = renderer;
    this.on = on;
    this.gl = renderer.getContext();
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    this.per = new Map();       // tile id -> { root, box, mesh, q: [], hidden, inFr }
    this.hiddenNow = [];
    this.stats = { tiles: 0, tested: 0, hidden: 0, skipped: 0, queries: 0 };
  }

  // the tile's box in the world, from its meshes and the hills under it (once per root)
  _boxFor(t) {
    const b = new THREE.Box3();
    t.root.updateMatrixWorld(true);
    t.root.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      _box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      b.union(_box);
    });
    if (b.isEmpty()) return null;
    // the hills lift everything between the ground and the ground under the roofs (terrain.js)
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      const x = b.min.x + (b.max.x - b.min.x) * i / 6, z = b.min.z + (b.max.z - b.min.z) * j / 6;
      for (const v of [liftAt(x, 0, z), liftAt(x, 10, z)]) { if (v < lo) lo = v; if (v > hi) hi = v; }
    }
    if (!(lo <= hi)) { lo = 0; hi = 0; }
    b.min.y += lo; b.max.y += hi;
    b.expandByScalar(MARGIN + 0.5);   // and half a metre for the lift's bilinear steps
    return b;
  }

  _entry(t) {
    let e = this.per.get(t.id);
    if (e && e.root !== t.root) { this._drop(e); e = null; }
    if (!e) {
      const box = this._boxFor(t);
      if (!box) return null;
      const mesh = new THREE.Mesh(this.geo, this.mat);
      box.getCenter(mesh.position);
      box.getSize(mesh.scale);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.onBeforeRender = () => { const q = this.gl.createQuery(); this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE, q); e.q.push(q); this.stats.queries++; };
      mesh.onAfterRender = () => { this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE); };
      this.scene.add(mesh);
      e = { id: t.id, root: t.root, box, mesh, q: [], hidden: false, inFr: false };
      this.per.set(t.id, e);
    }
    return e;
  }

  _drop(e) {
    for (const q of e.q) this.gl.deleteQuery(q);
    this.scene.remove(e.mesh);
    this.per.delete(e.id);
  }

  // the answers come in order: the newest answered one counts, older ones go
  _poll(e) {
    const gl = this.gl;
    let last = null;
    while (e.q.length && gl.getQueryParameter(e.q[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = e.q.shift();
      last = gl.getQueryParameter(q, gl.QUERY_RESULT);
      gl.deleteQuery(q);
    }
    // more than a few unanswered: something held them up; start over, drawn
    if (e.q.length > 6) { for (const q of e.q) gl.deleteQuery(q); e.q.length = 0; e.hidden = false; }
    if (last !== null) e.hidden = !last;
  }

  hide(level, camera, dressing = null) {
    this.hiddenNow.length = 0;
    const tiles = this.on && level && level.tiles;
    this.stats.skipped = 0;
    if (!tiles) { for (const e of this.per.values()) e.mesh.visible = false; return; }
    _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const cam = camera.getWorldPosition(_v);
    const live = new Set();
    let n = 0, hid = 0, skipped = 0;
    for (const t of tiles) {
      if (!t.root || !t.root.parent || (t.state !== 'shown' && t.state !== 'ready')) continue;
      const e = this._entry(t);
      if (!e) continue;
      live.add(t.id);
      n++;
      this._poll(e);
      const inFr = _frustum.intersectsBox(e.box);
      // just come into view, or the camera in or at the box: drawn, and asked about
      const holds = e.box.distanceToPoint(cam) <= camera.near + NEAR_PAD;
      if (!inFr || holds || !e.inFr) e.hidden = false;
      if (!inFr) { for (const q of e.q) this.gl.deleteQuery(q); e.q.length = 0; }
      e.inFr = inFr;
      e.mesh.visible = inFr && !holds;
      if (e.hidden && t.root.visible) {
        // the draws it would have made (the water weighs its mirror image by the scene's draws, all tiles in)
        t.root.traverseVisible((o) => {
          if (!o.isMesh) return;
          if (o.frustumCulled) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); _sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (!_frustum.intersectsSphere(_sphere)) return; }
          skipped += Array.isArray(o.material) ? o.material.length : 1;
        });
        t.root.visible = false;
        this.hiddenNow.push(t.root);
        const dg = dressing && (dressing.of ? dressing.of(t) : dressing.byTile && dressing.byTile.get(t.id));
        if (dg && dg.visible) { dg.visible = false; this.hiddenNow.push(dg); }
        hid++;
      }
    }
    for (const e of [...this.per.values()]) if (!live.has(e.id)) this._drop(e);
    this.stats.tiles = n; this.stats.hidden = hid; this.stats.skipped = skipped;
  }

  // Not asked this frame (pvs.js decides): no boxes drawn, the answers on
  // the way forgotten, and every tile counts as just come into view when
  // asked again (drawn until a fresh answer says otherwise).
  pause() {
    this.hiddenNow.length = 0;
    this.stats.hidden = 0; this.stats.skipped = 0; this.stats.tested = 0;
    for (const e of this.per.values()) {
      for (const q of e.q) this.gl.deleteQuery(q);
      e.q.length = 0; e.inFr = false; e.hidden = false; e.mesh.visible = false;
    }
  }

  // the boxes into the depth the scene left (the scene's target is still bound)
  test(camera) {
    if (!this.on || !this.per.size) return;
    const r = this.renderer, auto = r.autoClear, sh = r.shadowMap.autoUpdate;
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    let k = 0;
    for (const e of this.per.values()) if (e.mesh.visible) k++;
    this.stats.tested = k;
    if (k) r.render(this.scene, camera);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = sh;
  }

  restore() {
    for (const o of this.hiddenNow) o.visible = true;
    this.hiddenNow.length = 0;
  }

  dispose() {
    for (const e of [...this.per.values()]) this._drop(e);
  }
}
