// The motorcycle and a dinosaur in its way (docs/fordon.md): the check "en dinosaurie i vägen" of the motorcycle's
// judge (fordon_spel.mjs) as trials of its own. A trial puts the motorcycle on Stora Nygatan as the judge does, a
// raptor 30 m ahead (the first LIKA trials are the judge's own; after them a little to either side and nearer or
// further), and she holds the gas flat out without steering until the animal is 3 m behind or 13.3 s have gone.
// Two measures of how near it came, each the least over the trial:
//   kant:  between the vehicle's middle and the animal's middle, less the animal's radius (0.5 m): the judge's
//          measure before 2026-12-14. It says where on the animal the vehicle's middle met it (nose to nose 0.79 m,
//          alongside its flank 0.08 to 0.10 m), not whether the vehicle was in it
//   linje: between the vehicle's centre line, nose to tail (where its wheels are), and the animal's body (the capsule
//          along its spine that the game keeps things out of, dinos.js bodyPush, half a metre wide): 0 or less and
//          a wheel is in the animal. The judge's measure since 2026-12-14
//   scripts/slot.sh node scripts/moto_dino_prov.mjs            (from web/, the test server up)
//   URL=http://127.0.0.1:5195  ANTAL=40  LIKA=10  FORDON=moto|bike|car  FOLK=1 (the people left on the street)
//   (the bicycle, FORDON=bike: its line is from the front tyre's end to the back tyre's, read off the model, the
//   axles and the tyre's radius: 0.895 m ahead of its middle and 0.875 m behind. "nav" in its rows is the line from
//   axle to axle, which is what the motorcycle's G.FRONT and G.REAR are. docs/cykel.md)
//   (the car's line is its middle from bumper to bumper: 0.09 m at the nose where its front circle ends; the judge
//   keeps the car's own measure, bil_dino_prov.mjs)
//   FORST=1 (before each trial the judge's check before this one: someone stood 30 m ahead, she rides past flat out,
//            and the person is let go; with FOLK=1 this is the judge's own order)
//   MITT=1 (the animal is kept on the vehicle's line while it is ahead of it: moved sideways onto the line before each
//           frame, everything else its own. Nose to nose dead centre is where she is held longest)
//   STILLA=90 (the animal is held where it was put, turned so many degrees from the street: the judge's "frozen"
//              raptor, which the game does not have; 90 is across the street, 0 its tail towards her)
//   UT=file.json (every trial's row)
//   SPAR=3 (one trial, a line every 0.1 s)  BILDER=dir (with SPAR: a picture from above every 0.1 s)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const N = +(process.env.ANTAL || 40), SAME = +(process.env.LIKA ?? 10);
const TRACE = process.env.SPAR != null && process.env.SPAR !== '' ? +process.env.SPAR : null;
const SHOTS = process.env.BILDER || '';
const KIND = process.env.FORDON || 'moto';
const HOLD = process.env.STILLA != null && process.env.STILLA !== '' ? +process.env.STILLA : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const LIM = 0.05;                                // (the judge's for the motorcycle: the animal's body this far from the line of the wheels)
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
// the ends of the vehicle's line, metres ahead of and behind its middle. The bicycle's are the tyres' ends, off the
// model where it stands parked (upright): each wheel's middle along its heading, and the tyre's radius
const ENDS = await g((kind) => {
  const v = window.__game.fordon(kind), G = v.G;
  if (kind !== 'bike') return { nose: G.NOSE ?? G.FRONT, tail: G.NOSE ?? G.REAR, axF: G.NOSE ?? G.FRONT, axR: G.NOSE ?? G.REAR, from: 'G' };
  v.root.updateMatrixWorld(true);
  const fx = Math.sin(v.heading), fz = -Math.cos(v.heading), al = (o) => { const e = o.matrixWorld.elements; return (e[12] - v.pos.x) * fx + (e[14] - v.pos.z) * fz; };
  const f = al(v.parts.wheelF), r = -al(v.parts.wheelR);
  return { nose: f + G.WHEEL_R, tail: r + G.WHEEL_R, axF: f, axR: r, from: 'modellen', G: { FRONT: G.FRONT, REAR: G.REAR, WHEEL_R: G.WHEEL_R, WALL_R: G.WALL_R, WHEELS: G.WHEELS || null } };
}, KIND);
console.log('fordonets linje: ' + JSON.stringify(ENDS, (k, x) => typeof x === 'number' ? +x.toFixed(3) : x));
const rnd = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const park = () => g(([at, kind]) => { const G = window.__game, v = G.fordon(kind); G.setInput(null); if (v.riding) v.dismount('key', true); G.clearDinos(); window.__dbg.hero.health = 100; v.park({ x: at.x, z: at.z, heading: at.hd * Math.PI / 180 }); const h = at.hd * Math.PI / 180; G.teleport(at.x - Math.cos(h) * 1.8, at.z - Math.sin(h) * 1.8, at.hd); }, [OPEN, KIND]);
// the judge's check before the dinosaur: someone standing in her way, 30 m ahead, she flat out
async function person() {
  await park(); await ready();
  const set = await g((o) => {
    const D = window.__dbg, h = o.hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), px = o.x + fx * 30, pz = o.z + fz * 30;
    const p = D.crowd.people.filter((q) => q.calm && !q.inside && !q.leader && !q.ring && q.kind !== 'shopkeeper' && q.kind !== 'chat').sort((a, b) => Math.hypot(a.pos.x - px, a.pos.z - pz) - Math.hypot(b.pos.x - px, b.pos.z - pz))[0];
    if (!p) return null;
    p.place(px, pz, 0); p.state = 'pause'; p.until = 1e9; p.model.visible = true;
    window.__game.rideAct(); window.__game.step(40);
    return { id: p.id };
  }, OPEN);
  if (!set) return;
  await g(() => window.__game.setInput({ forward: true, sprint: true }));
  for (let f = 0; f < 500; f++) {
    const q = await g(([id, kind]) => { window.__game.step(2); const b = window.__game.fordon(kind).state(), p = window.__dbg.crowd.people.find((q) => q.id === id), h = b.heading * Math.PI / 180; return { riding: b.riding, ahead: (p.pos.x - b.x) * Math.sin(h) - (p.pos.z - b.z) * Math.cos(h) }; }, [set.id, KIND]);
    if (!q.riding || q.ahead < -1.5) break;
  }
  await g((id) => { window.__game.setInput(null); window.__game.step(20); const p = window.__dbg.crowd.people.find((q) => q.id === id); if (p) p.until = 0; }, set.id);
}

async function trial(i) {
  if (process.env.FORST === '1') await person();
  const r = rnd(77 + i), ahead = i < SAME ? 30 : 22 + r() * 16, lat = i < SAME ? 0 : (r() - 0.5) * 3;
  const tr = TRACE != null;
  await park();
  await ready();
  const set = await g(([o, ahead, lat, folk, kind]) => {
    const G = window.__game, D = window.__dbg, v = G.fordon(kind);
    const h = o.hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
    if (!folk) for (const p of D.crowd.people) if (Math.hypot(p.pos.x - o.x - fx * 20, p.pos.z - o.z - fz * 20) < 45 && p.model.visible) { p.state = 'pause'; p.until = 1e9; p.model.visible = false; p.pos.x += 400; p.next.x = p.pos.x; }
    const took = G.rideAct(); G.step(45);
    const d = G.spawnDino('raptor', o.x + fx * ahead - fz * lat, o.z + fz * ahead + fx * lat);
    const live = D.dinos[D.dinos.length - 1];
    return { took, riding: v.riding, dino: d != null, hp: D.hero.health, x: live && live.pos.x, z: live && live.pos.z, hd0: live ? ((live.heading * 180 / Math.PI) % 360 + 360) % 360 : null, k: live ? { length: live.kind.length, front: live.kind.front, width: live.kind.width } : null };
  }, [OPEN, ahead, lat, process.env.FOLK === '1', KIND]);
  if (!set.riding || !set.dino) return { i, error: JSON.stringify(set) };
  const hold = HOLD == null ? null : { x: set.x, z: set.z, h: (OPEN.hd + HOLD) * Math.PI / 180 };
  await g(() => window.__game.setInput({ forward: true, sprint: true }));
  let slow = 0, tired = null;
  let edge = 99, body = 99, axle = 99, inT = 0, maxV = 0, vAt = 99, passed = false, t = 0, at = null, q = null, n = 0, bitAt = null;
  for (let f = 0; f < 400 && !passed; f++) {
    q = await g(([kind, hold, mid, E]) => {
      const G = window.__game, D = window.__dbg, v = G.fordon(kind);
      // (held: put back before each frame, so the vehicle meets it where it stands; what the frame did to it is undone)
      for (let k = 0; k < 2; k++) {
        if (hold) for (const d of D.dinos) { d.pos.x = hold.x; d.pos.z = hold.z; d.heading = hold.h; }
        if (mid) for (const d of D.dinos) { const h = v.heading, rx = Math.cos(h), rz = Math.sin(h), lat = (d.pos.x - v.pos.x) * rx + (d.pos.z - v.pos.z) * rz, al = (d.pos.x - v.pos.x) * Math.sin(h) - (d.pos.z - v.pos.z) * Math.cos(h); if (al > 0.5 && d.state === 'chase') { d.pos.x -= rx * lat; d.pos.z -= rz * lat; } }
        G.step(1);
      }
      if (hold) for (const d of D.dinos) { d.pos.x = hold.x; d.pos.z = hold.z; d.heading = hold.h; }
      const b = v.state(), h = b.heading * Math.PI / 180, ds = (D.dinos || []).filter((d) => !d.dead);
      let best = null;
      for (const d of ds) {
        const dx = d.pos.x - b.x, dz = d.pos.z - b.z, dd = Math.hypot(dx, dz); if (best && dd >= best.d) continue;
        // (the capsule of dinos.js bodyPush: from 0.3 lengths behind its middle to 0.8 of its reach ahead)
        const k = d.kind, ex = Math.sin(d.heading), ez = -Math.cos(d.heading), ax = d.pos.x - ex * k.length * 0.3, az = d.pos.z - ez * k.length * 0.3;
        const vx = ex * (k.length * 0.3 + k.front * 0.8), vz = ez * (k.length * 0.3 + k.front * 0.8);
        const s = Math.max(0, Math.min(1, ((b.x - ax) * vx + (b.z - az) * vz) / (vx * vx + vz * vz)));
        // (the spine a..a+v against the vehicle's line tail..nose: two segments, 0 where they cross)
        const fx = Math.sin(h), fz = -Math.cos(h), A = [ax, az], B = [ax + vx, az + vz];
        const ps = (p, a, c) => { const ux = c[0] - a[0], uz = c[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uz) / (ux * ux + uz * uz))); return Math.hypot(p[0] - a[0] - ux * t, p[1] - a[1] - uz * t); };
        const side = (a, c, p) => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]);
        const line = (nose, tail) => {
          const P = [b.x - fx * tail, b.z - fz * tail], Q = [b.x + fx * nose, b.z + fz * nose];
          const cross = side(A, B, P) * side(A, B, Q) < 0 && side(P, Q, A) * side(P, Q, B) < 0;
          return (cross ? 0 : Math.min(ps(A, P, Q), ps(B, P, Q), ps(P, A, B), ps(Q, A, B))) - k.width * 0.5;
        };
        best = { d: dd, ahead: dx * Math.sin(h) - dz * Math.cos(h), lat: dx * Math.cos(h) + dz * Math.sin(h), r: d.radius || 0.5, body: line(E.nose, E.tail), axle: line(E.axF, E.axR), s, st: d.state, att: d.attackT >= 0, bites: d.bites, rest: (d.restUntil || 0) > D.G.t, hd: ((d.heading * 180 / Math.PI) % 360 + 360) % 360, x: d.pos.x, z: d.pos.z };
      }
      return { riding: b.riding, v: b.v, x: b.x, z: b.z, hd: b.heading, hp: D.hero.health, n: ds.length, best };
    }, [KIND, hold, process.env.MITT === '1', ENDS]);
    if (!q.riding || !q.best) break;
    t += 2 / 60; n = Math.max(n, q.n);
    if (q.best.d - q.best.r < edge) { edge = q.best.d - q.best.r; at = { t, lat: q.best.lat, ahead: q.best.ahead, rel: ((q.best.hd - q.hd) % 360 + 540) % 360 - 180, s: q.best.s, st: q.best.st + (q.best.att ? '/biter' : '') }; }
    body = Math.min(body, q.best.body); axle = Math.min(axle, q.best.axle); if (q.best.body <= 0) inT += 2 / 60; maxV = Math.max(maxV, q.v);
    if (bitAt == null && q.hp < set.hp - 0.5) bitAt = t;
    if (q.best.d < 5) vAt = Math.min(vAt, q.v);
    if (q.best.d < 3 && q.best.ahead > 0 && q.v < 2) slow += 2 / 60;
    if (tired == null && q.best.rest) tired = t;
    if (q.best.ahead < -3) passed = true;
    if (tr && f % 3 === 0) console.log(`  ${t.toFixed(2)} fordon (${q.x.toFixed(2)}, ${q.z.toFixed(2)}) v ${q.v.toFixed(2)} hd ${q.hd.toFixed(0)} hälsa ${q.hp.toFixed(0)} | djur (${q.best.x.toFixed(2)}, ${q.best.z.toFixed(2)}) fram ${q.best.ahead.toFixed(2)} sida ${q.best.lat.toFixed(2)} hd ${q.best.hd.toFixed(0)} ${q.best.st}${q.best.att ? '/biter' : ''} | kant ${(q.best.d - q.best.r).toFixed(2)} linje ${q.best.body.toFixed(2)}`);
    if (tr && SHOTS && f % 3 === 0 && q.best.d < 7) {
      await g(([x, z, dx, dz]) => { const G = window.__game, mx = (x + dx) / 2, mz = (z + dz) / 2, gy = G.ground(mx, mz); G.pinCam([mx + 0.01, gy + 6.5, mz + 0.01], [mx, gy + 0.3, mz]); G.draw(); }, [q.x, q.z, q.best.x, q.best.z]);
      await page.screenshot({ path: path.join(SHOTS, `${String(Math.round(t * 100)).padStart(4, '0')}.png`) });
      await g(() => { window.__game.pinCam(null); });
    }
  }
  await g(() => window.__game.setInput(null));
  return { i, passed, riding: !!q && q.riding, t: +t.toFixed(1), edge: +edge.toFixed(2), body: +body.toFixed(2), axle: +axle.toFixed(2), inT: +inT.toFixed(1), maxV: +maxV.toFixed(1), vAt: vAt === 99 ? null : +vAt.toFixed(1), bitten: +(set.hp - (q ? q.hp : 0)).toFixed(0), bitAt, slow: +slow.toFixed(1), tired, ahead: +ahead.toFixed(1), lat: +lat.toFixed(2), hd0: set.hd0, at, n, k: set.k };
}

const say = (r) => r.error ? `FEL  ${r.i}: ${r.error}` : `${r.riding && r.passed && r.body > LIM ? 'ok  ' : 'FEL '} ${r.i} (raptorn ${r.ahead} m fram, ${r.lat} m i sidled, vänd ${r.hd0.toFixed(0)}): ${r.passed ? 'förbi efter ' + r.t + ' s' : 'aldrig förbi'}, kant ${r.edge} m, linje ${r.body} m${r.axle !== r.body ? ' (nav ' + r.axle + ' m)' : ''}${r.inT > 0 ? ', i djuret ' + r.inT + ' s' : ''}; när kanten var närmast (${r.at.t.toFixed(2)} s): djuret ${r.at.ahead.toFixed(2)} m fram och ${r.at.lat.toFixed(2)} m åt höger, vridet ${r.at.rel.toFixed(0)} grader mot fordonet, ${(r.at.s * 100).toFixed(0)} % längs kroppen, ${r.at.st}; ${r.maxV} ner till ${r.vAt} m/s, under 2 m/s framför djuret i ${r.slow} s, ${r.tired == null ? 'djuret tröttnade inte' : 'djuret tröttnade efter ' + r.tired.toFixed(1) + ' s'}, hälsan ${r.bitten > 0 ? 'minus ' + r.bitten + ' (' + r.bitAt.toFixed(2) + ' s)' : 'orörd'}${r.n > 1 ? ', ' + r.n + ' djur' : ''}${r.riding ? '' : ', av fordonet'}`;
if (TRACE != null) { const r = await trial(TRACE); console.log(say(r)); console.log('  djurets mått: ' + JSON.stringify(r.k)); }
else {
  const rows = []; globalThis.__rows = rows;
  for (let i = 0; i < N; i++) { const r = await trial(i); rows.push(r); console.log(say(r)); }
  const ok = rows.filter((r) => !r.error), c = (f) => ok.filter(f).length;
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : NaN; };
  const span = (a) => a.length ? `${Math.min(...a).toFixed(2)} till ${Math.max(...a).toFixed(2)}` : 'inga';
  console.log(`${ok.length} prov (${KIND}): godkända (i fordonet, förbi, linje över ${LIM} m) ${c((r) => r.riding && r.passed && r.body > LIM)}, förbi ${c((r) => r.passed)}, kant över 0,2 m (domarens gamla mått) ${c((r) => r.edge > 0.2)}, kant högst 0,2 m ${c((r) => r.edge <= 0.2)} (${span(ok.filter((r) => r.edge <= 0.2).map((r) => r.edge))}), övriga ${span(ok.filter((r) => r.edge > 0.2).map((r) => r.edge))}; linje högst 0 m (ett hjul i djuret) ${c((r) => r.body <= 0)}, linje ${span(ok.map((r) => r.body))}${KIND === 'bike' ? `, från nav till nav högst 0 m ${c((r) => r.axle <= 0)} (${span(ok.map((r) => r.axle))})` : ''}, i djuret som längst ${Math.max(0, ...ok.map((r) => r.inT)).toFixed(1)} s; förbi efter median ${med(ok.filter((r) => r.passed).map((r) => r.t)).toFixed(1)} s (värst ${Math.max(0, ...ok.map((r) => r.t)).toFixed(1)}), under 2 m/s framför djuret median ${med(ok.map((r) => r.slow)).toFixed(1)} s, över 3 s i ${c((r) => r.slow > 3)}; farten närmare än 5 m som lägst median ${med(ok.filter((r) => r.vAt != null).map((r) => r.vAt)).toFixed(1)} m/s; bitna ${c((r) => r.bitten > 0)}; djuret tröttnade (tre bett) i ${c((r) => r.tired != null)}, under 2 m/s framför djuret ${span(ok.map((r) => r.slow))} s`);
}
if (process.env.UT && TRACE == null) fs.writeFileSync(process.env.UT, JSON.stringify(globalThis.__rows || [], null, 1));
if (errors.length) console.log('sidfel: ' + errors.slice(0, 5).join(' | '));
await browser.close();
process.exit(0);
