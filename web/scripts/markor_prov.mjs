// What the markers cost per frame, and which of them are in the picture (docs/kod.md "Sidouppdragens
// trianglar"). Not a test: it prints.
//   GRUPP=sidequests URL=http://127.0.0.1:5231 zsh scripts/slot.sh node scripts/markor_prov.mjs    (from web/)
//   GRUPP=sidequests: the side quests' group (the triangles over people with a task, sido/marker.js);
//   default 'beacons', the missions' beacons (beacons.js)
//   UPPDRAG=0 (the missions off, as fart.mjs measures; default on)  THROTTLE=4  N=24 (headings of a turn)
//   VY=stortorget,skeppsbron   BLOCK=90 (frames per timed block)  OMG=5 (blocks per side)
//   EXTRA='&markorgallring=0' the triangles drawn wherever she looks, as before 2026-12-14
// Per place: the draw calls of everything under the group over one turn (she is turned N times; the
// free look stops at 60 degrees), by pass (the scene's camera or another: the mirror, the shadow) and
// by owner, with how many of them had a vertex inside the camera's frustum; the number that weighs the
// water's mirror image (G.sceneCalls) and whether every triangle shown is 4 calls, drawn or counted as
// left out; then the frame's time with the group drawn and hidden, in alternating blocks drawn by hand
// (too noisy to carry a decision: fart.mjs is the measure).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5231';
const N = +(process.env.N || 24), THROTTLE = +(process.env.THROTTLE || 4);
const BLOCK = +(process.env.BLOCK || 90), OMG = +(process.env.OMG || 5);
const PLACES = [
  ['stortorget', -12.0, -3.2, 251.8],
  ['vasterlanggatan', -75, 13, 155],
  ['jarntorget', 128, 255, 300],
  ['skeppsbron', 295, -60, 80],
];
const ONLY = process.env.VY ? process.env.VY.split(',') : null;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const cdp = await page.context().newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&farjetid=40&titlar=0' + (process.env.UPPDRAG === '0' ? '&uppdrag=0' : '') + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
const settle = async () => { for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) return; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } };
await g(() => { window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });

await g((gn) => { window.__grupp = gn; }, process.env.GRUPP || 'beacons');
await g(() => {
  const D = window.__dbg, R = D.renderer, T = D.THREE, orig = R.renderBufferDirect;
  const fr = new T.Frustum(), m = new T.Matrix4(), v = new T.Vector3();
  const GN = window.__grupp; const B = () => (GN === 'beacons' ? D.beacons && D.beacons.group : (B.c || (B.c = D.scene.getObjectByName(GN))));
  const under = (o) => { for (let p = o; p; p = p.parent) if (p === B()) return true; return false; };
  const owner = (o) => { const path = []; for (let p = o.parent; p && p !== B(); p = p.parent) if (p.name) path.unshift(p.name.replace(/_\d+$/, '')); return path.join(' > ') + ' / ' + (o.isPoints ? 'points' : o.isInstancedMesh ? 'instanced' : 'mesh') + ':' + (o.material.name || o.material.type) + (o.frustumCulled ? '' : ' (utan gallring i bildrutan)'); };
  // any vertex (a live particle, an instance) inside the frustum
  const inView = (o, cam) => {
    m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(m);
    const pos = o.geometry.attributes.position, al = o.geometry.attributes.aAlpha;
    if (o.isInstancedMesh) { const im = new T.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); v.setFromMatrixPosition(im).applyMatrix4(o.matrixWorld); if (fr.containsPoint(v)) return true; } return false; }
    const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step) { if (al && !(al.getX(i) > 0)) continue; v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (fr.containsPoint(v)) return true; }
    return false;
  };
  R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const C = window.__calls;
    if (C && under(object)) {
      const pass = camera === D.camera ? 'scenen' : 'annat pass';
      if (pass === 'scenen' && /^quest_marker/.test(material.name || '')) window.__mk = (window.__mk || 0) + 1;
      const k = pass + ' | ' + owner(object);
      const e = C[k] || (C[k] = { calls: 0, seen: 0 });
      e.calls++;
      if (pass === 'scenen' && inView(object, camera)) e.seen++;
    }
    return orig.apply(this, arguments);
  };
});

const out = {};
for (const [name, x, z, h] of PLACES) {
  if (ONLY && !ONLY.includes(name)) continue;
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [x, z, h]);
  await g(() => window.__game.step(2));
  await settle();
  await g(() => window.__game.step(60));
  const r = await g(([N, x, z, h]) => { const C0 = window.__calls = {}; const dr = [], sc = [], mk = [], yaw = []; for (let i = 0; i < N; i++) { window.__calls = null; window.__game.teleport(x, z, (h + i * 360 / N) % 360); window.__game.step(4); window.__calls = C0; window.__mk = 0; window.__game.step(1); dr.push(window.__dbg.G.sceneDrawn); sc.push(window.__dbg.G.sceneCalls); let shown = 0; const S = window.__dbg.scene.getObjectByName('sidequests'); if (S) for (const o of S.children) if (o.name === 'quest_marker' && o.visible && S.visible) shown++; { const e = window.__dbg.camera.matrixWorld.elements; yaw.push(Math.round(Math.atan2(-e[8], -e[10]) * 57.3)); } mk.push([shown, window.__mk, window.__dbg.G.markersLeft || 0]); } const c = C0; window.__calls = null; return { c, dr, sc, mk, yaw, list: window.__dbg.beacons.state().map((b) => `${b.kind} (${b.x}, ${b.z})`), hero: [window.__dbg.hero.pos.x, window.__dbg.hero.pos.z] }; }, [N, x, z, h]);
  const rows = Object.entries(r.c).map(([k, e]) => [k, +(e.calls / N).toFixed(2), e.seen]).sort((a, b) => b[1] - a[1]);
  const tot = rows.reduce((s, [, c]) => s + c, 0);
  const scen = rows.filter(([k]) => k.startsWith('scenen')).reduce((s, [, c]) => s + c, 0);
  console.log(`\n${name}: markörerna ${tot.toFixed(1)} anrop per bildruta i medel över ett varv (${N} riktningar), ${scen.toFixed(1)} i scenens pass; scenen ritade ${(r.dr.reduce((a, b) => a + b, 0) / N).toFixed(1)}, talet som väger spegelbilden ${(r.sc.reduce((a, b) => a + b, 0) / N).toFixed(1)} (${Math.min(...r.sc)} till ${Math.max(...r.sc)})`);
  console.log(`  markörer: ${r.list.map((s) => { const m2 = s.match(/\((-?[\d.]+), (-?[\d.]+)\)/); return s + (m2 ? ` ${Math.round(Math.hypot(m2[1] - r.hero[0], m2[2] - r.hero[1]))} m` : ''); }).join('; ') || 'inga'}`);
  console.log(`  kamerans riktning per bildruta: ${r.yaw.join(' ')}`);
  // the weight of the mirror image: every marker shown is 4 calls, drawn or counted as left out
  { const bad = r.mk.filter(([n, d, l]) => d + l !== 4 * n).length; const m = (i) => (r.mk.reduce((a, b) => a + b[i], 0) / N).toFixed(1);
    console.log(`  sidouppdragens trianglar: ${m(0)} visade, ${m(1)} anrop ritade i scenens pass, ${m(2)} räknade som utelämnade; ritade + utelämnade = 4 per visad i ${N - bad} av ${N} bildrutor`); }
  for (const [k, c, seen] of rows) console.log(`  ${String(c).padStart(6)}  ${k}${k.startsWith('scenen') ? `  (i bild ${seen} av ${Math.round(c * N)} anrop)` : ''}`);
  // the cost: frames drawn by hand, the camera turning, the group shown and hidden in alternating blocks
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const t = await g(([BLOCK, OMG]) => {
    const GN = window.__grupp, G = GN === 'beacons' ? window.__dbg.beacons.group : window.__dbg.scene.getObjectByName(GN), on = [], off = [];
    const block = (vis) => { G.visible = vis; window.__game.step(3); const ts = []; for (let i = 0; i < BLOCK; i++) { window.__game.look(360 / BLOCK, 0); const t0 = performance.now(); window.__game.step(1); ts.push(performance.now() - t0); } return ts; };
    for (let i = 0; i < OMG; i++) { on.push(...block(true)); off.push(...block(false)); }
    G.visible = true;
    const med = (a) => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
    const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
    return { on: med(on), off: med(off), onMean: mean(on), offMean: mean(off) };
  }, [BLOCK, OMG]);
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(`  bildrutan strypt ${THROTTLE}x: ${t.on.toFixed(2)} ms p50 med markörerna, ${t.off.toFixed(2)} utan (skillnad ${(t.on - t.off).toFixed(2)}); medel ${t.onMean.toFixed(2)} och ${t.offMean.toFixed(2)} (skillnad ${(t.onMean - t.offMean).toFixed(2)})`);
  out[name] = { rows, t };
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
