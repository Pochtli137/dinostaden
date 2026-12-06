// Ordlistan, for Ingrid of Svenska Akademien outside Börshuset on Stortorget
// (sido/quests/borshuset.js): the wind took her word cards for a word list
// for children, and now they lie in a muddle on her table. She puts them in
// the book in alphabetical order, four words a page, three pages. The last
// page has Å, Ä and Ö, which come last in Swedish.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): no clock, a wrong card
// is only a shake of the head (and the right one shines), the alphabet runs
// along the top with the words' first letters lit, and after a few seconds
// the next card hops by itself.
//
// Controls: ← → (A D) choose and Space/Enter take, or 1 2 3 4, or tap a card.
//
// The set's frame (borshuset.js places().game): origin at the table's middle,
// local -z towards Ingrid behind the table, the heroine at local +z.
//
// Score: each card 1 if right the first time, 0.5 after one wrong, 0.25 after
// more; the game's score is 0.2 + 0.8 x the mean. Stars at 0.25, 0.7 and 0.88
// (a bot that picks at random, 29 wrong, gets one; three wrong of twelve still three).

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, blankInput, clamp, pbr, pointerOnPlane } from './kit.js';

const PAGES = [
  ['SLOTT', 'BRUNN', 'KUNG', 'DRAKE'],
  ['TORG', 'GRÄND', 'HAMN', 'KYRKA'],
  ['ÖGA', 'ORD', 'ÅR', 'PENNA'],
];
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÅÄÖ'.split('');
const TOP = 0.78;                 // the table top's height
const CARD = [0.24, 0.11];        // m
const HOP_AFTER = 5;              // s before the next card hops by itself
const cmp = (a, b) => a.localeCompare(b, 'sv');

function cardTex(word) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 176;
  const x = c.getContext('2d');
  x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, 384, 176);
  x.strokeStyle = '#c9b58f'; x.lineWidth = 8; x.strokeRect(4, 4, 376, 168);
  x.fillStyle = '#b0302a'; x.font = 'bold 92px Georgia, serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
  x.fillText(word[0], 26, 92);
  const w0 = x.measureText(word[0]).width;
  x.fillStyle = '#2a1d10'; x.font = 'bold 80px Georgia, serif';
  x.fillText(word.slice(1), 26 + w0 + 2, 94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function pageTex(title) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 640;
  const x = c.getContext('2d');
  x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, 512, 640);
  x.fillStyle = '#7a5a38'; x.font = 'italic bold 46px Georgia, serif'; x.textAlign = 'center';
  x.fillText('Ordlista', 256, 210); x.font = 'italic 38px Georgia, serif'; x.fillText('för barn', 256, 270);
  x.font = '30px Georgia, serif'; x.fillText(title, 256, 420);
  x.strokeStyle = '#c9b58f'; x.lineWidth = 4; x.strokeRect(40, 60, 432, 520);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default class Ordlistan extends MiniGame {
  static id = 'ordlistan';

  async build() {
    const ctx = this.ctx, G = this.group;
    this.thresholds = [0.25, 0.7, 0.88];
    this.ingrid = ctx.npcs ? ctx.npcs.get('Ingrid') : null;
    // the quest's own table in the street steps aside while this one plays
    this.streetSet = ctx.side && ctx.side.active ? ctx.side.active.q._set : null;
    if (this.streetSet) this.streetSet.visible = false;
    // the table
    const wood = pbr('kitchen_wood', 1, { color: 0xb08a62 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.78), wood);
    top.position.y = TOP - 0.025; G.add(top);
    for (const sx of [-0.58, 0.58]) for (const sz of [-0.32, 0.32]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, TOP - 0.05, 0.05), wood);
      leg.position.set(sx, (TOP - 0.05) / 2, sz); G.add(leg);
    }
    // the open book on the far half: the title on the left page, four lines on the right
    const paper = new THREE.MeshStandardMaterial({ color: '#fbf6ea', roughness: 0.9 });
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.02, 0.4), new THREE.MeshStandardMaterial({ color: '#1f4f3a', roughness: 0.7 }));
    cover.position.set(0, TOP + 0.01, -0.17); G.add(cover);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), new THREE.MeshStandardMaterial({ map: pageTex('Svenska Akademien'), roughness: 0.9 }));
    left.rotation.x = -Math.PI / 2; left.position.set(-0.19, TOP + 0.022, -0.17); G.add(left);
    const right = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), paper);
    right.rotation.x = -Math.PI / 2; right.position.set(0.19, TOP + 0.022, -0.17); G.add(right);
    this.slots = [0, 1, 2, 3].map((i) => new THREE.Vector3(0.19, TOP + 0.026, -0.3 + i * 0.087));
    const lineM = new THREE.MeshBasicMaterial({ color: '#c9b58f' });
    for (const s of this.slots) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.004), lineM); l.rotation.x = -Math.PI / 2; l.position.set(s.x, TOP + 0.024, s.z + 0.045); G.add(l); }
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.185, 36), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.95, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.scale.set(1, 0.55, 1); G.add(this.ring);
    // Ingrid behind the table, looking at the cards
    if (this.ingrid) { const lk = this.W(0, TOP, 0.15); this.ingrid.look = { x: lk.x, z: lk.z, y: TOP }; this.ingrid.calling = false; this.ingrid.pose('idle'); }
    // the alphabet along the top
    const st = document.createElement('style');
    st.textContent = `.ol-abc { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); display: flex; gap: 3px; padding: 8px 12px; border-radius: 20px; background: rgba(40,26,14,.5); font: 800 clamp(15px, 2.2vw, 24px) Georgia, serif; }
      .ol-abc b { width: 1.25em; text-align: center; color: rgba(255,248,234,.45); border-radius: 6px; transition: background .2s, color .2s; }
      .ol-abc b.lit { color: #3b2a1d; background: #ffd36a; } .ol-abc b.done { color: #fff; background: #6cc04a; }
      .ol-page { position: absolute; top: 70px; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; }
      .ol-page i { width: 18px; height: 18px; border-radius: 50%; border: 3px solid rgba(255,248,234,.6); }
      .ol-page i.on { background: #ffd36a; border-color: #fff; }`;
    this.hud.el.appendChild(st);
    this.abc = document.createElement('div'); this.abc.className = 'ol-abc';
    this.abc.innerHTML = ABC.map((l) => `<b>${l}</b>`).join('');
    this.hud.el.appendChild(this.abc);
    this.pageEl = document.createElement('div'); this.pageEl.className = 'ol-page';
    this.pageEl.innerHTML = '<i></i>'.repeat(PAGES.length);
    this.hud.el.appendChild(this.pageEl);
    this.hud.button('left', '<svg viewBox="0 0 100 100"><path d="M64 18 L30 50 L64 82" fill="none" stroke="#fff8ea" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>', { left: '4vw', bottom: '5vh', size: 120 });
    this.hud.button('right', '<svg viewBox="0 0 100 100"><path d="M36 18 L70 50 L36 82" fill="none" stroke="#fff8ea" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>', { left: 'calc(4vw + 140px)', bottom: '5vh', size: 120 });
    this.hud.button('take', ICON.hand('tap'), { right: '4vw', bottom: '5vh', size: 140 });
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('Mellanslag', 230)], 'tap');
    this.picks = []; this.wrong = 0; this.page = -1;
    this.cards = []; this.flying = [];
    this._page();
    this.sfx.pop();
  }

  _page() {
    for (const c of this.cards) this.group.remove(c.mesh);
    this.cards = [];
    this.page++;
    [...this.pageEl.children].forEach((e, i) => e.classList.toggle('on', i <= this.page));
    const words = PAGES[this.page];
    this.order = [...words].sort(cmp);
    this.next = 0;
    // the cards in a row on the near half, in the page's own (muddled) order
    words.forEach((w, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(CARD[0], CARD[1]), new THREE.MeshStandardMaterial({ map: cardTex(w), roughness: 0.8 }));
      m.rotation.x = -Math.PI / 2;
      const home = new THREE.Vector3(-0.45 + i * 0.3, TOP + 0.004, 0.2 + (i % 2) * 0.04);
      m.position.copy(home); m.rotation.z = (this.rng() - 0.5) * 0.25;
      m.castShadow = true;
      this.group.add(m);
      this.cards.push({ word: w, mesh: m, home, placed: false, shake: 0 });
    });
    this.sel = 0; this.idle = 0;
    this._abc();
  }

  _abc() {
    const lit = new Set(this.cards.filter((c) => !c.placed).map((c) => c.word[0]));
    const done = new Set(this.cards.filter((c) => c.placed).map((c) => c.word[0]));
    [...this.abc.children].forEach((b) => { b.classList.toggle('lit', lit.has(b.textContent)); b.classList.toggle('done', done.has(b.textContent) && !lit.has(b.textContent)); });
  }

  get want() { return this.cards.findIndex((c) => c.word === this.order[this.next]); }

  tick(dt, inp) {
    this.idle += dt;
    const left = this.cards.map((c, i) => (c.placed ? -1 : i)).filter((i) => i >= 0);
    if (!this.busy && left.length) {
      if (!left.includes(this.sel)) this.sel = left[0];
      const B = inp.buttonsPressed;
      const step = (d) => { const k = left.indexOf(this.sel); this.sel = left[(k + d + left.length) % left.length]; this.sfx.tick(); };
      if (inp.leftPressed || B.has('left')) step(-1);
      if (inp.rightPressed || B.has('right')) step(1);
      let take = -1;
      for (let d = 1; d <= 4; d++) if (inp.pressed.has('Digit' + d) && !this.cards[d - 1].placed) take = d - 1;
      if ((inp.actPressed && !inp.pointer.pressed) || B.has('take')) take = this.sel;
      if (inp.pointer.pressed) {
        const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, this.camera, this.group.position.y + TOP);
        if (p) {
          const l = this.group.worldToLocal(p.clone());
          let best = -1, bd = 0.16;
          this.cards.forEach((c, i) => { if (c.placed) return; const d = Math.hypot(c.mesh.position.x - l.x, c.mesh.position.z - l.z); if (d < bd) { bd = d; best = i; } });
          if (best >= 0) { this.sel = best; take = best; }
        }
      }
      if (take >= 0) this._take(take);
    }
    // the cards: the right one hops after a while, a wrong one shakes
    const w = this.want;
    this.cards.forEach((c, i) => {
      if (c.placed) return;
      c.shake = Math.max(0, c.shake - dt);
      const hop = i === w && this.idle > HOP_AFTER ? Math.abs(Math.sin(this.t * 6)) * 0.03 : 0;
      c.mesh.position.set(c.home.x + Math.sin(c.shake * 50) * c.shake * 0.05, c.home.y + hop + (i === this.sel ? 0.006 : 0), c.home.z);
    });
    this.ring.visible = !this.busy && left.length > 0;
    if (this.cards[this.sel]) this.ring.position.set(this.cards[this.sel].home.x, TOP + 0.003, this.cards[this.sel].home.z);
    // a card flying into the book
    for (const f of this.flying) {
      f.t = Math.min(1, f.t + dt / 0.55);
      const k = f.t * f.t * (3 - 2 * f.t);
      f.m.position.lerpVectors(f.a, f.b, k); f.m.position.y += Math.sin(Math.PI * f.t) * 0.12;
      f.m.rotation.z = f.rz * (1 - k);
      f.m.scale.setScalar(1 - 0.1 * k);
    }
    this.flying = this.flying.filter((f) => f.t < 1);
    if (this.busy) {
      this.busyT -= dt;
      if (this.busyT <= 0) {
        this.busy = false;
        if (this.next >= 4) {
          if (this.page + 1 >= PAGES.length) { this._end(); return; }
          this._page();
        }
      }
    }
    // the camera above the heroine's side of the table, looking down at it
    this.cam(this._onGround(new THREE.Vector3(0, TOP + 0.85, 0.78)), this._onGround(new THREE.Vector3(0, TOP, -0.02)), this.t < 0.05 ? 0 : 3, dt, 50);
  }

  _take(i) {
    const c = this.cards[i];
    this.idle = 0;
    this.hud.hideHint();
    if (i === this.want) {
      this.picks.push(!c.wrongs ? 1 : c.wrongs === 1 ? 0.5 : 0.25);
      c.placed = true;
      const slot = this.slots[this.next];
      this.flying.push({ m: c.mesh, a: c.mesh.position.clone(), b: new THREE.Vector3(slot.x, slot.y + 0.002, slot.z), t: 0, rz: c.mesh.rotation.z });
      this.next++;
      this.sfx.good();
      this.hud.popAt(ICON.check(), this.W(slot.x, TOP + 0.1, slot.z), this.camera);
      if (this.ingrid && this.next >= 4) this.ingrid.gesture('nod');
      this.busy = true; this.busyT = this.next >= 4 ? 1.1 : 0.45;
      if (this.next >= 4) this.hud.flash('good');
      this._abc();
    } else {
      // the one that should come first shines: it hops at once
      this.wrong++;
      const r = this.cards[this.want]; if (r) r.wrongs = (r.wrongs || 0) + 1;
      c.shake = 0.4;
      this.idle = HOP_AFTER;
      this.sfx.bad();
      this.hud.popAt(ICON.cross(), this.W(c.home.x, TOP + 0.12, c.home.z), this.camera, 'bad');
      if (this.ingrid) this.ingrid.gesture('no');
    }
  }

  _end() {
    const mean = this.picks.reduce((a, b) => a + b, 0) / Math.max(1, this.picks.length);
    this.finish(0.2 + 0.8 * mean, { cards: this.picks.length, wrong: this.wrong, t: +this.t.toFixed(1) });
  }

  // The hills (terrain.js): at render the camera is lifted by the ground under her, and the set by the
  // ground under each vertex. A set-local camera point lifted by its own ground keeps the camera over the set.
  _onGround(v) { const L = this.ctx.side && this.ctx.side.c.lift; if (!L) return v; const w = this.W(v.x, 0, v.z); v.y += L(w.x, w.z); return v; }

  botInput(kind) {
    const s = blankInput();
    if (this.busy || this.idle < 0.5) return s;
    const target = kind === 'bra' ? this.want : Math.floor(this.rng() * 4);
    if (this.cards[target] && !this.cards[target].placed) s.pressed.add('Digit' + (target + 1));
    return s;
  }

  dispose() {
    if (this.ingrid) this.ingrid.look = null;
    if (this.streetSet) this.streetSet.visible = true;
  }
}
