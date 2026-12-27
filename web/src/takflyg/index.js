// The roof flight (docs/takflyg.md): a prototype behind ?takflyg=1. Kim 2026-12-27, of what makes a child
// fly a fourth time: "att hon blir anfallen av dinosar i luften och kan landa på hustak i gamla stan och
// där uppe är det fler uppdrag."
//
// The flight from Kastellet's top (minigames/flygtur.js) is a side quest's minigame, and both it and the
// pterosaur she rides belong to Skeppsholmen: an area that is torn down when another is built
// (game/area.js). This is the part of the roof flight that lives across the areas (W.takflyg, made at
// boot with the switch):
//   * it carries the flight's run while Gamla stan is built under it over Strömmen, and back again
//     (swap: the ferry's way, enterRegion, with the flight going on meanwhile), and gives the run back to
//     the island's side quests when Skeppsholmen stands again (sido/index.js _minigame: flying());
//   * it has the frame while the flight is its own (game/update.js: owns, frame), as the ferry has;
//   * on a roof in Gamla stan the flight rests and the game is the ordinary one with the roofs' rules
//     (roofs.js, hero.js alt, camera/roof.js): onRoof. The pterosaur waits folded; E by it (the touch
//     button the side quests use) and she flies again. While she is up there the street's game waits
//     (hold): no dinosaur comes, none sees her, the area's mission stands still.
// The flight itself is minigames/takflyg.js; what comes at her in the air is takflyg/anfall.js.
// Everything one may want to change is in TAKHOST below and in TAKFLYG (minigames/takflyg.js).

import * as THREE from 'three';
import { A, G, ROUND, W, heard, log, setGoalLine } from '../game/state.js';
import { enterRegion } from '../game/area.js';
import { removeDino } from '../game/animals.js';
import { camera } from '../game/render.js';
import { indoorLight, updateView } from '../game/camera/common.js';
import { roofCamOff, roofCamState } from '../game/camera/roof.js';
import { groundAt } from '../terrain.js';
import { damp, dist2 } from '../util.js';
import { Roofs } from '../roofs.js';
import { loadField } from '../flygtur/falt.js';
import { WideField } from './falt.js';
import { keyCapCss } from '../sido/marker.js';

export const TAKHOST = {
  CITY: '/assets/city/',      // Gamla stan's files (the roofs' heights are fetched before the island stands)
  ASHORE: [295, -60, 80],     // Gamla stan: where she stands (hidden) when the island is built under the flight, and where she is put if she leaves the flight over it: Skeppsbron
  MOUNT_R: 3.4,               // m from the pterosaur's feet: this near, E takes her up on it again
  STAR_R: 1.1,                // m: she has the star on the roof when she stands this near it
  WORD: 'Flyg',               // the touch button's word by the pterosaur
  REJOIN_TRIES: 150,          // times 200 ms: how long the island's side quests are waited for when Skeppsholmen stands again
};

const _v = new THREE.Vector3();

export class TakflygHost {
  constructor() {
    this.run = null;            // the flight's runner (minigames/index.js), whoever has its frame
    this.side = null;           // the island's side quests while the run is theirs
    this.step = null; this.q = null; this.quest = null;
    this.own = false;           // the run is ours: the island it began on is gone, or is being built
    this.swapping = null;       // the area being built under the flight
    this.swapT = -1e9;          // G.t when the last swap began
    this.onRoof = false;
    this.near = false;          // she stands by the pterosaur on the roof
    this.roofs = null;          // roofs.js, Gamla stan's (false: none baked)
    this.wide = null;           // takflyg/falt.js: kept between flights (the heights do not change; false: an area's are not baked)
    this.stats = { swaps: [], perches: 0, mounts: 0, left: 0, hurts: 0 };
    this._prompt();
    this._keys();
    if (typeof window !== 'undefined') window.__takflyg = this;
  }

  // ------------------------------------------------------------ whose frame it is
  get game() { return this.run && this.run.game ? this.run.game : null; }
  get region() { return A.region ? A.region.id : null; }
  // the frame is ours (game/update.js): the flight in the air, off the island it began on
  get owns() { return this.own && !!this.run && !this.onRoof; }
  // the street's game waits: on the roofs, and while the flight is ours
  get hold() { return this.onRoof || (this.own && !!this.run); }
  // a flight that is in the air (sido/index.js _minigame: it comes back into the island's adventure)
  flying() { return this.own && this.run && !this.run.finished && !this.onRoof ? this.run : null; }
  // the island's side quests have (or have again) the flight
  hosted(run, side, step, q) {
    this.run = run; this.side = side; this.step = step; this.q = q; this.own = false;
    this.quest = { id: q.id, active: !!side.active, si: side.active ? side.active.M.si : 0 };
    // (a flight that came back: the island's new side quests are its own again)
    run.ctx.side = side;
    if (run.game && run.game.ctx) run.game.ctx.side = side;
    log({ type: 'takflyg', name: 'hosted', quest: q.id, back: !!run.game });
  }

  // ------------------------------------------------------------ what the flight asks for
  // the edge round both areas (takflyg/falt.js), or null where an area's heights are not baked
  async field(level) {
    if (this.wide === undefined || this.wide === null) this.wide = (await WideField.load(level.water)) || false;
    return this.wide || null;
  }
  // Gamla stan's roofs (roofs.js), or null where they are not baked
  async roofsLoad() {
    if (this.roofs === null) this.roofs = (await Roofs.load(TAKHOST.CITY)) || false;
    return this.roofs || null;
  }
  tower() { return A.kastell && A.kastell.odla ? A.kastell.odla : null; }
  hero() { return W.hero; }
  terr() { return G.terrLift || 0; }
  // one of them reached her: the picture's hurt flash, as a bite's on the street (round.js damageHero). Nothing is lost.
  hurt(p = null) {
    G.hurtFlash = 1; this.stats.hurts++;
    if (W.sound && p) W.sound.play('hero_hurt', { x: p.x, y: p.y - this.terr(), z: p.z }, { force: true });
  }

  // ------------------------------------------------------------ the other area built under the flight
  // to: 'gamla_stan' | 'skeppsholmen'. at: [x, z] where she comes in over its shore.
  async swap(to, at) {
    if (this.swapping || !this.run || this.region === to) return false;
    const run = this.run, game = this.game, side = this.side, t0 = performance.now();
    this.swapping = to; this.swapT = G.t;
    // out of the island's side quests: they are torn down with it, and the flight is not theirs to end
    if (side) {
      if (side.active && side.active.M) { this.quest = { id: side.active.q.id, active: true, si: side.active.M.si }; if (side.active.M.mg === run) side.active.M.mg = null; }
      if (side.run === run) side.run = null;
    }
    this.side = null; this.own = true;
    if (game) game.leaving(this.region);
    // where this area's missions were, so they go on there when she comes back (as the ferry: ferryflow.js)
    if (A.missions) W.areaMissions[A.region.id] = { index: A.missions.index, done: A.missions.done };
    log({ type: 'takflyg', name: 'swap', to });
    // (the island is torn down after this frame: it is called from inside the frame of the island's own side quests)
    await Promise.resolve();
    let ms = -1;
    try { ms = await enterRegion(to, { at }); } catch (e) { console.error('takflyg: området kunde inte byggas', e); }
    if (this.run !== run) { this.swapping = null; return false; }   // she left the flight meanwhile (_finished waits for this)
    // the new area's round, as off the ferry (round.js arriveAshore), and then the flight again
    const sp = run.ctx && run.ctx.spot, p = to === 'gamla_stan' ? { x: TAKHOST.ASHORE[0], z: TAKHOST.ASHORE[1], heading: TAKHOST.ASHORE[2] * Math.PI / 180 } : sp && sp.exit ? { x: sp.exit.x, z: sp.exit.z, heading: (sp.exit.h || 0) * Math.PI / 180 } : { x: A.level.data.spawn.hero.pos[0], z: A.level.data.spawn.hero.pos[1], heading: 0 };
    this._quiet();
    try { if (ROUND.ashore) ROUND.ashore(p); } catch (e) { console.warn('takflyg: i land', e); }
    // the street's game waits while she is in the air and on the roofs: the round's first dinosaurs are taken away
    // again, and none comes (hold). They come as always when she stands on the street (_finished).
    for (const d of W.dinos.slice()) removeDino(d);
    W.dinos = [];
    if (W.story && W.story.active) W.story.cancel();
    G.phase = 'minigame';
    if (W.hero) W.hero.model.visible = false;
    if (to === 'gamla_stan') {
      try {
        await this.roofsLoad();
        if (this.wide && !this.wide.has('gamla_stan')) this.wide.set('gamla_stan', await loadField(A.level));
      } catch (e) { console.warn('takflyg: Gamla stans höjder', e); }
    }
    this.swapping = null;
    this.stats.swaps.push({ to, ms, wall: Math.round(performance.now() - t0) });
    if (game && this.run === run) game.arrived(to);
    if (to !== 'gamla_stan') this._rejoin(run);
    if (game && game.line) this.line(game.line);
    return true;
  }

  // Skeppsholmen stands again: the flight goes back into its adventure there once the island's people are in
  // (they load after the area), as a shortcut begins a side quest at one of its steps (round.js takeShortcut)
  _rejoin(run) {
    const Q = this.quest, step = this.step;
    if (!Q || !step) return;
    let tries = TAKHOST.REJOIN_TRIES;
    const begin = () => {
      if (this.run !== run || run.finished || !this.own || this.region === 'gamla_stan' || this.swapping) return;
      const S = A.side, q = S && S.ready && S.quests.find((o) => o.id === Q.id);
      if (!q) { if (tries-- > 0) setTimeout(begin, 200); return; }
      const mem = run.game ? run.game.mem : null;
      try {
        if (Q.active) {
          S.accept(q);
          if (S.active) { if (mem) S.active.M.flags.flygtur = mem; S.active.M._startStep(Q.si); }
        } else S._minigame('flygtur', step, q);
      } catch (e) { console.warn('takflyg: äventyret kunde inte tas upp igen', e); }
      if (run.game && run.game.line) this.line(run.game.line);
    };
    begin();
  }

  // the goal line: the adventure's own where it runs, else the game's
  line(s) {
    const M = this.side && this.side.active && this.side.active.M;
    if (M && M.setLine) M.setLine(s); else setGoalLine(s);
  }

  // ------------------------------------------------------------ a frame that is ours (game/update.js)
  frame(dt) {
    const run = this.run, h = W.hero;
    // the ground under her (hidden): the picture lifts the camera by it, and the flight sets its camera by that
    if (h) { const g = A.level ? groundAt(h.pos.x, h.pos.z) : G.terrLift || 0; G.terrLift = G.terrLift == null || Math.abs(g - G.terrLift) > 2.5 ? g : damp(G.terrLift, g, 9, dt); }
    run.update(dt);
    if (this.run !== run) return;
    if (run.finished) { this._finished(run); return; }
    if (this.onRoof) return;                 // (it sat down this frame: the next one is the game's)
    const game = run.game, L = A.level;
    // over Gamla stan she follows under the flight, hidden: the island streams round her and its people are placed round her
    if (game && h && L && !this.swapping && this.region === 'gamla_stan' && game.pos) { h.pos.x = game.pos.x; h.pos.z = game.pos.z; }
    if (L) {
      if (L.setFocus) L.setFocus(h.pos.x, h.pos.z, camera.position.x, camera.position.z);
      if (L.setLead) L.setLead(game && game.lead ? game.lead() : null);
      if (typeof L.update === 'function') L.update(dt);
      indoorLight();
      updateView();
      if (A.crowd) A.crowd.update(dt, { t: G.t, hero: h, dinos: W.dinos, sound: W.sound, nav: L.nav, heard: heard.splice(0), camera, listener: { x: h.pos.x, z: h.pos.z } });
      if (A.farm) A.farm.update(dt, { t: G.t, hero: h, camera, held: true, ride: null });
      if (W.ferry) W.ferry.update(dt, { t: G.t, hero: h, camera, level: L });
    }
    W.beacons.update(dt, { t: G.t, camera, hero: h });
    if (A.dusk) A.dusk.update(dt);
    // (the hurt flash fades as on the street: update.js)
    if (G.hurtFlash > 0 && h) {
      G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2.5);
      const el = document.getElementById('vignette');
      if (el) el.style.opacity = Math.min(1, Math.max(0, Math.pow(1 - h.health / 100, 1.2) * 0.95 + G.hurtFlash * 0.45)).toFixed(3);
    }
    W.sound.setThreat(0);
    W.sound.setListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, camera.getWorldDirection(_v));
    W.sound.update(dt);
  }

  // The area's missions begin again where they were when it is built (round.js resumeMissions), and a mission that
  // begins says its name across the picture (announce.js): not over the flight. They say it again when the flight is over.
  _quiet() { const M = A.missions; if (M && M.onTitle) { this._title = { M, fn: M.onTitle }; M.onTitle = null; } }
  _loud() { const t = this._title; this._title = null; if (t && A.missions === t.M && !t.M.onTitle) t.M.onTitle = t.fn; }

  // the flight is over while it was ours (she left it with Escape or the cross, or it ended before the island's
  // adventure had it back): she stands on the ground where she is
  _finished(run) {
    if (this.swapping) return;               // (an area is half built: this frame again when it stands)
    this.run = null; this.own = false;
    this._offRoof(); this._loud();
    this.stats.left++;
    const h = W.hero, sp = run.ctx && run.ctx.spot;
    const to = this.region === 'gamla_stan' ? { x: TAKHOST.ASHORE[0], z: TAKHOST.ASHORE[1], h: TAKHOST.ASHORE[2] } : sp ? (run.left && run._from ? run._from : sp.exit) : null;
    if (h) { h.model.visible = true; if (h.unscript) h.unscript(); }
    if (to && typeof window !== 'undefined' && window.__game) window.__game.teleport(to.x, to.z, to.h);
    G.phase = 'play'; G.camSnap = true;
    const m = A.missions;
    setGoalLine(m ? m.line : '');
    log({ type: 'takflyg', name: 'ended', region: this.region, left: !!run.left });
  }

  // ------------------------------------------------------------ on a roof
  // The pterosaur has sat down (minigames/takflyg.js): she stands beside it and the game is hers.
  perch(pad, deg) {
    const h = W.hero, run = this.run, R = this.roofs;
    if (!h || !run || !R) return false;
    // (the flight is ours from here on, also when it sat down while the island's adventure had it: it never does on Skeppsholmen)
    this.onRoof = true; this.near = false;
    if (A.level) A.level.above = () => this.onRoof;     // level.js interiorAt: she is not in the rooms under her
    if (typeof window !== 'undefined' && window.__game) window.__game.teleport(pad.her.x, pad.her.z, deg);
    G.camSnap = false;                                  // (the roof's camera comes in from the flight's, camera/roof.js)
    h.alt = R.surface(pad.her.x, pad.her.z) || pad.y; h.rise = R.rise(h.pos.x, h.pos.z, h.alt); h._place();
    h.model.visible = true;
    G.phase = 'play';
    // the flight's own way out and its screen rest: Escape is the game's pause up here
    this._esc = run._esc || this._esc; if (run._unhook) run._unhook();
    this.stats.perches++;
    log({ type: 'takflyg', name: 'perch', x: +pad.x.toFixed(1), y: +pad.y.toFixed(1), z: +pad.z.toFixed(1) });
    return true;
  }
  _offRoof() {
    const h = W.hero;
    if (this.onRoof) roofCamOff();
    this.onRoof = false; this.near = false;
    if (A.level) A.level.above = null;
    if (h) { h.alt = 0; h.rise = 0; h._place(); }
    if (this.promptEl) this.promptEl.hidden = true;
  }
  // the touch button's word (game/touch.js), or null
  label() { return this.onRoof && this.near && G.phase === 'play' ? TAKHOST.WORD : null; }
  // E by the pterosaur: up on its back, and off the roof
  act() {
    const run = this.run, game = this.game, h = W.hero;
    if (!this.onRoof || !this.near || !run || !game || G.phase !== 'play') return false;
    this._offRoof();
    if (h) h.model.visible = false;
    G.phase = 'minigame';
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    if (this._esc && !run._esc) { run._esc = this._esc; addEventListener('keydown', run._esc, true); if (run.hud && run.hud.closeButton) run.hud.closeButton(() => run.leave()); }
    this.own = true;
    game.mount();
    this.stats.mounts++;
    log({ type: 'takflyg', name: 'mount' });
    return true;
  }

  // every frame of the ordinary game (game/update.js): the pterosaur that waits, the star up there, the E by it
  update(dt, ctx) {
    const run = this.run;
    if (!run) return;
    if (run.finished) {
      // (ended in the island's adventure, sido/index.js done; or left from the roof)
      if (this.own || this.onRoof) this._finished(run); else { this.run = null; this._offRoof(); this._loud(); }
      return;
    }
    if (!this.onRoof) return;
    const game = run.game, h = W.hero, R = this.roofs;
    if (!game || !h || !R) return;
    R.need(h.pos.x, h.pos.z);
    game.perchFrame(dt, camera);
    // the star on the roof: she walks to it
    const s = game.rstar;
    if (s && !s.taken && ctx.playing && dist2(h.pos.x, h.pos.z, s.x, s.z) < TAKHOST.STAR_R && Math.abs(h.alt - s.roof) < 2) {
      game.takeStar();
      if (h.pickup) h.pickup();
      G.pickup = true; G.pickupUntil = G.t + 1;
      if (W.sound) W.sound.play('star_pickup', null, { gain: 1 });
      log({ type: 'takflyg', name: 'star', id: s.id });
    }
    if (G.pickup && G.t > (G.pickupUntil || 0)) G.pickup = false;
    // by the pterosaur: the E beside it
    const P = game.P;
    this.near = ctx.playing && dist2(h.pos.x, h.pos.z, P.x, P.z) < TAKHOST.MOUNT_R;
    const el = this.promptEl;
    if (el) {
      let on = false;
      if (this.near) {
        const terr = G.terrLift || 0;
        _v.set(P.x, P.y + 1.6 - terr, P.z).project(ctx.camera);
        if (_v.z < 1) { on = true; el.style.left = ((_v.x * 0.5 + 0.5) * innerWidth + 26).toFixed(0) + 'px'; el.style.top = ((-_v.y * 0.5 + 0.5) * innerHeight).toFixed(0) + 'px'; }
      }
      if (el.hidden === on) el.hidden = !on;
    }
  }

  // the E beside the pterosaur: the side quests' own key cap (sido/marker.js), nothing new on the screen
  _prompt() {
    if (typeof document === 'undefined') return;
    keyCapCss();
    const el = document.createElement('div');
    el.className = 'side-prompt takflyg-prompt';
    el.innerHTML = '<b>E</b>';
    el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.act(); });
    this.promptEl = el;
  }
  _keys() {
    if (typeof addEventListener === 'undefined') return;
    addEventListener('keydown', (e) => {
      if (e.repeat || e.code !== 'KeyE' || !this.onRoof || !this.near || G.phase !== 'play') return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.act();
    }, true);
  }

  // ------------------------------------------------------------ for the tests (window.__takflyg)
  state() {
    const h = W.hero, g = this.game, r = (v) => (v == null || !isFinite(v) ? null : +v.toFixed(2));
    return {
      region: this.region, swapping: this.swapping, own: this.own, owns: this.owns, hold: this.hold, onRoof: this.onRoof, near: this.near, label: this.label(),
      hurt: r(G.hurtFlash), hurts: this.stats.hurts, health: h ? r(h.health) : null,
      t: r(G.t), phase: G.phase, running: !!this.run && !this.run.finished, hosted: !!this.side, quest: this.quest,
      prompt: !!(this.promptEl && !this.promptEl.hidden), swaps: this.stats.swaps.slice(), perches: this.stats.perches, mounts: this.stats.mounts, left: this.stats.left,
      hero: h ? { x: r(h.pos.x), z: r(h.pos.z), alt: r(h.alt), rise: r(h.rise), y: r(h.model.position.y), visible: h.model.visible, heading: r(h.heading * 180 / Math.PI) } : null,
      roofs: this.roofs ? this.roofs.state() : null, cam: roofCamState(),
      wide: this.wide ? { parts: Object.keys(this.wide.parts) } : null,
      game: g && g.state ? g.state() : null,
    };
  }
}
