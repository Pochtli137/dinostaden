// Ordna (docs/kastellholmen.md): a few cards lie in a muddle and she takes
// them in the right order, one at a time. Three scenes share it:
//
//   artal   the years of Kastellholmen's bridge onto a time line (quests/vraket.js)
//   segel   the brig's sails onto their yards, the biggest lowest (quests/vraket.js)
//   salut   the saluting gun: powder, wad, ram, fire; a shot for each round
//           (quests/larmet.js; with `raptors` they come up the hill and each shot turns one back)
//
// Easy (Kim: "det ska inte vara svårt"): no clock, a wrong card only shakes
// and says a word, and after `hintAfter` seconds the right one hops.
//
// Controls: ← → choose and Space or Enter take, or the digits, or a tap on the card.
//
// What a quest sets (its spot's `game`): variant and rounds, each round a list
// of cards IN THE RIGHT ORDER ({ big, small }); the game shuffles them.
//
// The set's frame: origin where the board, the mast or the gun stands, the
// camera on local +z.
//
// Score: a card is 1 if right the first time, 0.5 after one wrong, 0.25 after
// more; the game's score is 0.2 + 0.8 x the mean. Stars at 0.25, 0.6 and 0.85.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { Puffs, blankInput, clamp, damp, loadDino } from './kit.js';
import { buildGun } from '../kastellholmen.js';

export const DEFAULTS = {
  artal: {
    variant: 'artal', hintAfter: 6, wrong: 'Senare!',
    rounds: [[
      { big: '1640', small: 'En bro byggs på sänkta skepp' },
      { big: '1670', small: 'Skeppet Grå Ulv sänks' },
      { big: '1818', small: 'Ny bro över en sjunken pråm' },
      { big: '1880', small: 'Bron som står där i dag' },
    ]],
  },
  segel: {
    variant: 'segel', hintAfter: 6, wrong: 'Större först!',
    rounds: [[
      { big: 'Focken', small: 'störst, längst ner' },
      { big: 'Märsseglet', small: 'i mitten' },
      { big: 'Bramseglet', small: 'minst, högst upp' },
    ]],
  },
  salut: {
    variant: 'salut', hintAfter: 6, wrong: 'Inte än!',
    rounds: [
      [{ big: 'Krut', small: 'ner i röret' }, { big: 'Förladdning', small: 'en tuss ovanpå' }, { big: 'Laddstaken', small: 'stöt till' }, { big: 'Eld!', small: 'håll för öronen' }],
      [{ big: 'Krut', small: 'ner i röret' }, { big: 'Förladdning', small: 'en tuss ovanpå' }, { big: 'Laddstaken', small: 'stöt till' }, { big: 'Eld!', small: 'håll för öronen' }],
    ],
    raptors: 0,           // larmet.js: how many come up the hill (one turns back for each shot)
    raptorS: 55,          // s for a raptor from the shore up to the wall
  },
};

const CSS = `
.kh-cards { position: absolute; left: 50%; bottom: max(4vh, 18px); transform: translateX(-50%); display: flex; gap: clamp(8px, 1.6vw, 18px); pointer-events: none; }
.kh-card { pointer-events: auto; cursor: pointer; min-width: clamp(120px, 17vw, 210px); max-width: 24vw; padding: clamp(10px, 1.6vh, 18px) 14px; border-radius: 16px; border: 4px solid #c9b58f; background: #fbf6ea; color: #2a1d10; font-family: Georgia, serif; text-align: center; box-shadow: 0 6px 0 rgba(40,26,14,.45); transition: transform .15s, border-color .15s, opacity .25s; touch-action: none; user-select: none; -webkit-user-select: none; }
.kh-card b { display: block; font-size: clamp(22px, 3.4vw, 40px); line-height: 1.05; color: #b0302a; }
.kh-card span { display: block; margin-top: 4px; font: 600 clamp(13px, 1.5vw, 18px) "Avenir Next", Avenir, Arial, sans-serif; color: #5b4636; }
.kh-card.sel { border-color: #ffd36a; transform: translateY(-8px) scale(1.04); }
.kh-card.hop { animation: kh-hop .6s ease-in-out infinite; border-color: #8fe07a; }
.kh-card.no { animation: kh-no .35s; }
.kh-card.gone { opacity: 0; pointer-events: none; transform: translateY(-60px) scale(.7); }
.kh-card i { position: absolute; top: -12px; left: -8px; width: 28px; height: 28px; border-radius: 50%; background: #5b4636; color: #fff8ea; font: 700 16px/28px Arial, sans-serif; font-style: normal; }
.kh-card { position: relative; }
@keyframes kh-hop { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-16px); } }
@keyframes kh-no { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-10px); } 75% { transform: translateX(10px); } }
.kh-rounds { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; }
.kh-rounds i { width: 22px; height: 22px; border-radius: 50%; border: 3px solid rgba(255,248,234,.6); background: rgba(40,26,14,.4); }
.kh-rounds i.on { background: #ffd36a; border-color: #fff; }
`;
const param = (k) => (typeof location !== 'undefined' ? new URLSearchParams(location.search).get(k) : null);
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.8, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide });
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

function cardTex(c) {
  const k = document.createElement('canvas'); k.width = 384; k.height = 256;
  const x = k.getContext('2d');
  x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, 384, 256);
  x.strokeStyle = '#c9b58f'; x.lineWidth = 10; x.strokeRect(5, 5, 374, 246);
  x.textAlign = 'center'; x.fillStyle = '#b0302a'; x.font = 'bold 96px Georgia, serif'; x.fillText(c.big, 192, 118, 350);
  x.fillStyle = '#5b4636'; x.font = '600 30px Arial, sans-serif';
  const words = String(c.small || '').split(' '); let line = '', y = 170;
  for (const w of words) { if (x.measureText(line + ' ' + w).width > 340) { x.fillText(line, 192, y); line = w; y += 36; } else line = line ? line + ' ' + w : w; }
  x.fillText(line, 192, y);
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export default class Ordna extends MiniGame {
  static id = 'ordna';

  async build() {
    const ctx = this.ctx;
    const given = (ctx.spot && ctx.spot.game) || {};
    const v = given.variant || param('variant') || 'artal';
    this.cfg = { ...(DEFAULTS[v] || DEFAULTS.artal), ...given };
    this.v = this.cfg.variant;
    this.thresholds = [0.25, 0.6, 0.85];
    this.rounds = this.cfg.rounds;
    this.round = -1; this.scores = []; this.wrong = 0; this.sel = 0; this.idle = 0; this.phase = 'play'; this.st = 0;
    this.shake = 0;
    this.puffs = new Puffs(this.group, { n: 80, size: 0.5, color: 0xe8e4da, opacity: 0.6, rise: 0.8, life: 2.2 });
    if (this.full) {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), M('#7d8f5a', { r: 1 }));
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.group.add(ground);
    }
    await this['_' + this.v]();
    // the screen: the cards along the bottom, the rounds at the top when there are several
    const st = document.createElement('style'); st.textContent = CSS; this.hud.el.appendChild(st);
    this.cardsEl = document.createElement('div'); this.cardsEl.className = 'kh-cards';
    this.hud.el.appendChild(this.cardsEl);
    if (this.rounds.length > 1) {
      this.roundsEl = document.createElement('div'); this.roundsEl.className = 'kh-rounds';
      this.roundsEl.innerHTML = '<i></i>'.repeat(this.rounds.length);
      this.hud.el.appendChild(this.roundsEl);
    }
    // (no hint panel: it would lie over the cards, and each card shows its own digit)
    this._round();
    this.sfx.pop();
  }

  // ---------------------------------------------------------------- the scenes
  // the years: an easel with a time line, a place for each card
  _artal() {
    const G = this.group, n = this.rounds[0].length;
    const wood = M('#6b4f35'), board = M('#2c3a33', { r: 0.9 });
    G.add(box(3.4, 1.5, 0.08, board, 0, 1.55, 0), box(3.6, 0.1, 0.14, wood, 0, 0.76, 0.02));
    for (const sx of [-1.5, 1.5]) G.add(box(0.1, 2.3, 0.1, wood, sx, 1.15, -0.06));
    const line = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.035), new THREE.MeshBasicMaterial({ color: 0xfff2a0 }));
    line.position.set(0, 1.02, 0.045); G.add(line);
    this.slots = Array.from({ length: n }, (_, i) => new THREE.Vector3(-1.5 + (i + 0.5) * (3.0 / n), 1.62, 0.05));
    for (const s of this.slots) { const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.16), new THREE.MeshBasicMaterial({ color: 0xfff2a0 })); tick.position.set(s.x, 1.02, 0.046); G.add(tick); }
    this.cardSize = [3.0 / n - 0.08, (3.0 / n - 0.08) * 0.667];
    this.camP = new THREE.Vector3(0, 1.75, 3.5); this.camT = new THREE.Vector3(0, 1.3, 0); this.fov = 46;
    this.placed = [];
  }
  // the sails: a mast with a yard for each sail, the sail unfurled when it is chosen
  _segel() {
    const G = this.group, n = this.rounds[0].length;
    const wood = M('#7a5a36'), deck = M('#8a6d4c');
    G.add(box(7, 0.2, 5, deck, 0, 0.1, 0));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 11.5, 10), wood); mast.position.set(0, 5.95, 0); mast.castShadow = true; G.add(mast);
    this.sails = [];
    let y = 1.5;
    const cloth = M('#efe6d0', { r: 0.95, side: THREE.DoubleSide });
    for (let i = 0; i < n; i++) {
      const w = 5.2 - i * 1.25, h = 3.5 - i * 0.6;
      const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w + 0.5, 8), wood); yard.rotation.z = Math.PI / 2; yard.position.set(0, y + h + 0.15, 0.2); G.add(yard);
      const g = new THREE.PlaneGeometry(w, h, 6, 4); g.translate(0, -h / 2, 0);
      const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const u = P.getX(k) / (w / 2), vv = -P.getY(k) / h; P.setZ(k, 0.45 * (1 - u * u) * Math.sin(Math.PI * clamp(vv, 0, 1))); }
      g.computeVertexNormals();
      const sail = new THREE.Mesh(g, cloth); sail.position.set(0, y + h + 0.1, 0.25); sail.scale.y = 0.02; sail.castShadow = true; G.add(sail);
      this.sails.push({ sail, k: 0, to: 0 });
      y += h + 0.35;
    }
    this.camP = new THREE.Vector3(0.6, 3.2, 13.5); this.camT = new THREE.Vector3(0, 5.6, 0); this.fov = 50;
  }
  // the gun: on the terrace, the water beyond; a puff and a bang for each round
  async _salut() {
    const G = this.group, ctx = this.ctx;
    // on Kastellet's terrace the real gun is the gun (ctx.spot.up: the terrace's height over the ground);
    // on the test page one of our own behind a bit of wall
    const real = !this.full && ctx.side && ctx.side.c && ctx.side.c.kastell;
    this.up = real && ctx.spot && ctx.spot.up ? ctx.spot.up : 0;
    G.position.y += this.up; G.updateMatrixWorld(true);
    if (!real) { this.gun = buildGun(); G.add(this.gun); G.add(box(9, 0.9, 0.5, M('#9a9a94', { r: 0.95 }), 0, 0.45, -1.9)); }
    this.camP = new THREE.Vector3(2.1, 2.1, 3.6); this.camT = new THREE.Vector3(0, 0.8, -2.2); this.fov = 54;
    // from the terrace: higher, looking out over the wall and down the slope where they come
    if (real) { this.camP.set(2.6, 3.4, 4.6); this.camT.set(0, -0.6, -10); }
    // the raptors that come up from the shore (larmet.js): the game's own raptor as a figure, running;
    // each shot turns one of them round. They stand on the ground below the terrace (y = -up).
    this.raptors = [];
    const n = this.cfg.raptors || +param('raptors') || 0;      // (?raptors=3 on the test page)
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      let fig = null;
      try { fig = await loadDino('raptor'); } catch (e) { fig = null; }
      if (fig) { fig.play('run', { fade: 0, speed: 0.9 }); g.add(fig.root); }
      else g.add(box(0.5, 0.8, 1.7, M('#5c7a3e'), 0, 1.0, 0));
      const x = (i - (n - 1) / 2) * 3.6, z0 = -27 - i * 3.5;
      g.position.set(x, -this.up, z0);
      G.add(g);
      this.raptors.push({ g, fig, z0, x, k: 0, fled: false, flee: 0 });
    }
  }

  // ---------------------------------------------------------------- a round
  _round() {
    this.round++;
    if (this.roundsEl) [...this.roundsEl.children].forEach((e, i) => e.classList.toggle('on', i < this.round));
    const right = this.rounds[this.round];
    // shuffled, and never in the right order to begin with
    let order = right.map((_, i) => i);
    for (let tries = 0; tries < 8; tries++) {
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      if (order.some((v, i) => v !== i)) break;
    }
    this.cards = order.map((k) => ({ k, c: right[k], gone: false, el: null }));
    this.next = 0; this.wrongNow = 0; this.idle = 0;
    this.cardsEl.innerHTML = '';
    this.cards.forEach((cd, i) => {
      const b = document.createElement('div');
      b.className = 'kh-card'; b.dataset.i = String(i);
      b.innerHTML = `<i>${i + 1}</i><b>${cd.c.big}</b><span>${cd.c.small || ''}</span>`;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this._tap = i; });
      this.cardsEl.appendChild(b);
      cd.el = b;
    });
    this.sel = 0;
    if (this.v === 'artal' && this.placed) { for (const m of this.placed) this.group.remove(m); this.placed = []; }
    if (this.v === 'segel') for (const s of this.sails) { s.to = 0; }
  }

  _take(i) {
    const cd = this.cards[i];
    if (!cd || cd.gone || this.phase !== 'play') return;
    this.idle = 0;
    this.hud.hideHint();
    for (const c of this.cards) c.el.classList.remove('hop');
    if (cd.k !== this.next) {
      this.wrong++; this.wrongNow++;
      cd.el.classList.remove('no'); void cd.el.offsetWidth; cd.el.classList.add('no');
      this.sfx.bad();
      const r = cd.el.getBoundingClientRect();
      this.hud.pop(this.cfg.wrong || 'Inte än!', r.x + r.width / 2, r.y - 10, 'bad');
      // the right one shows itself after a wrong try
      const ok = this.cards.find((c) => c.k === this.next); if (ok) ok.el.classList.add('hop');
      return;
    }
    this.scores.push(this.wrongNow === 0 ? 1 : this.wrongNow === 1 ? 0.5 : 0.25);
    this.wrongNow = 0;
    cd.gone = true; cd.el.classList.add('gone');
    this.sfx.good();
    this._placed(this.next, cd.c);
    this.next++;
    if (this.next >= this.cards.length) { this.phase = 'done_round'; this.st = 0; this._roundDone(); }
    else { let s = this.sel; for (let k = 0; k < this.cards.length; k++) { s = (this.sel + k) % this.cards.length; if (!this.cards[s].gone) break; } this.sel = s; }
  }

  // what the scene does when card number i (in the right order) is taken
  _placed(i, c) {
    if (this.v === 'artal') {
      const [w, h] = this.cardSize;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: cardTex(c) }));
      m.position.copy(this.slots[i]); m.position.y += 0.5; m.userData.to = this.slots[i].y;
      this.group.add(m); this.placed.push(m);
    } else if (this.v === 'segel') {
      this.sails[i].to = 1; this.sfx.swish();
    } else if (this.v === 'salut') {
      if (i < this.cards.length - 1) this.sfx.thump();
    }
  }
  _roundDone() {
    if (this.v === 'salut') {
      // the shot: a flash of smoke out of the muzzle, the bang, the camera's jolt
      const muzzle = new THREE.Vector3(0, 1.0, -1.7);
      this.puffs.burst(muzzle, 26, 3.5, 0.8, { s: 1.6 });
      for (let k = 0; k < 10; k++) this.puffs.spawn(muzzle.clone().add(new THREE.Vector3(0, 0, -k * 0.5)), new THREE.Vector3((this.rng() - 0.5) * 1.5, 0.6, -5 - k), { s: 1.4 });
      this.sfx.thump(); this.sfx.tone(70, 0.7, 'sawtooth', 0.5, 0, 30); this.sfx.hiss(0.9, 500, 0.5, 0.5, 0, 120);
      const sound = this.ctx.sound; if (sound && sound.play) try { sound.play('drama_door_smash', null, { gain: 0.9 }); } catch (e) { /* no file: the synth's bang */ }
      this.hud.flash('good'); this.shake = 0.5;
      this.hud.pop('PANG!', innerWidth / 2, innerHeight * 0.32);
      // the nearest one turns round
      const r = this.raptors.filter((q) => !q.fled).sort((a, b) => b.k - a.k)[0]; if (r) { r.fled = true; if (r.fig) r.fig.play('run', { speed: 1.5 }); }
    } else this.sfx.great();
  }

  tick(dt, inp) {
    this.st += dt;
    // the camera, with the gun's jolt
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const j = this.shake * 0.12;
    this.cam(this.camP.clone().add(new THREE.Vector3((this.rng() - 0.5) * j, (this.rng() - 0.5) * j, 0)), this.camT, this.t < 0.05 ? 0 : 4, dt, this.fov);
    this.puffs.update(dt);
    if (this.placed) for (const m of this.placed) m.position.y = damp(m.position.y, m.userData.to, 10, dt);
    if (this.sails) for (const s of this.sails) { s.k = damp(s.k, s.to, 3.5, dt); s.sail.scale.y = Math.max(0.02, s.k); }
    if (this.gun) this.gun.position.z = damp(this.gun.position.z, this.shake > 0.3 ? 0.35 : 0, 8, dt);
    // the raptors: up from the shore at their pace; one that a shot turned runs back down and is gone
    if (this.raptors && this.raptors.length) {
      for (const r of this.raptors) {
        if (r.fig) r.fig.update(dt);
        if (r.fled) {
          r.flee += dt;
          r.g.rotation.y = damp(r.g.rotation.y, Math.PI, 8, dt);
          if (r.flee > 0.35) r.g.position.z -= dt * 11;
          r.g.visible = r.flee < 5;
          continue;
        }
        const was = r.k;
        r.k = Math.min(1, r.k + dt / this.cfg.raptorS);
        r.g.position.z = r.z0 + (-9 - r.z0) * r.k;
        // at the wall it stops and looks up (nothing can be lost)
        if (r.k >= 1 && was < 1 && r.fig) r.fig.play('idle');
      }
    }
    if (this.phase === 'done_round') {
      if (this.st > (this.v === 'salut' ? 2.0 : 1.5)) {
        if (this.round + 1 >= this.rounds.length) {
          const mean = this.scores.reduce((a, b) => a + b, 0) / Math.max(1, this.scores.length);
          this.finish(0.2 + 0.8 * mean, { wrong: this.wrong, cards: this.scores.length, variant: this.v });
          return;
        }
        this.phase = 'play'; this._round();
      }
      return;
    }
    // choose and take
    const live = this.cards.map((c, i) => (c.gone ? -1 : i)).filter((i) => i >= 0);
    const stepSel = (d) => { const at = live.indexOf(this.sel); this.sel = live[(at + d + live.length) % live.length] ?? live[0]; this.idle = 0; this.hud.hideHint(); };
    if (inp.leftPressed) stepSel(-1);
    if (inp.rightPressed) stepSel(1);
    this.cards.forEach((c, i) => c.el.classList.toggle('sel', i === this.sel && !c.gone && !inp.touch));
    let take = -1;
    for (let d = 1; d <= this.cards.length; d++) if (inp.pressed.has('Digit' + d) || inp.pressed.has('Numpad' + d)) take = d - 1;
    if (this._tap != null) { take = this._tap; this._tap = null; }
    else if (take < 0 && (inp.pressed.has('Space') || inp.pressed.has('Enter') || inp.pressed.has('KeyE'))) take = this.sel;
    if (take >= 0) this._take(take);
    // the right card hops by itself after a while
    this.idle += dt;
    if (this.idle > this.cfg.hintAfter) { const ok = this.cards.find((c) => c.k === this.next && !c.gone); if (ok) ok.el.classList.add('hop'); }
  }

  // which card (its place in the row, 0..) a good player takes now, for the tests' keys and fingers
  botCard() { const i = this.cards ? this.cards.findIndex((c) => c.k === this.next && !c.gone) : -1; return this.phase === 'play' ? i : -1; }

  botInput(kind, dt) {
    const s = blankInput();
    if (this.phase !== 'play') return s;
    this._bt = (this._bt ?? 0.7) - dt;
    if (this._bt > 0) return s;
    this._bt = 0.7;
    const live = this.cards.map((c, i) => (c.gone ? -1 : i)).filter((i) => i >= 0);
    const i = kind === 'bra' ? this.botCard() : live[Math.floor(this.rng() * live.length)];
    if (i >= 0) s.pressed.add('Digit' + (i + 1));
    return s;
  }

  state() { return { variant: this.v, round: this.round, of: this.rounds.length, next: this.next, wrong: this.wrong, phase: this.phase, cards: this.cards ? this.cards.map((c) => ({ big: c.c.big, gone: c.gone })) : [] }; }

  dispose() {
    if (this.cardsEl) this.cardsEl.remove();
    if (this.roundsEl) this.roundsEl.remove();
  }
}
