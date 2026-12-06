// Fiska, for Rut's fish stall on Slottskajen (sido/quests/fisk.js): from the
// quay's edge into Strömmen. Cast (Space, the big button or a tap), wait for
// the float to bob, then a bite: the float goes under and she strikes (Space
// again) and reels the fish in by holding. Three fish: a perch, a herring and
// at last a salmon.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): the bite waits 2.6 s, a
// missed bite is only a new bite soon after, pressing too early does nothing,
// and while reeling the line never breaks: when the fish pulls and she holds
// on too hard the line goes slack for a moment and the fish swims out a bit.
// Holding the whole time still lands every fish, just slower.
//
// The set's frame (fisk.js places().game): origin where she stands, local -z
// out over the water, the quay's edge at local z = -EDGE. Things on the water
// (the float, the line, the fish) are kept off the hills' lift (terrSkip) and
// stand at the water's own height (water.js WATER.Y); the rod and the bucket
// near her are lifted by hand to the ground under her (terrain.js groundAt).
//
// Score: 0.3 for playing, + 0.45 x fish / 3, + up to 0.25 for time (all of
// it within 50 s, none after 150 s), - 0.02 per missed bite or slack line
// (at most 0.1). Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, blankInput, clamp, gltf, loadHeroine, lerp } from './kit.js';
import { fish, bucket, rod, FISH } from '../sido/saker.js';
import { WATER } from '../water.js';
import { groundAt } from '../terrain.js';

const ORDER = ['abborre', 'stromming', 'lax'];
const EDGE = 0.9;                 // m from her to the quay's edge
const BITE_WINDOW = 2.6;          // s to strike
const REEL = 1.8;                 // m/s reeling in
const TIME_FULL = 50, TIME_NONE = 150;

const fishIcon = (on) => `<svg viewBox="0 0 100 70" xmlns="http://www.w3.org/2000/svg"><path d="M12 35 C28 10 62 8 78 35 C62 62 28 60 12 35 Z M78 35 L96 18 L92 35 L96 52 Z" fill="${on ? '#9fc4d6' : 'none'}" stroke="${on ? '#2d5a72' : '#fff8ea'}" stroke-width="5" stroke-linejoin="round" ${on ? '' : 'stroke-dasharray="9 7"'}/>${on ? '<circle cx="28" cy="31" r="4" fill="#173040"/>' : ''}</svg>`;

const CSS = `
.fk-meter { position: absolute; left: 50%; bottom: 5vh; transform: translateX(-50%); width: min(50vw, 380px); height: 34px; border-radius: 18px; background: rgba(40,26,14,.5); border: 3px solid rgba(255,248,234,.5); overflow: hidden; opacity: 0; transition: opacity .3s; }
.fk-meter.on { opacity: 1; }
.fk-meter .fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: linear-gradient(90deg, #8ce06e, #ffd36a 65%, #ff7b5c); transition: width .08s; }
.fk-dist { position: absolute; left: 50%; bottom: calc(5vh + 46px); transform: translateX(-50%); font: 800 22px "Avenir Next", Avenir, Arial, sans-serif; color: #fff8ea; text-shadow: 0 2px 6px rgba(0,0,0,.5); opacity: 0; transition: opacity .3s; }
.fk-dist.on { opacity: 1; }
`;

export default class Fiska extends MiniGame {
  static id = 'fiska';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.2, 0.5, 0.8];
    // the ground under her (the hills lift what stands there; the water has its own height)
    this.L = groundAt(G.position.x, G.position.z) || 0;
    this.waterY = WATER.Y;
    // things on the water and in her hands: off the hills' lift, at their own heights
    this.abs = new THREE.Group(); this.abs.name = 'fiska_abs'; this.abs.userData.terrSkip = true;
    G.add(this.abs);
    // the heroine (her own figure; the one in the world is hidden while the game plays)
    const kind = ctx.heroKind === 'kille' ? 'boy' : 'girl';
    this.her = await loadHeroine(kind);
    try {
      const side = await gltf(`/assets/anims/side_${kind}15.glb`);
      for (const c of side.animations) if (!this.her.actions[c.name]) this.her.actions[c.name] = this.her.mixer.clipAction(c);
    } catch (e) { console.warn('fiska: side clips', e); }
    G.add(this.her.root);
    this.her.root.rotation.y = Math.PI;      // facing the water (local -z)
    this.her.play(this.her.has('carry_idle') ? 'carry_idle' : 'idle', { fade: 0 });
    this.hand = this.her.model.getObjectByName('hand_r') || this.her.model.getObjectByName('hand_l');
    // the rod, the line, the float
    this.rod = rod(); this.abs.add(this.rod);
    this.rodA = 0.7;                         // its pitch above level (rad)
    const lineGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, () => new THREE.Vector3()));
    this.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf4f1ea, transparent: true, opacity: 0.85 }));
    this.line.frustumCulled = false; this.abs.add(this.line);
    this.float = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e0302a', roughness: 0.4 }));
    const bot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.4 }));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), new THREE.MeshStandardMaterial({ color: '#e0302a' })); stick.position.y = 0.1;
    this.float.add(top, bot, stick); this.float.visible = false; this.abs.add(this.float);
    // the rings on the water where the float lands or the fish bites
    this.rings = [];
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.visible = false; this.abs.add(r); this.rings.push({ m: r, t: 9 });
    }
    this.splash = new Bits(this.abs, { n: 80, size: 0.025, color: 0xe8f4f8, gravity: -9, drag: 0.4, life: 0.9 });
    // the bucket beside her, on the quay
    this.bucket = bucket(); this.bucket.position.set(0.75, this.L, 0.25); this.abs.add(this.bucket);
    this.inBucket = [];
    // the fish on the hook and in the air
    this.fishMesh = null;
    // the state
    this.k = 0; this.misses = 0; this.slacks = 0; this.early = 0;
    this.phase = 'ready'; this.pt = 0;
    this.spot = null; this.d = 0; this.D0 = 1; this.tension = 0; this.pull = false; this.pullT = 1.5;
    this.fpos = new THREE.Vector3(0, this.waterY, -6);
    // the screen
    const st = document.createElement('style'); st.textContent = CSS; this.hud.el.appendChild(st);
    this.hud.count(ORDER.length, fishIcon);
    this.meter = document.createElement('div'); this.meter.className = 'fk-meter'; this.meter.innerHTML = '<div class="fill"></div>';
    this.fill = this.meter.firstChild; this.hud.el.appendChild(this.meter);
    this.distEl = document.createElement('div'); this.distEl.className = 'fk-dist'; this.hud.el.appendChild(this.distEl);
    this.hud.button('reel', ICON.hand('tap'), { right: '4vw', bottom: '6vh', size: 150 });
    this.hud.hint([ICON.key('Mellanslag', 230)], 'tap');
    this.sfx.pop();
  }

  // the water's surface in the set's frame, a little wave on it
  _wy(x, z) { return this.waterY + Math.sin(this.t * 1.7 + x * 0.9) * 0.025 + Math.cos(this.t * 1.3 + z * 0.7) * 0.02; }

  _ring(x, z, s = 1) {
    const r = this.rings.find((q) => q.t > 1.2) || this.rings[0];
    r.t = 0; r.s = s; r.m.position.set(x, this.waterY + 0.02, z); r.m.visible = true;
  }

  tick(dt, inp) {
    this.pt += dt;
    const hold = inp.act || !!inp.buttons.reel || inp.held.has('KeyE');
    const press = inp.actPressed || inp.buttonsPressed.has('reel') || inp.pressed.has('KeyE');
    const kind = ORDER[this.k];
    if (this.phase === 'ready') {
      this.rodA = lerp(this.rodA, 0.7, 1 - Math.exp(-6 * dt));
      if (press) {
        this.phase = 'cast'; this.pt = 0; this.hud.hideHint(); this.sfx.swish();
        // where it lands: out in Strömmen, a little to one side or the other
        const a = (this.rng() - 0.5) * 0.7, D = 7 + this.rng() * 3.5;
        this.spot = new THREE.Vector3(Math.sin(a) * D, this.waterY, -EDGE - Math.cos(a) * D);
        this.D0 = Math.hypot(this.spot.x, this.spot.z + EDGE);
      }
    } else if (this.phase === 'cast') {
      // back over her shoulder, then out
      const k = this.pt / 0.7;
      this.rodA = k < 0.35 ? lerp(0.7, 1.85, k / 0.35) : lerp(1.85, 0.4, clamp((k - 0.35) / 0.3, 0, 1));
      if (k > 0.55) {
        const f = clamp((k - 0.55) / 0.45, 0, 1);
        const tip = this._tip();
        this.fpos.lerpVectors(tip, this.spot, f); this.fpos.y += Math.sin(f * Math.PI) * 2.2;
        this.float.visible = true;
      }
      if (k >= 1) {
        this.fpos.copy(this.spot); this._ring(this.spot.x, this.spot.z, 1); this.sfx.hiss(0.25, 1600, 1, 0.22);
        this.splash.burst(this.spot.clone().setY(this.waterY + 0.05), 10, 1.2, 1.5);
        this.phase = 'wait'; this.pt = 0; this.waitT = 1.6 + this.rng() * 2.2;
      }
    } else if (this.phase === 'wait') {
      this.rodA = lerp(this.rodA, 0.55, 1 - Math.exp(-3 * dt));
      this.fpos.y = this._wy(this.fpos.x, this.fpos.z) + 0.02;
      // a nibble or two before the bite: the float twitches
      if (this.pt > this.waitT * 0.55 && !this._nib) { this._nib = true; this._ring(this.fpos.x, this.fpos.z, 0.4); this.fpos.y -= 0.02; }
      if (press && this.pt > 0.3) { this.early++; this._pop('Vänta…', this.fpos, 0.9); }
      if (this.pt > this.waitT) {
        this.phase = 'bite'; this.pt = 0; this._nib = false;
        this.sfx.hiss(0.18, 2200, 1.4, 0.25); this.sfx.tone(880, 0.12, 'triangle', 0.2);
        this._pop('Napp!', this.fpos, 1.0);
        this.hud.hint([ICON.key('Mellanslag', 230)], 'tap');
        this._ring(this.fpos.x, this.fpos.z, 0.8);
      }
    } else if (this.phase === 'bite') {
      // the float goes under, comes up, goes under
      this.fpos.y = this._wy(this.fpos.x, this.fpos.z) - 0.05 - Math.abs(Math.sin(this.pt * 9)) * 0.06;
      if (Math.floor(this.pt * 3) !== Math.floor((this.pt - dt) * 3)) this._ring(this.fpos.x, this.fpos.z, 0.6);
      if (press) {
        this.phase = 'reel'; this.pt = 0; this.hud.hideHint();
        this.sfx.good(); this.hud.flash('good');
        this.d = Math.hypot(this.fpos.x, this.fpos.z + EDGE); this.D0 = Math.max(this.d, 1);
        this.tension = 0.2; this.pull = false; this.pullT = 1.0;
        this.meter.classList.add('on'); this.distEl.classList.add('on');
        this.splash.burst(this.fpos.clone().setY(this.waterY + 0.05), 14, 1.6, 2.0);
      } else if (this.pt > BITE_WINDOW) {
        this.misses++;
        this.phase = 'wait'; this.pt = 0; this.waitT = 1.2 + this.rng() * 1.0;
        this._pop('Den slank iväg!', this.fpos, 1.0, 'bad');
        this.hud.hideHint();
      }
    } else if (this.phase === 'reel' || this.phase === 'slack') {
      // the fish pulls now and then (the salmon more); she reels by holding
      this.pullT -= dt;
      if (this.pullT <= 0) {
        this.pull = !this.pull;
        this.pullT = this.pull ? (kind === 'lax' ? 1.0 : 0.7) + this.rng() * 0.5 : 1.2 + this.rng() * 1.0;
        if (this.pull) { this._ring(this.fpos.x, this.fpos.z, 0.7); this.sfx.hiss(0.15, 1400, 1.2, 0.15); }
      }
      const strength = kind === 'lax' ? 1.25 : kind === 'stromming' ? 0.7 : 1;
      if (this.phase === 'slack') {
        this.tension = Math.max(0, this.tension - dt * 1.6);
        this.d = Math.min(this.D0, this.d + dt * 0.6);
        if (this.pt > 1.0) { this.phase = 'reel'; this.pt = 0; }
      } else if (hold) {
        this.d -= REEL * (this.pull ? 0.25 : 1) * dt;
        this.tension += (this.pull ? 0.85 * strength : 0.12) * dt;
      } else {
        this.tension -= 0.7 * dt;
        if (this.pull) this.d = Math.min(this.D0, this.d + 0.35 * strength * dt);
      }
      this.tension = clamp(this.tension, 0, 1);
      if (this.phase === 'reel' && this.tension >= 1) {
        this.phase = 'slack'; this.pt = 0; this.slacks++; this.sfx.bad();
        this._pop('Släpp lite!', this.fpos, 1.0, 'bad');
      }
      // the float comes in along the way it went out, zigzagging while the fish pulls
      const f = clamp(this.d / this.D0, 0, 1);
      const sx = this.spot ? this.spot.x : 0;
      this.fpos.x = sx * f + (this.pull ? Math.sin(this.t * 7) * 0.25 : 0) * f;
      this.fpos.z = -EDGE - (this.D0 * f) * (this.spot ? Math.abs(this.spot.z + EDGE) / Math.max(0.1, Math.hypot(this.spot.x, this.spot.z + EDGE)) : 1);
      this.fpos.y = this._wy(this.fpos.x, this.fpos.z) - (this.pull ? 0.06 : 0.01);
      this.rodA = lerp(this.rodA, this.pull ? 0.38 : 0.55, 1 - Math.exp(-6 * dt));
      this.fill.style.width = (this.tension * 100).toFixed(0) + '%';
      this.distEl.textContent = Math.max(0, this.d).toFixed(1).replace('.', ',') + ' m';
      if (this.d <= 0.25) this._catch(kind);
    } else if (this.phase === 'catch') {
      // the fish flies up out of the water and into the bucket
      const k = clamp(this.pt / 1.1, 0, 1);
      const a = this.catchFrom, b = this.bucket.position.clone().add(new THREE.Vector3(0, 0.35, 0));
      const p = new THREE.Vector3().lerpVectors(a, b, k); p.y += Math.sin(k * Math.PI) * 2.0;
      this.fishMesh.position.copy(p);
      this.fishMesh.rotation.set(Math.sin(this.t * 14) * 0.5, Math.PI * 0.5 + k * 3, Math.PI / 2);
      this.rodA = lerp(this.rodA, 1.1, 1 - Math.exp(-5 * dt));
      if (k >= 1) {
        this.fishMesh.position.set(this.bucket.position.x + (this.rng() - 0.5) * 0.08, this.bucket.position.y + 0.27, this.bucket.position.z + (this.rng() - 0.5) * 0.06);
        this.fishMesh.rotation.set(-1.2, this.rng() * 6, 0);
        this.fishMesh.scale.setScalar(kind === 'lax' ? 0.5 : 1);
        this.inBucket.push(this.fishMesh); this.fishMesh = null;
        this.k++; this.hud.setCount(this.k); this.sfx.ding();
        if (this.k >= ORDER.length) { this.phase = 'done'; this.pt = 0; }
        else { this.phase = 'ready'; this.pt = 0; this.hud.hint([ICON.key('Mellanslag', 230)], 'tap'); }
      }
    } else if (this.phase === 'done') {
      if (this.pt > 0.8) { this._end(); return; }
    }
    if (this.phase !== 'reel' && this.phase !== 'slack') { this.meter.classList.remove('on'); this.distEl.classList.remove('on'); }
    // the rings fade out as they grow
    for (const r of this.rings) {
      r.t += dt;
      if (!r.m.visible) continue;
      const s = (0.15 + r.t * 0.9) * (r.s || 1);
      r.m.scale.set(s, s, s);
      r.m.material.opacity = Math.max(0, 0.7 - r.t * 0.6);
      if (r.t > 1.2) r.m.visible = false;
    }
    this.splash.update(dt);
    this.her.update(dt);
    this._rodAndLine();
    // the float on the water
    this.float.position.copy(this.fpos);
    this.float.visible = this.phase !== 'ready' && this.phase !== 'catch' && this.phase !== 'done';
    // the camera behind her right shoulder, out over Strömmen; closer while a fish fights
    const c = this.phase === 'reel' || this.phase === 'slack' ? 1 : 0;
    this._cz = lerp(this._cz || 0, c, 1 - Math.exp(-2 * dt));
    const cz = this._cz;
    const look = this.phase === 'catch' ? new THREE.Vector3(0.3, 0.2, -1.5) : new THREE.Vector3(-0.2 + (this.fpos.x * 0.3) * cz, -0.6, -7 + cz * 2);
    this.cam(new THREE.Vector3(1.25 - cz * 0.2, 2.5 - cz * 0.3, 3.1 - cz * 0.6), look, this.t < 0.05 ? 0 : 2.5, dt, 50);
    if (this.t > 240 && !this.done) this._end();
  }

  // a word over a place on the water (abs heights) where the flat camera sees it
  _pop(text, p, up = 1, cls = '') {
    const v = this.group.localToWorld(new THREE.Vector3(p.x, this.waterY + up - this.L, p.z));
    this.hud.popAt(text, v, this.camera, cls);
  }

  // the rod's tip in the set's frame, the water's heights (abs)
  _tip() {
    this.rod.updateMatrixWorld(true);
    const v = this.rod.userData.tip.getWorldPosition(new THREE.Vector3());
    return this.abs.worldToLocal(v);
  }

  _rodAndLine() {
    // the rod from her right hand, pitched by rodA, pointing out over the water
    let base = new THREE.Vector3(0.22, 1.0, -0.25);
    if (this.hand) { this.her.root.updateMatrixWorld(true); base = this.abs.worldToLocal(this.hand.getWorldPosition(new THREE.Vector3())); }
    base.y += this.L;
    const dir = new THREE.Vector3(0.12, Math.sin(this.rodA), -Math.cos(this.rodA)).normalize();
    this.rod.position.copy(base).addScaledVector(dir, -0.3);
    this.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    // the reel turns while she reels
    if (this.phase === 'reel') this.rod.userData.reel.rotation.x += 0.4;
    const tip = this._tip();
    const pos = this.line.geometry.attributes.position;
    const end = this.phase === 'catch' && this.fishMesh ? this.fishMesh.position : (this.float.visible || this.phase === 'cast' ? this.fpos : tip.clone().add(new THREE.Vector3(0, -0.5, 0)));
    const n = pos.count, sag = this.phase === 'reel' ? 0.15 : 0.6;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      pos.setXYZ(i, lerp(tip.x, end.x, k), lerp(tip.y, end.y, k) - Math.sin(k * Math.PI) * sag * (1 - (this.tension || 0)), lerp(tip.z, end.z, k));
    }
    pos.needsUpdate = true;
  }

  _catch(kind) {
    this.phase = 'catch'; this.pt = 0;
    this.fishMesh = fish(kind, true);
    this.catchFrom = new THREE.Vector3(this.fpos.x, this.waterY, this.fpos.z);
    this.fishMesh.position.copy(this.catchFrom);
    this.abs.add(this.fishMesh);
    this.splash.burst(this.catchFrom.clone().setY(this.waterY + 0.05), 24, 2.2, 2.8);
    this._ring(this.fpos.x, this.fpos.z, 1.2);
    this.sfx.hiss(0.3, 1800, 1, 0.3);
    this.sfx.great();
    this.hud.flash('good');
    this._pop(kind === 'lax' ? 'En lax!' : FISH[kind].name + '!', this.catchFrom, 1.6, kind === 'lax' ? 'big' : '');
    this.tension = 0;
  }

  _end() {
    const n = this.k / ORDER.length;
    const tb = clamp(1 - (this.t - TIME_FULL) / (TIME_NONE - TIME_FULL), 0, 1);
    const pen = Math.min(0.1, 0.02 * (this.misses + this.slacks));
    this.finish(Math.max(0.21, 0.3 + 0.45 * n + 0.25 * tb * n - pen), { fish: this.k, misses: this.misses, slacks: this.slacks, early: this.early, t: +this.t.toFixed(1) });
  }

  // 'bra' strikes at once and eases off while the fish pulls; 'dalig' holds all the time and strikes late
  botInput(kind) {
    const s = blankInput();
    if (this.phase === 'ready' && this.pt > 0.6) s.actPressed = true;
    else if (this.phase === 'bite' && this.pt > (kind === 'bra' ? 0.3 : 2.0)) s.actPressed = true;
    else if (this.phase === 'reel') s.act = kind === 'bra' ? !(this.pull && this.tension > 0.45) : true;
    return s;
  }

  dispose() {
    if (this.meter) this.meter.remove();
    if (this.distEl) this.distEl.remove();
  }
}
