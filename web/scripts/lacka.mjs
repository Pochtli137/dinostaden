// What grows when she goes between the areas (the leak check, docs/kod.md Granskning 2026-11-22).
// Not a test: it prints. Gamla stan and Skeppsholmen switched directly (__game.enterRegion, no
// crossing), VARV times there and back; after each round trip, back in Gamla stan with the tiles
// round her in: the JS heap after a forced GC, three's counts (geometries, textures, programs),
// the scene's objects, the event log, the GPU bytes the page holds (counted at the WebGL calls as
// fart.mjs does). With SNAP=1 a heap snapshot after round 1 and after the last round, compared by
// constructor (count and bytes): what is left over per round trip.
//   URL=http://127.0.0.1:5210 VARV=5 SNAP=1 scripts/slot.sh node scripts/lacka.mjs      (from web/)
//   EXTRA='&sido=0'  the side quests off, for a with and without
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5210';
const VARV = +(process.env.VARV || 5);
const SNAP = !!process.env.SNAP;

// the GPU's bytes by object, as fart.mjs counts them (short form: textures and buffers)
const GL = () => {
  const P = WebGL2RenderingContext.prototype, T = window.__gl = { tex: new Map(), buf: new Map() };
  let unit = 0x84c0; const bound = new Map(), bb = new Map();
  const oA = P.activeTexture; P.activeTexture = function (u) { unit = u; return oA.call(this, u); };
  const oB = P.bindTexture; P.bindTexture = function (t, o) { bound.set(unit, o); return oB.call(this, t, o); };
  const oS = P.texStorage2D; P.texStorage2D = function (t, l, f, w, h) { const o = bound.get(unit); if (o) T.tex.set(o, w * h * 4 * 1.33 * (t === 0x8513 ? 6 : 1)); return oS.call(this, t, l, f, w, h); };
  const oI = P.texImage2D; P.texImage2D = function (t, l, f, ...r) { const o = bound.get(unit); if (o && l === 0) { const w = r.length >= 6 ? r[0] : (r[2].width || 0), h = r.length >= 6 ? r[1] : (r[2].height || 0); T.tex.set(o, w * h * 4); } return oI.call(this, t, l, f, ...r); };
  const oD = P.deleteTexture; P.deleteTexture = function (o) { T.tex.delete(o); return oD.call(this, o); };
  const oBB = P.bindBuffer; P.bindBuffer = function (t, o) { bb.set(t, o); return oBB.call(this, t, o); };
  const oBD = P.bufferData; P.bufferData = function (t, d, ...r) { const o = bb.get(t); if (o) T.buf.set(o, typeof d === 'number' ? d : (d ? d.byteLength : 0)); return oBD.call(this, t, d, ...r); };
  const oDB = P.deleteBuffer; P.deleteBuffer = function (o) { T.buf.delete(o); return oDB.call(this, o); };
};

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(GL);
const cdp = await page.context().newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&titlar=0&farja=fri&uppdrag=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
const settle = async () => { for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) return; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } };
const hush = () => g(() => { window.__game.quiet(true); window.__game.clearDinos(); });
await hush(); await settle();

async function mem(name) {
  await g(() => window.__game.step(30));
  await page.waitForTimeout(500);
  await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
  const hu = await cdp.send('Runtime.getHeapUsage');
  const m = await g(() => { const D = window.__dbg, i = D.renderer.info, T = window.__gl, s = (mp) => [...mp.values()].reduce((a, b) => a + b, 0); let n = 0; D.scene.traverse(() => n++);
    return { geo: i.memory.geometries, tex: i.memory.textures, prog: i.programs.length, objects: n, gpuTexMB: +(s(T.tex) / 1048576).toFixed(1), gpuBufMB: +(s(T.buf) / 1048576).toFixed(1), nBuf: T.buf.size, nTex: T.tex.size }; });
  const out = { name, heapMB: +(hu.usedSize / 1048576).toFixed(2), backingMB: hu.backingStorageSize != null ? +(hu.backingStorageSize / 1048576).toFixed(1) : null, ...m };
  console.log(JSON.stringify(out));
  return out;
}

// a heap snapshot summarised by node name (constructor or kind): count and self bytes
async function snapshot() {
  await cdp.send('HeapProfiler.collectGarbage');
  const chunks = [];
  const on = (e) => chunks.push(e.chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', on);
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false, captureNumericValue: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', on);
  const snap = JSON.parse(chunks.join(''));
  const f = snap.snapshot.meta.node_fields, nf = f.length, types = snap.snapshot.meta.node_types[0];
  const iT = f.indexOf('type'), iN = f.indexOf('name'), iS = f.indexOf('self_size');
  const by = new Map(), N = snap.nodes, S = snap.strings;
  for (let i = 0; i < N.length; i += nf) {
    const type = types[N[i + iT]];
    if (type === 'hidden' || type === 'synthetic') continue;
    const k = type === 'object' || type === 'closure' ? `${type}:${S[N[i + iN]]}` : type;
    const e = by.get(k) || [0, 0]; e[0]++; e[1] += N[i + iS]; by.set(k, e);
  }
  return by;
}

await mem('start');
let first = null;
const rows = [];
for (let v = 1; v <= VARV; v++) {
  await g(() => window.__game.enterRegion('skeppsholmen'));
  await hush(); await settle();
  await g(() => window.__game.enterRegion('gamla_stan'));
  await hush(); await settle();
  rows.push(await mem('varv ' + v));
  if (SNAP && v === 1) first = await snapshot();
}
if (SNAP) {
  const last = await snapshot();
  const diff = [];
  for (const [k, [n, b]] of last) { const [n0, b0] = first.get(k) || [0, 0]; if (n - n0 || b - b0) diff.push([k, n - n0, b - b0]); }
  for (const [k, [n0, b0]] of first) if (!last.has(k)) diff.push([k, -n0, -b0]);
  diff.sort((a, b) => b[2] - a[2]);
  console.log(`\növer ${VARV - 1} varv efter det första, mest växt först (namn, antal, kB):`);
  for (const [k, n, b] of diff.slice(0, 40)) console.log(`  ${k}\t${n}\t${(b / 1024).toFixed(0)}`);
  console.log('mest krympt:');
  for (const [k, n, b] of diff.slice(-8)) console.log(`  ${k}\t${n}\t${(b / 1024).toFixed(0)}`);
}
if (rows.length > 1) { const a = rows[0], b = rows[rows.length - 1], k = rows.length - 1; console.log(`\nper varv efter det första: heap ${((b.heapMB - a.heapMB) / k).toFixed(2)} MB, geometrier ${((b.geo - a.geo) / k).toFixed(1)}, texturer ${((b.tex - a.tex) / k).toFixed(1)}, objekt ${((b.objects - a.objects) / k).toFixed(1)}, GPU-buffertar ${((b.gpuBufMB - a.gpuBufMB) / k).toFixed(2)} MB, GPU-texturer ${((b.gpuTexMB - a.gpuTexMB) / k).toFixed(2)} MB`); }
console.log(errors.length ? 'fel: ' + errors.slice(0, 4).join(' | ') : 'inga sidfel');
await browser.close();
