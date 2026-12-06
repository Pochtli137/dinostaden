// The water from fixed places, day and evening, and what it costs per frame
// (Kim 2026-11-22 "gör så att vattnet ser ut som vatten"). Not a test: pictures for
// an agent to look at and the render time with the water drawn and hidden.
//   scripts/slot.sh node scripts/vatten_bilder.mjs            (from web/, testserver up)
//   URL=http://127.0.0.1:5192  TAG=fore  W=1280 H=720  DPR=1  EXTRA='&foo=1'  VY=skeppsbron,farjan
// Out: blender/cache/vatten/<TAG>_<place>_<dag|kvall>.png and <TAG>_tider.json.
// The time: N frames rendered by hand (__game.step(1, 0)) each closed with
// gl.finish(), so CPU and GPU are both in it; water on and off alternated in
// blocks, the median of each. The water is every object named water*
// (city.js, ferry.js, water.js) and its reflection pass (window.__water).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/vatten');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5192';
const TAG = process.env.TAG || 'nu';
const W = +(process.env.W || 1280), H = +(process.env.H || 720), DPR = +(process.env.DPR || 1);
const ONLY = process.env.VY ? process.env.VY.split(',') : null;
const want = (n) => !ONLY || ONLY.includes(n);
const BENCH = process.env.BENCH !== '0';

// [name, x, z near the quay, turn from facing straight out (deg), look up (deg)]
const GAMLA = [
  ['skeppsbron', 318, -60, 0, -4],       // Skeppsbron mot Skeppsholmen och af Chapman
  ['slussen', 230, 400, -30, -4],         // Skeppsbrons södra ände, Saltsjön mot Stadsgården
  ['strommen', 75, -315, 0, -4],        // Slottskajen mellan Norrbro och Strömbron, mot Strömmen
  ['kajkant', 318, -60, 20, -32, 1.2],    // ned mot vattnet vid Skeppsbrons kant: skum och små vågor mot kajen
  ['brygga', 294, 212, 35, -10, 3],       // Djurgårdsfärjan vid bryggan på Skeppsbron: vattnet mot skrovet
];
const SKEPPS = [
  ['skeppsholmen', 610, 150, 50, -4],      // Skeppsholmens södra strand mot Saltsjön och Gamla stan
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (process.env.LOGS && m.type() === 'log') console.log('log:', m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&farjetid=40&titlar=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const g = (fn, arg) => page.evaluate(fn, arg);
const step = async (s, dt = 1 / 60) => { const n = Math.round(s / dt); for (let i = 0; i < n; i += 30) await g(([k, d]) => { window.__game.step(k, d); }, [Math.min(30, n - i), dt]); };
const settle = async (maxS = 30) => {
  for (let i = 0; i < maxS * 4; i++) {
    if (await g(() => window.__game.ready(60))) return true;
    await page.waitForTimeout(250);
    await g(() => window.__game.step(1));
  }
  return false;
};
const hush = () => g(() => { const D = window.__dbg; const zones = D.level.data.spawn.dino_zones || []; zones.forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
await hush();
const shot = async (name) => { await g(() => window.__game.step(1, 0)); await page.screenshot({ path: path.join(OUT, `${TAG}_${name}.png`) }); };
// ms per frame with the water on and off (blocks of 25, alternated 8 times)
async function bench(name) {
  if (!BENCH) return null;
  const r = await g(() => {
    const D = window.__dbg, gl = D.renderer.getContext();
    const waters = []; D.scene.traverse((o) => { if (/^(water|ferry_water)/.test(o.name || '')) waters.push(o); });
    const vis = waters.map((o) => o.visible);
    const px = new Uint8Array(4);
    const rms = [];
    const run = (n) => { const t = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); window.__game.step(1, 0); gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - t0); if (window.__water && window.__water.enabled) rms.push(window.__water.stats.reflectMs); } return t; };
    const set = (on) => { waters.forEach((o, i) => { o.visible = on ? vis[i] : false; }); if (window.__water) window.__water.enabled = on; };
    run(10);
    const on = [], off = [];
    const med = (a) => { const b = a.slice().sort((x, y) => x - y); return +b[Math.floor(b.length / 2)].toFixed(2); };
    // other work on the Mac's GPU comes in bursts: the median of each block of
    // 20, and of those the lower quartile (the quiet blocks), on and off in turn
    const bOn = [], bOff = [];
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    for (let k = 0; k < 12; k++) { set(true); const a = run(20); on.push(...a); bOn.push(mean(a)); set(false); const b = run(20); off.push(...b); bOff.push(mean(b)); }
    set(true);
    const q1 = (a) => { const b = a.slice().sort((x, y) => x - y); return +b[Math.floor(b.length / 4)].toFixed(2); };
    const W = window.__water;
    return { on: q1(bOn), off: q1(bOff), onMed: med(on), offMed: med(off), waters: waters.length, calls: D.renderer.info.render.calls, reflCpu: rms.length ? med(rms) : null, reflCalls: W ? W.stats.reflectCalls : null, reflOn: W ? +W.uniforms.uReflOn.value.toFixed(2) : null, sceneCalls: D.G.sceneCalls };
  });
  r.delta = +(r.on - r.off).toFixed(2);
  // the mirror image's own GPU time, in real frames (timer queries answer between frames)
  await g(() => { if (window.__water) { window.__water.timing = true; window.__water._gpu = []; } window.__game.realtime(); });
  await page.waitForTimeout(2500);
  r.reflGpu = await g(() => { const W = window.__water; if (!W) return null; W.timing = false; window.__game.step(1, 0); return W.stats.gpuMs != null ? +W.stats.gpuMs.toFixed(2) : null; });
  console.log(`${name}: ${r.on} ms med vattnet, ${r.off} ms utan, skillnad ${r.delta} ms (medianerna ${r.onMed} och ${r.offMed}); spegeln: CPU ${r.reflCpu} ms, GPU ${r.reflGpu} ms, ${r.reflCalls} anrop mot scenens ${r.sceneCalls})`);
  return r;
}
const times = {};
async function both(name, prep) {
  for (const [kind, k] of [['dag', 0], ['kvall', 0.75]]) {
    await g((k) => window.__game.setDusk(k, 0), k);
    if (prep) await prep(kind);
    await step(k > 0 ? 25 : 1);   // the lanterns light one by one over 20 s
    await shot(`${name}_${kind}`);
    if (kind === 'dag') times[name] = await bench(name);
  }
  await g(() => window.__game.setDusk(0, 0));
}
// Near (x, z): the quay edge's nearest point, her BACK m in from it, facing out
// over the water turned by `turn` degrees.
async function view([name, x, z, turn, up, back = 3]) {
  if (!want(name)) return;
  const at = await g(([x, z, turn, back]) => {
    const L = window.__dbg.level, d = L.data;
    let best = null;
    d.boundary.forEach((s, i) => {
      if (d.boundary_names[i] !== 'kajkanten') return;
      const ax = s[0], az = s[1], vx = s[2] - ax, vz = s[3] - az, l2 = vx * vx + vz * vz || 1;
      const u = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
      const px = ax + vx * u, pz = az + vz * u, dd = Math.hypot(x - px, z - pz);
      if (!best || dd < best.d) { const l = Math.sqrt(l2); best = { d: dd, px, pz, nx: -vz / l, nz: vx / l }; }
    });
    if (!best) return null;
    // the normal out over the water: the side she cannot walk
    const pip = (ring, px, pz) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) c = !c; } return c; };
    const ok = (px, pz) => d.walkable.some((r) => pip(r, px, pz));
    if (ok(best.px + best.nx * 2, best.pz + best.nz * 2) && !ok(best.px - best.nx * 2, best.pz - best.nz * 2)) { best.nx = -best.nx; best.nz = -best.nz; }
    const hx = best.px - best.nx * back, hz = best.pz - best.nz * back;
    const hd = ((Math.atan2(best.nx, -best.nz) * 180 / Math.PI + turn) % 360 + 360) % 360;
    window.__game.setInput(null); window.__game.teleport(hx, hz, hd); window.__game.step(2);
    return [+hx.toFixed(1), +hz.toFixed(1), +hd.toFixed(1)];
  }, [x, z, turn, back]);
  console.log(name, 'vid', JSON.stringify(at));
  await settle();
  await g((up) => { window.__game.look(0, up); window.__game.step(30); }, up);
  await both(name, null);
}
try {
  await settle();
  // a street with no water in sight (the mirror image should not be drawn there)
  if (want('stortorget')) {
    await g(() => { window.__game.teleport(-12.0, -3.2, 251.8); window.__game.step(2); });
    await settle();
    await g(() => window.__game.step(30));
    await shot('stortorget_dag');
    times.stortorget = await bench('stortorget');
    if (BENCH) console.log('  spegeln:', JSON.stringify(await g(() => window.__water && window.__water.state())));
  }
  for (const v of GAMLA) await view(v);
  // the quiet at the quay in Båten (harbour.js), begun by hand on the mission's quay
  if (want('baten')) {
    const ok = await g(() => {
      const M = window.__dbg.missions;
      if (!M || !M.harbour || !M.P) return false;
      // 30 m along the quay from the ferry's gangway (standing at it would board her)
      const q = M.P.quay, h = q.heading * Math.PI / 180, ax = Math.sin(h), az = -Math.cos(h);
      window.__game.teleport(q.x - q.nx * 1.2 - ax * 30, q.z - q.nz * 1.2 - az * 30, ((Math.atan2(q.nx, -q.nz) * 180 / Math.PI) + 360) % 360);
      window.__game.step(2);
      return true;
    });
    if (ok) {
      await settle();
      // Båten's evening (missions.js 0.75), the ferry away from the pier as in the mission
      await g(() => { const M = window.__dbg.missions; window.__game.setDusk(0.75, 0); M.harbour.begin({ quay: M.P.quay, party: [], boat: null }); });
      await step(18);
      await shot('baten_kvall');
      times.baten = await bench('baten');
      await g(() => { const hb = window.__dbg.missions.harbour; hb.reset(); hb.setPhase('play'); });
    } else console.log('baten: inga uppdrag, hoppar över');
  }
  // from the ferry out on the water, then Skeppsholmen's shore
  if (want('farjan') || want('skeppsholmen')) {
    await g(() => window.__game.setDusk(0, 0));
    console.log('färjan', await g(() => window.__game.ferry('skeppsholmen')));
    let shotDone = !want('farjan');
    for (let i = 0; i < 400; i++) {
      await step(0.25);
      const r = await g(() => window.__game.region());
      const f = r.ferry || {};
      if (!shotDone && f.L && f.s > f.L * 0.3) {
        await g(() => { window.__game.look(70, -4); window.__game.step(20, 1 / 60); });
        await shot('farjan_dag');
        await g(() => window.__game.setDusk(0.75, 0));
        await g(() => window.__game.step(1, 0));
        await shot('farjan_kvall');
        await g(() => window.__game.setDusk(0, 0));
        // astern: the wake
        await g(() => { window.__game.look(110, -28); window.__game.step(20, 1 / 60); });
        await shot('farjan_kolvatten_dag');
        times.farjan = await bench('farjan');   // last: its real frames sail on
        shotDone = true;
      }
      if (r.id === 'skeppsholmen' && r.phase === 'play') { console.log('i land', JSON.stringify(r.stats)); break; }
    }
    await settle();
    await hush().catch(() => {});
    for (const v of SKEPPS) await view(v);
  }
} catch (e) { console.log('fel i körningen', e.stack || e); }
const tf = path.join(OUT, `${TAG}_tider.json`);
const prev = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')) : {};
fs.writeFileSync(tf, JSON.stringify({ W, H, DPR, times: { ...(prev.times || {}), ...times } }, null, 1));
console.log('sidfel', JSON.stringify(errors.slice(0, 10)));
await browser.close();
