// The search for stutter (Kim 2026-12-14: "allmänna ryckigheter uppstår"): the game played in real time
// along long routes, every frame's time recorded, every long frame tied to what happened just then,
// and every figure's position per frame checked for jumps. Not a judge: a table to read and run again.
//   zsh scripts/slot.sh node scripts/ryck.mjs                  (from web/, a test server up; alone in the
//   SLOT_EXCLUSIVE=1 ... for numbers to compare)                machine for frame times)
//   URL=http://127.0.0.1:5195   RUTT=fot,bil (default: all)   THROTTLE=4 (CPU slowed 4x, a stand-in for an iPad)
//   TAG=fore (the folder under blender/cache/artefakter/ryck/)  TRACE=0 (no Chrome trace: frame times only)
//   SEK=40 (every route cut to 40 s)   W=1280 H=720 DPR=1   EXTRA='&ryckvarm=0' (added to the address)
//   DUMP=1  the heaviest call stacks of every long frame as they are (to write new rules in CAUSES below)
// Routes (RUTT): start (the title, the start and the first walk), fot (on foot through Gamla stan, sprinting),
//   hus (in and out of four houses), cykel, moto, bil, strid (Stortorget with dinosaurs, shooting),
//   farja (on board, across, ashore, to the farm and the bridge), kastell (Kastellholmen and the wreck),
//   spark (the kick scooter at top speed back and forth along Skeppsholmen's longest straight).
// Out: one line per long frame (route, where, when, how long, cause), a table per cause, the jumps in
//   motion, and <TAG>/<route>.json with every frame (t, gap, the callbacks' ms, positions).
//
// How a long frame gets its cause, without guessing from the time alone:
//   1. the page counts, per frame, what the game did (an init script round requestAnimationFrame and
//      the WebGL calls that upload or compile, and wrappers on the level: a tile fetched, prepared,
//      shown, the nav window moved, a new shader program in renderer.info.programs);
//   2. Chrome's trace (CDP Tracing with the V8 sampling profiler, GC and task events) gives what the
//      main thread ran between the frame before and the late one: the heaviest call stacks are matched
//      against CAUSES below, GC is its own cause, and a gap with the main thread idle is laid on the
//      GPU process if its main thread was at work for most of the gap, else on nothing the trace
//      shows ('huvudtråden ledig, GPU-processen ledig': the GPU itself, the compositor or another
//      program on the machine), with the uploads of the frames before it beside it.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = 'playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const TAG = process.env.TAG || 'nu';
const OUT = path.resolve(here, '../../blender/cache/artefakter/ryck', TAG);
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5195';
const W = +(process.env.W || 1280), H = +(process.env.H || 720), DPR = +(process.env.DPR || 1);
const THROTTLE = +(process.env.THROTTLE || 1);
const TRACE = process.env.TRACE !== '0';
const SEK = +(process.env.SEK || 0);
const ONLY = process.env.RUTT ? process.env.RUTT.split(',') : null;
const LONG = 33.4, VERY = 50;

// ---------------------------------------------------------------- in the page
// Before the game's code: requestAnimationFrame wrapped (each callback timed by its name; the game's is
// 'frame', the island's streaming is 'loop'), and the WebGL calls that upload or compile, timed and sized.
const INIT = () => {
  const R = window.__ryck = { on: false, frames: [], gl: [], ev: [], cur: null, sample: null, t0: 0 };
  const oRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => oRAF((now) => {
    if (!R.on) return cb(now);
    let c = R.cur;
    if (!c || c.now !== now) { c = R.cur = { now, start: performance.now(), cb: {}, s: null }; R.frames.push(c); }
    const t0 = performance.now();
    try { return cb(now); } finally {
      const n = cb.name || 'anon';
      c.cb[n] = (c.cb[n] || 0) + (performance.now() - t0);
      if (n === 'frame' && R.sample) { try { c.s = R.sample(); } catch (e) { c.err = String(e); } }
      c.end = performance.now();
    }
  });
  R.mark = (type, d) => { if (R.on) R.ev.push({ t: performance.now(), type, ...d }); };
  const P = WebGL2RenderingContext.prototype;
  const wrap = (name, size) => {
    const o = P[name]; if (!o) return;
    P[name] = function (...a) {
      if (!R.on) return o.apply(this, a);
      const t0 = performance.now();
      const r = o.apply(this, a);
      R.gl.push([t0, name, +(performance.now() - t0).toFixed(3), size ? size(a, this) : 0]);
      return r;
    };
  };
  const dim = (s) => (s ? (s.width || s.videoWidth || 0) * (s.height || s.videoHeight || 0) * 4 : 0);
  wrap('texImage2D', (a) => (a.length >= 9 ? a[3] * a[4] * 4 : dim(a[5])));
  wrap('texSubImage2D', (a) => (a.length >= 9 ? a[4] * a[5] * 4 : dim(a[6])));
  wrap('texStorage2D', (a) => a[3] * a[4] * 4);
  wrap('texImage3D', (a) => a[3] * a[4] * a[5] * 4);
  wrap('compressedTexImage2D', (a) => (a[6] && a[6].byteLength) || 0);
  wrap('generateMipmap');
  wrap('compileShader');
  wrap('linkProgram');
  wrap('readPixels');
  wrap('finish');
  wrap('clientWaitSync');
  wrap('getBufferSubData');
  // (bufferData only when it is a real upload: the dynamic buffers of every frame are left alone)
  const oBD = P.bufferData;
  P.bufferData = function (t, d, ...r) {
    const n = typeof d === 'number' ? d : (d ? d.byteLength : 0);
    if (!R.on || n < 65536) return oBD.call(this, t, d, ...r);
    const t0 = performance.now(); const out = oBD.call(this, t, d, ...r);
    R.gl.push([t0, 'bufferData', +(performance.now() - t0).toFixed(3), n]);
    return out;
  };
  // the link status is where a program's compile is waited for
  const oGP = P.getProgramParameter;
  P.getProgramParameter = function (p, k) {
    if (!R.on || k !== 0x8b82) return oGP.call(this, p, k);
    const t0 = performance.now(); const out = oGP.call(this, p, k);
    R.gl.push([t0, 'linkStatus', +(performance.now() - t0).toFixed(3), 0]);
    return out;
  };
};

// After the game is in play: the sampler of each frame and the wrappers on the level (again when the
// area is switched: the level is a new object).
const HOOK = () => {
  const R = window.__ryck, D = window.__dbg, G = D.G;
  const st = { level: null, prog: 0, progKeys: new Set(), progOld: new Set(), tex: 0, geo: 0, refl: 0, gen: 0, phase: null, region: null };
  const patch = (L) => {
    st.level = L;
    if (!L || L.__ryck) return;
    L.__ryck = true;
    const wrapA = (name, f) => { const o = L[name]; if (typeof o === 'function') L[name] = function (...a) { return f(o, this, a); }; };
    wrapA('_loadTile', (o, self, a) => { const t = a[0]; R.mark('tile_fetch', { id: t.id }); const t0 = performance.now(); const p = o.apply(self, a); Promise.resolve(p).then(() => R.mark('tile_ready', { id: t.id, ms: Math.round(performance.now() - t0) })); return p; });
    wrapA('_shown', (o, self, a) => { R.mark('tile_shown', { id: a[0].id }); return o.apply(self, a); });
    wrapA('_drop', (o, self, a) => { if (a[1] || a[0].state !== 'shown') R.mark('tile_drop', { id: a[0].id }); return o.apply(self, a); });
    wrapA('_onHills', (o, self, a) => { if (a[0].userData.onHills) return o.apply(self, a); const t0 = performance.now(); const r = o.apply(self, a); const ms = performance.now() - t0; if (ms > 1) R.mark('hills', { ms: +ms.toFixed(1) }); return r; });
    wrapA('_prepareMesh', (o, self, a) => { st.prep = (st.prep || 0) + 1; return o.apply(self, a); });
    if (L.nav && L.nav.recentre) { const o = L.nav.recentre; L.nav.recentre = function (...a) { const t0 = performance.now(); const r = o.apply(this, a); if (r) R.mark('nav_recentre', { ms: +(performance.now() - t0).toFixed(1) }); return r; }; }
    if (L.nav && L.nav._windowLabels) { const o = L.nav._windowLabels; L.nav._windowLabels = function (...a) { const t0 = performance.now(); const r = o.apply(this, a); R.mark('nav_labels', { ms: +(performance.now() - t0).toFixed(1), bit: a[0] }); return r; }; }
  };
  const rend = D.renderer;
  if (!rend.__ryck) {
    rend.__ryck = true;
    const oi = rend.initTexture.bind(rend);
    rend.initTexture = (t) => { const t0 = performance.now(); const r = oi(t); const im = t.image; R.mark('init_texture', { ms: +(performance.now() - t0).toFixed(1), px: im ? (im.width || 0) + 'x' + (im.height || 0) : '' }); return r; };
    for (const k of ['compile', 'compileAsync']) { const o = rend[k]; rend[k] = (...a) => { R.mark(k, { what: (a[0] && a[0].name) || '' }); return o(...a); }; }
  }
  const e = D.camera.matrixWorld.elements;
  const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
  R.sample = () => {
    if (D.level !== st.level) patch(D.level);
    const h = D.hero, info = rend.info, c = D.camera;
    // new shader programs since the last frame, by the material type and the cache key's length
    const progs = info.programs || [];
    if (progs.length !== st.prog) {
      const fresh = [];
      // (and how its cache key differs from the nearest program of the same material that was there
      // already: 'field from the start: old>new', which says why the warm-up did not cover it)
      const diffs = [];
      for (const p of progs) if (!st.progKeys.has(p.id)) {
        st.progKeys.add(p.id); fresh.push(p.name || p.type || '?');
        const k = String(p.cacheKey || '').split(',');
        let best = null;
        for (const q of progs) {
          if (q === p || q.name !== p.name || !st.progOld.has(q.id)) continue;
          const kq = String(q.cacheKey || '').split(',');
          if (kq.length !== k.length) continue;
          const d = []; for (let i = 0; i < k.length; i++) if (k[i] !== kq[i]) d.push(i + ':' + kq[i].slice(0, 24) + '>' + k[i].slice(0, 24));
          if (!best || d.length < best.length) best = d;
        }
        if (diffs.length < 8) diffs.push((p.name || p.type) + ' [' + k.length + '] ' + (best ? best.slice(0, 6).join(' ') : 'ingen lik fanns'));
      }
      for (const p of progs) st.progOld.add(p.id);
      if (st.prog && fresh.length) R.mark('program', { n: fresh.length, names: fresh.slice(0, 6), diffs });
      st.prog = progs.length;
    }
    { const pr = rend.getPixelRatio(); if (pr !== st.pr) { if (st.pr) R.mark('resolution', { from: st.pr, to: pr }); st.pr = pr; } }
    if (info.memory.textures !== st.tex) { if (st.tex) R.mark('textures', { d: info.memory.textures - st.tex }); st.tex = info.memory.textures; }
    if (info.memory.geometries !== st.geo) { if (st.geo && Math.abs(info.memory.geometries - st.geo) > 20) R.mark('geometries', { d: info.memory.geometries - st.geo }); st.geo = info.memory.geometries; }
    const wt = window.__water; const refl = wt && wt.uniforms && wt.uniforms.uReflOn ? wt.uniforms.uReflOn.value : 0;
    if (refl !== st.refl) { R.mark(refl ? 'mirror_on' : 'mirror_off', {}); st.refl = refl; }
    if (G.phase !== st.phase) { R.mark('phase', { from: st.phase, to: G.phase }); st.phase = G.phase; }
    const reg = window.__game.region().id; if (reg !== st.region) { R.mark('region', { to: reg }); st.region = reg; }
    const nd = D.dinos.length; if (nd !== st.nd) { R.mark('dinos', { n: nd }); st.nd = nd; }
    // the bot's next point is counted as reached from a little way off when she rides (a car circles a point it missed)
    const au = G.auto;
    if (au && au.pts.length && h && R.reach) { const p = au.pts[au.i % au.pts.length]; if (Math.hypot(h.pos.x - p[0], h.pos.z - p[1]) < R.reach) { au.i++; au.field = null; if (!au.loop && au.i >= au.pts.length) G.auto = null; } }
    const out = [r3(G.t), h ? r3(h.pos.x) : 0, h ? r3(h.pos.z) : 0, h ? r3(h.heading) : 0, h ? r2(h.speed) : 0,
      r3(c.position.x), r3(c.position.y), r3(c.position.z), r3(Math.atan2(-e[8], e[10])), r3(Math.asin(Math.max(-1, Math.min(1, -e[9])))),
      r2(G.terrLift || 0), G.sceneDrawn || 0, info.render.triangles, h ? (h.dominant || '') : ''];
    // the people and the dinosaurs: [x, z, heading] each, the people by their place in the list
    const P = D.crowd ? D.crowd.people : null;
    const pp = [];
    if (P) for (let i = 0; i < P.length; i++) { const p = P[i]; pp.push(r3(p.pos.x), r3(p.pos.z), r2(p.heading || 0), p.model && p.model.visible ? 1 : 0); }
    const dd = [];
    for (const d of D.dinos) dd.push(d.id, r3(d.pos.x), r3(d.pos.z), r2(d.heading || 0), d.model && d.model.visible ? 1 : 0);
    const v = window.__game.rides && G.rideCam ? 1 : 0;
    return { a: out, p: pp, d: dd, v };
  };
};

// A way through the streets: breadth first on the island's whole nav grid at 1 m, from point to point,
// and a point every `step` m of it for the game's own bot (__game.auto walks from point to point along
// its nav field, which reaches 130 m).
const PATH = ([anchors, bit, step]) => {
  const nav = window.__dbg.level.nav, S = 4, c = nav.cell * S;
  const fw = nav.fw, fh = nav.fh, w = Math.floor(fw / S), h = Math.floor(fh / S), M = nav.full;
  const ok = (k) => { const j = k % w, i = (k - j) / w; return (M[(i * S + 2) * fw + j * S + 2] & bit) !== 0; };
  const cellOf = (x, z) => {
    const j0 = Math.floor((x - nav.fx0) / c), i0 = Math.floor((z - nav.fz0) / c);
    for (let r = 0; r < 30; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= h || j >= w) continue;
      if (ok(i * w + j)) return i * w + j;
    }
    return -1;
  };
  const pts = [];
  const prev = new Int32Array(w * h), q = new Int32Array(w * h);
  let total = 0;
  for (let a = 0; a + 1 < anchors.length; a++) {
    const s = cellOf(anchors[a][0], anchors[a][1]), g = cellOf(anchors[a + 1][0], anchors[a + 1][1]);
    if (s < 0 || g < 0) return { fail: 'no cell at ' + JSON.stringify(anchors[s < 0 ? a : a + 1]) };
    prev.fill(-1); prev[g] = g;
    let qh = 0, qt = 0; q[qt++] = g;
    while (qh < qt && prev[s] < 0) {
      const k = q[qh++], j = k % w;
      for (const n of [j > 0 ? k - 1 : -1, j < w - 1 ? k + 1 : -1, k - w, k + w]) if (n >= 0 && n < w * h && prev[n] < 0 && ok(n)) { prev[n] = k; q[qt++] = n; }
    }
    if (prev[s] < 0) return { fail: 'no way ' + JSON.stringify(anchors[a]) + ' -> ' + JSON.stringify(anchors[a + 1]) };
    let k = s, n = 0;
    while (k !== g) { k = prev[k]; n++; total++; if (n % step === 0 || k === g) pts.push([nav.fx0 + ((k % w) + 0.5) * c, nav.fz0 + (Math.floor(k / w) + 0.5) * c]); }
  }
  return { pts, metres: total };
};

// ---------------------------------------------------------------- the routes
const GAME = '/?seed=1&debug=1&profil=0';
const g = (page, fn, arg) => page.evaluate(fn, arg);
const wait = (page, ms) => page.waitForTimeout(ms);
async function settle(page, r = 60, maxS = 40) {
  for (let i = 0; i < maxS * 4; i++) { if (await g(page, (r) => window.__game.ready(r), r)) return true; await wait(page, 250); await g(page, () => window.__game.step(1)); }
  return false;
}
async function way(page, anchors, bit = 1, step = 30) {
  let r = await g(page, PATH, [anchors, bit, step]);
  if (r.fail && bit !== 1) { console.log(`  (ingen väg med bit ${bit}: ${r.fail}; går på hjältens)`); r = await g(page, PATH, [anchors, 1, step]); }
  if (r.fail) throw new Error('rutten: ' + r.fail);
  return r;
}
// she plays: the story's opening skipped, never dies (a route is not cut short by a bite)
const begin = (page) => g(page, () => { const G = window.__game; if (G.storySkip) G.storySkip(); G.immortal(true); G.step(30); });
const go = (page, pts, o = {}) => g(page, ([pts, o]) => { window.__ryck.reach = o.reach || 0; window.__game.auto(pts, { sprint: o.sprint !== false, loop: !!o.loop }); }, [pts, o]);
async function ride(page, kind, at) {
  await g(page, ([kind, at]) => {
    const G = window.__game, v = G.fordon(kind), h = at[2] * Math.PI / 180;
    for (const o of ['bike', 'moto', 'car', 'spark']) { const q = G.fordon(o); if (q && q.riding) q.dismount('key', true); }
    v.park({ x: at[0], z: at[1], heading: h }); G.teleport(at[0] + Math.cos(h) * 1.6, at[1] + Math.sin(h) * 1.6, at[2]); G.step(5); v.mount(); G.step(45);
  }, [kind, at]);
  return g(page, (kind) => !!window.__game.fordon(kind).riding, kind);
}

// the scooter's straight on Skeppsholmen (fart.mjs SPARKRAKA, spark_fart_prov.mjs "rakor på ön")
const SPARK_RAKA = [[990, -30], [846, -30]];
const ROUTES = {
  // the title, the start as a player presses it, the story's opening as it plays, then a walk down Västerlånggatan
  start: {
    sek: 60, url: GAME, title: true,
    async run(page) {
      await wait(page, 4000);
      await g(page, () => window.__game.start('tjej'));
      await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 60000 }).catch(() => {});
      await g(page, () => window.__game.immortal(true));
      const r = await way(page, [[-80.5, 3], [-75, 13], [-12, -3], [-58, -72]]);
      await go(page, r.pts);
      return r;
    },
  },
  // on foot, sprinting: Stortorget, Västerlånggatan to Järntorget, Österlånggatan and the quay, Slottsbacken, Trångsund
  fot: {
    sek: 150, url: GAME + '&hjalte=tjej',
    async prep(page) { await begin(page); await g(page, () => { window.__game.teleport(-12, -3.2, 252); window.__game.step(2); }); await settle(page); },
    async run(page) { const r = await way(page, [[-12, -3], [-75, 13], [128, 255], [295, -60], [120, -130], [-58, -72], [-12, -3]]); await go(page, r.pts); return r; },
  },
  // in and out of the four houses nearest Stortorget: the cutaway, the rooms, the lamp
  hus: {
    sek: 70, url: GAME + '&hjalte=tjej',
    async prep(page) { await begin(page); await g(page, () => { window.__game.teleport(-12, -3.2, 252); window.__game.step(2); }); await settle(page); },
    async run(page) {
      const its = await g(page, () => window.__game.interiors().map((it) => ({ ...it, d: Math.hypot(it.door[0] + 12, it.door[1] + 3) })).sort((a, b) => a.d - b.d).slice(0, 4));
      const pts = []; let from = [-12, -3], metres = 0;
      for (const it of its.concat(its[0])) {
        const ix = it.mid[0] - it.door[0], iz = it.mid[1] - it.door[1], l = Math.hypot(ix, iz) || 1;
        const r = await way(page, [from, it.door], 1, 12);
        pts.push(...r.pts, it.door, [it.mid[0] + ix / l * 3.5, it.mid[1] + iz / l * 3.5], it.door); metres += r.metres + 10; from = it.door;
      }
      await go(page, pts, { loop: true, sprint: false });
      return { pts, metres, houses: its.map((it) => it.id) };
    },
  },
  cykel: {
    sek: 70, url: GAME + '&hjalte=tjej',
    async prep(page) { await begin(page); await g(page, () => { window.__game.teleport(-124.6, 135.0, 300); window.__game.step(2); }); await settle(page); const sh = await g(page, () => { const s = window.__game.bike().shop; return [s.x, s.z, s.heading * 180 / Math.PI]; }); await ride(page, 'bike', sh); },
    async run(page) {
      const ok = await g(page, () => window.__game.bike().riding);
      const pts = [[-141.5, 111.5], [-100.6, 74.6], [-61.6, 40.0], [-25.5, 17.8], [-12, 2], [4, -12], [16, 0], [6, 12], [-25.5, 17.8], [-61.6, 40.0], [-80.5, 24.5], [-119.9, 51.0], [-161.5, 86.5], [-124.0, 134.0]];
      await go(page, pts, { loop: true });
      return { riding: ok };
    },
  },
  // the motorcycle from Mynttorget: Stora Nygatan from end to end, Kornhamnstorg, Järntorget, Skeppsbron
  moto: {
    sek: 80, url: GAME + '&hjalte=tjej',
    async prep(page) { await begin(page); await g(page, () => { window.__game.teleport(-103, -216.5, 62); window.__game.step(2); }); await settle(page); await ride(page, 'moto', [-101, -219, 62]); },
    async run(page) {
      const ok = await g(page, () => !!window.__game.fordon('moto').riding);
      const r = await way(page, [[-101, -219], [-228, -81], [12, 214], [128, 255], [160, 378], [295, -60], [150, -300]], 4, 60);
      await go(page, r.pts, { reach: 9 });
      return { ...r, riding: ok };
    },
  },
  // the car from Slussplan: Skeppsbron north, round the palace, Munkbroleden south and Slussen (the fastest way round the island)
  bil: {
    sek: 110, url: GAME + '&hjalte=tjej',
    async prep(page) { await begin(page); await g(page, () => { window.__game.teleport(144, 343, 111); window.__game.step(2); }); await settle(page); await ride(page, 'car', [146.4, 340.5, 111]); },
    async run(page) {
      const ok = await g(page, () => !!window.__game.fordon('car').riding);
      const r = await way(page, [[146, 340], [295, -60], [150, -300], [-250, -180], [-196, 150], [160, 378], [295, -60]], 4, 60);
      await go(page, r.pts, { reach: 10 });
      return { ...r, riding: ok };
    },
  },
  // Stortorget with the missions on and dinosaurs sent at her: she runs a loop, turns and shoots
  strid: {
    sek: 70, url: GAME + '&hjalte=tjej',
    async prep(page) { await begin(page); await g(page, () => { window.__game.teleport(-12, -3.2, 252); window.__game.step(2); }); await settle(page); },
    async run(page) {
      const r = await way(page, [[-12, -3], [-61.6, 40], [-25.5, 17.8], [4, -12], [-12, -3]], 1, 20);
      await go(page, r.pts, { loop: true, sprint: false });
      await g(page, () => { const G = window.__game; G.fight(true); window.__ryckDinos = setInterval(() => { try { const s = G.state(); if (s.phase === 'play' && s.dinos.filter((d) => !d.dead).length < 3) G.debugFill(['raptor', 'trike', 'trex'][Math.floor(s.t / 7) % 3], 1, 28); } catch (e) { /* the area is being switched */ } }, 4000); });
      return r;
    },
  },
  // Djurgårdsfärjan: on board at Skeppsbron, the crossing as it is (70 s), ashore, to the farm and on to the bridge
  farja: {
    sek: 170, url: GAME + '&hjalte=tjej',
    async prep(page) { await begin(page); await g(page, () => { window.__game.teleport(295, -60, 80); window.__game.step(2); }); await settle(page); },
    async run(page) {
      const went = await g(page, () => { const ok = window.__game.ferry('skeppsholmen'); window.__game.realtime(); return ok; });
      (async () => {
        try {
          await page.waitForFunction(() => { const r = window.__game.region(); return r.id === 'skeppsholmen' && r.phase === 'play'; }, null, { timeout: 160000 });
          const r = await way(page, [await g(page, () => { const h = window.__dbg.hero.pos; return [h.x, h.z]; }), [992, -22], [949.5, 124.1]]);
          await go(page, r.pts);
        } catch (e) { console.log('  färjan: ' + String(e.message || e).split('\n')[0]); }
      })();
      return { ferry: went };
    },
  },
  // the kick scooter at top speed (15 m/s, twice her sprint) back and forth along Skeppsholmen's longest straight, 151 m
  // past the farm: the same ride as fart.mjs VY=sparkraka (22 to 35 frames over 50 ms in 24 s there with the CPU
  // slowed four times, as many per metre as at the old speed: they follow the ground she passes)
  spark: {
    sek: 40, url: GAME + '&hjalte=tjej&shortcut=garden',
    async prep(page) {
      await g(page, () => { window.__game.immortal(true); window.__game.step(30); });
      await settle(page);
      await g(page, (at) => {
        const G = window.__game, v = G.fordon('spark');
        if (!v) return;
        G.setInput(null); G.auto(null);
        if (v.riding) v.dismount('key', true);
        G.teleport(at[0], at[1], 270); G.step(2);
        v.park({ x: at[0], z: at[1], heading: 270 * Math.PI / 180 }); G.step(5); v.mount(); G.step(40);
      }, SPARK_RAKA[0]);
      await settle(page);
    },
    async run(page) {
      const ok = await g(page, () => !!(window.__game.fordon('spark') && window.__game.fordon('spark').riding));
      // by way of the middle: the bot's field to a point reaches 130 m (city.js FIELD_MAX_STEPS) and the
      // straight is 144, so for the first 14 m of a leg the bot has no field and heads straight for the
      // point. (In one run here, missions on and the CPU slowed four times, she came out of the turn
      // 1.65 m beside the line she rode out on, braked from 12 m/s to a stop 130.5 m from the point,
      // half a metre outside the field, and stood there for the rest. fart.mjs VY=sparkraka, missions
      // off, rode the whole time in six runs. What stood in her way here is not found. 2026-12-22.)
      const mid = [(SPARK_RAKA[0][0] + SPARK_RAKA[1][0]) / 2, SPARK_RAKA[0][1]];
      await go(page, [mid, SPARK_RAKA[1], mid, SPARK_RAKA[0]], { loop: true, reach: 8 });
      return { riding: ok };
    },
  },
  // Kastellholmen straight from a cold start (not how a player gets there, but its tiles come in cold): the terrace, the wreck, the farm
  kastell: {
    sek: 70, url: GAME + '&hjalte=tjej&shortcut=kastellholmen',
    async prep(page) { await g(page, () => { window.__game.immortal(true); window.__game.step(30); }); await settle(page); },
    async run(page) { const r = await way(page, [[1088, 272], [966, 228], [1088, 272], [966, 228]]); await go(page, r.pts); return r; },
  },
};

// ---------------------------------------------------------------- the trace
const CATS = ['-*', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'v8.execute', 'blink.user_timing', 'disabled-by-default-v8.cpu_profiler', 'toplevel', '__metadata'];
// What a call stack is, in the order tried (first match wins). Each: [cause, test of 'fn file' frames joined by ' < ' leaf first].
const CAUSES = [
  ['skräpsamling', /^\(garbage collector\)/],
  ['shaderprogram kompileras', /(getProgram|acquireProgram|WebGLProgram|onFirstUse|getProgramInfoLog|fetchAttributeLocations|getUniformList|WebGLShader|compileAsync|linkStatus) /],
  ['textur laddas upp', /(uploadTexture|initTexture|setTexture2D|setTextureCube|texImage2D|generateMipmap|texStorage2D|setTextureParams|updateRenderTargetMipmap) /],
  ['geometri laddas upp', /(createBuffer|bufferData|WebGLAttributes|WebGLBindingStates|setupVertexAttributes|WebGLGeometries|WebGLObjects) /],
  ['del: husens nivåer', /(houseFix|houseFixSteps) /],
  ['del: lådorna', /_boxesAhead /],
  ['del: backarnas delning', /(subdivideLong|subdivideSteps|liftBounds|_onHills|_hillsAhead) /],
  ['del: glTF tolkas', /GLTFLoader|meshopt_decoder|BufferGeometryUtils/],
  ['del: material och nät förbereds', /(_prepareMesh|_convertMat|addDitherHole|_loadTile|_applyFacade|_lightmap|buildCeilings|plasterMap|_shown|_dispose|_drop) /],
  ['kamerans voxelkopia byggs', /proxy\.js/],
  ['navfönstret flyttas', /(recentre|_windowLabels|_label|_lazyComp) /],
  ['navets fält', /(fieldStep|fieldJob|field|updateFields) (city|nav|animals)\.js/],
  ['förberäknad synlighet', /pvs\.js/],
  ['ocklusionsfrågor', /occlusion\.js/],
  ['vattnets spegelbild', /(reflect|waterReflect) /],
  ['områdesbyte', /(enterRegion|attachLevel|loadFirstLevel|regionDrama|buildCrowd|applyBackdrop|dispose) (area|city|region|backdrop|round)\.js/],
  ['kulissen', /backdrop\.js|gronalund\.js/],
  ['folket', /people\.js|follow\.js/],
  ['gatulivet', /dressing\.js|signs\.js/],
  ['ljudmotorn', /\/audio\/|sound\.js|voices\.js/],
  ['sidouppdragen', /\/sido\//],
  ['uppdragen och fyrarna', /missions\.js|beacons\.js|gamla_missions|farm_missions/],
  ['berättelsen', /story\.js|announce\.js/],
  ['regissören och djuren', /director\.js|dinos\.js|animals\.js|breakin\.js|foam\.js/],
  ['fordonen', /bike\.js|vehicles\.js|spark\.js/],
  ['minispelen och dyket', /\/minigames\/|\/dyk\//],
  ['färjan', /ferry\.js|ferryflow\.js|svanodla\.js|flygodla\.js|hairwind\.js/],
  ['gården', /farm\.js|farm_talk\.js|bronto\.js|kastellholmen\.js|vaktare\.js/],
  ['backarna (svep, lyft)', /terrain\.js/],
  ['skymningen', /dusk\.js/],
  ['kameran', /\/camera\//],
  ['animationerna (mixer, skelett)', /(AnimationMixer|PropertyMixer|PropertyBinding|AnimationAction|Skeleton|updateMatrixWorld|KeyframeTrack|Interpolant)/],
  ['efterbehandlingen', /look\.js/],
  ['ritningen (three)', /chunk-[A-Z0-9]+\.js|three/],
  ['mätningen själv', /ryck|__playwright|^\(anon\) *$/],
];
function parseTrace(buf) {
  const j = JSON.parse(buf.toString());
  const ev = Array.isArray(j) ? j : j.traceEvents;
  // the page's main thread: the renderer thread with the animation frames
  const raf = new Map();
  for (const e of ev) if (e.name === 'FireAnimationFrame') { const k = e.pid + ':' + e.tid; raf.set(k, (raf.get(k) || 0) + 1); }
  const main = [...raf.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!main) return null;
  const [pid, tid] = main[0].split(':').map(Number);
  const T = { pid, tid, tasks: [], gc: [], top: [], sync: [], samples: [], nodes: new Map(), gpu: [], comp: [] };
  // the other threads a frame waits for: the GPU process's main thread and the page's compositor
  const tname = new Map();
  for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name' && e.args) tname.set(e.pid + ':' + e.tid, e.args.name);
  for (const e of ev) {
    if (e.ph !== 'X' || !(e.dur > 0) || !/RunTask|ThreadControllerImpl::RunTask|SequenceManager::RunTask/.test(e.name)) continue;
    const n = tname.get(e.pid + ':' + e.tid);
    if (n === 'CrGpuMain') T.gpu.push([e.ts, e.dur]);
    else if (e.pid === pid && n === 'Compositor') T.comp.push([e.ts, e.dur]);
  }
  T.gpu.sort((a, b) => a[0] - b[0]); T.comp.sort((a, b) => a[0] - b[0]);
  const profOf = new Map();   // profile id -> its thread
  for (const e of ev) if (e.name === 'Profile' && e.pid === pid) profOf.set(e.id, { tid: e.tid, t: e.args.data.startTime });
  const chunks = [];
  for (const e of ev) {
    if (e.pid !== pid) continue;
    if (e.name === 'ProfileChunk') { const p = profOf.get(e.id); if (p && p.tid === tid) chunks.push(e); continue; }
    if (e.cat && e.cat.includes('blink.user_timing') && /^ryck-sync/.test(e.name)) { T.sync.push([e.name, e.ts]); continue; }
    if (e.tid !== tid || e.ph !== 'X') continue;
    if (e.name === 'RunTask') T.tasks.push([e.ts, e.dur || 0]);
    else if (e.name === 'MajorGC' || e.name === 'MinorGC') T.gc.push([e.ts, e.dur || 0, e.name]);
    else if ((e.dur || 0) > 2000 && /^(FunctionCall|EvaluateScript|v8\.compile|Layout|UpdateLayoutTree|Paint|ParseHTML|TimerFire|FireAnimationFrame|XHRReadyStateChange|EventDispatch|RunMicrotasks|Decode Image|V8\.|ResourceReceivedData|HandlePostMessage|ScheduleStyleRecalculation|Commit|PrePaint|Layerize)/.test(e.name)) T.top.push([e.ts, e.dur, e.name]);
  }
  chunks.sort((a, b) => a.ts - b.ts);
  const start = [...profOf.values()].find((p) => p.tid === tid);
  let t = start ? start.t : 0;
  for (const c of chunks) {
    const cp = c.args.data.cpuProfile || {};
    for (const n of cp.nodes || []) T.nodes.set(n.id, { f: n.callFrame.functionName || '(anon)', u: (n.callFrame.url || '').split('?')[0].split('/').slice(-2).join('/'), l: n.callFrame.lineNumber + 1, parent: n.parent });
    const s = cp.samples || [], d = c.args.data.timeDeltas || [];
    for (let i = 0; i < s.length; i++) { t += d[i] || 0; T.samples.push([t, s[i], d[i] || 0]); }
  }
  // each node's cause, once
  const stackOf = (id) => { const out = []; for (let n = T.nodes.get(id); n; n = T.nodes.get(n.parent)) out.push(n.f + ' ' + n.u.split('/').pop()); return out; };
  const full = (id) => { const out = []; for (let n = T.nodes.get(id); n; n = T.nodes.get(n.parent)) out.push(n.f + ' ' + n.u); return out; };
  const cache = new Map();
  T.cause = (id) => {
    if (cache.has(id)) return cache.get(id);
    const st = full(id);
    let c = null;
    if (/^\((idle|program|root)\)/.test(st[0])) c = st[0].startsWith('(idle)') ? null : 'webbläsaren (utanför spelets kod)';
    else {
      // the rules are tried in order, each against every frame of the stack leaf first
      for (const [name, re] of CAUSES) { if (st.some((f) => re.test(f))) { c = name; break; } }
      if (!c) c = 'övrigt: ' + (stackOf(id).find((f) => !/^\(/.test(f)) || st[0]);
    }
    cache.set(id, c);
    return c;
  };
  T.stack = stackOf;
  T.samples.sort((a, b) => a[0] - b[0]);
  T.tasks.sort((a, b) => a[0] - b[0]);
  return T;
}
const lower = (arr, x) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m][0] < x) lo = m + 1; else hi = m; } return lo; };
// what the main thread did between a (µs) and b
function windowOf(T, a, b) {
  let busy = 0, gc = 0;
  for (let i = Math.max(0, lower(T.tasks, a) - 50); i < T.tasks.length && T.tasks[i][0] < b; i++) { const [ts, d] = T.tasks[i]; busy += Math.max(0, Math.min(b, ts + d) - Math.max(a, ts)); }
  for (const [ts, d] of T.gc) gc += Math.max(0, Math.min(b, ts + d) - Math.max(a, ts));
  // (tasks can nest on a thread: the union of their spans, not the sum)
  const span = (arr) => { let sum = 0, end = a; for (let i = Math.max(0, lower(arr, a) - 200); i < arr.length && arr[i][0] < b; i++) { const s0 = Math.max(end, arr[i][0]), e0 = Math.min(b, arr[i][0] + arr[i][1]); if (e0 > s0) { sum += e0 - s0; end = e0; } } return sum / 1000; };
  const gpu = T.gpu.length ? span(T.gpu) : null, comp = T.comp.length ? span(T.comp) : null;
  const by = new Map(), stacks = new Map();
  for (let i = lower(T.samples, a); i < T.samples.length && T.samples[i][0] <= b; i++) {
    const [, id, d] = T.samples[i];
    const c = T.cause(id);
    if (!c) continue;
    by.set(c, (by.get(c) || 0) + d);
    if (process.env.DUMP) { const k = T.stack(id).slice(0, 7).join(' < '); stacks.set(k, (stacks.get(k) || 0) + d); }
  }
  const top = [];
  for (const [ts, d, n] of T.top) if (ts < b && ts + d > a) top.push([n, +((Math.min(b, ts + d) - Math.max(a, ts)) / 1000).toFixed(1)]);
  return { gpu, comp, busy: busy / 1000, gc: gc / 1000, by: [...by.entries()].map(([k, v]) => [k, +(v / 1000).toFixed(1)]).sort((x, y) => y[1] - x[1]), top, stacks: [...stacks.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => [+(v / 1000).toFixed(1), k]) };
}

// ---------------------------------------------------------------- one route
const EVNAME = { tile_fetch: 'del hämtas', tile_ready: 'del klar', tile_shown: 'del visas', tile_drop: 'del släpps', hills: 'backarnas delning', nav_recentre: 'navfönstret flyttas', nav_labels: 'navets områden kopieras', init_texture: 'ljuskarta laddas upp', compile: 'compile()', compileAsync: 'compileAsync()', program: 'nytt shaderprogram', resolution: 'upplösningen byts', textures: 'texturer', geometries: 'geometrier', mirror_on: 'spegelbilden tänds', mirror_off: 'spegelbilden släcks', phase: 'fas', region: 'område', dinos: 'djur' };
async function runRoute(browser, name) {
  const R = ROUTES[name];
  const sek = SEK || R.sek;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 200)));
  await page.addInitScript(INIT);
  const cdp = await page.context().newCDPSession(page);
  await page.goto(BASE + R.url + (process.env.EXTRA || ''));
  await page.waitForFunction((title) => window.__game && window.__dbg && (title ? ['title', 'play', 'story'].includes(window.__game.state().phase) : window.__game.state().phase === 'play'), R.title, { timeout: 300000 });
  if (R.prep) await R.prep(page);
  await g(page, HOOK);
  if (TRACE) await browser.startTracing(page, { categories: CATS });
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  // real time from here: the clock and the frame list start together
  const sync0 = await g(page, () => { const R = window.__ryck; R.frames.length = 0; R.gl.length = 0; R.ev.length = 0; R.cur = null; R.on = true; window.__game.realtime(); const t = performance.now(); performance.mark('ryck-sync-0'); return t; });
  const t0 = Date.now();
  let info = {};
  try { info = (await R.run(page)) || {}; } catch (e) { info = { fail: String(e.message || e) }; }
  await wait(page, Math.max(1000, sek * 1000 - (Date.now() - t0)));
  const data = await g(page, () => { const R = window.__ryck; R.on = false; const t = performance.now(); performance.mark('ryck-sync-1'); if (window.__ryckDinos) clearInterval(window.__ryckDinos); return { sync1: t, frames: R.frames, gl: R.gl, ev: R.ev, res: window.__game.res ? window.__game.res() : null, auto: window.__game.autoState(), region: window.__game.region().id }; });
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  let T = null;
  if (TRACE) { const buf = await browser.stopTracing(); try { T = parseTrace(buf); } catch (e) { console.log('  spåret gick inte att läsa: ' + e.message); } if (process.env.SPAR) fs.writeFileSync(path.join(OUT, `${name}.trace.json`), buf); }
  await page.close();

  // perf.now (ms) -> trace (µs)
  let off = null;
  if (T && T.sync.length) { const s0 = T.sync.find((s) => s[0] === 'ryck-sync-0'); if (s0) off = s0[1] - sync0 * 1000; }
  const F = data.frames.filter((f) => f.s);
  const all = data.frames;
  const longs = [];
  for (let i = 1; i < all.length; i++) {
    const gap = all[i].now - all[i - 1].now;
    if (gap <= LONG || all[i].now - sync0 < 500) continue;   // (the first half second is the switch to real time)
    const a = all[i - 1].now, b = all[i].start;   // from the frame before's time to where the late one began
    const s = all[i].s || all[i - 1].s;
    const evs = data.ev.filter((e) => e.t >= a - 1 && e.t <= all[i].end);
    const gl = data.gl.filter((e) => e[0] >= a - 34 && e[0] <= b);   // the uploads of the two frames before it too: the GPU works after the call
    const glSum = {};
    for (const [, n, ms, bytes] of gl) { const o = glSum[n] || (glSum[n] = { n: 0, ms: 0, MB: 0 }); o.n++; o.ms += ms; o.MB += bytes / 1048576; }
    const prev = all[i - 1].cb, cbs = Object.entries(prev).map(([k, v]) => [k, +v.toFixed(1)]).filter(([, v]) => v > 1);
    const L = { i, t: +((all[i].now - sync0) / 1000).toFixed(2), gap: +gap.toFixed(1), x: s ? s.a[1] : null, z: s ? s.a[2] : null, cb: cbs, ev: evs.map((e) => { const { t, type, ...d } = e; return [type, d]; }), gl: Object.fromEntries(Object.entries(glSum).map(([k, v]) => [k, { n: v.n, ms: +v.ms.toFixed(1), MB: +v.MB.toFixed(1) }])) };
    if (T && off != null) {
      const w = windowOf(T, a * 1000 + off, b * 1000 + off);
      L.busy = +w.busy.toFixed(1); L.gc = +w.gc.toFixed(1); L.gpu = w.gpu == null ? null : +w.gpu.toFixed(1); L.comp = w.comp == null ? null : +w.comp.toFixed(1); L.by = w.by.slice(0, 5); L.top = w.top; if (process.env.DUMP) L.stacks = w.stacks;
    }
    L.cause = causeOf(L, gap);
    longs.push(L);
  }
  const gaps = []; for (let i = 1; i < all.length; i++) gaps.push(all[i].now - all[i - 1].now);
  const q = (p) => { const b = gaps.slice().sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(1) : null; };
  const jumps = motion(F, sync0, data.ev);
  const last = F.length ? F[F.length - 1].s.a : null, first = F.length ? F[0].s.a : null;
  let metres = 0; for (let i = 1; i < F.length; i++) { const d = Math.hypot(F[i].s.a[1] - F[i - 1].s.a[1], F[i].s.a[2] - F[i - 1].s.a[2]); if (d < 5) metres += d; }
  const out = { route: name, throttle: THROTTLE, sek, frames: all.length, gap: { p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) }, over33: gaps.filter((x) => x > LONG).length, over50: gaps.filter((x) => x > VERY).length, metres: Math.round(metres), from: first ? [first[1], first[2]] : null, to: last ? [last[1], last[2]] : null, region: data.region, info: { ...info, pts: info.pts ? info.pts.length : undefined }, res: data.res ? data.res.steps : null, errors: errors.slice(0, 5), longs, jumps, held: jumps.heldShare, traced: !!(T && off != null) };
  fs.writeFileSync(path.join(OUT, `${name}_x${THROTTLE}.json`), JSON.stringify({ ...out, events: data.ev, track: F.map((f) => [+(f.now - sync0).toFixed(1), ...f.s.a.slice(0, 11)]) }));
  return out;
}

// The cause of one long frame, from what was measured in it. In order: GC that is most of the gap; the
// heaviest matched call stack if the main thread was busy; else the GPU or the compositor (the main
// thread idle while the frame was late), with what was uploaded just before named beside it.
function causeOf(L, gap) {
  const evs = new Set(L.ev.map((e) => e[0]));
  const glMB = Object.entries(L.gl).filter(([k]) => /tex|buffer/i.test(k)).reduce((s, [, v]) => s + v.MB, 0);
  const note = [];
  if (evs.has('program') || L.gl.linkProgram) note.push('nytt shaderprogram');
  if (evs.has('init_texture')) note.push('ljuskarta upp');
  if (glMB > 1) note.push(`${glMB.toFixed(0)} MB till GPU:n`);
  if (evs.has('tile_shown') || evs.has('tile_ready')) note.push('del in');
  if (evs.has('nav_recentre')) note.push('navfönstret flyttat');
  if (evs.has('mirror_on')) note.push('spegelbilden tänd');
  if (evs.has('region') || evs.has('phase')) note.push('fas- eller områdesbyte');
  const tail = note.length ? ' (' + note.join(', ') + ')' : '';
  if (L.busy == null) {
    // no trace: only what the page counted
    const cb = L.cb.sort((a, b) => b[1] - a[1])[0];
    if (cb && cb[1] > gap * 0.5) return (cb[0] === 'frame' ? 'spelets bildruta' : cb[0] === 'loop' ? 'strömningens steg' : cb[0]) + tail;
    return 'utanför bildrutans kod' + tail;
  }
  if (L.gc > gap * 0.4) return 'skräpsamling' + tail;
  // the main thread was free: the GPU process's own thread, if it was at work for most of the gap, else
  // nothing the trace shows (the GPU itself, the compositor, or another program on the machine)
  if (L.busy < gap * 0.5) {
    if (evs.has('resolution')) note.push('upplösningen byttes');
    const tail2 = note.length ? ' (' + note.join(', ') + ')' : '';
    return (L.gpu != null && L.gpu > gap * 0.5 ? 'GPU-processen upptagen (huvudtråden ledig)' : 'huvudtråden ledig, GPU-processen ledig') + tail2;
  }
  const by = L.by.filter(([k]) => k !== 'mätningen själv');
  if (!by.length) return 'huvudtråden upptagen, inget prov' + tail;
  // the ordinary frame's own work (drawing, people, animation) is there in every frame: a cause is what stands out
  const special = by.find(([k, v]) => !/^(ritningen|folket|animationerna|webbläsaren|backarna|kameran|efterbehandlingen)/.test(k) && v >= 4);
  return (special || by[0])[0] + tail;
}

// ---------------------------------------------------------------- motion that jumps
// Per frame, measured against the frame before on the game's own clock: her step against her speed, the
// camera against her (the boom's length, its turn relative to her heading, its tilt, its height), the
// ground's lift, and each person's and animal's step and turn. The bot turns her in steps of its own
// (it follows the nav grid), so the camera's turn is counted relative to her, not in the world. Frames
// that stand out are grouped into episodes (the same kind within half a second is one).
const JUMP = { boom: 0.25, yaw: 5, pitch: 3, camY: 0.12, lift: 0.25, turn: 100 };
function motion(F, sync0, events = []) {
  const flags = [];
  const A = (i) => F[i].s.a;
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const DEG = 180 / Math.PI;
  // a phase or an area switched, or the game itself moved her (a scene, the start): not a jump
  const cuts = events.filter((e) => e.type === 'phase' || e.type === 'region').map((e) => e.t);
  const cut = (t) => cuts.some((c) => Math.abs(c - t) < 400);
  const boom = (a) => Math.hypot(a[5] - a[1], a[7] - a[2]);
  let held = 0, moving = 0;
  for (let i = 3; i < F.length - 1; i++) {
    const a = A(i), p = A(i - 1), dtG = a[0] - p[0];
    if (!(dtG > 0) || cut(F[i].now)) continue;   // the game's clock stood (a pause, a scene)
    const at = { t: +((F[i].now - sync0) / 1000).toFixed(2), x: a[1], z: a[2], gap: +(F[i].now - F[i - 1].now).toFixed(1) };
    const step = Math.hypot(a[1] - p[1], a[2] - p[2]);
    const exp = Math.max(a[4], p[4], 1) * dtG;
    if (step > 0.6 && step > exp * 3) { flags.push({ ...at, who: 'hon', kind: 'läget hoppar', v: +step.toFixed(2), unit: 'm' }); continue; }
    const db = boom(a) - boom(p);
    if (Math.abs(db) > JUMP.boom) flags.push({ ...at, who: 'kameran', kind: 'avståndet till henne hoppar', v: +db.toFixed(2), unit: 'm' });
    const dy = wrap(wrap(a[8] - a[3]) - wrap(p[8] - p[3])) * DEG;
    if (Math.abs(dy) > JUMP.yaw) flags.push({ ...at, who: 'kameran', kind: 'vrider sig runt henne', v: +dy.toFixed(1), unit: 'grader' });
    const dp = (a[9] - p[9]) * DEG;
    if (Math.abs(dp) > JUMP.pitch) flags.push({ ...at, who: 'kameran', kind: 'lutningen hoppar', v: +dp.toFixed(1), unit: 'grader' });
    const dh = a[6] - p[6];
    if (Math.abs(dh) > JUMP.camY) flags.push({ ...at, who: 'kameran', kind: 'höjden hoppar', v: +dh.toFixed(2), unit: 'm' });
    if (Math.abs(a[10] - p[10]) > JUMP.lift) flags.push({ ...at, who: 'marken', kind: 'lyftet hoppar', v: +(a[10] - p[10]).toFixed(2), unit: 'm' });
    // the people (by index; a list that changed length is a new area) and the animals (by id): those drawn, within 45 m
    const P = F[i].s.p, Q = F[i - 1].s.p, N = F[i + 1].s.p, O = F[i - 2].s.p;
    if (P.length === Q.length && P.length === N.length && P.length === O.length) for (let k = 0; k < P.length; k += 4) {
      if (!P[k + 3] || !Q[k + 3]) continue;
      const far = Math.hypot(P[k] - a[1], P[k + 1] - a[2]);
      if (far > 45) continue;
      const d = Math.hypot(P[k] - Q[k], P[k + 1] - Q[k + 1]);
      const turn = Math.abs(wrap(P[k + 2] - Q[k + 2])) * DEG;
      if (d > 0.7 && d > 9 * dtG * 3) flags.push({ ...at, who: 'person', id: k / 4, kind: 'läget hoppar', v: +d.toFixed(2), unit: 'm', far: +far.toFixed(0) });
      else if (turn > JUMP.turn) flags.push({ ...at, who: 'person', id: k / 4, kind: 'vänder på en bildruta', v: +turn.toFixed(0), unit: 'grader', far: +far.toFixed(0) });
      // walking, but stood still for this one frame (moved before it and after it)
      const dPrev = Math.hypot(Q[k] - O[k], Q[k + 1] - O[k + 1]), dNext = Math.hypot(N[k] - P[k], N[k + 1] - P[k + 1]);
      if (dPrev > 0.012 && dNext > 0.012) { moving++; if (d < 0.002) held++; }
    }
    const Dn = F[i].s.d, Dp = F[i - 1].s.d;
    for (let k = 0; k < Dn.length; k += 5) {
      let j = -1; for (let m = 0; m < Dp.length; m += 5) if (Dp[m] === Dn[k]) { j = m; break; }
      if (j < 0 || !Dn[k + 4] || !Dp[j + 4]) continue;
      const d = Math.hypot(Dn[k + 1] - Dp[j + 1], Dn[k + 2] - Dp[j + 2]), far = Math.hypot(Dn[k + 1] - a[1], Dn[k + 2] - a[2]);
      if (far > 60) continue;
      const turn = Math.abs(wrap(Dn[k + 3] - Dp[j + 3])) * DEG;
      if (d > 1 && d > 14 * dtG * 3) flags.push({ ...at, who: 'djur', id: Dn[k], kind: 'läget hoppar', v: +d.toFixed(2), unit: 'm', far: +far.toFixed(0) });
      else if (turn > JUMP.turn) flags.push({ ...at, who: 'djur', id: Dn[k], kind: 'vänder på en bildruta', v: +turn.toFixed(0), unit: 'grader', far: +far.toFixed(0) });
    }
    // her clip changing back and forth within a quarter of a second (an animation that starts over)
    if (a[13] !== p[13] && i > 16) { let flips = 0; for (let k = i - 14; k <= i; k++) if (A(k)[13] !== A(k - 1)[13]) flips++; if (flips >= 3) flags.push({ ...at, who: 'hon', kind: 'klippet växlar fram och åter', v: flips, unit: 'byten', clip: p[13] + '>' + a[13] }); }
  }
  // episodes: the same who and kind (and id) within 0.5 s
  const eps = [];
  for (const f of flags) {
    const e = eps.find((q) => q.who === f.who && q.kind === f.kind && q.id === f.id && f.t - q.t1 < 0.5);
    if (e) { e.t1 = f.t; e.n++; e.sum += Math.abs(f.v); if (Math.abs(f.v) > Math.abs(e.v)) e.v = f.v; }
    else eps.push({ who: f.who, kind: f.kind, id: f.id, t: f.t, t1: f.t, x: f.x, z: f.z, n: 1, v: f.v, sum: Math.abs(f.v), unit: f.unit, far: f.far, gap: f.gap, clip: f.clip });
  }
  for (const e of eps) e.sum = +e.sum.toFixed(2);
  eps.heldShare = moving ? +(100 * held / moving).toFixed(2) : null;
  return eps;
}

// ---------------------------------------------------------------- run
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const names = Object.keys(ROUTES).filter((n) => !ONLY || ONLY.includes(n));
const results = [];
console.log(`ryck: ${names.join(', ')}; CPU strypt ${THROTTLE}x; ${W}x${H} dpr ${DPR}; ${BASE}; ${TRACE ? 'med' : 'utan'} Chromes spår`);
for (const n of names) {
  let r;
  try { r = await runRoute(browser, n); } catch (e) { console.log(`${n}: föll: ${String(e.message || e).split('\n')[0]}`); continue; }
  results.push(r);
  console.log(`\n== ${n} (x${THROTTLE}): ${r.frames} bildrutor på ${r.sek} s, ${r.metres} m, slut i ${r.region}; mellanrum p50 ${r.gap.p50} p95 ${r.gap.p95} p99 ${r.gap.p99} max ${r.gap.max} ms; över 33 ms: ${r.over33}, över 50 ms: ${r.over50}${r.info.fail ? '; RUTTEN FÖLL: ' + r.info.fail : ''}${r.info.riding === false ? '; HON RED INTE' : ''}${r.res && r.res.length ? '; upplösningen ändrad ' + r.res.length + ' ggr' : ''}`);
  for (const L of r.longs) {
    const extra = L.busy != null ? ` upptagen ${L.busy} ms, GC ${L.gc} ms${L.gpu != null ? `, GPU-processen ${L.gpu} ms` : ''}; ${L.by.slice(0, 3).map(([k, v]) => `${k} ${v}`).join(', ')}` : ` ${L.cb.map(([k, v]) => `${k} ${v}`).join(', ')}`;
    const evs = L.ev.length ? ' | ' + [...new Set(L.ev.map(([t]) => EVNAME[t] || t))].join(', ') : '';
    console.log(`  ${String(L.t).padStart(7)} s  (${L.x == null ? '?' : Math.round(L.x)}, ${L.z == null ? '?' : Math.round(L.z)})  ${String(L.gap).padStart(6)} ms  ${L.cause}  [${extra.trim()}${evs}]`);
    if (L.stacks) for (const [ms, k] of L.stacks) console.log(`             ${ms} ms  ${k}`);
  }
  const jc = new Map();
  for (const j of r.jumps) { const k = j.who + ': ' + j.kind; const o = jc.get(k) || { n: 0, worst: j }; o.n++; if (Math.abs(j.v) > Math.abs(o.worst.v)) o.worst = j; jc.set(k, o); }
  if (jc.size) console.log('  hopp i rörelse (tillfällen; värst): ' + [...jc.entries()].map(([k, v]) => `${k} ${v.n} (${v.worst.v} ${v.worst.unit} vid ${v.worst.t} s, ${Math.round(v.worst.x)}, ${Math.round(v.worst.z)})`).join('; ') + (r.held != null ? `; folk som går men står en bildruta: ${r.held} %` : ''));
  if (r.errors.length) console.log('  sidfel: ' + r.errors.join(' | '));
}
await browser.close();

// the table: long frames per cause over every route
const by = new Map();
for (const r of results) for (const L of r.longs) {
  const k = L.cause.replace(/ \(.*$/, '');
  const o = by.get(k) || { n: 0, n50: 0, sum: 0, max: 0, routes: new Map() };
  o.n++; if (L.gap > VERY) o.n50++; o.sum += L.gap; o.max = Math.max(o.max, L.gap); o.routes.set(r.route, (o.routes.get(r.route) || 0) + 1);
  by.set(k, o);
}
console.log(`\n== Långa bildrutor per orsak (x${THROTTLE}, ${results.reduce((s, r) => s + r.frames, 0)} bildrutor, ${results.reduce((s, r) => s + r.sek, 0)} s)`);
console.log('| Orsak | Över 33 ms | varav över 50 ms | Medel ms | Längst ms | Var |');
console.log('|---|---|---|---|---|---|');
for (const [k, o] of [...by.entries()].sort((a, b) => b[1].sum - a[1].sum)) console.log(`| ${k} | ${o.n} | ${o.n50} | ${(o.sum / o.n).toFixed(0)} | ${o.max.toFixed(0)} | ${[...o.routes.entries()].map(([r, n]) => `${r} ${n}`).join(', ')} |`);
console.log('\n| Rutt | Bildrutor | p50 | p95 | p99 | max | Över 33 | Över 50 | Hopp |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const r of results) console.log(`| ${r.route} | ${r.frames} | ${r.gap.p50} | ${r.gap.p95} | ${r.gap.p99} | ${r.gap.max} | ${r.over33} | ${r.over50} | ${r.jumps.length} |`);
fs.writeFileSync(path.join(OUT, `summa_x${THROTTLE}.json`), JSON.stringify(results, null, 1));
console.log(`\n${results.some((r) => r.errors.length) ? 'sidfel i ' + results.filter((r) => r.errors.length).map((r) => r.route).join(', ') : 'inga sidfel'}; filerna i ${OUT}`);
