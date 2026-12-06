// Live adaptive score player for music candidates of kind "sequence".
//
//   const seq = new Sequencer(ctx, destination, candidate, '/assets/audio/music/');
//   await seq.load();            // fetches candidate.score and its samples
//   seq.start(when);             // AudioContext time
//   seq.setIntensity(t);         // 0 calm .. 0.5 hunted .. 1 attacked
//   seq.stop(when);
//
// The score (see tools/audio/music/dovregubben.py) is a looping grid of notes
// per part. Every part has a gain curve over intensity, and the tempo has a
// curve too, so rising threat both thickens the orchestra and accelerates it.
// Intensity is eased toward the target in score time (fast up, slow down).
//
// Scheduling is look-ahead in AudioContext time: a timer only wakes the
// pump, every note gets an exact start time on the audio clock. pump(until)
// is public so an OfflineAudioContext can drive the same code without timers
// (tools/audio/music/render_sequence.cjs renders the demo that way).
// No dependency on three.

const lerpCurve = (curve, x) => {
  if (!curve || !curve.length) return 1;
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i];
    if (x <= x1) {
      const [x0, y0] = curve[i - 1];
      return y0 + (y1 - y0) * ((x - x0) / Math.max(1e-9, x1 - x0));
    }
  }
  return curve[curve.length - 1][1];
};
const dbToGain = (db) => Math.pow(10, db / 20);

// Small deterministic PRNG, so offline renders are repeatable.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Synthetic stereo hall: decorrelated noise, exponential decay, darkening tail.
function makeHall(ctx, seconds = 2.2, predelay = 0.015, seed = 7) {
  const sr = ctx.sampleRate;
  const pd = Math.floor(predelay * sr);
  const n = Math.floor(seconds * sr) + pd;
  const ir = ctx.createBuffer(2, n, sr);
  const rnd = mulberry32(seed);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = pd; i < n; i++) {
      const t = (i - pd) / sr;
      const env = Math.exp(-6.91 * t / seconds);
      const w = rnd() * 2 - 1;
      const k = Math.min(1, t / (seconds * 0.6)) * 0.85; // more lowpass as it decays
      lp = lp + (1 - k) * (w - lp);
      d[i] = lp * env;
    }
    // a few early reflections
    for (const [dt, g] of [[0.011, 0.5], [0.019, 0.38], [0.027, 0.3], [0.041, 0.22]]) {
      const i = Math.floor((dt + (c ? 0.003 : 0)) * sr);
      if (i < n) d[i] += g;
    }
  }
  let e = 0;
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) e += d[i] * d[i]; }
  const norm = 1 / Math.sqrt(e / 2);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= norm; }
  return ir;
}

const SAMPLE_CACHE = new WeakMap(); // AudioContext -> Map(url -> Promise<AudioBuffer>)

export class Sequencer {
  constructor(ctx, destination, candidate, baseUrl = '') {
    this.ctx = ctx;
    this.destination = destination;
    this.candidate = candidate;
    this.base = baseUrl && !baseUrl.endsWith('/') ? baseUrl + '/' : baseUrl;
    this.target = 0;
    this.level = 0;
    this.playing = false;
    this.loaded = false;
    this.lookahead = 0.3; // seconds of audio scheduled ahead
    this.intervalMs = 50;
    this.timer = null;
    this.voices = new Set();
    this.missing = [];
    this.rand = mulberry32(1234);
    this.step = 0;
    this.loops = 0;
    this.nextTime = 0;
    this.bpm = 0;
  }

  async load() {
    const url = this.base + this.candidate.score;
    const dir = url.slice(0, url.lastIndexOf('/') + 1);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`score ${url}: ${res.status}`);
    const sc = await res.json();
    this.score = sc;
    const ctx = this.ctx;

    const files = new Set();
    for (const inst of Object.values(sc.instruments)) for (const z of inst.zones) files.add(z.file);
    const buffers = {};
    // Decoded samples are cached per context and URL, so a second Sequencer
    // for the same candidate (retry, switching back with M) starts at once.
    if (!SAMPLE_CACHE.has(ctx)) SAMPLE_CACHE.set(ctx, new Map());
    const cache = SAMPLE_CACHE.get(ctx);
    await Promise.all([...files].map(async (f) => {
      const u = dir + f;
      if (!cache.has(u)) {
        cache.set(u, (async () => {
          const r = await fetch(u);
          if (!r.ok) throw new Error(r.status);
          return ctx.decodeAudioData(await r.arrayBuffer());
        })());
      }
      try {
        buffers[f] = await cache.get(u);
      } catch (e) {
        cache.delete(u);
        this.missing.push(f);
      }
    }));
    this.inst = {};
    for (const [name, inst] of Object.entries(sc.instruments)) {
      const zones = inst.zones.filter((z) => buffers[z.file]).map((z) => ({ ...z, buffer: buffers[z.file] }));
      this.inst[name] = { ...inst, zones, rr: new Map() };
    }

    // per-step event index over one loop
    this.spb = sc.stepsPerBeat || 4;
    this.loopSteps = Math.round(sc.loopBeats * this.spb);
    this.events = Array.from({ length: this.loopSteps }, () => []);
    for (const p of sc.parts) {
      for (const n of p.notes) {
        const s = ((Math.round(n[0] * this.spb) % this.loopSteps) + this.loopSteps) % this.loopSteps;
        this.events[s].push({ p, midi: n[1] + (p.transpose || 0), dur: n[2], vel: n[3] });
      }
    }

    // graph: parts -> pan -> dry/out, and a send into one shared hall
    this.out = ctx.createGain();
    this.master = dbToGain(sc.masterDb || 0);
    this.out.gain.value = 0;
    this.out.connect(this.destination);
    this.dry = ctx.createGain();
    this.dry.connect(this.out);
    this.wet = ctx.createGain();
    this.wet.gain.value = sc.reverb ? sc.reverb.wet : 0;
    if (sc.reverb) {
      this.verb = ctx.createConvolver();
      this.verb.normalize = false;
      this.verb.buffer = makeHall(ctx, sc.reverb.seconds, sc.reverb.predelay);
      this.wet.connect(this.verb);
      this.verb.connect(this.out);
    }
    for (const p of sc.parts) {
      p._bus = ctx.createGain();
      p._bus.gain.value = dbToGain(p.gainDb || 0);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = p.pan || 0; p._bus.connect(pan); pan.connect(this.dry); } else p._bus.connect(this.dry);
      const send = ctx.createGain();
      send.gain.value = p.send ?? 1;
      p._bus.connect(send);
      send.connect(this.wet);
    }
    this.bpm = lerpCurve(sc.bpmCurve, 0);
    this.loaded = true;
    return this;
  }

  start(when) {
    if (!this.loaded) return;
    const ctx = this.ctx;
    const t = Math.max(when ?? ctx.currentTime + 0.05, ctx.currentTime);
    this.playing = true;
    this.step = 0;
    this.loops = 0;
    this.nextTime = t;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(this.master, t + 0.02);
    if (!(ctx instanceof (globalThis.OfflineAudioContext || function () {}))) {
      clearInterval(this.timer);
      this.timer = setInterval(() => this._tick(), this.intervalMs);
      this._tick();
    }
  }

  stop(when, fade = 0.4) {
    if (!this.loaded) return;
    const ctx = this.ctx;
    const t = Math.max(when ?? ctx.currentTime, ctx.currentTime);
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fade);
    for (const v of this.voices) {
      if (v.t0 > t) { try { v.src.stop(); } catch (e) { /* not started */ } }
      else { try { v.src.stop(t + fade + 0.05); } catch (e) { /* ended */ } }
    }
  }

  setIntensity(t) {
    this.target = Math.min(1, Math.max(0, +t || 0));
  }

  // Jump the eased level (for a test or a scene cut); normal play uses setIntensity.
  setLevelNow(t) {
    this.target = this.level = Math.min(1, Math.max(0, +t || 0));
  }

  state() {
    const beat = this.step / (this.spb || 4);
    return {
      playing: this.playing, level: +this.level.toFixed(3), target: this.target, bpm: +this.bpm.toFixed(1),
      bar: Math.floor(beat / (this.score?.beatsPerBar || 4)) + 1, beat: +(beat % (this.score?.beatsPerBar || 4)).toFixed(2),
      loops: this.loops, voices: this.voices.size, missing: this.missing.slice(),
    };
  }

  // Schedule every step that starts before `until` (AudioContext time).
  pump(until) {
    if (!this.playing) return;
    let guard = 0;
    // Fell behind (throttled timer in a hidden tab): skip the missed steps
    // silently instead of firing them all at once.
    const late = this.ctx.currentTime - 0.05;
    while (this.nextTime < late && guard++ < 100000) this._step(false);
    while (this.nextTime < until && guard++ < 104096) this._step(true);
  }

  _tick() {
    const hidden = typeof document !== 'undefined' && document.hidden;
    this.pump(this.ctx.currentTime + (hidden ? 1.5 : this.lookahead));
  }

  _step(play = true) {
    const sc = this.score;
    const bpm = lerpCurve(sc.bpmCurve, this.level);
    const dt = 60 / bpm / this.spb;
    this.bpm = bpm;
    const t = this.nextTime;
    if (play) for (const ev of this.events[this.step]) this._note(ev, t, bpm);
    // ease toward the target over this step's own duration
    const d = this.target - this.level;
    const rate = d > 0 ? sc.ease.up : sc.ease.down;
    this.level += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
    this.nextTime = t + dt;
    this.step = (this.step + 1) % this.loopSteps;
    if (this.step === 0) this.loops++;
  }

  _zone(inst, midi, vel) {
    let best = null, bd = 1e9;
    for (const z of inst.zones) {
      const d = Math.abs(z.midi - midi) * 10 + Math.abs(z.vel - vel) * 6;
      if (d < bd) { bd = d; best = z; }
    }
    if (!best) return null;
    const same = inst.zones.filter((z) => z.midi === best.midi && z.vel === best.vel);
    const k = best.midi * 1000 + Math.round(best.vel * 100);
    const i = inst.rr.get(k) || 0;
    inst.rr.set(k, i + 1);
    return same[i % same.length];
  }

  _note(ev, t, bpm) {
    const p = ev.p;
    const g = lerpCurve(p.curve, this.level) * ev.vel;
    if (g < 0.02) return;
    // optional loudness calibration per intensity (dB), so states match other candidates
    const cal = this.score.levelDbCurve ? dbToGain(lerpCurve(this.score.levelDbCurve, this.level)) : 1;
    const inst = this.inst[p.inst];
    if (!inst || !inst.zones.length) return;
    const z = this._zone(inst, ev.midi, ev.vel);
    if (!z) return;
    const ctx = this.ctx;
    const hz = this.score.humanize || {};
    const t0 = Math.max(ctx.currentTime, t + (this.rand() * 2 - 1) * (hz.time || 0));
    const vv = g * cal * (1 + (this.rand() * 2 - 1) * (hz.vel || 0));
    const rate = Math.pow(2, (ev.midi - z.midi) / 12);
    const src = ctx.createBufferSource();
    src.buffer = z.buffer;
    src.playbackRate.value = rate;
    const env = ctx.createGain();
    env.gain.setValueAtTime(vv, t0);
    let end = t0 + z.buffer.duration / rate;
    const beatSec = 60 / bpm;
    if (inst.sustain || p.durScale) {
      const hold = ev.dur * beatSec * (p.durScale || 1);
      const rel = inst.release ?? 0.12;
      const stopAt = Math.min(end, t0 + Math.max(0.06, hold) + rel);
      env.gain.setValueAtTime(vv, Math.max(t0, stopAt - rel));
      env.gain.linearRampToValueAtTime(0.0001, stopAt);
      end = stopAt;
    }
    src.connect(env);
    env.connect(p._bus);
    src.start(t0);
    src.stop(end + 0.01);
    const v = { src, t0 };
    this.voices.add(v);
    src.onended = () => { this.voices.delete(v); env.disconnect(); };
  }
}

export default Sequencer;
