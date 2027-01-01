// Pictures of the traffic (docs/innerstad-trafik.md): stills and short sequences of frames, the camera pinned by
// a vehicle, to be looked at: a car driving, a car that stops for her and drives on, a cyclist passing, a crossing
// from above, the parked vehicles, a dinosaur in a car's way.
//   scripts/slot.sh node scripts/trafik_bilder.mjs        (from web/, the test server up)
//   URL=http://127.0.0.1:5195  PLATS=skeppsbron  VAD=bil,stopp,cykel,korsning,parkerat,dino  UT=<dir>
// Writes blender/cache/trafik/bilder/<plats>/<vad>_<n>.png and a line per picture.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PLACE = process.env.PLATS || 'skeppsbron';
const WHAT = (process.env.VAD || 'bil,stopp,cykel,korsning,parkerat,dino,folk').split(',');
const OUT = process.env.UT || path.resolve(here, '../../blender/cache/trafik/bilder', PLACE);
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await page.goto(`${BASE}/?shortcut=${PLACE}&hjalte=tjej&trafik=1`);
await page.waitForFunction(() => window.__game && window.__game.state && window.__game.state().phase === 'play', null, { timeout: 120000 });
const K = klocka(page);
await K.take(); await K.settle(40);
const g = (f, a) => page.evaluate(f, a);
await g(() => window.__game.quiet(true));
const shot = async (name) => { const f = path.join(OUT, name + '.png'); await g(() => window.__game.draw()); await page.screenshot({ path: f }); console.log(f); };
// the camera by a vehicle: `side` metres to its right (negative: left), `back` metres behind, `up` metres over the ground
const pin = (id, side, back, up, aimUp = 0.8) => g(([id, side, back, up, aimUp]) => {
  const G = window.__game, v = G.trafiken().list.find((o) => o.id === id);
  if (!v) return false;
  const fx = Math.sin(v.h), fz = -Math.cos(v.h), rx = Math.cos(v.h), rz = Math.sin(v.h), gy = G.ground(v.x, v.z);
  G.pinCam([v.x + rx * side - fx * back, gy + up, v.z + rz * side - fz * back], [v.x, gy + aimUp, v.z]);
  return true;
}, [id, side, back, up, aimUp]);
// a vehicle of a kind that is moving and will be for a while: the one nearest her
const find = (kind, moving = true) => g(([kind, moving]) => {
  const G = window.__game, t = G.trafiken(), h = G.state().hero;
  const c = t.list.filter((v) => v.kind === kind && (!moving || v.v > 2)).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
  return c.length ? c[0].id : null;
}, [kind, moving]);
const waitFor = async (kind) => { for (let i = 0; i < 40; i++) { const id = await find(kind); if (id != null) return id; await K.advance(1); } return null; };
const step = (n) => g((n) => { window.__game.step(n, 1 / 60, false); }, n);

if (WHAT.includes('bil')) {
  const id = await waitFor('car');
  if (id != null) for (let i = 0; i < 8; i++) { await pin(id, i < 4 ? -5.5 : 2.5, i < 4 ? 0.5 : 7, i < 4 ? 1.6 : 2.4); await shot(`bil_${i}`); await step(15); }
}
if (WHAT.includes('cykel')) {
  const id = await waitFor('bike');
  if (id != null) for (let i = 0; i < 8; i++) { await pin(id, i < 5 ? -3.6 : 1.2, i < 5 ? 0.3 : 4, i < 5 ? 1.3 : 1.8, 1.0); await shot(`cykel_${i}`); await step(i < 5 ? 6 : 15); }
}
if (WHAT.includes('stopp')) {
  // she is set in a car's way, 16 m ahead of it on its lane; the camera stands beside her and looks at the car coming
  const id = await waitFor('car');
  if (id != null) {
    const at = await g((id) => {
      const G = window.__game, t = G.trafiken(), v = t.list.find((o) => o.id === id);
      const P = v.plan[0], L = P.line, s = Math.min(v.s + 16, P.b), f = Math.min(L.n - 1.001, s / L.h), i = Math.floor(f), u = f - i;
      const x = L.px[i] + (L.px[i + 1] - L.px[i]) * u, z = L.pz[i] + (L.pz[i + 1] - L.pz[i]) * u;
      G.teleport(x, z, v.h + Math.PI);
      const rx = Math.cos(v.h), rz = Math.sin(v.h), fx = Math.sin(v.h), fz = -Math.cos(v.h), gy = G.ground(x, z);
      G.pinCam([x + rx * 5 + fx * 1.5, gy + 1.7, z + rz * 5 + fz * 1.5], [x - fx * 3, gy + 0.9, z - fz * 3]);
      return { x, z };
    }, id);
    for (let i = 0; i < 8; i++) { await shot(`stopp_${i}`); await step(30); }
    // she steps out of its way: it drives on
    await g(([id, at]) => { const G = window.__game, v = G.trafiken().list.find((o) => o.id === id); if (v) G.teleport(at.x + Math.cos(v.h) * 6, at.z + Math.sin(v.h) * 6, v.h + Math.PI); }, [id, at]);
    for (let i = 8; i < 12; i++) { await step(30); await shot(`stopp_${i}`); }
  }
}
if (WHAT.includes('korsning')) {
  // from above, over a vehicle that is on a join (a turn) or near one
  const id = await g(() => { const t = window.__game.trafiken(); const v = t.list.find((o) => o.plan[0].join && o.plan[0].join.turn > 0.6) || t.list.find((o) => o.plan[1] && o.plan[1].join); return v ? v.id : null; });
  if (id != null) {
    const c = await g((id) => { const G = window.__game, v = G.trafiken().list.find((o) => o.id === id); return { x: v.x, z: v.z, y: G.ground(v.x, v.z) }; }, id);
    for (let i = 0; i < 8; i++) { await g((c) => window.__game.pinCam([c.x + 0.5, c.y + 34, c.z + 14], [c.x, c.y, c.z]), c); await shot(`korsning_${i}`); await step(30); }
  }
}
if (WHAT.includes('parkerat')) {
  const list = await g(() => window.__game.trafik().park.list.filter((v) => v.live));
  let i = 0;
  for (const v of list) {
    await g((v) => { const G = window.__game, gy = G.ground(v.x, v.z), h = v.heading * Math.PI / 180; G.pinCam([v.x + Math.cos(h) * 4.5 + Math.sin(h) * 3, gy + 1.8, v.z + Math.sin(h) * 4.5 - Math.cos(h) * 3], [v.x, gy + 0.6, v.z]); }, v);
    await shot(`parkerat_${v.kind}_${i++}`);
  }
}
if (WHAT.includes('dino')) {
  // a raptor is set 14 m ahead of a car on its lane
  const id = await waitFor('car');
  if (id != null) {
    await g((id) => {
      const G = window.__game, t = G.trafiken(), v = t.list.find((o) => o.id === id);
      const fx = Math.sin(v.h), fz = -Math.cos(v.h);
      G.spawnDino('raptor', v.x + fx * 14, v.z + fz * 14);
    }, id);
    for (let i = 0; i < 8; i++) { await pin(id, -6, 5, 2.6); await shot(`dino_${i}`); await step(30); }
  }
}
if (WHAT.includes('folk')) {
  // a car with somebody within 3.5 m of it: from above and behind, six frames a quarter of a second apart
  const ok = await K.until(() => {
    const G = window.__game, t = G.trafiken(), people = t.ctx && t.ctx.crowd ? t.ctx.crowd.people : [];
    for (const v of t.list) if (v.kind === 'car') for (const p of people) if (Math.hypot(p.pos.x - v.x, p.pos.z - v.z) < 3.5) { window.__folk = v.id; return true; }
    return false;
  }, null, 120, 0.1);
  if (ok) { const id = await g(() => window.__folk); for (let i = 0; i < 8; i++) { await pin(id, -3.5, 6, 4.5); await shot(`folk_${i}`); await step(15); } }
  else console.log('folk: ingen människa kom inom 3,5 m från en bil på två minuter');
}
await g(() => window.__game.pinCam(null));
console.log('sidfel', errors.length, errors.slice(0, 6).join(' | '));
await browser.close();
