// The side quests in Gamla stan (docs/sidouppdrag.md): people with a problem
// on their real places, the talk (talk.js), a chain of steps in the missions'
// engine (missions.js) beside the evening's missions, a minigame where it
// fits, a true sentence about the place at the end and a postcard for the
// profile (vykort.js, save.js side).
//
//   A.side = new SideQuests({ ...the game's parts })      (game/area.js regionDrama, Gamla stan only)
//   await A.side.load()            // the people (their models), the heroes' side clips
//   A.side.update(dt, ctx)         // every frame of play: the people, the prompt, the running quest, the hold
//   A.side.owns                    // a talk or a side minigame has the frame: A.side.frame(dt, ctx) instead
//   A.side.hold                    // a quest runs or she talks: no dinosaurs (removed, the director and the
//                                  // spawn zones held, game/update.js), the evening's mission waits
//   A.side.reset()                 // a new round, Försök igen, Spela igen (game/round.js resetRound)
//   A.side.restore()               // every frame before the hero's mixer: bones an extra posed are put back
//   A.side.takeLabel(), take()     // the touch button for a quest's extra (the apple at Bashqim's, game/touch.js)
//   A.side.interact(name)          // what E or a tap on the person does (the tests call it too)
//
// The quests are the files in sido/quests/ (one default export each, found
// by import.meta.glob): a new quest is a new file, nothing else to register.
//
// When: a quest can be taken only while nothing hunts her within SIDE.HUNT_R
// and the evening's mission stands at a calm step (SIDE.OPEN: before she
// lights the flare in Nödblosset, before she goes into Pharmarium, and with
// no missions at all, ?uppdrag=0). Kim 2026-11-22: "det får inte vara många
// dinosar"; while a quest runs, and while she talks to anyone, every
// dinosaur is taken away and none come (the director does not play, the
// zones do not wake). The evening's mission does not run meanwhile (its
// clock and its trail stop) and goes on where it was when the quest is done.
// A mission that says sideOpen: true is calm at every step: the farm's day
// (farm_missions.js; Kim 2026-12-14: everything on Skeppsholmen and
// Kastellholmen can be played wherever Mormor's day stands). There Mormor
// waits too (farm_talk.js held): her triangle is away until the quest is
// done or left, as the evening's paper trail is.

import * as THREE from 'three';
import { Missions } from '../missions.js';
import { MinigameRunner } from '../minigames/index.js';
import { Npc, heroSideClips } from './npc.js';
import { Talk } from './talk.js';
import { QuestMarker, keyCapCss } from './marker.js';
import { Voices } from '../voices.js';
import { showCard, openAlbum } from './vykort.js';
import { dist2, headingOf } from '../util.js';
import { thingsOf } from '../obstacles.js';

const DEG = Math.PI / 180;
const FILES = import.meta.glob('./quests/*.js', { eager: true });
export const QUESTS = Object.values(FILES).map((m) => m.default).filter((q) => q && q.id).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

// what the manager itself says for the people (tools/audio/voices reads these too)
// Without a profile (?profil=0, a shortcut, automation) what is done is remembered here for the session: the
// quests' handler is built again with every area, and the help line (hjalp_missions.js) counts what is done
// when she comes back from Skeppsholmen. A reload forgets it, as before.
const SESSION_DONE = new Set();

export const GENERIC_LINES = { busyOwn: 'Du klarar det! Jag väntar här.', busyOther: 'Hej! Du ser upptagen ut.', again: 'Tack igen för hjälpen!' };

export const SIDE = {
  PROMPT_R: 3.5,          // m: near enough to talk (the triangle pulses, E or a tap talks)
  HUNT_R: 40,             // m: a hunting dinosaur this near closes the quests
  // the evening's missions and their steps where a quest may begin (missions.js ids); a mission
  // with sideOpen: true is open at all of its steps and needs no line here (the farm's seven)
  OPEN: { nodblosset: [0], pharmarium: [0] },
  HUNTING: new Set(['chase', 'windup', 'charge', 'search', 'breach']),
  // the ones she has helped, seeing her off on the quay (seeOff below): m within which they wave as she comes down,
  // and the pause between two waves (s) while she comes and when she is aboard
  BYE: { NEAR: 30, COME: [4, 8], GO: [0.5, 2.0] },
};

// ---------------------------------------------------------------- step helpers for the quests
// Talk to a person as a step: the goal line says where, the paper trail leads
// there, the prompt shows over them, and the step is done when the talk is.
//   talkTo('Bashqim', 'Gå till Bashqim', async (T, M) => { await T.say('...'); })
export function talkTo(who, line, fn, opts = {}) {
  return {
    line, type: 'talk', talk: { who, fn }, at: (P, M) => (M ? M.side.at(who) : P[who] || null), ...opts,
    start(M) { M.flags.talked = false; if (opts.start) opts.start(M); },
    until: (M) => !!M.flags.talked,
    bot(M) { if (!M.side.talk.on) M.side.interact(who); },
  };
}
// A minigame on a spot of the quest's places: spot(P) -> { x, z, rot, stand: {x, z, h}, exit: {x, z, h} }
//   keepHero: the game uses the heroine in the world (bugning.js), else she is hidden and the game has its own
export function playGame(game, line, spot, opts = {}) {
  return { line, type: 'minigame', game, need: opts.need ?? 1, spot, keepHero: !!opts.keepHero, at: (P) => { const s = spot(P); return s && s.stand; }, ...opts };
}

// ---------------------------------------------------------------- the manager
export class SideQuests {
  // ctx: { scene, camera, level, crowd, sound, beacons, rng, log, setLine, saves, heroes, hero(), teleport(x, z, deg),
  //        setPhase(p), main() -> the evening's Missions, dinos() -> W.dinos, removeDino(d), pause(on), canvas }
  constructor(ctx) {
    this.c = ctx;
    this.level = ctx.level;
    this.quests = QUESTS.filter((q) => (q.region || 'gamla_stan') === (ctx.region || 'gamla_stan'));
    this.npcs = new Map();         // name -> Npc
    this.giverOf = new Map();      // name -> quest
    this.active = null;            // { q, M, P }
    this.run = null;               // a side minigame running
    // the lines read aloud (voices.js), and the profile's name for a line with {namn}
    this.voices = ctx.voices || new Voices(ctx.sound, { log: ctx.log });
    const heroName = () => { const s = ctx.saves; return (s && s.current && s.current.name) || ''; };
    this.talk = new Talk({ camera: ctx.camera, nav: ctx.level.nav, sound: ctx.sound, log: ctx.log, voices: this.voices, heroName });
    this.ready = false;
    this.group = new THREE.Group(); this.group.name = 'sidequests';
    ctx.scene.add(this.group);
    this._prompt();
    this._keys();
    this._albumButton();
    this.target = null;            // the person she could talk to now
    this.t = 0;
    this.doneNow = SESSION_DONE;   // quests finished this session without a profile (kept over a trip to the other island)
    this.results = {};             // the side minigames' last results (the tests read them)
    this.extras = [];              // what a quest keeps alive beside its steps (quests/bashqim.js: the apple, sido/apple.js)
    this.quay = [];                // the ones she has helped, standing on the quay when the ferry takes her (hjalp_missions.js gather)
    this.bye = 'come';             // how they see her off (seeOff): 'come', 'quiet' or 'go'
    // the people of the quests are solid to her as the crowd is
    const cr = ctx.crowd;
    if (cr && cr.bodies && !cr._sideBodies) {
      const bodies = cr.bodies.bind(cr);
      cr._sideBodies = true;
      cr.bodies = () => { const b = bodies(); if (A_SIDE.cur) for (const n of A_SIDE.cur.npcs.values()) if (n.model.visible) b.push(n.body); return b; };
    }
    A_SIDE.cur = this;
  }

  // ------------------------------------------------------------ loading
  async load() {
    const assets = this.c.crowd && this.c.crowd.assets;
    if (!assets) return this;
    for (const h of Object.values(this.c.heroes || {})) if (h) heroSideClips(h.kind).then((c) => h.addClips(c));
    const jobs = [];
    for (const q of this.quests) {
      q.P = q.places ? q.places(this.level) : {};
      q._there = undefined;
      // what the quest puts in the street (sets.js: Bashqim's stand and van)
      // in a wrapper of its own that only cullSets() switches: the set's own visible is the quest's and its minigame's
      if (q.set) { try { const s = q.set(q.P); if (s) { const w = new THREE.Group(); w.name = 'set_' + q.id; w.userData.restHidden = true; w.add(s); this.group.add(w); q._set = s; q._setWrap = w; q._setAt = setBounds(s); const T = thingsOf(this.level.nav); if (T) q._things = T.track(w, { rootVisible: false, owner: 'sido:' + q.id }); } } catch (e) { console.warn('side set', q.id, e); } }
      // a quest's extra: { id, update(dt, ctx), restore(), can(), act(), label(), state(), reset(), dispose() }, all optional
      if (q.extra) { try { const x = q.extra(this, q); if (x) { x.id = x.id || q.id; this.extras.push(x); } } catch (e) { console.warn('side extra', q.id, e); } }
      const people = [{ ...q.giver, giver: true }, ...(q.people || [])];
      for (const spec of people) {
        jobs.push(Npc.create({ assets, variant: spec.variant, name: spec.name, props: spec.props || [], scale: spec.scale || null }).then((n) => {
          n.quest = q; n.spec = spec; n.restPose = spec.pose || 'idle';
          n.nav = this.level.nav;   // their walks go round walls and things (npc.js)
          // the people are found by name (talkTo, giverOf, voices): two with one name would be one
          if (this.npcs.has(spec.name)) console.error('side npc: two people called ' + spec.name, q.id, this.npcs.get(spec.name).quest.id);
          this.npcs.set(spec.name, n);
          if (spec.giver) this.giverOf.set(spec.name, q);
          this.group.add(n.model);
          this._home(n);
        }).catch((e) => console.warn('side npc', spec.name, e)));
      }
    }
    await Promise.all(jobs);
    this.ready = true;
    // their voices in the background (a few hundred kB, kept compressed until a talk)
    this.voices.prefetch([...this.npcs.keys()]).catch(() => {});
    this.c.log({ type: 'side', name: 'loaded', quests: this.quests.map((q) => q.id), npcs: this.npcs.size });
    return this;
  }

  // a person back on their own place and pose (their quest's at/heading, or hidden till a quest shows them)
  _home(n) {
    const s = n.spec, q = n.quest;
    const at = typeof s.at === 'function' ? s.at(q.P, this.level) : s.at;
    if (at) { const p = this.snap(at[0] ?? at.x, at[1] ?? at.z); n.place(p.x, p.z, s.heading ?? 0); }
    n.pose(n.restPose);
    n.model.visible = !s.hidden;
    n.look = null; n.walk = null;
    n.calling = false;
    if (n.onQuay) { n.onQuay = false; this.quay = this.quay.filter((x) => x !== n); }
  }

  // the nearest walkable point (the hero's cells on the island's whole grid) within 4 m; (x, z) where none
  snap(x, z, R = 4) {
    const nav = this.level.nav;
    if (!nav || !nav.full) return { x, z };
    const roomy = (px, pz) => this.roomy(px, pz);
    if (roomy(x, z)) return { x, z };
    for (let d = 0.25; d <= R; d += 0.25) for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; if (roomy(px, pz)) return { x: px, z: pz }; }
    return { x, z };
  }

  // can a person stand at (x, z): a walkable cell of the island's whole grid with a little room round it
  // (the cell and its neighbours at 0.35 m); true where the level has no such grid
  roomy(x, z) {
    const nav = this.level.nav;
    if (!nav || !nav.full) return true;
    // (a cell that only a thing took counts, obstacles.js floor(): the cook stands behind his own counter)
    const T = nav.things;
    // (over bits, city.js BitNav: the grid is a window, any place is asked for with cellAt)
    const c = nav.cell, ok = nav.cellAt ? (px, pz) => (nav.cellAt(px, pz) & 1) !== 0 || !!(T && T.floor(px, pz)) : (px, pz) => { const j = Math.floor((px - nav.fx0) / c), i = Math.floor((pz - nav.fz0) / c); return i >= 0 && j >= 0 && i < nav.fh && j < nav.fw && ((nav.full[i * nav.fw + j] & 1) !== 0 || !!(T && T.floor(px, pz))); };
    return ok(x, z) && ok(x + 0.35, z) && ok(x - 0.35, z) && ok(x, z + 0.35) && ok(x, z - 0.35);
  }

  // where a person stands now: {x, z}
  at(name) { const n = this.npcs.get(name); return n ? { x: n.pos.x, z: n.pos.z } : null; }
  npc(name) { return this.npcs.get(name) || null; }

  // ------------------------------------------------------------ the profile
  get saves() { return this.c.saves && this.c.saves.enabled && this.c.saves.current ? this.c.saves : null; }
  isDone(q) { const s = this.saves; return s ? !!(s.current.side && s.current.side.done && s.current.side.done[q.id]) : this.doneNow.has(q.id); }
  cards() { const s = this.saves; return s ? ((s.current.side && s.current.side.cards) || []) : [...this.doneNow]; }

  // ------------------------------------------------------------ when
  get hold() { return !!this.active || this.talk.on || !!this.run; }
  get owns() { return this.talk.on || !!this.run; }
  // a game that shows the island from the air (minigames/flygtur.js): its life goes on meanwhile (game/update.js)
  get world() { return !!(this.run && this.run.game && this.run.game.world); }
  // where such a game will be in a few seconds, for the island's streaming (city.js setLead), or null
  lead() { const g = this.run && this.run.game; return g && g.lead ? g.lead() : null; }

  // can a quest begin now (the calm steps, nothing hunting her)
  open() {
    this.hunted = false;
    if (this.active || this.run) return false;
    const m = this.c.main && this.c.main();
    if (m && m.mission && m.result !== 'won') {
      if (m.result) return false;
      const ok = SIDE.OPEN[m.mission.id];
      if (!m.mission.sideOpen && (!ok || !ok.includes(m.step))) return false;
    }
    const h = this.c.hero();
    if (!h || h.dead) return false;
    for (const d of this.c.dinos()) {
      if (d.dead || d.removed || !SIDE.HUNTING.has(d.state)) continue;
      if (dist2(d.pos.x, d.pos.z, h.pos.x, h.pos.z) < SIDE.HUNT_R) { this.hunted = true; return false; }
    }
    return true;
  }

  // ------------------------------------------------------------ each frame
  update(dt, ctx) {
    this.t = ctx.t;
    if (!this.group.visible) this.group.visible = true;   // (hidden while the ferry had the frame, ferryflow.js)
    if (this._ferryHid) { for (const c of this._ferryHid) c.visible = true; this._ferryHid = null; }
    if (!this.ready) return;
    const h = ctx.hero;
    const open = this.open();
    this.isOpen = open;
    this._places();
    if (this.quay.length) this.seeOff(dt, ctx.hero);
    // the people: the givers call while their quest can be taken; drawn near and in view (npc.js cull)
    const cam = this.c.camera;
    if (cam) { cam.updateMatrixWorld(); _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); }
    const camAt = cam ? cam.getWorldPosition(_ca) : null;
    for (const n of this.npcs.values()) {
      // (one who stands on the quay to see her off keeps the place and the wave: hjalp_missions.js)
      if (n.onQuay) n.calling = false;
      else if (n.spec.giver && !this.active) {
        n.calling = open && !this.isDone(n.quest) && n.quest._there !== false;
        // a hunt near her: they crouch where they stand (why nobody wants to talk now), and stand up after
        const want = this.hunted ? 'crouch' : n.restPose;
        if (n.base !== want && !n.walk) n.pose(want);
      }
      else if (n.spec.giver && this.active && this.active.q !== n.quest) n.calling = false;
      n.update(dt, { t: ctx.t, hero: h });
      n.cull(camAt, _fr);
    }
    this._cullSets(camAt);
    for (const x of this.extras) if (x.update) x.update(dt, ctx);
    if (this.hold) this._holdDinos();
    // the running quest
    if (this.active && !this.owns) this._tickQuest(dt, ctx);
    this._target(h);
    // (from up on a roof the street's markers would show through the roof under her: takflyg/index.js)
    this._markers(dt, ctx.t, this.c.phase() === 'play' && !this.owns && !(h && h.aloft));
  }

  // The triangle over everyone she can get a task from now, or has to talk
  // to next in the running one (docs/sidouppdrag.md, Vad hon ser).
  _marked(n) {
    if (!n.model.visible) return false;
    const A = this.active;
    if (!A) {
      if (!(n.spec.giver && n.calling)) return false;
      // the main line may point at one alone (hjalp_missions.js only: the priest, until she has helped
      // somebody). The others can still be talked to and their quests taken: it is the triangle that waits.
      const main = this.c.main && this.c.main(), mm = main && main.mission;
      const only = mm && mm.only ? mm.only(main) : null;
      return !only || !n.quest || n.quest.id === only;
    }
    const s = A.M.mission && A.M.mission.steps[A.M.step];
    if (!s) return false;
    if (s.talk && s.talk.who === n.name) return true;
    if (s.talks && s.talks[n.name]) return !(A.M.flags.talkedTo && A.M.flags.talkedTo[n.name]);
    return false;
  }
  _markers(dt, t, live) {
    const cam = this.c.camera;
    for (const n of this.npcs.values()) {
      const on = live && this._marked(n);
      if (!n.marker) { if (!on) continue; n.marker = new QuestMarker(this.group); }
      const v = n.headWorld(_v);
      n.marker.update(dt, { t, camera: cam, on, near: this.target === n, x: n.pos.x, y: v.y + 0.14, z: n.pos.z });
    }
  }

  // The quests' sets in the street (Bashqim's stand and van, the chairs, the fishing, Järnpojken's) drawn
  // only within SET_FAR of the camera (granskningen 2026-11-22 and the baked visibility: the stand at
  // Munkbron was drawn with its shadows from Stortorget 250 m away, behind the houses; the baking covers
  // the tiles, not these). camAt null (a talk or a minigame has the frame): all drawn as before.
  _cullSets(camAt) {
    for (const q of this.quests) {
      const w = q._setWrap;
      if (!w) continue;
      const vis = !camAt || Math.hypot(camAt.x - q._setAt.center.x, camAt.z - q._setAt.center.z) - q._setAt.radius < SET_FAR;
      if (w.visible !== vis) w.visible = vis;
    }
  }

  // A quest with when(side) false is not there now (Den Gyldene Freden while
  // Källaren runs, quests/freden.js): its people and its set away until it is.
  _places() {
    for (const q of this.quests) {
      if (!q.when || (this.active && this.active.q === q)) continue;
      let there = true;
      try { there = !!q.when(this); } catch (e) { there = true; }
      if (q._there === there) continue;
      q._there = there;
      for (const n of this.npcs.values()) if (n.quest === q) { if (there) this._home(n); else { n.model.visible = false; n.calling = false; } }
      if (q._set) q._set.visible = there;
      this.c.log({ type: 'side', name: there ? 'there' : 'away', id: q.id });
    }
  }

  // a talk or a side minigame has the frame (game/update.js)
  frame(dt, ctx) {
    this.t = ctx.t;
    const run = this.run;
    if (run) {
      run.update(dt);
      // (a game may put her out itself in its update, dyk.js: then the run is already taken away)
      if (this.run === run && run.finished && run._sideDone) run._sideDone();
    }
    if (this.talk.on) this.talk.frame(dt);
    for (const n of this.npcs.values()) { n.update(dt, { t: ctx.t, hero: ctx.hero, always: true }); n.cull(null); }
    this._cullSets(null);
    this._holdDinos();
    if (this.active) this._tickQuest(dt, ctx);
    this._target(null);
    this._markers(dt, ctx.t, false);
  }

  _tickQuest(dt, ctx) {
    const A = this.active, M = A.M;
    M.update(dt, { t: ctx.t, hero: ctx.hero, dinos: [], input: {} });
    // she left a minigame that no talk leads to (missions.js leftGame): the quest is dropped, nothing
    // is counted, and the person who gave it has it to give again
    if (M.leftGame) { const q = A.q; this.cancel('left'); for (const n of this.npcs.values()) if (n.quest === q) this._home(n); return; }
    if (M.result === 'ending' || M.result === 'won') this._complete();
  }

  // no dinosaurs while a quest runs or she talks; the evening's mission stands still
  _holdDinos() {
    for (const d of this.c.dinos().slice()) if (!d.boss) this.c.removeDino(d);
    const m = this.c.main && this.c.main();
    if (m) m.hero = null;         // its paper trail rests (missions.js _trail: off without her)
  }

  // The ferry has the frame (game/ferryflow.js): nothing of the quests is drawn from the water, except
  // the ones who stand on the quay to see her off (hjalp_missions.js): they wave until the island is torn down.
  ferryFrame(dt, hero) {
    if (!this.quay.length) { if (this.group.visible) this.group.visible = false; return; }
    if (!this._ferryHid) {
      const keep = new Set(this.quay.map((n) => n.model));
      this._ferryHid = [];
      for (const c of this.group.children) if (!keep.has(c) && c.visible) { c.visible = false; this._ferryHid.push(c); }
    }
    this.bye = 'go';
    this.seeOff(dt, hero);
    for (const n of this.quay) { n.model.visible = true; n.update(dt, { t: this.t, hero, always: true }); }
  }

  // The ones on the quay (hjalp_missions.js gather) turn to her wherever she is, on the quay or on the deck,
  // and wave her off: a wave now and then as she comes down to them (this.bye 'come'), none in the quiet by
  // the water ('quiet': they stand with her while the ferry comes in), and one after the other from the
  // moment she is aboard ('go'). The wave is the one-shot gesture (npc.js), each at their own time.
  seeOff(dt, hero) {
    if (!hero) return;
    const B = SIDE.BYE, mode = this.bye || 'come';
    // (she goes aboard: the first waves come at once, one after the other, not when their old pauses run out)
    if (this._byeWas !== mode) { this._byeWas = mode; if (mode === 'go') this.quay.forEach((n, i) => { n.byeT = 0.15 + i * 0.3 + Math.random() * 0.25; }); }
    for (const n of this.quay) {
      const d = Math.hypot(hero.pos.x - n.pos.x, hero.pos.z - n.pos.z);
      n.look = hero;
      if (d > 1.5) n.face(hero.pos.x, hero.pos.z);
      if (n.byeT == null) n.byeT = Math.random() * 2.5;
      if (mode === 'quiet' || n.once || n.walk) continue;
      if (mode === 'come' && d > B.NEAR) continue;
      n.byeT -= dt;
      if (n.byeT > 0) continue;
      n.gesture('wave');
      n.byeN = (n.byeN || 0) + 1;
      const r = mode === 'go' ? B.GO : B.COME;
      n.byeT = 2.4 + r[0] + Math.random() * (r[1] - r[0]);   // (2.4 s: the wave itself, npc.js)
    }
  }

  // ------------------------------------------------------------ the quests' extras (sido/apple.js)
  restore() { for (const x of this.extras) if (x.restore) x.restore(); }
  _taking() { if (this.owns) return null; for (const x of this.extras) if (x.can && x.can()) return x; return null; }
  takeLabel() { const x = this._taking(); return x && x.label ? x.label() : null; }
  take() { const x = this._taking(); return x ? !!x.act() : false; }

  // ------------------------------------------------------------ talking
  // E, a tap on the person or the prompt
  interact(name) {
    const n = this.npcs.get(name);
    if (!n || this.talk.on || this.run) return false;
    const A = this.active;
    // the running quest's talk step with this person
    if (A) {
      const s = A.M.mission && A.M.mission.steps[A.M.step];
      if (s && s.talk && s.talk.who === name) {
        this._talk(n, async (T) => { await s.talk.fn(T, A.M); }).then(() => { A.M.flags.talked = true; });
        return true;
      }
      // a step with several people to talk to (Lena's children: talks { name: fn })
      if (s && s.talks && s.talks[name]) { this._talk(n, async (T) => { await s.talks[name](T, A.M, n); (A.M.flags.talkedTo = A.M.flags.talkedTo || {})[name] = true; }); return true; }
      const busy = A.q.busy && A.q.busy[name];
      if (busy || n.quest === A.q) { this._talk(n, async (T) => { await T.say(busy || (n.quest === A.q ? GENERIC_LINES.busyOwn : GENERIC_LINES.busyOther)); }); return true; }
      return false;
    }
    const q = this.giverOf.get(name);
    if (!q) return false;
    if (!this.isOpen || q._there === false) return false;
    // (a done quest's talk may hand back a minigame step to play once more for fun, nothing counted: flygturen.js)
    if (this.isDone(q)) { this._talk(n, async (T) => { if (q.again) return q.again(T, this); await T.say(GENERIC_LINES.again); }).then((r) => { if (r && r.type === 'minigame' && r.spot && !this.active && !this.run) this._minigame(r.game, r, q); }); return true; }
    this._talk(n, async (T) => q.offer(T, this)).then((yes) => { if (yes) this.accept(q); else this.c.log({ type: 'side', name: 'declined', id: q.id }); });
    return true;
  }

  async _talk(n, fn) {
    const h = this.c.hero();
    this.c.setPhase('talk');
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    this._holdDinos();
    this.talk.begin(n, h);
    let r;
    try { r = await fn(this.talk); } catch (e) { console.warn('side talk', e); }
    this.talk.end();
    this.c.setPhase('play');
    return r;
  }

  // ------------------------------------------------------------ a quest begins and ends
  accept(q) {
    if (this.active) return;
    const self = this;
    const mission = {
      id: q.id, name: q.name, place: q.place, tension: 0, dusk: null, floor: 0,
      checkpoint: () => { const g = self.at(q.giver.name); return { x: g.x, z: g.z, heading: 0 }; },
      goal: () => self.at(q.giver.name),
      setup: (M, how) => { if (q.setup) q.setup(M, how); },
      steps: q.steps,
    };
    const log = (e) => this.c.log({ ...e, type: e.type === 'mission' ? 'side' : e.type, quest: q.id });
    const M = new Missions({
      level: this.level, scene: this.c.scene, sound: this.c.sound, beacons: this.c.beacons, director: null, crowd: this.c.crowd, hide: null,
      rng: this.c.rng, log, setLine: this.c.setLine, onEnd: () => {}, onFail: null, dusk: null, spawn: null,
      teleport: this.c.teleport, minigame: (game, step) => this._minigame(game, step, q),
      list: [mission], places: () => q.P,
    });
    M.side = this; M.quest = q;
    // a talk step's place is where the person stands now
    for (const s of q.steps) if (s.talk && !s._at) { s._at = true; const who = s.talk.who; s.at = () => self.at(who); }
    for (const n of this.npcs.values()) n.calling = false;
    this.active = { q, M, P: q.P, t0: this.t };
    this.c.log({ type: 'side', name: 'accept', id: q.id });
    M.start(0, 'side');
  }

  async _complete() {
    const A = this.active;
    if (!A || A.closing) return;
    A.closing = true;
    const q = A.q;
    this.c.log({ type: 'side', name: 'done', id: q.id, t: +(this.t - A.t0).toFixed(1) });
    this.c.setLine('');
    const stars = (A.M.persist.minigames && Object.values(A.M.persist.minigames)[0]) || 0;
    const s = this.saves;
    if (s) s.sideDone(q.id, stars);
    else this.doneNow.add(q.id);
    // the postcard
    this.c.setPhase('talk');
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    const have = this.cards();
    if (q.card) await showCard({ ...q.card, id: q.id, place: q.place }, { n: have.length, of: QUESTS.length });
    // the main line counts it (hjalp_missions.js onSide: its goal line, its paper and the evening), and
    // the one she helped says who needs help next, in the talk as their other lines (no new thing on the screen)
    const main = this.c.main && this.c.main();
    const mm = main && main.mission;
    if (mm && mm.onSide) try { mm.onSide(main, q, this); } catch (e) { console.warn('side onSide', e); }
    let ho = null;
    if (mm && mm.handover) try { ho = mm.handover(main, q, this); } catch (e) { console.warn('side handover', e); }
    const hn = ho && ho.text ? this.npcs.get(ho.who) : null;
    if (hn && hn.model.visible && this.active === A) {
      this.c.log({ type: 'side', name: 'handover', id: q.id, who: ho.who, next: ho.next || null, named: !!ho.named });
      // (the postcard fades for 0.4 s after it is put away, vykort.js: the words come when it is gone, not through it)
      if (q.card) await new Promise((r) => setTimeout(r, 450));
      if (this.active === A) {
        this.talk.begin(hn, this.c.hero());
        try { await this.talk.say(ho.text); } catch (e) { console.warn('side handover talk', e); }
        this.talk.end();
      }
    }
    this.c.setPhase('play');
    // the people of the quest back home, the evening's line back
    this._drop(A.M);
    this.active = null;
    for (const n of this.npcs.values()) if (n.quest === q) this._home(n);
    // what the quest put in the world goes away again (quests/flaggkuppen.js: the flag, the ship, the sight)
    if (q.cleanup) try { q.cleanup(this); } catch (e) { console.warn(e); }
    const m = this.c.main && this.c.main();
    this.c.setLine(m ? m.line : '');
    if (q.after) try { q.after(this); } catch (e) { console.warn(e); }
  }

  // cancel the running quest (a new round, Försök igen, the area left)
  cancel(why = 'reset') {
    if (this.run) { const r = this.run; this.run = null; r.cancel(); }
    if (this.talk.on) this.talk.end();
    if (this.active) {
      const q = this.active.q;
      this._drop(this.active.M);
      this.active = null;
      if (q.cleanup) try { q.cleanup(this); } catch (e) { console.warn(e); }
      this.c.log({ type: 'side', name: 'cancel', id: q.id, why });
      const m = this.c.main && this.c.main();
      this.c.setLine(m ? m.line : '');
    }
  }
  // the quest's beacons away, its paper trail too (missions.js keeps that one outside its scopes)
  _drop(M) {
    try { M._clearWorld('side'); } catch (e) { console.warn(e); }
    if (M._trailId != null && this.c.beacons) { this.c.beacons.remove(M._trailId, 0); M._trailId = null; }
  }
  reset() { this.cancel('reset'); this.bye = 'come'; for (const n of this.npcs.values()) { this._home(n); n.byeT = null; n.byeN = 0; } for (const q of this.quests) q._there = undefined; for (const x of this.extras) if (x.reset) x.reset(); }

  // ------------------------------------------------------------ side minigames
  _minigame(game, step, q) {
    const sp = step.spot(q.P);
    if (!sp) { this.c.log({ type: 'side', name: 'minigame_no_spot', game }); return null; }
    const hero = this.c.hero();
    // the roof flight (?takflyg=1, takflyg/index.js): the flight from Kastellet is its game, and one that is in the air
    // already (it has been over Gamla stan, and this island was built again under it) comes back into this adventure
    const tf = game === 'flygtur' && this.c.takflyg ? this.c.takflyg() : null;
    const back = tf ? tf.flying() : null;
    if (tf) game = 'takflyg';
    // where she stood: back there if she leaves the game (Escape or the cross)
    const from = back ? back._from : hero ? { x: hero.pos.x, z: hero.pos.z, h: hero.heading / DEG } : null;
    if (hero && this.c.teleport && !back) this.c.teleport(sp.stand.x, sp.stand.z, sp.stand.h);
    if (hero && !step.keepHero) hero.model.visible = false;
    if (step.hide) for (const nm of step.hide) { const n = this.npcs.get(nm); if (n) n.model.visible = false; }
    const bot = new URLSearchParams(location.search).get('minibot');
    const run = back || new MinigameRunner({
      scene: this.c.scene, camera: this.c.camera, origin: new THREE.Vector3(sp.x, 0, sp.z), heading: sp.rot || 0, full: false,
      sound: this.c.sound, parent: document.body, inputEl: this.c.canvas || window, log: this.c.log, rng: this.c.rng, bot: bot || null,
      hero, heroKind: hero ? hero.kind : 'tjej', npcs: this.npcs, side: this, P: q.P, spot: sp,
    });
    this.run = run;
    this.c.setPhase('minigame');
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    if (!back) run.start(game).catch((e) => { console.warn('side minigame', game, e); run.state = 'done'; run.result = { game, stars: 3, score: 1, passed: true, detail: { error: String(e) } }; });
    const done = () => {
      if (this.run !== run) return;
      this.run = null;
      if (!step.free) this.results[q.id] = run.result ? { stars: run.result.stars, score: run.result.score, detail: run.result.detail } : null;
      if (hero) { hero.model.visible = true; if (hero.unscript) hero.unscript(); }
      if (step.hide) for (const nm of step.hide) { const n = this.npcs.get(nm); if (n) n.model.visible = true; }
      const to = run.left && from ? from : sp.exit;
      if (hero && this.c.teleport) this.c.teleport(to.x, to.z, to.h);
      this.c.setPhase('play');
    };
    run._sideDone = done; run._from = from;
    // (the runner's own two, kept on it: a flight that comes back is wrapped once more, round the same ones)
    const cancel = run._cancel0 || (run._cancel0 = run.cancel.bind(run)), skip = run._skip0 || (run._skip0 = run.skip.bind(run));
    run.cancel = () => { cancel(); done(); };
    run.skip = (s) => { skip(s); done(); };
    if (tf) tf.hosted(run, this, step, q);
    return run;
  }

  // ------------------------------------------------------------ the prompt, the keys and the taps
  _prompt() {
    const el = document.createElement('div');
    el.className = 'side-prompt';
    el.innerHTML = '<b>E</b>';
    el.hidden = true;
    const st = document.createElement('style');
    // the key to press, small beside the triangle (the triangle is the sign: sido/marker.js); none on a touch screen
    keyCapCss();
    st.textContent = `.side-album { margin-top: 14px; font: 700 20px "Avenir Next", Avenir, Arial, sans-serif; padding: 10px 22px; border-radius: 22px; border: 0; background: #ffd36a; color: #3b2a1d; cursor: pointer; }`;
    document.head.appendChild(st);
    document.body.appendChild(el);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.target) this.interact(this.target.name); });
    this.promptEl = el;
    this._promptCss = st;
  }

  // who she could talk to: the nearest person within PROMPT_R in front of her, whose talk makes sense now
  _target(h) {
    let best = null;
    const play = h && this.c.phase() === 'play' && !this.owns && !h.aloft;      // (not from up on a roof: takflyg/index.js)
    if (play) {
      let bd = SIDE.PROMPT_R;
      for (const n of this.npcs.values()) {
        if (!n.model.visible || !this._talkable(n)) continue;
        const d = dist2(n.pos.x, n.pos.z, h.pos.x, h.pos.z);
        if (d < bd) { bd = d; best = n; }
      }
    }
    this.target = best;
    const el = this.promptEl;
    // (one E at a time: a thing she can take here has its own, and E takes it first)
    if (!best || this._taking()) { if (!el.hidden) el.hidden = true; return; }
    const sc = this._markScreen(best);
    if (!sc) { el.hidden = true; return; }
    el.hidden = false;
    el.style.left = (sc.x + sc.r * 0.75 + 10).toFixed(0) + 'px';
    el.style.top = sc.y.toFixed(0) + 'px';
    el.title = this._word(best);
  }
  // the triangle's place on the screen (px), with the ground's lift under the person
  _markScreen(n) {
    if (!n.marker || !n.marker.root.visible) {
      const v = n.headWorld(_v);
      v.y += 0.6 + (this.c.lift ? this.c.lift(v.x, v.z) : 0);
      v.project(this.c.camera);
      return v.z > 1 ? null : { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, r: 24 };
    }
    const L = this.c.lift ? this.c.lift(n.pos.x, n.pos.z) : 0;
    n.marker.root.position.y += L;
    const sc = n.marker.screen(this.c.camera);
    n.marker.root.position.y -= L;
    return sc;
  }
  _talkable(n) {
    const A = this.active;
    if (A) {
      const s = A.M.mission && A.M.mission.steps[A.M.step];
      if (s && s.talk && s.talk.who === n.name) return true;
      if (s && s.talks && s.talks[n.name]) return true;
      return n.quest === A.q && !!n.spec.giver;
    }
    if (!n.spec.giver) return false;
    // only when a quest could begin (a talk takes the dinosaurs away: never in the middle of a hunt)
    return this.isOpen;
  }
  _word(n) { return n.spec.prompt || 'Prata'; }

  _keys() {
    this._kd = (e) => {
      if (e.repeat || this.c.phase() !== 'play') return;
      // a thing she has just been offered and stands by goes before the talk (the apple: Bashqim is 2 m away)
      if (e.code === 'KeyE' && this._taking()) { e.preventDefault(); e.stopImmediatePropagation(); this.take(); }
      else if (e.code === 'KeyE' && this.target) { e.preventDefault(); e.stopImmediatePropagation(); this.interact(this.target.name); }
      else if (e.code === 'KeyV') { e.preventDefault(); this.album(); }
    };
    addEventListener('keydown', this._kd, true);
    // a tap on the person (touch): the people's screen boxes
    this._pd = (e) => {
      if (e.pointerType === 'mouse' || this.c.phase() !== 'play' || !this.target) return;
      const n = this.target, a = n.headWorld(_v).clone(), b = _v2.set(n.pos.x, 0, n.pos.z);
      const L = this.c.lift ? this.c.lift(n.pos.x, n.pos.z) : 0;
      a.y += L + 0.25; b.y += L;
      a.project(this.c.camera); b.project(this.c.camera);
      const x = (e.clientX / innerWidth) * 2 - 1, y = -(e.clientY / innerHeight) * 2 + 1;
      const w = Math.max(0.06, Math.abs(a.y - b.y) * 0.35 * innerHeight / innerWidth);
      const sc = this._markScreen(n);
      const onMark = sc && Math.hypot(e.clientX - sc.x, e.clientY - sc.y) < Math.max(44, sc.r * 1.4);
      // a person nearer the camera than she is (behind her, when she has turned to walk away) fills half the
      // screen: the thumb that lands there is the stick's, not a tap on the person. The triangle still counts.
      const cam = this.c.camera.position, h = this.c.hero();
      const behind = h && dist2(cam.x, cam.z, n.pos.x, n.pos.z) < dist2(cam.x, cam.z, h.pos.x, h.pos.z) - 0.3;
      if (onMark || (!behind && x > Math.min(a.x, b.x) - w && x < Math.max(a.x, b.x) + w && y > Math.min(a.y, b.y) && y < Math.max(a.y, b.y))) {
        e.preventDefault(); e.stopImmediatePropagation();
        this.interact(n.name);
      }
    };
    addEventListener('pointerdown', this._pd, true);
  }

  // the album of postcards (V in play, or the button on the pause screen)
  album() {
    if (this._albumOpen) return;
    if (this.c.phase() === 'play' && this.c.pause) this.c.pause(true);
    this._albumOpen = openAlbum(QUESTS.filter((q) => q.card).map((q) => ({ ...q.card, id: q.id, place: q.place })), this.cards(), { onClose: () => { this._albumOpen = null; } });
  }
  _albumButton() {
    const p = document.getElementById('paused');
    if (!p || p.querySelector('.side-album')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'side-album'; b.textContent = 'Vykort';
    b.addEventListener('click', (e) => { e.stopPropagation(); this.album(); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    const box = p.querySelector('div') || p;
    box.appendChild(b);
    this.albumBtn = b;
  }

  // ------------------------------------------------------------ for the tests (hooks.js __game.side())
  state() {
    const A = this.active;
    return {
      ready: this.ready, open: !!this.isOpen, hold: this.hold, owns: this.owns,
      target: this.target ? this.target.name : null, prompt: !this.promptEl.hidden,
      mark: this.target ? this._markScreen(this.target) : null,      // the target's triangle on the screen (px)
      active: A ? { id: A.q.id, step: A.M.step, type: A.M.mission.steps[A.M.step] && A.M.mission.steps[A.M.step].type, line: A.M.line, flags: { ...A.M.flags } } : null,
      run: this.run ? { game: this.run.name, state: this.run.state } : null,
      talk: this.talk.state(),
      results: { ...this.results }, cards: this.cards(), done: this.quests.filter((q) => this.isDone(q)).map((q) => q.id),
      quests: this.quests.map((q) => q.id),
      npcs: [...this.npcs.values()].map((n) => ({ name: n.name, x: +n.pos.x.toFixed(1), z: +n.pos.z.toFixed(1), visible: n.model.visible, calling: n.calling, clip: n.cur, marker: !!(n.marker && n.marker.root.visible && n.marker.on) })),
      voices: this.voices.state(),
      extras: Object.fromEntries(this.extras.filter((x) => x.state).map((x) => [x.id, x.state()])), take: this.takeLabel(),
    };
  }

  dispose() {
    this.cancel('dispose');
    for (const x of this.extras) if (x.dispose) x.dispose();
    this.extras.length = 0;
    this.voices.stop();
    for (const n of this.npcs.values()) { if (n.marker) n.marker.dispose(); n.dispose(); }
    this.npcs.clear();
    for (const q of this.quests) if (q._things) { const T = thingsOf(this.level.nav); if (T) T.remove(q._things); q._things = null; }
    this.c.scene.remove(this.group);
    this.talk.dispose();
    this.promptEl.remove();
    if (this.albumBtn) this.albumBtn.remove();
    removeEventListener('keydown', this._kd, true);
    removeEventListener('pointerdown', this._pd, true);
    if (A_SIDE.cur === this) A_SIDE.cur = null;
  }
}
const A_SIDE = { cur: null };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const SET_FAR = 120;   // m from the camera to a set's edge: drawn no further (cullSets)
// The sphere round a set for cullSets: round what is shown of it. A part that is hidden until the quest
// puts it somewhere (Mogges' box of fish, made at the origin) does not count: with it the sushi bar's
// sphere reached from Munkbron to the middle of the island (radius 110 m) and its 249 meshes were drawn,
// with shadows, from Stortorget and Västerlånggatan 200 m off behind the houses (2026-12-12, 156 of 590
// draws a frame at Stortorget). A set with nothing shown is measured whole, as before.
const _sb = new THREE.Box3(), _sm = new THREE.Box3();
function setBounds(set) {
  set.updateWorldMatrix(true, true);
  _sb.makeEmpty();
  set.traverseVisible((o) => {
    if (!o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    _sb.union(_sm.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  });
  if (_sb.isEmpty()) _sb.setFromObject(set);
  return _sb.getBoundingSphere(new THREE.Sphere());
}
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _ca = new THREE.Vector3();
export { DEG, headingOf };
