// Talking to someone, as in Skyrim (docs/sidouppdrag.md): the person turns to
// her, the camera glides in over her shoulder with the person in the picture,
// the world goes dim at the edges under a dark bar, and the lines come in a
// dialogue box at the bottom (the speaker's name on its edge), read aloud in
// the person's own voice (voices.js) with the words coming as it reads, and
// two or three answers as buttons (the keys 1 2 3, the arrows and Enter, E or
// Space, the mouse, a finger). A key, a click or a tap shows the whole line;
// the next goes on (and stops the voice).
//
//   const T = new Talk({ camera, nav, sound, log, voices, heroName });
//   T.begin(npc, hero)                 // the camera starts gliding, the screen dims
//   await T.say('Hej!')                // a line from the person; a key, a click or a tap goes on
//   await T.say('Tack!', { who: 'hero' })   // a line of hers (the camera turns to her face a little)
//   const i = await T.ask('Vill du hjälpa mig?', ['Ja, klart!', 'Inte nu.'])   // -> 0 or 1
//   T.end()                            // the camera hands back to the game's
//   T.frame(dt)                        // every frame while T.on: the camera and her pose
//   T.next() / T.choose(i)             // what the keys, the mouse and the tests do
//
// Lines: at most about 90 characters (two lines on an iPad), for a
// nine-year-old: short sentences, warm people, a little humour.

import * as THREE from 'three';
import { clamp, damp, headingOf, wrap, yawOfHeading } from '../util.js';
import { versioned } from '../versions.js';

const DEG = Math.PI / 180;
export const TALK = {
  BACK: 1.25, SIDE: 0.55, UP: 0.12,   // m: the camera behind her shoulder (her right), above her eyes
  FOV: 42, GLIDE: 3.2,                // the lens, and how fast the camera eases in (1/s)
  CHARS: 40,                          // characters a second as a line comes without a voice (with one: as it reads)
  AUTO_REST: 1.0,                     // s after a line before it goes on by itself (auto)
  GAP: 1.4,                           // m between them while they talk
};

// The box at the bottom (Kim 2026-11-22: "även en textruta"): a classic
// dialogue box in the titles' materials (announce.js): dark walnut with a
// thin sandstone rim, the speaker's name on a sandstone plate in Orbitron
// over its top edge, the line large in Avenir, the answers as sandstone
// buttons in Rajdhani. The words come one at a time as the voice reads.
const CSS = `
@font-face { font-family: 'DinoTitle'; src: url('${versioned('/assets/fonts/Orbitron.ttf')}') format('truetype'); font-weight: 400 900; font-display: block; }
@font-face { font-family: 'DinoTitleSmall'; src: url('${versioned('/assets/fonts/Rajdhani-Bold.woff2')}') format('woff2'); font-weight: 700; font-display: block; }
.talk { position: fixed; inset: 0; z-index: 18; pointer-events: none; font-family: "Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", Arial, sans-serif; color: #fff6e4; user-select: none; -webkit-user-select: none; }
.talk .dim { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 42%, rgba(10,8,6,0) 40%, rgba(10,8,6,.5) 100%); opacity: 0; transition: opacity .7s; }
.talk .bar { position: absolute; left: 0; right: 0; top: 0; height: 9vh; background: #0b0907; transform: translateY(-100%); transition: transform .7s cubic-bezier(.2,.8,.2,1); }
.talk.on .dim { opacity: 1; }
.talk.on .bar { transform: none; }
.talk .box { position: absolute; left: 50%; bottom: max(3.2vh, calc(env(safe-area-inset-bottom) + 12px)); width: min(94vw, 1000px); box-sizing: border-box;
  transform: translate(-50%, 18px); opacity: 0; transition: opacity .3s, transform .4s cubic-bezier(.2,.8,.2,1);
  padding: clamp(26px, 3.4vh, 34px) clamp(20px, 3vw, 36px) clamp(16px, 2.4vh, 22px); border-radius: 16px; text-align: left;
  background: linear-gradient(180deg, rgba(46,33,21,.94) 0%, rgba(27,19,12,.95) 100%);
  border: 2px solid rgba(233,212,170,.62);
  box-shadow: 0 0 0 4px rgba(18,12,6,.55), inset 0 1px 0 rgba(255,240,210,.12), inset 0 0 26px rgba(0,0,0,.35), 0 18px 44px rgba(0,0,0,.5); }
.talk.on .box { opacity: 1; transform: translate(-50%, 0); }
.talk .who { position: absolute; top: 0; left: clamp(18px, 2.6vw, 30px); transform: translateY(-58%); padding: 7px 18px 6px; border-radius: 9px;
  font: 900 clamp(14px, 1.8vw, 20px)/1 'DinoTitle', 'Arial Black', sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #2b1d10; white-space: nowrap;
  background-color: #e8d4ad; background-image: url('${versioned('/assets/city/tex/stone_detail.webp')}'), linear-gradient(180deg, #fff7e4 0%, #f2dfb8 46%, #d9bb8c 54%, #efdcb6 100%);
  background-size: 240px 240px, 100% 100%; background-blend-mode: multiply;
  box-shadow: 0 0 0 2px rgba(36,25,14,.9), 0 3px 0 rgba(36,25,14,.95), 0 8px 16px rgba(0,0,0,.45); }
.talk .who:empty { display: none; }
.talk .who.hero { background-image: linear-gradient(180deg, #fff2c9 0%, #ffd36a 100%); }
.talk .line { font-size: clamp(22px, 3.1vw, 34px); line-height: 1.3; font-weight: 600; min-height: 2.6em; text-shadow: 0 1px 2px rgba(0,0,0,.5); }
.talk .line .w { opacity: 0; transition: opacity .12s; }
.talk .line .w.in { opacity: 1; }
.talk .choices { display: flex; flex-wrap: wrap; gap: 12px 14px; margin-top: 14px; }
.talk .choices:empty { display: none; }
.talk .choice { pointer-events: auto; display: flex; align-items: center; gap: 12px; padding: 10px 22px 10px 10px; border-radius: 12px; cursor: pointer;
  font: 700 clamp(20px, 2.5vw, 27px)/1.1 'DinoTitleSmall', 'Arial Narrow', sans-serif; letter-spacing: .02em; color: #2b1d10;
  background: linear-gradient(180deg, #fbf0d6 0%, #e6cfa3 55%, #d4b787 100%); border: 0;
  box-shadow: 0 0 0 2px rgba(36,25,14,.9), 0 4px 0 rgba(36,25,14,.95), 0 8px 18px rgba(0,0,0,.4);
  touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform .1s, box-shadow .15s; }
.talk .choice .k { width: 34px; height: 34px; border-radius: 8px; background: #2b1d10; color: #ffd36a; display: grid; place-items: center; font: 900 18px 'DinoTitle', 'Arial Black', sans-serif; flex: none; }
.talk .choice.sel { transform: translateY(-2px) scale(1.04); box-shadow: 0 0 0 3px #ffd36a, 0 0 0 5px rgba(36,25,14,.9), 0 6px 0 rgba(36,25,14,.95), 0 10px 22px rgba(0,0,0,.45); }
.talk .choice:active { transform: translateY(2px); }
.talk .more { position: absolute; right: 18px; bottom: 10px; font-size: 22px; color: #ffd36a; opacity: 0; animation: talkbob 1s ease-in-out infinite; }
.talk .more.on { opacity: .95; }
@keyframes talkbob { 50% { transform: translateY(5px); } }
html.touch .talk .choice .k { display: none; }
html.touch .talk .choice { padding: 16px 28px; }
@media (max-width: 700px) { .talk .box { padding-top: 26px; } .talk .line { font-size: 21px; } }
`;
let cssDone = false;

export class Talk {
  // voices: voices.js (the lines read aloud); heroName(): the profile's name for {namn} in a line;
  // auto: every line goes on by itself after it has been said (the farm under automation)
  constructor({ camera, nav = null, sound = null, log = null, parent = document.body, voices = null, heroName = null, auto = false } = {}) {
    this.camera = camera; this.nav = nav; this.sound = sound; this.log = log || (() => {});
    this.voices = voices; this.heroName = heroName || (() => ''); this.auto = auto;
    if (!cssDone) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssDone = true; }
    this.el = document.createElement('div');
    this.el.className = 'talk';
    this.el.innerHTML = '<div class="dim"></div><div class="bar"></div><div class="box"><div class="who"></div><div class="line"></div><div class="choices"></div><span class="more">▼</span></div>';
    this.el.hidden = true;
    parent.appendChild(this.el);
    this.whoEl = this.el.querySelector('.who'); this.lineEl = this.el.querySelector('.line');
    this.chEl = this.el.querySelector('.choices'); this.moreEl = this.el.querySelector('.more');
    this.on = false; this.npc = null; this.hero = null;
    this.wait = null;          // { resolve, choices: [..] | null, sel }
    this.typed = 0; this.text = ''; this.full = true;
    this.cam = { p: new THREE.Vector3(), t: new THREE.Vector3(), ready: false };
    this.focus = 'npc';
    this.history = [];         // what was said (the tests read it)
    this._key = (e) => this._onKey(e);
    addEventListener('keydown', this._key, true);
    this._screen = (e) => { if (this.on && this.wait && !(e.target.closest && e.target.closest('.choice'))) { e.preventDefault(); this.next(); } };
    addEventListener('pointerdown', this._screen, true);
  }

  // --------------------------------------------------------------- the scene
  begin(npc, hero) {
    this.npc = npc; this.hero = hero; this.on = true; this.focus = 'npc'; this._pick = null;
    this.el.hidden = false;
    requestAnimationFrame(() => this.el.classList.add('on'));
    this.cam.p.copy(this.camera.position);
    this.camera.getWorldDirection(_v); this.cam.t.copy(this.camera.position).addScaledVector(_v, 6);
    this.fov0 = this.camera.fov;
    this.history = [];
    // they turn to each other
    npc.face(hero.pos.x, hero.pos.z); npc.look = hero; npc.calling = false;
    this.heroWant = headingOf(npc.pos.x - hero.pos.x, npc.pos.z - hero.pos.z);
    this.log({ type: 'side', name: 'talk_begin', who: npc.name });
  }

  end() {
    if (!this.on) return;
    this.on = false;
    this.el.classList.remove('on');
    setTimeout(() => { if (!this.on) this.el.hidden = true; }, 700);
    if (this.camera.fov !== this.fov0 && this.fov0) { this.camera.fov = this.fov0; this.camera.updateProjectionMatrix(); }
    if (this.npc) { this.npc.look = null; this.npc.pose(this.npc.restPose || 'idle'); }
    if (this.hero && this.hero.unscript) this.hero.unscript();
    if (this.voices) this.voices.stop();
    if (this.wait) { const w = this.wait; this.wait = null; w.resolve(w.choices ? 0 : undefined); }
    this.chEl.innerHTML = ''; this.lineEl.textContent = ''; this.whoEl.textContent = ''; this.wordEls = [];
    this.log({ type: 'side', name: 'talk_end', who: this.npc && this.npc.name });
    this.npc = null;
  }

  // --------------------------------------------------------------- the lines
  say(text, { who = 'npc', anim = null } = {}) { return this._line(text, null, who, anim); }
  ask(text, choices, { who = 'npc', anim = null } = {}) { return this._line(text, choices, who, anim); }

  _line(text, choices, who, anim) {
    return new Promise((resolve) => {
      if (!this.on) { resolve(choices ? 0 : undefined); return; }
      const npc = this.npc;
      this.focus = who;
      this.whoEl.textContent = who === 'hero' ? 'Du' : (npc ? npc.name : '');
      this.whoEl.classList.toggle('hero', who === 'hero');
      // {namn}: the player's name on the screen (the voice says the line without it)
      const raw = text, name = (this.heroName() || '').trim();
      text = raw.replace(/\s*,?\s*\{namn\}/g, (m) => (name ? m.replace('{namn}', name) : '')).replace(/\{namn\}/g, name);
      this.text = text; this.typed = 0; this.full = false;
      this.rate = TALK.CHARS; this.spoken = null;
      this.lineEl.innerHTML = '';
      this.chEl.innerHTML = '';
      this.moreEl.classList.remove('on');
      this.wait = { resolve, choices, sel: 0, t: 0 };
      this.history.push({ who: who === 'hero' ? 'hero' : npc && npc.name, text, choices: choices || null });
      if (npc) {
        // a pose to stand in while talking (talk, idle, fold, crouch), or a gesture once over the talking
        const POSES = ['talk', 'idle', 'fold', 'crouch', 'carry'];
        if (who === 'npc') {
          npc.pose(anim && POSES.includes(anim) ? anim : 'talk');
          if (anim && !POSES.includes(anim) && npc.act[anim]) npc.gesture(anim);
        } else npc.pose(npc.restPose === 'crouch' ? 'idle' : npc.restPose || 'idle');
      }
      this.heroTalk = who === 'hero';
      this._words();
      this._paint();
      // the voice: the words come as it reads (about 90 % of its length), the click when there is none
      const speaker = who === 'hero' ? null : npc && npc.name;    // her own lines are read, not spoken
      const w = this.wait;
      if (this.voices && speaker) {
        this.voices.say(speaker, raw, text).then((h) => {
          if (this.wait !== w) return;
          if (h && h.dur > 0.3) { this.spoken = h; this.rate = Math.max(8, text.length / (h.dur * 0.9)); w.say = h.dur; }
          else if (this.sound) this.sound.play('ui_select', null, { gain: 0.35 });
        });
      } else if (this.sound) this.sound.play('ui_select', null, { gain: 0.35 });
    });
  }

  // the line as words, each shown once the reading has reached its first letter
  _words() {
    this.lineEl.innerHTML = '';
    this.wordEls = [];
    const re = /\S+\s*/g, t = this.text;
    let m;
    while ((m = re.exec(t))) {
      const sp = document.createElement('span'); sp.className = 'w'; sp.textContent = m[0]; sp._at = m.index;
      this.lineEl.appendChild(sp); this.wordEls.push(sp);
    }
  }
  _paint() {
    const n = this.full ? Infinity : Math.floor(this.typed);
    for (const sp of this.wordEls || []) { const on = sp._at <= n; if (on !== sp._in) { sp._in = on; sp.classList.toggle('in', on); } }
  }

  _showChoices() {
    const w = this.wait;
    if (!w || !w.choices) { this.moreEl.classList.add('on'); return; }
    this.chEl.innerHTML = '';
    w.choices.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice' + (i === w.sel ? ' sel' : '');
      b.innerHTML = `<span class="k">${i + 1}</span><span></span>`;
      b.lastChild.textContent = c;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.choose(i); });
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this._sel(i); });
      this.chEl.appendChild(b);
    });
  }
  _sel(i) {
    const w = this.wait;
    if (!w || !w.choices) return;
    w.sel = (i + w.choices.length) % w.choices.length;
    [...this.chEl.children].forEach((c, k) => c.classList.toggle('sel', k === w.sel));
  }

  // a key, a click or a tap: the line all at once, then on
  next() {
    const w = this.wait;
    if (!w) return;
    if (!this.full) { this.typed = this.text.length; this.full = true; this._paint(); this._showChoices(); return; }
    if (w.choices) { this.choose(w.sel); return; }
    if (w.t < 0.25) return;
    this.wait = null;
    this.moreEl.classList.remove('on');
    if (this.voices) this.voices.stop();
    w.resolve();
  }
  choose(i) {
    const w = this.wait;
    if (!w || !w.choices || i < 0 || i >= w.choices.length) return;
    if (!this.full) { this.typed = this.text.length; this.full = true; this._paint(); this._showChoices(); }
    this.wait = null;
    this.chEl.innerHTML = '';
    if (this.voices) this.voices.stop();
    this.log({ type: 'side', name: 'choice', i, text: w.choices[i] });
    if (this.sound) this.sound.play('ui_select', null, { gain: 0.6 });
    w.resolve(i);
  }

  _onKey(e) {
    if (!this.on) return;
    const w = this.wait;
    const code = e.code;
    const used = ['Space', 'Enter', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'];
    if (!used.includes(code)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat || !w) return;
    const num = /^(Digit|Numpad)([1-3])$/.exec(code);
    if (num && w.choices) { this.choose(+num[2] - 1); return; }
    if (w.choices && this.full && ['ArrowLeft', 'ArrowUp', 'KeyW', 'KeyA'].includes(code)) { this._sel(w.sel - 1); return; }
    if (w.choices && this.full && ['ArrowRight', 'ArrowDown', 'KeyS', 'KeyD'].includes(code)) { this._sel(w.sel + 1); return; }
    if (['Space', 'Enter', 'KeyE'].includes(code)) this.next();
  }

  // --------------------------------------------------------------- each frame
  frame(dt) {
    if (!this.on) return;
    const w = this.wait;
    if (w) {
      w.t += dt;
      if (!this.full) {
        this.typed = Math.min(this.text.length, this.typed + this.rate * dt);
        if (this.typed >= this.text.length) { this.full = true; this._showChoices(); }
        this._paint();
      }
      // auto (the farm under automation): on once the line has been said and read
      else if (this.auto && w.t > Math.max(w.say || 0, this.text.length / TALK.CHARS) + TALK.AUTO_REST) {
        if (w.choices) this.choose(0); else this.next();
      }
    }
    const h = this.hero, n = this.npc;
    if (!h || !n) return;
    // she turns to the person and stands (talks while it is her line)
    h.heading = h.heading + wrap(this.heroWant - h.heading) * Math.min(1, dt * 6);
    if (h.scripted) h.scripted(dt, this.heroTalk ? { talk: 1 } : { stand: 1 });
    // the camera: behind her right shoulder, looking at the person's face (her own when she talks, a little)
    const hd = this.heroWant, fx = Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = Math.sin(hd);
    const eye = 1.52, ny = n.headWorld(_v).y;
    // over her right shoulder, else her left, else further round to the side: the first place with
    // open ground 0.5 m round the lens (a wall right behind her put the camera in it, Munkbrohallen)
    if (!this._pick || this._pickFor !== n) {
      this._pickFor = n;
      const free = (x, z) => !this.nav || !this.nav.ok || [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([a, b]) => this.nav.ok(x + a, z + b, 1));
      const C = [[TALK.SIDE, TALK.BACK], [-TALK.SIDE, TALK.BACK], [0.9, 0.85], [-0.9, 0.85], [1.4, 0.2], [-1.4, 0.2], [0.45, 0.7], [-0.45, 0.7]];
      this._pick = C.find(([s, b]) => free(h.pos.x - fx * b + rx * s, h.pos.z - fz * b + rz * s)) || [0.35, 0.55];
    }
    const [side, back] = this._pick;
    const px = h.pos.x - fx * back + rx * side, pz = h.pos.z - fz * back + rz * side;
    const py = Math.max(eye + TALK.UP, (ny + eye) / 2 + 0.1);
    const her = this.focus === 'hero';
    _t.set(n.pos.x, ny + 0.02, n.pos.z);
    if (her) _t.lerp(_v2.set(h.pos.x, eye, h.pos.z), 0.3);
    if (!this.cam.ready) this.cam.ready = true;
    const k = 1 - Math.exp(-TALK.GLIDE * dt);
    this.cam.p.lerp(_v2.set(px, py, pz), k);
    this.cam.t.lerp(_t, k);
    this.camera.position.copy(this.cam.p);
    this.camera.lookAt(this.cam.t);
    if (Math.abs(this.camera.fov - TALK.FOV) > 0.05) { this.camera.fov = damp(this.camera.fov, TALK.FOV, 3, dt); this.camera.updateProjectionMatrix(); }
  }

  state() {
    return { on: this.on, who: this.npc && this.npc.name, line: this.wait ? this.text : null, choices: this.wait && this.wait.choices ? this.wait.choices.slice() : null, full: this.full, history: this.history.slice(),
      voice: this.spoken ? { dur: this.spoken.dur, file: this.spoken.file, web: !!this.spoken.web } : null };
  }

  dispose() {
    removeEventListener('keydown', this._key, true);
    removeEventListener('pointerdown', this._screen, true);
    this.el.remove();
  }
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _t = new THREE.Vector3();
export { yawOfHeading, clamp };
