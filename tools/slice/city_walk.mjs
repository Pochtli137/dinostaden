// Walks the hero's route over the whole island (tools/slice/city_route.json) in web/tests/level.html?stad=hela,
// in real time, and measures what the streaming costs per frame (docs/stan-stromning.md).
//   node tools/slice/city_walk.mjs [speed m/s = 5] [out dir]      (server: cd web && npx vite --host 127.0.0.1 --port 5192)
//   env URL=http://127.0.0.1:5192  KAMERA=re4|spel  W=1280 H=720
// Per frame: the gap between frames (requestAnimationFrame), the CPU time of level.update + render, and the nav work a
// game frame does on the island's walls: collide for the hero, five sight lines, three camera rays, and every 0.3 s a
// raptor distance field. Every 100 m a frame is kept as a JPEG for a contact sheet.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.URL || 'http://127.0.0.1:5192';
const speed = +(process.argv[2] || 5);
const out = process.argv[3] || '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/stan/stad/walk';
fs.mkdirSync(out, { recursive: true });
const route = JSON.parse(fs.readFileSync(path.join(here, 'city_route.json'), 'utf8'));

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--disable-gpu-vsync=false'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await page.goto(`${BASE}/tests/level.html?stad=hela&plats=vasterlanggatan${process.env.KAMERA ? '&kamera=' + process.env.KAMERA : ''}`);
await page.waitForFunction(() => window.__level && window.__level.ready, null, { timeout: 180000 });
const res = await page.evaluate(async ({ pts, speed }) => {
  const C = window.__city, L = C.level, nav = L.nav;
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
  const at = (s) => {
    let i = 0;
    while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; }
    const t = Math.min(1, s / (seg[i] || 1));
    const a = pts[i], b = pts[i + 1];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI];
  };
  const frames = [];
  const shots = [];
  let s = 0, last = performance.now(), nextShot = 0, fieldT = 0, hd = null;
  const p = { x: 0, z: 0 };
  while (s < total) {
    await new Promise((r) => requestAnimationFrame(r));
    const now = performance.now();
    const gap = now - last;
    last = now;
    const dt = Math.min(gap / 1000, 0.1);
    s += speed * dt;
    const [x, z, h] = at(s);
    hd = hd === null ? h : hd + ((((h - hd) % 360) + 540) % 360 - 180) * Math.min(1, dt * 4);   // turn smoothly
    const a = performance.now();
    C.setPose(x, z, hd);
    // the nav work of a game frame
    const n0 = performance.now();
    p.x = x; p.z = z;
    nav.collide(p, 0.35);
    for (let k = 0; k < 5; k++) { const an = k * 1.3 + s * 0.01; nav.los(x, z, x + Math.sin(an) * 25, z + Math.cos(an) * 25); }
    for (let k = -1; k <= 1; k++) { const an = (hd + 180 + k * 20) * Math.PI / 180; nav.ray(x, z, Math.sin(an), -Math.cos(an), 7); }
    let fieldMs = 0;
    if (now - fieldT > 300) {
      fieldT = now;
      const f0 = performance.now();
      const k = nav.index(x, z);
      nav.field(2, nav.okIdx(k, 2) ? k : nav.nearestOk(x, z, 2, 30));
      fieldMs = performance.now() - f0;
    }
    const navMs = performance.now() - n0;
    L.update(dt);
    C.render();
    const cpu = performance.now() - a;
    frames.push({ s: Math.round(s), gap: +gap.toFixed(2), cpu: +cpu.toFixed(2), navMs: +navMs.toFixed(3), fieldMs: +fieldMs.toFixed(2),
      loading: L.tiles.filter((t) => t.state === 'loading').length, shown: L.tiles.filter((t) => t.state === 'shown').length,
      calls: C.renderer.info.render.calls, tris: C.renderer.info.render.triangles, gen: nav.gen });
    if (s >= nextShot) { nextShot += 100; shots.push({ s: Math.round(s), x: Math.round(x), z: Math.round(z), img: C.renderer.domElement.toDataURL('image/jpeg', 0.7) }); }
  }
  const q = (arr, p) => { const a = [...arr].sort((u, v) => u - v); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
  const g = frames.map((f) => f.gap).slice(5), c = frames.map((f) => f.cpu), n = frames.map((f) => f.navMs), fm = frames.filter((f) => f.fieldMs > 0).map((f) => f.fieldMs);
  return {
    metres: Math.round(total), frames: frames.length, seconds: +(frames.reduce((a, f) => a + f.gap, 0) / 1000).toFixed(1),
    gap: { p50: q(g, 0.5), p95: q(g, 0.95), p99: q(g, 0.99), max: Math.max(...g), over33: g.filter((v) => v > 33.4).length, over50: g.filter((v) => v > 50).length },
    cpu: { p50: q(c, 0.5), p95: q(c, 0.95), p99: q(c, 0.99), max: Math.max(...c) },
    nav: { p50: q(n, 0.5), p95: q(n, 0.95), max: Math.max(...n) }, field: { n: fm.length, p50: q(fm, 0.5), p95: q(fm, 0.95), max: Math.max(...fm) },
    calls: { p50: q(frames.map((f) => f.calls), 0.5), max: Math.max(...frames.map((f) => f.calls)) },
    tris: { p50: q(frames.map((f) => f.tris), 0.5), max: Math.max(...frames.map((f) => f.tris)) },
    stats: { loads: L.stats.loads, drops: L.stats.drops, mb: +(L.stats.bytes / 1e6).toFixed(1), loadMs: { p50: q(L.stats.loadMs, 0.5), max: Math.max(...L.stats.loadMs) },
      revealMs: { p50: q(L.stats.revealMs, 0.5), p95: q(L.stats.revealMs, 0.95), max: Math.max(...L.stats.revealMs) } },
    navGen: nav.gen, gpuMem: { textures: C.renderer.info.memory.textures, geometries: C.renderer.info.memory.geometries },
    worst: [...frames].sort((u, v) => v.gap - u.gap).slice(0, 8), shots,
  };
}, { pts: route.points, speed });
for (const sh of res.shots) fs.writeFileSync(path.join(out, `walk_${String(sh.s).padStart(4, '0')}.jpg`), Buffer.from(sh.img.split(',')[1], 'base64'));
const shots = res.shots.map(({ img, ...r }) => r);
delete res.shots;
console.log(JSON.stringify({ ...res, shots }, null, 1));
console.log('errors', errs.slice(0, 8));
await browser.close();
