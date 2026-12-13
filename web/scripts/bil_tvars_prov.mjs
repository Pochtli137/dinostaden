// The car standing across a narrow street (docs/fordon.md, Rättat 2026-12-13): put there as the collision judge
// puts it (parked with a heading, she in it), then only the gas (W) or only backing (S) for 3 s, nothing steered.
// How far it came, how far it turned, whether a corner went beyond a wall, and whether its middle came onto a place
// that reads as too narrow for it (GRAND=1 counts the alleys it drives into: that count must not grow).
//   scripts/slot.sh node scripts/bil_tvars_prov.mjs            (from web/, the test server up)
//   URL=http://127.0.0.1:5195
//   LAGEN="x,z,hd;x,z,hd"   other places than the list below
//   SEK=3                   seconds each key is held
//   PEK=1                   the touch stick instead of the keys (a little off straight, and pulled back)
//   SPAR=i                  place i frame by frame (every frame: where, speed, what the rule for alleys reads)
//   BILDER=dir LAGE=i,j     pictures from above every 0.2 s of places i and j (both keys)   HOJD=11
//   GRAND=1                 instead: W or S alone from points every 6 m, eight headings: how many runs end in an alley
//   SOK=1                   look for places instead: across narrow streets round SOK_RUNT="x,z;x,z" (the list below)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const SEK = +(process.env.SEK || 3), SHOTS = process.env.BILDER || '', UP = +(process.env.HOJD || 11);
const SPAR = process.env.SPAR != null ? +process.env.SPAR : -1;
const SHOT_OF = new Set((process.env.LAGE || '1,3').split(',').map(Number));
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// [name, x, z, heading]: the two measured 2026-12-12 (as the collision judge put the car, and where it stood after
// the judge's 1.2 s of gas) and fifteen found with SOK=1 on the code before the change (the car fits across the
// street, 4.2 to 6.6 m between the walls along its line, and W or S alone gave less than 0.1 m in 3 s)
const PLACES = process.env.LAGEN
  ? process.env.LAGEN.split(';').map((s, i) => { const [x, z, hd] = s.split(',').map(Number); return [`läge ${i}`, x, z, hd]; })
  : [
    ['Västerlånggatan', -76.09, 13.19, 90],
    ['Västerlånggatan, efter 1,2 s gas', -74.9, 13.2, 90],
    ['Trotzig', 75.21, 182.08, -90],
    ['Trotzig, efter 1,2 s gas', 74.41, 182.08, -90],
    ['sökt', -87.05, -10.05, -120],
    ['sökt', -80.48, 3.12, -120],
    ['sökt', -63.46, 35.19, -120],
    ['sökt', -57.91, -70.69, -105],
    ['sökt', -53.31, 52.1, -120],
    ['sökt', -16.13, 98.63, -135],
    ['sökt', -0.34, 114.34, -135],
    ['sökt', 5.06, 94.94, -135],
    ['sökt', 9.1, 100.58, -120],
    ['sökt', 14.91, 130.09, -135],
    ['sökt', 50.88, 68.62, -135],
    ['sökt', 106.04, 140.56, -150],
    ['sökt', 121.59, 105.5, 90],
    ['sökt', 133.59, 165.91, -135],
    ['sökt', -15.09, 140.91, 135],
  ];
// where SOK=1 looks: points along the streets of Gamla stan
const ROUND = (process.env.SOK_RUNT || '-76,13;75,182;-80,-40;-60,60;-30,120;10,190;40,240;-20,-60;20,-20;60,40;90,110;110,170;60,-60;100,-10;130,60;-140,20;-120,90;-90,150;-40,200;0,100;40,130;-100,-100;-30,-140;40,-110').split(';').map((s) => s.split(',').map(Number));

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase === 'play', null, { timeout: 180000 });
const g = (fn, a) => page.evaluate(fn, a);
await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });

// helpers in the page: the car put at a place, and what the rule for alleys reads there
await g(() => {
  const G = window.__game, D = window.__dbg, R = Math.PI / 180;
  const FAN = [0, 30, -30, 60, -60];
  window.__tv = {
    // the people within 30 m are taken off the street: this is about the walls
    clear(x, z) { for (const p of D.crowd.people || []) if (Math.hypot(p.pos.x - x, p.pos.z - z) < 30 && p.model.visible) { p.state = 'pause'; p.until = 1e9; p.model.visible = false; p.pos.x += 400; if (p.next) p.next.x = p.pos.x; } },
    put(x, z, hd) {
      const b = G.fordon('car'), nav = D.level.nav;
      G.setInput(null); if (b.riding) b.dismount('key', true);
      G.teleport(x, z, hd);
      b.park({ x, z, heading: hd * R }, true);
      b._things(true);
      b.v = 0; b._backT = 0; b._slip = 0; b._wasBeyond = false;
      const fits = b._fits(nav, x, z, hd * R);
      b.mount();
      return { fits, riding: b.riding };
    },
    // the walkable width through a point along each of the fan's lines (as vehicles.js _wide counts it)
    widths(x, z, rx, rz) {
      const nav = D.level.nav, c = Math.max(0.2, nav.cell || 0.25), M = 3.3;
      const ok = (px, pz) => { const k = nav.index(px, pz); return k >= 0 && (nav.mask[k] & 65) !== 0; };
      if (!ok(x, z)) return null;
      return FAN.map((d) => {
        const ca = Math.cos(d * R), sa = Math.sin(d * R), dx = rx * ca - rz * sa, dz = rz * ca + rx * sa;
        let w = c;
        for (const s of [1, -1]) for (let e = c; e <= M; e += c) { if (!ok(x + dx * s * e, z + dz * s * e)) break; w += c; }
        return +w.toFixed(2);
      });
    },
    // the narrowest walkable line through a point, every 15 degrees (whatever way the car points)
    narrowest(x, z) {
      const nav = D.level.nav, c = Math.max(0.2, nav.cell || 0.25);
      const ok = (px, pz) => { const k = nav.index(px, pz); return k >= 0 && (nav.mask[k] & 65) !== 0; };
      let min = 99;
      for (let a = 0; a < 180; a += 15) {
        const dx = Math.cos(a * R), dz = Math.sin(a * R);
        let w = c;
        for (const s of [1, -1]) for (let e = c; e <= 3.3; e += c) { if (!ok(x + dx * s * e, z + dz * s * e)) break; w += c; }
        min = Math.min(min, w);
      }
      return min;
    },
    // what the rule reads ahead (sign 1) and behind (-1): for each point it looks at, the widths, and the first too narrow
    reads(sign) {
      const b = G.fordon('car'), h = b.heading, fx = Math.sin(h), fz = -Math.cos(h), out = [];
      for (let d = b.G.NOSE + 0.3; d <= b.G.NOSE + 1.4 + 1; d += 0.75) {
        const w = this.widths(b.pos.x + fx * d * sign, b.pos.z + fz * d * sign, -fz, fx);
        out.push({ d: +d.toFixed(2), w });
        if (w == null || Math.min(...w) < 3.3) break;
      }
      return out;
    },
    state() {
      const b = G.fordon('car'), nav = D.level.nav, h = b.heading, fx = Math.sin(h), fz = -Math.cos(h);
      const ray = (dx, dz) => { const q = nav.ray(b.pos.x, b.pos.z, dx, dz, 9); return q ? +q.t.toFixed(2) : null; };
      return { x: b.pos.x, z: b.pos.z, hd: h / R, v: b.v, riding: b.riding, narrow: !!b.narrow, beyond: b._beyond(nav, b.pos.x, b.pos.z, h), here: b._wide(nav, b.pos.x, b.pos.z, -fz, fx),
        ahead: ray(fx, fz), behind: ray(-fx, -fz), right: ray(-fz, fx), left: ray(fz, -fx) };
    },
  };
});
const ready = async () => { for (let i = 0; i < 200; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await g(() => { window.__game.step(1); }); } await g(() => { window.__game.step(20); }); };
const turn = (a, b) => ((a - b + 540) % 360) - 180;

// ---------------------------------------------------------------- SOK=1: places across narrow streets
if (process.env.SOK === '1') {
  const found = [];
  for (const [cx, cz] of ROUND) {
    await g(([x, z]) => window.__game.teleport(x, z, 0), [cx, cz]);
    await ready();
    const list = await g(([cx, cz]) => {
      const G = window.__game, D = window.__dbg, nav = D.level.nav, b = G.fordon('car'), R = Math.PI / 180, out = [];
      const ok = (px, pz) => { const k = nav.index(px, pz); return k >= 0 && (nav.mask[k] & 1) !== 0; };
      for (let x = cx - 30; x <= cx + 30; x += 1.5) for (let z = cz - 30; z <= cz + 30; z += 1.5) {
        if (!ok(x, z)) continue;
        // the street's line here: the longest free line of 12; the car is put across it
        let best = null;
        for (let a = 0; a < 180; a += 15) {
          const dx = Math.sin(a * R), dz = -Math.cos(a * R);
          const p = nav.ray(x, z, dx, dz, 14), q = nav.ray(x, z, -dx, -dz, 14), len = (p ? p.t : 14) + (q ? q.t : 14);
          if (!best || len > best.len) best = { a, len };
        }
        if (best.len < 20) continue;
        for (const hd of [best.a + 90, best.a - 90]) {
          const h = hd * R, fx = Math.sin(h), fz = -Math.cos(h);
          const p = nav.ray(x, z, fx, fz, 9), q = nav.ray(x, z, -fx, -fz, 9);
          if (!p || !q || p.t + q.t > 6.6 || p.t + q.t < 4.2) continue;
          // in the middle between the walls
          const m = (p.t - q.t) / 2, mx = x + fx * m, mz = z + fz * m;
          if (!ok(mx, mz) || !b._fits(nav, mx, mz, h)) continue;
          if (b._wide(nav, mx, mz, -fz, fx) === false) continue;       // (in an alley already: any way out is open there)
          out.push({ x: +mx.toFixed(2), z: +mz.toFixed(2), hd: Math.round(((hd + 540) % 360) - 180), across: +(p.t + q.t).toFixed(2) });
          break;
        }
      }
      return out;
    }, [cx, cz]);
    // each tried: W and S alone, 3 s
    for (const c of list) {
      if (found.some((f) => Math.hypot(f.x - c.x, f.z - c.z) < 6)) continue;
      const res = {};
      for (const key of ['forward', 'back']) {
        await g(([x, z, hd]) => { window.__tv.clear(x, z); window.__tv.put(x, z, hd); window.__game.step(10); }, [c.x, c.z, c.hd]);
        res[key] = await g(([key, n, x, z]) => { const G = window.__game, b = G.fordon('car'); G.setInput({ [key]: true }); G.step(n); G.setInput(null); return Math.hypot(b.pos.x - x, b.pos.z - z); }, [key, Math.round(SEK * 60), c.x, c.z]);
      }
      if (res.forward < 0.5 || res.back < 0.5) {
        found.push(c);
        console.log(`${c.x}, ${c.z}, ${c.hd}   mellan väggarna ${c.across} m   gas ${res.forward.toFixed(2)} m   back ${res.back.toFixed(2)} m`);
      }
    }
  }
  console.log(`${found.length} lägen`);
  await browser.close();
  process.exit(0);
}

// ---------------------------------------------------------------- GRAND=1: does it drive into alleys?
// From points every 6 m round GRAND_RUNT, eight headings each: W alone 4 s and S alone 4 s. Counted: the runs where
// the car came more than 2 m from where it started into a place narrower than 3.3 m walkable along some line (an
// alley it drove into), where its middle at some time read as too narrow (vehicles.js _wide false: also a car that
// turns beside a wall), and where a corner went beyond a wall.
if (process.env.GRAND === '1') {
  const C = (process.env.GRAND_RUNT || '-149,15;-76,13;75,182;-40,60;100,130;20,100').split(';').map((s) => s.split(',').map(Number));
  let runs = 0, alley = 0, into = 0, bey = 0, still = 0; const where = [];
  for (const [cx, cz] of C) {
    await g(([x, z]) => window.__game.teleport(x, z, 0), [cx, cz]);
    await ready();
    const pts = await g(([cx, cz]) => {
      const nav = window.__dbg.level.nav, b = window.__game.fordon('car'), out = [];
      for (let x = cx - 24; x <= cx + 24; x += 6) for (let z = cz - 24; z <= cz + 24; z += 6) for (let hd = -180; hd < 180; hd += 45) {
        const h = hd * Math.PI / 180, k = nav.index(x, z);
        if (k < 0 || !(nav.mask[k] & 1) || !b._fits(nav, x, z, h) || b._wide(nav, x, z, Math.cos(h), Math.sin(h)) === false) continue;
        out.push([x, z, hd]);
      }
      return out;
    }, [cx, cz]);
    for (const [x, z, hd] of pts) for (const key of ['forward', 'back']) {
      const r = await g(([x, z, hd, key]) => {
        const G = window.__game, T = window.__tv;
        T.clear(x, z); T.put(x, z, hd); G.step(6);
        let alley = false, bey = false, deep = 0;
        for (let f = 0; f < 240; f++) {
          G.setInput({ [key]: true }); G.step(1, 1 / 60, false);
          const s = T.state();
          if (s.here === false) alley = true;
          if (s.beyond) bey = true;
          // (in a narrow place whatever way the car points: how far from where it started)
          if (f % 6 === 5 && T.narrowest(s.x, s.z) < 3.3) deep = Math.max(deep, Math.hypot(s.x - x, s.z - z));
        }
        G.setInput(null);
        const s = T.state();
        return { alley, bey, deep, far: Math.hypot(s.x - x, s.z - z), end: [+s.x.toFixed(1), +s.z.toFixed(1)] };
      }, [x, z, hd, key]);
      runs++; if (r.alley) alley++; if (r.bey) bey++; if (r.far < 0.3) still++;
      if (r.deep > 2) { into++; where.push(`${x},${z},${hd} ${key === 'back' ? 'S' : 'W'} -> ${r.end} (${r.deep.toFixed(1)} m)`); }
    }
    console.log(`runt (${cx}, ${cz}): ${pts.length} lägen`);
  }
  console.log(`${runs} körningar (W eller S ensam, 4 s): mer än 2 m in i en för smal gata ${into}, mitten någon gång på en plats som läses som för smal ${alley}, hörn bortom en vägg ${bey}, under 0,3 m ${still}`);
  for (const w of where) console.log('  ' + w);
  await browser.close();
  process.exit(0);
}

// ---------------------------------------------------------------- the places, W and S
// (PEK=1: the stick as a finger holds it, 8 degrees off straight ahead, and pulled straight back)
const A8 = 8 * Math.PI / 180;
const INPUT = process.env.PEK === '1'
  ? { forward: { stick: { x: Math.sin(A8) * 0.6, y: Math.cos(A8) * 0.6, m: 0.6 } }, back: { stick: { x: -Math.sin(A8) * 0.6, y: -Math.cos(A8) * 0.6, m: 0.6 } } }
  : { forward: { forward: true }, back: { back: true } };
const rows = [];
let alleys = 0, beyond = 0, jumps = 0, shakes = 0;
for (let i = 0; i < PLACES.length; i++) {
  const [name, X, Z, HD] = PLACES[i];
  const row = { name, at: `${X}, ${Z}, ${HD}` };
  for (const [key, label] of [['forward', 'gas'], ['back', 'back']]) {
    await g(([x, z]) => window.__game.teleport(x, z, 0), [X, Z]);
    await ready();
    const fit = await g(([x, z, hd]) => { window.__tv.clear(x, z); const f = window.__tv.put(x, z, hd); window.__game.step(10); return { ...f, ...window.__tv.state(), fwd: window.__tv.reads(1), bwd: window.__tv.reads(-1) }; }, [X, Z, HD]);
    if (key === 'forward') {
      row.fits = fit.fits; row.free = `${fit.ahead == null ? '>9' : (fit.ahead - 1.76).toFixed(2)} / ${fit.behind == null ? '>9' : (fit.behind - 1.76).toFixed(2)}`;
      if (SPAR === i) console.log(`# ${name}: ryms ${fit.fits}, vägg framför mitten ${fit.ahead}, bakom ${fit.behind}, höger ${fit.right}, vänster ${fit.left}; här bred nog ${fit.here}\n#   regeln läser framåt ${JSON.stringify(fit.fwd)}\n#   regeln läser bakåt ${JSON.stringify(fit.bwd)}`);
    }
    const shots = SHOTS && SHOT_OF.has(i);
    let n = 0, far = 0, pathLen = 0, maxStep = 0, maxTurn = 0, wasBeyond = false, wasAlley = false, prev = fit, firstMove = null, shook = 0, last = false;
    const trail = [[fit.x, fit.z]];
    const frames = Math.round(SEK * 60);
    const shot = async () => {
      await g(([x, z, up]) => { const G = window.__game, gy = G.ground(x, z); G.pinCam([x + 0.01, gy + up, z + 0.4], [x, gy + 0.3, z]); G.draw(); G.draw(); }, [X, Z, UP]);
      await page.screenshot({ path: path.join(SHOTS, `${String(i).padStart(2, '0')}_${label}_${String(n++).padStart(2, '0')}.png`) });
      await g(() => window.__game.pinCam(null));
    };
    if (shots) await shot();
    for (let f = 1; f <= frames; f++) {
      const s = await g(([key, input, spar]) => { const G = window.__game; G.setInput(input); G.step(1, 1 / 60, false); const o = window.__tv.state(); if (spar) o.reads = window.__tv.reads(key === 'back' ? -1 : 1); return o; }, [key, INPUT[key], SPAR === i]);
      const step = Math.hypot(s.x - prev.x, s.z - prev.z), tr = Math.abs(turn(s.hd, prev.hd));
      pathLen += step; maxStep = Math.max(maxStep, step); maxTurn = Math.max(maxTurn, tr);
      far = Math.hypot(s.x - X, s.z - Z);
      wasBeyond = wasBeyond || s.beyond; wasAlley = wasAlley || s.here === false;
      // shaking as the collision judge counts it (kollision.mjs): over 0.4 s the way it went against how far it came
      trail.push([s.x, s.z]);
      if (trail.length > 24) {
        let way = 0;
        for (let k = trail.length - 23; k < trail.length; k++) way += Math.hypot(trail[k][0] - trail[k - 1][0], trail[k][1] - trail[k - 1][1]);
        const t0 = trail[trail.length - 24], net = Math.hypot(s.x - t0[0], s.z - t0[1]);
        last = way > 0.12 && net < way * 0.5;
        if (last) shook++;
      }
      if (firstMove == null && far > 0.3) firstMove = f / 60;
      if (SPAR === i) console.log(`${label} ${String(f).padStart(3)} (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) hd ${s.hd.toFixed(1)} v ${s.v.toFixed(2)}${s.narrow ? ' trångt' : ''}${s.beyond ? ' HÖRN BORTOM VÄGG' : ''}${s.here === false ? ' i för smal gata' : ''} läser ${s.reads.map((r) => `${r.d}:${r.w ? Math.min(...r.w) : 'vägg'}`).join(' ')}`);
      prev = s;
      if (shots && f % 12 === 0) await shot();
    }
    await g(() => window.__game.setInput(null));
    const end = prev;
    row[label] = { far, pathLen, turned: turn(end.hd, HD), maxStep, maxTurn, shook, last, beyond: wasBeyond, alley: wasAlley, riding: end.riding, firstMove, end: `${end.x.toFixed(2)}, ${end.z.toFixed(2)}` };
    if (wasAlley) alleys++;
    if (wasBeyond) beyond++;
    if (shook) shakes++;
    if (maxStep > 0.2 || maxTurn > 4) jumps++;      // (3.5 m/s backing is 0.06 m a frame, 10 m/s 0.17; TURN_STILL 55 deg/s is 0.9 a frame)
  }
  rows.push(row);
}
const f2 = (v) => v.toFixed(2);
console.log(`| # | Läge (x, z, riktning) | Ryms | Fritt fram / bak (m) | Gas ${SEK} s: m (vriden, första rörelse) | Back ${SEK} s: m (vriden, första rörelse) |`);
console.log('|---|---|---|---|---|---|');
rows.forEach((r, i) => {
  const c = (q) => `${f2(q.far)} (${q.turned.toFixed(0)}°, ${q.firstMove == null ? 'aldrig' : q.firstMove.toFixed(1) + ' s'})${q.alley ? ' LÄST SOM SMALT' : ''}${q.beyond ? ' HÖRN BORTOM VÄGG' : ''}${q.shook ? ' DARRAR' + (q.last ? ' (ÄN I SLUTET)' : '') : ''}${q.riding ? '' : ' UR BILEN'}`;
  console.log(`| ${i} | ${r.name} (${r.at}) | ${r.fits ? 'ja' : 'nej'} | ${r.free} | ${c(r.gas)} | ${c(r.back)} |`);
});
const all = rows.flatMap((r) => [r.gas, r.back]);
const moved = all.filter((q) => q.far >= 1).length, still = all.filter((q) => q.far < 0.3).length;
const worstStep = Math.max(...all.map((q) => q.maxStep)), worstTurn = Math.max(...all.map((q) => q.maxTurn));
console.log(`\n${all.length} försök (${rows.length} lägen, gas och back var för sig, ${SEK} s): minst 1 m ${moved}, under 0,3 m ${still}, kortast ${f2(Math.min(...all.map((q) => q.far)))} m, median ${f2(all.map((q) => q.far).sort((a, b) => a - b)[all.length >> 1])} m`);
console.log(`mitten någon gång på en plats som läses som för smal ${alleys}, hörn bortom en vägg ${beyond}, darrar (kollisionsdomarens mått, något fönster om 0,4 s) ${shakes}, hopp (över 0,2 m eller 4 grader i en bildruta) ${jumps}; längsta steg i en bildruta ${f2(worstStep)} m, största vridning ${worstTurn.toFixed(2)} grader`);
await browser.close();
process.exit(0);
