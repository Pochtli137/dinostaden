// How many Metal render pipelines one frame asks for, counted as ANGLE keys them (docs/kod.md Farten,
// 2026-12-21). A count, not a time: it runs on battery too.
//
// Why it matters. Chrome and Safari draw WebGL through ANGLE's Metal backend, and ANGLE keeps the pipelines of
// one context in one cache (ContextMtl::mPipelineCache, mtl_pipeline_cache.mm): it holds 128, and on a miss
// with 96 or more in it, it drops all but the 64 last used (SizedMRUCache.h TrimCache: kMaxPipelines / 2 +
// kGCLimit = 96, down to kMaxPipelines / 2 = 64). A frame that asks for 96 or fewer different pipelines finds
// them all there. A frame that asks for 97 or more never does: the cache is cut during every frame and most
// of the frame's pipelines are made anew, every frame, in the browser's GPU process (not in the page's own
// time, so it shows in the series time and not in the throttled CPU time of fart.mjs). On Slussen's hill
// looking north that was 85 pipelines made per frame and 2.3 to 3.1 ms (skyltar, docs/skyltar-figurer.md).
//
// The limit by THIS count is 94, not 96 (measured 2026-12-21 on mains power, three page loads, main and the
// branch: the hill looking north with one more pipeline at a time is 7.3 ms a frame at 93 and 94 and 9.5 at
// 95, and 0.1 ms more for each after that). The cache holds two that this counter does not see (not
// identified; ANGLE's own for clears and blits is a guess). So MAX is 94 and the simulation counts two unseen.
// Measured at that one view: that the two are the same everywhere is assumed.
//
// The key (ContextMtl::checkIfPipelineChanged, VertexArrayMtl::setupDraw,
// RenderPassDesc::populateRenderPipelineOutputDesc): the program; for each attribute the program reads, its
// format, stride and divisor (or the constant one where no array is on); the target's formats and sample
// count; the blend state and the colour mask; alpha to coverage; rasterizer discard. Not in it: face culling,
// depth test, textures, uniforms. So two geometries with different vertex formats drawn by one program are
// two pipelines, and one program drawn into the shadow map and into the scene's target is two.
//
// At each place she is turned a full turn in steps and two frames in a row are counted at each: the different
// pipelines, by target, and what ANGLE's cache would make anew per frame once it has settled (simulated over
// frames that repeat). A place may name camera headings of its own, turned without her (the heaviest view
// known, Slussen's hill with the camera north, is one).
//
// The count is of the view as it stands when everything has come: every part the streamer wants (within
// LOAD_R of her, city.js) is shown before a frame is counted, not only those within 60 m. From an open place
// the houses 60 to 150 m off are in the picture, and counted before they had come a view was 73 where it is
// 105 (Slussen's hill towards 61 degrees, 2026-12-21: the judge passed what the game does not pass). A view
// that does not settle in a minute fails the run. Still not in the count: dinosaurs (they are cleared).
//
// The ferry lies at the area's pier in every count. She sails by the game's clock (ferry.js, the timetable),
// and how far the clock has come at a view depends on how many views came before it and on how long the parts
// took to load, so her three programs (the hull, her glass and her lamps: three pipelines in the scene's
// target) were in a frame in one run and not in another: Slussen's hill with the camera north was 91 after
// seven places and 94 after one (2026-12-21). At the pier she is where the timetable holds her 30 s of every
// turn, and as near as she comes. FARJA=fri leaves the timetable alone (as before), FARJA=gomd hides her. A
// view that has her in it only while she is under way is counted without her three.
//
// The water's mirror image (water.js, every other frame where the water is near and the scene has at most
// WATER.PLAN_CALLS draw calls) draws the scene once more into a target of its own. With the samples of the
// scene's target it shares the scene's pipelines (water.js REFL_SAMPLES); without samples, as before
// (?vattenprov=0), each of its programs was one more pipeline and its frames asked for 96 at Skeppsbron
// towards 125 degrees and 105 on Slussen's hill towards 61, 2.3 to 2.8 ms in each such frame
// (docs/kod.md). A frame with it is counted apart from the frame without, the two are simulated in turn as
// the game draws them, and both are in the verdict: exit 1 when a frame is over MAX. The count is taken a
// second after she is turned, when the mirror image has faded out (0.6 s) where the scene is too heavy for it.
//   URL=http://127.0.0.1:5195 scripts/slot.sh node scripts/pipelines.mjs            (from web/)
//   scripts/domare.sh pipelines node scripts/pipelines.mjs                          (as a judge: URL is given)
//   VY=slussbacken,stortorget   EXTRA='&rid=0'   FOLK=nara (default: the whole crowd round her, as fart.mjs) | spelets
//   VRID=8 (headings per place)   RIKTNING=0 (one camera heading instead of the turn)   MAX=94
//   TAG=nu (blender/cache/fart/pipelines_<TAG>.json, with every key, for comparing two runs)   SKUGGA=0 (her
//   meshes cast no shadow)   SPEGEL=0 (frames with the mirror image are not in the verdict)   NARA=145 (m: the
//   parts within this of her are shown before a count)   FARJA=kaj (default) | fri | gomd (the ferry: above)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const BASE = arg('url') || process.env.URL || 'http://127.0.0.1:5195';
const MAX = +(process.env.MAX || 94), TURNS = +(process.env.VRID || 8);
const FIXED = process.env.RIKTNING != null && process.env.RIKTNING !== '' ? +process.env.RIKTNING : null;
const TAG = process.env.TAG || 'nu';
const FERRY = process.env.FARJA || 'kaj';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../blender/cache/fart');
// (fart.mjs's places in Gamla stan, and Slussen's hill where the count first went over)
const PLACES = [
  ['stortorget', -12.0, -3.2, 251.8],
  ['vasterlanggatan', -75, 13, 155],
  ['jarntorget', 128, 255, 300],
  ['skeppsbron', 295, -60, 80],
  ['munkbroleden', -196, 150, 170],
  ['slussen', 160, 378, 200],
  ['trangsund', -57.8, -71.8, 75],
  ['slussbacken', 226.2, 366.2, 286, [0]],   // (and the camera alone turned north: the heaviest view known)
];
const ONLY = process.env.VY ? process.env.VY.split(',') : null;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&farjetid=40&titlar=0&uppdrag=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
// (every part within NARA m shown, and the proxy built from them: hooks.js ready())
const NEAR = +(process.env.NARA || 145);
let unsettled = 0;
const settle = async () => {
  for (let i = 0; i < 240; i++) { if (await g((r) => window.__game.ready(r), NEAR)) return true; await page.waitForTimeout(250); await g(() => window.__game.step(2)); }
  unsettled++; return false;
};
await g(() => { const D = window.__dbg; const zones = D.level.data.spawn.dino_zones || []; zones.forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });

// The counter, put in the page once: window.__pipelines.frame() draws one frame by hand and returns its keys.
await g(() => {
  const D = window.__dbg, R = D.renderer, gl = R.getContext();
  const ids = new Map(); const idOf = (o) => { let i = ids.get(o); if (!i) { i = ids.size + 1; ids.set(o, i); } return i; };
  const NLOC = { 0x8B5A: 2, 0x8B5B: 3, 0x8B5C: 4 };   // a matrix attribute takes a location per column
  const attrs = new Map();
  const attrsOf = (wp) => {
    let a = attrs.get(wp);
    if (!a) {
      a = [];
      const n = gl.getProgramParameter(wp, gl.ACTIVE_ATTRIBUTES);
      for (let i = 0; i < n; i++) { const u = gl.getActiveAttrib(wp, i); if (!u || u.name.startsWith('gl_')) continue; const loc = gl.getAttribLocation(wp, u.name); if (loc < 0) continue; const k = NLOC[u.type] || 1; for (let j = 0; j < k; j++) a.push([loc + j, u.type]); }
      a.sort((x, y) => x[0] - y[0]);
      attrs.set(wp, a);
    }
    return a;
  };
  // (the vertex array's state is kept by the browser on the page's side: these reads do not wait for the GPU process)
  const vertexSig = (wp) => attrsOf(wp).map(([loc, type]) => {
    if (!gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_ENABLED) || !gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)) return loc + ':const' + type.toString(16);
    return loc + ':' + [gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_SIZE), gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_TYPE).toString(16), gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_NORMALIZED) ? 'n' : '', gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_INTEGER) ? 'i' : '', gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_STRIDE), gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_DIVISOR)].join(',');
  }).join(' ');
  const targets = new Map();
  const targetSig = (fb) => {
    let s = targets.get(fb);
    if (s === undefined) {
      const t = gl.DRAW_FRAMEBUFFER, at = fb ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT, gl.STENCIL_ATTACHMENT] : [gl.BACK, gl.DEPTH, gl.STENCIL];
      const sz = [gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE, gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE, gl.FRAMEBUFFER_ATTACHMENT_STENCIL_SIZE];
      const parts = at.map((a, i) => {
        let ty = 0; try { ty = gl.getFramebufferAttachmentParameter(t, a, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE); } catch { /* none */ }
        if (!ty) return '-';
        let size = 0, ct = 0; try { size = gl.getFramebufferAttachmentParameter(t, a, sz[i]); if (i === 0) ct = gl.getFramebufferAttachmentParameter(t, a, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE); } catch { /* none */ }
        return size + (ct === gl.FLOAT ? 'f' : '');
      });
      s = (fb ? '' : 'screen ') + 'colour ' + parts[0] + ' depth ' + parts[1] + ' stencil ' + parts[2] + ' samples ' + gl.getParameter(gl.SAMPLES);
      targets.set(fb, s);
    }
    return s;
  };
  // the state the key reads, kept by wrapping the calls that set it and read once before each counted frame
  const st = { prog: null, fb: null, blend: false, a2c: false, disc: false, bf: [1, 0, 1, 0], be: [0, 0], mask: [true, true, true, true] };
  const read = () => {
    st.prog = gl.getParameter(gl.CURRENT_PROGRAM); st.fb = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    st.blend = gl.isEnabled(gl.BLEND); st.a2c = gl.isEnabled(gl.SAMPLE_ALPHA_TO_COVERAGE); st.disc = gl.isEnabled(gl.RASTERIZER_DISCARD);
    st.bf = [gl.getParameter(gl.BLEND_SRC_RGB), gl.getParameter(gl.BLEND_DST_RGB), gl.getParameter(gl.BLEND_SRC_ALPHA), gl.getParameter(gl.BLEND_DST_ALPHA)];
    st.be = [gl.getParameter(gl.BLEND_EQUATION_RGB), gl.getParameter(gl.BLEND_EQUATION_ALPHA)];
    st.mask = gl.getParameter(gl.COLOR_WRITEMASK);
  };
  const proto = Object.getPrototypeOf(gl);
  let rec = null;
  const wrap = (k, fn) => { const f = proto[k]; gl[k] = function (...a) { fn(a); return f.apply(gl, a); }; };
  wrap('useProgram', (a) => { st.prog = a[0]; });
  wrap('bindFramebuffer', (a) => { if (a[0] !== gl.READ_FRAMEBUFFER) st.fb = a[1]; });
  wrap('enable', (a) => { if (a[0] === gl.BLEND) st.blend = true; else if (a[0] === gl.SAMPLE_ALPHA_TO_COVERAGE) st.a2c = true; else if (a[0] === gl.RASTERIZER_DISCARD) st.disc = true; });
  wrap('disable', (a) => { if (a[0] === gl.BLEND) st.blend = false; else if (a[0] === gl.SAMPLE_ALPHA_TO_COVERAGE) st.a2c = false; else if (a[0] === gl.RASTERIZER_DISCARD) st.disc = false; });
  wrap('blendFunc', (a) => { st.bf = [a[0], a[1], a[0], a[1]]; });
  wrap('blendFuncSeparate', (a) => { st.bf = [a[0], a[1], a[2], a[3]]; });
  wrap('blendEquation', (a) => { st.be = [a[0], a[0]]; });
  wrap('blendEquationSeparate', (a) => { st.be = [a[0], a[1]]; });
  wrap('colorMask', (a) => { st.mask = [a[0], a[1], a[2], a[3]]; });
  const onDraw = () => {
    if (!rec || !st.prog) return;
    const target = targetSig(st.fb), none = !st.mask.some(Boolean), samples = +target.split('samples ')[1];
    // (ANGLE puts the default blend state in the key where blending is off or every channel is masked)
    const blend = st.blend && !none ? 'blend ' + st.bf.map((v) => v.toString(16)).join('/') + ' ' + st.be.map((v) => v.toString(16)).join('/') : 'no blend';
    rec.push({ prog: st.prog, target, rest: [blend, 'mask ' + st.mask.map((v) => (v ? 1 : 0)).join(''), st.a2c && samples > 1 ? 'a2c' : '', st.disc ? 'discard' : '', vertexSig(st.prog)].join(' | ') });
  };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) wrap(k, onDraw);
  // what a program is, so two runs can be compared: three's ids differ from load to load
  const DEF = ['TERRAIN', 'TERRAIN_RIDE', 'TERRAIN_CITY', 'TERRAIN_FLAT', 'USE_SKINNING', 'USE_MAP', 'USE_NORMALMAP', 'USE_ALPHATEST', 'USE_INSTANCING', 'USE_COLOR', 'USE_ENVMAP', 'USE_MORPHTARGETS', 'DOUBLE_SIDED', 'FLIP_SIDED', 'DEPTH_PACKING'];
  const described = new Map();
  const describe = (wp) => {
    let d = described.get(wp);
    if (!d) {
      const p = R.info.programs.find((q) => q.program === wp);
      const src = (p ? gl.getShaderSource(p.vertexShader) + gl.getShaderSource(p.fragmentShader) : '') || '';
      let h = 0; for (let i = 0; i < src.length; i++) h = (h * 31 + src.charCodeAt(i)) | 0;
      d = { id: p ? p.id : -1, what: (p ? p.name || 'shader' : 'raw') + ' ' + DEF.filter((q) => new RegExp('^\\s*#define ' + q + '\\b', 'm').test(src)).join(' '), source: (h >>> 0).toString(16) };
      described.set(wp, d);
    }
    return d;
  };
  // ANGLE's cache over frames that repeat in turn: the pipelines made anew in each once it has settled
  // (with the two the cache holds that this counter does not see: the header)
  const UNSEEN = 2;
  const simulate = (seqs, rounds = 12) => {
    let lru = [];   // the last used last
    const made = seqs.map(() => 0);
    for (let r = 0; r < rounds; r++) seqs.forEach((seq, n) => {
      made[n] = 0;
      for (const k of seq) {
        const i = lru.indexOf(k);
        if (i >= 0) { lru.splice(i, 1); lru.push(k); continue; }
        if (lru.length + UNSEEN >= 96) lru = lru.slice(lru.length - (64 - UNSEEN));
        lru.push(k); made[n]++;
        if (lru.length + UNSEEN > 128) lru.shift();
      }
    });
    return made;
  };
  // (the ferry: where she is for the count, and whether a frame drew her in the scene)
  let ferrySeen = false;
  const hooked = new WeakSet();
  const ferry = (mode) => {
    const f = D.ferry;
    if (!f || !f.root) return null;
    if (mode === 'kaj' && f.here && !f.carrying) f.place(f.here, true);
    if (mode === 'gomd') f.root.visible = false;
    f.root.traverse((o) => { if (!o.isMesh || hooked.has(o)) return; hooked.add(o); const was = o.onBeforeRender; o.onBeforeRender = function (...a) { ferrySeen = true; return was.apply(this, a); }; });
    return { phase: f.phase, at: f.at, shown: f.root.visible };
  };
  const one = () => {
    const before = window.__water ? window.__water.stats.reflections : 0;
    ferrySeen = false;
    read(); rec = []; window.__game.step(1, 0); const out = rec; rec = null;
    const seq = out.map((q) => idOf(q.prog) + ' | ' + q.target + ' | ' + q.rest);
    const keys = new Map();
    out.forEach((q, i) => { if (!keys.has(seq[i])) { const d = describe(q.prog); keys.set(seq[i], { what: d.what, source: d.source, id: d.id, target: q.target, rest: q.rest }); } });
    const byTarget = {}; for (const k of keys.values()) byTarget[k.target] = (byTarget[k.target] || 0) + 1;
    return { seq, mirror: (window.__water ? window.__water.stats.reflections : 0) > before, ferry: ferrySeen, draws: out.length, pipelines: keys.size, programs: new Set(out.map((q) => q.prog)).size, byTarget, keys: [...keys.values()] };
  };
  window.__pipelines = {
    // two frames in a row: { plain, mirror } (mirror null where the mirror image is not drawn), each with what
    // the cache makes anew in it when the two come in turn
    pair(mode) {
      ferry(mode);
      const a = one(), b = one();
      const mirror = a.mirror ? a : b.mirror ? b : null, plain = !a.mirror ? a : !b.mirror ? b : null;
      const made = simulate([a.seq, b.seq]);
      a.madePerFrame = made[0]; b.madePerFrame = made[1];
      delete a.seq; delete b.seq;
      return { plain, mirror };
    },
  };
});

const heading = () => g(() => { const D = window.__dbg, cd = new D.THREE.Vector3(); D.camera.getWorldDirection(cd); return (Math.atan2(cd.x, -cd.z) * 180 / Math.PI + 360) % 360; });
const turnTo = async (want) => {
  for (let i = 0; i < 8; i++) {
    const d = ((want - (await heading()) + 540) % 360) - 180;
    if (Math.abs(d) < 0.5) break;
    await g((d) => { window.__game.look(d, 0); window.__game.step(2); }, d);
  }
  await settle();
  await g(() => { for (let i = 0; i < 60; i++) window.__game.step(1, 0); });   // (past the mirror image's fade)
};

const result = { tag: TAG, extra: process.env.EXTRA || '', max: MAX, ferry: FERRY, places: [] };
let over = 0, overMirror = 0;
for (const [name, x, z, h, cams] of PLACES) {
  if (ONLY && !ONLY.includes(name)) continue;
  await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  await settle();
  if ((process.env.FOLK || 'nara') === 'nara') await g(() => {
    const D = window.__dbg, nav = D.level.nav, h = D.hero.pos, P = D.crowd ? D.crowd.people : [];
    const spots = [];
    for (let r = 6; r <= 24; r += 3) for (let a = 0; a < 16; a++) { const x = h.x + Math.sin(a * Math.PI / 8 + r) * r, z = h.z + Math.cos(a * Math.PI / 8 + r) * r; if (nav.ok(x, z, 1) && nav.ok(x + 0.6, z, 1) && nav.ok(x - 0.6, z, 1) && nav.ok(x, z + 0.6, 1) && nav.ok(x, z - 0.6, 1)) spots.push([x, z]); }
    P.forEach((p, i) => { const s = spots[Math.floor(i * spots.length / P.length)]; if (!s) return; p.place(s[0], s[1], 0); p.until = 1e9; p.home = { x: s[0], z: s[1], face: 0 }; });
  });
  await g(() => window.__game.step(90));
  if (process.env.SKUGGA === '0') await g(() => window.__dbg.hero.model.traverse((o) => { if (o.isMesh) o.castShadow = false; }));
  // (the camera's own turn is held within some 75 degrees of where she faces, so a full turn turns her:
  // RIKTNING turns the camera only, as fart.mjs's pan does)
  const wants = FIXED != null ? [null] : Array.from({ length: TURNS }, (_, i) => (h + i * 360 / TURNS) % 360).concat((cams || []).map((c) => ({ cam: c })));
  const place = { name, headings: [] };
  for (const want of wants) {
    if (want == null) await turnTo(FIXED);
    else if (want.cam != null) { await g(([x, z, w]) => { window.__game.teleport(x, z, w); window.__game.step(30); }, [x, z, h]); await settle(); await turnTo(want.cam); }
    else { await g(([x, z, w]) => { window.__game.teleport(x, z, w); window.__game.step(30); }, [x, z, want]); await settle(); await g(() => { for (let i = 0; i < 60; i++) window.__game.step(1, 0); }); }
    const f = await g((m) => window.__pipelines.pair(m), FERRY);
    place.headings.push({ heading: Math.round(await heading()), camera: !!(want && want.cam != null), plain: f.plain, mirror: f.mirror });
  }
  const cell = (q) => (q ? String(q.pipelines).padStart(3) : '  -');
  const plains = place.headings.filter((q) => q.plain), mirrors = place.headings.filter((q) => q.mirror);
  const overHere = plains.filter((q) => q.plain.pipelines > MAX).length, overMirrorHere = mirrors.filter((q) => q.mirror.pipelines > MAX).length;
  over += overHere; overMirror += overMirrorHere;
  const worst = plains.reduce((a, b) => (!a || b.plain.pipelines > a.plain.pipelines ? b : a), null);
  console.log(`${overHere ? 'OVER' : 'ok  '}  ${name.padEnd(16)} pipelines ${place.headings.map((q) => cell(q.plain)).join(' ')}` + (worst ? `   most ${worst.plain.pipelines} at heading ${worst.heading} (draws ${worst.plain.draws}, programs ${worst.plain.programs}, made anew per frame ${worst.plain.madePerFrame}; ${Object.entries(worst.plain.byTarget).map(([k, v]) => v + ' in ' + k).join(', ')})` : ''));
  const withFerry = place.headings.filter((q) => (q.plain && q.plain.ferry) || (q.mirror && q.mirror.ferry)).map((q) => q.heading + (q.camera ? ' (camera)' : ''));
  if (withFerry.length) console.log(`        the ferry is in the frame at heading ${withFerry.join(', ')}`);
  if (mirrors.length) {
    const w = mirrors.reduce((a, b) => (b.mirror.pipelines > a.mirror.pipelines ? b : a));
    console.log(`${overMirrorHere ? 'over' : 'ok  '}    with the mirror image    ${place.headings.map((q) => cell(q.mirror)).join(' ')}   most ${w.mirror.pipelines} at heading ${w.heading} (draws ${w.mirror.draws}; made anew in that frame ${w.mirror.madePerFrame}, in the frame between ${w.plain ? w.plain.madePerFrame : '-'})`);
  }
  result.places.push(place);
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `pipelines_${TAG}.json`), JSON.stringify(result));
if (errors.length) console.log('page errors: ' + errors.slice(0, 3).join(' | '));
if (unsettled) console.log(`not settled: ${unsettled} views were counted before every part within ${NEAR} m was shown`);
// The shared zeros for aLiftFix (terrain.js evenFix) go to the graphics card once. More than once and a geometry
// that reads them was disposed by a way that did not take them off first, and three.js freed them under the others.
const zeros = await g(() => (window.__dbg.fixStats ? { ...window.__dbg.fixStats } : null));
const zerosAgain = zeros && zeros.uploads > 1;
if (zeros) console.log(`${zerosAgain ? 'FEL ' : 'ok  '}  the shared zeros: read by ${zeros.shared} geometries now, ${zeros.own} with zeros of their own, sent to the graphics card ${zeros.uploads} time(s)`);
const fail = over || errors.length || unsettled || zerosAgain || (process.env.SPEGEL !== '0' && overMirror);
console.log(`${fail ? 'FEL' : 'ok'}  pipelines: ${over} frames without the mirror image over ${MAX}; ${overMirror} with it over ${MAX}${overMirror && process.env.SPEGEL === '0' ? ' (not in the verdict: SPEGEL=0)' : ''} (${path.join(OUT, `pipelines_${TAG}.json`)})`);
await browser.close();
process.exit(fail ? 1 : 0);
