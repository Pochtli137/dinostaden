// The talks read aloud (Kim 2026-11-22: "dom ska prata med en på riktigt").
// Every line the people say is made into a sound file when the game is built
// (tools/audio/voices/build_voices.py: Piper, a Swedish speech synthesis run
// on the Mac, one voice per person), listed in
// assets/audio/voices/manifest.json by speaker and text. A line without a
// file (a new quest before the script has run again) is spoken by the
// browser's own synthesis (speechSynthesis, a Swedish voice), with the
// person's pitch and pace from the manifest. A line with the player's name
// ({namn} in the quest's text) is played without the name (the file was made
// without it).
//
//   const V = new Voices(sound); await V.load();
//   V.prefetch(['Bashqim', 'Kungen'])     // their files fetched now (small, kept compressed)
//   const h = await V.say('Bashqim', 'Hej hej!')   // -> { dur, file, done } or null (muted, nothing to say)
//   V.stop()
//
// The files are AAC, mono, at the level of the game's people sounds
// (-18 LUFS momentary max), played straight to the ears through the UI bus;
// the music dips 5 dB while someone speaks.

const BASE = '/assets/audio/voices/';

export class Voices {
  constructor(sound, { log = null } = {}) {
    this.sound = sound; this.log = log || (() => {});
    this.man = null; this.bytes = new Map(); this.bufs = new Map(); this.cur = null; this.n = 0;
    this.stats = { played: 0, fallback: 0, missing: [] };
  }

  async load() {
    if (this._loading) return this._loading;
    this._loading = fetch(BASE + 'manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((m) => { this.man = m || { lines: {}, speakers: {} }; return this; });
    return this._loading;
  }

  static key(who, text) { return who + '|' + text; }
  entry(who, text) { return this.man && this.man.lines ? this.man.lines[Voices.key(who, text)] || null : null; }

  // the compressed files of these speakers, fetched in the background, a few at a time
  async prefetch(names) {
    await this.load();
    const want = new Set(names);
    const list = Object.entries(this.man.lines || {}).filter(([k]) => want.has(k.slice(0, k.indexOf('|')))).map(([, e]) => e.file);
    let i = 0;
    const next = async () => { while (i < list.length) { const f = list[i++]; await this._bytes(f); } };
    await Promise.all([next(), next(), next()]);
  }
  _bytes(f) {
    if (!this.bytes.has(f)) this.bytes.set(f, fetch(BASE + f).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    return this.bytes.get(f);
  }
  async _buffer(f) {
    if (this.bufs.has(f)) return this.bufs.get(f);
    const e = this.sound && this.sound.e;
    if (!e || !e.ctx) return null;
    const ab = await this._bytes(f);
    if (!ab) return null;
    let b = null;
    try { b = await e.ctx.decodeAudioData(ab.slice(0)); } catch (err) { b = null; }
    // a few decoded at a time (a decoded line is some 0.5 MB): the oldest go
    this.bufs.set(f, b);
    if (this.bufs.size > 16) { const k = this.bufs.keys().next().value; this.bufs.delete(k); }
    return b;
  }

  get muted() { const e = this.sound && this.sound.e; return !!(e && e.muted); }

  // Speak one line. who: the speaker's name as the talk shows it; text: the line as written in the
  // quest ({namn} kept); shown: the line as she reads it (the name filled in), for the fallback.
  async say(who, text, shown = text) {
    this.stop();
    if (!text || this.muted) return null;
    await this.load();
    const id = ++this.n;
    const e = this.entry(who, text);
    if (e && this.sound && this.sound.real) {
      const buf = await this._buffer(e.file);
      if (id !== this.n) return null;              // another line came first
      const h = buf && this.sound.speech ? this.sound.speech(buf, { gain_db: (this.man.gain_db || 0) + (e.gain_db || 0) }) : null;
      if (h) {
        this.cur = h; this.stats.played++;
        this.log({ type: 'voice', name: 'play', who, file: e.file, dur: e.dur });
        return { dur: e.dur || buf.duration, file: e.file, done: h.done };
      }
    }
    // the browser's own voice: a line the script has not made yet, or no audio engine
    if (!e) { this.stats.missing.push(Voices.key(who, text)); if (this.stats.missing.length > 50) this.stats.missing.shift(); }
    return this._web(who, shown, id);
  }

  _web(who, text, id) {
    const ss = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return null;
    const sp = (this.man && this.man.speakers && this.man.speakers[who]) || {};
    const u = new SpeechSynthesisUtterance(text.replace(/\{namn\}/g, ''));
    u.lang = 'sv-SE';
    const v = ss.getVoices().find((x) => /^sv(-|_|$)/i.test(x.lang));
    if (v) u.voice = v;
    u.pitch = sp.web_pitch ?? 1; u.rate = sp.web_rate ?? 1;
    u.volume = 0.9;
    let end;
    const done = new Promise((r) => { end = r; });
    u.onend = () => end(); u.onerror = () => end();
    try { ss.cancel(); ss.speak(u); } catch (err) { return null; }
    this.cur = { stop: () => { try { ss.cancel(); } catch (err) { /* */ } end(); }, web: true };
    this.stats.fallback++;
    this.log({ type: 'voice', name: 'web', who, text });
    // an estimate: about 14 characters a second
    return { dur: text.length / 14 / (u.rate || 1), file: null, done, web: true };
  }

  stop() {
    this.n++;
    if (this.cur) { const c = this.cur; this.cur = null; try { c.stop(); } catch (err) { /* */ } }
  }

  state() { return { lines: this.man ? Object.keys(this.man.lines || {}).length : 0, fetched: this.bytes.size, decoded: this.bufs.size, ...this.stats, speaking: !!this.cur }; }
}
