// Detaljer, for the guide Agnes at Köpmantorget (sido/quests/sankt_goran.js):
// a big photograph of the original S:t Göran och draken inside Storkyrkan
// (assets/sido/sankt_goran.webp, public domain, Wikimedia Commons "Sweden.
// Stockholm. Gamla stan 027.JPG", Albert Jankowski 2010) and five small things
// to find on it, shown as little pictures at the top. A magnifying glass
// moves over the photograph; look through it at the right place and the
// thing is found and a line about it shows under the picture.
//
// Easy (Kim 2026-11-22: "det ska inte vara svårt"): the places are wide, a
// look in the wrong place is only a little shake, the next thing starts to
// glimmer after 14 s and shines after 28 s, there is no clock to lose to.
//
// Controls: the arrows (WASD) move the glass and Space (E, Enter) looks; the
// mouse moves it and a click looks; a finger taps where to look.
//
// The picture lies over the world as a sheet (the guide holds it up); the
// camera looks past her at the bronze copy on its plinth.
//
// Score: 0.3 for playing, + 0.5 x found / 5, + up to 0.2 for time (all of it
// within 45 s, none after 150 s), - 0.01 per wrong look (at most 0.1).
// Stars at 0.2, 0.5 and 0.8.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { ICON, blankInput, clamp } from './kit.js';
import { versioned } from '../versions.js';

const IMG = '/assets/sido/sankt_goran.webp';
const ASPECT = 4 / 3;              // the photograph's width over its height
// The things, in the photograph's own fractions (x of its width, y of its height), r in widths
export const DETAILS = [
  { id: 'svard', name: 'Svärdet', x: 0.41, y: 0.18, r: 0.075, text: 'S:t Göran lyfter sitt svärd högt mot draken.' },
  { id: 'alghorn', name: 'Taggarna', x: 0.765, y: 0.29, r: 0.075, text: 'Drakens taggar är gjorda av riktiga älghorn!' },
  { id: 'lans', name: 'Lansen', x: 0.66, y: 0.525, r: 0.065, text: 'Lansen sitter kvar i draken.' },
  { id: 'prinsessan', name: 'Prinsessan', x: 0.14, y: 0.68, r: 0.09, text: 'Prinsessan som draken fångade. Hon har ett litet lamm med sig.' },
  { id: 'sockeln', name: 'Bilderna', x: 0.73, y: 0.91, r: 0.085, text: 'Åtta bilder runt foten berättar hela sagan om S:t Göran.' },
];
const HINT1 = 14, HINT2 = 28;
const LENS = 0.24;                 // the glass's size in picture widths
const MOVE = 0.42;                 // picture widths a second with the arrows
const TIME_FULL = 45, TIME_NONE = 150;

const CSS = `
.dt-wrap { position: absolute; inset: 0; display: grid; place-items: center; background: radial-gradient(ellipse at center, rgba(12,9,6,.35), rgba(12,9,6,.75)); }
.dt-pic { position: relative; border-radius: 10px; box-shadow: 0 20px 60px rgba(0,0,0,.6); border: 6px solid #f7efdf; background-size: cover; background-repeat: no-repeat; margin-top: 64px; }
.dt-chips { position: absolute; top: 10px; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; }
.dt-chip { width: 74px; text-align: center; font: 800 13px "Avenir Next", Avenir, Arial, sans-serif; color: #fff8ea; text-shadow: 0 1px 3px rgba(0,0,0,.6); }
.dt-chip .ph { position: relative; width: 74px; height: 74px; border-radius: 12px; border: 3px solid rgba(255,248,234,.6); background-repeat: no-repeat; box-shadow: 0 4px 10px rgba(0,0,0,.4); }
.dt-chip.got .ph { border-color: #8fe07a; }
.dt-chip.got .ph::after { content: ''; position: absolute; right: -10px; top: -10px; width: 30px; height: 30px; border-radius: 50%; background: #6cc04a url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='M26 52 L44 70 L76 32' stroke='white' stroke-width='14' fill='none' stroke-linecap='round' stroke-linejoin='round'/></svg>") center/70% no-repeat; border: 2px solid #2f6a1c; }
.dt-chip.now .ph { border-color: #ffd36a; transform: scale(1.08); }
.dt-lens { position: absolute; border-radius: 50%; border: 5px solid #ffd36a; box-shadow: 0 0 0 3px rgba(59,42,29,.8), 0 8px 24px rgba(0,0,0,.5); background-repeat: no-repeat; transform: translate(-50%, -50%); pointer-events: none; }
.dt-lens.shake { animation: dtshake .35s; }
@keyframes dtshake { 25% { margin-left: -10px; } 75% { margin-left: 10px; } }
.dt-lens::after { content: ''; position: absolute; right: -26%; bottom: -26%; width: 34%; height: 12%; background: #5b3a1e; border-radius: 6px; transform: rotate(45deg); transform-origin: left center; }
.dt-ring { position: absolute; border-radius: 50%; border: 4px solid #8fe07a; box-shadow: 0 0 12px rgba(140,230,110,.7); transform: translate(-50%, -50%); pointer-events: none; }
.dt-glim { position: absolute; border-radius: 50%; transform: translate(-50%, -50%); pointer-events: none; border: 4px solid rgba(255,211,106,.0); animation: dtglim 1.4s ease-in-out infinite; }
.dt-glim.strong { animation-duration: .8s; }
@keyframes dtglim { 0%, 100% { border-color: rgba(255,211,106,.05); box-shadow: 0 0 0 rgba(255,211,106,0); } 50% { border-color: rgba(255,211,106,.7); box-shadow: 0 0 22px rgba(255,211,106,.6); } }
.dt-cap { position: absolute; left: 50%; bottom: 3vh; transform: translateX(-50%); max-width: min(90vw, 820px); padding: 10px 20px; border-radius: 18px; background: rgba(40,26,14,.78); color: #fff8ea; font: 700 clamp(18px, 2.6vw, 28px) "Avenir Next", Avenir, Arial, sans-serif; text-align: center; opacity: 0; transition: opacity .4s; }
.dt-cap.on { opacity: 1; }
`;

export default class Detaljer extends MiniGame {
  static id = 'detaljer';
  static DETAILS_LIST = DETAILS;      // for the headless player (scripts/sido_spel47.mjs)

  async build() {
    const ctx = this.ctx;
    this.thresholds = [0.2, 0.5, 0.8];
    this.url = versioned(IMG);
    // the photograph loaded before it shows (a blank sheet for a moment otherwise)
    await new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = res; im.src = this.url; });
    const st = document.createElement('style'); st.textContent = CSS; this.hud.el.appendChild(st);
    this.wrap = document.createElement('div'); this.wrap.className = 'dt-wrap';
    this.pic = document.createElement('div'); this.pic.className = 'dt-pic';
    this.pic.style.backgroundImage = `url("${this.url}")`;
    this.wrap.appendChild(this.pic);
    this.chips = document.createElement('div'); this.chips.className = 'dt-chips';
    this.chipEls = DETAILS.map((d) => { const c = document.createElement('div'); c.className = 'dt-chip'; c.innerHTML = '<div class="ph"></div><div class="nm"></div>'; c.querySelector('.nm').textContent = d.name; this.chips.appendChild(c); return c; });
    this.wrap.appendChild(this.chips);
    this.lens = document.createElement('div'); this.lens.className = 'dt-lens'; this.pic.appendChild(this.lens);
    this.glim = document.createElement('div'); this.glim.className = 'dt-glim'; this.glim.style.display = 'none'; this.pic.appendChild(this.glim);
    this.cap = document.createElement('div'); this.cap.className = 'dt-cap'; this.wrap.appendChild(this.cap);
    this.hud.el.insertBefore(this.wrap, this.hud.el.firstChild);
    this.found = new Set(); this.misses = 0; this.lastFind = 0;
    this.lx = 0.5; this.ly = 0.5;
    this._layout();
    this._onResize = () => this._layout();
    addEventListener('resize', this._onResize);
    this.hud.hint([ICON.key('←'), ICON.key('→'), ICON.key('Mellanslag', 230)], 'tap');
    // the guide and the hero stand where they are; the camera looks past them at the bronze copy
    this.guide = ctx.npcs ? ctx.npcs.get('Agnes') : null;
    this.sfx.pop();
  }

  // the picture as large as fits under the chips, its pieces sized to it
  _layout() {
    const W = Math.min(innerWidth * 0.94, (innerHeight - 64 - 70) * ASPECT);
    this.pw = W; this.ph = W / ASPECT;
    this.pic.style.width = W + 'px'; this.pic.style.height = this.ph + 'px';
    const L = LENS * W;
    this.lens.style.width = this.lens.style.height = L + 'px';
    this.lens.style.backgroundImage = `url("${this.url}")`;
    this.lens.style.backgroundSize = `${W * 2}px ${this.ph * 2}px`;
    // each chip: a square cut of the photograph round its thing
    DETAILS.forEach((d, i) => {
      const ph = this.chipEls[i].querySelector('.ph'), C = 74;
      const bw = C / (2 * d.r), bh = bw / ASPECT;
      ph.style.backgroundImage = `url("${this.url}")`;
      ph.style.backgroundSize = `${bw}px ${bh}px`;
      ph.style.backgroundPosition = `${-(d.x * bw - C / 2)}px ${-(d.y * bh - C / 2)}px`;
    });
    for (const r of this.pic.querySelectorAll('.dt-ring')) { const d = DETAILS.find((q) => q.id === r.dataset.id); this._place(r, d.x, d.y, d.r * 2.1); }
    this._paint();
  }

  _place(el, x, y, size) {
    el.style.left = (x * this.pw) + 'px'; el.style.top = (y * this.ph) + 'px';
    el.style.width = el.style.height = (size * this.pw) + 'px';
  }

  _paint() {
    const L = LENS * this.pw;
    this.lens.style.left = (this.lx * this.pw) + 'px'; this.lens.style.top = (this.ly * this.ph) + 'px';
    this.lens.style.backgroundPosition = `${-(this.lx * this.pw * 2 - L / 2)}px ${-(this.ly * this.ph * 2 - L / 2)}px`;
  }

  get nextId() { const d = DETAILS.find((q) => !this.found.has(q.id)); return d ? d.id : null; }

  tick(dt, inp) {
    if (this.over) { this.overT += dt; if (this.overT > 2.6) this._end(); this._camera(dt); return; }
    // the glass: the arrows, or the pointer (a finger's tap, the mouse's hover and click)
    const mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    if (mx || my) { this.lx += mx * MOVE * dt; this.ly += my * MOVE * ASPECT * dt; this.hud.hideHint(); }
    let look = (inp.actPressed && !inp.pointer.pressed) || inp.pressed.has('Enter') || inp.pressed.has('KeyE');
    const r = this.pic.getBoundingClientRect();
    if (inp.pointer.pressed || inp.pointer.down || (!inp.touch && (inp.pointer.dx || inp.pointer.dy))) {
      const fx = (inp.pointer.px - r.left) / r.width, fy = (inp.pointer.py - r.top) / r.height;
      if (fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1) { this.lx = fx; this.ly = fy; if (inp.pointer.pressed) { look = true; this.hud.hideHint(); } }
    }
    this.lx = clamp(this.lx, 0, 1); this.ly = clamp(this.ly, 0, 1);
    this._paint();
    if (look) this._look();
    // the chips: the next one marked
    const nx = this.nextId;
    this.chipEls.forEach((c, i) => c.classList.toggle('now', DETAILS[i].id === nx));
    // a glimmer on the next thing when it has taken a while
    const since = this.t - this.lastFind;
    const d = DETAILS.find((q) => q.id === nx);
    if (d && since > HINT1) {
      this.glim.style.display = '';
      this._place(this.glim, d.x, d.y, d.r * 2.1);
      this.glim.classList.toggle('strong', since > HINT2);
    } else this.glim.style.display = 'none';
    this._camera(dt);
    if (this.t > 240 && !this.done) this._end();
  }

  _camera(dt) {
    // behind her, the bronze copy on its plinth ahead (the set's frame: local -z towards it)
    this.cam(new THREE.Vector3(0.6, 1.9, 3.2), new THREE.Vector3(0, 3.0, -4), this.t < 0.05 ? 0 : 2, dt, 50);
  }

  _look() {
    const hit = DETAILS.find((d) => !this.found.has(d.id) && Math.hypot(this.lx - d.x, (this.ly - d.y) / ASPECT) < d.r * 1.15);
    if (!hit) {
      this.misses++;
      this.sfx.tick();
      this.lens.classList.remove('shake'); void this.lens.offsetWidth; this.lens.classList.add('shake');
      return;
    }
    this.found.add(hit.id);
    this.lastFind = this.t;
    const ring = document.createElement('div'); ring.className = 'dt-ring'; ring.dataset.id = hit.id;
    this._place(ring, hit.x, hit.y, hit.r * 2.1); this.pic.appendChild(ring);
    this.chipEls[DETAILS.indexOf(hit)].classList.add('got');
    this.cap.textContent = hit.text; this.cap.classList.add('on');
    clearTimeout(this._capT); this._capT = setTimeout(() => this.cap.classList.remove('on'), 4200);
    this.sfx.good(); this.hud.flash('good');
    const r = this.pic.getBoundingClientRect();
    this.hud.pop(ICON.check(), r.left + hit.x * r.width, r.top + hit.y * r.height);
    if (this.guide) this.guide.gesture('nod');
    if (this.found.size >= DETAILS.length) { this.over = true; this.overT = 0; this.sfx.great(); }
  }

  _end() {
    const n = this.found.size / DETAILS.length;
    const tb = clamp(1 - (this.t - TIME_FULL) / (TIME_NONE - TIME_FULL), 0, 1);
    this.finish(Math.max(0.21, 0.3 + 0.5 * n + 0.2 * tb * n - Math.min(0.1, 0.01 * this.misses)), { found: this.found.size, misses: this.misses, t: +this.t.toFixed(1) });
  }

  // the bot glides the glass to the next thing with the arrows and looks
  botInput(kind) {
    const s = blankInput();
    const d = DETAILS.find((q) => q.id === this.nextId);
    if (!d || this.over) return s;
    if (kind === 'dalig' && Math.sin(this.t * 0.9) > 0.3) { s.right = true; return s; }
    const dx = d.x - this.lx, dy = d.y - this.ly;
    if (Math.abs(dx) > 0.02) { if (dx > 0) s.right = true; else s.left = true; }
    if (Math.abs(dy) > 0.025) { if (dy > 0) s.down = true; else s.up = true; }
    if (Math.abs(dx) <= 0.03 && Math.abs(dy) <= 0.04) s.actPressed = true;
    return s;
  }

  dispose() {
    removeEventListener('resize', this._onResize);
    clearTimeout(this._capT);
    if (this.wrap) this.wrap.remove();
  }
}
