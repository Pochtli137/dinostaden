// Sushi, for Mogge inside Mogges on Munkbron (sido/quests/mogges.js): she stands at the counter
// and makes what the guests order. The ticket shows the finished piece. She takes the things
// from the bowls in the order they are laid:
//
//   nigiri:  rice, then the fish on top (salmon or prawn, as the ticket shows)
//   maki:    the seaweed sheet, the rice, the filling (salmon or cucumber), then roll it and cut it
//
// The grip is building after a picture: what is in the piece, and in which order. The first
// tickets also show the order as small pictures; after that she reads the piece itself.
//
// Easy (Kim: "det ska inte vara svårt"): a wrong thing only hops back and the right bowl shines,
// the right bowl shines by itself after a few seconds, and the clock only gives a bonus. She
// always finishes every piece and always gets a star.
//
// Controls: ← → (A D) choose a bowl and Space takes from it, or the digits 1 to 5, or a finger on
// the bowl. Rolling and cutting: Space, or a finger anywhere.
//
// The set's frame (mogges.js places().game): origin on the floor at the counter's middle, the
// heroine on local +z, the cook on local -z. In the restaurant the counter is the quest's; on the
// test page (ctx.full) the game brings its own.
//
// Score: 0.25 + 0.5 x the share of things taken right the first time + 0.25 x the time bonus
// (0.25 is one star: whoever finishes has it).

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, blankInput, clamp, pointerOnPlane, toScreen } from './kit.js';
import { COUNTER_TOP, bowlOf, riceBall, topping, noriSheet, riceLayer, fillStrip, makiPiece, rollingMat, servingBoard, knife, sushiCounter, paperLantern } from '../sido/sushibar.js';

// ---------------- Rattarna
export const SUSHI = {
  BESTALLNINGAR: 6,              // hur många bitar gästerna beställer
  RECEPT_VISAS: 2,               // så många av de första lapparna visar också i vilken ordning sakerna läggs
  HJALP_S: 5,                    // efter så många sekunder utan att hon gör något blinkar rätt skål
  TID_SNABB: 40,                 // klar inom så många sekunder ger hela tidsbonusen
  TID_LANGSAM: 110,              // efter så många sekunder finns ingen tidsbonus kvar
  SNITT: 3,                      // hur många snitt en rulle behöver
  STJARNOR: [0.25, 0.55, 0.85],  // poängen som ger en, två och tre stjärnor (av 1)
};

const TOP = COUNTER_TOP;
export const BOWLS = ['ris', 'nori', 'lax', 'gurka', 'raka'];
const BX = (i) => -0.46 + i * 0.23, BZ = -0.21;
const MAT = { x: -0.17, z: 0.13 }, GETA = { x: 0.36, z: 0.13 };
const PIECE = 0.063;
// what guests can order, and the first four in this order (one of each)
const MENU = [{ kind: 'nigiri', top: 'lax' }, { kind: 'maki', top: 'gurka' }, { kind: 'nigiri', top: 'raka' }, { kind: 'maki', top: 'lax' }];
const NAME = { ris: 'Riset', nori: 'Sjögräset', lax: 'Laxen', gurka: 'Gurkan', raka: 'Räkan' };

const COL = { ris: '#fbfaf3', nori: '#1c2a22', lax: '#f08a4b', gurka: '#7cb84e', raka: '#f7b8a0' };
// small pictures for the ticket
const PIC = {
  ris: '<ellipse cx="50" cy="56" rx="36" ry="22" fill="#fbfaf3" stroke="#5b4636" stroke-width="5"/>',
  nori: '<rect x="16" y="24" width="68" height="52" rx="4" fill="#1c2a22" stroke="#5b4636" stroke-width="5"/>',
  lax: '<path d="M10 62 Q50 20 90 62 L90 74 Q50 34 10 74Z" fill="#f08a4b" stroke="#5b4636" stroke-width="5" stroke-linejoin="round"/><path d="M30 50 l8 12 M48 42 l6 12 M66 46 l4 12" stroke="#fbd9c0" stroke-width="5"/>',
  gurka: '<rect x="10" y="40" width="80" height="20" rx="6" fill="#7cb84e" stroke="#2f7a3a" stroke-width="6"/>',
  raka: '<path d="M10 62 Q46 22 80 58 L80 70 Q46 36 10 74Z" fill="#f7b8a0" stroke="#5b4636" stroke-width="5" stroke-linejoin="round"/><path d="M28 52 v12 M42 44 v12 M56 44 v12 M68 50 v12" stroke="#e2603a" stroke-width="5"/><path d="M80 62 l14 -12 v24z" fill="#e2603a" stroke="#5b4636" stroke-width="4" stroke-linejoin="round"/>',
  roll: '<path d="M50 50 m0 -6 a6 6 0 1 1 -6 6 a14 14 0 1 1 14 14 a24 24 0 1 1 24 -24 a34 34 0 1 1 -34 -34" fill="none" stroke="#fff8ea" stroke-width="8" stroke-linecap="round"/>',
  cut: '<rect x="10" y="60" width="34" height="14" rx="5" fill="#3a2a20"/><path d="M44 58 H92 Q90 80 44 78Z" fill="#d7dde2" stroke="#5b4636" stroke-width="4" stroke-linejoin="round"/>',
};
const svg = (body, cls = '') => `<svg class="${cls}" viewBox="0 0 100 100">${body}</svg>`;
// the finished piece as the ticket shows it
function ticketArt(o) {
  if (o.kind === 'nigiri') {
    const t = o.top === 'lax'
      ? '<path d="M16 96 Q110 20 204 96 L204 118 Q110 46 16 118Z" fill="#f08a4b" stroke="#5b4636" stroke-width="5" stroke-linejoin="round"/><path d="M58 76 l14 22 M96 58 l12 22 M134 58 l10 24 M168 74 l6 22" stroke="#fbd9c0" stroke-width="7"/>'
      : '<path d="M16 96 Q104 24 186 92 L186 114 Q104 48 16 118Z" fill="#f7b8a0" stroke="#5b4636" stroke-width="5" stroke-linejoin="round"/><path d="M54 78 v20 M82 62 v20 M110 56 v20 M138 62 v20 M164 76 v20" stroke="#e2603a" stroke-width="7"/><path d="M186 102 l24 -22 v42z" fill="#e2603a" stroke="#5b4636" stroke-width="5" stroke-linejoin="round"/>';
    return `<svg viewBox="0 0 220 160"><ellipse cx="110" cy="116" rx="84" ry="32" fill="#fbfaf3" stroke="#5b4636" stroke-width="5"/>${t}</svg>`;
  }
  const c = COL[o.top], one = (x, y) => `<g transform="translate(${x} ${y})"><ellipse cy="26" rx="34" ry="14" fill="#1c2a22"/><rect x="-34" y="0" width="68" height="26" fill="#1c2a22"/><ellipse rx="34" ry="14" fill="#1c2a22"/><ellipse rx="28" ry="11" fill="#fbfaf3"/><ellipse rx="11" ry="5" fill="${c}"/></g>`;
  return `<svg viewBox="0 0 220 160">${one(62, 48)}${one(146, 48)}${one(96, 98)}${one(180, 98)}</svg>`;
}

const stepsOf = (o) => (o.kind === 'nigiri'
  ? [{ k: 'pick', want: 'ris' }, { k: 'pick', want: o.top }]
  : [{ k: 'pick', want: 'nori' }, { k: 'pick', want: 'ris' }, { k: 'pick', want: o.top }, { k: 'roll' }, ...Array.from({ length: SUSHI.SNITT }, () => ({ k: 'cut' }))]);

export default class Sushi extends MiniGame {
  static id = 'sushi';

  async build() {
    const ctx = this.ctx, G = this.group, R = SUSHI;
    this.thresholds = R.STJARNOR;
    this.cook = ctx.npcs ? ctx.npcs.get('Mogge') : null;
    if (this.full) {
      // the test page: a floor, the counter, a wall behind it and a lantern
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), new THREE.MeshStandardMaterial({ color: '#6b4a34', roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; G.add(floor);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), new THREE.MeshStandardMaterial({ color: '#b98a5e', roughness: 0.95 })); wall.position.set(0, 1.5, -1.4); G.add(wall);
      G.add(sushiCounter(2.6, { dress: false }));
      const l = paperLantern(undefined, 0.4); l.position.set(-0.9, 2.6, -0.6); G.add(l);
    }
    // the board: five bowls along the far side, the rolling mat in front of her, the serving board to the right
    this.bowls = BOWLS.map((k, i) => { const b = bowlOf(k); b.position.set(BX(i), TOP, BZ); G.add(b); return b; });
    const mt = rollingMat(); mt.position.set(MAT.x, TOP, MAT.z); G.add(mt); this.mat = mt;
    const gt = servingBoard(0.34, 0.22, '#4a3528'); gt.position.set(GETA.x, TOP, GETA.z); G.add(gt);
    G.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // the ring under the bowl the keys have chosen, and the ring that shines under the right one
    const ring = (r0, r1, c, op) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 36), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; G.add(m); return m; };
    this.cur = ring(0.098, 0.112, 0xffffff, 0.85);
    this.shine = ring(0.1, 0.128, 0xffd36a, 0.9);
    this.matGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.29), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0, depthWrite: false }));
    this.matGlow.rotation.x = -Math.PI / 2; this.matGlow.position.set(MAT.x, TOP + 0.001, MAT.z); G.add(this.matGlow);
    this.blade = knife(); this.blade.visible = false; this.blade.rotation.y = Math.PI / 2; G.add(this.blade);
    if (this.cook) { const lk = this.W(0, TOP, 0.1); this.cook.look = { x: lk.x, z: lk.z, y: TOP }; this.cook.calling = false; this.cook.pose('idle'); }

    // the screen: the ticket with the piece the guest wants, and the pieces done
    const st = document.createElement('style');
    st.textContent = `.su-ticket { position: absolute; left: 50%; top: 78px; transform: translateX(-50%) rotate(-1.5deg); padding: 8px 14px 10px; border-radius: 6px; background: #fff8ea; box-shadow: 0 6px 18px rgba(0,0,0,.35); display: flex; flex-direction: column; align-items: center; gap: 4px; transition: transform .25s; }
      .su-ticket.new { transform: translateX(-50%) rotate(-1.5deg) scale(1.12); }
      .su-ticket > svg { width: clamp(110px, 15vw, 170px); height: auto; display: block; }
      .su-steps { display: flex; gap: 5px; padding-top: 4px; border-top: 2px dashed #c9b99c; }
      .su-steps i { width: 34px; height: 34px; border-radius: 9px; background: #6b5a48; opacity: .45; display: block; }
      .su-steps i.on { opacity: 1; outline: 3px solid #ffb21a; }
      .su-steps i.done { opacity: 1; background: #6cc04a; }
      .su-steps svg { width: 100%; height: 100%; }
      .su-do { position: absolute; left: 50%; bottom: 3vh; transform: translateX(-50%); display: none; align-items: center; gap: 12px; padding: 10px 26px 10px 14px; border-radius: 40px; background: rgba(40,26,14,.6); font: 800 clamp(22px, 3.2vw, 34px) "Avenir Next", Avenir, Arial, sans-serif; letter-spacing: .05em; }
      .su-do.on { display: flex; animation: mgpulse .5s infinite alternate; }
      .su-do svg { width: 56px; height: 56px; }`;
    this.hud.el.appendChild(st);
    this.ticketEl = document.createElement('div'); this.ticketEl.className = 'su-ticket'; this.hud.el.appendChild(this.ticketEl);
    this.doEl = document.createElement('div'); this.doEl.className = 'su-do'; this.hud.el.appendChild(this.doEl);
    this.hud.count(R.BESTALLNINGAR, (on) => (on ? ICON.check() : '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="none" stroke="#fff8ea" stroke-width="6" stroke-dasharray="9 7"/></svg>'));
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('␣', 150)], 'tap');
    this.hud.timer(1);

    // the orders: one of each first, then what the dice give (never the same twice in a row)
    this.orders = [];
    for (let i = 0; i < R.BESTALLNINGAR; i++) {
      let o = MENU[i % MENU.length];
      if (i >= MENU.length) { do { o = MENU[Math.floor(this.rng() * MENU.length)]; } while (o === this.orders[i - 1]); }
      this.orders.push(o);
    }
    this.k = 0; this.s = 0; this.sel = 2; this.first = 0; this.picks = 0; this.wrong = 0; this.idle = 0; this.miss = false;
    this.busy = 0; this.fly = []; this.cuts = 0; this.served = []; this.keys = false;
    this._bt = 0; this._goal = null;
    this._order();
    this.sfx.pop();
  }

  get order() { return this.orders[this.k] || null; }
  get step() { return this.order ? this.steps[this.s] || null : null; }
  // the bowl she should take from now (its number), or -1 while she rolls, cuts or waits
  get want() { const s = this.step; return s && s.k === 'pick' && !this.busy ? BOWLS.indexOf(s.want) : -1; }
  get phase() { const s = this.step; return this.done || !s ? 'done' : this.busy ? 'busy' : s.k; }
  // where a bowl is on the screen (the tests' fingers)
  bowlScreen(i) { return toScreen(this.W(BX(i), TOP + 0.04, BZ), this.camera); }

  _order() {
    const o = this.order;
    this.steps = stepsOf(o); this.s = 0; this.cuts = 0; this.miss = false; this.idle = 0;
    this.piece = new THREE.Group(); this.piece.position.set(MAT.x, TOP + 0.007, MAT.z); this.group.add(this.piece);
    this.layers = [];
    this._ticket();
    this.ticketEl.classList.add('new'); setTimeout(() => this.ticketEl && this.ticketEl.classList.remove('new'), 260);
  }

  _ticket() {
    const o = this.order; if (!o) return;
    let h = ticketArt(o);
    if (this.k < SUSHI.RECEPT_VISAS) {
      h += '<div class="su-steps">' + this.steps.map((s, i) => `<i class="${i < this.s ? 'done' : i === this.s ? 'on' : ''}">${svg(s.k === 'pick' ? PIC[s.want] : PIC[s.k])}</i>`).join('') + '</div>';
    }
    this.ticketEl.innerHTML = h;
    const s = this.step;
    const act = s && s.k !== 'pick';
    this.doEl.classList.toggle('on', !!act && !this.busy);
    if (act) this.doEl.innerHTML = svg(PIC[s.k]) + (s.k === 'roll' ? 'RULLA!' : 'SKÄR!');
  }

  tick(dt, inp) {
    const R = SUSHI;
    this.idle += dt;
    if (this.busy > 0) { this.busy = Math.max(0, this.busy - dt); if (!this.busy) this._ticket(); }
    if (this.t <= dt * 1.5) this.keys = !inp.touch;      // a keyboard: the chosen bowl is ringed from the start
    if (inp.pressed.size || inp.leftPressed || inp.rightPressed) this.keys = true;
    if (inp.pointer.pressed && inp.touch) this.keys = false;
    const s = this.step;
    if (s && !this.busy && !this.done) {
      if (s.k === 'pick') {
        let take = -1;
        if (inp.leftPressed) { this.sel = Math.max(0, this.sel - 1); this.sfx.tick(); }
        if (inp.rightPressed) { this.sel = Math.min(BOWLS.length - 1, this.sel + 1); this.sfx.tick(); }
        for (let i = 0; i < BOWLS.length; i++) if (inp.pressed.has('Digit' + (i + 1)) || inp.pressed.has('Numpad' + (i + 1))) { this.sel = i; take = i; }
        if (inp.pointer.pressed) {
          const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, this.camera, this.group.position.y + TOP + 0.03);
          if (p) {
            const l = this.group.worldToLocal(p.clone());
            let bd = 0.125;
            for (let i = 0; i < BOWLS.length; i++) { const d = Math.hypot(BX(i) - l.x, BZ - l.z); if (d < bd) { bd = d; take = i; } }
            if (take >= 0) this.sel = take;
          }
        } else if (inp.actPressed && take < 0) take = this.sel;
        if (take >= 0) this._take(take);
      } else if (inp.actPressed) {
        if (s.k === 'roll') this._roll(); else this._cut();
      }
    }
    this._anim(dt);
    // the rings: the keys' own under the chosen bowl; the shining one under the right bowl after a while or a miss
    const w = this.want, help = w >= 0 && (this.idle > R.HJALP_S || this.miss);
    this.cur.visible = this.keys && this.phase === 'pick';
    this.cur.position.set(BX(this.sel), TOP + 0.002, BZ);
    this.shine.visible = help;
    if (help) { this.shine.position.set(BX(w), TOP + 0.003, BZ); this.shine.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(this.t * 5)); this.shine.scale.setScalar(1 + 0.12 * Math.abs(Math.sin(this.t * 5))); }
    this.bowls.forEach((b, i) => { b.position.y = TOP + (help && i === w ? Math.abs(Math.sin(this.t * 6)) * 0.018 : 0); });
    const act = this.phase === 'roll' || this.phase === 'cut';
    this.matGlow.material.opacity = act ? 0.18 + 0.2 * Math.abs(Math.sin(this.t * 4)) : 0;
    // the clock: only a bonus
    this.hud.timer(clamp(1 - this.t / R.TID_LANGSAM, 0, 1));
    // (a narrow screen, an iPad upright or nearly square: the camera backs off so the whole board is in the picture)
    const back = Math.max(1, 1.6 / (this.camera.aspect || 1.6));
    this.cam(this._onGround(new THREE.Vector3(0, TOP + 0.64 * back, -0.2 + 0.8 * back)), this._onGround(new THREE.Vector3(0, TOP, -0.2)), this.t < 0.05 ? 0 : 3, dt, 50);
  }

  // one thing as it is laid in this piece, or as it is when it is the wrong one
  _thing(kind, o, right) {
    if (kind === 'ris') return right && o.kind === 'maki' ? riceLayer() : riceBall();
    if (kind === 'nori') { const n = noriSheet(); if (!right) n.scale.setScalar(0.6); return n; }
    if (kind === 'gurka') return fillStrip('gurka', right ? 0.25 : 0.14);
    if (kind === 'lax' && right && o.kind === 'maki') return fillStrip('lax');
    return topping(kind);
  }
  // where a layer lies on the mat (in the piece's frame)
  _lay(kind, o) {
    if (o.kind === 'nigiri') return kind === 'ris' ? [0, 0, 0] : [0, 0.06, 0];
    return kind === 'nori' ? [0, 0.002, 0] : kind === 'ris' ? [0, 0.01, 0.018] : [0, 0.026, 0.018];
  }

  _take(i) {
    const o = this.order, s = this.step, kind = BOWLS[i], right = kind === s.want;
    this.hud.hideHint();
    this.picks++;
    const from = new THREE.Vector3(BX(i), TOP + 0.09, BZ);
    const obj = this._thing(kind, o, right);
    obj.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    this.group.add(obj); obj.position.copy(from);
    if (right) {
      if (!this.miss) this.first++;
      const [x, y, z] = this._lay(kind, o);
      const to = new THREE.Vector3(MAT.x + x, TOP + 0.007 + y, MAT.z + z);
      this.busy = 0.4;
      this.fly.push({ o: obj, a: from, b: to, t: 0, dur: 0.36, arc: 0.12, end: () => { this.piece.attach(obj); this.layers.push(obj); this.sfx.pop(); this._advance(); } });
      this.sfx.swish();
    } else {
      this.wrong++; this.miss = true;
      const mid = new THREE.Vector3((BX(i) + MAT.x) / 2, TOP + 0.2, (BZ + MAT.z) / 2);
      this.busy = 0.55;
      this.fly.push({ o: obj, a: from, b: mid, t: 0, dur: 0.25, arc: 0.03, end: () => this.fly.push({ o: obj, a: mid.clone(), b: from, t: 0, dur: 0.25, arc: 0.03, end: () => this.group.remove(obj) }) });
      this.sfx.bad();
      const say = this.s === 0 ? NAME[s.want] + ' först!' : s.want === o.top ? 'Titta på lappen!' : 'Nu ' + NAME[s.want].toLowerCase() + '!';
      this.hud.popAt(say, this.W(MAT.x, TOP + 0.1, MAT.z), this.camera, 'bad');
      if (this.cook) this.cook.gesture('no');
    }
  }

  _advance() {
    this.s++; this.idle = 0; this.miss = false;
    if (this.s >= this.steps.length) this._serve();
    else this._ticket();
  }

  _roll() {
    this.hud.hideHint();
    this.busy = 0.5; this.idle = 0;
    this.sfx.swish(); this.sfx.rustle();
    const o = this.order, old = this.layers.slice();
    // the layers fold away from her and the roll comes out of them
    this.fly.push({ t: 0, dur: 0.42, step: (u) => { for (const l of old) { l.scale.z = 1 - 0.85 * u; l.position.z = (l.userData.z0 ?? (l.userData.z0 = l.position.z)) - 0.05 * u; l.position.y += 0.0006; } },
      end: () => {
        for (const l of old) this.piece.remove(l);
        this.layers = [];
        this.parts = [];
        for (let j = 0; j < SUSHI.SNITT + 1; j++) { const p = makiPiece(o.top, PIECE * 4 / (SUSHI.SNITT + 1)); p.traverse((m) => { if (m.isMesh) m.castShadow = true; }); this.piece.add(p); this.parts.push(p); }
        this._spread();
        this.sfx.good();
        this._advance();
      } });
  }

  // the roll's pieces along x, a gap at every cut made
  _spread() {
    const n = this.parts.length, len = PIECE * 4 / n;
    this.parts.forEach((p, j) => { p.position.set((j - (n - 1) / 2) * len + (Math.min(j, this.cuts) - this.cuts / 2) * 0.016, 0.036, 0); });
  }

  _cut() {
    this.busy = 0.24; this.idle = 0;
    const n = this.parts.length, len = PIECE * 4 / n;
    const x = MAT.x + (this.cuts + 1 - n / 2) * len;
    this.blade.visible = true;
    const a = new THREE.Vector3(x, TOP + 0.26, MAT.z + 0.02), b = new THREE.Vector3(x, TOP + 0.085, MAT.z + 0.02);
    this.fly.push({ o: this.blade, a, b, t: 0, dur: 0.11, arc: 0, end: () => {
      this.cuts++; this._spread(); this.sfx.thump(); this.sfx.tick();
      this.fly.push({ o: this.blade, a: b.clone(), b: a, t: 0, dur: 0.1, arc: 0, end: () => { this.blade.visible = false; this._advance(); } });
    } });
  }

  _serve() {
    const o = this.order, piece = this.piece, n = this.k;
    this.k++;
    this.hud.setCount(this.k);
    this.hud.popAt(ICON.check(), this.W(MAT.x, TOP + 0.06, MAT.z), this.camera);
    this.sfx.good(); this.sfx.ding();
    if (this.cook) this.cook.gesture('nod');
    if (o.kind === 'maki') {
      // the pieces stand up, cut side up, two by two
      this.parts.forEach((p, j) => { p.rotation.z = Math.PI / 2; p.position.set((j % 2 - 0.5) * 0.085, PIECE * 2 / this.parts.length, (Math.floor(j / 2) % 2 - 0.5) * 0.085); });
    }
    const slot = n % 6;
    const to = new THREE.Vector3(GETA.x + (slot % 3 - 1) * 0.105, TOP + 0.04, GETA.z + (Math.floor(slot / 3) - 0.5) * 0.1);
    if (this.served[slot]) this.group.remove(this.served[slot]);
    this.served[slot] = piece;
    this.busy = 0.75;
    const last = this.k >= this.orders.length;
    this.doEl.classList.remove('on');
    this.fly.push({ o: piece, a: piece.position.clone(), b: to, t: 0, dur: 0.45, arc: 0.1, s0: 1, s1: 0.5, wait: 0.18, end: () => {
      if (last) { this.hud.flash('good'); this.ticketEl.style.display = 'none'; this._end(); } else this._order();
    } });
  }

  _anim(dt) {
    const list = this.fly; this.fly = [];
    for (const f of list) {
      if (f.wait > 0) { f.wait -= dt; this.fly.push(f); continue; }
      f.t = Math.min(1, f.t + dt / f.dur);
      const u = f.t * f.t * (3 - 2 * f.t);
      if (f.step) f.step(u);
      if (f.o && f.a) { f.o.position.lerpVectors(f.a, f.b, u); f.o.position.y += Math.sin(Math.PI * f.t) * (f.arc || 0); }
      if (f.o && f.s0 != null) f.o.scale.setScalar(f.s0 + (f.s1 - f.s0) * u);
      if (f.t >= 1) { if (f.end) f.end(); } else this.fly.push(f);
    }
  }

  _end() {
    const R = SUSHI;
    const q = this.picks ? this.first / (this.picks - this.wrong || 1) : 0;
    const tf = clamp((R.TID_LANGSAM - this.t) / Math.max(1, R.TID_LANGSAM - R.TID_SNABB), 0, 1);
    this.finish(0.25 + 0.5 * q + 0.25 * tf, { orders: this.k, things: this.picks - this.wrong, first: this.first, wrong: this.wrong, quality: +q.toFixed(2), bonus: +tf.toFixed(2), t: +this.t.toFixed(1) });
  }

  // The hills (terrain.js): at render the camera is lifted by the ground under her, and the set by the
  // ground under each vertex. A set-local camera point lifted by its own ground keeps the camera over the set.
  _lift(x, z) { const L = this.ctx.side && this.ctx.side.c.lift; return L ? L(x, z) : 0; }
  _onGround(v) { const w = this.W(v.x, 0, v.z); v.y += this._lift(w.x, w.z); return v; }

  state() {
    return { phase: this.phase, want: this.want, wantKind: this.step && this.step.k === 'pick' ? this.step.want : null, sel: this.sel, k: this.k, n: this.orders.length,
      order: this.order ? this.order.kind + ':' + this.order.top : null, picks: this.picks, first: this.first, wrong: this.wrong, cuts: this.cuts, t: +this.t.toFixed(1),
      recipe: this.k < SUSHI.RECEPT_VISAS, bowls: this.group ? BOWLS.map((_, i) => this.bowlScreen(i)) : [] };
  }

  // 'bra' takes the right thing at once; 'dalig' takes any bowl, slowly
  botInput(kind, dt = 1 / 60) {
    const s = blankInput();
    this._bt += dt;
    if (this.busy || this.done || !this.step) { this._bt = 0; return s; }
    if (this._bt < (kind === 'bra' ? 0.3 : 1.0)) return s;
    this._bt = 0;
    if (this.step.k !== 'pick') { s.actPressed = true; return s; }
    if (this._goal == null) this._goal = kind === 'bra' ? this.want : Math.floor(this.rng() * BOWLS.length);
    if (this.sel < this._goal) s.rightPressed = true;
    else if (this.sel > this._goal) s.leftPressed = true;
    else { s.actPressed = true; this._goal = null; }
    return s;
  }

  dispose() {
    if (this.cook) this.cook.look = null;
    this.ticketEl = null;
  }
}
