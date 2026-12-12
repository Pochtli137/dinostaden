// The car and a live dinosaur in its way (docs/fordon.md): the check "en dinosaurie i vägen" of the car's judge
// (fordon_spel.mjs) as trials of its own. A trial puts the car on Stora Nygatan as the judge does, a live raptor
// (or DJUR=trike|trex) 30 m ahead (a little to either side and nearer or further from trial to trial, the first
// trial is the judge's own), and she holds the gas flat out without steering for 13.3 s of the game's time.
// A trial passes as the judge's check does: in the car, the nearest animal 3 m behind its middle, and never
// nearer than 0.45 m between the car's middle and the animal's edge.
//   scripts/slot.sh node scripts/bil_dino_prov.mjs            (from web/, the test server up)
//   URL=http://127.0.0.1:5195  ANTAL=30  DJUR=raptor  FOLK=1 (the people left on the street)
//   SPAR=3 (one trial, a line every 0.1 s)  BILDER=dir (with SPAR: a picture from above every 0.2 s)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const N = +(process.env.ANTAL || 30);
const TRACE = process.env.SPAR != null && process.env.SPAR !== '' ? +process.env.SPAR : null;
const SHOTS = process.env.BILDER || '';
const TYPE = process.env.DJUR || 'raptor';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const OPEN = { x: -60, z: 124, hd: 321 };      // (the judge's place)

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&sido=0&farja=1&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase === 'play', null, { timeout: 180000 });
const g = (fn, a) => page.evaluate(fn, a);
await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
const ready = async () => { for (let i = 0; i < 200; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await g(() => { window.__game.step(1); }); } await g(() => { window.__game.step(6); }); };
const rnd = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

async function trial(i) {
  const r = rnd(77 + i), ahead = i === 0 ? 30 : 22 + r() * 16, lat = i === 0 ? 0 : (r() - 0.5) * 3;
  const tr = TRACE != null;
  await g((at) => { const G = window.__game, v = G.fordon('car'); G.setInput(null); if (v.riding) v.dismount('key', true); G.clearDinos(); window.__dbg.hero.health = 100; v.park({ x: at.x, z: at.z, heading: at.hd * Math.PI / 180 }); const h = at.hd * Math.PI / 180; G.teleport(at.x - Math.cos(h) * 1.8, at.z - Math.sin(h) * 1.8, at.hd); }, OPEN);
  await ready();
  const set = await g(([o, ahead, lat, type, folk]) => {
    const G = window.__game, D = window.__dbg, v = G.fordon('car');
    const h = o.hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
    if (!folk) for (const p of D.crowd.people) if (Math.hypot(p.pos.x - o.x - fx * 20, p.pos.z - o.z - fz * 20) < 45 && p.model.visible) { p.state = 'pause'; p.until = 1e9; p.model.visible = false; p.pos.x += 400; p.next.x = p.pos.x; }
    const took = G.rideAct(); G.step(45);
    const d = G.spawnDino(type, o.x + fx * ahead - fz * lat, o.z + fz * ahead + fx * lat);
    return { took, riding: v.riding, dino: d != null, hp: D.hero.health };
  }, [OPEN, ahead, lat, TYPE, process.env.FOLK === '1']);
  if (!set.riding || !set.dino) return { i, error: JSON.stringify(set) };
  await g(() => window.__game.setInput({ forward: true, sprint: true }));
  let minD = 99, maxV = 0, vAt = 99, passed = false, t = 0, still = 0, longest = 0, side = 0, last = null, q = null;
  for (let f = 0; f < 400 && !passed; f++) {
    q = await g(() => {
      const G = window.__game, D = window.__dbg, v = G.fordon('car');
      G.step(2);
      const b = v.state(), h = b.heading * Math.PI / 180, ds = (D.dinos || []).filter((d) => !d.dead);
      let best = null;
      for (const d of ds) { const dx = d.pos.x - b.x, dz = d.pos.z - b.z, dd = Math.hypot(dx, dz); if (!best || dd < best.d) best = { d: dd, ahead: dx * Math.sin(h) - dz * Math.cos(h), lat: dx * Math.cos(h) + dz * Math.sin(h), r: d.radius || 0.5, st: d.state, sub: d.search && d.search.mode, hd: ((d.heading * 180 / Math.PI) % 360 + 360) % 360, sp: d.speed, x: d.pos.x, z: d.pos.z }; }
      return { riding: b.riding, v: b.v, x: b.x, z: b.z, hd: b.heading, hp: D.hero.health, slip: v._slip || 0, best };
    });
    if (!q.riding || !q.best) break;
    t += 2 / 60;
    minD = Math.min(minD, q.best.d - q.best.r); maxV = Math.max(maxV, q.v);
    if (q.best.d < 5) vAt = Math.min(vAt, q.v);
    if (Math.abs(q.v) < 0.3 && t > 1) { still += 2 / 60; longest = Math.max(longest, still); } else still = 0;
    if (last) side += Math.abs((q.x - last.x) * Math.cos(q.hd * Math.PI / 180) + (q.z - last.z) * Math.sin(q.hd * Math.PI / 180));
    last = { x: q.x, z: q.z };
    if (q.best.ahead < -3) passed = true;
    if (tr && f % 3 === 0) console.log(`  ${t.toFixed(2)} bil (${q.x.toFixed(2)}, ${q.z.toFixed(2)}) v ${q.v.toFixed(2)} hd ${q.hd.toFixed(0)} hälsa ${q.hp.toFixed(0)} | djur fram ${q.best.ahead.toFixed(2)} sida ${q.best.lat.toFixed(2)} hd ${q.best.hd.toFixed(0)} fart ${(q.best.sp || 0).toFixed(1)} ${q.best.st}${q.best.sub ? '/' + q.best.sub : ''}`);
    if (tr && SHOTS && f % 6 === 0) {
      // (from above the middle of the street, behind the car: beside it the camera went into the house when the car was shoved to the wall)
      await g(([x, z, o]) => { const G = window.__game, h = o.hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), al = (x - o.x) * fx + (z - o.z) * fz, mx = o.x + fx * al, mz = o.z + fz * al, gy = G.ground(x, z); G.pinCam([mx - fx * 3.5, gy + 9, mz - fz * 3.5], [mx + fx * 1.5, gy + 0.5, mz + fz * 1.5]); G.draw(); }, [q.x, q.z, OPEN]);
      await page.screenshot({ path: path.join(SHOTS, `${String(f / 6).padStart(3, '0')}.png`) });
      await g(() => { window.__game.pinCam(null); });
    }
  }
  await g(() => window.__game.setInput(null));
  const ok = !!q && q.riding && passed && minD > 0.45;
  return { i, ok, passed, riding: !!q && q.riding, t: +t.toFixed(1), minD: +minD.toFixed(2), maxV: +maxV.toFixed(1), vAt: vAt === 99 ? null : +vAt.toFixed(1), bitten: +(set.hp - (q ? q.hp : 0)).toFixed(0), still: +longest.toFixed(2), side: +side.toFixed(1), ahead: +ahead.toFixed(1), lat: +lat.toFixed(2), end: q && q.best ? `fram ${q.best.ahead.toFixed(1)} sida ${q.best.lat.toFixed(1)} ${q.best.st}` : '' };
}

const rows = [];
const say = (r) => `${r.error || !r.ok ? 'FEL ' : 'ok  '} ${r.i} (${TYPE} ${r.ahead} m fram, ${r.lat} m i sidled): ${r.error || `${r.passed ? 'förbi efter ' + r.t + ' s' : 'aldrig förbi (13,3 s), djuret till sist ' + r.end}, närmast ${r.minD} m, ${r.maxV} ner till ${r.vAt} m/s, hälsan ${r.bitten > 0 ? 'minus ' + r.bitten : 'orörd'}, stilla som längst ${r.still} s, i sidled ${r.side} m${r.riding ? '' : ', ur bilen'}`}`;
if (TRACE != null) console.log(say(await trial(TRACE)));
else {
  for (let i = 0; i < N; i++) { const r = await trial(i); rows.push(r); console.log(say(r)); }
  const good = rows.filter((r) => r.ok), med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  console.log(`${good.length} av ${rows.length} prov förbi djuret inom 13,3 s och aldrig närmare än 0,45 m; aldrig förbi ${rows.filter((r) => !r.passed).length}, för nära ${rows.filter((r) => r.minD <= 0.45).length}, bitna ${rows.filter((r) => r.bitten > 0).length}; tid förbi median ${med(good.map((r) => r.t)) ?? '?'} s, värst ${good.length ? Math.max(...good.map((r) => r.t)) : '?'} s`);
}
if (errors.length) console.log('sidfel: ' + errors.slice(0, 5).join(' | '));
await browser.close();
process.exit(0);
