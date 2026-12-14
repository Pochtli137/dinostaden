// What is in the water with her at the wreck (minigames/dyk.js, docs/kastellholmen.md A), and when it
// comes near. Kim 2026-12-14: "i vattnet finns dinosar. det närmaste vi kommer horror i detta spelet.
// tänk thalassofobia." Nothing bites on screen and nobody dies: what reaches her takes her up to the quay.
//
//   the raptors    paddle at the surface over the wreck's far half (they swim over from Gamla stan in
//                  Larmet på Kastellet). From below: bellies and legs against the light. They reach her
//                  only if she comes up right under one.
//   the big one    a sea lizard as long as a bus (figurer.js SeaLizard). First it only passes, far off
//                  at the edge of what she can see; then over her, between her and the light; then it
//                  comes for her out of the dark, slowly, its eyes answering the lamp. The lamp on its
//                  head turns it away. The longer she stays down and the further she is from the wreck,
//                  the sooner it is back, the faster it comes and the less the lamp holds it. With the
//                  last flag found it comes once more, from the side she has to swim home by. The
//                  shallows by the quay are hers: it does not come in there.
//
//   const regi = new Regi(set, big, paddlers);
//   regi.update(dt, { pos, gaze, from, dir, found, home }) -> regi.threat (0..1), regi.shade (0..1),
//   regi.taken ('big' | 'raptor' | null)

import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapAngle } from '../minigames/kit.js';
import { DYK, bottomY } from './scen.js';
import { HAV } from './figurer.js';

export const REGI = {
  CALM: 22,                         // s under water before the big one first shows
  HOME: 3,                          // s after the last flag until it comes for her, if it has not come before
  BACK: [20, 7],                    // s until it is back: at first, at its boldest
  PASS: { dist: 11.5, speed: 2.7, run: 18 },         // a pass: m off at its nearest, m/s, m to either side of her
  OVER: { up: 4.2, speed: 2.4, back: 14, run: 32, deep: -4.5 },  // the pass over her: m above her (never nearer the surface than 1.7 m), m/s, from this far behind her, this far on; only when she is this deep (y)
  STALK: { from: 15.5, speed: [0.6, 1.5], reach: 2.8, side: [0.45, 1.0] },   // out of the dark from this far (m), m/s at first and at its boldest, this near it has her; rad off her gaze it comes from
  WARD: { hold: 0.5, lit: 0.3, flee: 5.2 },          // s of lamp on its head turns it; how lit counts; m/s away
  BOLD: { time: 170, far: 11, find: 0.05, caught: -0.35, max: 1.4 },   // boldness: +1 over this many s down, +1 at this many m off the wreck (past FAR), per flag found, per time it had her
  EYES: { reach: 24, spread: 2.4 }, // its eyes answer the lamp from this far (m), in a cone this many times the lamp's
  FAR: 5,                           // m from the wreck's keel line where being away from her begins to count
  SAFE: 6,                          // m along the wreck from the bow: nearer the quay than this the water is too shallow for the big one. It begins nothing while she is there, breaks off when she gets there, and never swims there itself
  RAPTOR: { n: 3, speed: 0.85, reach: 2.1, depth: 1.25, clear: 9 },   // how many paddle; m/s; m sideways and m under the surface where one reaches her; none nearer the quay than this x
};

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3();

export class Regi {
  constructor(set, big, paddlers, rng = Math.random) {
    this.set = set; this.big = big; this.pads = paddlers; this.rng = rng;
    this.time = 0; this.caught = 0;
    this.threat = 0; this.shade = 0; this.taken = null;
    this.B = { state: 'gone', wait: REGI.CALM, pos: new THREE.Vector3(60, -30, 0), dir: new THREE.Vector3(1, 0, 0), speed: 0, lit: 0, passes: 0, over: false, t: 0, jaw: 0.1, near: 99 };
    big.root.position.copy(this.B.pos);
    // the raptors: slow rounds over the wreck's far half
    this.R = paddlers.map((p, i) => ({ p, c: new THREE.Vector3(15 + i * 7.5, 0, i % 2 ? -3.5 : 3), r: 4.5 + i * 1.3, a: i * 2.1, s: i % 2 ? -1 : 1 }));
    this.seen = { pass: 0, over: 0, stalk: 0, ward: 0 };       // what has happened (the tests read it)
    this.update(0, { pos: new THREE.Vector3(-4, -1, 0), gaze: new THREE.Vector3(1, 0, 0), from: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), found: 0 });
  }

  get bold() { return this._bold || 0; }

  // the big one's heading and place from its state
  _place(dt) {
    const B = this.B, big = this.big;
    big.root.position.copy(B.pos);
    big.root.lookAt(_v.copy(B.pos).add(B.dir));
    const turn = B.turn || 0;
    big.pose(dt, { speed: B.speed, bend: clamp(turn * 1.2, -1, 1), jaw: B.jaw });
  }

  // above the bottom, under the surface
  _clear(p, over = 1.6) { p.y = clamp(p.y, bottomY(p.x, p.z) + over, -1.7); return p; }

  _begin(state, c) {
    const B = this.B, P = REGI;
    B.state = state; B.t = 0; B.lit = 0; B.turn = 0;
    // where she looks, level; and, where that would take the big one into the shallows by the quay, the
    // other way or straight out from the quay (the first of the three that keeps it in deep water)
    const g = _v.set(c.gaze.x, 0, c.gaze.z).normalize();
    const pick = (ok, first) => { for (const [x, z] of [...(first ? [first] : []), [g.x, g.z], [-g.x, -g.z], [1, 0]]) if (ok(x, z)) return g.set(x, 0, z); return g.set(1, 0, 0); };
    const right = _w;
    if (state === 'pass') {
      // across in front of her, far off: from one side to the other, a little under her
      pick((x, z) => c.pos.x + x * P.PASS.dist - Math.abs(z) * P.PASS.run >= P.SAFE - 2);
      right.set(-g.z, 0, g.x);
      const s = this.rng() < 0.5 ? 1 : -1;
      B.pos.copy(c.pos).addScaledVector(g, P.PASS.dist).addScaledVector(right, -s * P.PASS.run); B.pos.y = c.pos.y - 1.5 - this.rng() * 1.5;
      this._clear(B.pos);
      B.dir.copy(right).multiplyScalar(s); B.speed = P.PASS.speed; B.left = P.PASS.run * 2;
      this.seen.pass++; B.passes++;
    } else if (state === 'over') {
      // over her, between her and the light, from behind her and on ahead
      pick((x) => Math.min(c.pos.x - x * P.OVER.back, c.pos.x + x * (P.OVER.run - P.OVER.back)) >= P.SAFE - 2);
      right.set(-g.z, 0, g.x);
      B.pos.copy(c.pos).addScaledVector(g, -P.OVER.back).addScaledVector(right, 2.5 * Math.sign(right.x || 1)); B.pos.y = Math.min(-1.7, c.pos.y + P.OVER.up);
      B.dir.copy(g); B.speed = P.OVER.speed; B.left = P.OVER.run;
      this.seen.over++; B.over = true;
    } else if (state === 'stalk') {
      // out of the dark ahead of her and to one side, where the lamp's edge will find its eyes
      const s = this.rng() < 0.5 ? 1 : -1, a = s * lerp(P.STALK.side[0], P.STALK.side[1], this.rng()), from = P.STALK.from + HAV.HEAD;
      const ca = Math.cos(a), sa = Math.sin(a);
      // (with every flag found she turns for home: then it comes from that side, between her and the quay,
      // so it is in front of her lamp and not behind her back)
      pick((x, z) => c.pos.x + (x * ca + z * sa) * from >= P.SAFE + 2, c.home ? [-1, 0] : null);
      const d = _t.copy(g).applyAxisAngle(right.set(0, 1, 0), a);
      B.pos.copy(c.pos).addScaledVector(d, from); B.pos.y = c.pos.y - 0.6;      // (its head this far off)
      this._clear(B.pos, 1.3);
      B.dir.copy(c.pos).sub(B.pos).normalize();
      B.speed = 0;
      this.seen.stalk++;
    }
  }

  update(dt, c) {
    const P = REGI, B = this.B, set = this.set;
    const fw = set.fromWreck(c.pos), far = Math.max(0, fw.d - P.FAR);
    this.time += dt;
    const bold = this._bold = clamp(this.time / P.BOLD.time + far / P.BOLD.far + (c.found || 0) * P.BOLD.find + this.caught * P.BOLD.caught, 0, P.BOLD.max);
    const k = clamp(bold / 1.2, 0, 1);
    this.far = fw.d;
    B.t += dt;
    const toHer = _v.copy(c.pos).sub(B.pos), dist = toHer.length();
    this.headD = this.big.headPos.distanceTo(c.pos);
    let threat = 0.3 * clamp(far / 9, 0, 1), shade = 0;

    if (B.state === 'gone') {
      B.wait -= dt * (1 + far / 5);                     // away from the wreck it does not wait
      if (c.home && !this.seen.stalk) B.wait = Math.min(B.wait, P.HOME);
      B.speed = 0;
      if (B.wait <= 0 && c.pos.y < -1.6 && c.pos.x > P.SAFE) {
        // First it only passes. With all the flags found it comes for her, whatever it has done before:
        // the way home is the long one. Else over her once she is deep, a second pass, and then it comes.
        if (B.passes < 1) this._begin('pass', c);
        else if (c.home && !this.seen.stalk) this._begin('stalk', c);
        else if (!B.over && c.pos.y < P.OVER.deep && (c.found || 0) >= 2) this._begin('over', c);
        else if (B.passes < 2 && far < 1) this._begin('pass', c);
        else this._begin('stalk', c);
      }
    } else if (B.state === 'pass' || B.state === 'over') {
      B.pos.addScaledVector(B.dir, B.speed * dt); B.left -= B.speed * dt;
      // it follows the bottom, slowly
      if (B.state === 'pass') { const y = clamp(B.pos.y, bottomY(B.pos.x, B.pos.z) + 1.6, -1.7); B.pos.y = damp(B.pos.y, y, 1.5, dt); }
      B.turn = 0.12 * Math.sin(B.t * 0.4);
      threat = Math.max(threat, 0.45 * (1 - smooth(clamp((dist - 6) / 12, 0, 1))));
      if (B.state === 'over') {
        // its shadow: it is between her and the light
        const h = Math.hypot(toHer.x, toHer.z);
        if (B.pos.y > c.pos.y) shade = 1 - smooth(clamp((h - 2.5) / 7, 0, 1));
      }
      if (B.left <= 0) { B.state = 'gone'; B.wait = lerp(P.BACK[0], P.BACK[1], k) * (B.passes < 2 ? 0.6 : 1); }
    } else if (B.state === 'stalk') {
      // toward her, head first, slowly; the lamp on its head counts up to turning it away
      const want = toHer.normalize();
      const before = B.dir.clone();
      B.dir.lerp(want, 1 - Math.exp(-1.6 * dt)).normalize();
      B.turn = wrapAngle(Math.atan2(B.dir.x, B.dir.z) - Math.atan2(before.x, before.z)) / Math.max(dt, 1e-3) * 0.4;
      B.speed = damp(B.speed, lerp(P.STALK.speed[0], P.STALK.speed[1], k), 0.8, dt);
      B.pos.addScaledVector(B.dir, B.speed * dt);
      this._clear(B.pos, 1.0);
      const head = this.big.headPos;
      const lit = set.lit(head, c.from, c.dir, DYK.LAMP.reach);
      B.lit = Math.max(0, B.lit + (lit > P.WARD.lit ? dt : -dt * 0.4));
      B.jaw = damp(B.jaw, dist < 7 ? 0.45 : 0.12, 2, dt);
      const hd = head.distanceTo(c.pos);
      B.near = Math.min(B.near, hd);
      threat = Math.max(threat, 1 - clamp((hd - P.STALK.reach) / (P.STALK.from - P.STALK.reach), 0, 1) ** 1.6);
      // out where it is bold the lamp has to stay on it longer; and it turns where the water gets shallow
      const warded = B.lit >= P.WARD.hold * (1 + far / 6);
      if (warded || head.x < P.SAFE - 1 || c.pos.x < P.SAFE - 2.5) {
        B.state = 'flee'; B.t = 0; if (warded) this.seen.ward++;
        B.away = _t.copy(B.pos).sub(c.pos).setY(-0.25 * dist).normalize().clone();
        if (!warded) B.away.set(1, -0.15, B.pos.z > c.pos.z ? 0.5 : -0.5).normalize();
      } else if (hd < P.STALK.reach) this.taken = 'big';
    } else if (B.state === 'flee') {
      // it turns and is gone into the dark
      const before = B.dir.clone();
      B.dir.lerp(B.away, 1 - Math.exp(-2.6 * dt)).normalize();
      B.turn = wrapAngle(Math.atan2(B.dir.x, B.dir.z) - Math.atan2(before.x, before.z)) / Math.max(dt, 1e-3) * 0.4;
      B.speed = damp(B.speed, P.WARD.flee, 2.2, dt);
      B.jaw = damp(B.jaw, 0.1, 3, dt);
      B.pos.addScaledVector(B.dir, B.speed * dt);
      threat = Math.max(threat, 0.5 * (1 - clamp(B.t / 3, 0, 1)));
      if (B.t > 5 || dist > 30) { B.state = 'gone'; B.wait = lerp(P.BACK[0], P.BACK[1], k); }
    }
    this._place(dt);
    // its eyes answer the lamp from further off than the lamp shows anything else, and from well outside
    // its cone: two points of light in the dark are the first she sees of it
    for (const e of this.big.eyes) {
      const l = B.state === 'gone' ? 0 : set.lit(e.position, c.from, c.dir, P.EYES.reach, P.EYES.spread);
      e.material.opacity = damp(e.material.opacity, clamp(l * 1.6, 0, 1), 10, dt);
    }

    // ---- the raptors at the surface
    for (const r of this.R) {
      r.a += r.s * P.RAPTOR.speed / r.r * dt;
      // the longer she is down the more they are over where she is (never by the quay)
      const pull = clamp(bold - 0.35, 0, 1) * 0.25;
      r.c.x = Math.max(P.RAPTOR.clear + r.r, r.c.x + clamp(c.pos.x - r.c.x, -1, 1) * pull * dt);
      r.c.z += clamp(c.pos.z - r.c.z, -1, 1) * pull * dt;
      const x = r.c.x + Math.cos(r.a) * r.r, z = r.c.z + Math.sin(r.a) * r.r;
      r.p.root.position.set(x, 0, z);
      r.p.root.rotation.y = Math.atan2(-Math.sin(r.a) * r.s, Math.cos(r.a) * r.s);
      r.p.update(dt);
      const h = Math.hypot(x - c.pos.x, z - c.pos.z);
      if (c.pos.y > -4 && h < 5) threat = Math.max(threat, 0.6 * (1 - h / 5) * clamp((c.pos.y + 4) / 2.5, 0, 1));
      if (h < 1.6 && c.pos.y < -0.6) shade = Math.max(shade, 0.3 * (1 - h / 1.6));
      if (c.pos.y > -P.RAPTOR.depth && h < P.RAPTOR.reach) this.taken = this.taken || 'raptor';
    }
    this.threat = damp(this.threat, threat, threat > this.threat ? 2.5 : 0.7, dt);
    this.shade = damp(this.shade, shade, 3, dt);
  }

  state() {
    const B = this.B;
    return { time: +this.time.toFixed(1), bold: +this.bold.toFixed(2), threat: +this.threat.toFixed(2), far: +(this.far || 0).toFixed(1), big: { state: B.state, wait: +B.wait.toFixed(1), d: +(this.headD || 0).toFixed(1), lit: +B.lit.toFixed(2) }, seen: { ...this.seen }, taken: this.taken };
  }
}
