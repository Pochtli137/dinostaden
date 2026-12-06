// Lådorna, for Bashqim at Munkbron (sido/quests/bashqim.js): from the back
// of his van to his stand outside Munkbrohallen. At the van she picks the
// crate he asks for (the bubble over the stand shows which), then walks it
// over and keeps it level on the way (the cobbles tip it). Five crates.
//
// The crate she takes is gone from the row by the van at once, and the ones
// left stand where they stood (Kim 2026-12-01: "när man tar lådor hos bashkim
// behöver dom försvinna från hämtningsplatsen"); a dropped one is back in its
// place when she is back at the van.
//
// Easy (Kim 2026-11-22): she walks by herself, the tipping is slow and the
// limit wide, a dropped crate is only a new crate from the van, a wrong pick
// is a shake of the head, and the right crate starts to bounce after a few
// seconds at the van. The time only adds to the score.
//
// Controls: at the van ← → (A D) choose and Space/Enter take, or tap the
// crate (a tap beside the crates takes the one with the ring). Carrying: ← → (A D) or the two big buttons lean her the other way
// against the tipping; ↑ (W) or holding Space hurries (faster, more tipping).
//
// The set's frame (bashqim.js places().game): origin halfway, local +z at
// the van's back doors, local -z at the stand's front. The stand and the van
// are the quest's own in the street (sido/sets.js); the crates she brings
// are put in the stand's empty back row and stay there.
//
// Score: 0.25 for playing, + 0.55 x crates / 5, + up to 0.2 for time (none
// after 120 s), - 0.03 per drop. Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, Bits, blankInput, clamp, gltf, loadHeroine, pointerOnPlane } from './kit.js';
import { VEG, VEG_ORDER, crate } from '../sido/sets.js';

const NEED = 5;
const WALK = 1.7, HURRY = 2.6, BACK = 3.0;     // m/s carrying, hurrying, going back
const TIP = { drift: 0.22, unstable: 0.55, hurry: 1.8, lean: 1.5, max: 0.62 };   // rad/s, 1/s, x, rad/s, rad
const HINT_AFTER = 4;                           // s at the van before the right crate bounces
const TIME_FULL = 120;

const vegIcon = (k, on = true) => {
  const V = VEG[k] || VEG.tomat;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="40" width="80" height="44" rx="6" fill="${on ? '#b98a55' : 'none'}" stroke="${on ? '#6b4a2a' : '#fff8ea'}" stroke-width="5" ${on ? '' : 'stroke-dasharray="9 7"'}/>${on ? [0, 1, 2].map((i) => V.shape === 'stick' ? `<rect x="${18 + i * 22}" y="${26 + (i % 2) * 4}" width="20" height="12" rx="6" fill="${V.color}"/>` : `<circle cx="${30 + i * 20}" cy="${36 + (i % 2) * 3}" r="11" fill="${V.color}"/>`).join('') : ''}</svg>`;
};

export default class Lador extends MiniGame {
  static id = 'lador';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.2, 0.5, 0.8];
    const sp = ctx.spot || { len: 18 };
    this.L = sp.len || 18;
    this.zVan = this.L / 2 - 0.95; this.zStand = -this.L / 2 + 0.55;
    // the order he wants them in
    const kinds = VEG_ORDER.slice(0, NEED);
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    this.order = kinds; this.k = 0; this.drops = 0; this.wrong = 0;
    // the crates behind the van, one of each kind, in a row across
    this.row = VEG_ORDER.slice(0, NEED).map((kind) => { const c = crate(kind); G.add(c); return c; });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; G.add(this.ring);
    // the heroine (her own figure: the one in the world is hidden while the game plays) with the side clips
    const kind = ctx.heroKind === 'kille' ? 'boy' : 'girl';
    this.her = await loadHeroine(kind);
    try {
      const side = await gltf(`/assets/anims/side_${kind}15.glb`);
      for (const c of side.animations) if (!this.her.actions[c.name]) this.her.actions[c.name] = this.her.mixer.clipAction(c);
    } catch (e) { console.warn('lador: side clips', e); }
    G.add(this.her.root);
    this.hz = this.zVan; this.her.root.position.set(0, 0, this.hz); this.her.root.rotation.y = 0;
    this.her.play('idle', { fade: 0 });
    // the crate in her arms
    this.held = null; this.tilt = 0; this.tv = 0; this.wob = 0; this.drift = 0; this.driftT = 0;
    this.phase = 'pick'; this.pt = 0; this.sel = 2;
    this.bits = {};    // per kind: the vegetables that roll out of a dropped crate
    this.falling = [];
    // the stand in the street, for the crates she brings
    const q = ctx.side && ctx.side.active ? ctx.side.active.q : null;
    this.stand = q && q._set ? q._set.userData.stand : null;
    this.slot0 = 5;
    this.bashqim = ctx.npcs ? ctx.npcs.get('Bashqim') : null;
    // which side the camera stands on: open ground there
    const nav = ctx.side && ctx.side.c.level && ctx.side.c.level.nav;
    this.camSide = 1;
    if (nav && nav.ok) {
      const t = (s) => { let n = 0; for (const z of [-this.L / 3, 0, this.L / 3]) { const p = this.W(s * 6, 0, z); if (nav.ok(p.x, p.z, 1)) n++; } return n; };
      this.camSide = t(-1) > t(1) ? -1 : 1;
    }
    // the crates in a row on the ground beside her way, on the camera's side, by the van's back
    this.row.forEach((c, i) => { c.position.set(this.camSide * 0.95, 0, this.zVan + 0.9 - i * 0.62); c.rotation.y = Math.PI / 2; });
    // the screen
    this.hud.count(NEED, (on) => vegIcon('tomat', on));
    this.bubble = document.createElement('div');
    this.bubble.style.cssText = 'position:absolute;transform:translate(-50%,-100%);width:92px;height:92px;border-radius:50%;background:#fff8ea;border:4px solid #6b4a2a;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.35)';
    this.hud.el.appendChild(this.bubble);
    this.level = document.createElement('div');
    this.level.style.cssText = 'position:absolute;left:50%;bottom:6vh;transform:translateX(-50%);width:min(46vw,360px);height:34px;border-radius:18px;background:rgba(40,26,14,.5);border:3px solid rgba(255,248,234,.5);opacity:0;transition:opacity .3s';
    this.level.innerHTML = '<div style="position:absolute;left:50%;top:2px;bottom:2px;width:30%;transform:translateX(-50%);border-radius:14px;background:rgba(140,230,110,.45)"></div><div class="dot" style="position:absolute;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 0 6px rgba(0,0,0,.4);left:50%;transform:translateX(-50%)"></div>';
    this.dot = this.level.querySelector('.dot');
    this.hud.el.appendChild(this.level);
    this.hud.button('left', '<svg viewBox="0 0 100 100"><path d="M64 18 L30 50 L64 82" fill="none" stroke="#fff8ea" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>', { left: '4vw', bottom: '5vh', size: 140 });
    this.hud.button('right', '<svg viewBox="0 0 100 100"><path d="M36 18 L70 50 L36 82" fill="none" stroke="#fff8ea" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>', { right: '4vw', bottom: '5vh', size: 140 });
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('Mellanslag', 230)], 'tap');
    this._want();
  }

  _want() {
    const k = this.order[this.k];
    if (!k) return;
    this.bubble.innerHTML = vegIcon(k, true).replace('<svg', '<svg style="width:72px;height:72px"');
    this.hud._countIcon = (on) => vegIcon(on ? 'tomat' : k, on);
  }

  // the crate she is asked for, in the row behind the van
  get wanted() { return this.row.findIndex((c) => c.userData.kind === this.order[this.k]); }
  // the next crate still in the row from i, to the left (-1) or the right (1), around the ends
  _next(i, dir) {
    const n = this.row.length;
    for (let s = 1; s <= n; s++) { const j = (i + dir * s + n * s) % n; if (this.row[j].visible) return j; }
    return i;
  }
  // the ring never rests on an empty place: the nearest crate still there
  _onCrate() {
    if (this.row[this.sel] && this.row[this.sel].visible) return;
    let best = this.sel, bd = Infinity;
    this.row.forEach((c, i) => { if (c.visible && Math.abs(i - this.sel) < bd) { bd = Math.abs(i - this.sel); best = i; } });
    this.sel = best;
  }

  tick(dt, inp) {
    const G = this.group;
    this.pt += dt;
    const lr = (inp.right || inp.buttons.right ? 1 : 0) - (inp.left || inp.buttons.left ? 1 : 0);
    const her = this.her;
    if (this.phase === 'pick') {
      // she stands at the van, facing the crates
      her.root.rotation.y = 0;
      her.play('idle');
      this._onCrate();
      if (inp.leftPressed || inp.buttonsPressed.has('left')) { this.sel = this._next(this.sel, -1); this.sfx.tick(); }
      if (inp.rightPressed || inp.buttonsPressed.has('right')) { this.sel = this._next(this.sel, 1); this.sfx.tick(); }
      let take = inp.actPressed && !inp.pointer.pressed ? this.sel : -1;
      // a tap on a crate takes it
      if (inp.pointer.pressed) {
        const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, this.camera, this.group.position.y + 0.2);
        if (!p) take = this.sel;
        if (p) {
          const l = this.group.worldToLocal(p.clone());
          let best = -1, bd = 0.45;
          this.row.forEach((c, i) => { if (!c.visible) return; const d = Math.hypot(c.position.x - l.x, c.position.z - l.z); if (d < bd) { bd = d; best = i; } });
          if (best >= 0) { this.sel = best; take = best; }
          else if (!inp.buttonsPressed.size) take = this.sel;     // a tap beside them takes the one with the ring
        }
      }
      const w = this.wanted;
      // the right one bounces after a while
      this.row.forEach((c, i) => { c.position.y = i === w && this.pt > HINT_AFTER ? Math.abs(Math.sin(this.pt * 6)) * 0.08 : 0; });
      this.ring.visible = true;
      this.ring.position.set(this.row[this.sel].position.x, 0.03, this.row[this.sel].position.z);
      if (take >= 0) {
        if (take === w) this._take();
        else { this.wrong++; this.sfx.bad(); this.hud.popAt(ICON.cross(), this.W(this.row[take].position.x, 0.8, this.row[take].position.z), this.camera, 'bad'); if (this.bashqim) this.bashqim.gesture('no'); }
      }
    } else if (this.phase === 'lift') {
      if (this.pt > 0.7) { this.phase = 'carry'; this.pt = 0; this.hud.hideHint(); }
    } else if (this.phase === 'carry') {
      const hurry = inp.up || (inp.held.has('Space') && this.pt > 0.4);
      const v = hurry ? HURRY : WALK;
      this.hz -= v * dt;
      her.root.rotation.y = Math.PI;
      her.play('carry', { speed: v / 1.25 });
      // the cobbles tip the crate; she leans against it
      this.driftT -= dt;
      if (this.driftT <= 0) { this.driftT = 0.6 + this.rng() * 1.0; this.drift = (this.rng() * 2 - 1) * TIP.drift * (hurry ? TIP.hurry : 1); }
      // the crate tips on by itself (unstable), the cobbles push it, and ← → bring it back
      this.tv = this.drift + this.tilt * TIP.unstable + lr * TIP.lean;
      this.tilt += this.tv * dt;
      this.tilt = clamp(this.tilt, -1, 1);
      this.level.style.opacity = 1;
      this.dot.style.left = (50 + clamp(this.tilt / TIP.max, -1, 1) * 46) + '%';
      this.dot.style.background = Math.abs(this.tilt) > TIP.max * 0.7 ? '#ff7b5c' : '#fff';
      if (Math.abs(this.tilt) > TIP.max) this._drop();
      else if (this.hz <= this.zStand) this._deliver();
    } else if (this.phase === 'dropped') {
      her.play('idle');
      // a new crate of the kind she dropped stands in its place by the van
      if (this.pt > 1.2) { this.phase = 'back'; this.pt = 0; if (this.lost) { this.lost.visible = true; this.lost = null; } }
    } else if (this.phase === 'set') {
      her.play('idle');
      if (this.pt > 0.9) {
        if (this.k >= NEED) { this._end(); return; }
        this.phase = 'back'; this.pt = 0;
      }
    } else if (this.phase === 'back') {
      this.hz = Math.min(this.zVan, this.hz + BACK * dt);
      her.root.rotation.y = 0;
      her.play('jog', { speed: 0.75 });
      if (this.hz >= this.zVan) { this.phase = 'pick'; this.pt = 0; this._onCrate(); }
    }
    if (this.phase !== 'carry') { this.level.style.opacity = this.phase === 'lift' ? 1 : 0; this.tilt *= Math.exp(-6 * dt); }
    her.root.position.set(0, 0, this.hz);
    her.update(dt);
    // the crate in her arms: in front of her chest, tipped
    if (this.held) {
      const f = her.root.rotation.y === 0 ? 1 : -1;
      this.held.position.set(0, 0.95, this.hz + f * 0.36);
      this.held.rotation.set(0, her.root.rotation.y, -this.tilt * f);
    }
    for (const c of this.falling) {
      c.t += dt;
      c.o.position.y = Math.max(0, c.y0 - 4.9 * c.t * c.t);
      c.o.rotation.z += c.spin * dt * (c.o.position.y > 0 ? 1 : 0);
      if (c.t > 2.4) { c.o.visible = false; }
    }
    this.falling = this.falling.filter((c) => c.t < 2.5 || (G.remove(c.o), false));
    for (const b of Object.values(this.bits)) b.update(dt);
    // the bubble over the stand: what he wants next
    const st = this.W(0, 2.9, this.zStand - 0.6).project(this.camera);
    this.bubble.style.left = ((st.x * 0.5 + 0.5) * innerWidth) + 'px';
    this.bubble.style.top = ((-st.y * 0.5 + 0.5) * innerHeight) + 'px';
    this.bubble.style.display = this.k < NEED && st.z < 1 ? 'grid' : 'none';
    // the camera from the side, following her, the van or the stand ahead in the picture
    const s = this.camSide;
    const ahead = this.phase === 'carry' || this.phase === 'lift' ? -1.8 : 1.2;
    this.cam(new THREE.Vector3(s * 6.2, 3.6, this.hz + ahead * 0.6), new THREE.Vector3(0, 0.9, this.hz + ahead), this.t < 0.05 ? 0 : 2.5, dt, 50);
    // done by time
    if (this.t > 150 && !this.done) this._end();
  }

  _take() {
    const w = this.wanted;
    const c = this.row[w];
    this.sfx.pop();
    this.her.play('pickup', { once: true, restart: true });
    // the crate goes up into her arms and is gone from the row in the same moment
    c.visible = false; c.position.y = 0;
    this.taken = c;
    this.held = crate(c.userData.kind);
    this.group.add(this.held);
    this.tilt = 0; this.tv = 0; this.drift = 0; this.driftT = 0.8;
    this.phase = 'lift'; this.pt = 0;
    this.ring.visible = false;
    this.row.forEach((q) => { q.position.y = 0; });
    if (this.k === 0) this.hud.hint([ICON.key('←'), ICON.key('→')], 'side');
  }

  _drop() {
    const c = this.held; this.held = null;
    this.lost = this.taken; this.taken = null;
    this.drops++;
    this.sfx.thump(); this.hud.flash('bad');
    this.hud.popAt('Oj!', this.W(0, 1.6, this.hz), this.camera, 'bad');
    const kind = c.userData.kind, V = VEG[kind] || VEG.tomat;
    const B = this.bits[kind] || (this.bits[kind] = new Bits(this.group, { n: 60, size: (V.r || 0.045) * 1.6, color: V.color, gravity: -9, drag: 0.6, life: 2.2 }));
    for (let i = 0; i < 24; i++) B.spawn(new THREE.Vector3(0, 0.9, this.hz - 0.4), new THREE.Vector3((this.rng() - 0.5) * 3, 1 + this.rng() * 2, (this.rng() - 0.5) * 3));
    this.falling.push({ o: c, t: 0, y0: c.position.y, spin: Math.sign(this.tilt || 1) * -3 });
    this.phase = 'dropped'; this.pt = 0;
    if (this.bashqim) this.bashqim.gesture('no');
  }

  _deliver() {
    const c = this.held; this.held = null;
    this.taken = null;
    this.group.remove(c);
    // into the stand's back row in the street (it stays there)
    if (this.stand) {
      const S = this.stand.userData.slots[this.slot0 + this.k];
      if (S) { const n = crate(c.userData.kind, { w: 0.44, d: 0.3, h: 0.2 }); n.position.set(S.x, S.y, S.z); n.rotation.x = S.tilt; this.stand.add(n); }
    }
    this.k++;
    this.hud.setCount(this.k);
    this.sfx.good(); this.hud.flash('good');
    this.hud.popAt(ICON.check(), this.W(0, 1.8, this.zStand - 0.5), this.camera);
    if (this.bashqim) this.bashqim.gesture('nod');
    this.phase = 'set'; this.pt = 0;
    this._want();
  }

  _end() {
    const tb = Math.max(0, 1 - this.t / TIME_FULL);
    const score = Math.max(0.21, 0.25 + 0.55 * this.k / NEED + 0.2 * tb * (this.k / NEED) - 0.03 * this.drops);
    this.finish(score, { crates: this.k, drops: this.drops, wrong: this.wrong, t: +this.t.toFixed(1) });
  }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase === 'pick') {
      if (this.pt < 0.5) return s;
      const there = this.row.map((c, i) => (c.visible ? i : -1)).filter((i) => i >= 0);
      if (kind !== 'bra' && this._bw === undefined) this._bw = there[Math.floor(this.rng() * there.length)];
      const w = kind === 'bra' ? this.wanted : this._bw;
      if (this.sel === w) { s.actPressed = true; this._bw = undefined; }
      else if ((this._bt = (this._bt || 0) + dt) > 0.25) { this._bt = 0; s.rightPressed = true; }
    } else if (this.phase === 'carry') {
      if (kind === 'bra') { if (Math.abs(this.tilt) > 0.04) { if (this.tilt > 0) s.left = true; else s.right = true; } }
      else { if (this.rng() < 0.5) { s.left = this.rng() < 0.5; s.right = !s.left; } }
    }
    return s;
  }

  dispose() {
    if (this.bubble) this.bubble.remove();
    if (this.level) this.level.remove();
  }
}
