// Järnpojken, for Tyra and her grandfather (sido/quests/jarnpojken.js): at the
// little iron boy behind Finska kyrkan, close up. Three things, as people do
// there: pat him on the head (a few strokes back and forth), put a coin on
// his bench, and put on the hat Morfar has knitted for him.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): every stroke counts, the
// coin lands wherever it is let go (nearer the ring by his feet is only a
// little better), and the hat goes on with one press.
//
// Controls: stroking ← → in turn (A D), or a finger (the mouse) dragged side to
// side; the coin and the hat with Space (E, Enter), the big button or a tap.
//
// The statue is the quest's own in the street (sido/saker.js jarnpojke, in
// the quest's set); the game shines its head, and the coin and the hat stay
// on it afterwards. The set's frame: origin at the statue, local +z towards
// the onlooker.
//
// Score: 0.45 for playing, + 0.15 the pats, + up to 0.25 for the coin (by how
// near the ring it lands), + 0.15 the hat. Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, blankInput, clamp, lerp } from './kit.js';

const PATS = 6;
const SWING = 1.6;                 // s for the coin to swing across and back

const hatIcon = () => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M18 66 C18 34 82 34 82 66 Z" fill="#c8342c" stroke="#7a1c16" stroke-width="5"/><rect x="14" y="62" width="72" height="16" rx="7" fill="#f2efe6" stroke="#7a1c16" stroke-width="5"/><circle cx="50" cy="28" r="11" fill="#f2efe6" stroke="#7a1c16" stroke-width="5"/></svg>`;
const coinIcon = () => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="36" fill="#e2b440" stroke="#8a6414" stroke-width="6"/><circle cx="50" cy="50" r="24" fill="none" stroke="#8a6414" stroke-width="3"/><text x="50" y="62" text-anchor="middle" font-family="Avenir Next, Arial" font-weight="900" font-size="32" fill="#8a6414">1</text></svg>`;
const patIcon = () => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><ellipse cx="50" cy="64" rx="26" ry="22" fill="#b9b4ae" stroke="#4a4038" stroke-width="5"/><path d="M30 34 C30 20 70 20 70 34 L70 44 L30 44 Z" fill="#fff8ea" stroke="#5b4636" stroke-width="5"/><path d="M14 20 L86 20" stroke="#ffd36a" stroke-width="5" stroke-linecap="round" stroke-dasharray="8 8"/></svg>`;

// a knitted hat: red with a white brim and a pompom, for a head 15 cm boy's size
function knittedHat() {
  const g = new THREE.Group(); g.name = 'jarnpojke_hat';
  const red = new THREE.MeshStandardMaterial({ color: '#c8342c', roughness: 1 }), white = new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: 1 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), red); cap.scale.y = 1.15; g.add(cap);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.007, 8, 20), white); brim.rotation.x = Math.PI / 2; g.add(brim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), white); pom.position.y = 0.036; g.add(pom);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(0.8);      // seen in the pictures: at full size it was twice his head
  return g;
}

export default class Jarnpojken extends MiniGame {
  static id = 'jarnpojken';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.2, 0.5, 0.8];
    const set = ctx.side && ctx.side.active && ctx.side.active.q._set;
    this.boy = set ? set.userData.boy : null;
    this.head = this.boy ? this.boy.userData.head : null;
    this.headMat = this.boy ? this.boy.userData.headMat : null;
    this.shine0 = this.headMat ? this.headMat.roughness : 0.22;
    this.benchY = this.boy ? this.boy.userData.benchTop : 0.11;
    this.sparks = new Bits(G, { n: 60, size: 0.004, color: 0xfff2b0, gravity: -0.5, drag: 1.5, life: 0.7 });
    // the ring by his feet where the coin should go
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.02, 24), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(0.06, this.benchY + 0.002, 0.07); this.ring.visible = false; G.add(this.ring);
    this.coin = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.002, 18), new THREE.MeshStandardMaterial({ color: '#e2b440', roughness: 0.3, metalness: 1 }));
    this.coin.visible = false; G.add(this.coin);
    this.hat = knittedHat(); this.hat.visible = false; G.add(this.hat);
    // Tyra and her grandfather come and watch
    this.nora = ctx.npcs ? ctx.npcs.get('Tyra') : null;
    this.morfar = ctx.npcs ? ctx.npcs.get('Morfar') : null;
    const look = this.W(0, 0.1, 0);
    for (const [n, x, z] of [[this.nora, 0.55, 0.75], [this.morfar, 1.15, 1.1]]) {
      if (!n) continue;
      const p = this.W(x, 0, z);
      n.place(p.x, p.z, ((Math.atan2(look.x - p.x, -(look.z - p.z)) * 180 / Math.PI) + 360) % 360);
      n.model.visible = true; n.calling = false; n.look = { x: look.x, z: look.z, y: 0.1 }; n.pose('idle');
    }
    // the steps across the top, the hand on the screen for the pats
    this.hud.steps([patIcon(), coinIcon(), hatIcon()]);
    this.hud.setStep(0);
    this.handEl = document.createElement('div');
    this.handEl.style.cssText = 'position:absolute;width:120px;height:120px;transform:translate(-50%,-80%);pointer-events:none;transition:opacity .3s';
    this.handEl.innerHTML = ICON.hand('side');
    this.hud.el.appendChild(this.handEl);
    this.hud.button('act', ICON.hand('tap'), { right: '4vw', bottom: '6vh', size: 140 });
    this.hud.hint([ICON.key('←'), ICON.key('→')], 'side');
    this.phase = 'pat'; this.pt = 0; this.pats = 0; this.lastSide = 0; this.drag = 0;
    this.coinQ = 0; this.swing = 0;
    this.sfx.pop();
  }

  tick(dt, inp) {
    this.pt += dt;
    const press = inp.actPressed || inp.buttonsPressed.has('act') || inp.pressed.has('Enter') || inp.pressed.has('KeyE');
    const headW = this.head ? this.head.getWorldPosition(new THREE.Vector3()) : this.W(0, 0.24, 0);
    if (this.phase === 'pat') {
      // a stroke is a change of side: ← then →, or the finger dragged one way then the other
      let side = 0;
      if (inp.leftPressed) side = -1;
      if (inp.rightPressed) side = 1;
      if (inp.pointer.down && !inp.buttons.act) {
        this.drag += inp.pointer.dx;
        if (this.drag > 40) { side = 1; this.drag = 0; } else if (this.drag < -40) { side = -1; this.drag = 0; }
      } else this.drag = 0;
      if (side && side !== this.lastSide) {
        this.lastSide = side; this.pats++;
        this.hud.hideHint();
        this.sfx.rustle(); this.sfx.tone(900 + this.pats * 90, 0.08, 'triangle', 0.12);
        this.sparks.burst(this.group.worldToLocal(headW.clone()).add(new THREE.Vector3(0, 0.03, 0)), 6, 0.25, 0.3);
        this._x = side;
        if (this.headMat) { this.headMat.roughness = lerp(this.shine0, 0.05, this.pats / PATS); this.headMat.color.lerp(new THREE.Color('#e6e1d8'), 0.12); }
        if (this.pats >= PATS) {
          this.phase = 'coin'; this.pt = 0; this.hud.setStep(1); this.sfx.good(); this.hud.flash('good');
          this.hud.popAt('Tur!', headW.clone().add(new THREE.Vector3(0, 0.12, 0)), this.camera);
          this.ring.visible = true; this.coin.visible = true;
          this.hud.hint([ICON.key('Mellanslag', 230)], 'tap');
          if (this.nora) this.nora.gesture('nod');
        }
      }
      // the hand follows the strokes over his head
      this._handX = lerp(this._handX || 0, (this._x || 0) * 40, 1 - Math.exp(-14 * dt));
      const s = headW.clone().project(this.camera);
      this.handEl.style.left = ((s.x * 0.5 + 0.5) * innerWidth + this._handX) + 'px';
      this.handEl.style.top = ((-s.y * 0.5 + 0.5) * innerHeight) + 'px';
      this.handEl.style.opacity = '1';
    } else this.handEl.style.opacity = '0';
    if (this.phase === 'coin') {
      // the coin swings over the bench; let go when it is over the ring
      this.swing += dt;
      const x = Math.sin(this.swing * Math.PI * 2 / SWING) * 0.17;
      this.coin.position.set(x, this.benchY + 0.09, 0.07);
      this.coin.rotation.set(Math.PI / 2, 0, this.swing * 3);
      this.ring.material.opacity = 0.6 + Math.sin(this.t * 6) * 0.3;
      if (press && this.pt > 0.3) {
        this.coinQ = clamp(1 - Math.abs(x - this.ring.position.x) / 0.14, 0, 1);
        this.phase = 'drop'; this.pt = 0; this.dropX = x; this.hud.hideHint();
      }
    } else if (this.phase === 'drop') {
      const k = clamp(this.pt / 0.35, 0, 1);
      this.coin.position.set(this.dropX, this.benchY + 0.09 * (1 - k * k) + 0.0015, 0.07);
      this.coin.rotation.set(lerp(Math.PI / 2, 0, k), 0, 0);
      if (k >= 1) {
        this.sfx.ding(); this.sfx.tone(2400, 0.1, 'sine', 0.08, 0.05);
        const word = this.coinQ > 0.7 ? 'Mitt i!' : this.coinQ > 0.3 ? 'Fint!' : 'Den ligger där!';
        this.hud.popAt(word, this.W(this.dropX, this.benchY + 0.08, 0.07), this.camera);
        if (this.coinQ > 0.7) this.hud.flash('good');
        this.ring.visible = false;
        this.phase = 'hat'; this.pt = 0; this.hud.setStep(2);
        this.hud.hint([ICON.key('Mellanslag', 230)], 'tap');
        if (this.morfar) this.morfar.gesture('nod');
      }
    } else if (this.phase === 'hat') {
      // the hat hangs over his head, waiting
      const top = this.group.worldToLocal(headW.clone()).add(new THREE.Vector3(0, 0.028, 0));
      this.hat.visible = true;
      this.hat.position.set(top.x, top.y + 0.07 + Math.sin(this.t * 3) * 0.008, top.z);
      this.hat.rotation.set(-0.35, 0, Math.sin(this.t * 2) * 0.1);
      if (press && this.pt > 0.3) { this.phase = 'hatdown'; this.pt = 0; this.hud.hideHint(); this.hatTop = top; }
    } else if (this.phase === 'hatdown') {
      const k = clamp(this.pt / 0.4, 0, 1), top = this.hatTop;
      this.hat.position.set(top.x, top.y + 0.07 * (1 - k), top.z);
      this.hat.rotation.set(-0.35 - 0.2 * k, 0, 0);
      if (k >= 1) {
        this.sfx.great(); this.hud.flash('good');
        this.hud.popAt(hatIcon(), headW.clone().add(new THREE.Vector3(0, 0.12, 0)), this.camera);
        if (this.nora) this.nora.gesture('wave');
        this.phase = 'over'; this.pt = 0; this.hud.setStep(3);
      }
    } else if (this.phase === 'over' && this.pt > 1.4) { this._end(); return; }
    this.sparks.update(dt);
    // close up: low, in front of him and a little to the side, his face and the bench in the picture
    const c = this.phase === 'pat' ? 0 : 1;
    this._c = lerp(this._c ?? 0, c, 1 - Math.exp(-2 * dt));
    this.cam(new THREE.Vector3(0.12 + this._c * 0.05, 0.42 + this._c * 0.04, 0.62 + this._c * 0.08), new THREE.Vector3(0, 0.17 - this._c * 0.03, 0), this.t < 0.05 ? 0 : 3, dt, 38);
    if (this.t > 180 && !this.done) this._end();
  }

  _end() {
    this.finish(0.45 + 0.15 * Math.min(1, this.pats / PATS) + 0.25 * this.coinQ + (this.phase === 'over' ? 0.15 : 0), { pats: this.pats, coin: +this.coinQ.toFixed(2), hat: this.phase === 'over', t: +this.t.toFixed(1) });
  }

  // the coin and the hat stay with him in the street; Tyra and Morfar back home with the quest
  end() {
    const cancelled = this.detail && this.detail.cancelled;
    if (this.boy && !cancelled) {
      if (this.coin.visible && this.phase !== 'coin') this.boy.attach(this.coin);
      if (this.hat.visible && (this.phase === 'over' || this.phase === 'hatdown')) this.boy.attach(this.hat);
    }
    if (this.headMat && cancelled) this.headMat.roughness = this.shine0;
    // Tyra turns from him to her, for the talk after
    const her = this.W(0, 0, 1.6);
    for (const n of [this.nora, this.morfar]) if (n) { n.look = null; n.place(n.pos.x, n.pos.z, ((Math.atan2(her.x - n.pos.x, -(her.z - n.pos.z)) * 180 / Math.PI) + 360) % 360); }
    return super.end();
  }

  botInput(kind) {
    const s = blankInput();
    if (this.phase === 'pat') { if ((this._bt = (this._bt || 0) + 1) % 8 === 0) { if (this.lastSide >= 0) s.leftPressed = true; else s.rightPressed = true; } }
    else if (this.phase === 'coin' && this.pt > 0.4) { const x = Math.sin(this.swing * Math.PI * 2 / SWING) * 0.17; if (kind !== 'bra' || Math.abs(x - this.ring.position.x) < 0.015) s.actPressed = true; }
    else if (this.phase === 'hat' && this.pt > 0.6) s.actPressed = true;
    return s;
  }

  dispose() { if (this.handEl) this.handEl.remove(); }
}
