// The motorcycle and the car as a child plays them (docs/fordon.md), one of them a run:
//   FORDON=moto: on foot across Mynttorget to the motorcycle, onto it, a loop of 730 m (Västerlånggatan
//     south, Kåkbrinken down, Stora Nygatan north, Myntgatan, home), off, away and back, on again, into
//     the narrow part of Kåkbrinken (2.4 m between the walls), off there and away on foot.
//   FORDON=bil:  on foot across Slussplan to the car, into it, a loop of 1.8 km round the island on the wide
//     streets (Skeppsbron, Slottskajen, Mynttorget, Myntgatan, Stora Nygatan, Kornhamnstorg, home), out, away and
//     back, in again; at the mouth of Gåsgränd (2.4 m) the car stops by itself, she gets out and walks
//     on, gets in and backs away; put in the alley by the test, she gets out past its nose and walks off.
// Played headless with real keys (Playwright) or with fingers (CDP touch, iPad size); nothing is
// teleported during a ride. The harness (the way she sees, the walking and the riding bots, the
// samples every 0.05 s) is scripts/cykel_spel.mjs's, with the vehicle's own corners.
//   scripts/slot.sh node scripts/fordon_spel.mjs                 (from web/, the test server up)
//   URL=http://127.0.0.1:5195  FORDON=moto|bil  PEK=1 (fingers)  HJALTE=kille  BILDER=0  TAG=x
// After the main run, with the game's hooks: the horn on the fire key, a bite, people following her,
// a door, someone in her way, a dinosaur in her way, the ferry's gangway, one vehicle at a time, the
// vehicle home again when she comes back for it, and the three vehicles' speed on the same straight.
// Pictures (blender/cache/fordon/<moto|bil>_<tangent|pek>[_kille]/): the game's own camera along the
// way, and a pinned view from the side and from behind of the mounting, the straight, a turn and the
// dismounting (..._sida.png, ..._bak.png). `python3 -I tools/figures/cykel_blad.py <dir>` makes sheets.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const CAR = process.env.FORDON === 'bil', KIND = CAR ? 'car' : 'moto';
const DEN = CAR ? 'bilen' : 'motorcykeln';
const PEK = process.env.PEK === '1', HERO = process.env.HJALTE === 'kille' ? 'kille' : 'tjej';
const SHOTS = process.env.BILDER !== '0';
const OUT = path.resolve(here, '../../blender/cache/fordon', (CAR ? 'bil_' : 'moto_') + (PEK ? 'pek' : 'tangent') + (HERO === 'kille' ? '_kille' : '') + (process.env.TAG ? '_' + process.env.TAG : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const LOGF = path.join(OUT, 'logg.txt');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOGF, s + '\n'); };

// the vehicle's corners from its middle (m along, m to the right): what must stay on her side of the walls
const CORNERS = CAR ? [[1.46, 0.5], [1.46, -0.5], [-1.46, 0.5], [-1.46, -0.5]] : [[0.74, 0], [-0.70, 0]];
const MARGIN = CAR ? 7 : 1;     // cells (0.25 m) the bot's way keeps from the walls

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
const step = (n = 1) => g((k) => { window.__game.step(k); }, n).catch(async (e) => {
  log(`FEL  en bildruta kastade: ${String(e.message || e).split('\n').slice(0, 4).join(' | ')}`);
  await page.screenshot({ path: path.join(OUT, 'kastade.png') }).catch(() => {});
  await browser.close();
  process.exit(1);
});
let shotN = 0;
const shot = async (name) => { if (!SHOTS) return; await page.screenshot({ path: path.join(OUT, `${String(shotN++).padStart(3, '0')}_${name}.png`) }); };
// the same instant from the side and from behind, the camera pinned by the vehicle
async function duo(name) {
  if (!SHOTS) return;
  const n = String(shotN++).padStart(3, '0');
  const views = CAR ? [['sida', 5.2, 0.2, 1.5, 0.75], ['bak', 0.5, -5.2, 2.3, 0.8]] : [['sida', 3.4, 0.15, 1.1, 0.8], ['bak', 0.3, -3.4, 1.6, 0.85]];
  for (const [tag, ox, oz, y, ty] of views) {
    await g(([ox, oz, y, ty, kind]) => {
      const G = window.__game, b = G.fordon(kind).state(), h = b.heading * Math.PI / 180;
      const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h), gy = G.ground(b.x, b.z);
      // (the side with room: her side of the car, the left, or the right when a wall stands in the way)
      let sx = -ox; if (ox > 1 && !G.los(b.x, b.z, b.x + rx * sx, b.z + rz * sx)) sx = ox;
      G.pinCam([b.x + rx * sx + fx * oz, gy + y, b.z + rz * sx + fz * oz], [b.x, gy + ty, b.z]);
      G.draw();
    }, [ox, oz, y, ty, KIND]);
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
async function stick(dirDeg, run, camYaw, riding) {
  const cx = STICK.x(), cy = STICK.y();
  if (dirDeg == null) { if (STICK.at) { await touch('end', STICK.id, STICK.at.x, STICK.at.y); STICK.at = null; } return; }
  let rel = ((dirDeg - camYaw + 540) % 360) - 180;
  if (!riding && Math.abs(rel) > 110) {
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
  await g(([kind, corners]) => {
    const G = window.__game, D = window.__dbg;
    const hdg = (dx, dz) => ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
    const paths = new Map();
    window.__hp = {
      snap() {
        const st = G.state(), h = D.hero, b = G.fordon(kind).state();
        const cd = D.camera.getWorldDirection(new D.THREE.Vector3());
        let near = null;
        if (b.riding && D.crowd) for (const p of D.crowd.people) { if (!p.model.visible) continue; const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z); if (near == null || d < near) near = d; }
        return {
          phase: st.phase, t: st.t, inside: st.inside, hero: { x: h.pos.x, z: h.pos.z, hd: st.hero.heading, speed: st.hero.speed, health: st.hero.health },
          cam: { yaw: hdg(cd.x, cd.z), x: D.camera.position.x, z: D.camera.position.z }, bike: b, near, ui: G.touch(),
          okHere: D.level.nav.ok(h.pos.x, h.pos.z, 1) || !!(D.level.nav.things && D.level.nav.things.floor(h.pos.x, h.pos.z)),
        };
      },
      // every corner on her side of the walls: a clear line from the vehicle's middle to each
      corners() {
        const b = G.fordon(kind).state(), h = b.heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
        for (const [f, s] of corners) if (!G.los(b.x, b.z, b.x + fx * f + rx * s, b.z + fz * f + rz * s)) return false;
        return true;
      },
      // The way she sees from where she stands (scripts/cykel_spel.mjs way): a walk down a distance
      // field on the island's grid, the furthest point of it within clear sight. mg: the cells' margin
      // from the walls (1 on foot and on two wheels; the car keeps to the middle of wide streets).
      way(gx, gz, steps = 32, mg = 1) {
        const nav = D.level.nav, h = D.hero;
        const Wd = nav.fw, m = nav.full, c = nav.cell, x0 = nav.fx0, z0 = nav.fz0, Hd = nav.fh;
        const idx = (x, z) => Math.floor((z - z0) / c) * Wd + Math.floor((x - x0) / c);
        // (mg > 1: every cell within mg cells of one she cannot stand on is out, so a lamp post's base in an open square is too)
        let nearWall = paths.get('near' + mg);
        if (mg > 1 && !nearWall) {
          nearWall = new Uint8Array(Wd * Hd); const q = new Int32Array(Wd * Hd); let qh = 0, qt = 0;
          for (let k = Wd; k < Wd * (Hd - 1); k++) if (!(m[k] & 1) && ((m[k + 1] & 1) || (m[k - 1] & 1) || (m[k + Wd] & 1) || (m[k - Wd] & 1))) { nearWall[k] = 1; q[qt++] = k; }
          while (qh < qt) { const k = q[qh++], dk = nearWall[k]; if (dk > mg) continue; for (const nk of [k + 1, k - 1, k + Wd, k - Wd]) { if (nk < 0 || nk >= Wd * Hd || nearWall[nk] || !(m[nk] & 1)) continue; nearWall[nk] = dk + 1; q[qt++] = nk; } }
          paths.set('near' + mg, nearWall);
        }
        const okc = mg > 1 ? (k) => (m[k] & 1) && !nearWall[k] : (k) => (m[k] & 1) && (m[k - mg] & 1) && (m[k + mg] & 1) && (m[k - mg * Wd] & 1) && (m[k + mg * Wd] & 1);
        const key = Math.round(gx * 4) + ',' + Math.round(gz * 4) + ',' + mg;
        let P = paths.get('p');
        if (!P || P.key !== key) {
          const dist = P && P.dist.length === Wd * Hd ? P.dist.fill(-1) : new Int32Array(Wd * Hd).fill(-1);
          const q = P && P.q.length === Wd * Hd ? P.q : new Int32Array(Wd * Hd);
          let g0 = idx(gx, gz);
          if (!okc(g0)) { let b = -1, bd = 1e9; const gi = Math.floor((gz - z0) / c), gj = Math.floor((gx - x0) / c); for (let di = -24; di <= 24; di++) for (let dj = -24; dj <= 24; dj++) { const k = (gi + di) * Wd + gj + dj; if (okc(k) && di * di + dj * dj < bd) { bd = di * di + dj * dj; b = k; } } g0 = b; }
          let qh = 0, qt = 0;
          if (g0 >= 0) { dist[g0] = 0; q[qt++] = g0; }
          const bx0 = Math.floor((Math.min(gx, h.pos.x) - 140 - x0) / c), bx1 = Math.floor((Math.max(gx, h.pos.x) + 140 - x0) / c);
          const bz0 = Math.floor((Math.min(gz, h.pos.z) - 140 - z0) / c), bz1 = Math.floor((Math.max(gz, h.pos.z) + 140 - z0) / c);
          while (qh < qt) {
            const k = q[qh++], x = k % Wd, y = (k - x) / Wd, dk = dist[k] + 1;
            if (x <= bx0 || x >= bx1 || y <= bz0 || y >= bz1) continue;
            for (const nk of [k + 1, k - 1, k + Wd, k - Wd]) { if (dist[nk] >= 0 || !okc(nk)) continue; dist[nk] = dk; q[qt++] = nk; }
          }
          P = { key, dist, q }; paths.set('p', P);
        }
        const dist = P.dist;
        let k = idx(h.pos.x, h.pos.z);
        const cxz = (kk) => [x0 + (kk % Wd + 0.5) * c, z0 + (Math.floor(kk / Wd) + 0.5) * c];
        let entry = null;
        if (dist[k] < 0) {
          const R = 8 + mg * 2;
          let b = -1, bd = 1e9; const hi = Math.floor((h.pos.z - z0) / c), hj = Math.floor((h.pos.x - x0) / c);
          for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) { const kk = (hi + di) * Wd + hj + dj, [ex, ez] = cxz(kk); if (dist[kk] >= 0 && di * di + dj * dj < bd && nav.gridLos(h.pos.x, h.pos.z, ex, ez, 1)) { bd = di * di + dj * dj; b = kk; } }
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
      // the street's walkable width across a heading at a place (m, up to 12), as the car reads it
      width(x, z, hd) {
        const n = D.level.nav, h = hd * Math.PI / 180, rx = Math.cos(h), rz = Math.sin(h), c = n.cell;
        const ok = (px, pz) => { const k = n.index(px, pz); return k >= 0 && (n.mask[k] & 65) !== 0; };
        if (!ok(x, z)) return 0;
        let w = c;
        for (const s of [1, -1]) for (let e = c; e <= 6; e += c) { if (!ok(x + rx * s * e, z + rz * s * e)) break; w += c; }
        return w;
      },
    };
  }, [KIND, CORNERS]);
}
const snap = () => g(() => window.__hp.snap());
const hdgTo = (a, x, z) => ((Math.atan2(x - a.x, -(z - a.z)) * 180 / Math.PI) + 360) % 360;
const turn = (want, have) => ((want - have + 540) % 360) - 180;
const ready = async () => { for (let i = 0; i < 200; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await step(1); } await step(6); };

// ---------------------------------------------------------------- on foot
const foot = { top: 0 };
async function walkTo(x, z, { stopAt = 1.2, slow = false, maxS = 90, name = '' } = {}) {
  let last = null, stuck = 0;
  for (let i = 0; i < maxS * 10; i++) {
    const s = await snap(), h = s.hero, d = Math.hypot(x - h.x, z - h.z);
    if (s.bike.riding) break;
    foot.top = Math.max(foot.top, h.speed);
    if (d < stopAt) break;
    if (last && Math.hypot(h.x - last.x, h.z - last.z) < 0.02) stuck++; else stuck = 0;
    last = h;
    let w = d < 2.5 ? { x, z } : await g(([x, z]) => window.__hp.way(x, z), [x, z]);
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
    if (stuck > 60) { log(`      (står still på väg till ${x.toFixed(0)}, ${z.toFixed(0)})`); break; }
  }
  await stop(); await step(12);
  const s = await snap();
  return Math.hypot(x - s.hero.x, z - s.hero.z);
}

// ---------------------------------------------------------------- riding
const ride = { worst: [], samples: 0, top: 0, fast: [], through: [], offNav: 0, cornerOut: 0, cornerAt: [], stuck: 0, longestStill: 0, near: 99, still: 0, d: 0, last: null, back: 0, narrowStops: 0 };
async function sample(s, wantGo) {
  const b = s.bike;
  if (!b.riding) return;
  ride.samples++;
  ride.top = Math.max(ride.top, b.v);
  if (s.near != null) ride.near = Math.min(ride.near, s.near);
  if (!s.okHere) ride.offNav++;
  if ((b.fit.hand > 0.03 || b.fit.foot > 0.03) && ride.worst.length < 6) ride.worst.push({ hand: b.fit.hand, foot: b.fit.foot, steer: b.steer, lean: b.lean, v: b.v });
  if (!(await g(() => window.__hp.corners()))) { ride.cornerOut++; if (ride.cornerAt.length < 5) ride.cornerAt.push([b.x, b.z, b.heading]); }
  if (ride.last && Math.hypot(b.x - ride.last.x, b.z - ride.last.z) < 5) {      // (further: the test moved it by hand)
    const clear = await g(([a, c]) => window.__game.los(a.x, a.z, c.x, c.z), [ride.last, { x: b.x, z: b.z }]);
    if (!clear) ride.through.push([+ride.last.x.toFixed(2), +ride.last.z.toFixed(2), +b.x.toFixed(2), +b.z.toFixed(2)]);
    ride.d += Math.hypot(b.x - ride.last.x, b.z - ride.last.z);
  }
  if (wantGo && Math.abs(b.v) < 0.3) ride.still += 0.05; else ride.still = 0;
  ride.longestStill = Math.max(ride.longestStill, ride.still);
  ride.last = { x: b.x, z: b.z };
}
async function rideTo(x, z, { stopAt = CAR ? 7 : 5, maxS = 60, name = '', every = 0, fast = true, park = false } = {}) {
  let sinceShot = 0, gas = true;
  for (let i = 0; i < maxS * 20; i++) {
    const s = await snap(), b = s.bike;
    if (!b.riding) { log(`      (av ${DEN} på väg till ${name || x.toFixed(0) + ', ' + z.toFixed(0)}: ${JSON.stringify(b.stats)})`); return false; }
    const d = Math.hypot(x - b.x, z - b.z);
    await sample(s, gas);
    if (d < (park ? Math.max(stopAt, (b.v * b.v) / (PEK ? 10 : 24) + 2) : stopAt)) return true;
    let w = d < 6 && await g(([a, c]) => window.__game.los(a.x, a.z, c[0], c[1]), [{ x: b.x, z: b.z }, [x, z]]) ? { x, z } : await g(([x, z, mg]) => window.__hp.way(x, z, 48, mg) || (mg > 4 ? window.__hp.way(x, z, 48, 5) || window.__hp.way(x, z, 48, 4) : null), [x, z, MARGIN]);
    if (!w) w = { x, z };
    const want = hdgTo(b, w.x, w.z), diff = turn(want, b.heading);
    const slowNear = park && d < 25;
    if (ride.still > 1.0) {
      ride.stuck++;
      if (b.narrow) ride.narrowStops++;
      log(`      (stilla 1 s vid (${b.x}, ${b.z}), riktning ${b.heading}, ville mot ${want.toFixed(0)}, på väg till ${name}${b.narrow ? ', för smalt framför' : ''})`);
      await shot('stilla');
      if (PEK) { await stick(null); await stick((b.heading + 180) % 360, false, s.cam.yaw, true); } else await keys(new Set(['KeyS']));
      await step(60);
      ride.still = 0; ride.back++;
      continue;
    }
    // (a child's driving: flat out on the straights, off the gas into a turn)
    const sharp = Math.abs(diff) > (b.v > 9 ? 12 : 25);
    if (PEK) await stick(want, fast && !slowNear && !sharp, s.cam.yaw, true);
    else {
      const k = new Set();
      if (Math.abs(diff) > 3) k.add(diff > 0 ? 'KeyD' : 'KeyA');
      if (Math.abs(diff) < 80 && !(Math.abs(diff) > 30 && b.v > 6)) k.add('KeyW');
      if (fast && !slowNear && !sharp && d > 14) k.add('ShiftLeft');
      if (Math.abs(diff) > 100 && b.v > 3) { k.delete('KeyW'); k.add('KeyS'); }
      await keys(k);
      gas = k.has('KeyW');
      if (k.has('ShiftLeft') && Math.abs(diff) < 6) ride.fast.push(b.v);
    }
    if (PEK && fast && !slowNear && !sharp && Math.abs(diff) < 6) ride.fast.push(b.v);
    if (PEK) gas = true;
    await step(3);
    sinceShot += 3;
    if (every && sinceShot >= every) { sinceShot = 0; await shot(name); }
  }
  return false;
}
async function brake() {
  if (PEK) await stick(null); else await keys(new Set(['KeyS']));
  for (let i = 0; i < 80; i++) { await step(3); const s = await snap(); await sample(s, false); if (Math.abs(s.bike.v) < 0.3) break; }
  await stop();
}
// E, or the touch button (the first time by a tap on the vehicle itself)
let tapped = false;
async function act() {
  if (!PEK) { await page.keyboard.press('KeyE'); await step(1); return 'E'; }
  const s = await snap();
  if (!s.bike.riding && !tapped && s.bike.target && s.bike.target.x > W * 0.5 + 10) { tapped = true; await tap(s.bike.target.x, s.bike.target.y + 30); return 'tryck på ' + DEN; }
  if (!s.ui.bike) return 'ingen knapp';
  await tap(s.ui.bike.x, s.ui.bike.y);
  return 'knappen ' + s.ui.bikeLabel;
}

// ---------------------------------------------------------------- the routes
const ROUTE = CAR ? {
  near: [128, 352],        // where she is put, 22 m from the car across Slussplan
  loop: [
    ['slussplan', [177, 359]],
    ['skeppsbron', [226, 302], [247, 225], [263, 147], [278, 68], [287, -11], [275, -90], [237, -160], [201, -211], [165, -273], [133, -322]],
    ['slottskajen', [90, -322], [42, -294], [7, -274], [-28, -252], [-62, -231], [-90, -212]],
    ['myntgatan', [-131, -185], [-155, -164], [-179, -143], [-203, -121], [-214, -98]],
    ['stora_nygatan', [-209, -57], [-177, -19], [-145, 20], [-114, 59], [-82, 98], [-50, 136], [-18, 175], [10, 212]],
    ['kornhamnstorg', [39, 250], [68, 283], [90, 302]],
    ['slussplan', [112, 325]],
  ],
  straight: 1, turn: 2,    // the loop's legs the frame-by-frame pictures are taken at the start of
} : {
  near: [-112, -200],
  loop: [
    ['mynttorget', [-122, -190]],
    ['vasterlanggatan', [-117, -142], [-112, -92], [-102, -44], [-81, 2], [-63, 40]],
    ['kakbrinken', [-77, 54], [-100.6, 74.6]],
    ['stora_nygatan', [-114, 59], [-145, 20], [-177, -19], [-209, -57], [-224, -78]],
    ['myntgatan', [-209, -92], [-177, -131], [-154, -152], [-131, -185]],
  ],
  straight: 1, turn: 2,
};

// ---------------------------------------------------------------- the run
const T0 = Date.now();
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&sido=0&farja=1&hjalte=${HERO}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase === 'play', null, { timeout: 180000 });
await install();
await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
if (PEK) await g(() => window.__game.touch(true));
await ready();
let s = await snap();
const HOME = s.bike.shop;
const bikeTop = await g(() => window.__game.cykeln().C.TOP);
log(`start: ${DEN}, ${HERO}, ${PEK ? 'fingrar' : 'tangenter'}; ${DEN} står på (${HOME.x.toFixed(1)}, ${HOME.z.toFixed(1)})`);
check(`${DEN} står på sin plats från start, utan uppdrag`, s.bike.ready && s.bike.on && Math.hypot(s.bike.x - HOME.x, s.bike.z - HOME.z) < 0.05, JSON.stringify({ x: s.bike.x, z: s.bike.z, heading: s.bike.heading }));
check('ingen E-ruta och ingen knapp på avstånd', !s.bike.prompt && !s.bike.label);

// ---- she is put on the square 20 m off, and walks to it
await g(([x, z, hx, hz]) => { window.__game.teleport(x, z, ((Math.atan2(hx - x, -(hz - z)) * 180 / Math.PI) + 360) % 360); }, [ROUTE.near[0], ROUTE.near[1], HOME.x, HOME.z]);
await ready();
s = await snap();
const farD = Math.hypot(s.hero.x - HOME.x, s.hero.z - HOME.z);
await shot('pa_avstand');
// (to her side of it: the left)
const hh = HOME.heading, lx = -Math.cos(hh), lz = -Math.sin(hh), sideD = CAR ? 1.7 : 1.1;
const left = await walkTo(HOME.x + lx * sideD, HOME.z + lz * sideD, { stopAt: 0.9, maxS: 60 });
s = await snap();
check(`hon gick själv ${farD.toFixed(0)} m fram till ${DEN}`, left < 2.0, `${left.toFixed(1)} m kvar, löpfarten som mest ${foot.top.toFixed(2)} m/s`);
await shot('framme');
check(PEK ? 'knappen Kör syns' : 'E syns', PEK ? s.ui.bikeLabel === 'Kör' : s.bike.prompt, JSON.stringify({ offer: s.bike.offer, prompt: s.bike.prompt, knapp: s.ui.bikeLabel }));
const thingOn = await g((kind) => { const T = window.__dbg.level.nav.things, v = window.__game.fordon(kind); return !!(T && v._ownBox != null); }, KIND);
check('parkerad har den anmält sitt fotavtryck (obstacles.js)', thingOn);

// ---- onto it, frame by frame
const how = await act();
for (let i = 0; i < 7; i++) { await step(5); await duo('pa'); }
s = await snap();
check(`hon tog ${DEN} (${how}) och sitter ${CAR ? 'i' : 'på'} den`, s.bike.riding && s.bike.k === 1, JSON.stringify({ riding: s.bike.riding, k: s.bike.k }));
check('blastern är borta ur handen och Skjut har blivit Tuta', await g(() => { const h = window.__dbg.hero; return !h.pistol || !h.pistol.visible; }) && (!PEK || s.ui.fireLabel === 'Tuta'), PEK ? s.ui.fireLabel : '');
check('fotavtrycket är borta medan hon kör', await g((kind) => window.__game.fordon(kind)._ownBox == null, KIND));
for (let i = 0; i < 3; i++) { await step(30); await shot('pa_kameran'); }

// ---- the loop
let leg = 0, done = true;
for (const [name, ...pts] of ROUTE.loop) {
  if (leg === ROUTE.straight) {
    // flat out along the first straight: eight instants 0.1 s apart from the side and from behind
    for (let n = 0; n < 2 && done; n++) done = await rideTo(pts[n][0], pts[n][1], { name, every: 30 });
    if (PEK) await stick((await snap()).bike.heading, true, (await snap()).cam.yaw, true); else await keys(new Set(['KeyW', 'ShiftLeft']));
    for (let i = 0; i < 8; i++) { await step(6); await sample(await snap(), true); await duo('rakt'); }
    for (let n = 2; n < pts.length && done; n++) done = await rideTo(pts[n][0], pts[n][1], { name, every: 30 });
  } else if (leg === ROUTE.turn) {
    // into the turn, frame by frame
    for (let i = 0; i < 7; i++) {
      s = await snap();
      const w = await g(([x, z, mg]) => window.__hp.way(x, z, 48, mg), [pts[0][0], pts[0][1], MARGIN]) || { x: pts[0][0], z: pts[0][1] };
      const want = hdgTo(s.bike, w.x, w.z);
      if (PEK) await stick(want, false, s.cam.yaw, true); else { const d = turn(want, s.bike.heading); await keys(new Set(['KeyW', ...(Math.abs(d) > 3 ? [d > 0 ? 'KeyD' : 'KeyA'] : [])])); }
      await step(9); await sample(await snap(), true); await duo('svang');
    }
    for (const p of pts) if (done) done = await rideTo(p[0], p[1], { name, every: 30 });
  } else for (const p of pts) if (done) done = await rideTo(p[0], p[1], { name, every: 40 });
  leg++;
  if (!done) break;
}
// home: to the street beside its place, and brake
const park = { x: HOME.x + lx * (CAR ? 3.2 : 2.0), z: HOME.z + lz * (CAR ? 3.2 : 2.0) };
if (done) done = await rideTo(park.x, park.z, { name: 'hem', every: 40, stopAt: CAR ? 6 : 4, park: true });
await brake();
s = await snap();
const fastV = ride.fast.length ? ride.fast.slice().sort((a, b) => a - b)[Math.floor(ride.fast.length * 0.9)] : 0;
check('slingan körd, hela vägen hem', done && s.bike.riding && Math.hypot(s.bike.x - park.x, s.bike.z - park.z) < 16, `${ride.d.toFixed(0)} m, ${ride.samples} lägen, ${s.t.toFixed(0)} s speltid, ${(Date.now() - T0) / 1000 | 0} s`);
check('tydligt snabbare än cykeln', ride.top > bikeTop * 1.25 && fastV > bikeTop * 1.2, `${DEN} som mest ${ride.top.toFixed(2)} m/s (på rakorna ${fastV.toFixed(1)}), cykelns högsta fart ${bikeTop} m/s, hon springer ${foot.top.toFixed(2)}: ${(ride.top / bikeTop).toFixed(2)} gånger cykeln`);
check('aldrig genom en vägg', ride.through.length === 0 && ride.cornerOut === 0, `${ride.through.length} steg genom en vägg, ${ride.cornerOut} lägen med ${CAR ? 'ett hörn' : 'ett hjul'} bortom en vägg${ride.through.length ? ' ' + JSON.stringify(ride.through.slice(0, 3)) : ''}${ride.cornerAt.length ? ' ' + JSON.stringify(ride.cornerAt) : ''}`);
check('alltid på mark hon kan stå på', ride.offNav === 0, `${ride.offNav} lägen utanför`);
check('fastnade aldrig', ride.stuck === 0, `${ride.stuck} gånger stilla över 1 s med gasen i (${ride.narrowStops} framför en för smal gata), längsta stund stilla ${ride.longestStill.toFixed(2)} s, dunsar ${s.bike.stats.bumps}`);
check(`händerna på ${CAR ? 'ratten' : 'styret'} och fötterna på ${CAR ? 'golvet' : 'pinnarna'} hela vägen`, s.bike.fit.maxFoot < 0.03 && s.bike.fit.maxHand < 0.03, `som mest ${(s.bike.fit.maxFoot * 100).toFixed(1)} cm från foten plats och ${(s.bike.fit.maxHand * 100).toFixed(1)} cm från handens${ride.worst.length ? ' ' + JSON.stringify(ride.worst) : ''}`);
log(`      folket: närmast fordonets mitt ${ride.near === 99 ? 'ingen i närheten' : ride.near.toFixed(2) + ' m'}, tutade ${s.bike.stats.bells} gånger`);

// ---- off: frame by frame, and it stays
await duo('fore_av');
const how2 = await act();
for (let i = 0; i < 6; i++) { await step(5); await duo('av'); }
await step(20);
s = await snap();
const left0 = { x: s.bike.x, z: s.bike.z, heading: s.bike.heading };
const beside = Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z);
check(`hon klev ${CAR ? 'ur' : 'av'} (${how2}) och står bredvid`, !s.bike.riding && s.bike.k === 0 && beside < (CAR ? 2.9 : 1.3) && s.okHere, `${beside.toFixed(2)} m från mitten`);
await shot('avstigen');
// away 15 m and back
const away = { x: ROUTE.near[0], z: ROUTE.near[1] };
const awayLeft = await walkTo(away.x, away.z, { stopAt: 1.5, maxS: 30 });
s = await snap();
check('hon gick därifrån till fots', Math.hypot(s.hero.x - left0.x, s.hero.z - left0.z) > 8 && !s.bike.riding, `${Math.hypot(s.hero.x - left0.x, s.hero.z - left0.z).toFixed(1)} m från ${DEN} (${awayLeft.toFixed(1)} m kvar till målet)`);
await walkTo(left0.x + lx * sideD, left0.z + lz * sideD, { stopAt: 0.9, maxS: 30, slow: true });
s = await snap();
check(`${DEN} står kvar där hon lämnade den`, Math.hypot(s.bike.x - left0.x, s.bike.z - left0.z) < 0.01 && Math.abs(turn(s.bike.heading, left0.heading)) < 0.1, `(${s.bike.x}, ${s.bike.z}) mot (${left0.x}, ${left0.z})`);
const how3 = await act();
await step(40);
s = await snap();
check(`hon tog den igen (${how3})`, s.bike.riding && s.bike.stats.mounts === 2, JSON.stringify(s.bike.stats));

// ---------------------------------------------------------------- the narrow alley
const through0 = ride.through.length, corner0 = ride.cornerOut;
if (!CAR) {
  // Kåkbrinken's narrow part (2.4 m between the walls, 13 % uphill): in, stop, off, away on foot, back, on, out
  await g(() => { window.__game.fordon('moto').dismount('key', true); window.__game.fordon('moto').park({ x: -66, z: 44, heading: 48 * Math.PI / 180 }); window.__game.teleport(-67, 45.4, 48); });
  await ready();
  await act(); await step(40);
  let ok = await rideTo(-40, 25.5, { name: 'grand', every: 20, stopAt: 2.5, fast: false, park: true });
  await brake();
  s = await snap();
  const wd = await g(([x, z, hd]) => window.__hp.width(x, z, hd), [s.bike.x, s.bike.z, s.bike.heading]);
  check('in i Kåkbrinkens smala del', ok && s.bike.riding, `(${s.bike.x}, ${s.bike.z}), gångbar bredd där ${wd.toFixed(2)} m`);
  await duo('grand_fore_av');
  await act(); for (let i = 0; i < 4; i++) { await step(8); await duo('grand_av'); }
  await step(10);
  s = await snap();
  const at = { x: s.bike.x, z: s.bike.z };
  check('hon klev av i gränden och står på mark', !s.bike.riding && s.okHere && Math.hypot(s.hero.x - at.x, s.hero.z - at.z) < 1.6, `${Math.hypot(s.hero.x - at.x, s.hero.z - at.z).toFixed(2)} m från motorcykeln`);
  const l2 = await walkTo(-26, 18.5, { stopAt: 1.5, maxS: 30 });
  s = await snap();
  check('hon gick vidare uppför gränden, förbi motorcykeln', l2 < 3 && Math.hypot(s.hero.x - at.x, s.hero.z - at.z) > 8, `${Math.hypot(s.hero.x - at.x, s.hero.z - at.z).toFixed(1)} m från den`);
  await shot('grand_till_fots');
  await walkTo(at.x + 1.0, at.z - 0.9, { stopAt: 1.2, maxS: 30, slow: true });
  if (!(await snap()).bike.offer) await walkTo(at.x, at.z, { stopAt: 1.5, maxS: 20, slow: true });
  s = await snap();
  const back = { offer: s.bike.offer, d: +Math.hypot(s.hero.x - at.x, s.hero.z - at.z).toFixed(2), how: await act() }; await step(40);
  ok = await rideTo(-28, 19.5, { name: 'grand_ut', every: 30, stopAt: 3, fast: false });
  await brake();
  s = await snap();
  check('på igen och ut ur gränden upp mot Stortorget', ok && s.bike.riding, `(${s.bike.x}, ${s.bike.z}) ${JSON.stringify(back)}`);
} else {
  // The mouth of Gåsgränd on Stora Nygatan: she drives at it, the car stops by itself.
  // A: a point in the street on the alley's line; the alley's walls begin MOUTH m further along it.
  const A = { x: -149.1, z: 15.0, dx: 0.815, dz: -0.58, hd: 54.6 }, MOUTH = 5.0, NOSE = 1.76;
  await g((A) => { const v = window.__game.fordon('car'); v.dismount('key', true); v.park({ x: A.x - A.dx * 7 + A.dz * 1.5, z: A.z - A.dz * 7 - A.dx * 1.5, heading: (A.hd + 10) * Math.PI / 180 }); window.__game.teleport(A.x - A.dx * 7 + A.dz * 3.2, A.z - A.dz * 7 - A.dx * 3.2, A.hd); }, A);
  await ready();
  await act(); await step(40);
  s = await snap();
  const startAt = { x: s.bike.x, z: s.bike.z };
  let minW = 99, gone = 0, stood = 0, narrow = false;
  for (let i = 0; i < 160; i++) {
    s = await snap();
    const b = s.bike;
    const want = hdgTo(b, A.x + A.dx * 20, A.z + A.dz * 20), diff = turn(want, b.heading);
    if (PEK) await stick(want, false, s.cam.yaw, true); else await keys(new Set(['KeyW', ...(Math.abs(diff) > 3 ? [diff > 0 ? 'KeyD' : 'KeyA'] : [])]));
    await step(3);
    s = await snap(); await sample(s, false);
    minW = Math.min(minW, await g(([x, z, hd]) => window.__hp.width(x, z, hd), [s.bike.x, s.bike.z, s.bike.heading]));
    gone = (s.bike.x - A.x) * A.dx + (s.bike.z - A.z) * A.dz;
    narrow = narrow || s.bike.narrow;
    if (Math.abs(s.bike.v) < 0.05 && i > 20) stood++; else stood = 0;
    if (i % 12 === 0) await shot('grand_mynning');
    if (stood > 20) break;
  }
  await stop(); await step(10);
  s = await snap();
  const stopAt = { x: s.bike.x, z: s.bike.z };
  check('framför Gåsgränd (2,4 m) stannar bilen själv och kör inte in', s.bike.riding && narrow && stood > 20 && gone + NOSE < MOUTH + 0.3,
    `nosen stannade ${(MOUTH - gone - NOSE).toFixed(1)} m före grändens väggar, efter ${Math.hypot(stopAt.x - startAt.x, stopAt.z - startAt.z).toFixed(1)} m; gångbar bredd under bilens mitt där ${(await g(([x, z, hd]) => window.__hp.width(x, z, hd), [stopAt.x, stopAt.z, s.bike.heading])).toFixed(2)} m`);
  await duo('grand_mynning_stopp');
  await act(); for (let i = 0; i < 4; i++) { await step(8); await duo('grand_ur'); }
  await step(10);
  s = await snap();
  const inBox = await g(() => { const v = window.__game.fordon('car'), h = window.__dbg.hero, hd = v.heading, fx = Math.sin(hd), fz = -Math.cos(hd), a = (h.pos.x - v.pos.x) * fx + (h.pos.z - v.pos.z) * fz, l = (h.pos.x - v.pos.x) * -fz + (h.pos.z - v.pos.z) * fx; return Math.abs(a) < 1.78 && Math.abs(l) < 0.8; });
  check('hon klev ur vid gränden och står på mark, utanför bilen', !s.bike.riding && s.okHere && !inBox, `${Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z).toFixed(2)} m från bilens mitt`);
  const l2 = await walkTo(A.x + A.dx * 16, A.z + A.dz * 16, { stopAt: 1.5, maxS: 40 });
  s = await snap();
  check('hon gick in i gränden till fots, förbi bilen', l2 < 3, `${l2.toFixed(1)} m kvar, ${Math.hypot(s.hero.x - stopAt.x, s.hero.z - stopAt.z).toFixed(1)} m från bilen`);
  await shot('grand_till_fots');
  s = await snap();
  await walkTo(stopAt.x - A.dz * 1.7 - A.dx * 0.3, stopAt.z + A.dx * 1.7 - A.dz * 0.3, { stopAt: 1.0, maxS: 40, slow: true });
  s = await snap();
  if (!s.bike.offer) await walkTo(stopAt.x + A.dz * 1.7, stopAt.z - A.dx * 1.7, { stopAt: 1.0, maxS: 30, slow: true });
  await act(); await step(40);
  s = await snap();
  const b0 = { x: s.bike.x, z: s.bike.z };
  if (PEK) await stick((s.bike.heading + 180) % 360, false, s.cam.yaw, true); else await keys(new Set(['KeyS']));
  for (let i = 0; i < 40; i++) { await step(3); await sample(await snap(), false); }
  await stop(); await step(20);
  s = await snap();
  const backed = Math.hypot(s.bike.x - b0.x, s.bike.z - b0.z);
  check('in igen och backa därifrån', s.bike.riding && backed > 2.5, `backade ${backed.toFixed(1)} m`);
  // Put in the alley itself (it cannot get there by itself): she gets out past the nose or the tail and walks off, and can drive it out
  await g((A) => { const v = window.__game.fordon('car'); v.dismount('key', true); v.park({ x: A.x + A.dx * 14, z: A.z + A.dz * 14, heading: A.hd * Math.PI / 180 }); window.__game.teleport(A.x + A.dx * 11.6, A.z + A.dz * 11.6, A.hd); }, A);
  await ready();
  s = await snap();
  const wIn = await g(([x, z, hd]) => window.__hp.width(x, z, hd), [s.bike.x, s.bike.z, s.bike.heading]);
  const took = await g(() => window.__game.rideAct()); await step(40);
  s = await snap();
  await duo('i_granden');
  await g(() => window.__game.rideAct()); await step(30);
  s = await snap();
  const inBox2 = await g(() => { const v = window.__game.fordon('car'), h = window.__dbg.hero, hd = v.heading, fx = Math.sin(hd), fz = -Math.cos(hd), a = (h.pos.x - v.pos.x) * fx + (h.pos.z - v.pos.z) * fz, l = (h.pos.x - v.pos.x) * -fz + (h.pos.z - v.pos.z) * fx; return Math.abs(a) < 1.78 && Math.abs(l) < 0.8; });
  check('ställd mitt i gränden: hon kliver ur förbi nosen eller aktern och står på mark', took && !s.bike.riding && s.okHere && !inBox2, `gångbar bredd där ${wIn.toFixed(2)} m, hon står ${Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z).toFixed(2)} m från bilens mitt`);
  await shot('ur_i_granden');
  const side = ((s.hero.x - s.bike.x) * A.dx + (s.hero.z - s.bike.z) * A.dz) > 0 ? 1 : -1;
  const goal = side > 0 ? [A.x + A.dx * 30, A.z + A.dz * 30] : [A.x - A.dx * 4, A.z - A.dz * 4];
  const l3 = await walkTo(goal[0], goal[1], { stopAt: 1.5, maxS: 30 });
  s = await snap();
  check('och går därifrån', l3 < 3 && Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z) > 6, `${Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z).toFixed(1)} m från bilen`);
  // and the car is not lost there: she gets in and drives it out to the street
  await g((A) => { window.__game.teleport(A.x + A.dx * 11.6, A.z + A.dz * 11.6, A.hd); }, A);
  await step(10);
  await g(() => window.__game.rideAct()); await step(40);
  s = await snap();
  const c0 = { x: s.bike.x, z: s.bike.z };
  if (PEK) await stick((s.bike.heading + 180) % 360, false, s.cam.yaw, true); else await keys(new Set(['KeyS']));
  for (let i = 0; i < 120; i++) { await step(3); const q = await snap(); await sample(q, false); if (Math.hypot(q.bike.x - c0.x, q.bike.z - c0.z) > 9) break; }
  await stop(); await step(20);
  s = await snap();
  check('bilen går att backa ut ur gränden', s.bike.riding && Math.hypot(s.bike.x - c0.x, s.bike.z - c0.z) > 8, `${Math.hypot(s.bike.x - c0.x, s.bike.z - c0.z).toFixed(1)} m`);
  await shot('backad_ut');
}
check('inte genom någon vägg i gränden heller', ride.through.length === through0 && ride.cornerOut === corner0, `${ride.through.length - through0} steg, ${ride.cornerOut - corner0} lägen med ${CAR ? 'ett hörn' : 'ett hjul'} bortom en vägg${ride.cornerAt.length ? ' ' + JSON.stringify(ride.cornerAt) : ''}`);

// ---------------------------------------------------------------- the rules, through the hooks
await stop(); await step(10);
const G = (fn, a) => g(fn, a);
const TYPE = KIND;
const events = async () => (await G(() => window.__game.events())).filter((e) => e.type === TYPE);
// (on an open, wide street: Stora Nygatan)
const OPEN = { x: -60, z: 124, hd: 321 };
const put = async (at, on = true) => {
  await G(([at, kind]) => { const G = window.__game, v = G.fordon(kind); if (v.riding) v.dismount('key', true); v.park({ x: at.x, z: at.z, heading: at.hd * Math.PI / 180 }); const h = at.hd * Math.PI / 180; G.teleport(at.x - Math.cos(h) * 1.8, at.z - Math.sin(h) * 1.8, at.hd); }, [at, KIND]);
  await ready();
  if (on) { await G(() => window.__game.rideAct()); await step(45); }
};
await put(OPEN);
await events();
s = await snap();
// the horn on the fire key, and nothing shot
const darts0 = await G(() => JSON.stringify(window.__game.state().darts));
await G(() => window.__game.setInput({ fire: true })); await step(20); await G(() => window.__game.setInput(null));
let ev = await events();
check('skjutknappen tutar och skjuter inget', s.bike.riding && ev.some((e) => e.name === 'bell') && darts0 === await G(() => JSON.stringify(window.__game.state().darts)), JSON.stringify(ev.map((e) => e.name)));
// a bite: she stays and loses speed
await G(() => window.__game.setInput({ forward: true })); await step(120);
const vb = (await snap()).bike.v;
await G(() => window.__game.hurt(5)); await step(2);
ev = await events(); s = await snap();
check('ett bett: hon sitter kvar och tappar fart', s.bike.riding && ev.some((e) => e.name === 'bitten') && s.bike.v < vb * 0.7, `${vb.toFixed(1)} till ${s.bike.v.toFixed(1)} m/s, hälsan ${s.hero.health.toFixed(0)}`);
await G(() => window.__game.setInput(null)); await step(150);
// one at a time: riding this one, the other two are not on offer, even beside them
const other = await G((kind) => { const G = window.__game, v = G.fordon(kind), out = {}; for (const k of ['bike', 'moto', 'car']) { if (k === kind) continue; const o = G.fordon(k), was = { x: o.pos.x, z: o.pos.z }; o.pos.x = v.pos.x + 1.2; o.pos.z = v.pos.z; out[k] = { offer: o.offer(), blocked: o.blocked() }; o.pos.x = was.x; o.pos.z = was.z; } return out; }, KIND);
check('ett fordon i taget: de andra går inte att ta medan hon kör', Object.values(other).every((o) => !o.offer && o.blocked === 'other'), JSON.stringify(other));
if ((await snap()).bike.riding) { await G(() => window.__game.rideAct()); await step(60); }
// people who follow her
const esc = await G((kind) => { const c = window.__dbg.crowd, was = c.followers; c.followers = [{ state: 'escort' }]; const v = window.__game.fordon(kind); const r = { blocked: v.blocked(), offer: v.offer(), took: window.__game.rideAct() }; c.followers = was; return r; }, KIND);
check('med ett följe efter sig går den inte att ta', esc.blocked === 'escort' && !esc.offer && !esc.took, JSON.stringify(esc));
await G(() => window.__game.rideAct()); await step(40);
const esc2 = await G((kind) => { const c = window.__dbg.crowd, was = c.followers; c.followers = [{ state: 'escort' }]; window.__game.step(2); c.followers = was; return window.__game.fordon(kind).riding; }, KIND);
ev = await events();
check(`när ett följe går med henne kliver hon ${CAR ? 'ur' : 'av'}`, esc2 === false && ev.some((e) => e.name === 'dismount' && e.why === 'escort'), JSON.stringify(ev.map((e) => e.name + (e.why ? ':' + e.why : ''))));
// a door: she drives at it, it brakes, and she is off outside it
const door = await G(([id, kind]) => { const G = window.__game, it = G.interiors().find((q) => q.id === id); const ox = it.door[0] - it.mid[0], oz = it.door[1] - it.mid[1], l = Math.hypot(ox, oz);
  const far = kind === 'car' ? 5 : 7, x = it.mid[0] + ox / l * far, z = it.mid[1] + oz / l * far, hd = (Math.atan2(-ox, oz) * 180 / Math.PI + 360) % 360;
  G.teleport(x + oz / l * 1.8, z - ox / l * 1.8, hd); return { x, z, hd, ox: ox / l, oz: oz / l }; }, ['the-hairy-pig', KIND]);
await ready();
Object.assign(door, await G(([d, kind]) => { const G = window.__game; G.fordon(kind).park({ x: d.x, z: d.z, heading: d.hd * Math.PI / 180 }); G.step(5); const took = G.rideAct(); G.step(40); return { took }; }, [door, KIND]));
await G(() => window.__game.setInput({ forward: true, sprint: true }));
for (let i = 0; i < 60; i++) { await step(6); if (!(await snap()).bike.riding) break; }
await G(() => window.__game.setInput(null)); await step(30);
ev = await events(); s = await snap();
const vIn = await G((kind) => { const b = window.__game.fordon(kind); return window.__game.interiorAt(b.pos.x, b.pos.z); }, KIND);
check(`rakt mot en dörr: den bromsar och hon kliver ${CAR ? 'ur' : 'av'} själv, ${DEN} står kvar ute`, door.took && !s.bike.riding && !vIn && s.inside == null && ev.some((e) => e.name === 'dismount' && (e.why === 'door' || e.why === 'inside')), JSON.stringify({ tog: door.took, why: ev.filter((e) => e.name === 'dismount').map((e) => e.why), fordonet: [s.bike.x, s.bike.z], stod: [+door.x.toFixed(1), +door.z.toFixed(1)], inne: s.inside }));
await shot('vid_dorren');
// someone standing in her way on the open street, 28 m ahead, she flat out
{
  const hd = OPEN.hd * Math.PI / 180, fx = Math.sin(hd), fz = -Math.cos(hd);
  await put(OPEN, false);
  const set = await G(([o, fx, fz]) => {
    const D = window.__dbg, px = o.x + fx * 30, pz = o.z + fz * 30;
    const p = D.crowd.people.filter((q) => q.calm && !q.inside && !q.leader && !q.ring && q.kind !== 'shopkeeper' && q.kind !== 'chat').sort((a, b) => Math.hypot(a.pos.x - px, a.pos.z - pz) - Math.hypot(b.pos.x - px, b.pos.z - pz))[0];
    if (!p) return null;
    p.place(px, pz, 0); p.state = 'pause'; p.until = 1e9; p.model.visible = true;
    const took = window.__game.rideAct(); window.__game.step(40);
    return { id: p.id, took, px, pz };
  }, [OPEN, fx, fz]);
  if (set && set.took) {
    await events();
    await G(() => window.__game.setInput({ forward: true, sprint: true }));
    let minD = 99, minV = 99, maxV = 0, moved = 0, passed = false, still = 0, longest = 0, minGap = 99;
    for (let i = 0; i < 500 && !passed; i++) {
      await step(2);
      const q = await G(([id, w, kind]) => { const b = window.__game.fordon(kind).state(), p = window.__dbg.crowd.people.find((q) => q.id === id); const h = b.heading * Math.PI / 180;
        const dx = p.pos.x - b.x, dz = p.pos.z - b.z;
        return { riding: b.riding, v: b.v, d: Math.hypot(dx, dz), ahead: dx * Math.sin(h) - dz * Math.cos(h), lat: dx * Math.cos(h) + dz * Math.sin(h), m: Math.hypot(p.pos.x - w.px, p.pos.z - w.pz) }; }, [set.id, set, KIND]);
      if (!q.riding) break;
      minD = Math.min(minD, q.d); maxV = Math.max(maxV, q.v); moved = Math.max(moved, q.m);
      // (the gap between the person and the vehicle's outline)
      const gap = Math.max(Math.abs(q.ahead) - (CAR ? 1.76 : 0.9), Math.abs(q.lat) - (CAR ? 0.78 : 0.3), 0) || 0;
      if (Math.abs(q.ahead) < (CAR ? 1.76 : 0.9) + 0.3) minGap = Math.min(minGap, Math.abs(q.lat) - (CAR ? 0.78 : 0.3));
      if (q.d < 6) minV = Math.min(minV, q.v);
      if (q.v < 0.3 && i > 20) still += 2 / 60; else still = 0;
      longest = Math.max(longest, still);
      if (q.ahead < -(CAR ? 2.5 : 1.5)) passed = true;
      if (i % 12 === 0) await shot('folk');
      void gap;
    }
    await G(() => window.__game.setInput(null)); await step(20);
    await G((id) => { const p = window.__dbg.crowd.people.find((q) => q.id === id); if (p) p.until = 0; }, set.id);
    ev = await events();
    check('någon står i vägen på öppen gata: den tutar, bromsar, och kör inte på någon', passed && ev.some((e) => e.name === 'bell') && minGap > 0.05 && minV < maxV - 4 && longest < 6,
      `närmast ${minD.toFixed(2)} m från fordonets mitt, ${minGap.toFixed(2)} m mellan personen och fordonets sida när den passerade; farten ${maxV.toFixed(1)} ner till ${minV.toFixed(1)} m/s, personen flyttade sig ${moved.toFixed(2)} m, tutade ${ev.filter((e) => e.name === 'bell').length} gånger, stilla som längst ${longest.toFixed(2)} s`);
  } else log(`      (ingen att ställa i vägen: inte prövat) ${JSON.stringify(set)}`);
}
// a dinosaur in her way: slower, round it, never through it. The raptor is alive (nothing reads `frozen` on an
// animal): it runs at her and the two meet nose to nose. For the motorcycle "through" is measured between the line
// of its wheels, nose to tail, and the animal's body, the capsule along its spine that the game keeps things
// out of (dinos.js bodyPush: half a metre wide, from 0.8 m behind its middle to 0.7 m ahead of it): 0 and a wheel is
// in the animal. Until 2026-12-14 it was the vehicle's middle against a circle of the animal's radius round its
// middle, which said where on the animal the vehicle met it, not whether it was in it: nose to nose 0.79 m (passed,
// with the motorcycle's front wheel in the animal's head), alongside the flank of an animal that had tired and
// turned 0.10 m (failed, 2 times of 14 on 2026-12-13); docs/fordon.md, moto_dino_prov.mjs.
{
  const hd = OPEN.hd * Math.PI / 180, fx = Math.sin(hd), fz = -Math.cos(hd);
  await put(OPEN);
  const dn = await G(([o, fx, fz]) => { const G = window.__game; const d = G.spawnDino('raptor', o.x + fx * 30, o.z + fz * 30); return d ? (d.id ?? true) : null; }, [OPEN, fx, fz]);
  if (dn != null) {
    await G(() => window.__game.setInput({ forward: true, sprint: true }));
    let minD = 99, minE = 99, minB = 99, maxV = 0, vAt = 99, passed = false, bitten = 0;
    // (the game keeps 0.1 m at the ends of the motorcycle's wheels, vehicles.js WHEELS; half of it is the limit. The car
    // is 1.56 m wide and its centre line says little: it keeps its measure, its middle against the animal's circle,
    // where its three circles of 0.8 m give 1.24 m every time)
    const LIM = 0.05;
    let tired = null, time = 0;
    const hp0 = (await snap()).hero.health;
    for (let i = 0; i < 400 && !passed; i++) {
      await step(2);
      const q = await G((kind) => { const v = window.__game.fordon(kind), b = v.state(), ds = (window.__dbg.dinos || []).filter((d) => !d.dead); let best = null; const h = b.heading * Math.PI / 180;
        const nose = v.G.NOSE ?? v.G.FRONT, tail = v.G.NOSE ?? v.G.REAR, fx = Math.sin(h), fz = -Math.cos(h), P = [b.x - fx * tail, b.z - fz * tail], Q = [b.x + fx * nose, b.z + fz * nose];
        const ps = (p, a, c) => { const ux = c[0] - a[0], uz = c[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uz) / (ux * ux + uz * uz))); return Math.hypot(p[0] - a[0] - ux * t, p[1] - a[1] - uz * t); };
        const side = (a, c, p) => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]);
        for (const d of ds) { const dx = d.pos.x - b.x, dz = d.pos.z - b.z, dd = Math.hypot(dx, dz); if (best && dd >= best.d) continue;
          const k = d.kind, ex = Math.sin(d.heading), ez = -Math.cos(d.heading), ax = d.pos.x - ex * k.length * 0.3, az = d.pos.z - ez * k.length * 0.3;
          const vx = ex * (k.length * 0.3 + k.front * 0.8), vz = ez * (k.length * 0.3 + k.front * 0.8);
          // (the spine A..B against the vehicle's line P..Q: two segments, 0 where they cross)
          const A = [ax, az], B = [ax + vx, az + vz], cross = side(A, B, P) * side(A, B, Q) < 0 && side(P, Q, A) * side(P, Q, B) < 0;
          best = { d: dd, ahead: dx * Math.sin(h) - dz * Math.cos(h), body: (cross ? 0 : Math.min(ps(A, P, Q), ps(B, P, Q), ps(P, A, B), ps(Q, A, B))) - k.width * 0.5, r: d.radius || 0.5, rest: (d.restUntil || 0) > window.__dbg.G.t }; }
        return { riding: b.riding, v: b.v, best }; }, KIND);
      if (!q.riding || !q.best) break;
      minD = Math.min(minD, q.best.d); minE = Math.min(minE, q.best.d - q.best.r); minB = Math.min(minB, q.best.body); maxV = Math.max(maxV, q.v);
      if (q.best.d < 5) vAt = Math.min(vAt, q.v);
      time += 2 / 60;
      if (tired == null && q.best.rest) tired = time;
      if (q.best.ahead < -3) passed = true;
      if (i % 12 === 0) await shot('dino');
    }
    await G(() => window.__game.setInput(null)); await step(10);
    s = await snap();
    bitten = hp0 - s.hero.health;
    check('en dinosaurie i vägen: den saktar in och glider förbi, aldrig igenom', s.bike.riding && passed && (CAR ? minE > 0.45 : minB > LIM), `närmast ${CAR ? minE.toFixed(2) + ' m mellan fordonets mitt och djurets kant' : minB.toFixed(2) + ' m mellan hjulens linje och djurets kropp'}, mitt till mitt ${minD.toFixed(2)} m, ${passed ? 'förbi efter ' + time.toFixed(1) + ' s' : 'inte förbi på ' + time.toFixed(1) + ' s'}${tired != null ? ' (djuret tröttnade efter ' + tired.toFixed(1) + ' s)' : ''}, farten ${maxV.toFixed(1)} ner till ${vAt === 99 ? '?' : vAt.toFixed(1)} m/s förbi, hälsan ${bitten > 0 ? 'minus ' + bitten.toFixed(0) : 'orörd'}`);
    await G(() => window.__game.clearDinos());
  } else log('      (ingen dinosaurie gick att ställa ut: inte prövat)');
}
s = await snap();
if (s.bike.riding) { await G(() => window.__game.rideAct()); await step(40); }
// the ferry's gangway (the ferry runs to a timetable since 2026-12-06: wait until she lies at this quay, as cykel_spel.mjs does)
const lies = () => G(() => { const F = window.__dbg.ferry; return !F || (F.at === F.here && (F.phase === 'docked' || F.phase === 'boarding')); });
for (let i = 0; i < 120 && !(await lies()); i++) await step(120);
const fer = await G(() => { const G = window.__game, F = window.__dbg.ferry, gw = F && F.gangway(); if (!gw) return null;
  const x = gw.x - gw.p.nx * 20, z = gw.z - gw.p.nz * 20, hd = (Math.atan2(gw.p.nx, -gw.p.nz) * 180 / Math.PI + 360) % 360;
  G.teleport(x, z, hd); return { x, z, hd, gx: gw.x, gz: gw.z, nx: gw.p.nx, nz: gw.p.nz }; });
if (fer) {
  await ready();
  await G(([f, kind]) => { window.__game.fordon(kind).park({ x: f.x + f.nz * 1.8, z: f.z - f.nx * 1.8, heading: f.hd * Math.PI / 180 }); window.__game.step(5); }, [fer, KIND]);
  await events();
  const took = await G(() => window.__game.rideAct()); await step(40);
  await G(() => window.__game.setInput({ forward: true }));
  for (let i = 0; i < 80; i++) { await step(6); if (!(await snap()).bike.riding) break; }
  await G(() => window.__game.setInput(null)); await step(20);
  ev = await events(); s = await snap();
  check(`vid färjans landgång kliver hon ${CAR ? 'ur' : 'av'}, och ${DEN} stannar på kajen`, took && !s.bike.riding && s.phase === 'play' && ev.some((e) => e.name === 'dismount' && e.why === 'ferry'), JSON.stringify({ tog: took, why: ev.filter((e) => e.name === 'dismount').map((e) => e.why), fas: s.phase, tillLandgangen: +Math.hypot(s.bike.x - fer.gx, s.bike.z - fer.gz).toFixed(1) }));
  await shot('vid_farjan');
} else log('      (ingen färja vid kajen: landgången inte prövad)');
// home again: left far away, it stands in its place when she comes back for it
s = await snap();
const far = Math.hypot(s.bike.x - HOME.x, s.bike.z - HOME.z);
await G(([x, z]) => window.__game.teleport(x, z, 0), ROUTE.near);
await ready(); await step(5);
s = await snap();
check(`lämnad ${far.toFixed(0)} m bort: när hon kommer tillbaka står ${DEN} på sin plats igen`, Math.hypot(s.bike.x - HOME.x, s.bike.z - HOME.z) < 0.05 && !s.bike.riding, `(${s.bike.x}, ${s.bike.z})`);

// the car flat out at a lamp post's base in an open square (Slussplan, 0.24 m across): it brakes before it and
// slides past, whichever part of its nose the post is in front of (between the lines it looks along, 0.3 m apart
// then, it met the post at full speed, and with the post between two of the nose's circles it stood for good).
// Last of the rules: it is 260 m from the others' street, and the ferry's timetable does not wait for it.
if (CAR) {
  const POST = { x: 171.44, z: 357.56, hd: 100 };
  await G((p) => window.__game.teleport(p.x - 40, p.z, p.hd), POST);
  await ready();
  const rows = await G(([P, kind]) => {
    const G = window.__game, v = G.fordon(kind), nav = window.__dbg.level.nav, a = P.hd * Math.PI / 180, fx = Math.sin(a), fz = -Math.cos(a), out = [];
    const hit = nav.ray(P.x - fx * 2, P.z - fz * 2, fx, fz, 2.4);
    if (!hit || !nav.los(P.x - fx * 45 - fz * 1.6, P.z - fz * 45 + fx * 1.6, P.x - fx * 3 - fz * 1.6, P.z - fz * 3 + fx * 1.6)) return null;
    for (const lat of [0.15, -0.45, 0.3, -0.75]) {
      G.setInput(null); if (v.riding) v.dismount('key', true);
      const sx = P.x - fx * 45 - fz * lat, sz = P.z - fz * 45 + fx * lat;
      v.park({ x: sx, z: sz, heading: a }); G.teleport(sx + fz * 1.6, sz - fx * 1.6, P.hd); G.step(5);
      const took = G.rideAct(); G.step(40);
      const b0 = v.stats.bumps; let top = 0, at = null, passed = false, frames = 0;
      G.setInput({ forward: true, sprint: true, yaw: P.hd });
      for (let i = 0; i < 900 && !passed; i++) {
        G.step(1); frames++;
        const al = (v.pos.x - P.x) * fx + (v.pos.z - P.z) * fz;
        top = Math.max(top, v.v);
        if (at == null && al > -2.2) at = v.v;      // (its nose 0.3 m from the post)
        if (al > 6) passed = true;
      }
      G.setInput(null);
      out.push({ lat, took, top: +top.toFixed(1), at: at == null ? null : +at.toFixed(1), bumps: v.stats.bumps - b0, passed, s: +(frames / 60).toFixed(1) });
    }
    if (v.riding) v.dismount('key', true);
    return out;
  }, [POST, KIND]);
  if (rows) check('en stolpfot på Slussplan i full fart: bilen bromsar före den och glider förbi', rows.every((r) => r.took && r.passed && r.bumps === 0 && r.at != null && r.at < 5 && r.top > 9),
    rows.map((r) => `${r.lat} m i sidled: ${r.top} m/s ner till ${r.at} vid stolpen, dunsar ${r.bumps}, ${r.passed ? 'förbi efter ' + r.s + ' s' : 'kom inte förbi'}`).join('; '));
  else log('      (ingen stolpfot där: inte prövat)');
  await events();
}

// ---------------------------------------------------------------- the three on the same straight
// Stora Nygatan from Kornhamnstorg north-west, 300 m: from standing, flat out for 14 s of the game's time
const speeds = {};
for (const k of ['bike', 'moto', 'car']) {
  const r = await G((k) => {
    const G = window.__game, v = G.fordon(k);
    for (const o of ['bike', 'moto', 'car']) { const q = G.fordon(o); if (q.riding) q.dismount('key', true); }
    const at = { x: 4, z: 204, hd: 320.9 };
    v.park({ x: at.x, z: at.z, heading: at.hd * Math.PI / 180 }); G.teleport(at.x + 0.8, at.z + 0.7, at.hd);
    return true;
  }, k);
  await ready(); void r;
  await G((k) => { const G = window.__game, v = G.fordon(k); G.step(3); v.mount(); G.step(45); G.setInput({ forward: true, sprint: true }); }, k);
  let top = 0, t5 = null, x0 = null, d = 0, t0 = null;
  for (let i = 0; i < 140; i++) {
    await step(6);
    const q = await G((k) => { const b = window.__game.fordon(k).state(); return { v: b.v, x: b.x, z: b.z, t: window.__game.state().t, riding: b.riding, hd: b.heading }; }, k);
    if (!q.riding) break;
    if (t0 == null) { t0 = q.t; x0 = q; }
    // (the bot only keeps it on the street's line)
    const want = hdgTo(q, -177, -19);
    await G(([d]) => { window.__game.setInput({ forward: true, sprint: true, left: d < -2, right: d > 2 }); }, [turn(want, q.hd)]);
    top = Math.max(top, q.v);
    d = Math.hypot(q.x - x0.x, q.z - x0.z);
    if (t5 == null && q.t - t0 >= 5) t5 = d;
    if (q.t - t0 >= 14 || d > 210) break;
  }
  await G(() => window.__game.setInput(null)); await step(90);
  speeds[k] = { top: +top.toFixed(2), m5: t5 == null ? null : +t5.toFixed(0) };
  await G((k) => { const v = window.__game.fordon(k); if (v.riding) v.dismount('key', true); }, k);
}
log(`      samma raka (Stora Nygatan, från stillastående, full gas): cykeln ${speeds.bike.top} m/s (${speeds.bike.m5} m på 5 s), motorcykeln ${speeds.moto.top} m/s (${speeds.moto.m5} m), bilen ${speeds.car.top} m/s (${speeds.car.m5} m); hon springer 7,5`);
check('på samma raka: motorcykeln och bilen tydligt snabbare än cykeln', speeds.moto.top > speeds.bike.top * 1.25 && speeds.car.top > speeds.bike.top * 1.25, `${(speeds.moto.top / speeds.bike.top).toFixed(2)} och ${(speeds.car.top / speeds.bike.top).toFixed(2)} gånger cykeln`);

check('inga sidfel', errors.length === 0, errors.slice(0, 5).join(' | '));
const bad = res.filter((r) => !r.ok).length;
log(`${res.length - bad} av ${res.length} kontroller, ${((Date.now() - T0) / 1000).toFixed(0)} s, bilder i ${OUT}`);
await browser.close();
process.exit(bad ? 1 : 0);
