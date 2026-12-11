// The car and people who come walking toward it (docs/fordon.md): a trial puts the car on the loop's own line
// before one of the places where the car's judge (fordon_spel.mjs) found it standing and sounding its horn
// (Slottskajen by the wall, Skeppsbron in the open), and two or three people ahead of it who walk toward a
// waypoint behind it. She holds the gas and steers along the line, as the judge's bot does. Counted per trial:
// the longest time the car stood still with the gas in, the horn's count, and whether it got past.
// A trial fails as the judge's check does: still for more than a second with the gas in; and as the judge's
// bot does, she then backs for a second and tries again.
//   scripts/slot.sh node scripts/bil_folk_prov.mjs            (from web/, the test server up)
//   URL=http://127.0.0.1:5195  ANTAL=8 (trials per place and kind)  PLATS=slottskajen1  SLAG=par
//   SPAR=slottskajen1:par:3 (one trial, a line every 0.1 s)  BILDER=dir (with SPAR: a picture every 0.2 s)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const N = +(process.env.ANTAL || 8);
const TRACE = process.env.SPAR || '';
const SHOTS = process.env.BILDER || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// the line she drives (the judge's bot's own positions there), and where the car stood in the judge's runs
const PLACES = {
  slottskajen1: { line: [[84.5, -314.8], [68.8, -305.9], [55.5, -298.1], [42, -294], [20, -281]], stop: [68.8, -305.9] },
  slottskajen2: { line: [[84.5, -314.8], [68.8, -305.9], [55.5, -298.1], [42, -294], [20, -281]], stop: [55.5, -298.1] },
  skeppsbron: { line: [[207, 324], [225.7, 304], [235.3, 295.7], [241, 262], [247, 225]], stop: [225.7, 304] },
};
// who comes: a pair that walks together (a leader and a follower), the pair and one more, two on their own
const KINDS = ['par', 'par+1', 'tva'];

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

async function trial(place, kind, i) {
  const P = PLACES[place], r = rnd(1000 * Object.keys(PLACES).indexOf(place) + 100 * KINDS.indexOf(kind) + i);
  const [sx, sz] = P.line[0], [ax, az] = P.line[1];
  const hd = (Math.atan2(ax - sx, -(az - sz)) * 180 / Math.PI + 360) % 360;
  await g(([x, z, hd]) => { const G = window.__game, v = G.fordon('car'); if (v.riding) v.dismount('key', true); G.setInput(null); v.park({ x, z, heading: hd * Math.PI / 180 }); const h = hd * Math.PI / 180; G.teleport(x - Math.cos(h) * 1.8, z - Math.sin(h) * 1.8, hd); }, [sx, sz, hd]);
  await ready();
  // the people: on the car's line beyond the place where it stood, a little to either side, walking back along it
  const set = await g(([P, kind, ahead, lat, gap]) => {
    const G = window.__game, D = window.__dbg, C = D.crowd, v = G.fordon('car');
    const [x0, z0] = P.line[0], [sx, sz] = P.stop;
    // the direction of the line at the stop
    let k = P.line.findIndex((q) => q[0] === sx && q[1] === sz); if (k < 1) k = 1;
    const [nx, nz] = P.line[Math.min(k + 1, P.line.length - 1)];
    const l = Math.hypot(nx - sx, nz - sz), fx = (nx - sx) / l, fz = (nz - sz) / l, rx = -fz, rz = fx;
    const free = (q) => q.calm && !q.inside && !q.ring && q.kind !== 'shopkeeper' && q.kind !== 'chat';
    const lead = C.people.filter((q) => free(q) && !q.leader && q.mates && q.mates.length).sort((a, b) => a.id - b.id)[0];
    const singles = C.people.filter((q) => free(q) && !q.leader && !q.mates).sort((a, b) => a.id - b.id);
    const who = kind === 'par' ? [lead, ...lead.mates] : kind === 'par+1' ? [lead, ...lead.mates, singles[0]] : [singles[0], singles[1]];
    // (the goal: the waypoint nearest a place 14 m behind where the car starts)
    const bx = x0 - (P.line[1][0] - x0) / Math.hypot(P.line[1][0] - x0, P.line[1][1] - z0) * 14, bz = z0 - (P.line[1][1] - z0) / Math.hypot(P.line[1][0] - x0, P.line[1][1] - z0) * 14;
    const goal = C.waypoints.slice().sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz))[0];
    const nav = D.level.nav, out = [];
    who.forEach((p, j) => {
      let px = sx + fx * (ahead + (j === 2 ? gap : 0)) + rx * (lat + (j === 1 ? 0.75 : j === 2 ? -0.6 : 0)), pz = sz + fz * (ahead + (j === 2 ? gap : 0)) + rz * (lat + (j === 1 ? 0.75 : j === 2 ? -0.6 : 0));
      // (on the cells: toward the line when the place is in a wall)
      for (let s = 0; s < 12 && !nav.ok(px, pz, 1); s++) { px -= rx * Math.sign(lat || 1) * 0.25; pz -= rz * Math.sign(lat || 1) * 0.25; }
      p.place(px, pz, Math.atan2(-fx, fz));
      p.model.visible = true;
      if (!p.leader) { p.goal = { x: goal.x, z: goal.z }; p.field = C._field(goal.x, goal.z, true); p.state = 'walk'; p.steerAt = 0; p.until = 0; }
      out.push(p.id);
    });
    // (everyone else out of the way, so a trial is its two or three people)
    for (const p of C.people) if (!who.includes(p) && Math.hypot(p.pos.x - sx, p.pos.z - sz) < 45) { p.state = 'pause'; p.until = 1e9; p.model.visible = false; p.pos.x += 400; p.next.x = p.pos.x; }
    const took = G.rideAct(); G.step(40);
    return { ids: out, took, riding: v.riding, goal: [goal.x, goal.z], bells: v.stats.bells };
  }, [P, kind, 9 + r() * 12, (r() - 0.5) * 3.2, 1.5 + r() * 2]);
  if (!set.riding) return { place, kind, i, error: 'inte i bilen' };
  let still = 0, stuck = 0, longest = 0, t = 0, passed = false, leg = 1, minD = 99, side = 0, last = null, stillAt = null;
  const stopLeg = P.line.findIndex((q) => q[0] === P.stop[0] && q[1] === P.stop[1]);
  for (let f = 0; f < 30 * 30 && !passed; f++) {
    const q = await g(([line, leg, ids]) => {
      const G = window.__game, v = G.fordon('car'), b = v.state(), C = window.__dbg.crowd;
      const [tx, tz] = line[leg];
      const want = (Math.atan2(tx - b.x, -(tz - b.z)) * 180 / Math.PI + 360) % 360, diff = ((want - b.heading + 540) % 360) - 180;
      G.setInput({ forward: true, sprint: true, left: diff < -2, right: diff > 2 });
      G.step(2);
      const s = v.state(), h = s.heading * Math.PI / 180;
      const ppl = ids.map((id) => { const p = C.people.find((o) => o.id === id); const dx = p.pos.x - s.x, dz = p.pos.z - s.z; return { id, x: p.pos.x, z: p.pos.z, ahead: dx * Math.sin(h) - dz * Math.cos(h), lat: dx * Math.cos(h) + dz * Math.sin(h), sp: p.speed, st: p.state, want: p.desired || 0 }; });
      return { x: s.x, z: s.z, v: s.v, hd: s.heading, riding: s.riding, d: Math.hypot(tx - s.x, tz - s.z), bells: v.stats.bells, wait: v._waitT || 0, ppl };
    }, [P.line, leg, set.ids]);
    if (!q.riding) return { place, kind, i, error: 'ur bilen' };
    t += 2 / 60;
    if (q.d < 6 && leg < P.line.length - 1) leg++;
    if (Math.abs(q.v) < 0.3 && t > 1) { still += 2 / 60; if (still > longest) { longest = still; stillAt = [+q.x.toFixed(1), +q.z.toFixed(1)]; } if (last) side += Math.hypot(q.x - last.x, q.z - last.z); } else still = 0;
    last = { x: q.x, z: q.z };
    // (the judge's bot: still for a second, it backs for a second and tries again)
    if (still > 1.0) { stuck++; still = 0; await g(() => { window.__game.setInput({ back: true }); window.__game.step(60); }); t += 1; }
    for (const p of q.ppl) minD = Math.min(minD, Math.hypot(p.ahead, p.lat));
    passed = leg > stopLeg && q.ppl.every((p) => p.ahead < -2.5);
    if (TRACE && f % 3 === 0) console.log(`  ${t.toFixed(2)} bil (${q.x.toFixed(2)}, ${q.z.toFixed(2)}) v ${q.v.toFixed(2)} hd ${q.hd.toFixed(0)} väntat ${q.wait.toFixed(2)} tutat ${q.bells - set.bells} | ` + q.ppl.map((p) => `${p.id}: fram ${p.ahead.toFixed(2)} sida ${p.lat.toFixed(2)} fart ${p.sp.toFixed(2)}/${p.want.toFixed(1)} ${p.st}`).join(' | '));
    if (SHOTS && f % 6 === 0) {
      await g(([x, z, hd]) => { const G = window.__game, h = hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), gy = G.ground(x, z); G.pinCam([x - fx * 7 + -fz * 2.5, gy + 6.5, z - fz * 7 + fx * 2.5], [x + fx * 4, gy + 0.6, z + fz * 4]); G.draw(); }, [q.x, q.z, q.hd]);
      await page.screenshot({ path: path.join(SHOTS, `${String(f / 6).padStart(3, '0')}.png`) });
      await g(() => { window.__game.pinCam(null); });
    }
    if (f === 30 * 30 - 1) t = 30;
    var bells = q.bells - set.bells;
  }
  await g(() => window.__game.setInput(null));
  return { place, kind, i, passed, stuck, t: +t.toFixed(1), still: +longest.toFixed(2), stillAt, bells, side: +side.toFixed(1), minD: +minD.toFixed(2) };
}

const rows = [];
if (TRACE) {
  const [place, kind, i] = TRACE.split(':');
  console.log(JSON.stringify(await trial(place, kind, +i)));
} else {
  for (const place of Object.keys(PLACES)) {
    if (process.env.PLATS && !process.env.PLATS.split(',').includes(place)) continue;
    for (const kind of KINDS) {
      if (process.env.SLAG && !process.env.SLAG.split(',').includes(kind)) continue;
      for (let i = 0; i < N; i++) {
        const r = await trial(place, kind, i);
        rows.push(r);
        console.log(`${r.error || r.stuck || !r.passed ? 'FEL ' : 'ok  '} ${place} ${kind} ${i}: ${r.error || `stilla över 1 s ${r.stuck} gånger, som längst ${r.still} s${r.stillAt ? ' vid (' + r.stillAt.join(', ') + ')' : ''}, tutade ${r.bells}, förbi ${r.passed ? 'efter ' + r.t + ' s' : 'aldrig (30 s)'}, i sidled stilla ${r.side} m, närmast ${r.minD} m`}`);
      }
    }
  }
  const bad = rows.filter((r) => r.error || r.stuck || !r.passed);
  const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  console.log(`${rows.length - bad.length} av ${rows.length} prov utan att stå stilla över 1 s (${rows.reduce((n, r) => n + (r.stuck || 0), 0)} gånger stilla i allt); stilla median ${med(rows.map((r) => r.still || 0))} s, värst ${Math.max(...rows.map((r) => r.still || 0))} s; tutade median ${med(rows.map((r) => r.bells || 0))}, mest ${Math.max(...rows.map((r) => r.bells || 0))}; aldrig förbi ${rows.filter((r) => !r.passed).length}`);
}
if (errors.length) console.log('sidfel: ' + errors.slice(0, 5).join(' | '));
await browser.close();
process.exit(0);
