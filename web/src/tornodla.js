// The large pterosaur on Kastellet's stair tower (Kim 2026-12-26: "det ska finnas ett uppdrag som är
// att man flyger med en flygödla från kastellholmens fästnings topp"; docs/kastellholmen.md D).
// It sits folded on the crest of the tower, by the flagpole, all the time while Skeppsholmen is the
// area: the sign of the adventure Flygturen, seen from afar as the flag is. It hunts no one and
// cannot be hurt; nothing collides with it. In the flight (minigames/flygtur.js) it is the one she
// rides: the game borrows the figure with lend() and gives it back with back().
//
//   A.kastell.odla = new TornOdla({ scene, sound, hero })     (kastellholmen.js)
//   odla.update(dt, t, camera)        every frame: it looks about; not posed or drawn where it cannot be seen
//   odla.lend() -> FlygFigure | null  the flight has it;  odla.back()  it sits again
//   odla.perch(out)                   the crest under its feet, true height (terrain.js liftAt)
//
// One skinned mesh, one draw call, no shadow caster (flygodla.js FlygFigure). Its group has its own
// true heights (userData.terrSkip), as the ferry's flock.

import * as THREE from 'three';
import { FlygFigure } from './flygodla.js';
import { groundAt, liftAt } from './terrain.js';
import { loadMissionSfx } from './beacons.js';

// Everything one may want to change is here.
export const TORN = {
  SIZE: 1.75,                // 1 = 6.6 m from wing tip to wing tip: 11.5 m, so that it carries a fifteen-year-old
  PERCH: [1098.35, 255.3],   // where its feet are: the west battlement of the stair tower (the pole is at 1100.2, 255.3)
  CREST_M: 22.6,             // the battlement's top over the flat ground (the roof is 22.0; kastellholmen.js ROOF_M)
  FACE: 285,                 // degrees it faces as it sits (0 = north, clockwise): out over Kastellbacken, to the bridge
  RISE: 50,                  // degrees its body is raised as it sits (0 = level, as it flies)
  FAR: 900,                  // m from the camera: not posed or drawn farther off (as the flag's waving)
  LOOK_R: 70,                // m: it looks at her when she is this near
  STRETCH: [26, 3.4],        // s between the times it half spreads its wings as it sits, and for how long
  CALL_R: 38, CALL_S: 90,    // it calls when she comes this near, at most this often (s); 0 = never
  CALL_GAIN: 0.55,
};

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _e = new THREE.Euler(), _v = new THREE.Vector3(), _box = new THREE.Box3();

// the figure's heading (rad, flygodla.js: atan2 of where it flies, x east and z south) for a compass bearing
export const headingOf = (deg) => Math.atan2(Math.sin(deg * DEG), -Math.cos(deg * DEG));

// The figure sitting with its feet on P (true heights), facing `heading`: posed and placed. k: how much of
// the sit is laid over what the figure already is (1 = all of it); the caller sets fold, spread and look.
export function sitOn(fig, P, heading, dt, power = 0, rise = TORN.RISE) {
  fig.root.quaternion.setFromEuler(_e.set(-rise * DEG, heading, 0, 'YXZ'));
  fig.root.position.copy(P);
  fig.pose(dt, power);
  const f = fig.feet(_v);
  fig.root.position.x -= f.x - P.x; fig.root.position.y -= f.y - 0.035 * fig.size - P.y; fig.root.position.z -= f.z - P.z;
}

export class TornOdla {
  // level: the island (city.js), for whether the tower it sits on is drawn; without one it is always drawn
  constructor({ scene, level = null, sound = null, hero = null } = {}) {
    this.scene = scene; this.level = level; this.sound = sound; this.hero = hero;
    this.onTower = true; this._tw = null; this._twWait = 0;
    // as the scene is drawn: is the tower drawn in this very draw (see _towerShown)
    this._prevBefore = scene.onBeforeRender;
    this._before = (...a) => {
      const f = this.fig;
      if (f && !this.lent) { const vis = this.seen && (this.onTower = this._towerShown()); if (f.root.visible !== vis) f.root.visible = vis; }
      this._prevBefore.apply(scene, a);
    };
    scene.onBeforeRender = this._before;
    this.group = new THREE.Group();
    this.group.name = 'tornodla';
    this.group.userData.terrSkip = true;          // its own true heights
    this.group.userData.cameraIgnore = true;
    scene.add(this.group);
    this.fig = null; this.lent = false; this.seen = false;
    this.sat = 0;                                 // s it has sat
    this.callT = 0; this.called = -1e9; this.wasNear = false;
    this.heading = headingOf(TORN.FACE);
    this.P = new THREE.Vector3();
    this._sphere = new THREE.Sphere(new THREE.Vector3(), 14);
    this._frustum = new THREE.Frustum(); this._m = new THREE.Matrix4();
    this.ready = FlygFigure.load({ size: TORN.SIZE }).then((f) => {
      if (this.gone) return null;
      this.fig = f;
      f.root.name = 'tornodla_figur';
      f.fold = 1; f.sit = 1;
      this.group.add(f.root);
      this.perch(this.P);
      sitOn(f, this.P, this.heading, 0.016);
      return f;
    }).catch((e) => { console.warn('tornodla', e); return null; });
    if (sound) loadMissionSfx(sound, undefined, 'manifest_bronto.json').catch(() => {});   // its call (flygodla_call)
  }

  // the crest under its feet: true height (the tower is lifted as a house is)
  perch(out = new THREE.Vector3()) {
    const [x, z] = TORN.PERCH;
    return out.set(x, TORN.CREST_M + liftAt(x, TORN.CREST_M, z), z);
  }

  lend() { if (!this.fig || this.lent) return null; this.lent = true; this.fig.root.visible = true; return this.fig; }
  back() {
    if (!this.fig) return;
    this.lent = false; this.sat = 0;
    const f = this.fig;
    if (f.root.parent !== this.group) this.group.add(f.root);
    f.fold = 1; f.sit = 1; f.spread = 0; f.brake = 0; f.squat = 0; f.calm = 0;
  }

  update(dt, t, camera) {
    const f = this.fig;
    if (!f || this.lent) return;
    this.perch(this.P);
    // can it be seen: near enough, and in the view (the camera is drawn lifted by the ground under her:
    // the sphere is taken down by as much, and is large enough for what that is off by)
    let seen = true;
    if (camera) {
      const h = this.hero && this.hero();
      const lift = h && h.pos ? groundAt(h.pos.x, h.pos.z) : 0;
      this._sphere.center.set(this.P.x, this.P.y + 2 - lift, this.P.z);
      seen = camera.position.distanceTo(this._sphere.center) < TORN.FAR
        && this._frustum.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(this._sphere);
    }
    // (far off the tower's tile is not streamed in, and nothing stands where it sits: it is not drawn there)
    this.onTower = this._towerShown();
    this.seen = seen;
    seen = seen && this.onTower;
    if (f.root.visible !== seen) f.root.visible = seen;
    this.sat += dt;
    if (!seen) return;
    this._sit(dt, t);
  }

  // Is the tower under it drawn? Its brick and its trim are meshes of one tile of the island (city.js): streamed in
  // when near, and left out of a draw where the baked visibility or the occlusion queries say the tile or the mesh
  // is hidden (pvs.js, occlusion.js: hidden before the scene's draw, restored after it). Asked in update(), where
  // only the streaming shows, and again as the scene is drawn (scene.onBeforeRender), where all of it does. Far
  // off the flag alone stands over the trees, as it did before there was a pterosaur.
  _towerShown() {
    const L = this.level;
    if (!L || !L.tiles || !L._dist) return true;
    let w = this._tw;
    if (!w || w.tile.root !== w.root || w.tile.state !== 'shown') {
      this._tw = w = null;
      if (this._twWait-- > 0) return false;
      this._twWait = 12;
      const [x, z] = TORN.PERCH;
      for (const t of L.tiles) {
        if (t.state !== 'shown' || !t.root || L._dist(t, x, z) > 48) continue;
        const meshes = [];
        t.root.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const b = _box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
          if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y > TORN.CREST_M - 1.5) meshes.push(o);
        });
        if (meshes.length) { this._tw = w = { tile: t, root: t.root, meshes }; break; }
      }
      if (!w) return false;
    }
    if (w.tile.leaving) return false;
    for (let p = w.root; p; p = p.parent) if (!p.visible) return false;
    for (const m of w.meshes) {
      let ok = true;
      for (let p = m; p && p !== w.root; p = p.parent) if (!p.visible) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  }

  // it sits: looks about, shifts its weight, half spreads its wings now and then, calls when she comes near
  _sit(dt, t) {
    const f = this.fig;
    const s = this.sat, h = this.hero && this.hero();
    // it looks about, and at her when she is near; it shifts its weight
    let want = 0.9 * Math.sin(s * 0.23 + 0.6) * Math.sin(s * 0.071), nod = 0.05 + 0.05 * Math.sin(s * 0.9);
    let near = false;
    if (h && h.pos) {
      const dx = h.pos.x - this.P.x, dz = h.pos.z - this.P.z, d = Math.hypot(dx, dz);
      if (d < TORN.LOOK_R) {
        const g = Math.sin(s * 0.31 + 0.8) + 0.6 * Math.sin(s * 0.83);
        if (g > -0.6) { want = clamp(wrap(Math.atan2(dx, dz) - this.heading), -80 * DEG, 80 * DEG); nod = clamp(0.2 + 0.5 * (1 - d / TORN.LOOK_R), 0, 0.6); }
      }
      near = d < TORN.CALL_R;
    }
    f.look = damp(f.look, want, 2.2, dt);
    f.nod = damp(f.nod, nod, 2.5, dt);
    f.squat = damp(f.squat, 0.07 * Math.sin(s * 1.1) + 0.05 * Math.sin(s * 0.37), 6, dt);
    // now and then it half spreads its wings (a cormorant's)
    const [every, long] = TORN.STRETCH, u = s % every;
    f.spread = every > 0 && s > every * 0.5 ? smooth(u / 0.9) * (1 - smooth((u - long) / 1.1)) * 0.8 : 0;
    f.fold = 1; f.sit = 1; f.brake = 0;
    // its call when she comes near
    if (near && !this.wasNear && TORN.CALL_R > 0 && t - this.called > TORN.CALL_S) this.call(TORN.CALL_GAIN, t);
    this.wasNear = near;
    this.callT = Math.max(0, this.callT - dt);
    f.mouth = Math.sin(Math.PI * clamp(this.callT / 0.9, 0, 1));
    sitOn(f, this.P, this.heading, dt, 0);
  }

  call(gain = TORN.CALL_GAIN, t = null) {
    if (t != null) this.called = t;
    this.callT = 0.9;
    const p = this.fig ? this.fig.root.position : this.P;
    if (this.sound) this.sound.play('flygodla_call', { x: p.x, y: p.y, z: p.z }, { gain });
  }

  state() {
    const r = (v) => +v.toFixed(2), f = this.fig;
    const P = this.perch(_v), o = { ready: !!f, lent: this.lent, seen: this.seen, perch: [r(P.x), r(P.y), r(P.z)], size: TORN.SIZE, span: r(6.6 * TORN.SIZE) };
    if (f) {
      const ft = f.feet(new THREE.Vector3());
      o.feet = [r(ft.x), r(ft.y), r(ft.z)]; o.visible = f.root.visible; o.onTower = this.onTower !== false; o.fold = r(f.fold); o.sit = r(f.sit); o.meshes = f.meshes; o.tris = f.tris;
      o.at = f.root.position.toArray().map(r);
    }
    return o;
  }

  dispose() {
    this.gone = true;
    if (this.scene.onBeforeRender === this._before) this.scene.onBeforeRender = this._prevBefore;
    if (this.fig) this.fig.dispose();
    this.scene.remove(this.group);
  }
}
