// What every minigame on the farm shares: input from keys, mouse and touch
// in one snapshot, the big feedback on the screen (stars, pictograms, a sun
// for the time, pops where something happened; no panels of text), a small
// synthesiser for the sounds, and the farm's animals and the heroine loaded
// once and shared. docs/minispel.md has the interface.
//
//   const input = new MiniInput(canvas);  input.frame() -> snapshot (once per frame)
//   const hud = new Hud(document.body);   hud.pop(...), hud.timer(k), hud.result(stars) ...
//   const sfx = new Sfx();                sfx.good(), sfx.star(i), sfx.moo() ...
//   const cow = await loadAnimal('ko');   cow.root, cow.play('walk'), cow.update(dt)
//   const girl = await loadHeroine();     girl.root, girl.play('jog'), girl.update(dt)

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeOut = (t) => 1 - (1 - t) * (1 - t);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// 0..3 stars from a 0..1 score: the thresholds are each game's, low enough
// that a nine-year-old who tries gets two.
export function starsFor(score, t = [0.25, 0.55, 0.85]) {
  return score >= t[2] ? 3 : score >= t[1] ? 2 : score >= t[0] ? 1 : 0;
}

// ------------------------------------------------------------------ input

const LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], UP = ['ArrowUp', 'KeyW'], DOWN = ['ArrowDown', 'KeyS'];
const ACT = ['Space', 'Enter'];

// One snapshot per frame, the same for keys, mouse and touch:
//   { held: Set, pressed: Set (codes this frame), x, y (-1..1 from arrows/WASD, up = +1),
//     act, actPressed (Space/Enter, or a click/tap anywhere not on a button),
//     pointer: { x, y (NDC), px, py, down, pressed, released, dx, dy (px this frame) },
//     buttons: { id: held }, buttonsPressed: Set, touch (the last input was a finger) }
export class MiniInput {
  constructor(el = window) {
    this.el = el;
    this.held = new Set(); this.pressed = new Set();
    this.p = { x: 0, y: 0, px: 0, py: 0, down: false, pressed: false, released: false, dx: 0, dy: 0 };
    this.buttons = {}; this.buttonsPressed = new Set();
    this.touch = matchMedia && matchMedia('(pointer: coarse)').matches;
    this._pid = null;
    this._kd = (e) => {
      if (e.repeat) return;
      if ([...LEFT, ...RIGHT, ...UP, ...DOWN, ...ACT].includes(e.code)) e.preventDefault();
      this.held.add(e.code); this.pressed.add(e.code); this.touch = false;
    };
    this._ku = (e) => this.held.delete(e.code);
    this._pd = (e) => {
      if (e.target && e.target.closest && e.target.closest('.mg-btn')) return;   // buttons handle themselves
      if (this._pid != null && this._pid !== e.pointerId) return;
      this._pid = e.pointerId;
      this.touch = e.pointerType === 'touch' || e.pointerType === 'pen';
      this._move(e); this.p.down = true; this.p.pressed = true; this.p.dx = this.p.dy = 0;
      try { e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); } catch { /* ok */ }
    };
    this._pm = (e) => {
      if (this._pid != null && this._pid !== e.pointerId) return;
      const ox = this.p.px, oy = this.p.py;
      this._move(e);
      this.p.dx += this.p.px - ox; this.p.dy += this.p.py - oy;
    };
    this._pu = (e) => { if (this._pid !== e.pointerId) return; this._pid = null; this.p.down = false; this.p.released = true; };
    this._blur = () => { this.held.clear(); this.p.down = false; this.buttons = {}; };
    addEventListener('keydown', this._kd);
    addEventListener('keyup', this._ku);
    addEventListener('blur', this._blur);
    const t = el === window ? window : el;
    t.addEventListener('pointerdown', this._pd);
    addEventListener('pointermove', this._pm);
    addEventListener('pointerup', this._pu);
    addEventListener('pointercancel', this._pu);
    if (t.style) t.style.touchAction = 'none';
  }

  _move(e) {
    const r = (this.el === window || !this.el.getBoundingClientRect) ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : this.el.getBoundingClientRect();
    this.p.px = e.clientX - r.left; this.p.py = e.clientY - r.top;
    this.p.x = (this.p.px / r.width) * 2 - 1; this.p.y = -((this.p.py / r.height) * 2 - 1);
  }

  // a Hud button calls these
  button(id, down) { if (down && !this.buttons[id]) this.buttonsPressed.add(id); this.buttons[id] = down; if (down) this.touch = this.touch || false; }

  frame() {
    const any = (l) => l.some((c) => this.held.has(c));
    const anyP = (l) => l.some((c) => this.pressed.has(c));
    const s = {
      held: new Set(this.held), pressed: new Set(this.pressed),
      x: (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0), y: (any(UP) ? 1 : 0) - (any(DOWN) ? 1 : 0),
      act: any(ACT) || this.p.down, actPressed: anyP(ACT) || this.p.pressed,
      left: any(LEFT), right: any(RIGHT), up: any(UP), down: any(DOWN),
      leftPressed: anyP(LEFT), rightPressed: anyP(RIGHT), upPressed: anyP(UP), downPressed: anyP(DOWN),
      pointer: { ...this.p },
      buttons: { ...this.buttons }, buttonsPressed: new Set(this.buttonsPressed),
      touch: this.touch,
    };
    this.pressed.clear(); this.buttonsPressed.clear();
    this.p.pressed = false; this.p.released = false; this.p.dx = 0; this.p.dy = 0;
    return s;
  }

  dispose() {
    removeEventListener('keydown', this._kd); removeEventListener('keyup', this._ku); removeEventListener('blur', this._blur);
    const t = this.el === window ? window : this.el;
    t.removeEventListener('pointerdown', this._pd);
    removeEventListener('pointermove', this._pm); removeEventListener('pointerup', this._pu); removeEventListener('pointercancel', this._pu);
  }
}

// An empty snapshot, for bots to fill in.
export function blankInput() {
  return {
    held: new Set(), pressed: new Set(), x: 0, y: 0, act: false, actPressed: false,
    left: false, right: false, up: false, down: false, leftPressed: false, rightPressed: false, upPressed: false, downPressed: false,
    pointer: { x: 0, y: 0, px: 0, py: 0, down: false, pressed: false, released: false, dx: 0, dy: 0 },
    buttons: {}, buttonsPressed: new Set(), touch: false,
  };
}

// ------------------------------------------------------------------ the screen

const CSS = `
.mg { position: fixed; inset: 0; pointer-events: none; font-family: "Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", Arial, sans-serif; color: #fff8ea; z-index: 20; user-select: none; -webkit-user-select: none; }
.mg * { box-sizing: border-box; }
.mg-top { position: absolute; top: 18px; left: 0; right: 0; display: flex; justify-content: center; gap: 14px; }
.mg-step { width: 62px; height: 62px; border-radius: 50%; display: grid; place-items: center; background: rgba(40, 26, 14, .42); border: 3px solid rgba(255, 248, 234, .35); transition: transform .3s, background .3s, border-color .3s, opacity .3s; opacity: .55; }
.mg-step svg { width: 40px; height: 40px; }
.mg-step.on { opacity: 1; transform: scale(1.22); border-color: #ffd36a; background: rgba(233, 162, 59, .5); }
.mg-step.done { opacity: .9; border-color: #8fe07a; background: rgba(70, 140, 50, .45); }
.mg-count { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; padding: 8px 14px; border-radius: 40px; background: rgba(40, 26, 14, .38); }
.mg-count i { width: 34px; height: 42px; display: block; transition: transform .35s cubic-bezier(.3, 1.8, .5, 1), opacity .3s; opacity: .35; }
.mg-count i.on { opacity: 1; transform: scale(1.12); }
.mg-count svg { width: 100%; height: 100%; }
.mg-timer { position: absolute; top: 14px; right: 18px; width: 84px; height: 84px; }
.mg-timer svg { width: 100%; height: 100%; overflow: visible; }
.mg-timer.low { animation: mgpulse .5s infinite alternate; }
@keyframes mgpulse { to { transform: scale(1.1); } }
.mg-pop { position: absolute; transform: translate(-50%, -50%); font-weight: 900; font-size: 64px; letter-spacing: -.02em; line-height: 1; white-space: nowrap;
  text-shadow: 0 3px 0 #7a3a16, 0 0 18px rgba(0,0,0,.35); animation: mgpop 1.1s ease-out forwards; }
.mg-pop svg { width: 84px; height: 84px; display: block; filter: drop-shadow(0 4px 8px rgba(0,0,0,.35)); }
.mg-pop.big { font-size: 96px; }
.mg-pop.bad { color: #ffd9cf; text-shadow: 0 3px 0 #8a1c10, 0 0 18px rgba(0,0,0,.35); }
@keyframes mgpop { 0% { opacity: 0; transform: translate(-50%, -30%) scale(.4); } 18% { opacity: 1; transform: translate(-50%, -50%) scale(1.15); } 30% { transform: translate(-50%, -50%) scale(1); } 100% { opacity: 0; transform: translate(-50%, -140%) scale(1); } }
.mg-hint { position: absolute; left: 50%; bottom: 7%; transform: translateX(-50%); display: flex; align-items: center; gap: 18px; padding: 14px 22px; border-radius: 22px; background: rgba(40, 26, 14, .4);
  opacity: 0; transition: opacity .4s; }
.mg-hint.on { opacity: 1; }
.mg-hint svg { height: 74px; width: auto; display: block; }
.mg-hint .or { width: 3px; height: 56px; border-radius: 2px; background: rgba(255, 248, 234, .35); }
.mg-flash { position: absolute; inset: 0; box-shadow: inset 0 0 0 0 transparent; transition: box-shadow .15s; }
.mg-flash.good { box-shadow: inset 0 0 90px 20px rgba(140, 230, 110, .55); }
.mg-flash.bad { box-shadow: inset 0 0 90px 20px rgba(240, 80, 50, .55); }
.mg-result { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 2vw; background: radial-gradient(ellipse at center, rgba(30, 18, 8, .32), rgba(30, 18, 8, 0) 75%); opacity: 0; transition: opacity .4s; }
.mg-result.on { opacity: 1; }
.mg-result svg { width: min(22vw, 200px); height: min(22vw, 200px); transform: scale(0) rotate(-40deg); transition: transform .55s cubic-bezier(.3, 1.7, .5, 1); filter: drop-shadow(0 8px 18px rgba(0,0,0,.45)); }
.mg-result svg.in { transform: scale(1) rotate(0); }
.mg-result svg:nth-child(2) { margin-top: -6vh; }
.mg-btns { position: absolute; inset: 0; }
.mg-btn { position: absolute; pointer-events: auto; border-radius: 50%; display: grid; place-items: center; background: rgba(255, 248, 234, .2); border: 4px solid rgba(255, 248, 234, .65);
  touch-action: none; -webkit-tap-highlight-color: transparent; transition: transform .08s, background .08s; }
.mg-btn svg { width: 62%; height: 62%; }
.mg-btn.down { transform: scale(.9); background: rgba(255, 211, 106, .5); }
.mg-btn.cue { border-color: #ffd36a; box-shadow: 0 0 0 8px rgba(255, 211, 106, .35); }
.mg-close { top: max(14px, env(safe-area-inset-top)); left: max(14px, env(safe-area-inset-left)); width: 64px; height: 64px; background: rgba(40, 26, 14, .5); cursor: pointer; z-index: 5; }
.mg-close svg { width: 56%; height: 56%; }
`;

let cssDone = false;
const svg = (body, vb = '0 0 100 100') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

// Pictograms (SVG), so the screen never needs words.
export const ICON = {
  star: (on = true, id = 's' + Math.random().toString(36).slice(2, 7)) => svg(`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${on ? '#fff3a0' : '#6b5a48'}"/><stop offset=".55" stop-color="${on ? '#ffc21a' : '#4b3d30'}"/><stop offset="1" stop-color="${on ? '#e8890c' : '#3a2f25'}"/></linearGradient></defs>
    <path d="M50 6 L62 37 L95 38 L69 58 L78 91 L50 72 L22 91 L31 58 L5 38 L38 37 Z" fill="url(#${id})" stroke="${on ? '#8a4a08' : '#2a211a'}" stroke-width="5" stroke-linejoin="round"/>
    ${on ? '<path d="M50 18 L57 38 L38 40 Z" fill="#fff" opacity=".55"/>' : ''}`),
  egg: (on = true) => svg(`<ellipse cx="50" cy="56" rx="34" ry="42" fill="${on ? '#f7ead2' : 'none'}" stroke="${on ? '#9a7650' : '#fff8ea'}" stroke-width="6" ${on ? '' : 'stroke-dasharray="10 8"'}/>${on ? '<ellipse cx="38" cy="38" rx="9" ry="14" fill="#fff" opacity=".8"/>' : ''}`, '0 0 100 110'),
  sheep: (on = true) => svg(`<g fill="${on ? '#fbf6ec' : 'none'}" stroke="${on ? '#6b5a48' : '#fff8ea'}" stroke-width="5" ${on ? '' : 'stroke-dasharray="9 7"'}><circle cx="34" cy="50" r="18"/><circle cx="54" cy="42" r="20"/><circle cx="70" cy="54" r="17"/><circle cx="48" cy="62" r="18"/></g>${on ? '<ellipse cx="22" cy="44" rx="11" ry="9" fill="#3b3029"/><rect x="36" y="74" width="7" height="16" fill="#3b3029"/><rect x="60" y="74" width="7" height="16" fill="#3b3029"/>' : ''}`),
  bowl: () => svg(`<path d="M10 45 H90 C88 72 72 88 50 88 C28 88 12 72 10 45 Z" fill="#e9e1d2" stroke="#5b4636" stroke-width="5"/><path d="M68 10 L48 52" stroke="#a7743e" stroke-width="9" stroke-linecap="round"/><ellipse cx="50" cy="45" rx="40" ry="8" fill="#f2d9a2" stroke="#5b4636" stroke-width="4"/>`),
  pin: () => svg(`<rect x="18" y="38" width="64" height="24" rx="12" fill="#d6a36a" stroke="#5b4636" stroke-width="5"/><rect x="4" y="44" width="16" height="12" rx="5" fill="#a7743e" stroke="#5b4636" stroke-width="4"/><rect x="80" y="44" width="16" height="12" rx="5" fill="#a7743e" stroke="#5b4636" stroke-width="4"/><ellipse cx="50" cy="80" rx="38" ry="8" fill="#f2d9a2"/>`),
  cutter: () => svg(`<path d="M50 10 L61 38 L91 39 L67 57 L76 87 L50 70 L24 87 L33 57 L9 39 L39 38 Z" fill="none" stroke="#cfd6dc" stroke-width="8" stroke-linejoin="round"/><path d="M50 10 L61 38 L91 39 L67 57 L76 87 L50 70 L24 87 L33 57 L9 39 L39 38 Z" fill="none" stroke="#5b4636" stroke-width="3" stroke-linejoin="round"/>`),
  oven: () => svg(`<rect x="10" y="10" width="80" height="80" rx="8" fill="#3c3f44" stroke="#1d1f22" stroke-width="5"/><rect x="20" y="34" width="60" height="44" rx="5" fill="#ff9a3c"/><circle cx="30" cy="22" r="5" fill="#cfd6dc"/><circle cx="46" cy="22" r="5" fill="#cfd6dc"/><ellipse cx="38" cy="62" rx="10" ry="6" fill="#c98a3d"/><ellipse cx="62" cy="62" rx="10" ry="6" fill="#c98a3d"/>`),
  key: (label, w = 100) => svg(`<rect x="4" y="4" width="${w - 8}" height="92" rx="16" fill="#fff8ea" stroke="#5b4636" stroke-width="6"/><rect x="4" y="80" width="${w - 8}" height="16" rx="8" fill="#d9ccb6"/><text x="${w / 2}" y="62" text-anchor="middle" font-family="Avenir Next, Avenir, Arial" font-weight="800" font-size="${label.length > 1 ? 30 : 50}" fill="#5b4636">${label}</text>`, `0 0 ${w} 100`),
  hand: (motion = 'tap') => {
    const finger = '<path d="M42 92 C30 80 22 66 26 58 C30 52 36 56 40 62 L40 22 C40 14 52 14 52 22 L52 50 L56 46 C60 42 66 44 66 50 L70 48 C74 44 80 46 80 52 L84 52 C88 50 92 54 92 60 C92 76 84 88 74 92 Z" fill="#fff8ea" stroke="#5b4636" stroke-width="5" stroke-linejoin="round"/>';
    const marks = {
      tap: '<circle cx="46" cy="18" r="14" fill="none" stroke="#ffd36a" stroke-width="5"><animate attributeName="r" values="6;20;6" dur="1s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite"/></circle>',
      circle: '<circle cx="46" cy="40" r="30" fill="none" stroke="#ffd36a" stroke-width="5" stroke-dasharray="14 10"><animateTransform attributeName="transform" type="rotate" from="0 46 40" to="360 46 40" dur="1.4s" repeatCount="indefinite"/></circle>',
      updown: '<path d="M14 20 L14 80 M6 30 L14 18 L22 30 M6 70 L14 82 L22 70" fill="none" stroke="#ffd36a" stroke-width="5" stroke-linecap="round"/>',
      side: '<path d="M10 14 L82 14 M20 6 L8 14 L20 22 M72 6 L84 14 L72 22" fill="none" stroke="#ffd36a" stroke-width="5" stroke-linecap="round"/>',
      drag: '<path d="M10 14 L82 14 M20 6 L8 14 L20 22 M72 6 L84 14 L72 22" fill="none" stroke="#ffd36a" stroke-width="5" stroke-linecap="round"/>',
    };
    const move = motion === 'updown' ? '<animateTransform attributeName="transform" type="translate" values="0 -8;0 10;0 -8" dur="1s" repeatCount="indefinite"/>'
      : motion === 'side' || motion === 'drag' ? '<animateTransform attributeName="transform" type="translate" values="-12 0;12 0;-12 0" dur="1.2s" repeatCount="indefinite"/>'
        : motion === 'circle' ? '<animateTransform attributeName="transform" type="translate" values="0 -14;14 0;0 14;-14 0;0 -14" dur="1.4s" repeatCount="indefinite"/>' : '';
    return svg(`${marks[motion] || ''}<g>${move}${finger}</g>`);
  },
  clock: () => svg(`<circle cx="50" cy="50" r="40" fill="#fff8ea" stroke="#5b4636" stroke-width="6"/><path d="M50 22 L50 50 L68 60" stroke="#5b4636" stroke-width="7" stroke-linecap="round" fill="none"/>`),
  check: () => svg(`<circle cx="50" cy="50" r="44" fill="#6cc04a" stroke="#2f6a1c" stroke-width="6"/><path d="M28 52 L44 68 L74 34" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`),
  cross: () => svg(`<circle cx="50" cy="50" r="44" fill="#e0573a" stroke="#86210f" stroke-width="6"/><path d="M32 32 L68 68 M68 32 L32 68" stroke="#fff" stroke-width="12" stroke-linecap="round"/>`),
  drop: () => svg(`<path d="M50 8 C62 30 80 46 80 64 C80 82 66 94 50 94 C34 94 20 82 20 64 C20 46 38 30 50 8 Z" fill="#fbfbff" stroke="#8a9bb0" stroke-width="5"/><ellipse cx="38" cy="62" rx="7" ry="12" fill="#fff"/>`),
  pig: () => svg(`<ellipse cx="50" cy="56" rx="38" ry="30" fill="#f4a9b4" stroke="#8a4a52" stroke-width="5"/><ellipse cx="50" cy="62" rx="14" ry="10" fill="#e98e9c" stroke="#8a4a52" stroke-width="4"/><circle cx="45" cy="62" r="3" fill="#8a4a52"/><circle cx="55" cy="62" r="3" fill="#8a4a52"/><circle cx="36" cy="46" r="4" fill="#3b2a2a"/><circle cx="64" cy="46" r="4" fill="#3b2a2a"/><path d="M20 34 L26 16 L40 30 Z M80 34 L74 16 L60 30 Z" fill="#f4a9b4" stroke="#8a4a52" stroke-width="4" stroke-linejoin="round"/>`),
  flag: () => svg(`<path d="M24 8 L24 94" stroke="#5b4636" stroke-width="7" stroke-linecap="round"/><path d="M26 10 L84 24 L26 40 Z" fill="#e0573a" stroke="#86210f" stroke-width="4" stroke-linejoin="round"/>`),
};

export class Hud {
  constructor(parent = document.body) {
    if (!cssDone) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }
    this.el = document.createElement('div');
    this.el.className = 'mg';
    this.el.innerHTML = '<div class="mg-flash"></div><div class="mg-btns"></div>';
    parent.appendChild(this.el);
    this.flashEl = this.el.querySelector('.mg-flash');
    this.btnsEl = this.el.querySelector('.mg-btns');
    this._t = 0;
    this._timers = [];
    this.input = null;
  }

  _div(cls, html = '') { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; this.el.appendChild(d); return d; }

  // The steps of a game as pictograms across the top (baking: bowl, pin, cutter, oven).
  steps(icons) {
    if (this.stepsEl) this.stepsEl.remove();
    this.stepsEl = this._div('mg-top', icons.map((ic) => `<div class="mg-step">${ic}</div>`).join(''));
  }
  setStep(i) {
    if (!this.stepsEl) return;
    [...this.stepsEl.children].forEach((c, k) => { c.classList.toggle('on', k === i); c.classList.toggle('done', k < i); });
  }

  // A row of n icons, the first `have` filled (eggs found, sheep in).
  count(n, icon) {
    if (this.countEl) this.countEl.remove();
    this._countIcon = icon; this._countN = n;
    this.countEl = this._div('mg-count', Array.from({ length: n }, () => `<i>${icon(false)}</i>`).join(''));
    this._have = 0;
  }
  setCount(have) {
    if (!this.countEl || have === this._have) return;
    [...this.countEl.children].forEach((c, k) => {
      const on = k < have;
      if (on !== c.classList.contains('on')) { c.classList.toggle('on', on); c.innerHTML = this._countIcon(on); }
    });
    this._have = have;
  }

  // The time left as a sun that goes round (k = 1 full .. 0 out).
  timer(k) {
    if (k == null) { if (this.timerEl) { this.timerEl.remove(); this.timerEl = null; } return; }
    if (!this.timerEl) {
      this.timerEl = this._div('mg-timer', svg(`<circle cx="50" cy="50" r="44" fill="rgba(40,26,14,.45)"/><circle class="arc" cx="50" cy="50" r="38" fill="none" stroke="#ffc21a" stroke-width="12" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="238.8" stroke-dashoffset="0"/><circle cx="50" cy="50" r="18" fill="#ffe27a" stroke="#e8890c" stroke-width="4"/>`));
      this._arc = this.timerEl.querySelector('.arc');
    }
    k = clamp(k, 0, 1);
    this._arc.setAttribute('stroke-dashoffset', String(238.8 * (1 - k)));
    this._arc.setAttribute('stroke', k < 0.25 ? '#ff6a3c' : '#ffc21a');
    this.timerEl.classList.toggle('low', k < 0.2 && k > 0);
  }

  // Something to see where it happened: html (a word or an ICON) at screen pixels.
  pop(html, x, y, cls = '') {
    const d = this._div('mg-pop ' + cls, html);
    d.style.left = x + 'px'; d.style.top = y + 'px';
    setTimeout(() => d.remove(), 1150);
  }
  // pop at a world position
  popAt(html, pos, camera, cls = '') {
    const v = pos.clone().project(camera);
    this.pop(html, (v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, cls);
  }

  flash(kind = 'good') {
    this.flashEl.className = 'mg-flash ' + kind;
    clearTimeout(this._ft); this._ft = setTimeout(() => { this.flashEl.className = 'mg-flash'; }, 220);
  }

  // How to play, shown as keys and a hand: keys = SVGs for the keyboard, hand = motion for touch/mouse.
  hint(keys, hand) {
    if (!this.hintEl) this.hintEl = this._div('mg-hint');
    this.hintEl.innerHTML = (keys ? keys.join('') : '') + (keys && hand ? '<span class="or"></span>' : '') + (hand ? ICON.hand(hand) : '');
    this.hintEl.classList.add('on');
  }
  hideHint() { if (this.hintEl) this.hintEl.classList.remove('on'); }

  // A round button for fingers (shown on touch screens, and clickable with the mouse).
  // rect: { left|right, bottom|top, size } in px or %. input.button(id, down) gets the presses.
  button(id, icon, rect) {
    const b = document.createElement('div');
    b.className = 'mg-btn';
    b.innerHTML = icon;
    const sz = rect.size || 140;
    b.style.width = b.style.height = typeof sz === 'number' ? sz + 'px' : sz;
    for (const k of ['left', 'right', 'top', 'bottom']) if (rect[k] != null) b.style[k] = typeof rect[k] === 'number' ? rect[k] + 'px' : rect[k];
    const set = (d) => (e) => { e.preventDefault(); e.stopPropagation(); b.classList.toggle('down', d); if (this.input) this.input.button(id, d); if (this.onButton) this.onButton(id, d); };
    b.addEventListener('pointerdown', set(true));
    b.addEventListener('pointerup', set(false));
    b.addEventListener('pointercancel', set(false));
    b.addEventListener('pointerleave', set(false));
    this.btnsEl.appendChild(b);
    return b;
  }
  clearButtons() { this.btnsEl.innerHTML = ''; }

  // The way out, the same in every minigame: a cross in the top left corner (index.js leave()).
  // It is not one of the game's buttons: clearButtons() leaves it, and it acts when the finger lifts.
  closeButton(fn) {
    if (this.closeEl) this.closeEl.remove();
    const b = document.createElement('div');
    b.className = 'mg-btn mg-close';
    b.innerHTML = svg('<path d="M26 26 L74 74 M74 26 L26 74" stroke="#fff8ea" stroke-width="14" stroke-linecap="round"/>');
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    b.addEventListener('pointerdown', (e) => { stop(e); b.classList.add('down'); });
    b.addEventListener('pointerup', (e) => { stop(e); if (!b.classList.contains('down')) return; b.classList.remove('down'); fn(); });
    for (const n of ['pointerleave', 'pointercancel']) b.addEventListener(n, () => b.classList.remove('down'));
    this.el.appendChild(b);
    this.closeEl = b;
    return b;
  }
  hideClose() { if (this.closeEl) { this.closeEl.remove(); this.closeEl = null; } }

  // The end: 0..3 stars fly in one after the other; resolves when shown.
  result(stars, sfx) {
    return new Promise((res) => {
      this.hideHint();
      const r = this._div('mg-result', [0, 1, 2].map((i) => ICON.star(i < stars)).join(''));
      requestAnimationFrame(() => r.classList.add('on'));
      const els = [...r.querySelectorAll('svg')];
      els.forEach((e, i) => setTimeout(() => { e.classList.add('in'); if (sfx) { if (i < stars) sfx.star(i); else sfx.thump(); } }, 450 + i * 420));
      setTimeout(res, 450 + 3 * 420 + 1400);
    });
  }

  dispose() { this.el.remove(); }
}

// ------------------------------------------------------------------ sound

// A small synthesiser for the games' feedback, no files. Starts on the first
// key or touch (browsers keep audio closed until then).
export class Sfx {
  constructor(sound = null) {
    this.sound = sound;   // the game's sound.js bridge, for its files (star_pickup)
    this.ctx = null;
    this.muted = false;
    const unlock = () => { this._ensure(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); };
    this._unlock = unlock;
    addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  }
  _ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.out = this.ctx.createGain(); this.out.gain.value = 0.5; this.out.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return this.ctx;
  }
  _env(g, t, a, peak, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  tone(f, dur = 0.15, type = 'sine', gain = 0.3, when = 0, f2 = null) {
    const c = this._ensure(); if (!c || this.muted) return;
    const t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this._env(g, t, 0.008, gain, dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  hiss(dur = 0.2, f = 2000, q = 1, gain = 0.2, when = 0, f2 = null) {
    const c = this._ensure(); if (!c || this.muted) return;
    const t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f, t); bp.Q.value = q;
    if (f2) bp.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); this._env(g, t, 0.01, gain, dur);
    s.connect(bp); bp.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  pop() { this.tone(520, 0.09, 'sine', 0.25, 0, 900); }
  tick() { this.tone(1400, 0.04, 'square', 0.06); }
  good() { this.tone(660, 0.12, 'triangle', 0.25); this.tone(990, 0.18, 'triangle', 0.22, 0.08); }
  great() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, i * 0.07)); }
  bad() { this.tone(180, 0.22, 'sawtooth', 0.12, 0, 120); }
  thump() { this.tone(120, 0.18, 'sine', 0.4, 0, 60); }
  star(i = 0) { const f = [784, 988, 1319][i] || 1319; this.tone(f, 0.5, 'triangle', 0.25); this.tone(f * 2, 0.4, 'sine', 0.1, 0.02); this.hiss(0.3, 6000, 2, 0.05); }
  swish() { this.hiss(0.18, 900, 0.8, 0.15, 0, 2600); }
  rustle() { this.hiss(0.25, 3000, 0.6, 0.12); this.hiss(0.15, 1800, 0.6, 0.08, 0.08); }
  squirt() { this.hiss(0.14, 4200, 3, 0.12, 0, 2500); }
  ding() { this.tone(1568, 0.8, 'sine', 0.22); this.tone(2093, 0.6, 'sine', 0.1, 0.01); }
  // animal voices: crude on purpose, short and friendly
  moo() { const c = this._ensure(); if (!c || this.muted) return; const t = c.currentTime; const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(118, t + 0.9); lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(900, t + 0.3); lp.frequency.linearRampToValueAtTime(350, t + 0.9);
    this._env(g, t, 0.15, 0.25, 1.0); o.connect(lp); lp.connect(g); g.connect(this.out); o.start(t); o.stop(t + 1.1); }
  baa() { const c = this._ensure(); if (!c || this.muted) return; const t = c.currentTime; const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), bp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = 310; lfo.frequency.value = 22; lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.4;
    this._env(g, t, 0.04, 0.22, 0.55); o.connect(bp); bp.connect(g); g.connect(this.out); o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6); }
  oink() { this.tone(260, 0.12, 'sawtooth', 0.12, 0, 180); this.hiss(0.12, 700, 2, 0.12); this.tone(240, 0.1, 'sawtooth', 0.1, 0.16, 170); this.hiss(0.1, 650, 2, 0.1, 0.16); }
  cluck() { [0, 0.11, 0.2].forEach((w, i) => this.tone(700 + i * 90, 0.06, 'square', 0.06, w, 500)); }
  woof() { this.tone(330, 0.12, 'sawtooth', 0.15, 0, 180); this.hiss(0.1, 900, 1.5, 0.1); }
  // a running loop: engine({ rate }) -> { set(rate), stop() }
  engine() {
    const c = this._ensure(); if (!c) return { set() {}, stop() {} };
    const o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 42; o2.frequency.value = 21; lp.type = 'lowpass'; lp.frequency.value = 320;
    g.gain.value = this.muted ? 0 : 0.08; o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.out); o.start(); o2.start();
    return { set: (r) => { o.frequency.value = 38 + r * 20; o2.frequency.value = 19 + r * 10; lp.frequency.value = 260 + r * 260; }, stop: () => { try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.1); o.stop(c.currentTime + 0.4); o2.stop(c.currentTime + 0.4); } catch { /* ok */ } } };
  }
  dispose() { removeEventListener('pointerdown', this._unlock); removeEventListener('keydown', this._unlock); }
}

// ------------------------------------------------------------------ assets

let loader = null;
const gltfCache = new Map();
export function gltf(url) {
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  if (!gltfCache.has(url)) gltfCache.set(url, loader.loadAsync(url));
  return gltfCache.get(url);
}

const texCache = new Map();
// A Poly Haven texture set from /assets/tex (name_diff/nor/rough.webp) as a standard material.
// repeat: a number or [x, y].
export function pbr(name, repeat = 1, opts = {}) {
  const tl = new THREE.TextureLoader();
  const get = (suffix, srgb) => {
    const key = `${name}_${suffix}`;
    if (!texCache.has(key)) {
      const t = tl.load(`${opts.base || '/assets/tex/'}${key}.webp`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      texCache.set(key, t);
    }
    const t = texCache.get(key).clone(); if (Array.isArray(repeat)) t.repeat.set(repeat[0], repeat[1]); else t.repeat.set(repeat, repeat); t.needsUpdate = true; return t;
  };
  const m = new THREE.MeshStandardMaterial({ map: get('diff', true), roughness: 1, color: opts.color || 0xffffff });
  if (!opts.noNormal) { m.normalMap = get('nor', false); m.normalScale = new THREE.Vector2(opts.normal ?? 1, opts.normal ?? 1); }
  if (!opts.noRough) m.roughnessMap = get('rough', false);
  return m;
}

let animalIndex = null;
async function animalsJson() {
  if (!animalIndex) animalIndex = fetch('/assets/animals/animals.json').then((r) => r.json());
  return animalIndex;
}

// A figure with an AnimationMixer and cross-fading play(). The model faces +Z.
export class Figure {
  constructor(root, model, clips) {
    this.root = root; this.model = model;
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    for (const c of clips) this.actions[c.name] = this.mixer.clipAction(c);
    this.current = null;
  }
  has(name) { return !!this.actions[name]; }
  play(name, { fade = 0.25, speed = 1, once = false, restart = false } = {}) {
    const a = this.actions[name];
    if (!a) return null;
    a.timeScale = speed;
    if (this.current === a && !restart) return a;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once;
    a.enabled = true;
    a.setEffectiveWeight(1);
    if (this.current && this.current !== a) a.crossFadeFrom(this.current, fade, false);
    a.play();
    this.current = a; this.currentName = name;
    return a;
  }
  speed(s) { if (this.current) this.current.timeScale = s; }
  update(dt) { this.mixer.update(dt); }
}

// One of the farm's animals (web/public/assets/animals, tools/figures/pack_animals.py),
// scaled to its height in animals.json and standing on y = 0, facing +Z.
export async function loadAnimal(id) {
  const [idx, g] = await Promise.all([animalsJson(), gltf(`/assets/animals/${id}.glb`)]);
  const info = idx[id] || { height: 1 };
  const model = cloneSkinned(g.scene);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.material) { o.material = o.material.clone(); o.material.roughness = Math.max(0.65, o.material.roughness ?? 1); o.material.metalness = 0; } } });
  const root = new THREE.Group(); root.name = 'animal_' + id;
  const inner = new THREE.Group(); inner.add(model); root.add(inner);
  const f = new Figure(root, model, g.animations);
  f.play('idle', { fade: 0 }); f.update(0);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const h = box.max.y - box.min.y || 1;
  const s = info.height / h;
  inner.scale.setScalar(s);
  inner.position.y = -box.min.y * s;
  f.id = id; f.info = info; f.length = (box.max.z - box.min.z) * s; f.width = (box.max.x - box.min.x) * s;
  return f;
}

// One of the game's dinosaurs (assets/raptor.glb, trex.glb, trike.glb) as a figure for a minigame's
// scene: nothing of the game's own hunting in it, only the model and its clips (idle, walk, run,
// attack, jump), standing on y = 0 and facing +Z. Larmet på Kastellet uses the raptor.
export async function loadDino(id = 'raptor') {
  const g = await gltf(`/assets/${id}.glb`);
  const model = cloneSkinned(g.scene);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  const root = new THREE.Group(); root.name = 'dino_' + id;
  root.add(model);
  // the clips by their plain names (the file may call them Raptor_Run and so on)
  const clips = g.animations.map((a) => { const c = a.clone(); c.name = a.name.toLowerCase().replace(/^.*[_|]/, ''); return c; });
  const f = new Figure(root, model, clips);
  f.play(f.has('idle') ? 'idle' : clips[0] && clips[0].name, { fade: 0 }); f.update(0);
  return f;
}

// The heroine without the pistol (no weapons from Skeppsholmen on), with the
// game's clips: idle walk jog sprint pickup roll dance crouch_idle crouch_walk hit.
// kind 'girl' | 'boy': the 15-year-olds (hero_girl15.glb), the grown-ups when those are missing.
export async function loadHeroine(kind = 'girl') {
  let g, c;
  try { [g, c] = await Promise.all([gltf(`/assets/hero_${kind}15.glb`), gltf(`/assets/anims/hero_${kind}15_clips.glb`)]); }
  catch { [g, c] = await Promise.all([gltf(`/assets/hero_${kind}.glb`), gltf(`/assets/anims/hero_${kind}_clips.glb`)]); }
  const model = cloneSkinned(g.scene);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => m && /pistol/i.test(m.name || ''))) o.visible = false;
  });
  const muzzle = model.getObjectByName('Muzzle'); if (muzzle) muzzle.visible = false;
  const root = new THREE.Group(); root.name = 'heroine'; root.add(model);
  const keep = new Set(['idle', 'walk', 'jog', 'sprint', 'pickup', 'roll', 'dance', 'crouch_idle', 'crouch_walk', 'hit']);
  const f = new Figure(root, model, c.animations.filter((a) => keep.has(a.name)));
  f.play('idle', { fade: 0 });
  return f;
}

// ------------------------------------------------------------------ small things

// Bits that fly and fall (flour, hay, mud, milk): one InstancedMesh, spawn(), update(dt).
export class Bits {
  constructor(parent, { n = 200, size = 0.03, color = 0xffffff, gravity = -6, drag = 1.5, life = 1.0, geo = null, mat = null } = {}) {
    this.mesh = new THREE.InstancedMesh(geo || new THREE.IcosahedronGeometry(size, 0), mat || new THREE.MeshStandardMaterial({ color, roughness: 0.9 }), n);
    this.mesh.castShadow = false; this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.n = n; this.g = gravity; this.drag = drag; this.life = life;
    this.p = []; this.i = 0;
    for (let k = 0; k < n; k++) this.p.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 1e9, life: 1, s: 1, spin: new THREE.Euler() });
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
    parent.add(this.mesh);
    this.update(0);
  }
  spawn(pos, vel, { life = this.life, s = 1 } = {}) {
    const q = this.p[this.i]; this.i = (this.i + 1) % this.n;
    q.pos.copy(pos); q.vel.copy(vel); q.t = 0; q.life = life * (0.7 + Math.random() * 0.6); q.s = s;
    q.spin.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  }
  burst(pos, n, speed = 2, up = 2, opts = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * speed;
      this.spawn(pos, new THREE.Vector3(Math.cos(a) * r, up * (0.5 + Math.random()), Math.sin(a) * r), opts);
    }
  }
  update(dt) {
    for (let k = 0; k < this.n; k++) {
      const q = this.p[k];
      q.t += dt;
      const alive = q.t < q.life;
      if (alive) {
        q.vel.y += this.g * dt; q.vel.multiplyScalar(Math.exp(-this.drag * dt)); q.pos.addScaledVector(q.vel, dt);
        if (q.pos.y < 0.005 && this.floor !== false) { q.pos.y = 0.005; q.vel.set(0, 0, 0); }
        q.spin.x += dt * 3; q.spin.y += dt * 2;
      }
      const s = alive ? q.s * (1 - Math.pow(q.t / q.life, 3)) : 0;
      this._q.setFromEuler(q.spin); this._s.setScalar(s);
      this._m.compose(q.pos, this._q, this._s);
      this.mesh.setMatrixAt(k, this._m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Soft round puffs (steam, dust, splashes) as points that grow and fade:
// spawn(pos, vel, { s }), burst(pos, n, speed, up), update(dt). Positions are in the parent's space.
export class Puffs {
  constructor(parent, { n = 120, size = 0.1, color = 0xffffff, opacity = 0.5, rise = 0.3, drag = 1.2, life = 1.5, gravity = 0 } = {}) {
    this.n = n; this.life = life; this.drag = drag; this.rise = rise; this.g = gravity;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.sz = new Float32Array(n); this.al = new Float32Array(n);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uScale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; varying float vA; uniform float uScale;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uScale / max(0.05, -mv.z); vA = alpha; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); a *= a; if (a * vA < 0.003) discard; gl_FragColor = vec4(uColor, a * vA * uOpacity); }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.p = Array.from({ length: n }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 1e9, life: 1, s: 1 }));
    this.i = 0; this.size = size;
    parent.add(this.points);
  }
  spawn(pos, vel = new THREE.Vector3(), { s = 1, life = this.life } = {}) {
    const q = this.p[this.i]; this.i = (this.i + 1) % this.n;
    q.pos.copy(pos); q.vel.copy(vel); q.t = 0; q.life = life * (0.75 + Math.random() * 0.5); q.s = s;
  }
  burst(pos, n, speed = 1, up = 0.5, opts = {}) {
    for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, r = Math.random() * speed; this.spawn(pos, new THREE.Vector3(Math.cos(a) * r, up * (0.5 + Math.random()), Math.sin(a) * r), opts); }
  }
  update(dt) {
    this.mat.uniforms.uScale.value = (typeof innerHeight === 'number' ? innerHeight : 720) * 0.9;
    for (let k = 0; k < this.n; k++) {
      const q = this.p[k];
      q.t += dt;
      const u = q.t / q.life;
      if (u < 1) {
        q.vel.y += (this.rise + this.g) * dt; q.vel.multiplyScalar(Math.exp(-this.drag * dt)); q.pos.addScaledVector(q.vel, dt);
        if (this.g < 0 && q.pos.y < 0.01) { q.pos.y = 0.01; q.vel.set(0, 0, 0); }
      }
      this.pos[k * 3] = q.pos.x; this.pos[k * 3 + 1] = q.pos.y; this.pos[k * 3 + 2] = q.pos.z;
      this.sz[k] = u < 1 ? this.size * q.s * (0.4 + u) : 0;
      this.al[k] = u < 1 ? Math.min(1, u * 6) * (1 - u) : 0;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
  }
}

// A canvas texture to paint on (dough, furrows).
export function paintTexture(w = 512, h = 512, fill = '#000') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { canvas: c, g, tex: t };
}

// World position -> screen pixels.
export function toScreen(pos, camera) {
  const v = pos.clone().project(camera);
  return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, behind: v.z > 1 };
}

// Ray from the pointer (NDC) onto the horizontal plane y = h (world).
const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane();
export function pointerOnPlane(ndcX, ndcY, camera, h = 0, out = new THREE.Vector3()) {
  _ray.setFromCamera({ x: ndcX, y: ndcY }, camera);
  _plane.set(new THREE.Vector3(0, 1, 0), -h);
  return _ray.ray.intersectPlane(_plane, out);
}

// Where the player wants to go, in the set's (group's) frame: arrows/WASD
// as the screen sees them (the camera's yaw), or the pointer held on the floor
// (go there). Returns { x, z, k } (k 0..1 how much), or null for nothing.
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export function steer(inp, camera, group, from, floorY = 0) {
  if (inp.x || inp.y) {
    camera.getWorldDirection(_v); _v.y = 0; _v.normalize();          // screen up on the floor
    _w.set(-_v.z, 0, _v.x);                                           // screen right
    const d = new THREE.Vector3().addScaledVector(_v, inp.y).addScaledVector(_w, inp.x);
    const q = group.getWorldQuaternion(new THREE.Quaternion()).invert();
    d.applyQuaternion(q); d.y = 0;
    const l = d.length() || 1;
    return { x: d.x / l, z: d.z / l, k: 1 };
  }
  if (inp.pointer.down) {
    const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, camera, group.position.y + floorY);
    if (!p) return null;
    const l = group.worldToLocal(p.clone());
    const dx = l.x - from.x, dz = l.z - from.z, d = Math.hypot(dx, dz);
    if (d < 0.15) return null;
    return { x: dx / d, z: dz / d, k: clamp(d / 0.8, 0.35, 1), target: l };
  }
  return null;
}

// Hay: a straw texture (canvas) and a material that uses it as colour and bump.
let hayMat = null;
export function hayMaterial() {
  if (hayMat) return hayMat;
  const { g, tex } = paintTexture(512, 512, '#b8903e');
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, a = Math.random() * Math.PI, l = 10 + Math.random() * 40;
    const c = ['#e9c86a', '#d9b04c', '#c79a3a', '#f3dc8c', '#a97e2e', '#8a6424'][Math.floor(Math.random() * 6)];
    g.strokeStyle = c; g.lineWidth = 1 + Math.random() * 2.2; g.globalAlpha = 0.7 + Math.random() * 0.3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.globalAlpha = 1;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.userData.shared = true;
  hayMat = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2.5, roughness: 0.95 });
  hayMat.userData.shared = true;
  return hayMat;
}

// Loose straws over an area: one InstancedMesh of thin sticks lying about.
export function strawCarpet(parent, n, area, { y = 0.005, len = 0.22, onto = null } = {}) {
  const geo = new THREE.BoxGeometry(0.008, 0.004, len);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const m = new THREE.InstancedMesh(geo, mat, n);
  const cols = ['#e9c86a', '#d9b04c', '#c79a3a', '#f3dc8c', '#b8903e'].map((c) => new THREE.Color(c));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = onto ? onto(i) : { x: area.x0 + Math.random() * (area.x1 - area.x0), y, z: area.z0 + Math.random() * (area.z1 - area.z0) };
    P.set(p.x, p.y ?? y, p.z);
    E.set((Math.random() - 0.5) * (p.tilt ?? 0.3), Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.3);
    Q.setFromEuler(E); S.set(1, 1, 0.5 + Math.random());
    M.compose(P, Q, S); m.setMatrixAt(i, M); m.setColorAt(i, cols[i % cols.length]);
  }
  m.receiveShadow = true; m.castShadow = false;
  parent.add(m);
  return m;
}

export function disposeTree(o) {
  o.traverse((c) => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => { if (m.userData && m.userData.shared) return; for (const k in m) if (m[k] && m[k].isTexture && !m[k].userData.shared) m[k].dispose(); m.dispose(); });
  });
}
