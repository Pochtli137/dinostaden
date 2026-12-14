// The bicycle as a child plays it (docs/cykel.md): from the start on foot to Gamla Stans Cykel on
// Lilla Nygatan, onto a bicycle, a loop up Kåkbrinken (a hill of 13 % in an alley 2.4 m wide) to
// Stortorget (an open place), round it, down again and back along Yxsmedsgränd and Lilla Nygatan,
// off, in through a door and out, and onto the bicycle again. Played headless with real keys
// (Playwright) or with fingers (CDP touch, iPad size); nothing is teleported in the main run.
//   scripts/slot.sh node scripts/cykel_spel.mjs                 (from web/, the test server up)
//   URL=http://127.0.0.1:5195  PEK=1 (fingers)  HJALTE=kille  BILDER=0 (no pictures)  FART=lugn (never Shift)
// It measures: her speed on the bicycle against her running, that she never stands stuck and never
// passes through a wall (every 0.05 s of the ride: a clear line from the last place to this one,
// the wheels on her side of the walls, the ground walkable), how far her feet and hands are from
// the pedals and grips, that the bicycle stands where she left it, and that the page threw nothing.
// After the main run, with the game's hooks: off by herself at a door, with people following her
// and at the ferry's gangway; a bite slows her; someone in her way steps aside; the fire key rings the bell and shoots nothing.
// Pictures (blender/cache/cykel/<tangent|pek>[_kille]/): the game's own camera every 0.5 s of the
// mounting, the first pedalling, the alley, the square and the dismounting, and at the same instants
// a pinned view from the side and from behind for the mounting, a crank's turn, a turn and the
// dismounting (..._sida.png, ..._bak.png). `python3 tools/figures/cykel_blad.py` makes sheets of them.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const PEK = process.env.PEK === '1', HERO = process.env.HJALTE === 'kille' ? 'kille' : 'tjej';
const SHOTS = process.env.BILDER !== '0', CALM = process.env.FART === 'lugn';
const OUT = path.resolve(here, '../../blender/cache/cykel', (PEK ? 'pek' : 'tangent') + (HERO === 'kille' ? '_kille' : '') + (process.env.TAG ? '_' + process.env.TAG : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const LOGF = path.join(OUT, 'logg.txt');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOGF, s + '\n'); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: W, height: H }, ...(PEK ? { hasTouch: true, deviceScaleFactor: 1 } : {}) });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
page.on('response', (r) => { if (r.status() === 404) errors.push('404: ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
const cdp = await context.newCDPSession(page);
const g = (fn, arg) => page.evaluate(fn, arg);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FEL  ') + name + (detail ? '  ' + detail : '')); };
// a frame that throws ends the run as a failure, with where it threw
const step = (n = 1) => g((k) => { window.__game.step(k); }, n).catch(async (e) => {
  log(`FEL  en bildruta kastade: ${String(e.message || e).split('\n').slice(0, 4).join(' | ')}`);
  await page.screenshot({ path: path.join(OUT, 'kastade.png') }).catch(() => {});
  await browser.close();
  process.exit(1);
});
let shotN = 0;
const shot = async (name) => { if (!SHOTS) return; await page.screenshot({ path: path.join(OUT, `${String(shotN++).padStart(3, '0')}_${name}.png`) }); };
// the same instant from the side and from behind, the camera pinned by the bicycle (nothing steps between)
async function duo(name) {
  if (!SHOTS) return;
  const n = String(shotN++).padStart(3, '0');
  for (const [tag, ox, oz, y, ty] of [['sida', 3.0, 0.15, 1.05, 0.8], ['bak', 0.25, -3.1, 1.5, 0.85]]) {
    await g(([ox, oz, y, ty]) => {
      const G = window.__game, b = G.bike(), h = b.heading * Math.PI / 180;
      const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h), gy = G.ground(b.x, b.z);
      // (the side with room: the right, or the left when a wall stands in the way)
      let sx = ox; if (ox > 1 && !G.los(b.x, b.z, b.x + rx * ox, b.z + rz * ox)) sx = -ox;
      G.pinCam([b.x + rx * sx + fx * oz, gy + y, b.z + rz * sx + fz * oz], [b.x, gy + ty, b.z]);
      G.draw();
    }, [ox, oz, y, ty]);
    await page.screenshot({ path: path.join(OUT, `${n}_${name}_${tag}.png`) });
  }
  await g(() => { window.__game.pinCam(null); window.__game.draw(); });
}

// ---------------------------------------------------------------- input: keys or fingers
const held = new Set();
async function keys(want) {
  for (const k of [...held]) if (!want.has(k)) { held.delete(k); await page.keyboard.up(k); }
  for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); }
}
const fingers = new Map();
async function touch(type, id, x, y) {
  x = Math.round(Math.max(1, Math.min(W - 1, x))); y = Math.round(Math.max(1, Math.min(H - 1, y)));
  if (type === 'end') fingers.delete(id); else fingers.set(id, { x, y, id });
  const pts = [...fingers.values()].map((f) => ({ x: f.x, y: f.y, id: f.id, radiusX: 10, radiusY: 10, force: 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: type === 'start' ? 'touchStart' : type === 'move' ? 'touchMove' : 'touchEnd', touchPoints: pts });
}
async function tap(x, y, id = 9) { await touch('start', id, x, y); await step(2); await touch('end', id, x, y); await step(1); }
const STICK = { x: () => W * 0.16, y: () => H * 0.7, reach: 56, id: 1, at: null };
// the stick toward a compass direction as the camera sees it; run: far out
async function stick(dirDeg, run, camYaw, riding) {
  const cx = STICK.x(), cy = STICK.y();
  if (dirDeg == null) { if (STICK.at) { await touch('end', STICK.id, STICK.at.x, STICK.at.y); STICK.at = null; } return; }
  let rel = ((dirDeg - camYaw + 540) % 360) - 180;
  if (!riding && Math.abs(rel) > 110) {
    // on foot the way behind her is a flick back and the thumb up again (re4.js: the quick turn)
    if (STICK.at) { await touch('end', STICK.id, STICK.at.x, STICK.at.y); STICK.at = null; }
    await touch('start', STICK.id, cx, cy); await step(1);
    await touch('move', STICK.id, cx, cy + STICK.reach); await step(24);
    await touch('end', STICK.id, cx, cy + STICK.reach); await step(6);
    return;
  }
  if (!riding) rel = Math.max(-70, Math.min(70, rel));
  const a = rel * Math.PI / 180, k = run ? 1.05 : 0.55;
  const x = cx + Math.sin(a) * STICK.reach * k, y = cy - Math.cos(a) * STICK.reach * k;
  if (!STICK.at) { await touch('start', STICK.id, cx, cy); await step(1); }
  await touch('move', STICK.id, x, y);
  STICK.at = { x, y };
}
async function stop() { if (PEK) await stick(null); else await keys(new Set()); }

// ---------------------------------------------------------------- the page's side
async function install() {
  await g(() => {
    const G = window.__game, D = window.__dbg;
    const hdg = (dx, dz) => ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
    const path = { key: null, dist: null };
    window.__hp = {
      snap() {
        const st = G.state(), h = D.hero, b = G.bike();
        const cd = D.camera.getWorldDirection(new D.THREE.Vector3());
        // the nearest person on the street to the bicycle's middle (m), while she rides
        let near = null;
        if (b.riding && D.crowd) for (const p of D.crowd.people) { if (!p.model.visible) continue; const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z); if (near == null || d < near) near = d; }
        return {
          phase: st.phase, t: st.t, inside: st.inside, hero: { x: h.pos.x, z: h.pos.z, hd: st.hero.heading, speed: st.hero.speed, health: st.hero.health },
          cam: { yaw: hdg(cd.x, cd.z), x: D.camera.position.x, z: D.camera.position.z }, bike: b, near, ui: G.touch(),
          // (a cell that only a thing in the street took is ground too: obstacles.js standOk)
          okHere: D.level.nav.ok(h.pos.x, h.pos.z, 1) || !!(D.level.nav.things && D.level.nav.things.floor(h.pos.x, h.pos.z)),
        };
      },
      // the wheels on her side of the walls: a clear line from the bicycle's middle to each wheel's hub
      wheels() {
        const b = G.bike(), h = b.heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
        return G.los(b.x, b.z, b.x + fx * 0.56, b.z + fz * 0.56) && G.los(b.x, b.z, b.x - fx * 0.54, b.z - fz * 0.54);
      },
      // The way she sees from where she stands (as scripts/gard_spel.mjs): a walk down a distance
      // field on the island's grid (hero cells with a cell's margin from the walls), the furthest
      // point of it within clear sight. mg 0: over every cell of hers, no margin (a doorway in a wall that
      // runs askew to the grid is too narrow for the margin: the way with it ends on either side of the door).
      way(gx, gz, steps = 32, mg = 1) {
        const nav = D.level.nav, h = D.hero;
        const Wd = nav.fw, Hd = nav.fh, m = nav.full, c = nav.cell, x0 = nav.fx0, z0 = nav.fz0;
        const idx = (x, z) => Math.floor((z - z0) / c) * Wd + Math.floor((x - x0) / c);
        const okc = mg ? (k) => (m[k] & 1) && (m[k - 1] & 1) && (m[k + 1] & 1) && (m[k - Wd] & 1) && (m[k + Wd] & 1) : (k) => (m[k] & 1) !== 0;
        const key = Math.round(gx * 4) + ',' + Math.round(gz * 4) + ',' + mg;
        if (path.key !== key) {
          const dist = path.dist && path.dist.length === Wd * Hd ? path.dist.fill(-1) : new Int32Array(Wd * Hd).fill(-1);
          const q = path.q && path.q.length === Wd * Hd ? path.q : new Int32Array(Wd * Hd);
          let g0 = idx(gx, gz);
          if (!okc(g0)) { let b = -1, bd = 1e9; const gi = Math.floor((gz - z0) / c), gj = Math.floor((gx - x0) / c); for (let di = -16; di <= 16; di++) for (let dj = -16; dj <= 16; dj++) { const k = (gi + di) * Wd + gj + dj; if (okc(k) && di * di + dj * dj < bd) { bd = di * di + dj * dj; b = k; } } g0 = b; }
          let qh = 0, qt = 0;
          if (g0 >= 0) { dist[g0] = 0; q[qt++] = g0; }
          const bx0 = Math.floor((Math.min(gx, h.pos.x) - 140 - x0) / c), bx1 = Math.floor((Math.max(gx, h.pos.x) + 140 - x0) / c);
          const bz0 = Math.floor((Math.min(gz, h.pos.z) - 140 - z0) / c), bz1 = Math.floor((Math.max(gz, h.pos.z) + 140 - z0) / c);
          while (qh < qt) {
            const k = q[qh++], x = k % Wd, y = (k - x) / Wd, dk = dist[k] + 1;
            if (x <= bx0 || x >= bx1 || y <= bz0 || y >= bz1) continue;
            for (const nk of [k + 1, k - 1, k + Wd, k - Wd]) { if (dist[nk] >= 0 || !okc(nk)) continue; dist[nk] = dk; q[qt++] = nk; }
          }
          path.key = key; path.dist = dist; path.q = q;
        }
        const dist = path.dist;
        let k = idx(h.pos.x, h.pos.z);
        const cxz = (kk) => [x0 + (kk % Wd + 0.5) * c, z0 + (Math.floor(kk / Wd) + 0.5) * c];
        let entry = null;
        // (off the way's cells: the nearest of them in a clear line. A cell that only a thing took, a pot by a door or a
        // chair inside it, is ground she stands on (obstacles.js standOk) where her circle is clear of the thing: with
        // the nav's own line there was no way from such a cell, and she walked straight at the goal, into the wall)
        const T = nav.things, lineOk = (ax, az, bx, bz) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (c * 0.5))); for (let s = 1; s <= n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n; if (!nav.ok(x, z, 1) && !(T && T.floor(x, z) && !T.blocked(x, z, 0.3))) return false; } return true; };
        if (dist[k] < 0) {
          let b = -1, bd = 1e9; const hi = Math.floor((h.pos.z - z0) / c), hj = Math.floor((h.pos.x - x0) / c);
          for (let di = -8; di <= 8; di++) for (let dj = -8; dj <= 8; dj++) { const kk = (hi + di) * Wd + hj + dj, [ex, ez] = cxz(kk); if (dist[kk] >= 0 && di * di + dj * dj < bd && lineOk(h.pos.x, h.pos.z, ex, ez)) { bd = di * di + dj * dj; b = kk; } }
          if (b < 0) return null;
          k = b; const [ex, ez] = cxz(b); entry = { x: ex, z: ez };
        }
        const left = dist[k] * c;
        let best = entry;
        for (let s = 0; s < steps; s++) {
          let nb = -1, nd = dist[k];
          for (const nk of [k + 1, k - 1, k + Wd, k - Wd, k + Wd + 1, k + Wd - 1, k - Wd + 1, k - Wd - 1]) if (dist[nk] >= 0 && dist[nk] < nd) { nd = dist[nk]; nb = nk; }
          if (nb < 0) break;
          k = nb;
          const x = x0 + (k % Wd + 0.5) * c, z = z0 + (Math.floor(k / Wd) + 0.5) * c;
          if (nav.gridLos(h.pos.x, h.pos.z, x, z, 1)) best = { x, z };
          else if (best) break;
        }
        return best ? { x: best.x, z: best.z, left } : null;
      },
      touchUi() { return G.touch(); },
    };
  });
}
const snap = () => g(() => window.__hp.snap());
const hdgTo = (a, x, z) => ((Math.atan2(x - a.x, -(z - a.z)) * 180 / Math.PI) + 360) % 360;
const turn = (want, have) => ((want - have + 540) % 360) - 180;

// ---------------------------------------------------------------- on foot
const foot = { top: 0, n: 0 };
async function walkTo(x, z, { stopAt = 1.2, slow = false, maxS = 90, name = '' } = {}) {
  let last = null, stuck = 0;
  for (let i = 0; i < maxS * 10; i++) {
    const s = await snap(), h = s.hero, d = Math.hypot(x - h.x, z - h.z);
    if (s.bike.riding) break;
    foot.top = Math.max(foot.top, h.speed);
    if (d < stopAt) break;
    if (last && Math.hypot(h.x - last.x, h.z - last.z) < 0.02) stuck++; else stuck = 0;
    last = h;
    // (straight at it only in a clear line: 2.5 m from the point outside a door she may stand inside, beside the door)
    const near = d < 2.5 && await g(([a, c]) => window.__game.los(a.x, a.z, c[0], c[1]), [{ x: h.x, z: h.z }, [x, z]]);
    let w = near ? { x, z } : await g(([x, z]) => window.__hp.way(x, z) || window.__hp.way(x, z, 32, 0), [x, z]);
    const found = !!w;
    if (!w) w = { x, z };
    const want = hdgTo(h, w.x, w.z);
    if (PEK) await stick(want, !slow && d > 5, s.cam.yaw, false);
    else {
      const diff = turn(want, h.hd), k = new Set();
      if (Math.abs(diff) > 6) k.add(diff > 0 ? 'KeyD' : 'KeyA');
      if (Math.abs(diff) < 60) k.add('KeyW');
      if (Math.abs(diff) < 20 && d > 5 && !slow) k.add('ShiftLeft');
      await keys(k);
    }
    await step(6);
    if (name && i % 20 === 0) await shot(name);
    if (stuck > 60) { log(`      (står still på väg till ${x.toFixed(0)}, ${z.toFixed(0)}, vid ${h.x.toFixed(2)}, ${h.z.toFixed(2)}, ${near ? 'rakt på' : found ? 'vägen mot ' + w.x.toFixed(2) + ', ' + w.z.toFixed(2) : 'ingen väg'}, inne i ${s.inside})`); break; }
  }
  await stop(); await step(12);
  const s = await snap();
  return Math.hypot(x - s.hero.x, z - s.hero.z);
}

// ---------------------------------------------------------------- on the bicycle
// What the ride is judged by, gathered every 0.05 s.
const ride = { worst: [], samples: 0, top: 0, fast: [], through: [], offNav: 0, wheelOut: 0, stuck: 0, longestStill: 0, near: 99, bumps: 0, still: 0, d: 0, last: null, back: 0 };
async function sample(s, wantGo) {
  const b = s.bike;
  if (!b.riding) return;
  ride.samples++;
  ride.top = Math.max(ride.top, b.v);
  if (s.near != null) ride.near = Math.min(ride.near, s.near);
  if (!s.okHere) ride.offNav++;
  if ((b.fit.hand > 0.03 || b.fit.foot > 0.03) && ride.worst.length < 6) ride.worst.push({ hand: b.fit.hand, foot: b.fit.foot, steer: b.steer, lean: b.lean, v: b.v });
  if (!(await g(() => window.__hp.wheels()))) ride.wheelOut++;
  if (ride.last) {
    const clear = await g(([a, c]) => window.__game.los(a.x, a.z, c.x, c.z), [ride.last, { x: b.x, z: b.z }]);
    if (!clear) ride.through.push([+ride.last.x.toFixed(2), +ride.last.z.toFixed(2), +b.x.toFixed(2), +b.z.toFixed(2)]);
    ride.d += Math.hypot(b.x - ride.last.x, b.z - ride.last.z);
  }
  // still while she wants to go: a second of it and she backs out, as a child would
  if (wantGo && Math.abs(b.v) < 0.3) ride.still += 0.05; else ride.still = 0;
  ride.longestStill = Math.max(ride.longestStill, ride.still);
  ride.last = { x: b.x, z: b.z };
}
async function rideTo(x, z, { stopAt = 3.5, maxS = 60, name = '', every = 0, fast = !CALM, park = false } = {}) {
  let sinceShot = 0, gas = true;      // gas: the last thing she did was to pedal (turning on the spot without it is not standing stuck)
  for (let i = 0; i < maxS * 20; i++) {
    const s = await snap(), b = s.bike;
    if (!b.riding) { log(`      (av cykeln på väg till ${name || x.toFixed(0) + ', ' + z.toFixed(0)}: ${JSON.stringify(b.stats)})`); break; }
    const d = Math.hypot(x - b.x, z - b.z);
    await sample(s, gas);
    // (stopping by a place: she lets go of the stick, or brakes, as far ahead as the bicycle needs)
    if (d < (park ? Math.max(stopAt, (b.v * b.v) / (PEK ? 5.2 : 20) + 1.5) : stopAt)) break;
    // (straight at it only when she sees it: near the mouth of Kåkbrinken the place was 5 m off behind a corner)
    let w = d < 5 && await g(([a, c]) => window.__game.los(a.x, a.z, c[0], c[1]), [{ x: b.x, z: b.z }, [x, z]]) ? { x, z } : await g(([x, z]) => window.__hp.way(x, z, 40), [x, z]);
    if (!w) w = { x, z };
    const want = hdgTo(b, w.x, w.z), diff = turn(want, b.heading);
    const slowNear = park && d < 12;
    if (ride.still > 1.0) {
      // stuck against something: back a little, then on
      ride.stuck++;
      log(`      (stilla 1 s vid (${b.x}, ${b.z}), riktning ${b.heading}, ville mot ${want.toFixed(0)}, på väg till ${name})`);
      await shot('stilla');
      if (PEK) { await stick(null); await stick((b.heading + 180) % 360, false, s.cam.yaw, true); } else await keys(new Set(['KeyS']));
      await step(50);
      ride.still = 0; ride.back++;
      continue;
    }
    if (PEK) await stick(want, fast && !slowNear && Math.abs(diff) < 35, s.cam.yaw, true);
    else {
      const k = new Set();
      if (Math.abs(diff) > 4) k.add(diff > 0 ? 'KeyD' : 'KeyA');
      if (Math.abs(diff) < 80) k.add('KeyW');
      if (fast && !slowNear && Math.abs(diff) < 25 && d > 12) k.add('ShiftLeft');
      if (Math.abs(diff) > 100 && b.v > 3) { k.delete('KeyW'); k.add('KeyS'); }
      await keys(k);
      gas = k.has('KeyW');
      if (k.has('ShiftLeft') && Math.abs(diff) < 6) ride.fast.push(b.v);
    }
    if (PEK && fast && Math.abs(diff) < 6) ride.fast.push(b.v);
    await step(3);
    sinceShot += 3;
    if (every && sinceShot >= every) { sinceShot = 0; await shot(name); }
  }
}
// E, or the bicycle's touch button (the first time by a tap on the bicycle itself)
let tappedBike = false;
async function act(what) {
  if (!PEK) { await page.keyboard.press('KeyE'); await step(1); return 'E'; }
  const s = await snap();
  if (!s.bike.riding && !tappedBike && s.bike.target && s.bike.target.x > W * 0.5 + 10) { tappedBike = true; await tap(s.bike.target.x, s.bike.target.y + 30); return 'tryck på cykeln'; }
  if (!s.ui.bike) return 'ingen knapp';
  await tap(s.ui.bike.x, s.ui.bike.y);
  return 'knappen ' + s.ui.bikeLabel;
}

// ---------------------------------------------------------------- the run
const T0 = Date.now();
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&sido=0&farja=1&hjalte=${HERO}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase === 'play', null, { timeout: 180000 });
await install();
// no dinosaurs in the main run (a bite is tried at the end)
await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
if (PEK) await g(() => window.__game.touch(true));
for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await step(1); }
let s = await snap();
const SHOP = s.bike.shop;
log(`start: ${HERO}, ${PEK ? 'fingrar' : 'tangenter'}, hon står på (${s.hero.x.toFixed(1)}, ${s.hero.z.toFixed(1)}), cykeln vid affären (${SHOP.x.toFixed(1)}, ${SHOP.z.toFixed(1)}), ${Math.hypot(SHOP.x - s.hero.x, SHOP.z - s.hero.z).toFixed(0)} m bort`);
check('cykeln står vid affären från start, utan uppdrag', s.bike.ready && s.bike.on && s.bike.slot === 3, JSON.stringify({ slot: s.bike.slot, x: s.bike.x, z: s.bike.z }));
check('ingen E-ruta och ingen knapp på avstånd', !s.bike.prompt && !s.bike.label);

// ---- on foot to the shop
const left = await walkTo(SHOP.x + 1.4, SHOP.z - 0.6, { stopAt: 1.0, maxS: 120 });
s = await snap();
check('hon gick själv från start till affären', left < 2.2 && Math.hypot(s.hero.x - SHOP.x, s.hero.z - SHOP.z) < 2.6, `${left.toFixed(1)} m kvar, löpfarten som mest ${foot.top.toFixed(2)} m/s`);
await shot('vid_affaren');
check(PEK ? 'knappen Cykla syns vid cykeln' : 'E syns vid cykeln', PEK ? s.ui.bikeLabel === 'Cykla' : s.bike.prompt, JSON.stringify({ offer: s.bike.offer, prompt: s.bike.prompt, knapp: s.ui.bikeLabel }));

// ---- onto it: a picture every 0.1 s from the side and behind, and the game's own camera every 0.5 s
const how = await act();
for (let i = 0; i < 6; i++) { await step(6); await duo('pa'); }
s = await snap();
check(`hon tog cykeln (${how}) och sitter på den`, s.bike.riding && s.bike.k === 1, JSON.stringify({ riding: s.bike.riding, k: s.bike.k, seat: s.bike.seat }));
check('blastern är borta ur handen och Skjut har blivit Plinga', await g(() => { const h = window.__dbg.hero; return !h.pistol || !h.pistol.visible; }) && (!PEK || s.ui.fireLabel === 'Plinga'), PEK ? s.ui.fireLabel : '');
for (let i = 0; i < 3; i++) { await step(30); await shot('pa_kameran'); }

// ---- the loop
// Lilla Nygatan to Kåkbrinken, a picture every 0.5 s and a crank's turn frame by frame
const R = {
  kak0: [-141.5, 111.5], kak1: [-100.6, 74.6], kak2: [-61.6, 40.0], kakTop: [-25.5, 17.8],
  torg: [[-12, 2], [4, -12], [16, 0], [6, 12], [-10, 8]],
  vaster: [-80.5, 24.5], yx1: [-119.9, 51.0], yx2: [-161.5, 86.5], hem: [-121.5, 133.0],
};
await rideTo(R.kak0[0], R.kak0[1], { stopAt: 16, name: 'lilla_nygatan', every: 30 });
// (pedalling straight: eight instants 0.1 s apart, from the side and from behind)
if (PEK) await stick((await snap()).bike.heading, true, (await snap()).cam.yaw, true); else await keys(new Set(['KeyW']));
for (let i = 0; i < 8; i++) { await step(6); await sample(await snap(), true); await duo('trampar'); }
// the turn into Kåkbrinken, frame by frame
for (let i = 0; i < 6; i++) {
  s = await snap();
  const want = hdgTo(s.bike, R.kak1[0], R.kak1[1]);
  if (PEK) await stick(want, false, s.cam.yaw, true); else { const d = turn(want, s.bike.heading); await keys(new Set(['KeyW', ...(Math.abs(d) > 4 ? [d > 0 ? 'KeyD' : 'KeyA'] : [])])); }
  await step(9); await sample(await snap(), true); await duo('svang');
}
await rideTo(R.kak1[0], R.kak1[1], { name: 'kakbrinken', every: 60 });
await rideTo(R.kak2[0], R.kak2[1], { name: 'kakbrinken', every: 60 });
s = await snap();
const y0 = await g(([x, z]) => window.__game.ground(x, z), [s.bike.x, s.bike.z]), d0 = ride.d, t0 = s.t;
await rideTo(R.kakTop[0], R.kakTop[1], { name: 'backen_upp', every: 30, stopAt: 3 });
s = await snap();
const y1 = await g(([x, z]) => window.__game.ground(x, z), [s.bike.x, s.bike.z]);
check('uppför backen i Kåkbrinkens smala del (2,4 m bred)', s.bike.riding && y1 - y0 > 4, `${(y1 - y0).toFixed(1)} m upp på ${(ride.d - d0).toFixed(0)} m och ${(s.t - t0).toFixed(1)} s (${((ride.d - d0) / (s.t - t0)).toFixed(1)} m/s i snitt)`);
for (const [i, p] of R.torg.entries()) await rideTo(p[0], p[1], { name: 'stortorget', every: 30, stopAt: 4 });
s = await snap();
check('runt Stortorget', s.bike.riding && Math.hypot(s.bike.x, s.bike.z) < 30, `(${s.bike.x.toFixed(0)}, ${s.bike.z.toFixed(0)})`);
const d1 = ride.d, t1 = s.t;
await rideTo(R.kakTop[0], R.kakTop[1], { name: 'stortorget', every: 60, stopAt: 4 });
await rideTo(R.kak2[0], R.kak2[1], { name: 'backen_ner', every: 30 });
s = await snap();
log(`      nerför backen: ${((ride.d - d1) / Math.max(0.1, s.t - t1)).toFixed(1)} m/s i snitt`);
await rideTo(R.vaster[0], R.vaster[1], { name: 'vasterlanggatan', every: 60 });
await rideTo(R.yx1[0], R.yx1[1], { name: 'yxsmedsgrand', every: 60 });
await rideTo(R.yx2[0], R.yx2[1], { name: 'yxsmedsgrand', every: 60 });
// home along Lilla Nygatan to the street in front of The Hairy Pig's door, and off
const pig = (await g(() => window.__game.interiors())).find((q) => q.id === 'the-hairy-pig');
const out = { x: pig.door[0] + (pig.door[0] - pig.mid[0]) * 1.6, z: pig.door[1] + (pig.door[1] - pig.mid[1]) * 1.6 };
await rideTo(out.x, out.z, { name: 'hem', every: 60, stopAt: 2.5, park: true });
// (she brakes: S, or the thumb off the stick)
if (PEK) await stick(null); else await keys(new Set(['KeyS']));
for (let i = 0; i < 60; i++) { await step(3); const b = (await snap()).bike; await sample(await snap(), false); if (Math.abs(b.v) < 0.3) break; }
await stop();
s = await snap();
const fastV = ride.fast.length ? ride.fast.slice().sort((a, b) => a - b)[Math.floor(ride.fast.length * 0.9)] : 0;
check('slingan cyklad: Lilla Nygatan, Kåkbrinken upp, Stortorget, ner, Yxsmedsgränd och hem', s.bike.riding && Math.hypot(s.bike.x - out.x, s.bike.z - out.z) < 8, `${ride.d.toFixed(0)} m, ${ride.samples} lägen, ${(Date.now() - T0) / 1000 | 0} s`);
check('märkbart snabbare än att springa', ride.top > foot.top * 1.2 && ride.top > 7.5 * 1.2, `cykeln som mest ${ride.top.toFixed(2)} m/s (på rakorna ${fastV.toFixed(1)}), hon springer ${foot.top.toFixed(2)} m/s: ${(ride.top / Math.max(foot.top, 7.5)).toFixed(2)} gånger`);
check('aldrig genom en vägg', ride.through.length === 0 && ride.wheelOut === 0, `${ride.through.length} steg genom en vägg, ${ride.wheelOut} lägen med ett hjul bortom en vägg${ride.through.length ? ' ' + JSON.stringify(ride.through.slice(0, 3)) : ''}`);
check('alltid på mark hon kan stå på', ride.offNav === 0, `${ride.offNav} lägen utanför`);
check('fastnade aldrig', ride.stuck === 0, `${ride.stuck} gånger stilla över 1 s med gasen i, längsta stund stilla ${ride.longestStill.toFixed(2)} s, dunsar ${s.bike.stats.bumps}`);
check('fötterna på pedalerna och händerna på handtagen hela vägen', s.bike.fit.maxFoot < 0.03 && s.bike.fit.maxHand < 0.03, `som mest ${(s.bike.fit.maxFoot * 100).toFixed(1)} cm från pedalen och ${(s.bike.fit.maxHand * 100).toFixed(1)} cm från handtaget${ride.worst.length ? ' ' + JSON.stringify(ride.worst) : ''}`);
log(`      folket: närmast cykelns mitt ${ride.near === 99 ? 'ingen i närheten' : ride.near.toFixed(2) + ' m'}, ringklockan ${s.bike.stats.bells} gånger`);

// ---- off: frame by frame, and the bicycle stays
await duo('fore_av');
const how2 = await act();
for (let i = 0; i < 5; i++) { await step(5); await duo('av'); }
await step(20);
s = await snap();
const left0 = { x: s.bike.x, z: s.bike.z, heading: s.bike.heading };
check(`hon klev av (${how2}) och står bredvid cykeln`, !s.bike.riding && s.bike.k === 0 && Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z) < 1.2 && s.okHere, `${Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z).toFixed(2)} m från den`);
await shot('avstigen');

// ---- in through the door and out again, and the bicycle is where she left it
await walkTo(pig.door[0], pig.door[1], { stopAt: 0.8, slow: true });
const inX = pig.mid[0] + (pig.mid[0] - pig.door[0]) * 1.7, inZ = pig.mid[1] + (pig.mid[1] - pig.door[1]) * 1.7;
await walkTo(inX, inZ, { stopAt: 0.9, slow: true, maxS: 20 });
s = await snap();
check('in genom dörren till The Hairy Pig, till fots', s.inside === 'the-hairy-pig' && !s.bike.riding, `inne i ${s.inside}`);
check('ingen cykel att ta där inne', !s.bike.offer && !s.bike.prompt);
await shot('inne');
await walkTo(pig.door[0], pig.door[1], { stopAt: 0.8, slow: true, maxS: 20 });
await walkTo(left0.x + (pig.door[0] - pig.mid[0]) * 0.5, left0.z + (pig.door[1] - pig.mid[1]) * 0.5, { stopAt: 1.2, slow: true, maxS: 20 });
s = await snap();
check('hon kom inte upp på cykeln av misstag (spakens tumme nära den)', !s.bike.riding && s.bike.stats.mounts === 1, JSON.stringify(s.bike.stats));
check('cykeln står kvar där hon lämnade den', Math.hypot(s.bike.x - left0.x, s.bike.z - left0.z) < 0.01 && Math.abs(turn(s.bike.heading, left0.heading)) < 0.1, `(${s.bike.x}, ${s.bike.z}) mot (${left0.x}, ${left0.z})`);
const how3 = await act();
await step(40);
s = await snap();
check(`hon tog den igen (${how3})`, s.bike.riding && s.bike.stats.mounts === 2, JSON.stringify(s.bike.stats));
await shot('pa_igen');
// a little way, off, and away on foot: a new one stands at the shop
if (PEK) await stick(s.bike.heading, false, s.cam.yaw, true); else await keys(new Set(['KeyW']));
await step(90); await stop(); await step(60);
await act(); await step(40);
s = await snap();
const lost = { x: s.bike.x, z: s.bike.z };
await walkTo(SHOP.x + 1.4, SHOP.z - 0.6, { stopAt: 1.0, maxS: 60 });
s = await snap();
if (Math.hypot(lost.x - SHOP.x, lost.z - SHOP.z) > 6) {
  check('vid affären finns en ny cykel när hennes står någon annanstans', s.bike.offer === 'shop' || s.bike.offer === 'own', JSON.stringify({ offer: s.bike.offer }));
  const c0 = s.bike.colour;
  await act(); await step(40);
  s = await snap();
  check('hon tog en ny, i nästa färg', s.bike.riding && (s.bike.colour !== c0 || s.bike.stats.mounts === 3), JSON.stringify({ colour: s.bike.colour, mounts: s.bike.stats.mounts }));
  await shot('ny_cykel');
} else log('      (cykeln stod för nära affären för att pröva en ny)');

// ---------------------------------------------------------------- what takes her off by itself (the game's hooks)
// (fingers up and keys up; these are the rules, tried once each through the hooks)
await stop(); await step(10);
const G = (fn, a) => g(fn, a);
const events = async () => (await G(() => window.__game.events())).filter((e) => e.type === 'bike');
await events();
s = await snap();
if (!s.bike.riding) { await G(() => window.__game.bikeAct()); await step(40); }
// the fire key rings the bell and shoots nothing
const darts0 = await G(() => JSON.stringify(window.__game.state().darts));
await G(() => window.__game.setInput({ fire: true })); await step(20); await G(() => window.__game.setInput(null));
let ev = await events();
check('skjutknappen plingar och skjuter inget från cykeln', ev.some((e) => e.name === 'bell') && darts0 === await G(() => JSON.stringify(window.__game.state().darts)), JSON.stringify(ev.map((e) => e.name)));
// a bite: she stays on and loses speed
await G(() => window.__game.setInput({ forward: true })); await step(90);
const vb = (await snap()).bike.v;
await G(() => window.__game.hurt(5)); await step(2);
ev = await events(); s = await snap();
check('ett bett: hon sitter kvar och tappar fart', s.bike.riding && ev.some((e) => e.name === 'bitten') && s.bike.v < vb * 0.7, `${vb.toFixed(1)} till ${s.bike.v.toFixed(1)} m/s, hälsan ${s.hero.health.toFixed(0)}`);
await G(() => window.__game.setInput(null)); await step(120);
if ((await snap()).bike.riding) { await G(() => window.__game.bikeAct()); await step(60); }
// people who follow her: no bicycle (they cannot keep up)
const esc = await G(() => { const c = window.__dbg.crowd, was = c.followers; c.followers = [{ state: 'escort' }]; const b = window.__game.bike(); const took = window.__game.bikeAct(); c.followers = was; return { blocked: b.blocked, offer: b.offer, took }; });
check('med ett följe efter sig går cykeln inte att ta', esc.blocked === 'escort' && !esc.offer && !esc.took, JSON.stringify(esc));
await G(() => window.__game.bikeAct()); await step(40);
const esc2 = await G(() => { const c = window.__dbg.crowd, was = c.followers; c.followers = [{ state: 'escort' }]; window.__game.step(2); c.followers = was; return window.__game.bike().riding; });
ev = await events();
check('när ett följe går med henne kliver hon av', esc2 === false && ev.some((e) => e.name === 'dismount' && e.why === 'escort'), JSON.stringify(ev.map((e) => e.name + (e.why ? ':' + e.why : ''))));
// a door: she rides at it, the bicycle brakes, and she is off outside it
const door = await G((id) => { const G = window.__game, it = G.interiors().find((q) => q.id === id); const ox = it.door[0] - it.mid[0], oz = it.door[1] - it.mid[1], l = Math.hypot(ox, oz);
  const x = it.mid[0] + ox / l * 7, z = it.mid[1] + oz / l * 7, hd = (Math.atan2(-ox, oz) * 180 / Math.PI + 360) % 360;
  window.__game.cykeln().park({ x, z, heading: hd * Math.PI / 180 }); G.teleport(x + 0.6, z + 0.6, hd); G.step(5); const took = G.bikeAct(); G.step(40); return { took, hd }; }, 'the-hairy-pig');
await G(() => window.__game.setInput({ forward: true, sprint: true }));
for (let i = 0; i < 60; i++) { await step(6); if (!(await snap()).bike.riding) break; }
await G(() => window.__game.setInput(null)); await step(30);
ev = await events(); s = await snap();
const bikeIn = await G(() => { const b = window.__game.bike(); return window.__game.interiorAt(b.x, b.z); });
check('rakt mot en dörr: cykeln bromsar och hon kliver av själv, cykeln står kvar ute', door.took && !s.bike.riding && !bikeIn && ev.some((e) => e.name === 'dismount' && e.why === 'door'), JSON.stringify({ why: ev.filter((e) => e.name === 'dismount').map((e) => e.why), cykeln: [s.bike.x, s.bike.z], inne: s.inside }));
await shot('vid_dorren');
// someone standing in her way, put there (people.js place()): in the open street in front of her on
// Lilla Nygatan, and in the narrowest part of Kåkbrinken (2.4 m between the walls), 11 m ahead
for (const [street, label] of [['Lilla Nygatan', 'på öppen gata'], ['Kåkbrinken', 'i en gränd på 2,4 m']]) {
  s = await snap();
  if (s.bike.riding) { await G(() => window.__game.bikeAct()); await step(40); }
  const at = await G((street) => {
    const D = window.__dbg, st = D.level.data.streets.find((q) => q.name === street), P = st.polyline;
    // the person where the street is narrowest (Kåkbrinken), or by its crossing with Kåkbrinken (Lilla Nygatan)
    let k = 0;
    if (street === 'Kåkbrinken') { let w = 1e9; st.widths.forEach((v, i) => { if (v && v < w && i > 12) { w = v; k = i; } }); }
    else { let d = 1e9; P.forEach((q, i) => { const dd = Math.hypot(q[0] + 150, q[1] - 101); if (dd < d) { d = dd; k = i; } }); }
    let j = k, len = 0;
    while (j > 0 && len < 11) { len += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]); j--; }
    return { px: P[k][0], pz: P[k][1], x: P[j][0], z: P[j][1], width: st.widths[k], hd: (Math.atan2(P[k][0] - P[j][0], -(P[k][1] - P[j][1])) * 180 / Math.PI + 360) % 360 };
  }, street);
  await G((w) => { window.__game.teleport(w.x - 0.4, w.z + 0.4, w.hd); }, at);
  for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await step(1); }
  const set = await G((w) => {
    const G = window.__game, D = window.__dbg;
    const p = D.crowd.people.filter((q) => q.calm && !q.inside && !q.leader && !q.ring && q.kind !== 'shopkeeper' && q.kind !== 'chat').sort((a, b) => Math.hypot(a.pos.x - w.px, a.pos.z - w.pz) - Math.hypot(b.pos.x - w.px, b.pos.z - w.pz))[0];
    if (!p) return null;
    p.place(w.px, w.pz, 0); p.state = 'pause'; p.until = 1e9; p.model.visible = true;      // (stands until the check is over)
    G.cykeln().park({ x: w.x, z: w.z, heading: w.hd * Math.PI / 180 }); G.step(3);
    const took = G.bikeAct(); G.step(30);
    return { id: p.id, took };
  }, at);
  if (!set || !set.took) { log(`      (ingen att ställa ${label}: inte prövat) ${JSON.stringify(set)} ${JSON.stringify((await snap()).bike)}`); continue; }
  await events();
  await G(() => window.__game.setInput({ forward: true, sprint: true }));
  let minD = 99, minV = 99, maxV = 0, moved = 0, passed = false, still = 0, longest = 0;
  for (let i = 0; i < 360 && !passed; i++) {
    await step(2);
    const q = await G(([id, w]) => { const b = window.__game.bike(), p = window.__dbg.crowd.people.find((q) => q.id === id); const h = b.heading * Math.PI / 180;
      const dx = p.pos.x - b.x, dz = p.pos.z - b.z;
      return { riding: b.riding, v: b.v, d: Math.hypot(dx, dz), ahead: dx * Math.sin(h) - dz * Math.cos(h), lat: dx * Math.cos(h) + dz * Math.sin(h), m: Math.hypot(p.pos.x - w.px, p.pos.z - w.pz) }; }, [set.id, at]);
    if (!q.riding) break;
    minD = Math.min(minD, q.d); maxV = Math.max(maxV, q.v); moved = Math.max(moved, q.m);
    if (q.d < 5) minV = Math.min(minV, q.v);
    if (q.v < 0.3 && i > 20) still += 2 / 60; else still = 0;
    longest = Math.max(longest, still);
    if (q.ahead < -1.5) passed = true;
    if (i % 12 === 0) await shot('folk');
  }
  await G(() => window.__game.setInput(null)); await step(20);
  await G((id) => { const p = window.__dbg.crowd.people.find((q) => q.id === id); if (p) p.until = 0; }, set.id);
  ev = await events();
  check(`någon står i vägen ${label}: hon plingar, bromsas, kommer förbi och kör inte igenom`, passed && ev.some((e) => e.name === 'bell') && minD > 0.55 && minV < maxV - 1.5 && longest < 1,
    `${street}${at.width ? ', ' + at.width + ' m bred' : ''}: närmast ${minD.toFixed(2)} m från cykelns mitt, farten ${maxV.toFixed(1)} ner till ${minV.toFixed(1)} m/s, personen flyttade sig ${moved.toFixed(2)} m, plingade ${ev.filter((e) => e.name === 'bell').length} gånger, stilla som längst ${longest.toFixed(2)} s`);
}
// A dinosaur in her way, as the motorcycle's judge has it (fordon_spel.mjs) and on the same stretch of Stora Nygatan:
// a raptor put 30 m ahead runs at her, the two meet nose to nose, and she keeps the pedals down without steering.
// "Through" is measured between the line of the wheels, from the front tyre's end to the back tyre's (off the model:
// each wheel's middle along the heading and the tyre's radius, 0.895 m ahead of the bicycle's middle and 0.875 m
// behind), and the animal's body, the capsule along its spine that the game keeps things out of (dinos.js bodyPush,
// half a metre wide): 0 or less and a wheel is in the animal. The people on the street are left as they are.
// docs/cykel.md "Cykeln och en dinosaurie i vägen"; the same meeting 40 times: moto_dino_prov.mjs with FORDON=bike.
{
  s = await snap();
  if (s.bike.riding) { await G(() => window.__game.bikeAct()); await step(40); }
  const O = { x: -60, z: 124, hd: 321 };
  await G((o) => { const G = window.__game, h = o.hd * Math.PI / 180; G.clearDinos(); G.cykeln().park({ x: o.x, z: o.z, heading: h }); G.teleport(o.x - Math.cos(h) * 1.2, o.z - Math.sin(h) * 1.2, o.hd); }, O);
  for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await step(1); }
  await step(6);
  const E = await G(() => {
    const v = window.__game.cykeln(); v.root.updateMatrixWorld(true);
    const fx = Math.sin(v.heading), fz = -Math.cos(v.heading), al = (o) => { const e = o.matrixWorld.elements; return (e[12] - v.pos.x) * fx + (e[14] - v.pos.z) * fz; };
    return { nose: al(v.parts.wheelF) + v.G.WHEEL_R, tail: -al(v.parts.wheelR) + v.G.WHEEL_R };
  });
  const took = await G(() => window.__game.bikeAct()); await step(45);
  const dn = await G((o) => { const G = window.__game, h = o.hd * Math.PI / 180; const d = G.spawnDino('raptor', o.x + Math.sin(h) * 30, o.z - Math.cos(h) * 30); return d ? (d.id ?? true) : null; }, O);
  if (took && dn != null && (await snap()).bike.riding) {
    // (the game keeps 0.1 m at the ends of the tyres, bike.js GEO.WHEELS; half of it is the limit, as the motorcycle's)
    const LIM = 0.05;
    const hp0 = (await snap()).hero.health;
    await G(() => window.__game.setInput({ forward: true, sprint: true }));
    let minB = 99, minD = 99, maxV = 0, vAt = 99, passed = false, time = 0, slow = 0, inT = 0, tired = null, on = true;
    for (let i = 0; i < 600 && !passed; i++) {
      await step(2);
      const q = await G((E) => { const b = window.__game.bike(), ds = (window.__dbg.dinos || []).filter((d) => !d.dead); let best = null; const h = b.heading * Math.PI / 180;
        const fx = Math.sin(h), fz = -Math.cos(h), P = [b.x - fx * E.tail, b.z - fz * E.tail], Q = [b.x + fx * E.nose, b.z + fz * E.nose];
        const ps = (p, a, c) => { const ux = c[0] - a[0], uz = c[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uz) / (ux * ux + uz * uz))); return Math.hypot(p[0] - a[0] - ux * t, p[1] - a[1] - uz * t); };
        const side = (a, c, p) => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]);
        for (const d of ds) { const dx = d.pos.x - b.x, dz = d.pos.z - b.z, dd = Math.hypot(dx, dz); if (best && dd >= best.d) continue;
          const k = d.kind, ex = Math.sin(d.heading), ez = -Math.cos(d.heading), ax = d.pos.x - ex * k.length * 0.3, az = d.pos.z - ez * k.length * 0.3;
          const vx = ex * (k.length * 0.3 + k.front * 0.8), vz = ez * (k.length * 0.3 + k.front * 0.8);
          // (the spine A..B against the bicycle's line P..Q: two segments, 0 where they cross)
          const A = [ax, az], B = [ax + vx, az + vz], cross = side(A, B, P) * side(A, B, Q) < 0 && side(P, Q, A) * side(P, Q, B) < 0;
          best = { d: dd, ahead: dx * fx + dz * fz, body: (cross ? 0 : Math.min(ps(A, P, Q), ps(B, P, Q), ps(P, A, B), ps(Q, A, B))) - k.width * 0.5, rest: (d.restUntil || 0) > window.__dbg.G.t }; }
        return { riding: b.riding, v: b.v, best }; }, E);
      if (!q.riding || !q.best) { on = q.riding; break; }
      time += 2 / 60;
      minD = Math.min(minD, q.best.d); minB = Math.min(minB, q.best.body); maxV = Math.max(maxV, q.v);
      if (q.best.body <= 0) inT += 2 / 60;
      if (q.best.d < 5) vAt = Math.min(vAt, q.v);
      if (q.best.d < 3 && q.best.ahead > 0 && q.v < 2) slow += 2 / 60;
      if (tired == null && q.best.rest) tired = time;
      if (q.best.ahead < -3) passed = true;
      if (i % 12 === 0) await shot('dino');
    }
    await G(() => window.__game.setInput(null)); await step(10);
    s = await snap();
    const bitten = hp0 - s.hero.health;
    check('en dinosaurie i vägen: hjulen går aldrig in i djuret, och hon kommer förbi', on && s.bike.riding && passed && minB > LIM,
      `närmast ${minB.toFixed(2)} m mellan hjulens linje (${E.nose.toFixed(3)} m fram, ${E.tail.toFixed(3)} m bak) och djurets kropp${inT > 0 ? ', i djuret ' + inT.toFixed(1) + ' s' : ''}, mitt till mitt ${minD.toFixed(2)} m, ${passed ? 'förbi efter ' + time.toFixed(1) + ' s' : 'inte förbi på ' + time.toFixed(1) + ' s'}${tired != null ? ' (djuret tröttnade efter ' + tired.toFixed(1) + ' s)' : ''}, farten ${maxV.toFixed(1)} ner till ${vAt === 99 ? '?' : vAt.toFixed(1)} m/s förbi, under 2 m/s framför djuret ${slow.toFixed(1)} s, hälsan ${bitten > 0.5 ? 'minus ' + bitten.toFixed(0) : 'orörd'}`);
    await shot('dino_forbi');
  } else log(`      (ingen dinosaurie gick att ställa ut: inte prövat) ${JSON.stringify({ took, dn })}`);
  await G(() => { window.__game.clearDinos(); window.__dbg.hero.health = 100; });
}
s = await snap();
if (s.bike.riding) { await G(() => window.__game.bikeAct()); await step(40); }
// the ferry's gangway (the ferry runs to a timetable since 2026-12-06: wait until she lies at this quay)
const lies = () => G(() => { const F = window.__dbg.ferry; return !F || (F.at === F.here && (F.phase === 'docked' || F.phase === 'boarding')); });
for (let i = 0; i < 120 && !(await lies()); i++) await step(120);
const fer = await G(() => { const G = window.__game, F = window.__dbg.ferry, gw = F && F.gangway(); if (!gw) return null;
  const x = gw.x - gw.p.nx * 16, z = gw.z - gw.p.nz * 16, hd = (Math.atan2(gw.p.nx, -gw.p.nz) * 180 / Math.PI + 360) % 360;
  G.teleport(x, z, hd); return { x, z, hd, gx: gw.x, gz: gw.z }; });
if (fer) {
  for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await step(1); }
  await G((f) => { window.__game.cykeln().park({ x: f.x + 0.7, z: f.z + 0.3, heading: f.hd * Math.PI / 180 }); window.__game.step(5); }, fer);
  const took = await G(() => window.__game.bikeAct()); await step(40);
  await G(() => window.__game.setInput({ forward: true }));
  for (let i = 0; i < 80; i++) { await step(6); if (!(await snap()).bike.riding) break; }
  await G(() => window.__game.setInput(null)); await step(20);
  ev = await events(); s = await snap();
  check('vid färjans landgång kliver hon av, och cykeln stannar på kajen', took && !s.bike.riding && s.phase === 'play' && ev.some((e) => e.name === 'dismount' && e.why === 'ferry'), JSON.stringify({ why: ev.filter((e) => e.name === 'dismount').map((e) => e.why), fas: s.phase, tillLandgangen: +Math.hypot(s.bike.x - fer.gx, s.bike.z - fer.gz).toFixed(1) }));
  await shot('vid_farjan');
} else log('      (ingen färja vid kajen: landgången inte prövad)');

check('inga sidfel', errors.length === 0, errors.slice(0, 5).join(' | '));
const bad = res.filter((r) => !r.ok).length;
log(`${res.length - bad} av ${res.length} kontroller, ${((Date.now() - T0) / 1000).toFixed(0)} s, bilder i ${OUT}`);
await browser.close();
process.exit(bad ? 1 : 0);
