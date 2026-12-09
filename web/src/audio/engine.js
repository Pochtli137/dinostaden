// Audio engine for Dinostaden: sound effects with street acoustics taken from
// the level's real facades, ambience and adaptive music. No dependency on three.
//
//   const audio = new AudioEngine({ base: '/assets/audio/' });
//   await audio.load(levelJson);     // walls + manifests; tolerates missing files
//   audio.unlock();                  // first click or key (iOS)
//   audio.setListener(pos, forward); audio.update(dt);   // every frame
//   audio.play(name, pos, opts); audio.loop(name, pos, opts) -> {setPos, setGain, stop}
//   audio.setThreat(t); audio.event(name); audio.setMusic(id); audio.nextMusic(); audio.musicIds()
//   audio.setAcoustics(on); audio.setMuted(m); audio.state()
//
// Signal flow of one positional one-shot (acoustics on):
//   source -> voice gain -+-> propagation delay -> distance gain -> air/occlusion lowpass -> HRTF -> direct bus
//                         +-> per image source: delay -> gain -> lowpass -> stereo pan -> early bus
//                         +-> propagation delay -> flutter send -> flutter loop (2w/c, allpass, lowpass)
//                         +-> reverb send -> zone convolvers (gränd / gata / öppen), cross-faded by width
// Loops get the direct path and the reverb send (moving sources would need
// continuously modulated delays for image sources). Ambience gets the zone
// reverb only; music is dry. setAcoustics(false) leaves the direct path.
//
// Options for tests: { context } injects an (Offline)AudioContext.

import { TIMED_OUT, withTimeout } from './timeout.js';
import { Walls, C_SOUND, airCutoff } from './geometry.js';
import { ZONES, makeStreetIR, streetAcoustics, H_EAVE } from './reverb.js';
import { MusicPlayer } from './music.js';

const REF = 1.5;            // m, distance with full level
const MAX_VOICES = 32;
const SCATTER = 0.3;        // facade scattering coefficient (guess): energy leaving the specular path
const ALPHA_WALL = 0.05;    // facade absorption at mid frequencies (guess)
const R_AMP = Math.sqrt((1 - ALPHA_WALL) * (1 - SCATTER)); // specular amplitude per bounce
const MAX_TAPS = 14;        // image sources rendered per one-shot
const EAR_Y = 1.5;          // listener height when the game passes ground level
const MASTER = 0.7;         // -3 dB headroom before the limiter (a shot at 0.4 m plus its echoes peaked at 0 dBFS)
// Chrome's DynamicsCompressor adds its own make-up gain (measured +1.1 dB at
// these settings, docs/slice-akustik.md); the gain after it takes that back.
const LIMIT_MAKEUP = 1 / 1.136;
const CLIP_KNEE = 0.7;      // -3.1 dBFS: the safety clipper is linear below this
const CLIP_CEIL = 0.88;     // -1.1 dBFS: no sample of the output goes above this
// Late reverb trim: the street's own geometry (image sources and the flutter
// between the facades) carries the first ~300 ms; the statistical tail sits
// 14 dB under the diffuse-theory level so it no longer masks them.
const LATE_TRIM = 0.2;
const PRIO = { ui: 5, hero: 4, weapon: 4, star: 4, dino: 3, world: 1 };
// Priority per sound name, over the category: steps, breath and casings are
// the first to give way, deaths, attacks, charges and roars the last.
function prioOf(name, m) {
  if (m && typeof m.priority === 'number') return m.priority;
  if (/^step_|_step$|_breath$|^shell_casing$/.test(name)) return 0.5;
  if (/_(death|attack|charge|roar|shriek|bellow|impact)$/.test(name) || name === 'hero_hurt' || name === 'hero_death') return 4.5;
  return PRIO[m && m.category] ?? 2;
}
const STEP_CAP = 3;         // simultaneous voices of one step sound
const MUSIC_BUS = 0.63;     // music bus gain (was 0.8)

const dbToGain = (db) => Math.pow(10, (db || 0) / 20);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class AudioEngine {
  constructor({ base = '/assets/audio/', context = null, groups = {} } = {}) {
    this.base = base.endsWith('/') ? base : base + '/';
    // Chosen file group per sound for entries with manifest `groups` (e.g.
    // pistol_shot: realistisk | mjuk). Unset means the first group.
    this.groupChoice = { ...groups };
    this.ctx = context;
    this.offline = !!context && typeof OfflineAudioContext !== 'undefined' && context instanceof OfflineAudioContext;
    this.unlocked = this.offline;
    this.sfx = {};            // name -> manifest entry
    this.buffers = {};        // name -> [AudioBuffer]
    this.missing = [];
    this.walls = null;
    this.pannerLatency = 0;
    this.acoustics = true;
    this.muted = false;
    this.listener = { x: 0, y: EAR_Y, z: 0, fx: 0, fz: -1 };
    this.metrics = null;
    this.zoneW = 5.3;
    this.revAmp = 0;
    this.rt60 = 0;
    this.threat = 0;
    this.voices = new Set();
    this.lastPlay = new Map();
    this.lastFile = new Map();
    this.lastTaps = 0;
    this.eventLog = [];
    this._metricsAge = 1e9;
    this._metricsAt = null;
    this._pendingStart = false;
    this._loaded = false;
  }

  // ------------------------------------------------------------------ setup

  // opts.sfx: true, false or a list of names to load; opts.music: false skips music (tests)
  async load(level, opts = {}) {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
    }
    if (typeof level === 'string') {
      try { level = await (await fetch(level)).json(); } catch (e) { this.missing.push(level); level = null; }
    }
    this.level = level;
    this.walls = new Walls(level?.walls || []);
    // Never wait for it without a limit: Chrome's offline rendering with an HRTF
    // panner sometimes never finishes (1 of 32 loads with four pages at once,
    // 2026-12-01: startRendering() neither resolved nor threw, and the boot
    // stood at "Stämmer ljuden" for good). The usual value until it arrives.
    const lat = this._measurePannerLatency();
    this.pannerLatency = await withTimeout(lat, PANNER_WAIT_MS, 'panner latency', PANNER_LATENCY_TYP);
    this._buildGraph();
    lat.then((v) => {
      if (v === this.pannerLatency) return;
      this.pannerLatency = v;
      if (this.revLat) this.revLat.delayTime.value = v;
      if (this.flLat) this.flLat.delayTime.value = v;
    });
    this.music = new MusicPlayer(this.ctx, this.musicBus, this.base + 'music/');
    const wantMusic = opts.music !== false;
    await Promise.all([opts.sfx === false ? null : this._loadSfx(opts.sfx, opts.sfxManifest), wantMusic ? this.music.loadManifest(opts.musicManifest) : null]);
    if (wantMusic) this.music._load(this.music.wantId);
    this._loaded = true;
    if (level?.spawn?.hero) {
      const [x, z] = level.spawn.hero.pos, h = (level.spawn.hero.heading || 0) * Math.PI / 180;
      this.setListener({ x, y: 0, z }, { x: Math.sin(h), y: 0, z: -Math.cos(h) });
    }
    this._updateMetrics(true);
    return this;
  }

  // only: true (all), or a list of names. man: the manifest when the caller
  // already fetched it (sound.js does, for the credits). Names already loaded
  // are skipped, so the game loads the few it needs before the title and the
  // rest after it (loadRest).
  async _loadSfx(only = true, man = null) {
    if (!man) {
      man = {};
      try {
        const r = await fetch(this.base + 'sfx/manifest.json');
        if (!r.ok) throw new Error(r.status);
        man = await r.json();
      } catch (e) {
        this.missing.push('sfx/manifest.json');
      }
    }
    this.sfx = Object.assign(this.sfx || {}, man);
    const jobs = [];
    for (const [name, m] of Object.entries(man)) {
      if (!this.buffers[name]) this.buffers[name] = [];
      if (Array.isArray(only) && !only.includes(name)) continue;
      if (this.buffers[name].length || (this._loading && this._loading.has(name))) continue;
      (this._loading = this._loading || new Set()).add(name);
      for (const f of m.files || []) {
        jobs.push((async () => {
          const b = await fetchSfx(this.ctx, this.base + 'sfx/', f, !!m.loop);
          if (b) this.buffers[name].push(b); // completion order; groups match by b._file
          else { this.missing.push('sfx/' + f); this._loading.delete(name); }   // a later load tries again
        })());
      }
    }
    await Promise.all(jobs);
  }

  fetchBuffer(base, f, loop = false) { return fetchSfx(this.ctx, base, f, loop); }

  // Every sound not loaded yet (main.js calls it once the title is up). The
  // ambience starts here if the scene began before its file arrived.
  async loadRest() {
    if (!this.ctx || !this.sfx) return;
    await this._loadSfx(true, this.sfx);
    if (this._sceneOn && this.unlocked && (!this.ambience || this.ambience.dead)) this.loop('amb_day', null, { gain: 1 });
  }

  // Test hook: register a buffer as a sound without a file.
  registerBuffer(name, buffer, entry = {}) {
    this.sfx[name] = { files: [], gain_db: 0, positional: true, loop: false, pitch_var: 0, min_interval_ms: 0, radius_m: 200, category: 'weapon', ...entry };
    this.buffers[name] = [buffer];
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = MASTER;
    // gentle safety limiter: many shots plus echoes must not clip
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -3; this.limiter.knee.value = 3; this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.002; this.limiter.release.value = 0.12;
    this.master.connect(this.limiter);
    this.makeup = ctx.createGain(); this.makeup.gain.value = LIMIT_MAKEUP;
    // the compressor has no look-ahead, so a 2 ms attack lets transients
    // through; a soft clipper after it holds every sample under CLIP_CEIL
    this.clipper = ctx.createWaveShaper();
    this.clipper.curve = softClipCurve(CLIP_KNEE, CLIP_CEIL);
    this.clipper.oversample = '4x';
    this.limiter.connect(this.makeup); this.makeup.connect(this.clipper);
    this.clipper.connect(ctx.destination);

    this.directBus = ctx.createGain(); this.directBus.connect(this.master);
    this.uiBus = ctx.createGain(); this.uiBus.connect(this.master);
    // music 2 dB under its first level: with the late reverb trimmed, distant
    // calls lost their reverberant loudness and sank into the score (judge LJ-6)
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = MUSIC_BUS; this.musicBus.connect(this.master);
    this.ambBus = ctx.createGain(); this.ambBus.connect(this.master);
    this.earlyBus = ctx.createGain(); this.earlyBus.connect(this.master);

    // late reverb: one convolver per zone, cross-faded
    this.revIn = ctx.createGain();
    this.revLat = ctx.createDelay(0.2); this.revLat.delayTime.value = this.pannerLatency;
    this.revIn.connect(this.revLat);
    this.revOut = ctx.createGain(); this.revOut.connect(this.master);
    this.zones = ZONES.map((z, i) => {
      const ir = makeStreetIR(ctx, z.w, 11 + i);
      const conv = ctx.createConvolver();
      conv.normalize = false;
      conv.buffer = ir.buffer;
      const g = ctx.createGain();
      g.gain.value = i === 1 ? 1 : 0;
      this.revLat.connect(conv); conv.connect(g); g.connect(this.revOut);
      return { ...z, conv, gain: g, ac: ir };
    });

    // flutter echo between the two facades at the listener: input taps at the
    // third and fourth image orders, then a feedback loop with period 2w/c
    this.flIn = ctx.createGain();
    this.flLat = ctx.createDelay(0.2); this.flLat.delayTime.value = this.pannerLatency;
    this.flIn.connect(this.flLat);
    this.flSum = ctx.createGain();
    this.flOut = ctx.createGain(); this.flOut.gain.value = 0;
    this.flTaps = [0, 1, 2].map(() => {
      const d = ctx.createDelay(1.0), g = ctx.createGain();
      this.flLat.connect(d); d.connect(g); g.connect(this.flSum);
      return { d, g };
    });
    this.flLoop = ctx.createDelay(1.0);
    this.flAp1 = ctx.createBiquadFilter(); this.flAp1.type = 'allpass'; this.flAp1.frequency.value = 1700; this.flAp1.Q.value = 0.5;
    this.flAp2 = ctx.createBiquadFilter(); this.flAp2.type = 'allpass'; this.flAp2.frequency.value = 4300; this.flAp2.Q.value = 0.5;
    this.flLp = ctx.createBiquadFilter(); this.flLp.type = 'lowpass'; this.flLp.frequency.value = 5500; this.flLp.Q.value = 0.5;
    this.flFb = ctx.createGain(); this.flFb.gain.value = 0;
    this.flSum.connect(this.flLoop); this.flLoop.connect(this.flAp1); this.flAp1.connect(this.flAp2);
    this.flAp2.connect(this.flLp); this.flLp.connect(this.flFb); this.flFb.connect(this.flSum);
    this.flSum.connect(this.flOut); this.flOut.connect(this.master);
    this.flGroupDelay = this._groupDelay([this.flAp1, this.flAp2, this.flLp], 1000);
  }

  // The HRTF panner delays the direct sound (Chrome: about 13 ms). Measured
  // once offline, so the reflections, the flutter and the reverb, which do
  // not pass a panner, can be delayed by the same amount and stay behind it.
  async _measurePannerLatency() {
    try {
      const sr = this.ctx.sampleRate;
      const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      const oc = new OAC(2, Math.round(0.1 * sr), sr);
      const b = oc.createBuffer(1, 1, sr);
      b.getChannelData(0)[0] = 1;
      const s = oc.createBufferSource(); s.buffer = b;
      const pn = oc.createPanner(); pn.panningModel = 'HRTF'; pn.rolloffFactor = 0;
      if (pn.positionX) { pn.positionX.value = 0; pn.positionY.value = 0; pn.positionZ.value = -1; } else pn.setPosition(0, 0, -1);
      s.connect(pn); pn.connect(oc.destination); s.start(0);
      const out = await oc.startRendering();
      const l = out.getChannelData(0), r = out.getChannelData(1);
      let im = 0, vm = 0;
      for (let i = 0; i < l.length; i++) { const v = l[i] * l[i] + r[i] * r[i]; if (v > vm) { vm = v; im = i; } }
      return vm > 0 ? im / sr : 0;
    } catch (e) {
      return 0;
    }
  }

  // Group delay (s) of a chain of biquads at f, from their phase responses.
  _groupDelay(nodes, f) {
    const fr = new Float32Array([f * 0.97, f * 1.03]);
    let tot = 0;
    for (const n of nodes) {
      const mag = new Float32Array(2), ph = new Float32Array(2);
      n.getFrequencyResponse(fr, mag, ph);
      let dph = ph[1] - ph[0];
      if (dph > Math.PI) dph -= 2 * Math.PI; if (dph < -Math.PI) dph += 2 * Math.PI;
      tot += -dph / (2 * Math.PI * (fr[1] - fr[0]));
    }
    return tot;
  }

  // Call from every click and key. The engine counts as unlocked only once
  // the context really runs, so a call outside a gesture (the ?hjalte= start
  // path) does not use up the iOS trick: the silent buffer is played again
  // on every call until then, and a refused resume() is caught.
  unlock() {
    if (!this.ctx || this.offline) return;
    const ctx = this.ctx;
    if (!this.unlocked) {
      // iOS: a silent buffer inside the gesture opens the output
      try {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate);
        const s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) { /* closed context */ }
    }
    if (ctx.state === 'running') { this._markUnlocked(); return; }
    let p = null;
    try { p = ctx.resume(); } catch (e) { return; }
    if (p && p.then) p.then(() => { if (ctx.state === 'running') this._markUnlocked(); }).catch(() => {});
  }

  _markUnlocked() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this._pendingStart) { this._pendingStart = false; this._startScene(); }
  }

  // ---------------------------------------------------------------- listener

  setListener(pos, forward) {
    const L = this.listener;
    L.x = pos.x; L.z = pos.z; L.y = (pos.y ?? 0) < 0.5 ? (pos.y ?? 0) + EAR_Y : pos.y;
    const n = Math.hypot(forward.x, forward.z) || 1;
    L.fx = forward.x / n; L.fz = forward.z / n;
    if (!this.ctx) return;
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(L.x, t); l.positionY.setValueAtTime(L.y, t); l.positionZ.setValueAtTime(L.z, t);
      l.forwardX.setValueAtTime(L.fx, t); l.forwardY.setValueAtTime(0, t); l.forwardZ.setValueAtTime(L.fz, t);
      l.upX.setValueAtTime(0, t); l.upY.setValueAtTime(1, t); l.upZ.setValueAtTime(0, t);
    } else {
      l.setPosition(L.x, L.y, L.z);
      l.setOrientation(L.fx, 0, L.fz, 0, 1, 0);
    }
  }

  // Width, flutter and zone at the listener, re-measured when it has moved.
  _updateMetrics(force = false) {
    const L = this.listener;
    if (!this.walls) return;
    const at = this._metricsAt;
    if (!force && at && Math.hypot(at[0] - L.x, at[1] - L.z) < 0.25) return;
    this._metricsAt = [L.x, L.z];
    const m = this.walls.metrics(L.x, L.z);
    this.metrics = m;
    const w = isFinite(m.width) ? m.width : 60;
    // an open place: few facades near, or the facades are far apart
    const wz = m.closed < 0.45 ? Math.max(w, 25 * (1 - m.closed / 0.45) + w * (m.closed / 0.45)) : w;
    this.zoneW = clamp(wz, 1.5, 60);
    this._applyAcoustics(force);
  }

  _applyAcoustics(now = false) {
    const ctx = this.ctx, t = ctx.currentTime, tau = now ? 0.001 : 0.12;
    const m = this.metrics;
    const on = this.acoustics ? 1 : 0;
    // zone reverb: cross-fade between neighbours in log width
    const lw = Math.log(this.zoneW);
    const ws = this.zones.map((z) => Math.log(z.w));
    const wt = this.zones.map(() => 0);
    if (lw <= ws[0]) wt[0] = 1;
    else if (lw >= ws[ws.length - 1]) wt[ws.length - 1] = 1;
    else for (let i = 0; i < ws.length - 1; i++) if (lw >= ws[i] && lw <= ws[i + 1]) {
      const f = (lw - ws[i]) / (ws[i + 1] - ws[i]);
      wt[i] = Math.cos(f * Math.PI / 2); wt[i + 1] = Math.sin(f * Math.PI / 2);
    }
    this.zones.forEach((z, i) => z.gain.gain.setTargetAtTime(wt[i], t, tau));
    this.zoneWeights = wt;
    const ac = streetAcoustics(this.zoneW);
    this.revAmp = REF * Math.sqrt(ac.revEnergy) * LATE_TRIM;
    this.rt60 = ac.t60[1];
    this.revOut.gain.setTargetAtTime(on, t, tau);
    this.earlyBus.gain.setTargetAtTime(on, t, tau);

    // flutter between parallel facades
    let fl = 0;
    if (m && isFinite(m.width) && m.width < 16) {
      const w = m.width, a = m.a, b = m.b;
      const P = 2 * w / C_SOUND;
      const loopDelay = Math.max(128 / ctx.sampleRate, P - this.flGroupDelay);
      this.flLoop.delayTime.setTargetAtTime(loopDelay, t, tau);
      // orders 3 and 4 of the colocated image lattice (orders 1 and 2 are image sources)
      const taps = [[2 * w + 2 * a, 3, 1], [2 * w + 2 * b, 3, 1], [4 * w, 4, 2]];
      taps.forEach(([p, ord, mult], i) => {
        this.flTaps[i].d.delayTime.setTargetAtTime(p / C_SOUND, t, tau);
        this.flTaps[i].g.gain.setTargetAtTime(mult * (REF / p) * Math.pow(R_AMP, ord), t, tau);
      });
      // amplitude kept per round trip: two bounces, and spherical spreading
      // between image n and n+1 of the lattice, r / (r + 2w), taken at r = 8w
      const g = R_AMP * R_AMP * 0.8;
      this.flFb.gain.setTargetAtTime(g, t, tau);
      fl = clamp((16 - w) / 6, 0, 1) * clamp((m.parallel - 0.6) / 0.3, 0, 1);
      this.flutterMs = P * 1000;
    } else {
      this.flFb.gain.setTargetAtTime(0, t, tau);
      this.flutterMs = 0;
    }
    this.flutterAmt = fl;
    this.flOut.gain.setTargetAtTime(on * fl, t, tau);
  }

  // ------------------------------------------------------------------- play

  _pick(name) {
    let arr = this.buffers[name];
    if (!arr || !arr.length) return null;
    const groups = this.sfx[name] && this.sfx[name].groups;
    if (groups) {
      const g = groups[this.groupChoice[name]] || Object.values(groups)[0];
      const sub = g ? arr.filter((b) => g.includes(b._file)) : [];
      if (sub.length) arr = sub;
    }
    let i = Math.floor(Math.random() * arr.length);
    if (arr.length > 1 && i === this.lastFile.get(name)) i = (i + 1) % arr.length;
    this.lastFile.set(name, i);
    return arr[i];
  }

  // opts.force: the game says this one must sound (a hit that took health);
  // inside min_interval_ms it then plays, but quieter (opts._within).
  _admit(name, m, level = 1, opts = {}) {
    const now = this.ctx.currentTime * 1000;
    const last = this.lastPlay.get(name);
    if (m.min_interval_ms && last != null && now - last < m.min_interval_ms) {
      if (!opts.force) { this._drop('interval', name); return false; }
      opts._within = true;
    }
    const prio = prioOf(name, m);
    if (prio <= 0.5 && STEP_CAP) {
      let n = 0;
      for (const v of this.voices) if (v.name === name) n++;
      if (n >= STEP_CAP) { this._drop('cap', name); return false; }
    }
    // voice budget: steal the lowest priority first, then the quietest
    // (gain at the listener), then the oldest; never a higher priority
    if (this.voices.size >= MAX_VOICES) {
      let victim = null;
      for (const v of this.voices) {
        if (v.loop || v.prio > prio) continue;
        if (!victim || v.prio < victim.prio || (v.prio === victim.prio && (v.level < victim.level - 1e-6 || (Math.abs(v.level - victim.level) <= 1e-6 && v.t0 < victim.t0)))) victim = v;
      }
      if (!victim || (victim.prio === prio && victim.level > level)) { this._drop('budget', name); return false; }
      this._stolen(victim.name, name);
      victim.kill();
    }
    this.lastPlay.set(name, now);
    return true;
  }

  _drop(why, name) {
    if (!this.drops) this.drops = { interval: {}, cap: {}, budget: {} };
    this.drops[why][name] = (this.drops[why][name] || 0) + 1;
  }

  _stolen(victim, by) {
    if (!this.stolenLog) this.stolenLog = [];
    this.stolenLog.push(victim + '<-' + by);
    if (this.stolenLog.length > 200) this.stolenLog.shift();
  }

  _voice(name, m, src, out, loop) {
    const v = { name, prio: prioOf(name, m), level: 1, t0: this.ctx.currentTime, loop, src, out, dead: false, nodes: null };
    v.kill = () => {
      if (v.dead) return;
      v.dead = true;
      const t = this.ctx.currentTime;
      try {
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(out.gain.value, t);
        out.gain.linearRampToValueAtTime(0, t + 0.03);
        src.stop(t + 0.04);
      } catch (e) { /* already stopped */ }
      this.voices.delete(v);
    };
    src.onended = () => {
      this.voices.delete(v); v.dead = true;
      // free the per-voice graph once the longest reflection delay has run out
      const nodes = v.nodes;
      if (nodes && !loop) {
        v.nodes = null;
        const free = () => { for (const n of nodes) { try { n.disconnect(); } catch (e) { /* gone */ } } };
        if (!this.offline) setTimeout(free, 1600);
      }
    };
    this.voices.add(v);
    return v;
  }

  // Direct path from s to the listener: distance, delay, gains, filter.
  // Facades are H_EAVE high: a source above the eaves (bell tower, gulls
  // over the roofs) is not shadowed in plan, and a blocked source below them
  // takes the shorter of the way round a corner and the way over the roofs.
  // ref: distance (m) with full level; a sound may carry its own `ref_m` in
  // the manifest (a T. rex roar keeps its level further out than a pistol).
  _directPath(s, ref = REF) {
    const L = this.listener;
    const dx = s.x - L.x, dz = s.z - L.z;
    const d2 = Math.hypot(dx, dz);
    const sy = s.y ?? 1;
    const d = Math.hypot(d2, sy - L.y);
    let path = d, occluded = false, occGain = 1, occCut = 20000, apparent = s;
    if (this.walls && d2 > 0.3 && sy < H_EAVE + 1 && this.walls.blocked(s.x, s.z, L.x, L.z)) {
      const dif = this.walls.diffraction(s.x, s.z, L.x, L.z);
      const roof = this.walls.roofPath(L.x, L.z, L.y, s.x, s.z, sy, H_EAVE);
      let detour = dif ? dif.detour : Infinity;
      let over = false;
      if (roof && roof.detour < detour) { detour = roof.detour; over = true; }
      if (!isFinite(detour)) detour = 20; // no wall crossing found: keep the old fallback
      occluded = detour > 0.01;
      path = d + detour;
      // Maekawa (1968): A = 10 log10(3 + 20 N), N = 2 delta / lambda, at 500 Hz
      const N = 2 * detour / (C_SOUND / 500);
      occGain = dbToGain(-Math.min(25, 10 * Math.log10(3 + 20 * N)) + 4.8); // 0 dB at the shadow edge
      occCut = clamp(2500 / (1 + 2 * detour), 250, 2500); // guess: diffraction darkens fast
      if (dif && !over) {
        // the sound appears to come from the corner, at the full path length
        const ux = dif.vx - L.x, uz = dif.vz - L.z, un = Math.hypot(ux, uz) || 1;
        apparent = { x: L.x + ux / un * path, y: s.y ?? 1, z: L.z + uz / un * path };
      }
    }
    if (!occluded) { occGain = 1; occCut = 20000; }
    const gain = (ref / Math.max(path, ref)) * occGain;
    const cut = Math.min(airCutoff(path), occCut);
    return { d, path, occluded, occGain, gain, cut, apparent };
  }

  _panner(p) {
    const ctx = this.ctx;
    const pn = ctx.createPanner();
    pn.panningModel = 'HRTF';
    pn.distanceModel = 'inverse';
    pn.rolloffFactor = 0; // distance is handled by the engine's own gain
    pn.refDistance = 1;
    this._setPannerPos(pn, p);
    return pn;
  }

  _setPannerPos(pn, p) {
    const t = this.ctx.currentTime;
    if (pn.positionX) {
      pn.positionX.setValueAtTime(p.x, t); pn.positionY.setValueAtTime(p.y ?? 1, t); pn.positionZ.setValueAtTime(p.z, t);
    } else pn.setPosition(p.x, p.y ?? 1, p.z);
  }

  play(name, pos = null, opts = {}) {
    if (!this.ctx || !this.unlocked || !this._loaded) return null;
    const m = this.sfx[name];
    if (!m) { if (!this.missing.includes('sfx:' + name)) this.missing.push('sfx:' + name); return null; }
    const buf = this._pick(name);
    if (!buf) return null;
    const ctx = this.ctx;
    const positional = !!pos && m.positional !== false;
    if (positional && m.radius_m) {
      const dd = Math.hypot(pos.x - this.listener.x, pos.z - this.listener.z);
      if (dd > m.radius_m) return null;
    }
    const pre = positional && this.walls ? this._directPath({ x: pos.x, y: pos.y ?? 1, z: pos.z }, m.ref_m || REF) : null;
    const lvl = dbToGain(m.gain_db) * (opts.gain ?? 1) * (pre ? pre.gain : 1);
    opts = { ...opts };
    if (!this._admit(name, m, lvl, opts)) return null;
    const t = ctx.currentTime + (opts.delay || 0) + (this.offline ? 0 : 0.005);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const pv = m.pitch_var || 0;
    src.playbackRate.value = (opts.rate || 1) * (1 + (Math.random() * 2 - 1) * pv);
    const vg = ctx.createGain();
    vg.gain.value = dbToGain(m.gain_db) * (opts.gain ?? 1) * (opts._within ? 0.6 : 1);
    src.connect(vg);
    const v = this._voice(name, m, src, vg, false);
    v.level = lvl;
    v.nodes = [src, vg];
    this._duckFor(name, buf);
    if (!positional) {
      vg.connect(m.category === 'world' ? this.ambBus : this.uiBus);
      if (m.category === 'world' && this.acoustics) this._revSend(vg, 0.5 * this.revAmp);
      src.start(t);
      this._log('play', name);
      return v;
    }
    this._updateMetrics();
    const s = { x: pos.x, y: pos.y ?? 1, z: pos.z };
    const dp = pre || this._directPath(s, m.ref_m || REF);
    // direct
    // A one-shot's delays never change, so each buffer is only as long as
    // its delay: with 1.5 s and 1 s buffers (17 s of delay line a voice)
    // 32 chasing dinosaurs grew the renderer by about 900 MB that stayed
    // (performance judge 2026-10-30; without the engine it did not grow).
    const pdT = Math.min(1.4, dp.path / C_SOUND);
    const pd = ctx.createDelay(pdT + 0.02);
    pd.delayTime.value = pdT;
    const dg = ctx.createGain(); dg.gain.value = dp.gain;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = dp.cut;
    const pn = this._panner(dp.apparent);
    vg.connect(pd); pd.connect(dg); dg.connect(lp); lp.connect(pn); pn.connect(this.directBus);
    v.nodes.push(pd, dg, lp, pn);
    let taps = 0;
    if (this.acoustics) {
      taps = this._earlyReflections(vg, s, v.nodes);
      // flutter at the listener, strongest for nearby sources (own steps and shots)
      const near = 1 / (1 + Math.pow(dp.d / (3 * Math.max(2, this.zoneW)), 2));
      const fs = ctx.createGain(); fs.gain.value = dp.gain * near;
      // the loop taps assume source and listener together; a source d away
      // reaches the lattice later by sqrt(d^2 + (2w)^2) - 2w
      const w2 = 2 * (this.metrics && isFinite(this.metrics.width) ? this.metrics.width : 5);
      const fdT = Math.min(1.4, (Math.hypot(dp.path, w2) - w2) / C_SOUND);
      const fd = ctx.createDelay(fdT + 0.02);
      fd.delayTime.value = fdT;
      vg.connect(fd); fd.connect(fs); fs.connect(this.flIn);
      v.nodes.push(fd, fs);
      // late reverb: level from diffuse theory, falling slowly along the
      // street (guess). A source shadowed from the listener excites the
      // reverb of its own street, which reaches this one only through the
      // opening: the send takes most of the shadowing too (occGain^0.75).
      v.nodes.push(this._revSend(pd, this._revLevel(dp)));
    }
    this.lastTaps = taps;
    src.start(t);
    this._log('play', name);
    return v;
  }

  // A spoken line (voices.js, the talks): straight to the ears through the UI
  // bus at the file's own level (made at the people sounds' loudness), the
  // music 5 dB down while it lasts. -> { stop(), done, duration } or null.
  speech(buf, { gain_db = 0 } = {}) {
    if (!this.ctx || !this.unlocked || !buf || !this.uiBus) return null;
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; g.gain.value = dbToGain(gain_db);
    src.connect(g); g.connect(this.uiBus);
    const t = ctx.currentTime + 0.01, id = (this._speechN = (this._speechN || 0) + 1);
    src.start(t);
    const p = this.musicBus && this.musicBus.gain;
    if (p) { p.cancelScheduledValues(ctx.currentTime); p.setValueAtTime(p.value, ctx.currentTime); p.linearRampToValueAtTime(MUSIC_BUS * 0.56, t + 0.15); }
    let end;
    const done = new Promise((r) => { end = r; });
    src.onended = () => {
      g.disconnect();
      if (p && id === this._speechN) { const n = ctx.currentTime; p.cancelScheduledValues(n); p.setValueAtTime(p.value, n); p.linearRampToValueAtTime(MUSIC_BUS, n + 0.6); }
      end();
    };
    this._log('speech', 'voice');
    return { stop() { try { src.stop(); } catch (e) { /* not started */ } }, done, duration: buf.duration };
  }

  _revSend(node, g) {
    const s = this.ctx.createGain();
    s.gain.value = g;
    node.connect(s); s.connect(this.revIn);
    return s;
  }

  // Send level into the late reverb for a direct path dp (one-shots and loops alike).
  _revLevel(dp) {
    return this.revAmp / (1 + dp.d / 40) * (dp.occluded ? Math.pow(dp.occGain, 0.75) : 1);
  }

  // Big calls (T. rex roar, trike bellow, raptor shriek) duck the music by
  // 4 dB for their length, so they stand out of the score (judge LJ-6).
  _duckFor(name, buf) {
    if (!/^(trex_roar|trex_attack|trike_bellow|trike_charge|raptor_shriek)$/.test(name) || !this.musicBus) return;
    const t = this.ctx.currentTime, p = this.musicBus.gain, base = MUSIC_BUS, low = base * 0.63;
    const until = t + Math.min(3, buf.duration);
    if (this._duckUntil && this._duckUntil > until) return;
    this._duckUntil = until;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(low, t + 0.08);
    p.setValueAtTime(low, until);
    p.linearRampToValueAtTime(base, until + 0.8);
  }

  // Image sources of order 1 and 2 as fixed delayed copies of the one-shot.
  _earlyReflections(vg, s, nodes = null) {
    const L = this.listener, ctx = this.ctx;
    const paths = this.walls.imageSources(s, L, { maxOrder: 2, radius: 50 });
    const dz = (s.y ?? 1) - L.y;
    const list = paths.map((p) => {
      const path = Math.hypot(p.path, dz);
      return { ...p, path3: path, amp: (REF / Math.max(path, REF)) * Math.pow(R_AMP, p.order) };
    }).sort((a, b) => b.amp - a.amp).slice(0, MAX_TAPS);
    this.lastPaths = list;
    const rx = -L.fz, rz = L.fx; // listener's right in the ground plane
    for (const p of list) {
      const tt = p.path3 / C_SOUND + this.pannerLatency;
      const d = ctx.createDelay(tt + 0.02);
      d.delayTime.value = tt;
      const g = ctx.createGain(); g.gain.value = p.amp;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
      lp.frequency.value = airCutoff(p.path3) * Math.pow(0.8, p.order); // facades darken each bounce (guess)
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp(p.arrive[0] * rx + p.arrive[1] * rz, -1, 1) * 0.85;
      vg.connect(d); d.connect(g); g.connect(lp); lp.connect(pan); pan.connect(this.earlyBus);
      if (nodes) nodes.push(d, g, lp, pan);
    }
    return list.length;
  }

  loop(name, pos = null, opts = {}) {
    const dummy = { setPos() {}, setGain() {}, stop() {}, dead: true };
    if (!this.ctx || !this.unlocked || !this._loaded) return dummy;
    const m = this.sfx[name];
    if (!m) { if (!this.missing.includes('sfx:' + name)) this.missing.push('sfx:' + name); return dummy; }
    if (name === 'amb_day' && this.ambience && !this.ambience.dead) return this.ambience;
    const buf = this._pick(name);
    if (!buf) return dummy;
    if (!this._admit(name, m, 1, {})) return dummy;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.playbackRate.value = opts.rate || 1;
    const vg = ctx.createGain();
    const base = dbToGain(m.gain_db);
    let user = opts.gain ?? 1;
    vg.gain.value = 0;
    vg.gain.setTargetAtTime(base * user, ctx.currentTime, 0.05);
    src.connect(vg);
    const v = this._voice(name, m, src, vg, true);
    const positional = !!pos && m.positional !== false;
    let h;
    if (!positional) {
      const bus = m.category === 'world' ? this.ambBus : this.uiBus;
      vg.connect(bus);
      let send = null;
      if (m.category === 'world') {
        send = ctx.createGain(); vg.connect(send); send.connect(this.revIn);
      }
      h = {
        voice: v, dead: false, positional: false,
        setPos() {},
        setGain: (g) => { user = g; vg.gain.setTargetAtTime(base * g, ctx.currentTime, 0.05); },
        setRate: (r) => { src.playbackRate.setTargetAtTime(r, ctx.currentTime, 0.06); },     // (an engine's pitch: vehicles.js)
        stop: (fade = 0.3) => { h.dead = true; this._stopLoop(v, vg, fade); this.loops.delete(h); },
        _send: send,
      };
    } else {
      const dg = ctx.createGain();
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
      const pn = this._panner(pos);
      const send = ctx.createGain();
      vg.connect(dg); dg.connect(lp); lp.connect(pn); pn.connect(this.directBus);
      // the send leaves before the distance gain, like a one-shot's, so the
      // distance is applied once (in _revLevel), not twice
      vg.connect(send); send.connect(this.revIn);
      h = {
        voice: v, dead: false, positional: true, pos: { x: pos.x, y: pos.y ?? 1, z: pos.z },
        setPos: (p) => { h.pos = { x: p.x, y: p.y ?? 1, z: p.z }; },
        setGain: (g) => { user = g; vg.gain.setTargetAtTime(base * g, ctx.currentTime, 0.05); },
        setRate: (r) => { src.playbackRate.setTargetAtTime(r, ctx.currentTime, 0.06); },
        stop: (fade = 0.3) => { h.dead = true; this._stopLoop(v, vg, fade); this.loops.delete(h); },
        _upd: (tau) => {
          const dp = this._directPath(h.pos, m.ref_m || REF);
          const tt = ctx.currentTime;
          const fade = m.radius_m ? clamp((m.radius_m - dp.d) / (0.2 * m.radius_m), 0, 1) : 1;
          dg.gain.setTargetAtTime(dp.gain * fade, tt, tau);
          lp.frequency.setTargetAtTime(dp.cut, tt, tau);
          this._setPannerPos(pn, dp.apparent);
          send.gain.setTargetAtTime(this.acoustics ? fade * this._revLevel(dp) : 0, tt, tau);
        },
      };
      h._upd(0.001);
    }
    if (!this.loops) this.loops = new Set();
    this.loops.add(h);
    src.start(ctx.currentTime + 0.005);
    if (name === 'amb_day') this.ambience = h;
    this._log('loop', name);
    return h;
  }

  _stopLoop(v, vg, fade) {
    const t = this.ctx.currentTime;
    vg.gain.cancelScheduledValues(t);
    vg.gain.setValueAtTime(vg.gain.value, t);
    vg.gain.linearRampToValueAtTime(0, t + fade);
    try { v.src.stop(t + fade + 0.05); } catch (e) { /* stopped */ }
    this.voices.delete(v);
  }

  // ----------------------------------------------------------------- control

  setThreat(t) {
    this.threat = clamp(+t || 0, 0, 1);
    if (this.music) this.music.setThreat(this.threat);
  }

  event(name) {
    this._log('event', name);
    if (!this.music) return;
    switch (name) {
      case 'hero_select': this.play('ui_select'); break;
      case 'start':
        this.play('ui_start');
        if (!this.unlocked) { this._pendingStart = true; break; }
        this._startScene();
        break;
      case 'star_found':
        this.play('star_pickup');
        this.music.stinger('stjarna', { duckDb: -10 });
        break;
      case 'hero_died':
        this.music.stinger('dod', { stopAfter: true });
        break;
      case 'retry':
        this.threat = 0;
        this.music.threat = 0;
        this.music.start();
        break;
      default: break;
    }
  }

  _startScene() {
    this._sceneOn = true;
    if (!this.ambience || this.ambience.dead) this.loop('amb_day', null, { gain: 1 });
    this.music.setThreat(this.threat);
    this.music.start();
  }

  update(dt = 1 / 60) {
    if (!this.ctx || !this._loaded) return;
    this._updateMetrics();
    if (this.ambience && !this.ambience.dead && this.ambience._send) {
      this.ambience._send.gain.setTargetAtTime(this.acoustics ? 0.35 * this.revAmp : 0, this.ctx.currentTime, 0.2);
    }
    if (this.loops) for (const h of this.loops) if (h._upd) h._upd(0.06);
  }

  setMusic(id) { return this.music ? this.music.setMusic(id) : null; }
  // regionmusic.js: over to id with its own fades, and out with nothing after it
  musicTo(id, opts) { return this.music ? this.music.to(id, opts) : null; }
  musicOut(fade = 0.8) { if (this.music) this.music.stop(fade); }
  nextMusic() {
    if (!this.music) return null;
    const id = this.music.nextId();
    if (id) this.music.setMusic(id);
    return id;
  }
  musicIds() { return this.music ? this.music.ids() : []; }

  setAcoustics(on) {
    this.acoustics = !!on;
    if (this.ctx && this.zones) this._applyAcoustics(false);
    this._log('acoustics', this.acoustics);
  }

  // Pick a file group for a sound with manifest `groups` (pistol_shot: 'realistisk' | 'mjuk').
  setGroup(name, group) { this.groupChoice[name] = group; this.lastFile.delete(name); }

  setMuted(mu) {
    this.muted = !!mu;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER, this.ctx.currentTime, 0.03);
  }

  _log(type, name) {
    this.eventLog.push({ t: this.ctx ? +this.ctx.currentTime.toFixed(3) : 0, type, name });
    if (this.eventLog.length > 200) this.eventLog.shift();
  }

  // Audio events since the previous call (window.__game.events() merges these).
  events() { const e = this.eventLog; this.eventLog = []; return e; }

  state() {
    const m = this.metrics;
    const zi = this.zoneWeights ? this.zoneWeights.indexOf(Math.max(...this.zoneWeights)) : 1;
    const ms = this.music ? this.music.state() : { id: null, layers: {} };
    const missing = [...new Set([...this.missing, ...(this.music ? this.music.missing : [])])];
    return {
      zone: this.zones ? this.zones[zi].id : null,
      widthM: m && isFinite(m.width) ? +m.width.toFixed(2) : null,
      flutterMs: +(this.flutterMs || 0).toFixed(1),
      flutterAmount: +(this.flutterAmt || 0).toFixed(2),
      rt60: +(this.rt60 || 0).toFixed(2),
      earlyTaps: this.lastTaps,
      closed: m ? +m.closed.toFixed(2) : null,
      threat: this.threat,
      acoustics: this.acoustics,
      muted: this.muted,
      unlocked: this.unlocked,
      contextState: this.ctx ? this.ctx.state : 'none',
      music: { id: ms.id, kind: ms.kind, playing: ms.playing, layers: ms.layers },
      voices: this.voices.size,
      stolen: (this.stolenLog || []).slice(-50),
      drops: this.drops || { interval: {}, cap: {}, budget: {} },
      missing,
    };
  }
}

// Transfer curve of the safety clipper: linear up to `knee`, then a tanh
// shoulder that never reaches `ceil`.
function softClipCurve(knee, ceil, n = 4097) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
    const y = a <= knee ? a : knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee));
    c[i] = Math.sign(x) * y;
  }
  return c;
}

export default AudioEngine;


// One sound file as an AudioBuffer. One-shots come as AAC (.m4a, 96 kbit/s,
// made from the WAVs by tools/audio/sfx/to_m4a.sh) where the browser plays
// AAC: 34 MB of WAV before the title was the largest part of the load
// (domarna 2026-10-30). Loops stay WAV: AAC's encoder delay leaves a gap at
// the loop point. Any failure falls back to the WAV.
let _aac = null;
export function aacOk() {
  if (_aac === null) {
    try { _aac = typeof Audio !== 'undefined' && new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '' && !/[?&]wav=1/.test(globalThis.location ? location.search : ''); } catch (e) { _aac = false; }
  }
  return _aac;
}
// No sound may hold the loading: a fetch that stalls or a decode that never
// answers gives up after its limit, is logged, and the game goes on without
// that sound (null, as for a missing file).
export const SFX_FETCH_MS = 30000, SFX_DECODE_MS = 10000;
const PANNER_WAIT_MS = 1500, PANNER_LATENCY_TYP = 0.0064;   // the HRTF panner's delay in Chrome at 48 kHz (measured 2026-12-01: 0.00635 s)
export async function fetchSfx(ctx, base, f, loop = false) {
  const tries = !loop && /\.wav$/.test(f) && aacOk() ? [f.replace(/\.wav$/, '.m4a'), f] : [f];
  for (const name of tries) {
    try {
      const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const bytes = await withTimeout((async () => {
        const r = await fetch(base + name, ac ? { signal: ac.signal } : undefined);
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      })(), SFX_FETCH_MS, 'fetch ' + name, TIMED_OUT);
      if (bytes === TIMED_OUT) { if (ac) ac.abort(); return null; }
      const b = await withTimeout(ctx.decodeAudioData(bytes), SFX_DECODE_MS, 'decode ' + name, TIMED_OUT);
      if (b === TIMED_OUT) return null;
      b._file = f;   // the manifest's name: groups match by it
      return b;
    } catch (e) { /* next */ }
  }
  return null;
}
