// Speed and memory measured in the game as it runs (TODO punkt 3, Kim 2026-11-22
// "jobba med speed och performance"). Not a test: numbers for a before and after.
//   scripts/slot.sh node scripts/fart.mjs                      (from web/, a server up)
//   URL=http://127.0.0.1:5196  THROTTLE=4 (CPU slowed 4x while measuring, a stand-in for an iPad)
//   SEK=8 (s per place)  VY=stortorget,farja  DPR=1  W=1280 H=720  TAG=fore  GPUTID=0 (no GPU timer)
//   kastell_gl: Kastellholmen's plateau, the camera pinned on Gröna Lund (the backdrop's park, gronalund.js)
//   VY names: stortorget vasterlanggatan grand (Mårten Trotzigs gränd) jarntorget skeppsbron munkbroleden slussen lillanygatan lopslinga cykelslinga farja gard kastellet vraket dyket kastell_gl (missions off) samtal kaj (a second page,
//   missions on: the talk with Bashqim at Munkbron, sido/talk.js; the quiet at the quay in Båten, harbour.js,
//   with the story's phone; both skipped where the code has neither)
//   lillanygatan: standing by the bicycles outside Gamla Stans Cykel; lopslinga and cykelslinga: the bot runs,
//   then rides, the same loop (Kåkbrinken up to Stortorget and back by Yxsmedsgränd, SLINGA_SEK=40 s of it) and the
//   streaming is watched: the nearest tile not yet shown, frame by frame (docs/cykel.md)
//   FORDON=moto|car: cykelslinga rides the motorcycle or the car instead of the bicycle (docs/fordon.md)
//   sparkraka (only when named in VY): on Skeppsholmen the bot rides the kick scooter at top speed back and forth
//   along the island's longest straight for SLINGA_SEK s, the frames measured while she rides (docs/fordon.md)
//   PROF=1   the CPU profile of every place: the functions with the most time (self and total)
//   HEAP=1   the sampled heap profile of the start: where the live JS memory was allocated
//   ABL=1    each place drawn by hand with gl.finish(), with parts turned off one at a time
//   FOLK=nara  the whole crowd stood round her at each place of Gamla stan (docs/slice-folk.md)
//   GPUTID=0 no GPU timer queries (unreliable in Chrome on Metal; serieMs is the measure that holds)
//   the ferry ('farja') and Skeppsholmen's pier ('brygga') look at the backdrop with a pinned camera:
//   from the water towards Kastellholmen, Gröna Lund and Stadsgården, and from the pier at Djurgården
// Out: one JSON line per place and blender/cache/fart/<TAG>.json.
//
// Per place, the frames in real time (the hero standing, the camera panning 15 degrees/s to 75,
// the director quiet and no dinosaurs): the CPU time of update() and render() (__game.perf),
// the GPU time of render() (__game.gpu, a timer query round each frame), the gap between
// frames, frames over 33 ms; the draw calls and triangles. The memory right after the
// start and on Skeppsholmen: the JS heap after a forced GC (Runtime.getHeapUsage), and
// what the page has given the GPU (texImage, texStorage, renderbufferStorage and bufferData
// counted in an init script, deletes subtracted; the canvas's own buffers estimated).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/fart');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5196';
const TAG = process.env.TAG || 'nu';
const W = +(process.env.W || 1280), H = +(process.env.H || 720), DPR = +(process.env.DPR || 1);
const THROTTLE = +(process.env.THROTTLE || 1);
const SEK = +(process.env.SEK || 8);
const ONLY = process.env.VY ? process.env.VY.split(',') : null;
const want = (n) => !ONLY || ONLY.includes(n);
// the scooter's straight on Skeppsholmen (151 m along z = -30 past the farm: scripts/spark_fart_prov.mjs "rakor på ön")
const SPARKRAKA = ONLY && ONLY.includes('sparkraka') ? [[990, -30], [846, -30]] : null;

// [name, x, z, heading]
const GAMLA = [
  ['stortorget', -12.0, -3.2, 251.8],
  ['vasterlanggatan', -75, 13, 155],
  ['jarntorget', 128, 255, 300],         // the middle of Järntorget, looking toward the mouth of Västerlånggatan
  ['skeppsbron', 295, -60, 80],          // vid kajen mot Skeppsholmen, vattnet och spegeln i bild
  ['munkbroleden', -196, 150, 170],      // mitt på Munkbroleden, längs tunnelbanestationens mur (2026-12-01)
  ['slussen', 160, 378, 200],            // på Vattentorget nedanför trapporna, bassängen och Slussbron i bild (2026-12-05)
  ['trangsund', -57.8, -71.8, 75],       // on Trångsund outside Storkyrkan's door (2026-12-06, docs/storkyrkan.md)
  ['storkyrkan', -37.1, -81.8, 75],      // in the church's centre aisle, looking at the choir
  ['grand', 107.05, 239.14, 17.7],       // the foot of Mårten Trotzigs gränd, looking up its steps (2026-12-20, kamera.mjs's start there)
];
const GARD = ['gard', 992, -22, 270];
// Kastellholmen (2026-12-01): the terrace south-west of Kastellet looking at it, the west quay looking at the wreck
const KASTELL = [['kastellet', 1088, 272, 50], ['vraket', 966, 228, 270]];
// [name, x, z, heading, camera, target]: the pier on Skeppsholmen, the camera pinned on Djurgården's west end
const BRYGGA = ['brygga', 1040, 4, 90, [1058, 5, 8], [1500, 10, 220]];
// Kastellholmen's plateau beside Kastellet, the camera pinned on Gröna Lund across the water (2026-12-14, docs/kulissen.md)
const KASTELL_GL = ['kastell_gl', 1120, 255, 90, [1440, 45, 205]];
const FARJA_CAM = [[760, 6, 372], [1500, 12, 520]];
// GPUTID=0: no GPU timer query round the frames (in Chrome it holds back the occlusion's answers a frame)
const GPUTID = process.env.GPUTID !== '0';

// What the page gives the GPU, counted at the WebGL calls (bytes per object, by kind).
const GL_TRACK = () => {
  const P = WebGL2RenderingContext.prototype;
  const T = window.__glmem = { tex: new Map(), rb: new Map(), buf: new Map(), bound: { tex: new WeakMap(), buf: new WeakMap() }, dim: new Map() };
  const BPP = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x822f: 4, 0x8230: 8, 0x822d: 2, 0x822e: 4, 0x8229: 1, 0x822b: 2, 0x88f0: 4, 0x81a6: 4, 0x8cac: 4, 0x8cad: 8, 0x81a5: 2, 0x8051: 4, 0x8c41: 4, 0x8d62: 2, 0x8056: 2, 0x8057: 4, 0x8c3a: 4, 0x8c3d: 4, 0x1908: 4, 0x1907: 4, 0x1903: 1, 0x8227: 2, 0x1909: 1, 0x190a: 2 };
  const TYPE = { 0x1401: 1, 0x140b: 2, 0x1406: 4, 0x8d61: 2 };
  const bpp = (fmt, type) => {
    if (fmt === 0x1908 || fmt === 0x1907) return 4 * (TYPE[type] || 1);   // RGBA, RGB (padded) unsized
    return BPP[fmt] || 4;
  };
  const cur = { tex: { 0x0de1: new Map(), 0x8513: new Map(), 0x806f: new Map(), 0x8c1a: new Map() } };
  let unit = 0x84c0;
  const oActive = P.activeTexture; P.activeTexture = function (u) { unit = u; return oActive.call(this, u); };
  const boundTex = new Map();   // `${unit}:${target}` -> texture
  const oBind = P.bindTexture; P.bindTexture = function (t, o) { boundTex.set(unit + ':' + (t === 0x8515 || (t > 0x8515 && t <= 0x851a) ? 0x8513 : t), o); return oBind.call(this, t, o); };
  const texOf = (t) => boundTex.get(unit + ':' + (t >= 0x8515 && t <= 0x851a ? 0x8513 : t));
  const setTex = (o, key, b) => { if (!o) return; let m = T.tex.get(o); if (!m) T.tex.set(o, m = new Map()); m.set(key, b); };
  const oTI = P.texImage2D; P.texImage2D = function (t, lvl, fmt, ...r) {
    let w, h, type;
    if (r.length >= 6) { w = r[0]; h = r[1]; type = r[4]; } else { const src = r[2]; w = src.width || src.videoWidth || 0; h = src.height || src.videoHeight || 0; type = r[1]; }
    setTex(texOf(t), t + ':' + lvl, w * h * bpp(fmt, type));
    if (lvl === 0 && texOf(t)) T.dim.set(texOf(t), w + 'x' + h + ' ' + fmt.toString(16));
    return oTI.call(this, t, lvl, fmt, ...r);
  };
  const oTS = P.texStorage2D; P.texStorage2D = function (t, levels, fmt, w, h) {
    let b = 0; for (let i = 0; i < levels; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * bpp(fmt);
    setTex(texOf(t), 'storage', b * (t === 0x8513 ? 6 : 1));
    if (texOf(t)) T.dim.set(texOf(t), w + 'x' + h + ' ' + fmt.toString(16) + ' L' + levels + (t === 0x8513 ? ' cube' : ''));
    return oTS.call(this, t, levels, fmt, w, h);
  };
  const oTS3 = P.texStorage3D; P.texStorage3D = function (t, levels, fmt, w, h, d) {
    let b = 0; for (let i = 0; i < levels; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * d * bpp(fmt);
    setTex(texOf(t), 'storage', b);
    return oTS3.call(this, t, levels, fmt, w, h, d);
  };
  const oTI3 = P.texImage3D; P.texImage3D = function (t, lvl, fmt, w, h, d, b0, f2, type, ...r) {
    setTex(texOf(t), t + ':' + lvl, w * h * d * bpp(fmt, type));
    return oTI3.call(this, t, lvl, fmt, w, h, d, b0, f2, type, ...r);
  };
  const oCT = P.compressedTexImage2D; P.compressedTexImage2D = function (t, lvl, fmt, w, h, b0, data, ...r) {
    setTex(texOf(t), t + ':' + lvl, data && data.byteLength ? data.byteLength : 0);
    return oCT.call(this, t, lvl, fmt, w, h, b0, data, ...r);
  };
  const oGM = P.generateMipmap; P.generateMipmap = function (t) {
    const o = texOf(t), m = o && T.tex.get(o);
    if (m && m.has(t + ':0')) m.set(t + ':mips', Math.round(m.get(t + ':0') / 3));
    return oGM.call(this, t);
  };
  const oDT = P.deleteTexture; P.deleteTexture = function (o) { T.tex.delete(o); return oDT.call(this, o); };
  let rb = null;
  const oBR = P.bindRenderbuffer; P.bindRenderbuffer = function (t, o) { rb = o; return oBR.call(this, t, o); };
  const oRS = P.renderbufferStorage; P.renderbufferStorage = function (t, fmt, w, h) { if (rb) T.rb.set(rb, w * h * (BPP[fmt] || 4)); return oRS.call(this, t, fmt, w, h); };
  const oRSM = P.renderbufferStorageMultisample; P.renderbufferStorageMultisample = function (t, s, fmt, w, h) { if (rb) T.rb.set(rb, w * h * (BPP[fmt] || 4) * Math.max(1, s)); return oRSM.call(this, t, s, fmt, w, h); };
  const oDR = P.deleteRenderbuffer; P.deleteRenderbuffer = function (o) { T.rb.delete(o); return oDR.call(this, o); };
  const boundBuf = new Map();
  const oBB = P.bindBuffer; P.bindBuffer = function (t, o) { boundBuf.set(t, o); return oBB.call(this, t, o); };
  const oBD = P.bufferData; P.bufferData = function (t, d, ...r) { const o = boundBuf.get(t); if (o) T.buf.set(o, typeof d === 'number' ? d : (d ? d.byteLength : 0)); return oBD.call(this, t, d, ...r); };
  const oDB = P.deleteBuffer; P.deleteBuffer = function (o) { T.buf.delete(o); return oDB.call(this, o); };
  // decoded audio (AudioBuffer is not in the JS heap): every buffer made, weakly, summed after a GC
  const AB = window.__abufs = [];
  const BA = (window.BaseAudioContext || window.AudioContext).prototype;
  const oDec = BA.decodeAudioData; BA.decodeAudioData = function (...a) { const pr = oDec.apply(this, a); return pr && pr.then ? pr.then((b) => { AB.push(new WeakRef(b)); return b; }) : pr; };
  const oCB = BA.createBuffer; BA.createBuffer = function (...a) { const b = oCB.apply(this, a); AB.push(new WeakRef(b)); return b; };
};

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const errors = [];
let page, cdp;
async function openPage() {
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  await page.addInitScript(GL_TRACK);
  cdp = await page.context().newCDPSession(page);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (process.env.LOGS && m.type() === 'log') console.log('log:', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
}
await openPage();
const res = { tag: TAG, url: BASE, w: W, h: H, dpr: DPR, throttle: THROTTLE, sek: SEK, places: {}, mem: {} };
const g = (fn, arg) => page.evaluate(fn, arg);

if (process.env.HEAP) { await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 256 * 1024 }); }
const t0 = Date.now();
const FIRST = ['stortorget', 'vasterlanggatan', 'grand', 'skeppsbron', 'lillanygatan', 'lopslinga', 'cykelslinga', 'farja', 'gard', 'dack', 'brygga', 'kastellet', 'vraket', 'dyket', 'kastell_gl'].some(want) || !!SPARKRAKA;
if (FIRST) {
  await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&farjetid=40&titlar=0&uppdrag=0' + (process.env.EXTRA || ''));
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
  res.playS = (Date.now() - t0) / 1000;
}

const settle = async (maxS = 30) => {
  for (let i = 0; i < maxS * 4; i++) {
    if (await g(() => window.__game.ready(60))) return true;
    await page.waitForTimeout(250);
    await g(() => window.__game.step(1));
  }
  return false;
};
const hush = () => g(() => { const D = window.__dbg; const zones = D.level.data.spawn.dino_zones || []; zones.forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });

async function mem(name) {
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  const hu = await cdp.send('Runtime.getHeapUsage');
  const m = await g((fine) => {
    const T = window.__glmem, D = window.__dbg, sum = (mp) => { let s = 0; for (const v of mp.values()) s += typeof v === 'number' ? v : [...v.values()].reduce((a, b) => a + b, 0); return s; };
    const c = D.renderer.domElement, attrs = D.renderer.getContext().getContextAttributes();
    // the canvas: colour and depth-stencil, multisampled when antialias is on, plus the resolved colour
    const px = c.width * c.height, canvas = px * 8 * (attrs.antialias ? 4 : 1) + (attrs.antialias ? px * 4 : 0);
    const info = D.renderer.info;
    // decoded audio still alive (after the GC above): float32 per sample and channel
    let audio = 0, nAudio = 0; const abig = [];
    for (const w of (window.__abufs || [])) { const b = w.deref(); if (b) { const n = b.length * b.numberOfChannels * 4; audio += n; nAudio++; abig.push([b._file || '', +b.duration.toFixed(1), b.numberOfChannels, b.sampleRate, +(n / 1048576).toFixed(1)]); } }
    abig.sort((x, y) => y[4] - x[4]);
    // the biggest textures, labelled by the three texture that owns them where one in the scene does
    const label = new Map();
    const props = D.renderer.properties;
    D.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const v = m[k]; if (v && v.isTexture) { const p = props.get(v); if (p && p.__webglTexture) label.set(p.__webglTexture, k + ' ' + (v.name || (v.image && v.image.src ? v.image.src.split('/').slice(-2).join('/') : v.constructor.name)) + ' ' + (o.name || '').slice(0, 30)); } } });
    const groups = new Map();
    for (const [o, mp] of T.tex) { const b = [...mp.values()].reduce((a, c) => a + c, 0); const l = label.get(o) || '(inte i scenen)'; const k = fine ? l.split(' ').slice(0, 2).join(' ').replace(/[0-9_-]+/g, '#') + ' ' + (T.dim.get(o) || '') : (l.split(' ')[0] + ' ' + (l.split(' ')[1] || '').split('/')[0].replace(/[0-9_.-]+.*$/, '')).trim() + (label.has(o) ? '' : ' ' + (T.dim.get(o) || '')); const gr = groups.get(k) || { n: 0, b: 0 }; gr.n++; gr.b += b; groups.set(k, gr); }
    const big = [...groups.entries()].sort((a, b) => b[1].b - a[1].b).slice(0, 40).map(([k, v]) => [k, v.n, +(v.b / 1048576).toFixed(1)]);
    return { audio, nAudio, audioTop: abig.slice(0, 12), big, textures: sum(T.tex), renderbuffers: sum(T.rb), buffers: sum(T.buf), canvas, nTex: T.tex.size, nBuf: T.buf.size, nRb: T.rb.size, three: { textures: info.memory.textures, geometries: info.memory.geometries, programs: info.programs.length }, perfHeap: performance.memory ? performance.memory.usedJSHeapSize : null, objects: (() => { let n = 0; D.scene.traverse(() => n++); return n; })() };
  }, process.env.TEX === '2');
  const MB = (b) => +(b / 1048576).toFixed(1);
  if (process.env.TEX) { console.log('texturer (grupp, antal, MB):'); for (const r of m.big) console.log('  ' + r.join('\t')); }
  const out = { perfHeapMB: m.perfHeap ? MB(m.perfHeap) : null, heapMB: MB(hu.usedSize), heapTotalMB: MB(hu.totalSize), embedderMB: hu.embedderHeapUsedSize != null ? MB(hu.embedderHeapUsedSize) : null, backingMB: hu.backingStorageSize != null ? MB(hu.backingStorageSize) : null,
    audioMB: MB(m.audio), nAudio: m.nAudio, audioTop: m.audioTop,
    gpuMB: MB(m.textures + m.renderbuffers + m.buffers + m.canvas), gpu: { texMB: MB(m.textures), rbMB: MB(m.renderbuffers), bufMB: MB(m.buffers), canvasMB: MB(m.canvas), nTex: m.nTex, nBuf: m.nBuf, nRb: m.nRb }, three: m.three, objects: m.objects };
  res.mem[name] = out;
  console.log(`minne ${name}: ${JSON.stringify(out)}`);
  return out;
}

if (process.env.HEAP) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  // the live bytes by the nearest frame in the game's own code, and by the allocating function
  const own = new Map(), self = new Map();
  const walk = (n, stack) => {
    const f = n.callFrame, name = `${f.functionName || '(anon)'} ${(f.url || '').split('/').slice(-1)[0]}:${f.lineNumber + 1}`;
    const st = stack.concat([{ name, url: f.url || '' }]);
    if (n.selfSize) {
      self.set(name, (self.get(name) || 0) + n.selfSize);
      const mine = [...st].reverse().find((s) => /\/src\/(?!.*node_modules)/.test(s.url) && !/three/.test(s.url));
      const k = mine ? mine.name : '(three eller webbläsaren)';
      own.set(k, (own.get(k) || 0) + n.selfSize);
    }
    for (const c of n.children || []) walk(c, st);
  };
  walk(profile.head, []);
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(v / 1048576).toFixed(1)]);
  res.heapProfile = { own: top(own, 30), self: top(self, 20) };
  console.log('heap, närmaste egna funktion (MB):'); for (const [k, v] of res.heapProfile.own) console.log(`  ${v}\t${k}`);
  console.log('heap, allokerande funktion (MB):'); for (const [k, v] of res.heapProfile.self) console.log(`  ${v}\t${k}`);
}
if (FIRST) await mem('start');

const q = (a, p) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2); };
const stats = (a) => ({ p50: q(a, 0.5), p95: q(a, 0.95), p99: q(a, 0.99), max: q(a, 1) });

async function profileWindow(s) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await page.waitForTimeout(s * 1000);
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = new Map();
  for (let i = 0; i < profile.samples.length; i++) dt.set(profile.samples[i], (dt.get(profile.samples[i]) || 0) + (profile.timeDeltas[i] || 0));
  const self = new Map(), total = new Map();
  const nm = (n) => `${n.callFrame.functionName || '(anon)'} ${(n.callFrame.url || '').split('/').slice(-1)[0].split('?')[0]}:${n.callFrame.lineNumber + 1}`;
  const rec = (id, seen) => {
    const n = byId.get(id), k = nm(n);
    let t = dt.get(id) || 0;
    self.set(k, (self.get(k) || 0) + t);
    const s2 = new Set(seen); s2.add(k);
    for (const c of n.children || []) t += rec(c, s2);
    if (!seen.has(k)) total.set(k, (total.get(k) || 0) + t);
    return t;
  };
  rec(profile.nodes[0].id, new Set());
  const all = [...dt.values()].reduce((a, b) => a + b, 0);
  const top = (m, n) => [...m.entries()].filter(([k]) => !/^\((idle|program|root|garbage collector)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(100 * v / all).toFixed(1)]);
  return { self: top(self, 25), total: top(total, 40), gc: +(100 * ([...self.entries()].filter(([k]) => /garbage/.test(k)).reduce((a, [, v]) => a + v, 0)) / all).toFixed(1), idle: +(100 * ([...self.entries()].filter(([k]) => /^\(idle\)/.test(k)).reduce((a, [, v]) => a + v, 0)) / all).toFixed(1) };
}

// real time for SEK seconds, the camera panning; returns the frame stats
async function measure(name, { pan = true, warm = 1500, sek = SEK, tiles = false } = {}) {
  await g((gt) => { window.__game.perf(true); window.__game.gpu(gt, true); window.__game.realtime(); }, GPUTID);
  // the draw calls of every frame (the occlusion's answers vary frame by frame)
  await g(([pan, tiles]) => { window.__pan = true; window.__panDeg = 0; window.__dr = []; window.__st = { near: 1e9, within60: 0, within100: 0, frames: 0, d: 0, last: null, top: 0 };
    const f = () => {
      if (!window.__pan) return;
      // (the pan stops at 75 deg from where she faces: the look's old limit, so code with the look's
      // whole turn round her, 2026-12-14, and code without it are measured on the same view)
      if (pan && window.__panDeg < 75) { window.__game.look(0.25, 0); window.__panDeg += 0.25; }
      window.__dr.push(window.__dbg.G.sceneDrawn ?? window.__dbg.G.sceneCalls);
      if (tiles) {
        // the streaming behind or ahead of her: the nearest tile that is not shown yet, and how far she went
        const D = window.__dbg, L = D.level, h = D.hero, S = window.__st;
        let near = 1e9, which = null;
        for (const t of L.tiles || []) if (t.state !== 'shown' && t.state !== 'failed') { const d = L._dist(t, h.pos.x, h.pos.z); if (d < near) { near = d; which = t; } }
        if (near < S.near && which) S.nearAt = [Math.round(h.pos.x), Math.round(h.pos.z), which.state, S.frames];
        S.frames++; S.near = Math.min(S.near, near); if (near < 60) S.within60++; if (near < 100) S.within100++;
        if (S.last) S.d += Math.hypot(h.pos.x - S.last[0], h.pos.z - S.last[1]);
        S.last = [h.pos.x, h.pos.z]; S.top = Math.max(S.top, h.speed);
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f); }, [pan, tiles]);
  await page.waitForTimeout(warm);   // the first frames after the switch to real time out
  await g((gt) => { window.__game.perf(true); window.__game.gpu(gt, true); window.__dr = []; const S = window.__st; S.near = 1e9; S.nearAt = null; S.within60 = S.within100 = S.frames = 0; S.d = 0; S.top = 0; }, GPUTID);
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  let prof = null;
  if (process.env.PROF) prof = await profileWindow(sek); else await page.waitForTimeout(sek * 1000);
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const r = await g(() => { window.__pan = false; const dr = (window.__dr || []).filter((x) => x != null); const p = window.__game.perf(false, true); const gp = window.__game.gpu(false, true); const s = window.__game.state(); return { p, gpu: gp.ms, ext: gp.ext, calls: window.__dbg.G.sceneDrawn ?? window.__dbg.G.sceneCalls, occ: window.__game.occlusion ? window.__game.occlusion() : null, tris: s.renderer.triangles, programs: s.renderer.programs, textures: s.renderer.textures, phase: s.phase, dr }; });
  const out = {
    draws: stats(r.dr), drawsMean: r.dr.length ? Math.round(r.dr.reduce((a, b) => a + b, 0) / r.dr.length) : null,
    frames: r.p.n, cpu: stats(r.p.cpus), update: r.p.update, gap: r.p.gap, over33: r.p.over33, over50: r.p.over50,
    gpu: r.gpu.length ? stats(r.gpu) : null, gpuN: r.gpu.length, gpuExt: r.ext, calls: r.calls, occ: r.occ, tris: r.tris, programs: r.programs, textures: r.textures, phase: r.phase,
  };
  if (prof) out.prof = prof;
  // the people at the place (people.js stats of the last frame): how many, and how many of them posed
  out.folk = await g(() => { const p = window.__game.state().people; return p ? { n: p.n, animated: p.animated, cheap: p.cheap, frozen: p.frozen, ms: p.ms, within40: p.people.filter((q) => Math.hypot(q.x - window.__dbg.hero.pos.x, q.z - window.__dbg.hero.pos.z) < 40).length } : null; });
  if (tiles) { const S = await g(() => window.__st); out.stream = { nearestNotShownM: S.near > 1e8 ? null : +S.near.toFixed(1), framesWithin60: S.within60, framesWithin100: S.within100, frames: S.frames, metres: +S.d.toFixed(0), mps: +(S.d / sek).toFixed(2), top: +S.top.toFixed(2), nearestAt: S.nearAt || null }; }
  res.places[name] = out;
  console.log(`${name}: ${JSON.stringify({ ...out, prof: undefined })}`);
  if (prof) { console.log('  själv %:', prof.self.slice(0, 15).map(([k, v]) => `${v} ${k}`).join(' | ')); console.log('  totalt %:', prof.total.slice(0, 30).map(([k, v]) => `${v} ${k}`).join(' | ')); console.log(`  gc ${prof.gc} %, idle ${prof.idle} %`); }
  await g(() => window.__game.step(1));   // back to stepping by hand
  return out;
}

// each part off in turn, frames drawn by hand closed with gl.finish (CPU and GPU in series)
async function ablate(name, all) {
  const r = await g(async (all) => {
    const D = window.__dbg, gl = D.renderer.getContext(), px = new Uint8Array(4);
    const run = (n) => { const t = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); window.__game.step(1, 0); gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - t0); } t.sort((a, b) => a - b); return +t[Math.floor(t.length / 2)].toFixed(2); };
    const W = window.__water, R = D.renderer;
    const P = D.post;
    const parts = {
      bas: [() => {}, () => {}],
      skuggor: [() => { R.shadowMap.autoUpdate = false; }, () => { R.shadowMap.autoUpdate = true; }],
      vattenspegel: [() => { if (W) W.mode = 'himmel'; }, () => { if (W) W.mode = 'plan'; }],
      efterbehandling: [() => { if (P) P.on = false; }, () => { if (P) P.on = true; }],
    };
    if (!all) for (const k of Object.keys(parts)) if (k !== 'bas') delete parts[k];
    run(20);
    const out = {};
    for (let k = 0; k < 3; k++) for (const [n, [off, on]] of Object.entries(parts)) { off(); run(5); const v = run(30); on(); out[n] = Math.min(out[n] ?? 1e9, v); }
    return out;
  }, all);
  res.places[name].abl = r;
  res.places[name].serieMs = r.bas;
  console.log(`  ${name} utan: ${JSON.stringify(r)}`);
}

if (FIRST) await hush();
for (const [name, x, z, h] of GAMLA) {
  if (!want(name)) continue;
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  await settle();
  // FOLK=nara: every person of the crowd stood within 6 to 24 m of her, where the ground is free (the
  // worst a doubled crowd can cost at a place: all of them posed and drawn)
  if (process.env.FOLK === 'nara') await g(() => {
    const D = window.__dbg, nav = D.level.nav, h = D.hero.pos, P = D.crowd ? D.crowd.people : [];
    const spots = [];
    for (let r = 6; r <= 24; r += 3) for (let a = 0; a < 16; a++) { const x = h.x + Math.sin(a * Math.PI / 8 + r) * r, z = h.z + Math.cos(a * Math.PI / 8 + r) * r; if (nav.ok(x, z, 1) && nav.ok(x + 0.6, z, 1) && nav.ok(x - 0.6, z, 1) && nav.ok(x, z + 0.6, 1) && nav.ok(x, z - 0.6, 1)) spots.push([x, z]); }
    P.forEach((p, i) => { const s = spots[Math.floor(i * spots.length / P.length)]; if (!s) return; p.place(s[0], s[1], 0); p.until = 1e9; p.home = { x: s[0], z: s[1], face: 0 }; });
  });
  await g(() => window.__game.step(90));
  await measure(name);
  await ablate(name, !!process.env.ABL);
}

// The bicycle (docs/cykel.md): standing by the shop on Lilla Nygatan, then the same loop run by the bot on foot
// (sprinting) and ridden (the bicycle follows the bot's wish in its own arc), with the streaming watched.
const SLINGA = [[-141.5, 111.5], [-100.6, 74.6], [-61.6, 40.0], [-25.5, 17.8], [-12, 2], [4, -12], [16, 0], [6, 12], [-25.5, 17.8], [-61.6, 40.0], [-80.5, 24.5], [-119.9, 51.0], [-161.5, 86.5], [-124.0, 134.0]];
const SLINGA_SEK = +(process.env.SLINGA_SEK || 40);
// RAKA=1: instead of the loop, Stora Nygatan from end to end (380 m straight through tiles she has not been
// near), and SLINGA_MBIT=9: the network throttled and the cache off while she goes: what the streaming is for
const RAKA = process.env.RAKA === '1' ? [[12, 214], [-228, -81]] : null;
const SLINGA_MBIT = +(process.env.SLINGA_MBIT || 0);
if (want('lillanygatan')) {
  await g(() => { window.__game.setInput(null); window.__game.teleport(-121.5, 131.2, 231); window.__game.step(2); });
  await settle();
  await g(() => window.__game.step(90));
  await measure('lillanygatan');
  await ablate('lillanygatan', !!process.env.ABL);
}
for (const name of ['lopslinga', 'cykelslinga']) {
  if (!want(name)) continue;
  const bike = name === 'cykelslinga';
  if (bike && !(await g(() => !!window.__game.bike))) { console.log('cykelslinga: ingen cykel i den här koden'); continue; }
  await g(() => { window.__game.setInput(null); window.__game.auto(null); const b = window.__game.bike ? window.__game.bike() : null; if (b && b.riding) window.__game.bikeAct(); window.__game.step(40); });
  if (RAKA) await g(() => { window.__game.teleport(9, 210, 321); window.__game.step(2); });
  else await g(() => { window.__game.teleport(-124.6, 135.0, 300); window.__game.step(2); });
  await settle();
  if (bike) await g((raka) => { const G = window.__game, S = raka[0] ? { x: 9.6, z: 210.6, heading: 321 * Math.PI / 180 } : G.bike().shop; const kind = raka[1], v = kind && G.fordon ? G.fordon(kind) : G.cykeln(); v.park(S); G.step(5); if (kind) v.mount(); else G.bikeAct(); G.step(40); }, [!!RAKA, process.env.FORDON || null]);
  if (SLINGA_MBIT > 0) { await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: +(process.env.LATENCY || 60), downloadThroughput: SLINGA_MBIT * 1e6 / 8, uploadThroughput: 1.5e6 / 8 }); }
  await g(([pts, loop]) => { window.__game.auto(pts, { sprint: true, loop }); window.__game.step(30); }, [RAKA ? RAKA.slice(1) : SLINGA, !RAKA]);
  const r = await measure(name + (RAKA ? '_raka' : ''), { pan: false, warm: RAKA ? 300 : 2500, sek: SLINGA_SEK, tiles: true });
  if (SLINGA_MBIT > 0) { await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await cdp.send('Network.setCacheDisabled', { cacheDisabled: false }); }
  r.riding = bike ? await g(() => window.__game.bike().riding) : false;
  console.log(`  ${name}: ${JSON.stringify(r.stream)}${bike ? ' cyklar: ' + r.riding : ''}`);
  await g(() => { window.__game.auto(null); const b = window.__game.bike ? window.__game.bike() : null; if (b && b.riding) window.__game.bikeAct(); for (const k of ['moto', 'car']) { const v = window.__game.fordon && window.__game.fordon(k); if (v && v.riding) v.dismount('key', true); } window.__game.step(60); });
}

// after the walk round Gamla stan: the tiles within 150 m of three places streamed in
if (FIRST) await mem('gamla_stan');

if (['farja', 'dack', 'gard', 'brygga', 'kastellet', 'vraket', 'dyket', 'kastell_gl'].some(want) || SPARKRAKA) {
  await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.step(2); }, [GAMLA[0][1], GAMLA[0][2], GAMLA[0][3]]);
  await settle();
  // MBIT=9 LATENCY=60: the crossing over a throttled network (Skeppsholmen loads while the ferry goes)
  if (+process.env.MBIT > 0) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: +(process.env.LATENCY || 60), downloadThroughput: +process.env.MBIT * 1e6 / 8, uploadThroughput: 1.5e6 / 8 });
  const f = await g(() => window.__game.ferry('skeppsholmen'));
  if (!f) console.log('färjan gick inte');
  // the crossing in real time: a window in its middle
  await g(() => window.__game.realtime());
  const tc = Date.now();
  for (let i = 0; i < 120; i++) { const r = await g(() => window.__game.region()); if (r.phase === 'ferry') break; await page.waitForTimeout(250); }
  // after the areas are swapped out on the water (FERRY.SWAP_AT), so that every version is measured at
  // the same point of the crossing (since the timetable the ferry may wait at the quay before it leaves)
  for (let i = 0; i < 240; i++) { const r = await g(() => window.__game.region()); if (!r.ferry || r.ferry.swapped) break; await page.waitForTimeout(250); }
  await page.waitForTimeout(3000);
  // 'dack': the crossing as she sees it, the game's own camera on the deck (nothing pinned)
  if (want('dack')) { await measure('dack', { pan: false }); await ablate('dack', !!process.env.ABL); await g(() => window.__game.realtime()); }
  if (want('farja')) {
    // the camera pinned towards the backdrop from the water (the shores seen from the ferry)
    const pin = await g((c) => (window.__game.pinCam ? window.__game.pinCam(c[0], c[1]) : false), FARJA_CAM);
    await measure('farja', { pan: false });
    if (pin) { await ablate('farja', !!process.env.ABL); await g(() => window.__game.pinCam(null)); }
    await g(() => window.__game.realtime());
  }
  await g(() => window.__game.realtime());
  for (let i = 0; i < 400; i++) { const r = await g(() => window.__game.region()); if (r.id === 'skeppsholmen' && r.phase === 'play') break; await page.waitForTimeout(250); }
  res.crossS = (Date.now() - tc) / 1000;
  // what of Skeppsholmen is there when she steps ashore, and when the tiles round her are all in
  const near = () => g(() => { const t = window.__game.tiles() || []; const n = t.filter((x) => x.dist < 150); return { shown: n.filter((x) => x.state === 'shown').length, of: n.length }; });
  res.ashore = await near();
  for (let i = 0; i < 600; i++) { const a = await near(); if (a.shown === a.of) break; await page.waitForTimeout(250); }
  res.ashoreAllS = (Date.now() - tc) / 1000;
  if (+process.env.MBIT > 0) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  console.log(`överfarten ${res.crossS} s, i land: ${JSON.stringify(res.ashore)}, alla delar inom 150 m efter ${res.ashoreAllS} s`);
  res.regionStats = await g(() => window.__game.region().stats);
  await g(() => window.__game.step(1));
  await hush().catch(() => {});
  await settle();
  if (want('gard')) {
    const [name, x, z, h] = GARD;
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
    await settle();
    await g(() => window.__game.step(90));
    await measure(name);
    await ablate(name, !!process.env.ABL);
  }
  if (SPARKRAKA) {
    if (!(await g(() => !!(window.__game.fordon && window.__game.fordon('spark'))))) console.log('sparkraka: ingen sparkcykel i den här koden');
    else {
      await g((pts) => { const G = window.__game, v = G.fordon('spark'); G.setInput(null); G.auto(null); if (v.riding) v.dismount('key', true); G.teleport(pts[0][0], pts[0][1], 270); G.step(2); v.park({ x: pts[0][0], z: pts[0][1], heading: 270 * Math.PI / 180 }); G.step(5); v.mount(); G.step(40); }, SPARKRAKA);
      await settle();
      await g((pts) => { window.__game.auto([pts[1], pts[0]], { sprint: true, loop: true }); window.__game.step(30); }, SPARKRAKA);
      const r = await measure('sparkraka', { pan: false, warm: 300, sek: SLINGA_SEK, tiles: true });
      r.riding = await g(() => window.__game.fordon('spark').riding);
      console.log(`  sparkraka: ${JSON.stringify(r.stream)} åker: ${r.riding}`);
      await g(() => { const G = window.__game, v = G.fordon('spark'); G.auto(null); if (v.riding) v.dismount('key', true); G.step(60); });
    }
  }
  for (const [name, x, z, h] of KASTELL) {
    if (!want(name)) continue;
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
    await settle();
    await g(() => window.__game.step(90));
    await measure(name);
    await ablate(name, !!process.env.ABL);
  }
  // 'dyket': under the water at the wreck (minigames/dyk.js draws a scene of its own instead of the world):
  // she lies over the wreck's middle and looks along it, the game's own camera behind her
  if (want('dyket')) {
    const [, x, z, h] = KASTELL[1];
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
    await settle();
    const ok = await g(() => { const S = window.__game.sido(), q = S && S.quests.find((q) => q.id === 'vraket'); if (!q) return false; S.accept(q); S.active.M._startStep(1); return true; });
    const under = () => g(() => { const r = window.__game.sido().run; return !!(r && r.state === 'play' && r.game && r.game.under); });
    // (the dive's file and figures load in wall time: wait for them between the steps)
    for (let i = 0; ok && i < 200 && !(await under()); i++) { await g(() => window.__game.step(6)); await page.waitForTimeout(100); }
    if (await under()) {
      await g(() => { const gm = window.__game.sido().run.game; gm.pos.set(8, -3.4, 0.5); gm.yaw = 0; window.__game.step(60); });
      await measure('dyket', { pan: false });
      await g(() => { const r = window.__game.sido().run; if (r) r.leave(); window.__game.step(30); });
    } else console.log('dyket: kom inte under ytan');
  }
  if (want('brygga')) {
    const [name, x, z, h, cam, tgt] = BRYGGA;
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
    await settle();
    const pin = await g(([c, t]) => (window.__game.pinCam ? window.__game.pinCam(c, t) : false), [cam, tgt]);
    await g(() => window.__game.step(90));
    await measure(name, { pan: !pin });
    await ablate(name, !!process.env.ABL);
    if (pin) await g(() => window.__game.pinCam(null));
  }
  if (want('kastell_gl')) {
    const [name, x, z, h, tgt] = KASTELL_GL;
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
    await settle();
    const y = await g(([x, z]) => window.__game.ground(x, z), [x, z]);
    const pin = await g(([c, t]) => (window.__game.pinCam ? window.__game.pinCam(c, t) : false), [[x, y + 2.4, z], tgt]);
    await g(() => window.__game.step(90));
    await measure(name, { pan: !pin });
    await ablate(name, !!process.env.ABL);
    if (pin) await g(() => window.__game.pinCam(null));
  }
  await mem('skeppsholmen');
}

// ---------------------------------------------------------------- the missions on: the talk and the quay
// each on a page of its own: the quay measured after the talk on the same page drew 1 278 calls
// instead of about 200 (the talk left open when Båten is jumped to; not a way the game is played)
async function missionsPage() {
  await openPage();
  const t1 = Date.now();
  // (uppdrag=kvall since 2026-12-29: 'kaj' times Båten's quay scene and 'samtal' the evening's first mission as before)
  await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&farjetid=40&titlar=0&berattelse=1' + (/uppdrag=/.test(process.env.EXTRA || '') ? '' : '&uppdrag=kvall') + (process.env.EXTRA || ''));
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
  res.play2S = (Date.now() - t1) / 1000;
  // the story's intro on Stortorget skipped (it would hold the first mission)
  await g(() => { if (window.__game.storySkip) window.__game.storySkip(); window.__game.immortal(true); window.__game.step(30); });
  await g(() => { window.__game.quiet(true); window.__game.clearDinos(); });
}
{
  if (want('samtal')) {
    await missionsPage();
    const has = await g(() => !!(window.__game.side && window.__game.side()));
    if (!has) console.log('samtal: inga sidouppdrag i den här koden');
    else {
      for (let i = 0; i < 240 && !(await g(() => window.__game.side().ready)); i++) await page.waitForTimeout(250);
      await g(() => { const S = window.__game.sido(), n = S.npc('Bashqim'), h = n.heading, d = 2.2; const x = n.pos.x + Math.sin(h) * d, z = n.pos.z - Math.cos(h) * d;
        window.__game.teleport(x, z, ((Math.atan2(n.pos.x - x, -(n.pos.z - z)) * 180 / Math.PI) + 360) % 360); window.__game.step(2); });
      await settle();
      await g(() => window.__game.step(60));
      await g(() => window.__game.sido().interact('Bashqim'));
      await g(() => window.__game.step(120));   // the camera over her shoulder and the first line out
      const on = await g(() => window.__game.side().talk.on);
      if (!on) console.log('samtal: samtalet startade inte');
      await measure('samtal', { pan: false });
      res.places.samtal.talk = on;
      await ablate('samtal', !!process.env.ABL);
    }
    await mem('samtal');
  }
  if (want('kaj')) {
    await missionsPage();
    // Båten: on the quay with the people, straight to the quiet (as berattelse_bilder.mjs)
    await g(() => { window.__game.mission(4); });
    await g(() => window.__game.step(20));
    await g(() => {
      const M = window.__dbg.missions, P = M.P;
      window.__game.teleport(P.gangway.x - P.berth.nx * 2.5, P.gangway.z - P.berth.nz * 2.5, 0);
      (M.flags.party || []).forEach((p, i) => p.place(P.gangway.x - P.berth.nx * (4 + (i % 3)), P.gangway.z - P.berth.nz * (4 + (i % 3)) + (Math.floor(i / 3) - 1) * 1.2, 0));
    });
    await g(() => window.__game.step(10)); await settle();
    await g(() => { const M = window.__dbg.missions; M._startStep(1); window.__game.step(2); });
    const hb = await g(() => window.__game.harbour());
    if (!hb || !hb.active) console.log('kaj: kajscenen startade inte ' + JSON.stringify(hb));
    // real time from the start of the quiet: the glide, the phone at 4.5 s, the ferry coming in
    await measure('kaj', { pan: false, warm: 500 });
    res.places.kaj.harbour = await g(() => { const h = window.__game.harbour(); return h ? { active: h.active, t: h.t } : null; });
    await ablate('kaj', !!process.env.ABL);
    await mem('kaj');
  }
}
res.errors = errors.slice(0, 10);
console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
fs.writeFileSync(path.join(OUT, `${TAG}.json`), JSON.stringify(res, null, 1));
await browser.close();
