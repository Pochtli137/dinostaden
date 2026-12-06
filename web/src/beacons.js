// Mission beacons in the world (docs/uppdrag.md 4 and 10.2, docs/uppdrag-bygge.md).
// What a mission wants the player to see is said with light, smoke and sound,
// never with a panel: cold white light and orange smoke mean "go here", red is
// a distress flare (it draws dinosaurs), warm yellow in a door is a house you
// can go into. The star never gets a beacon.
//
//   const b = new Beacons(scene, sound, { pointLight, spotLight });
//   const id = b.add({ kind: 'lamp', x, z });       // -> id
//   b.get(id)                                        // handle, see the kinds
//   b.remove(id, fadeSeconds);
//   b.setDusk(k);                                    // 0 day .. 1 night
//   b.update(dt, { t, camera, hero });
//   b.warm(renderer, camera)                         // compile the five programs at load
//
// Kinds (beacon_kinds.js): lamp, flare, heli, boat, window, radio, door,
// lantern, trail (the statue and the child's phone went with the nine
// missions, 2026-11-22). Materials, geometry and particles: beacon_parts.js.
// Cost: five shader programs for all beacons together (props, glow, beam,
// pool, particles), none per beacon; the two lights are made by main.js at
// load with intensity 0 and only moved and dimmed here, so the figures'
// programs are never rebuilt. Lightmapped level surfaces ignore realtime
// lights (level.js cuts them), so every pool of light on the street is an
// additive decal and every visible shaft a mesh.

import * as THREE from 'three';
import { DEG, Emitter, beamMaterial, box, clamp01, lerp, particleMaterial, poolMaterial, shaftGeometry } from './beacon_parts.js';
import { KINDS, paperGeometry } from './beacon_kinds.js';
import { thingsOf } from './obstacles.js';

const SOLID = new Set(['lamp']);   // the kinds whose kit stands on the ground where she walks

// ---------------------------------------------------------------- the beacons

let nextId = 1;

export class Beacons {
  constructor(scene, sound, { pointLight = null, spotLight = null, envTex = null } = {}) {
    this.scene = scene;
    this.envTex = envTex;        // the boat's (ferry.js buildFerry) reflections, as the game's ferry has them
    this.sound = sound;
    this.pointLight = pointLight;
    this.spotLight = spotLight;
    this.k = 0;
    this.t = 0;
    this.list = new Map();
    this.group = new THREE.Group();
    this.group.name = 'beacons';
    this.group.userData.cameraIgnore = true;
    scene.add(this.group);
    const pu = { uScale: { value: 600 }, uLight: { value: 1 } };
    const su = { uScale: pu.uScale, uLight: { value: 1 } };
    this.mats = {
      prop: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
      add: particleMaterial(THREE.AdditiveBlending, pu),
      smoke: particleMaterial(THREE.NormalBlending, su),
      beam: beamMaterial(),
      pool: poolMaterial(),
      paper: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    };
    this.mats.paper.name = 'beacon_paper';
    this.mats.prop.name = 'beacon_prop'; this.mats.glow.name = 'beacon_glow';
    this._dbs = new THREE.Vector2();
    const self = this;
    this._pointScale = function (renderer, scene_, camera) {
      renderer.getDrawingBufferSize(self._dbs);
      self.mats.add.uniforms.uScale.value = self._dbs.y / (2 * Math.tan((camera.fov || 50) * DEG / 2));
    };
    // One of everything, never seen: compiled by warm() or by the game's own
    // compile of the scene, so the first beacon builds no program.
    this._warm = new THREE.Group();
    this._warm.name = 'beacons_warm';
    const wg = box(0.1, 0.1, 0.1, 0xffffff);
    const wp = new THREE.PlaneGeometry(0.1, 0.1);
    this._warm.add(new THREE.Mesh(wg, this.mats.prop), new THREE.Mesh(wg, this.mats.glow),
      new THREE.Mesh(shaftGeometry(0.1, 0.1), this.mats.beam), new THREE.Mesh(wp, this.mats.pool),
      new Emitter(this, 1, true).points, new Emitter(this, 1, false).points, new THREE.InstancedMesh(paperGeometry(), this.mats.paper, 1));
    this._warm.position.set(0, -500, 0);
    this._warm.traverse((o) => { o.frustumCulled = false; });
    this.group.add(this._warm);
    this.stats = { calls: 0, ms: 0, ids: 0 };
    this.made = {};                 // kinds added so far (tests)
  }

  // Compile the beacon programs now (renderer.compile ignores the frustum),
  // then hide the warm-up meshes.
  warm(renderer, camera) {
    try { renderer.compile(this.scene, camera); } catch (e) { console.warn('beacons.warm', e); }
    this._warm.visible = false;
  }

  // One of every kind at (x, z), compiled with the scene and taken away
  // again (main.js at load, after warm): a kind's meshes can need a variant
  // of the shared materials that the warm-up meshes do not (the helicopter's
  // glow has vertex alphas: two programs built at its first showing,
  // measured in ihop.mjs). The shared materials keep those programs.
  warmKinds(renderer, camera, x = 0, z = 0) {
    const ids = [];
    for (const kind of Object.keys(KINDS)) {
      try { const id = this.add({ kind, x, z, warm: true }); if (id) ids.push(id); } catch (e) { /* a kind that needs more than a place */ }
    }
    // every part shown for the compile (a kind can start with parts hidden,
    // the helicopter's rotor until it spools up), the scene's lights as in play
    // Not solved: the helicopter's rotor (a transparent double-sided own
    // material) still builds two programs when it first shows (ihop.mjs).
    for (const id of ids) { const b = this.list.get(id); if (b) b.root.traverse((o) => { o.visible = true; }); }
    try { renderer.compile(this.scene, camera); } catch (e) { console.warn('beacons.warmKinds', e); }
    // kept, hidden and out of the list: a kind's own materials (cloned per
    // beacon) hold their programs only while some material uses them
    for (const id of ids) { const b = this.list.get(id); if (!b) continue; if (b.stop) b.stop(); b.root.visible = false; this.list.delete(id); }
    this.made = {};
    return ids.length;
  }

  add(spec) {
    const id = nextId++;
    const ctor = KINDS[spec.kind];
    if (!ctor) { console.warn('beacon kind ' + spec.kind); return null; }
    const b = ctor(this, spec, id);
    b.id = id; b.kind = spec.kind; b.spec = spec; b.alpha = 1; b.fade = 0; b.born = this.t;
    b.root.name = 'beacon_' + spec.kind + '_' + id;
    this.group.add(b.root);
    this.list.set(id, b);
    this.made[spec.kind] = (this.made[spec.kind] || 0) + 1;
    // kit that stands in the street (the floodlight's tripod and generator) is solid and in the
    // nav (obstacles.js; navOf: the area's nav, set by game/boot.js)
    if (SOLID.has(spec.kind) && !spec.warm && this.navOf) { const T = thingsOf(this.navOf()); if (T) { b.thing = T.track(b.root, { owner: 'uppdrag:' + spec.kind }); b.things = T; } }
    return id;
  }

  get(id) { const b = this.list.get(id); return b ? b.handle : null; }
  has(id) { return this.list.has(id); }
  kindOf(id) { const b = this.list.get(id); return b ? b.kind : null; }

  remove(id, fade = 1) {
    const b = this.list.get(id);
    if (!b) return;
    if (fade <= 0) { this._dispose(b); return; }
    b.fade = fade; b.fadeLeft = fade;
  }

  clear() { for (const b of [...this.list.values()]) this._dispose(b); }

  _dispose(b) {
    if (b.stop) b.stop();
    if (b.thing) { b.things.remove(b.thing); b.thing = null; }
    this.group.remove(b.root);
    b.root.traverse((o) => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.material && o.material.userData && o.material.userData.own) o.material.dispose();
    });
    this.list.delete(b.id);
  }

  // How often a scrap of the paper trail blows where the way is straight (0 to 1), for the area she is
  // in; null: the town's (beacon_kinds.js TRAIL.TURN_BASE). Skeppsholmen is open ground with hardly a
  // corner, and the town's 0.18 left little to see there (game/area.js sets it, farm_missions.js GARD.TRAIL_BASE).
  setTrailBase(v) { this.trailBase = v ?? null; }

  setDusk(k) {
    this.k = clamp01(k);
    // smoke and props darken with the evening; the light sources do not
    this.mats.smoke.uniforms.uLight.value = lerp(1, 0.32, this.k);
    // the paper on the wind keeps a little light of its own in the evening (frames: at k 0.5 it was lost on the stones)
    this.mats.paper.emissive.setRGB(0.42, 0.4, 0.36).multiplyScalar(this.k);
  }

  // Lights: the point light goes to the flare nearest the camera, the spot to
  // the helicopter if there is one, else the boat. Unused lights go to 0.
  update(dt, ctx = {}) {
    const t0 = performance.now();
    this.t = ctx.t ?? this.t + dt;
    const cam = ctx.camera ? ctx.camera.position : null;
    const ear = ctx.hero ? ctx.hero.pos : cam;
    let flare = null, fd = Infinity, spot = null, spotPrio = -1;
    for (const b of [...this.list.values()]) {
      if (b.fade) {
        b.fadeLeft -= dt;
        b.alpha = clamp01(b.fadeLeft / b.fade);
        if (b.fadeLeft <= 0) { this._dispose(b); continue; }
      }
      const camD = cam ? Math.hypot(cam.x - b.x(), cam.z - b.z()) : 50;
      const earD = ear ? Math.hypot(ear.x - b.x(), ear.z - b.z()) : 50;
      b.update(dt, { t: this.t, camD, earD, cam, ear, k: this.k });
      if (b.wantsPoint && camD < fd && b.alpha > 0) { flare = b; fd = camD; }
      if (b.wantsSpot && b.spotPrio > spotPrio && b.alpha > 0) { spot = b; spotPrio = b.spotPrio; }
    }
    if (this.pointLight) {
      if (flare) flare.drivePoint(this.pointLight); else this.pointLight.intensity = 0;
    }
    if (this.spotLight) {
      if (spot) spot.driveSpot(this.spotLight); else this.spotLight.intensity = 0;
    }
    this.stats.ms = performance.now() - t0;
  }

  state() {
    return [...this.list.values()].map((b) => ({ id: b.id, kind: b.kind, x: +b.x().toFixed(2), z: +b.z().toFixed(2), alpha: +b.alpha.toFixed(2), ...(b.info ? b.info() : {}) }));
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
    for (const m of Object.values(this.mats)) m.dispose();
  }

  // ---- helpers for the kinds
  _own(mat) { const m = mat.clone(); m.userData.own = true; if (mat.uniforms) m.uniforms = THREE.UniformsUtils.clone(mat.uniforms); return m; }
  _pool(r, color) {
    const g = new THREE.PlaneGeometry(2 * r, 2 * r);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, this._own(this.mats.pool));
    m.material.uniforms.uColor.value.copy(color);
    m.position.y = 0.04;
    m.renderOrder = 1;
    return m;
  }
  _shaft(r0, r1, color) {
    const m = new THREE.Mesh(shaftGeometry(r0, r1), this._own(this.mats.beam));
    m.material.uniforms.uColor.value.copy(color);
    m.frustumCulled = false;
    m.renderOrder = 4;
    return m;
  }
  _loop(name, pos, on, gain = 1, h = null) {
    // start/stop a positional loop with hysteresis; returns the handle or null
    if (on && (!h || h.dead)) h = this.sound ? this.sound.loop(name, pos, { gain }) : null;
    else if (!on && h) { h.stop(0.4); h = null; }
    if (h && pos) h.setPos(pos);
    return h;
  }
  _play(name, pos, opts) { if (this.sound) this.sound.play(name, pos, opts); }
}

// ---------------------------------------------------------------- the missions' sounds

// The mission sounds live in their own manifest (assets/audio/sfx/
// manifest_uppdrag.json, built by tools/audio/sfx/mission_sfx.py) so the
// main manifest's build does not touch them. Until the audio engine reads
// that manifest itself, this registers them through the engine's
// registerBuffer test hook. Call after sound.load(), and again after
// sound.unlock() is harmless (names already present are skipped).
// The same loader takes the director's manifest_drama.json (drama_bell,
// drama_door_smash, drama_facade_crumble), so sound.js needs no change:
//   await loadMissionSfx(sound); await loadMissionSfx(sound, undefined, 'manifest_drama.json');
// The credits go to sound.sfxCredits (krediter.html), as the main manifest's.
// loops: false leaves the looping sounds (WAV, 2.5 MB of the four manifests'
// 3 MB) for a later call, which loads only what is not loaded yet.
export async function loadMissionSfx(sound, base = '/assets/audio/sfx/', manifest = 'manifest_uppdrag.json', { loops = true } = {}) {
  const e = sound && sound.e;
  if (!e || !e.ctx || !e.registerBuffer) return { loaded: 0, missing: ['engine'] };
  let man;
  try { const r = await fetch(base + manifest); if (!r.ok) throw new Error(r.status); man = await r.json(); } catch (err) { return { loaded: 0, missing: [manifest] }; }
  let loaded = 0; const missing = [];
  await Promise.all(Object.entries(man).map(async ([name, m]) => {
    if (e.sfx[name] && e.buffers[name] && e.buffers[name].length) return;
    if (!loops && m.loop) return;
    const bufs = [];
    for (const f of m.files || []) {
      const b = e.fetchBuffer ? await e.fetchBuffer(base, f, !!m.loop)
        : await fetch(base + f).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((a) => e.ctx.decodeAudioData(a)).then((x) => { x._file = f; return x; }).catch(() => null);
      if (b) bufs.push(b); else missing.push(f);
    }
    if (!bufs.length) return;
    const { files, credits, sources, loudness, notes, ...entry } = m;
    e.registerBuffer(name, bufs[0], { ...entry, files });
    e.buffers[name] = bufs;
    if (sound.sfxCredits && credits) for (const cr of credits) if (!sound.sfxCredits.includes(cr)) sound.sfxCredits.push(cr);
    loaded++;
  }));
  return { loaded, missing };
}
