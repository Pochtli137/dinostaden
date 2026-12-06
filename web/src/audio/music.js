// Music player for web/public/assets/audio/music/manifest.json.
//
// kind "stems": the layers (lugn, hot, jakt) are equally long buffers that
// start together and loop; the threat level 0..1 sets each layer's gain
// from the candidate's `mix` curves, and every change starts on the next
// beat. kind "sequence": handed to ./sequencer.js (the music part), loaded
// with a dynamic import so the engine runs if that file is missing.
// Music is dry: it never goes through the street acoustics.
//
// A candidate with `loop: [start, end]` (seconds) loops between those points
// inside its files (Skeppsholmen's strings, tools/audio/music/strings.py: the
// AAC has the loop's own audio either side, so a codec delay moves where it
// starts, never what it joins). `region` and `role` put a candidate in a
// group (web/src/regionmusic.js picks per area); nextId() stays in the group.

const DEFAULT_MIX = {
  lugn: [[0, 1], [1, 1]],
  hot: [[0.15, 0], [0.5, 1], [1, 1]],
  jakt: [[0.55, 0], [0.95, 1]],
};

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

export class MusicPlayer {
  constructor(ctx, destination, base) {
    this.ctx = ctx;
    this.base = base.endsWith('/') ? base : base + '/';
    this.out = ctx.createGain();
    this.out.connect(destination);
    this.candidates = [];
    this.byId = new Map();
    this.defaultId = null;
    this.cache = new Map(); // id -> Promise<loaded>
    this.current = null;    // {id, cand, kind, bus, ...}
    this.threat = 0;
    this.playing = false;
    this.missing = [];
    this.wantId = null;
    this.switchSeq = 0;     // token per setMusic call; a stale call retires what it built
  }

  async loadManifest(given = null) {
    try {
      let m = given;
      if (!m) {
        const r = await fetch(this.base + 'manifest.json');
        if (!r.ok) throw new Error(r.status);
        m = await r.json();
      }
      this.candidates = m.candidates || [];
      for (const c of this.candidates) this.byId.set(c.id, c);
      this.defaultId = m.default && this.byId.has(m.default) ? m.default : this.candidates[0]?.id ?? null;
    } catch (e) {
      this.missing.push('music/manifest.json');
    }
    this.wantId = this.defaultId;
  }

  ids() { return this.candidates.map((c) => c.id); }

  async _buffer(rel) {
    try {
      const r = await fetch(this.base + rel);
      if (!r.ok) throw new Error(r.status);
      return await this.ctx.decodeAudioData(await r.arrayBuffer());
    } catch (e) {
      this.missing.push('music/' + rel);
      return null;
    }
  }

  _load(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    const cand = this.byId.get(id);
    const p = (async () => {
      if (!cand) return null;
      const L = { id, cand, kind: cand.kind, layers: {}, stingers: {} };
      const st = Object.entries(cand.stingers || {});
      await Promise.all(st.map(async ([k, f]) => { L.stingers[k] = await this._buffer(f); }));
      if (cand.kind === 'sequence') {
        try {
          const mod = await import('./sequencer.js');
          L.Sequencer = mod.Sequencer || mod.default;
        } catch (e) {
          this.missing.push('src/audio/sequencer.js');
        }
      } else {
        const ent = Object.entries(cand.layers || {});
        await Promise.all(ent.map(async ([k, f]) => { L.layers[k] = await this._buffer(f); }));
      }
      return L;
    })();
    this.cache.set(id, p);
    return p;
  }

  beatDur() {
    const c = this.current?.cand;
    return 60 / (c?.bpm || 120);
  }

  // Next beat on the audio clock of the running stems (or now + 50 ms).
  nextBeat(after = this.ctx.currentTime + 0.02) {
    const cur = this.current;
    if (!cur || cur.kind !== 'stems' || cur.t0 == null) return after + 0.03;
    const b = this.beatDur();
    return cur.t0 + Math.ceil((after - cur.t0) / b) * b;
  }

  // Over to `id` with its own fades (the ferry, the farm's dusk): the old
  // candidate goes out over fadeOut s, the new comes in over fadeIn s.
  to(id, { fadeIn = 0.6, fadeOut = 0.6 } = {}) {
    this.playing = true;
    return this.setMusic(id, { fadeIn, fadeOut });
  }

  async start(id = this.wantId) {
    this.playing = true;
    const cur = this.current;
    // Same candidate still alive (retry, play again): lift the duck instead
    // of building a new instance, so the music neither restarts nor goes silent.
    if (cur && !cur.dead && cur.id === id) { this.resume(); return id; }
    return this.setMusic(id);
  }

  // Bring a ducked or silenced (death stinger) candidate back over a beat.
  resume(fade = 0.6) {
    const cur = this.current;
    if (!cur || cur.dead) return;
    const t = this.ctx.currentTime;
    const p = cur.bus.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(1, t + fade);
    this.setThreat(this.threat);
  }

  stop(fade = 0.8) {
    this.playing = false;
    if (this.current) this._retire(this.current, fade);
    this.current = null;
  }

  async setMusic(id, { fadeIn = null, fadeOut = 0.6 } = {}) {
    if (!this.byId.has(id)) return this.wantId;
    this.wantId = id;
    const tok = ++this.switchSeq;
    if (!this.playing) { this._load(id); return id; }
    const L = await this._load(id);
    if (!L || tok !== this.switchSeq || !this.playing) return id;
    const t = this.ctx.currentTime + 0.05;
    const hadOld = !!this.current;
    const cur = { ...L, bus: this.ctx.createGain(), gains: {}, t0: t, sources: [] };
    cur.bus.gain.value = 0; // silent until t0 too (a gain node starts at 1)
    cur.bus.gain.setValueAtTime(0, t);
    cur.bus.gain.linearRampToValueAtTime(1, t + (fadeIn != null ? fadeIn : hadOld ? 0.6 : 0.05));
    cur.bus.connect(this.out);
    if (L.kind === 'sequence') {
      if (L.Sequencer) {
        try {
          cur.seq = new L.Sequencer(this.ctx, cur.bus, L.cand, this.base);
          await cur.seq.load();
          if (tok !== this.switchSeq || !this.playing) {
            // a later setMusic (or stop) won while the samples decoded
            try { cur.bus.disconnect(); } catch (e) { /* gone */ }
            return id;
          }
          cur.seq.setIntensity(this.threat);
          if (cur.seq.setLevelNow) cur.seq.setLevelNow(this.threat);
          cur.seq.start(this.ctx.currentTime + 0.05);
          if (cur.seq.missing?.length) this.missing.push(...cur.seq.missing.map((f) => 'music/' + f));
        } catch (e) {
          this.missing.push('music/' + (L.cand.score || id));
        }
      }
    } else {
      for (const [k, buf] of Object.entries(L.layers)) {
        if (!buf) continue;
        const g = this.ctx.createGain();
        g.gain.value = this._layerGain(L.cand, k, this.threat);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const lp = L.cand.loop;
        if (lp && lp[1] > lp[0] && lp[1] <= buf.duration + 1e-3) { src.loopStart = lp[0]; src.loopEnd = lp[1]; }
        src.connect(g); g.connect(cur.bus);
        src.start(t, src.loopEnd > 0 ? src.loopStart : 0);
        cur.gains[k] = { node: g, target: g.gain.value, lastAt: t };
        cur.sources.push(src);
      }
    }
    // retire whatever is current now, not what was current before the await
    if (this.current && this.current !== cur) this._retire(this.current, fadeOut);
    this.current = cur;
    return id;
  }

  _retire(c, fade) {
    const t = this.ctx.currentTime;
    c.bus.gain.cancelScheduledValues(t);
    c.bus.gain.setValueAtTime(c.bus.gain.value, t);
    c.bus.gain.linearRampToValueAtTime(0, t + fade);
    if (c.seq) c.seq.stop(t, fade);
    for (const s of c.sources) { try { s.stop(t + fade + 0.05); } catch (e) { /* ended */ } }
    setTimeout(() => { try { c.bus.disconnect(); } catch (e) { /* gone */ } }, (fade + 0.2) * 1000);
  }

  nextId() {
    const me = this.byId.get(this.wantId);
    const grp = (c) => (c && c.region ? c.region + '/' + (c.role || '') : '');
    const ids = this.candidates.filter((c) => grp(c) === grp(me)).map((c) => c.id);
    if (!ids.length) return null;
    const i = ids.indexOf(this.wantId);
    return ids[(i + 1) % ids.length];
  }

  _layerGain(cand, layer, t) {
    const mix = cand.mix || DEFAULT_MIX;
    return Math.max(0, Math.min(1, lerpCurve(mix[layer] || DEFAULT_MIX[layer], t)));
  }

  setThreat(t) {
    this.threat = Math.max(0, Math.min(1, +t || 0));
    const cur = this.current;
    if (!cur) return;
    if (cur.seq) { cur.seq.setIntensity(this.threat); return; }
    // stems: glide each changed layer toward its new gain from the next
    // beat. setTargetAtTime starts from whatever value the parameter has
    // then, so nothing is cancelled and no step can appear (a cancel would
    // drop a running ramp and jump back to its start value). In over about
    // one beat, out over about two (three time constants).
    const tb = this.nextBeat();
    const b = this.beatDur();
    for (const [k, g] of Object.entries(cur.gains)) {
      const target = this._layerGain(cur.cand, k, this.threat);
      if (Math.abs(target - g.target) < 0.03) continue;
      const tc = (target > g.target ? b : 2 * b) / 3;
      g.node.gain.setTargetAtTime(target, Math.max(tb, g.lastAt || 0), tc);
      g.lastAt = Math.max(tb, g.lastAt || 0);
      g.target = target;
    }
  }

  // Stinger on the next beat; `duck` lowers the layers meanwhile.
  stinger(name, { duckDb = -8, stopAfter = false } = {}) {
    const cur = this.current;
    const buf = cur?.stingers?.[name];
    const t = this.nextBeat();
    if (cur && duckDb) {
      const p = cur.bus.gain;
      const back = buf ? buf.duration : 1;
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.linearRampToValueAtTime(stopAfter ? 0 : Math.pow(10, duckDb / 20), t + 0.15);
      if (!stopAfter) p.linearRampToValueAtTime(1, t + back + 0.6);
    }
    if (buf) {
      const s = this.ctx.createBufferSource();
      s.buffer = buf;
      s.connect(this.out);
      s.start(t);
    }
    // stopAfter (death) only silences the bus: the candidate keeps running
    // under it, so 'retry' lifts it again without reloading or restarting.
    if (stopAfter && cur) cur.silenced = true;
  }

  state() {
    const cur = this.current;
    const layers = {};
    if (cur?.seq) layers.sequence = +(cur.seq.state?.().level ?? this.threat);
    else if (cur) for (const [k, g] of Object.entries(cur.gains)) layers[k] = +g.target.toFixed(2);
    return { id: this.wantId, playing: this.playing && !!cur && !cur.dead, kind: cur?.kind ?? null, layers };
  }
}
