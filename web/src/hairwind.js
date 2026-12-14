// Wind in the heroes' hair (Kim 2026-12-14: "vind i håret på båten"), and a little in the jacket.
//
// The hair has no bones of its own: it is one mesh, every vertex on the Head bone (blender/heroes.py,
// Quaternius Hair_Long and Hair_SimpleParted). So the wind is in the hair material's vertex shader,
// in the mesh's bind space, before the skinning:
//   - each vertex is taken as a point on a strand that hangs straight down from the height where the
//     hair leaves the scalp (PIVOT). The strand is bent into an arc of a circle down the wind, more
//     the stronger the wind: lengths are kept, so nothing stretches like rubber, and the ends lift;
//   - on top of the arc a flutter that runs down the strand, slow across the head (the hair's layers
//     lie a few mm apart and must move together), and gusts;
//   - the bent point is kept out of the head and the neck and shoulders (two ellipsoids, measured off
//     the model's own Head-bone vertices and jacket): never deeper in than it lay at rest.
// The wind is given in the world and turned into the head's bind frame every frame (so the hair
// leans back as she stands, whichever way she stands or turns her head), through a spring: when she
// turns, the hair comes round after her.
// Strength 0: the shader's branch is not taken, the mesh is the model's own.
//
//   const hw = new HairWind(hero.model, 'tjej')   // once per hero, at load
//   hw.blow(x, z, k)                              // this frame: the wind blows towards (x, z) in the world, strength 0..1
//   hw.update(dt)                                 // every frame after the mixer; without blow() it dies down
//
// ?vind=0: off.

import * as THREE from 'three';

export const VIND = {
  // per hero: PIVOT where the hair leaves the scalp, as a share of the hair's height from its top;
  // BEND the tip's angle at full wind (rad); LEN the strand length that gets the full angle (m)
  tjej: { PIVOT: 0.30, BEND: 1.15, LEN: 0.20, FLUT: 0.016, LIFT: 0.25 },
  kille: { PIVOT: 0.22, BEND: 0.32, LEN: 0.12, FLUT: 0.005, LIFT: 0.0 },
  STIFF: 7.0,        // rad/s: how fast the hair comes round to a new wind
  DAMP: 0.55,        // damping ratio of that (under 1: it swings past a little)
  RISE: 1.2, FALL: 0.9,   // 1/s: the strength coming up and dying down
  GUST: 0.3,         // share of the lean that comes and goes with the gusts
  FARJA: 1.0,        // the strength on the ferry's deck at her full speed
  KAJ: 0.6,          // and at the quay in Båten (harbour.js)
  JACKET: 0.012,     // m: the jacket's ripple at full wind (0: none)
};

const ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('vind') !== '0';
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

const HEAD_GLSL = `
uniform float uWT; uniform vec3 uWind; uniform vec4 uWP; uniform vec3 uWF;
uniform vec3 uWHc; uniform vec3 uWHr; uniform vec3 uWNc; uniform vec3 uWNr;
vec3 hwOut(vec3 p, vec3 p0, vec3 c, vec3 r) {
  vec3 q = (p - c) / r; float l = length(q);
  float keep = min(length((p0 - c) / r), 1.0);
  return l < keep ? c + r * q * (keep / max(l, 1e-4)) : p;
}
vec3 hwAxis = vec3(1.0, 0.0, 0.0); float hwTh = 0.0;`;

export class HairWind {
  constructor(model, kind) {
    this.kind = kind;
    this.P = VIND[kind] || VIND.tjej;
    this.k = 0; this.want = 0;
    this.dir = new THREE.Vector3(0, 0, -1);      // towards where the wind blows, in the world
    this.w = new THREE.Vector3();                // the wind in the hair's bind frame (the spring's place)
    this.wv = new THREE.Vector3();               // and its speed
    this.U = {
      uWT: { value: 0 }, uWind: { value: new THREE.Vector3() },
      uWP: { value: new THREE.Vector4(1.6, 0.2, 1, 0) },      // pivot height, strand length for the full angle, the tip's angle, the lift
      uWF: { value: new THREE.Vector3(0.016, 0, 0) },         // the flutter's size, the gust's share, the jacket's ripple
      uWHc: { value: new THREE.Vector3(0, 1.55, 0) }, uWHr: { value: new THREE.Vector3(0.09, 0.11, 0.1) },
      uWNc: { value: new THREE.Vector3(0, 1.3, 0) }, uWNr: { value: new THREE.Vector3(0.2, 0.1, 0.1) },
    };
    let hair = null, body = null, jacket = null;
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (!hair && /^hair/i.test(o.name)) hair = o;
      else if (!body && /^body/i.test(o.name)) body = o;
      else if (!jacket && /^jacket/i.test(o.name)) jacket = o;
    });
    this.mesh = hair;
    this.head = null;
    if (!hair || !ON) return;
    const sk = hair.skeleton;
    const hi = sk ? sk.bones.findIndex((b) => /^head$/i.test(b.name)) : -1;
    if (hi < 0) { this.mesh = null; return; }
    this.head = sk.bones[hi];
    this.inv = sk.boneInverses[hi];
    this._measure(hair, body, jacket, hi);
    // its own material: the eyebrows share the original (heroes.py head_materials)
    const U = this.U;
    const mat = hair.material.clone();
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>' + HEAD_GLSL)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  float hwK = length(uWind);
  float hwD = max(0.0, uWP.x - position.y);
  if (hwK > 1e-4 && hwD > 0.0) {
    vec3 wd = uWind / hwK;
    // slow over the head, so the layers go together; quicker down the strand
    float ph = position.x * 5.0 + position.z * 3.5;
    float gust = 1.0 - uWF.y + uWF.y * (sin(uWT * 1.9 + ph * 0.4) * sin(uWT * 0.63 + 1.3) + 0.45 * sin(uWT * 3.1 + ph * 0.7 + 2.0));
    // the angle along the strand: an arc, the full angle uWP.z at the length uWP.y
    // (and lock by lock a little more or less, so the hair is not one stiff sheet)
    float lock = 1.0 + 0.16 * sin(position.x * 41.0 + position.z * 29.0 + uWT * 2.7) * smoothstep(0.03, 0.12, hwD);
    hwTh = hwK * uWP.z * gust * lock * (hwD / uWP.y);
    hwTh = min(hwTh, 1.75);
    hwAxis = normalize(vec3(-wd.z, 0.0, wd.x) + vec3(1e-6, 0.0, 0.0));
    float c = cos(hwTh), s = sin(hwTh);
    objectNormal = objectNormal * c + cross(hwAxis, objectNormal) * s + hwAxis * dot(hwAxis, objectNormal) * (1.0 - c);
  }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  if (hwK > 1e-4 && hwD > 0.0) {
    vec3 wd = uWind / hwK;
    float th = max(hwTh, 1e-3);
    // the arc: length kept; (out along the wind, down) for a strand of length hwD
    float outw = hwD * (1.0 - cos(th)) / th, down = hwD * sin(th) / th;
    vec3 p = vec3(position.x, uWP.x - down, position.z) + wd * outw;
    // the flutter: across the wind and along it, a wave that runs out along the strand
    float ph = position.x * 5.0 + position.z * 3.5;
    float e = smoothstep(0.0, uWP.y, hwD) * hwK;
    float f1 = sin(uWT * 10.3 - hwD * 34.0 + ph) + 0.55 * sin(uWT * 16.9 - hwD * 51.0 + ph * 1.7 + 1.1) + 0.6 * sin(uWT * 4.3 + ph * 0.5);
    float f2 = sin(uWT * 8.1 - hwD * 29.0 + ph * 1.3 + 2.2) + 0.5 * sin(uWT * 13.3 - hwD * 44.0 + 0.4);
    p += e * uWF.x * (hwAxis * f1 + vec3(0.0, 1.0, 0.0) * f2 * 0.6);
    p.y += e * uWP.w * outw;
    p = hwOut(p, position, uWHc, uWHr);
    p = hwOut(p, position, uWNc, uWNr);
    transformed = p;
  }`);
    };
    mat.customProgramCacheKey = () => 'hairwind1';
    mat.name = (mat.name || 'Hair') + '_wind';
    hair.material = mat;
    this.mat = mat;
    // the jacket: a ripple on its lee side, from nothing at the shoulders to the hem
    if (jacket && VIND.JACKET > 0) {
      const jm = jacket.material.clone();
      jm.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uWT; uniform vec3 uWind; uniform vec3 uWF; uniform vec3 uWNc;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float jk = length(uWind);
    if (jk > 1e-4) {
      vec3 wd = uWind / jk;
      float lee = smoothstep(-0.2, 0.7, dot(normalize(objectNormal), wd));
      float low = smoothstep(uWNc.y + 0.02, uWNc.y - 0.3, position.y);
      float along = dot(position, wd);
      float r = sin(uWT * 11.0 - along * 46.0 + position.y * 23.0) + 0.6 * sin(uWT * 17.3 - along * 71.0 - position.y * 37.0 + 1.7);
      transformed += normalize(objectNormal) * (uWF.z * jk * lee * low * (0.5 + 0.5 * r));
    }
  }`);
      };
      jm.customProgramCacheKey = () => 'jacketwind1';
      jm.name = (jm.name || 'Jacket') + '_wind';
      jacket.material = jm;
      this.jacket = jm;
    }
  }

  // The hair's height, and the head and the shoulders as ellipsoids, off the model's own vertices.
  _measure(hair, body, jacket, hi) {
    const g = hair.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox, P = this.P;
    this.U.uWP.value.set(bb.max.y - (bb.max.y - bb.min.y) * P.PIVOT, P.LEN, P.BEND, P.LIFT);
    this.U.uWF.value.set(P.FLUT, VIND.GUST, VIND.JACKET);
    this.span = { top: bb.max.y, bottom: bb.min.y };
    if (body && body.geometry.attributes.skinIndex) {
      const pos = body.geometry.attributes.position, si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight;
      const lo = new THREE.Vector3(1e9, 1e9, 1e9), hiV = new THREE.Vector3(-1e9, -1e9, -1e9);
      for (let i = 0; i < pos.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
        if (w < 0.95) continue;
        _v.fromBufferAttribute(pos, i); lo.min(_v); hiV.max(_v);
      }
      if (hiV.y > lo.y) {
        // the skull: the box of the head's own vertices, without the nose in front and the chin below
        const top = hiV.y, r = (hiV.x - lo.x) / 2;
        this.U.uWHc.value.set(0, top - r * 1.18, (lo.z + hiV.z) / 2 - 0.006);
        this.U.uWHr.value.set(r * 0.97, r * 1.18, (hiV.z - lo.z) / 2 * 0.93);
        this.headBox = { lo: lo.toArray(), hi: hiV.toArray() };
      }
    }
    if (jacket) {
      const jg = jacket.geometry;
      if (!jg.boundingBox) jg.computeBoundingBox();
      const jb = jg.boundingBox;
      // neck and shoulders: a wide flat ellipsoid under the head
      this.U.uWNc.value.set(0, jb.max.y - 0.075, (jb.min.z + jb.max.z) / 2);
      this.U.uWNr.value.set(0.2, 0.105, (jb.max.z - jb.min.z) / 2 * 0.95);
    }
  }

  // The wind this frame: blowing towards (x, z) in the world, strength 0..1.
  blow(x, z, k) {
    const l = Math.hypot(x, z);
    if (l > 1e-6) this.dir.set(x / l, 0, z / l);
    this.want = Math.max(0, Math.min(1, k));
  }

  update(dt) {
    if (!this.mesh) return;
    const want = this.want; this.want = 0;
    if (want <= 0 && this.k <= 0) return;
    this.k += (want - this.k) * Math.min(1, dt * (want > this.k ? VIND.RISE : VIND.FALL));
    if (want <= 0 && this.k < 0.004) { this.k = 0; this.w.set(0, 0, 0); this.wv.set(0, 0, 0); this.U.uWind.value.set(0, 0, 0); return; }
    this.U.uWT.value += dt;
    // the wind in the hair's bind frame: the head's turn from its bind pose undone
    this.head.updateWorldMatrix(true, false);
    _m.multiplyMatrices(this.head.matrixWorld, this.inv).invert();
    _v.copy(this.dir).transformDirection(_m).multiplyScalar(this.k);
    // the spring: the hair comes round after her
    const st = VIND.STIFF, h = Math.min(dt, 0.05);
    this.wv.addScaledVector(this.w, -st * st * h).addScaledVector(_v, st * st * h).multiplyScalar(Math.max(0, 1 - 2 * VIND.DAMP * st * h));
    this.w.addScaledVector(this.wv, h);
    this.U.uWind.value.copy(this.w);
  }

  state() { return { on: !!this.mesh, k: +this.k.toFixed(3), w: this.w.toArray().map((v) => +v.toFixed(3)) }; }
}
