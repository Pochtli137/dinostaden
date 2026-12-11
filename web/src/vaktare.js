// The guardian on Kastellholmsbron (the owner 2026-12-11: "en stor väktardinosaur vid ingången
// till Kastellholmen. Man kan inte komma in där om man inte programmerar om den, något man ska
// göra in game"). A tyrannosaur one and a half times the size of Gamla stan's lies across the
// bridge. It hunts nobody and hurts nobody, and nothing hurts it: it does what its program says.
// The program is a few rules (kod/program.js) that the game runs for real, and that she reads and
// changes on the screen of a control box at either end of the bridge (kod/editor.js). While it
// stands across the bridge nobody gets past; a program that sends it aside opens the island, and
// what she wrote is kept with her profile, so the guardian stays as she programmed it.
//
//   A.vaktare = new Vaktare({ scene, level, sound, hero, saves, log, phase, lift, turn, toast })   (game/area.js, Skeppsholmen)
//   A.vaktare.update(dt, t, camera)      // every frame (game/update.js)
//   A.vaktare.editing                    // its screen is up: the game is in the phase 'talk', so she stands
//   A.vaktare.status(), .setProgram(p), .open(), .close()   // the tests (hooks.js)
//
// The model is Quaternius' Tyrannosaurus (CC0), the one in dinos.js, with its own clips.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { thingsOf } from './obstacles.js';
import { headingOf, yawOfHeading, wrap, clamp, damp } from './util.js';
import { decide, normalise, text } from './kod/program.js';
import { Editor } from './kod/editor.js';

// the bridge: from the abutment on Skeppsholmen (A) towards Kastellholmen along U; N is across it
const A0 = [954.0, 133.0], U = [0.4472, 0.8944], N = [-0.8944, 0.4472];
const at = (t, n) => ({ x: A0[0] + U[0] * t + N[0] * n, z: A0[1] + U[1] * t + N[1] * n });

// Everything one may want to change.
export const VAKT = {
  SCALE: 1.5,                    // 1 = the tyrannosaur of Gamla stan (9.2 m); 1.5 = 13.8 m and 6.5 m tall
  POST: at(15, 0),               // the middle of the bridge (7 m wide there): across it, it is a wall
  POST_H: headingOf(N[0], N[1]),
  SIDE: at(4, 7.2),              // the lawn beside the abutment on Skeppsholmen: along the way, clear of it
  SIDE_H: headingOf(U[0], U[1]),
  VIA: at(9, 1.6),               // between the two
  BOXES: [{ ...at(-1, -6.5), h: headingOf(-U[0], -U[1]) }, { ...at(25, -6.2), h: headingOf(U[0], U[1]) }],   // the control boxes: Skeppsholmen's end and Kastellholmen's (each more than WAIT from its body wherever it walks, or it would wait for her for ever)
  WALK: 2.3,                     // m/s at SCALE 1 (times SCALE)
  WALK_TS: 0.75,                 // the walk clip's speed at that
  TURN: 0.8,                     // rad/s
  BODY: [1.15, 4.4],             // half width and half length of the body's footprint at SCALE 1
  BOX_MOVED: 0.45,               // m, or
  BOX_TURNED: 0.12,              // rad the body goes before its footprint is laid again
  WAIT: 3.4,                     // m: it does not walk or turn while she is this near its body
  THINK_S: 0.35,                 // s between two readings of the program
  AT_BRIDGE: 24,                 // m from the middle of the bridge: "någon kommer till bron"
  NEAR: 7.5,                     // m from its body: "någon står nära mig"
  RUNS: 4.6,                     // m/s: "någon springer"
  ROAR_S: 3.6,                   // s between two roars
  REACH: 3.0,                    // m from a control box: its screen can be opened
  HINT: 15,                      // m from the middle of the bridge: the first time she is stopped she is told where the program is
  SHOW: 260,                     // m from the camera: further off it is not drawn
};

// What the guardian can sense and do: the words of its program.
export const VOCAB = {
  title: 'Väktaren',
  help: 'Väktaren gör som programmet säger. Tryck på en ruta för att ändra den. Den översta raden som stämmer bestämmer.',
  max: 5,
  sense: {
    nara: { label: 'någon står nära mig', test: (s) => s.near },
    bron: { label: 'någon kommer till bron', test: (s) => s.bridge },
    springer: { label: 'någon springer', test: (s) => s.runs },
    ingen: { label: 'ingen är här', test: (s) => !s.bridge && !s.near },
    alltid: { label: 'alltid', test: () => true },
    aldrig: { label: 'aldrig', test: () => false },
  },
  act: {
    hindra: { label: 'ställ dig i vägen' },
    flytta: { label: 'kliv åt sidan' },
    ryt: { label: 'ryt' },
    sov: { label: 'lägg dig och sov' },
    dansa: { label: 'dansa' },
    vakta: { label: 'stå still' },
  },
  start: [{ if: 'nara', do: 'ryt' }, { if: 'bron', do: 'hindra' }, { if: 'ingen', do: 'sov' }],
};

let _gltf = null;
function loadModel() { if (!_gltf) _gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/trex.glb'); return _gltf; }
const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export class Vaktare {
  constructor(c) {
    this.c = c;
    this.gone = false;
    this.ready = false;
    this.group = new THREE.Group();
    this.group.name = 'vaktare';
    c.scene.add(this.group);
    this.things = c.level && c.level.nav ? thingsOf(c.level.nav) : null;
    this.program = normalise(this._saved(), VOCAB);
    // where it is and what it does: asleep across the bridge, or as her program last left it
    this.where = 'post'; this.mood = 'sov';
    this.pos = { x: VAKT.POST.x, z: VAKT.POST.z }; this.heading = VAKT.POST_H;
    this.path = []; this.moving = false; this.waiting = false;
    this.line = null; this.thinkT = 0; this.roarT = 0; this.asleep = 1;
    this.sense = { near: false, bridge: false, runs: false };
    this.hx = null; this.hz = null; this.hv = 0;
    this.box = null; this.boxAt = null;
    this.editing = false; this.hinted = false; this.target = null;
    this.w = { idle: 0, walk: 0, attack: 0, jump: 0, death: 1 };
    this._decide(true);
    if (this.where === 'side') { this.pos = { x: VAKT.SIDE.x, z: VAKT.SIDE.z }; this.heading = VAKT.SIDE_H; }
    this._boxes();
    this.editor = new Editor({ vocab: VOCAB, get: () => this.program, set: (p) => this.setProgram(p), line: () => this.line, close: () => this.close() });
    this._prompt();
    loadModel().then((g) => { if (!this.gone) this._build(g); }).catch((e) => console.warn('väktaren', e));
  }

  _saved() { const p = this.c.saves && this.c.saves.current; return p && p.kod ? p.kod.vaktare : null; }

  _build(gltf) {
    const m = skClone(gltf.scene);
    m.name = 'vaktare_trex';
    m.scale.setScalar(VAKT.SCALE);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.userData.noCollide = true; } });
    this.model = m;
    this.group.add(m);
    this.mixer = new THREE.AnimationMixer(m);
    this.act = {};
    for (const n of ['idle', 'walk', 'attack', 'jump', 'death']) {
      const clip = gltf.animations.find((a) => a.name === n);
      if (!clip) continue;
      const a = this.mixer.clipAction(clip);
      if (n === 'death') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      if (n === 'attack') a.setLoop(THREE.LoopOnce, 1);
      a.play(); a.setEffectiveWeight(this.w[n]);
      this.act[n] = a;
    }
    // it lies as it was left: asleep is the end of the clip
    if (this.act.death) this.act.death.time = this.act.death.getClip().duration;
    if (this.act.walk) this.act.walk.timeScale = VAKT.WALK_TS;
    this._place();
    this._lay(true);
    this.ready = true;
  }

  // ---------------------------------------------------------------- the control boxes
  _boxes() {
    this.screens = [];
    const body = new THREE.MeshStandardMaterial({ color: 0x2c3a35, roughness: 0.6, metalness: 0.35 });
    const post = new THREE.MeshStandardMaterial({ color: 0x1a211e, roughness: 0.7, metalness: 0.4 });
    for (const [i, b] of VAKT.BOXES.entries()) {
      const g = new THREE.Group();
      g.name = 'vaktare_box_' + i;
      g.position.set(b.x, 0, b.z);
      g.rotation.y = yawOfHeading(b.h);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), post); leg.position.y = 0.475;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.2), body); head.position.set(0, 1.22, 0); head.rotation.x = -0.32;
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 352;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.52), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      scr.position.set(0, 1.22, 0.105); scr.rotation.x = -0.32;
      // (the plane looks along the box's own +z, which is the way she comes from)
      for (const o of [leg, head]) { o.castShadow = true; }
      g.add(leg, head, scr);
      this.group.add(g);
      if (this.things) b.thing = this.things.addCircle(b.x, b.z, 0.32, { owner: 'vaktare:box' + i });
      this.screens.push({ cv, tex });
    }
    this._draw();
  }
  // the program on the boxes' screens, as it is right now
  _draw() {
    for (const s of this.screens) {
      const d = s.cv.getContext('2d');
      d.fillStyle = '#0d2018'; d.fillRect(0, 0, 512, 352);
      d.fillStyle = '#7fdc9c'; d.font = '800 30px Menlo, monospace'; d.fillText('VÄKTAREN', 22, 46);
      d.font = '600 21px Menlo, monospace';
      this.program.rules.forEach((r, i) => {
        const y = 96 + i * 50;
        if (i === this.line) { d.fillStyle = '#17382a'; d.fillRect(10, y - 26, 492, 44); d.fillStyle = '#ffd36a'; d.fillRect(10, y - 26, 6, 44); }
        d.fillStyle = '#d8f5df'; d.fillText(`${i + 1} om ${VOCAB.sense[r.if].label}`, 24, y - 4);
        d.fillStyle = '#ffe7a3'; d.fillText(`   gör ${VOCAB.act[r.do].label}`, 24, y + 16);
      });
      s.tex.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- the program
  setProgram(p, save = true) {
    this.program = normalise(p, VOCAB);
    this.thinkT = 0;
    this._decide();
    this._draw();
    if (save && this.c.saves && this.c.saves.update) this.c.saves.update((q) => { q.kod = { ...(q.kod || {}), vaktare: this.program }; });
    if (this.c.log) this.c.log({ type: 'game', name: 'vaktare_program', program: text(this.program, VOCAB), open: this.passable });
  }
  // the program read once: which line decides, and what that makes it do
  _decide(first = false) {
    const hit = decide(this.program, VOCAB, this.sense);
    const was = this.line;
    this.line = hit ? hit.line : null;
    if (hit) {
      if (hit.do === 'hindra') { this.where = 'post'; this.mood = 'vakta'; }
      else if (hit.do === 'flytta') { this.where = 'side'; this.mood = 'vakta'; }
      else this.mood = hit.do;
    }
    if (!first && was !== this.line && this.screens) this._draw();
  }
  // nothing of it is on the bridge
  get passable() { return this.where === 'side' && !this.moving && d2(this.pos.x, this.pos.z, VAKT.SIDE.x, VAKT.SIDE.z) < 1; }

  // ---------------------------------------------------------------- the frame
  update(dt, t, camera) {
    const h = this.c.hero && this.c.hero();
    const playing = !this.c.phase || this.c.phase() === 'play';   // (not while its own screen is up)
    if (h && h.pos) {
      if (this.hx != null && dt > 0) this.hv = damp(this.hv, d2(h.pos.x, h.pos.z, this.hx, this.hz) / dt, 6, dt);
      this.hx = h.pos.x; this.hz = h.pos.z;
      const dm = this._bodyDist(h.pos.x, h.pos.z);
      this.sense = { near: dm < VAKT.NEAR, bridge: d2(h.pos.x, h.pos.z, VAKT.POST.x, VAKT.POST.z) < VAKT.AT_BRIDGE, runs: this.hv > VAKT.RUNS };
      this.heroDist = dm;
    }
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = VAKT.THINK_S; this._decide(); }
    if (this.ready) this._body(dt, camera);
    this._showPrompt(camera, h, playing);
    if (this.editing) this.editor.frame();
    // the first time it stops her: where its program is
    if (!this.hinted && playing && h && this.where === 'post' && d2(h.pos.x, h.pos.z, VAKT.POST.x, VAKT.POST.z) < VAKT.HINT) {
      this.hinted = true;
      if (this.c.toast) this.c.toast('Väktaren släpper inte förbi dig. Dess program står i styrlådan vid bron.');
    }
  }

  // how far a point is from its body (a line along it)
  _bodyDist(x, z) {
    const L = VAKT.BODY[1] * VAKT.SCALE - 1, fx = Math.sin(this.heading), fz = -Math.cos(this.heading);
    const s = clamp((x - this.pos.x) * fx + (z - this.pos.z) * fz, -L, L);
    return d2(x, z, this.pos.x + fx * s, this.pos.z + fz * s);
  }

  _body(dt, camera) {
    const V = VAKT, goal = this.where === 'post' ? V.POST : V.SIDE, goalH = this.where === 'post' ? V.POST_H : V.SIDE_H;
    const off = d2(this.pos.x, this.pos.z, goal.x, goal.z) > 0.35;
    const turned = Math.abs(wrap(goalH - this.heading)) > 0.04;
    // (by way of VIA from the other place; the last metres straight to the spot)
    const away = d2(this.pos.x, this.pos.z, goal.x, goal.z) > 3;
    if (off && (!this.path.length || this.path[this.path.length - 1] !== goal)) this.path = away ? [V.VIA, goal] : [goal];
    // it gets up before it goes, and does not go while she stands by its body
    const wants = off || turned;
    this.waiting = wants && this.heroDist != null && this.heroDist < V.WAIT;
    const up = this.asleep < 0.08;
    let walking = false;
    if (wants && !this.waiting && up) {
      let wantH = goalH;
      const p = this.path[0];
      if (p) {
        const dist = d2(this.pos.x, this.pos.z, p.x, p.z);
        if (dist < 0.3) { this.path.shift(); if (p === goal) { this.pos.x = goal.x; this.pos.z = goal.z; } } else wantH = headingOf(p.x - this.pos.x, p.z - this.pos.z);
      }
      const dh = wrap(wantH - this.heading);
      this.heading = wrap(this.heading + clamp(dh, -V.TURN * dt, V.TURN * dt));
      if (this.path.length && Math.abs(dh) < 0.45) {
        const v = V.WALK * V.SCALE * dt;
        this.pos.x += Math.sin(this.heading) * v; this.pos.z -= Math.cos(this.heading) * v;
      }
      walking = true;
    }
    this.moving = wants;
    // what it shows: on its way it walks; there, it does what the line says
    const mood = walking ? 'walk' : wants && !up ? 'vakta' : this.mood;
    const want = { idle: 0, walk: 0, attack: 0, jump: 0, death: 0 };
    if (mood === 'walk') want.walk = 1;
    else if (mood === 'sov' && !wants) want.death = 1;
    else if (mood === 'dansa') want.jump = 1;
    else want.idle = 1;
    // a roar now and then: the clip once, and its sound
    this.roarT -= dt;
    if (mood === 'ryt' && this.roarT <= 0) {
      this.roarT = V.ROAR_S;
      if (this.act.attack) { this.act.attack.reset(); this.act.attack.play(); this.roarLeft = this.act.attack.getClip().duration; }
      if (this.c.sound) this.c.sound.play('trex_roar', { x: this.pos.x, y: 4, z: this.pos.z }, { gain: 0.9 });
    }
    if (this.roarLeft > 0) { this.roarLeft -= dt; if (mood === 'ryt') { want.attack = 1; want.idle = 0; } }
    // lying down, the clip runs to its end once; getting up, it is let go
    if (want.death && this.w.death < 0.02 && this.act.death) { this.act.death.reset(); this.act.death.play(); }
    for (const k of Object.keys(want)) {
      this.w[k] = damp(this.w[k], want[k], k === 'death' ? 2.2 : 5, dt);
      if (this.act[k]) this.act[k].setEffectiveWeight(this.w[k]);
    }
    this.asleep = this.w.death;
    this.shown = mood;
    const far = camera && d2(camera.position.x, camera.position.z, this.pos.x, this.pos.z) > V.SHOW;
    this.model.visible = !far;
    if (!far) this.mixer.update(dt);
    this._place();
    this._lay(false);
  }
  _place() { this.model.position.set(this.pos.x, 0, this.pos.z); this.model.rotation.set(0, yawOfHeading(this.heading), 0); }
  // its body's footprint: she walks round it, and across the bridge there is no way round
  _lay(force) {
    if (!this.things) return;
    const b = this.boxAt;
    if (!force && b && d2(b.x, b.z, this.pos.x, this.pos.z) < VAKT.BOX_MOVED && Math.abs(wrap(b.h - this.heading)) < VAKT.BOX_TURNED) return;
    if (this.box != null) this.things.remove(this.box);
    const S = VAKT.SCALE;
    this.box = this.things.addBox({ x: this.pos.x, z: this.pos.z, hw: VAKT.BODY[0] * S, hd: VAKT.BODY[1] * S, rot: yawOfHeading(this.heading) }, { owner: 'vaktare' });
    this.boxAt = { x: this.pos.x, z: this.pos.z, h: this.heading };
  }

  // ---------------------------------------------------------------- the screen: the prompt, the key and the tap
  open() {
    if (this.editing) return;
    this.editing = true;
    this._hidePrompt();
    // the game is in a talk's phase while the screen is up: she stands, and the mouse is free for the screen without the pause
    if (this.c.setPhase) this.c.setPhase('talk');
    if (typeof document !== 'undefined' && document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    // she turns so that the guardian is seen beside the screen, which is on the left
    const h = this.c.hero && this.c.hero();
    if (h && h.pos && this.c.turn) this.c.turn(headingOf(this.pos.x - h.pos.x, this.pos.z - h.pos.z) - 0.42);
    this.editor.open();
    if (this.c.log) this.c.log({ type: 'game', name: 'vaktare_open' });
  }
  close() {
    if (!this.editing) return;
    this.editing = false;
    this.editor.close();
    if (this.c.setPhase && this.c.phase && this.c.phase() === 'talk') this.c.setPhase('play');
    if (this.c.lock) this.c.lock();
    if (this.c.log) this.c.log({ type: 'game', name: 'vaktare_close', open: this.where === 'side' });
  }
  _prompt() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('kod-prompt-css')) {
      const st = document.createElement('style');
      st.id = 'kod-prompt-css';
      st.textContent = `.kod-prompt[hidden] { display: none; } .kod-prompt { position: fixed; z-index: 12; transform: translate(-50%, -100%); cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
        background: #10231b; color: #7fdc9c; border: 2px solid #7fdc9c; border-radius: 10px; padding: 7px 11px; font: 800 15px ui-monospace, Menlo, monospace; box-shadow: 0 4px 12px rgba(0,0,0,.45); white-space: nowrap; }
        .kod-prompt b { color: #ffd36a; margin-right: 7px; } html.touch .kod-prompt b { display: none; }`;
      document.head.appendChild(st);
    }
    const el = document.createElement('div');
    el.className = 'kod-prompt';
    el.innerHTML = '<b>E</b>Programmet';
    el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.open(); });
    this.promptEl = el;
    this._key = (e) => {
      if (e.repeat || e.code !== 'KeyE' || this.editing || !this.target) return;
      if (this.c.phase && this.c.phase() !== 'play') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.open();
    };
    addEventListener('keydown', this._key, true);
  }
  _hidePrompt() { if (this.promptEl && !this.promptEl.hidden) this.promptEl.hidden = true; this.target = null; }
  _showPrompt(camera, h, playing) {
    const el = this.promptEl;
    if (!el) return;
    let best = null;
    if (playing && !this.editing && h && h.pos && camera) for (const b of VAKT.BOXES) { const d = d2(h.pos.x, h.pos.z, b.x, b.z); if (d < VAKT.REACH && (!best || d < best.d)) best = { b, d }; }
    if (!best) { this._hidePrompt(); return; }
    const v = new THREE.Vector3(best.b.x, 1.75 + (this.c.lift ? this.c.lift(best.b.x, best.b.z) : 0), best.b.z).project(camera);
    if (v.z > 1) { this._hidePrompt(); return; }
    this.target = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
    el.hidden = false;
    el.style.left = this.target.x.toFixed(0) + 'px';
    el.style.top = this.target.y.toFixed(0) + 'px';
  }

  // ---------------------------------------------------------------- the tests
  status() {
    const r = (x) => +x.toFixed(2);
    return {
      ready: this.ready, where: this.where, mood: this.mood, shown: this.shown || null, line: this.line, moving: this.moving, waiting: this.waiting,
      x: r(this.pos.x), z: r(this.pos.z), heading: r(this.heading), passable: this.passable, editing: this.editing,
      prompt: !!(this.promptEl && !this.promptEl.hidden), target: this.target ? { x: Math.round(this.target.x), y: Math.round(this.target.y) } : null,
      sense: { ...this.sense }, heroDist: this.heroDist == null ? null : r(this.heroDist), asleep: r(this.asleep),
      program: this.program.rules.map((q) => ({ ...q })), text: text(this.program, VOCAB),
      post: VAKT.POST, side: VAKT.SIDE, boxes: VAKT.BOXES.map((b) => ({ x: r(b.x), z: r(b.z) })),
      north: at(-4, 0), south: at(30, 0),
    };
  }

  dispose() {
    this.gone = true;
    this.close();
    if (this.editor) this.editor.dispose();
    if (this._key) removeEventListener('keydown', this._key, true);
    if (this.promptEl) this.promptEl.remove();
    if (this.things) { if (this.box != null) this.things.remove(this.box); for (const b of VAKT.BOXES) if (b.thing != null) { this.things.remove(b.thing); b.thing = null; } }
    if (this.mixer) this.mixer.stopAllAction();
    for (const s of this.screens || []) s.tex.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
