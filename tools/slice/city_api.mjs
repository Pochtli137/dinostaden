// Checks of the city level's API in the browser (web/tests/level.html?stad=hela): the bucketed walls against brute
// force, the timings per call, interiors, spawns and the sound's wall query (docs/stan-stromning.md).
//   node tools/slice/city_api.mjs        (server: cd web && npx vite --host 127.0.0.1 --port 5192)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5192';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE}/tests/level.html?stad=hela&plats=vasterlanggatan&w=640&h=360`);
await page.waitForFunction(() => window.__city && window.__city.level, null, { timeout: 180000 });
const r = await page.evaluate(async () => {
  const { segX } = await import('/src/nav.js');
  const L = window.__city.level, nav = L.nav, D = L.data;
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const b = D.bounds;
  const pt = () => [b.min[0] + rnd() * (b.max[0] - b.min[0]), b.min[1] + rnd() * (b.max[1] - b.min[1])];
  const out = { walls: nav.walls.length, boundary: nav.boundary.length, buckets: nav.bw * nav.bh, bucketEntries: nav.bIdx.length };
  // los and ray against brute force over every wall
  let losBad = 0, rayBad = 0, n = 3000;
  for (let i = 0; i < n; i++) {
    const [ax, az] = pt(); const an = rnd() * 6.283, d = 2 + rnd() * 60;
    const bx = ax + Math.sin(an) * d, bz = az + Math.cos(an) * d;
    let brute = true, bt = null;
    for (const w of nav.walls) { const t = segX(ax, az, bx, bz, w[0], w[1], w[2], w[3]); if (t !== null) { brute = false; if (bt === null || t < bt) bt = t; } }
    if (brute !== nav.los(ax, az, bx, bz)) losBad++;
    const h = nav.ray(ax, az, Math.sin(an), Math.cos(an), d);
    if ((h === null) !== (bt === null) || (h && Math.abs(h.t - bt * d) > 1e-6)) rayBad++;
  }
  out.los_mismatch = `${losBad} of ${n}`; out.ray_mismatch = `${rayBad} of ${n}`;
  // collide against brute force: same push from 2000 points near walls
  let colBad = 0;
  for (let i = 0; i < 2000; i++) {
    const w = nav.solid[Math.floor(rnd() * nav.solid.length)], t = rnd();
    const p = { x: w[0] + (w[2] - w[0]) * t + (rnd() - 0.5), z: w[1] + (w[3] - w[1]) * t + (rnd() - 0.5) };
    const q = { ...p };
    nav.collide(p, 0.5);
    // brute force: the same three passes over every segment
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const s of nav.solid) {
        const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1e-9;
        let tt = ((q.x - s[0]) * ex + (q.z - s[1]) * ez) / l2; tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
        const cx = s[0] + ex * tt, cz = s[1] + ez * tt, dx = q.x - cx, dz = q.z - cz, dd = Math.hypot(dx, dz);
        if (dd < 0.5 && dd > 1e-6) { q.x = cx + dx / dd * 0.5; q.z = cz + dz / dd * 0.5; moved = true; }
      }
      if (!moved) break;
    }
    if (Math.hypot(p.x - q.x, p.z - q.z) > 0.02) colBad++;
  }
  out.collide_differs_over_2cm = `${colBad} of 2000`;
  // timings
  const time = (f, k) => { const a = performance.now(); for (let i = 0; i < k; i++) f(i); return +((performance.now() - a) / k * 1000).toFixed(2); };
  const hx = D.spawn.hero.pos[0], hz = D.spawn.hero.pos[1];
  out.us_collide = time(() => { const p = { x: hx + rnd() * 4, z: hz + rnd() * 4 }; nav.collide(p, 0.35); }, 20000);
  out.us_los_30m = time(() => { const an = rnd() * 6.28; nav.los(hx, hz, hx + Math.sin(an) * 30, hz + Math.cos(an) * 30); }, 20000);
  out.us_ray_7m = time(() => { const an = rnd() * 6.28; nav.ray(hx, hz, Math.sin(an), Math.cos(an), 7); }, 20000);
  out.us_los_bruteforce_30m = time(() => { const an = rnd() * 6.28, bx = hx + Math.sin(an) * 30, bz = hz + Math.cos(an) * 30; for (const w of nav.walls) if (segX(hx, hz, bx, bz, w[0], w[1], w[2], w[3]) !== null) break; }, 2000);
  const k = nav.index(hx, hz);
  out.ms_field = {};
  for (const bit of [1, 2, 8, 4]) { const s = nav.okIdx(k, bit) ? k : nav.nearestOk(hx, hz, bit, 30); const a = performance.now(); const f = nav.field(bit, s); out.ms_field[bit] = +(performance.now() - a).toFixed(1); }
  let a = performance.now(); nav.recentre(hx + 300, hz, true); out.ms_recentre = +(performance.now() - a).toFixed(2);
  a = performance.now(); const c = nav.comp[1]; out.ms_comp_hero_bit = +(performance.now() - a).toFixed(1);
  nav.recentre(hx, hz, true);
  out.window = { w: nav.w, h: nav.h, x0: nav.x0, z0: nav.z0, gen: nav.gen };
  // interiors: a point 1.5 m inside each door
  let inOk = 0;
  for (const it of L.interiors) { const [p, q] = it.door; const x = (p[0] + q[0]) / 2 + it.inward[0] * 1.5, z = (p[1] + q[1]) / 2 + it.inward[1] * 1.5; const f = L.interiorAt(x, z); if (f && f.id === it.id) inOk++; }
  out.interiorAt = `${inOk} of ${L.interiors.length}`;
  out.us_interiorAt = time(() => L.interiorAt(hx + rnd() * 50, hz + rnd() * 50), 20000);
  out.streetWallsNear_60m = L.streetWallsNear(hx, hz, 60).length;
  out.us_streetWallsNear_60m = time(() => L.streetWallsNear(hx, hz, 60), 2000);
  out.spawnsNear = { dinos: L.spawnsNear('dinos', hx, hz, 120).length, people: L.spawnsNear('people', hx, hz, 120).length, zones: D.spawn.dino_zones.length, all_people: D.spawn.people.length };
  out.star_spots = D.star_spots.length;
  return out;
});
console.log(JSON.stringify(r, null, 1), errs);
await browser.close();
