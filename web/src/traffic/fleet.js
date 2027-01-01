// What the traffic looks like (docs/innerstad-trafik.md): every car is one instance of the car's model
// (assets/bil.glb) and every cyclist one of the bicycle's (assets/cykel.glb), drawn as instanced meshes, one per
// material for all of them, so a street full of cars costs the draw calls of one. The wheels and the crank are
// instances of their own that turn. The people in them are the crowd's figures (people.js), posed once on the
// vehicle by the hero's own rule (bike.js _pose: hips on the seat, hands on the grips, feet on the pedals) and
// baked to plain meshes: a driver is one pose, a cyclist PHASES poses round the crank's turn.
//
// Nothing is skinned and nothing is animated by a mixer: a cyclist's legs go round by showing the pose of the
// crank's angle. On the hills every vertex is lifted by the ground under itself (terrain.js, the default rule).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { groundAt } from '../terrain.js';
import { yawOfHeading } from '../util.js';

export const FLEET = {
  PHASES: 16,                 // a cyclist's poses round one turn of the crank
  GEAR: 2.6,                  // wheel turns per turn of the crank (the hero's bicycle: bike.js BIKE.GEAR)
  CAR_COLOURS: [0x2f5f9e, 0xb3261e, 0x2f7f3c, 0xe8e4da, 0x5a5f66, 0x7a3b8f, 0xd9822b, 0x1d6f74, 0x8a1f2d, 0x202428],
  BIKE_COLOURS: [0x0a7d7a, 0xc93a26, 0xdc8f1e, 0x1f4f95, 0x6d3185, 0x2f7f3c, 0x30343a, 0xd8d3c8],
  DRIVERS: ['p03', 'p04', 'p12', 'p11'],     // who drives (people.json), one pose each
  RIDERS: ['p11', 'p04'],                    // who cycles, PHASES poses each
  RIDER_SCALE: 0.95,
};

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const STOP_LEAN = -4.5 * Math.PI / 180, STOP_CRANK = 1.1;   // a cyclist who has stopped: the left foot down, the bicycle leaning to it (bike.js)
const _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
const rotX = (a) => _m2.makeRotationX(a);

// The meshes under some nodes of a model as one geometry per material name, in the model's own frame.
function byMaterial(root, nodes, skip = []) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const out = {};
  for (const n of nodes) {
    if (!n) continue;
    const walk = (o) => {
      if (skip.includes(o)) return;
      if (o.isMesh) {
        const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
        const src = g.attributes.color, col = new Float32Array(g.attributes.position.count * 3);
        for (let j = 0; j < col.length / 3; j++) { col[j * 3] = src ? src.getX(j) : 1; col[j * 3 + 1] = src ? src.getY(j) : 1; col[j * 3 + 2] = src ? src.getZ(j) : 1; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'color') g.deleteAttribute(a);
        (out[o.material.name] || (out[o.material.name] = { list: [], mat: o.material })).list.push(g);
      }
      for (const c of o.children) walk(c);
    };
    walk(n);
  }
  const res = {};
  for (const [name, { list, mat }] of Object.entries(out)) {
    const g = mergeGeometries(list, false);
    for (const x of list) x.dispose();
    if (g) res[name] = { geo: g, mat };
  }
  return res;
}
// A node's place in the model's frame (its matrix as the model stands at rest).
function restOf(root, node) {
  root.updateMatrixWorld(true);
  return new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(node.matrixWorld);
}

// One set of instanced meshes: a geometry per material, cap instances.
class Part {
  constructor(group, parts, mats, cap, per = 1, shadow = true) {
    this.meshes = [];
    for (const [name, { geo }] of Object.entries(parts)) {
      const mesh = new THREE.InstancedMesh(geo, mats(name), cap * per);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = shadow; mesh.receiveShadow = false;
      mesh.count = 0; mesh.visible = false;
      mesh.frustumCulled = true;
      mesh.boundingSphere = new THREE.Sphere();
      mesh.matrixAutoUpdate = false;
      // (every mesh of the fleet has a colour per instance, so they all draw with one program)
      for (let i = 0; i < cap * per; i++) mesh.setColorAt(i, _c.set(0xffffff));
      mesh.userData.paint = name === 'CykelLack';
      mesh.name = 'trafik_' + name;
      group.add(mesh);
      this.meshes.push(mesh);
    }
    this.n = 0;
  }
  begin() { this.n = 0; }
  put(m, colour) {
    const i = this.n++;
    for (const mesh of this.meshes) {
      mesh.setMatrixAt(i, m);
      if (colour !== undefined && mesh.userData.paint) mesh.setColorAt(i, _c.set(colour));
    }
  }
  end(sphere) {
    for (const mesh of this.meshes) {
      mesh.count = this.n; mesh.visible = this.n > 0;
      if (!this.n) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.userData.paint && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere.copy(sphere);
    }
  }
  tris() { let t = 0; for (const m of this.meshes) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; return t; }
}

export class Fleet {
  // gltf: { car, bike } loaded models (their own copies: nothing of the hero's vehicles is shared but the files)
  constructor({ scene, envTex, caps }) {
    this.scene = scene; this.envTex = envTex || null; this.caps = caps;
    this.group = new THREE.Group();
    this.group.name = 'trafik';
    this.group.matrixAutoUpdate = false;
    scene.add(this.group);
    this.matCache = new Map();
    this.riders = { car: [], bike: [] };     // baked figures: car [{ part }], bike [{ parts: [phase] }]
    this.sphere = new THREE.Sphere();
    this.ready = false;
    this.stats = { baked: 0, bakeMs: 0 };
  }
  _mat(src) {
    let m = this.matCache.get(src.name);
    if (m) return m;
    m = src.clone();
    m.userData = {};                                   // (no mark from a figure that rides the hills as one piece: terrain.js)
    m.envMap = this.envTex; m.envMapIntensity = src.name === 'CykelMetall' ? 1.0 : src.name === 'CykelLack' ? 0.3 : 0.2;
    m.vertexColors = true; m.color.set(0xffffff);
    this.matCache.set(src.name, m);
    return m;
  }

  build(carScene, bikeScene) {
    const C = this.caps;
    // ---- the car: the body and the steering wheel as one, four wheels that roll
    const car = carScene.getObjectByName('Bil') || carScene, N = (r, n) => r.getObjectByName(n);
    const cs = byMaterial(car, [N(car, 'Body'), N(car, 'Steer')]);
    const cmat = (set) => (name) => this._mat(set[name].mat);
    this.carBody = new Part(this.group, cs, cmat(cs), C.car);
    const cw = byMaterial(N(car, 'WheelFL'), [N(car, 'WheelFL')]);
    this.carWheel = new Part(this.group, cw, cmat(cw), C.car, 4, false);
    this.carWheelRest = ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'].map((n) => { const p = N(car, n).position; return { x: p.x, y: p.y, z: p.z, left: p.x > 0 }; });
    this.carWheelR = N(car, 'WheelFL').position.y;
    // ---- the bicycle: the frame, the saddle and the bars as one; two wheels, the crank and two pedals that turn
    const bike = bikeScene.getObjectByName('Cykel') || bikeScene;
    const wf = N(bike, 'WheelF'), wr = N(bike, 'WheelR'), crank = N(bike, 'Crank'), pl = N(bike, 'PedalL'), pr = N(bike, 'PedalR');
    const bs = byMaterial(bike, [N(bike, 'Frame'), N(bike, 'Saddle'), N(bike, 'Steer')], [wf]);
    this.bikeBody = new Part(this.group, bs, cmat(bs), C.bike);
    const bw = byMaterial(wr, [wr]);
    this.bikeWheel = new Part(this.group, bw, cmat(bw), C.bike, 2, false);
    this.bikeWheelRest = [restOf(bike, wf), restOf(bike, wr)];
    this.bikeWheelR = wr.position.y;
    const bc = byMaterial(crank, [crank], [pl, pr]);
    this.bikeCrank = new Part(this.group, bc, cmat(bc), C.bike, 1, false);
    this.bikeCrankRest = restOf(bike, crank);
    const bp = byMaterial(pl, [pl]);
    this.bikePedal = new Part(this.group, bp, cmat(bp), C.bike, 2, false);
    this.bikePedalRest = [new THREE.Matrix4().compose(pl.position, new THREE.Quaternion(), _one), new THREE.Matrix4().compose(pr.position, new THREE.Quaternion(), _one)];
    this.ready = true;
    this.tris = {
      car: this.carBody.tris() + 4 * this.carWheel.tris(),
      bike: this.bikeBody.tris() + 2 * this.bikeWheel.tris() + this.bikeCrank.tris() + 2 * this.bikePedal.tris(),
    };
  }

  // ---------------------------------------------------------------- the people in them
  // A crowd figure posed on a vehicle and baked to a plain geometry in the vehicle's frame.
  // poser: a vehicle of the hero's class (bike.js: its _pose puts a figure on it), standing at the origin.
  _bake(poser, fig, crank, down = false) {
    const t0 = performance.now();
    poser.pos.x = 0; poser.pos.z = 0; poser.heading = 0; poser.lean = down ? STOP_LEAN : 0; poser.steerVis = 0; poser.steerIn = 0; poser.v = 0;
    poser.crank = crank; poser.down = down ? 1 : 0; poser.pedalling = false; poser._from = null;
    const vis = poser.root.visible;
    poser._setParts(false);
    poser._place();
    poser.rig.restore();
    fig.mixer.setTime(0);                    // the standing clip's first frame is the base, as the hero's standing clip is
    fig.model.updateMatrixWorld(true);
    poser._pose(fig.fake, 1, 0);
    fig.model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(poser.root.matrixWorld).invert();
    let geo = null, mat = null;
    fig.model.traverse((o) => {
      if (!o.isSkinnedMesh || geo) return;
      o.skeleton.update();
      const src = o.geometry, n = src.attributes.position.count, pos = new Float32Array(n * 3);
      const toVeh = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < n; i++) { o.getVertexPosition(i, _v).applyMatrix4(toVeh); pos[i * 3] = _v.x; pos[i * 3 + 1] = _v.y; pos[i * 3 + 2] = _v.z; }
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      if (src.attributes.uv) geo.setAttribute('uv', src.attributes.uv);
      geo.setIndex(src.index);
      geo.computeVertexNormals();
      mat = o.material;
    });
    poser.rig.restore();
    poser.root.visible = vis;
    this.stats.baked++; this.stats.bakeMs += performance.now() - t0;
    return geo ? { geo, mat } : null;
  }
  _figure(assets, id) {
    const v = assets.variants[id];
    if (!v) return null;
    const model = skClone(v.gltf.scene);
    model.scale.setScalar(FLEET.RIDER_SCALE * (v.scale || 1));
    const clip = (assets.clips[v.sex] || []).find((c) => c.name === 'idle');
    const mixer = new THREE.AnimationMixer(model);
    if (clip) { mixer.clipAction(clip).play(); mixer.update(0); }
    // (as the hero to the vehicle's pose, bike.js _pose; fixedSeat: the saddle stays where the model has it, park.js)
    return { id, model, mixer, fake: { model, pos: { x: 0, z: 0 }, heading: 0, _place() {}, fixedSeat: true } };
  }
  _riderMat(src) {
    const k = 'r:' + src.uuid;
    let m = this.matCache.get(k);
    if (m) return m;
    m = src.clone();
    m.userData = {};
    this.matCache.set(k, m);
    return m;
  }
  // The work list: one bake at a time (a frame each), so the first cars drive before the last cyclist is posed.
  *bakeSteps(assets, posers) {
    if (!assets) return;
    const one = (b) => ({ [b.mat.name || 'Person']: { geo: b.geo, mat: b.mat } });
    if (posers.car) for (const id of FLEET.DRIVERS) {
      const fig = this._figure(assets, id);
      if (!fig) continue;
      const b = this._bake(posers.car, fig, 0);
      if (b) this.riders.car.push({ id, part: new Part(this.group, one(b), () => this._riderMat(b.mat), this.caps.car) });
      yield;
    }
    if (posers.bike) for (const id of FLEET.RIDERS) {
      const fig = this._figure(assets, id);
      if (!fig) continue;
      const parts = [];
      for (let k = 0; k < FLEET.PHASES; k++) {
        const b = this._bake(posers.bike, fig, (k / FLEET.PHASES) * Math.PI * 2);
        if (b) parts.push(new Part(this.group, one(b), () => this._riderMat(b.mat), this.caps.bike));
        yield;
      }
      const b = this._bake(posers.bike, fig, STOP_CRANK, true);
      yield;
      if (parts.length === FLEET.PHASES) this.riders.bike.push({ id, parts, stop: b ? new Part(this.group, one(b), () => this._riderMat(b.mat), this.caps.bike) : null });
    }
  }

  // ---------------------------------------------------------------- a frame
  // list: the vehicles ({ kind, x, z, h, lean, wheel, crank, colour, who }), all of them drawn this frame
  draw(list) {
    if (!this.ready) return { cars: 0, bikes: 0 };
    const all = [this.carBody, this.carWheel, this.bikeBody, this.bikeWheel, this.bikeCrank, this.bikePedal];
    for (const r of this.riders.car) all.push(r.part);
    for (const r of this.riders.bike) { for (const p of r.parts) all.push(p); if (r.stop) all.push(r.stop); }
    for (const p of all) p.begin();
    let cx = 0, cz = 0, n = 0, cars = 0, bikes = 0;
    for (const v of list) { cx += v.x; cz += v.z; n++; }
    if (n) { cx /= n; cz /= n; }
    let rad = 0;
    for (const v of list) {
      rad = Math.max(rad, Math.hypot(v.x - cx, v.z - cz));
      _q.setFromAxisAngle(Y, yawOfHeading(v.h));
      if (v.lean) _q.multiply(_q2.setFromAxisAngle(Z, v.lean));
      _v.set(v.x, 0, v.z);
      const M = _m.compose(_v, _q, _one);
      if (v.kind === 'car') {
        cars++;
        this.carBody.put(M, FLEET.CAR_COLOURS[v.colour % FLEET.CAR_COLOURS.length]);
        for (const w of this.carWheelRest) {
          // (the left wheel's mesh for all four: on the right it is turned round, its outside out)
          const t = _m3.makeTranslation(w.x, w.y, w.z);
          if (!w.left) t.multiply(_m4.makeRotationY(Math.PI));
          this.carWheel.put(t.premultiply(M).multiply(rotX(w.left ? v.wheel : -v.wheel)));
        }
        const R = this.riders.car;
        if (R.length) R[v.who % R.length].part.put(M);
      } else {
        bikes++;
        this.bikeBody.put(M, FLEET.BIKE_COLOURS[v.colour % FLEET.BIKE_COLOURS.length]);
        for (const rest of this.bikeWheelRest) this.bikeWheel.put(_m3.multiplyMatrices(M, rest).multiply(rotX(v.wheel)));
        // the crank at the pose's angle, so the feet stay on the pedals (stopped: the pose with a foot down)
        const R = this.riders.bike, P = FLEET.PHASES, who = R.length ? R[v.who % R.length] : null, stop = !!(v.stopped && who && who.stop);
        const k = ((Math.round((v.crank / (Math.PI * 2)) * P) % P) + P) % P, ca = stop ? STOP_CRANK : (k / P) * Math.PI * 2;
        const cm = _m3.multiplyMatrices(M, this.bikeCrankRest).multiply(rotX(ca));
        this.bikeCrank.put(cm);
        for (const rest of this.bikePedalRest) this.bikePedal.put(_m4.multiplyMatrices(cm, rest).multiply(rotX(-ca)));
        if (who) (stop ? who.stop : who.parts[k]).put(M);
      }
    }
    // one sphere round all of them, at the ground's height (the hills lift them in the shader)
    this.sphere.center.set(cx, n ? groundAt(cx, cz) + 1 : 0, cz);
    this.sphere.radius = rad + 6 + (n ? 12 : 0);
    for (const p of all) p.end(this.sphere);
    return { cars, bikes };
  }
  // draw calls a frame as it stands now (the meshes that have something to draw), without the shadow pass
  calls() { let c = 0; this.group.traverse((o) => { if (o.isInstancedMesh && o.visible && o.count > 0) c++; }); return c; }
  dispose() { this.scene.remove(this.group); }
}
