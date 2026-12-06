// Offline render of a kind=sequence candidate through the real
// web/src/audio/sequencer.js, in headless Chromium (or WebKit) with an
// OfflineAudioContext, so the demo is exactly what the game plays.
//
//   python3 -m http.server 5183 --bind 127.0.0.1 --directory web &
//   node tools/audio/music/render_sequence.cjs <id> <out.wav> <seconds> <timeline> [--webkit] [--hold]
//
// timeline: "t:i,t:i,..." step targets for setIntensity, e.g. "0:0,15:0.5,30:1,45:0".
// --hold jumps the eased level (setLevelNow) instead of easing: for level checks.
// Reads the candidate from public/assets/audio/music/manifest.json when it exists,
// otherwise uses {score: "<id>/score.json"}.
const PW = process.env.PW || '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const pw = require(PW);
const fs = require('fs');
const PORT = process.env.PORT || 5183;
const [id, out, secs, tl] = process.argv.slice(2);
const webkit = process.argv.includes('--webkit');
const hold = process.argv.includes('--hold');
const timeline = (tl || '0:0').split(',').map((s) => s.split(':').map(Number));

function wav16(chans, sr) {
  const n = chans[0].length, nc = chans.length;
  const b = Buffer.alloc(44 + n * nc * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * nc * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(nc, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * nc * 2, 28); b.writeUInt16LE(nc * 2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * nc * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
    const v = Math.max(-1, Math.min(1, chans[c][i]));
    b.writeInt16LE(Math.round(v * 32767), o); o += 2;
  }
  return b;
}

(async () => {
  const browser = webkit ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.text()); });
  await page.goto(`http://127.0.0.1:${PORT}/provlyssning/`).catch(() => page.goto(`http://127.0.0.1:${PORT}/`));
  const t0 = Date.now();
  const res = await page.evaluate(async ({ id, secs, timeline, hold }) => {
    const { Sequencer } = await import('/src/audio/sequencer.js');
    const base = '/public/assets/audio/music/';
    let cand = { id, score: `${id}/score.json` };
    try {
      const m = await (await fetch(base + 'manifest.json')).json();
      cand = m.candidates.find((c) => c.id === id) || cand;
    } catch (e) { /* no manifest yet */ }
    const sr = 44100;
    const ctx = new OfflineAudioContext(2, Math.ceil(secs * sr), sr);
    const seq = new Sequencer(ctx, ctx.destination, cand, base);
    await seq.load();
    seq.start(0);
    const dt = 0.05;
    const log = [];
    for (let t = 0; t < secs; t += dt) {
      let cur = timeline[0];
      for (const p of timeline) if (p[0] <= t + 1e-9) cur = p;
      if (hold) seq.setLevelNow(cur[1]); else seq.setIntensity(cur[1]);
      seq.pump(t + dt);
      if (Math.abs(t / 1 - Math.round(t)) < dt / 2) log.push([Math.round(t), +seq.level.toFixed(2), Math.round(seq.bpm)]);
    }
    const buf = await ctx.startRendering();
    const chans = [buf.getChannelData(0), buf.getChannelData(1)];
    // ship as base64 int16 interleaved (JSON of floats would be huge)
    const n = chans[0].length;
    const i16 = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) {
      i16[2 * i] = Math.max(-32768, Math.min(32767, Math.round(chans[0][i] * 32767)));
      i16[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(chans[1][i] * 32767)));
    }
    const bytes = new Uint8Array(i16.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { b64: btoa(s), n, sr, missing: seq.missing, log, ua: navigator.userAgent };
  }, { id, secs: +secs, timeline, hold });
  const raw = Buffer.from(res.b64, 'base64');
  const i16 = new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
  const L = new Float32Array(res.n), R = new Float32Array(res.n);
  for (let i = 0; i < res.n; i++) { L[i] = i16[2 * i] / 32767; R[i] = i16[2 * i + 1] / 32767; }
  fs.writeFileSync(out, wav16([L, R], res.sr));
  let pk = 0; for (let i = 0; i < res.n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  console.log(JSON.stringify({ out, seconds: res.n / res.sr, peak: +pk.toFixed(4), missing: res.missing.length,
    engine: webkit ? 'webkit' : 'chromium', wall_s: (Date.now() - t0) / 1000, levels: res.log.filter((x, i) => i % 5 === 0) }));
  await browser.close();
})();
