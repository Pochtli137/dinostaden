// The director's and the break-ins' judges, headless (docs/regi.md).
// Needs a dev server: cd web && npx vite --host 127.0.0.1 --port 5203 --strictPort
//   node tests/regi.mjs [part ...]      parts: breakin perf game arrivals folk events city (default: all but city)
//   URL=http://127.0.0.1:5203/ OUT=<dir> node tests/regi.mjs perf
// Writes <OUT>/regi_<part>.json and contact sheets <OUT>/kontakt_<name>.png
// (frames in <OUT>/frames/<name>/). One heavy run at a time (Kim's rule).

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5203/';
const OUT = process.env.OUT || '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/drama/regissor';
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ['breakin', 'folk', 'perf', 'game', 'arrivals', 'events'];
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

// UNCAPPED=1: no vsync and no frame rate limit, so rAF intervals show the real cost instead of 16.7 ms
const uncapped = process.env.UNCAPPED === '1' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', ...uncapped] });

async function open(query, w = 1280, h = 720) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(BASE + 'tests/regi.html?w=' + w + '&h=' + h + '&' + query);
  await page.waitForFunction(() => window.__regi && window.__regi.ready, null, { timeout: 180000 });
  return page;
}
const ev = (page, fn, arg) => page.evaluate(fn, arg);

// frames: step k frames between shots, n shots; a contact sheet with PIL
async function film(page, name, n, k, before) {
  const dir = path.join(OUT, 'frames', name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const info = [];
  for (let i = 0; i < n; i++) {
    if (before) await before(i);
    if (i) await ev(page, (k) => window.__regi.step(k, 1 / 60), k);
    const s = await ev(page, () => { const s = window.__regi.state(); return { t: s.t, d: s.dinos.filter((d) => d.br || d.leader || d.boss || d.arrival).slice(-4).map((d) => d.type[0] + (d.br ? ':' + d.br.phase + (d.br.headIn !== undefined ? ' huvud ' + d.br.headIn : '') : ':' + d.state)).join(' '), ph: s.director && s.director.phase }; });
    await page.screenshot({ path: path.join(dir, String(i).padStart(3, '0') + '.png') });
    info.push(s);
  }
  fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify(info));
  sheet(name, dir, info);
  return info;
}
function sheet(name, dir, info) {
  const py = `
import sys, json, os
from PIL import Image, ImageDraw, ImageFont
d = sys.argv[1]; out = sys.argv[2]; info = json.load(open(os.path.join(d, 'info.json')))
fs = sorted(f for f in os.listdir(d) if f.endswith('.png'))
ims = [Image.open(os.path.join(d, f)).convert('RGB') for f in fs]
w, h = 480, 270; cols = 4 if len(ims) > 6 else min(3, len(ims)); rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w, rows * (h + 18)), (20, 20, 20)); D = ImageDraw.Draw(S)
try: F = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 12)
except Exception: F = None
for i, im in enumerate(ims):
  x, y = (i % cols) * w, (i // cols) * (h + 18)
  S.paste(im.resize((w, h)), (x, y + 18))
  s = info[i] if i < len(info) else {}
  D.text((x + 4, y + 2), f"{i}  t {s.get('t')}  {s.get('ph') or ''}  {s.get('d') or ''}"[:80], fill=(230, 230, 230), font=F)
S.save(out)
`;
  execFileSync('python3', ['-I', '-c', py, dir, path.join(OUT, 'kontakt_' + name + '.png')]);
}
const save = (part, data) => fs.writeFileSync(path.join(OUT, 'regi_' + part + '.json'), JSON.stringify(data, null, 1));

// ---------------------------------------------------------------- break-ins: Sol Art
async function partBreakin() {
  const page = await open('seed=3&start=0&folk=0&regi=1&debug=0');
  const its = await ev(page, () => window.__regi.interiors());
  const sol = its.find((i) => i.id === 'sol-art');
  const [mx, mz] = sol.mid, [ix, iz] = sol.inward;
  const along = [ix === 0 ? 1 : -iz, ix];   // perpendicular to inward
  await ev(page, () => { window.__regi.missions({ index: 0, noArrivals: true }); });
  // the camera across the street, looking at the door
  const camAt = (back, side, y) => ({ x: mx - ix * back + along[0] * side, y, z: mz - iz * back + along[1] * side, tx: mx + ix * 1.5, ty: 1.3, tz: mz + iz * 1.5 });

  // 1. triceratops: she has just run 4 m into the shop with it 10 m behind her on the street
  // (it saw her go in: lastSeen now, lastKnown where she is)
  const hunt = (id) => { const R = window.__regi; const d = R.dino(id); const h = R.dbg.hero.pos; d.state = 'chase'; d.lastSeen = R.state().t; d.lastKnown = { x: h.x, z: h.z }; d.heading = Math.atan2(h.x - d.pos.x, -(h.z - d.pos.z)); return id; };
  const street = [mx - ix * 3.2 - along[0] * 9, mz - iz * 3.2 - along[1] * 9];
  await ev(page, ([x, z, h]) => { window.__regi.teleport(x, z, h); window.__regi.immortal(true); }, [mx + ix * 4, mz + iz * 4, (sol.heading + 180) % 360]);
  await ev(page, () => window.__regi.step(30));
  const trike = await ev(page, ([x, z, f]) => { const id = window.__regi.spawn('trike', x, z); return eval(f)(id); }, [street[0], street[1], hunt.toString()]);
  await ev(page, () => window.__regi.cam({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 }));
  await ev(page, (c) => window.__regi.cam(c), camAt(3.3, 7.5, 3.4));
  const tInfo = [];
  let inside = false, rammed = null, patch = null;
  for (let i = 0; i < 40 * 4; i++) {
    await ev(page, () => window.__regi.step(15));
    const s = await ev(page, (id) => { const R = window.__regi; const d = R.dino(id); const it = R.dbg.level.interiorAt(d.pos.x, d.pos.z); return { t: R.state().t, phase: d.br ? d.br.phase : d.state, inside: it ? it.id : null, x: d.pos.x, z: d.pos.z, ev: R.events().filter((e) => e.name === 'nav_patched' || e.name === 'dino_breach' || e.name === 'hero_hit') }; }, trike);
    tInfo.push(s);
    for (const e of s.ev) { if (e.name === 'nav_patched') patch = e; if (e.name === 'dino_breach' && e.phase === 'rammed') rammed = s.t; }
    if (s.inside === 'sol-art') { inside = true; break; }
  }
  check('triceratopsen kommer in i Sol Art', inside, `rammade vid ${rammed} s, inne vid ${tInfo[tInfo.length - 1].t} s, nav ${patch ? JSON.stringify({ added: patch.added, inside: patch.inside, reached: patch.reached, connected: patch.connected, passIn: patch.passIn }) : 'ej patchat'}`);
  // film it again from the start for the frames
  await page.close();

  const p2 = await open('seed=3&start=0&folk=0&regi=1');
  await ev(p2, () => window.__regi.missions({ index: 0, noArrivals: true }));
  await ev(p2, ([x, z, h]) => { window.__regi.teleport(x, z, h); window.__regi.immortal(true); }, [mx + ix * 4, mz + iz * 4, (sol.heading + 180) % 360]);
  await ev(p2, () => window.__regi.step(30));
  const id2 = await ev(p2, ([x, z, f]) => { const id = window.__regi.spawn('trike', x, z); return eval(f)(id); }, [street[0], street[1], hunt.toString()]);
  await ev(p2, () => window.__regi.cutaway(false));
  await ev(p2, (c) => window.__regi.cam(c), camAt(3.0, 7.5, 3.0));
  // fast forward to the approach's end, then film windup, charge, impact, in
  for (let i = 0; i < 60; i++) { const ph = await ev(p2, (id) => { window.__regi.step(5); const d = window.__regi.dino(id); return d.br ? d.br.phase : d.state; }, id2); if (ph === 'windup') break; }
  await film(p2, 'trike_dorr', 16, 6);
  // inside view after: the camera in the shop looking out at the broken door
  await ev(p2, () => window.__regi.cutaway(true));
  await ev(p2, (c) => window.__regi.cam(c), { x: mx + ix * 4.2 + along[0] * 2.5, y: 2.5, z: mz + iz * 4.2 + along[1] * 2.5, tx: mx, ty: 1.2, tz: mz });
  await film(p2, 'trike_inne', 6, 20);
  const navAfter = await ev(p2, ([x, z]) => ({ door: window.__regi.navOk(x, z, 'trike') }), [mx + ix * 1.0, mz + iz * 1.0]);
  check('dörren är 2,6 m i navet (bit 8 i dörröppningen)', navAfter.door);
  await p2.close();

  // 2. T. rex: she stands 2.5 m in, visible; it breaks the facade and reaches
  const p3 = await open('seed=3&start=0&folk=0&regi=1');
  await ev(p3, () => window.__regi.missions({ index: 0, noArrivals: true }));
  await ev(p3, ([x, z, h]) => { window.__regi.teleport(x, z, h); window.__regi.immortal(true); }, [mx + ix * 2.6, mz + iz * 2.6, (sol.heading + 180) % 360]);
  await ev(p3, () => window.__regi.step(30));
  const rex = await ev(p3, ([x, z, f]) => { const id = window.__regi.spawn('trex', x, z); return eval(f)(id); }, [street[0] - along[0] * 3, street[1] - along[1] * 3, hunt.toString()]);
  await ev(p3, () => window.__regi.cutaway(false));
  await ev(p3, (c) => window.__regi.cam(c), camAt(3.0, 9, 4.2));
  let maxBody = -9, maxHead = -9, bites = 0, crumbled = null, everInside = false;
  for (let i = 0; i < 60; i++) { const ph = await ev(p3, (id) => { window.__regi.step(5); const d = window.__regi.dino(id); return d.br ? d.br.phase : d.state; }, rex); if (ph === 'smash') break; }
  const rinfo = await film(p3, 'trex_fasad', 16, 8);
  for (let i = 0; i < 40; i++) {
    const s = await ev(p3, (id) => { const R = window.__regi; R.step(10); const d = R.dino(id); const it = R.dbg.level.interiorAt(d.pos.x, d.pos.z); return { br: d.br ? { phase: d.br.phase, headIn: d.br.headIn, bodyIn: d.br.bodyIn } : null, inside: it ? it.id : null, ev: R.events().filter((e) => e.name === 'hero_hit' || (e.name === 'dino_breach')) }; }, rex);
    if (s.br && s.br.bodyIn !== undefined) { maxBody = Math.max(maxBody, s.br.bodyIn); maxHead = Math.max(maxHead, s.br.headIn); }
    if (s.inside) everInside = true;
    for (const e of s.ev) { if (e.name === 'hero_hit' && e.by === 'trex') bites++; if (e.phase === 'crumbled') crumbled = true; }
  }
  check('T. rex når in med huvudet', maxHead > 1.5, `huvudet som mest ${maxHead} m in, bett ${bites}`);
  check('T. rex går inte in (kroppen utanför dörrlinjen + 0,6 m, aldrig i rummet)', maxBody <= 0.65 && !everInside, `kroppen som mest ${maxBody} m in`);
  // 3. crouched on a hiding spot deeper in: no bite
  const spots = await ev(p3, () => (window.__regi.dbg.hide.byInterior.get(window.__regi.dbg.level.interiors.find((i) => i.id === 'sol-art')) || []).map((s) => ({ x: s.x, z: s.z })));
  let hidBites = null;
  if (spots.length) {
    const sp = spots.sort((a, b) => Math.hypot(b.x - mx, b.z - mz) - Math.hypot(a.x - mx, a.z - mz))[0];
    await ev(p3, ([x, z]) => { const R = window.__regi; R.teleport(x, z); R.crouch(true); R.events(); }, [sp.x, sp.z]);
    let n = 0;
    for (let i = 0; i < 30; i++) n += await ev(p3, () => { window.__regi.step(10); return window.__regi.events().filter((e) => e.name === 'hero_hit').length; });
    hidBites = n;
    check('hukad på gömstället biter T. rex inte', n === 0, `${n} bett på 5 s, gömstället ${Math.hypot(sp.x - mx, sp.z - mz).toFixed(1)} m från dörren`);
  }
  await ev(p3, () => window.__regi.cutaway(true));
  await ev(p3, (c) => window.__regi.cam(c), { x: mx + ix * 4.8 + along[0] * 2.5, y: 2.6, z: mz + iz * 4.8 + along[1] * 2.5, tx: mx, ty: 1.6, tz: mz });
  await ev(p3, () => { window.__regi.crouch(false); });
  await ev(p3, ([x, z]) => window.__regi.teleport(x, z), [mx + ix * 3.0, mz + iz * 3.0]);
  await film(p3, 'trex_inne', 8, 12);
  const errs = [...p3.errors];
  await p3.close();
  save('breakin', { trike: tInfo.slice(-5), patch, rex: { maxHead, maxBody, bites, hidBites, frames: rinfo }, errors: errs });
}

// ---------------------------------------------------------------- the crowd and shots
async function partFolk() {
  for (const ctrl of [false, true]) {
    const page = await open('seed=5&start=0&regi=0' + (ctrl ? '&skott=skrammer' : ''));
    await ev(page, () => window.__regi.step(240));
    // in the middle of the people on the street
    const at = await ev(page, () => { const s = window.__regi.state(); const ps = window.__regi.dbg.crowd.people.filter((p) => !p.inside); const p = ps[Math.floor(ps.length / 2)]; return [p.pos.x, p.pos.z]; });
    await ev(page, ([x, z]) => window.__regi.teleport(x + 1.5, z), at);
    await ev(page, () => window.__regi.step(30));
    const before = await ev(page, () => window.__regi.dbg.crowd.people.filter((p) => ['flee', 'startle', 'cower', 'hide'].includes(p.state)).length);
    let maxScared = 0;
    for (let i = 0; i < 20; i++) {
      const n = await ev(page, () => { window.__regi.shoot(); window.__regi.step(15); return window.__regi.dbg.crowd.people.filter((p) => ['flee', 'startle', 'cower', 'hide'].includes(p.state)).length; });
      maxScared = Math.max(maxScared, n);
    }
    const near = await ev(page, () => { const h = window.__regi.dbg.hero.pos; return window.__regi.dbg.crowd.people.filter((p) => Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < 25).length; });
    if (!ctrl) check('20 skott bland folket utan dinosaurie ger 0 rädda (utan heard.push)', maxScared - before <= 0, `rädda före ${before}, som mest ${maxScared}, ${near} personer inom 25 m`);
    else check('kontrollen: med heard.push som i dag blir folk rädda', maxScared - before > 0, `rädda före ${before}, som mest ${maxScared}`);
    await page.close();
  }
}

// ---------------------------------------------------------------- the cap: cost per dinosaur
async function partPerf() {
  const out = {};
  const city = process.env.PERF_CITY === '1';
  const PW = +(process.env.PERF_W || 1280), PH = +(process.env.PERF_H || 720);
  for (const mode of (process.env.PERF_MODES || 'bas,lod_cull').split(',')) {
    const q = (city ? 'stad=hela&' : '') + `seed=1&start=0&w=${PW}&h=${PH}` + (mode !== 'bas' ? '&lod=1' : '') + (mode === 'lod_cull' ? '&cull=1' : '');
    const page = await open(q, PW, PH);
    await ev(page, () => { window.__regi.missions({ index: 0, noArrivals: true }); window.__regi.immortal(true); });
    // Stortorget (the design's place for the measurement); the slice: where she starts
    if (city) { await ev(page, () => { window.__regi.teleport(3.5, 12, 0); window.__regi.run(); }); await page.waitForTimeout(12000); }
    await ev(page, () => window.__regi.step(60));
    await ev(page, () => window.__regi.fill('trex', 1, [15, 40]));
    const rows = [];
    let have = 0;
    for (const n of [0, 6, 12, 18, 24, 30, 40]) {
      if (n > have) { await ev(page, (k) => window.__regi.fill('raptor', k, [15, 40]), n - have); have = n; }
      await ev(page, () => window.__regi.step(120));
      const cpu = await ev(page, () => window.__regi.perf(300));
      const real = await ev(page, () => window.__regi.frames(300));
      rows.push({ n, alive: cpu.alive, visible: cpu.visible, ai: cpu.ai, mix: cpu.mix, dir: cpu.dir, crowd: cpu.crowd, render: cpu.render, gpu: cpu.gpu, cpu: cpu.cpu, calls: cpu.calls.mean, tris: Math.round(cpu.tris.mean), frame: real });
      console.log(mode, 'n', n, 'alive', cpu.alive, 'cpu p95', cpu.cpu.p95, 'ai', cpu.ai.p95, 'mix', cpu.mix.p95, 'render', cpu.render.p95, 'gpu(finish) p95', cpu.gpu.p95, 'calls', cpu.calls.mean, 'rAF p95', real.p95);
      // stop raptors from all dying: heal and keep immortal
      await ev(page, () => window.__regi.heal());
    }
    out[mode] = rows;
    await page.close();
  }
  save((city ? 'perf_city' : 'perf') + (uncapped.length ? '_uncapped' : '') + (PW !== 1280 ? '_' + PW : ''), out);
  // the cap as the design says: largest n with rAF p95 <= 18 ms and CPU p95 <= 8 ms, x 0.75, at least 8
  for (const [mode, rows] of Object.entries(out)) {
    const okN = rows.filter((r) => r.frame.p95 <= 18 && r.cpu.p95 <= 8).map((r) => r.n);
    const best = okN.length ? Math.max(...okN) : 0;
    console.log(mode, 'tak enligt designen:', Math.max(8, Math.floor(best * 0.75)), '(största n', best + ')');
  }
}

// ---------------------------------------------------------------- the game itself (index.html, main.js as it is)
async function partGame() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(BASE + '?seed=1&hjalte=tjej');
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const rows = [];
  let have = 0;
  for (const n of [0, 6, 12, 18]) {
    if (n > have) {
      await page.evaluate((k) => {
        const s = window.__game.state(); const out = [];
        for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2; out.push(window.__game.spawnDino('raptor', s.hero.x + Math.sin(a) * (8 + i), s.hero.z - Math.cos(a) * (8 + i))); }
        return out;
      }, n - have);
      have = n;
    }
    const r = await page.evaluate(async () => {
      // CPU per step (update + render submit), and real rAF intervals
      const cpu = [];
      for (let i = 0; i < 200; i++) { const a = performance.now(); window.__game.step(1); cpu.push(performance.now() - a); }
      window.__game.setInput(null);
      // back to the real loop
      const g = window.__dbg;
      return { cpu };
    });
    // the game stays in manual after step(); measure the rAF loop by stepping inside rAF
    const raf = await page.evaluate(async () => {
      const iv = []; let last = performance.now();
      await new Promise((res) => { const f = (now) => { iv.push(now - last); last = now; window.__game.step(1); if (iv.length > 300) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const a = iv.slice(2).sort((x, y) => x - y);
      return { p50: +a[Math.floor(a.length * 0.5)].toFixed(2), p95: +a[Math.floor(a.length * 0.95)].toFixed(2), max: +a[a.length - 1].toFixed(2) };
    });
    const st = await page.evaluate(() => window.__game.state());
    const c = r.cpu.slice(5).sort((x, y) => x - y);
    rows.push({ n, alive: st.dinos.filter((d) => !d.dead).length, cpu_p50: +c[Math.floor(c.length * 0.5)].toFixed(2), cpu_p95: +c[Math.floor(c.length * 0.95)].toFixed(2), raf: raf, calls: st.renderer.calls });
    console.log('spelet n', n, JSON.stringify(rows[rows.length - 1]));
  }
  save('game', rows);
  await page.close();
}

// ---------------------------------------------------------------- arrivals over 180 s
async function partArrivals(city = false) {
  const q = (city ? 'stad=hela&' : '') + 'seed=2&w=1280&h=720';
  const page = await open(q);
  await ev(page, () => { window.__regi.immortal(true); window.__regi.fight(true); });
  // a walk: the slice up and down Västerlånggatan into Kåkbrinken; the city round Stortorget and Köpmangatan
  const pts = city
    ? [[-80.5, 3], [3.5, 4.2], [60, -5], [130, -10], [80, -60], [3.5, 4.2], [-60, 40], [-80.5, 3]]
    : [[-80.5, 3], [-62, 36], [-45, 62], [-62, 36], [-80.5, 3]];
  await ev(page, (p) => window.__regi.auto(p, { loop: true }), pts);
  const steps = 180 * 30, chunk = 150;
  const t0 = Date.now();
  let maxNear = 0, maxAlive = 0;
  for (let i = 0; i < steps; i += chunk) {
    const s = await ev(page, (k) => { window.__regi.step(k, 1 / 30); const s = window.__regi.state(); return { near: s.director.near, alive: s.director.alive, t: s.t }; }, chunk);
    maxNear = Math.max(maxNear, s.near); maxAlive = Math.max(maxAlive, s.alive);
  }
  const st = await ev(page, () => { const s = window.__regi.state(); return { ...s, trace: window.__regi.trace() }; });
  const d = st.director;
  const arr = d.arrivals.filter((a) => a.t <= 180);
  const animals = arr.reduce((n, a) => n + a.n, 0);
  const pop = st.popins;
  const tag = city ? 'staden' : 'provsträckan';
  check(`${tag}: minst 6 ankomster på 180 s`, arr.length >= 6, `${arr.length} ankomster, ${animals} djur (${JSON.stringify(arr.reduce((m, a) => ((m[a.kind] = (m[a.kind] || 0) + 1), m), {}))}), hoppade över ${d.skipped}`);
  check(`${tag}: ingen ankomst i bild under sin första sekund`, pop.length === 0, pop.length ? JSON.stringify(pop) : `0 av ${animals}`);
  check(`${tag}: taket hålls (levande inom 120 m <= ${d.cap.near})`, d.maxNear <= d.cap.near, `som mest ${d.maxNear} (stickprov ${maxNear}), totalt som mest ${maxAlive}`);
  // the dead stay dead over Försök igen
  const dead = st.dinos.filter((x) => x.dead).map((x) => x.id);
  await ev(page, () => { window.__regi.reset('retry'); window.__regi.step(30, 1 / 30); });
  const after = await ev(page, () => window.__regi.state().dinos);
  const revived = dead.filter((id) => { const x = after.find((y) => y.id === id); return x && !x.dead; });
  check(`${tag}: inga döda återupplivas efter Försök igen`, revived.length === 0, `${dead.length} döda före, ${revived.length} levande efter`);
  save(city ? 'arrivals_city' : 'arrivals', { arrivals: d.arrivals, events: d.events, maxNear: d.maxNear, popins: pop, skipped: d.skipped, capWaits: d.capWaits, nudged: d.nudged, culled: d.culled, wall_s: (Date.now() - t0) / 1000, trace: st.trace, errors: page.errors });
  await page.close();
}

// ---------------------------------------------------------------- the drama events, filmed
async function partEvents() {
  const page = await open('seed=4&w=1280&h=720');
  await ev(page, () => { window.__regi.immortal(true); window.__regi.missions({ index: 4, tension: 3, noArrivals: true, trexAllowed: true }); });
  const film1 = async (name, setup, trig, n = 12, k = 20, camFn) => {
    await ev(page, setup);
    await ev(page, () => window.__regi.step(20));
    const ok = await ev(page, trig);
    if (camFn) await ev(page, camFn);
    const info = await film(page, name, n, k);
    check(`händelsen ${name} gick att utlösa och filma`, !!ok, info.map((x) => x.d).filter(Boolean).slice(-1)[0] || '');
    return ok;
  };
  // the slice's street points (trex_breach_street is filmed in the city: the slice's one
  // street has no T. rex cell out of sight 20 to 35 m ahead, see partEventsCity)
  const lookAt = () => { const R = window.__regi, h = R.dbg.hero.pos, ds = R.dbg.dinos.filter((d) => d.arrival && !d.dead); const d = ds[ds.length - 1]; if (!d) return; const dx = d.pos.x - h.x, dz = d.pos.z - h.z, L = Math.hypot(dx, dz) || 1; R.cam({ x: h.x - (dx / L) * 6, y: 6, z: h.z - (dz / L) * 6, tx: (h.x + d.pos.x) / 2, ty: 1, tz: (h.z + d.pos.z) / 2 }); };
  await film1('pack_run', () => { const R = window.__regi; for (const d of R.dbg.dinos.slice()) if (d.type === 'trex') R.dbg.director._remove(d, 'film'); R.teleport(-62, 36, 330); R.cam('high'); }, () => window.__regi.trigger('pack_run'), 12, 15, lookAt);
  // alley_scream is filmed in the city: the slice's alleys are closed off at the street (not walkable)
  await film1('scare', () => { const R = window.__regi; R.fill('raptor', 4, [6, 14]); R.cam('high'); }, () => window.__regi.trigger('scare', { r: 40, s: 6 }), 9, 20);
  await film1('herd', () => { window.__regi.teleport(-80.5, 3, 154.3); window.__regi.cam('high'); }, () => window.__regi.trigger('herd'), 9, 30);
  await film1('bells', () => { window.__regi.teleport(-80.5, 3, 154.3); }, () => window.__regi.trigger('bells'), 6, 120);
  // house_breakin by camping: inside Krans for 25 s under build (a new round, so the phase is build)
  await ev(page, () => { window.__regi.reset('new'); window.__regi.missions({ index: 4, tension: 3, noArrivals: false, trexAllowed: true }); });
  const its = await ev(page, () => window.__regi.interiors());
  const krans = its.find((i) => i.id === 'krans') || its[0];
  await ev(page, ([x, z, h]) => { const R = window.__regi; R.teleport(x, z, h); R.cam('high'); }, [krans.mid[0] + krans.inward[0] * 3, krans.mid[1] + krans.inward[1] * 3, krans.heading]);
  let camped = false;
  for (let i = 0; i < 40 && !camped; i++) camped = await ev(page, () => { window.__regi.step(60); return window.__regi.state().director.events.some((e) => e.name === 'house_breakin'); });
  check('house_breakin kommer när hon står i samma hus 25 s under build', camped, `huset ${krans.id}`);
  // wait for the animal at the door, then film from the street with the house not cut away
  for (let i = 0; i < 60; i++) { const ph = await ev(page, () => { window.__regi.step(30); const d = window.__regi.dbg.dinos.find((x) => x.br); return d ? d.br.phase : null; }); if (ph && ph !== 'approach') break; }
  await ev(page, ([mx, mz, ix, iz]) => {
    const R = window.__regi; R.cutaway(false);
    const al = [-iz, ix];
    for (const [b, sd] of [[3, 7], [3, -7], [4, 6], [4, -6], [2.5, 9], [2.5, -9], [3.5, 4], [3.5, -4]]) {
      const x = mx - ix * b + al[0] * sd, z = mz - iz * b + al[1] * sd;
      if (R.navOk(x, z, 'hero')) { R.cam({ x, y: 3.2, z, tx: mx, ty: 1.3, tz: mz }); return; }
    }
  }, [krans.mid[0], krans.mid[1], krans.inward[0], krans.inward[1]]);
  await film(page, 'house_breakin', 12, 15);
  const st = await ev(page, () => window.__regi.state().director.events);
  save('events', { events: st, errors: page.errors });
  await page.close();
}

// the city: the T. rex through a facade at a corner, near Stortorget
async function partEventsCity() {
  const page = await open('stad=hela&seed=6&w=1280&h=720');
  await ev(page, () => { window.__regi.immortal(true); window.__regi.missions({ index: 4, tension: 3, noArrivals: true, trexAllowed: true }); });
  // where on the T. rex's streets within 150 m of Stortorget can it happen? (the nav and the walls
  // are all in memory, so no streaming is needed to ask), then film the first such place
  const probe = await ev(page, () => {
    const R = window.__regi, D = R.dbg.director, nav = R.dbg.level.nav, out = [];
    let tries = 0;
    for (let i = 0; i < 400 && out.length < 6; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 150;
      const x = 3.5 + Math.sin(a) * r, z = 4.2 - Math.cos(a) * r;
      if (!nav.ok(x, z, 4)) continue;
      tries++;
      const h = Math.random() * 360;
      R.teleport(x, z, h); R.step(2);
      if (R.trigger('trex_breach_street')) { out.push([+x.toFixed(1), +z.toFixed(1), +h.toFixed(0)]); for (const d of R.dbg.dinos.slice()) if (d.type === 'trex') D._remove(d, 'probe'); }
    }
    return { tries, out };
  });
  check('trex_breach_street går att utlösa på T. rex gator i staden', probe.out.length > 0, `${probe.out.length} av ${probe.tries} prövade lägen gav en plats`);
  let ok = false, where = null;
  for (const [x, z, h] of probe.out) {
    await ev(page, ([x, z, h]) => { window.__regi.teleport(x, z, h); window.__regi.cam('high'); window.__regi.run(); }, [x, z, h]);
    await page.waitForTimeout(6000);
    for (let k = 0; k < 8 && !ok; k++) ok = await ev(page, () => { window.__regi.step(2); return window.__regi.trigger('trex_breach_street'); });
    if (ok) { where = [x, z, h]; break; }
  }
  check('trex_breach_street i staden, filmad', ok, where ? 'från ' + where.join(', ') : 'ingen plats');
  if (ok) {
    // a camera behind her that looks at the hole
    await ev(page, () => {
      const R = window.__regi, h = R.dbg.hero.pos, o = R.dbg.fx.holes[R.dbg.fx.holes.length - 1].position;
      const dx = o.x - h.x, dz = o.z - h.z, L = Math.hypot(dx, dz) || 1;
      R.cam({ x: h.x - (dx / L) * 7, y: 4.5, z: h.z - (dz / L) * 7, tx: o.x, ty: 2.5, tz: o.z });
    });
    const info = await film(page, 'trex_breach_street', 16, 18);
    // and from the side, after: the hole and the stones
    const s = await ev(page, () => window.__regi.state().dinos.filter((d) => d.type === 'trex').slice(-1)[0]);
    await film(page, 'trex_breach_street_efter', 4, 30);
  }
  // the scream from an alley 30 to 60 m away, around Stortorget and Köpmangatan
  let aok = false;
  for (const [x, z, h] of [[3.5, 10, 90], [40, -10, 90], [60, -5, 270], [-20, 30, 180], [20, 60, 0], [90, 20, 90]]) {
    await ev(page, ([x, z, h]) => { const R = window.__regi; R.teleport(x, z, h); R.step(5); }, [x, z, h]);
    aok = await ev(page, () => window.__regi.trigger('alley_scream'));
    if (aok) {
      await ev(page, () => window.__regi.run());
      await page.waitForTimeout(5000);
      await ev(page, () => { const R = window.__regi, h = R.dbg.hero.pos, D = R.dbg.director; const a = D.arrivals[D.arrivals.length - 1]; const p = D.alleyPerson && D.events[D.events.length - 1].name === 'alley_scream' && (!a || a.kind !== 'alley') ? D.alleyPerson.pos : a ? { x: a.x, z: a.z } : h; const dx = p.x - h.x, dz = p.z - h.z, L = Math.hypot(dx, dz) || 1; R.cam({ x: h.x - (dx / L) * 6, y: 7, z: h.z - (dz / L) * 6, tx: p.x, ty: 1, tz: p.z }); });
      await film(page, 'alley_scream', 8, 20);
      break;
    }
  }
  check('alley_scream i staden', aok);
  save('events_city', { ok, where, probe, aok, errors: page.errors });
  await page.close();
}

for (const p of parts) {
  console.log('---', p);
  try {
    if (p === 'breakin') await partBreakin();
    else if (p === 'folk') await partFolk();
    else if (p === 'perf') await partPerf();
    else if (p === 'game') await partGame();
    else if (p === 'arrivals') await partArrivals(false);
    else if (p === 'city') await partArrivals(true);
    else if (p === 'events') await partEvents();
    else if (p === 'eventscity') await partEventsCity();
  } catch (e) { check('delen ' + p + ' kördes', false, e.message.split('\n')[0]); }
}
fs.writeFileSync(path.join(OUT, 'regi_result_' + parts.join('_') + '.json'), JSON.stringify(results, null, 1));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} av ${results.length}`);
process.exit(failed ? 1 : 0);
