// Bridge to the audio engine (web/src/audio/engine.js, owned by the
// acoustics part). The engine is optional: when the file is missing or fails
// to load, a silent stub with the same API is used. Every call is logged as
// an event so tests can see what the game asked to hear.

const engines = import.meta.glob('./audio/engine.js');

class SilentEngine {
  async load() {}
  unlock() {}
  setListener() {}
  play() {}
  loop() { return { setPos() {}, setGain() {}, setRate() {}, stop() {} }; }
  setThreat() {}
  event() {}
  update() {}
  setMusic(id) { this._m = id; }
  nextMusic() { return this._m || null; }
  musicIds() { return []; }
  setAcoustics() {}
  setMuted() {}
  state() { return { zone: null, widthM: null, flutterMs: null, rt60: null, earlyTaps: 0, threat: 0, music: { id: this._m || null, layers: {} }, voices: 0, missing: ['engine.js'] }; }
}

const v3 = (p) => (p ? { x: p.x, y: p.y ?? 0, z: p.z } : null);

export class Sound {
  constructor(engine, real, log) {
    this.e = engine;
    this.real = real;
    this.log = log;
    this.warned = new Set();
    this.musicTitles = {};
    this.musicCredits = [];
    this.sfxCredits = [];
  }

  static async create(log) {
    let engine = null;
    const loader = engines['./audio/engine.js'];
    if (loader) {
      try {
        const mod = await loader();
        // ?pistol=mjuk picks the soft pistol files; default is the manifest's first group (realistisk).
        const pistol = new URLSearchParams(location.search).get('pistol');
        if (mod.AudioEngine) engine = new mod.AudioEngine({ base: '/assets/audio/', groups: pistol ? { pistol_shot: pistol } : {} });
      } catch (e) {
        console.warn('audio engine failed to load, using silent stub', e);
      }
    }
    return new Sound(engine || new SilentEngine(), !!engine, log);
  }

  // a spoken line (voices.js): the engine plays an AudioBuffer to the ears, the music dips
  speech(buf, opts = {}) { return this._try('speech', () => (this.e.speech ? this.e.speech(buf, opts) : null), null); }

  _try(name, fn, fallback) {
    try { return fn(); } catch (e) {
      if (!this.warned.has(name)) { this.warned.add(name); console.warn('audio.' + name, e); }
      return fallback;
    }
  }

  // only: the sound names to load now (the rest with loadRest() after the
  // title); the manifests fetched here are handed on, not fetched again.
  async load(level, only = true) {
    const [mm, sm] = await Promise.all([
      fetch('/assets/audio/music/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/assets/audio/sfx/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (mm && mm.candidates) {
      for (const c of mm.candidates) {
        this.musicTitles[c.id] = c.title || c.id;
        for (const cr of c.credits || []) this.musicCredits.push(cr);
      }
      this.musicDefault = mm.default || (mm.candidates[0] && mm.candidates[0].id);
      this.musicList = mm.candidates.map((c) => c.id);
      this.musicManifest = mm;   // regionmusic.js: which candidate belongs to which area
    }
    if (sm) for (const v of Object.values(sm)) for (const cr of v.credits || []) this.sfxCredits.push(cr);
    // The acoustics use the street facades only (walls[0:street]): the 714
    // room walls of the interiors made every shot cost about 10 ms of CPU
    // in the image sources and diffraction, and the street echo is what the
    // engine models. The facades are split at the doors, so a sound inside
    // a shop still reaches the street through its door.
    const nStreet = level && level.wall_groups && level.wall_groups.street;
    const lv = level && Array.isArray(level.walls) && nStreet ? { ...level, walls: level.walls.slice(0, nStreet) } : level;
    if (only === 'oneshots') only = sm ? Object.keys(sm).filter((k) => !sm[k].loop) : true;
    try { await this.e.load(lv, { sfx: only, sfxManifest: sm || undefined, musicManifest: mm || undefined }); } catch (e) { console.warn('audio.load', e); }
  }
  loadRest() { return this._try('loadRest', () => (this.e.loadRest ? this.e.loadRest() : null), null); }

  // The island (city.js): the engine gets the street facades near the
  // listener only (streetWallsNear), not all 2 526 of the island's, and
  // main.js hands it a new set when she has walked 40 m. Same Walls class
  // as the engine's own load.
  setWalls(walls) {
    this._try('setWalls', () => { if (this.e.walls && this.e.walls.constructor) this.e.walls = new this.e.walls.constructor(walls || []); });
  }

  unlock() { this._try('unlock', () => this.e.unlock()); }
  setListener(pos, fwd) { this._try('setListener', () => this.e.setListener(v3(pos), v3(fwd))); }
  play(name, pos, opts) {
    this.log({ type: 'sound', name, pos: pos ? [+pos.x.toFixed(2), +(pos.y ?? 0).toFixed(2), +pos.z.toFixed(2)] : null });
    this._try('play', () => this.e.play(name, v3(pos), opts || {}));
  }
  loop(name, pos, opts) {
    this.log({ type: 'sound', name, loop: true });
    const h = this._try('loop', () => this.e.loop(name, v3(pos), opts || {}), null);
    const safe = (f) => (...a) => { try { if (h && h[f]) h[f](...a); } catch (e) { /* engine handle gone */ } };
    return {
      setPos: (p) => safe('setPos')(v3(p)), setGain: safe('setGain'), setRate: safe('setRate'), stop: safe('stop'),
      // The engine hands out a dead dummy before unlock(); the game re-asks then.
      get dead() { return !h || !!h.dead; },
    };
  }
  // The world's own sound away and back: its music, its air, its streets and their echo. What plays
  // straight to the ears (her heart, a talk, the interface) stays. The dive at the wreck (minigames/dyk.js):
  // under the surface nothing of the island is heard.
  hush(on, tau = 0.25) {
    this._try('hush', () => {
      const e = this.e, t = e.ctx && e.ctx.currentTime;
      if (t == null) return;
      if (on && !this._hushed) this._hushed = ['musicBus', 'ambBus', 'directBus', 'earlyBus', 'revOut', 'flOut'].filter((k) => e[k] && e[k].gain).map((k) => [e[k], e[k].gain.value]);
      if (!this._hushed) return;
      for (const [bus, was] of this._hushed) { bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(on ? 0 : was, t, tau); }
      if (!on) this._hushed = null;
    });
    this.log({ type: 'audio_event', name: on ? 'hush' : 'unhush' });
  }
  setThreat(t) { this._try('setThreat', () => this.e.setThreat(t)); }
  event(name) { this.log({ type: 'audio_event', name }); this._try('event', () => this.e.event(name)); }
  update(dt) { this._try('update', () => this.e.update(dt)); }
  setMusic(id) { this._try('setMusic', () => this.e.setMusic(id)); this.musicId = id; }
  // regionmusic.js: over to id with its own fades ({ fadeIn, fadeOut } s), out with nothing after it,
  // and how far the music bus is up (harbour.js holds it at 0 at the quay in Båten)
  musicTo(id, opts) { this.log({ type: 'audio_event', name: 'music_to', id }); this._try('musicTo', () => (this.e.musicTo ? this.e.musicTo(id, opts) : this.e.setMusic(id))); this.musicId = id; }
  musicOut(fade) { this.log({ type: 'audio_event', name: 'music_out' }); this._try('musicOut', () => this.e.musicOut && this.e.musicOut(fade)); }
  musicPlaying() { return this._try('musicPlaying', () => !!(this.e.music && this.e.music.playing), false); }
  musicBusUp() { return this._try('musicBusUp', () => (this.e.musicBus ? this.e.musicBus.gain.value : 1), 1); }
  nextMusic() {
    let id = this._try('nextMusic', () => this.e.nextMusic(), null);
    if (!id && this.musicList && this.musicList.length) {
      const i = this.musicList.indexOf(this.musicId);
      id = this.musicList[(i + 1) % this.musicList.length];
      this.setMusic(id);
    }
    this.musicId = id;
    return id;
  }
  musicIds() { return this._try('musicIds', () => this.e.musicIds(), []) || []; }
  setAcoustics(on) { this._try('setAcoustics', () => this.e.setAcoustics(on)); }
  setMuted(m) { this._try('setMuted', () => this.e.setMuted(m)); }
  state() { return this._try('state', () => this.e.state(), null); }
  // What the engine actually voiced (play/loop) or received (event) since the last call.
  engineEvents() { return this._try('events', () => (this.e.events ? this.e.events() : []), []) || []; }
}
