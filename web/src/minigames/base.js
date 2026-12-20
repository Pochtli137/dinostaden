// The base every minigame extends (docs/minispel.md):
//
//   class Baka extends MiniGame {
//     async build() { ... this.group gets the set ... }
//     tick(dt, input) { ... ; when over: this.finish(score 0..1, detail) }
//     botInput(kind, dt) -> snapshot   // 'bra' | 'dalig', for playing it headless
//   }
//
//   start(ctx) builds the set at ctx.origin (facing ctx.heading), update(dt, input)
//   runs a frame, done is true once finish() was called, end() gives
//   { stars, score, passed, detail } and takes the set away again.
//
//   A game may put her out itself by setting this.out (dyk.js: something reached her): the runner leaves
//   it as the cross does (index.js leave()).
//
// ctx: { scene, camera, hud (kit Hud), sfx (kit Sfx), origin (Vector3), heading (rad),
//        full (true: the game brings its own floor and walls, as on the test page), rng }

import * as THREE from 'three';
import { starsFor, disposeTree, blankInput } from './kit.js';

export class MiniGame {
  constructor() {
    this.done = false; this.t = 0; this.score = 0; this.detail = {};
    this.thresholds = [0.25, 0.55, 0.85];
    this._cP = null; this._cT = null;
  }

  async start(ctx) {
    this.ctx = ctx;
    this.scene = ctx.scene; this.camera = ctx.camera; this.hud = ctx.hud; this.sfx = ctx.sfx;
    this.rng = ctx.rng || Math.random;
    this.full = ctx.full !== false;
    this.group = new THREE.Group();
    this.group.name = 'minigame_' + this.constructor.id;
    this.group.position.copy(ctx.origin || new THREE.Vector3());
    this.group.rotation.y = ctx.heading || 0;
    this.scene.add(this.group);
    this.group.updateMatrixWorld(true);
    await this.build();
  }

  async build() {}
  tick() {}
  botInput() { return blankInput(); }

  update(dt, input) {
    if (this.done) return;
    this.t += dt;
    this.tick(dt, input || blankInput());
  }

  finish(score, detail = {}) {
    if (this.done) return;
    this.score = Math.max(0, Math.min(1, score));
    this.detail = detail;
    this.done = true;
  }

  get stars() { return starsFor(this.score, this.thresholds); }

  result() { return { game: this.constructor.id, stars: this.stars, score: +this.score.toFixed(3), passed: this.stars >= 1, time: +this.t.toFixed(1), detail: this.detail }; }

  end() {
    const r = this.result();
    if (this.group) { this.scene.remove(this.group); disposeTree(this.group); this.group = null; }
    if (this.dispose) this.dispose();
    if (this.scene.userData.stage) this.scene.userData.stage = null;
    return r;
  }

  // A game with a scene of its own (dyk.js: the water at the wreck): while it is set the host draws that
  // scene with that camera instead of the world (game/render.js, tests/minispel.html). stage(null) gives the
  // picture back; end() does too.
  stage(scene, camera) { this.scene.userData.stage = scene ? { scene, camera } : null; }

  // set-local point -> world
  W(x, y, z) { return this.group.localToWorld(new THREE.Vector3(x, y, z)); }

  // The camera to a set-local position looking at a set-local point, eased (k per s; 0 = jump).
  cam(pos, target, k = 4, dt = 0, fov = null) {
    const p = this.group.localToWorld(pos.clone()), t = this.group.localToWorld(target.clone());
    if (!this._cP || k === 0) { this._cP = p.clone(); this._cT = t.clone(); }
    else { const a = 1 - Math.exp(-k * dt); this._cP.lerp(p, a); this._cT.lerp(t, a); }
    this.camera.position.copy(this._cP);
    this.camera.lookAt(this._cT);
    if (fov && this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }
}
