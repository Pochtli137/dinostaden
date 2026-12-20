// The apple at Bashqim's stand (docs/sidouppdrag.md, Äpplet). Kim 2026-12-05:
// "Gör så att man kan få det där äpplet av bashqim." When his task is done he
// says "Ta ett äpple på vägen. Det är på huset!" (quests/bashqim.js `again`),
// and now she can: E, a tap on the basket or the touch button takes one. The
// apple leaves the basket, lands in her left hand (the right one holds the
// blaster), and she eats it in a couple of bites while she walks on.
//
// One apple a visit: he offers a new one when she has been away (APPLE.BORTA)
// and talks to him again. The apple is only a kind gesture: it changes
// nothing in the game.
//
//   const a = new AppleTreat({ side, basket })   // quests/bashqim.js extra(side)
//   a.offer()            // he has said the line: the basket can be taken from
//   a.restore()          // before the hero's mixer (sido/index.js restore, game/update.js)
//   a.update(dt, ctx)    // after it: the prompt, the flight, her arm, the bites
//   a.act()              // E, the tap, the touch button
//   a.label()            // the touch button's word, or null

import * as THREE from 'three';
import { keyCapCss } from './marker.js';
import { apple as makeApple } from './sets.js';
import { rideWith } from '../terrain.js';

// ---------------- Rattarna
export const APPLE = {
  NARA: 2.4,          // hur nära korgen hon måste stå för att kunna ta ett äpple (meter)
  BORTA: 35,          // hur långt bort hon måste gå innan Bashqim bjuder på ett nytt (meter)
  FLYG: 0.55,         // hur länge äpplet flyger från korgen till hennes hand (sekunder)
  BAGE: 0.35,         // hur hög båge äpplet flyger i (meter)
  TUGGOR: 2,          // hur många tuggor hon tar
  TUGGA_S: 1.25,      // hur lång tid en tugga tar, med tuggandet efteråt (sekunder)
  STORLEK: 1.15,      // äpplets storlek i handen (1 = som i korgen)
  KNAPP: 'Ta äpple',  // vad pekknappen heter
};

const UP = new THREE.Vector3(0, 1, 0);
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------- bones (as bike.js and story.js)
// The mixer writes a bone only when its blended value changed, so every bone posed here is put
// back before the mixer runs again (restore).
class Rig {
  constructor() { this.saved = new Map(); }
  keep(b) { if (b && !this.saved.has(b)) this.saved.set(b, b.quaternion.clone()); }
  restore() { if (!this.saved.size) return; for (const [b, q] of this.saved) b.quaternion.copy(q); this.saved.clear(); }
}
const _pq = Q();
function setWorldQuat(rig, bone, qw) {
  rig.keep(bone);
  bone.parent.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(qw));
  bone.updateMatrixWorld(true);
}
function turnWorld(rig, bone, delta) { setWorldQuat(rig, bone, bone.getWorldQuaternion(Q()).premultiply(delta)); }
function ik2(rig, up, lo, end, t, pole) {
  const a = up.getWorldPosition(V()), b = lo.getWorldPosition(V()), c = end.getWorldPosition(V());
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const d = Math.max(1e-3, Math.min((l1 + l2) * 0.999, a.distanceTo(t)));
  const dir = V().subVectors(t, a).normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const pn = V().subVectors(pole, a); pn.addScaledVector(dir, -pn.dot(dir));
  if (pn.lengthSq() < 1e-8) pn.set(0, 1, 0).addScaledVector(dir, -dir.y);
  pn.normalize();
  const joint = V().copy(a).addScaledVector(dir, l1 * cosA).addScaledVector(pn, l1 * Math.sqrt(1 - cosA * cosA));
  turnWorld(rig, up, Q().setFromUnitVectors(V().subVectors(b, a).normalize(), V().subVectors(joint, a).normalize()));
  const b2 = lo.getWorldPosition(V()), c2 = end.getWorldPosition(V());
  turnWorld(rig, lo, Q().setFromUnitVectors(V().subVectors(c2, b2).normalize(), V().subVectors(t, b2).normalize()));
}
function handFrame(hand) {
  const mid = hand.children.find((o) => /^middle_01/.test(o.name)), th = hand.children.find((o) => /^thumb_01/.test(o.name));
  const f = mid ? mid.position.clone().normalize() : new THREE.Vector3(0, 1, 0);
  const t0 = th ? th.position.clone().normalize() : new THREE.Vector3(1, 0, 0);
  const t = t0.addScaledVector(f, -t0.dot(f)).normalize();
  const p = V().crossVectors(f, t);      // the left hand's palm
  return { f, p, t: V().crossVectors(f, p) };
}
function frameRot(L, P) {
  const mL = new THREE.Matrix4().makeBasis(L.f, L.p, L.t), mP = new THREE.Matrix4().makeBasis(P.f, P.p, P.t);
  return Q().setFromRotationMatrix(mP.multiply(mL.transpose()));
}

export class AppleTreat {
  // side: the SideQuests manager; basket: sets.js appleBasket() where it stands in the world
  constructor({ side, basket }) {
    this.side = side; this.c = side.c;
    this.basket = basket;
    this.apples = basket.userData.apples || [];
    this.rig = new Rig();
    this.offered = false;        // he has said "Ta ett äpple" and she has not taken it yet
    this.had = false;            // she has had one this visit
    this.eat = null;             // { t, from, hero, bites }
    this.taken = 0;              // apples taken since the game began (the tests read it)
    this.inHand = makeApple();
    this.inHand.visible = false;
    this.inHand.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = true; } });
    this.bite = [];
    const flesh = new THREE.MeshStandardMaterial({ color: '#fff3d6', roughness: 0.8 });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), flesh);
      b.visible = false; this.inHand.add(b); this.bite.push(b);
    }
    side.group.add(this.inHand);
    this.at = V();
    this._prompt();
    this._keys();
  }

  get busy() { return !!this.eat; }
  // the basket's middle in the world
  _basketAt() { this.basket.updateWorldMatrix(true, false); return this.at.set(0, this.basket.userData.top || 0.7, 0).applyMatrix4(this.basket.matrixWorld); }

  // Bashqim has offered one (quests/bashqim.js again); false when she has had this visit's apple
  offer() { if (this.had) return false; this.offered = true; return true; }
  get mayOffer() { return !this.had; }

  // can she take one now
  can() {
    if (!this.offered || this.eat || !this.basket.visible) return false;
    const h = this.c.hero();
    if (!h || h.dead || this.c.phase() !== 'play') return false;
    if (this.c.riding && this.c.riding()) return false;
    const b = this._basketAt();
    return Math.hypot(h.pos.x - b.x, h.pos.z - b.z) <= APPLE.NARA;
  }
  label() { return this.can() ? APPLE.KNAPP : null; }

  // E, the tap, the touch button
  act() {
    if (!this.can()) return false;
    const h = this.c.hero();
    const src = this.apples.filter((a) => a.visible).pop();
    if (!src) return false;
    src.visible = false;
    const from = src.getWorldPosition(V());
    this.eat = { t: 0, from, hero: h, bites: 0, q0: src.getWorldQuaternion(Q()) };
    this.inHand.position.copy(from); this.inHand.quaternion.copy(this.eat.q0);
    rideWith(this.inHand, h.model);   // on the hills the apple is lifted as her hand is (terrain.js: she rides as one piece)
    this.inHand.scale.setScalar(1);
    for (const b of this.bite) b.visible = false;
    this.inHand.visible = true;
    this.offered = false; this.had = true; this.taken++;
    this.c.log({ type: 'side', name: 'apple_take', left: this.apples.filter((a) => a.visible).length });
    return true;
  }

  restore() { this.rig.restore(); }

  // ctx: { t, hero }
  update(dt, ctx) {
    const h = ctx.hero;
    // a new visit: she has been away, the basket is full again
    if (this.had && !this.eat && h) {
      const b = this._basketAt();
      if (Math.hypot(h.pos.x - b.x, h.pos.z - b.z) > APPLE.BORTA) { this.had = false; this.offered = false; for (const a of this.apples) a.visible = true; }
    }
    this._showPrompt();
    const e = this.eat;
    if (!e) return;
    if (!h || h !== e.hero || h.dead || this.c.phase() !== 'play') { this._stop(); return; }
    e.t += dt;
    const C = APPLE.TUGGA_S, T0 = APPLE.FLYG, T1 = T0 + APPLE.TUGGOR * C, OUT = 0.45;
    if (e.t >= T1 + OUT) { this._stop(); this.c.log({ type: 'side', name: 'apple_eaten', bites: e.bites }); return; }
    const M = h.model, B = (n) => M.getObjectByName(n);
    const up = B('upperarm_l'), lo = B('lowerarm_l'), hand = B('hand_l'), head = B('Head');
    if (!up || !lo || !hand) { this._stop(); return; }
    M.updateMatrixWorld(true);
    if (!h._appleFrame) h._appleFrame = handFrame(hand);
    const F = h._appleFrame;
    const f = V().set(Math.sin(h.heading), 0, -Math.cos(h.heading)), r = V().crossVectors(f, UP).normalize();
    const E = head ? head.getWorldPosition(V()) : V().set(h.pos.x, 1.5, h.pos.z);
    const sh = up.getWorldPosition(V());
    // the three places of the hand: out towards the basket, in front of her chest, at her mouth
    const toB = V().subVectors(e.from, sh); toB.y = 0;
    const reach = V().copy(sh).addScaledVector(toB.lengthSq() > 1e-6 ? toB.normalize() : f, 0.4).addScaledVector(UP, -0.18);
    const chest = V().copy(E).addScaledVector(UP, -0.36).addScaledVector(f, 0.25).addScaledVector(r, -0.1);
    const mouth = V().copy(E).addScaledVector(UP, -0.115).addScaledVector(f, 0.125).addScaledVector(r, -0.035);
    // where in the eating she is: w the arm's weight, m 0 at the chest .. 1 at the mouth
    let w = 1, m = 0, target;
    if (e.t < T0) { w = smooth(e.t / 0.3); target = V().lerpVectors(reach, chest, smooth((e.t - T0 * 0.75) / (T0 * 0.5))); }
    else if (e.t < T1) {
      const u = (e.t - T0) % C, k = Math.floor((e.t - T0) / C);
      m = u < 0.32 ? smooth(u / 0.32) : u < 0.52 ? 1 : 1 - smooth((u - 0.52) / 0.3);
      if (u >= 0.34 && e.bites <= k) this._bite(e, mouth);
      // chewing: the hand rests a little lower each time, and nods with the jaw
      target = V().lerpVectors(chest, mouth, m);
      if (m === 0) target.y += Math.sin((u - 0.82) * 14) * 0.006;
    } else { w = 1 - smooth((e.t - T1) / OUT); target = chest; }
    const cur = hand.getWorldPosition(V());
    const pole = V().copy(sh).addScaledVector(UP, -0.6).addScaledVector(r, -0.45).addScaledVector(f, -0.15);
    ik2(this.rig, up, lo, hand, V().lerpVectors(cur, target, w), pole);
    // the hand: fingers up and inwards, the palm to her face
    const fw = V().copy(UP).multiplyScalar(0.75).addScaledVector(r, 0.55).addScaledVector(f, -0.2 * m).normalize();
    const pw = V().copy(f).negate(); pw.addScaledVector(fw, -pw.dot(fw)).normalize();
    this.rig.keep(hand);
    setWorldQuat(this.rig, hand, hand.getWorldQuaternion(Q()).slerp(frameRot(F, { f: fw, p: pw, t: V().crossVectors(fw, pw) }), w));
    // the apple: through the air from the basket, then in her palm
    const hp = hand.getWorldPosition(V()), hq = hand.getWorldQuaternion(Q());
    const palm = V().copy(hp).addScaledVector(F.f.clone().applyQuaternion(hq), 0.075).addScaledVector(F.p.clone().applyQuaternion(hq), 0.04);
    const A = this.inHand;
    if (e.t < T0) {
      const k = smooth(e.t / T0);
      A.position.lerpVectors(e.from, palm, k); A.position.y += Math.sin(Math.PI * k) * APPLE.BAGE;
      A.quaternion.copy(e.q0); A.rotateX(k * 5);
      A.scale.setScalar(1 + (APPLE.STORLEK - 1) * k);
    } else {
      A.position.copy(palm);
      A.quaternion.copy(hq);
      const left = 1 - 0.14 * e.bites;
      A.scale.setScalar(APPLE.STORLEK * left * (e.t > T1 ? 1 - smooth((e.t - T1) / (OUT * 0.8)) : 1));
    }
    // her head down a little to the apple at each bite
    if (head && m > 0.01) turnWorld(this.rig, head, Q().setFromAxisAngle(r, -0.16 * m));
  }

  _bite(e, mouth) {
    const b = this.bite[e.bites % this.bite.length];
    e.bites++;
    if (b) {
      // a pale hollow on the side of the apple that faces her mouth
      const d = this.inHand.worldToLocal(mouth.clone()).normalize();
      const turn = Q().setFromAxisAngle(UP, (e.bites - 1) * 0.9);
      b.position.copy(d.applyQuaternion(turn)).multiplyScalar(0.027);
      b.visible = true;
    }
    if (this.c.sound) this.c.sound.play('apple_bite', { x: mouth.x, y: mouth.y, z: mouth.z }, {});
    this.c.log({ type: 'side', name: 'apple_bite', n: e.bites });
  }

  _stop() { this.eat = null; this.inHand.visible = false; }

  // ---------------------------------------------------------------- the prompt, the key and the tap
  _prompt() {
    if (typeof document === 'undefined') return;
    keyCapCss();
    const el = document.createElement('div');
    el.className = 'side-prompt apple-prompt';
    el.innerHTML = '<b>E</b>';
    el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.act(); });
    this.promptEl = el;
  }
  _showPrompt() {
    const el = this.promptEl;
    if (!el) return;
    let sc = null;
    if (this.can()) {
      const b = this._basketAt();
      const v = V().set(b.x, b.y + 0.12 + (this.c.lift ? this.c.lift(b.x, b.z) : 0), b.z).project(this.c.camera);
      if (v.z <= 1) sc = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
    }
    this.target = sc;
    if (!sc) { if (!el.hidden) el.hidden = true; return; }
    el.hidden = false;
    el.style.left = (sc.x + 22).toFixed(0) + 'px';
    el.style.top = sc.y.toFixed(0) + 'px';
  }
  _keys() {
    if (typeof addEventListener === 'undefined') return;
    // (E is the manager's: sido/index.js _keys, where the apple goes before the talk)
    // a tap on the basket (touch); not in the left half, where a finger is the stick's thumb (as bike.js)
    this._pd = (ev) => {
      if (ev.pointerType === 'mouse' || !this.target || !this.can()) return;
      if (ev.clientX < innerWidth * 0.5 || Math.hypot(ev.clientX - this.target.x, ev.clientY - (this.target.y + 20)) > 70) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      this.act();
    };
    addEventListener('pointerdown', this._pd, true);
  }

  // for the tests (sido/index.js state().extras)
  state() {
    const r3 = (v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
    const h = this.c.hero();
    const head = h && h.model.getObjectByName('Head'), hand = h && h.model.getObjectByName('hand_l');
    return {
      offered: this.offered, had: this.had, can: this.can(), label: this.label(), taken: this.taken,
      inBasket: this.apples.filter((a) => a.visible).length, of: this.apples.length,
      eating: this.eat ? { t: +this.eat.t.toFixed(2), bites: this.eat.bites } : null,
      apple: this.inHand.visible ? r3(this.inHand.position) : null,
      basket: r3(this._basketAt()),
      head: head ? r3(head.getWorldPosition(V())) : null, hand: hand ? r3(hand.getWorldPosition(V())) : null,
      prompt: !!(this.promptEl && !this.promptEl.hidden), target: this.target ? { x: Math.round(this.target.x), y: Math.round(this.target.y) } : null,
    };
  }

  reset() { this._stop(); this.rig.restore(); this.offered = false; this.had = false; for (const a of this.apples) a.visible = true; }

  dispose() {
    this._stop(); this.rig.restore();
    if (this.promptEl) this.promptEl.remove();
    if (this._pd) removeEventListener('pointerdown', this._pd, true);
    this.side.group.remove(this.inHand);
  }
}
