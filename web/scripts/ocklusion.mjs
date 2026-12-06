// The occlusion (src/pvs.js, src/occlusion.js) against the picture without it: walks,
// looks and quick turns at four places, into a shop and on the farmyard (Skeppsholmen), frame by frame, once
// with the occlusion on and twice with it off. Not a test: numbers and frames to look at.
//   scripts/slot.sh node scripts/ocklusion.mjs           (from web/, the test server up)
//   URL=http://127.0.0.1:5199  THROTTLE=4 (default: the CPU slowed 4x, where the answers come back in time)
//   HJALTE=0 (the hero hidden: her animation differs between runs by a frame now and then, the city does not)
//   EXTRA=&foo=1 (on the on run)  DBG=1 (the first differing frame per series as PNG)  VARV=on,av,av2 (the runs)  VY=prastgatan,butiken (some of the series)  TAG=nu
// Each frame is one step of 1/60 s in its own animation frame (the answers come back between).
// The pictures (320 x 180, the mean of 4 x 4 pixels) of the on run against the
// first off run, and the two off runs against each other (what differs anyway);
// frame by frame, on against off beyond what the off runs differ by at that frame
// is where a hole would show (frames where the camera stands elsewhere, the
// camera's proxy done at another moment, are left out). Per series: the draws and how many frames hid anything.
// Out: blender/cache/ocklusion/<TAG>.json, the most different frames as PNG
// (on, off and the second off side by side).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/ocklusion');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5199';
const TAG = process.env.TAG || 'nu';
const THROTTLE = +(process.env.THROTTLE || 4);
const RUNS = (process.env.VARV || 'on,av,av2').split(',');
const ONLY = process.env.VY ? process.env.VY.split(',') : null;
const W = 1280, H = 720, DS = 4, SW = W / DS, SH = H / DS;

// the series: [name, x, z, heading, frames, what happens per frame (i) -> { input, look, quick }]
const walk = (turnAt = [], lookDeg = 0) => (i) => ({ input: { forward: true, sprint: i % 90 > 45 }, look: lookDeg && i % 120 < 60 ? lookDeg : -lookDeg, quick: turnAt.includes(i) });
const SERIES = [
  ['stortorget', -12.0, -3.2, 251.8, 150, walk([40, 100], 1.2)],
  ['vasterlanggatan', -75, 13, 155, 150, walk([30, 75, 120], 0)],
  ['prastgatan', -14.8, 73.5, 137.8, 150, walk([50, 110], 1.2)],
  ['skeppsbron', 287.2, 1.7, 4.7, 90, walk([45], 1.2)],
  // on Skeppsholmen (the area switched first): the farmyard, as fart.mjs's gard
  ['gard', 992, -22, 270, 150, walk([40, 100], 1.2), 'skeppsholmen'],
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });

async function run(name) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  const g = (fn, a) => page.evaluate(fn, a);
  await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&titlar=0&uppdrag=0&upplosning=1' + (name === 'on' ? (process.env.EXTRA || '') : '&ockludering=0'));
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
  await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
  if (process.env.HJALTE === '0') await g(() => { window.__dbg.hero.model.visible = false; });
  // the shop's door: from 6 m out on the street, in
  const shop = await g(() => window.__game.interiors().find((q) => q.id === 'sol-art'));
  const series = SERIES.filter((q) => !q[6]);
  if (shop) {
    const ix = (shop.mid[0] - shop.door[0]) / 1.5, iz = (shop.mid[1] - shop.door[1]) / 1.5;
    series.push(['butiken', shop.mid[0] - ix * 6, shop.mid[1] - iz * 6, shop.heading, 150, (i) => ({ input: { forward: i < 70 || i > 110 }, look: i > 70 && i < 110 ? 2 : 0, quick: i === 80 || i === 115 })]);
  }
  series.push(...SERIES.filter((q) => q[6]));
  const frames = [], seg = {};
  for (const [sname, x, z, h, n, fn, region] of series) {
    if (ONLY && !ONLY.includes(sname)) continue;
    if (region && (await g(() => window.__game.region().id)) !== region) {
      await g((id) => window.__game.enterRegion(id), region);
      await page.waitForFunction((id) => window.__game.region().id === id && window.__game.state().phase === 'play', region, { timeout: 300000 });
      await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
      if (process.env.HJALTE === '0') await g(() => { window.__dbg.hero.model.visible = false; });
    }
    await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
    // everything within the fog (88 m) shown, the camera's proxy built
    for (let i = 0; i < 240; i++) {
      const ok = await g(() => window.__game.ready(60) && (window.__game.tiles() || []).every((t) => t.dist > 110 || t.state === 'shown' || t.state === 'failed'));
      if (ok) break;
      await page.waitForTimeout(250);
      await g(() => window.__game.step(1));
    }
    for (let i = 0; i < 30; i++) await g(() => window.__game.step(1));
    if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    for (let i = 0; i < n; i++) {
      const r = await g(([o, DS]) => new Promise((done) => requestAnimationFrame(() => {
        // in an animation frame, as the game draws (the answers come back between frames, not between tasks)
        // the picture the loop drew in this animation frame (the state after the last step), read before
        // it is shown, as the mean of DS x DS pixels; then the next step, drawn by the loop in the next one
        const G = window.__game;
        const gl = window.__dbg.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        const buf = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        const sw = w / DS | 0, sh = h / DS | 0, out = new Uint8Array(sw * sh * 3);
        for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
          let r = 0, gg = 0, b = 0;
          for (let j = 0; j < DS; j++) for (let k = 0; k < DS; k++) { const p = ((y * DS + j) * w + x * DS + k) * 4; r += buf[p]; gg += buf[p + 1]; b += buf[p + 2]; }
          const q = ((sh - 1 - y) * sw + x) * 3, d = DS * DS;
          out[q] = r / d; out[q + 1] = gg / d; out[q + 2] = b / d;
        }
        let s = ''; for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode.apply(null, out.subarray(i, i + 8192));
        const st = G.occlusion();
        G.setInput(o.input);
        if (o.look) G.look(o.look, 0);
        if (o.quick) G.quickTurn();
        G.step(1, 1 / 60, false);
        const c = window.__dbg.camera, cp = c.position, cq = c.quaternion;
        done({ cam: [cp.x, cp.y, cp.z, cq.x, cq.y, cq.z, cq.w], px: btoa(s), drawn: st.drawn, calls: st.calls, th: st.tilesHidden || 0, mh: st.meshesHidden || 0, byMesh: !!st.byMesh, pv: !!st.pvs, why: st.pvsWhy || '' });
      })), [fn(i), DS]);
      frames.push({ s: sname, i, cam: r.cam, px: Buffer.from(r.px, 'base64') });
      const e = seg[sname] || (seg[sname] = { frames: 0, drawn: 0, minDrawn: 1e9, calls: 0, hiding: 0, byMesh: 0, meshesHidden: 0, pvs: 0, why: {} });
      if (r.pv) e.pvs++; else if (r.why) e.why[r.why] = (e.why[r.why] || 0) + 1;
      e.frames++; e.drawn += r.drawn; e.minDrawn = Math.min(e.minDrawn, r.drawn); e.calls += r.calls; if (r.th || r.mh) e.hiding++; if (r.byMesh) e.byMesh++; e.meshesHidden += r.mh;
    }
    const e = seg[sname];
    e.drawn = Math.round(e.drawn / e.frames); e.calls = Math.round(e.calls / e.frames); e.meshesHidden = Math.round(e.meshesHidden / e.frames);
    console.log(`  ${sname}: ${JSON.stringify(e)}`);
    if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  const occ = name === 'on' ? await g(() => window.__game.occlusion()) : null;
  await page.close();
  return { frames, seg, occ, errors };
}

function same(a, b) { for (let i = 0; i < 7; i++) if (Math.abs(a.cam[i] - b.cam[i]) > 1e-3) return false; return true; }
function diff(a, b) {
  let sum = 0, big = 0;
  for (let i = 0; i < a.length; i += 3) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    sum += d; if (d > 24) big++;
  }
  return { mean: sum / (a.length / 3), big };
}
function png(file, ...imgs) {
  // side by side, through a PPM and sips
  const w = SW * imgs.length, buf = Buffer.alloc(w * SH * 3);
  imgs.forEach((im, k) => { for (let y = 0; y < SH; y++) im.copy(buf, (y * w + k * SW) * 3, y * SW * 3, (y + 1) * SW * 3); });
  const ppm = file.replace(/\.png$/, '.ppm');
  fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${w} ${SH}\n255\n`), buf]));
  execFileSync('sips', ['-s', 'format', 'png', ppm, '--out', file], { stdio: 'ignore' });
  fs.unlinkSync(ppm);
}

const res = {};
for (const r of RUNS) { console.log('körning ' + r); res[r] = await run(r); if (res[r].errors.length) console.log('  sidfel: ' + res[r].errors.slice(0, 3).join(' | ')); }
await browser.close();

const out = { tag: TAG, throttle: THROTTLE, seg: Object.fromEntries(RUNS.filter((r) => res[r]).map((r) => [r, res[r].seg])), occ: res.on ? res.on.occ : null, compare: {} };
for (const r of RUNS) if (res[r] && r !== 'on') console.log(`${r}: ${JSON.stringify(res[r].seg)}`);
const pairs = [['on', 'av'], ['av2', 'av']].filter(([a, b]) => res[a] && res[b]);
const per = {};
for (const [a, b] of pairs) {
  const A = res[a].frames, B = res[b].frames, by = {};
  per[a] = [];
  let worst = null;
  for (let k = 0; k < Math.min(A.length, B.length); k++) {
    const s = A[k].s;
    // the camera's collision uses a proxy built in time slices (camera/proxy.js): when it is done
    // depends on the clock, and a run can see the street from another place; only like frames count
    if (!same(A[k], B[k])) { const e = by[s] || (by[s] = { frames: 0, maxMean: 0, maxBig: 0, over100: 0 }); e.otherCamera = (e.otherCamera || 0) + 1; per[a].push(-1); continue; }
    const d = diff(A[k].px, B[k].px);
    if (process.env.DBG && d.big > 300 && !(by[s] && by[s].dbg)) { (by[s] = by[s] || { frames: 0, maxMean: 0, maxBig: 0, over100: 0 }).dbg = 1; console.log("  dbg", s, A[k].i, d.big, JSON.stringify(A[k].cam.map((v) => +v.toFixed(4))), JSON.stringify(B[k].cam.map((v) => +v.toFixed(4)))); png(path.join(OUT, `${TAG}_dbg_${s}_${A[k].i}.png`), A[k].px, B[k].px); }
    per[a].push(d.big);
    const e = by[s] || (by[s] = { frames: 0, maxMean: 0, maxBig: 0, over100: 0 });
    e.frames++; e.maxMean = Math.max(e.maxMean, +d.mean.toFixed(3)); e.maxBig = Math.max(e.maxBig, d.big); if (d.big > 100) e.over100++;
    if (!worst || d.big > worst.big) worst = { k, s, i: A[k].i, big: d.big, mean: +d.mean.toFixed(3) };
  }
  out.compare[a + '_' + b] = { by, worst };
  console.log(`${a} mot ${b}: ${JSON.stringify(by)}`);
  console.log(`  mest olika: ${JSON.stringify(worst)}`);
  if (worst) png(path.join(OUT, `${TAG}_${a}_${b}_${worst.s}_${worst.i}.png`), A[worst.k].px, B[worst.k].px);
}
// frame by frame: on against off beyond what the two off runs differ by at the same frame
if (per.on && per.av2) {
  const A = res.on.frames, n = Math.min(per.on.length, per.av2.length), over = [];
  let skipped = 0;
  for (let k = 0; k < n; k++) if (per.on[k] < 0 || per.av2[k] < 0) skipped++; else if (per.on[k] > per.av2[k] + 50) over.push({ k, s: A[k].s, i: A[k].i, on: per.on[k], av2: per.av2[k] });
  over.sort((x, y) => (y.on - y.av2) - (x.on - x.av2));
  out.beyondNoise = { frames: over.length, of: n - skipped, otherCamera: skipped, top: over.slice(0, 10) };
  console.log(`på mot av utöver bruset (fler än 50 bildpunkter över 24 mer än av2 mot av): ${over.length} av ${n - skipped} bildrutor med samma kamera (${skipped} med kameran på annan plats) ${JSON.stringify(over.slice(0, 5))}`);
  for (const o of over.slice(0, 3)) png(path.join(OUT, `${TAG}_brus_${o.s}_${o.i}.png`), A[o.k].px, res.av.frames[o.k].px, res.av2.frames[o.k].px);
}
fs.writeFileSync(path.join(OUT, `${TAG}.json`), JSON.stringify(out, null, 1));
