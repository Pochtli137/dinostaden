// Mormor's talks on the farm (Kim 2026-11-22: a triangle over her when she
// has a task, and she talks for real, in her own voice and in the dialogue
// box). Each day mission begins with her: she stands where the task is
// done with the gold triangle over her head (sido/marker.js); E near her or
// a tap on her or on the triangle begins the talk (sido/talk.js, the same as
// in Gamla stan's side quests, her lines in farm_missions.js FARM_TALKS,
// read aloud from voices.js), and the minigame begins when the talk ends.
//
//   const T = new FarmTalk({ scene, camera, level, sound, log, hero, setPhase, phase, saves })   (farm.js missionOptions)
//   T.want(M, 'mormor', fn, { inside, r, hold })   // every tick of a step that wants a talk (farm_missions.js talkStep)
//   T.update(dt, { t, hero, held })   // every frame of play: the triangle, the key cap, E and the taps;
//                                  // held: a side quest runs (sido/index.js), she waits without them
//   T.on / T.frame(dt)             // a talk has the frame (farm.js owns and frame)
//   T.interact(how)                // what E ('key'), a tap ('tap') or the wait ('hold') does (the bot calls it too)
//
// She has to be near Mormor (r, 3.2 m, farm_missions.js GARD.MEET_R) and in
// the same room as the step (inside: the barn, or out on the yard); after
// hold s there (GARD.ASK_HOLD, 6 s) the talk begins without E or a tap, for
// a child who does not know the key. That is the one way the meeting works,
// for players and for the scripts alike. Under automation (navigator.webdriver,
// without ?pratauto=0) each line goes on by itself once said, so the farm's
// picture scripts (web/scripts/gard_planer) run through without pressing keys.
//
// Mormor is a follower (follow.js): idle, walk and crouch, no talk clips, so
// in the talk she turns to her and stands; her head is not turned.

import * as THREE from 'three';
import { Talk } from './sido/talk.js';
import { QuestMarker, keyCapCss } from './sido/marker.js';
import { Voices } from './voices.js';
import { dist2, headingOf, wrap } from './util.js';

const AUTO = typeof navigator !== 'undefined' && !!navigator.webdriver && !/[?&]pratauto=0\b/.test(location.search);

// a follower as the talk wants a person
function asPerson(f, name) {
  const head = f.model.getObjectByName('Head');
  return {
    name, pos: f.pos, restPose: 'idle', act: {}, look: null, calling: false, follower: f, model: f.model,
    face(x, z) { this._want = headingOf(x - f.pos.x, z - f.pos.z); },
    faceHeading() {}, pose() {}, gesture() { return 0; },
    headWorld(v = new THREE.Vector3()) { if (head) { f.model.updateMatrixWorld(true); return head.getWorldPosition(v); } return v.set(f.pos.x, 1.6 * (f.scale || 1), f.pos.z); },
    frame(dt) {
      if (this._want != null) { f.heading += wrap(this._want - f.heading) * Math.min(1, dt * 5); if (f._apply) f._apply(); }
      if (f.mixer) f.mixer.update(dt);
    },
  };
}

// m she walks from where she was put back after leaving a game before the talk begins by itself again
const AGAIN_AWAY = 2.5;

export class FarmTalk {
  constructor({ scene, camera, level, sound = null, log = () => {}, hero, setPhase, phase = null, saves = null, lift = null }) {
    this.camera = camera; this.log = log; this.heroFn = hero; this.setPhase = setPhase; this.phaseFn = phase || (() => 'play');
    this.lift = lift;
    this.group = new THREE.Group(); this.group.name = 'farm_talk';
    scene.add(this.group);
    this.marker = new QuestMarker(this.group);
    this.voices = new Voices(sound, { log });
    const heroName = () => (saves && saves.current && saves.current.name) || '';
    this.talk = new Talk({ camera, nav: level.nav, sound, log, voices: this.voices, heroName, auto: AUTO });
    this.req = null; this.near = false; this.nearT = 0; this.t = 0; this.person = null; this.held = false;
    this.voices.prefetch(['Mormor']).catch(() => {});
    this._kd = (e) => {
      if (e.repeat || e.code !== 'KeyE' || this.talk.on || !this.near || this.phaseFn() !== 'play') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.interact('key');
    };
    addEventListener('keydown', this._kd, true);
    // a tap on her or on the triangle (touch); the mouse steers the camera
    this._pd = (e) => {
      if (e.pointerType === 'mouse' || this.talk.on || !this.near || this.phaseFn() !== 'play') return;
      const f = this._follower();
      if (!f) return;
      const sc = this._screen(f);
      const a = _v.set(f.pos.x, 0, f.pos.z), L = this.lift ? this.lift(f.pos.x, f.pos.z) : 0;
      a.y = L; a.project(this.camera);
      const b = _v2.set(f.pos.x, 1.7 + L, f.pos.z).project(this.camera);
      const px = (a.x * 0.5 + 0.5) * innerWidth, py0 = (-a.y * 0.5 + 0.5) * innerHeight, py1 = (-b.y * 0.5 + 0.5) * innerHeight;
      const onBody = Math.abs(e.clientX - px) < Math.max(30, (py0 - py1) * 0.35) && e.clientY > py1 && e.clientY < py0;
      const onMark = sc && Math.hypot(e.clientX - sc.x, e.clientY - sc.y) < Math.max(44, sc.r * 1.4);
      if (onBody || onMark) { e.preventDefault(); e.stopImmediatePropagation(); this.interact('tap'); }
    };
    addEventListener('pointerdown', this._pd, true);
    // the key cap beside the triangle (keyboard), as the side quests' (sido/index.js)
    keyCapCss();
    const el = document.createElement('div');
    el.className = 'side-prompt';
    el.innerHTML = '<b>E</b>';
    el.hidden = true;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.near) this.interact('tap'); });
    document.body.appendChild(el);
    this.promptEl = el;
  }

  get on() { return this.talk.on; }

  // a step that wants a talk asks every tick; it holds while the mission stands on that step
  // again: she left the game this talk leads to and stands where she stood; the talk then waits
  // for E or a tap, and begins by itself only once she has walked away and come back
  want(M, who, fn, { inside = null, r = 3.2, hold = 6, again = false } = {}) {
    const q = this.req;
    // (again counts the times she has left the game this talk leads to: each time the talk is asked anew)
    const n = +again || 0;
    if (q && q.M === M && q.i === M.i && q.si === M.si && q.n === n) return;
    this.req = { M, who, fn, i: M.i, si: M.si, done: false, inside, r, hold, n, away: !n };
    this.nearT = 0;
  }
  _live() {
    const r = this.req;
    if (!r || r.done || !r.M.mission || r.M.result) return null;
    return r.M.i === r.i && r.M.si === r.si ? r : null;
  }
  _follower() { const r = this._live(); return r && r.M.party ? r.M.party(r.who) : null; }

  // held: a side quest runs or she talks to one of its people (sido/index.js hold, game/update.js).
  // The farm's mission stands still then, and so does Mormor: no triangle over her, no E, no tap,
  // and the talk does not begin by itself. Without this her talk could be had in the middle of a
  // side quest, and the minigame it leads to began, wherever she then was, the moment the quest ended.
  update(dt, { t = 0, hero = null, held = false } = {}) {
    this.t = t;
    this.held = !!held;
    const f = hero ? this._follower() : null, q = this.req;
    const play = this.phaseFn() === 'play' && !this.talk.on && !this.held;
    const on = !!(f && play && f.model && f.model.visible !== false);
    // near her and in the step's room (the barn, or outside): a wall between them is not near
    const room = q ? (q.M.insideId || null) === (q.inside || null) : false;
    this.near = on && room && dist2(f.pos.x, f.pos.z, hero.pos.x, hero.pos.z) <= q.r;
    if (f) {
      if (!this.person || this.person.follower !== f) this.person = asPerson(f, 'Mormor');
      const hy = this.person.headWorld(_v).y;
      this.marker.update(dt, { t, camera: this.camera, on, near: this.near, x: f.pos.x, y: hy + 0.14, z: f.pos.z });
    } else this.marker.update(dt, { t, camera: this.camera, on: false, x: 0, y: 0, z: 0 });
    // the key cap
    const sc = this.near && f ? this._screen(f) : null;
    if (sc) { this.promptEl.hidden = false; this.promptEl.style.left = (sc.x + sc.r * 0.75 + 10).toFixed(0) + 'px'; this.promptEl.style.top = sc.y.toFixed(0) + 'px'; }
    else if (!this.promptEl.hidden) this.promptEl.hidden = true;
    // by her long enough without E or a tap: the talk begins anyway
    this.nearT = this.near ? this.nearT + dt : 0;
    // (asked again after she left the game: "away" is she herself having walked from where she
    // was put back, not Mormor's distance, which changes when Mormor walks)
    if (q && hero && play && !q.away) {
      q.t = (q.t || 0) + dt;
      if (q.t > 0.5 && !q.at) q.at = { x: hero.pos.x, z: hero.pos.z };
      if (q.at && dist2(q.at.x, q.at.z, hero.pos.x, hero.pos.z) > AGAIN_AWAY) q.away = true;
    }
    if (this.near && q.away && this.nearT >= q.hold) this.interact('hold');
  }

  _screen(f) {
    const L = this.lift ? this.lift(f.pos.x, f.pos.z) : 0;
    this.marker.root.position.y += L;
    const sc = this.marker.screen(this.camera);
    this.marker.root.position.y -= L;
    return sc;
  }

  interact(how = 'bot') {
    const r = this._live(), f = this._follower(), h = this.heroFn ? this.heroFn() : null;
    if (!r || !f || !h || this.talk.on || this.held) return false;
    this.log({ type: 'farm', name: 'talk', how, after: +this.nearT.toFixed(1) });
    if (!this.person || this.person.follower !== f) this.person = asPerson(f, 'Mormor');
    this._run(r, h);
    return true;
  }

  async _run(r, h) {
    this.setPhase('talk');
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    this.promptEl.hidden = true;
    this.talk.begin(this.person, h);
    try { await r.fn(this.talk, r.M); } catch (e) { console.warn('farm talk', e); }
    this.talk.end();
    r.done = true;
    r.M.flags.talked = true;
    this.setPhase('play');
  }

  frame(dt) {
    this.talk.frame(dt);
    if (this.person) this.person.frame(dt);
    this.marker.update(dt, { t: this.t, camera: this.camera, on: false, x: 0, y: 0, z: 0 });
  }

  state() { const f = this._follower(); return { want: !!this._live(), held: !!this.held, near: this.near, nearT: +this.nearT.toFixed(2), marker: !!(this.marker.root.visible && this.marker.on), mark: f && this.marker.root.visible ? this._screen(f) : null, talk: this.talk.state(), voices: this.voices.state() }; }

  dispose() {
    if (this.talk.on) this.talk.end();
    this.voices.stop();
    this.talk.dispose();
    this.marker.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
    this.promptEl.remove();
    removeEventListener('keydown', this._kd, true);
    removeEventListener('pointerdown', this._pd, true);
  }
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
